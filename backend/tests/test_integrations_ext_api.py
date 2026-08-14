"""Phase 12 §W1-A — доменҳои ТИҶОРАТИИ ``/api/ext/v1/``.

Ин файл на «фаъолияти» endpoint-ҳо, балки ҚАРОРДОДи оммавии онҳоро месанҷад:

* доира воқеан қулф аст (бе scope → 403, на «холӣ»);
* ширкати бегона ``404`` мегирад, на ``403``;
* рӯйхати САФЕДи майдонҳо ошкор аст — ``created_by``, ёддошти дохилӣ ва
  нархи харид бо НОМ ғоиб буданашон санҷида мешавад;
* курсор кор мекунад ва ``?limit=`` ҳадди сахт дорад;
* ``updated_since`` барои синхронизатсияи инкременталӣ дуруст мебурад;
* параметри номаълум ``400`` аст, на хомӯшӣ;
* ``POST /crm/leads/`` идемпотент аст;
* буҷети дархост барои ҳар рӯйхат маҳдуд аст;
* пул САТР аст, на float;
* ҳеҷ scope-и МУРДА дар реестр нест.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
from urllib.parse import quote

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.common.api.errors import ErrorCode
from apps.crm.models import (
    CRMContact,
    DealStage,
    Lead,
    LeadSource,
    Opportunity,
)
from apps.crm.services_opportunities import ensure_system_deal_stages
from apps.integrations import services_api_key as key_services
from apps.integrations.scope_registry import API_SCOPES, ApiScope
from apps.portal.models_customer import CustomerProfile, PortalStatus
from apps.projects.models import Project
from apps.properties.models import Building, Unit
from apps.subscriptions.models import Subscription

EXT = "/api/ext/v1"

#: Роҳи рӯйхат → доираи зарурӣ. Ҳамин ҷадвал ҳам параметризатсияи тестҳоро
#: медиҳад, ҳам ҳуҷҷати зиндаи «чӣ ба чӣ баста аст» мебошад.
LIST_SCOPES: dict[str, str] = {
    f"{EXT}/projects/": ApiScope.PROJECTS_READ,
    f"{EXT}/buildings/": ApiScope.PROPERTIES_READ,
    f"{EXT}/units/": ApiScope.PROPERTIES_READ,
    f"{EXT}/crm/leads/": ApiScope.CRM_READ,
    f"{EXT}/crm/deals/": ApiScope.CRM_READ,
    f"{EXT}/crm/contacts/": ApiScope.CRM_READ,
    f"{EXT}/customers/": ApiScope.CUSTOMERS_READ,
}

#: Майдонҳое, ки дар сарҳади БЕРУНӢ ҳеҷ гоҳ набояд бошанд. Рӯйхат ошкор аст
#: ва бо ном месанҷад — ``assert True`` ҳеҷ чизро муҳофизат намекунад.
FORBIDDEN_FIELDS: tuple[str, ...] = (
    # PII-и дохилии КОРМАНД.
    "created_by",
    "updated_by",
    # Ёддошт ва баҳогузории дохилӣ.
    "internal_code",
    "sales_note",
    "blocked_reason",
    "price_note",
    "lost_comment",
    "notes",
    "is_blacklisted",
    "blacklist_reason",
    "document_reference",
    # Сохти нарх ва ҳисоби дохилӣ (маржа аз онҳо бармеояд).
    "cost_price",
    "margin",
    "commission",
    "discount_type",
    "discount_value",
    "discount_amount",
    "discount_percent",
    "weighted_value",
    "weighted_area",
    "score",
)


# =============================================================================
# Fixtures
# =============================================================================
@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    cache.clear()
    yield
    cache.clear()


def _enable_api_access(company) -> None:
    subscription = Subscription.objects.get(company=company)
    subscription.entitlements = {"api_access": True}
    subscription.save(update_fields=["entitlements", "updated_at"])


@pytest.fixture
def ext_company(make_company):
    company, owner, membership = make_company(name="Ext LLC", slug="ext-llc")
    _enable_api_access(company)
    return company, owner, membership


@pytest.fixture
def make_key(db):
    def _make(company, membership, *, scopes):
        return key_services.create_api_key(company, membership, name="W1-A", scopes=list(scopes))

    return _make


@pytest.fixture
def key_client(db):
    def _make(raw: str):
        from rest_framework.test import APIClient

        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"ApiKey {raw}")
        return client

    return _make


@pytest.fixture
def full_key(ext_company, make_key, key_client):
    """Мизоҷи бо ҲАМАИ доираҳои §W1-A — барои тестҳои шакли ҷавоб."""
    company, _owner, membership = ext_company
    _key, raw = make_key(
        company,
        membership,
        scopes=[
            ApiScope.PROJECTS_READ,
            ApiScope.PROPERTIES_READ,
            ApiScope.CRM_READ,
            ApiScope.CRM_WRITE,
            ApiScope.CUSTOMERS_READ,
        ],
    )
    return key_client(raw)


# --- сохтани маълумот --------------------------------------------------------
_SEQ = {"n": 0}


def _next() -> int:
    _SEQ["n"] += 1
    return _SEQ["n"]


def seed(company, *, number: str | None = None) -> dict:
    """Як маҷмӯи пурраи домен барои як ширкат.

    Ҳамаи ҳафт ресурси §W1-A дар як ҷо сохта мешаванд — вагарна ҳар тест
    нусхаи худро месохт ва фарқи ночизи онҳо сабаби нокомиҳои «сеҳрнок»
    мешуд.
    """
    n = number or str(_next())
    project = Project.objects.create(company=company, name=f"Лоиҳа {n}", code=f"P{n}")
    building = Building.objects.create(
        company=company, project=project, name=f"Бино {n}", code=f"B{n}"
    )
    unit = Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=n,
        status=Unit.Status.AVAILABLE,
        base_price=Decimal("250000.50"),
        final_price=Decimal("240000.25"),
        current_price=Decimal("240000.25"),
        total_area=Decimal("64.30"),
        # Майдонҳои МАНЪшуда қасдан ПУР карда мешаванд: тести рӯйхати сафед
        # бояд бо маълумоти воқеӣ санҷад, на бо сатри холӣ.
        internal_code=f"INT-{n}",
        sales_note="Ёддошти дохилӣ",
        discount_percent=Decimal("5.00"),
    )
    contact = CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Аҳмад",
        last_name="Раҳимов",
        display_name="Аҳмад Раҳимов",
        primary_phone=f"9922000{int(n):04d}",
        email=f"contact{n}@example.com",
        notes="Ёддошти хусусии агент",
        document_reference="passport ****1234",
    )
    source = LeadSource.objects.create(company=company, name=f"Сайт {n}", code=f"web-{n}")
    lead = Lead.objects.create(
        company=company,
        contact=contact,
        title=f"Дархост {n}",
        source=source,
        status=Lead.Status.NEW,
        estimated_budget_max=Decimal("300000.00"),
        score=77,
        lost_comment="Сабаби дохилӣ",
    )
    ensure_system_deal_stages(company)
    stage = DealStage.objects.get(company=company, code=DealStage.Code.NEW)
    deal = Opportunity.objects.create(
        company=company,
        lead=lead,
        contact=contact,
        stage=stage,
        title=f"Созиш {n}",
        status=Opportunity.Status.OPEN,
        estimated_value=Decimal("310000.75"),
        final_offered_price=Decimal("305000.00"),
        probability_percent=40,
        weighted_value=Decimal("124000.30"),
        stage_entered_at=timezone.now(),
    )
    customer = CustomerProfile.objects.create(
        company=company,
        contact=contact,
        customer_number=f"CUS-{int(n):06d}",
        portal_status=PortalStatus.ACTIVE,
        notes="Ёддошти дохилии портал",
    )
    return {
        "project": project,
        "building": building,
        "unit": unit,
        "contact": contact,
        "source": source,
        "lead": lead,
        "deal": deal,
        "customer": customer,
    }


DETAIL_PATHS: dict[str, tuple[str, str]] = {
    f"{EXT}/projects/": ("project", ApiScope.PROJECTS_READ),
    f"{EXT}/buildings/": ("building", ApiScope.PROPERTIES_READ),
    f"{EXT}/units/": ("unit", ApiScope.PROPERTIES_READ),
    f"{EXT}/crm/leads/": ("lead", ApiScope.CRM_READ),
    f"{EXT}/crm/deals/": ("deal", ApiScope.CRM_READ),
    f"{EXT}/crm/contacts/": ("contact", ApiScope.CRM_READ),
    f"{EXT}/customers/": ("customer", ApiScope.CUSTOMERS_READ),
}


# =============================================================================
# 1. Доира: калиди дуруст → 200, калиди бе доира → 403
# =============================================================================
@pytest.mark.django_db
@pytest.mark.parametrize("path,scope", sorted(LIST_SCOPES.items()))
def test_list_requires_exactly_its_scope(ext_company, make_key, key_client, path, scope):
    company, _owner, membership = ext_company
    seed(company)

    _key, raw = make_key(company, membership, scopes=[scope])
    ok = key_client(raw).get(path)
    assert ok.status_code == 200, ok.data
    assert len(ok.data["results"]) == 1

    # Калиде, ки ҲАМАИ доираҳои ДИГАРро дорад, вале ҳамин якеро НЕ.
    others = [code for code in API_SCOPES if code != scope]
    _key2, raw2 = make_key(company, membership, scopes=others)
    denied = key_client(raw2).get(path)
    assert denied.status_code == 403
    assert denied.data["error"]["code"] == ErrorCode.API_SCOPE_DENIED
    assert denied.data["error"]["details"]["required_scopes"] == [scope]


@pytest.mark.django_db
@pytest.mark.parametrize("path,pair", sorted(DETAIL_PATHS.items()))
def test_detail_requires_exactly_its_scope(ext_company, make_key, key_client, path, pair):
    company, _owner, membership = ext_company
    data = seed(company)
    key_name, scope = pair
    obj = data[key_name]

    _key, raw = make_key(company, membership, scopes=[scope])
    ok = key_client(raw).get(f"{path}{obj.pk}/")
    assert ok.status_code == 200, ok.data
    assert ok.data["id"] == str(obj.pk)

    _key2, raw2 = make_key(company, membership, scopes=[ApiScope.WEBHOOKS_READ])
    denied = key_client(raw2).get(f"{path}{obj.pk}/")
    assert denied.status_code == 403
    assert denied.data["error"]["code"] == ErrorCode.API_SCOPE_DENIED


# =============================================================================
# 2. Изолятсия — 404 барои ҳар домен
# =============================================================================
@pytest.mark.django_db
@pytest.mark.parametrize("path,pair", sorted(DETAIL_PATHS.items()))
def test_cross_tenant_object_is_404_not_403(
    ext_company, make_company, make_key, key_client, path, pair
):
    """``403`` мавҷудияти ID-ро тасдиқ мекард — ``404`` ҳатто инро намедиҳад."""
    company_a, _owner, membership_a = ext_company
    company_b, _owner_b, _membership_b = make_company(name="Foreign LLC", slug="foreign-llc")
    foreign = seed(company_b)[pair[0]]

    _key, raw = make_key(company_a, membership_a, scopes=list(API_SCOPES))
    client = key_client(raw)

    assert client.get(f"{path}{foreign.pk}/").status_code == 404
    listing = client.get(path)
    assert listing.status_code == 200
    assert listing.data["results"] == []


# =============================================================================
# 3. Рӯйхати САФЕД — майдони манъшуда бо НОМ ғоиб аст
# =============================================================================
@pytest.mark.django_db
@pytest.mark.parametrize("path,pair", sorted(DETAIL_PATHS.items()))
def test_forbidden_fields_are_absent(ext_company, full_key, path, pair):
    company, _owner, _membership = ext_company
    obj = seed(company)[pair[0]]

    body = full_key.get(f"{path}{obj.pk}/").data
    leaked = sorted(set(body) & set(FORBIDDEN_FIELDS))
    assert leaked == [], f"{path} майдони манъшударо берун дод: {leaked}"

    # ``id`` ва ``updated_at`` баръакс ҲАТМИанд — бе онҳо синхронизатсияи
    # инкременталӣ ғайриимкон аст.
    assert body["id"] == str(obj.pk)
    assert body["updated_at"]
    assert body["row_version"] >= 1


@pytest.mark.django_db
def test_properties_scope_never_exposes_contact_details(ext_company, make_key, key_client):
    """``properties.read`` набояд ба дафтари телефони мо расад.

    Телефон/e-mail танҳо дар ``crm.read``/``customers.read`` фурӯхта мешаванд —
    вагарна калиди арзони «сайти амвол» ҳамон маълумотро ройгон медод.
    """
    company, _owner, membership = ext_company
    data = seed(company)
    _key, raw = make_key(company, membership, scopes=[ApiScope.PROPERTIES_READ])
    client = key_client(raw)

    for path, obj in (
        (f"{EXT}/units/", data["unit"]),
        (f"{EXT}/buildings/", data["building"]),
    ):
        body = client.get(f"{path}{obj.pk}/").data
        assert "primary_phone" not in body
        assert "email" not in body
        assert "phone" not in body

    # Ва худи роҳи контактҳо бо ҳамин калид умуман пӯшида аст.
    assert client.get(f"{EXT}/crm/contacts/").status_code == 403


@pytest.mark.django_db
def test_crm_and_customer_scopes_do_expose_contact_channels(ext_company, full_key):
    """Баръакс: маҳз барои ҳамин ``crm.read``/``customers.read`` харида мешаванд."""
    company, _owner, _membership = ext_company
    data = seed(company)

    contact = full_key.get(f"{EXT}/crm/contacts/{data['contact'].pk}/").data
    assert contact["primary_phone"]
    assert contact["email"]
    # Розигӣ ҲАМРОҲ меравад: бе он мизоҷ рассылка карда наметавонад.
    assert "marketing_consent" in contact
    assert "personal_data_consent" in contact

    customer = full_key.get(f"{EXT}/customers/{data['customer'].pk}/").data
    assert customer["primary_phone"]
    assert customer["customer_number"]


# =============================================================================
# 4. Пагинатсияи КУРСОРӢ
# =============================================================================
@pytest.mark.django_db
def test_cursor_pagination_walks_every_row_without_count(ext_company, full_key):
    company, _owner, _membership = ext_company
    for index in range(5):
        Project.objects.create(company=company, name=f"P{index}", code=f"PC{index}")

    seen: list[str] = []
    url = f"{EXT}/projects/?limit=2"
    pages = 0
    while url:
        response = full_key.get(url)
        assert response.status_code == 200
        # Курсор ``count`` НАДОРАД — ин қарор аст, на камбудӣ.
        assert "count" not in response.data
        seen.extend(row["id"] for row in response.data["results"])
        url = response.data["next"]
        pages += 1
        assert pages < 10, "курсор ба ҳалқаи беохир афтод"

    assert pages == 3
    assert len(seen) == 5
    assert len(set(seen)) == 5


@pytest.mark.django_db
def test_limit_is_capped_at_200(ext_company, full_key):
    """``?limit=500`` хато нест — он хомӯшона то 200 бурида мешавад."""
    from apps.integrations.pagination_ext import ExtCursorPagination

    company, _owner, _membership = ext_company
    seed(company)

    response = full_key.get(f"{EXT}/projects/?limit=500")
    assert response.status_code == 200

    paginator = ExtCursorPagination()

    class _Request:
        query_params = {"limit": "500"}

    assert paginator.get_page_size(_Request()) == 200
    assert ExtCursorPagination.max_page_size == 200
    assert ExtCursorPagination.ordering == ("-updated_at", "-id")


# =============================================================================
# 5. ``updated_since`` — синхронизатсияи инкременталӣ
# =============================================================================
def _checkpoint(days: int = 1) -> str:
    """Нуқтаи назорати ISO-8601, ки барои URL БЕХАТАР кодгузорӣ шудааст.

    ``quote`` ҳатмист: ``isoformat()`` минтақаро ҳамчун ``+05:00`` менависад ва
    ``+``-и хом дар сатри пурсиш ба ФОСИЛА кушода мешавад — санаи ноқис ва
    ``400``. Ҳамин домро мизоҷи воқеӣ низ мегирад, бинобар ин тест айнан
    ҳамон роҳи дурустро нишон медиҳад.
    """
    return quote((timezone.now() - dt.timedelta(days=days)).isoformat())


@pytest.mark.django_db
def test_updated_since_returns_only_changed_rows(ext_company, full_key):
    company, _owner, _membership = ext_company
    old = Project.objects.create(company=company, name="Кӯҳна", code="OLD")
    Project.objects.filter(pk=old.pk).update(updated_at=timezone.now() - dt.timedelta(days=7))

    fresh = Project.objects.create(company=company, name="Нав", code="NEW")

    response = full_key.get(f"{EXT}/projects/?updated_since={_checkpoint()}")
    assert response.status_code == 200
    ids = [row["id"] for row in response.data["results"]]
    assert ids == [str(fresh.pk)]

    # Бе филтр ҳарду сатр меоянд — яъне сатри кӯҳна воқеан вуҷуд дорад.
    everything = full_key.get(f"{EXT}/projects/")
    assert len(everything.data["results"]) == 2


@pytest.mark.django_db
@pytest.mark.parametrize("path", sorted(LIST_SCOPES))
def test_every_list_accepts_updated_since(ext_company, full_key, path):
    """Ягон рӯйхат бе синхронизатсияи инкременталӣ намемонад."""
    company, _owner, _membership = ext_company
    seed(company)
    response = full_key.get(f"{path}?updated_since={_checkpoint()}")
    assert response.status_code == 200, response.data
    assert len(response.data["results"]) == 1


# =============================================================================
# 6. Параметри НОМАЪЛУМ → 400
# =============================================================================
@pytest.mark.django_db
@pytest.mark.parametrize("path", sorted(LIST_SCOPES))
def test_unknown_query_param_is_rejected(ext_company, full_key, path):
    """``?stauts=sold`` набояд ҳамчун «филтр кор кард» фаҳмида шавад."""
    company, _owner, _membership = ext_company
    seed(company)

    response = full_key.get(f"{path}?stauts=sold")
    assert response.status_code == 400, response.data
    body = response.data["error"]
    assert body["code"] == ErrorCode.VALIDATION_ERROR
    assert body["details"]["unknown_params"] == ["stauts"]
    assert "updated_since" in body["details"]["allowed_params"]
    assert "limit" in body["details"]["allowed_params"]


@pytest.mark.django_db
def test_declared_filters_are_accepted(ext_company, full_key):
    """Филтрҳои эълоншуда набояд қурбонии санҷиши сахт шаванд."""
    company, _owner, _membership = ext_company
    data = seed(company)

    checks = (
        f"{EXT}/units/?status=available&building={data['building'].pk}"
        f"&project={data['project'].pk}",
        f"{EXT}/buildings/?project={data['project'].pk}",
        f"{EXT}/crm/leads/?status=new&source={data['source'].pk}",
        f"{EXT}/crm/deals/?stage={data['deal'].stage_id}",
        f"{EXT}/crm/contacts/?search=Аҳмад",
        f"{EXT}/customers/?search=Аҳмад",
    )
    for url in checks:
        response = full_key.get(url)
        assert response.status_code == 200, (url, response.data)
        assert len(response.data["results"]) == 1, url

    # Ҷустуҷӯи харидор аз рӯи ТЕЛЕФОН низ кор мекунад — маҳз ҳамон
    # нормализатсияи ``crm.filters_contacts``, ки нусхабардорӣ нашуд.
    phone = data["contact"].primary_phone
    found = full_key.get(f"{EXT}/customers/?search={phone}")
    assert len(found.data["results"]) == 1


@pytest.mark.django_db
def test_invalid_choice_is_400_not_silent_empty(ext_company, full_key):
    company, _owner, _membership = ext_company
    seed(company)
    response = full_key.get(f"{EXT}/units/?status=solld")
    assert response.status_code == 400
    assert response.data["error"]["code"] == ErrorCode.VALIDATION_ERROR


# =============================================================================
# 7. ``POST /crm/leads/`` — доира, идемпотентӣ, қабати сервис
# =============================================================================
def _form_payload(**extra) -> dict:
    payload = {
        "first_name": "Дилшод",
        "last_name": "Назаров",
        "phone": "+992 90 111 22 33",
        "email": "dilshod@example.com",
        "title": "Дархост аз сайт",
        "source_detail": "landing/2br",
        "campaign_reference": "spring-2026",
        "marketing_consent": True,
        "personal_data_consent": True,
    }
    payload.update(extra)
    return payload


@pytest.mark.django_db
def test_lead_create_requires_crm_write(ext_company, make_key, key_client):
    company, _owner, membership = ext_company
    _key, raw = make_key(company, membership, scopes=[ApiScope.CRM_READ])

    response = key_client(raw).post(
        f"{EXT}/crm/leads/",
        _form_payload(),
        format="json",
        HTTP_IDEMPOTENCY_KEY="form-1",
    )
    assert response.status_code == 403
    body = response.data["error"]
    assert body["code"] == ErrorCode.API_SCOPE_DENIED
    assert body["details"]["required_scopes"] == [ApiScope.CRM_WRITE]
    assert not Lead.objects.filter(company=company).exists()


@pytest.mark.django_db
def test_lead_create_returns_201_and_uses_the_contact_service(ext_company, full_key):
    company, _owner, _membership = ext_company

    response = full_key.post(
        f"{EXT}/crm/leads/",
        _form_payload(),
        format="json",
        HTTP_IDEMPOTENCY_KEY="form-201",
    )
    assert response.status_code == 201, response.data
    lead = Lead.objects.get(company=company)
    assert response.data["id"] == str(lead.pk)
    assert lead.status == Lead.Status.NEW

    # Контакт тавассути ``services_contacts`` сохта шуд: телефон
    # НОРМАЛИЗАТСИЯ шудааст (танҳо рақам) ва ``display_name`` пур аст.
    contact = CRMContact.objects.get(company=company)
    assert contact.primary_phone.isdigit()
    assert contact.display_name
    assert contact.consent_at is not None

    # Сатри аввали таърих ҳатмист — вагарна ҷадвал аз миёна сар мешавад.
    assert lead.status_history.filter(from_status="", to_status=Lead.Status.NEW).exists()

    # Ҷавоб қарордоди ХОНИШ аст, на шакли вуруд.
    assert set(FORBIDDEN_FIELDS) & set(response.data) == set()


@pytest.mark.django_db
def test_lead_create_is_idempotent(ext_company, full_key):
    """Форми сайт ду бор фиристода мешавад — сатри дуюм набояд пайдо шавад."""
    company, _owner, _membership = ext_company
    payload = _form_payload()

    first = full_key.post(
        f"{EXT}/crm/leads/", payload, format="json", HTTP_IDEMPOTENCY_KEY="form-same"
    )
    second = full_key.post(
        f"{EXT}/crm/leads/", payload, format="json", HTTP_IDEMPOTENCY_KEY="form-same"
    )

    assert first.status_code == 201
    assert second.status_code == 201
    assert second.data["id"] == first.data["id"]
    assert Lead.objects.filter(company=company).count() == 1
    assert CRMContact.objects.filter(company=company).count() == 1


@pytest.mark.django_db
def test_second_form_from_the_same_person_reuses_the_contact(ext_company, full_key):
    """Ҳамон шахс, дархости НАВ = lead-и дуюм, вале контакти ЯКТО.

    ``create_contact``-и дохилӣ ин ҷо ``409``-и дубликат медод. Форми сайт
    одаме надорад, ки ин ``409``-ро ҳал кунад — аз ин рӯ ``find_duplicates``
    (ҳамон қабати сервис) аввал пурсида мешавад.
    """
    company, _owner, _membership = ext_company

    full_key.post(f"{EXT}/crm/leads/", _form_payload(), format="json", HTTP_IDEMPOTENCY_KEY="a")
    second = full_key.post(
        f"{EXT}/crm/leads/",
        _form_payload(title="Дархости дуюм"),
        format="json",
        HTTP_IDEMPOTENCY_KEY="b",
    )

    assert second.status_code == 201, second.data
    assert Lead.objects.filter(company=company).count() == 2
    assert CRMContact.objects.filter(company=company).count() == 1


@pytest.mark.django_db
def test_lead_create_without_any_contact_channel_is_400(ext_company, full_key):
    response = full_key.post(
        f"{EXT}/crm/leads/",
        {"first_name": "Бе тамос"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="form-nochannel",
    )
    assert response.status_code == 400
    assert response.data["error"]["code"] == ErrorCode.VALIDATION_ERROR


@pytest.mark.django_db
def test_lead_patch_requires_crm_write_and_cannot_move_status(ext_company, make_key, key_client):
    company, _owner, membership = ext_company
    lead = seed(company)["lead"]

    _read_key, read_raw = make_key(company, membership, scopes=[ApiScope.CRM_READ])
    denied = key_client(read_raw).patch(
        f"{EXT}/crm/leads/{lead.pk}/", {"title": "нав"}, format="json"
    )
    assert denied.status_code == 403

    _key, raw = make_key(company, membership, scopes=[ApiScope.CRM_WRITE])
    ok = key_client(raw).patch(
        f"{EXT}/crm/leads/{lead.pk}/",
        {"title": "Ном иваз шуд", "status": Lead.Status.LOST},
        format="json",
    )
    assert ok.status_code == 200, ok.data
    lead.refresh_from_db()
    assert lead.title == "Ном иваз шуд"
    # ``status`` дар қарордоди навишт УМУМАН нест — гузариш матритса ва
    # таърихи худро дорад, ва ``PATCH`` онро убур карда наметавонад.
    assert lead.status == Lead.Status.NEW


@pytest.mark.django_db
def test_put_is_not_allowed_on_the_external_boundary(ext_company, full_key):
    company, _owner, _membership = ext_company
    lead = seed(company)["lead"]
    response = full_key.put(f"{EXT}/crm/leads/{lead.pk}/", {"title": "x"}, format="json")
    assert response.status_code == 405


# =============================================================================
# 8. Буҷети дархост барои ҳар рӯйхат
# =============================================================================
@pytest.mark.django_db
@pytest.mark.parametrize("path", sorted(LIST_SCOPES))
def test_list_query_budget_is_flat(ext_company, full_key, django_assert_max_num_queries, path):
    """Буҷет набояд бо шумораи сатр калон шавад.

    Аввал як сатр кашида мешавад ва шумораи пурсиш сабт мешавад, баъд панҷ
    сатр — рақам бояд ҲАМОН монад. Ин санҷиши воқеии N+1 аст: ҳадди собити
    «< 15» N+1-ро дар се сатр намебинад.
    """
    company, _owner, _membership = ext_company
    seed(company)
    full_key.get(path)  # гарм кардани кэши иҷозат/квота

    with django_assert_max_num_queries(25) as captured:
        assert full_key.get(path).status_code == 200
    baseline = len(captured.captured_queries)

    for _ in range(4):
        seed(company)

    with django_assert_max_num_queries(baseline) as grown:
        response = full_key.get(path)
    assert response.status_code == 200
    assert len(response.data["results"]) == 5
    assert len(grown.captured_queries) <= baseline


# =============================================================================
# 9. Пул — САТР, на float
# =============================================================================
@pytest.mark.django_db
def test_money_is_serialised_as_string(ext_company, full_key):
    """``121500.10`` ҳамчун float дар JS ба ``121500.09999999999`` табдил меёбад."""
    company, _owner, _membership = ext_company
    data = seed(company)

    unit = full_key.get(f"{EXT}/units/{data['unit'].pk}/").data
    for field in ("base_price", "final_price", "current_price", "total_area"):
        assert isinstance(unit[field], str), field
    assert unit["base_price"] == "250000.50"
    assert unit["total_area"] == "64.30"

    deal = full_key.get(f"{EXT}/crm/deals/{data['deal'].pk}/").data
    assert deal["estimated_value"] == "310000.75"
    assert isinstance(deal["final_offered_price"], str)

    lead = full_key.get(f"{EXT}/crm/leads/{data['lead'].pk}/").data
    assert lead["estimated_budget_max"] == "300000.00"


@pytest.mark.django_db
def test_foreign_keys_are_plain_uuid_strings(ext_company, full_key):
    """FK бояд САТР бошад, на объекти ``uuid.UUID``.

    Ин на зебоӣ аст: ``response.data`` бо ``UUID``-и хом дар қабати
    идемпотентӣ (``IdempotencyRecord.response_body`` — ``JSONField``) бо
    ``TypeError`` меафтад ва ``POST /crm/leads/`` ``500`` медиҳад. Renderer-и
    JSON инро пинҳон мекунад, бинобар ин санҷиш маҳз дар ``.data`` меравад.
    """
    company, _owner, _membership = ext_company
    data = seed(company)

    unit = full_key.get(f"{EXT}/units/{data['unit'].pk}/").data
    assert unit["project"] == str(data["project"].pk)
    assert isinstance(unit["building"], str)

    lead = full_key.get(f"{EXT}/crm/leads/{data['lead'].pk}/").data
    assert lead["contact"] == str(data["contact"].pk)
    assert lead["source"] == str(data["source"].pk)

    deal = full_key.get(f"{EXT}/crm/deals/{data['deal'].pk}/").data
    assert isinstance(deal["stage"], str)

    customer = full_key.get(f"{EXT}/customers/{data['customer'].pk}/").data
    assert customer["contact"] == str(data["contact"].pk)


# =============================================================================
# 10. Ҳеҷ scope-и МУРДА дар реестр нест
# =============================================================================
#: ``webhooks.*`` истиснои ЭЪЛОНШУДА аст: онҳо дар ``/api/v1/integrations/``
#: (сарҳади дохилӣ) кор мекунанд, на дар ``/api/ext/v1/`` — идораи webhook
#: амали КОРБАРи мизи корист, на амали мошинӣ.
SCOPES_WITHOUT_EXT_ENDPOINT: frozenset[str] = frozenset(
    {ApiScope.WEBHOOKS_READ, ApiScope.WEBHOOKS_MANAGE}
)


def _declared_ext_scopes() -> set[str]:
    """Ҳамаи scope-ҳое, ки ҲАДДИ АҚАЛ як роҳи ``/api/ext/v1/`` талаб мекунад.

    Дарахти URL пурра тай карда мешавад, на ``router.registry``: як қисми
    ресурсҳо бо router бор мешаванд (``urls_ext``), қисми дигар бо ``path()``-и
    ОШКОР (``urls_ext_ops``). Гузаштан аз рӯи худи ``urlpatterns`` ҳарду
    услубро мегирад ва рӯзе, ки услуби сеюм пайдо шавад, ин тест хомӯшона
    кӯр намемонад.
    """
    from apps.integrations import urls_ext
    from apps.integrations.permissions_api import required_scopes_for

    scopes: set[str] = set()

    def walk(patterns) -> None:
        for entry in patterns:
            nested = getattr(entry, "url_patterns", None)
            if nested is not None:
                walk(nested)
                continue
            callback = getattr(entry, "callback", None)
            viewset = getattr(callback, "cls", None)
            if viewset is None:
                continue
            # ``as_view({"get": "list"})`` харитаи action-ро ба худи view
            # мечаспонад; router ҳамин корро мекунад.
            actions = getattr(callback, "actions", None) or {}
            for action in set(actions.values()) or {"list"}:
                view = viewset()
                view.action = action
                scopes.update(required_scopes_for(view))

    walk(urls_ext.urlpatterns)
    return scopes


def test_every_scope_has_at_least_one_endpoint():
    """Scope-и фурӯхташудаи БЕ endpoint дурӯғи ҳуҷҷат аст.

    Мизоҷ scope-ро дар UI мебинад, ба калид мемонад ва дар шартнома ҳисоб
    мекунад. Агар пас аз он ҳеҷ роҳе онро истифода набарад — ин на «нақшаи
    оянда», балки маълумоти нодурусти фурӯш аст. Маҳз аз ҳамин сабаб
    ``documents.read`` аз реестр хориҷ карда шуд.
    """
    dead = sorted(set(API_SCOPES) - _declared_ext_scopes() - SCOPES_WITHOUT_EXT_ENDPOINT)
    assert dead == [], f"scope-и мурда (бе ягон endpoint): {dead}"

    # ``documents.read`` набояд баргардад, то он endpoint нагирад.
    assert "documents.read" not in API_SCOPES
