"""Рӯйхат ва тафсилоти ширкат барои панели платформа (§17).

*** ЧАРО ФИЛТРҲО ДАСТӢ, НА ``django_filters`` ***

``DjangoFilterBackend`` дар лоиҳа истифода мешавад, вале он ба ``FilterSet``
эҳтиёҷ дорад, ки ба МОДЕЛ баста аст. Ин ҷо се филтр (``plan``, ``trial``,
``suspended``) ба ҷадвали ДИГАР (``Subscription``) тааллуқ доранд ва
``country`` умуман майдони модел нест — он дар ``Company.settings`` мехобад
(ниг. ``_apply_country``). Дар чунин ҳолат ``FilterSet`` ба маҷмӯи
``method=``-ҳо табдил меёфт, яъне ҳамон коди дастӣ, вале дар ду ҷо.

*** ЧАРО ``N+1`` ИН ҶО ХАТАРНОК АСТ ***

Ҳар сатри рӯйхат ба соҳиб, план, шумораи корбарон ва лоиҳаҳо ниёз дорад.
Бе эҳтиёт як саҳифаи 25-сатрӣ ба 100+ дархост табдил меёфт. Ҳамаи инҳо бо
``select_related`` + ду дархости ҷамъбастӣ (``_user_counts``,
``_project_counts``) ҳал мешаванд — шумораи дархост аз андозаи саҳифа вобаста
НЕСТ.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any

from django.db.models import Count, Max, Q, QuerySet, Sum
from django.utils.dateparse import parse_date, parse_datetime

from apps.audit.models import AuditEvent
from apps.companies.models import Company
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.projects.models import Project
from apps.subscriptions.models import Subscription

#: Коди нақши соҳиби ширкат дар реестри ``apps.permissions``.
OWNER_ROLE_CODE = "owner"

#: Метрикаҳои истифода, ки дар тафсилоти ширкат нишон дода мешаванд.
USAGE_METRICS = ("users", "projects", "units", "storage_bytes")


# --- филтрҳо -----------------------------------------------------------------
def _parse_moment(raw: str | None) -> datetime | None:
    """``2026-01-01`` ё ``2026-01-01T10:00:00Z`` — ҳарду шакл қабул мешавад."""
    if not raw:
        return None
    parsed = parse_datetime(raw)
    if parsed is not None:
        return parsed
    day = parse_date(raw)
    if day is None:
        return None
    return datetime.combine(day, datetime.min.time())


def _as_bool(raw: Any) -> bool | None:
    if raw is None or raw == "":
        return None
    if isinstance(raw, bool):
        return raw
    return str(raw).strip().lower() in ("1", "true", "yes", "on")


def _apply_country(queryset: QuerySet, country: str) -> QuerySet:
    """Филтри кишвар аз ``Company.settings["country"]``.

    ``Company`` майдони ``country`` НАДОРАД ва илова кардани он дар ин мавҷ
    мигратсияи апп-и бегонаро талаб мекунад (``apps/companies`` соҳиби агенти
    дигар аст). ``settings`` ``JSONField`` аст ва ҳарду база (SQLite ва
    PostgreSQL) ҷустуҷӯи калидро дастгирӣ мекунанд.
    """
    return queryset.filter(settings__country__iexact=country)


def company_queryset(params: dict[str, Any] | None = None) -> QuerySet:
    """Рӯйхати cross-tenant-и ширкатҳо бо филтрҳои §17.

    Филтрҳо: ``plan``, ``status``, ``country``, ``created_from``,
    ``created_to``, ``trial``, ``suspended``, ``q`` (ном/slug/email).
    """
    params = params or {}
    # Аннотатсияи ошкор: ``alive()`` ``SoftDeleteQuerySet`` медиҳад, вале
    # ``filter()``-и минбаъда ``QuerySet``-и умумӣ бармегардонад.
    queryset: QuerySet = Company.all_objects.alive().order_by("-created_at")

    status = (params.get("status") or "").strip()
    if status:
        queryset = queryset.filter(status=status)

    plan = (params.get("plan") or "").strip()
    if plan:
        queryset = queryset.filter(
            pk__in=Subscription.all_objects.alive().filter(plan_code=plan).values("company_id")
        )

    country = (params.get("country") or "").strip()
    if country:
        queryset = _apply_country(queryset, country)

    created_from = _parse_moment(params.get("created_from"))
    if created_from is not None:
        queryset = queryset.filter(created_at__gte=created_from)
    created_to = _parse_moment(params.get("created_to"))
    if created_to is not None:
        queryset = queryset.filter(created_at__lte=created_to)

    trial = _as_bool(params.get("trial"))
    if trial is not None:
        trial_companies = (
            Subscription.all_objects.alive()
            .filter(status=Subscription.Status.TRIAL)
            .values("company_id")
        )
        queryset = (
            queryset.filter(pk__in=trial_companies)
            if trial
            else queryset.exclude(pk__in=trial_companies)
        )

    suspended = _as_bool(params.get("suspended"))
    if suspended is not None:
        queryset = (
            queryset.filter(status=Company.Status.SUSPENDED)
            if suspended
            else queryset.exclude(status=Company.Status.SUSPENDED)
        )

    search = (params.get("q") or params.get("search") or "").strip()
    if search:
        queryset = queryset.filter(
            Q(name__icontains=search)
            | Q(legal_name__icontains=search)
            | Q(slug__icontains=search)
            | Q(email__icontains=search)
        )
    return queryset


# --- ҷамъбастҳои оммавӣ (бе N+1) ---------------------------------------------
def _user_counts(company_ids: list) -> dict:
    rows = (
        Membership.all_objects.alive()
        .filter(company_id__in=company_ids, status=Membership.Status.ACTIVE)
        .values("company_id")
        .annotate(total=Count("id"))
    )
    return {row["company_id"]: row["total"] for row in rows}


def _project_counts(company_ids: list) -> dict:
    rows = (
        Project.all_objects.alive()
        .filter(company_id__in=company_ids)
        .values("company_id")
        .annotate(total=Count("id"))
    )
    return {row["company_id"]: row["total"] for row in rows}


def _storage_bytes(company_ids: list) -> dict:
    """Ҳаҷми анбори ҲАР ширкат — дар ЯК дархост, на N.

    *** ЧАРО ИН ҶО, НА ТАНҲО ДАР ``company_detail`` ***

    То ин мавҷ истифодаи анбор танҳо дар саҳифаи як ширкат буд ва оператор
    наметавонист саволи «кӣ анборро мехӯрад?» -ро умуман пурсад — барои он
    ба ҳар як ширкат ҷудогона даромадан лозим меомад. Худи UI инро эътироф
    мекард (``UsageView.tsx``).

    Филтри ҳолат ҳамон филтри ``services_dashboard.storage_bytes_total`` аст
    (``UPLOADED``/``READY``): сатри ``pending``-и боркунии нотамом ҳанӯз ҳеҷ
    байтро ишғол намекунад ва ҳисоб кардани он рақами ҷамъро аз рақами
    саҳифаи асосӣ ҷудо мекард.
    """
    rows = (
        FileObject.all_objects.alive()
        .filter(
            company_id__in=company_ids,
            status__in=(FileObject.Status.UPLOADED, FileObject.Status.READY),
        )
        .values("company_id")
        .annotate(total=Sum("size"))
    )
    return {row["company_id"]: int(row["total"] or 0) for row in rows}


def _last_activity(company_ids: list) -> dict:
    rows = (
        AuditEvent.objects.filter(company_id__in=company_ids)
        .values("company_id")
        .annotate(last=Max("occurred_at"))
    )
    return {row["company_id"]: row["last"] for row in rows}


def _owners(company_ids: list) -> dict:
    rows = (
        Membership.all_objects.alive()
        .filter(
            company_id__in=company_ids,
            membership_roles__role__code=OWNER_ROLE_CODE,
        )
        .select_related("user")
        .order_by("company_id", "created_at")
    )
    owners: dict = {}
    for membership in rows:
        owners.setdefault(membership.company_id, membership.user)
    return owners


def _subscriptions(company_ids: list) -> dict:
    rows = (
        Subscription.all_objects.alive().filter(company_id__in=company_ids).select_related("plan")
    )
    return {row.company_id: row for row in rows}


def company_rows(companies) -> list[dict]:
    """Сатрҳои рӯйхат — ШАШ дархости собит, новобаста аз андозаи саҳифа."""
    companies = list(companies)
    ids = [company.pk for company in companies]
    if not ids:
        return []

    users = _user_counts(ids)
    projects = _project_counts(ids)
    storage = _storage_bytes(ids)
    activity = _last_activity(ids)
    owners = _owners(ids)
    subscriptions = _subscriptions(ids)

    rows = []
    for company in companies:
        subscription = subscriptions.get(company.pk)
        owner = owners.get(company.pk)
        rows.append(
            {
                "id": company.pk,
                "name": company.name,
                "slug": company.slug,
                "status": company.status,
                "owner_email": getattr(owner, "email", "") if owner else "",
                "owner_id": getattr(owner, "pk", None) if owner else None,
                "plan_code": getattr(subscription, "plan_code", "") if subscription else "",
                "subscription_status": getattr(subscription, "status", "") if subscription else "",
                "trial_ends_at": getattr(subscription, "trial_ends_at", None)
                if subscription
                else None,
                "user_count": users.get(company.pk, 0),
                "project_count": projects.get(company.pk, 0),
                "storage_bytes": storage.get(company.pk, 0),
                "created_at": company.created_at,
                "last_activity_at": activity.get(company.pk),
            }
        )
    return rows


# --- тафсилоти ширкат --------------------------------------------------------
def company_detail(company: Company) -> dict:
    """Шаш бахши §17: overview, subscription, usage, users, security, audit.

    Ҳар бахш калиди ҶУДО дорад, то UI онҳоро мустақил render кунад ва
    иловашавии бахши нав шакли ҷавобро нашиканад.
    """
    from apps.authentication.models import TOTPDevice, UserSession
    from apps.subscriptions.models_usage import CompanyUsage

    subscription = (
        Subscription.all_objects.alive().filter(company=company).select_related("plan").first()
    )
    memberships = list(
        Membership.all_objects.alive()
        .filter(company=company)
        .select_related("user")
        .order_by("-created_at")[:50]
    )
    member_user_ids = [membership.user_id for membership in memberships]
    suspension_history = list(company.suspension_history.all()[:20])

    usage_rows = CompanyUsage.all_objects.alive().filter(company=company)
    usage = {row.metric: row.value for row in usage_rows}

    audit_events = list(AuditEvent.objects.filter(company=company).order_by("-occurred_at")[:20])

    return {
        "overview": {
            "id": company.pk,
            "name": company.name,
            "legal_name": company.legal_name,
            "slug": company.slug,
            "status": company.status,
            "email": company.email,
            "phone": company.phone,
            "country": (company.settings or {}).get("country", ""),
            "base_currency": company.base_currency,
            "timezone": company.timezone,
            "created_at": company.created_at,
        },
        "subscription": {
            "plan_code": getattr(subscription, "plan_code", "") if subscription else "",
            "plan_name": getattr(getattr(subscription, "plan", None), "name", "")
            if subscription
            else "",
            "status": getattr(subscription, "status", "") if subscription else "",
            "starts_at": getattr(subscription, "starts_at", None) if subscription else None,
            "ends_at": getattr(subscription, "ends_at", None) if subscription else None,
            "trial_ends_at": getattr(subscription, "trial_ends_at", None) if subscription else None,
            "cancel_at_period_end": getattr(subscription, "cancel_at_period_end", False)
            if subscription
            else False,
        },
        "usage": {metric: int(usage.get(metric, 0)) for metric in USAGE_METRICS},
        "users": [
            {
                "id": membership.user_id,
                "email": getattr(membership.user, "email", ""),
                "status": membership.status,
                "member_type": membership.member_type,
                "job_title": membership.job_title,
                "joined_at": membership.joined_at,
            }
            for membership in memberships
        ],
        "security": {
            "members_total": len(memberships),
            "mfa_enabled_users": TOTPDevice.objects.filter(
                user_id__in=member_user_ids, confirmed=True
            ).count(),
            "active_sessions": UserSession.objects.filter(
                user_id__in=member_user_ids, revoked_at__isnull=True
            ).count(),
            "suspension_history": [
                {
                    "action": row.action,
                    "reason": row.reason,
                    "actor_id": row.actor_id,
                    "created_at": row.created_at,
                }
                for row in suspension_history
            ],
        },
        "audit": [
            {
                "action": event.action,
                "severity": event.severity,
                "actor_id": event.actor_id,
                "entity_type": event.entity_type,
                "occurred_at": event.occurred_at,
            }
            for event in audit_events
        ],
    }
