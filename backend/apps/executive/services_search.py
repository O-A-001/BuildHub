"""Ҷустуҷӯи умумии Маркази назорат (Phase 10.9 — §87, §135).

*** ЧАРО ИН ФАЙЛ АЗ СИФР НАВИШТА ШУД ***

Дар лоиҳа ҷустуҷӯи умумии ДОХИЛӢ вуҷуд надорад. Ягона ҷустуҷӯи мавҷуд
(``apps/public_site/search.py``) сарҳади ТАМОМАН дигар аст: он бе
аутентификатсия кор мекунад, tenant-ро аз host мегирад ва ТАНҲО мазмуни
нашршударо мебинад. Истифодаи он ин ҷо маънои кушодани маълумоти дохилиро
дар роҳи оммавӣ дошт.

Аз ``search_fields``-и viewset-ҳои мавҷуд ИЛҲОМ гирифта шудааст, вале пурсиш
мустақим навишта мешавад: ``SearchFilter``-и DRF ба queryset-и як viewset
баста аст ва даҳ viewset-ро дар як дархост даъват кардан маънои даҳ давраи
пурраи филтр, саҳифабандӣ ва serializer-ро дошт.

*** ТАРТИБ: АВВАЛ АВТОРИЗАТСИЯ, БАЪД ПУРСИШ (§87) ***

Ҳар навъ иҷозати ХУДРО дорад. Навъе, ки корбар иҷозати онро надорад, УМУМАН
пурсида намешавад — на пурсида мешаваду баъд филтр. Ин ду фарқ дорад:

1. рақами ``total`` ҳам маълумот аст — «12 таъминкунанда ёфт шуд, вале
   намебинед» худаш ҷавоби савол аст;
2. пурсиши бефоида барои ҳар дархост вақти базаро мехӯрад.

Иҷозатҳо ЯК бор хонда мешаванд (``authz.permission_codes``) — санҷиши
алоҳидаи ҳар навъ нӯҳ пурсиши иловагӣ медод.

*** ҲЕҶ PII ДАР ПОРЧАИ НАТИҶА (§135) ***

Барои муштарӣ ва корманд танҳо НОМ ва рақами ҳуҷҷат (``customer_number`` /
``worker_number``) бармегардад. Телефон, email, суроға ва санаи таваллуд на
дар майдонҳои ҷустуҷӯ ҳастанд ва на дар ҷавоб. Ин қасди ошкори домен аст:
``workforce/views_worker.py`` дар ``search_fields``-и худ ``personal_phone``-ро
қасдан надорад ва васеъ кардани он дар дарвозаи умумӣ маҳз ҳамон сӯрохеро
бармегардонд, ки он ҷо баста шудааст.

*** SCOPE-И ЛОИҲА ***

Ҳар навъе, ки ба лоиҳа баста аст, бо ``accessible_project_ids`` бурида
мешавад. Роҳи лоиҳа барои ҳар навъ ФАРҚ мекунад ва он ошкоро дар ҷадвали
навъҳо навишта шудааст — «лоиҳа ҳамеша ``project_id`` аст» тахмини хатарнок
буд: корманд ба лоиҳа тавассути ``assignments`` баста аст, муштарӣ
тавассути ``properties``.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Final

from django.db.models import Q

from apps.common import exceptions as err
from apps.permissions.services import authz

__all__ = [
    "MAX_TERM_LENGTH",
    "MIN_TERM_LENGTH",
    "PER_TYPE_LIMIT",
    "SEARCH_TYPES",
    "SEARCH_URL_TEMPLATES",
    "TOTAL_LIMIT",
    "TYPE_PERMISSIONS",
    "SearchContext",
    "resolve_types",
    "risk_scope_q",
    "search",
]

# =============================================================================
# Ҳудудҳо
# =============================================================================
#: Ҳадди натиҷа барои ҲАР навъ. Ҷустуҷӯи умумӣ «панҷ натиҷаи беҳтарин»-и
#: ҳар навъ аст, на рӯйхати пурра: барои рӯйхати пурра ҳар домен саҳифаи
#: худро дорад ва натиҷа онҷо филтр ва саҳифабандии дурустро мегирад.
PER_TYPE_LIMIT: Final = 5

#: Ҳадди УМУМӢ — муҳофиз аз ҷавоби ғайричашмдошт калон, агар рӯзе навъи нав
#: илова шавад ва касе ҳадди ҳар навъро бардорад.
TOTAL_LIMIT: Final = 50

#: Матни кӯтоҳтар аз ин тамоми базаро мегардонад ва ҳеҷ маънои ҷустуҷӯ
#: надорад. ``LIKE '%a%'`` дар ҷадвали садҳазорсатра сканкунии пурра аст.
MIN_TERM_LENGTH: Final = 2
MAX_TERM_LENGTH: Final = 128

#: §132 — навъи натиҷа → роҳи frontend. Ҳамон қарордоди
#: ``services_inbox.SOURCE_URL_TEMPLATES``: backend роҳро месозад, вале ҳеҷ
#: логикаи роҳнамоӣ надорад.
SEARCH_URL_TEMPLATES: Final[dict[str, str]] = {
    "project": "/executive/projects/{id}",
    "customer": "/customers/{id}",
    "unit": "/properties/units/{id}",
    "supplier": "/procurement/suppliers/{id}",
    "worker": "/workforce/workers/{id}",
    "contract": "/finance/contracts/{id}",
    "po": "/procurement/orders/{id}",
    "invoice": "/finance/invoices/{id}",
    "risk": "/executive/risks/{id}",
}

#: Навъ → иҷозати ХУДИ ДОМЕН. ``executive.view`` кофӣ НЕСТ: он дарвозаи
#: худи Марказ аст ва ҳеҷ гоҳ ҷои иҷозати домениро намегирад (§107).
#:
#: ``risk`` ягона навъест, ки иҷозати ``executive``-ро мегирад — феҳристи
#: хатар моли ҳамин модул аст ва домени берунӣ надорад.
TYPE_PERMISSIONS: Final[dict[str, str]] = {
    "project": "project.view",
    "customer": "customers.view",
    "unit": "unit.view",
    "supplier": "procurement.view",
    "worker": "workforce.view",
    "contract": "finance.view",
    "po": "procurement.view",
    "invoice": "finance.view",
    "risk": "executive.view",
}

SEARCH_TYPES: Final[tuple[str, ...]] = tuple(TYPE_PERMISSIONS)

#: Иҷозати §108 — хатари ``restricted`` бе он умуман дар натиҷа нест.
VIEW_SENSITIVE: Final = "executive.view_sensitive"


# =============================================================================
# Контексти дархост
# =============================================================================
@dataclass(frozen=True)
class SearchContext:
    """Ҳама чизе, ки як пурсиши ҷустуҷӯ лозим дорад — тағйирнопазир."""

    company_id: Any
    #: ``None`` = маҳдудият нест; ``()`` = ҳеҷ лоиҳа (ва аз ин рӯ ҳеҷ натиҷа
    #: барои навъҳои ба лоиҳа баста). Ҳамон қарордоди ``ExecutiveQuery``.
    project_ids: tuple[Any, ...] | None
    term: str
    limit: int
    permissions: frozenset[str]

    def allows(self, code: str) -> bool:
        return code in self.permissions


def _scope(ctx: SearchContext, field: str) -> Q:
    return authz.project_scope_q(ctx.project_ids, field)


def _terms(ctx: SearchContext, fields: tuple[str, ...]) -> Q:
    """``icontains`` бо ``OR`` дар ҳамаи майдонҳои додашуда."""
    condition = Q()
    for field in fields:
        condition |= Q(**{f"{field}__icontains": ctx.term})
    return condition


def risk_scope_q(project_ids: tuple[Any, ...] | None) -> Q:
    """Scope-и хатар: лоиҳаҳои дастрас ПЛЮС хатари сатҳи ШИРКАТ.

    *** ЧАРО ФУНКСИЯИ ҶУДО, НА ``Q(...) | project_scope_q(...)`` ***

    ``project_scope_q(None)`` ``Q()``-и ХОЛӢ бармегардонад, ва дар Django
    ``Q(project__isnull=True) | Q()`` ба ``Q(project__isnull=True)`` баробар
    мешавад — яъне корбари БЕ маҳдудият танҳо хатарҳои сатҳи ширкатро медид
    ва тамоми хатарҳои лоиҳа хомӯшона нопадид мешуданд. Маҳз ин доми
    ``Q()``-и холӣ ин функсияро ҳатмӣ мекунад.

    Ҳамон мантиқ дар ҳисоботи хатар низ лозим аст — аз ин рӯ он ин ҷо ЯК
    бор навишта шудааст ва ``services_reports`` ҳамонро import мекунад.
    """
    if project_ids is None:
        return Q()
    return Q(project__isnull=True) | Q(project_id__in=list(project_ids))


def _item(kind: str, identifier: Any, label: str, sublabel: str) -> dict[str, str]:
    """Шакли ЯГОНАи натиҷа — ``{type, id, label, sublabel, url}`` (§87)."""
    text = str(identifier)
    template = SEARCH_URL_TEMPLATES.get(kind, "")
    return {
        "type": kind,
        "id": text,
        "label": label or text,
        "sublabel": sublabel,
        "url": template.format(id=text) if template else "",
    }


# =============================================================================
# Пурсиши ҳар навъ — ЯК пурсиш ба як навъ
# =============================================================================
def _projects(ctx: SearchContext) -> list[dict[str, str]]:
    from apps.projects.models import Project

    rows = (
        Project.objects.for_company_id(ctx.company_id)
        .filter(_scope(ctx, "pk") & _terms(ctx, ("name", "code", "address")))
        .order_by("code", "pk")
        .values("pk", "code", "name")[: ctx.limit]
    )
    return [_item("project", row["pk"], row["name"], row["code"]) for row in rows]


def _customers(ctx: SearchContext) -> list[dict[str, str]]:
    """Муштарӣ — НОМ ва рақами муштарӣ, ҳеҷ чизи дигар (§135).

    Роҳи лоиҳа ``properties__project_id`` аст ва он ЯК БА ЧАНД мебошад: як
    муштарӣ метавонад дар ду лоиҳа объект дошта бошад. Бе ``distinct`` ҳамон
    муштарӣ ду бор дар рӯйхат меомад.
    """
    from apps.portal.models_customer import CustomerProfile

    rows = (
        CustomerProfile.objects.for_company_id(ctx.company_id)
        .filter(
            _scope(ctx, "properties__project_id")
            & _terms(ctx, ("customer_number", "contact__display_name"))
        )
        .order_by("customer_number", "pk")
        .values("pk", "customer_number", "contact__display_name")
        .distinct()[: ctx.limit]
    )
    return [
        _item(
            "customer",
            row["pk"],
            row["contact__display_name"] or row["customer_number"],
            row["customer_number"],
        )
        for row in rows
    ]


def _units(ctx: SearchContext) -> list[dict[str, str]]:
    from apps.properties.models import Unit

    fields = (
        "number",
        "code",
        "label",
        "internal_code",
        "cadastral_number",
        "external_reference",
    )
    rows = (
        Unit.objects.for_company_id(ctx.company_id)
        .filter(_scope(ctx, "project_id") & _terms(ctx, fields))
        .order_by("number", "pk")
        .values("pk", "number", "building__name")[: ctx.limit]
    )
    return [_item("unit", row["pk"], row["number"], row["building__name"] or "") for row in rows]


def _suppliers(ctx: SearchContext) -> list[dict[str, str]]:
    """Таъминкунанда — ЯГОНА навъе, ки FK-и лоиҳа НАДОРАД.

    Барои корбари бе маҳдудият ин маънои «ҳамаи таъминкунандагони ширкат»-ро
    дорад. Барои корбари МАҲДУД он тавассути фармоишҳои лоиҳаҳои дастрасаш
    бурида мешавад: вагарна менеҷери як лоиҳа тамоми китоби таъминкунандагони
    ширкатро мехонд — ин маълумоти тиҷоратист, на маълумоти истинодӣ.
    """
    from apps.procurement.models_suppliers import Supplier

    base = Supplier.objects.for_company_id(ctx.company_id).filter(
        _terms(ctx, ("supplier_code", "legal_name", "display_name", "tax_id"))
    )
    if ctx.project_ids is not None:
        base = base.filter(_scope(ctx, "purchase_orders__project_id"))
    rows = (
        base.order_by("display_name", "pk")
        .values("pk", "display_name", "legal_name", "supplier_code")
        .distinct()[: ctx.limit]
    )
    return [
        _item(
            "supplier",
            row["pk"],
            row["display_name"] or row["legal_name"],
            row["supplier_code"],
        )
        for row in rows
    ]


def _workers(ctx: SearchContext) -> list[dict[str, str]]:
    """Корманд — ном ва рақами корманд. ТЕЛЕФОН НЕСТ (§135).

    ``work_phone`` дар ``search_fields``-и домен ҳаст, вале ин ҷо ҚАСДАН
    нест: дар дарвозаи умумӣ он ба ҷустуҷӯи телефон табдил меёфт ва натиҷа
    мавҷудияти рақамро тасдиқ мекард.
    """
    from apps.workforce.models_worker import WorkerProfile

    fields = ("worker_number", "display_name", "first_name", "last_name", "middle_name")
    rows = (
        WorkerProfile.objects.for_company_id(ctx.company_id)
        .filter(_scope(ctx, "assignments__project_id") & _terms(ctx, fields))
        .order_by("worker_number", "pk")
        .values("pk", "worker_number", "display_name", "first_name", "last_name")
        .distinct()[: ctx.limit]
    )
    return [
        _item(
            "worker",
            row["pk"],
            row["display_name"] or f"{row['last_name']} {row['first_name']}".strip(),
            row["worker_number"],
        )
        for row in rows
    ]


def _contracts(ctx: SearchContext) -> list[dict[str, str]]:
    """Шартномаи ЛОИҲА (тарафи таъминкунанда).

    Шартномаи МУШТАРӢ навъи дигар аст ва иҷозати дигар дорад
    (``customers.view``); омехтани ду ҷадвал дар як навъ маънои онро дошт,
    ки як иҷозат дари дигареро мекушояд.
    """
    from apps.finance.models_contract import ProjectContract

    fields = ("number", "contract_number", "title", "counterparty_name")
    rows = (
        ProjectContract.objects.for_company_id(ctx.company_id)
        .filter(_scope(ctx, "project_id") & _terms(ctx, fields))
        .order_by("number", "pk")
        .values("pk", "number", "contract_number", "title")[: ctx.limit]
    )
    return [
        _item("contract", row["pk"], row["title"] or row["number"], row["contract_number"])
        for row in rows
    ]


def _purchase_orders(ctx: SearchContext) -> list[dict[str, str]]:
    from apps.procurement.models_orders import PurchaseOrder

    rows = (
        PurchaseOrder.objects.for_company_id(ctx.company_id)
        .filter(_scope(ctx, "project_id") & _terms(ctx, ("number",)))
        .order_by("number", "pk")
        .values("pk", "number", "supplier__display_name")[: ctx.limit]
    )
    return [
        _item("po", row["pk"], row["number"], row["supplier__display_name"] or "") for row in rows
    ]


def _invoices(ctx: SearchContext) -> list[dict[str, str]]:
    from apps.finance.models_invoice import VendorInvoice

    fields = ("number", "invoice_number", "counterparty_name")
    rows = (
        VendorInvoice.objects.for_company_id(ctx.company_id)
        .filter(_scope(ctx, "project_id") & _terms(ctx, fields))
        .order_by("number", "pk")
        .values("pk", "number", "invoice_number", "counterparty_name")[: ctx.limit]
    )
    return [
        _item(
            "invoice",
            row["pk"],
            row["invoice_number"] or row["number"],
            row["counterparty_name"],
        )
        for row in rows
    ]


def _risks(ctx: SearchContext) -> list[dict[str, str]]:
    """Хатар — ``project`` метавонад ``NULL`` бошад (хатари сатҳи ширкат).

    Ҳамон ду дарвозаи ``views_risk.get_queryset``: scope-и лоиҳа ва §108
    (``visibility=restricted`` бе ``executive.view_sensitive`` умуман нест).
    Такрори ин ду шарт дар ин ҷо ҳатмист — ``get_queryset``-и viewset дар ин
    роҳ иҷро намешавад.
    """
    from .models_risk import ProjectRisk, RiskVisibility

    base = ProjectRisk.objects.for_company_id(ctx.company_id).filter(
        risk_scope_q(ctx.project_ids) & _terms(ctx, ("title",))
    )
    if not ctx.allows(VIEW_SENSITIVE):
        base = base.exclude(visibility=RiskVisibility.RESTRICTED)
    rows = base.order_by("-exposure", "pk").values("pk", "title", "level", "status")[: ctx.limit]
    return [
        _item("risk", row["pk"], row["title"], f"{row['level']}/{row['status']}") for row in rows
    ]


#: Навъ → созандаи натиҷа. Ҷадвал будани он маънои онро дорад, ки илова
#: кардани навъи нав ду сатр аст (иҷозат + созанда) ва ҳеҷ ``if``-и нав.
_BUILDERS: Final[dict[str, Callable[[SearchContext], list[dict[str, str]]]]] = {
    "project": _projects,
    "customer": _customers,
    "unit": _units,
    "supplier": _suppliers,
    "worker": _workers,
    "contract": _contracts,
    "po": _purchase_orders,
    "invoice": _invoices,
    "risk": _risks,
}


# =============================================================================
# Дарвоза
# =============================================================================
def resolve_types(raw: str | None) -> tuple[str, ...]:
    """``"project,unit"`` → ``("project", "unit")``; холӣ → ҲАМА навъ.

    Навъи ношинос ``ValidationError`` мегирад, на «оромона рад карда мешавад»:
    хатои имлои мизоҷ бояд ошкор шавад, вагарна frontend абадан рӯйхати холӣ
    мегирифт ва сабабро намедонист.
    """
    if not raw:
        return SEARCH_TYPES
    requested = tuple(item.strip() for item in raw.split(",") if item.strip())
    unknown = [item for item in requested if item not in SEARCH_TYPES]
    if unknown:
        raise err.ValidationError(
            details={"types": unknown, "allowed": list(SEARCH_TYPES)},
        )
    return requested or SEARCH_TYPES


def _clean_term(raw: str | None) -> str:
    term = (raw or "").strip()
    if len(term) < MIN_TERM_LENGTH:
        raise err.ValidationError(
            "Матни ҷустуҷӯ хеле кӯтоҳ аст.",
            details={"field": "q", "min_length": MIN_TERM_LENGTH},
        )
    if len(term) > MAX_TERM_LENGTH:
        raise err.ValidationError(
            "Матни ҷустуҷӯ хеле дароз аст.",
            details={"field": "q", "max_length": MAX_TERM_LENGTH},
        )
    return term


def search(
    company,
    *,
    membership,
    term: str | None,
    types: str | None = None,
    limit: int | None = None,
) -> dict[str, Any]:
    """``GET /executive/search/`` — натиҷаи гурӯҳбандишуда аз рӯи навъ.

    Тартиби ҳатмӣ:

    1. ``accessible_project_ids`` — он ҳам дарвозаи ``executive.view`` аст ва
       ҳам scope-и лоиҳа (ҳамон қарордоди ``engine.build_query``);
    2. иҷозатҳо ЯК бор хонда мешаванд;
    3. танҳо навъҳои ИҶОЗАТДОДАШУДА пурсида мешаванд.

    Ҷавоб: ``{query, types, count, truncated, results: [...], counts: {...}}``.
    ``counts`` танҳо навъҳои иҷозатдодашударо дорад — навъи манъшуда УМУМАН
    калид надорад (на ``0``): сифр «ёфт нашуд» хонда мешавад ва ин дурӯғ аст.
    """
    scope = authz.accessible_project_ids(membership)  # дарвозаи ``executive.view``
    granted = frozenset(authz.permission_codes(membership))
    ctx = SearchContext(
        company_id=getattr(company, "pk", company),
        project_ids=scope,
        term=_clean_term(term),
        limit=max(1, min(int(limit or PER_TYPE_LIMIT), PER_TYPE_LIMIT)),
        permissions=granted,
    )

    requested = resolve_types(types)
    allowed = [code for code in requested if TYPE_PERMISSIONS[code] in granted]

    results: list[dict[str, str]] = []
    counts: dict[str, int] = {}
    truncated = False
    for code in allowed:
        if len(results) >= TOTAL_LIMIT:
            truncated = True
            break
        items = _BUILDERS[code](ctx)
        room = TOTAL_LIMIT - len(results)
        if len(items) > room:
            items = items[:room]
            truncated = True
        counts[code] = len(items)
        results.extend(items)

    return {
        "query": ctx.term,
        "types": allowed,
        "count": len(results),
        "truncated": truncated,
        "counts": counts,
        "results": results,
    }
