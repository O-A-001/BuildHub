"""Generation-based cache isolation for public building and floor payloads."""

from __future__ import annotations

import hashlib
from collections.abc import Iterable, Mapping
from typing import Any

from django.core.cache import cache
from django.db.models.signals import post_delete, post_save

CACHE_TTL = 10 * 60


def _generation_key(company_id) -> str:
    return f"public-buildings:generation:{company_id}"


def get_generation(company_id) -> int:
    return int(cache.get(_generation_key(company_id), 1))


def invalidate_company(company_id) -> None:
    key = _generation_key(company_id)
    try:
        cache.incr(key)
    except ValueError:
        cache.set(key, 2, timeout=None)

    # Building state is embedded in project detail, landing cards and sitemap.
    from apps.projects.public_cache import invalidate_company as invalidate_projects

    invalidate_projects(company_id)


def get_payload(key: str):
    return cache.get(f"public-buildings:{key}")


def set_payload(key: str, payload) -> None:
    cache.set(f"public-buildings:{key}", payload, CACHE_TTL)


def _invalidate_instance(sender, instance, **kwargs) -> None:
    company_id = getattr(instance, "company_id", None)
    if company_id is not None:
        invalidate_company(company_id)


for _sender in (
    "properties.BuildingPublicProfile",
    "properties.BuildingPublicGalleryItem",
    "properties.BuildingAmenity",
    "properties.BuildingPublicDocument",
    "properties.FloorPublicProfile",
    # Phase 4.15: парчамҳои `show_price`/`show_area`-и ЯК квартира акнун ба
    # ҷамъбасти бино ва ошёна таъсир мерасонанд (`visible_starting_price`,
    # `visible_area_bounds`). Бе ин сатр хомӯш кардани нарх дар муҳаррир то
    # охири TTL ҳеҷ таъсире надошт — ҷавоби кэши кӯҳна ҳамон нархи пинҳонро
    # бармегардонд ва соҳиб фикр мекард, ки парчам кор намекунад.
    "properties.UnitPublicProfile",
    "properties.Building",
    "properties.Floor",
    "properties.Unit",
    "projects.Project",
    "projects.ProjectPublicProfile",
    "public_site.PublicSiteSettings",
    "files.FileObject",
):
    post_save.connect(
        _invalidate_instance,
        sender=_sender,
        dispatch_uid=f"public_buildings_{_sender.replace('.', '_')}_saved",
    )
    post_delete.connect(
        _invalidate_instance,
        sender=_sender,
        dispatch_uid=f"public_buildings_{_sender.replace('.', '_')}_deleted",
    )


def _invalidate_translation(sender, instance, **kwargs) -> None:
    company_id = getattr(getattr(instance, "profile", None), "company_id", None)
    if company_id is not None:
        invalidate_company(company_id)


for _sender in (
    "properties.BuildingPublicTranslation",
    "properties.FloorPublicTranslation",
):
    post_save.connect(
        _invalidate_translation,
        sender=_sender,
        dispatch_uid=f"public_buildings_{_sender.replace('.', '_')}_saved",
    )
    post_delete.connect(
        _invalidate_translation,
        sender=_sender,
        dispatch_uid=f"public_buildings_{_sender.replace('.', '_')}_deleted",
    )


# =============================================================================
# Phase 4.5 — cache-и каталоги оммавии КВАРТИРАҲО
#
# Ин қисм ба cache-и бино/ошёнаи боло ДАСТ НАМЕРАСОНАД: он generation-и худ,
# префикси худ ва рӯйхати signal-и худро дорад. Сабаб — маҷмӯаи ҳодисаҳои
# бекоркунӣ фарқ мекунад: каталоги квартираҳо ба ҳар тағйири ҳолат/нарх/банди
# ЯК объект ҳассос аст, дар ҳоле ки саҳифаи бино асосан ба profile ва media
# вобаста аст. Агар онҳо як generation медоштанд, ҳар тағйири квартира тамоми
# cache-и биноро низ мепартофт (ва баръакс).
#
# Калид (қарордоди §8): ``apt:<company>:<generation>:<locale>:<sha1(query)>``.
# =============================================================================

APARTMENTS_CACHE_TTL = 10 * 60
APARTMENTS_KEY_PREFIX = "apt"

#: Ҳадди дарозии қимати як параметр дар калиди normalized — муҳофиз аз он ки
#: дархости бо ``search`` -и азим калиди беохир созад. Буриш пеш аз sha1
#: мешавад, бинобар ин калид ҳамеша кӯтоҳ мемонад.
_APARTMENTS_VALUE_MAX_LENGTH = 200


def _apartments_generation_key(company_id) -> str:
    return f"public-apartments:generation:{company_id}"


def _apartments_global_generation_key() -> str:
    """Generation-и ҳодисаҳои ҒАЙРИ-tenant (масалан феатураи глобалӣ)."""
    return "public-apartments:generation:__global__"


def _bump(key: str) -> None:
    """Ҳисобкунакро як воҳид зиёд мекунад (атомӣ, агар backend дастгирӣ кунад).

    ``cache.incr`` вақте калид набошад ``ValueError`` медиҳад — дар он ҳолат
    фавран ба 2 гузошта мешавад, зеро қимати ибтидоии хондашуда 1 аст.
    """
    try:
        cache.incr(key)
    except ValueError:
        cache.set(key, 2, timeout=None)


def get_apartments_generation(company_id) -> str:
    """Token-и версияи cache-и каталог барои як ширкат.

    Ду ҳисобкунакро дар бар мегирад: generation-и ҳамин ширкат ва generation-и
    глобалӣ. Онҳо бо дефис ПАЙВАСТ мешаванд, на ҷамъ карда: ҷамъ (``2+3`` ва
    ``3+2``) ду ҳолати гуногунро ба ҳамон token меовард ва cache-и кӯҳна
    метавонист барқарор шавад.
    """
    company_generation = int(cache.get(_apartments_generation_key(company_id), 1))
    global_generation = int(cache.get(_apartments_global_generation_key(), 1))
    return f"{company_generation}-{global_generation}"


def invalidate_apartments(company_id) -> None:
    """Тамоми cache-и каталоги квартираҳои ин ширкатро бекор мекунад.

    Ҳеҷ калидро нест намекунад — generation-ро зиёд мекунад, бинобар ин
    ҷавобҳои кӯҳна дигар ҳеҷ гоҳ ёфт намешаванд ва бо TTL худ мемиранд. Ин
    функсия ба ``invalidate_company``-и бино ЗАНГ НАМЕЗАНАД (ва баръакс), то
    рекурсия ва бекоркунии зиёдатӣ набошад.
    """
    _bump(_apartments_generation_key(company_id))


def invalidate_apartments_globally() -> None:
    """Бекоркунӣ барои ҲАМАИ ширкатҳо — танҳо барои ҳодисаҳои глобалӣ."""
    _bump(_apartments_global_generation_key())


def _normalize_value(value: Any) -> str:
    """Як қимати параметрро ба сатри канонӣ табдил медиҳад.

    Рӯйхат/маҷмӯа сорт ва аз такрор тоза мешавад: ``features=a,b`` ва
    ``features=b,a`` як дархостанд ва бояд ҳамон калидро гиранд.
    """
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (str, bytes)) or not isinstance(value, Iterable):
        text = str(value)
    else:
        text = ",".join(sorted({str(item).strip() for item in value if str(item).strip()}))
    return text.strip()[:_APARTMENTS_VALUE_MAX_LENGTH]


def normalize_apartment_query(params: Mapping[str, Any] | None) -> str:
    """Дархостро ба сатри КАНОНӢ табдил медиҳад (детерминистӣ ва устувор).

    Тартиби параметрҳо дар URL аҳамият надорад, қиматҳои холӣ партофта
    мешаванд, рӯйхатҳо сорт мешаванд. Пас ду URL-и мантиқан якхела ҳамеша як
    калид мегиранд — вагарна cache-и каталог амалан ҳеҷ гоҳ hit намешуд.
    """
    if not params:
        return ""
    items: list[str] = []
    for key in sorted(params):
        normalized = _normalize_value(params[key])
        if normalized == "":
            continue
        items.append(f"{key}={normalized}")
    return "&".join(items)


def apartments_cache_key(company_id, *, locale: str, params: Mapping[str, Any] | None) -> str:
    """Калиди пурраи cache-и каталог — ``apt:<company>:<gen>:<locale>:<sha1>``.

    ``company_id`` қисми ҲАТМИИ калид аст: бе он ҷавоби ширкати A метавонист
    ба меҳмони ширкати B расад. ``locale`` алоҳида аст, зеро матни ҳамон
    рӯйхат дар се забон фарқ мекунад.
    """
    digest = hashlib.sha1(
        normalize_apartment_query(params).encode("utf-8"),
        usedforsecurity=False,
    ).hexdigest()
    generation = get_apartments_generation(company_id)
    return f"{APARTMENTS_KEY_PREFIX}:{company_id}:{generation}:{locale}:{digest}"


def get_apartments_payload(key: str):
    return cache.get(key)


def set_apartments_payload(key: str, payload) -> None:
    """Ҷавоби ОММАВИРО дар cache мегузорад.

    ОГОҲӢ: ҷавоби preview ҲЕҶ ГОҲ ба ин ҷо намерасад — калиди preview
    generation надорад ва қабати view-и preview умуман cache-ро истифода
    намебарад (``Cache-Control: no-store``).
    """
    cache.set(key, payload, APARTMENTS_CACHE_TTL)


# --- signal-ҳои бекоркунӣ (қарордоди §8) ------------------------------------
#
# Ҳар қатор дар ҷадвали зерин як ҳодисаи қарордодро мепӯшонад:
#
# | Ҳодиса                              | Sender                              |
# |-------------------------------------|-------------------------------------|
# | ҳолат/нарх/масоҳат/навъи объект     | properties.Unit                     |
# | профили оммавӣ ва медиаи он         | properties.UnitPublicProfile        |
# | матни оммавии объект                | properties.UnitPublicTranslation    |
# | феатураи объект                     | properties.UnitFeatureValue         |
# | таърифи феатура (филтрҳо)           | properties.UnitFeatureDefinition    |
# | БАНД: create/expire/cancel/release  | reservations.Reservation            |
# | publication-и лоиҳа                 | projects.Project(+PublicProfile)    |
# | publication-и бино                  | properties.Building(+PublicProfile) |
# | publication-и ошёна                 | properties.Floor(+PublicProfile)    |
# | метадодаи файли public              | files.FileObject                    |
# | ҳолати сайти оммавӣ                 | public_site.PublicSiteSettings      |
# | ҳолати худи tenant                  | companies.Company                   |


def _invalidate_apartments_instance(sender, instance, **kwargs) -> None:
    company_id = getattr(instance, "company_id", None)
    if company_id is not None:
        invalidate_apartments(company_id)


for _sender in (
    "properties.Unit",
    "properties.UnitPublicProfile",
    "properties.UnitFeatureValue",
    "properties.UnitMedia",
    "properties.Building",
    "properties.BuildingPublicProfile",
    "properties.Floor",
    "properties.FloorPublicProfile",
    "projects.Project",
    "projects.ProjectPublicProfile",
    "public_site.PublicSiteSettings",
    "files.FileObject",
    "reservations.Reservation",
):
    post_save.connect(
        _invalidate_apartments_instance,
        sender=_sender,
        dispatch_uid=f"public_apartments_{_sender.replace('.', '_')}_saved",
    )
    post_delete.connect(
        _invalidate_apartments_instance,
        sender=_sender,
        dispatch_uid=f"public_apartments_{_sender.replace('.', '_')}_deleted",
    )


def _invalidate_apartments_translation(sender, instance, **kwargs) -> None:
    company_id = getattr(getattr(instance, "profile", None), "company_id", None)
    if company_id is not None:
        invalidate_apartments(company_id)


for _sender in ("properties.UnitPublicTranslation",):
    post_save.connect(
        _invalidate_apartments_translation,
        sender=_sender,
        dispatch_uid=f"public_apartments_{_sender.replace('.', '_')}_saved",
    )
    post_delete.connect(
        _invalidate_apartments_translation,
        sender=_sender,
        dispatch_uid=f"public_apartments_{_sender.replace('.', '_')}_deleted",
    )


def _invalidate_apartments_company(sender, instance, **kwargs) -> None:
    """Ҳолати худи tenant (suspended/deleted) — ``pk`` ҳамон ``company_id`` аст."""
    if instance.pk is not None:
        invalidate_apartments(instance.pk)


post_save.connect(
    _invalidate_apartments_company,
    sender="companies.Company",
    dispatch_uid="public_apartments_companies_Company_saved",
)
post_delete.connect(
    _invalidate_apartments_company,
    sender="companies.Company",
    dispatch_uid="public_apartments_companies_Company_deleted",
)


def _invalidate_apartments_feature_definition(sender, instance, **kwargs) -> None:
    """Таърифи феатура метавонад ГЛОБАЛӢ бошад (``company=NULL``).

    Таърифи глобалӣ ба ҳамаи tenant-ҳо дахл дорад, бинобар ин ҳисобкунаки
    глобалӣ зиёд мешавад — рӯйхати ширкатҳоро гаштан (ва ҳазорҳо ``incr``)
    лозим намеояд.
    """
    company_id = getattr(instance, "company_id", None)
    if company_id is None:
        invalidate_apartments_globally()
    else:
        invalidate_apartments(company_id)


post_save.connect(
    _invalidate_apartments_feature_definition,
    sender="properties.UnitFeatureDefinition",
    dispatch_uid="public_apartments_properties_UnitFeatureDefinition_saved",
)
post_delete.connect(
    _invalidate_apartments_feature_definition,
    sender="properties.UnitFeatureDefinition",
    dispatch_uid="public_apartments_properties_UnitFeatureDefinition_deleted",
)
