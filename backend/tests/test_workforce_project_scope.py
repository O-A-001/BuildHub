"""Доираи ЛОИҲА дар модули workforce — ин ҷо доира МАХФИЯТ аст, на тартиб.

*** КАМБУДИИ ВОҚЕИИ ЗИНДА, КИ ИН ФАЙЛ МЕБАНДАД ***

То ин тағйир ҳамаи viewset-ҳои workforce танҳо ``TenantScopedViewSetMixin``
доштанд. Муҳандисе, ки БЕ ягон таъинот аст, дар ``/workforce/attendance-records/``
ҲАМОН рақамеро мегирифт, ки соҳиб — яъне вақти ОМАД/РАФТи коргарони ҳамаи
объектҳои ширкатро. ``/workforce/projects/<лоиҳаи бегона>/roster/`` рӯйхати
ПУРРАИ номҳои ҳайати он объектро **200** медод.

*** ҶУДОИИ АСОСӢ: ПАРВАНДАИ КАДРӢ ↔ КОРИ ЛОИҲА ***

Ин файл ду сиёсати ГУНОГУНро месанҷад ва маҳз ҳамин фарқ ҷони домен аст:

ДОИРА ДОРАД (кор дар объект)   таъинот, баст, ҲОЗИРӢ, ТАБЕЛ, даста,
                                инструктаж, СИЗ, қоидаи дохилшавӣ;
ДОИРА НАДОРАД (кадр/феҳрист)   профили корманд, суроға, шахси тамос, малака,
                                шаҳодатнома, ҳуҷҷат, рухсатӣ, изофакорӣ,
                                касб, навъи рухсатӣ, шаблони баст, пудратчӣ.

Сабаб: коргар КАДРи ШИРКАТ аст, на объект — имрӯз дар А, пагоҳ дар Б.
Маҳдуд кардани феҳристи кадрӣ шӯъбаи кадрҳоро аз ҳисоби худи кормандон маҳрум
мекард. PII-и парвандаи кадрӣ бо қабати ИҶОЗАТ ҳимоя мешавад
(``workforce.view_sensitive``/``manage_documents``), на бо доира — ва
``test_pii_of_the_hr_file_is_gated_by_permission_not_by_scope`` маҳз ҳаминро
мустаҳкам мекунад.

*** ЧАРО АКТЁРИ PII ДИГАР ``hr_manager`` НЕСТ ***

Ин файл як вақт ``hr_manager``-ро ҳамчун «шахси доирадор бо иҷозати пурраи
PII» истифода мебурд ва барои ин ӯро дар ``ConstructionRoleAssignment``
ҳамчун **УСТО** сабт мекард. Ин дурӯғи маълумот буд ва камбудии воқеиро
пинҳон мекард: дар стек чен шуд, ки мудири кадр дар
``/workforce/attendance-records/`` **0** сатр мебинад, дар ҳоле ки соҳиб 2-ро
мебинад — яъне ҳозирӣ ва табел, ки вуруди МАОШанд, барои шӯъбаи кадрҳо мурда
буданд. Ҳоло ``_HR_ROLE`` ``project.view_all`` дорад
(``test_hr_manager_sees_the_attendance_of_every_project``), ва инварианти
«иҷозат ≠ доира» бо актёри ВОҚЕАН ба лоиҳа басташуда нигоҳ дошта мешавад
(``test_full_pii_permission_does_not_widen_the_scope``).
"""

from __future__ import annotations

import datetime as dt

import pytest
from django.core.management import call_command
from django.urls import reverse

from apps.construction.models import ConstructionRoleAssignment
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, authz, create_default_scope
from apps.projects.models import Project
from apps.subscriptions.models import Plan, Subscription
from apps.workforce import services_worker
from apps.workforce.models_assignment import AssignmentStatus, TeamAssignment, WorkerAssignment
from apps.workforce.models_attendance import (
    AttendanceRecord,
    AttendanceStatus,
    ShiftTemplate,
    WorkShift,
)
from apps.workforce.models_org import WorkTeam
from apps.workforce.models_safety import PPERequirement, SafetyInduction, SiteAccessRule
from apps.workforce.models_time import Timesheet, TimesheetEntry
from apps.workforce.models_worker import WorkerProfile

pytestmark = [pytest.mark.django_db, pytest.mark.security]

WORKERS_URL = "/api/v1/workforce/workers/"
ASSIGNMENTS_URL = "/api/v1/workforce/worker-assignments/"
TEAM_ASSIGNMENTS_URL = "/api/v1/workforce/team-assignments/"
TEAMS_URL = "/api/v1/workforce/teams/"
SHIFTS_URL = "/api/v1/workforce/shifts/"
RECORDS_URL = "/api/v1/workforce/attendance-records/"
TIMESHEETS_URL = "/api/v1/workforce/timesheets/"
ENTRIES_URL = "/api/v1/workforce/timesheet-entries/"
INDUCTIONS_URL = "/api/v1/workforce/safety-inductions/"
PPE_URL = "/api/v1/workforce/ppe-requirements/"
ACCESS_RULES_URL = "/api/v1/workforce/site-access-rules/"
TODAY_URL = "/api/v1/workforce/attendance/today/"
PRESENCE_URL = "/api/v1/workforce/attendance/presence/"
EVALUATE_URL = "/api/v1/workforce/access/evaluate/"
SUMMARY_URL = "/api/v1/workforce/analytics/summary/"
ATTENDANCE_ANALYTICS_URL = "/api/v1/workforce/analytics/attendance/"
PROJECTS_ANALYTICS_URL = "/api/v1/workforce/analytics/projects/"
HOURS_ANALYTICS_URL = "/api/v1/workforce/analytics/hours/"
ATTENDANCE_REPORT_URL = "/api/v1/workforce/reports/attendance/"

DAY = dt.date(2026, 5, 4)  # душанбе


def _at(hour: int, day: dt.date | None = None):
    """Лаҳзаи муайян — то ҳисобҳои «дер монд» дар тест детерминистӣ бошанд."""
    from django.utils import timezone

    return timezone.make_aware(dt.datetime.combine(day or DAY, dt.time(hour, 0)))


PERIOD_START = dt.date(2026, 5, 1)
PERIOD_END = dt.date(2026, 5, 31)

_SEQ = {"n": 0}


def _tag(prefix: str = "X") -> str:
    _SEQ["n"] += 1
    return f"{prefix}{_SEQ['n']:05d}"


def _narrow_pii_role(company):
    """Нақши ФАРМОИШӢ: ҳамаи кодҳо ба ҷуз ``COMPANY_WIDE_PROJECT_CODES``.

    Актёре месозад, ки иҷозати ПУРРАИ PII-и workforce дорад
    (``view_sensitive``, ``export``, ``view_attendance``) ва бо ин ҳам доираи
    худро аз ``ConstructionRoleAssignment`` мегирад. Маҳз ҳамин ҷудоии ду
    қабатро исбот мекунад — бе он ки касеро дар ҷадвали масъулият дурӯғ сабт
    кунем.
    """
    import uuid

    from apps.permissions.constants import ALL_CODES
    from apps.permissions.models import Permission, Role, RolePermission
    from apps.permissions.services.authz import COMPANY_WIDE_PROJECT_CODES

    role = Role.objects.create(
        company=company,
        code=f"narrow-wf-{uuid.uuid4().hex[:8]}",
        name="Narrow workforce PII role",
        is_system=False,
        is_active=True,
    )
    wanted = [code for code in ALL_CODES if code not in set(COMPANY_WIDE_PROJECT_CODES)]
    RolePermission.objects.bulk_create(
        [
            RolePermission(role=role, permission=permission)
            for permission in Permission.objects.filter(code__in=wanted)
        ]
    )
    return role


def _member(company, user, role):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    if role is None:
        from apps.permissions.models import MembershipRole

        MembershipRole.objects.create(membership=membership, role=_narrow_pii_role(company))
    else:
        assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _assign_project(company, user, project, role="engineer"):
    """``ConstructionRoleAssignment`` — манбаи ЯГОНАИ ҳақиқати доира."""
    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _project(company, name) -> Project:
    return Project.objects.create(
        company=company, name=name, code=_tag("WP"), status=Project.Status.ACTIVE
    )


def _worker(company, last_name) -> WorkerProfile:
    return services_worker.create_worker(
        company, actor=None, first_name="Фаррух", last_name=last_name
    )


def _fill(company, project, *, worker, template) -> None:
    """Як сатри ҲАР субъекти лоиҳавӣ — то ҳар рӯйхат воқеан сатр дошта бошад."""
    WorkerAssignment.objects.create(
        company=company,
        worker=worker,
        project=project,
        start_date=DAY,
        status=AssignmentStatus.ACTIVE,
    )
    team = WorkTeam.objects.create(
        company=company, project=project, code=_tag("TM"), name="Бригадаи бетон"
    )
    TeamAssignment.objects.create(
        company=company, team=team, project=project, start_date=DAY, status=AssignmentStatus.ACTIVE
    )
    shift = WorkShift.objects.create(
        company=company,
        worker=worker,
        project=project,
        template=template,
        date=DAY,
        planned_start=_at(8),
        planned_end=_at(17),
    )
    AttendanceRecord.objects.create(
        company=company,
        worker=worker,
        project=project,
        shift=shift,
        date=DAY,
        status=AttendanceStatus.PRESENT,
    )
    timesheet = Timesheet.objects.create(
        company=company, worker=worker, period_start=PERIOD_START, period_end=PERIOD_END
    )
    TimesheetEntry.objects.create(
        company=company, timesheet=timesheet, project=project, date=DAY, regular_minutes=480
    )
    SafetyInduction.objects.create(
        company=company, worker=worker, project=project, completed_at=_at(9)
    )
    PPERequirement.objects.create(company=company, project=project, item="helmet")
    SiteAccessRule.objects.create(company=company, project=project)


@pytest.fixture
def scene(make_company, make_user, auth_client):
    """Ду лоиҳа, ҳар кадом бо КОРГАРИ ХУДАШ ва сабтҳои пурра.

    ``engineer`` МАҲЗ ба лоиҳаи A таъин шудааст; ``stranger`` (ҳамон нақш) ба
    ҳеҷ лоиҳа; ``director`` умумиширкатист (``project.view_all``).

    *** ЧАРО СЕ ҶУФТИ КОРБАР, НА ЯК ***

    Доира ва ИҶОЗАТ ду қабати ҷудоянд ва як нақш ҳар дуро санҷида наметавонад:

    ``engineer`` (``_WF_OPERATE``)   — кори ҳаррӯза, БЕ ``view_analytics``,
                                       БЕ ``export``, БЕ ``view_sensitive``;
    ``project_manager``              — ``view_analytics`` ДОРАД (dashboard);
    нақши фармоишии ``pii``        — ``export`` ва ``view_sensitive`` ДОРАД,
                                       вале ҳеҷ коди умумиширкатӣ НЕ.

    ``engineer``, ``project_manager`` ва ``pii`` ``project.view_all``
    НАДОРАНД, бинобар ин ҳар се доираи худро аз ``ConstructionRoleAssignment``
    мегиранд — ва маҳз ``pii`` сахттарин далели PII аст: вай иҷозати ПУРРАИ
    PII дорад ва бо ин ҳам ҳозирии лоиҳаи бегонаро НАМЕБИНАД.

    ``hr_manager`` ҷудо меистад: барои ӯ ҳозирӣ ҳисоби МАОШ аст, на кори
    объект, пас ӯ ``project.view_all`` дорад ва ҳамаи лоиҳаро мебинад.
    """
    company, owner, _ = make_company("Сохтмон ҶДММ", slug=f"wscope-{_tag()}")
    project_a = _project(company, "Лоиҳаи A")
    project_b = _project(company, "Лоиҳаи B")
    template = ShiftTemplate.objects.create(
        company=company,
        name=_tag("Смена"),
        start_time=dt.time(8, 0),
        end_time=dt.time(17, 0),
    )
    # Ду коргари ҶУДО — то тести PII воқеӣ бошад: коргари лоиҳаи B набояд
    # дар ҳеҷ рӯйхати лоиҳавии муҳандиси лоиҳаи A пайдо шавад.
    worker_a = _worker(company, "Раҳимов")
    worker_b = _worker(company, "Сафаров")
    _fill(company, project_a, worker=worker_a, template=template)
    _fill(company, project_b, worker=worker_b, template=template)
    # Дастаи РЕЗЕРВ (бе лоиҳа) — сатри умумиширкатӣ, набояд гум шавад.
    WorkTeam.objects.create(company=company, code=_tag("TM"), name="Резерв")

    engineer, stranger, director = make_user(), make_user(), make_user()
    _member(company, engineer, "engineer")
    _member(company, stranger, "engineer")
    _member(company, director, "director")
    _assign_project(company, engineer, project_a)

    # Дашборд: ``workforce.view_analytics`` дар ``_WF_OPERATE`` НЕСТ.
    pm, pm_stranger = make_user(), make_user()
    _member(company, pm, "project_manager")
    _member(company, pm_stranger, "project_manager")
    _assign_project(company, pm, project_a, role="project_manager")

    # Шӯъбаи кадрҳо: ҳозирӣ ва табел вуруди МАОШанд, бинобар ин ``_HR_ROLE``
    # ``project.view_all`` дорад ва ҳарду ҳамаи лоиҳаро мебинанд. Ин ҷо
    # таъиноти лоиҳа сабт НАМЕШАВАД — мудири кадр усто нест.
    hr, hr_stranger = make_user(), make_user()
    _member(company, hr, "hr_manager")
    _member(company, hr_stranger, "hr_manager")

    # Актёри доирадор бо иҷозати ПУРРАИ PII: нақши фармоишӣ бе кодҳои
    # умумиширкатӣ + таъиноти ВОҚЕИИ сохтмонӣ (назоратчии ҳуҷҷат дар объект).
    pii, pii_stranger = make_user(), make_user()
    _member(company, pii, None)
    _member(company, pii_stranger, None)
    _assign_project(company, pii, project_a, role="document_controller")

    return {
        "company": company,
        "owner": owner,
        "a": project_a,
        "b": project_b,
        "worker_a": worker_a,
        "worker_b": worker_b,
        "owner_client": auth_client(owner, company),
        "scoped_client": auth_client(engineer, company),
        "stranger_client": auth_client(stranger, company),
        "wide_client": auth_client(director, company),
        "pm_client": auth_client(pm, company),
        "pm_stranger_client": auth_client(pm_stranger, company),
        "hr_client": auth_client(hr, company),
        "hr_stranger_client": auth_client(hr_stranger, company),
        "pii_client": auth_client(pii, company),
        "pii_stranger_client": auth_client(pii_stranger, company),
        "pii": pii,
        "engineer": engineer,
        "stranger": stranger,
        "hr": hr,
    }


def _count(response) -> int:
    body = response.json()
    return body["count"] if "count" in body else len(body["results"])


# =============================================================================
# 1. Реестрҳои ЛОИҲАВӢ — ҳамон endpoint, се ҷавоби гуногун
# =============================================================================
PROJECT_SCOPED = [
    ASSIGNMENTS_URL,
    TEAM_ASSIGNMENTS_URL,
    SHIFTS_URL,
    RECORDS_URL,
    TIMESHEETS_URL,
    ENTRIES_URL,
    INDUCTIONS_URL,
    PPE_URL,
    ACCESS_RULES_URL,
]


@pytest.mark.parametrize("url", PROJECT_SCOPED)
def test_project_bearing_registry_is_scoped(scene, url):
    assert _count(scene["owner_client"].get(url)) == 2
    assert _count(scene["scoped_client"].get(url)) == 1
    # *** МАРКАЗӢ *** — ``()`` ≠ ``None``: бе таъинот сифр, на тамоми ширкат.
    assert _count(scene["stranger_client"].get(url)) == 0
    assert _count(scene["wide_client"].get(url)) == 2


def test_timesheet_scope_travels_through_its_entries(scene):
    """``Timesheet`` ``project`` надорад — доира аз сатрҳои он меояд.

    ``distinct()`` ҳатмист: ``entries`` JOIN-и як-ба-бисёр аст ва бе он як
    табел бо ду сатри лоиҳа ДУ маротиба бармегашт.
    """
    timesheet = Timesheet.objects.get(company=scene["company"], worker=scene["worker_a"])
    TimesheetEntry.objects.create(
        company=scene["company"],
        timesheet=timesheet,
        project=scene["a"],
        date=DAY + dt.timedelta(days=1),
        regular_minutes=480,
    )
    response = scene["scoped_client"].get(TIMESHEETS_URL)
    assert response.status_code == 200, response.data
    assert _count(response) == 1


def test_nullable_project_team_stays_visible(scene):
    """Дастаи РЕЗЕРВ (``project=NULL``) умумиширкатист ва гум намешавад."""
    assert _count(scene["owner_client"].get(TEAMS_URL)) == 3
    assert _count(scene["scoped_client"].get(TEAMS_URL)) == 2
    assert _count(scene["stranger_client"].get(TEAMS_URL)) == 1


# =============================================================================
# 2. PII: коргари лоиҳаи БЕГОНА дар ҳеҷ рӯйхати лоиҳавӣ намерасад
# =============================================================================
def test_attendance_pii_of_a_foreign_project_worker_is_unreachable(scene):
    """Вақти омад/рафт + номи коргари лоиҳаи B барои муҳандиси A нест."""
    rows = scene["scoped_client"].get(RECORDS_URL).json()["results"]
    workers = {row["worker"] for row in rows}
    assert workers == {str(scene["worker_a"].pk)}
    assert str(scene["worker_b"].pk) not in workers


def test_foreign_attendance_record_detail_is_404_not_403(scene):
    foreign = AttendanceRecord.objects.get(company=scene["company"], project=scene["b"])
    assert scene["scoped_client"].get(f"{RECORDS_URL}{foreign.pk}/").status_code == 404
    own = AttendanceRecord.objects.get(company=scene["company"], project=scene["a"])
    assert scene["scoped_client"].get(f"{RECORDS_URL}{own.pk}/").status_code == 200


def test_project_roster_of_a_foreign_project_is_404(scene):
    """Ҳайати лоиҳа рӯйхати НОМҲОст — лоиҳа аз URL меояд, на аз queryset."""
    url_b = reverse("workforce-project-roster", kwargs={"project_id": str(scene["b"].pk)})
    url_a = reverse("workforce-project-roster", kwargs={"project_id": str(scene["a"].pk)})
    assert scene["scoped_client"].get(url_b).status_code == 404
    assert scene["scoped_client"].get(url_a).status_code == 200
    assert scene["owner_client"].get(url_b).status_code == 200


def test_site_presence_of_a_foreign_project_is_404(scene):
    assert (
        scene["scoped_client"].get(PRESENCE_URL, {"project": str(scene["b"].pk)}).status_code == 404
    )
    assert (
        scene["scoped_client"].get(PRESENCE_URL, {"project": str(scene["a"].pk)}).status_code == 200
    )


def test_site_access_evaluate_of_a_foreign_project_is_404(scene):
    params = {"worker": str(scene["worker_b"].pk), "project": str(scene["b"].pk)}
    assert scene["scoped_client"].get(EVALUATE_URL, params).status_code == 404
    assert scene["owner_client"].get(EVALUATE_URL, params).status_code == 200


def test_attendance_today_without_a_project_filter_is_still_scoped(scene):
    """``?project=`` ин ҷо ИХТИЁРист — бе доира рӯйхати ПУРРАИ ширкат мешуд."""
    AttendanceRecord.objects.update(date=dt.date.today())
    scoped = scene["scoped_client"].get(TODAY_URL).json()["results"]
    assert {row["worker"] for row in scoped} == {str(scene["worker_a"].pk)}
    assert len(scene["owner_client"].get(TODAY_URL).json()["results"]) == 2
    assert scene["stranger_client"].get(TODAY_URL).json()["results"] == []


# =============================================================================
# 3. ПАРВАНДАИ КАДРӢ доира НАМЕГИРАД — ва ин ҚАСДАН аст
# =============================================================================
def test_worker_directory_stays_company_wide(scene):
    """Коргар КАДРи ширкат аст: ``WorkerProfile`` майдони ``project`` надорад.

    Агар касе рӯзе ба ``WorkerViewSet`` ``project_scope_field`` илова кунад,
    ин тест сурх мешавад — ва он ҳамон лаҳза ``hr_manager``-ро (ки
    ``project.view_all`` надорад) аз феҳристи кормандон маҳрум мекард.
    """
    assert _count(scene["owner_client"].get(WORKERS_URL)) == 2
    assert _count(scene["scoped_client"].get(WORKERS_URL)) == 2
    assert _count(scene["stranger_client"].get(WORKERS_URL)) == 2


def test_pii_of_the_hr_file_is_gated_by_permission_not_by_scope(scene):
    """Суроға/шахси тамос бо ``workforce.view_sensitive`` баста мешавад.

    ``engineer`` (``_WF_OPERATE``) ин кодро НАДОРАД — 403, на рӯйхати холӣ.
    Маҳз ҳамин қабат PII-и парвандаи кадриро ҳимоя мекунад, на доира.
    """
    membership = Membership.objects.get(company=scene["company"], user=scene["engineer"])
    assert not authz.has_permission(membership, "workforce.view_sensitive")
    response = scene["scoped_client"].get("/api/v1/workforce/worker-addresses/")
    assert response.status_code == 403, response.data


# =============================================================================
# 4. АВВАЛ ФИЛТР, БАЪД ҶАМЪБАНДӢ
# =============================================================================
def test_attendance_analytics_is_aggregated_after_the_scope_filter(scene):
    """``pm_client``: ``workforce.view_analytics`` ДОРАД, ``project.view_all`` НЕ."""
    params = {"date": DAY.isoformat()}
    assert scene["owner_client"].get(ATTENDANCE_ANALYTICS_URL, params).json()["present"] == 2
    assert scene["pm_client"].get(ATTENDANCE_ANALYTICS_URL, params).json()["present"] == 1
    assert scene["pm_stranger_client"].get(ATTENDANCE_ANALYTICS_URL, params).json()["present"] == 0


def test_projects_analytics_lists_only_projects_in_scope(scene):
    owner_rows = scene["owner_client"].get(PROJECTS_ANALYTICS_URL).json()["projects"]
    scoped_rows = scene["pm_client"].get(PROJECTS_ANALYTICS_URL).json()["projects"]
    stranger_rows = scene["pm_stranger_client"].get(PROJECTS_ANALYTICS_URL).json()["projects"]
    assert len(owner_rows) == 2
    assert [row["project_id"] for row in scoped_rows] == [str(scene["a"].pk)]
    assert stranger_rows == []


def test_summary_cache_key_separates_scopes(scene):
    """Соҳиб аввал кэшро пур мекунад; мудири лоиҳа набояд ҳамон сатрро гирад.

    *** ЧАРО МАҲЗ ``active_teams`` ***

    Ин ягона рақами ҷамъбасти summary аст, ки дар ҳар СЕ доира ҶУДО мешавад:
    3 (ҳама) / 2 (лоиҳаи A + дастаи резерв) / 1 (танҳо резерв). Санҷиши
    аввалин ``on_site_now``-ро мегирифт, вале он дар ин fixture барои ҳар се
    СИФР аст — яъне ҳатто калиди кэши ЯГОНА ҳам сабз медод ва тест доираро
    дар кэш ҳеҷ гоҳ намесанҷид (ин дар контроли манфӣ ошкор шуд).
    """
    assert scene["owner_client"].get(SUMMARY_URL).json()["active_teams"] == 3
    # Кэши соҳиб аллакай пур аст — агар доира дар КАЛИД набошад, ҳамон 3
    # ба мудири лоиҳа бармегардад.
    assert scene["pm_client"].get(SUMMARY_URL).json()["active_teams"] == 2
    assert scene["pm_stranger_client"].get(SUMMARY_URL).json()["active_teams"] == 1


def test_analytics_project_filter_outside_scope_is_404(scene):
    response = scene["pm_client"].get(HOURS_ANALYTICS_URL, {"project": str(scene["b"].pk)})
    assert response.status_code == 404, response.data
    own = scene["pm_client"].get(HOURS_ANALYTICS_URL, {"project": str(scene["a"].pk)})
    assert own.status_code == 200, own.data
    assert (
        scene["owner_client"].get(HOURS_ANALYTICS_URL, {"project": str(scene["b"].pk)}).status_code
        == 200
    )


# =============================================================================
# 5. Содирот ҳамон доираро дорад, ки экран
# =============================================================================
def _csv_rows(client, url=ATTENDANCE_REPORT_URL) -> int:
    """Шумораи сатрҳои МАЪЛУМОТи файл (бе сарлавҳа).

    Ҷавоб ``HttpResponse``-и оддист, на ``StreamingHttpResponse`` — файл дар
    хотира сохта мешавад (ниг. ``views_reports.WorkforceReportDownloadView``).
    """
    response = client.get(url, {"format": "csv"})
    assert response.status_code == 200, response.content[:300]
    text = response.content.decode("utf-8-sig")
    return len([line for line in text.splitlines() if line.strip()]) - 1


def test_csv_export_carries_the_same_scope_as_the_screen(scene):
    """Экрани маҳдуд + содироти бемаҳдуд ҳамон leak мебуд — вале ҳамчун файл.

    ``pii_client`` маҳз он касест, ки иҷозати ПУРРАИ PII-и workforce дорад
    (``view_sensitive``, ``export``) — ва бо ин ҳам файли ӯ танҳо сатрҳои
    лоиҳаи худашро дорад.
    """
    assert _csv_rows(scene["owner_client"]) == 2
    assert _csv_rows(scene["pii_client"]) == 1
    assert _csv_rows(scene["pii_stranger_client"]) == 0


def test_full_pii_permission_does_not_widen_the_scope(scene):
    """Доира ва иҷозат ду қабати ҶУДОянд — ин тест ҳамин ҷудоиро мустаҳкам мекунад.

    Актёр ҳамаи кодҳоро ба ҷуз ``COMPANY_WIDE_PROJECT_CODES`` дорад ва воқеан
    ба лоиҳаи A таъин шудааст. Агар рӯзе доира ба қабати иҷозат «ҷорӣ шавад»,
    ин тест сурх мешавад.
    """
    membership = Membership.objects.get(company=scene["company"], user=scene["pii"])
    assert authz.has_permission(membership, "workforce.view_sensitive")
    assert authz.has_permission(membership, "workforce.export")
    assert not authz.has_permission(membership, authz.PROJECT_VIEW_ALL)
    rows = scene["pii_client"].get(RECORDS_URL).json()["results"]
    assert {row["worker"] for row in rows} == {str(scene["worker_a"].pk)}


def test_hr_manager_sees_the_attendance_of_every_project(scene):
    """Ҳозирӣ вуруди МАОШ аст — шӯъбаи кадрҳо онро аз ҳамаи объектҳо мебинад.

    【КАМБУДИИ ВОҚЕИИ ЧЕНШУДА, КИ ИН ТЕСТ МЕБАНДАД】
    Дар стеки зинда бо ҳисоби ``hr_manager`` чен шуд:

        GET /api/v1/workforce/attendance-records/   hr    -> count 0
                                                    owner -> count 2
        GET /api/v1/workforce/reports/attendance/?format=csv   hr -> 0 сатр

    Мудири кадр ``view_attendance``, ``correct_attendance``, ``view_sensitive``
    ва ``export``-ро ДОШТ ва бо ин ҳам ҳеҷ сатр намедид, зеро доира аз
    ``ConstructionRoleAssignment`` меомад, ки ҳашт қимати он ҲАМААШ сохтмонист
    — ``hr`` дар он вуҷуд надорад. Яъне маош аз рӯи табел ҳисоб карда
    намешуд, ва ислоҳи «дастӣ» танҳо навиштани мудири кадр ҳамчун УСТО мебуд.
    """
    membership = Membership.objects.get(company=scene["company"], user=scene["hr"])
    assert authz.has_permission(membership, authz.PROJECT_VIEW_ALL)
    # Ҳеҷ таъиноти лоиҳа НАДОРАД — маҳз ҳамин ҳолати воқеии шӯъбаи кадрҳо.
    assert not ConstructionRoleAssignment.objects.filter(
        company=scene["company"], user=scene["hr"]
    ).exists()

    assert _count(scene["hr_client"].get(RECORDS_URL)) == 2
    assert _count(scene["hr_client"].get(TIMESHEETS_URL)) == 2
    assert _csv_rows(scene["hr_client"]) == 2
    # Ҳамкори ӯ низ — ин ҳуқуқи НАҚШ аст, на ҳуқуқи як шахс.
    assert _count(scene["hr_stranger_client"].get(RECORDS_URL)) == 2


# =============================================================================
# 6. Дарвозаи СОДИРОТ — модул ВА `exports` ду имконияти ҶУДОГОНАанд
# =============================================================================
def _attach_plan(company, code: str, **overrides):
    """Плани каталогро ба обунаи ширкат мебандад (+ override-и сатҳи обуна)."""
    plan = Plan.objects.get(code=code)
    subscription = Subscription.objects.get(company=company)
    subscription.plan = plan
    subscription.plan_code = plan.code
    subscription.status = Subscription.Status.ACTIVE
    # ``ends_at`` аз обунаи санҷишии ``provision_company`` мемонад ва
    # ``Subscription.is_active`` онро месанҷад — обунаи «фаъоли гузашта»
    # дарвозаро fail-closed мекард ва ҳарду тест бо ҳамон 403 сабз мешуданд,
    # яъне тести ``professional`` ҳеҷ чизро исбот намекард.
    subscription.ends_at = None
    subscription.entitlements = dict(overrides)
    subscription.save()
    return subscription


def test_starter_plan_cannot_download_a_workforce_report(scene, db):
    """``starter`` (490 сомонӣ) содиротро НАМЕФУРӮШАД → 403 ``feature_not_available``.

    ``starter`` худи модули ``workforce``-ро ҳам надорад, бинобар ин он ҳамчун
    override-и сатҳи ОБУНА дода мешавад: вагарна дарвозаи МОДУЛ аввал кор
    мекард ва ин тест дарвозаи СОДИРОТро тамоман намесанҷид.
    """
    call_command("seed_plans")
    _attach_plan(scene["company"], "starter", workforce=True)
    response = scene["owner_client"].get(ATTENDANCE_REPORT_URL, {"format": "csv"})
    assert response.status_code == 403, response.content[:300]
    assert response.json()["error"]["code"] == "feature_not_available"


def test_professional_plan_downloads_the_workforce_report(scene, db):
    """``professional`` (1490 сомонӣ) маҳз бо «содирот» фурӯхта мешавад → 200."""
    call_command("seed_plans")
    _attach_plan(scene["company"], "professional")
    assert _csv_rows(scene["owner_client"]) == 2


def test_the_report_catalog_itself_is_not_behind_the_export_gate(scene, db):
    """Каталог ягон сатри маълумот надорад — UI бояд бартарии планро нишон диҳад."""
    call_command("seed_plans")
    _attach_plan(scene["company"], "starter", workforce=True)
    response = scene["owner_client"].get("/api/v1/workforce/reports/")
    assert response.status_code == 200, response.content[:300]
