"""Қабати service-и портфели лоиҳаҳо (Phase 10.2).

*** ҚОИДАИ АСОСӢ: ПОРТФЕЛ SCOPE-РО НАМЕКУШОЯД ***

Портфел рӯйхати лоиҳаҳост, вале он ҲУҚУҚ намедиҳад. Агар корбар ба портфели
дорои даҳ лоиҳа дастрасӣ дошта бошад ва худаш танҳо ба яке аз онҳо таъин
шуда бошад — ӯ ЯК лоиҳаро мебинад ва ҷамъбасти портфел низ аз ҳамон як
лоиҳа сохта мешавад.

Маҳз барои ҳамин ``portfolio_project_ids`` параметри ``scope_ids``-и
ҲАТМӢ дорад (``keyword-only``, бе пешфарз): даъваткунанда наметавонад
онро «фаромӯш кунад» ва рӯйхати пурраи портфелро гирад. Ин дарси Phase 9
аст — ҳар филтри бехатарӣ бояд дар имзои функсия НАМОЁН бошад.

*** ЧАРО ``add_project``/``remove_project`` СЕРВИСАНД, НА ``ModelViewSet`` ***

Илова кардани лоиҳа ба портфел се санҷиш дорад: tenant, scope ва такрор.
Дар ``perform_create``-и viewset ҳар се дар ``serializer.validate`` пароканда
мешуданд ва ҳеҷ ҷои дигар (импорт, скрипт, вазифаи фонӣ) онҳоро такрор карда
наметавонист.
"""

from __future__ import annotations

from typing import Any

from django.db import IntegrityError, transaction

from apps.audit import services as audit
from apps.common import exceptions as err

from .models_portfolio import (
    PortfolioStatus,
    ProjectPortfolio,
    ProjectPortfolioMembership,
)

__all__ = [
    "MEMBERSHIP_ENTITY",
    "PORTFOLIO_ENTITY",
    "add_project",
    "create_portfolio",
    "portfolio_project_ids",
    "portfolio_queryset",
    "remove_project",
    "update_portfolio",
]

#: Slug-и audit — ``portfolio.created`` / ``portfolio.updated``.
PORTFOLIO_ENTITY = "portfolio"
MEMBERSHIP_ENTITY = "portfolio_membership"


def portfolio_queryset(company):
    return ProjectPortfolio.objects.for_company(company)


# =============================================================================
# Хониш
# =============================================================================
def portfolio_project_ids(portfolio, *, scope_ids: tuple[Any, ...] | None) -> tuple[Any, ...]:
    """Лоиҳаҳои портфел, БУРИДА бо scope-и дархосткунанда.

    ``scope_ids``:

    * ``None`` — маҳдудият нест, ҳамаи лоиҳаҳои портфел бармегарданд;
    * ``()`` — ҳеҷ лоиҳа ва натиҷа ҳамеша ``()`` аст;
    * ``tuple`` — буриши (портфел ∩ scope).

    Натиҷа ҳамеша ``tuple``-и МУРАТТАБ аст (``key=str``): дар SQLite
    ``values_list`` сатр бармегардонад, дар PostgreSQL ``UUID`` — бе тартиби
    ягона калиди кэш дар ду база фарқ мекард.
    """
    rows = (
        ProjectPortfolioMembership.objects.for_company_id(portfolio.company_id)
        .filter(portfolio=portfolio, project__deleted_at__isnull=True)
        .values_list("project_id", flat=True)
    )
    ids = set(rows)
    if scope_ids is not None:
        ids &= set(scope_ids)
    return tuple(sorted(ids, key=str))


# =============================================================================
# Навиштан
# =============================================================================
@transaction.atomic
def create_portfolio(
    *,
    company,
    actor,
    membership=None,
    name: str,
    code: str,
    description: str = "",
    manager=None,
    status: str = PortfolioStatus.ACTIVE,
    sort_order: int = 0,
    request=None,
) -> ProjectPortfolio:
    """Портфели нав. Такрори ``code`` → 409-и ОШКОР, на 500-и constraint."""
    _check_manager_tenant(company, manager)
    try:
        with transaction.atomic():
            portfolio = ProjectPortfolio.objects.create(
                company=company,
                name=name,
                code=code,
                description=description or "",
                manager=manager,
                status=status,
                sort_order=sort_order,
                created_by=actor,
                updated_by=actor,
            )
    except IntegrityError as exc:
        raise err.Conflict(
            "Портфел бо чунин код аллакай вуҷуд дорад.",
            details={"code": code},
        ) from exc
    _record(
        "created",
        portfolio,
        company=company,
        actor=actor,
        membership=membership,
        request=request,
        new={"code": code, "name": name, "status": status},
    )
    return portfolio


@transaction.atomic
def update_portfolio(
    *,
    portfolio: ProjectPortfolio,
    actor,
    membership=None,
    request=None,
    **fields: Any,
) -> ProjectPortfolio:
    """Таҳрири портфел. Танҳо майдонҳои ошкоро додашуда иваз мешаванд."""
    allowed = {"name", "code", "description", "manager", "status", "sort_order"}
    unknown = set(fields) - allowed
    if unknown:
        raise err.ValidationError(details={"unknown_fields": sorted(unknown)})
    if "manager" in fields:
        _check_manager_tenant(portfolio.company, fields["manager"])

    before = {key: getattr(portfolio, key) for key in fields}
    for key, value in fields.items():
        setattr(portfolio, key, value)
    portfolio.updated_by = actor
    portfolio.row_version += 1
    try:
        portfolio.save()
    except IntegrityError as exc:
        raise err.Conflict(
            "Портфел бо чунин код аллакай вуҷуд дорад.",
            details={"code": fields.get("code")},
        ) from exc
    _record(
        "updated",
        portfolio,
        company=portfolio.company,
        actor=actor,
        membership=membership,
        request=request,
        old={key: str(value) for key, value in before.items()},
        new={key: str(getattr(portfolio, key)) for key in fields},
    )
    return portfolio


@transaction.atomic
def add_project(
    *,
    portfolio: ProjectPortfolio,
    project,
    actor,
    membership=None,
    note: str = "",
    request=None,
) -> ProjectPortfolioMembership:
    """Лоиҳаро ба портфел илова мекунад.

    Се дарвоза:

    1. **Tenant.** Лоиҳаи ширкати дигар → ``PORTFOLIO_MEMBERSHIP_INVALID``
       (422), на 404: ин ҷо дархосткунанда портфели ХУДРО таҳрир мекунад ва
       хатои ӯ дар вуруд аст, на дар дастрасӣ.
    2. **Такрор.** Сатри зиндаи ҳамон ҷуфт → 409.
    3. **Эҳё.** Агар сатри ҳамон ҷуфт нарм ҳазф шуда бошад, он ЭҲЁ мешавад,
       на дубора сохта — вагарна constraint-и партиалӣ мегузошт, вале
       таърихи «кӣ кай илова кард» ду сатри бегона медод.
    """
    if project.company_id != portfolio.company_id:
        raise err.PortfolioMembershipInvalid(
            details={"project": str(project.pk), "portfolio": str(portfolio.pk)}
        )
    existing = (
        ProjectPortfolioMembership.all_objects.for_company_id(portfolio.company_id)
        .filter(portfolio=portfolio, project=project)
        .order_by("-created_at")
        .first()
    )
    if existing is not None and existing.deleted_at is None:
        raise err.Conflict(
            "Лоиҳа аллакай дар ин портфел аст.",
            details={"project": str(project.pk), "portfolio": str(portfolio.pk)},
        )
    if existing is not None:
        existing.deleted_at = None
        existing.deleted_by = None
        existing.added_by = actor
        existing.note = note or ""
        existing.updated_by = actor
        existing.row_version += 1
        existing.save()
        row = existing
    else:
        row = ProjectPortfolioMembership.objects.create(
            company=portfolio.company,
            portfolio=portfolio,
            project=project,
            added_by=actor,
            note=note or "",
            created_by=actor,
            updated_by=actor,
        )
    _record(
        "updated",
        portfolio,
        company=portfolio.company,
        actor=actor,
        membership=membership,
        request=request,
        new={"added_project": str(project.pk)},
    )
    return row


@transaction.atomic
def remove_project(
    *,
    portfolio: ProjectPortfolio,
    project,
    actor,
    membership=None,
    request=None,
) -> None:
    """Лоиҳаро аз портфел мебарорад (ҳазфи НАРМ — таърих мемонад)."""
    row = (
        ProjectPortfolioMembership.objects.for_company_id(portfolio.company_id)
        .filter(portfolio=portfolio, project=project)
        .first()
    )
    if row is None:
        raise err.ExecutiveProjectNotFound(
            details={"project": str(project.pk), "portfolio": str(portfolio.pk)}
        )
    row.soft_delete(by=actor)
    _record(
        "updated",
        portfolio,
        company=portfolio.company,
        actor=actor,
        membership=membership,
        request=request,
        new={"removed_project": str(project.pk)},
    )


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def _check_manager_tenant(company, manager) -> None:
    """Мудири портфел бояд узви ҲАМИН ширкат бошад.

    Бе ин санҷиш ҳар ``user_id``-и система ба портфел баста мешуд — роҳи
    оромонаи санҷидани мавҷудияти корбарони ширкатҳои дигар.
    """
    if manager is None:
        return
    from apps.memberships.models import Membership

    exists = Membership.objects.filter(
        company=company, user=manager, status=Membership.Status.ACTIVE
    ).exists()
    if not exists:
        raise err.PortfolioMembershipInvalid(
            "Мудири портфел бояд узви фаъоли ҳамин ширкат бошад.",
            details={"manager": str(getattr(manager, "pk", manager))},
        )


def _record(
    action: str,
    portfolio: ProjectPortfolio,
    *,
    company,
    actor,
    membership,
    request,
    old: dict[str, Any] | None = None,
    new: dict[str, Any] | None = None,
) -> None:
    audit.record(
        f"{PORTFOLIO_ENTITY}.{action}",
        company=company,
        actor=actor,
        membership=membership,
        entity_type=PORTFOLIO_ENTITY,
        entity_id=portfolio.pk,
        entity_label=str(portfolio)[:255],
        old_values=old,
        new_values=new,
        severity="notice",
        request=request,
    )
