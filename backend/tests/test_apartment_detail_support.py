"""Phase 4.6 — ёридиҳандаҳои муштараки тестҳои саҳифаи тафсилот.

Ин файл ТЕСТ надорад: он танҳо созандагони маълумоти маҷмӯаи
`test_apartment_detail_*`-ро ҷамъ мекунад. Ном бо `test_` сар мешавад, то ба
филтри гейти фаза (`pytest tests/test_apartment_detail_*.py`) афтад ва ҳангоми
номивазшавӣ маҷмӯа хомӯшона шикаста намонад.

Ин ҷо ҲЕҶ ``@pytest.fixture`` нест — ҳар маҷмӯа фикстураи худро дар модули худ
эълон мекунад ва ин ҷо танҳо функсияҳои оддии сохтани маълумотро мегирад.
Воридоти фикстура ба модули дигар номро дубора эълон мекунад (``F811``) ва
хомӯш кардани он қоидаро дар тамоми файл мекушт.
"""

from __future__ import annotations

from decimal import Decimal

from django.core.cache import cache  # noqa: F401  (истифода дар фикстураи ҳар модул)

from apps.files.models import FileObject
from apps.projects import public_services as project_public_services
from apps.projects.models import Project, ProjectPublicTranslation
from apps.properties import public_services
from apps.properties.models import (
    Building,
    BuildingPublicDocument,
    BuildingPublicTranslation,
    Floor,
    FloorPublicTranslation,
    Unit,
    UnitMedia,
    UnitPublicTranslation,
    UnitType,
)
from apps.public_site import services as site_services
from apps.public_site.models import PublicSiteSettings

HOST = "alpha.localhost"

#: Калидҳое, ки ҲЕҶ ГОҲ ба сарҳади оммавии тафсилот намебароянд.
FORBIDDEN_KEYS = (
    "id",
    "unit",
    "unit_id",
    "company",
    "company_id",
    "project_id",
    "building_id",
    "floor_id",
    "internal_code",
    "cadastral_number",
    "external_reference",
    "sales_note",
    "blocked_reason",
    "price_note",
    "price_locked_until",
    "reservation_expires_at",
    "base_price",
    "current_price",
    "final_price",
    "discount_type",
    "discount_value",
    "weighted_area",
    "pricing_area_type",
    "row_version",
    "published_snapshot",
    "published_by",
    "published_at",
    "is_public",
    "publication_status",
    "display_order",
    "customer",
    "agent",
    "reservation",
    "object_key",
)


def make_site(company, *, apartments=True):
    site = site_services.ensure_site_settings(company)
    site.subdomain = company.slug
    site.path_slug = company.slug
    site.status = PublicSiteSettings.Status.PUBLISHED
    site.is_enabled = True
    site.site_name = company.name
    site.seo_description = "Public apartments"
    site.contact_phone = "+992000000000"
    site.contact_email = "sales@example.test"
    site.feature_projects = True
    site.feature_apartments = apartments
    site.default_locale = "tg"
    site.save()
    return site


def make_file(company, owner, *, name="cover.png", content_type="image/png", private=False):
    return FileObject.objects.create(
        company=company,
        uploaded_by=owner,
        category="public-units",
        original_filename=name,
        object_key=f"companies/{company.pk}/public-units/{name}",
        bucket="test",
        content_type=content_type,
        size=128,
        status=FileObject.Status.READY,
        is_private=private,
    )


def make_project(company, owner, *, code="P1"):
    project = Project.objects.create(
        company=company,
        name=f"Internal {code}",
        code=code,
        slug=f"internal-{code.lower()}-{company.slug}",
        status=Project.Status.ACTIVE,
        is_active=True,
        city="Dushanbe",
        currency="TJS",
    )
    profile = project_public_services.ensure_profile(project)
    profile.public_slug = f"project-{code.lower()}-{company.slug}"
    profile.save()
    for locale in ("tg", "ru", "en"):
        ProjectPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            title=f"Лоиҳа {code} {locale}",
            short_description=f"Хулосаи лоиҳа {locale}",
            full_description=f"Full {locale}",
        )
    profile = project_public_services.publish_profile(
        profile, expected_version=profile.row_version, actor=owner
    )
    return project, profile


def make_building(company, owner, project, *, code="B1"):
    building = Building.objects.create(
        company=company,
        project=project,
        name=f"Internal {code}",
        code=code,
        status=Building.Status.UNDER_CONSTRUCTION,
        floors_above_ground=5,
        address="Rudaki 1",
        is_active=True,
    )
    profile = public_services.ensure_profile(building)
    profile.public_slug = f"building-{code.lower()}-{company.slug}"
    profile.cover_image = make_file(company, owner, name=f"{code.lower()}-hero.png")
    profile.save()
    for locale in ("tg", "ru", "en"):
        BuildingPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            title=f"Бино {code} {locale}",
            short_description=f"Хулосаи бино {locale}",
        )
    profile = public_services.publish_profile(
        profile, expected_version=profile.row_version, actor=owner
    )
    return building, profile


def make_floor(company, owner, building, *, number=1):
    floor = Floor.objects.create(
        company=company,
        building=building,
        number=number,
        label=f"Internal floor {number}",
        floor_type=Floor.FloorType.RESIDENTIAL,
        is_active=True,
    )
    profile = public_services.ensure_floor_profile(floor)
    for locale in ("tg", "ru", "en"):
        FloorPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            public_label=f"Ошёна {number} {locale}",
        )
    profile = public_services.publish_floor_profile(
        profile, expected_version=profile.row_version, actor=owner
    )
    return floor, profile


def make_unit(company, project, building, floor=None, *, number="101", **kwargs):
    values: dict = {
        "status": Unit.Status.AVAILABLE,
        "is_active": True,
        "rooms": 2,
        "bedrooms": 1,
        "bathrooms": 1,
        "balconies_count": 1,
        "total_area": Decimal("60.00"),
        "living_area": Decimal("40.00"),
        "kitchen_area": Decimal("10.00"),
        "balcony_area": Decimal("4.00"),
        "terrace_area": Decimal("0.00"),
        "ceiling_height": Decimal("2.80"),
        "orientation": "south",
        "currency": "TJS",
        "price_per_m2": Decimal("5000.00"),
        "final_price": Decimal("300000.00"),
        "current_price": Decimal("300000.00"),
    }
    values.update(kwargs)
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        floor=floor,
        floor_number=floor.number if floor is not None else None,
        number=number,
        **values,
    )


def publish_unit(unit, owner, *, title="Квартира", slug=None, **flags):
    """Профили оммавии объектро месозад, танзим ва НАШР мекунад."""
    profile = public_services.ensure_unit_profile(unit)
    if slug is not None:
        flags = {**flags, "public_slug": slug}
    if flags:
        for key, value in flags.items():
            setattr(profile, key, value)
        profile.save()
    for locale in ("tg", "ru", "en"):
        UnitPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            public_title=f"{title} {locale}",
            short_description=f"Тавсифи {locale}",
        )
    profile.refresh_from_db()
    return public_services.publish_unit(profile, expected_version=profile.row_version, actor=owner)


def add_media(company, owner, unit, *, kind=UnitMedia.Kind.PHOTO, name="p1.png", **kwargs):
    file_kwargs = {key: kwargs.pop(key) for key in ("content_type", "private") if key in kwargs}
    return UnitMedia.objects.create(
        company=company,
        unit=unit,
        file=make_file(company, owner, name=name, **file_kwargs),
        kind=kind,
        **kwargs,
    )


def add_brochure(company, owner, building_profile, *, is_public=True, name="b.pdf"):
    return BuildingPublicDocument.objects.create(
        company=company,
        profile=building_profile,
        file=make_file(company, owner, name=name, content_type="application/pdf"),
        document_type="brochure",
        title_tg="Брошюра",
        title_ru="Брошюра ru",
        title_en="Brochure",
        is_public=is_public,
    )


def build_tenant(make_company, name="Alpha", slug="alpha", *, apartments=True):
    """Ширкати нашршуда бо лоиҳа, бино ва ду ошёна."""
    company, owner, _ = make_company(name=name, slug=slug)
    site = make_site(company, apartments=apartments)
    project, project_profile = make_project(company, owner)
    building, building_profile = make_building(company, owner, project)
    floors = [make_floor(company, owner, building, number=n) for n in (1, 2)]
    return {
        "company": company,
        "owner": owner,
        "site": site,
        "project": project,
        "project_profile": project_profile,
        "building": building,
        "building_profile": building_profile,
        "floors": floors,
    }


def build_apartment(tenant_factory):
    """Як квартираи нашршудаи пурраи tenant-и ``alpha``."""
    env = tenant_factory()
    company, owner = env["company"], env["owner"]
    unit_type = UnitType.objects.create(
        company=company, code="2k", name="Ду ҳуҷра", category=UnitType.Category.RESIDENTIAL
    )
    unit = make_unit(
        env["company"],
        env["project"],
        env["building"],
        env["floors"][0][0],
        number="101",
        unit_type=unit_type,
    )
    profile = public_services.ensure_unit_profile(unit)
    profile.cover_image = make_file(company, owner, name="unit-cover.png")
    profile.floor_plan_image = make_file(company, owner, name="unit-plan.png")
    profile.save()
    profile = publish_unit(unit, owner, title="Квартираи 101", slug="apt-101")
    return {**env, "unit": unit, "profile": profile, "unit_type": unit_type}
