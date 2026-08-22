"""``PATCH /auth/me/preferences/`` — ягона роҳи навишти профили ХУДИ корбар.

**Камбудие, ки ин файл мебандад.**

``apps.common.locale.resolve_locale`` зинаи 2-и худро аз
``user.preferred_language`` мегирад, вале ҲЕҶ endpoint онро иваз карда
наметавонист: ``UserSerializer.read_only_fields = fields`` ва ягона ҷои навишт
сабти ном буд. Яъне забони корбар як бор ҳангоми сабти ном муайян мешуд ва то
абад мемонд — ҳам дар CRM, ҳам дар ҳар мактуб ва огоҳиномае, ки берун аз
браузер меравад.

**Ҷони ин маҷмӯа** ду тест аст:

* ``test_a_sensitive_field_is_never_written_through_this_endpoint`` — сарҳади
  нави навишт набояд роҳи пинҳони гирифтани ҳисоби каси дигар шавад;
* ``test_the_new_language_reaches_crm_meta_without_a_locale_parameter`` —
  исботи он ки занҷири зинаи 2 воқеан ЗИНДА аст, на танҳо сутуни база иваз шуд.

Тестҳои боқимонда қарордоди сарҳадро мебанданд ва танҳоӣ метавонанд бо
татбиқи нодуруст ҳам сабз шаванд.
"""

from __future__ import annotations

import pytest

from apps.accounts.serializers import UserSerializer

pytestmark = [pytest.mark.django_db, pytest.mark.api]

PREFERENCES_URL = "/api/v1/auth/me/preferences/"
ENUMS_URL = "/api/v1/crm/meta/enums/"


def _lead_status_labels(response) -> dict[str, str]:
    return {item["value"]: item["label"] for item in response.json()["enums"]["LeadStatus"]}


# =============================================================================
# A) Корбар забони худро воқеан иваз карда метавонад
# =============================================================================
@pytest.mark.parametrize("language", ["ru", "en", "tg"])
def test_the_user_can_switch_to_any_product_language(make_company, auth_client, language):
    """Ҳар се забони маҳсулот аз сарҳад мегузарад ва дар база мемонад."""
    company, owner, _ = make_company("Acme", slug="acme")
    assert owner.preferred_language == "tg"

    response = auth_client(owner, company).patch(
        PREFERENCES_URL, {"preferred_language": language}, format="json"
    )

    assert response.status_code == 200, response.content
    # Ҷавоб ҳолати ВОҚЕИИ сабтро нишон медиҳад, на баданеро, ки мизоҷ фиристод.
    assert response.json()["user"]["preferred_language"] == language
    owner.refresh_from_db()
    assert owner.preferred_language == language


# =============================================================================
# B) Валидатсия — локали ношинос РАД мешавад
# =============================================================================
@pytest.mark.parametrize("bad", ["de", "zz", "", "ru-RU", "TG"])
def test_an_unknown_locale_is_rejected_with_400(make_company, auth_client, bad):
    """Ин сарҳад ``normalize_locale``-и хомӯш НЕСТ — ин ҷо интихоби ОШКОР сабт мешавад.

    ``resolve_locale`` рамзи бадро нодида мегирад ва ба зинаи навбатӣ мегузарад,
    зеро он ҷо ҷои ҚАРОР аст. Ин ҷо баръакс ҷои НАВИШТ аст: сабт кардани ``de``
    (ё ҳатто ``ru-RU``, дар ҳоле ки сутун 2 ҳарф аст) маънои маълумоти вайрон
    дар базаро дошт, ва камбудӣ моҳҳо пас — дар мактуби бе тарҷума — ошкор мешуд.
    """
    company, owner, _ = make_company("Acme", slug="acme")

    response = auth_client(owner, company).patch(
        PREFERENCES_URL, {"preferred_language": bad}, format="json"
    )

    assert response.status_code == 400, response.content
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert {item["field"] for item in error["details"]} == {"preferred_language"}
    owner.refresh_from_db()
    assert owner.preferred_language == "tg"


def test_a_payload_without_any_known_preference_is_rejected(make_company, auth_client):
    """``200 OK``-и «ҳеҷ чиз нашуд» ҷавоби ДУРӮҒ аст — ниг. docstring-и serializer."""
    company, owner, _ = make_company("Acme", slug="acme")

    response = auth_client(owner, company).patch(PREFERENCES_URL, {}, format="json")

    assert response.status_code == 400, response.content
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert error["details"][0]["code"] == "no_known_preference"


# =============================================================================
# C) АМНИЯТ — муҳимтарин қисми ин файл
# =============================================================================
def test_a_sensitive_field_is_never_written_through_this_endpoint(make_company, auth_client):
    """Сарҳади нав набояд роҳи пинҳони гирифтани ҳисоб ё баланд бардоштани ҳуқуқ шавад.

    Ҳамлаи воқеӣ маҳз ҳамин шакл дорад: дархости ҚОНУНӢ (ивази забон) бо чанд
    калиди изофӣ дар ҳамон бадан. Агар навишт аз рӯйхати МАНЪ кор мекард (ё
    агар касе ``UserSerializer``-ро навишташаванда мекард), ин бадан ҳисоби
    корбарро ба почтаи ҳамлагар мебаст, ӯро корманди платформа мекард ва
    почтаро «тасдиқшуда» эълон мекард — ва ҷавоб ``200 OK`` мебуд.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    original_email = owner.email

    response = auth_client(owner, company).patch(
        PREFERENCES_URL,
        {
            "preferred_language": "ru",
            "email": "attacker@evil.tld",
            "is_staff": True,
            "is_superuser": True,
            "is_active": False,
            "email_verified_at": "2020-01-01T00:00:00Z",
            "password": "pwned",
        },
        format="json",
    )

    assert response.status_code == 200, response.content
    owner.refresh_from_db()
    # Забон — ягона чизе, ки иваз шуд.
    assert owner.preferred_language == "ru"
    assert owner.email == original_email
    assert owner.is_staff is False
    assert owner.is_superuser is False
    assert owner.is_active is True
    assert owner.email_verified_at is None
    assert owner.check_password("pwned") is False
    # Ҷавоб низ набояд «гӯё иваз шуд» нишон диҳад.
    assert response.json()["user"]["email"] == original_email


def test_a_payload_of_only_sensitive_fields_fails_loudly(make_company, auth_client):
    """Кӯшиши софи баланд бардоштани ҳуқуқ ``400`` мегирад, на ``200``-и хомӯш."""
    company, owner, _ = make_company("Acme", slug="acme")
    original_email = owner.email

    response = auth_client(owner, company).patch(
        PREFERENCES_URL, {"email": "attacker@evil.tld", "is_staff": True}, format="json"
    )

    assert response.status_code == 400, response.content
    owner.refresh_from_db()
    assert owner.email == original_email
    assert owner.is_staff is False


def test_the_read_serializer_stays_read_only():
    """``UserSerializer`` дар даҳҳо ҷавоб render мешавад — вай бояд ХОНИШ монад.

    Ин тест сохторист, на рафторӣ: он ҷилавгирӣ мекунад аз «ҳалли осон»-и
    оянда — илова кардани ``preferred_language`` ба рӯйхати навишти ҳамон
    serializer. Он гоҳ ҳар view-и оянда, ки ``UserSerializer(instance,
    data=...)`` менависад, роҳи навишти пинҳон мегирифт.
    """
    meta = UserSerializer.Meta
    assert list(meta.read_only_fields) == list(meta.fields)
    assert all(field.read_only for field in UserSerializer().fields.values())


def test_the_endpoint_requires_authentication(api):
    """Корбари беном — ``401``, на ``403`` ва на ``200``."""
    response = api.patch(PREFERENCES_URL, {"preferred_language": "ru"}, format="json")

    assert response.status_code == 401, response.content
    assert response.json()["error"]["code"] == "authentication_required"


def test_the_endpoint_is_patch_only(make_company, auth_client):
    """``POST``/``PUT``/``DELETE`` роҳ надоранд — қарордод танҳо навсозии ҚИСМӢ аст."""
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    for method in ("post", "put", "delete"):
        response = getattr(client, method)(
            PREFERENCES_URL, {"preferred_language": "ru"}, format="json"
        )
        assert response.status_code == 405, (method, response.content)


# =============================================================================
# D) Занҷири зинаи 2 — исботи он ки ин навишт ВОҚЕАН кор мекунад
# =============================================================================
@pytest.mark.parametrize(
    ("language", "label"),
    [("ru", "Новый"), ("en", "New"), ("tg", "Нав")],
)
def test_the_new_language_reaches_crm_meta_without_a_locale_parameter(
    make_company, auth_client, language, label
):
    """Пас аз навсозӣ ``/crm/meta/enums/`` БЕ ``?locale=`` забони НАВРО медиҳад.

    Бе ин тест маҷмӯа метавонист сабз бошад, дар ҳоле ки танҳо як сутуни база
    иваз мешуд ва ҳеҷ як истеъмолкунанда онро намедид. Маҳз ҳамин занҷир —
    ``PATCH`` -> ``user.preferred_language`` -> зинаи 2-и ``resolve_locale`` —
    сабаби мавҷудияти ин сарҳад аст.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    updated = client.patch(PREFERENCES_URL, {"preferred_language": language}, format="json")
    assert updated.status_code == 200, updated.content

    response = client.get(ENUMS_URL)
    assert response.status_code == 200, response.content
    assert _lead_status_labels(response)["new"] == label
