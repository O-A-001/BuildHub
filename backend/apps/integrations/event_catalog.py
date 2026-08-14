"""Реестри МАРКАЗИИ рӯйдодҳои домен (Phase 12 — пойдевори webhook).

Ҳар модули ``apps/<app>/events.py`` луғати худро дар ``EVENTS: frozenset[str]``
эълон мекунад. Ин файл ҳамон рӯйхатҳоро **import** мекунад ва аз онҳо як
каталоги ягона месозад — рӯйхати ДАСТӢ ҲЕҶ ГОҲ сохта намешавад, вагарна
рӯйдоди нави домен ба каталог (ва ба обунаи webhook) намеафтад ва касе инро
пай намебарад.

Каталог ду мизоҷ дорад:

* обунаи webhook — корбар аз рӯйхати ``EVENT_CATALOG`` рӯйдодҳоро интихоб
  мекунад ва фиристанда пеш аз навбат ``is_known_event`` мегӯяд;
* ҳуҷҷат/UI — ``name_key`` ва ``description_key`` калидҳои тарҷумаанд, то матн
  дар код набошад.

*** ДОМЕН ЧӢ ТАВР ҲИСОБ МЕШАВАД ***

Домен аз ПРЕФИКСИ код гирифта мешавад (``"crm.note.created"`` → ``"crm"``).
Вале дар нисфи доменҳо префикс номи апп НЕСТ, балки номи ОБЪЕКТ аст
(``unit.*`` → ``properties``). Бинобар ин ҳар апп дар ``_SOURCES`` рӯйхати
префиксҳои иҷозатдодашудаи худро ОШКОРО эълон мекунад ва аз он ҷадвали
баръакси ``префикс → домен`` сохта мешавад. Ҳар коде, ки префикси эълоннашуда
дорад ё домени нодуруст мегирад, ҳангоми import ``RuntimeError`` медиҳад — то
рӯйдоди хатонавишт хомӯш нагузарад.

Ду ҳолати ошкоро қайдшуда:

* ``project.health.changed`` (домени ``executive``) — префикси он ``project``
  аст, на ``executive``: мавзӯи рӯйдод худи лоиҳа аст. Ном иваз НАМЕШАВАД —
  frontend аллакай ба ҳамин сатр обуна аст.
* ``equipment.maintenance_due`` — ҳамагӣ ДУ порча дорад (``equipment`` + амал,
  бе порчаи объект). Каталог **шакли** кодро талаб намекунад, танҳо префиксро;
  бинобар ин ин ҳолат истисно НАМЕХОҲАД ва ҳамчун ``equipment`` мегузарад.
* ``crm_unit_interest.*`` — префикс бо зерхат навишта шудааст, на бо нуқта;
  дар рӯйхати префиксҳои ``crm`` ошкоро эълон шудааст.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Final

from apps.construction import events as construction_events
from apps.crm import events as crm_events
from apps.documents import events as documents_events
from apps.equipment import events as equipment_events
from apps.executive import events as executive_events
from apps.finance import events as finance_events
from apps.notifications import events as notifications_events
from apps.portal import events as portal_events
from apps.procurement import events as procurement_events
from apps.properties import events as properties_events
from apps.reservations import events as reservations_events
from apps.warehouse import events as warehouse_events
from apps.workforce import events as workforce_events


@dataclass(frozen=True)
class EventDefinition:
    """Як коди рӯйдод дар каталог.

    ``name_key``/``description_key`` — калидҳои тарҷума, на матни тайёр:
    каталог ба забон вобаста нест ва дар тестҳо устувор мемонад.
    """

    code: str
    domain: str
    name_key: str
    description_key: str


#: Аппҳои манбаъ — ``(домен, EVENTS, префиксҳои иҷозатдодашуда)``.
#: Илова кардани апп ё префикси нав МАҲЗ ин ҷо аст; рӯйхати кодҳо ҳеҷ гоҳ
#: дастӣ навишта намешавад.
_SOURCES: Final[tuple[tuple[str, frozenset[str], tuple[str, ...]], ...]] = (
    ("construction", construction_events.EVENTS, ("construction",)),
    ("procurement", procurement_events.EVENTS, ("procurement",)),
    ("warehouse", warehouse_events.EVENTS, ("warehouse",)),
    # ``equipment.maintenance_due`` дупорчагӣ аст — префикс ҳамоно дуруст.
    ("equipment", equipment_events.EVENTS, ("equipment",)),
    ("finance", finance_events.EVENTS, ("finance",)),
    ("workforce", workforce_events.EVENTS, ("workforce",)),
    ("portal", portal_events.EVENTS, ("portal",)),
    # ИСТИСНО: ``project.health.changed`` — ниг. docstring-и модул.
    ("executive", executive_events.EVENTS, ("executive", "project")),
    # Инвентар кодҳояшро бо номи объект эълон мекунад: ``unit.*``.
    ("properties", properties_events.EVENTS, ("unit",)),
    # ИСТИСНО: ``crm_unit_interest.*`` бо зерхат — ниг. docstring-и модул.
    ("crm", crm_events.EVENTS, ("crm", "crm_unit_interest")),
    ("reservations", reservations_events.EVENTS, ("reservation",)),
    # ИСТИСНО: домен ``documents`` аст, вале ҳамаи кодҳои он бо ``approval.``
    # оғоз мешаванд. Ин ҳамон ҳолати ``project.health.changed``-и ``executive``
    # аст: префикс номи ОБЪЕКТ аст, на номи апп. Мавзӯи ҳар се рӯйдод худи
    # тасдиқ/делегатсия мебошад, ва номи ``documents.approval.*`` ҳам дароз буд,
    # ҳам дурӯғ мегуфт — муҳаррики тасдиқ дар ``apps/procurement`` зиндагӣ
    # мекунад ва ба ҳуҷҷат маҳдуд нест.
    ("documents", documents_events.EVENTS, ("approval",)),
    # ИСТИСНО (ҳамон намунаи ``documents``): домен ``notifications`` аст, вале
    # кодҳо бо ``message.``/``automation.`` оғоз мешаванд — префикс номи
    # ОБЪЕКТ аст, на номи апп. ``notifications.message.sent`` ҳам дароз буд ва
    # ҳам дурӯғ мегуфт: «notification» дар ин лоиҳа маънои сатри ДОХИЛИИ
    # ҷадвалро дорад, дар ҳоле ки ин рӯйдодҳо ба паёми БЕРУНшаванда тааллуқ
    # доранд. Ин ягона домен бо ДУ префикси мустақил аст ва ҳарду ошкоро
    # эълон мешаванд.
    ("notifications", notifications_events.EVENTS, ("message", "automation")),
)

#: Пешванди калидҳои тарҷума.
_KEY_PREFIX: Final = "integrations.events."


def _build_prefix_map() -> dict[str, str]:
    """Ҷадвали баръакс ``префикс -> домен`` бо санҷиши бархӯрд."""
    mapping: dict[str, str] = {}
    for domain, _codes, prefixes in _SOURCES:
        for prefix in prefixes:
            if prefix in mapping and mapping[prefix] != domain:
                raise RuntimeError(
                    f"event_catalog: префикси «{prefix}» ҳам ба домени "
                    f"«{mapping[prefix]}» ва ҳам ба «{domain}» тааллуқ дорад"
                )
            mapping[prefix] = domain
    return mapping


_PREFIX_TO_DOMAIN: Final[dict[str, str]] = _build_prefix_map()


def _domain_of(code: str) -> str:
    """Домени як код аз рӯи префикси он.

    Коди бе нуқта (яъне бе домен) ё бо префикси эълоннашуда ``RuntimeError``
    медиҳад: webhook чунин рӯйдодро ба ҳеҷ обуна нисбат дода наметавонад,
    бинобар ин хомӯш гузаштан мумкин нест.
    """
    prefix, separator, rest = code.partition(".")
    if not separator or not prefix or not rest:
        raise RuntimeError(f"event_catalog: коди рӯйдоди «{code}» домен надорад")
    domain = _PREFIX_TO_DOMAIN.get(prefix)
    if domain is None:
        raise RuntimeError(
            f"event_catalog: префикси «{prefix}» (коди «{code}») ба ҳеҷ домен "
            f"эълон нашудааст — онро ба _SOURCES илова кунед"
        )
    return domain


def _build() -> dict[str, EventDefinition]:
    catalog: dict[str, EventDefinition] = {}
    for domain, codes, _prefixes in _SOURCES:
        for code in sorted(codes):
            if code in catalog:
                raise RuntimeError(
                    f"event_catalog: коди такрории «{code}» "
                    f"(домени {catalog[code].domain} ва {domain})"
                )
            declared = _domain_of(code)
            if declared != domain:
                raise RuntimeError(
                    f"event_catalog: коди «{code}» дар аппи «{domain}» эълон шуда, "
                    f"вале префикси он ба домени «{declared}» ишора мекунад"
                )
            catalog[code] = EventDefinition(
                code=code,
                domain=domain,
                name_key=f"{_KEY_PREFIX}{code}.name",
                description_key=f"{_KEY_PREFIX}{code}.description",
            )
    return catalog


#: Реестри ягона: ``код -> EventDefinition``. Ҳангоми import сохта мешавад,
#: бинобар ин ҳар вайронии инвариант аппро дарҳол меафтонад (fail fast).
EVENT_CATALOG: Final[dict[str, EventDefinition]] = _build()

#: Доменҳо бо тартиби эълони ``_SOURCES`` (на алифбоӣ) — тартиби UI.
EVENT_DOMAINS: Final[tuple[str, ...]] = tuple(domain for domain, _codes, _prefixes in _SOURCES)


def events_for_domain(domain: str) -> tuple[str, ...]:
    """Кодҳои як домен бо тартиби алифбоӣ; домени ношинос → кортеҷи холӣ."""
    return tuple(
        code for code, definition in sorted(EVENT_CATALOG.items()) if definition.domain == domain
    )


def is_known_event(code: str) -> bool:
    """Оё чунин коди рӯйдод дар каталог ҳаст."""
    return code in EVENT_CATALOG


__all__ = [
    "EVENT_CATALOG",
    "EVENT_DOMAINS",
    "EventDefinition",
    "events_for_domain",
    "is_known_event",
]
