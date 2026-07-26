"""Phase 2J — seed_property_inventory management command."""

from __future__ import annotations

import pytest
from django.core.management import call_command

from apps.projects.models import Project
from apps.properties.models import Building, Unit

pytestmark = [pytest.mark.django_db]


def _seed(slug):
    call_command(
        "seed_property_inventory",
        "--demo",
        "--company-slug",
        slug,
        "--buildings",
        "2",
        "--floors",
        "3",
        "--units-per-floor",
        "2",
    )


def test_seed_creates_demo_inventory(make_company):
    company, _owner, _ = make_company("Demo", slug="demo")
    _seed("demo")
    assert Project.objects.for_company(company).filter(code="PRJ-DEMO").exists()
    assert Building.objects.for_company(company).count() == 2
    assert Unit.objects.for_company(company).count() == 2 * 3 * 2  # buildings*floors*per-floor
    # Realistic status spread for the chessboard/stats.
    statuses = set(Unit.objects.for_company(company).values_list("status", flat=True))
    assert {"available", "sold"} <= statuses


def test_seed_is_idempotent(make_company):
    company, _owner, _ = make_company("Demo", slug="demo")
    _seed("demo")
    _seed("demo")  # second run must not duplicate
    assert Unit.objects.for_company(company).count() == 12
    assert Project.objects.for_company(company).filter(code="PRJ-DEMO").count() == 1


def test_seed_missing_company_is_graceful(capsys):
    call_command("seed_property_inventory", "--demo", "--company-slug", "nope")
    # No company -> command reports and exits without creating anything.
    assert not Project.objects.filter(code="PRJ-DEMO").exists()
