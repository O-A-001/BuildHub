"""Занҷири дарвозаи ПЛАТФОРМА — комилан ҷудо аз ``HasActiveCompany``.

*** ЧАРО ЗАНҶИРИ ДУЮМ, НА МЕРОС АЗ ``HasActiveCompany`` ***

``HasActiveCompany`` ҳатман контексти ширкатро талаб мекунад
(``resolve_request_tenant`` → ``CompanyRequired``). Super admin-и платформа
ҳеҷ ширкате надорад ва набояд дошта бошад — яъне мерос гирифтан аз он ду роҳи
бад мемонд: ё ба super admin узвияти сохта додан (ва бо ҳамин ӯро ба tenant
бастан), ё дар ``HasActiveCompany`` истисно кушодан (ва бо ҳамин дарвозаи
ҳамаи 300 endpoint-и дохилиро суст кардан). Ҳарду ғайриқобили қабуланд.

*** СЕ ФАРҚИ ҲАЛКУНАНДА АЗ ``HasPermission`` ***

1. **Набудани узвият 404 медиҳад, на 403.** Мавҷудияти ``/api/v1/platform/**``
   набояд ба корбари оддӣ маълум шавад: 403 ба скрипт мегӯяд «ин ҷо чизе ҳаст,
   кӯшишро давом деҳ», 404 ҳеҷ чиз намегӯяд.
2. **2FA ҳатмист.** Панели платформа ба ҳамаи муштариён дастрасӣ дорад;
   парол танҳо барои он кофӣ нест. Ин талабот МАҲЗ ба ``/platform/**`` дахл
   дорад ва login-и муқаррариро намешиканад.
3. **View-и бе эълони иҷозат РАД мешавад.** ``HasPermission`` доми
   ``if not code: return True`` дорад (``permissions_drf.py:120``) — барои
   API-и дохилӣ он қобили таҳаммул аст (``HasActiveCompany`` аллакай
   гузаштааст), вале дар платформа ҳамон сатр як view-и фаромӯшшударо ба
   дари кушода барои ҳар се нақш табдил медод. Ин ҷо fail-CLOSED аст.
"""

from __future__ import annotations

from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.common import exceptions as err

from . import errors_platform as perr
from .constants import PLATFORM_PERMISSIONS, PlatformPermission

#: Атрибути кэши узвият дар ``request`` — то се синфи занҷир як маротиба
#: ба база раванд.
MEMBERSHIP_ATTR = "platform_membership"


def resolve_platform_membership(request):
    """Узвияти ЗИНДАи платформаи корбар (ё ``None``), бо кэш дар ``request``.

    Кэш дар атрибути дархост нигоҳ дошта мешавад, на дар синфи permission:
    объекти permission метавонад дар як дархост чанд бор сохта шавад ва кэши
    сатҳи синф байни дархостҳо мемонд — доми классикии «як бор super admin
    шудӣ, то restart super admин мемонӣ».
    """
    if hasattr(request, MEMBERSHIP_ATTR):
        return getattr(request, MEMBERSHIP_ATTR)

    from .models import PlatformMembership

    user = getattr(request, "user", None)
    membership = None
    if user is not None and getattr(user, "is_authenticated", False):
        membership = PlatformMembership.objects.filter(
            user=user, is_active=True, revoked_at__isnull=True
        ).first()
    setattr(request, MEMBERSHIP_ATTR, membership)
    return membership


def has_confirmed_totp(user) -> bool:
    """Оё корбар дастгоҳи 2FA-и ТАСДИҚШУДА дорад."""
    device = getattr(user, "totp_device", None)
    return bool(device is not None and device.confirmed)


def role_permissions(role: str) -> tuple[str, ...]:
    """Кодҳои нақш. Нақши ношинос → кортеҷи холӣ (fail-closed)."""
    return PLATFORM_PERMISSIONS.get(role, ())


class IsPlatformStaff(BasePermission):
    """Дарвозаи асосии ``/api/v1/platform/**``. Аз ``HasActiveCompany`` мерос НАМЕГИРАД.

    Се шарт, ҳамаашон ҳатмӣ ва ҳамаашон fail-closed:

    1. корбар аутентификатсияшуда — вагарна ``authentication_required`` (401);
    2. узвияти зиндаи платформа — вагарна ``not_found`` (404, НЕ 403);
    3. 2FA-и тасдиқшуда — вагарна ``platform_mfa_required`` (403).
    """

    def has_permission(self, request, view) -> bool:
        user = getattr(request, "user", None)
        if user is None or not getattr(user, "is_authenticated", False):
            raise err.AuthenticationRequired()

        membership = resolve_platform_membership(request)
        if membership is None:
            # 404 қасдан: ниг. банди 1-и docstring-и модул.
            raise err.NotFound()

        if not has_confirmed_totp(user):
            raise perr.PlatformMfaRequired()
        return True


class HasPlatformPermission(IsPlatformStaff):
    """``IsPlatformStaff`` + санҷиши коди мушаххаси ``platform.*``.

    Коди зарурӣ аз се манбаъ гирифта мешавад (аз мушаххас ба умумӣ) — ҳамон
    шакли ``HasPermission``, то муаллифи view чизи навро ёд нагирад:

    1. ``view.get_required_platform_permission(request)``;
    2. ``view.required_platform_permissions`` — ``{action: code}`` бо калиди
       ``"default"``;
    3. ``view.required_platform_permission`` — сатри оддӣ.

    Агар ҳеҷ кадоме эълон нашуда бошад, дархост РАД мешавад.
    """

    def _required_code(self, request, view) -> str | None:
        if hasattr(view, "get_required_platform_permission"):
            return view.get_required_platform_permission(request)
        mapping = getattr(view, "required_platform_permissions", None)
        if isinstance(mapping, dict):
            action = getattr(view, "action", None)
            return (mapping.get(action) if action else None) or mapping.get("default")
        return getattr(view, "required_platform_permission", None)

    def has_permission(self, request, view) -> bool:
        super().has_permission(request, view)

        code = self._required_code(request, view)
        if not code:
            # Fail-CLOSED: банди 3-и docstring-и модул.
            raise err.PermissionDenied(details={"reason": "platform_permission_not_declared"})

        membership = getattr(request, MEMBERSHIP_ATTR)
        granted = role_permissions(membership.role)
        if not granted:
            raise perr.PlatformRoleInvalid(details={"role": membership.role})

        # ``platform.access`` дарвозаи УМУМИИ панел аст ва ҳар коди дигар
        # танҳо ба болои он маъно дорад. Санҷиши ҷудогона қасдан аст: нақше,
        # ки бо хатогӣ ``company_view``-ро гирад, вале ``access``-ро не,
        # набояд ба панел роҳ ёбад.
        if PlatformPermission.ACCESS not in granted:
            raise perr.PlatformAccessDenied(
                details={"required_permission": PlatformPermission.ACCESS, "role": membership.role}
            )
        if code not in granted:
            raise perr.PlatformAccessDenied(
                details={"required_permission": code, "role": membership.role}
            )
        return True


class BlocksImpersonatedWrites(BasePermission):
    """Дарвозаи READ-ONLY-и сессияи дастгирӣ дар қабати DRF (§19).

    *** ТАВСИЯ ОИД БА ҶОЙИ ВАСЛ ***

    Ҷои ДУРУСТи ин дарвоза ``REST_FRAMEWORK["DEFAULT_PERMISSION_CLASSES"]``
    аст — он гоҳ ҳар view-и лоиҳа онро мегирад ва ҳеҷ endpoint-и нав
    фаромӯш намешавад. Он файл дар ин мавҷ соҳиби агенти дигар аст, бинобар
    ин синф ин ҷо тайёр меистад.

    **Middleware вариант НЕСТ.** Аутентификатсияи JWT дар қабати DRF иҷро
    мешавад (пас аз ҳамаи middleware-ҳо), яъне дар middleware ``request.auth``
    ҳанӯз вуҷуд надорад ва claim-и ``impersonated`` дида намешавад. Роҳи
    ягонаи глобалии дар ин мавҷ ДАСТРАС маҳз қабати аутентификатсия аст ва
    он аллакай кор мекунад: ``authn_hooks.verify_support_session`` ҳамон
    санҷишро барои ҳар токени дорои ``support_session_id`` иҷро мекунад
    (``CompanyJWTAuthentication`` ӯро даъват мекунад). Яъне ҳимоя ҲОЗИР
    фаъол аст ва ин синф қабати дуюми ошкор барои view-ҳои мушаххас мемонад.
    """

    def has_permission(self, request, view) -> bool:
        from .services_support import enforce_impersonation_guard

        enforce_impersonation_guard(request, getattr(request, "auth", None))
        return True


class ReadOnlyPlatformPermission(HasPlatformPermission):
    """Ҳамон дарвоза, вале ҳар методи ғайри-SAFE фавран рад мешавад.

    Барои view-ҳои ҳисоботӣ, ки набояд ҳеҷ гоҳ навиштан қабул кунанд.
    """

    def has_permission(self, request, view) -> bool:
        super().has_permission(request, view)
        if request.method not in SAFE_METHODS:
            raise err.PermissionDenied(details={"reason": "read_only_endpoint"})
        return True
