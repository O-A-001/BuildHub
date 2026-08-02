"""Қабати хидматии офисҳои оммавӣ (Phase 4.13).

ЯГОНА манбаи ҳақиқат барои давраи ҳаёти ``PublicOffice`` ва
``PublicOfficeTranslation``. Ҳеҷ view ва ҳеҷ serializer ин сатрҳоро
мустақиман наменависад.

Қоидаҳои асосии домен:

1. **Ҳеҷ офис худкор нашр намешавад.** ``create_office`` ҳамеша ``draft``
   месозад; ``publish_office`` валидатсияи пурраро мегузаронад ва snapshot-ро
   якбора менависад.
2. **Матн аз snapshot, далел аз сатри зинда.** ``published_snapshot`` ТАНҲО
   матни таҳриршавандаро (тарҷумаҳо) нигоҳ медорад. Телефон, почта, суроға,
   координат ва соатҳои корӣ ҳамеша аз сатри ЗИНДА хонда мешаванд: агар онҳо
   ях мекарданд, ширкат рақами кӯҳнаи хомӯшшударо то нашри дубора нишон медод —
   ин зарари бевоситаи бизнесӣ аст, на номувофиқатии косметикӣ.
3. **Дарвозаи оммавӣ се қабат дорад:** ширкат фаъол → сайт published ва
   ``is_enabled`` → худи офис ``published`` ва ``is_public``. Ҳар як аз онҳо
   офисро ФАВРАН аз рӯйхат мебарорад; ҳеҷ парчами денормализатсияшуда нигоҳ
   дошта намешавад.
4. **``show_*`` дарвозаи маълумот аст.** ``show_phones=False`` маънои «рӯйхати
   телефон умуман дода намешавад»-ро дорад — на «дар UI пинҳон». Ҳамон
   инварианти «filter-what-you-show»-и Phase 4.5: маълумоте, ки серверро тарк
   кард, пинҳон ҳисоб намешавад.
"""

from __future__ import annotations

from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err

from . import validators
from .models_office import PublicOffice, PublicOfficeTranslation
from .services import (  # иҷозатҳо такрор карда намешаванд — як манбаи ҳақиқат
    MANAGE_PERMISSION,
    PUBLISH_PERMISSION,
    VIEW_PERMISSION,
)
from .validators_office import (
    normalize_email_list,
    normalize_phone_list,
    normalize_working_hours,
)

__all__ = [
    "MANAGE_PERMISSION",
    "OFFICE_ENTITY",
    "PUBLISH_PERMISSION",
    "VIEW_PERMISSION",
    "build_office_snapshot",
    "create_office",
    "delete_office",
    "office_publish_blockers",
    "public_offices_payload",
    "publish_office",
    "reorder_offices",
    "replace_translations",
    "unpublish_office",
    "update_office",
]

#: Slug-и entity барои audit.
OFFICE_ENTITY = "public_site_office"

#: Ҳадди офисҳои ЯК ширкат. Рӯйхати дарозтар аз ин на саҳифаи «Офисҳо», балки
#: воридоти нодурустро ифода мекунад ва ҳам cache, ҳам харитаро ғарқ мекунад.
MAX_OFFICES_PER_COMPANY = 50

#: Майдонҳое, ки PATCH тағйир дода метавонад. ``publication_status``,
#: ``is_public``, ``published_at`` ва ``published_snapshot`` ҚАСДАН нестанд:
#: онҳо ТАНҲО тавассути publish/unpublish ҳаракат мекунанд — вагарна нашр аз
#: як роҳи танг ба чор роҳи параллел табдил меёфт.
UPDATABLE_FIELDS: tuple[str, ...] = (
    "name",
    "office_type",
    "address",
    "city",
    "district",
    "region",
    "country",
    "postal_code",
    "latitude",
    "longitude",
    "phones",
    "emails",
    "working_hours",
    "display_order",
    "is_primary",
    "show_map",
    "show_phones",
    "show_emails",
    "show_working_hours",
)

#: Майдонҳои таҳриршавандаи тарҷума.
TRANSLATION_FIELDS: tuple[str, ...] = ("title", "address_line", "description", "directions")


# --- Cache ---------------------------------------------------------------------
def _invalidate(company_id) -> None:
    """Cache-и оммавиро бекор мекунад.

    Ҳисобкунаки МАВҶУДАи ``apps.projects.public_cache`` истифода мешавад, на
    ҳисобкунаки нав. Сабаб: офис аллакай ҷузъи payload-и ``/locations/`` аст
    (Phase 4.8) ва ҳамон ҳисобкунакро истифода мебарад. Ду ҳисобкунаки
    мустақил маънои онро медошт, ки тағйири офис яке аз ду cache-ро кӯҳна
    мемонад — маҳз ҳамон камбудӣ, ки дар Phase 4.5 барои банди объект сабт шуд.
    """
    from apps.projects.public_cache import invalidate_company

    invalidate_company(company_id)


# --- Ёридиҳандаҳо ---------------------------------------------------------------
def _company_offices(company):
    return PublicOffice.objects.for_company(company).alive()


def _demote_primary(company, *, exclude_pk=None) -> None:
    """Дар як ширкат танҳо ЯК офиси асосӣ мемонад."""
    rows = _company_offices(company).filter(is_primary=True)
    if exclude_pk is not None:
        rows = rows.exclude(pk=exclude_pk)
    rows.update(is_primary=False, updated_at=timezone.now())


def _normalize_payload(data: dict[str, Any]) -> dict[str, Any]:
    """Майдонҳои рӯйхатиро ба шакли каноникӣ меорад.

    Normalization ҳатман ПЕШ аз ``full_clean`` меравад: сатри «  +992 44 …  »
    бо фосилаи атроф ҳам валидатсияро мешикаст, ҳам дар корт ғалат менамуд.
    """
    payload = dict(data)
    if "phones" in payload:
        payload["phones"] = normalize_phone_list(payload["phones"])
    if "emails" in payload:
        payload["emails"] = normalize_email_list(payload["emails"])
    if "working_hours" in payload:
        payload["working_hours"] = normalize_working_hours(payload["working_hours"])
    for field in ("name", "address", "city", "district", "region", "country", "postal_code"):
        if field in payload and payload[field] is not None:
            payload[field] = str(payload[field]).strip()
    return payload


def _guard_unknown(data: dict[str, Any]) -> None:
    unknown = sorted(set(data) - set(UPDATABLE_FIELDS))
    if unknown:
        raise err.ValidationError(
            "Майдон(ҳо)-и номаълум ё тағйирнопазир.",
            details=[{"field": name, "code": "unknown_field"} for name in unknown],
        )


def _auditable(value: Any) -> Any:
    if hasattr(value, "isoformat"):
        return value.isoformat()
    if isinstance(value, (dict, list, bool, int, str)) or value is None:
        return value
    return str(value)


# --- CRUD -----------------------------------------------------------------------
def create_office(company, data: dict[str, Any], *, actor=None, request=None) -> PublicOffice:
    """Офиси нав дар ҳолати ``draft``. ҲЕҶ ГОҲ publish намекунад."""
    _guard_unknown(data)
    if _company_offices(company).count() >= MAX_OFFICES_PER_COMPANY:
        raise err.BusinessRuleViolation(
            "Шумораи офисҳо аз ҳад зиёд аст.",
            details={"reason": "office_limit_reached", "limit": MAX_OFFICES_PER_COMPANY},
        )
    payload = _normalize_payload(data)
    office = PublicOffice(company=company, **payload)
    office.full_clean(exclude=["company"])
    try:
        with transaction.atomic():
            if office.is_primary:
                _demote_primary(company)
            office.save()
    except IntegrityError as exc:
        raise err.Conflict(
            "Офиси асосӣ аллакай мавҷуд аст.",
            details={"reason": "primary_office_exists"},
        ) from exc
    audit.record(
        "public_site.office_created",
        company=company,
        actor=actor,
        entity_type=OFFICE_ENTITY,
        entity_id=office.pk,
        entity_label=office.name,
        new_values={name: _auditable(getattr(office, name)) for name in payload},
        request=request,
    )
    _invalidate(company.id)
    return office


def update_office(
    office: PublicOffice, data: dict[str, Any], *, actor=None, request=None
) -> PublicOffice:
    """Навсозии офис. Сатр бояд аллакай ҚУЛФ шуда бошад (``LockedVersionMixin``)."""
    _guard_unknown(data)
    payload = _normalize_payload(data)
    old_values = {name: _auditable(getattr(office, name)) for name in payload}
    for name, value in payload.items():
        setattr(office, name, value)
    office.full_clean(exclude=["company"])
    office.bump_version()
    try:
        with transaction.atomic():
            if office.is_primary:
                _demote_primary(office.company, exclude_pk=office.pk)
            office.save()
    except IntegrityError as exc:
        raise err.Conflict(
            "Офиси асосӣ аллакай мавҷуд аст.",
            details={"reason": "primary_office_exists"},
        ) from exc
    audit.record(
        "public_site.office_updated",
        company=office.company,
        actor=actor,
        entity_type=OFFICE_ENTITY,
        entity_id=office.pk,
        entity_label=office.name,
        old_values=old_values,
        new_values={name: _auditable(getattr(office, name)) for name in payload},
        request=request,
    )
    _invalidate(office.company_id)
    return office


def delete_office(office: PublicOffice, *, actor=None, request=None) -> None:
    """Soft-delete. Офиси НАШРШУДА аввал бояд unpublish шавад.

    Ин қоидаи қасдан сахт аст: нест кардани сатри нашршуда истиноди хориҷиро
    хомӯшона мекушт ва дар audit «ҳазф» ва «аз сайт баромадан» як ҳодиса
    менамуданд. Ду қадам ду ниятро аз ҳам ҷудо мекунад.
    """
    if office.publication_status == PublicOffice.Status.PUBLISHED:
        raise err.Conflict(
            "Офиси нашршуда нест карда намешавад.",
            details={"reason": "office_published"},
        )
    office.deleted_at = timezone.now()
    office.is_primary = False
    office.save(update_fields=["deleted_at", "is_primary", "updated_at"])
    audit.record(
        "public_site.office_deleted",
        company=office.company,
        actor=actor,
        entity_type=OFFICE_ENTITY,
        entity_id=office.pk,
        entity_label=office.name,
        severity="notice",
        request=request,
    )
    _invalidate(office.company_id)


def reorder_offices(
    company, public_ids: list[str], *, actor=None, request=None
) -> list[PublicOffice]:
    """Тартиби намоишро аз рӯйхати ПУРРАи ``public_id`` аз нав месозад.

    Рӯйхат бояд ПУРРА бошад (ҳамаи офисҳои зинда, бе такрор ва бе бегона):
    тартиби қисман маънои муайян надорад — ду сатри «дар ҷои 0» пайдо мешуданд
    ва натиҷа аз тартиби дохилии база вобаста мешуд.
    """
    rows = list(_company_offices(company))
    known = {str(row.public_id): row for row in rows}
    seen: set[str] = set()
    ordered: list[PublicOffice] = []
    for raw in public_ids:
        key = str(raw)
        if key in seen:
            raise err.ValidationError(
                "Рӯйхати тартиб такрор дорад.",
                details={"reason": "duplicate_office", "public_id": key},
            )
        row = known.get(key)
        if row is None:
            raise err.ValidationError(
                "Офис ёфт нашуд.",
                details={"reason": "unknown_office", "public_id": key},
            )
        seen.add(key)
        ordered.append(row)
    if len(ordered) != len(rows):
        raise err.ValidationError(
            "Рӯйхати тартиб бояд ҳамаи офисҳоро дар бар гирад.",
            details={"reason": "incomplete_order", "expected": len(rows), "received": len(ordered)},
        )
    with transaction.atomic():
        for position, row in enumerate(ordered):
            if row.display_order != position:
                row.display_order = position
                row.bump_version()
                row.save(update_fields=["display_order", "row_version", "updated_at"])
    audit.record(
        "public_site.office_reordered",
        company=company,
        actor=actor,
        entity_type=OFFICE_ENTITY,
        entity_id=None,
        entity_label="offices",
        new_values={"order": [str(row.public_id) for row in ordered]},
        request=request,
    )
    _invalidate(company.id)
    return ordered


def replace_translations(
    office: PublicOffice, rows: dict[str, dict[str, Any]], *, actor=None, request=None
) -> PublicOffice:
    """Тарҷумаҳоро иваз мекунад (upsert барои локалҳои додашуда).

    Локали набуда даст НАМЕХӮРАД: PATCH-и як забон набояд ду забони дигарро
    хомӯшона нест кунад. Барои нест кардан локал бо ``title`` -и холӣ фиристода
    мешавад.
    """
    unknown_locales = sorted(set(rows) - set(validators.ALLOWED_LOCALES))
    if unknown_locales:
        raise err.ValidationError(
            "Локали дастгиринашаванда.",
            details=[
                {"field": "translations", "code": "unsupported_locale", "value": loc}
                for loc in unknown_locales
            ],
        )
    with transaction.atomic():
        for locale, payload in rows.items():
            unknown = sorted(set(payload) - set(TRANSLATION_FIELDS))
            if unknown:
                raise err.ValidationError(
                    "Майдони номаълуми тарҷума.",
                    details=[{"field": name, "code": "unknown_field"} for name in unknown],
                )
            title = str(payload.get("title") or "").strip()
            if not title:
                PublicOfficeTranslation.objects.filter(office=office, locale=locale).delete()
                continue
            row, _created = PublicOfficeTranslation.objects.get_or_create(
                office=office, locale=locale, defaults={"title": title}
            )
            row.title = title
            for field in TRANSLATION_FIELDS:
                if field == "title":
                    continue
                if field in payload:
                    setattr(row, field, str(payload.get(field) or "").strip())
            row.full_clean()
            row.bump_version()
            row.save()
    audit.record(
        "public_site.office_translations_updated",
        company=office.company,
        actor=actor,
        entity_type=OFFICE_ENTITY,
        entity_id=office.pk,
        entity_label=office.name,
        new_values={"locales": sorted(rows)},
        request=request,
    )
    _invalidate(office.company_id)
    return office


# --- Нашр -----------------------------------------------------------------------
def office_publish_blockers(office: PublicOffice) -> list[str]:
    """ЯГОНА ҷое, ки қоидаҳои нашри офисро медонад.

    Ҳам ``publish_office`` ва ҳам dashboard (пешнамоиши сабабҳо) маҳз ҳаминро
    даъват мекунанд — ду нусхаи қоида дер ё зуд аз ҳам ҷудо мешаванд.
    """
    missing: list[str] = []
    company = office.company
    if getattr(company, "deleted_at", None) is not None or not company.is_active:
        missing.append("company_not_active")

    site = getattr(company, "public_site", None)
    if site is None:
        missing.append("site_not_configured")
    else:
        default_locale = str(site.default_locale)
        has_default_title = (
            office.translations.filter(locale=default_locale).exclude(title="").exists()
        )
        if not has_default_title:
            # Бе сарлавҳа дар локали ПЕШФАРЗ корт дар ҳамон забон холӣ мебуд,
            # ва fallback-и сарҳади оммавӣ маҳз ба ҳамин локал такя мекунад.
            missing.append("default_locale_title_required")

    if not office.address.strip() and not office.has_coordinates:
        # Офиси бе суроға ва бе координат ҳеҷ маълумоти корӣ надорад.
        missing.append("location_required")
    if not office.phones and not office.emails:
        missing.append("contact_required")
    if office.show_map and not office.has_coordinates:
        # ``show_map=True`` бе координат ваъдаи иҷронашаванда аст.
        missing.append("coordinates_required")
    return missing


def build_office_snapshot(office: PublicOffice) -> dict[str, Any]:
    """Snapshot-и МАТНИИ офис — ТАНҲО тарҷумаҳо.

    Далелҳои корӣ (телефон, соат, суроға, координат) қасдан НЕСТАНД: ниг.
    docstring-и модул, банди 2.
    """
    translations: dict[str, dict[str, str]] = {}
    for row in office.translations.all().order_by("locale"):
        translations[row.locale] = {
            "title": row.title,
            "address_line": row.address_line,
            "description": row.description,
            "directions": row.directions,
        }
    return {"version": 1, "translations": translations}


def publish_office(office: PublicOffice, *, actor=None, request=None) -> PublicOffice:
    """Офисро ба сарҳади оммавӣ мебарорад. Сатр бояд аллакай қулф шуда бошад."""
    missing = office_publish_blockers(office)
    if missing:
        raise err.BusinessRuleViolation(
            "Офис барои нашр омода нест.",
            code="office_publish_validation_failed",
            details={"missing": missing},
        )
    office.published_snapshot = build_office_snapshot(office)
    office.publication_status = PublicOffice.Status.PUBLISHED
    office.is_public = True
    office.published_at = timezone.now()
    office.published_by = actor if getattr(actor, "pk", None) else None
    office.bump_version()
    office.save(
        update_fields=[
            "published_snapshot",
            "publication_status",
            "is_public",
            "published_at",
            "published_by",
            "row_version",
            "updated_at",
        ]
    )
    audit.record(
        "public_site.office_published",
        company=office.company,
        actor=actor,
        entity_type=OFFICE_ENTITY,
        entity_id=office.pk,
        entity_label=office.name,
        severity="notice",
        request=request,
    )
    _invalidate(office.company_id)
    return office


def unpublish_office(office: PublicOffice, *, actor=None, request=None) -> PublicOffice:
    """Офисро аз сарҳади оммавӣ мегирад (``unpublished``).

    ``published_snapshot`` ҚАСДАН нест карда намешавад: он таърихи он аст, ки
    маҳз чӣ ба омма рафта буд — маълумоти зарурии аудит.
    """
    if office.publication_status != PublicOffice.Status.PUBLISHED:
        raise err.Conflict(
            "Офис ҳоло нашр нашудааст.",
            details={"reason": "office_not_published", "status": office.publication_status},
        )
    office.publication_status = PublicOffice.Status.UNPUBLISHED
    office.is_public = False
    office.bump_version()
    office.save(update_fields=["publication_status", "is_public", "row_version", "updated_at"])
    audit.record(
        "public_site.office_unpublished",
        company=office.company,
        actor=actor,
        entity_type=OFFICE_ENTITY,
        entity_id=office.pk,
        entity_label=office.name,
        severity="notice",
        request=request,
    )
    _invalidate(office.company_id)
    return office


# --- Сарҳади оммавӣ ---------------------------------------------------------------
def published_offices(company):
    """Selector-и ЯГОНАи офисҳои оммавӣ — ҳар ду ҷои хониш ҳаминро мегирад."""
    return (
        PublicOffice.objects.for_company(company)
        .alive()
        .filter(publication_status=PublicOffice.Status.PUBLISHED, is_public=True)
        .order_by("-is_primary", "display_order", "public_id")
    )


def _snapshot_text(office: PublicOffice, locale: str, default_locale: str) -> dict[str, str]:
    """Матни НАШРШУДА барои локали дархост (fallback — локали пешфарзи сайт)."""
    snapshot = office.published_snapshot or {}
    rows = snapshot.get("translations") if isinstance(snapshot, dict) else None
    if not isinstance(rows, dict):
        return {}
    row = rows.get(locale)
    if not isinstance(row, dict):
        row = rows.get(default_locale)
    return row if isinstance(row, dict) else {}


def _external_map_url(lat, lng) -> str:
    """Истиноди берунаи харита — ҳамон функсияи Phase 4.8 (``views_locations``).

    Import дар дохили функсия аст: ``views_locations`` модули view-ро мебарорад
    ва import-и сатҳи модул занҷири барвақти ``urls``-ро мекашид.
    """
    from .views_locations import _external_map_url as build

    return build(lat, lng)


def _geo_uri(lat, lng) -> str:
    """``geo:`` URI — ҳамон функсияи Phase 4.8."""
    from .views_locations import _geo_uri as build

    return build(lat, lng)


def office_public_row(office: PublicOffice, locale: str, default_locale: str) -> dict[str, Any]:
    """Як сатри сарҳади оммавӣ — маҳз ҳамон майдонҳо, ки serializer эълон мекунад."""
    text = _snapshot_text(office, locale, default_locale)
    title = str(text.get("title") or "").strip() or office.name
    address = str(text.get("address_line") or "").strip() or office.address
    # ``has_coordinates`` ҳарду майдонро месанҷад, вале type checker инро
    # намебинад — бинобар ин қиматҳо ошкоро гирифта мешаванд.
    latitude, longitude = office.latitude, office.longitude
    show_coords = office.show_map and latitude is not None and longitude is not None
    return {
        # Калиди устувори DOM/React — ID-и хоми база НЕСТ.
        "key": f"office:{office.public_id}",
        "public_id": str(office.public_id),
        "office_type": office.office_type,
        "is_primary": office.is_primary,
        "title": title,
        "description": str(text.get("description") or ""),
        "directions": str(text.get("directions") or ""),
        "address": address,
        "city": office.city,
        "district": office.district,
        "region": office.region,
        "country": office.country,
        "postal_code": office.postal_code,
        # Координата ТАНҲО вақте, ки худи профил онро иҷозат медиҳад.
        "lat": float(latitude) if show_coords and latitude is not None else None,
        "lng": float(longitude) if show_coords and longitude is not None else None,
        "phones": list(office.phones or []) if office.show_phones else [],
        "emails": list(office.emails or []) if office.show_emails else [],
        "working_hours": (
            normalize_working_hours(office.working_hours) if office.show_working_hours else []
        ),
        # Истинодҳои берунаи навигатсия — ҲАМОН ёридиҳандаҳои Phase 4.8, на
        # нусхаи дуюм: формати координата (6 рақам, аз Decimal) ва zoom дар як
        # ҷо муайян мемонанд. Бе координати оммавӣ ҳарду ``null`` мешаванд.
        "map_url": _external_map_url(latitude, longitude) if show_coords else None,
        "geo_uri": _geo_uri(latitude, longitude) if show_coords else None,
    }


def build_offices_payload(company, site, locale: str) -> dict[str, Any]:
    """Payload-и сериализатсияшудаи ``GET /api/public/v1/offices/``."""
    from .serializers_office import PublicOfficesResponseSerializer

    default_locale = str(site.default_locale)
    rows = [
        office_public_row(office, locale, default_locale) for office in published_offices(company)
    ]
    primary = next((row for row in rows if row["is_primary"]), None)
    raw = {
        "locale": locale,
        "count": len(rows),
        "primary_key": primary["key"] if primary else None,
        "results": rows,
    }
    return dict(PublicOfficesResponseSerializer(raw).data)


def public_offices_payload(company, site, locale: str) -> dict[str, Any]:
    """Ҳамон payload, вале аз cache-и generation-ӣ (TTL 600s)."""
    from apps.projects.public_cache import get_generation, get_payload, set_payload

    key = f"offices:{company.id}:{get_generation(company.id)}:{locale}"
    cached = get_payload(key)
    if cached is not None:
        return cached
    payload = build_offices_payload(company, site, locale)
    set_payload(key, payload)
    return payload
