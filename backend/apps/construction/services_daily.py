"""Қабати хидматии ҳисоботи рӯзонаи объект (Phase 5.4).

Ин модул ЯГОНА манбаи ҳақиқати домен аст: матритсаи гузариш, ҷудоии вазифа,
қоидаи санаи оянда, қулфи ҳисоботи супоридашуда ва навиштани таърих МАҲЗ ин
ҷоянд. View танҳо payload месанҷад ва даъват мекунад — вагарна ҳамон қоида дар
serializer, view ва task се маротиба (ва бо се натиҷаи гуногун) навишта мешуд.

*** МАТРИТСАИ ГУЗАРИШ ***

    draft     → submitted
    submitted → approved | rejected | reopened
    approved  → reopened
    rejected  → submitted
    reopened  → submitted

Таҳрир ТАНҲО дар ``draft``/``rejected``/``reopened``. ``submitted`` ва
``approved`` сатрро қулф мекунанд: ҳисобот дар ин ҳолатҳо далели ҳуқуқист ва
тағйири ноаёни он маънои сохтакориро дорад. Роҳи бозгашт ЯКТОСТ — ``reopen``,
ки иҷозати ``construction.approve`` мехоҳад ва дар таърих сатри худро мемонад.

*** ЧАРО МУАЛЛИФ ХУДАШ ТАСДИҚ КАРДА НАМЕТАВОНАД ***

Ҷудоии вазифа (segregation of duties) ягона монеаи воқеӣ дар назорати ҳаҷми
кор аст: агар прораб ҳисоботи худро худаш тасдиқ кунад, тасдиқ ҳеҷ маъное
надорад ва занҷири «кор → тасдиқ → пардохт» ба як шахс мегузарад. Ҳамин қоида
дар қабати иҷозат ҳам такрор шудааст (``_ENGINEERING`` ``construction.approve``
надорад), вале ин ҷо ҳатто соҳиби иҷозат ҳам ҳисоботи ХУДРО тасдиқ карда
наметавонад.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable, Sequence
from datetime import date as date_type
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.files import services as file_services
from apps.files.models import FileObject

from . import events, notifications
from .models import (
    ConstructionLocation,
    ConstructionProjectSettings,
    ConstructionStatusHistory,
    WorkBreakdownNode,
)
from .models_daily import (
    DailyReportAttachment,
    DailyReportEquipmentEntry,
    DailyReportIssue,
    DailyReportMaterialNote,
    DailyReportShift,
    DailyReportStatus,
    DailyReportWorkEntry,
    DailyReportWorkerEntry,
    DailySiteReport,
)

#: Slug-и entity барои audit ва ``lock_and_check``.
ENTITY = "construction_daily_report"
#: Навъи entity дар ҷадвали ЯГОНАИ таърихи домен.
HISTORY_ENTITY_TYPE = "daily_report"
#: Slug-и замима — ҷудо, зеро он объекти мустақили қулфшаванда аст.
ATTACHMENT_ENTITY = "construction_daily_report_attachment"

#: Кодҳои иҷозат — манбаъ: ``apps/permissions/constants.py``.
VIEW_PERMISSION = "construction.view"
MANAGE_PERMISSION = "construction.manage"
APPROVE_PERMISSION = "construction.approve"

Status = DailyReportStatus

#: Матритсаи гузариш — ниг. docstring-и модул.
ALLOWED_TRANSITIONS: dict[str, frozenset[str]] = {
    Status.DRAFT: frozenset({Status.SUBMITTED}),
    Status.SUBMITTED: frozenset({Status.APPROVED, Status.REJECTED, Status.REOPENED}),
    Status.APPROVED: frozenset({Status.REOPENED}),
    Status.REJECTED: frozenset({Status.SUBMITTED}),
    Status.REOPENED: frozenset({Status.SUBMITTED}),
}

#: Ҳолатҳое, ки сарлавҳа ва сатрҳо дар онҳо таҳрир мешаванд.
EDITABLE_STATUSES: frozenset[str] = frozenset({Status.DRAFT, Status.REJECTED, Status.REOPENED})

#: Гузаришҳое, ки иҷозати иловагӣ талаб мекунанд (болои ``construction.manage``).
TRANSITION_PERMISSION: dict[tuple[str, str], str] = {
    (Status.SUBMITTED, Status.APPROVED): APPROVE_PERMISSION,
    (Status.SUBMITTED, Status.REJECTED): APPROVE_PERMISSION,
    (Status.SUBMITTED, Status.REOPENED): APPROVE_PERMISSION,
    (Status.APPROVED, Status.REOPENED): APPROVE_PERMISSION,
}

#: Гузаришҳое, ки бе сабаб маъно надоранд.
TRANSITIONS_REQUIRING_REASON: frozenset[tuple[str, str]] = frozenset(
    {
        (Status.SUBMITTED, Status.REJECTED),
        (Status.APPROVED, Status.REOPENED),
    }
)

#: Гузаришҳое, ки рӯйдоди realtime + огоҳинома мефиристанд (§19). Кушодан
#: (``reopened``) хабари фаврӣ намехоҳад — он қадами дохилии таҳрир аст.
TRANSITION_EVENTS: dict[str, str] = {
    Status.SUBMITTED: events.DAILY_REPORT_SUBMITTED,
    Status.APPROVED: events.DAILY_REPORT_APPROVED,
    Status.REJECTED: events.DAILY_REPORT_REJECTED,
}

#: Коллексияҳои сатрҳо: ном дар payload -> модел. Тартиб МУҲИМ нест, вале
#: рӯйхат пурра аст — калиди набуда маънои «ин коллексия идора намешавад».
#: Навъ ``type[Any]`` аст, на ``type[Model]``: реестр гетерогенӣ аст ва
#: ``Model``-и базавӣ дар django-stubs ``objects``-ро эълон намекунад.
CHILD_MODELS: dict[str, type[Any]] = {
    "work_entries": DailyReportWorkEntry,
    "worker_entries": DailyReportWorkerEntry,
    "equipment_entries": DailyReportEquipmentEntry,
    "material_notes": DailyReportMaterialNote,
    "issues": DailyReportIssue,
}

#: Майдонҳои сарлавҳа, ки корбар таҳрир карда метавонад. ``status``,
#: ``submitted_at``, ``approved_at`` ва ``author`` ин ҷо НЕСТАНД — онҳо танҳо
#: аз гузариш тағйир меёбанд.
EDITABLE_HEADER_FIELDS: tuple[str, ...] = (
    "shift",
    "weather",
    "weather_source",
    "temperature_c",
    "site_conditions",
    "worker_count",
)

#: Майдонҳое, ки ``duplicate`` аз ҳисоботи манбаъ мегирад.
DUPLICATED_HEADER_FIELDS: tuple[str, ...] = (
    "shift",
    "weather_source",
    "site_conditions",
    "worker_count",
)

#: Коллексияҳое, ки ``duplicate`` нусхабардорӣ мекунад. ``issues`` ва
#: ``attachments`` дида НАМЕШАВАНД: монеаи дирӯза ҳодисаи ҳамон рӯз аст ва
#: нусхаи он ҳисоботи имрӯзаро дурӯғин мекунад; файл низ ба рӯзи мушаххас
#: тааллуқ дорад.
DUPLICATED_COLLECTIONS: tuple[str, ...] = (
    "work_entries",
    "worker_entries",
    "equipment_entries",
    "material_notes",
)

#: Навъҳои файли иҷозатдодашуда барои замимаи ҳисобот.
ATTACHMENT_CONTENT_TYPES: dict[str, tuple[str, ...]] = {
    "image/jpeg": (".jpg", ".jpeg"),
    "image/png": (".png",),
    "image/webp": (".webp",),
    "application/pdf": (".pdf",),
}


# --- матритса ва танзимот ----------------------------------------------------
def allowed_targets(current: str) -> frozenset[str]:
    """Ҳолатҳое, ки аз ``current`` расиданашон мумкин аст."""
    return ALLOWED_TRANSITIONS.get(current, frozenset())


def allowed_transitions_detail(current: str) -> list[dict[str, Any]]:
    """Барои API: гузаришҳо бо талаботи сабаб ва иҷозат."""
    return sorted(
        (
            {
                "to_status": target,
                "requires_reason": (current, target) in TRANSITIONS_REQUIRING_REASON,
                "required_permission": TRANSITION_PERMISSION.get(
                    (current, target), MANAGE_PERMISSION
                ),
            }
            for target in allowed_targets(current)
        ),
        key=lambda item: str(item["to_status"]),
    )


def project_settings(project) -> ConstructionProjectSettings | None:
    """Танзимоти сохтмони лоиҳа ё ``None``.

    Қасдан сатр НАМЕСОЗАД: хондани ҳисобот набояд ҳамчун таъсири паҳлӯӣ
    танзимот эҷод кунад — вагарна ҳар GET навиштан мешуд.
    """
    return ConstructionProjectSettings.objects.filter(project=project).first()


def today_for(settings_row: ConstructionProjectSettings | None) -> date_type:
    """Санаи «имрӯз» дар минтақаи вақти лоиҳа.

    Объект дар Душанбе метавонад дар соати 01:00 ҳанӯз «дирӯз»-ро нависад,
    дар ҳоле ки сервер аллакай рӯзи навро мебинад. Танзимоти нодурусти
    минтақа набояд ҳисоботро блок кунад — дар ин ҳолат ба вақти сервер
    бармегардем.
    """
    name = (settings_row.timezone if settings_row else "") or ""
    name = name.strip()
    if name:
        try:
            return timezone.localdate(timezone=ZoneInfo(name))
        except (ZoneInfoNotFoundError, ValueError):
            pass
    return timezone.localdate()


def ensure_report_date_allowed(
    *, report_date: date_type, settings_row: ConstructionProjectSettings | None
) -> None:
    """Санаи оянда танҳо бо иҷозати ошкорои лоиҳа."""
    if settings_row is not None and settings_row.allow_future_daily_report:
        return
    today = today_for(settings_row)
    if report_date > today:
        raise err.ScheduleDateInvalid(
            "Ҳисобот барои санаи оянда иҷозат дода намешавад.",
            details={
                "field": "report_date",
                "reason": "future_not_allowed",
                "report_date": report_date.isoformat(),
                "today": today.isoformat(),
            },
        )


def ensure_project_visible(*, company, project) -> None:
    """Лоиҳа бояд аз ҲАМИН tenant бошад — вагарна 404, на 403.

    Коди 403 худи мавҷудияти сатри ширкати дигарро ошкор мекунад; қарордоди
    Phase 1 барои cross-tenant ҳамеша 404 мехоҳад.
    """
    if getattr(project, "company_id", None) != company.id:
        raise err.ConstructionWrongTenant(details={"entity": "project"})


# --- истинодҳои сатрҳо -------------------------------------------------------
def _resolve_work_targets(*, company, project, rows: Sequence[dict]) -> dict[str, dict[Any, Any]]:
    """WBS ва ҷойгиршавиҳои ҳамаи сатрҳоро ЯК бор мехонад ва месанҷад.

    Хондани якка дар давр (N+1) ин ҷо на танҳо суст, балки хатарнок аст:
    ҳисоботи 50-сатра 100 дархост мезад ва қулфи transaction дароз мешуд.
    """
    node_ids = {row["wbs_node"] for row in rows if row.get("wbs_node")}
    location_ids = {row["location"] for row in rows if row.get("location")}

    nodes = {
        node.pk: node
        for node in WorkBreakdownNode.objects.for_company(company).filter(pk__in=node_ids)
    }
    locations = {
        location.pk: location
        for location in ConstructionLocation.objects.for_company(company).filter(
            pk__in=location_ids
        )
    }

    for node_id in node_ids:
        node = nodes.get(node_id)
        if node is None:
            raise err.WbsNodeNotFound(details={"wbs_node": str(node_id)})
        if node.project_id != project.id:
            raise err.HierarchyMismatch(
                "Гиреҳи WBS ба ин лоиҳа тааллуқ надорад.",
                details={"field": "wbs_node", "wbs_node": str(node_id)},
            )
    for location_id in location_ids:
        location = locations.get(location_id)
        if location is None or location.project_id != project.id:
            raise err.ConstructionLocationInvalid(
                details={"field": "location", "location": str(location_id)}
            )
    return {"wbs_node": nodes, "location": locations}


#: Калидҳое, ки ба конструктори модел НАМЕРАВАНД: ``wbs_node``/``location``
#: аз ``targets`` меоянд, ``resolved_at`` вақти сервер аст ва ``id`` танҳо
#: нишондиҳандаи сатри МАВҶУДА мебошад (ниг. ``_replace_issues``).
_ROW_META_KEYS: frozenset[str] = frozenset({"id", "wbs_node", "location", "resolved_at"})


def _child_instance(*, name: str, report: DailySiteReport, actor, index: int, row: dict, targets):
    """Як сатри коллексияро месозад (бе навиштан)."""
    model = CHILD_MODELS[name]
    payload: dict[str, Any] = {
        key: value for key, value in row.items() if key not in _ROW_META_KEYS
    }
    payload.setdefault("sort_order", index)
    if name == "work_entries":
        payload["wbs_node"] = targets["wbs_node"].get(row.get("wbs_node"))
        payload["location"] = targets["location"].get(row.get("location"))
    if name == "issues":
        # ``resolved_at`` аз клиент қабул НАМЕШАВАД: вақти ҳал бояд вақти
        # сервер бошад, вагарна сатри «ҳалшуда дар оянда» имконпазир мешуд.
        payload["resolved_at"] = timezone.now() if payload.get("resolved") else None
    return model(
        company=report.company,
        report=report,
        created_by=actor,
        updated_by=actor,
        **payload,
    )


def _replace_children(
    *, report: DailySiteReport, name: str, rows: Sequence[dict], actor, targets
) -> None:
    """Коллексияро ПУРРА иваз мекунад (replace-all).

    Ҳисобот ҳуҷҷат аст, на ҷадвали сатрҳои мустақил: клиент ҳамеша ҳолати
    ниҳоии рӯзро мефиристад. Patch-и сатр-ба-сатр ID-и устувори сатрро талаб
    мекунад ва дар амал ба «сатри гумшуда» меорад. Ҳазфи сахт аст, на нарм:
    сатр бе ҳисоботи худ ҳеҷ маъное надорад ва таърихи он дар
    ``ConstructionStatusHistory`` ва audit мемонад.

    ИСТИСНО: ``issues`` аз ин роҳ НАМЕГУЗАРАД — ба он замима истинод мекунад,
    бинобар ин он ``_replace_issues``-и ҷойбаҷойро дорад.
    """
    CHILD_MODELS[name].objects.filter(report=report).delete()
    if not rows:
        return
    CHILD_MODELS[name].objects.bulk_create(
        [
            _child_instance(
                name=name, report=report, actor=actor, index=index, row=row, targets=targets
            )
            for index, row in enumerate(rows)
        ]
    )


#: Майдонҳои сатри монеа, ки ҳангоми навсозии ҶОЙБАҶОЙ навишта мешаванд.
_ISSUE_UPDATE_FIELDS: tuple[str, ...] = (
    "severity",
    "description",
    "resolved",
    "resolved_at",
    "sort_order",
    "updated_by",
    "row_version",
    "updated_at",
)


def _replace_issues(*, report: DailySiteReport, rows: Sequence[dict], actor) -> None:
    """Монеаҳоро иваз мекунад, вале сатри МАВҶУДАРО нигоҳ медорад.

    *** ЧАРО МАҲЗ ИН КОЛЛЕКСИЯ ИСТИСНОСТ ***

    Ҳамаи коллексияҳои дигар replace-all мебошанд ва ин дуруст аст: ба сатри
    кор ё техника ҳеҷ кас истинод намекунад. Ба монеа ИСТИНОД ҲАСТ —
    ``DailyReportAttachment.issue``. Ҳазфи сахти монеа collector-и Django-ро
    ба кор меандозад ва он пайвандро ``SET_NULL`` мекунад: сурати монеа
    ХОМӮШОНА «бесоҳиб» мемонд ва роҳи барқарорсозӣ вуҷуд надошт (endpoint-и
    навсозии замима нест). Маҳз бинобар ин сатри монеа ID-и устувор дорад:
    агар клиент ``id``-ро баргардонад, ҳамон сатр ҷойбаҷой навсозӣ мешавад.

    Сатре, ки клиент нафиристодааст, ҳазф мешавад — вале ТАНҲО агар ба он
    ҳеҷ замима истинод накунад. Дар акси ҳол хатои ошкори домен дода мешавад,
    то гумшавии дода ҳеҷ гоҳ хомӯш набошад.
    """
    existing: dict[Any, DailyReportIssue] = {
        row.pk: row for row in DailyReportIssue.objects.filter(report=report)
    }
    kept: set[Any] = set()
    updates: list[DailyReportIssue] = []
    creates: list[DailyReportIssue] = []
    now = timezone.now()

    for index, row in enumerate(rows):
        raw_id = row.get("id")
        if raw_id is None:
            creates.append(
                _child_instance(
                    name="issues", report=report, actor=actor, index=index, row=row, targets={}
                )
            )
            continue
        current = existing.get(raw_id)
        if current is None:
            # ID-и сатри бегона (ё аллакай ҳазфшуда) — 404, на «майдон нодуруст»:
            # мавҷудияти сатри ҳисоботи дигар набояд ошкор шавад.
            raise err.NotFound(details={"field": "issues", "issue": str(raw_id)})
        kept.add(current.pk)
        updates.append(_updated_issue(current, row=row, index=index, actor=actor, now=now))

    _delete_unreferenced_issues(report=report, doomed=set(existing) - kept)
    if updates:
        DailyReportIssue.objects.bulk_update(updates, list(_ISSUE_UPDATE_FIELDS))
    if creates:
        DailyReportIssue.objects.bulk_create(creates)


def _updated_issue(
    issue: DailyReportIssue, *, row: dict, index: int, actor, now
) -> DailyReportIssue:
    """Майдонҳои сатри монеаро мегузорад (бе навиштан)."""
    issue.severity = row.get("severity", issue.severity)
    issue.description = row.get("description", issue.description)
    resolved = bool(row.get("resolved", issue.resolved))
    if resolved:
        # Вақти ҳали ҚАБЛӢ нигоҳ дошта мешавад: такрори ҳамон рӯйхат набояд
        # соати ҳалро ба ҳозира кӯчонад.
        issue.resolved_at = issue.resolved_at or now
    else:
        issue.resolved_at = None
    issue.resolved = resolved
    issue.sort_order = row.get("sort_order", index)
    issue.updated_by = actor
    issue.row_version += 1
    # ``bulk_update`` ``auto_now``-ро ба кор намеандозад — дастӣ гузошта мешавад.
    issue.updated_at = now
    return issue


def _delete_unreferenced_issues(*, report: DailySiteReport, doomed: set) -> None:
    """Монеаҳои нафиристодаро ҳазф мекунад — агар сурат ба онҳо набандад."""
    if not doomed:
        return
    blocked = sorted(
        str(pk)
        for pk in DailyReportAttachment.objects.filter(
            report=report, issue_id__in=doomed
        ).values_list("issue_id", flat=True)
    )
    if blocked:
        raise err.Conflict(
            "Монеа замимаи вобаста дорад — аввал замимаро бардоред.",
            details={
                "reason": "issue_has_attachments",
                "field": "issues",
                "issues": blocked,
            },
        )
    DailyReportIssue.objects.filter(report=report, pk__in=doomed).delete()


def _apply_children(
    *, report: DailySiteReport, children: dict[str, list[dict]], actor, company
) -> None:
    """Ҳамаи коллексияҳои додашударо иваз мекунад."""
    if not children:
        return
    work_rows = children.get("work_entries") or []
    targets = _resolve_work_targets(company=company, project=report.project, rows=work_rows)
    for name in CHILD_MODELS:
        if name not in children:
            continue
        rows = children[name] or []
        if name == "issues":
            _replace_issues(report=report, rows=rows, actor=actor)
        else:
            _replace_children(
                report=report,
                name=name,
                rows=rows,
                actor=actor,
                targets=targets,
            )


def _children_snapshot(report: DailySiteReport) -> dict[str, int]:
    """Шумораи сатрҳо барои audit — на худи сатрҳо (ҳаҷм ва маълумоти шахсӣ)."""
    return {
        name: model.objects.filter(report=report).count() for name, model in CHILD_MODELS.items()
    }


def _record_history(
    *,
    report: DailySiteReport,
    from_status: str,
    to_status: str,
    actor,
    reason: str = "",
    metadata: dict | None = None,
) -> ConstructionStatusHistory:
    """Сатри таърих дар ҷадвали ЯГОНАИ домен."""
    return ConstructionStatusHistory.objects.create(
        company=report.company,
        entity_type=HISTORY_ENTITY_TYPE,
        entity_id=report.pk,
        project=report.project,
        from_status=from_status,
        to_status=to_status,
        reason=reason or "",
        changed_by=actor,
        metadata=metadata or {},
    )


def history_for(report: DailySiteReport):
    """Таърихи ҳамин ҳисобот (навтарин аввал)."""
    return ConstructionStatusHistory.objects.for_company(report.company).filter(
        entity_type=HISTORY_ENTITY_TYPE, entity_id=report.pk
    )


# --- сохтан ------------------------------------------------------------------
def create_report(
    *,
    company,
    actor,
    project,
    report_date: date_type,
    header: dict[str, Any] | None = None,
    children: dict[str, list[dict]] | None = None,
    request=None,
) -> DailySiteReport:
    """Ҳисоботи нав ҳамчун ``draft`` месозад.

    Ягонагӣ ду маротиба санҷида мешавад: пеш аз навиштан (паёми фаҳмо) ва бо
    ``IntegrityError`` (пойгоҳ). Санҷиши Python танҳо барои паём аст — кафолат
    аз constraint меояд.
    """
    ensure_project_visible(company=company, project=project)
    fields = dict(header or {})
    shift = fields.get("shift") or DailyReportShift.DAY
    settings_row = project_settings(project)
    ensure_report_date_allowed(report_date=report_date, settings_row=settings_row)

    with transaction.atomic():
        _ensure_slot_free(company=company, project=project, report_date=report_date, shift=shift)
        payload = {key: fields[key] for key in EDITABLE_HEADER_FIELDS if key in fields}
        payload["shift"] = shift
        try:
            with transaction.atomic():
                report = DailySiteReport.objects.create(
                    company=company,
                    project=project,
                    report_date=report_date,
                    author=actor,
                    status=Status.DRAFT,
                    created_by=actor,
                    updated_by=actor,
                    **payload,
                )
        except IntegrityError as exc:
            raise _already_exists(project=project, report_date=report_date, shift=shift) from exc
        _apply_children(report=report, children=children or {}, actor=actor, company=company)
        _record_history(
            report=report,
            from_status="",
            to_status=Status.DRAFT,
            actor=actor,
            metadata={"shift": shift, "report_date": report_date.isoformat()},
        )
        audit.record(
            f"{ENTITY}.created",
            company=company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=report.pk,
            entity_label=str(report)[:255],
            new_values={
                "project": str(project.pk),
                "report_date": report_date.isoformat(),
                "shift": shift,
                "status": Status.DRAFT,
                **_children_snapshot(report),
            },
            severity="notice",
            request=request,
        )
    return report


def _already_exists(*, project, report_date: date_type, shift: str) -> err.DailyReportAlreadyExists:
    return err.DailyReportAlreadyExists(
        details={
            "project": str(project.pk),
            "report_date": report_date.isoformat(),
            "shift": shift,
        }
    )


def _ensure_slot_free(*, company, project, report_date: date_type, shift: str) -> None:
    exists = (
        DailySiteReport.objects.for_company(company)
        .filter(project=project, report_date=report_date, shift=shift)
        .exists()
    )
    if exists:
        raise _already_exists(project=project, report_date=report_date, shift=shift)


# --- таҳрир ------------------------------------------------------------------
def update_report(
    *,
    report: DailySiteReport,
    actor,
    expected_version: int,
    header: dict[str, Any] | None = None,
    children: dict[str, list[dict]] | None = None,
    request=None,
) -> DailySiteReport:
    """Сарлавҳа ва коллексияҳоро навсозӣ мекунад — танҳо дар ҳолати кушода."""
    fields = dict(header or {})
    with transaction.atomic():
        locked = _locked(report, expected_version)
        _ensure_editable(locked)

        new_shift = fields.get("shift", locked.shift)
        if new_shift != locked.shift:
            # Иваз кардани баст ҳамон калиди ягонагиро мезанад — санҷиш ҳатмист.
            conflict = (
                DailySiteReport.objects.for_company(locked.company)
                .filter(
                    project_id=locked.project_id,
                    report_date=locked.report_date,
                    shift=new_shift,
                )
                .exclude(pk=locked.pk)
                .exists()
            )
            if conflict:
                raise _already_exists(
                    project=locked.project, report_date=locked.report_date, shift=new_shift
                )

        before = {key: _plain(getattr(locked, key)) for key in EDITABLE_HEADER_FIELDS}
        changed: list[str] = []
        for key in EDITABLE_HEADER_FIELDS:
            if key in fields:
                setattr(locked, key, fields[key])
                changed.append(key)
        locked.updated_by = actor
        locked.row_version += 1
        try:
            locked.save(update_fields=[*changed, "updated_by", "row_version", "updated_at"])
        except IntegrityError as exc:
            raise _already_exists(
                project=locked.project, report_date=locked.report_date, shift=locked.shift
            ) from exc

        _apply_children(report=locked, children=children or {}, actor=actor, company=locked.company)
        audit.record(
            f"{ENTITY}.updated",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            old_values=before,
            new_values={
                **{key: _plain(getattr(locked, key)) for key in EDITABLE_HEADER_FIELDS},
                **_children_snapshot(locked),
            },
            request=request,
        )
    return locked


def _plain(value: Any) -> Any:
    """Қимат барои audit — ``Decimal`` ба сатр, боқӣ бетағйир."""
    return str(value) if hasattr(value, "quantize") else value


def _locked(report: DailySiteReport, expected_version: int) -> DailySiteReport:
    locked = lock_and_check(
        DailySiteReport,
        pk=report.pk,
        company=report.company,
        expected_version=expected_version,
        entity_type=ENTITY,
    )
    return locked


def _ensure_editable(report: DailySiteReport) -> None:
    if report.status not in EDITABLE_STATUSES:
        raise err.ImmutableRecord(
            "Ҳисоботи супоридашуда таҳрир намешавад — аввал онро кушоед.",
            details={
                "status": report.status,
                "editable_statuses": sorted(EDITABLE_STATUSES),
                "reason": "report_locked",
            },
        )


# --- гузариши ҳолат ----------------------------------------------------------
def transition(
    *,
    report: DailySiteReport,
    to_status: str,
    actor,
    expected_version: int,
    reason: str = "",
    has_permission: Callable[[str], bool] | None = None,
    request=None,
) -> DailySiteReport:
    """ЯГОНА дари гузариши ҳолат — ҳамаи амалҳо аз ин ҷо мегузаранд.

    Тартиб: қулфи сатр -> version -> матритса -> иҷозати иловагӣ -> ҷудоии
    вазифа -> сабаб -> навишт -> таърих -> audit. Ҳар қадам пеш аз навиштан
    аст, бинобар ин ҳисоботи нимкора намемонад.
    """
    with transaction.atomic():
        locked = _locked(report, expected_version)
        current = locked.status
        if to_status not in allowed_targets(current):
            raise err.DailyReportTransitionInvalid(
                details={
                    "from": current,
                    "to": to_status,
                    "allowed": sorted(allowed_targets(current)),
                }
            )

        required = TRANSITION_PERMISSION.get((current, to_status))
        if required and not (has_permission and has_permission(required)):
            raise err.PermissionDenied(details={"required_permission": required})

        if to_status == Status.APPROVED:
            _ensure_not_self_approval(locked, actor)

        cleaned_reason = (reason or "").strip()
        if (current, to_status) in TRANSITIONS_REQUIRING_REASON and not cleaned_reason:
            raise err.ValidationError(
                "Барои ин гузариш сабаб ҳатмист.",
                details={"field": "reason", "from": current, "to": to_status},
            )

        changed = _apply_transition_fields(
            locked, to_status=to_status, actor=actor, reason=cleaned_reason
        )
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=[*changed, "updated_by", "row_version", "updated_at"])

        _record_history(
            report=locked,
            from_status=current,
            to_status=to_status,
            actor=actor,
            reason=cleaned_reason,
            metadata={"shift": locked.shift, "report_date": locked.report_date.isoformat()},
        )
        audit.record(
            f"{ENTITY}.{to_status}",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            old_values={"status": current},
            new_values={"status": to_status},
            reason=cleaned_reason[:255],
            severity="notice" if to_status != Status.REJECTED else "warning",
            request=request,
        )
        event = TRANSITION_EVENTS.get(to_status)
        if event is not None:
            transaction.on_commit(
                lambda: notifications.emit_daily_report(locked, event, actor=actor)
            )
    return locked


def _ensure_not_self_approval(report: DailySiteReport, actor) -> None:
    """Муаллиф ҳисоботи худро тасдиқ карда наметавонад (ниг. docstring-и модул)."""
    actor_id = getattr(actor, "pk", None)
    if actor_id is not None and report.author_id == actor_id:
        raise err.DailyReportTransitionInvalid(
            "Муаллиф ҳисоботи худро тасдиқ карда наметавонад.",
            details={"reason": "author_cannot_approve", "author": str(report.author_id)},
        )


def _apply_transition_fields(
    report: DailySiteReport, *, to_status: str, actor, reason: str
) -> list[str]:
    """Майдонҳои ҳамроҳи гузаришро мегузорад ва номи онҳоро бармегардонад."""
    report.status = to_status
    changed = ["status"]
    now = timezone.now()
    if to_status == Status.SUBMITTED:
        report.submitted_at = now
        # Супоридани такрорӣ баъди рад/кушодан сабаби кӯҳнаро бояд пок кунад,
        # вагарна ҳисоботи дурусти ҳозира сабаби рад доштагӣ менамуд.
        report.reject_reason = ""
        changed += ["submitted_at", "reject_reason"]
    elif to_status == Status.APPROVED:
        report.approved_at = now
        report.supervisor = actor
        changed += ["approved_at", "supervisor"]
    elif to_status == Status.REJECTED:
        report.reject_reason = reason
        changed.append("reject_reason")
    elif to_status == Status.REOPENED:
        # Мӯҳри тасдиқ бо кушодан бекор мешавад — вагарна ҳисоботи
        # таҳриршаванда санаи тасдиқи кӯҳнаро нигоҳ медошт.
        report.approved_at = None
        report.submitted_at = None
        changed += ["approved_at", "submitted_at"]
    return changed


def submit_report(**kwargs) -> DailySiteReport:
    """``draft``/``rejected``/``reopened`` -> ``submitted``."""
    return transition(to_status=Status.SUBMITTED, **kwargs)


def approve_report(**kwargs) -> DailySiteReport:
    """``submitted`` -> ``approved`` (иҷозати ``construction.approve``)."""
    return transition(to_status=Status.APPROVED, **kwargs)


def reject_report(**kwargs) -> DailySiteReport:
    """``submitted`` -> ``rejected`` (сабаб ҳатмист)."""
    return transition(to_status=Status.REJECTED, **kwargs)


def reopen_report(**kwargs) -> DailySiteReport:
    """``submitted``/``approved`` -> ``reopened`` (сабаб ва иҷозат ҳатмист)."""
    return transition(to_status=Status.REOPENED, **kwargs)


# --- нусхабардорӣ ------------------------------------------------------------
def duplicate_report(
    *,
    source: DailySiteReport,
    actor,
    report_date: date_type,
    shift: str | None = None,
    expected_version: int,
    request=None,
) -> DailySiteReport:
    """Ҳисоботи қаблиро ҳамчун ``draft``-и нав нусха мекунад.

    ``expected_version``-и МАНБАЪ ҳатмист: нусха аз он чизе гирифта мешавад,
    ки корбар дар экран дидааст. Агар манбаъ дар ҳамин лаҳза иваз шуда бошад,
    нусхаи ноаён нодуруст мебуд.

    Сатрҳои такроршаванда (кор, қувваи корӣ, техника, мавод) кӯчонида
    мешаванд; монеаҳо ва замимаҳо НЕ — ниг. ``DUPLICATED_COLLECTIONS``.
    """
    target_shift = shift or source.shift
    settings_row = project_settings(source.project)
    ensure_report_date_allowed(report_date=report_date, settings_row=settings_row)

    with transaction.atomic():
        locked = _locked(source, expected_version)
        if locked.report_date == report_date and locked.shift == target_shift:
            raise _already_exists(
                project=locked.project, report_date=report_date, shift=target_shift
            )
        _ensure_slot_free(
            company=locked.company,
            project=locked.project,
            report_date=report_date,
            shift=target_shift,
        )
        payload = {key: getattr(locked, key) for key in DUPLICATED_HEADER_FIELDS}
        payload["shift"] = target_shift
        try:
            with transaction.atomic():
                copy = DailySiteReport.objects.create(
                    company=locked.company,
                    project=locked.project,
                    report_date=report_date,
                    author=actor,
                    status=Status.DRAFT,
                    # Обу ҳаво ва ҳарорат ҲЕҶ ГОҲ нусха намешаванд: маҳз онҳо
                    # маълумоти РӮЗи мушаххасанд ва такрорашон ҳисоботро
                    # дурӯғин мекунад.
                    weather=DailySiteReport.Weather.UNKNOWN,
                    temperature_c=None,
                    created_by=actor,
                    updated_by=actor,
                    **payload,
                )
        except IntegrityError as exc:
            raise _already_exists(
                project=locked.project, report_date=report_date, shift=target_shift
            ) from exc

        _copy_children(source=locked, target=copy, actor=actor)
        _record_history(
            report=copy,
            from_status="",
            to_status=Status.DRAFT,
            actor=actor,
            reason="",
            metadata={"duplicated_from": str(locked.pk), "shift": target_shift},
        )
        audit.record(
            f"{ENTITY}.duplicated",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=copy.pk,
            entity_label=str(copy)[:255],
            new_values={
                "duplicated_from": str(locked.pk),
                "report_date": report_date.isoformat(),
                "shift": target_shift,
                **_children_snapshot(copy),
            },
            severity="notice",
            request=request,
        )
    return copy


#: Майдонҳое, ки ҳангоми нусхабардории сатр гирифта НАМЕШАВАНД (ID, tenant,
#: пайванд ва мӯҳрҳои audit — онҳо аз нав сохта мешаванд).
_COPY_SKIP_FIELDS: frozenset[str] = frozenset(
    {
        "id",
        "company",
        "report",
        "created_at",
        "updated_at",
        "created_by",
        "updated_by",
        "deleted_at",
        "deleted_by",
        "archived_at",
        "row_version",
        "resolved_at",
    }
)


def _copy_children(*, source: DailySiteReport, target: DailySiteReport, actor) -> None:
    """Сатрҳои такроршавандаро ба ҳисоботи нав мекӯчонад."""
    for name in DUPLICATED_COLLECTIONS:
        model = CHILD_MODELS[name]
        rows: Iterable[Any] = model.objects.filter(report=source).order_by("sort_order", "pk")
        copies = []
        for row in rows:
            values = {
                field.attname: getattr(row, field.attname)
                for field in model._meta.concrete_fields
                if field.name not in _COPY_SKIP_FIELDS and field.attname not in _COPY_SKIP_FIELDS
            }
            copies.append(
                model(
                    company=target.company,
                    report=target,
                    created_by=actor,
                    updated_by=actor,
                    **values,
                )
            )
        if copies:
            model.objects.bulk_create(copies)


# --- замимаҳо ----------------------------------------------------------------
def _bump_report(report: DailySiteReport, actor) -> None:
    """``row_version``-и сарлавҳаро мебардорад — ҳар тағйири payload-и detail.

    Замима сатри мустақил аст, вале дар ``DailySiteReportSerializer`` дохили
    ҳисобот бармегардад. Агар version бардошта нашавад, қулфи оптимистии
    ҳисобот ба тағйири массиви ``attachments`` кӯр мемонад.
    """
    report.updated_by = actor
    report.row_version += 1
    report.save(update_fields=["updated_by", "row_version", "updated_at"])


def _extension(filename: str) -> str:
    stem, dot, ext = filename.rpartition(".")
    if not dot or not stem:
        return ""
    return f".{ext.lower()}"


def validate_attachment_meta(*, filename: str, content_type: str) -> str:
    """MIME ва extension-и замимаро месанҷад (spoofing рад мешавад)."""
    normalized = (content_type or "").split(";")[0].strip().lower()
    if normalized not in ATTACHMENT_CONTENT_TYPES:
        raise err.AppError(
            "Навъи файл барои замимаи ҳисобот иҷозат дода нашудааст.",
            code="file_type_not_allowed",
            http_status=415,
            details={"allowed": sorted(ATTACHMENT_CONTENT_TYPES)},
        )
    ext = _extension(filename or "")
    if ext not in ATTACHMENT_CONTENT_TYPES[normalized]:
        raise err.AppError(
            "Extension-и файл ба MIME-и эълоншуда мувофиқ нест.",
            code="file_extension_mismatch",
            http_status=415,
            details={
                "content_type": normalized,
                "extension": ext,
                "allowed_extensions": list(ATTACHMENT_CONTENT_TYPES[normalized]),
            },
        )
    return normalized


def request_attachment_upload(
    *,
    report: DailySiteReport,
    actor,
    expected_version: int,
    filename: str,
    content_type: str,
    size: int,
    kind: str = DailyReportAttachment.Kind.PHOTO,
    caption: str = "",
    issue_id: Any = None,
    request=None,
) -> tuple[DailyReportAttachment, dict]:
    """Боркунии замимаро оғоз мекунад (presigned PUT + сатри ``pending``).

    Замима ба ҳисоботи ҚУЛФШУДА илова намешавад: акси дирӯза баъди тасдиқ
    маънои тағйири далели тасдиқшударо дорад.

    ``row_version``-и ҲИСОБОТ бардошта мешавад: массиви ``attachments`` қисми
    payload-и detail аст, бинобар ин боркунӣ намоиши ҳисоботро тағйир медиҳад.
    Бе ин бардошт қулфи оптимистӣ сохта мебуд — як ``expected_version``
    шумораи номаҳдуди боркуниро иҷозат медод ва клиенти дорои version-и N
    тағйирро умуман намедид.
    """
    normalized = validate_attachment_meta(filename=filename, content_type=content_type)
    with transaction.atomic():
        locked = _locked(report, expected_version)
        _ensure_editable(locked)
        issue = None
        if issue_id is not None:
            issue = DailyReportIssue.objects.filter(report=locked, pk=issue_id).first()
            if issue is None:
                raise err.NotFound(details={"field": "issue", "issue": str(issue_id)})
        file_object, presign = file_services.initiate_upload(
            company=locked.company,
            uploaded_by=actor,
            filename=filename,
            content_type=normalized,
            size=int(size),
            category="construction/daily-report",
            # Ҳамаи файлҳои Phase 5 хусусӣ мебошанд — қарордоди фаза.
            is_private=True,
            request=request,
        )
        attachment = DailyReportAttachment.objects.create(
            company=locked.company,
            report=locked,
            issue=issue,
            file=file_object,
            kind=kind,
            caption=(caption or "")[:255],
            created_by=actor,
            updated_by=actor,
        )
        _bump_report(locked, actor)
        audit.record(
            f"{ATTACHMENT_ENTITY}.upload_requested",
            company=locked.company,
            actor=actor,
            entity_type=ATTACHMENT_ENTITY,
            entity_id=attachment.pk,
            entity_label=filename[:255],
            new_values={
                "report": str(locked.pk),
                "file_id": str(file_object.pk),
                "content_type": normalized,
                "size": int(size),
                "kind": kind,
            },
            request=request,
        )
    return attachment, presign


def complete_attachment_upload(
    *,
    attachment: DailyReportAttachment,
    actor,
    expected_version: int,
    checksum: str = "",
    request=None,
) -> DailyReportAttachment:
    """Боркуниро анҷом медиҳад — файл ``ready`` мешавад (idempotent)."""
    with transaction.atomic():
        locked = lock_and_check(
            DailyReportAttachment,
            pk=attachment.pk,
            company=attachment.company,
            expected_version=expected_version,
            entity_type=ATTACHMENT_ENTITY,
        )
        file_object = FileObject.objects.select_for_update().filter(pk=locked.file_id).first()
        if file_object is None:
            raise err.NotFound()
        if file_object.status == FileObject.Status.READY:
            return locked
        file_services.complete_upload(file_object, checksum=checksum or "", request=request)
        locked.row_version += 1
        locked.updated_by = actor
        locked.save(update_fields=["row_version", "updated_by", "updated_at"])
        audit.record(
            f"{ATTACHMENT_ENTITY}.upload_completed",
            company=locked.company,
            actor=actor,
            entity_type=ATTACHMENT_ENTITY,
            entity_id=locked.pk,
            entity_label=file_object.original_filename,
            new_values={"file_id": str(file_object.pk), "file_status": FileObject.Status.READY},
            request=request,
        )
    return locked


def remove_attachment(
    *,
    attachment: DailyReportAttachment,
    actor,
    expected_version: int,
    request=None,
) -> DailySiteReport:
    """Замимаро аз ҳисоботи КУШОДА мебарорад ва файлро ба ҳазф медиҳад.

    *** ЧАРО ИН АМАЛ ЛОЗИМ АСТ ***

    Бе он сурати ХАТО (масалан акси объекти дигар ё маълумоти шахсӣ) абадӣ
    дар ҳисобот мемонд: ``DELETE`` дар viewset хомӯш аст ва ``file`` бо
    ``PROTECT`` баста шудааст, яъне худи ``FileObject`` низ дар storage
    боқӣ мемонд. Ҳамин амал ягона роҳи тозакунӣ аст.

    Тартиби қулф ЯКХЕЛА бо ``update_report`` аст — аввал ҳисобот, баъд замима:
    тартиби баръакс бо таҳрири ҳамзамон deadlock медод.
    """
    with transaction.atomic():
        report = (
            DailySiteReport.objects.for_company(attachment.company)
            .select_for_update()
            .filter(pk=attachment.report_id)
            .first()
        )
        if report is None:
            raise err.NotFound(details={"entity": "daily_report"})
        _ensure_editable(report)
        locked = lock_and_check(
            DailyReportAttachment,
            pk=attachment.pk,
            company=attachment.company,
            expected_version=expected_version,
            entity_type=ATTACHMENT_ENTITY,
        )
        file_object = locked.file
        filename = file_object.original_filename
        # Сатр НАРМ ҳазф мешавад (таърих мемонад), вале худи файл ба тозакунии
        # storage дода мешавад: файли хусусии бесоҳиб хатари ошкоршавист.
        locked.soft_delete(by=actor)
        # ``force=True``: сатри замима боло soft-delete шуд (таърих мемонад)
        # ва FK-и ``PROTECT``-и он зинда аст — бе ``force`` ин ҷараён 409
        # мегирифт ва тозакунии замимаи хато умуман имконнопазир мешуд.
        file_services.delete_file(file_object, by=actor, request=request, force=True)
        _bump_report(report, actor)
        audit.record(
            f"{ATTACHMENT_ENTITY}.removed",
            company=report.company,
            actor=actor,
            entity_type=ATTACHMENT_ENTITY,
            entity_id=locked.pk,
            entity_label=filename[:255],
            old_values={"report": str(report.pk), "file_id": str(file_object.pk)},
            severity="warning",
            request=request,
        )
    return report


def attachment_download_url(
    *, attachment: DailyReportAttachment, actor, request=None
) -> tuple[str, int]:
    """URL-и имзошудаи кӯтоҳумр + audit-и ҳар боркашӣ."""
    from django.conf import settings as dj_settings

    url = file_services.download_url(attachment.file, actor=actor, request=request)
    audit.record(
        f"{ATTACHMENT_ENTITY}.downloaded",
        company=attachment.company,
        actor=actor,
        entity_type=ATTACHMENT_ENTITY,
        entity_id=attachment.pk,
        entity_label=attachment.file.original_filename,
        severity="notice",
        metadata={"report": str(attachment.report_id), "file_id": str(attachment.file_id)},
        request=request,
    )
    return url, int(dj_settings.FILE_SIGNED_URL_TTL)
