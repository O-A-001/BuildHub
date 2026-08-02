"""Ёридиҳандаҳои муштараки тестҳои ҷустуҷӯи ягонаи оммавӣ (Phase 4.7).

Ин файл ТЕСТ нест (номаш бо ``test_`` сар намешавад, бинобар ин pytest онро
ҷамъ намекунад) — он танҳо як маҷмӯи каноникии маълумоти tenant месозад, то
``test_public_search_api.py`` ва ``test_public_search_isolation.py`` ҲАМОН як
ҳолати ибтидоиро истифода баранд.

ЭЗОҲИ МУҲИМ дар бораи ҲАРФИ КАЛОН/ХУРД. Тестҳои лоиҳа дар SQLite мераванд, ва
``LIKE``-и SQLite танҳо барои ASCII беэътиноӣ ба ҳарфи калон кор мекунад.
Бинобар ин ҳамаи санҷишҳои «беэътиноӣ ба ҳарф» дар маълумоти ЛОТИНӢ навишта
шудаанд (``Tower``, ``Sitora``), ва матни кириллӣ/тоҷикӣ бо ҳамон ҳарф ҷустуҷӯ
мешавад. Ин маҳдудияти база аст, на қарордод — дар PostgreSQL ҳарду кор
мекунанд.
"""

from __future__ import annotations

from decimal import Decimal

from apps.files.models import FileObject
from apps.projects import public_services as project_public_services
from apps.projects.models import Project, ProjectPublicTranslation
from apps.properties import public_services
from apps.properties.models import (
    Building,
    BuildingPublicTranslation,
    Floor,
    FloorPublicTranslation,
    Unit,
    UnitPublicTranslation,
)
from apps.public_site import landing_services
from apps.public_site import services as site_services
from apps.public_site.models import LandingPage, PublicSiteSettings

SEARCH_URL = "/api/public/v1/search/"


def make_site(company, *, projects: bool = True, apartments: bool = True) -> PublicSiteSettings:
    site = site_services.ensure_site_settings(company)
    site.subdomain = company.slug
    site.path_slug = company.slug
    site.status = PublicSiteSettings.Status.PUBLISHED
    site.is_enabled = True
    site.site_name = company.name
    site.seo_description = "Public search"
    site.feature_projects = projects
    site.feature_apartments = apartments
    site.default_locale = "tg"
    site.save()
    return site


def make_file(company, owner, *, name="cover.png"):
    return FileObject.objects.create(
        company=company,
        uploaded_by=owner,
        category="public-units",
        original_filename=name,
        object_key=f"companies/{company.pk}/public-units/{name}",
        bucket="test",
        content_type="image/png",
        size=128,
        status=FileObject.Status.READY,
        is_private=False,
    )


def make_project(
    company,
    owner,
    *,
    code="P1",
    city="Dushanbe",
    title="Sitora Residence",
    description="Riverside homes",
):
    project = Project.objects.create(
        company=company,
        name=f"Internal {code}",
        code=code,
        slug=f"internal-{code.lower()}",
        status=Project.Status.ACTIVE,
        is_active=True,
        city=city,
        currency="TJS",
    )
    profile = project_public_services.ensure_profile(project)
    profile.public_slug = f"project-{code.lower()}"
    profile.save()
    for locale in ("tg", "ru", "en"):
        ProjectPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            title=title if locale == "en" else f"{title} {locale}",
            short_description=description,
            full_description=description,
        )
    profile = project_public_services.publish_profile(
        profile, expected_version=profile.row_version, actor=owner
    )
    return project, profile


def make_building(company, owner, project, *, code="B1", title="Tower One"):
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
    profile.public_slug = f"building-{code.lower()}"
    profile.cover_image = make_file(company, owner, name=f"{code.lower()}-hero.png")
    profile.save()
    for locale in ("tg", "ru", "en"):
        BuildingPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            title=title if locale == "en" else f"{title} {locale}",
            short_description="Panoramic building",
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
            public_label=f"Floor {number} {locale}",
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


def publish_unit(unit, owner, *, title="Apartment Tower", description="Bright rooms", **flags):
    """Профили оммавии объектро месозад, танзим ва НАШР мекунад."""
    profile = public_services.ensure_unit_profile(unit)
    if flags:
        for key, value in flags.items():
            setattr(profile, key, value)
        profile.save()
    for locale in ("tg", "ru", "en"):
        UnitPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            public_title=title if locale == "en" else f"{title} {locale}",
            short_description=description,
        )
    profile.refresh_from_db()
    return public_services.publish_unit(profile, expected_version=profile.row_version, actor=owner)


def publish_homepage(
    company,
    owner,
    *,
    title="Tower of Dushanbe",
    body="We build riverside homes for families.",
    anchor="hero",
) -> LandingPage:
    """Саҳифаи асосиро тавассути хидмати ВОҚЕИИ CMS-и 4.2 нашр мекунад.

    Snapshot дастӣ сохта НАМЕШАВАД: ҷустуҷӯ маҳз аз ҳамон сохторе мехонад, ки
    ``publish_page`` менависад, ва тести дастӣ ҳангоми тағйири он хомӯшона
    сабз мемонд.
    """
    page = landing_services.ensure_landing_page(company)
    landing_services.create_section(
        page,
        {
            "section_type": "hero",
            "anchor_id": anchor,
            "translations": [
                {
                    "locale": locale,
                    "title": title if locale == "en" else f"{title} {locale}",
                    "subtitle": "Homes near the river",
                    "body": body,
                }
                for locale in ("tg", "ru", "en")
            ],
        },
        actor=owner,
    )
    page.refresh_from_db()
    return landing_services.publish_page(page, expected_version=page.row_version, actor=owner)


def build_tenant(make_company, *, name="Alpha", slug="alpha", projects=True, apartments=True):
    """Tenant-и пурраи каноникӣ: лоиҳа, бино, ду ошёна, се квартира, homepage."""
    company, owner, _ = make_company(name=name, slug=slug)
    # Парчамҳо ҳангоми СОХТАН ҳамеша фаъоланд: дарвозаи нашри лоиҳа/квартира
    # худи ҳамон парчамҳоро талаб мекунад, бинобар ин хомӯш кардани онҳо пеш
    # аз нашр маънои «маълумоти нашрнашуда»-ро медод, на «feature-и хомӯш».
    site = make_site(company)
    project, project_profile = make_project(company, owner)
    building, building_profile = make_building(company, owner, project)
    floors = [make_floor(company, owner, building, number=number) for number in (1, 2)]

    units = {
        "a": make_unit(
            company,
            project,
            building,
            floors[0][0],
            number="101",
            rooms=2,
            total_area=Decimal("60.00"),
            final_price=Decimal("300000.00"),
            current_price=Decimal("300000.00"),
        ),
        "b": make_unit(
            company,
            project,
            building,
            floors[1][0],
            number="202",
            rooms=3,
            total_area=Decimal("90.00"),
            final_price=Decimal("600000.00"),
            current_price=Decimal("600000.00"),
            status=Unit.Status.SOLD,
        ),
    }
    profiles = {
        "a": publish_unit(units["a"], owner, title="Apartment Tower A"),
        "b": publish_unit(units["b"], owner, title="Apartment Tower B"),
    }
    # Сарлавҳаи саҳифаи асосӣ номи tenant-ро дар бар мегирад: калиди бахши
    # CMS (``anchor``) дар доираи САҲИФА ягона аст, на глобалӣ, бинобар ин
    # изолятсияи блоки ``content`` маҳз бо матн санҷида мешавад.
    page = publish_homepage(company, owner, title=f"Tower of {name}")
    if not projects or not apartments:
        site.feature_projects = projects
        site.feature_apartments = apartments
        site.save(update_fields=["feature_projects", "feature_apartments"])
    return {
        "company": company,
        "owner": owner,
        "site": site,
        "project": project,
        "project_profile": project_profile,
        "building": building,
        "building_profile": building_profile,
        "floors": floors,
        "units": units,
        "unit_profiles": profiles,
        "page": page,
        "host": f"{slug}.localhost",
    }


def groups_of(payload) -> dict[str, dict]:
    """``groups`` ҳамчун луғати ``навъ -> блок`` (барои хониши осони тест)."""
    return {group["type"]: group for group in payload["groups"]}


def titles_of(payload, kind: str) -> list[str]:
    group = groups_of(payload).get(kind)
    return [row["title"] for row in group["results"]] if group else []
