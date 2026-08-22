"""Доираи ЛОИҲА дар модули сохтмон — қабати дуюм пас аз ҷудокунии tenant.

*** КАМБУДИИ ВОҚЕИИ ЗИНДА, КИ ИН ФАЙЛ МЕБАНДАД ***

То ин тағйир ҳамаи viewset-ҳои сохтмон танҳо ``TenantScopedViewSetMixin``
доштанд, яъне ЯГОНА савол «кадом ширкат?» буд. Дар стеки QA муҳандисе, ки БЕ
ягон таъинот аст, дар ``/construction/tasks/`` ҲАМОН рақамеро мегирифт, ки
соҳиб; ``/construction/inspections/``, ``/construction/daily-reports/`` ва
``/construction/analytics/summary/`` низ. Ҷадвали ҷамъбандӣ:

    endpoint                  соҳиб   бе таъинот   таъиншуда (пеш аз ислоҳ)
    tasks                       2         2              2
    inspections                 2         2              2
    analytics/summary tasks     2         2              2

Ҳар тести ин файл маҳз як банди сиёсатро мебандад:

УМУМИШИРКАТӢ  → ``owner`` ва нақшҳои дорои ``project.view_all`` → ҳама лоиҳа;
ДОИРАИ ЛОИҲА  → нақшҳои маҳдуд → ТАНҲО лоиҳаҳои ``ConstructionRoleAssignment``;
БЕ ТАЪИНОТ    → рӯйхати ХОЛӢ (на тамоми ширкат!);
БЕРУН АЗ ДОИРА→ **404**, на 403 — ҳамон қарордоди ҷудокунии tenant.

*** ЧАРО ANALYTICS АЛОҲИДА САНҶИДА МЕШАВАД ***

Рӯйхат ва ҷамъбандӣ ду роҳи ГУНОГУНи расидан ба ҳамон маълумотанд. Бастани
``get_queryset`` ба ҷамъбандӣ ҳеҷ таъсире надорад: ``services_analytics``
пурсишҳои худро месозад. Аз ин рӯ тестҳои бахши 4 маҳз рақами ҷамъро
месанҷанд — вагарна экрани dashboard ҳамон leak-ро нигоҳ медошт.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.construction.models import (
    ConstructionLocation,
    ConstructionRoleAssignment,
    WorkBreakdownNode,
)
from apps.construction.models_daily import DailySiteReport
from apps.construction.models_defect import ConstructionDefect
from apps.construction.models_document import ConstructionDocument
from apps.construction.models_inspection import Inspection, QualityCertificate
from apps.construction.models_progress import ProgressMeasurement, ProgressUpdate
from apps.construction.models_schedule import WorkingCalendar
from apps.construction.models_task import ConstructionTask
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import assign_role, authz, create_default_scope
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db, pytest.mark.security]

TASKS_URL = "/api/v1/construction/tasks/"
WBS_URL = "/api/v1/construction/wbs/"
LOCATIONS_URL = "/api/v1/construction/locations/"
DAILY_URL = "/api/v1/construction/daily-reports/"
INSPECTIONS_URL = "/api/v1/construction/inspections/"
CERTIFICATES_URL = "/api/v1/construction/certificates/"
DEFECTS_URL = "/api/v1/construction/defects/"
DOCUMENTS_URL = "/api/v1/construction/documents/"
PROGRESS_URL = "/api/v1/construction/progress-updates/"
MEASUREMENTS_URL = "/api/v1/construction/measurements/"
CALENDARS_URL = "/api/v1/construction/calendars/"
SUMMARY_URL = "/api/v1/construction/analytics/summary/"
TASK_ANALYTICS_URL = "/api/v1/construction/analytics/tasks/"
TIMELINE_URL = "/api/v1/construction/timeline/"

TODAY = dt.date(2026, 5, 1)

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"{_SEQ['n']:05d}"


# --- ёридиҳандаҳо -------------------------------------------------------------
def _member(company, user, role):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _assign(company, user, project, role="engineer"):
    """Таъиноти лоиҳа — манбаи ЯГОНАИ ҳақиқати доира."""
    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _project(company, name) -> Project:
    return Project.objects.create(
        company=company, name=name, code=f"CS{_tag()}", status=Project.Status.ACTIVE
    )


def _fill(company, project, *, author) -> None:
    """Ҳар субъекти доменро ЯК сатр — то ҳар рӯйхат воқеан сатр дошта бошад."""
    node = WorkBreakdownNode.objects.create(
        company=company, project=project, code=f"W{_tag()}", name="Таҳкурсӣ"
    )
    location = ConstructionLocation.objects.create(
        company=company, project=project, kind=ConstructionLocation.Kind.PROJECT, label="Блоки А"
    )
    ConstructionTask.objects.create(company=company, project=project, title="Бетонрезӣ")
    DailySiteReport.objects.create(
        company=company, project=project, report_date=TODAY, shift="day", author=author
    )
    Inspection.objects.create(
        company=company,
        project=project,
        title="Санҷиши сохторӣ",
        inspection_type="structural",
    )
    QualityCertificate.objects.create(
        company=company,
        project=project,
        number=f"CERT-{_tag()}",
        certificate_type="lab_test",
        issuer="Лабораторияи марказӣ",
        issue_date=TODAY,
    )
    ConstructionDefect.objects.create(
        company=company,
        project=project,
        location=location,
        title="Кафиши бетон",
        short_code=f"D{_tag()}",
    )
    ConstructionDocument.objects.create(
        company=company, project=project, document_number=f"DOC{_tag()}", title="Нақшаи корӣ"
    )
    ProgressUpdate.objects.create(
        company=company,
        project=project,
        wbs_node=node,
        reported_at=timezone.now(),
        reported_by=author,
    )
    ProgressMeasurement.objects.create(
        company=company,
        project=project,
        wbs_node=node,
        measured_at=timezone.now(),
        measured_by=author,
        unit="m3",
        planned_quantity=Decimal("100.000"),
        completed_quantity=Decimal("10.000"),
        increment=Decimal("10.000"),
        cumulative=Decimal("10.000"),
    )
    WorkingCalendar.objects.create(
        company=company, project=project, code=f"CAL{_tag()}", name="Тақвими лоиҳа"
    )


@pytest.fixture
def scene(make_company, make_user, auth_client):
    """Ду лоиҳаи пур + як тақвими УМУМИШИРКАТӢ (бе лоиҳа).

    ``engineer`` МАҲЗ ба лоиҳаи A таъин шудааст; ``stranger`` (ҳамон нақш) ба
    ҳеҷ лоиҳа; ``director`` умумиширкатист (``project.view_all``).
    """
    company, owner, _ = make_company("Сохтмон ҶДММ", slug=f"cscope-{_tag()}")
    project_a = _project(company, "Лоиҳаи A")
    project_b = _project(company, "Лоиҳаи B")
    _fill(company, project_a, author=owner)
    _fill(company, project_b, author=owner)
    # Тақвими БЕ лоиҳа — сатри умумиширкатӣ; вай набояд аз доира берун монад.
    WorkingCalendar.objects.create(
        company=company, code=f"CAL{_tag()}", name="Тақвими ширкат", is_default=True
    )

    engineer, stranger, director = make_user(), make_user(), make_user()
    _member(company, engineer, "engineer")
    _member(company, stranger, "engineer")
    _member(company, director, "director")
    _assign(company, engineer, project_a)

    return {
        "company": company,
        "owner": owner,
        "a": project_a,
        "b": project_b,
        "owner_client": auth_client(owner, company),
        "scoped_client": auth_client(engineer, company),
        "stranger_client": auth_client(stranger, company),
        "wide_client": auth_client(director, company),
        "engineer": engineer,
        "stranger": stranger,
    }


def _count(response) -> int:
    body = response.json()
    return body["count"] if "count" in body else len(body["results"])


# =============================================================================
# 1. Қабати authz — ``None`` ва ``()`` ду чизи ГУНОГУНАНД
# =============================================================================
def test_owner_has_no_project_restriction(scene):
    membership = Membership.objects.get(company=scene["company"], user=scene["owner"])
    assert authz.project_scope_ids(membership) is None


def test_assigned_engineer_is_narrowed_to_exactly_the_assignment(scene):
    membership = Membership.objects.get(company=scene["company"], user=scene["engineer"])
    assert authz.project_scope_ids(membership) == (scene["a"].pk,)


def test_user_without_assignment_gets_the_empty_tuple_not_none(scene):
    """``()`` ≠ ``None``: маҳз ин фарқ тамоми ширкатро баста нигоҳ медорад."""
    membership = Membership.objects.get(company=scene["company"], user=scene["stranger"])
    scope = authz.project_scope_ids(membership)
    assert scope == ()
    assert scope is not None


def test_company_wide_access_follows_the_permission_not_the_role_name(scene, make_user):
    """Нақши ФАРМОИШӢ бо номи бемаъно, вале бо коди дуруст → тамоми ширкат.

    Муҳофизи қоидаи «ҳеҷ гоҳ аз рӯи сатри ном қарор нагир»: агар касе рӯзе
    ``if role.code == "engineer"`` нависад, ин тест сурх мешавад.
    """
    company = scene["company"]
    membership = Membership.objects.create(
        company=company, user=make_user(), status=Membership.Status.ACTIVE
    )
    role = Role.objects.create(company=company, code=f"zzz{_tag()}", name="Нақши тасодуфӣ")
    for code in ("construction.view", authz.PROJECT_VIEW_ALL):
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")

    assert authz.project_scope_ids(membership) is None


# =============================================================================
# 2. Рӯйхатҳо — ҳамон endpoint, се ҷавоби гуногун
# =============================================================================
SCOPED_REGISTRIES = [
    TASKS_URL,
    WBS_URL,
    LOCATIONS_URL,
    DAILY_URL,
    INSPECTIONS_URL,
    CERTIFICATES_URL,
    DEFECTS_URL,
    DOCUMENTS_URL,
    PROGRESS_URL,
    MEASUREMENTS_URL,
]


@pytest.mark.parametrize("url", SCOPED_REGISTRIES)
def test_every_project_scoped_registry_follows_the_same_rule(scene, url):
    assert _count(scene["owner_client"].get(url)) == 2
    assert _count(scene["scoped_client"].get(url)) == 1
    # *** МАРКАЗИИ ФАЙЛ *** — ``if not ids:``-и бепарво ин ҷо мемирад.
    assert _count(scene["stranger_client"].get(url)) == 0
    assert _count(scene["wide_client"].get(url)) == 2


def test_scoped_user_sees_only_rows_of_the_assigned_project(scene):
    response = scene["scoped_client"].get(TASKS_URL)
    assert response.status_code == 200, response.data
    assert [row["project"] for row in response.json()["results"]] == [str(scene["a"].pk)]


def test_nullable_project_row_stays_visible_to_a_scoped_user(scene):
    """``WorkingCalendar.project`` ихтиёрист — тақвими ШИРКАТ ба ҳама мерасад.

    Бе ``project_scope_nullable`` мудири лоиҳа тақвими асосии ширкатро гум
    мекард ва ҷадвали ӯ рӯзҳои иди миллиро корӣ мешумурд.
    """
    assert _count(scene["owner_client"].get(CALENDARS_URL)) == 3
    # Тақвими лоиҳаи A + тақвими умумиширкатӣ.
    assert _count(scene["scoped_client"].get(CALENDARS_URL)) == 2
    # Бе ягон таъинот — танҳо сатри умумиширкатӣ.
    assert _count(scene["stranger_client"].get(CALENDARS_URL)) == 1


# =============================================================================
# 3. Объекти берун аз доира → 404, на 403
# =============================================================================
def test_defect_short_code_lookup_respects_the_project_scope(scene):
    """``by-code`` роҳи ПАҲЛӮИИ доира буд — рамзи чопӣ, вале ҳамон маълумот.

    Такрори зинда пеш аз ислоҳ::

        GET /construction/defects/by-code/D-…/   (муҳандиси маҳдуд) -> 200
                                                 {"project": "<лоиҳаи бегона>"}
        GET /construction/defects/<ҳамон id>/    (ҳамон муҳандис)   -> 404
        GET /construction/defects/               (ҳамон муҳандис)   -> count 1

    Сабаб: ``by_code`` ягона action-и оила буд, ки ба ҷои
    ``self.get_queryset()`` ``ConstructionDefect.objects.for_company(...)``-и
    худро месохт, яъне ``ProjectScopedViewSetMixin`` аз он намегузашт.
    """
    company = scene["company"]
    own = ConstructionDefect.objects.get(company=company, project=scene["a"])
    foreign = ConstructionDefect.objects.get(company=company, project=scene["b"])

    scoped = scene["scoped_client"]
    assert scoped.get(f"{DEFECTS_URL}by-code/{own.short_code}/").status_code == 200
    # *** МАРКАЗИИ ТЕСТ *** — ҳамон 404-и ``retrieve``, на 200.
    assert scoped.get(f"{DEFECTS_URL}by-code/{foreign.short_code}/").status_code == 404
    assert scoped.get(f"{DEFECTS_URL}{foreign.pk}/").status_code == 404

    # ``stranger`` (бе ягон таъинот) ин ҷо ҚАСДАН санҷида намешавад: сиёсати
    # «бе таъинот чӣ мебинад» ба ``authz.project_scope_ids`` тааллуқ дорад ва
    # дар бахши 1-и ҳамин файл санҷида мешавад. ``by-code`` бояд ҳамон чизеро
    # диҳад, ки ``retrieve`` медиҳад — ва маҳз ҳамин дар боло санҷида шуд.

    # Умумиширкатӣ ва соҳиб — ҳарду рамз кушода.
    for client in (scene["owner_client"], scene["wide_client"]):
        assert client.get(f"{DEFECTS_URL}by-code/{foreign.short_code}/").status_code == 200


def test_out_of_scope_short_code_is_indistinguishable_from_a_missing_one(scene):
    """Рамзи ВОҶУДДОШТАИ берун аз доира ва рамзи ТАМОМАН НАБУДА бояд ҷавоби
    ЯКХЕЛА диҳанд — вагарна ``by-code`` оракули мавҷудияти нуқс мемонад."""
    foreign = ConstructionDefect.objects.get(company=scene["company"], project=scene["b"])
    scoped = scene["scoped_client"]

    out_of_scope = scoped.get(f"{DEFECTS_URL}by-code/{foreign.short_code}/")
    never_existed = scoped.get(f"{DEFECTS_URL}by-code/D-ZZZZZZZZ/")

    assert out_of_scope.status_code == never_existed.status_code == 404
    assert out_of_scope.json()["error"]["code"] == never_existed.json()["error"]["code"]


def test_out_of_scope_object_is_404_not_403(scene):
    foreign = ConstructionTask.objects.get(company=scene["company"], project=scene["b"])
    assert scene["scoped_client"].get(f"{TASKS_URL}{foreign.pk}/").status_code == 404
    own = ConstructionTask.objects.get(company=scene["company"], project=scene["a"])
    assert scene["scoped_client"].get(f"{TASKS_URL}{own.pk}/").status_code == 200


def test_project_progress_endpoint_is_404_outside_scope(scene):
    """``queryset`` худи ``Project`` аст → роҳи доира ``id``."""
    url_b = reverse("construction-project-progress", kwargs={"project_id": str(scene["b"].pk)})
    url_a = reverse("construction-project-progress", kwargs={"project_id": str(scene["a"].pk)})
    assert scene["scoped_client"].get(url_b).status_code == 404
    assert scene["scoped_client"].get(url_a).status_code == 200
    assert scene["owner_client"].get(url_b).status_code == 200


def test_project_wbs_tree_is_404_outside_scope(scene):
    """Лоиҳа аз URL меояд — ``_company_project`` дарвозаи ягона аст."""
    url_b = reverse("construction-project-wbs", kwargs={"project_id": str(scene["b"].pk)})
    url_a = reverse("construction-project-wbs", kwargs={"project_id": str(scene["a"].pk)})
    assert scene["scoped_client"].get(url_b).status_code == 404
    assert scene["scoped_client"].get(url_a).status_code == 200


def test_schedule_routes_are_404_outside_scope(scene):
    """~20 амалиёти 5.2 аз ЯК ``ProjectScopedMixin.get_project`` мегузаранд."""
    url_b = reverse("construction-milestone-list", kwargs={"project_id": str(scene["b"].pk)})
    url_a = reverse("construction-milestone-list", kwargs={"project_id": str(scene["a"].pk)})
    assert scene["scoped_client"].get(url_b).status_code == 404
    assert scene["scoped_client"].get(url_a).status_code == 200
    assert scene["owner_client"].get(url_b).status_code == 200


# =============================================================================
# 4. АВВАЛ ФИЛТР, БАЪД ҶАМЪБАНДӢ
# =============================================================================
def test_analytics_summary_is_aggregated_after_the_scope_filter(scene):
    """Рақами ҷамъ низ доира мегирад — на танҳо рӯйхат."""
    owner_total = scene["owner_client"].get(SUMMARY_URL).json()["tasks"]["total"]
    scoped_total = scene["scoped_client"].get(SUMMARY_URL).json()["tasks"]["total"]
    stranger_total = scene["stranger_client"].get(SUMMARY_URL).json()["tasks"]["total"]
    assert owner_total == 2
    assert scoped_total == 1
    assert stranger_total == 0


def test_summary_cache_key_separates_scopes(scene):
    """Кэш набояд ҷавоби СОҲИБро ба муҳандиси маҳдуд диҳад.

    Соҳиб аввал зада мешавад (кэш пур мешавад), баъд муҳандис — агар доира
    дар калид набошад, ҷавоби дуюм ҳамон 2-и соҳибро бармегардонд.
    """
    assert scene["owner_client"].get(SUMMARY_URL).json()["tasks"]["total"] == 2
    assert scene["scoped_client"].get(SUMMARY_URL).json()["tasks"]["total"] == 1
    assert scene["stranger_client"].get(SUMMARY_URL).json()["tasks"]["total"] == 0


def test_task_analytics_is_scoped(scene):
    assert scene["owner_client"].get(TASK_ANALYTICS_URL).json()["total"] == 2
    assert scene["scoped_client"].get(TASK_ANALYTICS_URL).json()["total"] == 1
    assert scene["stranger_client"].get(TASK_ANALYTICS_URL).json()["total"] == 0


def test_analytics_project_filter_outside_scope_is_404(scene):
    """``?project=<лоиҳаи бегона>`` набояд рақами ҳамон лоиҳаро диҳад."""
    response = scene["scoped_client"].get(SUMMARY_URL, {"project": str(scene["b"].pk)})
    assert response.status_code == 404, response.data
    own = scene["scoped_client"].get(SUMMARY_URL, {"project": str(scene["a"].pk)})
    assert own.status_code == 200, own.data
    # Соҳиб ҳамон филтрро бе маҳдудият мегирад — 404 аз ДОИРА меояд, на аз
    # мавҷуд набудани лоиҳа.
    wide = scene["owner_client"].get(SUMMARY_URL, {"project": str(scene["b"].pk)})
    assert wide.status_code == 200, wide.data


def test_timeline_is_scoped(scene):
    """Timeline ҷадвали ЯГОНАИ таърих аст — вай низ аз ``_project_filter``."""
    owner_rows = _count(scene["owner_client"].get(TIMELINE_URL))
    scoped_rows = _count(scene["scoped_client"].get(TIMELINE_URL))
    stranger_rows = _count(scene["stranger_client"].get(TIMELINE_URL))
    assert owner_rows >= scoped_rows >= stranger_rows
    assert stranger_rows == 0
