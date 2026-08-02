"""Ҳалли redirect-и доимии (301) роҳҳои оммавӣ — таърих ва каноникӣ (4.14).

МАСЪАЛА
-------
Як объекти оммавӣ метавонад аз рӯи ДУ ё зиёда роҳ дастрас бошад:

1. **Slug-и кӯҳна.** Профили ``unpublished`` метавонад номи худро иваз кунад ва
   боз нашр шавад; истиноди берунӣ ба slug-и кӯҳна мемонад (барои квартираҳо
   ``UnitPublicSlugHistory`` ҳамин ҳолатро сабт мекунад — Phase 4.6).
2. **Шакли ғайриканоникии ҳамон slug.** Ҷустуҷӯи оммавӣ дар ҳама ҷо
   ``__iexact`` аст (``projects.public_services``, ``services_content``,
   ``properties.public_catalog``), бинобар ин ``/tg/projects/DEMO-Residence``
   ҲАМОН саҳифаро бо коди 200 медиҳад, ки ``/tg/projects/demo-residence``.
   Барои crawler ин ду URL-и ҷудогона бо мазмуни якхела аст — дубликати
   классикӣ, ки бюҷети crawl-и tenant-ро мехӯрад.

Ҳарду ҳолат ЯГОНА ҷавоб доранд: ҷавоби 301 ба роҳи КАНОНИКӢ. Ин модул ҳамон
роҳро ҳисоб мекунад; худи HTTP-и 301 дар қабати саҳифаи Next иҷро мешавад
(fetch-и SSR redirect-и APIро худаш пайгирӣ мекунад ва меҳмон ҳеҷ гоҳ 301-ро
намедид).

АМНИЯТ — ЧАРО ИН ҶО ФАҚАТ РОҲ (PATH) БАРМЕГАРДАД
------------------------------------------------
Сарҳади оммавӣ ҲЕҶ ГОҲ URL-и мутлақ намедиҳад. Агар ҳадаф аз маълумоти база
меомад ва ба ``Location:`` рост мерафт, як slug-и вайрон (``//evil.tld``,
``https://evil.tld``, ``\\evil.tld``, ``/\evil.tld``) ба **open redirect**
табдил меёфт. Барои ҳамин:

* натиҷа ҳамеша бо ``/{locale}/`` сар мешавад ва аз ``_SAFE_PATH_RE`` мегузарад;
* ҳар сегмент аз ``_SAFE_SEGMENT_RE`` мегузарад (танҳо ``a-z0-9-_``), яъне
  ``.``, ``/``, ``\``, ``:``, ``%`` ва фосила ғайриимкон аст;
* агар санҷиш нашавад — ``None`` (яъне 404-и оддӣ), на ҳадафи «наздиктарин».

ИЗОЛЯТСИЯИ TENANT
-----------------
Ҳар ҷустуҷӯ ҳатман бо ``company``-и ҳалшуда маҳдуд аст ва ҳеҷ функсия
``company``-ро аз параметр «тахмин» намекунад. Slug-и ширкати А ҳеҷ гоҳ ба
объекти ширкати Б redirect намекунад — тест маҳз ҳаминро месанҷад.
"""

from __future__ import annotations

import re
from typing import Any

#: Навъҳои дастгиришавандаи ҳадаф. Ҳар кадом ба ЯК route-и frontend мувофиқ аст.
REDIRECT_KINDS: tuple[str, ...] = (
    "project",
    "building",
    "apartment",
    "news",
    "blog",
    "promotion",
    "page",
)

#: Навъи мазмун → сегменти роҳи frontend (ойинаи ``DETAIL_ROUTE_BY_TYPE``).
#: ``""`` = саҳифаи статикӣ дар решаи locale (``/{locale}/{slug}``).
_CONTENT_SEGMENTS: dict[str, str] = {
    "news": "news",
    "blog": "blog",
    "promotion": "promotions",
    "page": "",
}

#: Сегменти роҳ — маҳз ҳамон алифбои ``SlugField``-и ASCII.
_SAFE_SEGMENT_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,119}$")

#: Роҳи пурраи оммавӣ: `/`, сегментҳои бехатар, БЕ query, БЕ fragment,
#: БЕ `//` дар аввал (protocol-relative URL) ва БЕ `.` (traversal).
_SAFE_PATH_RE = re.compile(r"^(?:/[a-z0-9][a-z0-9_-]{0,119}){2,5}$")


# =============================================================================
# Ёварони бехатарӣ
# =============================================================================
def _clean(value: Any) -> str:
    return str(value or "").strip()


def normalize_slug(value: Any) -> str:
    """Slug-и дархостшударо ба шакли муқоиса меорад (танҳо буриш + lowercase).

    ҲЕҶ ислоҳи «меҳрубонона» намешавад: агар корбар ``foo bar``-ро оварад, он
    slug-и нодуруст мемонад ва ҳеҷ ҳадаф намеёбад. Ислоҳи ниҳонӣ метавонист ду
    slug-и гуногунро ба як ҳадаф мебаст.
    """
    return _clean(value).lower()


def is_safe_segment(value: Any) -> bool:
    """Оё сатр метавонад як сегменти бехатари роҳ бошад?"""
    return bool(_SAFE_SEGMENT_RE.match(_clean(value)))


def is_safe_public_path(path: Any) -> bool:
    """Оё натиҷа роҳи ДОХИЛИИ бехатар аст (муҳофизи open redirect)?"""
    return bool(_SAFE_PATH_RE.match(_clean(path)))


def _safe_path(*segments: str) -> str | None:
    """Роҳро аз сегментҳо месозад ва онро аз ҳарду санҷиш мегузаронад."""
    parts = [_clean(segment) for segment in segments if _clean(segment)]
    if not parts or not all(is_safe_segment(part) for part in parts):
        return None
    path = "/" + "/".join(parts)
    return path if is_safe_public_path(path) else None


def _site_locale(site: Any, locale: Any) -> str | None:
    """Локали дархостшуда, агар сайт онро дастгирӣ кунад; вагарна ``None``.

    Локали бегона ҳеҷ гоҳ ба роҳи ҳадаф намеафтад: он ҷо саҳифа вуҷуд надорад
    ва redirect crawler-ро ба 404 мебурд.
    """
    candidate = normalize_slug(locale)
    supported = [str(loc) for loc in (site.supported_locales or []) if loc]
    if candidate and candidate in supported:
        return candidate
    return None


# =============================================================================
# Ҳадафҳои каноникӣ аз рӯи навъ
# =============================================================================
def _project_target(company: Any, slug: str) -> str | None:
    """Slug-и каноникии лоиҳаи НАШРШУДА (ҳамон селектори ``detail_payload``)."""
    from apps.projects.models import Project, ProjectPublicProfile

    profile = (
        ProjectPublicProfile.objects.filter(
            company=company,
            is_public=True,
            public_slug__iexact=slug,
            publication_status=ProjectPublicProfile.Status.PUBLISHED,
            project__is_active=True,
            project__deleted_at__isnull=True,
        )
        .exclude(project__status__in=(Project.Status.ARCHIVED, Project.Status.CANCELLED))
        .only("public_slug")
        .first()
    )
    return profile.public_slug if profile is not None else None


def _building_target(company: Any, project_slug: str, slug: str) -> tuple[str, str] | None:
    """Ҷуфти каноникии (лоиҳа, бино) — ҳарду сегмент бояд каноникӣ шаванд."""
    from apps.projects.models import ProjectPublicProfile
    from apps.properties.models import Building, BuildingPublicProfile

    profile = (
        BuildingPublicProfile.objects.select_related("building__project__public_profile")
        .filter(
            company=company,
            is_public=True,
            public_slug__iexact=slug,
            publication_status=BuildingPublicProfile.Status.PUBLISHED,
            building__is_active=True,
            building__deleted_at__isnull=True,
            building__project__is_active=True,
            building__project__deleted_at__isnull=True,
            building__project__public_profile__public_slug__iexact=project_slug,
            building__project__public_profile__is_public=True,
            building__project__public_profile__publication_status=(
                ProjectPublicProfile.Status.PUBLISHED
            ),
        )
        .exclude(
            building__status__in=(
                Building.Status.ARCHIVED,
                Building.Status.CANCELLED,
            )
        )
        .first()
    )
    if profile is None:
        return None
    return profile.building.project.public_profile.public_slug, profile.public_slug


def _apartment_target(company: Any, slug: str) -> str | None:
    """Slug-и каноникии квартира: профили ЗИНДА, вагарна таърихи redirect.

    Тартиб ҚАСДАН чунин аст: агар slug ҳоло ба ягон профили нашршуда тааллуқ
    дошта бошад, ҳамон ҳадаф аст — таърих ҳеҷ гоҳ профили зиндаро намепӯшонад
    (ҳамон қоидаи ``public_detail``).
    """
    from apps.properties import public_catalog, public_services

    live = public_catalog._base_queryset(company).filter(public_slug__iexact=slug).first()
    if live is not None:
        return live.public_slug

    historic = public_services.unit_slug_redirect_target(company, slug)
    if not historic:
        return None
    # Ҳадафи таърих бояд ҲОЛО ҳам оммавӣ бошад: профили аз нашр гирифташуда
    # 404 медиҳад ва redirect ба он занҷири «301 → 404» месохт.
    target = public_catalog._base_queryset(company).filter(public_slug__iexact=historic).first()
    if target is None:
        return None
    return str(target.public_slug)


def _content_target(site: Any, content_type: str, slug: str) -> str | None:
    """Slug-и каноникии як воҳиди мазмуни НАШРШУДА (ҳамон селектори CMS)."""
    from apps.public_site.services_content import feature_enabled, published_queryset

    if not feature_enabled(site, content_type):
        return None
    row = published_queryset(site.company, content_type).filter(slug__iexact=slug).first()
    return row.slug if row is not None else None


# =============================================================================
# API-и модул
# =============================================================================
def resolve_redirect(
    site: Any,
    *,
    kind: str,
    slug: Any,
    locale: Any,
    project_slug: Any = None,
) -> str | None:
    """Роҳи КАНОНИКИИ дохилӣ ё ``None``.

    ``None`` маънои «redirect нест» дорад ва ду ҳолати ҳархела дорад, ки барои
    даъваткунанда ФАРҚ НАДОРАНД: ё объект вуҷуд надорад (саҳифа 404 медиҳад),
    ё роҳи дархостшуда аллакай каноникӣ аст (саҳифа 200 медиҳад). Ҳарду ҳолат
    набояд redirect диҳанд, бинобар ин як қимат кофист ва ҳеҷ маълумоти
    иловагӣ ба сарҳади оммавӣ намебарояд.
    """
    resolved_locale = _site_locale(site, locale)
    if resolved_locale is None or kind not in REDIRECT_KINDS:
        return None

    # `raw` — маҳз ҳамон сатре, ки дар URL буд; `lookup` — шакли муқоиса.
    # ФАРҚИ ОНҲО МУҲИМ АСТ: агар муқоиса бо шакли lowercase мерафт, `/PROJECT-A`
    # «аллакай каноникӣ» ҳисоб мешуд ва ҳеҷ гоҳ 301 намегирифт — маҳз ҳамон
    # дубликате, ки ин модул барои ҳалли он навишта шудааст.
    raw = _clean(slug)
    lookup = normalize_slug(raw)
    if not is_safe_segment(lookup):
        return None

    raw_project = _clean(project_slug)
    company = site.company
    target_segments: tuple[str, ...]
    raw_segments: tuple[str, ...]

    if kind == "project":
        target = _project_target(company, lookup)
        if target is None:
            return None
        target_segments = ("projects", target)
        raw_segments = ("projects", raw)
    elif kind == "building":
        lookup_project = normalize_slug(raw_project)
        if not is_safe_segment(lookup_project):
            return None
        pair = _building_target(company, lookup_project, lookup)
        if pair is None:
            return None
        target_segments = ("projects", pair[0], "buildings", pair[1])
        raw_segments = ("projects", raw_project, "buildings", raw)
    elif kind == "apartment":
        if not site.feature_apartments:
            return None
        target = _apartment_target(company, lookup)
        if target is None:
            return None
        target_segments = ("apartments", target)
        raw_segments = ("apartments", raw)
    else:
        target = _content_target(site, kind, lookup)
        if target is None:
            return None
        segment = _CONTENT_SEGMENTS[kind]
        target_segments = (segment, target) if segment else (target,)
        raw_segments = (segment, raw) if segment else (raw,)

    path = _safe_path(resolved_locale, *target_segments)
    if path is None:
        return None
    # Роҳи аллакай каноникӣ redirect намехоҳад — вагарна ҳар дархост як
    # гардиши беҳудаи 301 мегирифт (ва crawler занҷири бепоён мебинад).
    if target_segments == raw_segments:
        return None
    return path
