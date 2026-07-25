"""Audit fixes — row locking, import double-confirm, history immutability."""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.uploadedfile import SimpleUploadedFile

from apps.common import exceptions as err
from apps.projects.models import Project
from apps.properties import services
from apps.properties.models import Building, ImportJob, Unit, UnitStatusHistory
from apps.properties.tasks import import_units_from_job

pytestmark = [pytest.mark.django_db]


def _unit(company, status=Unit.Status.AVAILABLE):
    project = Project.objects.create(company=company, name="P", code="P1")
    building = Building.objects.create(company=company, project=project, name="B", code="B1")
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number="1",
        status=status,
        base_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


def test_change_status_validates_against_db_state(make_company):
    """A stale in-memory instance cannot bypass the transition matrix.

    Simulates the lost-update race: caller holds `available`, but another
    request already moved the row to `sold` — the service must re-read the
    locked DB row and reject sold -> reserved.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company, status=Unit.Status.AVAILABLE)
    stale = Unit.objects.get(pk=unit.pk)  # separate in-memory copy

    unit, _ = services.change_unit_status(
        unit, to_status="booked", expected_version=unit.row_version, actor=owner
    )
    unit, _ = services.change_unit_status(
        unit, to_status="sold", expected_version=unit.row_version, actor=owner
    )

    # Version-и кӯҳна аввал ошкор мешавад — ин қабати аввали ҳимоя аст.
    with pytest.raises(err.StaleVersion):
        services.change_unit_status(
            stale, to_status="reserved", expected_version=stale.row_version, actor=owner
        )

    # Ва бо version-и дуруст ҳам гузариш рад мешавад, зеро матритса аз ҳолати
    # ВОҚЕИИ база (sold) ҳисоб мешавад, на аз нусхаи кӯҳнаи хотира.
    stale.refresh_from_db()
    with pytest.raises(err.InvalidStatusTransition):
        services.change_unit_status(
            stale, to_status="reserved", expected_version=stale.row_version, actor=owner
        )


def test_change_price_uses_db_state_for_snapshot(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    stale = Unit.objects.get(pk=unit.pk)
    unit, _ = services.change_unit_price(
        unit, expected_version=unit.row_version, base_price="200000.00", actor=owner
    )
    # Second change via a stale instance must snapshot the CURRENT db price.
    stale.refresh_from_db()
    _, history = services.change_unit_price(
        stale, expected_version=stale.row_version, base_price="300000.00", actor=owner
    )
    assert history.old_base_price == Decimal("200000.00")


def test_import_double_confirm_creates_no_duplicates(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    project = Project.objects.create(company=company, name="P", code="P1")
    building = Building.objects.create(company=company, project=project, name="B", code="B1")
    client = auth_client(owner, company)
    upload = SimpleUploadedFile("u.csv", b"number,base_price\n7,100000\n", content_type="text/csv")
    job_id = client.post(
        "/api/v1/unit-imports/",
        {"building": str(building.id), "file": upload},
        format="multipart",
    ).json()["id"]

    # First run creates; a re-run of the task (double-enqueue race) must claim
    # atomically, see the job is no longer VALIDATED, and create nothing.
    assert import_units_from_job(job_id, str(owner.id)) == 1
    assert import_units_from_job(job_id, str(owner.id)) == 0
    assert Unit.objects.for_company(company).filter(number="7").count() == 1
    assert ImportJob.objects.get(id=job_id).created_rows == 1


def test_history_rows_are_append_only(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    _, history = services.change_unit_status(
        unit, to_status="reserved", expected_version=unit.row_version, actor=owner
    )
    history.reason = "tampered"
    with pytest.raises(DjangoValidationError):
        history.save()
    with pytest.raises(DjangoValidationError):
        history.delete()
    # Row is untouched in the DB.
    assert UnitStatusHistory.objects.get(pk=history.pk).reason == ""
