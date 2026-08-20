"""Phase 3 — луғатҳои CRM, дастаи фурӯш ва endpoint-ҳои ``meta``.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад, то он бе огоҳӣ гум нашавад:
чаро сатри ГЛОБАЛӢ танҳо хонда мешавад, чаро ``code``-и сатри СИСТЕМАВӢ тағйир
намеёбад, чаро сатри ғайрифаъол аз рӯйхати пешфарз мебарояд ВАЛЕ аз рӯи ID
хонда мешавад, чаро ``DELETE`` умуман вуҷуд надорад ва чаро рӯйхати enum-ҳо
бояд бо ``Model.Status.choices`` як хел бошад.

**Дар бораи enum-ҳо.** Тестҳои ``meta`` қиматҳоро аз худи МОДЕЛ мегиранд ва бо
ҷавоби реестр муқоиса мекунанд. Маҳз ҳамин муқоисаи мустақим камбудии асосии
ин гуна endpoint-ро мебандад: агар касе ба ``Lead.Status`` қимати нав илова
кунад ва реестрро фаромӯш кунад, тест меафтад — на корбар баъди як моҳ.

**Дар бораи URL.** Тестҳо URLconf-и ВОҚЕИИ лоиҳаро истифода мебаранд ва
router-и худро ҲАМРОҲ НАМЕКУНАНД. Ин қасдан аст: агар маҷмӯа router-и худро
васл кунад, набудани ``urls_dictionaries`` дар ``apps/crm/urls.py`` ҳеҷ тестро
намеафтонад ва камбудии васл то production мерасад. То васлкунӣ дархостҳо 404
медиҳанд ва ин ДУРУСТ аст.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.crm import meta as crm_meta
from apps.crm import services_dictionaries as services
from apps.crm.attachment_models import CRMAttachmentType
from apps.crm.models import (
    ActivityType,
    CRMActivity,
    CRMContact,
    CRMHistorySource,
    CRMPriority,
    DealStage,
    Lead,
    LeadSource,
    LostReason,
    Opportunity,
    PropertyShowing,
    SalesTeam,
    UnitInterest,
)
from apps.crm.services_opportunities import ensure_system_deal_stages
from apps.memberships.models import Membership
from apps.permissions.constants import ALL_CODES, ROLE_TEMPLATES
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import DiscountType, Unit
from apps.reservations.models import Reservation

pytestmark = pytest.mark.django_db

SOURCES_URL = "/api/v1/crm/lead-sources/"
REASONS_URL = "/api/v1/crm/lost-reasons/"
STAGES_URL = "/api/v1/crm/deal-stages/"
TEAMS_URL = "/api/v1/crm/sales-teams/"
TYPES_URL = "/api/v1/crm/activity-types/"
ENUMS_URL = "/api/v1/crm/meta/enums/"
STATUSES_URL = "/api/v1/crm/meta/statuses/"

#: Ҳамаи enum-ҳое, ки қарордоди API ваъда медиҳад -> синфи МОДЕЛ.
#:
#: Рӯйхат дар тест ДУБОРА (мустақил аз ``apps.crm.meta``) навишта шудааст ва ин
#: қасдан аст: агар ҳам реестр ва ҳам тест аз як ҷой мехонданд, тест танҳо
#: «худашро бо худаш» муқоиса мекард ва ҳеҷ гоҳ намеафтод.
REQUIRED_ENUMS: dict[str, object] = {
    "LeadStatus": Lead.Status,
    "LeadPriority": CRMPriority,
    "LeadTemperature": Lead.Temperature,
    "PurchaseTimeline": Lead.PurchaseTimeline,
    "FinancingType": Lead.FinancingType,
    "OpportunityStatus": Opportunity.Status,
    "DiscountType": DiscountType,
    "InterestLevel": UnitInterest.InterestLevel,
    "ActivityStatus": CRMActivity.Status,
    "ShowingStatus": PropertyShowing.Status,
    "ReservationStatus": Reservation.Status,
    "ReservationType": Reservation.ReservationType,
    "DepositStatus": Reservation.DepositStatus,
    "ContactType": CRMContact.ContactType,
    "Gender": CRMContact.Gender,
    "PreferredLanguage": CRMContact.Language,
    "CRMHistorySource": CRMHistorySource,
    "LeadSourceType": LeadSource.SourceType,
    "CRMAttachmentType": CRMAttachmentType,
    # Марҳилаи қубур: то ин ҷо матни он дар сатри пойгоҳ яхбаста буд ва дар
    # ҳар се локал англисӣ мемонд. Ҳоло он барчаспи муқаррарии реестр аст, ва
    # тестҳои поёнӣ ҳар СЕ забонро барои ҳар 12 код талаб мекунанд.
    "DealStageCode": DealStage.Code,
}

#: Домени ҳолат -> синфи ҳолати он (барои ``/meta/statuses/``).
REQUIRED_STATUS_SETS: dict[str, object] = {
    "lead": Lead.Status,
    "opportunity": Opportunity.Status,
    "activity": CRMActivity.Status,
    "showing": PropertyShowing.Status,
    "reservation": Reservation.Status,
    "unit_interest": UnitInterest.InterestLevel,
}

#: (URL, иҷозати ``manage_*``, бадани ҳадди ақали сохтан) барои гейти иҷозат.
MANAGE_MATRIX = [
    (SOURCES_URL, services.MANAGE_SOURCES_PERMISSION, {"code": "gate-src", "name": "Манбаъ"}),
    (REASONS_URL, services.MANAGE_LOST_REASONS_PERMISSION, {"code": "gate-lr", "name": "Сабаб"}),
    (STAGES_URL, services.MANAGE_STAGES_PERMISSION, {"code": "gate-stage", "name": "Марҳила"}),
    (TEAMS_URL, services.MANAGE_TEAMS_PERMISSION, {"code": "gate-team", "name": "Даста"}),
    (TYPES_URL, services.MANAGE_ACTIVITY_TYPES_PERMISSION, {"code": "call", "name": "Занг"}),
]

#: Ҳамаи URL-ҳои луғат — барои тестҳои умумӣ (``DELETE`` -> 405).
ALL_DICTIONARY_URLS = [SOURCES_URL, REASONS_URL, STAGES_URL, TEAMS_URL, TYPES_URL]

#: ``uq_crm_contact_company_phone`` ва ``uq_unit_building_number`` такрорро манъ
#: мекунанд — ҳар объекти тест рақами худро мегирад.
_SEQ = {"phone": 0, "unit": 0, "project": 0}


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role, *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _project(company, name: str | None = None) -> Project:
    _SEQ["project"] += 1
    tag = name or f"P{_SEQ['project']}"
    return Project.objects.create(company=company, name=tag, code=tag)


def _source(company, code="website", **extra) -> LeadSource:
    """Манбаи lead; ``company=None`` сатри ГЛОБАЛӢ месозад."""
    return LeadSource.objects.create(
        company=company, code=code, name=extra.pop("name", code.title()), **extra
    )


def _reason(company, code="expensive", **extra) -> LostReason:
    return LostReason.objects.create(
        company=company, code=code, name=extra.pop("name", code.title()), **extra
    )


def _stage(company, code="custom", **extra) -> DealStage:
    return DealStage.objects.create(
        company=company, code=code, name=extra.pop("name", code.title()), **extra
    )


def _activity_type(company, code=ActivityType.Code.CALL, **extra) -> ActivityType:
    return ActivityType.objects.create(
        company=company, code=code, name=extra.pop("name", str(code)), **extra
    )


def _team(company, code="alpha", **extra) -> SalesTeam:
    return SalesTeam.objects.create(
        company=company, code=code, name=extra.pop("name", code.title()), **extra
    )


def _unit(company) -> Unit:
    _SEQ["unit"] += 1
    tag = f"U{_SEQ['unit']}"
    from apps.properties.models import Building

    project = _project(company, tag)
    building = Building.objects.create(company=company, project=project, name=tag, code=tag)
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=tag,
        status=Unit.Status.AVAILABLE,
        base_price=Decimal("100000.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


def _error(response):
    return response.json()["error"]


def _codes(response) -> list[str]:
    return [row["code"] for row in response.json()["results"]]


# =============================================================================
# A) Реестри enum-ҳо — функсияҳои тоза, бе база
# =============================================================================
def test_meta_registry_has_every_required_enum():
    """Ҳар enum-и ваъдашудаи қарордод дар реестр ҳаст ва зиёдатӣ нест."""
    assert set(crm_meta.ENUMS) == set(REQUIRED_ENUMS)


@pytest.mark.parametrize("name", sorted(REQUIRED_ENUMS))
def test_meta_enum_matches_model_choices(name):
    """Реестр аз ``Model.choices`` мехонад — нусхаи дастӣ вуҷуд надорад.

    Муқоиса МУСТАҚИМ аст: ҳам қиматҳо, ҳам ТАРТИБИ онҳо. Тартиб аҳамият дорад,
    зеро он тартиби маъноии домен аст («нав -> тамос -> тасдиқ»), на алифбоӣ.
    """
    expected = [str(value) for value, _label in REQUIRED_ENUMS[name].choices]
    actual = [item["value"] for item in crm_meta.enum_items(name)]
    assert actual == expected


@pytest.mark.parametrize("name", sorted(REQUIRED_ENUMS))
def test_meta_enum_labels_are_non_empty(name):
    """Ҳар унсур матни намоиш дорад — UI ҳеҷ гоҳ сатри холӣ намегирад."""
    for item in crm_meta.enum_items(name):
        assert item["label"].strip(), (name, item)


def test_meta_labels_are_translated_for_every_value():
    """Барои ҳар қимат тарҷумаи тоҷикӣ ҳаст — ҷадвали ``LABELS`` пур аст.

    Агар тарҷума набошад, ``enum_items`` label-и англисии моделро бармегардонад
    ва ин камбудӣ ноаён мемонд; тест онро ошкор мекунад.

    ``LABELS`` акнун се қабат дорад (``enum -> locale -> қимат``), бинобар ин
    ин ҷо локали ЗАХИРА санҷида мешавад. Паритети ҳар се забон кафолати ҷудост
    ва дар ``test_crm_meta_locale`` месанҷад.
    """
    missing: list[tuple[str, str]] = []
    for name, enum in crm_meta.ENUMS.items():
        labels = crm_meta.LABELS.get(name, {}).get(crm_meta.LABEL_FALLBACK_LOCALE, {})
        missing += [(name, str(value)) for value, _ in enum.choices if str(value) not in labels]
    assert missing == []


def test_meta_labels_have_no_stale_keys():
    """``LABELS`` калиди «ятим» надорад — қимате, ки дар модел нест."""
    stale: list[tuple[str, str, str]] = []
    for name, by_locale in crm_meta.LABELS.items():
        values = {str(value) for value, _ in crm_meta.ENUMS[name].choices}
        for locale, labels in by_locale.items():
            stale += [(name, locale, key) for key in labels if key not in values]
    assert stale == []


def test_meta_status_sets_cover_every_crm_domain():
    """``/meta/statuses/`` маҳз шаш домени ваъдашударо дар бар мегирад."""
    assert set(crm_meta.STATUS_SETS) == set(REQUIRED_STATUS_SETS)


@pytest.mark.parametrize("domain", sorted(REQUIRED_STATUS_SETS))
def test_meta_status_set_matches_model_choices(domain):
    """Ҳолатҳои ҳар домен бо ҳолатҳои МОДЕЛи он як хеланд."""
    expected = [str(value) for value, _ in REQUIRED_STATUS_SETS[domain].choices]
    assert [item["value"] for item in crm_meta.status_sets()[domain]] == expected


def test_meta_all_enums_returns_every_registry_entry():
    """``all_enums`` тамоми реестрро бармегардонад, на қисми онро."""
    assert set(crm_meta.all_enums()) == set(crm_meta.ENUMS)


# =============================================================================
# B) Доираи луғат: глобалӣ + ширкат, тартиб, ғайрифаъол
# =============================================================================
def test_queryset_returns_global_and_company_rows(make_company):
    """Рӯйхат ҳам сатри ГЛОБАЛӢ ва ҳам сатри ширкатро бармегардонад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _source(None, "website")
    _source(company, "referral")
    codes = [row.code for row in services.dictionary_queryset(LeadSource, company)]
    assert sorted(codes) == ["referral", "website"]


def test_queryset_hides_rows_of_other_company(make_company):
    """Луғати ширкати ДИГАР ҳеҷ гоҳ ба доира намеафтад."""
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    _source(company_b, "beta-only")
    codes = [row.code for row in services.dictionary_queryset(LeadSource, company_a)]
    assert codes == []


def test_queryset_hides_inactive_rows_by_default(make_company):
    """Сатри ғайрифаъол дар рӯйхати ПЕШФАРЗ намеояд — барои интихоби НАВ нест."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _source(company, "old", is_active=False)
    _source(company, "new")
    codes = [row.code for row in services.dictionary_queryset(LeadSource, company)]
    assert codes == ["new"]


def test_queryset_include_inactive_returns_inactive_rows(make_company):
    """Бо ``include_inactive`` сатри хомӯшшуда бармегардад — ба он сабти кӯҳна ишора мекунад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _source(company, "old", is_active=False)
    _source(company, "new")
    codes = [
        row.code for row in services.dictionary_queryset(LeadSource, company, include_inactive=True)
    ]
    assert sorted(codes) == ["new", "old"]


def test_queryset_orders_by_sort_order_then_code(make_company):
    """Тартиб ``sort_order`` -> ``code``; ``name`` ба тартиб таъсир намекунад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _source(company, "bbb", sort_order=10, name="Аввал")
    _source(company, "aaa", sort_order=10, name="Охир")
    _source(None, "zzz", sort_order=1, name="Глобалӣ")
    codes = [row.code for row in services.dictionary_queryset(LeadSource, company)]
    assert codes == ["zzz", "aaa", "bbb"]


def test_sales_team_queryset_is_company_scoped(make_company):
    """Даста сатри глобалӣ надорад — танҳо сатрҳои ҳамон ширкат."""
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    _team(company_a, "alpha-team")
    _team(company_b, "beta-team")
    codes = [row.code for row in services.sales_team_queryset(company_a)]
    assert codes == ["alpha-team"]


def test_sales_team_queryset_hides_inactive_by_default(make_company):
    """Дастаи хомӯшшуда низ аз рӯйхати пешфарз мебарояд."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _team(company, "old", is_active=False)
    _team(company, "live")
    assert [row.code for row in services.sales_team_queryset(company)] == ["live"]
    assert len(services.sales_team_queryset(company, include_inactive=True)) == 2


# =============================================================================
# C) Сохтан ва навсозии луғат — қоидаҳои домен
# =============================================================================
def test_create_entry_belongs_to_requesting_company(make_company):
    """Сатри нав ҳамеша аз они ШИРКАТ аст, на глобалӣ."""
    company, _owner, _ = make_company("Acme", slug="acme")
    entry = services.create_dictionary_entry(
        model=LeadSource,
        company=company,
        data={"code": "expo", "name": "Намоишгоҳ"},
        entity=services.LEAD_SOURCE_ENTITY,
    )
    assert entry.company_id == company.id
    assert entry.is_active is True


def test_create_entry_ignores_company_and_is_system_from_payload(make_company):
    """``company``/``is_system``-и payload сарфи назар мешаванд.

    Вагарна клиент метавонист сатри ГЛОБАЛӢ ё сатри «ҳазфнашаванда»-и худро
    созад ва худашро дар доми он монад.
    """
    company, _owner, _ = make_company("Acme", slug="acme")
    stage = services.create_dictionary_entry(
        model=DealStage,
        company=company,
        data={"code": "demo", "name": "Демо", "company": None, "is_system": True},
        entity=services.DEAL_STAGE_ENTITY,
    )
    assert stage.company_id == company.id
    assert stage.is_system is False


def test_create_entry_rejects_duplicate_code(make_company):
    """Такрори ``code`` дар як ширкат -> ``Conflict`` (409), на 500."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _source(company, "expo")
    with pytest.raises(err.Conflict) as exc:
        services.create_dictionary_entry(
            model=LeadSource,
            company=company,
            data={"code": "expo", "name": "Такрор"},
            entity=services.LEAD_SOURCE_ENTITY,
        )
    assert exc.value.details["reason"] == "duplicate_code"
    assert exc.value.http_status == 409


def test_create_entry_allows_code_that_shadows_global_row(make_company):
    """Ширкат сатри ХУДРО бо ҳамон ``code``-и глобалӣ сохта метавонад.

    Маҳз ҳамин механизми override аст: constraint-ҳо қисмианд ва сатри ширкат
    дар ``resolve_stage`` бартарӣ мегирад.
    """
    company, _owner, _ = make_company("Acme", slug="acme")
    _source(None, "website")
    entry = services.create_dictionary_entry(
        model=LeadSource,
        company=company,
        data={"code": "website", "name": "Сомонаи мо"},
        entity=services.LEAD_SOURCE_ENTITY,
    )
    assert entry.company_id == company.id
    assert LeadSource.objects.filter(code="website").count() == 2


def test_create_entry_allows_same_code_in_two_companies(make_company):
    """Constraint дар доираи (company, code) аст — ду ширкат мустақиланд."""
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    for company in (company_a, company_b):
        services.create_dictionary_entry(
            model=LostReason,
            company=company,
            data={"code": "price", "name": "Нарх"},
            entity=services.LOST_REASON_ENTITY,
        )
    assert LostReason.objects.filter(code="price").count() == 2


def test_update_global_row_is_rejected(make_company):
    """Сатри ГЛОБАЛӢ танҳо хонда мешавад — сабаб ва роҳи ҳал равшананд."""
    company, _owner, _ = make_company("Acme", slug="acme")
    entry = _source(None, "website")
    with pytest.raises(err.ValidationError) as exc:
        services.update_dictionary_entry(
            entry=entry, data={"name": "Иваз"}, entity=services.LEAD_SOURCE_ENTITY
        )
    details = exc.value.details
    assert details["reason"] == "global_dictionary_row_is_read_only"
    assert details["resolution"] == "create_company_row_with_same_code"
    entry.refresh_from_db()
    assert entry.name == "Website"


def test_update_company_row_changes_fields(make_company):
    """Сатри ширкат бемалол таҳрир мешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    entry = _source(company, "expo", name="Кӯҳна")
    updated = services.update_dictionary_entry(
        entry=entry,
        data={"name": "Нав", "sort_order": 7},
        entity=services.LEAD_SOURCE_ENTITY,
    )
    updated.refresh_from_db()
    assert (updated.name, updated.sort_order) == ("Нав", 7)


def test_update_partial_patch_keeps_untouched_fields(make_company):
    """``PATCH``-и бо як майдон боқимондаро ба қимати пешфарз бармегардонад — НЕ."""
    company, _owner, _ = make_company("Acme", slug="acme")
    entry = _source(company, "expo", name="Кӯҳна", sort_order=42, description="матн")
    services.update_dictionary_entry(
        entry=entry, data={"name": "Нав"}, entity=services.LEAD_SOURCE_ENTITY
    )
    entry.refresh_from_db()
    assert (entry.sort_order, entry.description, entry.code) == (42, "матн", "expo")


def test_update_rejects_duplicate_code(make_company):
    """Тағйири ``code`` ба коди мавҷуда -> ``Conflict``."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _source(company, "expo")
    entry = _source(company, "partner")
    with pytest.raises(err.Conflict) as exc:
        services.update_dictionary_entry(
            entry=entry, data={"code": "expo"}, entity=services.LEAD_SOURCE_ENTITY
        )
    assert exc.value.details["reason"] == "duplicate_code"


def test_update_non_system_stage_code_is_allowed(make_company):
    """Марҳилаи ҒАЙРИСИСТЕМАВӢ ``code``-и худро тағйир дода метавонад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    stage = _stage(company, "demo")
    services.update_dictionary_entry(
        entry=stage, data={"code": "demo-2"}, entity=services.DEAL_STAGE_ENTITY
    )
    stage.refresh_from_db()
    assert stage.code == "demo-2"


def test_a_brand_new_company_opens_a_full_pipeline(make_company, auth_client):
    """【ХАТОИ ВОҚЕӢ】Тахтаи Kanban-и ширкати нав ХОЛӢ кушода мешавад.

    `ensure_system_deal_stages` танбал аст ва то ин ҷо танҳо ҳангоми
    КОНВЕРСИЯ даъват мешуд. Дар ширкати воқеан нав чен шуд:

        GET /api/v1/crm/deal-stages/  -> 200 {"count": 0, "results": []}
        POST /crm/leads/{id}/convert/ -> 201
        GET /api/v1/crm/deal-stages/  -> 200 count=12

    Яъне корбар модули фурӯшро аввалин бор ХОЛӢ мебинад ва фикр мекунад, ки
    он кор намекунад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    assert DealStage.objects.filter(company=company).count() == 0

    first = client.get("/api/v1/crm/deal-stages/?page_size=100")
    assert first.status_code == 200
    codes = {row["code"] for row in first.json()["results"]}
    assert codes == set(DealStage.SYSTEM_CODES)

    # Хондани такрорӣ ҳеҷ сатри нав намесозад — `get_or_create` аз рӯи
    # `(company, code)`.
    client.get("/api/v1/crm/deal-stages/?page_size=100")
    assert DealStage.objects.filter(company=company).count() == len(DealStage.SYSTEM_CODES)


def test_system_stage_names_are_not_frozen_english_in_the_database(make_company):
    """【ХАТОИ ВОҚЕӢ】Номи марҳила дар сатри пойгоҳ англисӣ яхбаста мешуд.

    ``ensure_system_deal_stages`` номро чунин месохт::

        "name": code.replace("_", " ").title()

    Дар стеки зинда чен шуд: ``?locale=tg``, ``?locale=ru`` ва ``?locale=en``
    ҳар сеяш ҳамон рӯйхатро медоданд — «New · Contacted · Qualified · Needs
    Analysis · Unit Selection · Showing · Negotiation · Reservation · Ready For
    Contract · Won · Lost · Cancelled» — ва ширкати тоҷикӣ қубури фурӯши худро
    бо забони бегона медид.
    """
    company, _owner, _ = make_company("Acme", slug="acme")
    ensure_system_deal_stages(company)

    stored = set(
        DealStage.objects.filter(company=company, is_system=True).values_list("name", flat=True)
    )
    assert stored == {""}, "матни намоиш боз дар пойгоҳ яхбаста шуд"


@pytest.mark.parametrize("code", [c.value for c in DealStage.Code])
def test_every_system_stage_reads_differently_in_the_three_languages(make_company, code):
    """Ҳар 12 код бояд дар се забон матни ХУДРО дошта бошад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    ensure_system_deal_stages(company)
    stage = DealStage.objects.get(company=company, code=code)

    names = {loc: crm_meta.deal_stage_name(stage, loc) for loc in crm_meta.LABEL_LOCALES}

    assert all(names.values()), f"{code}: матни холӣ"
    # `reservation`/`negotiation` дар ru ва en шабеҳ нестанд, вале ягон код
    # набояд дар ҲАР СЕ забон як хел бошад — маҳз ин ҳолати «тарҷума нашуд» аст.
    assert len(set(names.values())) > 1, f"{code}: ҳар се забон як матн доранд — {names}"


def test_a_company_that_renames_a_stage_keeps_its_own_name(make_company):
    """Номи додаи ширкат ҳеҷ гоҳ бо тарҷума иваз намешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    ensure_system_deal_stages(company)
    stage = DealStage.objects.get(company=company, code=DealStage.Code.NEW)
    stage.name = "Муроҷиати аввал"
    stage.save(update_fields=["name"])

    for locale in crm_meta.LABEL_LOCALES:
        assert crm_meta.deal_stage_name(stage, locale) == "Муроҷиати аввал"


def test_the_stage_list_endpoint_answers_in_the_requested_language(make_company, auth_client):
    """Занҷири пурра: ҳамон сарҳад, ки дар стеки зинда сурх буд."""
    company, owner, _ = make_company("Acme", slug="acme")
    ensure_system_deal_stages(company)
    client = auth_client(owner, company)

    seen = {}
    for locale in ("tg", "ru", "en"):
        response = client.get(f"/api/v1/crm/deal-stages/?locale={locale}&page_size=100")
        assert response.status_code == 200
        rows = {row["code"]: row["name"] for row in response.json()["results"]}
        assert rows["needs_analysis"], "номи холӣ ба клиент расид"
        seen[locale] = rows

    assert seen["tg"]["needs_analysis"] != seen["ru"]["needs_analysis"]
    assert seen["tg"]["needs_analysis"] != seen["en"]["needs_analysis"]
    assert seen["en"]["needs_analysis"] == "Needs analysis"


def test_update_system_stage_code_is_rejected(make_company):
    """``code``-и марҳилаи СИСТЕМАВӢ тағйир намеёбад — ба он мантиқи хидматӣ такя мекунад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    ensure_system_deal_stages(company)
    stage = DealStage.objects.get(company=company, code=DealStage.Code.QUALIFIED)
    with pytest.raises(err.ValidationError) as exc:
        services.update_dictionary_entry(
            entry=stage, data={"code": "renamed"}, entity=services.DEAL_STAGE_ENTITY
        )
    assert exc.value.details["reason"] == "system_dictionary_code_is_immutable"
    stage.refresh_from_db()
    assert stage.code == DealStage.Code.QUALIFIED


def test_update_system_stage_cannot_be_deactivated(make_company):
    """Марҳилаи системавӣ ғайрифаъол карда намешавад — қубур бе он вайрон мешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    ensure_system_deal_stages(company)
    stage = DealStage.objects.get(company=company, code=DealStage.Code.WON)
    with pytest.raises(err.ValidationError) as exc:
        services.update_dictionary_entry(
            entry=stage, data={"is_active": False}, entity=services.DEAL_STAGE_ENTITY
        )
    assert exc.value.details["reason"] == "system_dictionary_cannot_be_deactivated"
    stage.refresh_from_db()
    assert stage.is_active is True


def test_update_system_stage_allows_presentation_fields(make_company):
    """Ном, ранг, аломат ва тартиб дар сатри системавӣ иваз мешаванд."""
    company, _owner, _ = make_company("Acme", slug="acme")
    ensure_system_deal_stages(company)
    stage = DealStage.objects.get(company=company, code=DealStage.Code.NEW)
    services.update_dictionary_entry(
        entry=stage,
        data={"name": "Нав (мо)", "color": "#112233", "icon": "star", "sort_order": 3},
        entity=services.DEAL_STAGE_ENTITY,
    )
    stage.refresh_from_db()
    assert (stage.name, stage.color, stage.icon, stage.sort_order) == (
        "Нав (мо)",
        "#112233",
        "star",
        3,
    )


def test_update_system_stage_accepts_unchanged_immutable_fields(make_company):
    """Payload-и «ҳамаи майдонҳо» бе тағйири воқеӣ рад НАМЕШАВАД.

    Вагарна ҳар ``PATCH``-и UI, ки объекти пурраро бармегардонад, бе сабаб хато
    медод.
    """
    company, _owner, _ = make_company("Acme", slug="acme")
    ensure_system_deal_stages(company)
    stage = DealStage.objects.get(company=company, code=DealStage.Code.NEW)
    services.update_dictionary_entry(
        entry=stage,
        data={"code": stage.code, "is_active": True, "name": "Нав"},
        entity=services.DEAL_STAGE_ENTITY,
    )
    stage.refresh_from_db()
    assert stage.name == "Нав"


def test_update_system_stage_rejects_is_closed_change(make_company):
    """``is_closed`` дар сатри системавӣ низ баста аст — рӯйхат САФЕД аст."""
    company, _owner, _ = make_company("Acme", slug="acme")
    ensure_system_deal_stages(company)
    stage = DealStage.objects.get(company=company, code=DealStage.Code.NEW)
    with pytest.raises(err.ValidationError) as exc:
        services.update_dictionary_entry(
            entry=stage, data={"is_closed": True}, entity=services.DEAL_STAGE_ENTITY
        )
    assert exc.value.details["reason"] == "system_dictionary_field_is_immutable"


def test_deactivating_company_row_is_allowed(make_company):
    """Сатри оддии ширкат ғайрифаъол карда мешавад — ин ҷои ``DELETE`` аст."""
    company, _owner, _ = make_company("Acme", slug="acme")
    entry = _reason(company, "expensive")
    services.update_dictionary_entry(
        entry=entry, data={"is_active": False}, entity=services.LOST_REASON_ENTITY
    )
    entry.refresh_from_db()
    assert entry.is_active is False
    assert LostReason.objects.filter(pk=entry.pk).exists()


# =============================================================================
# D) Дастаи фурӯш — санҷиши tenant
# =============================================================================
def test_create_sales_team_with_valid_links(make_company, make_user):
    """Аъзо ва лоиҳаи ҲАМОН ширкат бемалол қабул мешаванд."""
    company, owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    project = _project(company)
    team = services.create_sales_team(
        company=company,
        data={
            "code": "alpha",
            "name": "Дастаи Alpha",
            "manager": owner,
            "members": [agent],
            "projects": [project],
        },
    )
    assert team.company_id == company.id
    assert list(team.members.values_list("id", flat=True)) == [agent.id]
    assert list(team.projects.values_list("id", flat=True)) == [project.id]


def test_create_sales_team_rejects_member_of_other_company(make_company, make_user):
    """Узви ширкати ДИГАР -> ``cross_tenant_reference``, на «ёфт нашуд»."""
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    outsider = make_user("outsider@example.com")
    _member(company_b, outsider, "sales_agent")
    with pytest.raises(err.CrossTenantReference) as exc:
        services.create_sales_team(
            company=company_a,
            data={"code": "alpha", "name": "Даста", "members": [outsider]},
        )
    assert exc.value.details["field"] == "members"
    assert SalesTeam.objects.count() == 0


def test_create_sales_team_rejects_suspended_member(make_company, make_user):
    """Узви ҒАЙРИФАЪОЛ ба даста дохил намешавад — дастрасии воқеӣ надорад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    suspended = make_user("suspended@example.com")
    _member(company, suspended, "sales_agent", status=Membership.Status.SUSPENDED)
    with pytest.raises(err.CrossTenantReference):
        services.create_sales_team(
            company=company, data={"code": "alpha", "name": "Даста", "members": [suspended]}
        )


def test_create_sales_team_rejects_manager_of_other_company(make_company, make_user):
    """Роҳбари даста низ бояд узви ҳамон ширкат бошад."""
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    with pytest.raises(err.CrossTenantReference) as exc:
        services.create_sales_team(
            company=company_a, data={"code": "alpha", "name": "Даста", "manager": owner_b}
        )
    assert exc.value.details["field"] == "manager"


def test_create_sales_team_rejects_project_of_other_company(make_company):
    """Лоиҳаи ширкати ДИГАР -> ``cross_tenant_reference``."""
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign = _project(company_b)
    with pytest.raises(err.CrossTenantReference) as exc:
        services.create_sales_team(
            company=company_a, data={"code": "alpha", "name": "Даста", "projects": [foreign]}
        )
    assert exc.value.details["field"] == "projects"
    assert SalesTeam.objects.count() == 0


def test_create_sales_team_rejects_duplicate_code(make_company):
    """Такрори ``code`` дар як ширкат -> ``Conflict``."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _team(company, "alpha")
    with pytest.raises(err.Conflict) as exc:
        services.create_sales_team(company=company, data={"code": "alpha", "name": "Дубл"})
    assert exc.value.details["reason"] == "duplicate_code"


def test_update_sales_team_keeps_untouched_m2m(make_company, make_user):
    """``PATCH``-и бо танҳо ``name`` аъзоёнро НАМЕТОЗАД."""
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    team = services.create_sales_team(
        company=company, data={"code": "alpha", "name": "Кӯҳна", "members": [agent]}
    )
    services.update_sales_team(team=team, data={"name": "Нав"})
    team.refresh_from_db()
    assert team.name == "Нав"
    assert list(team.members.values_list("id", flat=True)) == [agent.id]


def test_update_sales_team_replaces_members_when_sent(make_company, make_user):
    """Рӯйхати фиристодашуда ПУРРА иваз мешавад (semantics-и ``PUT`` барои M2M)."""
    company, _owner, _ = make_company("Acme", slug="acme")
    first = make_user("first@example.com")
    second = make_user("second@example.com")
    _member(company, first, "sales_agent")
    _member(company, second, "sales_agent")
    team = services.create_sales_team(
        company=company, data={"code": "alpha", "name": "Даста", "members": [first]}
    )
    services.update_sales_team(team=team, data={"members": [second]})
    assert list(team.members.values_list("id", flat=True)) == [second.id]


def test_update_sales_team_rejects_cross_tenant_member(make_company, make_user):
    """Санҷиши tenant дар навсозӣ низ кор мекунад, на танҳо дар сохтан."""
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    outsider = make_user("outsider@example.com")
    _member(company_b, outsider, "sales_agent")
    team = _team(company_a, "alpha")
    with pytest.raises(err.CrossTenantReference):
        services.update_sales_team(team=team, data={"members": [outsider]})


# =============================================================================
# E) API: рӯйхат, сохтан, таҳрир
# =============================================================================
def test_api_list_returns_global_and_company_rows(make_company, auth_client):
    """Рӯйхати API ҳам сатри глобалӣ ва ҳам сатри ширкатро мебарорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    _source(None, "website", sort_order=1)
    _source(company, "referral", sort_order=2)
    resp = auth_client(owner, company).get(SOURCES_URL)
    assert resp.status_code == 200, resp.json()
    assert _codes(resp) == ["website", "referral"]


def test_api_list_marks_global_rows(make_company, auth_client):
    """``is_global`` ба frontend мегӯяд, ки тугмаи «таҳрир» лозим нест."""
    company, owner, _ = make_company("Acme", slug="acme")
    _source(None, "website")
    _source(company, "referral")
    resp = auth_client(owner, company).get(SOURCES_URL)
    assert resp.status_code == 200, resp.json()
    flags = {row["code"]: row["is_global"] for row in resp.json()["results"]}
    assert flags == {"website": True, "referral": False}


def test_api_list_is_ordered_by_sort_order_then_code(make_company, auth_client):
    """Тартиби ҷавоб маҳз ``sort_order`` -> ``code`` аст."""
    company, owner, _ = make_company("Acme", slug="acme")
    _source(company, "bbb", sort_order=10)
    _source(company, "aaa", sort_order=10)
    _source(company, "zzz", sort_order=1)
    resp = auth_client(owner, company).get(SOURCES_URL)
    assert resp.status_code == 200, resp.json()
    assert _codes(resp) == ["zzz", "aaa", "bbb"]


def test_api_list_hides_inactive_by_default(make_company, auth_client):
    """Сатри ғайрифаъол дар рӯйхати пешфарз нест."""
    company, owner, _ = make_company("Acme", slug="acme")
    _source(company, "old", is_active=False)
    _source(company, "new")
    resp = auth_client(owner, company).get(SOURCES_URL)
    assert resp.status_code == 200, resp.json()
    assert _codes(resp) == ["new"]


def test_api_list_include_inactive_returns_them(make_company, auth_client):
    """``?include_inactive=true`` сатри хомӯшшударо бармегардонад."""
    company, owner, _ = make_company("Acme", slug="acme")
    _source(company, "old", is_active=False)
    _source(company, "new")
    resp = auth_client(owner, company).get(f"{SOURCES_URL}?include_inactive=true")
    assert resp.status_code == 200, resp.json()
    assert sorted(_codes(resp)) == ["new", "old"]


def test_api_retrieve_inactive_row_still_works(make_company, auth_client):
    """Сатри ғайрифаъол аз рӯи ID ҲАМЕША хонда мешавад.

    Ба он lead ва deal-ҳои кӯҳна истинод мекунанд; агар он 404 медод, ҷадвали
    таърих «манбаи номаълум» нишон медод.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    entry = _source(company, "old", is_active=False)
    resp = auth_client(owner, company).get(f"{SOURCES_URL}{entry.id}/")
    assert resp.status_code == 200, resp.json()
    assert resp.json()["is_active"] is False


def test_api_scope_filter_returns_company_rows_only(make_company, auth_client):
    """``?scope=company`` танҳо сатрҳои таҳриршавандаро мебарорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    _source(None, "website")
    _source(company, "referral")
    resp = auth_client(owner, company).get(f"{SOURCES_URL}?scope=company")
    assert resp.status_code == 200, resp.json()
    assert _codes(resp) == ["referral"]


def test_api_create_company_row(make_company, auth_client):
    """``POST`` сатри ШИРКАТ месозад — ``company`` аз контекст меояд."""
    company, owner, _ = make_company("Acme", slug="acme")
    resp = auth_client(owner, company).post(
        SOURCES_URL, {"code": "expo", "name": "Намоишгоҳ", "source_type": "event"}, format="json"
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["is_global"] is False
    assert body["source_type"] == "event"
    assert LeadSource.objects.get(pk=body["id"]).company_id == company.id


def test_api_create_duplicate_code_returns_409(make_company, auth_client):
    """Такрори ``code`` -> 409 бо коди устувори ``conflict``."""
    company, owner, _ = make_company("Acme", slug="acme")
    _source(company, "expo")
    resp = auth_client(owner, company).post(
        SOURCES_URL, {"code": "expo", "name": "Такрор"}, format="json"
    )
    assert resp.status_code == 409, resp.json()
    payload = _error(resp)
    assert payload["code"] == "conflict"
    assert payload["details"]["reason"] == "duplicate_code"


def test_api_patch_company_row(make_company, auth_client):
    """``PATCH`` сатри ширкатро таҳрир мекунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    entry = _source(company, "expo", name="Кӯҳна")
    resp = auth_client(owner, company).patch(
        f"{SOURCES_URL}{entry.id}/", {"name": "Нав"}, format="json"
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["name"] == "Нав"


def test_api_patch_global_row_is_rejected(make_company, auth_client):
    """``PATCH``-и сатри ГЛОБАЛӢ -> ``validation_error`` бо сабаби равшан."""
    company, owner, _ = make_company("Acme", slug="acme")
    entry = _source(None, "website")
    resp = auth_client(owner, company).patch(
        f"{SOURCES_URL}{entry.id}/", {"name": "Иваз"}, format="json"
    )
    assert resp.status_code == 400, resp.json()
    payload = _error(resp)
    assert payload["code"] == "validation_error"
    assert payload["details"]["reason"] == "global_dictionary_row_is_read_only"


def test_api_lost_reason_crud(make_company, auth_client):
    """Сабаби бохт ҳамон қоидаҳоро дорад — рӯйхат ва сохтан кор мекунанд."""
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    created = client.post(REASONS_URL, {"code": "price", "name": "Нарх"}, format="json")
    assert created.status_code == 201, created.json()
    listed = client.get(REASONS_URL)
    assert listed.status_code == 200, listed.json()
    assert _codes(listed) == ["price"]


def test_api_activity_type_rejects_unknown_code(make_company, auth_client):
    """``ActivityType.code`` рӯйхати МАҲДУД дорад — коди озод қабул намешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    resp = auth_client(owner, company).post(
        TYPES_URL, {"code": "smoke-signal", "name": "Дуд"}, format="json"
    )
    assert resp.status_code == 400, resp.json()
    assert ActivityType.objects.count() == 0


def test_api_activity_type_accepts_known_code(make_company, auth_client):
    """Коди луғати маҳдуд бемалол қабул мешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    resp = auth_client(owner, company).post(
        TYPES_URL, {"code": ActivityType.Code.MEETING.value, "name": "Вохӯрӣ"}, format="json"
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["code"] == "meeting"


@pytest.mark.parametrize("url", ALL_DICTIONARY_URLS)
def test_api_delete_is_not_allowed(url, make_company, auth_client):
    """``DELETE`` -> 405: ғайрифаъол кардан ҷои ҳазфро мегирад."""
    company, owner, _ = make_company("Acme", slug="acme")
    entry_id = {
        SOURCES_URL: lambda: _source(company, "expo").id,
        REASONS_URL: lambda: _reason(company, "price").id,
        STAGES_URL: lambda: _stage(company, "demo").id,
        TEAMS_URL: lambda: _team(company, "alpha").id,
        TYPES_URL: lambda: _activity_type(company).id,
    }[url]()
    resp = auth_client(owner, company).delete(f"{url}{entry_id}/")
    assert resp.status_code == 405, resp.content


@pytest.mark.parametrize("url", ALL_DICTIONARY_URLS)
def test_api_put_is_not_allowed(url, make_company, auth_client):
    """``PUT`` низ нест — навсозии пурра майдонҳоро хомӯшона реset мекард."""
    company, owner, _ = make_company("Acme", slug="acme")
    entry_id = {
        SOURCES_URL: lambda: _source(company, "expo").id,
        REASONS_URL: lambda: _reason(company, "price").id,
        STAGES_URL: lambda: _stage(company, "demo").id,
        TEAMS_URL: lambda: _team(company, "alpha").id,
        TYPES_URL: lambda: _activity_type(company).id,
    }[url]()
    resp = auth_client(owner, company).put(f"{url}{entry_id}/", {"name": "X"}, format="json")
    assert resp.status_code == 405, resp.content


def test_api_tenant_isolation_returns_404(make_company, auth_client):
    """Сатри ширкати ДИГАР 404 медиҳад, на 403 (ниг. 06-api/errors.md §14)."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign = _source(company_b, "beta-only")
    resp = auth_client(owner_a, company_a).get(f"{SOURCES_URL}{foreign.id}/")
    assert resp.status_code == 404, resp.content


def test_api_tenant_isolation_blocks_patch(make_company, auth_client):
    """Таҳрири сатри ширкати дигар низ 404 медиҳад ва сатрро нигоҳ медорад."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign = _source(company_b, "beta-only", name="Кӯҳна")
    resp = auth_client(owner_a, company_a).patch(
        f"{SOURCES_URL}{foreign.id}/", {"name": "Ҳамла"}, format="json"
    )
    assert resp.status_code == 404, resp.content
    foreign.refresh_from_db()
    assert foreign.name == "Кӯҳна"


# =============================================================================
# F) API: марҳилаҳои системавӣ
# =============================================================================
def test_api_system_stage_code_patch_is_rejected(make_company, auth_client):
    """``code``-и марҳилаи системавӣ аз API низ тағйир намеёбад."""
    company, owner, _ = make_company("Acme", slug="acme")
    ensure_system_deal_stages(company)
    stage = DealStage.objects.get(company=company, code=DealStage.Code.NEGOTIATION)
    resp = auth_client(owner, company).patch(
        f"{STAGES_URL}{stage.id}/", {"code": "renamed"}, format="json"
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "system_dictionary_code_is_immutable"


def test_api_system_stage_cannot_be_deactivated(make_company, auth_client):
    """Марҳилаи системавӣ аз API ғайрифаъол намешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    ensure_system_deal_stages(company)
    stage = DealStage.objects.get(company=company, code=DealStage.Code.LOST)
    resp = auth_client(owner, company).patch(
        f"{STAGES_URL}{stage.id}/", {"is_active": False}, format="json"
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "system_dictionary_cannot_be_deactivated"


def test_api_system_stage_presentation_patch_is_allowed(make_company, auth_client):
    """Ном ва ранги марҳилаи системавӣ таҳрир мешаванд."""
    company, owner, _ = make_company("Acme", slug="acme")
    ensure_system_deal_stages(company)
    stage = DealStage.objects.get(company=company, code=DealStage.Code.NEW)
    resp = auth_client(owner, company).patch(
        f"{STAGES_URL}{stage.id}/", {"name": "Аввалин", "color": "#0055ff"}, format="json"
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["name"] == "Аввалин"
    assert resp.json()["is_system"] is True


def test_api_stage_list_exposes_is_system(make_company, auth_client):
    """Frontend бояд бидонад, ки кадом сатр системавист."""
    company, owner, _ = make_company("Acme", slug="acme")
    ensure_system_deal_stages(company)
    _stage(company, "zz-custom")
    resp = auth_client(owner, company).get(f"{STAGES_URL}?page_size=200")
    assert resp.status_code == 200, resp.json()
    flags = {row["code"]: row["is_system"] for row in resp.json()["results"]}
    assert flags[DealStage.Code.NEW.value] is True
    assert flags["zz-custom"] is False


def test_api_stage_created_via_api_is_not_system(make_company, auth_client):
    """Марҳилаи аз API сохташуда ҳеҷ гоҳ ``is_system`` намешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    resp = auth_client(owner, company).post(
        STAGES_URL, {"code": "demo", "name": "Демо", "is_system": True}, format="json"
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["is_system"] is False


# =============================================================================
# G) API: дастаи фурӯш
# =============================================================================
def test_api_create_sales_team(make_company, auth_client, make_user):
    """Дастаи нав бо аъзо ва лоиҳаи ҳамон ширкат."""
    company, owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    project = _project(company)
    resp = auth_client(owner, company).post(
        TEAMS_URL,
        {
            "code": "alpha",
            "name": "Дастаи Alpha",
            "manager": str(owner.id),
            "members": [str(agent.id)],
            "projects": [str(project.id)],
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["members"] == [str(agent.id)]
    assert body["projects"] == [str(project.id)]


def test_api_sales_team_rejects_cross_tenant_member(make_company, auth_client, make_user):
    """Узви ширкати дигар -> ``cross_tenant_reference`` (400), на 404-и норавшан."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    outsider = make_user("outsider@example.com")
    _member(company_b, outsider, "sales_agent")
    resp = auth_client(owner_a, company_a).post(
        TEAMS_URL,
        {"code": "alpha", "name": "Даста", "members": [str(outsider.id)]},
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "cross_tenant_reference"
    assert SalesTeam.objects.count() == 0


def test_api_sales_team_rejects_cross_tenant_project(make_company, auth_client):
    """Лоиҳаи ширкати дигар -> ``cross_tenant_reference``."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign = _project(company_b)
    resp = auth_client(owner_a, company_a).post(
        TEAMS_URL,
        {"code": "alpha", "name": "Даста", "projects": [str(foreign.id)]},
        format="json",
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "cross_tenant_reference"


def test_api_sales_team_duplicate_code_returns_409(make_company, auth_client):
    """Такрори ``code``-и даста -> 409."""
    company, owner, _ = make_company("Acme", slug="acme")
    _team(company, "alpha")
    resp = auth_client(owner, company).post(
        TEAMS_URL, {"code": "alpha", "name": "Дубл"}, format="json"
    )
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["reason"] == "duplicate_code"


def test_api_sales_team_list_is_company_scoped(make_company, auth_client):
    """Дастаи ширкати дигар дар рӯйхат нест."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    _team(company_a, "alpha-team")
    _team(company_b, "beta-team")
    resp = auth_client(owner_a, company_a).get(TEAMS_URL)
    assert resp.status_code == 200, resp.json()
    assert _codes(resp) == ["alpha-team"]


def test_api_sales_team_tenant_isolation_returns_404(make_company, auth_client):
    """Дастаи ширкати дигар аз рӯи ID 404 медиҳад."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign = _team(company_b, "beta-team")
    resp = auth_client(owner_a, company_a).get(f"{TEAMS_URL}{foreign.id}/")
    assert resp.status_code == 404, resp.content


def test_api_sales_team_patch_keeps_untouched_members(make_company, auth_client, make_user):
    """``PATCH``-и бо танҳо ``name`` аъзоёнро намеканад."""
    company, owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    team = services.create_sales_team(
        company=company, data={"code": "alpha", "name": "Кӯҳна", "members": [agent]}
    )
    resp = auth_client(owner, company).patch(
        f"{TEAMS_URL}{team.id}/", {"name": "Нав"}, format="json"
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["members"] == [str(agent.id)]


# =============================================================================
# H) Гейти иҷозат
# =============================================================================
@pytest.mark.parametrize(("url", "permission", "body"), MANAGE_MATRIX)
def test_api_manage_is_denied_to_sales_agent(
    url, permission, body, make_company, auth_client, make_user
):
    """``sales_agent`` ҳеҷ як ``manage_*``-ро надорад -> 403 бо коди лозима."""
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    resp = auth_client(agent, company).post(url, body, format="json")
    assert resp.status_code == 403, resp.content
    payload = _error(resp)
    assert payload["code"] == "permission_denied"
    assert payload["details"]["required_permission"] == permission


@pytest.mark.parametrize(("url", "permission", "body"), MANAGE_MATRIX)
def test_api_manage_is_allowed_to_sales_manager(
    url, permission, body, make_company, auth_client, make_user
):
    """``sales_manager`` ҳамаи ``manage_*``-ро дорад -> 201."""
    company, _owner, _ = make_company("Acme", slug="acme")
    manager = make_user("manager@example.com")
    _member(company, manager, "sales_manager")
    resp = auth_client(manager, company).post(url, body, format="json")
    assert resp.status_code == 201, resp.content


@pytest.mark.parametrize("url", ALL_DICTIONARY_URLS)
def test_api_read_is_allowed_to_sales_agent(url, make_company, auth_client, make_user):
    """``crm_settings.view`` ба агент низ дода мешавад — бе он форма кор намекунад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    resp = auth_client(agent, company).get(url)
    assert resp.status_code == 200, resp.content


@pytest.mark.parametrize("url", ALL_DICTIONARY_URLS)
def test_api_read_is_denied_without_settings_view(url, make_company, auth_client, make_user):
    """Нақше, ки ``crm_settings.view`` надорад, луғатро намебинад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    outsider = make_user("engineer@example.com")
    _member(company, outsider, "engineer")
    resp = auth_client(outsider, company).get(url)
    assert resp.status_code == 403, resp.content
    assert _error(resp)["details"]["required_permission"] == services.VIEW_PERMISSION


def test_api_patch_is_denied_to_sales_agent(make_company, auth_client, make_user):
    """Таҳрири сатри мавҷуда низ ``manage_*`` талаб мекунад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    entry = _source(company, "expo")
    resp = auth_client(agent, company).patch(
        f"{SOURCES_URL}{entry.id}/", {"name": "Нав"}, format="json"
    )
    assert resp.status_code == 403, resp.content
    assert _error(resp)["details"]["required_permission"] == services.MANAGE_SOURCES_PERMISSION


# =============================================================================
# I) API: endpoint-ҳои ``meta``
# =============================================================================
def test_api_meta_enums_contains_every_required_enum(make_company, auth_client):
    """``/meta/enums/`` ҳамаи enum-ҳои қарордодро дар бар мегирад."""
    company, owner, _ = make_company("Acme", slug="acme")
    resp = auth_client(owner, company).get(ENUMS_URL)
    assert resp.status_code == 200, resp.json()
    assert set(resp.json()["enums"]) == set(REQUIRED_ENUMS)


def test_api_meta_enums_match_model_choices(make_company, auth_client):
    """Ҷавоби API бо ``Model.choices`` МУСТАҚИМ муқоиса мешавад.

    Ин ягона тестест, ки камбудии «рӯйхат аз модел ҷудо шуд»-ро дар қабати
    ТРАНСПОРТ мебандад: он на реестрро, балки маҳз он чиро месанҷад, ки
    frontend мегирад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    resp = auth_client(owner, company).get(ENUMS_URL)
    assert resp.status_code == 200, resp.json()
    payload = resp.json()["enums"]
    for name, enum in REQUIRED_ENUMS.items():
        expected = [str(value) for value, _ in enum.choices]
        assert [item["value"] for item in payload[name]] == expected, name


def test_api_meta_enums_items_have_value_and_label(make_company, auth_client):
    """Шакли ҳар унсур маҳз ``{"value", "label"}`` аст."""
    company, owner, _ = make_company("Acme", slug="acme")
    resp = auth_client(owner, company).get(ENUMS_URL)
    assert resp.status_code == 200, resp.json()
    for items in resp.json()["enums"].values():
        for item in items:
            assert set(item) == {"value", "label"}
            assert item["label"].strip()


def test_api_meta_statuses_covers_every_domain(make_company, auth_client):
    """``/meta/statuses/`` шаш домени CRM-ро дар бар мегирад."""
    company, owner, _ = make_company("Acme", slug="acme")
    resp = auth_client(owner, company).get(STATUSES_URL)
    assert resp.status_code == 200, resp.json()
    assert set(resp.json()["statuses"]) == set(REQUIRED_STATUS_SETS)


def test_api_meta_statuses_match_model_choices(make_company, auth_client):
    """Ҳолати ҳар домен бо ҳолати МОДЕЛи он як хел аст."""
    company, owner, _ = make_company("Acme", slug="acme")
    resp = auth_client(owner, company).get(STATUSES_URL)
    assert resp.status_code == 200, resp.json()
    payload = resp.json()["statuses"]
    for domain, enum in REQUIRED_STATUS_SETS.items():
        expected = [str(value) for value, _ in enum.choices]
        assert [item["value"] for item in payload[domain]] == expected, domain


def test_api_meta_requires_view_permission(make_company, auth_client, make_user):
    """``meta`` бе ``crm_settings.view`` дастрас нест."""
    company, _owner, _ = make_company("Acme", slug="acme")
    outsider = make_user("engineer@example.com")
    _member(company, outsider, "engineer")
    resp = auth_client(outsider, company).get(ENUMS_URL)
    assert resp.status_code == 403, resp.content
    assert _error(resp)["details"]["required_permission"] == services.VIEW_PERMISSION


def test_api_meta_requires_authentication(api):
    """``meta`` маълумоти оммавӣ нест — бе токен дастрас намешавад."""
    resp = api.get(ENUMS_URL)
    assert resp.status_code in (401, 403), resp.content


def test_api_meta_is_available_to_sales_agent(make_company, auth_client, make_user):
    """Агент ``meta``-ро мебинад — бе он форма enum-ро hardcode мекард."""
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    resp = auth_client(agent, company).get(STATUSES_URL)
    assert resp.status_code == 200, resp.content


# =============================================================================
# J) Ҳудуди дархост ва реестри иҷозатҳо
# =============================================================================
def test_api_list_query_count_is_bounded(make_company, auth_client, django_assert_max_num_queries):
    """Саҳифаи луғат шумораи СОБИТи дархост дорад — N+1 нест."""
    company, owner, _ = make_company("Acme", slug="acme")
    for index in range(8):
        _source(company, f"src-{index}", sort_order=index)
    client = auth_client(owner, company)
    # +1 нисбат ба буҷети пешин: дарвозаи entitlement (W5) як ``SELECT``-и
    # СОБИТи обуна илова мекунад — аз шумораи сатрҳо вобаста нест.
    with django_assert_max_num_queries(13):
        resp = client.get(SOURCES_URL)
    assert resp.status_code == 200, resp.json()
    assert resp.json()["count"] == 8


def test_api_sales_team_list_query_count_is_bounded(
    make_company, auth_client, make_user, django_assert_max_num_queries
):
    """Рӯйхати даста низ бо M2M ҳудуди дархост дорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    for index in range(5):
        services.create_sales_team(
            company=company,
            data={"code": f"team-{index}", "name": f"Даста {index}", "members": [agent]},
        )
    client = auth_client(owner, company)
    with django_assert_max_num_queries(20):
        resp = client.get(TEAMS_URL)
    assert resp.status_code == 200, resp.json()
    assert resp.json()["count"] == 5


def test_viewset_entity_slug_matches_its_model():
    """Ҳар ViewSet ба ҳамон entity-и модели ХУДАШ ишора мекунад.

    Хатои нусхабардорӣ (``audit_entity``-и як луғат дар ViewSet-и дигар) ба
    ҷадвали аудит сатри ДУРӮҒ менавишт ва ҳангоми таҳқиқот роҳро гум мекард —
    камбудие, ки ҳеҷ тести рафторӣ онро намебинад.
    """
    from apps.crm.views_dictionaries import (
        ActivityTypeViewSet,
        DealStageViewSet,
        LeadSourceViewSet,
        LostReasonViewSet,
    )

    for viewset in (LeadSourceViewSet, LostReasonViewSet, DealStageViewSet, ActivityTypeViewSet):
        assert services.DICTIONARY_MODELS[viewset.audit_entity] is viewset.model


def test_dictionary_model_registry_covers_every_dictionary():
    """Реестри ``DICTIONARY_MODELS`` маҳз чор луғатро дар бар мегирад."""
    assert set(services.DICTIONARY_MODELS.values()) == {
        LeadSource,
        LostReason,
        DealStage,
        ActivityType,
    }


def test_permission_registry_contains_every_settings_code():
    """Ҳар шаш коди нав дар реестри иҷозатҳо ҳаст."""
    expected = {
        services.VIEW_PERMISSION,
        services.MANAGE_SOURCES_PERMISSION,
        services.MANAGE_STAGES_PERMISSION,
        services.MANAGE_LOST_REASONS_PERMISSION,
        services.MANAGE_TEAMS_PERMISSION,
        services.MANAGE_ACTIVITY_TYPES_PERMISSION,
    }
    assert expected <= set(ALL_CODES)


def test_permission_registry_has_no_duplicate_codes():
    """Реестр коди такрорӣ надорад — вагарна seed хомӯшона пахш мекард."""
    assert len(ALL_CODES) == len(set(ALL_CODES))


def test_settings_view_reaches_every_crm_role():
    """``crm_settings.view`` ба ҳамаи нақшҳои CRM, аз ҷумла агент, мерасад."""
    for role in ("director", "sales_director", "sales_manager", "sales_agent", "branch_manager"):
        grant = ROLE_TEMPLATES[role][1]
        assert services.VIEW_PERMISSION in grant, role


@pytest.mark.parametrize(
    "permission",
    [
        services.MANAGE_SOURCES_PERMISSION,
        services.MANAGE_STAGES_PERMISSION,
        services.MANAGE_LOST_REASONS_PERMISSION,
        services.MANAGE_TEAMS_PERMISSION,
        services.MANAGE_ACTIVITY_TYPES_PERMISSION,
    ],
)
def test_manage_permissions_are_denied_to_sales_agent(permission):
    """Ҳеҷ як ``manage_*`` ба ``sales_agent`` дода намешавад."""
    assert permission not in ROLE_TEMPLATES["sales_agent"][1]


@pytest.mark.parametrize(
    "permission",
    [
        services.MANAGE_SOURCES_PERMISSION,
        services.MANAGE_STAGES_PERMISSION,
        services.MANAGE_LOST_REASONS_PERMISSION,
        services.MANAGE_TEAMS_PERMISSION,
        services.MANAGE_ACTIVITY_TYPES_PERMISSION,
    ],
)
def test_manage_permissions_reach_manager_roles(permission):
    """Ҳар ``manage_*`` ба ``director`` ва ``sales_manager`` мерасад."""
    assert permission in ROLE_TEMPLATES["director"][1]
    assert permission in ROLE_TEMPLATES["sales_manager"][1]


def test_owner_role_still_grants_everything():
    """``owner`` ``"*"`` мемонад — коди нав ба ӯ худ аз худ мерасад."""
    assert ROLE_TEMPLATES["owner"][1] == "*"


def test_legacy_dictionary_codes_are_still_registered():
    """Кодҳои ДАҒАЛи давраи аввал нигоҳ дошта мешаванд.

    Онҳо дар базаи seedшуда ва дар нақшҳои фармоишии ширкатҳо аллакай ҳастанд;
    хориҷ кардани онҳо ``RolePermission``-ҳои мавҷударо мешикаст. Ягон endpoint
    ба онҳо такя намекунад — ниг. эзоҳи ``_CRM_SETTINGS_MANAGE``.
    """
    for code in (
        "crm_dictionary.view",
        "crm_dictionary.manage",
        "crm_team.view",
        "crm_team.manage",
    ):
        assert code in ALL_CODES


def test_unit_helper_is_usable_for_future_fixtures(make_company):
    """Луғатҳо ба инвентар вобаста нестанд — сохтани объект онҳоро тағйир намедиҳад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    unit = _unit(company)
    assert unit.company_id == company.id
    assert services.dictionary_queryset(LeadSource, company).count() == 0
