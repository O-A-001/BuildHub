"""Майдонҳои НАМОИШИИ рӯйхатҳои CRM (lead, deal, контакт).

Ҷадвали frontend бояд «Муштарӣ», «Агент», «Манбаъ», «Лоиҳа»-ро НОМ нависад, на
UUID. Барои ҳамин serializer-и РӮЙХАТ майдонҳои read-only-и ``*_name`` дорад.
Ин файл чор кафолати ҷудогонаро мебандад:

1. Ҳар майдони нав дар ҷавоб ҲАСТ ва қимати воқеиро дорад (на UUID, на ``null``).
2. FK-и холӣ сатри холӣ медиҳад — frontend набояд ``null``-ро алоҳида санҷад.
3. **Буҷети query.** Рӯйхат бо 1 сатр ва бо 20 сатр ҲАМОН шумораи query мегирад.
   Ҳадди боло кофӣ нест — маҳз МУҚОИСАи ду ченак N+1-ро мегирад: агар касе
   ``select_related``-ро аз viewset бардорад, ин тестҳо меафтанд.
4. Қарордоди DETAIL ва WRITE тағйир НАЁФТ — майдонҳои намоишӣ танҳо дар рӯйхат
   зиндагӣ мекунанд ва ба навиштан роҳ надоранд.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.common.serializers import user_display_name
from apps.crm.models import (
    CRMContact,
    DealStage,
    Lead,
    LeadSource,
    Opportunity,
    SalesTeam,
)
from apps.crm.serializers_contacts import ContactWriteSerializer
from apps.crm.serializers_leads import LeadWriteSerializer, OpportunityWriteSerializer
from apps.crm.services_opportunities import compute_weighted_value, ensure_system_deal_stages
from apps.projects.models import Project
from apps.properties.models import Building, Unit

pytestmark = [pytest.mark.django_db]

LEADS_URL = "/api/v1/crm/leads/"
OPPORTUNITIES_URL = "/api/v1/crm/opportunities/"
CONTACTS_URL = "/api/v1/crm/contacts/"

#: Ҳамаи майдонҳои намоишии нав — маҷмӯан, барои тестҳои регрессия.
LABEL_FIELDS = frozenset(
    {
        "contact_name",
        "source_name",
        "assigned_to_name",
        "team_name",
        "preferred_project_name",
        "lead_title",
        "stage_name",
        "stage_code",
        "sales_team_name",
        "primary_project_name",
        "primary_unit_number",
    }
)

#: Калидҳои ҷавоби DETAIL-и lead — қасдан ДАСТӢ навишта шудаанд.
#: Гирифтани онҳо аз худи serializer тестро бемаъно мекард: он гоҳ илова
#: кардани майдон ба serializer-и detail «интизорӣ»-ро низ иваз мекард.
LEAD_DETAIL_KEYS = frozenset(
    {
        "id",
        "contact",
        "title",
        "source",
        "source_detail",
        "campaign_reference",
        "status",
        "priority",
        "temperature",
        "assigned_to",
        "team",
        "estimated_budget_min",
        "estimated_budget_max",
        "currency",
        "preferred_project",
        "preferred_unit_type",
        "preferred_rooms_min",
        "preferred_rooms_max",
        "preferred_area_min",
        "preferred_area_max",
        "preferred_price_min",
        "preferred_price_max",
        "preferred_floor_min",
        "preferred_floor_max",
        "preferred_location",
        "preferred_features",
        "purchase_timeline",
        "financing_type",
        "first_contact_at",
        "last_contact_at",
        "next_follow_up_at",
        "qualified_at",
        "converted_at",
        "lost_at",
        "lost_reason",
        "lost_comment",
        "score",
        "archived_at",
        "created_by",
        "updated_by",
        "created_at",
        "updated_at",
        "row_version",
    }
)

#: Калидҳои ҷавоби DETAIL-и deal — низ дастӣ.
OPPORTUNITY_DETAIL_KEYS = frozenset(
    {
        "id",
        "lead",
        "contact",
        "title",
        "stage",
        "status",
        "priority",
        "assigned_to",
        "sales_team",
        "estimated_value",
        "expected_close_date",
        "probability_percent",
        "weighted_value",
        "currency",
        "primary_project",
        "primary_unit",
        "offered_price",
        "discount_type",
        "discount_value",
        "final_offered_price",
        "next_action",
        "next_action_at",
        "won_at",
        "lost_at",
        "lost_reason",
        "lost_comment",
        "external_reference",
        "stage_entered_at",
        "archived_at",
        "created_by",
        "updated_by",
        "created_at",
        "updated_at",
        "row_version",
    }
)


# --- ёридиҳандаҳо ------------------------------------------------------------
#: Телефон дар доираи ширкат ягона аст (``uq_crm_contact_company_phone``).
_SEQ = {"n": 0}


def _next() -> int:
    _SEQ["n"] += 1
    return _SEQ["n"]


def _contact(company, *, display_name="Карим Раҳимов", **extra):
    extra.setdefault("primary_phone", f"99244{_next():07d}")
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Карим",
        last_name="Раҳимов",
        display_name=display_name,
        **extra,
    )


def _source(company, *, name="Сайти ширкат"):
    return LeadSource.objects.create(company=company, code=f"src-{_next()}", name=name)


def _team(company, *, name="Дастаи марказӣ"):
    return SalesTeam.objects.create(company=company, code=f"team-{_next()}", name=name)


def _project(company, *, name="Сафедор"):
    return Project.objects.create(company=company, name=name, code=f"PRJ{_next()}")


def _unit(company, *, number="12A", project=None):
    project = project or _project(company)
    building = Building.objects.create(
        company=company, project=project, name=f"Блок {number}", code=f"B{_next()}"
    )
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=number,
        status=Unit.Status.AVAILABLE,
        base_price=Decimal("100000.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


def _stage(company, code=DealStage.Code.NEW):
    ensure_system_deal_stages(company)
    return DealStage.objects.get(company=company, code=code)


def _lead(company, **extra):
    extra.setdefault("contact", _contact(company))
    extra.setdefault("title", "Хонаи 2-хона")
    return Lead.objects.create(company=company, status=Lead.Status.NEW, **extra)


def _opportunity(company, **extra):
    extra.setdefault("contact", _contact(company))
    extra.setdefault("stage", _stage(company))
    extra.setdefault("title", "Deal-и тестӣ")
    extra.setdefault("estimated_value", Decimal("100000.00"))
    extra.setdefault("probability_percent", 40)
    extra.setdefault(
        "weighted_value",
        compute_weighted_value(extra["estimated_value"], extra["probability_percent"]),
    )
    return Opportunity.objects.create(
        company=company,
        status=Opportunity.Status.OPEN,
        stage_entered_at=timezone.now(),
        **extra,
    )


def _rows(client, url, **params):
    response = client.get(url, params)
    assert response.status_code == 200, response.json()
    return response.json()["results"]


def _first(client, url, **params):
    rows = _rows(client, url, **params)
    assert rows, "рӯйхат холӣ баргашт"
    return rows[0]


# =============================================================================
# 1) Майдонҳои намоишӣ ҳастанд ва қимати ДУРУСТ доранд
# =============================================================================
def test_lead_list_returns_names_not_uuids(make_company, auth_client, make_user):
    """*** Ҳар FK-и ҷадвали lead ҳамроҳи номи худ меояд. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    agent = make_user(email="agent@example.com", first_name="Нодира", last_name="Раҳимова")
    lead = _lead(
        company,
        contact=_contact(company, display_name="Карим Раҳимов"),
        source=_source(company, name="Сайти ширкат"),
        team=_team(company, name="Дастаи марказӣ"),
        assigned_to=agent,
        preferred_project=_project(company, name="Сафедор"),
    )

    row = _first(auth_client(owner, company), LEADS_URL)

    assert row["id"] == str(lead.id)
    assert row["contact_name"] == "Карим Раҳимов"
    assert row["source_name"] == "Сайти ширкат"
    assert row["assigned_to_name"] == "Нодира Раҳимова"
    assert row["team_name"] == "Дастаи марказӣ"
    assert row["preferred_project_name"] == "Сафедор"
    # ID-ҳои хом низ дар ҷои худ мемонанд — қарордоди кӯҳна нашикастааст.
    assert row["contact"] == str(lead.contact_id)
    assert row["assigned_to"] == str(agent.id)


def test_opportunity_list_returns_names_not_uuids(make_company, auth_client, make_user):
    """*** Ҳамон кафолат барои ҷадвали deal, ҳамроҳи ``stage_code``. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    agent = make_user(email="agent@example.com", first_name="Нодира", last_name="Раҳимова")
    contact = _contact(company, display_name="Карим Раҳимов")
    lead = _lead(company, contact=contact, title="Дархости хонаи 3-хона")
    stage = _stage(company)
    unit = _unit(company, number="12A")
    opportunity = _opportunity(
        company,
        contact=contact,
        lead=lead,
        stage=stage,
        assigned_to=agent,
        sales_team=_team(company, name="Дастаи марказӣ"),
        primary_project=unit.project,
        primary_unit=unit,
    )

    row = _first(auth_client(owner, company), OPPORTUNITIES_URL)

    assert row["id"] == str(opportunity.id)
    assert row["contact_name"] == "Карим Раҳимов"
    assert row["lead_title"] == "Дархости хонаи 3-хона"
    # `stage.name`-и ХОМ ҚАСДАН холист: номи марҳилаи СИСТЕМАВӢ дар пойгоҳ
    # нигоҳ дошта намешавад, вагарна матни англисӣ дар сатр яхбаста мемонд ва
    # ширкати тоҷикӣ «New» медид. Матн ҳангоми намоиш аз ҷадвали `crm.meta`
    # ҳал мешавад.
    #
    # Муқоиса бо `stage.name` ин ҷо тестро СУСТ мекард: сатри холӣ ба сатри
    # холӣ баробар аст, яъне маҳз ҳамон камбудие, ки ин файл бояд бигирад,
    # хомӯшона мегузашт.
    assert row["stage_name"] == "Нав"
    assert row["stage_code"] == stage.code
    assert row["assigned_to_name"] == "Нодира Раҳимова"
    assert row["sales_team_name"] == "Дастаи марказӣ"
    assert row["primary_project_name"] == unit.project.name
    assert row["primary_unit_number"] == "12A"


def test_contact_list_returns_assigned_to_name(make_company, auth_client, make_user):
    """*** Сутуни «Агент»-и ҷадвали контакт ном мегирад. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    agent = make_user(email="agent@example.com", first_name="Нодира", last_name="Раҳимова")
    _contact(company, display_name="Карим Раҳимов", assigned_to=agent)

    row = _first(auth_client(owner, company), CONTACTS_URL)

    assert row["display_name"] == "Карим Раҳимов"
    assert row["assigned_to_name"] == "Нодира Раҳимова"
    assert row["assigned_to"] == str(agent.id)


def test_agent_name_falls_back_to_email(make_company, auth_client, make_user):
    """Корбари бе ном/насаб бо email намоиш меёбад — ҳамон мантиқи ҳисобот.

    ``AgentRefSerializer`` низ маҳз ҳаминро мекунад; агар ин ҷо сатри холӣ
    бармегашт, ҳамон одам дар ду экран ду хел менамуд.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    nameless = make_user(email="nameless@example.com")
    _lead(company, assigned_to=nameless)

    row = _first(auth_client(owner, company), LEADS_URL)

    assert row["assigned_to_name"] == "nameless@example.com"
    assert user_display_name(nameless) == "nameless@example.com"


# =============================================================================
# 2) FK-и холӣ -> сатри холӣ (на ``null``, на хато)
# =============================================================================
def test_lead_list_empty_relations_are_empty_strings(make_company, auth_client):
    """*** ``None`` ба ``""`` табдил меёбад — frontend санҷиши иловагӣ намехоҳад. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    _lead(company)  # source/team/assigned_to/preferred_project — ҳама NULL

    row = _first(auth_client(owner, company), LEADS_URL)

    for field in ("source_name", "assigned_to_name", "team_name", "preferred_project_name"):
        assert row[field] == "", field
        assert row[field] is not None, field
    # Худи FK-ҳо ҳамоно ``null`` мемонанд — ин қарордоди кӯҳна аст.
    assert row["source"] is None
    assert row["assigned_to"] is None


def test_opportunity_list_empty_relations_are_empty_strings(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _opportunity(company)  # lead/assigned_to/sales_team/primary_* — ҳама NULL

    row = _first(auth_client(owner, company), OPPORTUNITIES_URL)

    for field in (
        "lead_title",
        "assigned_to_name",
        "sales_team_name",
        "primary_project_name",
        "primary_unit_number",
    ):
        assert row[field] == "", field
    # ``stage`` майдони ҳатмист — номи он ҳамеша ҳаст.
    assert row["stage_name"]
    assert row["stage_code"]


def test_contact_list_empty_assignee_is_empty_string(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _contact(company)

    row = _first(auth_client(owner, company), CONTACTS_URL)

    assert row["assigned_to_name"] == ""
    assert row["assigned_to"] is None


# =============================================================================
# 3) Буҷети query — ҳимояи N+1
# =============================================================================
def _count_queries(client, url) -> int:
    """Шумораи query-и як дархости рӯйхат (бо гармкунии қаблӣ)."""
    client.get(url)  # гармкунӣ: кэши иҷозат/схема ба ченак наафтад
    with CaptureQueriesContext(connection) as captured:
        response = client.get(url)
    assert response.status_code == 200, response.json()
    return len(captured)


def _assert_flat(client, url, make_row, *, first=1, then=20):
    """Шумораи query бо ``first`` ва бо ``then`` сатр бояд ЯКХЕЛА бошад."""
    for _ in range(first):
        make_row()
    small = _count_queries(client, url)
    for _ in range(then - first):
        make_row()
    large = _count_queries(client, url)
    assert small == large, f"{url}: {first} сатр -> {small} query, {then} сатр -> {large}"


def test_lead_list_query_count_does_not_grow(make_company, auth_client, make_user):
    """*** N+1-и ҷадвали lead. Ҳар сатр FK-ҳои ХУДРО дорад. ***"""
    company, owner, _ = make_company("Acme", slug="acme")

    def make_row():
        _lead(
            company,
            source=_source(company),
            team=_team(company),
            assigned_to=make_user(),
            preferred_project=_project(company),
        )

    _assert_flat(auth_client(owner, company), LEADS_URL, make_row)


def test_opportunity_list_query_count_does_not_grow(make_company, auth_client, make_user):
    company, owner, _ = make_company("Acme", slug="acme")

    def make_row():
        unit = _unit(company, number=f"U{_next()}")
        _opportunity(
            company,
            lead=_lead(company),
            assigned_to=make_user(),
            sales_team=_team(company),
            primary_project=unit.project,
            primary_unit=unit,
        )

    _assert_flat(auth_client(owner, company), OPPORTUNITIES_URL, make_row)


def test_contact_list_query_count_does_not_grow(make_company, auth_client, make_user):
    company, owner, _ = make_company("Acme", slug="acme")

    def make_row():
        _contact(company, assigned_to=make_user())

    _assert_flat(auth_client(owner, company), CONTACTS_URL, make_row)


def test_contact_duplicates_query_count_does_not_grow(make_company, auth_client, make_user):
    """``duplicates`` ҳамон ``ContactListSerializer``-ро истифода мебарад.

    Queryset-и он аз ``find_duplicates`` меояд, на аз ``get_queryset``, бинобар
    ин ``select_related`` бояд маҳз дар худи action бошад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    phone = f"99255{_next():07d}"
    target = _contact(company, primary_phone=phone, assigned_to=make_user())
    url = f"{CONTACTS_URL}{target.id}/duplicates/"

    def make_row():
        # Ҳамон телефон -> ҳамаи ин контактҳо дубликати ``target`` мешаванд.
        CRMContact.objects.create(
            company=company,
            contact_type=CRMContact.ContactType.PERSON,
            first_name="Дубл",
            last_name=str(_next()),
            display_name=f"Дубл {_next()}",
            secondary_phone=phone,
            assigned_to=make_user(),
        )

    _assert_flat(auth_client(owner, company), url, make_row)


# =============================================================================
# 4) Изолятсияи tenant
# =============================================================================
def test_labels_never_leak_across_companies(make_company, auth_client, make_user):
    """*** Номи ширкати дигар ҳеҷ гоҳ дар ``*_name`` пайдо намешавад. ***"""
    company_a, owner_a, _ = make_company("Acme", slug="acme")
    company_b, owner_b, _ = make_company("Beta", slug="beta")

    agent_b = make_user(email="beta-agent@example.com", first_name="Бето", last_name="Агент")
    _lead(
        company_b,
        contact=_contact(company_b, display_name="Муштарии Бето"),
        source=_source(company_b, name="Манбаи Бето"),
        team=_team(company_b, name="Дастаи Бето"),
        assigned_to=agent_b,
        preferred_project=_project(company_b, name="Лоиҳаи Бето"),
    )
    _lead(
        company_a,
        contact=_contact(company_a, display_name="Муштарии Акме"),
        source=_source(company_a, name="Манбаи Акме"),
    )

    response = auth_client(owner_a, company_a).get(LEADS_URL)
    assert response.status_code == 200, response.json()
    body = response.content.decode()
    rows = response.json()["results"]

    assert len(rows) == 1
    assert rows[0]["contact_name"] == "Муштарии Акме"
    for leaked in ("Муштарии Бето", "Манбаи Бето", "Дастаи Бето", "Лоиҳаи Бето", "Бето Агент"):
        assert leaked not in body, leaked

    # Ва ҳамон санҷиш аз тарафи муқобил — рӯйхати Бето Акмеро намебинад.
    other = auth_client(owner_b, company_b).get(LEADS_URL)
    assert other.status_code == 200, other.json()
    assert "Муштарии Акме" not in other.content.decode()


def test_contact_labels_never_leak_across_companies(make_company, auth_client, make_user):
    company_a, owner_a, _ = make_company("Acme", slug="acme")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")

    _contact(
        company_b,
        display_name="Муштарии Бето",
        assigned_to=make_user(email="beta@example.com", first_name="Бето", last_name="Агент"),
    )
    _contact(company_a, display_name="Муштарии Акме")

    response = auth_client(owner_a, company_a).get(CONTACTS_URL)
    assert response.status_code == 200, response.json()
    assert "Бето" not in response.content.decode()


# =============================================================================
# 5) Регрессия: DETAIL ва WRITE тағйир НАЁФТААНД
# =============================================================================
def test_lead_detail_contract_is_unchanged(make_company, auth_client, make_user):
    """*** Майдонҳои намоишӣ танҳо дар РӮЙХАТанд — detail ҳамон аст. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company, assigned_to=make_user(), source=_source(company))

    response = auth_client(owner, company).get(f"{LEADS_URL}{lead.id}/")
    assert response.status_code == 200, response.json()
    body = response.json()

    assert set(body) == LEAD_DETAIL_KEYS
    assert not (LABEL_FIELDS & set(body))


def test_opportunity_detail_contract_is_unchanged(make_company, auth_client, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company, assigned_to=make_user())

    response = auth_client(owner, company).get(f"{OPPORTUNITIES_URL}{opportunity.id}/")
    assert response.status_code == 200, response.json()
    body = response.json()

    assert set(body) == OPPORTUNITY_DETAIL_KEYS
    assert not (LABEL_FIELDS & set(body))


def test_contact_detail_contract_is_unchanged(make_company, auth_client, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company, assigned_to=make_user())

    response = auth_client(owner, company).get(f"{CONTACTS_URL}{contact.id}/")
    assert response.status_code == 200, response.json()
    body = response.json()

    assert "assigned_to" in body
    assert not (LABEL_FIELDS & set(body))
    # Ниқобкунӣ ҳамоно кор мекунад — майдони нав ба он дахл накардааст.
    assert "sensitive_masked" in body


def test_write_serializers_have_no_label_fields():
    """*** Қарордоди НАВИШТАН бетағйир: ``*_name`` майдони вуруд нест. ***"""
    for serializer_class in (
        LeadWriteSerializer,
        OpportunityWriteSerializer,
        ContactWriteSerializer,
    ):
        names = set(serializer_class().fields)
        assert not (LABEL_FIELDS & names), serializer_class.__name__


def test_create_ignores_label_fields(make_company, auth_client):
    """Калиди намоишӣ дар бадани POST хомӯшона партофта мешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company, display_name="Карим Раҳимов")
    client = auth_client(owner, company)

    response = client.post(
        LEADS_URL,
        {
            "contact": str(contact.id),
            "title": "Lead-и нав",
            "currency": "TJS",
            "contact_name": "ҳакер",
            "assigned_to_name": "ҳакер",
        },
        format="json",
    )

    assert response.status_code == 201, response.json()
    assert set(response.json()) == LEAD_DETAIL_KEYS
    lead = Lead.objects.get(pk=response.json()["id"])
    assert lead.contact_id == contact.id
    assert lead.assigned_to_id is None
