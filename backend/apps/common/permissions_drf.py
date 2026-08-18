"""DRF permission classes enforcing tenant context + RBAC.

These raise ``AppError`` subclasses (rendered by the exception handler with a
stable code) instead of returning False, so clients get precise codes like
``company_required`` / ``membership_inactive`` / ``permission_denied``.

*** ДАРВОЗАИ ЯГОНАИ МУШТАРӢ (Phase 9) ***

Аз Phase 9 сар карда, як ``Membership`` метавонад ба МУШТАРӢ тааллуқ дошта
бошад (``member_type="customer"``). Муштарӣ ҳамон корбар ва ҳамон tenant аст,
бинобар ин ҳар endpoint-и дохилӣ бе дарвозаи ошкор барои ӯ КУШОДА мебуд.

Дарвоза маҳз дар ``HasActiveCompany`` меистад — ва на дар ҷои дигар:
``HasPermission`` (ва тавассути он амалан ҳамаи viewset-ҳои дохилӣ) аз он мерос
мегирад, бинобар ин як санҷиш тамоми API-и дохилиро мепӯшонад. View-и
истисно бояд ошкоро ``allow_customer_membership = True`` эълон кунад.

Акси он низ ҳатмист: ``IsCustomerMembership`` корманди оддиро ба портали
муштарӣ РОҲ НАМЕДИҲАД. Ду тарафи як дарвоза — то «фаромӯш кардани» яке аз
онҳо дар review намоён бошад.
"""

from __future__ import annotations

from rest_framework.permissions import BasePermission

from . import exceptions as err


class IsAuthenticated(BasePermission):
    def has_permission(self, request, view) -> bool:
        if not getattr(request, "user", None) or not request.user.is_authenticated:
            raise err.AuthenticationRequired()
        return True


class HasActiveCompany(BasePermission):
    """Require a resolved, active company + active membership on the request."""

    #: Оё ХУДИ синфи permission узвияти муштариро қабул мекунад. View низ
    #: метавонад ҳамин ном бо ``True`` эълон кунад — ҳарду манбаъ санҷида
    #: мешаванд, то истисно ё дар синф ё дар view ОШКОР навишта шавад.
    allow_customer_membership: bool = False

    def has_permission(self, request, view) -> bool:
        if not getattr(request, "user", None) or not request.user.is_authenticated:
            raise err.AuthenticationRequired()
        # Authoritative tenant resolution for API/JWT requests (idempotent).
        from .tenancy import resolve_request_tenant

        resolve_request_tenant(request)
        if getattr(request, "company", None) is None:
            raise err.CompanyRequired()
        membership = getattr(request, "membership", None)
        if membership is None:
            raise err.MembershipRequired()
        if not membership.is_active:
            raise err.MembershipInactive()
        self._check_member_type(request, view, membership)
        return True

    def _check_member_type(self, request, view, membership) -> None:
        """Дарвозаи ``member_type`` — узвияти муштарӣ ба API-и дохилӣ роҳ надорад.

        ``getattr`` бо пешфарзи ``False`` истифода мешавад, то ҳар view-и
        мавҷуда (ки чунин атрибут надорад) худ ба худ ПӮШИДА бошад — қоидаи
        «пешфарз рад кун».
        """
        from apps.memberships.models import MemberType

        if membership.member_type != MemberType.CUSTOMER:
            return
        allowed = self.allow_customer_membership or getattr(
            view, "allow_customer_membership", False
        )
        if not allowed:
            raise err.CustomerAccessDenied()


class IsCustomerMembership(HasActiveCompany):
    """Тарафи МУҚОБИЛ: танҳо узвияти муштарӣ — корманд рад мешавад.

    View-ҳои ``/api/v1/portal/…`` маҳз ҳаминро истифода мебаранд, ба ҷуз СЕ
    роҳи пеш-аз-узвият, ки ``AllowAny``-анд: ``auth/login/``, ``auth/activate/``
    ва ``auth/refresh/`` (``PortalRefreshView`` инчунин
    ``authentication_classes = []`` дорад ва ба ҷои дарвозаи DRF cookie-и
    refresh + CSRF-и порталро месанҷад). Рӯйхати пурра дар
    ``apps/portal/urls.py``.

    Иҷозатҳои RBAC ин ҷо санҷида НАМЕШАВАНД: муштарӣ ҳеҷ иҷозати дохилӣ
    надорад ва дастрасии ӯ бо ЭГАДОРӢ (ownership-и ``CustomerProfile``) ҳал
    мешавад — ниг. эзоҳи ``ROLE_TEMPLATES["customer"]`` дар
    ``apps/permissions/constants.py``.
    """

    #: Ин синф худаш истиснои дарвозаи боло аст.
    allow_customer_membership = True

    def has_permission(self, request, view) -> bool:
        super().has_permission(request, view)
        from apps.memberships.models import MemberType

        membership = request.membership
        if membership.member_type != MemberType.CUSTOMER:
            raise err.CustomerAccessDenied(
                "Ин бахш танҳо барои муштариён аст.",
                details={"required_member_type": MemberType.CUSTOMER.value},
            )
        return True


class HasPermission(HasActiveCompany):
    """Resolve the required permission code from the view and check RBAC.

    *** КОДИ ХОЛӢ = ГЕЙТ ДАР SERVICE, НА «ДАРВОЗАИ КУШОДА» ***

    Вақте ``_required_code`` ``None`` бармегардонад, ин синф иҷозат медиҳад.
    Ин НАМУНАИ ҚАСДАН аст ва на фолбэки фаромӯшшуда: якчанд endpoint қоидаи
    худро бо ЯК коди собит ифода карда наметавонанд — масалан
    ``compliance``-и «маълумоти ХУДАМ» (бе иҷозат) бар зидди «маълумоти
    ширкат» (бо иҷозат), ё ``crm``-и import/export. Онҳо ошкоро
    ``get_required_permission`` эълон мекунанд ва гейтро ба қабати service
    мебаранд, ки он ҷо ҳам scope ва ҳам ЭГАДОРӢ дастрас аст.

    Хатари ин намуна аз он аст, ки ФАРОМӮШИИ содда (viewset бе
    ``required_permissions``) ҳамон роҳро мегирад ва хомӯшона кушода мемонад.
    Аз ҳамин сабаб инвариант бо ТЕСТ баста шудааст, на бо ``raise`` ин ҷо:
    ``tests/test_permission_gate_coverage.py`` тамоми URLconf-ро мегардад ва
    талаб мекунад, ки ҳар (view, action)-и расидашаванда ё коди ошкор дошта
    бошад, ё дар allowlist-и ошкори «гейт дар service» номбар шавад.
    """

    def _required_code(self, request, view) -> str | None:
        if hasattr(view, "get_required_permission"):
            return view.get_required_permission(request)
        perms = getattr(view, "required_permissions", None)
        if isinstance(perms, dict):
            return perms.get(getattr(view, "action", None)) or perms.get("default")
        return getattr(view, "required_permission", None)

    def has_permission(self, request, view) -> bool:
        super().has_permission(request, view)
        code = self._required_code(request, view)
        if not code:
            return True
        # Lazy import to avoid apps.common -> apps.permissions import cycle.
        from apps.permissions.services import authz

        if not authz.has_permission(request.membership, code):
            raise err.PermissionDenied(details={"required_permission": code})
        return True
