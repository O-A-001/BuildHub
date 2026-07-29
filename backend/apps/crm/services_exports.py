"""Қабати хидматии содироти CRM (``CRMExportJob``).

Ин модул ЯГОНА манбаи ҳақиқат барои содирот аст: view танҳо payload месанҷад
ва ба ин ҷо медиҳад; task-и Celery низ маҳз ҳамин функсияҳоро даъват мекунад.

Муҳофизҳои асосӣ (ҳар кадом бо тест мустаҳкам):

* **CSV/XLSX formula injection.** Ҳар қимати МАТНӢ, ки бо ``=``, ``+``, ``-``,
  ``@`` (ё tab/CR) сар мешавад, бо апостроф-пешванд безарар мешавад — ҳамон
  усули ``apps/properties/import_units.py``-и Phase 2. Қиматҳои рақамӣ/санавӣ,
  ки худи мо аз Decimal/datetime месозем, даст намехӯранд (вагарна ``-5.00``
  ба ``'-5.00`` табдил меёфт ва рақам будан аз даст мерафт).
* **Майдонҳои ҳассос.** Телефон/email-и пурра танҳо бо иҷозати
  ``crm_contact.view_sensitive`` содир мешаванд (бе он — ниқоби
  ``mask_contact_value``); ``document_reference`` ва ``notes`` бе ин иҷозат
  ТАМОМАН аз файл хориҷанд (сутун ҳам нест) — ҳамон қоидаи LIST-и
  ``serializers_contacts``. Фаъолияти ``is_private`` бе
  ``crm_activity.view_private`` содир намешавад.
* **Permission scope.** Содирот танҳо он чиро дар бар мегирад, ки корбар
  мебинад — ҳамон қоидаи analytics (``resolve_scope``): ``view_company`` —
  тамоми ширкат, ``view_team`` — аъзоёни дастаҳо, танҳо ``view`` (ё ҳеҷ яке
  аз кодҳои analytics) — танҳо сатрҳои ба худи корбар таъиншуда. Scope ҳангоми
  ИҶРО аз иҷозатҳои ҷории ``created_by`` ҳисоб мешавад, на аз snapshot.
* **Филтрҳо.** ``filters``-и job аз ҲАМОН FilterSet-и рӯйхати домен мегузарад
  (leads — ``LeadFilter`` ва ғ.); калиди номаълум ҳангоми сохтан рад мешавад,
  то хатои имло хомӯшона «ҳама сатрҳо»-ро содир накунад.
* **Файли натиҷа ХУСУСӢ аст** (``FileObject.is_private=True``) ва танҳо бо
  URL-и имзошудаи кӯтоҳумр боркашӣ мешавад; баъди ``expires_at`` — 410 бо коди
  возеҳи ``export_expired``.
* **Retry-safe.** Иҷро бо қулфи атомии ``pending -> processing`` оғоз мешавад:
  расонидани такрории task (retry, ду worker) файли дуюм намесозад.
"""

from __future__ import annotations

import csv
import hashlib
import io
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from typing import Any
from uuid import UUID

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.files import services as file_services
from apps.files.models import FileObject
from apps.files.storage import build_object_key

from . import analytics_crm as analytics
from .export_models import CRMExportJob
from .filters_activities import ActivityFilter
from .filters_contacts import ContactFilter
from .filters_leads import LeadFilter, OpportunityFilter
from .filters_showings import ShowingFilter
from .models import CRMActivity, CRMContact, Lead, Opportunity, PropertyShowing
from .services_contacts import mask_contact_value

#: Slug-и entity барои audit.
ENTITY = "crm_export"

#: Гейти умумии содироти CRM барои доменҳои БЕ коди export-и худӣ
#: (opportunity/activity/showing). Маҳз ``crm_lead.export`` интихоб шудааст:
#: он аллакай дар ``_CRM_FULL`` аст ва ҳамон дараҷаи хатарро ифода мекунад —
#: содироти қубури фурӯш; коди нав ба constants.py илова НАМЕШАВАД (даст
#: нарас). Домени view-и дахлдор низ ҳатмист — ниг. ``EXPORT_GATES``.
GENERAL_EXPORT_PERMISSION = "crm_lead.export"

#: Иҷозате, ки телефон/email-и пурра ва document_reference/notes-ро мекушояд.
SENSITIVE_PERMISSION = "crm_contact.view_sensitive"

#: Бе ин иҷозат фаъолияти ``is_private`` ба содирот намедарояд.
PRIVATE_ACTIVITY_PERMISSION = "crm_activity.view_private"

#: Ҳар target -> кортеҷи иҷозатҳои ҲАТМӢ (ҳамааш якҷоя талаб мешавад).
EXPORT_GATES: dict[str, tuple[str, ...]] = {
    CRMExportJob.Target.CONTACTS: ("crm_contact.export",),
    CRMExportJob.Target.LEADS: ("crm_lead.export",),
    CRMExportJob.Target.RESERVATIONS: ("reservation.export",),
    CRMExportJob.Target.OPPORTUNITIES: ("crm_opportunity.view", GENERAL_EXPORT_PERMISSION),
    CRMExportJob.Target.ACTIVITIES: ("crm_activity.view", GENERAL_EXPORT_PERMISSION),
    CRMExportJob.Target.SHOWINGS: ("crm_showing.view", GENERAL_EXPORT_PERMISSION),
}

#: MIME-и файли натиҷа барои ҳар формат.
CONTENT_TYPES: dict[str, str] = {
    CRMExportJob.Format.CSV: "text/csv",
    CRMExportJob.Format.XLSX: ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
}

#: Пешвандҳои хатарнок — ҳамон рӯйхати import_units + tab/CR (Excel онҳоро
#: низ ҳамчун оғози формула/ҷудокунанда маънидод карда метавонад).
_DANGEROUS_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


# --- Ёридиҳандаҳои танзим -----------------------------------------------------
def _ttl_hours() -> int:
    """Мӯҳлати ҳаёти файли содирот, соат (env ё пешфарзи 24)."""
    return int(getattr(settings, "CRM_EXPORT_TTL_HOURS", 24))


def _max_rows() -> int:
    """Ҳадди сатрҳои як содирот — муҳофиз аз job-и «тамоми база дар як файл»."""
    return int(getattr(settings, "CRM_EXPORT_MAX_ROWS", 100_000))


def _signed_url_ttl() -> int:
    return int(getattr(settings, "FILE_SIGNED_URL_TTL", 300))


# --- Безараргардонӣ (formula injection) --------------------------------------
def sanitize_export_cell(value: str) -> str:
    """Қимати матниро аз formula injection безарар мекунад.

    Ҳамон усули ``import_units.sanitize_cell``: пешванди апостроф барои
    қимате, ки бо ``= + - @`` (ё tab/CR) сар мешавад. Апостроф дар Excel
    аломати «ин матн аст» мебошад ва иҷрои формуларо пурра мебандад.
    """
    if value and value[0] in _DANGEROUS_PREFIXES:
        return "'" + value
    return value


def render_cell(value: Any) -> str:
    """Қимати ҳар навъро ба сатри БЕХАТАРи ҷадвал табдил медиҳад.

    Танҳо матни озод безарар мешавад; рақам/сана/UUID-е, ки худи мо аз
    Decimal/datetime месозем, формула шуда наметавонад ва даст намехӯрад
    (вагарна рақами манфӣ ба матн табдил меёфт).
    """
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float, Decimal)):
        return str(value)
    if isinstance(value, datetime | date):
        return value.isoformat()
    if isinstance(value, UUID):
        return str(value)
    return sanitize_export_cell(str(value))


# --- Тавсифи target-ҳо --------------------------------------------------------
#: Сутун: (сарлавҳа, extractor аз объект).
Column = tuple[str, Callable[[Any], Any]]


@dataclass(frozen=True)
class ExportContext:
    """Иҷозатҳои амалкунанда ҳангоми сохтани сутунҳо ва сатрҳо."""

    can_view_sensitive: bool = False
    can_view_private: bool = False


def _contact_columns(ctx: ExportContext) -> list[Column]:
    """Сутунҳои контакт.

    Бе ``view_sensitive``: телефон/email НИҚОБ мешаванд, ``document_reference``
    ва ``notes`` ТАМОМАН нестанд (сутун ҳам нест) — ҳамон қарори LIST-и
    ``serializers_contacts``: рӯйхати калон роҳи содироти базаи муштариён
    шудан набояд.
    """

    def phone(c: CRMContact) -> str:
        raw = c.primary_phone or ""
        return raw if ctx.can_view_sensitive else str(mask_contact_value("primary_phone", raw))

    def email(c: CRMContact) -> str:
        raw = c.email or ""
        return raw if ctx.can_view_sensitive else str(mask_contact_value("email", raw))

    columns: list[Column] = [
        ("id", lambda c: c.id),
        ("contact_type", lambda c: c.contact_type),
        ("display_name", lambda c: c.display_name),
        ("first_name", lambda c: c.first_name),
        ("last_name", lambda c: c.last_name),
        ("middle_name", lambda c: c.middle_name),
        ("organization_name", lambda c: c.organization_name),
        ("primary_phone", phone),
        ("email", email),
        ("preferred_language", lambda c: c.preferred_language),
        ("country", lambda c: c.country),
        ("region", lambda c: c.region),
        ("city", lambda c: c.city),
        ("district", lambda c: c.district),
        ("assigned_to_id", lambda c: c.assigned_to_id),
        ("is_vip", lambda c: c.is_vip),
        ("is_blacklisted", lambda c: c.is_blacklisted),
        ("is_active", lambda c: c.is_active),
        ("created_at", lambda c: c.created_at),
    ]
    if ctx.can_view_sensitive:
        columns.append(("document_reference", lambda c: c.document_reference))
        columns.append(("notes", lambda c: c.notes))
    return columns


def _lead_columns(ctx: ExportContext) -> list[Column]:
    """Сутунҳои lead — тамоси контакт ин ҷо содир НАМЕШАВАД (танҳо ном/ID)."""
    return [
        ("id", lambda x: x.id),
        ("contact_id", lambda x: x.contact_id),
        ("contact_name", lambda x: x.contact.display_name if x.contact_id else ""),
        ("title", lambda x: x.title),
        ("status", lambda x: x.status),
        ("priority", lambda x: x.priority),
        ("temperature", lambda x: x.temperature),
        ("source_code", lambda x: x.source.code if x.source_id else ""),
        ("assigned_to_id", lambda x: x.assigned_to_id),
        ("estimated_budget_min", lambda x: x.estimated_budget_min),
        ("estimated_budget_max", lambda x: x.estimated_budget_max),
        ("currency", lambda x: x.currency),
        ("purchase_timeline", lambda x: x.purchase_timeline),
        ("financing_type", lambda x: x.financing_type),
        ("score", lambda x: x.score),
        ("next_follow_up_at", lambda x: x.next_follow_up_at),
        ("converted_at", lambda x: x.converted_at),
        ("lost_at", lambda x: x.lost_at),
        ("created_at", lambda x: x.created_at),
    ]


def _opportunity_columns(ctx: ExportContext) -> list[Column]:
    return [
        ("id", lambda x: x.id),
        ("contact_id", lambda x: x.contact_id),
        ("contact_name", lambda x: x.contact.display_name if x.contact_id else ""),
        ("lead_id", lambda x: x.lead_id),
        ("title", lambda x: x.title),
        ("stage_code", lambda x: x.stage.code if x.stage_id else ""),
        ("status", lambda x: x.status),
        ("priority", lambda x: x.priority),
        ("assigned_to_id", lambda x: x.assigned_to_id),
        ("estimated_value", lambda x: x.estimated_value),
        ("probability_percent", lambda x: x.probability_percent),
        ("weighted_value", lambda x: x.weighted_value),
        ("currency", lambda x: x.currency),
        ("offered_price", lambda x: x.offered_price),
        ("final_offered_price", lambda x: x.final_offered_price),
        ("expected_close_date", lambda x: x.expected_close_date),
        ("won_at", lambda x: x.won_at),
        ("lost_at", lambda x: x.lost_at),
        ("created_at", lambda x: x.created_at),
    ]


def _activity_columns(ctx: ExportContext) -> list[Column]:
    return [
        ("id", lambda x: x.id),
        ("activity_type_code", lambda x: x.activity_type.code if x.activity_type_id else ""),
        ("subject", lambda x: x.subject),
        ("status", lambda x: x.status),
        ("priority", lambda x: x.priority),
        ("is_private", lambda x: x.is_private),
        ("assigned_to_id", lambda x: x.assigned_to_id),
        ("contact_id", lambda x: x.contact_id),
        ("lead_id", lambda x: x.lead_id),
        ("opportunity_id", lambda x: x.opportunity_id),
        ("reservation_id", lambda x: x.reservation_id),
        ("scheduled_start", lambda x: x.scheduled_start),
        ("scheduled_end", lambda x: x.scheduled_end),
        ("completed_at", lambda x: x.completed_at),
        ("outcome", lambda x: x.outcome),
        ("location", lambda x: x.location),
        ("created_at", lambda x: x.created_at),
    ]


def _showing_columns(ctx: ExportContext) -> list[Column]:
    return [
        ("id", lambda x: x.id),
        ("status", lambda x: x.status),
        ("contact_id", lambda x: x.contact_id),
        ("contact_name", lambda x: x.contact.display_name if x.contact_id else ""),
        ("unit_id", lambda x: x.unit_id),
        ("lead_id", lambda x: x.lead_id),
        ("opportunity_id", lambda x: x.opportunity_id),
        ("assigned_agent_id", lambda x: x.assigned_agent_id),
        ("scheduled_start", lambda x: x.scheduled_start),
        ("scheduled_end", lambda x: x.scheduled_end),
        ("meeting_location", lambda x: x.meeting_location),
        ("outcome", lambda x: x.outcome),
        ("next_step", lambda x: x.next_step),
        ("customer_comment", lambda x: x.customer_comment),
        ("agent_comment", lambda x: x.agent_comment),
        ("created_at", lambda x: x.created_at),
    ]


def _reservation_columns(ctx: ExportContext) -> list[Column]:
    """Сутунҳои банд. ``internal_note`` бо қасд содир НАМЕШАВАД (матни дохилӣ)."""
    return [
        ("id", lambda x: x.id),
        ("reservation_number", lambda x: x.reservation_number),
        ("status", lambda x: x.status),
        ("reservation_type", lambda x: x.reservation_type),
        ("contact_id", lambda x: x.contact_id),
        ("contact_name", lambda x: x.contact.display_name if x.contact_id else ""),
        ("unit_id", lambda x: x.unit_id),
        ("assigned_to_id", lambda x: x.assigned_to_id),
        ("hold_started_at", lambda x: x.hold_started_at),
        ("hold_expires_at", lambda x: x.hold_expires_at),
        ("confirmed_at", lambda x: x.confirmed_at),
        ("currency", lambda x: x.currency),
        ("base_price_snapshot", lambda x: x.base_price_snapshot),
        ("final_price_snapshot", lambda x: x.final_price_snapshot),
        ("deposit_required", lambda x: x.deposit_required),
        ("deposit_amount", lambda x: x.deposit_amount),
        ("deposit_status", lambda x: x.deposit_status),
        ("customer_comment", lambda x: x.customer_comment),
        ("created_at", lambda x: x.created_at),
    ]


def _contacts_qs(company):
    return (
        CRMContact.objects.for_company(company)
        .filter(archived_at__isnull=True)
        .select_related("assigned_to")
    )


def _leads_qs(company):
    return (
        Lead.objects.for_company(company)
        .filter(archived_at__isnull=True)
        .select_related("contact", "source")
    )


def _opportunities_qs(company):
    return (
        Opportunity.objects.for_company(company)
        .filter(archived_at__isnull=True)
        .select_related("contact", "stage")
    )


def _activities_qs(company):
    return CRMActivity.objects.for_company(company).select_related("activity_type", "contact")


def _showings_qs(company):
    return PropertyShowing.objects.for_company(company).select_related("contact")


def _reservations_qs(company):
    from apps.reservations.models import Reservation

    return Reservation.objects.for_company(company).select_related("contact")


@dataclass(frozen=True)
class TargetSpec:
    """Тавсифи як target: queryset, FilterSet, майдони масъул ва сутунҳо.

    ``filterset`` барои reservations ``None`` аст ва lazy бор мешавад
    (``_filterset_for``) — то ин модул ҳангоми import ба ``apps.reservations``
    напайвандад (вобастагӣ як тарафа мемонад: reservations -> crm).
    """

    base_queryset: Callable[[Any], Any]
    filterset: type | None
    #: Майдони «масъул» барои permission scope (``assigned_agent`` дар намоиш).
    assignee_field: str
    columns: Callable[[ExportContext], list[Column]]


TARGETS: dict[str, TargetSpec] = {
    CRMExportJob.Target.CONTACTS: TargetSpec(
        _contacts_qs, ContactFilter, "assigned_to", _contact_columns
    ),
    CRMExportJob.Target.LEADS: TargetSpec(_leads_qs, LeadFilter, "assigned_to", _lead_columns),
    CRMExportJob.Target.OPPORTUNITIES: TargetSpec(
        _opportunities_qs, OpportunityFilter, "assigned_to", _opportunity_columns
    ),
    CRMExportJob.Target.ACTIVITIES: TargetSpec(
        _activities_qs, ActivityFilter, "assigned_to", _activity_columns
    ),
    CRMExportJob.Target.SHOWINGS: TargetSpec(
        _showings_qs, ShowingFilter, "assigned_agent", _showing_columns
    ),
    CRMExportJob.Target.RESERVATIONS: TargetSpec(
        _reservations_qs, None, "assigned_to", _reservation_columns
    ),
}


def _filterset_for(target: str):
    """FilterSet-и target; барои reservations lazy — сарҳади app вайрон нашавад."""
    spec = TARGETS[target]
    if spec.filterset is not None:
        return spec.filterset
    from apps.reservations.filters import ReservationFilter

    return ReservationFilter


# --- Иҷозатҳо ва scope --------------------------------------------------------
def primary_gate_permission(target: Any) -> str | None:
    """Коди АСОСИИ гейт барои view (санҷиши пурра дар ``check_export_gate``)."""
    gates = EXPORT_GATES.get(target)
    return gates[0] if gates else None


def check_export_gate(target: str, has_permission: Callable[[str], bool]) -> None:
    """Ҳамаи иҷозатҳои гейти target-ро месанҷад — набудани яктоаш 403."""
    gates = EXPORT_GATES.get(target)
    if not gates:
        raise err.ValidationError(
            "Target-и содирот нодуруст аст.",
            details={"field": "target", "allowed": list(CRMExportJob.Target.values)},
        )
    for code in gates:
        if not has_permission(code):
            raise err.PermissionDenied(details={"required_permission": code})


def resolve_export_scope(company, actor, *, has_permission) -> tuple[str, tuple[Any, ...] | None]:
    """Scope-и содирот — ҳамон қоидаи analytics.

    ``view_company`` -> тамоми ширкат; ``view_team`` -> аъзоёни дастаҳо;
    ``view`` -> танҳо худӣ. Агар ҳеҷ яке аз кодҳои analytics набошад, ба ҷои
    рад кардан scope-и МАҲДУДТАРИН (танҳо худӣ) гирифта мешавад: гейти export
    аллакай гузашта аст ва корбар ҳадди ақал сатрҳои худро содир карда
    метавонад.
    """
    try:
        return analytics.resolve_scope(company, actor, has_permission=has_permission)
    except err.PermissionDenied:
        return analytics.SCOPE_OWN, (actor.pk,)


# --- Филтрҳо ------------------------------------------------------------------
def validate_filters(target: str, filters: Any) -> dict[str, str]:
    """Филтрҳоро месанҷад ва ба шакли сатрии устувор меорад.

    Калиди берун аз FilterSet-и домен РАД мешавад (хатои имло набояд хомӯшона
    «ҳама сатрҳо»-ро диҳад); қимати нодуруст (масалан санаи вайрон) низ рад
    мешавад — маҳз ҳангоми САХТАН, то job-и баръало вайрон ба навбат наравад.
    """
    if filters in (None, ""):
        return {}
    if not isinstance(filters, dict):
        raise err.ValidationError("Филтрҳо бояд объекти JSON бошанд.", details={"field": "filters"})
    filterset_class = _filterset_for(target)
    allowed = set(filterset_class.base_filters)
    unknown = sorted(set(map(str, filters)) - allowed)
    if unknown:
        raise err.ValidationError(
            "Филтри номаълум барои ин target.",
            details={"field": "filters", "unknown": unknown, "allowed": sorted(allowed)},
        )
    clean: dict[str, str] = {}
    for key, value in filters.items():
        if value is None:
            continue
        if isinstance(value, bool):
            clean[str(key)] = "true" if value else "false"
        else:
            clean[str(key)] = str(value)
    probe = filterset_class(data=clean, queryset=filterset_class._meta.model.objects.none())
    if not probe.is_valid():
        raise err.ValidationError(
            "Қимати филтр нодуруст аст.",
            details={"field": "filters", "errors": dict(probe.errors)},
        )
    return clean


def export_queryset(*, job: CRMExportJob, has_permission) -> tuple[Any, str]:
    """Queryset-и ниҳоии job: tenant + scope + махфият + филтрҳои дархост.

    Бармегардонад ``(queryset, scope)``. Тартиб детерминист аст
    (``created_at, id``), то retry ҳамон файлро аз нав созад.
    """
    spec = TARGETS[job.target]
    scope, user_ids = resolve_export_scope(
        job.company, job.created_by, has_permission=has_permission
    )
    queryset = spec.base_queryset(job.company)
    if user_ids is not None:
        # Сатри БЕ масъул танҳо дар scope-и company намоён аст (NULL ба
        # рӯйхати ID-ҳо намеафтад) — ҳамон қоидаи analytics.
        queryset = queryset.filter(**{f"{spec.assignee_field}_id__in": list(user_ids)})
    if job.target == CRMExportJob.Target.ACTIVITIES and not has_permission(
        PRIVATE_ACTIVITY_PERMISSION
    ):
        queryset = queryset.filter(is_private=False)
    filterset_class = _filterset_for(job.target)
    filterset = filterset_class(data=job.filters or {}, queryset=queryset)
    if not filterset.is_valid():
        # Ҳимояи дуюм: филтрҳо ҳангоми сохтан аллакай санҷида шудаанд.
        raise err.ValidationError(
            "Қимати филтр нодуруст аст.",
            details={"field": "filters", "errors": dict(filterset.errors)},
        )
    return filterset.qs.order_by("created_at", "id"), scope


# --- Тавлиди файл -------------------------------------------------------------
def generate_csv(headers: list[str], rows: list[list[str]]) -> bytes:
    """CSV-и Excel-тахлилшаванда: BOM (utf-8-sig) + QUOTE_ALL + CRLF."""
    buffer = io.StringIO()
    writer = csv.writer(buffer, quoting=csv.QUOTE_ALL, lineterminator="\r\n")
    writer.writerow(headers)
    writer.writerows(rows)
    return buffer.getvalue().encode("utf-8-sig")


def generate_xlsx(headers: list[str], rows: list[list[str]], *, title: str) -> bytes:
    """XLSX: ҳамаи қиматҳо МАТНи аллакай безараршуда — ҳеҷ формула.

    Қиматҳо аз ҳамон қубури ``render_cell`` мегузаранд, бинобар ин ҳеҷ сатр бо
    ``=`` сар намешавад ва openpyxl онро формула (``data_type='f'``) карда
    наметавонад — ин бо тест мустаҳкам аст.
    """
    from openpyxl import Workbook

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = title[:31] or "export"
    sheet.append(headers)
    for row in rows:
        sheet.append(row)
    out = io.BytesIO()
    workbook.save(out)
    return out.getvalue()


def build_export_content(*, job: CRMExportJob, has_permission) -> tuple[bytes, str, int, str]:
    """Мазмуни файлро месозад: ``(bytes, content_type, row_count, scope)``."""
    context = ExportContext(
        can_view_sensitive=bool(has_permission(SENSITIVE_PERMISSION)),
        can_view_private=bool(has_permission(PRIVATE_ACTIVITY_PERMISSION)),
    )
    queryset, scope = export_queryset(job=job, has_permission=has_permission)
    row_count = queryset.count()
    limit = _max_rows()
    if row_count > limit:
        raise err.BulkLimitExceeded(
            "Ҳаҷми содирот аз ҳад зиёд аст — филтрро танг кунед.",
            details={"limit": limit, "rows": row_count},
        )
    columns = TARGETS[job.target].columns(context)
    headers = [name for name, _extract in columns]
    rows = [
        [render_cell(extract(item)) for _name, extract in columns] for item in queryset.iterator()
    ]
    if job.format == CRMExportJob.Format.XLSX:
        content = generate_xlsx(headers, rows, title=job.target)
    else:
        content = generate_csv(headers, rows)
    return content, CONTENT_TYPES[job.format], len(rows), scope


# --- Нигоҳдории файли натиҷа --------------------------------------------------
def _write_bytes(key: str, content: bytes, content_type: str) -> None:
    """Байтҳоро мустақиман аз сервер ба storage менависад.

    Абстраксияи ``FileStorage`` танҳо presign медиҳад (қарордоди боркунии
    клиент); файли содирот бошад дар ХУДИ сервер тавлид мешавад, бинобар ин
    навиштан ин ҷо иҷро мешавад: local -> MEDIA_ROOT, s3 -> ``put_object`` бо
    ҳамон танзимоти endpoint-и дохилӣ.
    """
    if getattr(settings, "FILE_STORAGE_BACKEND", "local") == "s3":
        import boto3

        client = boto3.client(
            "s3",
            endpoint_url=settings.AWS_S3_ENDPOINT_URL,
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=settings.AWS_S3_REGION_NAME,
            use_ssl=settings.AWS_S3_USE_SSL,
        )
        client.put_object(
            Bucket=settings.AWS_STORAGE_BUCKET_NAME,
            Key=key,
            Body=content,
            ContentType=content_type,
        )
        return
    path = Path(settings.MEDIA_ROOT) / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)


def _store_result(job: CRMExportJob, content: bytes, content_type: str) -> FileObject:
    """Файли ХУСУСИИ натиҷаро месозад ва ``ready`` мекунад.

    Калиди объект tenant-пешванд дорад (``companies/<id>/crm/exports/...``) ва
    номи аслӣ ба калид намедарояд — ҳамон қоидаҳои ``files.initiate_upload``;
    checksum-и sha256 барои санҷиши бутунӣ сабт мешавад.
    """
    extension = "xlsx" if job.format == CRMExportJob.Format.XLSX else "csv"
    filename = f"crm-{job.target}-{timezone.now():%Y%m%d-%H%M%S}.{extension}"
    key = build_object_key(job.company_id, "crm/exports")
    file_object = FileObject.objects.create(
        company=job.company,
        uploaded_by=job.created_by,
        category="crm/exports",
        original_filename=filename[:255],
        object_key=key,
        bucket=settings.AWS_STORAGE_BUCKET_NAME,
        content_type=content_type,
        size=len(content),
        is_private=True,
        status=FileObject.Status.PENDING,
    )
    _write_bytes(key, content, content_type)
    file_services.complete_upload(file_object, checksum=hashlib.sha256(content).hexdigest())
    return file_object


# --- Давраи ҳаёти job ---------------------------------------------------------
def create_export_job(
    *,
    company,
    actor,
    target: str,
    export_format: str,
    filters: Any = None,
    has_permission: Callable[[str], bool],
    request=None,
) -> CRMExportJob:
    """Job-и содиротро месозад (``pending``): гейт + филтрҳо + audit.

    Иҷрои воқеӣ дар task-и Celery аст (``tasks_exports.run_export_job``) —
    даъвати он вазифаи қабати view аст, то service бе навбат ҳам санҷидашаванда
    монад.
    """
    if target not in CRMExportJob.Target.values:
        raise err.ValidationError(
            "Target-и содирот нодуруст аст.",
            details={"field": "target", "allowed": list(CRMExportJob.Target.values)},
        )
    if export_format not in CRMExportJob.Format.values:
        raise err.ValidationError(
            "Формати содирот нодуруст аст.",
            details={"field": "format", "allowed": list(CRMExportJob.Format.values)},
        )
    check_export_gate(target, has_permission)
    clean_filters = validate_filters(target, filters)
    job = CRMExportJob.objects.create(
        company=company,
        target=target,
        format=export_format,
        filters=clean_filters,
        status=CRMExportJob.Status.PENDING,
        expires_at=timezone.now() + timedelta(hours=_ttl_hours()),
        created_by=actor,
    )
    audit.record(
        f"{ENTITY}.requested",
        company=company,
        actor=actor,
        entity_type=ENTITY,
        entity_id=job.pk,
        entity_label=f"{target}.{export_format}",
        new_values={"target": target, "format": export_format, "filters": clean_filters},
        request=request,
    )
    return job


def _job_permission_checker(job: CRMExportJob) -> Callable[[str], bool]:
    """Санҷандаи иҷозат аз узвияти ҶОРИИ ``created_by`` дар ҳамон company.

    Иҷозатҳо маҳз ҳангоми ИҶРО хонда мешаванд (на snapshot-и лаҳзаи дархост):
    иҷозати байни дархост ва иҷро бозпасгирифташуда содиротро қатъ мекунад.
    """
    from apps.memberships.models import Membership
    from apps.permissions.services import authz

    membership = (
        Membership.objects.for_company(job.company)
        .filter(user_id=job.created_by_id, status=Membership.Status.ACTIVE)
        .first()
        if job.created_by_id
        else None
    )
    return lambda code: authz.has_permission(membership, code)


def _mark_failed(job_id, *, note: str) -> None:
    """Job-ро FAILED мекунад — танҳо бо ёддошти УСТУВОР (ҳеҷ str(exc))."""
    with transaction.atomic():
        job = CRMExportJob.all_objects.select_for_update().filter(pk=job_id).first()
        if job is None or job.status in (
            CRMExportJob.Status.COMPLETED,
            CRMExportJob.Status.EXPIRED,
        ):
            return
        job.status = CRMExportJob.Status.FAILED
        job.error_note = note[:255]
        job.save(update_fields=["status", "error_note", "updated_at"])
        audit.record(
            f"{ENTITY}.failed",
            company=job.company,
            actor=job.created_by,
            entity_type=ENTITY,
            entity_id=job.pk,
            new_values={"error_note": job.error_note, "target": job.target},
            severity="warning",
            source="system",
        )


def mark_export_failed(job_id, *, note: str) -> None:
    """Интерфейси оммавӣ барои task: нокомии ғайричашмдошт -> FAILED."""
    _mark_failed(job_id, note=note)


def release_claim(job_id) -> None:
    """Қулфи иҷроро бармегардонад (processing -> pending) барои retry.

    Танҳо агар файл ҲАНӮЗ сохта нашуда бошад — вагарна retry файли дуюм
    месохт.
    """
    with transaction.atomic():
        job = CRMExportJob.objects.select_for_update().filter(pk=job_id).first()
        if (
            job is not None
            and job.status == CRMExportJob.Status.PROCESSING
            and job.result_file_id is None
        ):
            job.status = CRMExportJob.Status.PENDING
            job.save(update_fields=["status", "updated_at"])


def run_export(job_id) -> dict[str, Any]:
    """Иҷрои воқеии содирот — ядрои task-и Celery.

    Қадами аввал қулфи атомии ``pending -> processing`` аст: расонидани
    ТАКРОРИИ task (retry-и Celery, ду worker) job-ро дар ҳолати дигар мебинад
    ва БЕ сохтани файли дуюм бармегардад — ҳамон қарордоди
    ``import_units_from_job``-и Phase 2.
    """
    with transaction.atomic():
        job = CRMExportJob.objects.select_for_update().filter(pk=job_id).first()
        if job is None:
            return {"status": "missing"}
        if job.status != CRMExportJob.Status.PENDING:
            return {"status": job.status, "skipped": True}
        job.status = CRMExportJob.Status.PROCESSING
        job.save(update_fields=["status", "updated_at"])

    try:
        if job.created_by_id is None:
            raise err.PermissionDenied(details={"reason": "actor_missing"})
        has_permission = _job_permission_checker(job)
        # Гейт ҳангоми ИҶРО аз нав санҷида мешавад: иҷозати бозпасгирифта
        # набояд тавассути job-и аллакай навбатшуда убур шавад.
        check_export_gate(job.target, has_permission)
        content, content_type, row_count, scope = build_export_content(
            job=job, has_permission=has_permission
        )
        with transaction.atomic():
            locked = CRMExportJob.objects.select_for_update().get(pk=job.pk)
            if locked.status != CRMExportJob.Status.PROCESSING:
                # Ҳимояи дифоъӣ: касе ҳолатро дар зери по тағйир дод.
                return {"status": locked.status, "skipped": True}
            file_object = _store_result(locked, content, content_type)
            locked.result_file = file_object
            locked.row_count = row_count
            locked.status = CRMExportJob.Status.COMPLETED
            locked.error_note = ""
            locked.save(
                update_fields=["result_file", "row_count", "status", "error_note", "updated_at"]
            )
            audit.record(
                f"{ENTITY}.completed",
                company=locked.company,
                actor=locked.created_by,
                entity_type=ENTITY,
                entity_id=locked.pk,
                entity_label=file_object.original_filename,
                new_values={
                    "target": locked.target,
                    "format": locked.format,
                    "row_count": row_count,
                    "scope": scope,
                    "file_id": str(file_object.pk),
                },
                source="system",
            )
        return {"status": CRMExportJob.Status.COMPLETED.value, "rows": row_count}
    except err.AppError as exc:
        # Хатои домен бо retry ислоҳ намешавад — job бо коди УСТУВОР меафтад.
        _mark_failed(job.pk, note=exc.code)
        return {"status": CRMExportJob.Status.FAILED.value, "code": exc.code}


# --- Боркашӣ ва намоён --------------------------------------------------------
def visible_export_jobs(*, company, actor):
    """Job-ҳое, ки корбар мебинад: танҳо аз ҳамон company ва танҳо ХУДӢ.

    Job-и корбари дигар (ҳатто ҳамон ширкат) намоён нест: содирот амали шахсист
    ва рӯйхати он набояд ба ҳамкорон маълумоти «кӣ чиро содир кард» диҳад;
    job-и ширкати дигар бошад тибқи қоидаи умумӣ 404 мешавад.
    """
    return (
        CRMExportJob.objects.for_company(company)
        .filter(created_by=actor)
        .select_related("result_file")
    )


def issue_export_download_url(
    *, job: CRMExportJob, actor, has_permission=None, request=None
) -> tuple[str, int]:
    """URL-и имзошудаи кӯтоҳумр барои файли натиҷа + audit-и боркашӣ.

    Қоидаҳо (ҳар кадом бо коди возеҳ):

    * job-и мӯҳлаташ гузашта (ё аллакай ``expired``) -> **410 export_expired**;
    * job-и ҳанӯз тайёрнашуда (``pending``/``processing``) -> **409
      export_not_ready**;
    * job-и ноком -> **409 export_failed**;
    * агар ``has_permission`` дода шавад, гейти target аз нав санҷида мешавад —
      иҷозати бозпасгирифта боркаширо низ мебандад.
    """
    if has_permission is not None:
        check_export_gate(job.target, has_permission)
    now = timezone.now()
    expired = job.status == CRMExportJob.Status.EXPIRED or (
        job.expires_at is not None and now >= job.expires_at
    )
    if expired:
        raise err.AppError(
            "Мӯҳлати ин содирот гузаштааст — содироти нав созед.",
            code="export_expired",
            http_status=410,
            details={"expires_at": job.expires_at.isoformat() if job.expires_at else None},
        )
    if job.status in (CRMExportJob.Status.PENDING, CRMExportJob.Status.PROCESSING):
        raise err.AppError(
            "Содирот ҳанӯз тайёр нест.",
            code="export_not_ready",
            http_status=409,
            details={"status": job.status},
        )
    result_file = job.result_file
    if job.status != CRMExportJob.Status.COMPLETED or result_file is None:
        raise err.AppError(
            "Содирот ноком шудааст — файл вуҷуд надорад.",
            code="export_failed",
            http_status=409,
            details={"status": job.status, "error_note": job.error_note},
        )
    url = file_services.download_url(result_file, actor=actor, request=request)
    audit.record(
        f"{ENTITY}.downloaded",
        company=job.company,
        actor=actor,
        entity_type=ENTITY,
        entity_id=job.pk,
        entity_label=result_file.original_filename,
        severity="notice",
        metadata={"target": job.target, "format": job.format, "row_count": job.row_count},
        request=request,
    )
    return url, _signed_url_ttl()
