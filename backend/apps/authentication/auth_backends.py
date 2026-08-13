"""DRF authentication: SimpleJWT + session-revocation + active-user checks.

The access token may carry a ``company_id`` claim (set at company selection);
``resolve_request_tenant`` reads it. A ``session_id`` claim ties the access
token to a ``UserSession`` so revoking a session (logout, password change,
suspension) immediately invalidates outstanding access tokens on next request.

*** ДУ ЭЪТИМОДНОМА, ЯК ҚАБАТИ TENANT (Phase 12) ***

Аз Phase 12 сар карда сарҳади дуюм пайдо шуд: ``Authorization: ApiKey …``
барои интегратсияҳои МОШИНӢ (``/api/ext/v1/**``). Ҳарду синф дар
``DEFAULT_AUTHENTICATION_CLASSES`` меистанд ва бо ҳам БАРХӮРД НАМЕКУНАНД:
ҳар кадом ба калимаи калидии сарлавҳаи ХУДАШ вокуниш медиҳад ва ҳангоми
надидани он ``None`` бармегардонад (яъне DRF ба синфи навбатӣ мегузарад).

Тартиб маънодор аст: JWT АВВАЛ мемонад, зеро 99% дархостҳо аз мизи корӣ
меоянд ва набояд аз як санҷиши иловагӣ гузаранд.
"""

from __future__ import annotations

import logging
from collections.abc import Iterator, Mapping
from typing import Any

from django.conf import settings
from django.utils import timezone
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed

from apps.common import exceptions as err
from apps.common.utils import client_ip, verify_token

log = logging.getLogger("buildhub.auth")

__all__ = ["ApiKeyAuthentication", "ApiKeyPrincipal", "CompanyJWTAuthentication"]


class CompanyJWTAuthentication(JWTAuthentication):
    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None
        user, token = result
        session_id = token.get("session_id")
        if session_id:
            from .models import UserSession

            session = UserSession.objects.filter(id=session_id).first()
            if session is None or not session.is_active:
                raise AuthenticationFailed("Session revoked.", code="authentication_required")

        # --- сессияи дастгирӣ (Phase 11.17) ---------------------------------
        # Токени impersonation ``user_id``-и корбари ҲАДАФро мебарад, бинобар
        # ин санҷиши ``UserSession``-и боло барои он кофӣ НЕСТ: сессияи
        # дастгирӣ мӯҳлати ХУДРО дорад (≤ 60 дақ.) ва режими танҳо-хониш.
        # Тамоми қоида дар ``apps.platform_admin`` мемонад — ин ҷо танҳо
        # даъват. Import-и дохилӣ қасдан: агар апп-и платформа насб набошад,
        # аутентификатсия набояд бо ``ImportError`` афтад.
        if token.get("support_session_id"):
            try:
                from apps.platform_admin.authn_hooks import verify_support_session
            except ImportError as exc:  # pragma: no cover — деплойи бе платформа
                raise AuthenticationFailed(
                    "Support session unavailable.", code="authentication_required"
                ) from exc
            verify_support_session(request, token)
        return user, token


# =============================================================================
# Phase 12: аутентификатсия бо калиди API
# =============================================================================
class ApiKeyPrincipal(Mapping):
    """``request.auth`` барои дархости бо калид — ``Mapping``, на объекти оддӣ.

    *** ЧАРО МАҲЗ ``Mapping`` ***

    ``apps/common/tenancy.py::_company_id_from_token`` ягона ҷоест, ки tenant-ро
    аз эътимоднома мегирад ва он ``request.auth.get("company_id")`` мехонад —
    зеро токени SimpleJWT Mapping-монанд аст. Агар ин ҷо объекти дилхоҳ
    бармегашт, ``_company_id_from_token`` хомӯшона ``None`` медод ва ҳар
    дархости бо калид ба ``company_required`` меафтод. Бо ``Mapping`` қабати
    tenant БЕ ЯГОН ТАҒЙИР кор мекунад — ва маҳз ҳамин ҷои аз ҳама хатарноки
    «тағйири хурд дар файли муштарак» пӯшида мешавад.

    Се калид ва на бештар: ``company_id``, ``api_key_id``, ``scopes``. Сирр
    ва ҳатто префикс ин ҷо НЕСТ — ``request.auth`` ба log-ҳо ва ба
    контексти хато мерасад.
    """

    __slots__ = ("_data", "api_key")

    def __init__(self, api_key) -> None:
        self.api_key = api_key
        self._data: dict[str, Any] = {
            "company_id": str(api_key.company_id),
            "api_key_id": str(api_key.pk),
            "scopes": tuple(api_key.scopes or ()),
        }

    def __getitem__(self, key: str) -> Any:
        return self._data[key]

    def __iter__(self) -> Iterator[str]:
        return iter(self._data)

    def __len__(self) -> int:
        return len(self._data)

    def __repr__(self) -> str:  # pragma: no cover — намоиши хидматӣ
        return f"ApiKeyPrincipal(api_key_id={self._data['api_key_id']})"


class ApiKeyAuthentication(BaseAuthentication):
    """``Authorization: ApiKey bh_live_<prefix>.<secret>``.

    *** ЯК ``SELECT`` ВА МУҚОИСАИ ВАҚТИ ДОИМӢ ***

    Ҷустуҷӯ бо ``prefix``-и ОШКОР меравад (майдони ``unique``), сипас сирр бо
    ``verify_token`` (``hmac.compare_digest``) санҷида мешавад. Ҳамин тартиб
    ҳам сарбориро O(1) нигоҳ медорад, ҳам ҳамлаи вақтиро мебандад.

    *** ТАРТИБИ САНҶИШҲО МУҲИМ АСТ ***

    Аввал СИРР, баъд ҳолат. Агар аввал ҳолат санҷида мешуд, фиристандаи бе
    сирр метавонист бо префикси тахминӣ фарқи ``api_key_revoked`` ва
    ``api_key_invalid``-ро бубинад — яъне оракули «оё чунин калид вуҷуд
    дошт?».

    *** КАЛИД ҲЕҶ ГОҲ ДАР LOG ***

    Дар ин синф ҳеҷ ``log`` -и муваффақият вуҷуд надорад ва ҳеҷ шохаи хато
    сатри хом (ё ҳатто префикси онро) ба паём намегузорад. Тести ошкор:
    ``tests/test_integrations_api_keys.py::test_api_key_never_appears_in_logs``.
    """

    keyword = "ApiKey"

    def authenticate(self, request):
        raw = self._raw_credential(request)
        if raw is None:
            # Сарлавҳаи дигар (ё умуман нест) — навбат ба синфи дигар. Ин ҷо
            # ``None`` ҲАТМИСТ: истисно партофтан JWT-ро мешикаст.
            return None

        self._require_external_boundary(request)
        prefix, secret = self._split(raw)
        if not prefix or not secret:
            raise err.ApiKeyInvalid()

        from apps.integrations.models import ApiKey, ApiKeyStatus

        key = (
            ApiKey.objects.select_related("membership", "membership__user")
            .filter(prefix=prefix)
            .first()
        )
        if key is None or not verify_token(secret, key.secret_hash):
            raise err.ApiKeyInvalid()

        if key.status == ApiKeyStatus.REVOKED:
            raise err.ApiKeyRevoked()
        if key.status == ApiKeyStatus.EXPIRED or key.is_expired:
            raise err.ApiKeyExpired()
        if not key.is_usable:  # pragma: no cover — шохаи муҳофизатӣ
            raise err.ApiKeyInvalid()

        user = key.membership.user
        if user is None or not user.is_active:
            raise err.AccountInactive()

        self._touch(key, request)
        return user, ApiKeyPrincipal(key)

    def authenticate_header(self, request) -> str:
        return self.keyword

    # --- ҷузъҳо --------------------------------------------------------------
    @staticmethod
    def _require_external_boundary(request) -> None:
        """Калид ТАНҲО дар ``/api/ext/v1/`` кор мекунад.

        *** ЧАРО ИН САНҶИШ ҲАЁТӢ АСТ ***

        Синф дар ``DEFAULT_AUTHENTICATION_CLASSES`` меистад, яъне ба ҲАР
        endpoint-и система расида метавонад. Бе ин дарвоза як калиди
        ``crm.read`` метавонист сарлавҳаи худро ба ``/api/v1/finance/…``
        фиристад ва он ҷо кор мекард: сарҳади дохилӣ ``HasApiKeyScope``-ро
        НАДОРАД ва танҳо RBAC-и узвиятро месанҷад — яъне тамоми системаи
        доираҳо як қадам паҳлӯ карда мешуд ва калид ба ҳамаи ҳуқуқи корбар
        мерасид. Ин ҷо маҳз ҳамон роҳ баста мешавад.

        ``details.reason`` оракул НЕСТ: он дар бораи мавҷудияти калид ҳеҷ чиз
        намегӯяд ва ҳатто пеш аз хондани база бармегардад — вай танҳо ба
        соҳиби интегратсия мегӯяд, ки суроғаи нодуруст интихоб кардааст.
        """
        prefixes = tuple(
            getattr(settings, "API_KEY_ALLOWED_PATH_PREFIXES", ("/api/ext/v1/",)) or ()
        )
        path = str(getattr(request, "path", "") or "")
        if not any(path.startswith(prefix) for prefix in prefixes):
            raise err.ApiKeyInvalid(details={"reason": "external_boundary_only"})

    def _raw_credential(self, request) -> str | None:
        """Қимати хоми сарлавҳа, агар он маҳз ``ApiKey`` бошад."""
        parts = get_authorization_header(request).split()
        if not parts or parts[0].lower() != self.keyword.lower().encode():
            return None
        if len(parts) != 2:
            raise err.ApiKeyInvalid()
        try:
            return parts[1].decode("utf-8")
        except UnicodeError:
            raise err.ApiKeyInvalid() from None

    @staticmethod
    def _split(raw: str) -> tuple[str, str]:
        """``bh_live_<prefix>.<secret>`` → ``(prefix, secret)``.

        Тамғаи муҳит (``bh_live_``/``bh_test_``) дар база нигоҳ дошта
        НАМЕШАВАД: он танҳо барои ОДАМ аст, то калиди санҷишӣ дар як нигоҳ аз
        калиди воқеӣ фарқ кунад. Аз ин рӯ он ин ҷо бурида мешавад ва ҷустуҷӯ
        бо префикси тоза меравад — вагарна ивази номи муҳит дар танзимот
        ҳамаи калидҳои мавҷударо мешикаст.
        """
        head, _, secret = raw.partition(".")
        for label in _environment_labels():
            if head.startswith(label):
                head = head[len(label) :]
                break
        return head, secret

    @staticmethod
    def _touch(key, request) -> None:
        """``last_used_at``/``last_used_ip`` — ЯК ``UPDATE``, на дар ҳар дархост.

        Ду қоида:

        1. **Бе ``SELECT`` ва бе қулф.** Сатр аллакай дар даст аст ва навсозӣ
           тавассути ``QuerySet.update()`` меравад — ҳеҷ ``select_for_update``,
           ҳеҷ хониши такрорӣ. (``F()`` ин ҷо маъно надорад: вақт ва IP
           қиматҳои МУТЛАҚанд, на афзоиш — ҳамон мақсади «бе read-modify-write»
           бо як ``UPDATE`` ба даст меояд.)
        2. **На дар ҳар дархост.** Бе фосила ҳар ``GET``-и танҳо-хониш ба як
           навиштани база табдил меёфт ва интегратсияи серкор ҷадвалро
           қулфбандӣ мекард. Фосила аз ``API_KEY_LAST_USED_INTERVAL_SECONDS``
           меояд; дақиқии «кай охирин бор истифода шуд» то як дақиқа комилан
           кофист.

        Нокомии навсозӣ ҳеҷ гоҳ дархостро намешиканад: ин телеметрия аст.
        """
        interval = int(getattr(settings, "API_KEY_LAST_USED_INTERVAL_SECONDS", 60))
        now = timezone.now()
        last = key.last_used_at
        if last is not None and (now - last).total_seconds() < interval:
            return
        from apps.integrations.models import ApiKey

        # Сатри холӣ барои ``GenericIPAddressField`` қимати НОДУРУСТ аст
        # (Postgres ``inet`` онро рад мекунад), бинобар ин ``None`` меравад.
        ip = client_ip(request) or None
        try:
            ApiKey.objects.filter(pk=key.pk).update(last_used_at=now, last_used_ip=ip)
        except Exception:  # pragma: no cover — телеметрия ҳеҷ гоҳ ҷавобро намешиканад
            log.warning("api_key_touch_failed", extra={"event": "api_key_touch_failed"})


def _environment_labels() -> tuple[str, ...]:
    """Тамғаҳои эътирофшавандаи муҳит — ҳарду ҲАМЕША қабул мешаванд.

    Сервер калидро бо тамғаи муҳити ҶОРӢ месозад, вале ҳангоми ХОНДАН ҳарду
    қабул мешаванд: вагарна нусхабардории базаи production ба stage ҳамаи
    калидҳоро якбора мешикаст ва сабаби он аз log маълум намешуд.
    """
    live = str(getattr(settings, "API_KEY_PREFIX_LIVE", "bh_live_"))
    test = str(getattr(settings, "API_KEY_PREFIX_TEST", "bh_test_"))
    return (live, test)
