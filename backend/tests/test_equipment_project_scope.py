"""Доираи ЛОИҲА дар модули таҷҳизот — қабати дуюм пас аз ҷудокунии tenant.

*** КАМБУДИИ ВОҚЕӢ, КИ ИН ФАЙЛ МЕБАНДАД ***

То ин мавҷ ҳар viewset-и ``apps/equipment`` танҳо ба саволи «кадом ШИРКАТ?»
ҷавоб медод. Анбордоре, ки МАҲЗ ба як лоиҳа таъин шудааст, дар
``/equipment/equipment/`` ҳамон рӯйхати техникаи соҳибро мегирифт, ва
``/equipment/analytics/`` ҳамон ``fleet_total``-ро — яъне рақами парки
лоиҳаҳои бегона. Ҳамон камбудӣ, ки дар молия бо
``tests/test_finance_project_scope.py`` баста шуд.

*** ФАРҚИ АСОСИИ ИН МОДУЛ АЗ МОЛИЯ: РОҲ АЗ АНБОР МЕРАВАД ***

Дар молия ҳар сатр ``project`` дорад ва он соҳибиятро ифода мекунад. Дар
таҷҳизот ду майдони гуногун ҳаст ва ФАРҚИ онҳо ҳастаи ин файл аст:

* ``Equipment.current_project`` — техника ҲОЗИР дар куҷо кор мекунад. Ин
  ҳолати МУВАҚҚАТист: ``/assign/`` онро мегузорад, ``/return/`` мебардорад;
* ``Equipment.warehouse.project`` — техника аз они КӢ аст. Анбори марказӣ
  лоиҳа надорад → техника дороии умумиширкатист.

Доира аз ДУЮМӢ мехонад. Интихоби якум панҷ тести мавҷударо сурх карда буд:
анбордор техникаро ба лоиҳа медод ва ҳамон лаҳза онро ГУМ мекард — ``/return/``
404 медод. Сабаби пурра дар docstring-и ``apps/equipment/views.py``.

``project_scope_nullable = True`` дар ҳама ҷо: анбори марказӣ ва техникаи бе
анбор ба ҲАМА намоён мемонанд.

*** ҶАДВАЛҲОИ БЕ МАЙДОНИ ЛОИҲА ***

Таъин, сабти соат, нақша/сабти хизматрасонӣ, корношоямӣ ва ҳуҷҷат доираи
худи ТЕХНИКАро мегиранд (``equipment__warehouse__project_id``). Тестҳои поён
исбот мекунанд, ки роҳи сеҳалқа воқеан кор мекунад, на танҳо эълон шудааст.
"""

from __future__ import annotations

import datetime as dt

import uuid

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.equipment.models_equipment import (
    Equipment,
    EquipmentAssignment,
    EquipmentDocument,
    EquipmentDowntime,
    EquipmentMaintenancePlan,
    EquipmentMaintenanceRecord,
    EquipmentUsageLog,
)
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import assign_role, authz, create_default_scope
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db, pytest.mark.security]

EQUIPMENT_URL = "/api/v1/equipment/equipment/"
ASSIGNMENTS_URL = "/api/v1/equipment/assignments/"
USAGE_URL = "/api/v1/equipment/usage-logs/"
PLANS_URL = "/api/v1/equipment/maintenance-plans/"
RECORDS_URL = "/api/v1/equipment/maintenance-records/"
DOWNTIMES_URL = "/api/v1/equipment/downtimes/"
DOCUMENTS_URL = "/api/v1/equipment/documents/"
ANALYTICS_URL = "/api/v1/equipment/analytics/"

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"{_SEQ['n']:05d}"


@pytest.fixture(autouse=True)
def _clean_cache():
    """Кэши analytics байни тестҳо мемонад — ва маҳз калиди он санҷида мешавад."""
    cache.clear()
    yield
    cache.clear()


# --- ёридиҳандаҳо -------------------------------------------------------------
def _narrow_role(company):
    """Нақши ФАРМОИШӢ бо ҳамаи кодҳо ба ҷуз `COMPANY_WIDE_PROJECT_CODES`.

    *** ЧАРО ШАБЛОНИ `warehouse_manager` ИН ҶО КОР НАМЕКУНАД ***

    Он шаблон коди `project.view_all`-ро дорад: флоти техника аз они ШИРКАТ
    аст ва анбордор ҳеҷ гоҳ `ConstructionRoleAssignment` намегирад, пас барои
    ӯ маҳдудияти лоиҳа маъно надорад.

    Вале ҳамин чиз ин файлро бемаъно мекунад: бо чунин актёр ҳар тести доира
    ҳамеша сабз мешавад ва ҲЕҶ ЧИЗРО исбот намекунад. Аз ин рӯ актёр нақши
    фармоишӣ мегирад — ҳамон ҳолати корбари воқеӣ, ки доира ба ӯ дахл дорад.
    """
    from apps.permissions.constants import ALL_CODES
    from apps.permissions.models import Permission, Role, RolePermission
    from apps.permissions.services.authz import COMPANY_WIDE_PROJECT_CODES

    role = Role.objects.create(
        company=company,
        code=f"narrow-eq-{uuid.uuid4().hex[:8]}",
        name="Narrow equipment role",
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


def _member(company, user, role=None):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    if role is None:
        from apps.permissions.models import MembershipRole

        MembershipRole.objects.create(membership=membership, role=_narrow_role(company))
    else:
        assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _assign_to_project(company, user, project, role="engineer"):
    """Таъиноти лоиҳа — манбаи ЯГОНАИ ҳақиқати доира."""
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _project(company, name) -> Project:
    tag = _tag()
    return Project.objects.create(
        company=company, name=name, code=f"EQS{tag}", slug=f"eqs{tag}-{company.slug}"
    )


def _warehouse(company, project):
    """Анбор — маҳз ҳамин ҷо соҳибияти техника менишинад.

    ``project=None`` = анбори МАРКАЗӢ, яъне дороии умумиширкатӣ.
    """
    from apps.warehouse.models_stock import Warehouse

    tag = _tag()
    return Warehouse.objects.create(
        company=company,
        code=f"WH{tag}",
        name="Анбор" if project is None else f"Анбори {project.name}",
        project=project,
        warehouse_type=(
            Warehouse.WarehouseType.CENTRAL if project is None else Warehouse.WarehouseType.PROJECT
        ),
    )


def _equipment(company, warehouse, *, current_project=None) -> Equipment:
    """``warehouse`` доираро муайян мекунад; ``current_project`` — НЕ.

    Ҳарду ошкоро гузошта мешаванд, то тести
    ``test_scope_follows_the_home_warehouse_not_the_current_location``
    фарқи онҳоро санҷида тавонад.
    """
    return Equipment.objects.create(
        company=company,
        code=f"EQ-{_tag()}",
        name="Экскаватор",
        warehouse=warehouse,
        current_project=current_project,
        status=Equipment.Status.AVAILABLE,
    )


def _file(company) -> FileObject:
    return FileObject.objects.create(
        company=company,
        original_filename="passport.pdf",
        object_key=f"companies/{company.id}/equipment/{_tag()}",
        bucket="test",
        content_type="application/pdf",
        status=FileObject.Status.READY,
    )


def _populate(company, equipment, project, responsible):
    """Ҳар шаш ҷадвали ба техника баста — то ҳар роҳ санҷида шавад."""
    now = timezone.now()
    if project is not None:
        EquipmentAssignment.objects.create(
            company=company,
            equipment=equipment,
            project=project,
            responsible=responsible,
            started_at=now - dt.timedelta(days=2),
            status=EquipmentAssignment.Status.ACTIVE,
        )
    EquipmentUsageLog.objects.create(
        company=company,
        equipment=equipment,
        project=project,
        date=now.date(),
        hours="8.00",
    )
    plan = EquipmentMaintenancePlan.objects.create(
        company=company, equipment=equipment, interval_days=30, next_due_at=now, is_active=True
    )
    EquipmentMaintenanceRecord.objects.create(
        company=company,
        equipment=equipment,
        plan=plan,
        status=EquipmentMaintenanceRecord.Status.PLANNED,
    )
    EquipmentDowntime.objects.create(
        company=company,
        equipment=equipment,
        started_at=now - dt.timedelta(hours=5),
        reason="Насос шикаст",
        status=EquipmentDowntime.Status.OPEN,
    )
    EquipmentDocument.objects.create(
        company=company,
        equipment=equipment,
        kind=EquipmentDocument.Kind.REGISTRATION,
        file=_file(company),
        title="Шиносномаи техника",
    )


@pytest.fixture
def scene(make_company, make_user, auth_client):
    """Ду анбори лоиҳа + анбори МАРКАЗӢ — ҳар се ҳолат дар як ҷо."""
    company, owner, _ = make_company("Техника ҶДММ", slug=f"eqscope-{_tag()}")
    project_a = _project(company, "Лоиҳаи A")
    project_b = _project(company, "Лоиҳаи B")

    responsible = make_user()
    _member(company, responsible)

    equipment_a = _equipment(company, _warehouse(company, project_a), current_project=project_a)
    equipment_b = _equipment(company, _warehouse(company, project_b), current_project=project_b)
    # Техникаи анбори МАРКАЗӢ: ``warehouse.project IS NULL`` → умумиширкатӣ.
    equipment_free = _equipment(company, _warehouse(company, None))

    _populate(company, equipment_a, project_a, responsible)
    _populate(company, equipment_b, project_b, responsible)
    _populate(company, equipment_free, None, responsible)

    scoped, stranger, wide = make_user(), make_user(), make_user()
    _member(company, scoped)
    _member(company, stranger)
    # ``accountant`` ``warehouse.view`` ВА ``project.view_all`` дорад.
    _member(company, wide, role="accountant")
    _assign_to_project(company, scoped, project_a)

    return {
        "company": company,
        "owner": owner,
        "a": project_a,
        "b": project_b,
        "eq_a": equipment_a,
        "eq_b": equipment_b,
        "eq_free": equipment_free,
        "scoped_user": scoped,
        "stranger_user": stranger,
        "owner_client": auth_client(owner, company),
        "scoped_client": auth_client(scoped, company),
        "stranger_client": auth_client(stranger, company),
        "wide_client": auth_client(wide, company),
    }


def _ids(response) -> set[str]:
    assert response.status_code == 200, response.data
    return {row["id"] for row in response.json()["results"]}


# =============================================================================
# 1. Қабати authz — ``None`` ва ``()`` ду чизи ГУНОГУНАНД
# =============================================================================
def test_owner_has_no_project_restriction(scene):
    membership = Membership.objects.get(company=scene["company"], user=scene["owner"])
    assert authz.project_scope_ids(membership) is None


def test_assigned_user_is_narrowed_to_exactly_the_assignment(scene):
    membership = Membership.objects.get(company=scene["company"], user=scene["scoped_user"])
    assert authz.project_scope_ids(membership) == (scene["a"].pk,)


def test_user_without_assignment_gets_the_empty_tuple_not_none(scene):
    membership = Membership.objects.get(company=scene["company"], user=scene["stranger_user"])
    scope = authz.project_scope_ids(membership)
    assert scope == ()
    assert scope is not None


def test_company_wide_access_follows_the_permission_not_the_role_name(scene, make_user):
    """Нақши ФАРМОИШӢ бо номи тасодуфӣ, вале бо коди дуруст → тамоми ширкат."""
    company = scene["company"]
    user = make_user()
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    role = Role.objects.create(company=company, code=f"zzz{_tag()}", name="Нақши тасодуфӣ")
    for code in ("warehouse.view", authz.PROJECT_VIEW_ALL):
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")

    assert authz.project_scope_ids(membership) is None


# =============================================================================
# 2. ``Equipment`` — доира аз АНБОРИ ХОНАГӢ
# =============================================================================
def test_owner_sees_every_equipment(scene):
    assert _ids(scene["owner_client"].get(EQUIPMENT_URL)) == {
        str(scene["eq_a"].pk),
        str(scene["eq_b"].pk),
        str(scene["eq_free"].pk),
    }


def test_scoped_user_sees_the_assigned_project_plus_the_free_equipment(scene):
    """``project_scope_nullable=True``: техникаи анбор ба ҳама намоён аст."""
    assert _ids(scene["scoped_client"].get(EQUIPMENT_URL)) == {
        str(scene["eq_a"].pk),
        str(scene["eq_free"].pk),
    }


def test_user_without_assignment_still_sees_only_the_free_equipment(scene):
    """``()`` ≠ «филтр нест»: техникаи ЛОИҲАҲО нопадид, анбор мемонад."""
    assert _ids(scene["stranger_client"].get(EQUIPMENT_URL)) == {str(scene["eq_free"].pk)}


def test_company_wide_role_sees_every_equipment(scene):
    assert _ids(scene["wide_client"].get(EQUIPMENT_URL)) == {
        str(scene["eq_a"].pk),
        str(scene["eq_b"].pk),
        str(scene["eq_free"].pk),
    }


def test_equipment_outside_the_scope_is_404_not_403(scene):
    """Қарордоди 06-api/errors.md §14 — 403 мавҷудияти сатрро тасдиқ мекард."""
    response = scene["scoped_client"].get(f"{EQUIPMENT_URL}{scene['eq_b'].pk}/")
    assert response.status_code == 404, response.data


# =============================================================================
# 3. ``EquipmentAssignment`` — доира аз ТЕХНИКА, на аз ``project``-и худи сатр
# =============================================================================
def test_assignments_are_narrowed_and_have_no_null_row(scene):
    scoped = _ids(scene["scoped_client"].get(ASSIGNMENTS_URL))
    owner = _ids(scene["owner_client"].get(ASSIGNMENTS_URL))
    assert len(owner) == 2  # техникаи озод таъин НАДОРАД
    assert len(scoped) == 1
    assert scoped < owner


def test_user_without_assignment_sees_zero_assignments(scene):
    """Техникаи анбори марказӣ ҳеҷ таъини фаъол надорад → рӯйхат ХОЛӢ."""
    assert _ids(scene["stranger_client"].get(ASSIGNMENTS_URL)) == set()


def test_the_storekeeper_never_loses_the_equipment_they_issued(scene):
    """⚠️ РЕГРЕССИЯИ ВОҚЕӢ, ки ин тест абадан мебандад.

    Кӯшиши аввали ин мавҷ доираро аз ``current_project`` мегирифт. Он гоҳ
    анбордоре, ки ба ҳеҷ лоиҳа таъин нашудааст (ва ҳеҷ гоҳ намешавад —
    анбор ба лоиҳа тааллуқ надорад), техникаро ба лоиҳа медод ва ҳамон
    лаҳза ГУМ мекард: ``/return/`` **404** медод.

    Ин ҷо маҳз ҳамон ҳолат сохта мешавад: техникаи анбори МАРКАЗӢ ба лоиҳаи
    B «фиристода» мешавад. Корбари БЕ ягон таъинот бояд онро ҳамоно бинад,
    зеро соҳиби он анбори марказист, на лоиҳа.
    """
    equipment = scene["eq_free"]
    equipment.current_project = scene["b"]
    equipment.save(update_fields=["current_project", "updated_at"])

    listed = _ids(scene["stranger_client"].get(EQUIPMENT_URL))
    assert str(equipment.pk) in listed
    detail = scene["stranger_client"].get(f"{EQUIPMENT_URL}{equipment.pk}/")
    assert detail.status_code == 200, detail.data


def test_scope_follows_the_home_warehouse_not_the_current_location(scene):
    """Акси ҳолати боло: ҷойгиршавии «дуруст» дастрасӣ НАМЕДИҲАД.

    Техникаи анбори лоиҳаи B ба майдони лоиҳаи A фиристода мешавад. Мудири
    A онро ҳамоно НАМЕБИНАД — соҳибият дар анбор мондааст. Ин қарзи ОШКОР
    аст ва дар docstring-и ``apps/equipment/views.py`` навишта шудааст.
    """
    equipment = scene["eq_b"]
    equipment.current_project = scene["a"]
    equipment.save(update_fields=["current_project", "updated_at"])

    assert str(equipment.pk) not in _ids(scene["scoped_client"].get(EQUIPMENT_URL))


# =============================================================================
# 4. Ҷадвалҳои БЕ майдони лоиҳа — доираи ТЕХНИКА (роҳи дуҳалқа)
# =============================================================================
@pytest.mark.parametrize(
    "url",
    [USAGE_URL, PLANS_URL, RECORDS_URL, DOWNTIMES_URL, DOCUMENTS_URL],
)
def test_equipment_bound_tables_follow_the_equipment_scope(scene, url):
    """Ҳар сатри лоиҳаи B нопадид, ҳар сатри A ва анбор мемонад."""
    owner = _ids(scene["owner_client"].get(url))
    scoped = _ids(scene["scoped_client"].get(url))
    stranger = _ids(scene["stranger_client"].get(url))

    assert len(owner) == 3, url  # A + B + озод
    assert len(scoped) == 2, url  # A + озод
    assert len(stranger) == 1, url  # танҳо озод
    assert stranger < scoped < owner


def test_a_downtime_of_a_foreign_project_is_404(scene):
    downtime = EquipmentDowntime.objects.get(equipment=scene["eq_b"])
    response = scene["scoped_client"].get(f"{DOWNTIMES_URL}{downtime.pk}/")
    assert response.status_code == 404, response.data


# =============================================================================
# 5. Analytics — АВВАЛ филтр, БАЪД ҷамъбандӣ
# =============================================================================
def test_analytics_totals_are_narrowed_before_aggregation(scene):
    owner = scene["owner_client"].get(ANALYTICS_URL)
    scoped = scene["scoped_client"].get(ANALYTICS_URL)
    assert owner.status_code == 200, owner.data
    assert scoped.status_code == 200, scoped.data

    assert owner.data["fleet_total"] == 3
    # A + техникаи озод; техникаи лоиҳаи B ба ҷамъ НАМЕАФТАД.
    assert scoped.data["fleet_total"] == 2
    assert owner.data["assignments_active"] == 2
    assert scoped.data["assignments_active"] == 1
    assert owner.data["downtime_open"] == 3
    assert scoped.data["downtime_open"] == 2


def test_analytics_cache_key_includes_the_scope(scene):
    """Ҷавоби соҳиб набояд аз кэш ба корбари маҳдуд расад.

    Тартиб ҚАСДАН чунин аст: аввал СОҲИБ кэшро пур мекунад, баъд корбари
    маҳдуд ҳамон endpoint-ро мезанад. Агар доира дар калид набуд, ҷавоби дуюм
    ``fleet_total=3`` медод — гузаштани хомӯш аз тамоми қабат.
    """
    first = scene["owner_client"].get(ANALYTICS_URL)
    assert first.data["fleet_total"] == 3
    second = scene["scoped_client"].get(ANALYTICS_URL)
    assert second.data["fleet_total"] == 2


def test_analytics_project_parameter_outside_the_scope_is_404(scene):
    """``?project=`` аз ПАРАМЕТР меояд — ``get_queryset`` онро намебинад."""
    allowed = scene["scoped_client"].get(f"{ANALYTICS_URL}?project={scene['a'].pk}")
    assert allowed.status_code == 200, allowed.data

    refused = scene["scoped_client"].get(f"{ANALYTICS_URL}?project={scene['b'].pk}")
    assert refused.status_code == 404, refused.data


def test_analytics_of_a_user_without_any_assignment_is_not_the_whole_company(scene):
    response = scene["stranger_client"].get(ANALYTICS_URL)
    assert response.status_code == 200, response.data
    # Танҳо техникаи озод — на 3, ва на «филтр нест».
    assert response.data["fleet_total"] == 1
    assert response.data["assignments_active"] == 0
