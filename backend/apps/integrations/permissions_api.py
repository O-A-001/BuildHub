"""Дарвозаи scope барои сарҳади БЕРУНИИ ``/api/ext/v1/`` (Phase 12, §W0-A).

*** ЧАРО ИН ДАРВОЗА FAIL-CLOSED АСТ, БАРЪАКСИ ``HasPermission`` ***

``HasPermission``-и дохилӣ view-и бе ``required_permission``-ро ИҶОЗАТ медиҳад
(``if not code: return True``). Он ҷо ин дуруст аст: сарҳади дохилӣ аллакай се
қулфи дигар дорад (``IsAuthenticated`` → ``HasActiveCompany`` → ``member_type``)
ва view-и бе иҷозат ба корманди аллакай тасдиқшуда кушода мемонад.

Дар сарҳади БЕРУНӢ ин мантиқ фалокатовар мебуд. Он ҷо ягона қулф маҳз scope
аст: калиде, ки танҳо ``crm.read`` дорад, бо як view-и фаромӯшшуда метавонист
ба маълумоти молиявӣ бирасад. Аз ин рӯ ин ҷо қоида баръакс аст — **view-и бе
``required_scopes`` РАД мешавад**, ҳатто агар калид ҳамаи scope-ҳоро дошта
бошад. Хатои эълон ҳамон лаҳза ошкор мешавад, на пас аз шаш моҳ дар audit.

*** ЧАРО ДАРВОЗА TENANT-ро ҲАМ ҲАЛ МЕКУНАД ***

``HasActiveCompany``-и дохилӣ ин ҷо кор карда наметавонад: он ``member_type``
ва занҷири узвиятро аз нигоҳи КОРБАР месанҷад ва хатоҳои он (``company_required``)
ба мизоҷи мошинӣ ҳеҷ маъно надоранд. Вале ҳалли tenant ҲАТМИСТ — бе он
``TenantScopedViewSetMixin`` ``company_required`` мепартояд ва изолятсия
умуман кор намекунад. Аз ин рӯ ин ҷо ``resolve_request_tenant`` ошкоро даъват
мешавад: он ``company_id``-ро аз ``ApiKeyPrincipal`` мегирад ва узвияти
калидро аз НАВ месанҷад — яъне узвияти боздошташуда калидро ҳамон лаҳза
мекушад.

*** ЧАРО SCOPE ТАНҲОӢ КОФӢ НЕСТ (§W2-C) ***

Scope мегӯяд «ин калид чиро дархост карда метавонад». Он ҳеҷ гоҳ намегӯяд
«соҳиби калид ба ин домен ҳақ дорад». То §W2-C ин ҷо ҳамин холигӣ буд: калид
доираи худро мебурд ва ``authz`` умуман даъват намешуд, бинобар ин калиди
дирӯз сохташуда пас аз кӯтоҳ шудани нақши узв ҳамон имтиёзро АБАДӢ нигоҳ
медошт. Барои интегратсия ин бадтарин ҳолат аст: RBAC-ро кас аз UI кӯтоҳ
мекунад, дар audit «дастрасӣ гирифта шуд» менависад — вале маълумот ҳамоно
берун мешавад.

Аз ин рӯ дарвоза ду зина дорад: аввал scope (қарордоди оммавӣ), баъд
``required_permissions``-и ҳамон scope дар узвияти ҲОЗИРАи калид. Ҳарду
``403 api_scope_denied`` медиҳанд ва ин қасдан аст — барои мизоҷи МОШИНӢ
фарқи «доира намерасад» ва «соҳиби калид ҳуқуқашро гум кард» ҳеҷ маъно
надорад ва ду коди гуногун танҳо ба оракули сохти дохилии RBAC-и мо табдил
меёфт.

*** НАРХИ ДАРХОСТ ***

Санҷиш набояд дар ҳар дархост чанд ``SELECT``-и нав шавад. Иҷозатҳои узвият
ЯК БОР бо ``authz.permission_codes`` гирифта мешаванд (як пурсиш барои
``owner``, ду барои дигарон) ва натиҷа дар доираи ЯК дархост дар худи
``request`` кэш мешавад. Шумораи scope-ҳо ва шумораи иҷозатҳо ба буҷет ҳеҷ
таъсир надоранд — тести ``test_permission_gate_query_budget_is_flat`` маҳз
ҳаминро исбот мекунад.
"""

from __future__ import annotations

from rest_framework.permissions import BasePermission

from apps.common import exceptions as err

from .scope_registry import missing_permissions_for

__all__ = [
    "HasApiKeyIdentity",
    "HasApiKeyScope",
    "enforce_api_quota",
    "key_membership_permission_codes",
    "required_scopes_for",
]

#: Ҷои кэши иҷозат дар доираи ЯК дархост. Атрибути ошкор бо номи дароз, то
#: ҳеҷ қабати дигар (DRF, middleware) тасодуфан ба он нарасад.
_PERMISSION_CACHE_ATTR = "_api_key_permission_codes"


def required_scopes_for(view) -> tuple[str, ...]:
    """Scope-ҳои зарурии view.

    Ду шакл дастгирӣ мешавад — ҳамон қарордоди ``required_permissions``:

    * ``required_scopes = (ApiScope.X,)`` — барои тамоми view;
    * ``required_scopes_map = {"list": (...), "default": (...)}`` — барои
      ViewSet-и бисёр-action. Калиди ``"default"`` ҲАТМИСТ ва қасдан: action-и
      нави дар харита набуда ба ``()`` меафтад ва ``HasApiKeyScope`` онро РАД
      мекунад.
    """
    scope_map = getattr(view, "required_scopes_map", None)
    if isinstance(scope_map, dict):
        action = getattr(view, "action", None)
        scopes = scope_map.get(action) if action else None
        if scopes is None:
            scopes = scope_map.get("default")
        return tuple(scopes or ())
    return tuple(getattr(view, "required_scopes", None) or ())


def _api_key_auth(request):
    """Payload-и эътимодномаи КАЛИД ё ``ApiKeyInvalid``.

    Токени мизи корӣ (ё умуман бе эътимоднома) ба сарҳади берунӣ роҳ надорад:
    он scope надорад ва ҳар санҷиши поинтар бемаъно мешавад.
    """
    auth = getattr(request, "auth", None)
    api_key_id = None
    if auth is not None:
        try:
            api_key_id = auth.get("api_key_id")
        except (AttributeError, TypeError):
            api_key_id = None
    if auth is None or not api_key_id:
        raise err.ApiKeyInvalid()
    return auth


class HasApiKeyIdentity(BasePermission):
    """Танҳо «оё ин дархост аз калиди API омад?» — БЕ ҳеҷ доира.

    *** ЧАРО ИН СИНФ ҶУДО ЛОЗИМ ШУД ***

    Решаи router-и ``/api/ext/v1/`` (``APIRootView``-и ``DefaultRouter``) аз
    ``HasApiKeyScope`` намегузарад: онро худи DRF месозад ва вай
    ``permission_classes``-и ПЕШФАРЗ (``IsAuthenticated``) мегирад. Дар натиҷа
    токени МУҚАРРАРИИ dashboard 200 бо рӯйхати ҳамаи ҳафт ресурси сарҳади
    берунӣ мегирифт — харитаи API-и мошинӣ ба ҳар корбари воридшуда кушода буд.

    ``HasApiKeyScope``-ро дар реша истифода бурдан мумкин НЕСТ: он
    fail-closed аст ва view-и бе ``required_scopes`` (реша маҳз ҳамин аст) 403
    мегирад — яъне реша барои соҳиби калиди ҳақиқӣ низ мемурд. Реша ҳеҷ
    маълумоти домен намедиҳад, танҳо рӯйхати роҳҳо; санҷиши дурусти он маҳз
    «калид ҳаст» мебошад, на «кадом доира».
    """

    def has_permission(self, request, view) -> bool:
        _api_key_auth(request)
        return True


class HasApiKeyScope(BasePermission):
    """Дархост бояд бо калиди API омада бошад ва доираи зарурӣ дошта бошад."""

    def has_permission(self, request, view) -> bool:
        auth = _api_key_auth(request)

        required = required_scopes_for(view)
        if not required:
            # FAIL-CLOSED — ниг. docstring-и модул. Ин хатои ЭЪЛОНи view аст,
            # бинобар ин ба мизоҷ ҳеҷ рӯйхат дода намешавад.
            raise err.PermissionDenied(
                "Ин endpoint доираи заруриро эълон намекунад.",
                details={"reason": "required_scopes_not_declared"},
            )

        granted_scopes = set(auth.get("scopes") or ())
        missing = [scope for scope in required if scope not in granted_scopes]
        if missing:
            raise err.ApiScopeDenied(
                details={"required_scopes": list(required), "scopes": sorted(granted_scopes)}
            )

        # Tenant пас аз scope ҳал мешавад: дархости бе доира набояд ҳатто як
        # ``SELECT``-и ширкатро сарф кунад.
        from apps.common.tenancy import resolve_request_tenant

        resolve_request_tenant(request)
        company = getattr(request, "company", None)
        if company is None:
            # Калид ҳаст, вале ширкати он ёфт нашуд — ҳолати ғайриимкон дар
            # роҳи муқаррарӣ (``company`` FK-и ҳатмист). Ҷавоб ``401`` аст, на
            # ``company_required``: барои мизоҷи мошинӣ ин маънои «калид дигар
            # кор намекунад»-ро дорад.
            raise err.ApiKeyInvalid()

        # ЗИНАИ ДУЮМ — RBAC-и узвияти калид. ПАС аз ҳалли tenant меистад ва ин
        # қасдан аст: узвияти боздошташуда бояд ҳамон ``membership_inactive``-и
        # кӯҳнаи ``resolve_request_tenant``-ро гирад, на коди нави доира —
        # вагарна рафтори мавҷуда мешикаст.
        granted_permissions = key_membership_permission_codes(request, auth)
        _missing_scopes, missing_permissions = missing_permissions_for(
            required, granted_permissions
        )
        if missing_permissions:
            raise err.ApiScopeDenied(
                details={
                    "required_scopes": list(required),
                    "scopes": sorted(granted_scopes),
                    # ``missing_permissions`` кодҳои ДОХИЛИИ мо мебошанд, вале
                    # ин ҷо сирр нест: ҳамон рӯйхат дар мизи кории RBAC-и
                    # ширкат дида мешавад ва бе он соҳиби интегратсия
                    # намедонист, ки ба маъмури худ чӣ гӯяд.
                    "missing_permissions": list(missing_permissions),
                    "reason": "membership_permissions_revoked",
                }
            )

        enforce_api_quota(company)
        return True


def key_membership_permission_codes(request, auth=None) -> frozenset[str]:
    """Иҷозатҳои узвияти калид — ЯК БОР дар як дархост.

    Манбаи узвият ду аст ва тартиб маънодор:

    1. ``auth.api_key.membership`` — маҳз ҳамон узвияте, ки калид ҳуқуқи онро
       мерос гирифтааст. Он аллакай бо ``select_related`` дар
       ``ApiKeyAuthentication`` бор шудааст, яъне ҳеҷ пурсиши иловагӣ.
    2. ``request.membership`` — натиҷаи ``resolve_request_tenant``. Захира
       барои ҳолатҳое, ки ``auth`` объекти оддии ``dict`` аст (тестҳои
       воҳиди худи синфи permission).

    Агар ҳеҷ яке набошад — маҷмӯи ХОЛӢ, яъне ҳар scope рад мешавад (fail-
    closed). Ин шохаи «ғайриимкон» аст, вале пешфарзи он набояд кушода бошад.
    """
    cached = getattr(request, _PERMISSION_CACHE_ATTR, None)
    if cached is not None:
        return cached

    membership = getattr(getattr(auth, "api_key", None), "membership", None)
    if membership is None:
        membership = getattr(request, "membership", None)

    from .services_api_key import membership_permission_codes

    codes = membership_permission_codes(membership) if membership is not None else frozenset()
    setattr(request, _PERMISSION_CACHE_ATTR, codes)
    return codes


def enforce_api_quota(company) -> None:
    """Ҳадди ФУРӮХТАШУДАи ``api_requests_month`` → ``429``.

    *** ЧАРО КОДИ ҶУДО, НА ``plan_limit_reached`` ***

    ``plan_limit_reached`` (409) ба саволи «оё ин объекти НАВРО сохта
    метавонам?» ҷавоб медиҳад ва ҳамеша бо амали корбар ҳал мешавад: як
    лоиҳаро бойгонӣ кун — ҷой холӣ мешавад. Ҳадди дархост чунин нест: он
    ҳодисаи ГУЗАШТАро мешуморад ва то оғози моҳи оянда (ё то upgrade) ҳеҷ
    амали корбар онро паст карда наметавонад. Барои мизоҷи мошинӣ ин фарқ
    ҳалкунанда аст: 409 маънои «чизе иваз кун ва такрор кун»-ро дорад, 429 —
    «ҳозир умуман нафирист». Аз ин рӯ коди ҶУДОи ``api_rate_limit_exceeded``
    (429) интихоб шуд ва ``plan_limit_reached`` даст нахӯрд.

    ``limit is None`` маънои БЕМАҲДУДИЯТ дорад (қарордоди ``get_limit``) —
    дар он ҳолат ҳеҷ пурсиши истифода умуман иҷро намешавад.
    """
    from apps.subscriptions import services_entitlements as entitlements
    from apps.subscriptions.limit_registry import Limit

    limit = entitlements.get_limit(company, Limit.API_REQUESTS_MONTH)
    if limit is None:
        return
    used = entitlements.get_usage(company, Limit.API_REQUESTS_MONTH)
    if used < limit:
        return
    raise err.ApiRateLimitExceeded(
        details={
            "resource": Limit.API_REQUESTS_MONTH,
            "current": used,
            "limit": limit,
            "upgrade_required": True,
        }
    )
