"""Фабрикаи dataset-и КАЛОНи каталоги квартираҳо — НЕ тест (Phase 4.5).

Модул ду чиз медиҳад:

1. :func:`build_apartment_catalog` — барои ЯК ширкат занҷири пурраи нашрро
   месозад: лоиҳа -> бино -> ошёна -> квартира, ҳамроҳи ҳамаи профилҳои
   оммавӣ, тарҷумаҳо, феатураҳо ва бандҳо. Андозаи пешфарз мувофиқи талаботи
   Phase 4.5: **10 лоиҳа / 30 бино / 300 ошёна / 10 000 квартира**; тестҳо
   онро барои ДУ ширкат даъват мекунанд.
2. :data:`CATALOG_QUERIES` — ҳафт шакли КАНОНИИ query-и каталог (§49). Тестҳои
   performance маҳз ҳаминҳоро чен мекунанд: буҷети query, вақт ва нақшаи
   иҷро. Онҳо аз рӯи қарордоди §6 (филтр, sort, tie-breaker) сохта шудаанд.

Қоидаҳои фабрика (ҳамон қоидаҳои ``tests/perf_crm.py``):

* **Танҳо ``bulk_create``** — ҳеҷ ``save()``-и як-сатра дар ҳалқа.
* **Детерминизм** — ҳамаи интихобҳо аз ``random.Random(seed)``-и собит.
* **Як transaction** барои тамоми сохтмон.
* **``ANALYZE`` дар охир.** Ин ихтиёрӣ НЕСТ: dataset дар дохили transaction-и
  тест сохта шуда, бо rollback нест мешавад, бинобар ин autovacuum-и
  PostgreSQL онро ҳеҷ гоҳ намебинад ва planner бо омори «ҷадвали холӣ»
  nested-loop-и фалокатбор интихоб мекунад. Дар Phase 3 маҳз ҳамин камбудӣ
  тести latency-ро аз 0.08s ба >11s кашола карда буд.
* **Ҳолати нашр МУСТАҚИМ навишта мешавад**, на тавассути ``publish_unit``:
  10 000 даъвати service ҳар кадом бо қулф, snapshot ва audit фабрикаро ба
  даҳҳо дақиқа мекашид. Дурустии худи ``publish_unit`` дар
  ``test_unit_public_profile.py``/``test_unit_public_bulk.py`` санҷида
  мешавад; ин ҷо танҳо ҲОЛАТИ НИҲОӢ лозим аст.
* **Инварианти банд вайрон намешавад** — ҳар reservation объекти ҷудогона
  мегирад (``uq_reservation_active_unit``).
"""

from __future__ import annotations

import random
import uuid
from datetime import timedelta
from decimal import Decimal
from typing import Any

from django.db import connection, models, transaction
from django.utils import timezone

from apps.crm.models import CRMContact
from apps.projects.models import Project, ProjectPublicProfile, ProjectPublicTranslation
from apps.properties.models import (
    Building,
    BuildingPublicProfile,
    BuildingPublicTranslation,
    Floor,
    FloorPublicProfile,
    FloorPublicTranslation,
    Unit,
    UnitFeatureDefinition,
    UnitFeatureValue,
    UnitPublicProfile,
    UnitPublicTranslation,
    UnitType,
)
from apps.public_site.models import PublicSiteSettings
from apps.reservations.models import Reservation

DEFAULT_SEED = 20260802

LOCALES = ("tg", "ru", "en")

#: Андозаи КАЛОН — талаботи Phase 4.5.
LARGE = {
    "projects": 10,
    "buildings_per_project": 3,
    "floors_per_building": 10,
    "units": 10_000,
}
#: Андозаи ХУРД — ҳамон СОХТОР, тартибан камтар сатр. Барои исботи «шумораи
#: query аз ҳаҷм вобаста нест» ҳарду бояд ҳамон шакли маълумотро дошта бошанд.
SMALL = {
    "projects": 2,
    "buildings_per_project": 2,
    "floors_per_building": 3,
    "units": 200,
}

#: Валютаҳо — қарордод табдилро манъ мекунад, бинобар ин филтри нарх бояд бо
#: валюта кор кунад ва dataset бояд зиёда аз як валюта дошта бошад.
_CURRENCIES: tuple[tuple[str, float], ...] = (("TJS", 0.85), ("USD", 0.15))

_FINISHINGS = ("rough", "pre_finished", "finished", "turnkey", "designer")
_ORIENTATIONS = ("north", "south", "east", "west", "north-east", "south-west")

#: Ҳолатҳои объект дар каталог (draft/archived қасдан ҳастанд — селектор бояд
#: онҳоро ҲАТМАН партояд, ва нақшаи query бояд инро дар назар гирад).
_UNIT_STATUSES: tuple[tuple[str, float], ...] = (
    (Unit.Status.AVAILABLE, 0.55),
    (Unit.Status.RESERVED, 0.10),
    (Unit.Status.BOOKED, 0.05),
    (Unit.Status.SOLD, 0.20),
    (Unit.Status.BLOCKED, 0.03),
    (Unit.Status.NOT_FOR_SALE, 0.02),
    (Unit.Status.DRAFT, 0.03),
    (Unit.Status.ARCHIVED, 0.02),
)

#: Феатураҳои филтршаванда.
_FEATURES = ("balcony", "parking", "storage", "panoramic-window")

#: Ҳаҷми як порчаи ``bulk_create`` — SQLite ҳадди параметр дорад.
_BATCH = 1000


def _pick(rng: random.Random, table: tuple[tuple[Any, float], ...]) -> Any:
    values = [value for value, _weight in table]
    weights = [weight for _value, weight in table]
    return rng.choices(values, weights=weights, k=1)[0]


def _money(rng: random.Random, lo: int, hi: int) -> Decimal:
    return Decimal(rng.randrange(lo * 100, hi * 100)) / Decimal(100)


def build_apartment_catalog(
    company,
    *,
    projects: int = LARGE["projects"],
    buildings_per_project: int = LARGE["buildings_per_project"],
    floors_per_building: int = LARGE["floors_per_building"],
    units: int = LARGE["units"],
    seed: int = DEFAULT_SEED,
    analyze: bool = True,
) -> dict[str, Any]:
    """Каталоги пурраи нашршударо барои ``company`` месозад.

    Бармегардонад ``dict`` бо объектҳои калидӣ ва ``counts`` — рақамҳои
    ДАҚИҚи аз худи сохтмон ҳисобшуда (на аз база), то тестҳо ба формулаи
    худи муҳаррик такя накунанд.
    """
    rng = random.Random(seed)
    now = timezone.now()
    tag = str(company.pk)[:8]

    with transaction.atomic():
        site, _created = PublicSiteSettings.objects.get_or_create(
            company=company,
            defaults={
                "subdomain": f"perf-{tag}",
                "path_slug": f"perf-{tag}",
                "site_name": f"Perf {tag}",
                "default_locale": "tg",
            },
        )
        site.status = PublicSiteSettings.Status.PUBLISHED
        site.is_enabled = True
        site.save(update_fields=["status", "is_enabled", "updated_at"])

        unit_types = UnitType.objects.bulk_create(
            UnitType(
                company=company,
                code=f"pt-{tag}-{index}",
                name=f"Perf type {index}",
                category=UnitType.Category.RESIDENTIAL,
            )
            for index in range(4)
        )

        # --- лоиҳаҳо + профили нашршуда ------------------------------------
        project_rows = [
            Project(
                company=company,
                name=f"Perf project {index}",
                code=f"PP-{tag}-{index}",
                slug=f"perf-{tag}-{index}",
                status=Project.Status.ACTIVE,
                is_active=True,
                city="Dushanbe",
                currency="TJS",
            )
            for index in range(projects)
        ]
        project_objs = Project.objects.bulk_create(project_rows)
        project_profiles = ProjectPublicProfile.objects.bulk_create(
            ProjectPublicProfile(
                company=company,
                project=project,
                public_slug=f"pp-{tag}-{index}",
                publication_status=ProjectPublicProfile.Status.PUBLISHED,
                is_public=True,
                published_at=now,
                published_snapshot={"schema_version": 1},
            )
            for index, project in enumerate(project_objs)
        )
        ProjectPublicTranslation.objects.bulk_create(
            ProjectPublicTranslation(
                profile=profile,
                locale=locale,
                title=f"Лоиҳа {index} {locale}",
                short_description=f"Short {locale}",
                full_description=f"Full {locale}",
            )
            for index, profile in enumerate(project_profiles)
            for locale in LOCALES
        )

        # --- биноҳо + профили нашршуда --------------------------------------
        building_rows: list[Building] = []
        for project_index, project in enumerate(project_objs):
            for offset in range(buildings_per_project):
                building_rows.append(
                    Building(
                        company=company,
                        project=project,
                        name=f"Perf building {project_index}-{offset}",
                        code=f"PB-{tag}-{project_index}-{offset}",
                        status=Building.Status.UNDER_CONSTRUCTION,
                        floors_above_ground=floors_per_building,
                        is_active=True,
                    )
                )
        building_objs = Building.objects.bulk_create(building_rows)
        building_profiles = BuildingPublicProfile.objects.bulk_create(
            BuildingPublicProfile(
                company=company,
                building=building,
                public_slug=f"pb-{tag}-{index}",
                publication_status=BuildingPublicProfile.Status.PUBLISHED,
                is_public=True,
                display_order=index,
                published_at=now,
                published_snapshot={"schema_version": 1},
            )
            for index, building in enumerate(building_objs)
        )
        BuildingPublicTranslation.objects.bulk_create(
            BuildingPublicTranslation(
                profile=profile,
                locale=locale,
                title=f"Бино {index} {locale}",
                short_description=f"Short {locale}",
            )
            for index, profile in enumerate(building_profiles)
            for locale in LOCALES
        )
        building_profile_by_id = {profile.building_id: profile for profile in building_profiles}

        # --- ошёнаҳо + профили нашршуда --------------------------------------
        floor_rows: list[Floor] = []
        for building in building_objs:
            for number in range(1, floors_per_building + 1):
                floor_rows.append(
                    Floor(
                        company=company,
                        building=building,
                        number=number,
                        label=f"Floor {number}",
                        floor_type=Floor.FloorType.RESIDENTIAL,
                        is_active=True,
                    )
                )
        floor_objs = Floor.objects.bulk_create(floor_rows, batch_size=_BATCH)
        floor_profiles = FloorPublicProfile.objects.bulk_create(
            (
                FloorPublicProfile(
                    company=company,
                    floor=floor,
                    building_profile=building_profile_by_id[floor.building_id],
                    public_identifier=f"floor-{floor.number}",
                    is_visible=True,
                    display_order=floor.number,
                    publication_status=FloorPublicProfile.Status.PUBLISHED,
                    published_at=now,
                    published_snapshot={"schema_version": 1},
                )
                for floor in floor_objs
            ),
            batch_size=_BATCH,
        )
        FloorPublicTranslation.objects.bulk_create(
            (
                FloorPublicTranslation(
                    profile=profile,
                    locale=locale,
                    public_label=f"Ошёна {profile.display_order} {locale}",
                )
                for profile in floor_profiles
                for locale in LOCALES
            ),
            batch_size=_BATCH,
        )

        # --- квартираҳо -------------------------------------------------------
        # Харитаи бино -> лоиҳа пеш аз ҳалқа сохта мешавад: вагарна
        # ``floor.building.project_id`` ба ҳар сатр як query мезад (N+1-и худи
        # фабрика) ва сохтмон даҳҳо ҳазор query мешуд.
        project_by_building = {building.pk: building.project_id for building in building_objs}
        unit_rows: list[Unit] = []
        counts = {
            "published": 0,
            "featured": 0,
            "available": 0,
            "excluded_status": 0,
            "no_price": 0,
        }
        for index in range(units):
            floor = floor_objs[index % len(floor_objs)]
            status = _pick(rng, _UNIT_STATUSES)
            rooms = rng.randint(1, 5)
            area = Decimal(rng.randrange(2800, 18000)) / Decimal(100)
            currency = _pick(rng, _CURRENCIES)
            # ~2% бе нарх — қарордод мехоҳад, ки чунин сатрҳо дар ҳар ду
            # самти sort ОХИР истанд, бинобар ин dataset бояд онҳоро дошта бошад.
            has_price = rng.random() > 0.02
            price = _money(rng, 60_000, 900_000) if has_price else None
            unit_rows.append(
                Unit(
                    company=company,
                    project_id=project_by_building[floor.building_id],
                    building_id=floor.building_id,
                    floor=floor,
                    floor_number=floor.number,
                    unit_type=unit_types[index % len(unit_types)],
                    number=f"{index:05d}",
                    internal_code=f"INT-{tag}-{index:05d}",
                    sales_note="дохилӣ — набояд ба сайт барояд",
                    status=status,
                    is_active=True,
                    rooms=rooms,
                    bedrooms=max(0, rooms - 1),
                    total_area=area,
                    living_area=area * Decimal("0.72"),
                    finishing_type=_FINISHINGS[index % len(_FINISHINGS)],
                    orientation=_ORIENTATIONS[index % len(_ORIENTATIONS)],
                    availability_date=(now + timedelta(days=rng.randint(0, 400))).date(),
                    currency=currency,
                    price_per_m2=(price / area).quantize(Decimal("0.01")) if price else None,
                    base_price=price,
                    current_price=price,
                    final_price=price,
                    sort_order=index,
                )
            )
            if status == Unit.Status.AVAILABLE:
                counts["available"] += 1
            if status in (Unit.Status.DRAFT, Unit.Status.CANCELLED, Unit.Status.ARCHIVED):
                counts["excluded_status"] += 1
            if not has_price:
                counts["no_price"] += 1
        unit_objs = Unit.objects.bulk_create(unit_rows, batch_size=_BATCH)

        # --- профили оммавии квартира (ҳолати НИҲОӢ мустақим навишта мешавад) --
        profile_rows: list[UnitPublicProfile] = []
        for index, unit in enumerate(unit_objs):
            excluded = unit.status in (
                Unit.Status.DRAFT,
                Unit.Status.CANCELLED,
                Unit.Status.ARCHIVED,
            )
            # ~90% -и объектҳои қобили нашр нашр шудаанд; боқӣ draft мемонанд,
            # то селектор ҳатман филтри publication_status дошта бошад.
            published = not excluded and unit.final_price is not None and rng.random() < 0.90
            featured = published and rng.random() < 0.05
            profile_rows.append(
                UnitPublicProfile(
                    company=company,
                    unit=unit,
                    public_id=uuid.uuid4(),
                    public_slug=f"pu-{tag}-{index:05d}",
                    publication_status=(
                        UnitPublicProfile.Status.PUBLISHED
                        if published
                        else UnitPublicProfile.Status.DRAFT
                    ),
                    is_public=published,
                    is_featured=featured,
                    display_order=index % 100,
                    published_at=(now - timedelta(minutes=index)) if published else None,
                    published_snapshot={"schema_version": 1} if published else None,
                )
            )
            if published:
                counts["published"] += 1
            if featured:
                counts["featured"] += 1
        profile_objs = UnitPublicProfile.objects.bulk_create(profile_rows, batch_size=_BATCH)
        UnitPublicTranslation.objects.bulk_create(
            (
                UnitPublicTranslation(
                    profile=profile,
                    locale=locale,
                    public_title=f"Хона {index} {locale}",
                    short_description=f"Short {locale}",
                )
                for index, profile in enumerate(profile_objs)
                for locale in LOCALES
            ),
            batch_size=_BATCH,
        )

        # --- феатураҳо ---------------------------------------------------------
        definitions = UnitFeatureDefinition.objects.bulk_create(
            UnitFeatureDefinition(
                company=company,
                code=f"{code}-{tag}",
                name=code.replace("-", " ").title(),
                value_type=UnitFeatureDefinition.ValueType.BOOLEAN,
                is_filterable=True,
            )
            for code in _FEATURES
        )
        UnitFeatureValue.objects.bulk_create(
            (
                UnitFeatureValue(
                    company=company,
                    unit=unit,
                    feature=definitions[(index + offset) % len(definitions)],
                    value_boolean=True,
                )
                for index, unit in enumerate(unit_objs)
                for offset in range(2)
            ),
            batch_size=_BATCH,
        )

        # --- бандҳои фаъол (ҳар кадом дар объекти ҶУДОГОНА) --------------------
        available_units = [unit for unit in unit_objs if unit.status == Unit.Status.AVAILABLE]
        held = available_units[: max(1, len(available_units) // 20)]
        contact = CRMContact.objects.create(
            company=company, display_name=f"Perf contact {tag}", primary_phone=f"992{tag}"
        )
        Reservation.objects.bulk_create(
            (
                Reservation(
                    company=company,
                    reservation_number=f"PERF-{tag}-{index:06d}",
                    contact=contact,
                    unit=unit,
                    status=Reservation.Status.ACTIVE,
                    hold_started_at=now - timedelta(days=1),
                    hold_expires_at=now + timedelta(days=3),
                    currency="TJS",
                )
                for index, unit in enumerate(held)
            ),
            batch_size=_BATCH,
        )
        counts["active_holds"] = len(held)

    # *** ЧАРО ANALYZE *** — ниг. docstring-и модул.
    if analyze:
        with connection.cursor() as cursor:
            cursor.execute("ANALYZE")

    # --- маркерҳои ДЕТЕРМИНИСТӢ барои тестҳо ---------------------------------
    # Тест набояд «худаш ягон сатри мувофиқ ёбад» — ин ба query-и иловагӣ ва ба
    # ноустуворӣ мебарад. Фабрика маҳз он қиматҳоеро мебарорад, ки барои
    # филтрҳои воқеӣ лозиманд.
    published_indexes = [
        index
        for index, profile in enumerate(profile_objs)
        if profile.publication_status == UnitPublicProfile.Status.PUBLISHED
    ]
    # ``number`` дар ҳамаи сатрҳо маҳз 5 рақам аст, бинобар ин ``icontains``-и
    # як рақами пурра ТАНҲО ҳамон як сатрро мегирад; сарлавҳаи оммавӣ
    # («Хона 42 tg») сифрҳои пешоянд надорад ва ба ин ҷустуҷӯ намеафтад.
    single_search_term = f"{published_indexes[-1]:05d}"

    return {
        "seed": seed,
        "now": now,
        "site": site,
        "projects": project_objs,
        "buildings": building_objs,
        "floors": floor_objs,
        "unit_types": unit_types,
        "units": unit_objs,
        #: slug-и лоиҳаи аввал ва бинои аввали ҲАМОН лоиҳа (биноҳо пайдарпай
        #: аз рӯи лоиҳа сохта мешаванд) — барои занҷири вобастаи филтрҳо.
        "project_slug": f"pp-{tag}-0",
        "building_slug": f"pb-{tag}-0",
        #: Рамзи хусусиятҳои филтршаванда — ҳар объект дуто аз онҳо дорад.
        "feature_codes": [f"{code}-{tag}" for code in _FEATURES],
        #: Матни ҷустуҷӯе, ки МАҲЗ як сатри нашршуда медиҳад.
        "single_search_term": single_search_term,
        "counts": {
            **counts,
            "projects": len(project_objs),
            "buildings": len(building_objs),
            "floors": len(floor_objs),
            "units": len(unit_objs),
        },
    }


# =============================================================================
# Ҳафт шакли КАНОНИИ query-и каталог (§49)
#
# Селектори ниҳоии сайт (``public_catalog``) метавонад майдонҳои иловагӣ
# бигирад, вале ШАКЛИ пурсиш — филтрҳои волидайн, тартиб ва tie-breaker —
# маҳз ҳамин аст. Тестҳои performance индексҳои Phase 4.5-ро бо ҳамин
# шаклҳо месанҷанд.
# =============================================================================

#: Тартиби охирини ҲАМАИ пурсишҳо (қарордоди §6).
TIE_BREAKER = ("display_order", "published_at", "public_id")


def published_catalog_queryset(company):
    """Заминаи каталог: объекти нашршуда, ки ҲАМАИ волидайнаш нашршудаанд.

    Ошёна ихтиёрист (гараж/анбор), бинобар ин шарти он бо ``Q(floor=None)``
    ҷуфт мешавад — вагарна чунин объектҳо ҳеҷ гоҳ ба каталог намеомаданд.
    """
    floor_ok = models.Q(unit__floor__isnull=True) | models.Q(
        unit__floor__public_profile__publication_status=FloorPublicProfile.Status.PUBLISHED,
        unit__floor__public_profile__is_visible=True,
    )
    return (
        UnitPublicProfile.objects.filter(
            floor_ok,
            company=company,
            publication_status=UnitPublicProfile.Status.PUBLISHED,
            is_public=True,
            unit__is_active=True,
            unit__deleted_at__isnull=True,
            unit__project__public_profile__publication_status=(
                ProjectPublicProfile.Status.PUBLISHED
            ),
            unit__project__public_profile__is_public=True,
            unit__building__public_profile__publication_status=(
                BuildingPublicProfile.Status.PUBLISHED
            ),
            unit__building__public_profile__is_public=True,
        )
        .exclude(unit__status__in=(Unit.Status.DRAFT, Unit.Status.CANCELLED, Unit.Status.ARCHIVED))
        .select_related("unit", "unit__building", "unit__floor", "unit__project", "unit__unit_type")
    )


def _page(queryset, *order):
    """Саҳифаи пешфарзи каталог: 24 сатр бо tie-breaker-и ҳатмӣ."""
    return queryset.order_by(*order, *TIE_BREAKER)[:24]


def q_base_page(company):
    """1) Саҳифаи аввали каталог бо тартиби пешфарз."""
    return _page(published_catalog_queryset(company))


def q_featured(company):
    """2) Блоки «Тавсияшуда» (sort=featured)."""
    return _page(published_catalog_queryset(company).filter(is_featured=True), "-is_featured")


def q_price_sorted(company):
    """3) Филтри нарх + валюта, sort=price_asc бо NULL-и ОХИР."""
    return _page(
        published_catalog_queryset(company).filter(
            unit__currency="TJS",
            unit__final_price__gte=Decimal("100000.00"),
            unit__final_price__lte=Decimal("500000.00"),
        ),
        models.F("unit__final_price").asc(nulls_last=True),
    )


def q_area_sorted(company):
    """4) Филтри масоҳат, sort=area_desc."""
    return _page(
        published_catalog_queryset(company).filter(
            unit__total_area__gte=Decimal("45.00"),
            unit__total_area__lte=Decimal("120.00"),
        ),
        models.F("unit__total_area").desc(nulls_last=True),
    )


def q_rooms_facet(company):
    """5) Facet: шумораи объект аз рӯи ҳуҷраҳо (метадодаи филтрҳо)."""
    return (
        published_catalog_queryset(company)
        .values("unit__rooms")
        .annotate(total=models.Count("pk"))
        .order_by("unit__rooms")
    )


def q_building_floor(company, building_id):
    """6) Филтри бино + ошёна, sort=floor_asc."""
    return _page(
        published_catalog_queryset(company).filter(unit__building_id=building_id),
        models.F("unit__floor_number").asc(nulls_last=True),
    )


def q_search(company, term="Хона 1"):
    """7) Ҷустуҷӯи матнӣ аз рӯи рақам ва сарлавҳаи оммавӣ."""
    return _page(
        published_catalog_queryset(company)
        .filter(
            models.Q(unit__number__icontains=term)
            | models.Q(translations__public_title__icontains=term)
        )
        .distinct(),
        "-is_featured",
    )


def catalog_queries(company, *, building_id) -> dict[str, Any]:
    """Ҳафт query-и §49 ҳамчун ``{ном: queryset}``."""
    return {
        "base_page": q_base_page(company),
        "featured": q_featured(company),
        "price_sorted": q_price_sorted(company),
        "area_sorted": q_area_sorted(company),
        "rooms_facet": q_rooms_facet(company),
        "building_floor": q_building_floor(company, building_id),
        "search": q_search(company),
    }


#: Номҳои ҳафт query — барои ``parametrize``.
CATALOG_QUERIES: tuple[str, ...] = (
    "base_page",
    "featured",
    "price_sorted",
    "area_sorted",
    "rooms_facet",
    "building_floor",
    "search",
)
