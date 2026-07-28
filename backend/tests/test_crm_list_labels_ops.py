"""Phase 3 — майдонҳои НАМОИШИИ serializer-ҳои РӮЙХАТ (activity/showing/interest/reservation).

Камбудие, ки ин файл мебандад: serializer-и рӯйхат ҳамаи FK-ҳоро ҳамчун UUID-и
ХОМ бармегардонд. Дар натиҷа ҷадвали frontend ду роҳи бад дошт — ё UUID нишон
диҳад (барои корбар бемаъно), ё барои ҳар сатр дархости иловагӣ фиристад (N+1).
Ҳарду роҳ ғалат аст, зеро маълумот АЛЛАКАЙ бор шудааст: queryset-и viewset
relation-ҳоро ``select_related`` мекунад.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад:

1. **Қимат, на UUID.** Ҳар майдони нав дар ҷавоб ҳаст ва матни ДУРУСТ дорад.
2. **FK-и NULL -> сатри холӣ.** ``default=""`` ба ҷои ``null`` меояд, то клиент
   барои ҳар сутун санҷиши иловагӣ нанависад.
3. **БУҶЕТИ QUERY.** Рӯйхати 1-сатра ва 20-сатра ҲАМОН шумораи query медиҳанд.
   Ин тест бе «санҷиши санҷиш» бемаъно мебуд, бинобар ин
   ``test_query_budget_guard_detects_missing_select_related`` муваққатан
   ``select_related``-ро мебардорад ва исбот мекунад, ки шумора воқеан меафзояд.
4. **Изолятсияи tenant.** Майдони намоишӣ роҳи нави дарзи маълумот НЕСТ.
5. **``/crm/meta/enums/``.** ``CRMAttachmentType`` дар реестр аст — вагарна
   frontend матни навъҳои замимаро hardcode мекард.
6. **Қарордоди НАВИШТ бетағйир.** Serializer-и detail ва write ягон майдони нав
   нагирифтанд: ҳамаи иловаҳо ТАНҲО дар serializer-и рӯйхатанд.

URL-ҳо аз URLconf-и ВОҚЕИИ лоиҳа гирифта мешаванд — ``pytest.mark.urls``-и
хусусӣ истифода намешавад, вагарна васли router санҷида намемонд.
"""

from __future__ import annotations

import uuid
from datetime import timedelta
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.crm import meta as crm_meta
from apps.crm.attachment_models import CRMAttachmentType
from apps.crm.models import (
    ActivityType,
    CRMActivity,
    CRMContact,
    DealStage,
    Lead,
    Opportunity,
    PropertyShowing,
    UnitInterest,
)
from apps.crm.serializers_activities import (
    ActivityCreateSerializer,
    ActivitySerializer,
    ActivityUpdateSerializer,
)
from apps.crm.serializers_interests import (
    UnitInterestCreateSerializer,
    UnitInterestSerializer,
    UnitInterestUpdateSerializer,
)
from apps.crm.serializers_showings import (
    ShowingCreateSerializer,
    ShowingSerializer,
    ShowingUpdateSerializer,
)
from apps.crm.services_opportunities import ensure_system_deal_stages
from apps.crm.views_interests import UnitInterestViewSet
from apps.projects.models import Project
from apps.properties.models import Building, Unit
from apps.reservations import services as reservation_services
from apps.reservations.serializers import HoldCreateSerializer, ReservationSerializer

pytestmark = pytest.mark.django_db

ACTIVITIES_URL = "/api/v1/crm/activities/"
SHOWINGS_URL = "/api/v1/crm/showings/"
INTERESTS_URL = "/api/v1/crm/unit-interests/"
RESERVATIONS_URL = "/api/v1/reservations/"
LEADS_URL = "/api/v1/crm/leads/"
OPPORTUNITIES_URL = "/api/v1/crm/opportunities/"
CONTACTS_URL = "/api/v1/crm/contacts/"
ENUMS_URL = "/api/v1/crm/meta/enums/"

#: Ҳар рӯйхате, ки сутуни «Агент» дорад -> номи майдони он.
AGENT_LABEL_FIELDS = {
    LEADS_URL: "assigned_to_name",
    OPPORTUNITIES_URL: "assigned_to_name",
    CONTACTS_URL: "assigned_to_name",
    ACTIVITIES_URL: "assigned_to_name",
    SHOWINGS_URL: "agent_name",
    RESERVATIONS_URL: "agent_name",
}

#: ``uq_crm_contact_company_phone`` ва ``uq_unit_building_number`` такрорро манъ
#: мекунанд — ҳар объекти тест рақами худро мегирад.
_SEQ = {"phone": 0, "project": 0}

#: Шумораи сатрҳои «саҳифаи пур» барои буҷети query. Аз ``PAGE_SIZE`` (25) хурд
#: аст, то ҳамаи сатрҳо дар ЯК саҳифа монанд — вагарна тест на N+1, балки
#: пагинацияро месанҷид.
BULK_ROWS = 20


# --- ёридиҳандаҳо ------------------------------------------------------------
def _contact(company, *, display_name="Тест Муштарӣ"):
    _SEQ["phone"] += 1
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Тест",
        last_name="Муштарӣ",
        display_name=display_name,
        primary_phone=f"99296000{_SEQ['phone']:04d}",
    )


def _project(company, *, name="Боғи Ирам"):
    _SEQ["project"] += 1
    tag = f"P{_SEQ['project']}"
    project = Project.objects.create(company=company, name=name, code=tag)
    building = Building.objects.create(company=company, project=project, name=tag, code=tag)
    return project, building


def _unit(company, *, project=None, building=None, number="12A"):
    if project is None or building is None:
        project, building = _project(company)
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=number,
        status=Unit.Status.AVAILABLE,
        currency="TJS",
        base_price=Decimal("100000.00"),
        discount_amount=Decimal("0.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


def _lead(company, *, contact=None, title="Дархости кв. 12A"):
    return Lead.objects.create(
        company=company,
        contact=contact or _contact(company),
        status=Lead.Status.QUALIFIED,
        title=title,
        currency="TJS",
    )


def _opportunity(company, *, contact=None, lead=None, title="Deal-и кв. 12A"):
    ensure_system_deal_stages(company)
    stage = DealStage.objects.get(company=company, code=DealStage.Code.NEW)
    return Opportunity.objects.create(
        company=company,
        lead=lead,
        contact=contact or (lead.contact if lead is not None else _contact(company)),
        stage=stage,
        status=Opportunity.Status.OPEN,
        title=title,
        currency="TJS",
        stage_entered_at=timezone.now(),
    )


def _activity_type(company, *, code=ActivityType.Code.CALL, name="Занги телефонӣ"):
    activity_type, _created = ActivityType.objects.get_or_create(
        company=company, code=code, defaults={"name": name}
    )
    return activity_type


def _activity(company, **extra):
    return CRMActivity.objects.create(
        company=company,
        activity_type=extra.pop("activity_type", None) or _activity_type(company),
        subject=extra.pop("subject", "Занги аввал"),
        **extra,
    )


def _slot(offset_hours: int = 1):
    start = timezone.now() + timedelta(hours=offset_hours)
    return start, start + timedelta(hours=1)


def _showing(company, *, contact=None, unit=None, **extra):
    start, end = _slot(extra.pop("offset_hours", 1))
    return PropertyShowing.objects.create(
        company=company,
        contact=contact if contact is not None else _contact(company),
        unit=unit if unit is not None else _unit(company),
        scheduled_start=start,
        scheduled_end=end,
        **extra,
    )


def _interest(company, *, contact=None, unit=None, **extra):
    return UnitInterest.objects.create(
        company=company,
        contact=contact if contact is not None else _contact(company),
        unit=unit if unit is not None else _unit(company),
        **extra,
    )


def _hold(company, *, unit, contact, actor):
    return reservation_services.create_hold(
        company=company,
        unit=unit,
        contact=contact,
        actor=actor,
        expected_unit_version=unit.row_version,
    )


def _agent(make_user, email="agent-labels@example.com"):
    """Корбари дорои НОМ — вагарна ``full_name`` холӣ мешуд ва тест бемаъно."""
    return make_user(email, first_name="Алишер", last_name="Раҳимов")


def _rows(response):
    return response.json()["results"]


def _count_list_queries(client, url) -> int:
    """Шумораи query-и ЯК дархости рӯйхат — аз ``DEBUG`` новобаста."""
    with CaptureQueriesContext(connection) as captured:
        response = client.get(url)
        assert response.status_code == 200, response.json()
    return len(captured)


# =============================================================================
# A) CRMActivity — матни намоиш дар рӯйхат
# =============================================================================
def test_activity_list_returns_display_labels(make_company, auth_client, make_user):
    """Ҳар майдони нави рӯйхат матни ДУРУСТ дорад — на UUID."""
    company, owner, _ = make_company("Acme", slug="acme")
    agent = _agent(make_user)
    contact = _contact(company, display_name="Фирӯз Назаров")
    lead = _lead(company, contact=contact, title="Дархости кв. 12A")
    opportunity = _opportunity(company, contact=contact, lead=lead, title="Deal-и кв. 12A")
    _activity(
        company,
        activity_type=_activity_type(company, name="Занги телефонӣ"),
        contact=contact,
        lead=lead,
        opportunity=opportunity,
        assigned_to=agent,
    )
    resp = auth_client(owner, company).get(ACTIVITIES_URL)
    assert resp.status_code == 200, resp.json()
    row = _rows(resp)[0]
    assert row["activity_type_name"] == "Занги телефонӣ"
    assert row["contact_name"] == "Фирӯз Назаров"
    assert row["assigned_to_name"] == "Алишер Раҳимов"
    assert row["lead_title"] == "Дархости кв. 12A"
    assert row["opportunity_title"] == "Deal-и кв. 12A"


def test_activity_list_null_relations_render_as_empty_string(make_company, auth_client):
    """FK-и холӣ сатри ХОЛӢ медиҳад, на ``null`` — клиент санҷиши иловагӣ намехоҳад.

    ``reservation_id`` пур мешавад, зеро ``ck_crm_activity_has_link`` фаъолияти
    комилан «беватан»-ро иҷозат намедиҳад — вале ҳамаи FK-ҳои намоишӣ холианд.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    _activity(
        company,
        contact=None,
        lead=None,
        opportunity=None,
        assigned_to=None,
        reservation_id=uuid.uuid4(),
    )
    resp = auth_client(owner, company).get(ACTIVITIES_URL)
    assert resp.status_code == 200, resp.json()
    row = _rows(resp)[0]
    for field in ("contact_name", "assigned_to_name", "lead_title", "opportunity_title"):
        assert row[field] == "", field


def test_activity_list_keeps_raw_ids_next_to_labels(make_company, auth_client):
    """Матн ID-ро ИВАЗ намекунад — ҳарду мемонанд, вагарна пайванди ҷадвал мешикаст."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company, display_name="Фирӯз Назаров")
    activity = _activity(company, contact=contact)
    resp = auth_client(owner, company).get(ACTIVITIES_URL)
    row = _rows(resp)[0]
    assert row["contact"] == str(contact.id)
    assert row["activity_type"] == str(activity.activity_type_id)


# =============================================================================
# B) PropertyShowing — матни намоиш дар рӯйхат
# =============================================================================
def test_showing_list_returns_display_labels(make_company, auth_client, make_user):
    """``project_name`` аз роҳи ``unit.project`` меояд — ҳамон як join."""
    company, owner, _ = make_company("Acme", slug="acme")
    agent = _agent(make_user)
    contact = _contact(company, display_name="Фирӯз Назаров")
    project, building = _project(company, name="Боғи Ирам")
    unit = _unit(company, project=project, building=building, number="12A")
    opportunity = _opportunity(company, contact=contact, title="Deal-и кв. 12A")
    _showing(
        company,
        contact=contact,
        unit=unit,
        opportunity=opportunity,
        assigned_agent=agent,
    )
    resp = auth_client(owner, company).get(SHOWINGS_URL)
    assert resp.status_code == 200, resp.json()
    row = _rows(resp)[0]
    assert row["contact_name"] == "Фирӯз Назаров"
    assert row["unit_number"] == "12A"
    assert row["project_name"] == "Боғи Ирам"
    assert row["agent_name"] == "Алишер Раҳимов"
    assert row["opportunity_title"] == "Deal-и кв. 12A"
    # UUID-и лоиҳа низ мемонад — филтр ва пайванд ба он такя мекунанд.
    assert row["project"] == str(project.id)


def test_showing_list_null_relations_render_as_empty_string(make_company, auth_client):
    """``assigned_agent``/``opportunity``-и холӣ сатри холӣ медиҳанд."""
    company, owner, _ = make_company("Acme", slug="acme")
    _showing(company, opportunity=None, assigned_agent=None)
    resp = auth_client(owner, company).get(SHOWINGS_URL)
    assert resp.status_code == 200, resp.json()
    row = _rows(resp)[0]
    assert row["agent_name"] == ""
    assert row["opportunity_title"] == ""


# =============================================================================
# C) UnitInterest — матни намоиш дар рӯйхат
# =============================================================================
def test_interest_list_returns_display_labels(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company, display_name="Фирӯз Назаров")
    project, building = _project(company, name="Боғи Ирам")
    unit = _unit(company, project=project, building=building, number="12A")
    lead = _lead(company, contact=contact, title="Дархости кв. 12A")
    opportunity = _opportunity(company, contact=contact, lead=lead, title="Deal-и кв. 12A")
    _interest(company, contact=contact, unit=unit, lead=lead, opportunity=opportunity)
    resp = auth_client(owner, company).get(INTERESTS_URL)
    assert resp.status_code == 200, resp.json()
    row = _rows(resp)[0]
    assert row["contact_name"] == "Фирӯз Назаров"
    assert row["unit_number"] == "12A"
    assert row["project_name"] == "Боғи Ирам"
    assert row["lead_title"] == "Дархости кв. 12A"
    assert row["opportunity_title"] == "Deal-и кв. 12A"
    assert row["project"] == str(project.id)


def test_interest_list_null_relations_render_as_empty_string(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _interest(company, lead=None, opportunity=None)
    resp = auth_client(owner, company).get(INTERESTS_URL)
    assert resp.status_code == 200, resp.json()
    row = _rows(resp)[0]
    assert row["lead_title"] == ""
    assert row["opportunity_title"] == ""


# =============================================================================
# D) Reservation — матни намоиш дар рӯйхат
# =============================================================================
def test_reservation_list_returns_display_labels(make_company, auth_client, make_user):
    """``agent_name`` аз ``assigned_to`` меояд — он ҳамон касест, ки бандро гузошт."""
    company, owner, _ = make_company("Acme", slug="acme")
    agent = _agent(make_user)
    contact = _contact(company, display_name="Фирӯз Назаров")
    project, building = _project(company, name="Боғи Ирам")
    unit = _unit(company, project=project, building=building, number="12A")
    reservation = _hold(company, unit=unit, contact=contact, actor=agent)
    resp = auth_client(owner, company).get(RESERVATIONS_URL)
    assert resp.status_code == 200, resp.json()
    row = _rows(resp)[0]
    assert row["reservation_number"] == reservation.reservation_number
    assert row["contact_name"] == "Фирӯз Назаров"
    assert row["unit_number"] == "12A"
    assert row["project_name"] == "Боғи Ирам"
    assert row["agent_name"] == "Алишер Раҳимов"


def test_reservation_list_null_agent_renders_as_empty_string(make_company, auth_client):
    """``assigned_to``-и холӣ сатри холӣ медиҳад, на ``null``."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    reservation = _hold(company, unit=_unit(company), contact=contact, actor=owner)
    reservation.assigned_to = None
    reservation.save(update_fields=["assigned_to"])
    resp = auth_client(owner, company).get(RESERVATIONS_URL)
    assert resp.status_code == 200, resp.json()
    assert _rows(resp)[0]["agent_name"] == ""


# =============================================================================
# D2) Сутуни «Агент» дар ҲАМАИ рӯйхатҳо ЯК хел ҳисоб мешавад
# =============================================================================
def test_agent_label_is_identical_in_every_list(make_company, auth_client, make_user):
    """Корбари ҳанӯз профилпуркарданашуда дар ҲЕҶ рӯйхат холӣ намемонад.

    Ин ҳолати ҳаррӯза аст: одам бо даъватнома тавассути email ба система дароварда
    мешавад ва ``first_name``/``last_name`` то муддате холӣ мемонанд.
    ``CharField(source="...full_name")`` дар чунин ҳолат сатри ХОЛӢ медиҳад —
    яъне ҷадвал «таъиннашуда»-ро аз «таъиншуда, вале беном»-ро фарқ карда
    наметавонад. ``UserNameField`` бошад ба ``email`` бармегардад, ҳамон тавре
    ки ``analytics_crm.agents`` мекунад. Ин тест ҳамон як мантиқро дар ҳамаи
    шаш рӯйхат мустаҳкам мекунад, то ҳар рӯйхати нав аз нусхабардорӣ халос шавад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    nameless = make_user("nameless@example.com")
    assert nameless.full_name == "", "тест танҳо барои корбари БЕНОМ маъно дорад"

    contact = _contact(company)
    contact.assigned_to = nameless
    contact.save(update_fields=["assigned_to"])
    lead = _lead(company, contact=contact)
    lead.assigned_to = nameless
    lead.save(update_fields=["assigned_to"])
    opportunity = _opportunity(company, contact=contact, lead=lead)
    opportunity.assigned_to = nameless
    opportunity.save(update_fields=["assigned_to"])
    _activity(company, contact=contact, assigned_to=nameless)
    _showing(company, contact=contact, assigned_agent=nameless)
    unit = _unit(company)
    _hold(company, unit=unit, contact=contact, actor=nameless)

    client = auth_client(owner, company)
    labels = {}
    for url, field in AGENT_LABEL_FIELDS.items():
        resp = client.get(url)
        assert resp.status_code == 200, resp.json()
        labels[url] = _rows(resp)[0][field]

    assert set(labels.values()) == {"nameless@example.com"}, labels


# =============================================================================
# E) Буҷети query — 1 сатр ва 20 сатр ҲАМОН шумора
# =============================================================================
def _seed_activities(company, count):
    contact = _contact(company)
    lead = _lead(company, contact=contact)
    opportunity = _opportunity(company, contact=contact, lead=lead)
    activity_type = _activity_type(company)
    for _index in range(count):
        _activity(
            company,
            activity_type=activity_type,
            contact=_contact(company),
            lead=lead,
            opportunity=opportunity,
        )


def _seed_showings(company, count):
    project, building = _project(company)
    opportunity = _opportunity(company)
    for index in range(count):
        _showing(
            company,
            contact=_contact(company),
            unit=_unit(company, project=project, building=building, number=f"S{index}"),
            opportunity=opportunity,
            offset_hours=index + 1,
        )


def _seed_interests(company, count):
    project, building = _project(company)
    lead = _lead(company)
    for index in range(count):
        _interest(
            company,
            contact=_contact(company),
            unit=_unit(company, project=project, building=building, number=f"I{index}"),
            lead=lead,
        )


def _seed_reservations(company, count, actor):
    project, building = _project(company)
    for index in range(count):
        _hold(
            company,
            unit=_unit(company, project=project, building=building, number=f"R{index}"),
            contact=_contact(company),
            actor=actor,
        )


@pytest.mark.parametrize(
    ("url", "seed"),
    [
        (ACTIVITIES_URL, _seed_activities),
        (SHOWINGS_URL, _seed_showings),
        (INTERESTS_URL, _seed_interests),
    ],
)
def test_crm_list_query_budget_is_flat(make_company, auth_client, url, seed):
    """Саҳифаи 20-сатра ҳамон қадар query мехоҳад, ки саҳифаи 1-сатра.

    Маҳз ин ягона тестест, ки камбудии N+1-и майдонҳои намоиширо мебандад:
    санҷиши «майдон ҳаст ва дуруст аст» ҳатто бо 20 дархости иловагӣ мегузашт.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    seed(company, 1)
    one_row = _count_list_queries(client, url)
    seed(company, BULK_ROWS - 1)
    many_rows = _count_list_queries(client, url)
    assert many_rows == one_row, f"{url}: {one_row} -> {many_rows}"


def test_reservation_list_query_budget_is_flat(make_company, auth_client, make_user):
    """Ҳамон буҷет барои банд — ``assigned_to`` низ дар ``select_related`` аст."""
    company, owner, _ = make_company("Acme", slug="acme")
    agent = _agent(make_user)
    client = auth_client(owner, company)
    _seed_reservations(company, 1, agent)
    one_row = _count_list_queries(client, RESERVATIONS_URL)
    _seed_reservations(company, BULK_ROWS - 1, agent)
    many_rows = _count_list_queries(client, RESERVATIONS_URL)
    assert many_rows == one_row


def test_query_budget_guard_detects_missing_select_related(make_company, auth_client, monkeypatch):
    """САНҶИШИ САНҶИШ: бе ``select_related`` буҷет воқеан меафзояд.

    Бе ин тест кафолати боло «ҳамеша сабз» буда метавонист — масалан агар
    serializer майдонҳои намоиширо умуман нахонад. Ин ҷо ``select_related``
    МУВАҚҚАТАН бардошта мешавад ва интизор меравад, ки шумораи query бо
    афзоиши сатрҳо боло равад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    monkeypatch.setattr(UnitInterestViewSet, "queryset", UnitInterest.objects.all())
    _seed_interests(company, 1)
    one_row = _count_list_queries(client, INTERESTS_URL)
    _seed_interests(company, BULK_ROWS - 1)
    many_rows = _count_list_queries(client, INTERESTS_URL)
    assert many_rows > one_row


# =============================================================================
# F) Изолятсияи tenant — майдони намоишӣ роҳи нави дарз нест
# =============================================================================
@pytest.mark.parametrize(
    ("url", "label_field"),
    [
        (ACTIVITIES_URL, "contact_name"),
        (SHOWINGS_URL, "contact_name"),
        (INTERESTS_URL, "contact_name"),
    ],
)
def test_crm_list_labels_never_cross_tenant(make_company, auth_client, url, label_field):
    """Ширкати A танҳо матни ХУДРО мебинад; сатри ширкати B умуман нест."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    contact_a = _contact(company_a, display_name="Муштарии Alpha")
    contact_b = _contact(company_b, display_name="Муштарии Beta")
    if url == ACTIVITIES_URL:
        _activity(company_a, contact=contact_a)
        _activity(company_b, contact=contact_b)
    elif url == SHOWINGS_URL:
        _showing(company_a, contact=contact_a)
        _showing(company_b, contact=contact_b)
    else:
        _interest(company_a, contact=contact_a)
        _interest(company_b, contact=contact_b)
    resp = auth_client(owner_a, company_a).get(url)
    assert resp.status_code == 200, resp.json()
    labels = [row[label_field] for row in _rows(resp)]
    assert labels == ["Муштарии Alpha"]


def test_reservation_list_labels_never_cross_tenant(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    _hold(
        company_a,
        unit=_unit(company_a),
        contact=_contact(company_a, display_name="Муштарии Alpha"),
        actor=owner_a,
    )
    _hold(
        company_b,
        unit=_unit(company_b),
        contact=_contact(company_b, display_name="Муштарии Beta"),
        actor=owner_b,
    )
    resp = auth_client(owner_a, company_a).get(RESERVATIONS_URL)
    assert resp.status_code == 200, resp.json()
    assert [row["contact_name"] for row in _rows(resp)] == ["Муштарии Alpha"]


# =============================================================================
# G) ``/crm/meta/enums/`` — ``CRMAttachmentType`` дар реестр
# =============================================================================
def test_meta_registry_contains_attachment_type():
    """Реестр ҳамон синфи МОДЕЛро нигоҳ медорад, на нусхаи қиматҳо."""
    assert crm_meta.ENUMS["CRMAttachmentType"] is CRMAttachmentType


def test_api_meta_enums_returns_attachment_type(make_company, auth_client):
    """``/crm/meta/enums/`` навъҳои замимаро бармегардонад — бе hardcode дар UI."""
    company, owner, _ = make_company("Acme", slug="acme")
    resp = auth_client(owner, company).get(ENUMS_URL)
    assert resp.status_code == 200, resp.json()
    items = resp.json()["enums"]["CRMAttachmentType"]
    expected = [str(value) for value, _label in CRMAttachmentType.choices]
    assert [item["value"] for item in items] == expected


def test_api_meta_attachment_type_items_have_visible_labels(make_company, auth_client):
    """Ҳар қимат матни намоёни НОХОЛӢ дорад — вагарна сутуни UI холӣ мемонд."""
    company, owner, _ = make_company("Acme", slug="acme")
    resp = auth_client(owner, company).get(ENUMS_URL)
    assert resp.status_code == 200, resp.json()
    for item in resp.json()["enums"]["CRMAttachmentType"]:
        assert set(item) == {"value", "label"}
        assert item["label"].strip()


# =============================================================================
# H) Қарордоди DETAIL ва WRITE бетағйир мондааст
# =============================================================================
#: Майдонҳои НАВ — ҳеҷ кадоми онҳо набояд ба detail ё write роҳ ёбад.
NEW_LABEL_FIELDS = frozenset(
    {
        "activity_type_name",
        "assigned_to_name",
        "lead_title",
        "opportunity_title",
        "project_name",
        "agent_name",
        "contact_name",
        "unit_number",
    }
)


@pytest.mark.parametrize(
    "serializer_class",
    [
        ActivitySerializer,
        ShowingSerializer,
        UnitInterestSerializer,
        ReservationSerializer,
        ActivityCreateSerializer,
        ActivityUpdateSerializer,
        ShowingCreateSerializer,
        ShowingUpdateSerializer,
        UnitInterestCreateSerializer,
        UnitInterestUpdateSerializer,
        HoldCreateSerializer,
    ],
)
def test_detail_and_write_serializers_have_no_label_fields(serializer_class):
    """Иловаҳо ТАНҲО дар serializer-и рӯйхатанд — қарордоди навишт даст нахӯрд."""
    assert NEW_LABEL_FIELDS.isdisjoint(set(serializer_class().fields))


def test_activity_detail_response_has_no_label_fields(make_company, auth_client):
    """Ҳамон кафолат дар қабати ТРАНСПОРТ — на танҳо дар синфи serializer."""
    company, owner, _ = make_company("Acme", slug="acme")
    activity = _activity(company, contact=_contact(company))
    resp = auth_client(owner, company).get(f"{ACTIVITIES_URL}{activity.id}/")
    assert resp.status_code == 200, resp.json()
    assert NEW_LABEL_FIELDS.isdisjoint(set(resp.json()))
