"""Қабати service-и нашри пешрафт (Phase 9.6).

*** СЕ ҚАБАТИ ҲИМОЯ, НА ЯК ***

1. **Blocker** — ``progress_publish_blockers`` пеш аз нашр. Файли хусусӣ,
   матни набуда, фоизи набуда: ҳамаашон нашрро МАНЪ мекунанд.
2. **Snapshot** — ``build_snapshot`` allowlist-и ОШКОР аст: калиде, ки ин ҷо
   ошкоро навишта нашудааст, ба snapshot ва бинобар ин ба портал ҲЕҶ ГОҲ
   намеравад. Ҳатто агар фардо ба ``ProgressSnapshot`` майдони нав илова
   шавад, он худ ба худ ба кабинети харидор намеафтад.
3. **Филтри хониш** — ``customer_visible_publications`` ҳамон қоидаҳоро
   ҳамчун queryset такрор мекунад (намунаи ``public_catalog.published_queryset``
   -и Phase 4). Ду қабат бояд дастӣ ҳамоҳанг нигоҳ дошта шаванд ва тестҳо
   маҳз ҳаминро месанҷанд.

*** ЧАРО ``rollup_project``, НА ХОНИШИ ``ProgressUpdate`` ***

``ProgressUpdate`` леджери хом аст ва «фоизи лоиҳа» дар он умуман вуҷуд
надорад — он натиҷаи ҷамъбасти вазндор аз барг то реша аст. Такрори ин ҳисоб
дар portal маънои дуюмин ҳақиқати «чанд фоиз тайёр аст»-ро дошт. Бинобар ин
ҳамон функсияи Phase 5 даъват мешавад ва аз натиҷаи он ТАНҲО ду адад гирифта
мешавад: фоизи лоиҳа ва фоизи бино. ``variance``, ``at_risk``,
``schedule_delay_days`` ва гиреҳҳои WBS дар ҳамин ҷо партофта мешаванд.
"""

from __future__ import annotations

import datetime as dt
import logging
from decimal import Decimal
from typing import Any

from django.db import models, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check

from . import events, notifications
from .models_progress import (
    CUSTOMER_VISIBLE_PUBLICATION_STATUSES,
    DEFAULT_PUBLICATION_LOCALE,
    CustomerProgressMedia,
    CustomerProgressPublication,
    CustomerProgressTranslation,
    ProgressPublicationStatus,
)
from .models_property import ACTIVE_PROPERTY_STATUSES, CustomerProperty

log = logging.getLogger("buildhub.portal")

#: Slug-и audit.
ENTITY_TYPE = "customer_progress_publication"

#: Версияи сохтори ``published_snapshot``. Клиент метавонад аз рӯи он рафтори
#: худро интихоб кунад ва мо метавонем сохторро бе шикастани нашрҳои кӯҳна
#: тағйир диҳем (ҳамон қарордоди ``_unit_snapshot``-и Phase 4).
SNAPSHOT_SCHEMA_VERSION = 1

#: Ҳолати ``FileObject``, ки нашр қабул мекунад — файли нимкора ба портал
#: намеравад.
PUBLISHABLE_FILE_STATUSES: frozenset[str] = frozenset({"ready", "uploaded"})

#: Формати МОҲ барои пешгӯӣ. Санаи ДАҚИҚ ҳеҷ гоҳ намеравад: он ӯҳдадории
#: шартномавӣ менамояд ва ҳар рӯзи фарқият ба даъвои харидор табдил меёбад.
FORECAST_MONTH_FORMAT = "%Y-%m"

_ZERO = Decimal("0.00")


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def publication_queryset():
    """Queryset-и пурра — ҳамаи сервисҳо ва view-ҳо ҳаминро истифода мебаранд."""
    return CustomerProgressPublication.objects.select_related(
        "project", "building", "published_by", "source_snapshot"
    ).prefetch_related("translations", "media", "media__file")


def check_tenant(company, obj, *, label: str) -> None:
    """Объекти истинодшуда бояд аз ҲАМОН ширкат бошад."""
    if obj is None:
        return
    if getattr(obj, "company_id", None) != company.pk:
        raise err.CustomerWrongTenant(details={label: str(getattr(obj, "pk", ""))})


def resolve_source_snapshot(publication: CustomerProgressPublication):
    """``ProgressSnapshot``-и сатҳи ЛОИҲА, ки ба ин нашр асос мешавад.

    Агар корманд онро ошкоро надода бошад, охирин ҷамъбасти яхкардашудаи
    ``as_of_date`` ё пештар гирифта мешавад. Сатҳи гиреҳ (``wbs_node``) ҚАСДАН
    хориҷ аст: ID-и WBS ба муштарӣ ҳеҷ гоҳ намеравад ва ҷамъбасти зердарахт
    маънои дохилӣ дорад.
    """
    from apps.construction.models_progress import ProgressSnapshot

    if publication.source_snapshot_id is not None:
        return publication.source_snapshot
    return (
        ProgressSnapshot.objects.for_company_id(publication.company_id)
        .filter(
            project_id=publication.project_id,
            wbs_node__isnull=True,
            snapshot_date__lte=publication.as_of_date,
        )
        .order_by("-snapshot_date")
        .first()
    )


def _rollup(publication: CustomerProgressPublication):
    """Ҷамъбасти зиндаи Phase 5 (ё ``None``, агар лоиҳа WBS надошта бошад)."""
    from apps.construction.services_rollup import rollup_project

    result = rollup_project(publication.project, as_of=publication.as_of_date)
    return result if result.nodes else None


def resolve_percents(
    publication: CustomerProgressPublication, snapshot: Any
) -> tuple[Decimal | None, Decimal | None]:
    """``(фоизи лоиҳа, фоизи бино)`` — ҳарду метавонанд ``None`` бошанд.

    Аввал ҷамъбасти ЗИНДА, зеро танҳо он фоизи БИНО-ро медиҳад
    (``ProgressSnapshot`` ченаки бино надорад). Агар лоиҳа ҳанӯз WBS надошта
    бошад, ба ``actual_progress``-и ҷамъбасти яхкардашуда бармегардем.
    """
    result = _rollup(publication)
    if result is None:
        project_percent = getattr(snapshot, "actual_progress", None)
        return project_percent, None

    building_percent: Decimal | None = None
    if publication.building_id is not None:
        for row in result.buildings:
            if str(row.building_id) == str(publication.building_id):
                building_percent = row.percent
                break
    return result.percent, building_percent


def _stage_label(publication: CustomerProgressPublication) -> str:
    """Номи марҳилаи сохтмон — аз профили ОММАВИИ бино (Phase 4).

    Манбаи нав сохта намешавад: ``BuildingPublicProfile.public_stage`` аллакай
    матни ба ҷамъият пешбинишуда аст ва ҳамон матн дар сайт нишон дода
    мешавад. Агар ширкат намоиши пешрафтро дар сайт хомӯш карда бошад
    (``show_progress=False``), ин ҷо низ матн намеравад — як қарор, ду сарҳад.
    """
    if publication.building_id is None:
        return ""
    from apps.properties.models import BuildingPublicProfile

    profile = (
        BuildingPublicProfile.objects.for_company_id(publication.company_id)
        .filter(building_id=publication.building_id)
        .first()
    )
    if profile is None or not profile.show_progress:
        return ""
    return profile.public_stage or ""


def publishable_media(publication: CustomerProgressPublication) -> list[CustomerProgressMedia]:
    """Танҳо аксҳое, ки нашр карда мешаванд — файли ОММАВИИ ҳамин tenant.

    Ҳамон се шарти ``_unit_media_blockers``-и Phase 4: ҳамон ширкат,
    ``is_private=False`` ва ҳолати файл тайёр. «Кушодани» файли хусусӣ ин ҷо
    МАМНӮЪ аст (ниг. docstring-и ``models_progress``).
    """
    rows = []
    for media in publication.media.all():
        file_object = media.file
        if file_object is None:  # pragma: no cover — маълумоти вайрон
            continue
        if str(file_object.company_id) != str(publication.company_id):
            continue
        if file_object.is_private:
            continue
        if file_object.status not in PUBLISHABLE_FILE_STATUSES:
            continue
        rows.append(media)
    return sorted(rows, key=lambda item: (item.sort_order, item.created_at))


def achieved_milestones(publication: CustomerProgressPublication) -> list[dict[str, Any]]:
    """Марраҳои РАСИДА то санаи нашр — ном ва санаи ВОҚЕӢ, дигар ҳеҷ чиз.

    ``planned_date`` ҚАСДАН намеравад: муқоисаи нақша бо воқеӣ маҳз ҳамон
    ``schedule_delay_days``-и дохилист, танҳо дар шакли дигар.
    """
    from apps.construction.models_schedule import ConstructionMilestone

    rows = (
        ConstructionMilestone.objects.for_company_id(publication.company_id)
        .filter(
            project_id=publication.project_id,
            status=ConstructionMilestone.Status.ACHIEVED,
            actual_date__isnull=False,
            actual_date__lte=publication.as_of_date,
        )
        .order_by("actual_date", "name")
    )
    return [
        {"name": row.name, "actual_date": row.actual_date.isoformat()}
        for row in rows
        if row.actual_date is not None
    ]


def _forecast_month(publication: CustomerProgressPublication, snapshot: Any) -> str | None:
    """Пешгӯии анҷом — ТАНҲО ``YYYY-MM`` ва танҳо бо иҷозати ошкор."""
    if not publication.show_forecast_month:
        return None
    forecast = getattr(snapshot, "forecast_completion", None)
    if not isinstance(forecast, dt.date):
        return None
    return forecast.strftime(FORECAST_MONTH_FORMAT)


def _translation_rows(publication: CustomerProgressPublication) -> dict[str, dict[str, str]]:
    return {
        row.locale: {"summary": row.summary, "body": row.body}
        for row in publication.translations.all()
    }


# =============================================================================
# Blocker-ҳо
# =============================================================================
def progress_publish_blockers(publication: CustomerProgressPublication) -> list[str]:
    """Ҳамаи сабабҳои нашр НАШУДАНИ пешрафт. Рӯйхати ХОЛӢ = нашр мешавад.

    Ин ЯГОНА функсияест, ки «оё нашр мумкин аст» мегӯяд: ҳам ``publish``, ҳам
    endpoint-и ``blockers`` маҳз аз ҳамин ҷо истифода мебаранд, то экрани
    корманд ва рафтори сервер ҳеҷ гоҳ аз ҳам ҷудо нашаванд.
    """
    blockers: list[str] = []

    project = publication.project
    if project is None or project.deleted_at is not None:
        blockers.append("project_missing")

    snapshot = resolve_source_snapshot(publication)
    if snapshot is None:
        blockers.append("source_snapshot_missing")

    if any(
        media.file is None
        or media.file.is_private
        or str(media.file.company_id) != str(publication.company_id)
        or media.file.status not in PUBLISHABLE_FILE_STATUSES
        for media in publication.media.all()
    ):
        blockers.append("photo_not_public")

    default_text = _translation_rows(publication).get(DEFAULT_PUBLICATION_LOCALE) or {}
    if (
        not (default_text.get("summary") or "").strip()
        and not (default_text.get("body") or "").strip()
    ):
        blockers.append("default_locale_text_missing")

    if publication.show_percent and "project_missing" not in blockers:
        project_percent, _building_percent = resolve_percents(publication, snapshot)
        if project_percent is None:
            blockers.append("percent_missing")

    # Такрорҳоро тоза мекунем, вале тартибро нигоҳ медорем (ҳамон қарори
    # ``apps/projects/public_services``).
    return list(dict.fromkeys(blockers))


# =============================================================================
# Snapshot
# =============================================================================
def build_snapshot(publication: CustomerProgressPublication) -> dict[str, Any]:
    """Snapshot-и ЯХКАРДА барои портал — allowlist-и ОШКОР.

    Ба ин dict ТАНҲО калидҳои дар ҳамин ҷо навишташуда меафтанд. Он чи ҲЕҶ
    ГОҲ намеояд: ``variance``, ``at_risk``, ``is_stale``,
    ``schedule_delay_days``, санаи ДАҚИҚи пешгӯӣ, ID-ҳои WBS,
    ``own_percent``-и гиреҳҳо, номи пудратчӣ, хароҷот, нуқс ва ҳар чизи
    ``ProgressUpdate``/``ProgressMeasurement``.

    Фоиз ҳамчун САТР нигоҳ дошта мешавад: ``JSONField`` бо encoder-и пешфарз
    ``Decimal``-ро серияликунонӣ карда наметавонад ва ``float`` дар пул/фоиз
    доми классикист.
    """
    snapshot_row = resolve_source_snapshot(publication)
    project_percent, building_percent = resolve_percents(publication, snapshot_row)

    snapshot: dict[str, Any] = {
        "schema_version": SNAPSHOT_SCHEMA_VERSION,
        "title": publication.title,
        "period_label": publication.period_label,
        "as_of_date": publication.as_of_date.isoformat(),
        "stage_label": _stage_label(publication),
        "translations": _translation_rows(publication),
        "percent": None,
        "building_percent": None,
        "milestones": [],
        "photo_ids": [],
        "forecast_month": _forecast_month(publication, snapshot_row),
    }

    if publication.show_percent:
        snapshot["percent"] = str(project_percent) if project_percent is not None else None
        snapshot["building_percent"] = (
            str(building_percent) if building_percent is not None else None
        )
    if publication.show_milestones:
        snapshot["milestones"] = achieved_milestones(publication)
    if publication.show_photos:
        snapshot["photo_ids"] = [str(media.pk) for media in publishable_media(publication)]
    return snapshot


# =============================================================================
# Нашр ва бекор кардани нашр
# =============================================================================
def _recipients(publication: CustomerProgressPublication):
    """Муштариёне, ки ин нашр ба онҳо тааллуқ дорад.

    ҲАМОН қоидаи ``customer_visible_publications``, вале аз тарафи муқобил:
    аз нашр ба муштарӣ. Нашри сатҳи лоиҳа ба ҳамаи харидорони лоиҳа меравад;
    нашри бино — танҳо ба соҳибони объекти ҲАМОН бино.
    """
    from .models_customer import CustomerProfile

    links = CustomerProperty.objects.for_company_id(publication.company_id).filter(
        project_id=publication.project_id,
        status__in=sorted(ACTIVE_PROPERTY_STATUSES),
    )
    if publication.building_id is not None:
        links = links.filter(unit__building_id=publication.building_id)
    customer_ids = set(links.values_list("customer_id", flat=True))
    if not customer_ids:
        return []
    return list(
        CustomerProfile.objects.for_company_id(publication.company_id)
        .select_related("company", "user", "preference")
        .filter(pk__in=customer_ids)
    )


def _announce(publication: CustomerProgressPublication) -> None:
    """Рӯйдод + огоҳиномаи in-app — ҳарду ПАС аз commit.

    Payload ҳеҷ фоиз, ҳеҷ матн ва ҳеҷ номро намебарад: гурӯҳи
    ``company.<id>`` ба ҳамаи узвҳо мерасад ва тафсилот аз REST-и
    муҳофизатшуда гирифта мешавад (ниг. ``events.py``).
    """
    payload = {
        "publication_id": str(publication.pk),
        "project_id": str(publication.project_id),
        "building_id": str(publication.building_id) if publication.building_id else None,
        "date": publication.as_of_date.isoformat(),
    }
    notifications.broadcast_after_commit(publication.company_id, events.PROGRESS_UPDATED, payload)
    for customer in _recipients(publication):
        notifications.notify_customer(
            customer=customer,
            event=events.PROGRESS_UPDATED,
            data=payload,
            dedupe_key=f"{events.PROGRESS_UPDATED}:{publication.pk}",
        )


def publish(
    publication: CustomerProgressPublication,
    *,
    actor=None,
    expected_version: int,
    request: Any = None,
) -> CustomerProgressPublication:
    """Нашрро ба муштариён мекушояд — бо snapshot-и яхкардашуда."""
    with transaction.atomic():
        lock_and_check(
            CustomerProgressPublication,
            pk=publication.pk,
            company=publication.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        # Пас аз қулф аз нав бо ҳамаи prefetch мехонем: blocker-ҳо ба
        # тарҷума, медиа ва файл ниёз доранд ва ``select_for_update`` бо
        # ``prefetch_related`` дар як пурсиш ҷамъ намешавад.
        locked = publication_queryset().get(pk=publication.pk)
        blockers = progress_publish_blockers(locked)
        if blockers:
            raise err.ValidationError(
                "Нашри пешрафт нашр шуда наметавонад.",
                details={
                    "reason": "PROGRESS_PUBLISH_VALIDATION_FAILED",
                    "missing": blockers,
                },
            )
        locked.source_snapshot = resolve_source_snapshot(locked)
        locked.published_snapshot = build_snapshot(locked)
        locked.publication_status = ProgressPublicationStatus.PUBLISHED
        locked.published_at = timezone.now()
        locked.published_by = actor
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=[
                "source_snapshot",
                "published_snapshot",
                "publication_status",
                "published_at",
                "published_by",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        _announce(locked)

    audit.record(
        f"{ENTITY_TYPE}.published",
        company=locked.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        new_values={
            "publication_status": locked.publication_status,
            "project_id": str(locked.project_id),
            "building_id": str(locked.building_id) if locked.building_id else None,
        },
        severity="notice",
        request=request,
    )
    return publication_queryset().get(pk=locked.pk)


def unpublish(
    publication: CustomerProgressPublication,
    *,
    actor=None,
    expected_version: int,
    reason: str = "",
    request: Any = None,
) -> CustomerProgressPublication:
    """Нашрро аз портал мегирад.

    ``published_snapshot`` ва ``published_at`` НИГОҲ дошта мешаванд: онҳо
    таърихи он чизеанд, ки воқеан ба муштарӣ нишон дода шуда буд, ва бе онҳо
    ба саволи «муштарӣ моҳи гузашта чиро дид» ҷавоб намемонд. Ҳолат ба
    ``unpublished`` меравад, на ба ``draft`` — ҳамон қарори Phase 4.
    """
    with transaction.atomic():
        locked = lock_and_check(
            CustomerProgressPublication,
            pk=publication.pk,
            company=publication.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        if locked.publication_status != ProgressPublicationStatus.PUBLISHED:
            raise err.Conflict(
                "Танҳо нашри фаъол бекор карда мешавад.",
                details={"publication_status": locked.publication_status},
            )
        locked.publication_status = ProgressPublicationStatus.UNPUBLISHED
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["publication_status", "updated_by", "row_version", "updated_at"])

    audit.record(
        f"{ENTITY_TYPE}.unpublished",
        company=locked.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        old_values={"publication_status": ProgressPublicationStatus.PUBLISHED},
        new_values={"publication_status": locked.publication_status},
        reason=reason,
        severity="notice",
        request=request,
    )
    return publication_queryset().get(pk=locked.pk)


# =============================================================================
# Таҳрири мазмун (тарҷума ва медиа)
# =============================================================================
def set_translation(
    *,
    publication: CustomerProgressPublication,
    locale: str,
    summary: str = "",
    body: str = "",
    actor=None,
) -> CustomerProgressTranslation:
    """Матни як забонро мегузорад ё нав мекунад (upsert)."""
    from .models_customer import PortalLanguage

    if locale not in PortalLanguage.values:
        raise err.ValidationError(
            "Забони матн номаълум аст.",
            details={"locale": locale, "allowed": list(PortalLanguage.values)},
        )
    row = (
        CustomerProgressTranslation.objects.for_company_id(publication.company_id)
        .filter(publication=publication, locale=locale)
        .first()
    )
    if row is None:
        return CustomerProgressTranslation.objects.create(
            company=publication.company,
            publication=publication,
            locale=locale,
            summary=summary,
            body=body,
            created_by=actor,
            updated_by=actor,
        )
    row.summary = summary
    row.body = body
    row.updated_by = actor
    row.bump_version()
    row.save(update_fields=["summary", "body", "updated_by", "row_version", "updated_at"])
    return row


def add_media(
    *,
    publication: CustomerProgressPublication,
    file,
    caption: str = "",
    sort_order: int = 0,
    actor=None,
    request: Any = None,
) -> CustomerProgressMedia:
    """Аксро ба нашр мебандад — ТАНҲО файли ОММАВИИ ҳамин tenant.

    Санҷиш ҲАМИН ҶО аст, на танҳо дар blocker: сатри хусусӣ ҳатто дар ҳолати
    ``draft`` набояд сохта шавад, вагарна корманд рӯйхати аксҳои «тайёр»-ро
    мебинад, ки нашр онҳоро рад мекунад.
    """
    check_tenant(publication.company, file, label="file_id")
    if file.is_private:
        raise err.ValidationError(
            "Танҳо файли оммавӣ ба муштарӣ нашр мешавад.",
            details={"reason": "PROGRESS_MEDIA_NOT_PUBLIC", "file_id": str(file.pk)},
        )
    if file.status not in PUBLISHABLE_FILE_STATUSES:
        raise err.ValidationError(
            "Файл ҳанӯз ба нашр омода нест.",
            details={"file_status": file.status, "allowed": sorted(PUBLISHABLE_FILE_STATUSES)},
        )
    media = CustomerProgressMedia.objects.create(
        company=publication.company,
        publication=publication,
        file=file,
        caption=caption,
        sort_order=sort_order,
        created_by=actor,
        updated_by=actor,
    )
    audit.record(
        f"{ENTITY_TYPE}.media_attached",
        company=publication.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=publication.pk,
        entity_label=str(publication),
        new_values={"media_id": str(media.pk)},
        request=request,
    )
    return media


# =============================================================================
# Хониши муштарӣ — қоидаҳо ҳамчун ФИЛТР
# =============================================================================
def customer_visible_publications(customer):
    """Нашрҳое, ки МАҲЗ ин муштарӣ мебинад.

    Ду шарт дар як queryset:

    1. ҳолат ``published`` (``draft``/``unpublished`` барои муштарӣ УМУМАН
       вуҷуд надоранд — 404, на «рӯйхати холӣ»);
    2. лоиҳа/бино ба объекти ФАЪОЛи худи муштарӣ мувофиқ аст.

    Нашри сатҳи лоиҳа (``building=NULL``) ба ҳамаи харидорони лоиҳа мерасад;
    нашри бино танҳо ба соҳибони объекти ҲАМОН бино. ``for_company_id``
    ҳатмист: филтри эгадорӣ бе изолятсияи tenant танҳо нисфи ҳимоя аст.
    """
    links = CustomerProperty.objects.for_company_id(customer.company_id).filter(
        customer=customer,
        status__in=sorted(ACTIVE_PROPERTY_STATUSES),
    )
    project_ids = set(links.values_list("project_id", flat=True))
    building_ids = {
        value for value in links.values_list("unit__building_id", flat=True) if value is not None
    }
    return (
        publication_queryset()
        .for_company_id(customer.company_id)
        .filter(
            publication_status__in=sorted(CUSTOMER_VISIBLE_PUBLICATION_STATUSES),
            project_id__in=project_ids,
        )
        .filter(models.Q(building__isnull=True) | models.Q(building_id__in=building_ids))
    )


def customer_publications_for_property(link: CustomerProperty):
    """Нашрҳои як объекти мушаххас — лоиҳаи он + бинои он."""
    return (
        publication_queryset()
        .for_company_id(link.company_id)
        .filter(
            publication_status__in=sorted(CUSTOMER_VISIBLE_PUBLICATION_STATUSES),
            project_id=link.project_id,
        )
        .filter(
            models.Q(building__isnull=True)
            | models.Q(building_id=getattr(link.unit, "building_id", None))
        )
    )


__all__ = [
    "ENTITY_TYPE",
    "SNAPSHOT_SCHEMA_VERSION",
    "achieved_milestones",
    "add_media",
    "build_snapshot",
    "check_tenant",
    "customer_publications_for_property",
    "customer_visible_publications",
    "progress_publish_blockers",
    "publication_queryset",
    "publish",
    "publishable_media",
    "resolve_percents",
    "resolve_source_snapshot",
    "set_translation",
    "unpublish",
]
