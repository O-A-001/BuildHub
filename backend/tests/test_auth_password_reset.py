"""Барқарорсозии парол: ҳисобкунии корбар, якдафъаинагӣ, сессияҳо, ҳадҳо.

*** ЧАРО ИН ФАЙЛ БО «ҶАВОБИ ЯКХЕЛА» ОҒОЗ МЕШАВАД ***

Формаи барқарорсозӣ ягона сарҳади БЕ auth-и системаест, ки корбар ба он
почтаи ДИЛХОҲро дода метавонад ва сервер вазифадор аст ҷавоб диҳад. Агар
ҷавоб барои почтаи мавҷуда ва мавҷуднабуда ҳатто бо як бит фарқ кунад —
матн, код, статус ё майдони иловагӣ — форма ба абзори кашидани рӯйхати
муштариёни ширкат табдил меёбад. Ҳамаи санҷишҳои дигари ин файл муҳиманд,
вале маҳз ин як гурӯҳ сабаби мавҷудияти онҳост.

*** ЧАРО ТОКЕН АЗ ``mail.outbox`` ГИРИФТА МЕШАВАД ***

Ҷавоби API токенро ҳеҷ гоҳ бармегардонад (ҳатто дар режими тест — ниг.
шарҳи ``PasswordResetRequestView``). Аз ин рӯ тест ҳамон роҳи корбари
ҳақиқиро мегузарад: номаро мехонад ва аз истинод ``cid``/``token``-ро
мебарорад. Ҳамин тавр як камбудии эҳтимолӣ — «истинод дар нома нодуруст
сохта мешавад» — низ пӯшида мешавад.

*** ЧАРО ҲАР ДАРХОСТ ДАР ``flush_on_commit`` ПЕЧОНИДА МЕШАВАД ***

Нома акнун дар ``transaction.on_commit`` меравад (ниг.
``services._deliver_password_reset``), вале ``pytest.mark.django_db`` тамоми
тестро дар транзаксияи баргардонидашаванда мегузаронад — яъне commit ҳеҷ гоҳ
намешавад ва callback худ ба худ кор намекунад. Ҳамон дарси
``tests/test_documents_index_wiring.py``. Ин ҷо як contextmanager-и
модул истифода мешавад, то ҳамаи ёварҳо шакли пештараи худро нигоҳ доранд.
"""

from __future__ import annotations

import logging
from contextlib import contextmanager
from datetime import timedelta
from urllib.parse import parse_qs, urlparse

import pytest
from django.core import mail
from django.core.cache import cache as django_cache
from django.test import TestCase as DjangoTestCase
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.authentication import services as auth_services
from apps.authentication.models import OTPChallenge, UserSession
from apps.authentication.views import (
    PASSWORD_RESET_CONFIRM_SCOPE,
    PASSWORD_RESET_SCOPE,
)
from apps.common.throttling import (
    check_throttle_scopes,
    missing_throttle_scopes,
    routed_throttle_scopes,
)
from apps.common.utils import hash_token

pytestmark = [pytest.mark.django_db, pytest.mark.api, pytest.mark.security]

REQUEST = "/api/v1/auth/password/reset/"
CONFIRM = "/api/v1/auth/password/reset/confirm/"
OTP_REQUEST = "/api/v1/auth/otp/request/"
OTP_VERIFY = "/api/v1/auth/otp/verify/"
LOGIN = "/api/v1/auth/login/"

NEW_PASSWORD = "N3w-Str0ng-Passw0rd!"


@pytest.fixture(autouse=True)
def _clean_throttle_buckets():
    """Сатилҳои throttle дар cache-и муштараки locmem мемонанд.

    Бе тозакунӣ дархостҳои тести пешин ба ҳисоби тести оянда меафтоданд ва
    ҳар тести дуюм 429 мегирифт — ҳамон дарси ``tests/test_public_throttling.py``.
    """
    django_cache.clear()
    yield
    django_cache.clear()


# --- ёварҳо -------------------------------------------------------------------
@contextmanager
def flush_on_commit():
    """Callback-ҳои ``on_commit``-ро дар доираи блок иҷро мекунад.

    ``captureOnCommitCallbacks`` methodи класс аст ва нусхаи ``TestCase`` талаб
    намекунад — маҳз ҳамин чизро fixture-и ``django_capture_on_commit_callbacks``
    низ мекунад. Ин ҷо шакли функсионалӣ гирифта шуд, то ёварҳои поён имзои
    оддии худро нигоҳ доранд.
    """
    with DjangoTestCase.captureOnCommitCallbacks(execute=True):
        yield


@contextmanager
def capture_auth_log(caplog, level: int = logging.INFO):
    """Журнали ``buildhub.auth``-ро ба ``caplog`` мерасонад.

    ``config/settings/base.py`` барои логгери ``buildhub`` ``propagate: False``
    мегузорад (журнали JSON танҳо ба ``console`` меравад), вале ``caplog``
    handler-и худро ба логгери РЕША мечаспонад. Бе ин печонак ``caplog.records``
    ҳамеша холӣ мемонад ва санҷиш «ҳеҷ PII дар журнал нест»-ро на исбот, балки
    сохта нишон медод.

    Парчам маҳз рӯи ``buildhub`` иваз мешавад, на рӯи ``buildhub.auth``:
    сабт то реша аз ҳамон гиреҳи МИЁНА қатъ мешавад.
    """
    logger = logging.getLogger("buildhub")
    previous = logger.propagate
    logger.propagate = True
    try:
        with caplog.at_level(level, logger="buildhub.auth"):
            yield
    finally:
        logger.propagate = previous


def without_request_id(payload: dict) -> dict:
    """``request_id`` дар ҳар ҷавоб ягона аст — барои муқоиса бардошта мешавад."""
    error = {k: v for k, v in payload.get("error", {}).items() if k != "request_id"}
    return {**payload, "error": error}


def link_url(message) -> str:
    """Худи истиноди барқарорсозиро аз матни нома мебарорад."""
    for word in message.body.split():
        if "cid=" in word and "token=" in word:
            return word
    raise AssertionError(f"Дар нома истиноди барқарорсозӣ нест:\n{message.body}")


def link_parts(message) -> tuple[str, str]:
    """``(cid, token)``-ро аз истиноди номаи барқарорсозӣ мебарорад."""
    query = parse_qs(urlparse(link_url(message)).query)
    return query["cid"][0], query["token"][0]


def ask_reset(api, email: str, **extra):
    """Дархости барқарорсозӣ + ҷавоб (бе ҳеҷ фарзия дар бораи мавҷудият)."""
    with flush_on_commit():
        return api.post(REQUEST, {"email": email}, format="json", **extra)


def issued_link(api, email: str) -> tuple[str, str]:
    """Дархост мефиристад ва ``(cid, token)``-и номаи охиринро бармегардонад."""
    mail.outbox.clear()
    resp = ask_reset(api, email)
    assert resp.status_code == 200
    assert len(mail.outbox) == 1
    return link_parts(mail.outbox[0])


# =============================================================================
# 1. Ҳисобкунии корбар МАНЪ — муҳимтарин гурӯҳ
# =============================================================================
class TestNoUserEnumeration:
    def test_known_and_unknown_email_get_the_same_response(self, api, make_user):
        make_user("real@example.com")

        known = ask_reset(api, "real@example.com")
        django_cache.clear()
        unknown = ask_reset(api, "ghost@example.com")

        assert known.status_code == unknown.status_code == 200
        # На танҳо статус: худи бадан низ БАЙТ БА БАЙТ якхела бошад.
        assert known.json() == unknown.json()
        assert set(known.json().keys()) == {"detail"}

    def test_inactive_account_answers_like_an_unknown_one(self, api, make_user):
        user = make_user("sleeping@example.com")
        user.is_active = False
        user.save(update_fields=["is_active"])

        blocked = ask_reset(api, "sleeping@example.com")
        django_cache.clear()
        unknown = ask_reset(api, "ghost@example.com")

        assert blocked.json() == unknown.json()
        # Ҳисоби хомӯш нома НАМЕГИРАД — вагарна худи расидани нома ҷавоб медод.
        assert mail.outbox == []

    def test_cooldown_does_not_turn_into_an_existence_oracle(self, api, make_user):
        """Дархости дуюм барои почтаи МАВҶУДА бояд ҳамон 200-ро диҳад.

        Маҳз ин ҷо камбудии классикӣ пайдо мешавад: ``request_otp``-и умумӣ
        ҳангоми cooldown ``429 otp_rate_limited`` мепартояд. Агар ҷараёни
        барқарорсозӣ онро такрор мекард, ду клик рӯи ҳамон форма фарқи
        «ҳаст/нест»-ро ошкор мекард — 429 барои муштарии ҳақиқӣ ва 200 барои
        почтаи ихтироъшуда.
        """
        make_user("real@example.com")

        first = ask_reset(api, "real@example.com")
        second = ask_reset(api, "real@example.com")
        django_cache.clear()
        unknown = ask_reset(api, "ghost@example.com")

        assert first.status_code == second.status_code == 200
        assert second.json() == unknown.json()
        # Нома ФАҚАТ якто — cooldown воқеан кор кард, вале хомӯшона.
        assert len(mail.outbox) == 1
        assert (
            OTPChallenge.objects.filter(
                target_normalized="real@example.com",
                purpose=OTPChallenge.Purpose.PASSWORD_RESET,
            ).count()
            == 1
        )

    def test_unknown_email_creates_no_challenge_at_all(self, api):
        ask_reset(api, "ghost@example.com")
        assert OTPChallenge.objects.count() == 0
        assert mail.outbox == []


# =============================================================================
# 2. Токен: як бор, мӯҳлатнок, ивазшаванда
# =============================================================================
class TestTokenLifecycle:
    def test_valid_token_sets_the_new_password(self, api, make_user, password):
        user = make_user("real@example.com")
        cid, token = issued_link(api, "real@example.com")

        resp = api.post(
            CONFIRM,
            {"challenge_id": cid, "token": token, "new_password": NEW_PASSWORD},
            format="json",
        )
        assert resp.status_code == 200

        user.refresh_from_db()
        assert user.check_password(NEW_PASSWORD)
        assert not user.check_password(password)
        # Пароли нав воқеан ба вуруд мебарад.
        assert (
            api.post(
                LOGIN,
                {"identifier": "real@example.com", "password": NEW_PASSWORD},
                format="json",
            ).status_code
            == 200
        )

    def test_the_same_token_never_works_twice(self, api, make_user):
        make_user("real@example.com")
        cid, token = issued_link(api, "real@example.com")
        body = {"challenge_id": cid, "token": token, "new_password": NEW_PASSWORD}

        assert api.post(CONFIRM, body, format="json").status_code == 200
        second = api.post(CONFIRM, body, format="json")
        assert second.status_code == 401
        assert second.json()["error"]["code"] == "otp_invalid"

    def test_a_new_request_kills_the_previous_link(self, api, make_user):
        """Дар як вақт ТАНҲО ЯК истиноди зинда бошад."""
        make_user("real@example.com")
        old_cid, old_token = issued_link(api, "real@example.com")

        # Cooldown-ро ақиб мебарем, то дархости дуюм воқеан нома фиристад.
        OTPChallenge.objects.update(resend_after=timezone.now() - timedelta(minutes=5))
        new_cid, new_token = issued_link(api, "real@example.com")
        assert new_cid != old_cid

        stale = api.post(
            CONFIRM,
            {"challenge_id": old_cid, "token": old_token, "new_password": NEW_PASSWORD},
            format="json",
        )
        assert stale.status_code == 401
        assert stale.json()["error"]["code"] == "otp_invalid"

        fresh = api.post(
            CONFIRM,
            {"challenge_id": new_cid, "token": new_token, "new_password": NEW_PASSWORD},
            format="json",
        )
        assert fresh.status_code == 200

    def test_expired_token_is_refused(self, api, make_user):
        make_user("real@example.com")
        cid, token = issued_link(api, "real@example.com")
        OTPChallenge.objects.filter(pk=cid).update(expires_at=timezone.now() - timedelta(seconds=1))

        resp = api.post(
            CONFIRM,
            {"challenge_id": cid, "token": token, "new_password": NEW_PASSWORD},
            format="json",
        )
        assert resp.status_code == 401
        assert resp.json()["error"]["code"] == "otp_expired"

    def test_unknown_challenge_id_looks_like_a_wrong_token(self, api, make_user):
        make_user("real@example.com")
        cid, _token = issued_link(api, "real@example.com")

        resp = api.post(
            CONFIRM,
            {
                "challenge_id": "11111111-1111-4111-8111-111111111111",
                "token": "whatever",
                "new_password": NEW_PASSWORD,
            },
            format="json",
        )
        assert resp.status_code == 401
        assert resp.json()["error"]["code"] == "otp_invalid"
        # Challenge-и ҳақиқӣ даст нахӯрд — ҳадси ID сатри бегонаро намесӯзонад.
        assert OTPChallenge.objects.get(pk=cid).attempt_count == 0

    def test_raw_token_is_never_stored(self, api, make_user):
        make_user("real@example.com")
        _cid, token = issued_link(api, "real@example.com")
        challenge = OTPChallenge.objects.get()
        assert challenge.code_hash != token
        assert token not in challenge.code_hash

    def test_a_weak_password_does_not_burn_the_link(self, api, make_user):
        """Хатои беозори корбар набояд ӯро ба почта баргардонад."""
        make_user("real@example.com")
        cid, token = issued_link(api, "real@example.com")

        weak = api.post(
            CONFIRM,
            {"challenge_id": cid, "token": token, "new_password": "12345"},
            format="json",
        )
        assert weak.status_code == 400
        assert weak.json()["error"]["code"] == "validation_error"

        good = api.post(
            CONFIRM,
            {"challenge_id": cid, "token": token, "new_password": NEW_PASSWORD},
            format="json",
        )
        assert good.status_code == 200


# =============================================================================
# 3. Пас аз барқарорсозӣ сессияҳои кӯҳна мемиранд
# =============================================================================
class TestSessionsAreRevoked:
    def test_old_refresh_cookie_stops_working(self, api, make_user, password):
        user = make_user("real@example.com")
        tokens = api.post(
            LOGIN, {"identifier": "real@example.com", "password": password}, format="json"
        ).json()
        assert UserSession.objects.filter(user=user, revoked_at__isnull=True).count() == 1

        cid, token = issued_link(api, "real@example.com")
        assert (
            api.post(
                CONFIRM,
                {"challenge_id": cid, "token": token, "new_password": NEW_PASSWORD},
                format="json",
            ).status_code
            == 200
        )

        # Сессия дар база бекор шуд ва сабаб сабт аст.
        session = UserSession.objects.get(user=user)
        assert session.revoked_at is not None
        assert session.revoke_reason == "password_reset"

        # Ва cookie-и ҳамон браузер дигар токени нав намегирад.
        refreshed = api.post(
            "/api/v1/auth/refresh/",
            {},
            format="json",
            **{"HTTP_X_CSRF_TOKEN": tokens["csrf_token"]},
        )
        assert refreshed.status_code == 401

    def test_sessions_of_other_users_survive(self, api, make_user, password):
        victim = make_user("real@example.com")
        bystander = make_user("other@example.com")
        for user in (victim, bystander):
            api.post(LOGIN, {"identifier": user.email, "password": password}, format="json")

        cid, token = issued_link(api, "real@example.com")
        api.post(
            CONFIRM,
            {"challenge_id": cid, "token": token, "new_password": NEW_PASSWORD},
            format="json",
        )

        assert UserSession.objects.filter(user=bystander, revoked_at__isnull=True).count() == 1


# =============================================================================
# 4. Cooldown ва ҳадди кӯшиш
# =============================================================================
class TestCooldownAndAttempts:
    def test_cooldown_blocks_the_second_mail_but_not_the_third_request_after_it(
        self, api, make_user
    ):
        make_user("real@example.com")
        issued_link(api, "real@example.com")

        ask_reset(api, "real@example.com")
        assert len(mail.outbox) == 1  # cooldown ҳанӯз кор мекунад

        OTPChallenge.objects.update(resend_after=timezone.now() - timedelta(seconds=1))
        ask_reset(api, "real@example.com")
        assert len(mail.outbox) == 2

    def test_attempts_are_counted_and_the_link_locks(self, api, make_user):
        make_user("real@example.com")
        cid, token = issued_link(api, "real@example.com")
        challenge = OTPChallenge.objects.get(pk=cid)
        assert challenge.max_attempts == 5

        codes = []
        for _ in range(challenge.max_attempts):
            resp = api.post(
                CONFIRM,
                {"challenge_id": cid, "token": "wrong-token", "new_password": NEW_PASSWORD},
                format="json",
            )
            codes.append((resp.status_code, resp.json()["error"]["code"]))

        assert codes[:-1] == [(401, "otp_invalid")] * (challenge.max_attempts - 1)
        assert codes[-1] == (429, "otp_blocked")

        # Пас аз баста шудан ҳатто токени ДУРУСТ низ намегузарад.
        blocked = api.post(
            CONFIRM,
            {"challenge_id": cid, "token": token, "new_password": NEW_PASSWORD},
            format="json",
        )
        assert blocked.status_code == 429
        assert blocked.json()["error"]["code"] == "otp_blocked"

    def test_cooldown_leaves_a_trace_for_support_but_no_pii(self, api, make_user, caplog):
        """Хомӯшӣ барои ҳамлагар — бале; барои дастгирӣ — не.

        Корбари ҳақиқӣ, ки тугмаро ду бор зад, «нома фиристода шуд»-ро мебинад
        ва ҳеҷ нома намегирад. Бе ин сатр дастгирӣ ягон роҳи фаҳмидани сабаб
        надошт. Вале худи сатр набояд ба журнал почта ё токен барорад.
        """
        make_user("real@example.com")
        issued_link(api, "real@example.com")

        with capture_auth_log(caplog):
            ask_reset(api, "real@example.com")

        messages = [r.getMessage() for r in caplog.records if r.name == "buildhub.auth"]
        assert "password_reset_cooldown" in messages
        blob = "\n".join(messages)
        assert "example.com" not in blob  # на почта, на домен, на токен


# =============================================================================
# 5. Истинод ҲЕҶ ГОҲ аз худи дархост сохта намешавад (Host-header poisoning)
# =============================================================================
class TestLinkNeverComesFromTheRequest:
    """Регрессия барои камбудии ҷиддитарини мавҷ.

    Нусхаи пешин ҳангоми набудани танзимот ба
    ``request.build_absolute_uri("/")`` мефаромад ва даъво мекард, ки
    ``ALLOWED_HOSTS`` кофист. Танзимоти КАНОНИКИИ ҳамин repo
    (``.env.example``) барои зерсоҳаҳои tenant wildcard-и ``.localhost`` дорад
    — маҳз аз ҳамин сӯрохӣ дархост бо ``Host: attacker-tenant.localhost``
    мегузашт ва қурбонӣ номаи бо токени ҲАҚИҚӢ, вале ба соҳаи ҳамлагар
    мегирифт.
    """

    def test_a_forged_host_header_never_reaches_the_mail(self, api, make_user, settings):
        # Айнан ҳамон ``DJANGO_ALLOWED_HOSTS``-и ``.env.example`` (сатри 19):
        # wildcard барои зерсоҳаҳои tenant ҲАТМИСТ ва бекор карда намешавад.
        settings.ALLOWED_HOSTS = ["testserver", "localhost", "127.0.0.1", ".localhost"]
        settings.PASSWORD_RESET_URL_BASE = "https://portal.example.com/customer/reset-password"
        make_user("real@example.com")
        mail.outbox.clear()

        resp = ask_reset(api, "real@example.com", HTTP_HOST="attacker-tenant.localhost")

        assert resp.status_code == 200
        link = link_url(mail.outbox[0])
        assert link.startswith("https://portal.example.com/customer/reset-password?")
        assert "attacker" not in link

    def test_the_base_comes_from_settings_only(self, api, make_user, settings):
        settings.PASSWORD_RESET_URL_BASE = "https://reset.example.org/set-password"
        make_user("real@example.com")

        _cid, _token = issued_link(api, "real@example.com")

        assert link_url(mail.outbox[0]).startswith("https://reset.example.org/set-password?")

    def test_a_missing_base_stays_silent_for_the_client_but_loud_in_the_log(
        self, api, make_user, settings, caplog
    ):
        """Набудани танзимот набояд ба оракли «ҳаст/нест» табдил ёбад.

        ``portal.services_customer.activation_url_base`` дар ҳамин ҳолат 503
        мепартояд — он ҷо дуруст аст. Ин ҷо истисно ТАНҲО дар роҳи «корбар
        ҳаст» рух медод, яъне 503 барои почтаи мавҷуда ва 200 барои
        мавҷуднабуда. Аз ин рӯ клиент ҳамон ҷавобро мебинад ва хато ба log
        меравад.
        """
        settings.PASSWORD_RESET_URL_BASE = "   "
        make_user("real@example.com")

        with capture_auth_log(caplog, logging.ERROR):
            known = ask_reset(api, "real@example.com")
            django_cache.clear()
            unknown = ask_reset(api, "ghost@example.com")

        assert known.status_code == unknown.status_code == 200
        assert known.json() == unknown.json()
        assert mail.outbox == []
        assert "password_reset_url_base_missing" in [r.getMessage() for r in caplog.records]


# =============================================================================
# 6. Сатри барқарорсозӣ аз сарҳади ОММАВИИ OTP комилан ҷудост
# =============================================================================
class TestPublicOtpCannotTouchTheResetFlow:
    """Регрессия барои ду камбудии ҷиддии дигар.

    ``/auth/otp/request/`` сарҳади ``AllowAny`` аст ва пештар
    ``purpose=password_reset``-ро қабул мекард. Ҳамон як ҷадвал + ҳамон як
    ҷуфти ``target+purpose`` маънои онро дошт, ки сатри ҳамлагар ва сатри
    ҷараёни ҳақиқӣ ЯК чиз буданд.
    """

    def test_public_otp_request_refuses_the_reset_purpose(self, api):
        resp = api.post(
            OTP_REQUEST,
            {"purpose": "password_reset", "channel": "email", "target": "real@example.com"},
            format="json",
        )
        assert resp.status_code == 400
        assert OTPChallenge.objects.count() == 0

    def test_public_otp_verify_cannot_burn_a_real_reset_link(self, api, make_user):
        """Пеш аз ислоҳ бо панҷ рамзи тасодуфӣ истиноди ҳақиқӣ мемурд."""
        make_user("real@example.com")
        cid, token = issued_link(api, "real@example.com")

        # Се кӯшиш кофист: сатили ``otp`` (5/дақ) худаш ба ин тест дахл дорад
        # ва мо на онро, балки ҷудоии purpose-ро месанҷем.
        for _ in range(3):
            resp = api.post(
                OTP_VERIFY,
                {
                    "purpose": "password_reset",
                    "channel": "email",
                    "target": "real@example.com",
                    "code": "000000",
                },
                format="json",
            )
            assert resp.status_code == 400

        assert OTPChallenge.objects.get(pk=cid).attempt_count == 0
        # Истиноди ҳақиқӣ ҳанӯз зинда аст.
        assert (
            api.post(
                CONFIRM,
                {"challenge_id": cid, "token": token, "new_password": NEW_PASSWORD},
                format="json",
            ).status_code
            == 200
        )

    def test_a_stranger_cannot_freeze_the_victim_flow(self, api, make_user):
        """DoS-и абадӣ: як дархост дар ҳар 60 сония ва қурбонӣ ҳеҷ гоҳ нома намегирад."""
        make_user("victim@example.com")

        attack = api.post(
            OTP_REQUEST,
            {"purpose": "password_reset", "channel": "email", "target": "victim@example.com"},
            format="json",
        )
        assert attack.status_code == 400

        cid, _token = issued_link(api, "victim@example.com")
        assert cid  # нома воқеан фиристода шуд

    def test_the_public_endpoint_is_not_an_existence_oracle_either(self, api, make_user):
        """Пеш аз ислоҳ: почтаи мавҷуда 429, мавҷуднабуда 200."""
        make_user("real@example.com")
        issued_link(api, "real@example.com")

        body = {"purpose": "password_reset", "channel": "email"}
        known = api.post(OTP_REQUEST, {**body, "target": "real@example.com"}, format="json")
        django_cache.clear()
        unknown = api.post(OTP_REQUEST, {**body, "target": "ghost@example.com"}, format="json")

        assert known.status_code == unknown.status_code == 400
        assert without_request_id(known.json()) == without_request_id(unknown.json())

    def test_a_six_digit_code_can_never_replace_the_token(self, api, make_user):
        """Регрессия: challenge-и бо коди 6-рақама паролро иваз карда буд.

        Сатр мустақиман сохта мешавад — маҳз ҳамон шакле, ки endpoint-и
        оммавӣ месохт. Ҳатто агар чунин сатр аз ягон роҳи дигар (fixture,
        migration, коди оянда) пайдо шавад, ``confirm`` бояд онро рад кунад:
        вагарна даъвои «энтропияи 256 бит» ба 10^6 бо панҷ кӯшиш меафтад.
        """
        user = make_user("real@example.com")
        challenge = OTPChallenge.objects.create(
            purpose=OTPChallenge.Purpose.PASSWORD_RESET,
            channel=OTPChallenge.Channel.EMAIL,
            target_normalized="real@example.com",
            code_hash=hash_token("286668"),
            expires_at=timezone.now() + timedelta(minutes=5),
            max_attempts=5,
        )

        resp = api.post(
            CONFIRM,
            {
                "challenge_id": str(challenge.pk),
                "token": "286668",
                "new_password": NEW_PASSWORD,
            },
            format="json",
        )

        assert resp.status_code == 401
        assert resp.json()["error"]["code"] == "otp_invalid"
        user.refresh_from_db()
        assert not user.check_password(NEW_PASSWORD)
        # Ва кӯшиш ҳамчун кӯшиши оддии нодуруст ба ҳисоб гирифта шуд.
        assert OTPChallenge.objects.get(pk=challenge.pk).attempt_count == 1


# =============================================================================
# 7. Таҳвил пас аз commit ва кори ЯКХЕЛАи ҳарду роҳ
# =============================================================================
class TestDeliveryIsDeferredAndSymmetric:
    def test_the_mail_leaves_only_after_commit(self, api, make_user):
        """Бе commit нома намеравад — яъне SMTP дигар дар транзаксия нест."""
        make_user("real@example.com")
        mail.outbox.clear()

        resp = api.post(REQUEST, {"email": "real@example.com"}, format="json")

        assert resp.status_code == 200
        assert OTPChallenge.objects.count() == 1
        assert mail.outbox == []  # callback ҳанӯз иҷро нашуд

    def test_both_paths_do_the_same_accounting_work(self, api, make_user, monkeypatch):
        """Роҳи «ҳаст» ва роҳи «нест» ҳамон ҳисобро иҷро кунанд.

        Пештар токен ва hash ТАНҲО барои корбари мавҷуда сохта мешуданд —
        ҳамин фарқ (илова ба SMTP-и синхронӣ) оракли ВАҚТ медод.
        """
        make_user("real@example.com")
        calls: list[int] = []
        original = auth_services.generate_token

        def counting_token(nbytes: int = 32) -> str:
            calls.append(nbytes)
            return original(nbytes)

        monkeypatch.setattr(auth_services, "generate_token", counting_token)

        ask_reset(api, "real@example.com")
        known_calls = list(calls)
        calls.clear()
        django_cache.clear()
        ask_reset(api, "ghost@example.com")

        assert known_calls == calls == [32]


# =============================================================================
# 8. Сиёсат аз settings меояд, на аз код
# =============================================================================
class TestPolicyComesFromSettings:
    def test_ttl_cooldown_and_attempts_follow_settings(self, api, make_user, settings):
        settings.PASSWORD_RESET_TTL_SECONDS = 120
        settings.PASSWORD_RESET_COOLDOWN_SECONDS = 5
        settings.PASSWORD_RESET_MAX_ATTEMPTS = 2
        make_user("real@example.com")

        before = timezone.now()
        cid, _token = issued_link(api, "real@example.com")
        challenge = OTPChallenge.objects.get(pk=cid)

        assert challenge.max_attempts == 2
        assert timedelta(seconds=110) <= challenge.expires_at - before <= timedelta(seconds=130)
        assert challenge.resend_after is not None
        assert challenge.resend_after - before <= timedelta(seconds=15)

    def test_a_broken_value_falls_back_to_the_code_default(self, api, make_user, settings):
        """``TTL=0`` ҳеҷ гоҳ нияти оператор нест — истиноди фавран мурда."""
        settings.PASSWORD_RESET_TTL_SECONDS = 0
        make_user("real@example.com")

        cid, _token = issued_link(api, "real@example.com")

        assert OTPChallenge.objects.get(pk=cid).expires_at > timezone.now() + timedelta(minutes=25)


# =============================================================================
# 9. Throttle — scope-ҳо барои санҷиши ХУДИ лоиҳа намоён бошанд
# =============================================================================
class TestThrottling:
    def test_scopes_are_visible_to_the_project_system_check(self):
        """Регрессия: throttle-и худсохт scope-ро аз ``manage.py check`` пинҳон мекард.

        ``_view_declared_scopes`` scope-ро маҳз аз ``view.throttle_scope``
        мехонад. То ин ислоҳ ду scope-и барқарорсозӣ дар ҳеҷ view эълон
        намешуданд, ``check_throttle_scopes`` онҳоро намедид ва набудани
        калид дар ``DEFAULT_THROTTLE_RATES`` хомӯш мемонд.
        """
        declared = routed_throttle_scopes()

        assert PASSWORD_RESET_SCOPE in declared
        assert PASSWORD_RESET_CONFIRM_SCOPE in declared
        assert missing_throttle_scopes((PASSWORD_RESET_SCOPE, PASSWORD_RESET_CONFIRM_SCOPE)) == ()
        assert check_throttle_scopes() == []

    def test_request_endpoint_returns_429_when_the_bucket_is_empty(self, api, settings, make_user):
        make_user("real@example.com")
        conf = dict(settings.REST_FRAMEWORK)
        rates = dict(conf.get("DEFAULT_THROTTLE_RATES", {}))
        rates[PASSWORD_RESET_SCOPE] = "2/min"
        conf["DEFAULT_THROTTLE_RATES"] = rates
        settings.REST_FRAMEWORK = conf

        statuses = [ask_reset(api, "real@example.com").status_code for _ in range(3)]
        assert statuses == [200, 200, 429]

    def test_confirm_endpoint_returns_429_when_the_bucket_is_empty(self, api, settings, make_user):
        make_user("real@example.com")
        cid, _token = issued_link(api, "real@example.com")
        conf = dict(settings.REST_FRAMEWORK)
        rates = dict(conf.get("DEFAULT_THROTTLE_RATES", {}))
        rates[PASSWORD_RESET_CONFIRM_SCOPE] = "2/min"
        conf["DEFAULT_THROTTLE_RATES"] = rates
        settings.REST_FRAMEWORK = conf

        body = {"challenge_id": cid, "token": "wrong", "new_password": NEW_PASSWORD}
        statuses = [api.post(CONFIRM, body, format="json").status_code for _ in range(3)]
        assert statuses[-1] == 429
        assert api.post(CONFIRM, body, format="json").json()["error"]["code"] == "rate_limited"

    def test_the_two_buckets_are_independent(self, api, settings, make_user):
        """Зинаи confirm набояд зинаи дархостро хомӯш кунад ва баръакс."""
        make_user("real@example.com")
        conf = dict(settings.REST_FRAMEWORK)
        rates = dict(conf.get("DEFAULT_THROTTLE_RATES", {}))
        rates[PASSWORD_RESET_CONFIRM_SCOPE] = "1/min"
        conf["DEFAULT_THROTTLE_RATES"] = rates
        settings.REST_FRAMEWORK = conf

        body = {"challenge_id": "11111111-1111-4111-8111-111111111111", "token": "x"}
        api.post(CONFIRM, {**body, "new_password": NEW_PASSWORD}, format="json")
        assert (
            api.post(CONFIRM, {**body, "new_password": NEW_PASSWORD}, format="json").status_code
            == 429
        )
        # Сатили дархост нахӯрдааст.
        assert ask_reset(api, "real@example.com").status_code == 200

    def test_settings_hold_a_rate_for_both_scopes_by_default(self, settings):
        rates = settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
        assert rates[PASSWORD_RESET_SCOPE]
        assert rates[PASSWORD_RESET_CONFIRM_SCOPE]


# =============================================================================
# 10. Сирр дар log/audit намемонад ва аудит худаш оракл нест
# =============================================================================
class TestSecretsNeverLeak:
    def test_token_appears_in_the_mail_only(self, api, make_user, caplog):
        make_user("real@example.com")
        with caplog.at_level(logging.DEBUG):
            cid, token = issued_link(api, "real@example.com")
            api.post(
                CONFIRM,
                {"challenge_id": cid, "token": token, "new_password": NEW_PASSWORD},
                format="json",
            )

        logged = "\n".join(record.getMessage() for record in caplog.records)
        assert token not in logged
        assert NEW_PASSWORD not in logged

        for event in AuditEvent.objects.all():
            blob = f"{event.entity_label}|{event.old_values}|{event.new_values}|{event.reason}"
            assert token not in blob
            assert NEW_PASSWORD not in blob

    def test_audit_keeps_the_address_masked(self, api, make_user):
        make_user("real@example.com")
        issued_link(api, "real@example.com")

        event = AuditEvent.objects.get(action="auth.password_reset_requested")
        assert event.entity_label == "r***@example.com"
        assert "real@example.com" not in event.entity_label

    def test_audit_cannot_separate_the_existing_from_the_missing(self, api, make_user):
        """Регрессия: ду action-и ҷудогона журналро ба рӯйхати почтаҳо табдил медод.

        ``mask_email_for_audit`` маҳз барои маҳдуд кардани доираи хонандагон
        сохта шуд, вале худи фарқи ``action``/``actor``/``entity_id`` ҳамон
        маълумотро бармегардонд: ҳар корманди дорои ҳуқуқи хондани аудит
        метавонист бо як филтр почтаҳои МАВҶУДАро ҷудо кунад.
        """
        make_user("real@example.com")

        ask_reset(api, "real@example.com")
        django_cache.clear()
        ask_reset(api, "ghost@example.com")

        events = list(AuditEvent.objects.order_by("created_at"))
        assert len(events) == 2
        assert {e.action for e in events} == {"auth.password_reset_requested"}
        assert [e.actor_id for e in events] == [None, None]
        assert [e.entity_id for e in events] == ["", ""]
        assert {e.severity for e in events} == {events[0].severity}
        assert [e.entity_label for e in events] == ["r***@example.com", "g***@example.com"]


# =============================================================================
# Phase 19 — ДУ асоси линк: корманд ва муштарӣ (P0-4)
# =============================================================================
class TestStaffAndCustomerLinkBases:
    """Ҳар шунаванда линки ХУДРО мегирад — ва ҳеҷ кас оракли нав намегирад.

    *** ЧАРО ИН ГУРӮҲ ВУҶУД ДОРАД ***

    ``PASSWORD_RESET_URL_BASE`` то Phase 19 ЯГОНА буд ва ба
    ``/customer/reset-password`` мебурд, дар ҳоле ки саҳифаи барқарорсозӣ
    ТАНҲО дар портали муштарӣ вуҷуд дошт. Яъне соҳиби ширкат, прораб ва
    муҳосиб линке мегирифтанд, ки онҳоро ба кабинети БЕГОНА мебурд — ҷараёни
    онҳо маҳз ҳамон ҷо канда мешуд.

    *** ЧАРО ГУРӮҲ ҲАМОНАНДИИ ҶАВОБРО ҲАМ МЕСАНҶАД ***

    Интихоби асос сервериcт ва аз рӯи ``member_type`` меравад. Ҳар шохаи
    сервер хатари нав меорад: агар корманд ва муштарӣ коди дигар, бадани
    дигар ё ҳатто ШУМОРАИ дигари дархостҳои база мегирифтанд, форма ба абзори
    ҳисобкунии корбар табдил меёфт. Аз ин рӯ ин ҷо ҳам ЛИНК ва ҳам ҶАВОБ
    санҷида мешаванд.
    """

    STAFF_BASE = "https://app.example.com/reset-password"
    PORTAL_BASE = "https://app.example.com/customer/reset-password"

    @pytest.fixture(autouse=True)
    def _bases(self, settings):
        settings.PASSWORD_RESET_URL_BASE = self.STAFF_BASE
        settings.PORTAL_PASSWORD_RESET_URL_BASE = self.PORTAL_BASE

    @staticmethod
    def _customer(company, user):
        from apps.memberships.models import Membership, MemberType

        return Membership.objects.create(
            company=company, user=user, member_type=MemberType.CUSTOMER
        )

    def test_staff_member_gets_the_dashboard_link(self, api, make_company):
        company, owner, _ = make_company("Акме", slug="akme-reset-staff")
        assert company is not None

        mail.outbox.clear()
        response = ask_reset(api, owner.email)

        assert response.status_code == 200
        assert len(mail.outbox) == 1
        assert link_url(mail.outbox[0]).startswith(f"{self.STAFF_BASE}?")

    def test_customer_only_member_gets_the_portal_link(self, api, make_company, make_user):
        company, _owner, _ = make_company("Акме", slug="akme-reset-customer")
        buyer = make_user("buyer@example.com")
        self._customer(company, buyer)

        mail.outbox.clear()
        response = ask_reset(api, buyer.email)

        assert response.status_code == 200
        assert len(mail.outbox) == 1
        assert link_url(mail.outbox[0]).startswith(f"{self.PORTAL_BASE}?")

    def test_a_user_who_is_both_keeps_the_staff_link(self, api, make_company):
        """Корманде, ки ҳамзамон муштарии ширкати ДИГАР аст, кабинети КОРИИ

        худро мегирад. Тартиб ошкоро сабт мешавад: узвияти кормандӣ ҳамеша
        болотар аст, вагарна прораберо, ки дар ширкати дигар хона харидааст,
        барқарорсозӣ ба портали муштарӣ мебурд.

        Узвияти дуюм дар ширкати ДИГАР сохта мешавад: ``uq_membership_company_user``
        ду сатрро барои ҳамон ҷуфт иҷозат намедиҳад, ва маҳз ин ҳолати
        воқеӣ аст — як одам дар ҷои кориаш корманд ва дар ширкати дигар
        харидор мебошад.
        """
        _company, owner, _ = make_company("Акме", slug="akme-reset-both")
        other, _other_owner, _ = make_company("Бинокор", slug="binokor-reset-both")
        self._customer(other, owner)

        mail.outbox.clear()
        ask_reset(api, owner.email)

        assert link_url(mail.outbox[0]).startswith(f"{self.STAFF_BASE}?")

    def test_the_choice_never_leaks_into_the_response(self, api, make_company, make_user):
        """Се роҳ — ЯК ҷавоб. Интихоби асос ба бадан ҳеҷ гоҳ намерасад."""
        company, owner, _ = make_company("Акме", slug="akme-reset-oracle")
        buyer = make_user("buyer2@example.com")
        self._customer(company, buyer)

        staff = ask_reset(api, owner.email)
        django_cache.clear()
        customer = ask_reset(api, buyer.email)
        django_cache.clear()
        unknown = ask_reset(api, "ghost@example.com")

        assert staff.status_code == customer.status_code == unknown.status_code == 200
        assert staff.json() == customer.json() == unknown.json()
        assert set(staff.json().keys()) == {"detail"}


def test_the_two_reset_bases_are_distinct_by_default():
    """Пешфарзи лоиҳа ду асоси ҶУДО дорад — ва кормандӣ ба портал НАМЕБАРАД.

    *** ЧАРО ИН ТЕСТ БЕ FIXTURE-и ``settings`` АСТ ***

    Гурӯҳи боло ҳарду калидро ошкоро мегузорад ва аз ин рӯ вай наметавонад
    камбудии АСЛИРО нишон диҳад: то Phase 19 калид ЯГОНА буд ва пешфарзи он
    (ҳам дар ``base.py``, ҳам дар ``.env.example``)
    ``http://localhost:8081/customer/reset-password`` — яъне ҲАР корманд ба
    кабинети МУШТАРӢ мерафт. Ин ҷо маҳз ҳамон пешфарз санҷида мешавад.
    """
    from django.conf import settings as django_settings

    staff = django_settings.PASSWORD_RESET_URL_BASE
    portal = django_settings.PORTAL_PASSWORD_RESET_URL_BASE
    assert staff != portal
    assert "/customer" not in staff, staff
    assert "/customer" in portal, portal
