"""Сарҳади МУШТАРӢ барои пешрафти сохтмон (Phase 9.6) — allowlist-и ДАСТӢ.

*** ЧАРО ``serializers.Serializer``, НА ``ModelSerializer`` ***

Ҳамон сабаби ``serializers_portal.py``: ``ModelSerializer`` майдонҳоро аз
модел ҲОСИЛ мекунад ва майдони нави модел ХУДКОР ба ҷавоби портал меафтад.
Дар ин домен ин хатои ошкоркунии маълумоти ШАРТНОМАВӢ мебуд.

*** ДУ ҚАБАТИ ФИЛТР ***

Маълумот аллакай ҳангоми НАШР филтр шудааст (``services_progress.build_snapshot``).
Ин ҷо қабати ДУЮМ аст: сохтани ҷавоб МАҲЗ аз калидҳои номбаршуда мегузарад ва
ҳатто snapshot-и кӯҳнаи бо сохтори дигар ҳеҷ калиди зиёдатиро ба берун
намебарорад.

*** ЧИ ҲЕҶ ГОҲ НАМЕБАРОЯД ***

``variance``, ``at_risk``, ``is_stale``, ``schedule_delay_days``, санаи
ДАҚИҚи ``forecast_completion``, ID ва номи гиреҳҳои WBS, ``own_percent``,
номи пудратчӣ, хароҷот, нуқсҳо, ``source_snapshot_id`` ва ҳар чизи
``ProgressUpdate``/``ProgressMeasurement``.
"""

from __future__ import annotations

from typing import Any

from rest_framework import serializers

from .models_customer import PortalLanguage
from .models_progress import DEFAULT_PUBLICATION_LOCALE, CustomerProgressPublication
from .serializers_portal import PortalBuildingRefSerializer, PortalProjectRefSerializer

#: Калидҳои snapshot, ки ба портал баромада МЕТАВОНАНД. Ҳар чизи дигар —
#: ҳатто агар дар JSON бошад — партофта мешавад.
SNAPSHOT_ALLOWED_KEYS: frozenset[str] = frozenset(
    {
        "schema_version",
        "title",
        "period_label",
        "as_of_date",
        "stage_label",
        "translations",
        "percent",
        "building_percent",
        "milestones",
        "photo_ids",
        "forecast_month",
    }
)

#: Калидҳои як марра — ном ва санаи ВОҚЕӢ. ``planned_date`` ин ҷо ҚАСДАН нест.
MILESTONE_KEYS: tuple[str, ...] = ("name", "actual_date")


class PortalProgressMilestoneSerializer(serializers.Serializer):
    """Марраи расида — БЕ санаи нақшавӣ ва БЕ ҳолати дохилӣ."""

    name = serializers.CharField(allow_blank=True)
    actual_date = serializers.CharField(allow_blank=True)


class PortalProgressPhotoSerializer(serializers.Serializer):
    """Акси нашр — URL-и имзошуда, БЕ ``object_key`` ва БЕ ``bucket``."""

    id = serializers.UUIDField()
    caption = serializers.CharField(allow_blank=True)
    url = serializers.CharField(allow_null=True)


class PortalProgressSerializer(serializers.Serializer):
    """Як нашри пешрафт дар кабинети харидор."""

    id = serializers.UUIDField()
    title = serializers.CharField(allow_blank=True)
    period_label = serializers.CharField(allow_blank=True)
    as_of_date = serializers.CharField(allow_blank=True)
    published_at = serializers.DateTimeField(allow_null=True)
    project = PortalProjectRefSerializer()
    building = PortalBuildingRefSerializer()
    #: САТР, на ``Decimal``: snapshot ях кардааст ва рақами он ҳамон тавре
    #: бармегардад, ки ҳангоми нашр сабт шуда буд.
    percent = serializers.CharField(allow_null=True)
    building_percent = serializers.CharField(allow_null=True)
    stage_label = serializers.CharField(allow_blank=True)
    summary = serializers.CharField(allow_blank=True)
    body = serializers.CharField(allow_blank=True)
    locale = serializers.CharField(allow_blank=True)
    #: ТАНҲО ``YYYY-MM`` ва танҳо агар ширкат онро ошкоро кушода бошад.
    forecast_month = serializers.CharField(allow_null=True)
    milestones = PortalProgressMilestoneSerializer(many=True)
    photos = PortalProgressPhotoSerializer(many=True)


# =============================================================================
# Сохтани сатр
# =============================================================================
def _scrubbed_snapshot(publication: CustomerProgressPublication) -> dict[str, Any]:
    raw = publication.published_snapshot or {}
    if not isinstance(raw, dict):  # pragma: no cover — маълумоти вайрон
        return {}
    return {key: value for key, value in raw.items() if key in SNAPSHOT_ALLOWED_KEYS}


def pick_locale(snapshot: dict[str, Any], preferred: str | None) -> str:
    """Забони матн: хости муштарӣ → забони пешфарз → ҳар забони мавҷуда."""
    translations = snapshot.get("translations") or {}
    if not isinstance(translations, dict):  # pragma: no cover — маълумоти вайрон
        return ""
    if preferred in PortalLanguage.values and translations.get(preferred):
        return str(preferred)
    if translations.get(DEFAULT_PUBLICATION_LOCALE):
        return str(DEFAULT_PUBLICATION_LOCALE)
    for locale in PortalLanguage.values:
        if translations.get(locale):
            return str(locale)
    return ""


def _milestones(snapshot: dict[str, Any]) -> list[dict[str, str]]:
    rows = snapshot.get("milestones") or []
    if not isinstance(rows, list):  # pragma: no cover — маълумоти вайрон
        return []
    return [
        {key: str(row.get(key) or "") for key in MILESTONE_KEYS}
        for row in rows
        if isinstance(row, dict)
    ]


def _photos(publication: CustomerProgressPublication, snapshot: dict[str, Any]) -> list[dict]:
    """Аксҳои нашр — қоида ҲАНГОМИ ХОНИШ ТАКРОР мешавад.

    Snapshot ID-ҳоро ях кардааст, вале файл метавонад баъдан хусусӣ карда
    шавад. Санҷиши дуюми ``is_private`` маҳз ҳамин ҳолатро мебандад: нашри
    кӯҳна акси хусушударо аз нав намекушояд.
    """
    from apps.files.storage import get_storage

    wanted = {str(item) for item in (snapshot.get("photo_ids") or []) if item}
    if not wanted:
        return []
    storage = get_storage()
    rows: list[dict] = []
    for media in publication.media.all():
        if str(media.pk) not in wanted:
            continue
        file_object = media.file
        if file_object is None or file_object.is_private:
            continue
        if str(file_object.company_id) != str(publication.company_id):  # pragma: no cover
            continue
        rows.append(
            {
                "id": media.pk,
                "caption": media.caption,
                "url": storage.presign_download(file_object.object_key),
            }
        )
    return sorted(rows, key=lambda row: str(row["id"]))


def build_progress_row(
    publication: CustomerProgressPublication, *, preferred_locale: str | None = None
) -> dict[str, Any]:
    """Сатри портал аз snapshot-и ЯХКАРДА — ЯГОНА ҷои харитасозӣ.

    Ҳеҷ майдони ЗИНДАИ пешрафт хонда намешавад: агар пас аз нашр дар WBS чизе
    иваз шавад (ё бозгардонида шавад), муштарӣ ҳамон рақамеро мебинад, ки
    ширкат тасдиқ кардааст.
    """
    snapshot = _scrubbed_snapshot(publication)
    locale = pick_locale(snapshot, preferred_locale)
    translations = snapshot.get("translations") or {}
    text = translations.get(locale) if isinstance(translations, dict) else None
    text = text if isinstance(text, dict) else {}
    building = publication.building

    return {
        "id": publication.id,
        "title": str(snapshot.get("title") or publication.title or ""),
        "period_label": str(snapshot.get("period_label") or ""),
        "as_of_date": str(snapshot.get("as_of_date") or ""),
        "published_at": publication.published_at,
        "project": {
            "id": getattr(publication.project, "id", None),
            "name": getattr(publication.project, "name", "") or "",
        },
        "building": {
            "id": getattr(building, "id", None),
            "name": getattr(building, "name", "") or "",
            "address": getattr(building, "address", "") or "",
        },
        "percent": snapshot.get("percent"),
        "building_percent": snapshot.get("building_percent"),
        "stage_label": str(snapshot.get("stage_label") or ""),
        "summary": str(text.get("summary") or ""),
        "body": str(text.get("body") or ""),
        "locale": locale,
        "forecast_month": snapshot.get("forecast_month"),
        "milestones": _milestones(snapshot),
        "photos": _photos(publication, snapshot),
    }


__all__ = [
    "MILESTONE_KEYS",
    "SNAPSHOT_ALLOWED_KEYS",
    "PortalProgressMilestoneSerializer",
    "PortalProgressPhotoSerializer",
    "PortalProgressSerializer",
    "build_progress_row",
    "pick_locale",
]
