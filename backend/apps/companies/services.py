"""Company provisioning — transactional, idempotent tenant bootstrap."""

from __future__ import annotations

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common.utils import slugify_company

from .models import Branch, Company


def _ensure_system_roles() -> None:
    from apps.permissions.models import Role
    from apps.permissions.services import seed_permissions, seed_system_roles

    if not Role.objects.filter(company__isnull=True, code="owner").exists():
        seed_permissions()
        seed_system_roles()


@transaction.atomic
def provision_company(
    *,
    name: str,
    owner_user,
    slug: str | None = None,
    legal_name: str = "",
    base_currency: str = "TJS",
    default_language: str = "tg",
    timezone_name: str = "Asia/Dushanbe",
    request=None,
    trial_days: int = 14,
):
    """Create a Company with head-office branch, owner membership, trial sub.

    Idempotent on slug: if a company with the resolved slug already exists it is
    returned unchanged (created=False). The whole operation is atomic — any
    failure rolls back the partially-created tenant.
    """
    from apps.memberships.models import Membership
    from apps.permissions.services import assign_role, create_default_scope
    from apps.subscriptions.models import Subscription

    resolved_slug = slug or slugify_company(name)
    existing = Company.all_objects.filter(slug=resolved_slug).first()
    if existing is not None:
        membership = Membership.all_objects.filter(company=existing, user=owner_user).first()
        return existing, membership, False

    _ensure_system_roles()

    company = Company.objects.create(
        name=name,
        legal_name=legal_name,
        slug=resolved_slug,
        status=Company.Status.ACTIVE,
        base_currency=base_currency,
        default_language=default_language,
        timezone=timezone_name,
    )
    branch = Branch.objects.create(
        company=company,
        name="Бош офис",
        code="HEAD",
        is_head_office=True,
        status=Branch.Status.ACTIVE,
    )
    membership = Membership.objects.create(
        company=company,
        user=owner_user,
        branch=branch,
        status=Membership.Status.ACTIVE,
        job_title="Owner",
        joined_at=timezone.now(),
    )
    assign_role(membership, "owner", assigned_by=owner_user)
    create_default_scope(membership, "company")

    Subscription.objects.create(
        company=company,
        plan_code="trial",
        status=Subscription.Status.TRIAL,
        starts_at=timezone.now(),
        trial_ends_at=timezone.now() + timedelta(days=trial_days),
    )

    audit.record(
        "company.provisioned",
        company=company,
        actor=owner_user,
        membership=membership,
        entity_type="company",
        entity_id=company.pk,
        entity_label=company.name,
        new_values={"slug": company.slug, "status": company.status},
        severity="notice",
        source="provisioning",
        request=request,
    )
    return company, membership, True
