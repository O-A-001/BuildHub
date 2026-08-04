"""Қабати хидматии вазифаҳои сохтмон (Phase 5.3).

*** ЧАРО МАТРИТСАИ ГУЗАРИШ МАҲЗ ИН ҶОСТ ***

Дар serializer гузориштан ду камбудии ҳалнашаванда дорад: (1) serializer танҳо
дар роҳи HTTP кор мекунад, вале ҳамон гузаришро import, Celery ва фармони
маъмурӣ низ иҷро мекунанд; (2) serializer ба сатри ҚУЛФШУДА дастрасӣ надорад,
бинобар ин ҳолати «пеш аз гузариш»-и он метавонад аллакай кӯҳна бошад. Ин ҷо
ҳар гузариш дар дохили ҳамон transaction-е санҷида мешавад, ки менависад.

*** ТАРТИБИ ҲАТМИИ ҲАР MUTATION ***

    1. ``lock_and_check``  — сатр қулф + ``row_version`` бо базаи ВОҚЕӢ муқоиса
    2. ``_guard_mutable``  — вазифа/волидайн бойгонӣ нашуда бошад
    3. матритса          — гузариш иҷозат дорад?
    4. иҷозати иловагӣ    — ``verified`` танҳо бо ``construction.approve``
    5. сабаб             — ``blocked``/``on_hold``/``cancelled``/бозкушоӣ
    6. қоидаҳои домен     — вобастагӣ, рӯйхати санҷиш, пешрафт
    7. навишт + ``row_version += 1``
    8. ``ConstructionStatusHistory`` + ``audit.record``

Қадами 7 ҳеҷ гоҳ пеш аз 1–6 намеояд: дар акси ҳол ду дархости ҳамзамон ҳарду
метавонистанд «санҷидам, дуруст буд» гӯянд ва баъд яке дигареро пахш кунад.
"""

from __future__ import annotations

import re
from collections.abc import Callable
from decimal import Decimal
from typing import Any

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.files import services as file_services
from apps.files.models import FileObject

from . import events, notifications
from .models import ConstructionLocation, ConstructionStatusHistory, WorkBreakdownNode
from .models_task import (
    MAX_COMMENT_LENGTH,
    ConstructionTask,
    ConstructionTaskAssignee,
    ConstructionTaskAttachment,
    ConstructionTaskChecklistItem,
    ConstructionTaskComment,
    TaskFollower,
)

#: Slug-и entity — ҳам барои ``audit``, ҳам барои ``ConstructionStatusHistory``
#: ва ҳам барои ``lock_and_check``. ЯГОНА қимат, то дар ҷустуҷӯи таърих
#: сатрҳои як домен ба ду ном тақсим нашаванд.
ENTITY = "construction_task"

# --- Кодҳои иҷозат (манбаъ: apps/permissions/constants.py) -------------------
VIEW_PERMISSION = "construction.view"
MANAGE_PERMISSION = "construction.manage"
ASSIGN_PERMISSION = "construction.assign"
APPROVE_PERMISSION = "construction.approve"
ARCHIVE_PERMISSION = "construction.archive"

Status = ConstructionTask.Status

# --- Матритсаи гузариш -------------------------------------------------------
#: Ҳар калид — ҳолати ҷорӣ, қимат — маҷмӯи ҳолатҳои иҷозатдодашуда.
#:
#: Қарорҳои асосии шакли ин ҷадвал:
#:
#: * ``draft`` танҳо ба ``planned`` (ё бекор) меравад — вазифаи нақшанашуда
#:   набояд якбора ба кор дарояд, вагарна ҷадвали лоиҳа дурӯғ мешавад;
#: * ба ``in_progress`` танҳо аз ``ready``/``blocked``/``on_hold`` — маҳз ҳамин
#:   ҷо санҷиши вобастагӣ кор мекунад ва аз ``planned`` рост даромадан онро
#:   давр мезад;
#: * ``completed`` ТАНҲО аз ``in_progress`` — кор бояд оғоз шуда бошад,
#:   вагарна «иҷро шуд»-и бе як рӯзи кор имконпазир мешуд;
#: * ``verified`` ТАНҲО аз ``completed`` — тасдиқ бидуни эълони иҷро маъно
#:   надорад;
#: * аз ``completed``/``verified``/``cancelled`` танҳо БОЗКУШОӢ мебарояд ва он
#:   ҳатман сабаб мехоҳад.
TRANSITIONS: dict[str, frozenset[str]] = {
    Status.DRAFT: frozenset({Status.PLANNED, Status.CANCELLED}),
    Status.PLANNED: frozenset({Status.DRAFT, Status.READY, Status.ON_HOLD, Status.CANCELLED}),
    Status.READY: frozenset(
        {Status.PLANNED, Status.IN_PROGRESS, Status.BLOCKED, Status.ON_HOLD, Status.CANCELLED}
    ),
    Status.IN_PROGRESS: frozenset(
        {Status.BLOCKED, Status.ON_HOLD, Status.COMPLETED, Status.CANCELLED}
    ),
    Status.BLOCKED: frozenset({Status.IN_PROGRESS, Status.ON_HOLD, Status.CANCELLED}),
    Status.ON_HOLD: frozenset({Status.READY, Status.IN_PROGRESS, Status.CANCELLED}),
    Status.COMPLETED: frozenset({Status.VERIFIED, Status.IN_PROGRESS}),
    Status.VERIFIED: frozenset({Status.IN_PROGRESS}),
    Status.CANCELLED: frozenset({Status.PLANNED}),
}

#: Ҳолатҳое, ки ба онҳо гузаштан ҳатман сабаб мехоҳад.
#:
#: ``on_hold`` қасдан дар ин рӯйхат аст: таваққуфи бе сабаб маҳз ҳамон ҳолатест,
#: ки пас аз як моҳ ҳеҷ кас шарҳ дода наметавонад — ва он ҳамеша дар ҳисоботи
#: таъхир пайдо мешавад.
REASON_REQUIRED_TARGETS: frozenset[str] = frozenset(
    {Status.BLOCKED, Status.ON_HOLD, Status.CANCELLED}
)

#: Гузаришҳои БОЗКУШОӢ — баргаштан аз ҳолати хотимавӣ. Ҳамеша сабаб мехоҳанд ва
#: ҳамеша аломатҳои хотимаро (вақт/муаллиф) тоза мекунанд.
REOPEN_TRANSITIONS: frozenset[tuple[str, str]] = frozenset(
    {
        (Status.COMPLETED, Status.IN_PROGRESS),
        (Status.VERIFIED, Status.IN_PROGRESS),
        (Status.CANCELLED, Status.PLANNED),
    }
)

#: Иҷозати ИЛОВАГӢ барои гузаришҳои алоҳида. Тасдиқ (``verified``) аз кори
#: муқаррарӣ ҷудо аст, то «худам кардам, худам қабул кардам» имконнопазир бошад.
EXTRA_PERMISSION_TRANSITIONS: dict[tuple[str, str], str] = {
    (Status.COMPLETED, Status.VERIFIED): APPROVE_PERMISSION,
}

#: Вобастагӣ иҷрошуда ҳисоб мешавад, агар пешгузашта ба яке аз инҳо расида
#: бошад. ``cancelled`` ҳам ин ҷост: кори аз нақша баровардашуда ҳеҷ гоҳ
#: анҷом намеёбад ва бе он вазифаи вобаста ҲАМЕША баста мемонд.
DEPENDENCY_SATISFIED_STATUSES: frozenset[str] = frozenset(
    {Status.COMPLETED, Status.VERIFIED, Status.CANCELLED}
)

#: Пешрафти ҳатмии ҳолати ``completed``.
COMPLETED_PROGRESS = Decimal("100.00")

#: Гузаришҳое, ки рӯйдоди realtime + огоҳинома мефиристанд (§19). Танҳо ин се
#: ҳолат гиранда доранд: ``blocked`` прораберо огоҳ мекунад, ``completed``/
#: ``verified`` занҷири тасдиқро. Гузаришҳои дигар (masalan ``ready``) хабари
#: фаврӣ намехоҳанд.
TRANSITION_EVENTS: dict[str, str] = {
    Status.BLOCKED: events.TASK_BLOCKED,
    Status.COMPLETED: events.TASK_COMPLETED,
    Status.VERIFIED: events.TASK_VERIFIED,
}

# --- Тозакунии матн ----------------------------------------------------------
_CONTROL_CHARS = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_HTML_TAG = re.compile(r"<[^>]*>")
_WHITESPACE = re.compile(r"\s+")
#: Аломатҳое, ки МАВҶУДИЯТИ онҳо кофист барои рад: тозакунии хомӯшона ин ҷо
#: хатарнок аст, зеро корбар намедонад, ки матни ӯ дигар шудааст.
_UNSAFE_MARKERS = (
    "<script",
    "<iframe",
    "<object",
    "<embed",
    "javascript:",
    "data:text/html",
    "onerror=",
    "onload=",
    "onclick=",
)

# --- Ҷадвали қатъии MIME<->extension барои замимаҳо --------------------------
# Ҳамон қарори ``apps/crm/services_attachments.py``: storage хондани сарлавҳаи
# объектро намедиҳад, бинобар ин magic bytes санҷида намешавад ва ҳимоя ба
# ҷуфти ҚАТЪИИ MIME↔extension такя мекунад. Ҳамаи қиматҳо зермаҷмӯи
# ``settings.FILE_ALLOWED_CONTENT_TYPES`` мебошанд.
IMAGE_CONTENT_TYPES: dict[str, tuple[str, ...]] = {
    "image/jpeg": (".jpg", ".jpeg"),
    "image/png": (".png",),
    "image/webp": (".webp",),
}
DOCUMENT_CONTENT_TYPES: dict[str, tuple[str, ...]] = {
    "application/pdf": (".pdf",),
    "application/vnd.ms-excel": (".xls",),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": (".xlsx",),
}
DRAWING_CONTENT_TYPES: dict[str, tuple[str, ...]] = {
    "application/pdf": (".pdf",),
    "image/png": (".png",),
    "image/jpeg": (".jpg", ".jpeg"),
}
ALLOWED_BY_ATTACHMENT_KIND: dict[str, dict[str, tuple[str, ...]]] = {
    ConstructionTaskAttachment.Kind.PHOTO: IMAGE_CONTENT_TYPES,
    ConstructionTaskAttachment.Kind.DOCUMENT: DOCUMENT_CONTENT_TYPES,
    ConstructionTaskAttachment.Kind.DRAWING: DRAWING_CONTENT_TYPES,
    ConstructionTaskAttachment.Kind.OTHER: {**IMAGE_CONTENT_TYPES, **DOCUMENT_CONTENT_TYPES},
}

#: Дарозии ниҳоии номи файл баъди тозакунӣ (extension нигоҳ дошта мешавад).
MAX_FILENAME_LENGTH = 128


# =============================================================================
# Матритса — функсияҳои холис (бе база), то ҳам service ва ҳам API як ҷавоб диҳанд
# =============================================================================
def allowed_status_targets(current: str) -> frozenset[str]:
    """Ҳолатҳое, ки аз ``current`` расидан мумкин аст."""
    return TRANSITIONS.get(current, frozenset())


def transition_requires_reason(from_status: str, to_status: str) -> bool:
    """Оё ин гузариш сабаби ҳатмӣ мехоҳад?"""
    if (from_status, to_status) in REOPEN_TRANSITIONS:
        return True
    return to_status in REASON_REQUIRED_TARGETS


def transition_extra_permission(from_status: str, to_status: str) -> str | None:
    """Иҷозати иловагии лозимӣ барои ин гузариш (ё ``None``)."""
    return EXTRA_PERMISSION_TRANSITIONS.get((from_status, to_status))


def is_reopen(from_status: str, to_status: str) -> bool:
    """Оё ин гузариш бозкушоии сабти хотимаёфта аст?"""
    return (from_status, to_status) in REOPEN_TRANSITIONS


def allowed_transitions_detail(current: str) -> list[dict[str, Any]]:
    """Барои API: ҳар гузариши имконпазир бо талаботи сабаб/иҷозати он."""
    return sorted(
        (
            {
                "to_status": target,
                "requires_reason": transition_requires_reason(current, target),
                "required_permission": transition_extra_permission(current, target) or "",
                "is_reopen": is_reopen(current, target),
            }
            for target in allowed_status_targets(current)
        ),
        key=lambda item: str(item["to_status"]),
    )


# =============================================================================
# Тозакунии матн
# =============================================================================
def sanitize_text(value: Any, *, field: str, max_length: int, required: bool = True) -> str:
    """Матни СОФ бармегардонад: бе теги HTML, бе аломати идоракунӣ, бо ҳудуд.

    Ду қадам ҷудоанд ва тартиби онҳо муҳим аст:

    1. **Рад** — агар матн аломати возеҳи ҳамла дошта бошад (``<script``,
       ``javascript:``, ``onerror=`` ...). Тозакунии хомӯшонаи чунин матн
       корбарро дар бораи он ки паёмаш дигар шуд, бехабар мемонд;
    2. **Тоза** — тегҳои боқимондаи безарар (``<b>``) бароварда мешаванд, то
       дар база HTML-и озод нигоҳ дошта нашавад.

    Санҷиш пеш аз бартараф кардани фосилаҳо иҷро мешавад
    (``on error =``), вагарна ҷудокунандаҳо санҷишро давр мезаданд.
    """
    text = _CONTROL_CHARS.sub("", str(value or "")).strip()
    compact = _WHITESPACE.sub("", text).lower()
    for marker in _UNSAFE_MARKERS:
        if marker in compact:
            raise err.ValidationError(
                "Матн унсури хатарнок дорад.",
                details={"field": field, "reason": "unsafe_text", "marker": marker},
            )
    text = _HTML_TAG.sub("", text).strip()
    if not text:
        if required:
            raise err.ValidationError(
                "Матн холӣ буда наметавонад.",
                details={"field": field, "reason": "empty"},
            )
        return ""
    if len(text) > max_length:
        raise err.ValidationError(
            "Матн аз ҳад дароз аст.",
            details={"field": field, "reason": "too_long", "max_length": max_length},
        )
    return text


# =============================================================================
# Санҷишҳои муштарак
# =============================================================================
def _guard_mutable(task: ConstructionTask) -> None:
    """Mutation-и вазифаи бойгонишуда ё зери волидайни бойгонишуда манъ аст.

    Санҷиш маҳз дар service аст, зеро бойгонии волидайн (лоиҳа ё гиреҳи WBS) аз
    доираи ин домен берун иҷро мешавад ва view-и вазифа аз он хабар надорад.
    Бе ин дарвоза сабти нав ба шохаи «пӯшида» ворид мешуд ва ҳисоботи лоиҳаи
    бойгонишуда пас аз пӯшидан тағйир меёфт.
    """
    if task.archived_at is not None:
        raise err.Conflict(
            "Вазифа дар бойгонӣ аст — аввал барқарор кунед.",
            details={"reason": "task_archived", "task_id": str(task.pk)},
        )
    project = task.project
    if project.archived_at is not None or project.status == project.Status.ARCHIVED:
        raise err.Conflict(
            "Лоиҳа дар бойгонӣ аст — тағйири вазифа манъ.",
            details={"reason": "parent_archived", "parent": "project"},
        )
    node = task.wbs_node
    if node is not None and (
        node.archived_at is not None or node.status == WorkBreakdownNode.Status.ARCHIVED
    ):
        raise err.Conflict(
            "Гиреҳи WBS дар бойгонӣ аст — тағйири вазифа манъ.",
            details={"reason": "parent_archived", "parent": "wbs_node"},
        )


def guard_active_member(*, company, user, field: str) -> None:
    """Корбар бояд узви ФАЪОЛИ ҳамин ширкат бошад.

    Санҷиш маҳз дар қабати service аст, на дар serializer: ID-и корбар — бар
    хилофи объекти tenant-owned — дар queryset-и филтршуда «худ аз худ» ноаён
    намешавад. Бе ин дарвоза вазифаро ба корбари ширкати ДИГАР таъин кардан
    мумкин мебуд ва ӯ онро дар рӯйхати кори худ медид.
    """
    if user is None:
        return
    from apps.memberships.models import Membership

    is_member = Membership.objects.filter(
        company=company, user=user, status=Membership.Status.ACTIVE, deleted_at__isnull=True
    ).exists()
    if not is_member:
        raise err.CrossTenantReference(
            "Иҷрокунанда бояд узви фаъоли ҳамин ширкат бошад.",
            details={"field": field, "entity": "user", "user_id": str(user.pk)},
        )


def resolve_task_location(
    *, company, project, location: ConstructionLocation | None
) -> ConstructionLocation | None:
    """Ҷойгиршавӣ ҳатман аз ҲАМОН ширкат ва ҲАМОН лоиҳа бошад.

    Ҳарду ҳолат ЯК хато медиҳанд (``construction_location_invalid``), то
    мавҷудияти сатри ширкати дигар ошкор нашавад: «ин ID вуҷуд дорад, вале аз
    они шумо нест» худаш маълумот аст.

    *** ЧАРО ИН ``services_location.resolve_location``-РО ДАЪВАТ НАМЕКУНАД ***

    Он функсия вазифаи ДИГАР дорад: аз истинодҳои хом (``floor=X``) занҷири
    пурраро месозад ва сатри ``ConstructionLocation``-ро меёбад/месозад. Ин ҷо
    бошад ҷойгиршавии АЛЛАКАЙ САБТШУДА бо ID меояд ва танҳо як савол ҳаст —
    оё он ба ҳамин ширкат ва ҳамин лоиҳа тааллуқ дорад. Ҳамин занҷири
    сохташударо аз нав сохтан ҳам гарон буд, ҳам ҳеҷ хатои иловагиро намеёфт.
    """
    if location is None:
        return None
    if location.company_id != company.id or location.project_id != project.id:
        raise err.ConstructionLocationInvalid(
            details={
                "field": "location",
                "reason": "location_not_in_project",
                "location_id": str(location.pk),
                "project_id": str(project.pk),
            }
        )
    return location


def resolve_wbs_node(
    *, company, project, node: WorkBreakdownNode | None
) -> WorkBreakdownNode | None:
    """Гиреҳи WBS ҳатман аз ҳамон ширкат ва ҳамон лоиҳа бошад."""
    if node is None:
        return None
    if node.company_id != company.id:
        raise err.WbsNodeNotFound(details={"field": "wbs_node", "node_id": str(node.pk)})
    if node.project_id != project.id:
        raise err.HierarchyMismatch(
            "Гиреҳи WBS ба ин лоиҳа тааллуқ надорад.",
            details={
                "field": "wbs_node",
                "reason": "node_not_in_project",
                "node_id": str(node.pk),
                "project_id": str(project.pk),
            },
        )
    return node


def _guard_project(*, company, project) -> None:
    """Лоиҳа ҳатман аз ҳамин ширкат — вагарна 404-и беошкор."""
    if project is None or project.company_id != company.id:
        raise err.ConstructionWrongTenant(details={"entity": "project"})


def _guard_no_dependency_cycle(*, company, task_id, predecessor_ids: set[Any]) -> None:
    """Занҷири вобастагӣ набояд ба худи вазифа баргардад.

    Давра дар ин ҷо на «зебоии график», балки қулфи мурда аст: ҳар ду вазифа
    интизори дигаре мешуданд ва ҳеҷ кадоме ҳеҷ гоҳ ба ``in_progress``
    намегузашт. BFS аз рӯи пешгузаштагон меравад — ҳамон самте, ки санҷиши
    вобастагӣ истифода мебарад.

    *** ЧАРО ``for_company`` ДАР ХУДИ ПУРСИШ ***

    Бе он BFS метавонист ба сатри ширкати ДИГАР барояд ва занҷири «беруна»
    ба ширкати ҷорӣ хатои ``dependency_cycle_detected`` медод — яъне
    маълумоти ширкати бегона ба ҷавоби ин ширкат таъсир мекард. Гарчанде
    пайванди cross-tenant аз API сохта намешавад, санҷиши амниятӣ набояд ба
    «дар ҷои дигар аллакай манъ шудааст» такя кунад.
    """
    if task_id in predecessor_ids:
        raise err.DependencyCycleDetected(
            details={"reason": "self_dependency", "task_id": str(task_id)}
        )
    seen: set[Any] = set()
    frontier: set[Any] = set(predecessor_ids)
    while frontier:
        seen |= frontier
        parents = set(
            ConstructionTask.objects.for_company(company)
            .filter(successors__id__in=frontier)
            .values_list("id", flat=True)
            .distinct()
        )
        if task_id in parents:
            raise err.DependencyCycleDetected(details={"reason": "cycle", "task_id": str(task_id)})
        frontier = parents - seen


def resolve_predecessors(
    *, company, project, task_id, predecessors: list[ConstructionTask] | None
) -> list[ConstructionTask] | None:
    """Пешгузаштагонро месанҷад: ҳамон ширкат, ҳамон лоиҳа, бе давра."""
    if predecessors is None:
        return None
    for item in predecessors:
        if item.company_id != company.id:
            raise err.ConstructionWrongTenant(details={"entity": "task", "field": "predecessors"})
        if item.project_id != project.id:
            raise err.DependencyCrossProject(
                details={
                    "field": "predecessors",
                    "task_id": str(item.pk),
                    "project_id": str(project.pk),
                }
            )
    if task_id is not None:
        _guard_no_dependency_cycle(
            company=company, task_id=task_id, predecessor_ids={item.pk for item in predecessors}
        )
    return predecessors


def blocking_predecessors(task: ConstructionTask) -> list[ConstructionTask]:
    """Пешгузаштагоне, ки ҳанӯз ба ҳолати «иҷрошуда» нарасидаанд."""
    return list(task.predecessors.exclude(status__in=DEPENDENCY_SATISFIED_STATUSES))


def pending_required_checklist(task: ConstructionTask) -> list[ConstructionTaskChecklistItem]:
    """Бандҳои ҲАТМИИ рӯйхати санҷиш, ки ҳанӯз пур нашудаанд."""
    return list(task.checklist_items.filter(is_required=True, is_completed=False))


def _validate_percent(value: Any, *, field: str = "progress_percent") -> Decimal:
    """Фоиз ҳамеша ``Decimal``-и 0..100 — на float, на сатри озод."""
    try:
        percent = Decimal(str(value))
    except (TypeError, ValueError, ArithmeticError) as exc:
        raise err.ValidationError("Фоизи пешрафт нодуруст аст.", details={"field": field}) from exc
    if percent < 0 or percent > 100:
        raise err.ValidationError(
            "Фоизи пешрафт бояд аз 0 то 100 бошад.",
            details={"field": field, "reason": "out_of_range", "received": str(percent)},
        )
    return percent.quantize(Decimal("0.01"))


def _validate_priority(value: Any) -> str:
    """Аввалият аз рӯйхати сабтшуда.

    Санҷиш дар service такрор мешавад, гарчанде serializer ``ChoiceField``
    дорад: ҳамон функсияро import ва фармони маъмурӣ низ даъват мекунанд ва
    онҳо аз serializer намегузаранд.
    """
    if value not in ConstructionTask.Priority.values:
        raise err.ValidationError(
            "Аввалияти нодуруст.",
            details={"field": "priority", "allowed": sorted(ConstructionTask.Priority.values)},
        )
    return str(value)


def _validate_hours(value: Any) -> Decimal | None:
    """Соати нақшавӣ ``Decimal``-и ғайриманфӣ.

    Бе ин дарвоза қимати манфӣ ба ``ck_task_estimated_hours_non_negative``
    мерасид ва корбар ба ҷои хатои фаҳмо «server error»-и 500 мегирифт.
    """
    if value is None:
        return None
    try:
        hours = Decimal(str(value))
    except (TypeError, ValueError, ArithmeticError) as exc:
        raise err.ValidationError(
            "Соати нақшавӣ нодуруст аст.", details={"field": "estimated_hours"}
        ) from exc
    if hours < 0:
        raise err.ValidationError(
            "Соати нақшавӣ манфӣ буда наметавонад.",
            details={"field": "estimated_hours", "reason": "negative"},
        )
    return hours.quantize(Decimal("0.01"))


def _record_history(
    *,
    task: ConstructionTask,
    from_status: str,
    to_status: str,
    actor,
    reason: str = "",
    metadata: dict[str, Any] | None = None,
) -> ConstructionStatusHistory:
    """Сатри append-only барои ҳар гузариши ҳолат — бе истисно."""
    return ConstructionStatusHistory.objects.create(
        company=task.company,
        entity_type=ENTITY,
        entity_id=task.pk,
        project_id=task.project_id,
        from_status=from_status,
        to_status=to_status,
        reason=reason or "",
        changed_by=actor,
        metadata=metadata or {},
    )


def _audit(
    action: str,
    task: ConstructionTask,
    *,
    actor,
    old: Any = None,
    new: Any = None,
    reason: str = "",
    severity: str = "info",
    request=None,
) -> None:
    audit.record(
        f"{ENTITY}.{action}",
        company=task.company,
        actor=actor,
        entity_type=ENTITY,
        entity_id=task.pk,
        entity_label=str(task)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        request=request,
    )


# =============================================================================
# Сохтан ва навсозӣ
# =============================================================================
#: Майдонҳое, ки ``PATCH``-и оддӣ иваз карда метавонад. ``status`` дар ин
#: рӯйхат НЕСТ ва ҳеҷ гоҳ намеояд: як ``PATCH``-и «таҳрири сарлавҳа»
#: наметавонад вазифаро бе таърих, бе матритса ва бе аудит хотима диҳад.
UPDATABLE_FIELDS: tuple[str, ...] = (
    "title",
    "description",
    "priority",
    "planned_start_date",
    "planned_end_date",
    "actual_start_date",
    "actual_end_date",
    "progress_percent",
    "estimated_hours",
)


def create_task(
    *,
    company,
    actor,
    project,
    title: str,
    wbs_node: WorkBreakdownNode | None = None,
    location: ConstructionLocation | None = None,
    description: str = "",
    priority: str = ConstructionTask.Priority.NORMAL,
    planned_start_date=None,
    planned_end_date=None,
    estimated_hours: Decimal | None = None,
    responsible_user=None,
    predecessors: list[ConstructionTask] | None = None,
    request=None,
) -> ConstructionTask:
    """Вазифаи нав — ҳамеша дар ҳолати ``draft``.

    Ҳолати аввалия дар payload НЕСТ: агар мебуд, клиент метавонист вазифаро
    якбора ҳамчун ``completed`` созад ва тамоми занҷири санҷишро давр занад.
    """
    _guard_project(company=company, project=project)
    node = resolve_wbs_node(company=company, project=project, node=wbs_node)
    if node is not None and (
        node.archived_at is not None or node.status == WorkBreakdownNode.Status.ARCHIVED
    ):
        raise err.Conflict(
            "Гиреҳи WBS дар бойгонӣ аст — сохтани вазифа манъ.",
            details={"reason": "parent_archived", "parent": "wbs_node"},
        )
    if project.archived_at is not None or project.status == project.Status.ARCHIVED:
        raise err.Conflict(
            "Лоиҳа дар бойгонӣ аст — сохтани вазифа манъ.",
            details={"reason": "parent_archived", "parent": "project"},
        )
    place = resolve_task_location(company=company, project=project, location=location)
    guard_active_member(company=company, user=responsible_user, field="responsible_user")
    clean_title = sanitize_text(title, field="title", max_length=255)
    clean_description = sanitize_text(
        description, field="description", max_length=MAX_COMMENT_LENGTH, required=False
    )
    links = resolve_predecessors(
        company=company, project=project, task_id=None, predecessors=predecessors
    )
    clean_priority = _validate_priority(priority)
    clean_hours = _validate_hours(estimated_hours)
    _guard_planned_dates(planned_start_date, planned_end_date)

    with transaction.atomic():
        task = ConstructionTask.objects.create(
            company=company,
            project=project,
            wbs_node=node,
            location=place,
            title=clean_title,
            description=clean_description,
            priority=clean_priority,
            planned_start_date=planned_start_date,
            planned_end_date=planned_end_date,
            estimated_hours=clean_hours,
            responsible_user=responsible_user,
            status=Status.DRAFT,
            created_by=actor,
            updated_by=actor,
        )
        if links:
            task.predecessors.set(links)
        # Сатри аввали таърих: бе он «аз кай вуҷуд дорад» дар timeline холӣ
        # мемонд ва ҳисоботи давомнокӣ аз гузариши ДУЮМ сар мешуд.
        _record_history(
            task=task, from_status="", to_status=Status.DRAFT, actor=actor, reason="created"
        )
        _audit(
            "created",
            task,
            actor=actor,
            new={"title": task.title, "project": str(task.project_id)},
            severity="notice",
            request=request,
        )
        # Рӯйдод танҳо ПАС АЗ commit меравад — то ҳангоми rollback хабари дурӯғ
        # фиристода нашавад (``broadcast_construction`` ва огоҳинома best-effort).
        transaction.on_commit(
            lambda: notifications.emit_task(task, events.TASK_CREATED, actor=actor)
        )
    return task


def update_task(
    *,
    task: ConstructionTask,
    expected_version: int,
    actor,
    fields: dict[str, Any],
    wbs_node: WorkBreakdownNode | None = None,
    location: ConstructionLocation | None = None,
    predecessors: list[ConstructionTask] | None = None,
    set_wbs_node: bool = False,
    set_location: bool = False,
    request=None,
) -> ConstructionTask:
    """Навсозии майдонҳои МАЪЛУМОТӢ — бе ``status`` ва бе ``responsible_user``.

    ``set_wbs_node``/``set_location`` аз худи қимат ҷудоянд, зеро ``None``
    маънои дукарата дорад: «нафиристодаанд» ва «тоза кунед». Бе ин парчамҳо
    ҳар ``PATCH``-и қисман пайванди ҷойгиршавиро хомӯшона мешуст.
    """
    unknown = sorted(set(fields) - set(UPDATABLE_FIELDS))
    if unknown:
        raise err.ValidationError(
            "Майдони бо ``PATCH`` тағйирнашаванда.",
            details={"reason": "not_updatable", "fields": unknown},
        )
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionTask,
            pk=task.pk,
            company=task.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        _guard_mutable(locked)
        before = {name: str(getattr(locked, name)) for name in fields}
        update_fields = ["updated_by", "row_version", "updated_at"]

        if "title" in fields:
            locked.title = sanitize_text(fields["title"], field="title", max_length=255)
            update_fields.append("title")
        if "description" in fields:
            locked.description = sanitize_text(
                fields["description"],
                field="description",
                max_length=MAX_COMMENT_LENGTH,
                required=False,
            )
            update_fields.append("description")
        if "progress_percent" in fields:
            locked.progress_percent = _validate_percent(fields["progress_percent"])
            update_fields.append("progress_percent")
        if "priority" in fields:
            locked.priority = _validate_priority(fields["priority"])
            update_fields.append("priority")
        if "estimated_hours" in fields:
            locked.estimated_hours = _validate_hours(fields["estimated_hours"])
            update_fields.append("estimated_hours")
        for name in (
            "planned_start_date",
            "planned_end_date",
            "actual_start_date",
            "actual_end_date",
        ):
            if name in fields:
                setattr(locked, name, fields[name])
                update_fields.append(name)
        _guard_date_order(locked)

        if set_wbs_node:
            locked.wbs_node = resolve_wbs_node(
                company=locked.company, project=locked.project, node=wbs_node
            )
            update_fields.append("wbs_node")
        if set_location:
            locked.location = resolve_task_location(
                company=locked.company, project=locked.project, location=location
            )
            update_fields.append("location")

        links = resolve_predecessors(
            company=locked.company,
            project=locked.project,
            task_id=locked.pk,
            predecessors=predecessors,
        )
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=sorted(set(update_fields)))
        if links is not None:
            locked.predecessors.set(links)
        _audit(
            "updated",
            locked,
            actor=actor,
            old=before,
            new={name: str(getattr(locked, name)) for name in fields},
            request=request,
        )
    return locked


def _guard_planned_dates(start, end) -> None:
    """Санаи анҷом набояд пеш аз санаи оғоз бошад.

    Дар база низ ``ck_task_planned_date_order`` ҳаст, вале он
    ``IntegrityError`` мепартояд ва корбар «server error»-и 500 мебинад; ин ҷо
    ҳамон қоида ПЕШ аз навишт ба 422-и фаҳмо бо номи майдон табдил меёбад.
    """
    if start and end and end < start:
        raise err.ScheduleDateInvalid(
            details={
                "field": "planned_end_date",
                "reason": "end_before_start",
                "planned_start_date": str(start),
                "planned_end_date": str(end),
            }
        )


def _guard_date_order(task: ConstructionTask) -> None:
    """Ҳарду ҷуфти сана (нақшавӣ ва воқеӣ) бо тартиб бошанд."""
    _guard_planned_dates(task.planned_start_date, task.planned_end_date)
    if (
        task.actual_start_date
        and task.actual_end_date
        and task.actual_end_date < task.actual_start_date
    ):
        raise err.ScheduleDateInvalid(
            details={
                "field": "actual_end_date",
                "reason": "end_before_start",
                "actual_start_date": str(task.actual_start_date),
                "actual_end_date": str(task.actual_end_date),
            }
        )


# =============================================================================
# Гузариши ҳолат
# =============================================================================
def transition_task(
    *,
    task: ConstructionTask,
    to_status: str,
    expected_version: int,
    actor,
    reason: str = "",
    progress_percent: Any = None,
    has_permission: Callable[[str], bool] | None = None,
    metadata: dict[str, Any] | None = None,
    request=None,
) -> tuple[ConstructionTask, ConstructionStatusHistory]:
    """Ҳолати вазифаро бо ҳамаи дарвозаҳои домен иваз мекунад.

    Тартиби санҷишҳо дар docstring-и модул тавсиф шудааст ва қасдан аз «арзон»
    ба «гарон» меравад: матритса ва иҷозат пеш аз пурсиши рӯйхати санҷиш ва
    вобастагӣ санҷида мешаванд, то дархости аз аввал нодуруст базаро озор
    надиҳад.
    """
    if to_status not in Status.values:
        raise err.ValidationError(
            "Ҳолати номаълум.",
            details={"field": "to_status", "allowed": sorted(Status.values)},
        )
    clean_reason = sanitize_text(
        reason, field="reason", max_length=MAX_COMMENT_LENGTH, required=False
    )
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionTask,
            pk=task.pk,
            company=task.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        _guard_mutable(locked)
        current = locked.status
        if to_status not in allowed_status_targets(current):
            raise err.TaskTransitionInvalid(
                details={
                    "from": current,
                    "to": to_status,
                    "allowed": sorted(allowed_status_targets(current)),
                }
            )

        required_permission = transition_extra_permission(current, to_status)
        if required_permission and not (has_permission and has_permission(required_permission)):
            raise err.PermissionDenied(details={"required_permission": required_permission})

        if transition_requires_reason(current, to_status) and not clean_reason:
            raise err.ValidationError(
                "Барои ин гузариш сабаб ҳатмист.",
                details={"field": "reason", "from": current, "to": to_status},
            )

        if to_status == Status.IN_PROGRESS and not is_reopen(current, to_status):
            blocking = blocking_predecessors(locked)
            if blocking:
                raise err.TaskBlockedByDependency(
                    details={
                        "reason": "predecessors_incomplete",
                        "blocking_task_ids": [str(item.pk) for item in blocking],
                        "blocking_count": len(blocking),
                    }
                )

        now = timezone.now()
        update_fields = [
            "status",
            "updated_by",
            "row_version",
            "updated_at",
        ]

        if to_status == Status.COMPLETED:
            pending = pending_required_checklist(locked)
            if pending:
                raise err.TaskChecklistIncomplete(
                    details={
                        "reason": "required_items_pending",
                        "pending_item_ids": [str(item.pk) for item in pending],
                        "pending_count": len(pending),
                    }
                )
            # «Иҷрошуда» бо пешрафти 87% ҳолати номумкин аст: ду манбаи
            # ҳақиқат месохт ва ҳисоботи лоиҳа ҳеҷ гоҳ ба 100 намерасид.
            if progress_percent is not None:
                requested = _validate_percent(progress_percent)
                if requested != COMPLETED_PROGRESS:
                    raise err.ValidationError(
                        "Ҳангоми хотима пешрафт бояд 100 бошад.",
                        details={
                            "field": "progress_percent",
                            "reason": "must_be_100_on_completion",
                            "received": str(requested),
                        },
                    )
            locked.progress_percent = COMPLETED_PROGRESS
            locked.completed_at = now
            locked.completed_by = actor
            locked.actual_end_date = locked.actual_end_date or now.date()
            update_fields += [
                "progress_percent",
                "completed_at",
                "completed_by",
                "actual_end_date",
            ]
        elif progress_percent is not None:
            locked.progress_percent = _validate_percent(progress_percent)
            update_fields.append("progress_percent")

        if to_status == Status.IN_PROGRESS:
            if locked.started_at is None:
                locked.started_at = now
                locked.actual_start_date = locked.actual_start_date or now.date()
                update_fields += ["started_at", "actual_start_date"]
            # Ҳангоми баромадан аз ``blocked`` сабаби кӯҳна бояд пок шавад,
            # вагарна дар ҷадвал вазифаи корӣ бо «сабаби бастагӣ» менамуд.
            if locked.blocked_reason:
                locked.blocked_reason = ""
                update_fields.append("blocked_reason")

        if to_status == Status.BLOCKED:
            locked.blocked_reason = clean_reason
            update_fields.append("blocked_reason")
        if to_status == Status.CANCELLED:
            locked.cancel_reason = clean_reason
            update_fields.append("cancel_reason")
        if to_status == Status.VERIFIED:
            locked.verified_at = now
            locked.verified_by = actor
            update_fields += ["verified_at", "verified_by"]

        if is_reopen(current, to_status):
            # Бозкушоӣ аломатҳои хотимаро тоза мекунад, вале ПЕШРАФТро
            # даст намерасонад: пешрафт ченаки кори иҷрошуда аст ва
            # бозкушоӣ он корро нобуд намекунад.
            locked.completed_at = None
            locked.completed_by = None
            locked.verified_at = None
            locked.verified_by = None
            locked.actual_end_date = None
            locked.cancel_reason = ""
            update_fields += [
                "completed_at",
                "completed_by",
                "verified_at",
                "verified_by",
                "actual_end_date",
                "cancel_reason",
            ]

        locked.status = to_status
        locked.updated_by = actor
        locked.row_version += 1
        # Гузариш САНАҲОИ ВОҚЕИРО худаш мегузорад (``actual_start_date`` ҳангоми
        # оғоз, ``actual_end_date`` ҳангоми хотима), бинобар ин ҳатто вазифае,
        # ки пеш аз ин дуруст буд, метавонад пас аз ин ҷойгузорӣ тартиби
        # санаҳоро вайрон кунад — масалан санаи оғози ОЯНДА + санаи анҷоми
        # имрӯза. Бе ин дарвоза навишт ба ``ck_task_actual_date_order`` мерасид
        # ва корбар ба ҷои 422-и фаҳмо «server error»-и 500 мегирифт (ҳамон
        # сабабе, ки дар docstring-и ``_guard_planned_dates`` тавсиф шудааст).
        _guard_date_order(locked)
        locked.save(update_fields=sorted(set(update_fields)))

        history = _record_history(
            task=locked,
            from_status=current,
            to_status=to_status,
            actor=actor,
            reason=clean_reason,
            metadata={**(metadata or {}), "is_reopen": is_reopen(current, to_status)},
        )
        _audit(
            "transitioned",
            locked,
            actor=actor,
            old={"status": current},
            new={"status": to_status, "progress_percent": str(locked.progress_percent)},
            reason=clean_reason[:255],
            severity="notice" if to_status != Status.CANCELLED else "warning",
            request=request,
        )
        event = TRANSITION_EVENTS.get(to_status)
        if event is not None:
            transaction.on_commit(lambda: notifications.emit_task(locked, event, actor=actor))
    return locked, history


# =============================================================================
# Таъин кардан
# =============================================================================
def assign_task(
    *,
    task: ConstructionTask,
    expected_version: int,
    actor,
    responsible_user=None,
    set_responsible: bool = False,
    assignees: list[Any] | None = None,
    note: str = "",
    request=None,
) -> ConstructionTask:
    """Масъул ва бригадаро таъин мекунад.

    Ҳарду рӯйхат ошкоро ИВАЗ мешаванд (на илова), зеро UI-и таъинкунӣ ҳамеша
    маҷмӯи ниҳоиро мефиристад; «илова»-и хомӯшона ҳангоми хориҷ кардани як
    нафар кор намекард. Сатрҳои хориҷшуда soft-delete мешаванд, бинобар ин
    «кӣ кай дар бригада буд» гум намешавад.
    """
    clean_note = sanitize_text(note, field="note", max_length=255, required=False)
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionTask,
            pk=task.pk,
            company=task.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        _guard_mutable(locked)
        if locked.is_terminal:
            raise err.Conflict(
                "Вазифаи хотимаёфтаро аз нав таъин кардан мумкин нест.",
                details={"reason": "terminal_status", "status": locked.status},
            )

        old_responsible = str(locked.responsible_user_id or "")
        update_fields = ["updated_by", "row_version", "updated_at"]
        if set_responsible:
            guard_active_member(
                company=locked.company, user=responsible_user, field="responsible_user"
            )
            locked.responsible_user = responsible_user
            update_fields.append("responsible_user")

        added: list[str] = []
        removed: list[str] = []
        if assignees is not None:
            for user in assignees:
                guard_active_member(company=locked.company, user=user, field="assignees")
            wanted = {user.pk: user for user in assignees}
            existing = {
                row.user_id: row for row in locked.task_assignees.select_related("user").all()
            }
            for user_id, row in existing.items():
                if user_id not in wanted:
                    row.soft_delete(by=actor)
                    removed.append(str(user_id))
            for user_id, user in wanted.items():
                if user_id not in existing:
                    ConstructionTaskAssignee.objects.create(
                        company=locked.company,
                        task=locked,
                        user=user,
                        assigned_by=actor,
                        note=clean_note,
                    )
                    added.append(str(user_id))

        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=sorted(set(update_fields)))
        _audit(
            "assigned",
            locked,
            actor=actor,
            old={"responsible_user": old_responsible},
            new={
                "responsible_user": str(locked.responsible_user_id or ""),
                "assignees_added": added,
                "assignees_removed": removed,
            },
            severity="notice",
            request=request,
        )
        transaction.on_commit(
            lambda: notifications.emit_task(locked, events.TASK_ASSIGNED, actor=actor)
        )
    return locked


# =============================================================================
# Рӯйхати санҷиш
# =============================================================================
def add_checklist_item(
    *,
    task: ConstructionTask,
    expected_version: int,
    actor,
    text: str,
    is_required: bool = False,
    position: int | None = None,
    request=None,
) -> ConstructionTaskChecklistItem:
    """Банди нави рӯйхати санҷиш.

    Version-и ВАЗИФА гирифта мешавад, на банд: банди нав дарвозаи хотимаи
    ҳамон вазифаро иваз мекунад, бинобар ин ду корбар набояд ҳамзамон яке
    банд илова кунад ва дигаре вазифаро хотима диҳад.
    """
    clean_text = sanitize_text(text, field="text", max_length=500)
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionTask,
            pk=task.pk,
            company=task.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        _guard_mutable(locked)
        if locked.status in (Status.COMPLETED, Status.VERIFIED):
            raise err.Conflict(
                "Ба вазифаи хотимаёфта банди нав илова намешавад.",
                details={"reason": "task_already_completed", "status": locked.status},
            )
        if position is None:
            last = locked.checklist_items.order_by("-position").first()
            position = (last.position + 1) if last else 0
        item = ConstructionTaskChecklistItem.objects.create(
            company=locked.company,
            task=locked,
            text=clean_text,
            is_required=bool(is_required),
            position=int(position),
        )
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["updated_by", "row_version", "updated_at"])
        _audit(
            "checklist_item_added",
            locked,
            actor=actor,
            new={"item_id": str(item.pk), "is_required": item.is_required},
            request=request,
        )
    return item


def complete_checklist_item(
    *,
    task: ConstructionTask,
    item_id: Any,
    expected_version: int,
    actor,
    evidence: FileObject | None = None,
    note: str = "",
    request=None,
) -> ConstructionTaskChecklistItem:
    """Банди рӯйхатро пур мекунад — идемпотент НЕСТ, такрор 409 медиҳад.

    Такрори хомӯшона ин ҷо хатарнок мебуд: «кӣ ва кай тасдиқ кард» дар
    санҷиши сифат далел аст ва навиштани дубораи он муаллифи аслиро иваз
    мекард.
    """
    clean_note = sanitize_text(note, field="note", max_length=500, required=False)
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionTask,
            pk=task.pk,
            company=task.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        _guard_mutable(locked)
        item = (
            ConstructionTaskChecklistItem.objects.for_company(locked.company)
            .select_for_update()
            .filter(pk=item_id, task=locked)
            .first()
        )
        if item is None:
            raise err.NotFound()
        if item.is_completed:
            raise err.Conflict(
                "Банд аллакай пур шудааст.",
                details={"reason": "checklist_item_already_completed", "item_id": str(item.pk)},
            )
        if evidence is not None:
            if evidence.company_id != locked.company_id:
                raise err.ConstructionWrongTenant(details={"entity": "file", "field": "evidence"})
            if not evidence.is_private:
                raise err.ValidationError(
                    "Далели иҷро бояд файли пӯшида бошад.",
                    details={"field": "evidence", "reason": "file_must_be_private"},
                )
        item.is_completed = True
        item.completed_by = actor
        item.completed_at = timezone.now()
        item.evidence = evidence
        item.note = clean_note
        item.save(
            update_fields=[
                "is_completed",
                "completed_by",
                "completed_at",
                "evidence",
                "note",
                "updated_at",
            ]
        )
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["updated_by", "row_version", "updated_at"])
        _audit(
            "checklist_item_completed",
            locked,
            actor=actor,
            new={"item_id": str(item.pk), "is_required": item.is_required},
            request=request,
        )
    return item


# =============================================================================
# Шарҳҳо, нозирон
# =============================================================================
def add_comment(
    *, task: ConstructionTask, actor, body: str, request=None
) -> ConstructionTaskComment:
    """Шарҳи нав — БЕ ``expected_version``.

    Шарҳ ягон майдони вазифаро иваз намекунад, бинобар ин ду шарҳи ҳамзамон
    ихтилоф надоранд. Талаби version ин ҷо танҳо як бозгашти нолозими 409
    медод ва корбарро водор мекард, ки саҳифаро аз нав бор кунад.
    """
    clean_body = sanitize_text(body, field="body", max_length=MAX_COMMENT_LENGTH)
    _guard_mutable(task)
    comment = ConstructionTaskComment.objects.create(
        company=task.company, task=task, author=actor, body=clean_body
    )
    _audit("commented", task, actor=actor, new={"comment_id": str(comment.pk)}, request=request)
    return comment


def follow_task(*, task: ConstructionTask, actor, user, request=None) -> TaskFollower:
    """Корбарро ба нозирони вазифа илова мекунад (идемпотент).

    ``_guard_mutable`` ҳамон дарвозаи ``add_comment`` ва
    ``request_attachment_upload`` аст: ба шохаи «пӯшида» (вазифа, лоиҳа ё
    гиреҳи WBS-и бойгонишуда) сатри нав навишта намешавад. Бе он сабти нав ба
    вазифаи бойгонишуда ворид мешуд ва инварианти домен танҳо дар се ҷои чорум
    риоя мешуд.
    """
    _guard_mutable(task)
    guard_active_member(company=task.company, user=user, field="user")
    existing = task.followers.filter(user=user).first()
    if existing is not None:
        return existing
    follower = TaskFollower.objects.create(
        company=task.company, task=task, user=user, added_by=actor
    )
    _audit("follower_added", task, actor=actor, new={"user": str(user.pk)}, request=request)
    return follower


def unfollow_task(*, task: ConstructionTask, actor, user, request=None) -> None:
    """Корбарро аз нозирон мебарорад (идемпотент).

    Дарвоза ҳамон аст, ки дар ``follow_task``: ``soft_delete`` низ навишт аст.
    Агар танҳо иловакунӣ баста мешуд, рӯйхати нозирони вазифаи бойгонишуда
    боз ҳам тағйирёбанда мемонд ва «бойгонӣ = ҳолати яхкардашуда» дурӯғ мешуд.
    """
    _guard_mutable(task)
    follower = task.followers.filter(user=user).first()
    if follower is None:
        return
    follower.soft_delete(by=actor)
    _audit("follower_removed", task, actor=actor, old={"user": str(user.pk)}, request=request)


# =============================================================================
# Замимаҳо
# =============================================================================
def sanitize_filename(filename: str) -> str:
    """Номи файлро безарар мекунад: бе роҳ, бе аломати идоракунӣ, кӯтоҳ."""
    name = (filename or "").replace("\\", "/").rsplit("/", 1)[-1]
    name = _CONTROL_CHARS.sub("", name).strip().lstrip(".")
    if not name:
        raise err.ValidationError("Номи файл нодуруст аст.", details={"field": "filename"})
    if len(name) > MAX_FILENAME_LENGTH:
        stem, dot, ext = name.rpartition(".")
        suffix = f".{ext}" if dot and len(ext) <= 16 else ""
        name = (stem if suffix else name)[: MAX_FILENAME_LENGTH - len(suffix)] + suffix
    return name


def validate_attachment_meta(
    *, kind: str, filename: str, content_type: str, size: int
) -> tuple[str, str]:
    """Ном, MIME, extension ва андозаро месанҷад — ҳамон қоидаи CRM.

    Ҷуфти MIME↔extension ҚАТЪӢ санҷида мешавад: storage хондани сарлавҳаи
    объектро намедиҳад, бинобар ин magic bytes дар сервер санҷида намешавад ва
    ин ҷадвал ягона монеаи «расм ном дорад, вале скрипт аст» мебошад.
    """
    if kind not in ConstructionTaskAttachment.Kind.values:
        raise err.ValidationError(
            "Навъи замима нодуруст аст.",
            details={
                "field": "kind",
                "allowed": sorted(ConstructionTaskAttachment.Kind.values),
            },
        )
    clean_name = sanitize_filename(filename)
    normalized = (content_type or "").split(";")[0].strip().lower()
    allowed = ALLOWED_BY_ATTACHMENT_KIND[kind]
    if normalized not in allowed:
        raise err.AppError(
            "Навъи файл барои ин замима иҷозат дода нашудааст.",
            code="file_type_not_allowed",
            http_status=415,
            details={"kind": kind, "allowed": sorted(allowed)},
        )
    stem, dot, ext = clean_name.rpartition(".")
    extension = f".{ext.lower()}" if dot and stem else ""
    if extension not in allowed[normalized]:
        raise err.AppError(
            "Extension-и файл ба MIME-и эълоншуда мувофиқ нест.",
            code="file_extension_mismatch",
            http_status=415,
            details={
                "content_type": normalized,
                "extension": extension,
                "allowed_extensions": list(allowed[normalized]),
            },
        )
    try:
        size_value = int(size)
    except (TypeError, ValueError) as exc:
        raise err.ValidationError("Андозаи файл нодуруст аст.", details={"field": "size"}) from exc
    if size_value <= 0:
        raise err.ValidationError("Андозаи файл ҳатмист.", details={"field": "size"})
    return clean_name, normalized


def request_attachment_upload(
    *,
    task: ConstructionTask,
    actor,
    kind: str,
    filename: str,
    content_type: str,
    size: int,
    caption: str = "",
    request=None,
) -> tuple[ConstructionTaskAttachment, dict]:
    """Боркуниро оғоз мекунад: presigned PUT + сатри замимаи ``pending``.

    Системаи дуюми боркунӣ вуҷуд надорад — ҳамаи файлҳо аз
    ``apps.files.services`` мегузаранд ва ҲАМЕША ``is_private=True``:
    сурати нуқси объект набояд бо URL-и оммавӣ дастрас бошад.
    """
    _guard_mutable(task)
    clean_caption = sanitize_text(caption, field="caption", max_length=300, required=False)
    clean_name, normalized = validate_attachment_meta(
        kind=kind, filename=filename, content_type=content_type, size=size
    )
    with transaction.atomic():
        file_object, presign = file_services.initiate_upload(
            company=task.company,
            uploaded_by=actor,
            filename=clean_name,
            content_type=normalized,
            size=int(size),
            category="construction/task",
            is_private=True,
            request=request,
        )
        attachment = ConstructionTaskAttachment.objects.create(
            company=task.company,
            task=task,
            file=file_object,
            kind=kind,
            caption=clean_caption,
            uploaded_by=actor,
        )
        _audit(
            "attachment_requested",
            task,
            actor=actor,
            new={
                "attachment_id": str(attachment.pk),
                "file_id": str(file_object.pk),
                "kind": kind,
            },
            request=request,
        )
    return attachment, presign


def complete_attachment_upload(
    *, attachment: ConstructionTaskAttachment, actor, checksum: str = "", request=None
) -> ConstructionTaskAttachment:
    """Боркуниро анҷом медиҳад — файл ``ready`` мешавад (идемпотент)."""
    with transaction.atomic():
        file_object = FileObject.objects.select_for_update().filter(pk=attachment.file_id).first()
        if file_object is None:
            raise err.NotFound()
        if file_object.status == FileObject.Status.READY:
            return attachment
        if file_object.status not in (FileObject.Status.PENDING, FileObject.Status.UPLOADED):
            raise err.Conflict(
                "Файл дар ҳолати анҷомшаванда нест.",
                details={"reason": "file_not_completable", "file_status": file_object.status},
            )
        file_services.complete_upload(file_object, checksum=checksum or "", request=request)
        _audit(
            "attachment_completed",
            attachment.task,
            actor=actor,
            new={"attachment_id": str(attachment.pk), "file_id": str(file_object.pk)},
            request=request,
        )
    return attachment


def attachment_download_url(
    *, attachment: ConstructionTaskAttachment, actor, request=None
) -> tuple[str, int]:
    """URL-и имзошудаи КӮТОҲУМР барои замима + сабти боркашӣ дар аудит."""
    url = file_services.download_url(attachment.file, actor=actor, request=request)
    _audit(
        "attachment_downloaded",
        attachment.task,
        actor=actor,
        new={"attachment_id": str(attachment.pk)},
        severity="notice",
        request=request,
    )
    return url, int(settings.FILE_SIGNED_URL_TTL)


# =============================================================================
# Бойгонӣ
# =============================================================================
def archive_task(
    *, task: ConstructionTask, expected_version: int, actor, reason: str = "", request=None
) -> ConstructionTask:
    """Вазифаро ба бойгонӣ мебарад — ҳазфи ҷисмонӣ дар API вуҷуд надорад."""
    clean_reason = sanitize_text(
        reason, field="reason", max_length=MAX_COMMENT_LENGTH, required=False
    )
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionTask,
            pk=task.pk,
            company=task.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        if locked.archived_at is not None:
            raise err.Conflict(
                "Вазифа аллакай дар бойгонӣ аст.",
                details={"reason": "already_archived", "task_id": str(locked.pk)},
            )
        locked.archived_at = timezone.now()
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["archived_at", "updated_by", "row_version", "updated_at"])
        _audit(
            "archived",
            locked,
            actor=actor,
            reason=clean_reason[:255],
            severity="warning",
            request=request,
        )
    return locked


def restore_task(
    *, task: ConstructionTask, expected_version: int, actor, reason: str = "", request=None
) -> ConstructionTask:
    """Вазифаи бойгонишударо бармегардонад — ҳамон қоидаи қулф ва version."""
    clean_reason = sanitize_text(
        reason, field="reason", max_length=MAX_COMMENT_LENGTH, required=False
    )
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionTask,
            pk=task.pk,
            company=task.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        if locked.archived_at is None:
            raise err.Conflict(
                "Танҳо вазифаи бойгонишударо барқарор кардан мумкин аст.",
                details={"reason": "not_archived", "task_id": str(locked.pk)},
            )
        locked.archived_at = None
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["archived_at", "updated_by", "row_version", "updated_at"])
        _audit("restored", locked, actor=actor, reason=clean_reason[:255], request=request)
    return locked


def task_history(task: ConstructionTask):
    """Таърихи гузаришҳои ҳамин вазифа (append-only, аз нав ба кӯҳна)."""
    return ConstructionStatusHistory.objects.for_company(task.company).filter(
        entity_type=ENTITY, entity_id=task.pk
    )
