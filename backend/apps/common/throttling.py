"""Throttling-и scoped барои endpoint-ҳои навиштан ва inventory (§15).

Ин модул ба ``ScopedRateThrottle``-и DRF чор чизи муҳимро илова мекунад:

1. **Калиди per-company.** Cache key-и throttle ID-и ширкатро дар бар мегирад,
   бинобар ин расидани ширкати A ба ҳад ҳеҷ гоҳ ширкати B-ро маҳдуд намекунад —
   изолятсияи tenant дар сатҳи rate limit низ нигоҳ дошта мешавад.
2. **Scope вобаста ба action.** Як ViewSet метавонад барои ҳар action
   (``bulk_create``, ``change_status``, ...) scope-и алоҳида дошта бошад; он бо
   dict-и ``throttle_scope_map`` дар view эълон мешавад. DRF стандартӣ танҳо як
   ``throttle_scope``-и умумиро барои тамоми ViewSet дастгирӣ мекунад.
3. **Хондани динамикии rate-ҳо.** ``SimpleRateThrottle.THROTTLE_RATES`` дар
   вақти import banda мешавад ва ба ``override_settings`` вокуниш намедиҳад;
   мо ҳар дафъа аз ``api_settings`` мехонем, то танзимот (ва тестҳо) воқеан
   амал кунанд.
4. **Ноком нашудани мулоим.** Агар scope дар ``DEFAULT_THROTTLE_RATES`` набошад,
   DRF ``ImproperlyConfigured`` мепартояд ва 500 медиҳад. Ин ҷо танҳо огоҳӣ
   сабт мешавад ва дархост иҷозат дода мешавад — маҳдудияти нодуруст танзимшуда
   набояд API-ро вайрон кунад.

Ҳангоми расидан ба ҳад DRF ``Throttled`` мепартояд, ки exception handler-и мо
онро ҳамчун ``429`` бо коди устувори ``rate_limited``
(``ErrorCode.RATE_LIMITED``) ва сарлавҳаи ``Retry-After`` render мекунад —
ниг. ``apps/common/api/exception_handler.py``.
"""

from __future__ import annotations

import logging

from rest_framework.permissions import SAFE_METHODS
from rest_framework.settings import api_settings
from rest_framework.throttling import ScopedRateThrottle, SimpleRateThrottle

log = logging.getLogger("buildhub.throttle")


class ThrottleScope:
    """Номҳои устувори scope — дар view ва дар ``DEFAULT_THROTTLE_RATES`` як хел.

    Ин constant-ҳо танҳо барои пешгирӣ аз хатои имло ҳастанд; қимати воқеии
    маҳдудият (масалан ``"60/min"``) дар settings муайян мешавад.
    """

    PROJECT_WRITE = "project_write"
    UNIT_WRITE = "unit_write"
    UNIT_STATUS = "unit_status"
    UNIT_PRICE = "unit_price"
    UNIT_REVERSE_SALE = "unit_reverse_sale"
    BULK_CREATE = "bulk_create"
    BULK_UPDATE = "bulk_update"
    IMPORT_UPLOAD = "import_upload"
    IMPORT_CONFIRM = "import_confirm"
    MEDIA_PRESIGN = "media_presign"
    DOCUMENT_UPLOAD = "document_upload"

    # --- CRM ва банди объект (Phase 3) ---
    #: Хондани маълумоти CRM/банд — ҳадди фарох, вале ҳамоно маҳдуд, то як
    #: скрипт тамоми базаи муштариёнро дар як дақиқа кашида набарорад.
    CRM_READ = "crm_read"
    #: Ҳар навиштани оддии CRM/банд (навсозӣ, дарозкунӣ, бекоркунӣ).
    CRM_WRITE = "crm_write"
    #: Сохтани банди нав — ин ҷо ҳадди сахттар аст, зеро ҳар дархост объекти
    #: воқеиро аз бозор мегирад ва такрори бесамар зарари бизнесӣ дорад.
    CRM_RESERVATION_CREATE = "crm_reservation_create"
    #: Тасдиқи банд — амали баландхатар (объект ба `booked` мегузарад).
    CRM_RESERVATION_CONFIRM = "crm_reservation_confirm"
    #: Matching-и объектҳо: як дархост даҳҳо объектро мехонад ва дар Python хол
    #: мегузорад, бинобар ин аз хониши оддии CRM гаронтар аст ва ҳадди худро
    #: дорад — вагарна як скрипт метавонист бо такрори он CPU-и APIро банд кунад.
    CRM_MATCHING = "crm_matching"


#: Ҳамаи scope-ҳое, ки ин модул интизор аст (барои санҷиши танзимот).
INVENTORY_SCOPES: tuple[str, ...] = (
    ThrottleScope.PROJECT_WRITE,
    ThrottleScope.UNIT_WRITE,
    ThrottleScope.UNIT_STATUS,
    ThrottleScope.UNIT_PRICE,
    ThrottleScope.UNIT_REVERSE_SALE,
    ThrottleScope.BULK_CREATE,
    ThrottleScope.BULK_UPDATE,
    ThrottleScope.IMPORT_UPLOAD,
    ThrottleScope.IMPORT_CONFIRM,
    ThrottleScope.MEDIA_PRESIGN,
    ThrottleScope.DOCUMENT_UPLOAD,
)

#: Scope-ҳои CRM ва банди объект (Phase 3).
CRM_SCOPES: tuple[str, ...] = (
    ThrottleScope.CRM_READ,
    ThrottleScope.CRM_WRITE,
    ThrottleScope.CRM_RESERVATION_CREATE,
    ThrottleScope.CRM_RESERVATION_CONFIRM,
    ThrottleScope.CRM_MATCHING,
)

#: Харитаи тайёри scope барои ``ReservationViewSet``.
#:
#: Ҳар action ошкоро номбар шудааст: калиди набуда маънои «бе маҳдудият»-ро
#: дорад, бинобар ин рӯйхати пурра дар як ҷо нигоҳ дошта мешавад ва action-и нав
#: фаромӯш намешавад.
RESERVATION_THROTTLE_SCOPES: dict[str, str] = {
    "list": ThrottleScope.CRM_READ,
    "retrieve": ThrottleScope.CRM_READ,
    "history": ThrottleScope.CRM_READ,
    "allowed_actions": ThrottleScope.CRM_READ,
    "create": ThrottleScope.CRM_RESERVATION_CREATE,
    "holds": ThrottleScope.CRM_RESERVATION_CREATE,
    "confirm": ThrottleScope.CRM_RESERVATION_CONFIRM,
    "extend": ThrottleScope.CRM_WRITE,
    "cancel": ThrottleScope.CRM_WRITE,
    "release": ThrottleScope.CRM_WRITE,
    "default": ThrottleScope.CRM_WRITE,
}

#: Харитаи scope барои ``LeadViewSet`` — ТАНҲО ``match_units``.
#:
#: Ин ҷо қасдан калиди ``"default"`` НЕСТ. Калиди набуда маънои «бе
#: маҳдудият»-ро дорад, бинобар ин action-ҳои мавҷудаи lead (``list``,
#: ``change_status``, ``convert``, ...) маҳз ҳамон рафтори пештараи худро нигоҳ
#: медоранд ва илова кардани matching ҳеҷ чизи кориро намешиканад.
LEAD_THROTTLE_SCOPES: dict[str, str] = {"match_units": ThrottleScope.CRM_MATCHING}


class BaseScopedRateThrottle(ScopedRateThrottle):
    """Асоси ҳамаи throttle-ҳои BuildHub: муайянкунии scope + калиди cache.

    Зерсинфҳо танҳо ``get_ident`` -и худро (``build_ident``) месозанд: ҳамин
    ҷузъи калид аст, ки муайян мекунад «сатил» (bucket) ба кӣ тааллуқ дорад —
    ба корбар, ба ширкат ё ба ҷуфти корбар+ширкат.
    """

    #: Атрибути view бо scope-и ягона (мутобиқати пурра бо DRF).
    scope_attr = "throttle_scope"
    #: Атрибути view бо харитаи ``{action: scope}``; калиди ``"default"`` фолбэк.
    scope_map_attr = "throttle_scope_map"
    #: Агар True бошад, ``GET/HEAD/OPTIONS`` тамоман маҳдуд намешаванд.
    exempt_safe_methods = False
    #: Префикси кӯтоҳ, то калидҳои синфҳои гуногун бо ҳам омехта нашаванд.
    ident_prefix = "s"

    # --- муайянкунии scope ---------------------------------------------------
    def get_scope(self, request, view) -> str | None:
        """Scope-и амалкунандаро аз view мегирад (аввал харита, баъд атрибут)."""
        scope_map = getattr(view, self.scope_map_attr, None)
        if isinstance(scope_map, dict):
            action = getattr(view, "action", None)
            scope = scope_map.get(action) if action else None
            if not scope:
                scope = scope_map.get("default")
            if scope:
                return str(scope)
        scope = getattr(view, self.scope_attr, None)
        return str(scope) if scope else None

    def get_rate(self) -> str | None:
        """Rate-ро ҳар дафъа аз ``api_settings`` мехонад (на аз cache-и синф).

        Набудани scope дар танзимот хато нест — ``None`` бармегардонад ва
        ``allow_request`` дархостро иҷозат медиҳад.
        """
        scope = getattr(self, "scope", None)
        if not scope:
            return None
        rates = api_settings.DEFAULT_THROTTLE_RATES or {}
        rate = rates.get(scope)
        if not rate:
            log.warning(
                "throttle_scope_not_configured",
                extra={"event": "throttle_scope_not_configured", "scope": scope},
            )
            return None
        return str(rate)

    # --- ҷузъҳои калид -------------------------------------------------------
    def user_ident(self, request) -> str:
        """Идентификатори корбар; барои меҳмон — IP (ҳамон рафтори DRF)."""
        user = getattr(request, "user", None)
        if user is not None and getattr(user, "is_authenticated", False):
            return f"u{user.pk}"
        return f"ip{self.get_ident(request)}"

    def company_ident(self, request) -> str | None:
        """Идентификатори ширкат, агар tenant ҳал шуда бошад.

        Throttle пас аз ``check_permissions`` иҷро мешавад, бинобар ин барои
        endpoint-ҳои муҳофизатшуда ``request.company`` аллакай муайян аст.
        """
        company = getattr(request, "company", None)
        company_id = getattr(company, "pk", None)
        return f"c{company_id}" if company_id else None

    def build_ident(self, request) -> str:
        """Ҷузъи «соҳиби сатил»-и калид. Зерсинфҳо инро иваз мекунанд."""
        return self.user_ident(request)

    def get_cache_key(self, request, view) -> str | None:
        return self.cache_format % {
            "scope": self.scope,
            "ident": f"{self.ident_prefix}:{self.build_ident(request)}",
        }

    # --- ҷараёни асосӣ -------------------------------------------------------
    def allow_request(self, request, view) -> bool:
        """Scope-ро ҳал мекунад, баъд ба мантиқи оддии SimpleRateThrottle мегузарад."""
        if self.exempt_safe_methods and request.method in SAFE_METHODS:
            return True

        self.scope = self.get_scope(request, view)
        if not self.scope:
            # View маҳдудият талаб намекунад.
            return True

        self.rate = self.get_rate()
        if not self.rate:
            return True

        self.num_requests, self.duration = self.parse_rate(self.rate)
        if not self.num_requests or not self.duration:
            return True

        # ScopedRateThrottle.allow_request-ро мегузарем, зеро он scope-ро аз нав
        # аз ``view.throttle_scope`` мехонад ва харитаи action-ро намебинад.
        return SimpleRateThrottle.allow_request(self, request, view)


class UserScopedRateThrottle(BaseScopedRateThrottle):
    """Як сатил барои ҳар корбар — новобаста аз он ки дар кадом ширкат аст.

    Барои амалҳое, ки сарбории онҳо ба худи корбар вобаста аст (масалан
    presign-и файл), на ба ҳаҷми маълумоти ширкат.
    """

    ident_prefix = "u"

    def build_ident(self, request) -> str:
        return self.user_ident(request)


class CompanyScopedRateThrottle(BaseScopedRateThrottle):
    """Сатил барои ҷуфти **ширкат + корбар** — маҳдудияти пешфарзи BuildHub.

    Ҳамин синф кафолат медиҳад, ки:

    * як корбари серкор дар ширкати A ҳамкорони худро дар ҳамон ширкат маҳдуд
      намекунад (ID-и корбар дар калид аст);
    * ҳамон корбар, ки ба ду ширкат тааллуқ дорад, барои ҳар ширкат сатили
      ҷудогона дорад (ID-и ширкат дар калид аст).

    Агар tenant ҳал нашуда бошад (масалан endpoint-и пеш аз login), калид ба
    корбар/IP бармегардад, то маҳдудият комилан гум нашавад.
    """

    ident_prefix = "cu"

    def build_ident(self, request) -> str:
        company = self.company_ident(request)
        user = self.user_ident(request)
        return f"{company}:{user}" if company else user


class CompanyWideRateThrottle(BaseScopedRateThrottle):
    """Як сатили муштарак барои тамоми ширкат.

    Барои амалиёти вазнин (import, bulk), ки захираро дар сатҳи tenant
    масраф мекунанд: даҳ корбари як ширкат наметавонанд бо ҳам ҳадро даҳ баробар
    зиёд кунанд. Ҳангоми набудани tenant ба калиди корбар бармегардад.
    """

    ident_prefix = "c"

    def build_ident(self, request) -> str:
        return self.company_ident(request) or self.user_ident(request)


class WriteScopedRateThrottle(CompanyScopedRateThrottle):
    """Мисли ``CompanyScopedRateThrottle``, вале дархостҳои хондан озоданд.

    Барои ViewSet-ҳое муфид аст, ки як ``throttle_scope``-и умумӣ доранд, вале
    танҳо навиштан бояд маҳдуд шавад (``list``/``retrieve`` бемаҳдуд мемонанд).
    """

    exempt_safe_methods = True
