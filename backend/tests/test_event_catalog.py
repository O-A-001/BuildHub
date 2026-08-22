"""Phase 12 W0-B — реестри марказии рӯйдодҳои домен ва филтри payload.

Ин тестҳо се чизро нигоҳ медоранд:

1. каталог аз ``EVENTS``-и худи аппҳо сохта мешавад (на дастӣ) ва ҳеҷ рӯйдод
   аз он берун намемонад;
2. ҳар коде, ки дар ҷои даъват истифода мешавад, дар ``EVENTS`` эълон шудааст —
   яъне сатри чопии хатонавишт дигар хомӯш намегузарад;
3. қарордоди WebSocket **нашикастааст**: ``properties``/``crm``/``reservations``
   ҳамоно ба лифофаи ``inventory.event`` мефиристанд.
"""

from __future__ import annotations

import ast
import dataclasses
import uuid
from collections import Counter
from decimal import Decimal
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest

from apps.construction import events as construction_events
from apps.crm import events as crm_events
from apps.documents import events as documents_events
from apps.equipment import events as equipment_events
from apps.executive import events as executive_events
from apps.finance import events as finance_events
from apps.integrations.event_catalog import (
    EVENT_CATALOG,
    EVENT_DOMAINS,
    EventDefinition,
    events_for_domain,
    is_known_event,
)
from apps.notifications import events as notifications_events
from apps.portal import events as portal_events
from apps.procurement import events as procurement_events
from apps.properties import events as properties_events
from apps.reservations import events as reservations_events
from apps.warehouse import events as warehouse_events
from apps.workforce import events as workforce_events

APPS_DIR = Path(__file__).resolve().parent.parent / "apps"

#: Ҳамон 13 аппи манбаъ — ин ҷо ҚАСДАН такрор навишта мешавад, то тест
#: ҳангоми аз ``_SOURCES`` афтидани як апп сокит намонад.
#: Phase 13 домени ``documents``-ро илова кард (кодҳои он бо ``approval.``
#: оғоз мешаванд — ниг. эзоҳи истисно дар ``event_catalog._SOURCES``).
SOURCE_MODULES: dict[str, ModuleType] = {
    "construction": construction_events,
    "procurement": procurement_events,
    "warehouse": warehouse_events,
    "equipment": equipment_events,
    "finance": finance_events,
    "workforce": workforce_events,
    "portal": portal_events,
    "executive": executive_events,
    "properties": properties_events,
    "crm": crm_events,
    "reservations": reservations_events,
    "documents": documents_events,
    # Phase 14 домени ``notifications``-ро илова кард (кодҳои он бо
    # ``message.``/``automation.`` оғоз мешаванд — ниг. эзоҳи истисно дар
    # ``event_catalog._SOURCES``).
    "notifications": notifications_events,
}


# =============================================================================
# 1. Пуррагии каталог
# =============================================================================
def test_catalog_contains_every_event_of_every_app():
    for domain, module in SOURCE_MODULES.items():
        for code in module.EVENTS:
            assert code in EVENT_CATALOG, f"{domain}: рӯйдоди «{code}» ба каталог наафтод"
            assert EVENT_CATALOG[code].domain == domain


def test_catalog_size_equals_sum_of_app_event_sets():
    expected = sum(len(module.EVENTS) for module in SOURCE_MODULES.values())
    assert len(EVENT_CATALOG) == expected


def test_every_source_app_is_registered_as_a_domain():
    assert set(EVENT_DOMAINS) == set(SOURCE_MODULES)


def test_catalog_has_no_extra_codes_beyond_the_apps():
    declared = set().union(*(module.EVENTS for module in SOURCE_MODULES.values()))
    assert set(EVENT_CATALOG) == declared


# =============================================================================
# 2. Коди такрорӣ
# =============================================================================
def test_no_duplicate_codes_across_domains():
    counts = Counter()
    for module in SOURCE_MODULES.values():
        counts.update(module.EVENTS)
    duplicates = sorted(code for code, n in counts.items() if n > 1)
    assert duplicates == [], f"кодҳои такрорӣ: {duplicates}"


def test_definition_is_frozen_and_carries_translation_keys():
    definition = EVENT_CATALOG[properties_events.UNIT_CREATED]
    assert isinstance(definition, EventDefinition)
    assert definition.name_key == "integrations.events.unit.created.name"
    assert definition.description_key == "integrations.events.unit.created.description"
    with pytest.raises(dataclasses.FrozenInstanceError):
        definition.code = "x"  # type: ignore[misc]


# =============================================================================
# 3. Домен ва истиснопҳои ошкор
# =============================================================================
#: Кодҳое, ки префиксашон ба номи домен БАРОБАР НЕСТ — рӯйхати ПӮШИДА.
#: Илова кардани банди нав бояд қарори бошуурона бошад, на тасодуф.
KNOWN_PREFIX_EXCEPTIONS: dict[str, str] = {
    "project.health.changed": "executive",
    "crm_unit_interest.created": "crm",
    "crm_unit_interest.made_primary": "crm",
    "crm_unit_interest.rejected": "crm",
    "crm_unit_interest.restored": "crm",
    "unit.created": "properties",
    "unit.archived": "properties",
    "unit.restored": "properties",
    "unit.status_changed": "properties",
    "unit.price_changed": "properties",
    "unit.sale_reversed": "properties",
    "unit.bulk_changed": "properties",
    "unit.import_completed": "properties",
    "reservation.created": "reservations",
    "reservation.confirmed": "reservations",
    "reservation.cancelled": "reservations",
    "reservation.released": "reservations",
    "reservation.extended": "reservations",
    "reservation.expired": "reservations",
    # P0-1 — банд ба шартнома гузашт. Дар ``LIFECYCLE`` аст: объект озод
    # НАМЕШАВАД, вай ``booked`` мемонад.
    "reservation.converted": "reservations",
    # Phase 13 — домени ``documents``, префикси ``approval``. Ҳамон ҳолати
    # ``project.health.changed``: префикс номи ОБЪЕКТ аст, на номи апп. Мавзӯи
    # ҳар се рӯйдод худи тасдиқ/делегатсия мебошад, ва муҳаррики тасдиқ дар
    # ``apps/procurement`` зиндагӣ мекунад — яъне номи ``documents.approval.*``
    # ҳам дароз мебуд, ҳам дурӯғ мегуфт.
    "approval.delegation_created": "documents",
    "approval.delegation_revoked": "documents",
    "approval.delegated_decision": "documents",
    # Phase 14 — домени ``notifications`` бо ДУ префикси мустақил. Ҳамон
    # ҳолати ``approval.*``: префикс номи ОБЪЕКТ аст, на номи апп.
    # ``notifications.message.sent`` ҳам дароз мебуд, ҳам дурӯғ мегуфт —
    # «notification» дар ин лоиҳа маънои сатри ДОХИЛИИ ҷадвалро дорад, дар
    # ҳоле ки ин рӯйдодҳо ба паёми БЕРУНшаванда тааллуқ доранд.
    "message.sent": "notifications",
    "message.failed": "notifications",
    "message.bulk_completed": "notifications",
    "automation.triggered": "notifications",
}


def test_every_code_resolves_to_the_domain_of_its_prefix_or_a_known_exception():
    for code, definition in EVENT_CATALOG.items():
        prefix = code.split(".", 1)[0]
        if prefix == definition.domain:
            continue
        assert code in KNOWN_PREFIX_EXCEPTIONS, (
            f"«{code}» префикси «{prefix}» дорад, вале домени «{definition.domain}» — "
            f"ё префиксро дуруст кунед, ё истиснопро дар _SOURCES ҳуҷҷат кунед"
        )
        assert KNOWN_PREFIX_EXCEPTIONS[code] == definition.domain


def test_project_health_changed_is_an_executive_event():
    """Истиснои ошкор: префикси ``project``, домени ``executive``."""
    code = executive_events.PROJECT_HEALTH_CHANGED
    assert code == "project.health.changed"
    assert EVENT_CATALOG[code].domain == "executive"
    assert code in events_for_domain("executive")


def test_equipment_events_are_two_segment_but_still_equipment():
    """Истиснои ошкор: ``equipment.maintenance_due`` порчаи объект надорад."""
    assert equipment_events.MAINTENANCE_DUE == "equipment.maintenance_due"
    for code in equipment_events.EVENTS:
        assert EVENT_CATALOG[code].domain == "equipment"
        assert len(code.split(".")) == 2, f"«{code}» интизории дупорчагиро вайрон кард"


def test_every_code_has_a_domain_segment():
    for code in EVENT_CATALOG:
        prefix, separator, rest = code.partition(".")
        assert separator and prefix and rest, f"«{code}» домен надорад"


def test_events_for_domain_and_is_known_event():
    assert events_for_domain("reservations") == tuple(sorted(reservations_events.EVENTS))
    assert events_for_domain("does-not-exist") == ()
    assert is_known_event(properties_events.UNIT_PRICE_CHANGED) is True
    assert is_known_event("unit.price_change") is False  # хатонавишт


# =============================================================================
# 4. Ҷои даъват — ҳар рӯйдоди истифодашуда эълон шудааст
# =============================================================================
#: ``(файли ҷои даъват, модули рӯйдодҳои он)``
CALL_SITES: list[tuple[str, ModuleType]] = [
    ("properties/views.py", properties_events),
    ("properties/tasks.py", properties_events),
    ("reservations/services.py", reservations_events),
    ("crm/services_activities.py", crm_events),
    ("crm/services_notes.py", crm_events),
    ("crm/services_showings.py", crm_events),
    ("crm/services_interests.py", crm_events),
]


def _event_constants_used(relative_path: str) -> set[str]:
    """Номи константаҳои ``events.<UPPER>``-и файлро бо AST меёбад."""
    tree = ast.parse((APPS_DIR / relative_path).read_text(encoding="utf-8"))
    return {
        node.attr
        for node in ast.walk(tree)
        if isinstance(node, ast.Attribute)
        and isinstance(node.value, ast.Name)
        and node.value.id == "events"
        and node.attr.isupper()
    }


@pytest.mark.parametrize(("relative_path", "module"), CALL_SITES)
def test_call_sites_use_declared_event_constants(relative_path: str, module: ModuleType):
    names = _event_constants_used(relative_path)
    assert names, f"{relative_path}: ҳеҷ константаи рӯйдод ёфт нашуд"
    for name in sorted(names):
        code = getattr(module, name)
        assert code in module.EVENTS, f"{relative_path}: «{code}» дар EVENTS нест"
        assert is_known_event(code), f"{relative_path}: «{code}» дар каталог нест"


#: Рӯйхати ДАСТИИ назоратӣ — ҳамон кодҳое, ки то Phase 12 сатри чопӣ буданд.
#: Агар касе рӯйдодеро аз ``EVENTS`` барорад, ин ҷо меафтад.
LEGACY_STRING_CODES: list[str] = [
    "unit.created",
    "unit.archived",
    "unit.restored",
    "unit.status_changed",
    "unit.price_changed",
    "unit.sale_reversed",
    "unit.bulk_changed",
    "unit.import_completed",
    "reservation.created",
    "reservation.confirmed",
    "reservation.cancelled",
    "reservation.released",
    "reservation.extended",
    "reservation.expired",
    "crm.activity.created",
    "crm.activity.assigned",
    "crm.activity.completed",
    "crm.activity.cancelled",
    "crm.activity.rescheduled",
    "crm.activity.reopened",
    "crm.note.created",
    "crm.note.revised",
    "crm.note.archived",
    "crm.showing.scheduled",
    "crm.showing.confirmed",
    "crm.showing.rescheduled",
    "crm.showing.completed",
    "crm.showing.cancelled",
    "crm.showing.no_show",
    "crm_unit_interest.created",
    "crm_unit_interest.made_primary",
    "crm_unit_interest.rejected",
    "crm_unit_interest.restored",
]


@pytest.mark.parametrize("code", LEGACY_STRING_CODES)
def test_legacy_string_codes_are_now_declared(code: str):
    assert is_known_event(code), f"рӯйдоди «{code}» аз каталог гум шуд"


def test_no_raw_event_string_literals_left_in_broadcast_calls():
    """Дар ҷои даъвати пахш дигар сатри чопии рӯйдод набояд бошад."""
    for relative_path, _module in CALL_SITES:
        source = (APPS_DIR / relative_path).read_text(encoding="utf-8")
        tree = ast.parse(source)
        for node in ast.walk(tree):
            if not isinstance(node, ast.Call):
                continue
            name = getattr(node.func, "attr", None) or getattr(node.func, "id", None)
            if name not in {"_broadcast", "broadcast_inventory", "broadcast_crm"}:
                continue
            for argument in node.args:
                if isinstance(argument, ast.Constant) and isinstance(argument.value, str):
                    assert not is_known_event(argument.value), (
                        f"{relative_path}:{argument.lineno} — коди «{argument.value}» "
                        f"ҳамоно сатри чопӣ аст; константаро истифода баред"
                    )


# =============================================================================
# 5. Филтри payload-и ``properties``
# =============================================================================
class _Leaky:
    """Объекти ношинос — ``__str__``-и он набояд ба канал барояд."""

    def __str__(self) -> str:  # pragma: no cover - набояд даъват шавад
        return "МАХФӢ: телефони муштарӣ +992900000000"


def test_scrub_payload_drops_unknown_keys_and_free_text():
    clean = properties_events.scrub_payload(
        {
            "unit_id": "u1",
            "status": "reserved",
            "reason": "муштарӣ Алӣ, тел. 900000000",
            "description": "матни озод",
            "buyer_name": "Алӣ",
            "buyer_phone": "+992900000000",
            "notes": "махфӣ",
        }
    )
    assert clean == {"unit_id": "u1", "status": "reserved"}


def test_scrub_payload_drops_unknown_objects_instead_of_str():
    clean = properties_events.scrub_payload({"unit_id": _Leaky(), "status": "sold"})
    assert clean == {"status": "sold"}


def test_scrub_payload_serialises_decimal_uuid_and_dates():
    import datetime

    identifier = uuid.uuid4()
    clean = properties_events.scrub_payload(
        {
            "unit_id": identifier,
            "current_price": Decimal("120500.75"),
            "available_from": datetime.date(2026, 8, 13),
        }
    )
    assert clean["unit_id"] == str(identifier)
    assert clean["current_price"] == "120500.75"
    assert isinstance(clean["current_price"], str)
    assert clean["available_from"] == "2026-08-13"


def test_price_is_public_and_allowed_by_design():
    """Қарори ошкор: нархи объект ОММАВист (сайти оммавӣ) → иҷозат аст."""
    for key in ("base_price", "current_price", "price_per_sqm"):
        assert properties_events.is_allowed_key(key) is True
    # Вале маблағҳои шартномавӣ/молиявӣ иҷозат НЕСТАНД.
    for key in ("deposit_amount", "discount", "commission", "total_amount"):
        assert properties_events.is_allowed_key(key) is False


def test_id_suffix_rule_and_recursion():
    clean = properties_events.scrub_payload(
        {"building_id": "b1", "nested": {"unit_id": "u1"}, "meta": {"unit_id": "u2", "reason": "x"}}
    )
    assert clean["building_id"] == "b1"
    assert "nested" not in clean  # «nested» дар рӯйхати сафед нест
    assert "meta" not in clean


def test_crm_and_reservation_filters_are_independent():
    """Ҳар домен рӯйхати сафеди ХУДРО дорад — калидҳо омехта намешаванд."""
    assert crm_events.is_allowed_key("is_private") is True
    assert properties_events.is_allowed_key("is_private") is False
    assert reservations_events.is_allowed_key("hold_expires_at") is True
    assert crm_events.is_allowed_key("hold_expires_at") is False
    # Матни озод дар ҳеҷ домен иҷозат нест.
    for module in (properties_events, crm_events, reservations_events):
        for key in ("reason", "description", "subject", "body", "outcome"):
            assert module.is_allowed_key(key) is False


# =============================================================================
# 6. Регрессия — лифофаи WebSocket нашикастааст
# =============================================================================
class _FakeLayer:
    def __init__(self) -> None:
        self.sent: list[tuple[str, dict[str, Any]]] = []

    async def group_send(self, group: str, message: dict[str, Any]) -> None:
        self.sent.append((group, message))


@pytest.fixture()
def fake_layer(monkeypatch: pytest.MonkeyPatch) -> _FakeLayer:
    layer = _FakeLayer()
    monkeypatch.setattr("channels.layers.get_channel_layer", lambda: layer)
    return layer


def test_broadcast_inventory_still_uses_the_inventory_envelope(fake_layer: _FakeLayer):
    properties_events.broadcast_inventory(
        7, properties_events.UNIT_STATUS_CHANGED, {"unit_id": "u1", "status": "reserved"}
    )
    ((group, message),) = fake_layer.sent
    assert group == "company.7"
    assert message["type"] == "inventory.event"
    assert properties_events.EVENT_TYPE == "inventory.event"
    assert properties_events.CONSUMER_HANDLER == "inventory_event"
    assert message["payload"] == {
        "event": "unit.status_changed",
        "unit_id": "u1",
        "status": "reserved",
    }


def test_crm_and_reservation_broadcasts_share_the_inventory_envelope(fake_layer: _FakeLayer):
    crm_events.broadcast_crm(7, crm_events.NOTE_CREATED, {"note_id": "n1", "is_private": False})
    reservations_events.broadcast_reservation(
        7, reservations_events.RESERVATION_CREATED, {"reservation_id": "r1", "status": "hold"}
    )
    assert [message["type"] for _group, message in fake_layer.sent] == [
        "inventory.event",
        "inventory.event",
    ]
    assert fake_layer.sent[0][1]["payload"]["event"] == "crm.note.created"
    assert fake_layer.sent[1][1]["payload"]["status"] == "hold"


def test_payload_can_never_overwrite_the_event_name(fake_layer: _FakeLayer):
    properties_events.broadcast_inventory(
        7, properties_events.UNIT_CREATED, {"event": "unit.sale_reversed", "unit_id": "u1"}
    )
    assert fake_layer.sent[0][1]["payload"]["event"] == "unit.created"


def test_unknown_event_is_logged_but_still_delivered(
    fake_layer: _FakeLayer, monkeypatch: pytest.MonkeyPatch
):
    """``buildhub.events`` propagate=False дорад, бинобар ин handler мегузорем."""
    import logging

    records: list[logging.LogRecord] = []

    class _Capture(logging.Handler):
        def emit(self, record: logging.LogRecord) -> None:
            records.append(record)

    handler = _Capture()
    logger = logging.getLogger("buildhub.events")
    logger.addHandler(handler)
    try:
        properties_events.broadcast_inventory(7, "unit.typo", {"unit_id": "u1"})
        crm_events.broadcast_crm(7, "crm.note.typo", {"note_id": "n1"})
        reservations_events.broadcast_reservation(7, "reservation.typo", {"reservation_id": "r1"})
    finally:
        logger.removeHandler(handler)

    messages = [record.getMessage() for record in records if record.levelno >= logging.WARNING]
    assert messages == ["inventory_event_unknown", "crm_event_unknown", "reservation_event_unknown"]
    # Пахш бекор НАМЕШАВАД — ҳамон рафтори доменҳои дигар.
    assert len(fake_layer.sent) == 3


def test_broadcast_never_raises_when_the_channel_layer_is_down(monkeypatch: pytest.MonkeyPatch):
    def _boom():
        raise RuntimeError("Redis мурд")

    monkeypatch.setattr("channels.layers.get_channel_layer", _boom)
    properties_events.broadcast_inventory(7, properties_events.UNIT_CREATED, {"unit_id": "u1"})
    crm_events.broadcast_crm(7, crm_events.NOTE_CREATED, {"note_id": "n1"})
    reservations_events.broadcast_reservation(
        7, reservations_events.RESERVATION_CREATED, {"reservation_id": "r1"}
    )
