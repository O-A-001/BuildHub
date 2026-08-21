"""Доираи ЛОИҲА дар модули БАНДИ ОБЪЕКТ (``/api/v1/reservations/``).

*** КАМБУДИИ CRITICAL-и ЗИНДА, КИ ИН ФАЙЛ МЕБАНДАД ***

То ин тағйир ``ReservationViewSet`` танҳо ``TenantScopedViewSetMixin`` дошт ва
дар ТАМОМИ ``apps/reservations/`` ягон ``project_scope_*`` вуҷуд надошт. Дар
стеки зиндаи QA бо корбари ба ЯК лоиҳа маҳдуд чунин чен шуд::

    GET  /api/v1/projects/                            -> count 1  ['HR221872']
    GET  /api/v1/reservations/                        -> count 2  (соҳиб низ 2)
    GET  /api/v1/reservations/<банди лоиҳаи бегона>/  -> 200  base_price_snapshot 210000.00
    POST /api/v1/reservations/<ҳамон>/cancel/         -> 200  "cancelled"

Яъне ҳам ХОНИШ ва ҳам НАВИШТАН кушода буданд: банди ТАСДИҚШУДАИ 210 000 TJS-и
лоиҳаи бегона аз тарафи касе бекор шуд, ки ҳатто худи лоиҳаро дида
наметавонист.

*** ЧАРО ҲАР ``@action`` АЛОҲИДА САНҶИДА МЕШАВАД ***

Як филтри queryset назариявӣ ҳамаро мебандад, вале ин фарзия аст, на далел:
``@action``-и оянда метавонад объектро на аз ``get_object()``, балки аз
``Reservation.objects``-и хом гирад. Аз ин рӯ ҳар ҳашт роҳи детал ошкоро
параметризатсия шудааст — endpoint-и нави фаромӯшшуда ҳамин ҷо сурх мешавад.

*** ЧАРО 404, НА 403 ***

Сатр умуман ба queryset намеафтад, бинобар ин ҷавоб бо ID-и тамоман набуда
ЯКХЕЛА аст (06-api/errors.md §14). ``403`` мавҷудияти банди лоиҳаи бегонаро
тасдиқ мекард — оракули «дар он лоиҳа фурӯш ҳаст».
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.crm.models import CRMContact
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, authz, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, Unit
from apps.reservations import services
from apps.reservations.models import Reservation

pytestmark = [pytest.mark.django_db, pytest.mark.security]

URL = "/api/v1/reservations/"

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return "{:05d}".format(_SEQ["n"])


def _narrow_member(company, user):
    """Узвияти ПУРҲУҚУҚ, вале БЕ кодҳои умумиширкатии лоиҳа.

    *** ЧАРО НАҚШИ ФАРМОИШӢ, НА ``sales_manager`` ***

    Тест бояд исбот кунад, ки ``404`` маҳз аз ДОИРА меояд, на аз норасоии
    иҷозат. Бо шаблони тайёр як action (``convert-to-contract`` —
    ``customers.manage_contracts``) ``403`` медод ва он ҷавоби ДУРУСТи
    дарвозаи иҷозат аст, вале доираро умуман намесанҷид. Аз тарафи дигар,
    шаблонҳои ``manager``/``accountant`` коди ``project.view_all``-ро доранд
    ва он худи маҳдудиятро мебардорад. Бинобар ин нақши фармоишӣ бо ҲАМАИ
    кодҳо ба ҷуз ду коди умумиширкатӣ сохта мешавад — ҳамон ҳолати корбари
    стеки зинда.
    """
    from apps.permissions.constants import ALL_CODES
    from apps.permissions.models import Permission, Role, RolePermission
    from apps.permissions.services.authz import COMPANY_WIDE_PROJECT_CODES

    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    role = Role.objects.create(
        company=company,
        code="narrow_" + _tag(),
        name="Narrow role",
        is_system=False,
        is_active=True,
    )
    codes = [code for code in ALL_CODES if code not in set(COMPANY_WIDE_PROJECT_CODES)]
    RolePermission.objects.bulk_create(
        [
            RolePermission(role=role, permission=permission)
            for permission in Permission.objects.filter(code__in=codes)
        ]
    )
    assign_role(membership, role.code)
    create_default_scope(membership, "company")
    return membership


def _assign(company, user, project, role="project_manager"):
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _unit(company, project, number: str) -> Unit:
    building = Building.objects.create(
        company=company, project=project, name="Бино " + number, code="B" + _tag()
    )
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=number,
        status=Unit.Status.AVAILABLE,
        currency="TJS",
        base_price=Decimal("210000.00"),
        discount_amount=Decimal("0.00"),
        final_price=Decimal("210000.00"),
        current_price=Decimal("210000.00"),
    )


@pytest.fixture
def scene(make_company, make_user, auth_client):
    """Ду лоиҳа, дар ҳар кадом як объекти БАНДШУДА ва як объекти ОЗОД.

    Се мизоҷ: соҳиб (бе маҳдудият), агенти ба лоиҳаи A таъиншуда ва агенти
    БЕ ягон таъинот — маҳз охирин фарқи ``None`` ва ``()``-ро нишон медиҳад.
    """
    company, owner, _ = make_company("Банд ҶДММ", slug="res-" + _tag())
    project_a = Project.objects.create(
        company=company, name="Лоиҳаи A", code="PA" + _tag(), status=Project.Status.ACTIVE
    )
    project_b = Project.objects.create(
        company=company, name="Лоиҳаи B", code="PB" + _tag(), status=Project.Status.ACTIVE
    )
    contact = CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Тест",
        last_name="Муштарӣ",
        display_name="Тест Муштарӣ",
    )

    units = {
        "a": _unit(company, project_a, "A" + _tag()),
        "b": _unit(company, project_b, "B" + _tag()),
    }
    holds = {
        key: services.create_hold(
            company=company,
            unit=unit,
            contact=contact,
            actor=owner,
            expected_unit_version=unit.row_version,
        )
        for key, unit in units.items()
    }

    agent, stranger = make_user(), make_user()
    agent_membership = _narrow_member(company, agent)
    _narrow_member(company, stranger)
    _assign(company, agent, project_a)

    return {
        "company": company,
        "owner": owner,
        "a": project_a,
        "b": project_b,
        "contact": contact,
        "units": units,
        "holds": holds,
        "agent_membership": agent_membership,
        "owner_client": auth_client(owner, company),
        "scoped_client": auth_client(agent, company),
        "stranger_client": auth_client(stranger, company),
        "free_unit_a": _unit(company, project_a, "FA" + _tag()),
        "free_unit_b": _unit(company, project_b, "FB" + _tag()),
    }


def _ids(client, url=URL) -> set[str]:
    response = client.get(url)
    assert response.status_code == 200, response.data
    return {row["id"] for row in response.json()["results"]}


# =============================================================================
# 1. Қабати authz — пеш аз ҳар HTTP
# =============================================================================
def test_agent_scope_is_exactly_the_assigned_project(scene):
    assert authz.project_scope_ids(scene["agent_membership"]) == (scene["a"].pk,)


# =============================================================================
# 2. РӮЙХАТ
# =============================================================================
def test_owner_sees_both_reservations(scene):
    assert _ids(scene["owner_client"]) == {
        str(scene["holds"]["a"].pk),
        str(scene["holds"]["b"].pk),
    }


def test_scoped_agent_sees_only_the_reservation_of_the_assigned_project(scene):
    """Маҳз ин ҷо камбудӣ дида мешуд: агент ҳарду бандро мегирифт."""
    assert _ids(scene["scoped_client"]) == {str(scene["holds"]["a"].pk)}


def test_agent_without_any_assignment_sees_nothing(scene):
    """``()`` ≠ ``None``: корбари бе таъинот бояд рӯйхати ХОЛӢ гирад.

    Агар ``project_scope_ids`` ба ``None`` мефуромад (``return ids or None``),
    маҳз ҳамин корбар тамоми ширкатро мегирифт.
    """
    assert _ids(scene["stranger_client"]) == set()


# =============================================================================
# 3. ДЕТАЛ ва ҳар ``@action`` — 404, на 403
# =============================================================================
@pytest.mark.parametrize(
    "method,suffix,payload",
    [
        ("get", "", None),
        ("get", "history/", None),
        ("get", "allowed-actions/", None),
        ("post", "confirm/", {"expected_version": 0}),
        ("post", "extend/", {"expected_version": 0, "hours": 1}),
        ("post", "cancel/", {"expected_version": 0, "reason": "санҷиши доира"}),
        ("post", "release/", {"expected_version": 0, "reason": "санҷиши доира"}),
        (
            "post",
            "convert-to-contract/",
            {
                "expected_version": 0,
                "contract_type": "sale",
                "contract_value": "210000.00",
                "external_number": "",
                "effective_date": "2026-01-01",
                "internal_note": "",
            },
        ),
    ],
)
def test_every_route_of_an_out_of_scope_reservation_is_404(scene, method, suffix, payload):
    foreign = scene["holds"]["b"]
    client = scene["scoped_client"]
    url = f"{URL}{foreign.pk}/{suffix}"
    response = (
        client.get(url) if method == "get" else client.post(url, payload or {}, format="json")
    )
    assert response.status_code == 404, (suffix, response.status_code, response.data)


def test_cancelling_an_out_of_scope_reservation_leaves_it_untouched(scene):
    """Далели ЗИНДА: банди ТАСДИҚШУДАи лоиҳаи бегона бояд БЕТАҒЙИР монад."""
    foreign = services.confirm_reservation(
        reservation=scene["holds"]["b"],
        expected_version=scene["holds"]["b"].row_version,
        actor=scene["owner"],
        membership=None,
        actor_role="",
        has_permission=lambda code: True,
    )
    assert foreign.status == Reservation.Status.CONFIRMED
    before_version = foreign.row_version

    response = scene["scoped_client"].post(
        f"{URL}{foreign.pk}/cancel/",
        {"expected_version": before_version, "reason": "кӯшиши бекоркунии бегона"},
        format="json",
    )
    assert response.status_code == 404, response.data

    foreign.refresh_from_db()
    assert foreign.status == Reservation.Status.CONFIRMED
    assert foreign.row_version == before_version


def test_owner_can_still_reach_both_reservations(scene):
    """Ислоҳ набояд ба корбари бе маҳдудият даст расонад."""
    for hold in scene["holds"].values():
        assert scene["owner_client"].get(f"{URL}{hold.pk}/").status_code == 200


# =============================================================================
# 4. САХТАН — FK-и объект низ доира мехоҳад
# =============================================================================
def test_hold_on_a_unit_of_a_foreign_project_is_rejected(scene):
    """Хониш баста, вале НАВИШТАН кушода — ҳамон намунаи ``budget-lines``.

    Бе доира дар САТҲИ МАЙДОН агенти маҳдуд объекти лоиҳаи бегонаро банд карда
    метавонист ва он объектро барои агенти ҳақиқии ҳамон лоиҳа қулф мекард
    (инварианти «як банди фаъол барои як объект»).
    """
    foreign_unit = scene["free_unit_b"]
    response = scene["scoped_client"].post(
        URL,
        {
            "unit": str(foreign_unit.pk),
            "contact": str(scene["contact"].pk),
            "expected_version": foreign_unit.row_version,
        },
        format="json",
    )
    assert response.status_code == 400, response.data
    assert "unit" in str(response.data)
    assert not Reservation.objects.filter(unit=foreign_unit).exists()


def test_hold_on_a_unit_of_the_assigned_project_still_works(scene):
    """Роҳи муқаррарӣ бояд зинда монад — вагарна ислоҳ модулро мекушт."""
    own_unit = scene["free_unit_a"]
    response = scene["scoped_client"].post(
        URL,
        {
            "unit": str(own_unit.pk),
            "contact": str(scene["contact"].pk),
            "expected_version": own_unit.row_version,
        },
        format="json",
    )
    assert response.status_code == 201, response.data
    assert Reservation.objects.filter(unit=own_unit).exists()
