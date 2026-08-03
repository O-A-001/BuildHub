"""Ҳалли ҷойгиршавии кор — ЯГОНА дарвозаи валидатсия (Phase 5.1).

*** ЧАРО ҲАМА ЧИЗ АЗ ИН МОДУЛ МЕГУЗАРАД ***

`ConstructionLocation` ҳафт истиноди nullable дорад. Агар ҳар истеъмолкунанда
(вазифа, санҷиш, нуқс, ҳуҷҷат, ҳисоботи рӯзона) худаш месанҷид, ки «ошёна ба
ҳамон бино ва бино ба ҳамон лоиҳа тааллуқ дорад», ин санҷиш дар ҳафт ҷо аз нав
навишта мешуд ва аввалин ҷои фаромӯшшуда вазифаеро месохт, ки ба ошёнаи
лоиҳаи ДИГАР ишора мекунад — бо изолятсияи tenant-и комилан дуруст, вале бо
маълумоти комилан нодуруст.

Ин ҷо се қоида ЯК ҷо зиндагӣ мекунанд:

1. **Ширкат.** Ҳар истинод дар доираи `project.company` бор карда мешавад.
2. **Лоиҳа.** Бинои решагии занҷир бояд маҳз ба ҳамин лоиҳа тааллуқ дошта
   бошад.
3. **Занҷир.** `floor -> entrance -> block -> building` бояд ҳамдигарро
   тасдиқ кунанд; истиноди ошкорои номувофиқ хатост, на «нодида гирифта
   мешавад».

Ҳамаи хатоҳо ЯК код медиҳанд (`construction_location_invalid`, 422): мавҷуд
набудани сатр ва тааллуқ доштани он ба ширкати дигар аз берун ФАРҚ НАМЕКУНАНД,
бинобар ин ҷавоб мавҷудияти ресурси бегонаро ошкор намекунад.
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Any
from uuid import UUID

from django.db import transaction
from django.db.models import Model

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.projects.models import Project
from apps.properties.models import Block, Building, Entrance, Floor, Unit

from .models import ConstructionLocation

#: Сатҳҳо аз ЧУҚУР ба САТҲӢ. Тартиб муҳим аст: ҳалли занҷир аз чуқуртарин
#: истиноди додашуда сар мешавад — маҳз он ҳамаи волидайнро муайян мекунад.
_LEVELS: tuple[str, ...] = ("unit", "floor", "entrance", "block", "building")

_LEVEL_MODELS: dict[str, type[Model]] = {
    "unit": Unit,
    "floor": Floor,
    "entrance": Entrance,
    "block": Block,
    "building": Building,
}

#: Кадом навъ кадом истинодро ҲАТМӢ талаб мекунад.
_REQUIRED_REF: dict[str, str] = {
    ConstructionLocation.Kind.BUILDING: "building",
    ConstructionLocation.Kind.BLOCK: "block",
    ConstructionLocation.Kind.ENTRANCE: "entrance",
    ConstructionLocation.Kind.FLOOR: "floor",
    ConstructionLocation.Kind.UNIT: "unit",
}

#: Номи хондашавандаи минтақаҳо. Дар модел `choices`-и англисӣ мондааст (он
#: қарордоди муштарак аст), бинобар ин тарҷума маҳз ин ҷо ҷамъ шудааст.
_ZONE_LABELS: dict[str, str] = {
    ConstructionLocation.Zone.SITE: "майдончаи сохтмон",
    ConstructionLocation.Zone.FOUNDATION: "таҳкурсӣ",
    ConstructionLocation.Zone.ROOF: "бом",
    ConstructionLocation.Zone.FACADE: "фасад",
    ConstructionLocation.Zone.YARD: "ҳавлӣ",
    ConstructionLocation.Zone.PARKING: "таваққуфгоҳ",
    ConstructionLocation.Zone.TECHNICAL_ROOM: "утоқи техникӣ",
    ConstructionLocation.Zone.OTHER: "минтақаи дигар",
}


@dataclass(frozen=True)
class ResolvedLocation:
    """Натиҷаи валидатсия: занҷири пурраи тасдиқшуда ва нишонаи омода."""

    project: Project
    kind: str
    building: Building | None
    block: Block | None
    entrance: Entrance | None
    floor: Floor | None
    unit: Unit | None
    zone: str
    label: str

    def as_refs(self) -> dict[str, Any]:
        """Kwargs-и омода барои сохтани `ConstructionLocation`."""
        return {
            "building": self.building,
            "block": self.block,
            "entrance": self.entrance,
            "floor": self.floor,
            "unit": self.unit,
            "zone": self.zone,
        }


def _invalid(reason: str, **extra: Any) -> err.ConstructionLocationInvalid:
    return err.ConstructionLocationInvalid(details={"reason": reason, **extra})


def _load(level: str, value: Any, company: Any) -> Any:
    """Истинодро дар доираи ширкат бор мекунад (объект ё UUID қабул мешавад).

    Объекти тайёр низ аз нав санҷида мешавад: service метавонад аз Celery ё
    import даъват шавад, ки дар он ҷо ҳеҷ serializer доираи tenant-ро
    насанҷидааст.
    """
    if value is None:
        return None
    model = _LEVEL_MODELS[level]
    if isinstance(value, model):
        if getattr(value, "company_id", None) != company.id:
            raise _invalid("wrong_company", field=level)
        return value
    if isinstance(value, Model):
        raise _invalid("wrong_type", field=level)
    try:
        pk = value if isinstance(value, UUID) else UUID(str(value))
    except (TypeError, ValueError) as exc:
        raise _invalid("not_a_uuid", field=level) from exc
    found = model.objects.for_company(company).filter(pk=pk).first()  # type: ignore[attr-defined]
    if found is None:
        # Ҳамон коди хато ҳам барои «нест» ва ҳам барои «ширкати дигар».
        raise _invalid("not_found", field=level)
    return found


def _walk_up(source_level: str, source: Any) -> dict[str, Any]:
    """Занҷири волидайнро аз чуқуртарин истиноди додашуда мебарорад.

    Ҳаракат ТРАНЗИТИВӢ аст: `Unit.block`/`Unit.entrance` дар база nullable-анд
    ва аксаран холианд, вале ҳамон хона тавассути ошёна ба блок ва вуруд
    мерасад. Бе гузариши транзитивӣ ҷойгиршавии хона блоки худро гум мекард ва
    ҳисоботи «корҳои блоки A» ҳамон хонаро намедид.

    Ҳангоми ЗИДДИЯТи дохилӣ (масалан `unit.block != floor.block`) хато дода
    мешавад: ин маънои онро дорад, ки маълумоти сохтори бино вайрон аст ва
    ҷойгиршавии нав набояд онро пинҳон кунад.
    """
    chain: dict[str, Any] = dict.fromkeys(_LEVELS)
    chain[source_level] = source

    def _merge(level: str, candidate: Any) -> None:
        if candidate is None:
            return
        current = chain[level]
        if current is None:
            chain[level] = candidate
        elif current.id != candidate.id:
            raise _invalid("chain_mismatch", field=level)

    if chain["unit"] is not None:
        unit = chain["unit"]
        _merge("floor", unit.floor)
        _merge("entrance", unit.entrance)
        _merge("block", unit.block)
        _merge("building", unit.building)
    if chain["floor"] is not None:
        floor = chain["floor"]
        _merge("entrance", floor.entrance)
        _merge("block", floor.block)
        _merge("building", floor.building)
    if chain["entrance"] is not None:
        entrance = chain["entrance"]
        _merge("block", entrance.block)
        _merge("building", entrance.building)
    if chain["block"] is not None:
        _merge("building", chain["block"].building)
    return chain


def _zone_label(zone: str) -> str:
    return _ZONE_LABELS.get(zone, zone)


def build_label(location: Any) -> str:
    """Нишонаи хондашавандаи ҷойгиршавӣ («Бинои A / блоки B / ошёнаи 3»).

    Ҳамчун вуруд ҳам `ConstructionLocation` ва ҳам `ResolvedLocation` қабул
    мешавад — ҳар ду ҳамон майдонҳоро доранд ва такрори мантиқи форматкунӣ
    маънои онро дошт, ки нишонаи сатри база ва нишонаи пешнамоиш метавонанд аз
    ҳам фарқ кунанд.

    Ҳамаи сатҳҳои маълум дохил мешаванд, на танҳо сатҳи охирин: дар лоиҳаи
    сечанд-бинога «ошёнаи 3» бидуни номи бино маънои амалӣ надорад.
    """
    kind = getattr(location, "kind", "")
    project = location.project
    if kind == ConstructionLocation.Kind.PROJECT:
        return (project.name or "")[:255]

    parts: list[str] = []
    building = location.building
    block = location.block
    entrance = location.entrance
    floor = location.floor
    unit = location.unit
    if building is not None:
        parts.append(f"бинои {building.name}")
    if block is not None:
        parts.append(f"блоки {block.name}")
    if entrance is not None:
        parts.append(f"вуруди {entrance.code}")
    if floor is not None:
        parts.append(f"ошёнаи {floor.number}")
    if unit is not None:
        parts.append(f"хонаи {unit.number}")
    zone = getattr(location, "zone", "") or ""
    if zone:
        parts.append(_zone_label(zone))
    if not parts:
        parts.append(project.name or "")
    label = " / ".join(parts)
    return (label[:1].upper() + label[1:])[:255]


def resolve_location(project: Project, kind: str, **refs: Any) -> ResolvedLocation:
    """Ҷойгиршавиро месанҷад ва занҷири пурраро бармегардонад.

    Истинодҳои волидайн ХУД БА ХУД пур мешаванд: агар танҳо `floor` дода шавад,
    `building`/`block`/`entrance` аз худи ошёна гирифта мешаванд. Ин на «роҳати
    иловагӣ», балки шарти дурустӣ аст — сатри база бе `building` пурсиши
    «ҳамаи корҳои бинои X»-ро вайрон мекунад.
    """
    if kind not in ConstructionLocation.Kind.values:
        raise _invalid("unknown_kind", kind=str(kind))

    company = project.company
    unknown = set(refs) - set(_LEVELS) - {"zone"}
    if unknown:
        raise _invalid("unknown_ref", fields=sorted(unknown))

    zone = (refs.get("zone") or "").strip()
    if zone and zone not in ConstructionLocation.Zone.values:
        raise _invalid("unknown_zone", zone=zone)

    given = {level: _load(level, refs.get(level), company) for level in _LEVELS}

    if kind == ConstructionLocation.Kind.PROJECT:
        # Ҷойгиршавии сатҳи лоиҳа қасдан ХОЛӢ мемонад: «тамоми лоиҳа + ошёнаи 3»
        # ду чизи ба ҳам зид аст ва constraint-и база низ онро рад мекунад.
        extra = sorted(level for level in _LEVELS if given[level] is not None)
        if extra or zone:
            raise _invalid("refs_not_allowed", fields=extra or ["zone"])
        return ResolvedLocation(
            project=project,
            kind=kind,
            building=None,
            block=None,
            entrance=None,
            floor=None,
            unit=None,
            zone="",
            label=(project.name or "")[:255],
        )

    if kind == ConstructionLocation.Kind.ZONE and not zone:
        raise _invalid("zone_required")

    required = _REQUIRED_REF.get(kind)
    if required and given[required] is None:
        raise _invalid("ref_required", field=required)

    source_level = next((level for level in _LEVELS if given[level] is not None), None)
    if source_level is None:
        chain: dict[str, Any] = dict.fromkeys(_LEVELS)
    else:
        chain = _walk_up(source_level, given[source_level])
        for level in _LEVELS:
            provided = given[level]
            if provided is None:
                continue
            derived = chain[level]
            if derived is None or derived.id != provided.id:
                # Истиноди ошкоро бо занҷири воқеӣ мувофиқ намеояд — масалан
                # «хонаи 12 дар ошёнаи 3», дар ҳоле ки хона дар ошёнаи 4 аст.
                raise _invalid("chain_mismatch", field=level)
        building = chain["building"]
        if building is None:
            raise _invalid("building_unresolved", field=source_level)
        if building.project_id != project.id:
            raise _invalid("other_project", field="building")

    resolved = ResolvedLocation(
        project=project,
        kind=kind,
        building=chain["building"],
        block=chain["block"],
        entrance=chain["entrance"],
        floor=chain["floor"],
        unit=chain["unit"],
        zone=zone,
        label="",
    )
    return replace(resolved, label=build_label(resolved))


def get_or_create_location(
    project: Project,
    kind: str,
    *,
    actor: Any = None,
    request: Any = None,
    **refs: Any,
) -> tuple[ConstructionLocation, bool]:
    """Ҷойгиршавиро меёбад ё месозад — идемпотент аз рӯи занҷири ҳалшуда.

    Идемпотентӣ маҳз аз рӯи ЗАНҶИРИ ҲАЛШУДА аст, на аз рӯи вуруди корбар:
    «floor=X» ва «floor=X, building=Y» ҳамон як сатр мешаванд, зеро ҳарду ба
    ҳамон занҷир табдил меёбанд. Бе ин ҳар истеъмолкунанда барои ҳамон ошёна
    сатри худро месохт ва ҳисоботи «корҳо аз рӯи ҷойгиршавӣ» ба чанд қатор
    парокандаи якхела мубаддал мешуд.

    Бармегардонад: `(location, created)`.
    """
    resolved = resolve_location(project, kind, **refs)
    company = project.company
    with transaction.atomic():
        existing = (
            ConstructionLocation.objects.for_company(company)
            .filter(project=project, kind=kind, **resolved.as_refs())
            .order_by("created_at")
            .first()
        )
        if existing is not None:
            if existing.label != resolved.label:
                # Ном ё рақами волидайн иваз шудааст — нишона кэш аст ва бояд
                # ба ҳолати ҷорӣ мувофиқ бошад, вагарна ҳисобот номи кӯҳнаро
                # то абад нишон медиҳад.
                existing.label = resolved.label
                existing.updated_by = actor
                existing.row_version += 1
                existing.save(update_fields=["label", "updated_by", "row_version", "updated_at"])
            return existing, False

        location = ConstructionLocation.objects.create(
            company=company,
            project=project,
            kind=kind,
            label=resolved.label,
            created_by=actor,
            updated_by=actor,
            **resolved.as_refs(),
        )
    audit.record(
        "construction_location.created",
        company=company,
        actor=actor,
        entity_type="construction_location",
        entity_id=location.pk,
        entity_label=location.label[:255],
        new_values={"kind": kind, "project": str(project.id), "label": location.label},
        severity="notice",
        request=request,
    )
    return location, True
