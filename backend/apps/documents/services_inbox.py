"""Сабади ЯГОНАИ тасдиқ — федератсияи се манбаъ (Phase 13, W1-A).

*** МАСЪАЛА ***

Дар лоиҳа СЕ ҷадвали қарори мустақил ҳаст ва ҳар кадоме таърихи худро дорад:

1. ``procurement_approval_decision`` — муҳаррики МАРКАЗӢ (PR, PO, буҷет, смета,
   шартномаи лоиҳа, ҳисобномаи таъминотчӣ, фармони тағйирот): сиёсат + занҷири
   қадамҳо;
2. ``construction_document_approval`` — сатри «интизорӣ» барои ҳар
   тасдиқкунандаи як РЕВИЗИЯ;
3. ``portal_customer_contract_approval`` — сабти append-only-и тасдиқи ДОХИЛИИ
   шартномаи муштарӣ.

Барои корбар ин се навбат нест — як рӯйхати «чӣ имзои маро интизор аст». То ин
мавҷ ӯ маҷбур буд се экрани гуногунро кушояд ва дар ҳеҷ кадоме намедонист, ки
дар дуи дигар чӣ мехобад.

*** ЧАРО МОДЕЛИ «ҚАДАМИ УМУМӢ» СОХТА НАМЕШАВАД ***

Ҷолиб буд як ``ApprovalTask``-и умумӣ сохтан ва ҳар се доменро ба он кӯчонидан.
Ин ҳамон хатоест, ки ``registry.py`` дар бораи ҳуҷҷат шарҳ медиҳад: се домен се
қоидаи ВОҚЕАН гуногун доранд (занҷири сиёсатӣ / рӯйхати номӣ ба ревизия /
сабти оддии append-only), ва модели умумӣ ё ҳар серо содда мекард, ё ба
ҷамъбасти ҳамаи истисноҳо табдил меёфт. Бинобар ин ин ҷо қабати ФЕДЕРАТСИЯ
аст: ҳеҷ сатр соҳиб намешавад, ҳеҷ қоида такрор намешавад.

*** ДИСПЕТЧЕРИ ҚАРОР — ЧӢ ВОҚЕАН КОР МЕКУНАД ВА ЧӢ ҚАРЗ АСТ ***

``POST /approvals/{kind}/{id}/decide/`` мантиқи тасдиқро ТАКРОР НАМЕКУНАД: он
маҳз ҳамон функсияи домениро даъват мекунад, ки endpoint-и домен даъват
мекард. Ҳар се домен пуштибонӣ мешавад, вале бо ду фарқи ОШКОР:

* **``expected_version``** танҳо аз ҷониби ``construction_document`` талаб
  мешавад — сервиси он ``lock_and_check`` дорад. Дархост барои навъҳои дигар
  онро ТАЛАБ НАМЕКУНАД (талаб кардани version-и «беэътибор» мизоҷро маҷбур
  мекард қимати бардурӯғ фиристад);
* **``project_contract`` тугмаи «рад» НАДОРАД** — дар домени молия рад кардани
  шартнома гузариши ҳолат аст (``transition``), на функсияи ``reject``. Банд
  ``available_decisions=["approved"]`` мегирад, то UI тугмаи дурӯғ насозад.

*** ДЕЛЕГАТСИЯ — ЧӢ ҲАЛ МЕШАВАД ВА ЧӢ НЕ (ҚАРЗИ ОШКОР) ***

Делегатсия ТАНҲО дар муҳаррики МАРКАЗӢ ҳал мешавад: маҳз он супоришро бо
``ApprovalStep`` муайян мекунад ва ``advance_chain`` метавонад делегаторро ба
ҷои делегат ба қадам мувофиқ кунад.

Барои ду манбаи дигар делегатсия ҳал НАМЕШАВАД ва ин қасдан аст:

* ``ConstructionDocumentApproval`` сатри худро бо ҷуфти ``(revision, approver)``
  муайян мекунад — делегат чунин сатр НАДОРАД ва сохтани он маънои таҳрири
  ``apps/construction/services_document.py``-ро дошт;
* ``CustomerContractApproval`` умуман навбати ШАХСӢ надорад: ҳар соҳиби
  ``customers.manage_contracts`` метавонад тасдиқ кунад, бинобар ин «супориши
  ман» дар он мафҳум нест ва делегатсия чизе намедиҳад.

Ин қарз дар ``docs`` низ ҳамчун W1-B пешниҳод шудааст. Сабад ҳеҷ гоҳ банди
делегатии ин ду манбаъро НАМЕСОЗАД — яъне «тугмаи кордор»-и дурӯғ вуҷуд надорад.

Аз мавҷи W3-A ин марз дигар ПИНҲОН нест: ``InboxKind.supports_delegation``
онро ошкоро эълон мекунад, ``GET /documents/approval-kinds/`` онро ба UI
медиҳад, ва ``services_delegation._validate_kinds`` навъи делегатсиянопазирро
бо ``422`` рад мекунад. То ин лаҳза корбар метавонист делегатсияро ба
``construction_document`` маҳдуд кунад ва он сатр ХОМӮШОНА ҳеҷ кор намекард —
маҳз ҳамон «имконияти холӣ», ки манъ аст.
"""

from __future__ import annotations

import datetime as dt
from collections.abc import Callable
from dataclasses import dataclass
from importlib import import_module
from typing import Any, Final

from django.utils import timezone

from apps.common import exceptions as err

__all__ = [
    "DELEGATABLE_SOURCES",
    "MAX_INBOX_ITEMS",
    "OVERDUE_AFTER_DAYS",
    "InboxKind",
    "decide",
    "delegatable_kinds",
    "inbox_items",
    "inbox_kinds",
]

#: Ҳадди рӯйхат — сабад рӯйхати КОР аст, на ҳисобот (ҳамон ``MAX_SECTION_ITEMS``).
MAX_INBOX_ITEMS: Final = 100

#: Пас аз чанд рӯз супориш «дер мондааст» ҳисоб мешавад.
#:
#: 【ЧАРО РАҚАМИ СОБИТ, НА SLA-и ҶАДВАЛӢ】Дар лоиҳа модели SLA барои тасдиқ
#: вуҷуд надорад ва сохтани он дар ин мавҷ маънои як ҷадвали нави танзимот,
#: экрани идора ва мигратсияро дошт. Филтри ``?overdue=true`` бе ҳеҷ ҳадде
#: маъно надорад, бинобар ин ҳадди СОБИТ эълон мешавад — ошкор, санҷидашаванда
#: ва бе қарзи пинҳон.
OVERDUE_AFTER_DAYS: Final = 3

_LABEL_PREFIX: Final = "documents.approvals."

#: Манбаъҳо. Сатр аст, на синф — ҳамон қарордоди ``DocumentKind.module``.
SOURCE_ENGINE: Final = "engine"
SOURCE_CONSTRUCTION: Final = "construction"
SOURCE_PORTAL: Final = "portal"

#: Манбаъҳое, ки делегатсияро ВОҚЕАН ҳал мекунанд.
#:
#: 【ЧАРО ТАНҲО МУҲАРРИКИ МАРКАЗӢ】Ниг. «ДЕЛЕГАТСИЯ — ЧӢ ҲАЛ МЕШАВАД ВА ЧӢ НЕ»
#: дар docstring-и модул: маҳз ``apps/procurement/services_approvals.py``
#: супоришро бо ``ApprovalStep`` муайян мекунад ва ``_delegated_step`` метавонад
#: делегаторро ба ҷои делегат ба қадам мувофиқ кунад. Дар ду манбаи дигар
#: чунин қадам умуман вуҷуд надорад.
#:
#: Рӯйхат аст, на ``== SOURCE_ENGINE``-и парокандаи дар се ҷо: рӯзе, ки манбаи
#: сеюми делегатсиядор пайдо шавад, ЯК сатр иваз мешавад ва ҳам сарҳади
#: ``approval-kinds/``, ҳам дарвозаи ``create_delegation`` якбора нав мешаванд.
DELEGATABLE_SOURCES: Final[tuple[str, ...]] = (SOURCE_ENGINE,)


@dataclass(frozen=True)
class InboxKind:
    """Як навъи супориши тасдиқ дар сабади ягона."""

    code: str
    module: str
    label_key: str
    #: Иҷозати ДИДАНИ банд. ``approval.inbox_view`` танҳо дари вурудро мекушояд
    #: — ҳамон қоидаи амниятии ``documents/registry.py``.
    view_permission: str
    #: Иҷозати ВОҚЕИИ қарор — ҳамон коде, ки endpoint-и домен талаб мекунад.
    decide_permission: str
    url_template: str
    source: str
    #: Қарорҳое, ки диспетчер ВОҚЕАН иҷро карда метавонад.
    decisions: tuple[str, ...]
    #: Оё сервиси домен ``expected_version``-ро талаб мекунад.
    needs_expected_version: bool
    #: ``ApprovalDocumentType`` — танҳо барои манбаи муҳаррики марказӣ.
    document_type: str = ""

    @property
    def supports_delegation(self) -> bool:
        """Оё делегатсия барои ин навъ ВОҚЕАН кор мекунад.

        ХОСИЯТ аст, на майдони эълоншуда: майдон метавонист бо ``source`` аз
        ҳам фарқ кунад (касе манбаи навро илова мекунад ва байрақро фаромӯш) —
        ва маҳз ҳамин ноҳамоҳангӣ «навъи интихобшаванда, вале беэътибор»-ро
        бармегардонд. Манбаи ягонаи ҳақиқат ``DELEGATABLE_SOURCES`` аст.
        """
        return self.source in DELEGATABLE_SOURCES


def delegatable_kinds() -> tuple[str, ...]:
    """Кодҳои навъе, ки делегатсияро қабул мекунанд — тартиби устувор.

    Ҳам сарҳади ``approval-kinds/`` ва ҳам дарвозаи ``create_delegation``
    маҳз ҳаминро мехонанд, то рӯйхати «раво» дар ду ҷо аз ҳам фарқ накунад.
    """
    return tuple(sorted(code for code, row in inbox_kinds().items() if row.supports_delegation))


def inbox_kinds() -> dict[str, InboxKind]:
    """Реестри навъҳои сабад: ``код -> InboxKind``.

    ФУНКСИЯ аст, на константаи модул: реестри муҳаррики марказӣ
    (``_pending_specs``) моделҳои ``finance``-ро import мекунад ва ``finance``
    худаш ``procurement``-ро — константаи сатҳи модул даври import месохт
    (ҳамон сабаби худи ``_pending_specs``).
    """
    from apps.procurement.services_approvals import _pending_specs

    kinds: dict[str, InboxKind] = {}
    for spec in _pending_specs():
        decisions = ("approved",) if not spec.reject_service else ("approved", "rejected")
        kinds[spec.source_type] = InboxKind(
            code=spec.source_type,
            module=spec.url_template.strip("/").split("/")[0],
            label_key=f"{_LABEL_PREFIX}{spec.source_type}.label",
            view_permission=spec.view_permission,
            decide_permission=spec.decide_permission,
            url_template=spec.url_template,
            source=SOURCE_ENGINE,
            decisions=decisions,
            needs_expected_version=False,
            document_type=spec.document_type,
        )
    for kind in _DOMAIN_KINDS:
        kinds[kind.code] = kind
    return kinds


#: Ду навъи манбаи ДОМЕН (берун аз муҳаррики марказӣ).
_DOMAIN_KINDS: Final[tuple[InboxKind, ...]] = (
    InboxKind(
        code="construction_document",
        module="construction",
        label_key=f"{_LABEL_PREFIX}construction_document.label",
        view_permission="construction.view",
        decide_permission="construction.approve",
        url_template="/construction/documents/{id}",
        source=SOURCE_CONSTRUCTION,
        decisions=("approved", "rejected"),
        # ``services_document._decide`` ``lock_and_check`` дорад — бе version
        # ду тасдиқкунандаи ҳамзамон ҳолати ҳуҷҷатро аз ҳам мепӯшонданд.
        needs_expected_version=True,
    ),
    InboxKind(
        code="customer_contract",
        module="portal",
        label_key=f"{_LABEL_PREFIX}customer_contract.label",
        view_permission="customers.view",
        decide_permission="customers.manage_contracts",
        url_template="/customers/contracts/{id}",
        source=SOURCE_PORTAL,
        decisions=("approved", "rejected"),
        needs_expected_version=False,
    ),
)


def require_kind(code: str) -> InboxKind:
    """Навъи сабад; коди ношинос → ``DOCUMENT_KIND_UNKNOWN`` (422).

    Ҳамон коди хатои ``registry.require_kind`` истифода мешавад ва ин қасдан
    аст: барои мизоҷ «навъи ношинос» як ҳодиса аст, новобаста аз он ки он дар
    феҳристи ҳуҷҷат ё дар сабади тасдиқ рух додааст.
    """
    kinds = inbox_kinds()
    kind = kinds.get(code)
    if kind is None:
        raise err.DocumentKindUnknown(
            details={"field": "kind", "kind": code, "known": sorted(kinds)}
        )
    return kind


# =============================================================================
# Хониш — федератсияи се манбаъ
# =============================================================================
def inbox_items(
    company,
    *,
    membership,
    has_permission: Callable[[str], bool],
    module: str = "",
    kind: str = "",
    overdue: bool = False,
    now: dt.datetime | None = None,
) -> list[dict[str, Any]]:
    """Ҳамаи супоришҳои тасдиқи корбар аз ҳар СЕ манбаъ.

    Буҷети дархост СОБИТ аст ва аз шумораи бандҳо вобаста НЕСТ:

    * муҳаррики марказӣ — то 3 пурсиш барои ҳар навъ (сиёсатҳо, ҳуҷҷатҳо,
      қарорҳо) + 1 пурсиши делегатсия;
    * сохтмон — 1 пурсиш;
    * портал — 1 пурсиш (зерпурсиши ``NOT IN`` дар дохили ҳамон як).

    Ҳеҷ пурсиш дар дохили давр аз рӯи банд нест — маҳз ҳаминро тести
    ``test_query_budget_is_flat`` бо 3 ва 30 банд месанҷад.
    """
    moment = now or timezone.now()
    kinds = inbox_kinds()
    allowed = {code: row for code, row in kinds.items() if has_permission(row.view_permission)}
    if kind:
        require_kind(kind)
        allowed = {code: row for code, row in allowed.items() if code == kind}
    if module:
        allowed = {code: row for code, row in allowed.items() if row.module == module}

    # Иҷозати ҚАРОР як бор барои ҳар НАВЪ ҳисоб мешавад, на барои ҳар банд:
    # даъвати ``has_permission`` дар дохили давр маҳз ҳамон N+1-е буд, ки
    # ``test_query_budget_is_flat`` онро мегирад.
    decidable = {code: bool(has_permission(row.decide_permission)) for code, row in allowed.items()}

    items: list[dict[str, Any]] = []
    if any(row.source == SOURCE_ENGINE for row in allowed.values()):
        items += _engine_items(membership, allowed, moment, decidable)
    if any(row.source == SOURCE_CONSTRUCTION for row in allowed.values()):
        items += _construction_items(
            company, membership, kinds["construction_document"], moment, decidable
        )
    if any(row.source == SOURCE_PORTAL for row in allowed.values()):
        items += _portal_items(company, membership, kinds["customer_contract"], moment, decidable)

    if overdue:
        items = [item for item in items if item["overdue"]]
    # Тартиби ДЕТЕРМИНИСТӢ: кӯҳнатарин аввал; баробарӣ бо навъ ва ID.
    items.sort(key=lambda item: (item["requested_at"], item["kind"], item["document_id"]))
    return items[:MAX_INBOX_ITEMS]


def _item(
    kind: InboxKind,
    *,
    document_id: Any,
    title: str,
    number: str,
    requested_at: dt.datetime,
    requested_by: dict[str, str],
    status: str,
    moment: dt.datetime,
    amount: str | None = None,
    currency: str = "",
    project_id: str | None = None,
    step_sequence: int | None = None,
    on_behalf_of: dict[str, str] | None = None,
    can_decide: bool = False,
    row_version: int | None = None,
) -> dict[str, Any]:
    """Як банди сабад — ЯГОНА ҷои сохтани шакли банд.

    Ҳар се манбаъ маҳз аз ҳамин ҷо мегузаранд, то майдони фаромӯшшуда дар яке
    аз онҳо имконнопазир бошад.
    """
    identifier = str(document_id)
    return {
        "kind": kind.code,
        "label_key": kind.label_key,
        "module": kind.module,
        "document_id": identifier,
        "title": title or number,
        "number": number,
        "requested_at": requested_at,
        "requested_by": requested_by,
        "amount": amount,
        "currency": currency,
        "project_id": project_id,
        "status": status,
        "step_sequence": step_sequence,
        "url": kind.url_template.format(id=identifier),
        "on_behalf_of": on_behalf_of,
        "overdue": _is_overdue(requested_at, moment),
        "can_decide": can_decide,
        "available_decisions": list(kind.decisions) if can_decide else [],
        "needs_expected_version": kind.needs_expected_version,
        "row_version": row_version,
        # §132-и Маркази назорат: банди «мурда» манъ аст — амали воқеӣ ҳамеша
        # ё роҳи худро дорад, ё ошкоро ``None`` мешавад.
        "decision_endpoint": (
            f"/api/v1/documents/approvals/{kind.code}/{identifier}/decide/" if can_decide else None
        ),
    }


def _is_overdue(requested_at: dt.datetime, moment: dt.datetime) -> bool:
    if requested_at is None:  # pragma: no cover — ҳар сатр ``created_at`` дорад
        return False
    return (moment - requested_at) > dt.timedelta(days=OVERDUE_AFTER_DAYS)


def _engine_items(
    membership, allowed: dict[str, InboxKind], moment, decidable: dict[str, bool]
) -> list[dict[str, Any]]:
    """Манбаи 1 — муҳаррики марказӣ. Мантиқи навбат ТАКРОР НАМЕШАВАД."""
    from apps.procurement.services_approvals import pending_approvals_for

    items: list[dict[str, Any]] = []
    for row in pending_approvals_for(membership):
        kind = allowed.get(row["source_type"])
        if kind is None or kind.source != SOURCE_ENGINE:
            continue
        items.append(
            _item(
                kind,
                document_id=row["source_id"],
                title=row.get("title", ""),
                number=row["number"],
                requested_at=row["submitted_at"],
                requested_by=row.get("requested_by") or {"user_id": "", "display_name": ""},
                status=row["status"],
                moment=moment,
                amount=row["amount"],
                currency=row["currency"],
                project_id=row["project_id"],
                step_sequence=row["step_sequence"],
                on_behalf_of=row.get("on_behalf_of"),
                can_decide=decidable.get(kind.code, False),
            )
        )
    return items


def _construction_items(
    company, membership, kind: InboxKind, moment, decidable: dict[str, bool]
) -> list[dict[str, Any]]:
    """Манбаи 2 — сатрҳои ``pending``-и ревизияи ҶОРИИ ҳуҷҷати сохтмон.

    ``revision=document.current_revision`` ҳатмист: пас аз ревизияи нав сатрҳои
    ревизияи кӯҳна ҳанӯз ``pending`` мемонанд ва бе ин филтр сабад супоришҳои
    аллакай бемаъноро нишон медод.
    """
    from apps.construction.models_document import (
        ConstructionDocumentApproval,
        DocumentApprovalDecision,
        DocumentStatus,
    )

    rows = (
        ConstructionDocumentApproval.objects.for_company(company)
        .filter(
            approver_id=membership.user_id,
            decision=DocumentApprovalDecision.PENDING,
            document__status=DocumentStatus.UNDER_REVIEW,
        )
        .select_related("document", "document__created_by")
        .order_by("document__created_at", "pk")[: MAX_INBOX_ITEMS + 1]
    )
    items: list[dict[str, Any]] = []
    for row in rows:
        document = row.document
        if document.current_revision_id != row.revision_id:
            continue
        items.append(
            _item(
                kind,
                document_id=document.pk,
                title=document.title,
                number=document.document_number,
                requested_at=document.updated_at or document.created_at,
                requested_by=_user_ref(document.created_by),
                status=document.status,
                moment=moment,
                project_id=str(document.project_id) if document.project_id else None,
                step_sequence=row.sequence,
                # Делегатсия ба ин манбаъ ҳал НАМЕШАВАД — ниг. docstring-и модул.
                on_behalf_of=None,
                can_decide=decidable.get(kind.code, False),
                row_version=document.row_version,
            )
        )
    return items


def _portal_items(
    company, membership, kind: InboxKind, moment, decidable: dict[str, bool]
) -> list[dict[str, Any]]:
    """Манбаи 3 — шартномаи муштарӣ, ки тасдиқи ДОХИЛИИ он ҳанӯз нест.

    【ЧАРО ``prepared`` ВА ЧАРО «БЕ САТРИ ҚАРОР»】``CustomerContractApproval``
    навбати шахсӣ НАДОРАД: он танҳо мегӯяд «кӣ иҷозат дод». Бинобар ин ягона
    таърифи маънодори «интизори қарор» ҳолати ``prepared`` (омода, вале ҳанӯз
    ба муштарӣ нарафта) + набудани ҳар гуна сатри қарор аст. Ин супориши
    ГУРӮҲист, на шахсӣ — ``on_behalf_of`` барои он ҳеҷ гоҳ пур намешавад.
    """
    from apps.portal.models_contract import (
        CustomerContract,
        CustomerContractApproval,
        CustomerContractStatus,
    )

    decided = CustomerContractApproval.objects.for_company(company).values("contract_id")
    rows = (
        CustomerContract.objects.for_company(company)
        .filter(status=CustomerContractStatus.PREPARED)
        .exclude(pk__in=decided)
        .select_related("created_by")
        .order_by("created_at", "pk")[: MAX_INBOX_ITEMS + 1]
    )
    return [
        _item(
            kind,
            document_id=contract.pk,
            title=contract.contract_number,
            number=contract.contract_number,
            requested_at=contract.created_at,
            requested_by=_user_ref(contract.created_by),
            status=contract.status,
            moment=moment,
            amount=str(contract.contract_value),
            currency=contract.currency,
            on_behalf_of=None,
            can_decide=decidable.get(kind.code, False),
            row_version=contract.row_version,
        )
        for contract in rows
    ]


def _user_ref(user) -> dict[str, str]:
    if user is None:
        return {"user_id": "", "display_name": ""}
    full_name = getattr(user, "get_full_name", None)
    display = (full_name() if callable(full_name) else "") or getattr(user, "email", "")
    return {"user_id": str(user.pk), "display_name": str(display)}


# =============================================================================
# Навиштан — диспетчери қарор
# =============================================================================
#: Қарорҳои ЯГОНАИ сарҳад. Ҳар домен вокабуляри худро дорад
#: (``approved_with_comments``, ``returned``…), вале сабад маҳз ду калимаро
#: мефаҳмад: тугмаи сеюм дар се домен се маънои гуногун медод.
DECISION_APPROVED: Final = "approved"
DECISION_REJECTED: Final = "rejected"
DECISIONS: Final[tuple[str, ...]] = (DECISION_APPROVED, DECISION_REJECTED)


def decide(
    company,
    *,
    membership,
    kind: str,
    document_id: Any,
    decision: str,
    reason: str = "",
    expected_version: int | None = None,
    has_permission: Callable[[str], bool] | None = None,
    request: Any = None,
) -> dict[str, Any]:
    """Қарорро ба сервиси ДОМЕН мефиристад; ҳеҷ мантиқи тасдиқ ин ҷо нест.

    Бармегардонад ``{"kind", "document_id", "decision", "status"}`` — сабад
    ҳолати нави ҳуҷҷатро медиҳад, вале худи ҳуҷҷатро СЕРИАЛИЗАТСИЯ НАМЕКУНАД:
    шакли ҷавоби ҳар домен қарордоди ҲАМОН домен аст ва такрори он дар ин ҷо
    ду схемаи ба ҳам нобаробарро месохт.
    """
    row = require_kind(kind)
    if decision not in DECISIONS:
        raise err.ValidationError(
            "Қарори тасдиқ нодуруст аст.",
            details={"field": "decision", "decision": decision, "allowed": list(DECISIONS)},
        )
    if has_permission is not None and not has_permission(row.decide_permission):
        raise err.DocumentAccessDenied(
            details={"kind": row.code, "required_permission": row.decide_permission}
        )
    if decision not in row.decisions:
        raise err.BusinessRuleViolation(
            "Ин қарор барои навъи мазкур аз сабад иҷро намешавад.",
            details={
                "reason": "decision_not_supported",
                "kind": row.code,
                "decision": decision,
                "allowed": list(row.decisions),
                "url": row.url_template.format(id=document_id),
            },
        )
    if row.needs_expected_version and expected_version is None:
        raise err.ExpectedVersionRequired()

    if row.source == SOURCE_ENGINE:
        return _decide_engine(
            company,
            row=row,
            membership=membership,
            document_id=document_id,
            decision=decision,
            reason=reason,
            request=request,
        )
    if row.source == SOURCE_CONSTRUCTION:
        return _decide_construction(
            company,
            row=row,
            membership=membership,
            document_id=document_id,
            decision=decision,
            reason=reason,
            expected_version=expected_version,
            request=request,
        )
    return _decide_portal(
        company,
        row=row,
        membership=membership,
        document_id=document_id,
        decision=decision,
        reason=reason,
        request=request,
    )


def _load_service(path: str) -> Callable[..., Any]:
    module_path, _, name = path.partition(":")
    return getattr(import_module(module_path), name)


def _decide_engine(company, *, row, membership, document_id, decision, reason, request):
    """Ҳафт ҷараёни муҳаррики марказӣ — ЯК имзои функсия барои ҳамааш.

    Ҳамаи ҳафт сервиси домен қарордоди ЯКХЕЛА доранд
    (``(document, *, membership, reason, request)``) ва маҳз ҳамин имзои
    муштарак диспетчери ягонаро имконпазир кард. Агар яке аз онҳо рӯзе имзоро
    иваз кунад, ин ҷо ``TypeError`` мебарояд ва тести сабад онро фавран
    мегирад — на корбар дар браузер.
    """
    from apps.procurement.services_approvals import _load_model, spec_for_document_type

    spec = spec_for_document_type(row.document_type)
    if spec is None:  # pragma: no cover — реестр ҳамеша spec дорад
        raise err.DocumentKindUnknown(details={"field": "kind", "kind": row.code})
    model = _load_model(spec.model_path)
    document = model.objects.for_company(company).filter(pk=document_id).first()
    if document is None:
        raise err.DocumentNotFound(details={"kind": row.code, "document_id": str(document_id)})
    service = _load_service(
        spec.approve_service if decision == DECISION_APPROVED else spec.reject_service
    )
    updated = service(document, membership=membership, reason=reason, request=request)
    return _result(row, document_id, decision, updated)


def _decide_construction(
    company, *, row, membership, document_id, decision, reason, expected_version, request
):
    from apps.construction import services_document
    from apps.construction.models_document import ConstructionDocument

    document = ConstructionDocument.objects.for_company(company).filter(pk=document_id).first()
    if document is None:
        raise err.DocumentNotFound(details={"kind": row.code, "document_id": str(document_id)})
    if decision == DECISION_APPROVED:
        updated = services_document.approve_document(
            document=document,
            actor=membership.user,
            expected_version=expected_version,
            comment=reason,
            request=request,
        )
    else:
        updated = services_document.reject_document(
            document=document,
            actor=membership.user,
            expected_version=expected_version,
            reason=reason,
            request=request,
        )
    return _result(row, document_id, decision, updated)


def _decide_portal(company, *, row, membership, document_id, decision, reason, request):
    from apps.portal import services_contract
    from apps.portal.models_contract import ContractApprovalDecision, CustomerContract

    contract = CustomerContract.objects.for_company(company).filter(pk=document_id).first()
    if contract is None:
        raise err.DocumentNotFound(details={"kind": row.code, "document_id": str(document_id)})
    services_contract.record_approval(
        contract=contract,
        decision=(
            ContractApprovalDecision.APPROVED
            if decision == DECISION_APPROVED
            else ContractApprovalDecision.REJECTED
        ),
        reason=reason,
        actor=membership.user,
        request=request,
    )
    return _result(row, document_id, decision, contract)


def _result(row: InboxKind, document_id: Any, decision: str, document: Any) -> dict[str, Any]:
    return {
        "kind": row.code,
        "document_id": str(document_id),
        "decision": decision,
        "status": getattr(document, "status", ""),
        "row_version": getattr(document, "row_version", None),
        "url": row.url_template.format(id=document_id),
    }
