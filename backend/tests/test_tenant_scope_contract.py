"""Қарордоди ``TenantScopedViewSetMixin`` — кафолати воқеӣ, на кафолати матнӣ.

Docstring-и пешинаи ``apps/common/mixins.py`` мегуфт, ки mixin кафолат медиҳад
«ҳар queryset ``.for_company()`` мегирад». Ин ғалат буд: зерсинф метавонад
``get_queryset``-ро БЕ ``super()`` бознависӣ кунад ва он гоҳ на
``.for_company()`` иҷро мешавад, на гарди ``CompanyRequired``.

Дар лоиҳа ин ҚАСДАН истифода мешавад — барои моделҳое, ки ``TenantOwnedModel``
НЕСТАНД ва сатри ҶАҲОНИИ муштарак доранд (``company__isnull=True``). Ин ҷо
ҳамон истисно ба қарордоди санҷидашаванда табдил меёбад:

* ҳар бознависии ``get_queryset`` бе ``super()`` бояд дар ``GLOBAL_ROW_VIEWS``
  ОШКОРО номбар шавад;
* ҳар як чунин view бояд ҳам ``company``-и дархостро дар шарт дошта бошад ва
  ҳам ``company is None``-ро РАД кунад;
* ва изолятсия дар сатҳи HTTP исбот мешавад: tenant A → сатри tenant B = 404.
"""

from __future__ import annotations

import inspect
import re

import pytest
from django.urls import get_resolver

from apps.common.mixins import TenantScopedViewSetMixin
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import authz
from apps.properties.models import UnitFeatureDefinition, UnitType

pytestmark = [pytest.mark.django_db]

#: Зерсинфҳое, ки ``get_queryset``-ро БЕ ``super()`` бознависӣ мекунанд.
#:
#: Ҳарду ба моделе хидмат мекунанд, ки сатри ҶАҲОНИИ муштарак дорад
#: (``company IS NULL``) ва бинобар ин ``.for_company()`` онро мепартофт.
GLOBAL_ROW_VIEWS: dict[str, str] = {
    "apps.properties.views.UnitTypeViewSet": "global + company unit types",
    "apps.properties.feature_views.UnitFeatureDefinitionViewSet": "global + company features",
}

_SEQ = {"n": 0}


def _tenant_view_classes() -> dict[str, type]:
    classes: dict[str, type] = {}

    def walk(patterns):
        for pattern in patterns:
            if hasattr(pattern, "url_patterns"):
                walk(pattern.url_patterns)
                continue
            callback = pattern.callback
            cls = getattr(callback, "cls", None) or getattr(callback, "view_class", None)
            if cls is None or not issubclass(cls, TenantScopedViewSetMixin):
                continue
            classes[f"{cls.__module__}.{cls.__name__}"] = cls

    walk(get_resolver().url_patterns)
    return classes


def _own_get_queryset_source(cls) -> str | None:
    """КОДи ``get_queryset``-и ХУДИ синф (то ба mixin расидан), БЕ эзоҳҳо.

    Эзоҳҳо ҳатман бароварда мешаванд: вагарна ҷумлаи «``CompanyRequired``-ро
    баргардон» дар комментария худи санҷишро қаноатманд мекард ва тест
    хомӯшона сабз мемонд — маҳз ҳамон синфи гейти бемаъно.
    """
    for klass in cls.__mro__:
        if klass is TenantScopedViewSetMixin:
            return None
        if "get_queryset" in klass.__dict__:
            source = inspect.getsource(klass.__dict__["get_queryset"])
            return re.sub(r"#.*", "", source)
    return None


# --- қарордоди статикӣ --------------------------------------------------------
def test_every_scope_bypass_is_declared():
    """Бознависии ``get_queryset`` бе ``super()`` бояд ошкоро эълон шавад."""
    classes = _tenant_view_classes()
    assert len(classes) > 50, f"скан хеле кам viewset ёфт ({len(classes)})"

    bypasses = set()
    for dotted, cls in classes.items():
        source = _own_get_queryset_source(cls)
        if source is not None and "super()" not in source:
            bypasses.add(dotted)

    unexpected = bypasses - set(GLOBAL_ROW_VIEWS)
    assert not unexpected, (
        "``get_queryset`` бе ``super()`` — доираи tenant татбиқ намешавад:\n"
        + "\n".join(sorted(unexpected))
    )
    stale = set(GLOBAL_ROW_VIEWS) - bypasses
    assert not stale, "Allowlist кӯҳна шуд, ин синфҳо дигар bypass намекунанд: " + str(stale)


@pytest.mark.parametrize("dotted", sorted(GLOBAL_ROW_VIEWS))
def test_allowlisted_views_scope_and_refuse_a_missing_company(dotted):
    """Роҳи алтернативӣ бояд ҳам доира гузорад, ҳам ``company is None``-ро рад кунад."""
    cls = _tenant_view_classes()[dotted]
    source = _own_get_queryset_source(cls)

    assert source is not None
    # Шарт ҲАТМАН ба ширкати дархост бастагӣ дорад.
    assert "company=company" in source.replace(" ", ""), dotted
    # Ва набудани ширкат ХАТО мепартояд, на ``company_id IS NULL``.
    assert "raise err.CompanyRequired()" in source, dotted


# --- изолятсия дар сатҳи HTTP -------------------------------------------------
def _grant(company, user, codes):
    from apps.memberships.models import Membership

    membership, _ = Membership.objects.get_or_create(
        company=company, user=user, defaults={"status": Membership.Status.ACTIVE}
    )
    _SEQ["n"] += 1
    role = Role.objects.create(
        company=company, code=f"scope-{_SEQ['n']}", name="Scope", is_custom=True
    )
    permissions = list(Permission.objects.filter(code__in=codes))
    assert len(permissions) == len(codes), f"кодҳои иҷозат ёфт нашуданд: {codes}"
    RolePermission.objects.bulk_create(
        [RolePermission(role=role, permission=p) for p in permissions]
    )
    MembershipRole.objects.create(membership=membership, role=role)
    assert all(authz.has_permission(membership, code) for code in codes)
    return membership


@pytest.fixture
def two_tenants(make_company):
    alpha, alpha_owner, _ = make_company(name="Alpha scope", slug="alpha-scope")
    beta, beta_owner, _ = make_company(name="Beta scope", slug="beta-scope")
    return (alpha, alpha_owner), (beta, beta_owner)


def test_unit_types_never_leak_across_tenants(two_tenants, auth_client):
    (alpha, alpha_owner), (beta, _beta_owner) = two_tenants
    _grant(alpha, alpha_owner, ["unit.view"])
    mine = UnitType.objects.create(company=alpha, code="SCOPE_A", name="Аз они ман")
    theirs = UnitType.objects.create(company=beta, code="SCOPE_B", name="Аз они онҳо")
    shared = UnitType.objects.create(company=None, code="SCOPE_G", name="Ҷаҳонӣ")
    client = auth_client(alpha_owner, alpha)

    listing = client.get("/api/v1/unit-types/?page_size=100")
    cross = client.get(f"/api/v1/unit-types/{theirs.pk}/")

    assert listing.status_code == 200, listing.data
    ids = {row["id"] for row in listing.data["results"]}
    assert ids == {str(mine.pk), str(shared.pk)}
    # Сатри tenant-и дигар УМУМАН намоён нест — 404, на 403.
    assert cross.status_code == 404, cross.data


def test_unit_feature_definitions_never_leak_across_tenants(two_tenants, auth_client):
    (alpha, alpha_owner), (beta, _beta_owner) = two_tenants
    _grant(alpha, alpha_owner, ["unit_feature.view"])
    mine = UnitFeatureDefinition.objects.create(company=alpha, code="scope_a", name="Ман")
    theirs = UnitFeatureDefinition.objects.create(company=beta, code="scope_b", name="Онҳо")
    shared = UnitFeatureDefinition.objects.create(company=None, code="scope_g", name="Ҷаҳонӣ")
    client = auth_client(alpha_owner, alpha)

    listing = client.get("/api/v1/unit-features/?page_size=100")
    cross = client.get(f"/api/v1/unit-features/{theirs.pk}/")

    assert listing.status_code == 200, listing.data
    ids = {row["id"] for row in listing.data["results"]}
    assert ids == {str(mine.pk), str(shared.pk)}
    assert cross.status_code == 404, cross.data
