"""Гейти routing-и домени ҷадвал — endpoint-ҳо ВОҚЕАН даъват мешаванд.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***

`tests/test_openapi_schema.py` танҳо месанҷад, ки ҳар амалиёт serializer дорад,
ва `tests/test_construction_routing.py` танҳо месанҷад, ки action-и васлшуда дар
синф ВУҶУД дорад. Ҳеҷ кадоме endpoint-ро ДАЪВАТ намекунад. Бинобар ин ҳарду
гейт сабз буданд, дар ҳоле ки роҳҳои ҲАМВОРИ router
(`construction/{schedules,milestones,dependencies,schedule-entries,baselines}/`)
дар production HTTP 500 медоданд: `ProjectScopedMixin.get_project()`
`self.kwargs["project_id"]`-ро мехонад, вале дар роҳи ҳамвор ин kwarg умуман
вуҷуд надорад → `KeyError: 'project_id'`. Шикастагӣ аз commit-и аввали Phase 5
(`b537a22`) зинда буд ва ~20 амалиёти нашршудаи OpenAPI-ро фаро мегирифт.

Ин файл ҳамон синфи камбудиро мебандад: ҳар роҳ бо клиенти воқеӣ зада мешавад
ва коди статуси ВОҚЕӢ санҷида мешавад. Роҳи ҳамвор бояд 404 (роҳ вуҷуд надорад)
диҳад — на 500. Роҳи nested-и мувозӣ бояд 200 диҳад ва сатри ширкати бегона
бояд 404 гирад.
"""

from __future__ import annotations

from datetime import date

import pytest
from django.urls import reverse

from apps.construction.models import WorkBreakdownNode
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db, pytest.mark.api]

# Санаҳо дар ГУЗАШТА: қоидаи «санаи воқеӣ дар оянда набошад» набояд ба ин гейт
# халал расонад — ин ҷо routing санҷида мешавад, на мантиқи тақвим.
MON = date(2026, 3, 2)
FRI = date(2026, 3, 6)
NEXT_MON = date(2026, 3, 9)
NEXT_WED = date(2026, 3, 11)

#: Ҳамон панҷ сегменте, ки `DefaultRouter` ҳамвор сабт мекард ва 500 медод.
FLAT_SEGMENTS = ["schedules", "schedule-entries", "milestones", "dependencies", "baselines"]


# =============================================================================
# Ёрирасонҳо
# =============================================================================
def _flat_list_url(segment: str) -> str:
    return f"/api/v1/construction/{segment}/"


def _flat_detail_url(segment: str, row_id) -> str:
    return f"/api/v1/construction/{segment}/{row_id}/"


def _sched_url(project_id) -> str:
    return reverse("construction-schedule-detail", kwargs={"project_id": project_id})


def _entries_url(project_id) -> str:
    return reverse("construction-schedule-entry-list", kwargs={"project_id": project_id})


def _entry_url(project_id, row_id) -> str:
    return reverse(
        "construction-schedule-entry-detail", kwargs={"project_id": project_id, "pk": row_id}
    )


def _milestones_url(project_id) -> str:
    return reverse("construction-milestone-list", kwargs={"project_id": project_id})


def _milestone_url(project_id, row_id) -> str:
    return reverse("construction-milestone-detail", kwargs={"project_id": project_id, "pk": row_id})


def _deps_url(project_id) -> str:
    return reverse("construction-dependency-list", kwargs={"project_id": project_id})


def _dep_url(project_id, row_id) -> str:
    return reverse(
        "construction-dependency-detail", kwargs={"project_id": project_id, "pk": row_id}
    )


def _baselines_url(project_id) -> str:
    return reverse("construction-baseline-list", kwargs={"project_id": project_id})


def _baseline_url(project_id, row_id) -> str:
    return reverse("construction-baseline-detail", kwargs={"project_id": project_id, "pk": row_id})


def _version(client, project_id) -> int:
    """Версияи ҷории графи ҷадвал — mutation-ҳо `expected_version` мехоҳанд."""
    return client.get(_sched_url(project_id)).json()["row_version"]


def _build_world(make_company, auth_client, name: str, slug: str) -> dict:
    """Ширкат + лоиҳа + ҷадвал + ҳар як сатри ҳар панҷ манбаъ.

    Ҳар сатр тавассути API-и ВОҚЕӢ сохта мешавад, на бо `Model.objects.create`:
    вагарна тест метавонист сатреро санҷад, ки роҳи воқеӣ ҳеҷ гоҳ намесозад.
    """
    company, owner, _membership = make_company(name, slug=slug)
    project = Project.objects.create(company=company, name=f"Лоиҳаи {name}", code=slug.upper()[:8])
    client = auth_client(owner, company)

    created = client.post(_sched_url(project.id), {"name": f"Ҷадвали {name}"}, format="json")
    assert created.status_code == 201, created.json()

    nodes = {
        code: WorkBreakdownNode.objects.create(
            company=company, project=project, code=code, name=f"Кор {code}"
        )
        for code in ("A-010", "B-020")
    }

    entry = client.post(
        _entries_url(project.id),
        {
            "node": str(nodes["A-010"].id),
            "planned_start": MON.isoformat(),
            "planned_end": FRI.isoformat(),
        },
        format="json",
    )
    assert entry.status_code == 201, entry.json()
    second = client.post(
        _entries_url(project.id),
        {
            "node": str(nodes["B-020"].id),
            "planned_start": NEXT_MON.isoformat(),
            "planned_end": NEXT_WED.isoformat(),
        },
        format="json",
    )
    assert second.status_code == 201, second.json()

    milestone = client.post(
        _milestones_url(project.id),
        {"name": f"Marraи {name}", "planned_date": FRI.isoformat()},
        format="json",
    )
    assert milestone.status_code == 201, milestone.json()

    dependency = client.post(
        _deps_url(project.id),
        {
            "predecessor": str(nodes["A-010"].id),
            "successor": str(nodes["B-020"].id),
            "expected_version": _version(client, project.id),
        },
        format="json",
    )
    assert dependency.status_code == 201, dependency.json()

    baseline = client.post(
        _baselines_url(project.id),
        {"reason": "Нақшаи тасдиқшуда", "expected_version": _version(client, project.id)},
        format="json",
    )
    assert baseline.status_code == 201, baseline.json()

    return {
        "company": company,
        "owner": owner,
        "project": project,
        "client": client,
        "rows": {
            "schedules": created.json()["id"],
            "schedule-entries": entry.json()["id"],
            "milestones": milestone.json()["id"],
            "dependencies": dependency.json()["id"],
            "baselines": baseline.json()["id"],
        },
    }


@pytest.fixture
def alpha(make_company, auth_client) -> dict:
    return _build_world(make_company, auth_client, "Алфа", "alfa-sohtmon")


@pytest.fixture
def beta(make_company, auth_client) -> dict:
    """Ширкати ДУЮМ — барои санҷиши ҷудокунии tenant."""
    return _build_world(make_company, auth_client, "Бета", "beta-sohtmon")


# =============================================================================
# 1. Роҳҳои ҲАМВОР — сабаби воқеии HTTP 500
# =============================================================================
@pytest.mark.parametrize("segment", FLAT_SEGMENTS)
def test_flat_list_route_is_gone_and_never_raises(alpha, segment):
    """Рӯйхати ҳамвор набояд мавҷуд бошад — ва ҳеҷ гоҳ 500 надиҳад.

    Пеш аз ислоҳ ин даъват `KeyError: 'project_id'` мепартофт, зеро роҳи ҳамвор
    `project_id`-ро надорад, вале `ProjectScopedMixin` онро талаб мекунад.
    """
    response = alpha["client"].get(_flat_list_url(segment))
    assert response.status_code == 404, (
        f"роҳи ҳамвори {segment} бояд вуҷуд надошта бошад, гирифтем " f"{response.status_code}"
    )


@pytest.mark.parametrize("segment", FLAT_SEGMENTS)
def test_flat_detail_route_is_gone_and_never_raises(alpha, segment):
    """Ҳамон санҷиш барои detail бо UUID-и ВОҚЕИИ мавҷуда.

    UUID-и воқеӣ муҳим аст: бо UUID-и тасодуфӣ 404-и «сатр ёфт нашуд» ҳам ҳамон
    рақамро медод ва тест шикастагиро намедид.
    """
    row_id = alpha["rows"][segment]
    response = alpha["client"].get(_flat_detail_url(segment, row_id))
    assert response.status_code == 404, (
        f"роҳи ҳамвори {segment}/{{id}} бояд вуҷуд надошта бошад, гирифтем "
        f"{response.status_code}"
    )


# =============================================================================
# 2. Роҳҳои nested — ҳамон панҷ манбаъ, вале КОРКУНАНДА
# =============================================================================
def test_nested_schedule_detail_returns_200(alpha):
    """`schedules` ягона манбаест, ки рӯйхат надорад: ҷадвал ба лоиҳа singleton аст."""
    response = alpha["client"].get(_sched_url(alpha["project"].id))
    assert response.status_code == 200, response.json()
    assert response.json()["id"] == alpha["rows"]["schedules"]


@pytest.mark.parametrize(
    ("segment", "list_url", "detail_url"),
    [
        ("schedule-entries", _entries_url, _entry_url),
        ("milestones", _milestones_url, _milestone_url),
        ("dependencies", _deps_url, _dep_url),
        ("baselines", _baselines_url, _baseline_url),
    ],
)
def test_nested_list_and_detail_return_200(alpha, segment, list_url, detail_url):
    project_id = alpha["project"].id
    row_id = alpha["rows"][segment]

    listed = alpha["client"].get(list_url(project_id))
    assert listed.status_code == 200, listed.json()
    assert row_id in [row["id"] for row in listed.json()["results"]]

    detail = alpha["client"].get(detail_url(project_id, row_id))
    assert detail.status_code == 200, detail.json()
    assert detail.json()["id"] == row_id


# =============================================================================
# 3. Ҷудокунии tenant — роҳи nested набояд сатри ширкати бегонаро диҳад
# =============================================================================
def test_foreign_project_schedule_is_not_reachable(alpha, beta):
    """Лоиҳаи ширкати дигар 404 медиҳад, на 403 — 403 мавҷудияти онро тасдиқ мекард."""
    response = beta["client"].get(_sched_url(alpha["project"].id))
    assert response.status_code == 404


@pytest.mark.parametrize(
    ("segment", "list_url", "detail_url"),
    [
        ("schedule-entries", _entries_url, _entry_url),
        ("milestones", _milestones_url, _milestone_url),
        ("dependencies", _deps_url, _dep_url),
        ("baselines", _baselines_url, _baseline_url),
    ],
)
def test_foreign_rows_are_invisible(alpha, beta, segment, list_url, detail_url):
    foreign_project = alpha["project"].id
    foreign_row = alpha["rows"][segment]

    # (а) лоиҳаи бегона — худи scope рад мешавад
    assert beta["client"].get(list_url(foreign_project)).status_code == 404
    assert beta["client"].get(detail_url(foreign_project, foreign_row)).status_code == 404

    # (б) лоиҳаи ХУДӢ, вале сатри бегона — queryset набояд онро дарёбад
    own_project = beta["project"].id
    assert beta["client"].get(detail_url(own_project, foreign_row)).status_code == 404

    # (в) рӯйхати худӣ танҳо сатрҳои ХУДРО дорад
    own_rows = [row["id"] for row in beta["client"].get(list_url(own_project)).json()["results"]]
    assert foreign_row not in own_rows
    assert beta["rows"][segment] in own_rows
