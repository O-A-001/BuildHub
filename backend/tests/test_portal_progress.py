"""Phase 9.6 — нашри пешрафти сохтмон ба портали муштарӣ.

Диққати ин файл:

1. **Маълумоти ДОХИЛИИ сохтмон ба ҷавоби портал НАМЕРАСАД.** Тести ошкор
   тамоми JSON-и ҷавобро ба сатр табдил медиҳад ва калидҳои мамнӯъро
   меҷӯяд — то майдони нави оянда хомӯшона ошкор нашавад.
2. **``draft``/``unpublished`` барои муштарӣ ВУҶУД НАДОРАНД** (404, на 403).
3. **Акси ``is_private=True`` нашр намешавад** — blocker, на «пинҳон кардан
   дар serializer».
4. **Муштарӣ танҳо нашрҳои лоиҳа/бинои ХУДРО мебинад**; cross-tenant -> 404.
"""

from __future__ import annotations

import datetime as dt
import json
from decimal import Decimal

import pytest

from apps.common import exceptions as err
from apps.construction.models_progress import ProgressSnapshot
from apps.construction.models_schedule import ConstructionMilestone
from apps.crm.models import CRMContact
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.portal import services_customer, services_progress, services_property
from apps.portal.models_progress import (
    CustomerProgressMedia,
    CustomerProgressPublication,
    ProgressPublicationStatus,
)
from apps.projects.models import Project
from apps.properties.models import Building, Floor, Unit

pytestmark = [pytest.mark.django_db, pytest.mark.security]

PORTAL_ACTIVATE = "/api/v1/portal/auth/activate/"
PORTAL_PROGRESS = "/api/v1/portal/progress/"
PORTAL_PROPERTIES = "/api/v1/portal/properties/"
PORTAL_ME = "/api/v1/portal/me/"
STAFF_PUBLICATIONS = "/api/v1/customers/progress-publications/"
PASSWORD = "Str0ng-Passw0rd!"

#: Калидҳое, ки ба сарҳади муштарӣ ҲЕҶ ГОҲ намераванд (§ аудити Phase 5).
FORBIDDEN_KEYS = (
    "variance",
    "at_risk",
    "forecast_completion",
    "schedule_delay_days",
    "is_stale",
    "cost",
    "supplier",
    "contractor",
    "wbs",
    "defect",
    "own_percent",
    "source_snapshot",
)


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


# --- ёрирасонҳо ---------------------------------------------------------------
def _staff(company, user, role="director"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _tree(company, *, code="P1", number="12"):
    project = Project.objects.create(company=company, name="Лоиҳа", code=code)
    building = Building.objects.create(
        company=company, project=project, name="Бинои A", code=f"B{code}", address="Душанбе"
    )
    floor = Floor.objects.create(company=company, building=building, number=3, label="3")
    unit = Unit.objects.create(
        company=company,
        project=project,
        building=building,
        floor=floor,
        number=number,
        status=Unit.Status.BOOKED,
        rooms=2,
        floor_number=3,
        total_area=Decimal("64.50"),
        living_area=Decimal("40.00"),
        currency="TJS",
        base_price=Decimal("500000.00"),
        final_price=Decimal("500000.00"),
        current_price=Decimal("500000.00"),
    )
    return project, building, unit


def _customer(company, actor, *, email, phone, name="Муштарӣ"):
    contact = CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Ном",
        last_name="Насаб",
        display_name=name,
        email=email,
        primary_phone=phone,
        notes="ёддошти дохилӣ",
    )
    return services_customer.create_customer(company=company, contact=contact, actor=actor)


def _activate(api, company, customer, actor):
    _invitation, raw = services_customer.invite_customer(customer=customer, actor=actor)
    resp = api.post(
        PORTAL_ACTIVATE,
        {"token": raw, "password": PASSWORD},
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )
    assert resp.status_code == 200, resp.content
    customer.refresh_from_db()
    return customer


def _portal_client(company, customer):
    from rest_framework.test import APIClient

    from apps.authentication import services as auth_services

    client = APIClient()
    access, _refresh, _session = auth_services.issue_tokens(customer.user, company=company)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    client.defaults["HTTP_X_COMPANY_ID"] = str(company.id)
    return client


def _file(company, owner, *, name="site.jpg", private=False):
    return FileObject.objects.create(
        company=company,
        uploaded_by=owner,
        category="portal/progress",
        original_filename=name,
        object_key=f"companies/{company.pk}/portal/progress/{name}",
        bucket="test",
        content_type="image/jpeg",
        size=256,
        status=FileObject.Status.READY,
        is_private=private,
    )


def _snapshot(company, project, *, day=None, forecast=None):
    return ProgressSnapshot.objects.create(
        company=company,
        project=project,
        wbs_node=None,
        snapshot_date=day or dt.date(2026, 8, 1),
        method="equal",
        planned_progress=Decimal("50.00"),
        actual_progress=Decimal("42.50"),
        variance=Decimal("-7.50"),
        schedule_delay_days=11,
        forecast_completion=forecast or dt.date(2027, 3, 17),
        at_risk=True,
        is_stale=False,
    )


def _publication(company, project, owner, *, building=None, day=None, **extra):
    publication = CustomerProgressPublication.objects.create(
        company=company,
        project=project,
        building=building,
        title="Августи 2026",
        period_label="Август 2026",
        as_of_date=day or dt.date(2026, 8, 1),
        created_by=owner,
        updated_by=owner,
        **extra,
    )
    services_progress.set_translation(
        publication=publication,
        locale="tg",
        summary="Кор идома дорад",
        body="Деворҳои ошёнаи 3 гузошта шуданд.",
        actor=owner,
    )
    return services_progress.publication_queryset().get(pk=publication.pk)


def _publish(publication, owner):
    return services_progress.publish(
        publication, actor=owner, expected_version=publication.row_version
    )


def _link(company, customer, unit, owner):
    return services_property.link_property(
        company=company, customer=customer, unit=unit, actor=owner
    )


# =============================================================================
# 1. Blocker-ҳо — ҳимояи асосии нашр
# =============================================================================
def test_blockers_require_snapshot_and_default_locale_text(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    project, _building, _unit = _tree(company)
    publication = CustomerProgressPublication.objects.create(
        company=company, project=project, title="Ҳисобот", as_of_date=dt.date(2026, 8, 1)
    )
    blockers = services_progress.progress_publish_blockers(publication)
    assert "source_snapshot_missing" in blockers
    assert "default_locale_text_missing" in blockers


def test_publish_is_rejected_while_blockers_remain(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    project, _building, _unit = _tree(company)
    publication = CustomerProgressPublication.objects.create(
        company=company, project=project, title="Ҳисобот", as_of_date=dt.date(2026, 8, 1)
    )
    with pytest.raises(err.ValidationError):
        services_progress.publish(
            publication, actor=owner, expected_version=publication.row_version
        )
    publication.refresh_from_db()
    assert publication.publication_status == ProgressPublicationStatus.DRAFT


def test_private_photo_is_a_blocker(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    project, _building, _unit = _tree(company)
    _snapshot(company, project)
    publication = _publication(company, project, owner)
    # Файли ХУСУСӢ тавассути service умуман илова намешавад …
    private_file = _file(company, owner, name="private.jpg", private=True)
    with pytest.raises(err.ValidationError):
        services_progress.add_media(publication=publication, file=private_file, actor=owner)

    # … ва ҳатто агар сатр бо роҳи дигар пайдо шавад, нашр рад мешавад.
    CustomerProgressMedia.objects.create(
        company=company, publication=publication, file=private_file
    )
    publication = services_progress.publication_queryset().get(pk=publication.pk)
    assert "photo_not_public" in services_progress.progress_publish_blockers(publication)
    with pytest.raises(err.ValidationError):
        services_progress.publish(
            publication, actor=owner, expected_version=publication.row_version
        )


def test_public_photo_passes_and_reaches_the_snapshot(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    project, _building, _unit = _tree(company)
    _snapshot(company, project)
    publication = _publication(company, project, owner)
    public_file = _file(company, owner)
    media = services_progress.add_media(
        publication=publication, file=public_file, caption="Ошёнаи 3", actor=owner
    )
    publication = services_progress.publication_queryset().get(pk=publication.pk)
    assert services_progress.progress_publish_blockers(publication) == []

    published = _publish(publication, owner)
    assert published.published_snapshot["photo_ids"] == [str(media.pk)]


def test_cross_tenant_file_is_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    other, other_owner, _ = make_company("Beta", slug="beta")
    project, _building, _unit = _tree(company)
    _snapshot(company, project)
    publication = _publication(company, project, owner)
    foreign_file = _file(other, other_owner, name="foreign.jpg")
    with pytest.raises(err.CustomerWrongTenant):
        services_progress.add_media(publication=publication, file=foreign_file, actor=owner)


# =============================================================================
# 2. Snapshot — allowlist-и ошкор
# =============================================================================
def test_snapshot_never_carries_internal_progress_data(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    project, _building, _unit = _tree(company)
    _snapshot(company, project)
    publication = _publication(company, project, owner)
    published = _publish(publication, owner)

    blob = json.dumps(published.published_snapshot, ensure_ascii=False, default=str).lower()
    for key in FORBIDDEN_KEYS:
        assert key not in blob, f"snapshot калиди мамнӯъро дорад: {key}"


def test_forecast_is_a_month_and_only_when_enabled(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    project, _building, _unit = _tree(company)
    _snapshot(company, project, forecast=dt.date(2027, 3, 17))

    hidden = _publish(_publication(company, project, owner), owner)
    assert hidden.published_snapshot["forecast_month"] is None

    shown = _publish(
        _publication(company, project, owner, day=dt.date(2026, 9, 1), show_forecast_month=True),
        owner,
    )
    # МОҲ — рӯзи дақиқи «17» ҳеҷ ҷо нест.
    assert shown.published_snapshot["forecast_month"] == "2027-03"
    assert "17" not in shown.published_snapshot["forecast_month"]


def test_only_achieved_milestones_reach_the_snapshot(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    project, _building, _unit = _tree(company)
    _snapshot(company, project)
    ConstructionMilestone.objects.create(
        company=company,
        project=project,
        name="Фундамент",
        planned_date=dt.date(2026, 5, 1),
        actual_date=dt.date(2026, 5, 12),
        status=ConstructionMilestone.Status.ACHIEVED,
    )
    ConstructionMilestone.objects.create(
        company=company,
        project=project,
        name="Бом",
        planned_date=dt.date(2026, 11, 1),
        status=ConstructionMilestone.Status.PLANNED,
    )
    published = _publish(_publication(company, project, owner), owner)
    names = [row["name"] for row in published.published_snapshot["milestones"]]
    assert names == ["Фундамент"]
    # Санаи НАҚШАВӢ дар snapshot нест.
    assert all("planned_date" not in row for row in published.published_snapshot["milestones"])


def test_snapshot_is_frozen_after_publication(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    project, _building, _unit = _tree(company)
    _snapshot(company, project)
    publication = _publication(company, project, owner)
    published = _publish(publication, owner)
    frozen = dict(published.published_snapshot)

    services_progress.set_translation(
        publication=published, locale="tg", summary="МАТНИ НАВ", body="дигар", actor=owner
    )
    published.refresh_from_db()
    assert published.published_snapshot == frozen


# =============================================================================
# 3. Сарҳади муштарӣ
# =============================================================================
def test_customer_sees_only_published_publications(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    project, _building, unit = _tree(company)
    _snapshot(company, project)
    customer = _customer(company, owner, email="a@example.com", phone="992446006161")
    _link(company, customer, unit, owner)
    _activate(api, company, customer, owner)

    draft = _publication(company, project, owner, day=dt.date(2026, 7, 1))
    published = _publish(_publication(company, project, owner, day=dt.date(2026, 8, 1)), owner)

    client = _portal_client(company, customer)
    listing = client.get(PORTAL_PROGRESS)
    assert listing.status_code == 200, listing.content
    ids = [row["id"] for row in listing.data["results"]]
    assert ids == [str(published.pk)]

    # Draft УМУМАН вуҷуд надорад — 404, на 403.
    assert client.get(f"{PORTAL_PROGRESS}{draft.pk}/").status_code == 404


def test_unpublished_disappears_from_the_portal(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    project, _building, unit = _tree(company)
    _snapshot(company, project)
    customer = _customer(company, owner, email="a@example.com", phone="992446006161")
    _link(company, customer, unit, owner)
    _activate(api, company, customer, owner)
    published = _publish(_publication(company, project, owner), owner)

    client = _portal_client(company, customer)
    assert client.get(f"{PORTAL_PROGRESS}{published.pk}/").status_code == 200

    services_progress.unpublish(
        published, actor=owner, expected_version=published.row_version, reason="хатои матн"
    )
    assert client.get(f"{PORTAL_PROGRESS}{published.pk}/").status_code == 404


def test_customer_sees_only_own_project(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    mine, _building_a, unit_a = _tree(company, code="P1", number="12")
    theirs, _building_b, _unit_b = _tree(company, code="P2", number="21")
    _snapshot(company, mine)
    _snapshot(company, theirs)

    customer = _customer(company, owner, email="a@example.com", phone="992446006161")
    _link(company, customer, unit_a, owner)
    _activate(api, company, customer, owner)

    ours = _publish(_publication(company, mine, owner), owner)
    _publish(_publication(company, theirs, owner), owner)

    client = _portal_client(company, customer)
    listing = client.get(PORTAL_PROGRESS)
    assert [row["id"] for row in listing.data["results"]] == [str(ours.pk)]


def test_building_scoped_publication_is_limited_to_that_building(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    project, building_a, unit_a = _tree(company, code="P1", number="12")
    building_b = Building.objects.create(
        company=company, project=project, name="Бинои B", code="BB", address="Душанбе"
    )
    _snapshot(company, project)

    customer = _customer(company, owner, email="a@example.com", phone="992446006161")
    _link(company, customer, unit_a, owner)
    _activate(api, company, customer, owner)

    mine = _publish(_publication(company, project, owner, building=building_a), owner)
    _publish(
        _publication(company, project, owner, building=building_b, day=dt.date(2026, 9, 1)),
        owner,
    )

    client = _portal_client(company, customer)
    listing = client.get(PORTAL_PROGRESS)
    assert [row["id"] for row in listing.data["results"]] == [str(mine.pk)]


def test_cross_tenant_publication_is_not_found(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    other, other_owner, _ = make_company("Beta", slug="beta")
    project, _building, unit = _tree(company)
    foreign_project, _fb, _fu = _tree(other, code="PX", number="9")
    _snapshot(other, foreign_project)

    customer = _customer(company, owner, email="a@example.com", phone="992446006161")
    _link(company, customer, unit, owner)
    _activate(api, company, customer, owner)

    foreign = _publish(_publication(other, foreign_project, other_owner), other_owner)
    client = _portal_client(company, customer)
    assert client.get(f"{PORTAL_PROGRESS}{foreign.pk}/").status_code == 404


def test_portal_response_has_no_internal_construction_keys(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    project, _building, unit = _tree(company)
    _snapshot(company, project)
    customer = _customer(company, owner, email="a@example.com", phone="992446006161")
    _link(company, customer, unit, owner)
    _activate(api, company, customer, owner)
    published = _publish(_publication(company, project, owner, show_forecast_month=True), owner)

    client = _portal_client(company, customer)
    detail = client.get(f"{PORTAL_PROGRESS}{published.pk}/")
    assert detail.status_code == 200, detail.content
    blob = json.dumps(detail.data, ensure_ascii=False, default=str).lower()
    for key in FORBIDDEN_KEYS:
        assert key not in blob, f"ҷавоби портал калиди мамнӯъро дорад: {key}"
    # ``forecast_month`` иҷозат дода шудааст, вале ``forecast_completion`` не.
    assert detail.data["forecast_month"] == "2027-03"


def test_property_progress_action_is_scoped_to_the_owner(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    project, _building, unit = _tree(company)
    _snapshot(company, project)
    buyer = _customer(company, owner, email="a@example.com", phone="992446006161")
    stranger = _customer(company, owner, email="b@example.com", phone="992446006162")
    link = _link(company, buyer, unit, owner)
    _activate(api, company, buyer, owner)
    _activate(api, company, stranger, owner)
    _publish(_publication(company, project, owner), owner)

    mine = _portal_client(company, buyer).get(f"{PORTAL_PROPERTIES}{link.pk}/progress/")
    assert mine.status_code == 200, mine.content
    assert len(mine.data["results"]) == 1

    # Объекти каси дигар -> 404 (mixin), на 403.
    theirs = _portal_client(company, stranger).get(f"{PORTAL_PROPERTIES}{link.pk}/progress/")
    assert theirs.status_code == 404


# =============================================================================
# 3-бис. ЗАБОНИ ҶАВОБ = ЗАБОНИ ПРОФИЛ (ягона сарчашма)
# =============================================================================
#
# *** ЧАРО ИН БАХШ ДАР ҲАМИН ФАЙЛ АСТ ***
# Пешрафт ягона сарҳади порталест, ки матни ТАРҶУМАШАВАНДА бармегардонад
# (``translations`` -и snapshot). Бинобар ин маҳз ин ҷо савол ҷавоб мегирад:
# «вақте харидор забонро иваз мекунад, ҷавоби API ҳам иваз мешавад?».
#
# *** САРЧАШМА ЯГОНА АСТ: ``CustomerProfile.preferred_language`` ***
# ``views_portal_progress._row`` ва ``views_portal_property.progress`` ҳарду
# ҳамин майдонро мехонанд. ``?locale=`` дар портал ҚАСДАН НЕСТ ва
# ``apps.common.locale.resolve_locale`` ин ҷо ҶОРӢ НАШУД — сабабҳо:
#
# 1. Он ``user.preferred_language`` (модели ``accounts.User``)-ро мехонад,
#    ҳол он ки интихоби харидор дар сутуни ТАМОМАН ДИГАР
#    (``portal.CustomerProfile.preferred_language``) нигоҳ дошта мешавад.
#    Ҷорӣ кардани он ин ҷо майдони НОДУРУСТро хомӯшона мехонд.
# 2. Барои dashboard зинаи ``?locale=`` ҲАТМИСТ, зеро забони он ба профил
#    ҳеҷ гоҳ намерасад (ниг. docstring-и ``common/locale.py``). Дар портал
#    маҳз ҳамин сӯрох баста шуд: интихобкунаки сарлавҳа акнун
#    ``PATCH /portal/me/`` мефиристад. Илова кардани ``?locale=`` ба ин ҷо
#    сарчашмаи ДУЮМ месохт, ки метавонад бо аввал ихтилоф кунад — маҳз ҳамон
#    ҷудошавии «экран русӣ, маълумот тоҷикӣ», ки ин мавҷ онро мебандад.
def _bilingual_publication(company, project, owner):
    """Нашр бо матни ТОҶИКӢ ва РУСӢ — то интихоби забон маъно дошта бошад."""
    publication = _publication(company, project, owner)
    services_progress.set_translation(
        publication=publication,
        locale="ru",
        summary="Работы продолжаются",
        body="Стены третьего этажа возведены.",
        actor=owner,
    )
    return services_progress.publication_queryset().get(pk=publication.pk)


def _buyer_with_progress(company, owner, api):
    project, _building, unit = _tree(company)
    _snapshot(company, project)
    customer = _customer(company, owner, email="a@example.com", phone="992446006161")
    _link(company, customer, unit, owner)
    _activate(api, company, customer, owner)
    _publish(_bilingual_publication(company, project, owner), owner)
    return customer


def test_the_portal_answers_in_the_language_the_customer_switched_to(make_company, api):
    """Ивази забон дар портал ба ҶАВОБИ API низ мегузарад."""
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _buyer_with_progress(company, owner, api)
    client = _portal_client(company, customer)

    before = client.get(PORTAL_PROGRESS).data["results"][0]
    assert before["locale"] == "tg"
    assert before["summary"] == "Кор идома дорад"

    switch = client.patch(PORTAL_ME, {"preferred_language": "ru"}, format="json")
    assert switch.status_code == 200, switch.content
    assert switch.data["preferred_language"] == "ru"
    customer.refresh_from_db()
    assert customer.preferred_language == "ru"

    after = client.get(PORTAL_PROGRESS).data["results"][0]
    assert after["locale"] == "ru"
    assert after["summary"] == "Работы продолжаются"
    assert after["body"] == "Стены третьего этажа возведены."


def test_the_switched_language_comes_back_in_a_brand_new_session(make_company, api):
    """«Reload» — сессияи НАВ, бе ҳеҷ ҳолати маҳаллӣ.

    Ин ҷо маҳз ваъдаи ``customerPortal.profile.languageHint`` санҷида мешавад:
    «Забон дар ҳамаи дастгоҳҳои шумо нигоҳ дошта мешавад». Агар интихоб танҳо
    дар ``localStorage``-и браузер мемонд, ин тест тоҷикӣ мегирифт.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _buyer_with_progress(company, owner, api)
    first = _portal_client(company, customer)
    assert first.patch(PORTAL_ME, {"preferred_language": "en"}, format="json").status_code == 200

    # Токени НАВ, клиенти НАВ — ҳеҷ чиз аз дархости пешин намемонад.
    reloaded = _portal_client(company, customer)
    assert reloaded.get(PORTAL_ME).data["preferred_language"] == "en"
    # Матни англисӣ нест, бинобар ин ҷавоб ба забони пешфарзи нашр мефарояд —
    # вале ин ФАРОВАРД аст, на забони кӯҳнаи профил.
    assert reloaded.get(PORTAL_PROGRESS).data["results"][0]["locale"] == "tg"


def test_an_unknown_language_is_rejected_on_write_instead_of_falling_back(make_company, api):
    """Навишт locale-и ношиносро РАД мекунад (400), на хомӯшона мефарояд.

    Хониш ва навишт ду сарҳади ГУНОГУНанд. Ҳангоми ХОНИШ фароварди ором
    дуруст аст — ҷадвали тарҷума статикист ва саҳифаро шикастан лозим нест.
    Ҳангоми НАВИШТ баръакс: агар ``zz``-ро қабул карда, ба ҷои он ``tg``
    нависем, харидор «Русӣ»-ро интихоб мекунад ва мо чизи дигарро нигоҳ
    медорем — ва ӯ инро ҳеҷ гоҳ намефаҳмад.

    ``ru-RU`` низ рад мешавад ва ин ҚАСДАН аст: ``normalize_locale`` онро ба
    ``ru`` табдил дода метавонист, вале он гоҳ сервер қимати ФИРИСТОДАШУДА-ро
    не, балки қимати ДИГАРро нигоҳ медошт. Интихобкунаки портал ҳамеша яке аз
    се рамзи канониро мефиристад, бинобар ин ин қатъӣ ба ҳеҷ клиенти воқеӣ
    зарар намерасонад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _buyer_with_progress(company, owner, api)
    client = _portal_client(company, customer)

    for bad in ("zz", "de", "ru-RU", "TG", ""):
        resp = client.patch(PORTAL_ME, {"preferred_language": bad}, format="json")
        assert resp.status_code == 400, f"{bad!r} -> {resp.status_code}: {resp.content!r}"

    customer.refresh_from_db()
    assert customer.preferred_language == "tg"
    assert client.get(PORTAL_PROGRESS).data["results"][0]["locale"] == "tg"


# =============================================================================
# 4. Сарҳади корманд
# =============================================================================
def test_staff_publish_flow_over_http(make_company, auth_client, api):
    company, owner, _ = make_company("Acme", slug="acme")
    project, _building, unit = _tree(company)
    _snapshot(company, project)
    customer = _customer(company, owner, email="a@example.com", phone="992446006161")
    _link(company, customer, unit, owner)

    client = auth_client(owner, company)
    created = client.post(
        STAFF_PUBLICATIONS,
        {
            "project": str(project.pk),
            "title": "Августи 2026",
            "period_label": "Август 2026",
            "as_of_date": "2026-08-01",
        },
        format="json",
    )
    assert created.status_code == 201, created.content
    publication_id = created.data["id"]

    blockers = client.get(f"{STAFF_PUBLICATIONS}{publication_id}/blockers/")
    assert blockers.status_code == 200
    assert "default_locale_text_missing" in blockers.data["missing"]
    assert blockers.data["can_publish"] is False

    text = client.post(
        f"{STAFF_PUBLICATIONS}{publication_id}/translations/",
        {"locale": "tg", "summary": "Кор идома дорад", "body": "Деворҳо"},
        format="json",
    )
    assert text.status_code == 200, text.content

    clean = client.get(f"{STAFF_PUBLICATIONS}{publication_id}/blockers/")
    assert clean.data["missing"] == []

    row = CustomerProgressPublication.objects.get(pk=publication_id)
    published = client.post(
        f"{STAFF_PUBLICATIONS}{publication_id}/publish/",
        {"expected_version": row.row_version},
        format="json",
    )
    assert published.status_code == 200, published.content
    assert published.data["publication_status"] == ProgressPublicationStatus.PUBLISHED


def test_staff_without_permission_cannot_publish(make_company, auth_client, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    project, _building, _unit = _tree(company)
    _snapshot(company, project)
    publication = _publication(company, project, owner)

    clerk = make_user()
    _staff(company, clerk, role="employee")
    resp = auth_client(clerk, company).post(
        f"{STAFF_PUBLICATIONS}{publication.pk}/publish/",
        {"expected_version": publication.row_version},
        format="json",
    )
    assert resp.status_code == 403


def test_publish_notifies_every_buyer_of_the_project(
    make_company, api, django_capture_on_commit_callbacks
):
    """``django_capture_on_commit_callbacks(execute=True)`` ҲАТМИСТ.

    ``notify_customer`` қасдан ``transaction.on_commit`` истифода мебарад, ва
    дар тести ``django_db``-и оддӣ транзаксия ҳеҷ гоҳ commit намешавад —
    бинобар ин callback-ҳо бе ин мудир иҷро намешаванд.
    """
    from apps.notifications.models import Notification
    from apps.portal import events

    company, owner, _ = make_company("Acme", slug="acme")
    project, _building, unit_a = _tree(company, code="P1", number="12")
    unit_b = Unit.objects.create(
        company=company,
        project=project,
        building=unit_a.building,
        floor=unit_a.floor,
        number="13",
        status=Unit.Status.BOOKED,
        rooms=3,
        floor_number=3,
        total_area=Decimal("80.00"),
        living_area=Decimal("55.00"),
        currency="TJS",
        base_price=Decimal("700000.00"),
        final_price=Decimal("700000.00"),
        current_price=Decimal("700000.00"),
    )
    _snapshot(company, project)

    first = _customer(company, owner, email="a@example.com", phone="992446006161")
    second = _customer(company, owner, email="b@example.com", phone="992446006162")
    _link(company, first, unit_a, owner)
    _link(company, second, unit_b, owner)
    _activate(api, company, first, owner)
    _activate(api, company, second, owner)

    with django_capture_on_commit_callbacks(execute=True):
        _publish(_publication(company, project, owner), owner)

    recipients = set(
        Notification.objects.filter(company=company, type=events.PROGRESS_UPDATED).values_list(
            "recipient_id", flat=True
        )
    )
    assert recipients == {first.user_id, second.user_id}
