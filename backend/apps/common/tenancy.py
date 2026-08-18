"""Tenant resolution — the single place that binds a request to a Company.

Resolution order (04-architecture/data-isolation.md, review §5) — this list is
the ACTUAL order of the code below, not an aspirational one:
1. Authenticated active-company (JWT ``company_id`` claim / selected company).
2. ``X-Company-ID`` header — ONLY when ``TENANT_HEADER_TRUSTED`` (dev/test) and
   only when the token carried no ``company_id``.
3. Subdomain slug (``<slug>.<base-domain>``) — reached only when neither the
   token nor the trusted header produced an id, because an id (from either
   source) short-circuits the host lookup entirely.
4. The user's single active membership (convenience when unambiguous).

Because JWT authentication runs inside DRF (after Django middleware), this
function is called both from ``TenantMiddleware`` (for session-authenticated
requests such as the admin) and from the ``HasActiveCompany`` DRF permission
(authoritative for API/JWT requests). It is idempotent per request.
"""

from __future__ import annotations

from django.apps import apps
from django.conf import settings

from . import exceptions as err
from .context import TenantContext, set_current_context


def _company_id_from_token(request) -> str | None:
    token = getattr(request, "auth", None)
    if token is None:
        return None
    try:
        return token.get("company_id")  # SimpleJWT token is Mapping-like
    except (AttributeError, TypeError):
        return None


def _company_slug_from_host(request) -> str | None:
    host = request.get_host().split(":")[0].lower()
    base = f".{settings.TENANT_BASE_DOMAIN}".lower()
    if host.endswith(base):
        slug = host[: -len(base)]
        if slug and slug not in ("www", "api"):
            return slug
    return None


def resolve_request_tenant(request) -> None:
    """Bind ``request.company`` / ``request.membership`` / tenant context.

    Raises ``AppError`` (company_inactive / membership_*) when a company was
    identified but is invalid for this user. Leaves ``request.company = None``
    (no raise) when no company could be determined at all — the permission layer
    then raises ``company_required``.
    """
    if getattr(request, "_tenant_resolved", False):
        return
    request._tenant_resolved = True
    request.company = None
    request.membership = None
    request.branch = None
    request.tenant_context = None

    Company = apps.get_model("companies", "Company")
    Membership = apps.get_model("memberships", "Membership")

    company_id = _company_id_from_token(request)
    source = "authenticated" if company_id else None

    if company_id is None and settings.TENANT_HEADER_TRUSTED:
        header = request.META.get("HTTP_X_COMPANY_ID")
        if header:
            company_id, source = header, "header"

    company = None
    if company_id is not None:
        company = Company.all_objects.filter(pk=company_id).first()
    else:
        slug = _company_slug_from_host(request)
        if slug:
            company = Company.all_objects.filter(slug=slug).first()
            source = "subdomain"

    user = getattr(request, "user", None)
    authenticated = bool(user and getattr(user, "is_authenticated", False))

    # Convenience: single active membership when nothing else was supplied.
    if company is None and authenticated:
        memberships = list(
            Membership.objects.filter(user=user, status=Membership.Status.ACTIVE)[:2]
        )
        if len(memberships) == 1:
            company = memberships[0].company
            request.membership = memberships[0]
            source = "single_membership"

    if company is None:
        return  # no company context; caller enforces company_required

    if not company.is_active:
        raise err.CompanyInactive()

    request.company = company

    if authenticated and request.membership is None:
        membership = Membership.all_objects.filter(company=company, user=user).first()
        if membership is None:
            raise err.MembershipRequired()
        if membership.status != Membership.Status.ACTIVE:
            raise err.MembershipInactive()
        request.membership = membership

    request.branch = getattr(request.membership, "branch", None) if request.membership else None
    ctx = TenantContext(
        company_id=str(company.pk),
        membership_id=str(request.membership.pk) if request.membership else None,
        # ``authenticated`` танҳо вақте True аст, ки ``user`` мавҷуд бошад;
        # санҷиши ошкоро барои type checker илова шудааст.
        user_id=str(user.pk) if authenticated and user is not None else None,
        branch_id=str(request.branch.pk) if request.branch else None,
        request_id=getattr(request, "request_id", None),
        source=source or "unknown",
    )
    request.tenant_context = ctx
    set_current_context(ctx)
