"""Phase 12 §W2-A — рӯйдоди ВОҚЕИИ домен -> муҳаррики webhook.

*** КАДОМ КАМБУДӢ ИН ФАЙЛ МЕПӮШАД ***

Пас аз §W1-B муҳаррик пурра кор мекард, вале ба он ҳеҷ рӯйдоди ВОҚЕӢ намерасид:
ягона роҳи сохтани таҳвил ``POST /webhooks/{id}/test/`` ва ``/replay/`` буд.
Яъне ҳамаи тестҳои сабзи §W1-B танҳо мегуфтанд, ки «муҳаррик кор мекунад», ва
ҳеҷ кадоме намегуфт, ки «ҳодисаи тиҷоратӣ ба он мерасад».

Ин файл маҳз ҳамон сарҳадро месанҷад:

1. амали домен -> сатри ``WebhookDelivery`` барои endpoint-и ОБУНАШУДА;
2. endpoint-и обуна НАШУДА / ``paused`` / ``disabled_by_failures`` -> ҳеҷ чиз;
3. ширкати ДИГАР -> ҳеҷ чиз (изолятсияи tenant);
4. rollback-и транзаксия -> ҳеҷ чиз (қарордоди ``on_commit``);
5. афтидани қабати webhook -> амали домен ва огоҳиномаи дохилӣ ба ҳар ҳол
   иҷро мешаванд;
6. payload-и берунӣ PII надорад (маош, нархи харид, ҳуҷҷати шахсӣ, санаи
   таваллуд, суроға, ном ва насаби корманд) — бо номи ҲАР майдон;
7. такрори ҳамон рӯйдод сатри дуюм намесозад;
8. коди берун аз каталог ХОМӮШОНА гум намешавад;
9. ҳар 136 коди ``EVENT_CATALOG`` ё аз ҷои ВОҚЕИИ код фиристода мешавад, ё дар
   ``NOT_YET_WIRED`` бо САБАБ навишта шудааст.

*** ЧАРО ``django_capture_on_commit_callbacks`` ҲАМА ҶО ***

Тести ``django_db`` дар як ``atomic``-и баргардонидашаванда мегузарад, бинобар
ин ``transaction.on_commit`` ҲЕҶ ГОҲ худ аз худ намедавад. Бе ин менеҷер тестҳо
«сабз»-и бардурӯғ медоданд: сатри таҳвил намебуд ва ``assert`` низ онро талаб
намекард. Ҳамин менеҷер дар айни замон ҳамон қоидаро месанҷад — рӯйдоде, ки то
commit мерафт, дар ин ҷо умуман пайдо намешуд.

*** ЧАРО ШАБАКА MOCK МЕШАВАД ***

Дар тестҳо ``CELERY_TASK_ALWAYS_EAGER=True`` аст, яъне ``deliver_webhook.delay``
ФАВРАН иҷро мешавад ва ба ``https://hooks.example.com`` дархости ВОҚЕӢ мерафт.
``post_webhook`` барои ҳамин autouse mock мешавад.
"""

from __future__ import annotations

import logging
import re
import uuid
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace

import pytest
from django.db import transaction

from apps.construction import events as construction_events
from apps.construction import notifications as construction_notifications
from apps.construction import services_task
from apps.construction.models_task import ConstructionTask
from apps.crm import events as crm_events
from apps.documents import events as documents_events
from apps.equipment import events as equipment_events
from apps.equipment import notifications as equipment_notifications
from apps.executive import events as executive_events
from apps.executive import notifications as executive_notifications
from apps.finance import events as finance_events
from apps.finance import notifications as finance_notifications
from apps.integrations import hooks
from apps.integrations import services_webhook as services
from apps.integrations import tasks_webhook as tasks
from apps.integrations.event_catalog import EVENT_CATALOG
from apps.integrations.http_client import WebhookResponse
from apps.integrations.models import (
    WebhookDelivery,
    WebhookEndpoint,
    WebhookEndpointStatus,
)
from apps.memberships.models import Membership
from apps.notifications.models import Notification
from apps.portal import events as portal_events
from apps.portal import notifications as portal_notifications
from apps.procurement import events as procurement_events
from apps.procurement import notifications as procurement_notifications
from apps.projects.models import Project
from apps.properties import events as properties_events
from apps.reservations import events as reservations_events
from apps.warehouse import events as warehouse_events
from apps.warehouse import notifications as warehouse_notifications
from apps.workforce import events as workforce_events
from apps.workforce import notifications as workforce_notifications

WEBHOOK_LOGGER = "buildhub.integrations.webhook"

BACKEND_ROOT = Path(__file__).resolve().parents[1]


# =============================================================================
# Рӯйхати ОШКОРИ кодҳои ҳанӯз васлнашуда
# =============================================================================
#: Коди каталог, ки ҲОЗИР аз ҳеҷ ҷои воқеии код фиристода намешавад.
#:
#: Ин рӯйхат қасдан дар ТЕСТ аст, на дар код: он на қоидаи иҷро, балки ҚАРЗи
#: ошкорест, ки бояд ҳар дафъа дида шавад. Ҳар банд САБАБ дорад — рӯйхати бе
#: сабаб пас аз ду моҳ ба «ҳамин тавр шуд» табдил меёфт ва ҳеҷ кас
#: намефаҳмид, ки коди нав тасодуфан афтод ё қасдан монд.
#:
#: Тести ``test_every_catalog_code_is_wired_or_declared`` кафолат медиҳад, ки
#: рӯйхати мазкур ва кодҳои воқеан фиристодашаванда ЯКҶОЯ ҳамаи 136 кодро
#: мепӯшонанд — яъне коди «хомӯшона васлнашуда» вуҷуд дошта наметавонад.
NOT_YET_WIRED: dict[str, str] = {
    "construction.task.updated": (
        "Ягон гузариши вазифа ин кодро намефиристад: ``transition_task`` кодҳои "
        "мушаххас (blocked/completed/verified) мебарорад ва таҳрири майдонҳо "
        "(``update_task``) умуман рӯйдод намедиҳад. Барои васл кардан аввал бояд "
        "қарор шавад, ки кадом таҳрир «навсозии муҳим» ҳисоб мешавад — вагарна "
        "ҳар save-и хурд ба сервери шарик як дархост мефиристад."
    ),
    "procurement.delivery.delayed": (
        "Ҳисоби «таъхир» ҳанӯз вуҷуд надорад. ``notify_expected_deliveries`` "
        "танҳо ``delivery.expected``-ро медиҳад; барои ``delayed`` муқоисаи "
        "``expected_date`` бо қабули воқеӣ лозим аст ва он корҳои даврии "
        "``procurement`` мебошад, на қабати рӯйдод."
    ),
    "project.health.changed": (
        "``services_health`` саломатии лоиҳаро ҳисоб мекунад, вале ГУЗАРИШи "
        "онро (аз кадом сатҳ ба кадом) нигоҳ намедорад, бинобар ин лаҳзаи "
        "«иваз шуд» муайян нест. Бе он рӯйдод ҳар бор ҳангоми ҳисоб мерафт — "
        "яъне садо, на ҳодиса."
    ),
    "warehouse.stock.negative_attempt": (
        "Кӯшиши баланси манфӣ дар ``services_stock`` бо истиснои домен "
        "(``StockInsufficient``) баста мешавад ва транзаксия rollback мешавад. "
        "Рӯйдод пас аз rollback фиристода намешавад — қоидаи ``on_commit``. "
        "Барои васл кардан бехатарӣ бояд аз ҷои ДИГАР (log/audit) эълон шавад."
    ),
    "workforce.site_access.blocked": (
        "Дарвозаи дастрасӣ ба майдон ҳанӯз ҳамчун сервиси алоҳида навишта "
        "нашудааст (Phase 8 танҳо моделро дод); ҳеҷ ҷои код ҳолати «баста шуд»-ро "
        "эълон намекунад."
    ),
    "workforce.team.assignment_changed": (
        "``notifications.emit_team_assignment`` тайёр аст ва васл шудааст, вале "
        "``services_team`` ҳанӯз онро даъват намекунад — таъиноти даста бе "
        "рӯйдод сабт мешавад. Ҳамин ки даъват илова шавад, код ХУД АЗ ХУД васл "
        "мегардад (нуқтаи васл дар ``_emit_now`` аст)."
    ),
    # --- Phase 14 W0-B: чор коди маркази иртибот ------------------------------
    # Ҳар чор код қабати ТРАНСПОРТ доранд (``apps/notifications/events.py``:
    # ``broadcast_messaging`` + payload-и филтршуда), вале ҳеҷ фиристанда:
    # сервиси паём ва муҳаррики автоматизатсия дар мавҷи W1 меоянд. Онҳо
    # ҚАСДАН пеш аз сервисҳо эълон шуданд — реестрҳои муштарак (каталоги
    # рӯйдод, ``EXTERNAL_DENY_KEYS``, throttle, кодҳои хато) бояд ЯКҶОЯ ва дар
    # як ҷо сохта шаванд, вагарна ҳар мавҷ порчаи худро илова мекард ва
    # филтри PII-и канали берунӣ метавонист аз назар дур монад.
    "message.sent": (
        "``services_message`` ҳанӯз вуҷуд надорад: ҳоло ягона роҳи таҳвил "
        "``tasks.send_notification`` аст ва он огоҳиномаи ДОХИЛИИ Phase 1-ро "
        "мебарад, на паёми маркази иртиботро. Нуқтаи васл дар "
        "``apps/notifications/events.py::broadcast_messaging`` тайёр аст ва "
        "даъваткунанда танҳо як сатр илова мекунад."
    ),
    "message.failed": (
        "Ҳамон сабаб: ``services_message`` нест. ``DeliveryAttempt``-и ноком "
        "акнун воқеан навишта мешавад (``send_notification``), вале он ҳолати "
        "ОГОҲИНОМА аст, на ҳолати ПАЁМ — ду объекти гуногун бо ду давраи ҳаёт. "
        "Васл кардани рӯйдод ба ҷадвали кӯҳна ба мизоҷ рӯйдоди дурӯғ медод."
    ),
    "message.bulk_completed": (
        "Фиристодани оммавӣ ҳанӯз вуҷуд надорад: на модели партия, на "
        "``message.send_bulk``-и view. Throttle-и он (``message_send_bulk``) ва "
        "коди хатои ҳад (``message_bulk_limit_exceeded``) аллакай тайёранд, то "
        "рӯзи васлшавӣ сарҳад бе ҳимоя намонад."
    ),
    "automation.triggered": (
        "Муҳаррики автоматизатсия (қоида → триггер → қолаб) мавҷи W1 аст. "
        "Иҷозати ``automation.manage`` ва коди ``automation_invalid_trigger`` "
        "аллакай дар реестрҳои муштаракчоянд, вале ҳеҷ сатри код ҳанӯз қоидаро "
        "иҷро намекунад."
    ),
    # --- Phase 13 W1-A: се коди ``approval.*`` ВАСЛ ШУДАНД --------------------
    # Онҳо аз ин рӯйхат бароварда шуданд. Нуқтаҳои васл:
    #   * ``apps/documents/services_delegation.py::create_delegation`` ва
    #     ``revoke_delegation`` — ``delegation_created``/``delegation_revoked``;
    #   * ``apps/documents/services_delegation.py::announce_delegated_decision``,
    #     ки ``apps/procurement/services_approvals.decide`` онро ҳангоми қарори
    #     аз номи каси дигар даъват мекунад — ``delegated_decision``.
}


# =============================================================================
# Fixtures
# =============================================================================
@pytest.fixture(autouse=True)
def _no_real_network(monkeypatch):
    """``post_webhook``-и қалбакӣ — ҳеҷ дархости ВОҚЕИИ шабакавӣ.

    ``CELERY_TASK_ALWAYS_EAGER`` ``deliver_webhook``-ро ҳамон ҷо иҷро мекунад,
    бинобар ин бе ин mock ҳар тест ба интернет мебаромад.
    """
    calls: list[str] = []

    def _fake(url, *, body, headers, secret=""):
        calls.append(url)
        return WebhookResponse(status_code=200, snippet="ok", duration_ms=1)

    monkeypatch.setattr(tasks, "post_webhook", _fake)
    return calls


@pytest.fixture(autouse=True)
def _public_dns(monkeypatch):
    """DNS ҳамеша ба IP-и ОММАВӢ ҳал мешавад — дарвозаи SSRF дар CI-и бе DNS.

    Ҳамон fixture-и ``test_integrations_webhooks``: бе он сохтани endpoint дар
    муҳити бе resolver ба ``dns_failed`` меафтод ва тест аз муҳит вобаста мешуд.
    """
    import ipaddress
    import socket

    _real_getaddrinfo = socket.getaddrinfo

    def _fake(host, port, *args, **kwargs):
        # *** ЧАРО HOST-И БЕГОНА БА RESOLVER-И ВОҚЕӢ МЕГУЗАРАД ***
        #
        # Ин fixture ``autouse`` аст, яъне то ҳол ҲАР ҳалли DNS-и модул иваз
        # мешуд — аз ҷумла ҳалли номи PostgreSQL. Одатан ин ноаён буд: пайвасти
        # база аллакай кушода аст ва DNS дигар пурсида намешавад.
        #
        # Вале пас аз тести ``transaction=True``, ки пайвастҳоро мебандад,
        # пайвасти НАВ ҳалли НАВи DNS талаб мекунад — ва ``postgres-test`` ба
        # ``93.184.216.34`` меафтод. Оқибат хеле нофаҳмо буд: ``Q.check()``-и
        # Django ҳангоми санҷиши constraint-и дорои ``Exists()`` хатои базаро
        # мебубад ва ``True`` бармегардонад, яъне хатои ПАЙВАСТ ба
        # «Constraint "uq_user_phone_normalized" is violated» табдил меёфт —
        # дар тести комилан дигар ва танҳо дар PostgreSQL.
        if "example.com" not in str(host):
            return _real_getaddrinfo(host, port, *args, **kwargs)
        cleaned = str(host).strip("[]")
        try:
            ipaddress.ip_address(cleaned)
            address = cleaned
        except ValueError:
            address = "93.184.216.34"
        family = socket.AF_INET6 if ":" in address else socket.AF_INET
        sockaddr = (address, port, 0, 0) if family == socket.AF_INET6 else (address, port)
        return [(family, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", sockaddr)]

    monkeypatch.setattr(socket, "getaddrinfo", _fake)


@pytest.fixture
def make_subscription(db):
    """Endpoint-и обуна ба кодҳои додашуда."""

    def _make(company, *codes, status=WebhookEndpointStatus.ACTIVE, name="Партнёр"):
        endpoint, _secret = services.create_endpoint(
            company,
            name=name,
            url="https://hooks.example.com/buildhub",
            events=list(codes),
        )
        if status != WebhookEndpointStatus.ACTIVE:
            WebhookEndpoint.objects.filter(pk=endpoint.pk).update(status=status)
            endpoint.refresh_from_db()
        return endpoint

    return _make


def _deliveries(company, code: str = "") -> list[WebhookDelivery]:
    qs = WebhookDelivery.all_objects.filter(company=company)
    if code:
        qs = qs.filter(event_code=code)
    return list(qs.order_by("created_at"))


def _noop(*args, **kwargs) -> None:
    """Ҷойгузини ``notifier`` — ин ҷо танҳо роҳи webhook санҷида мешавад."""


class _Records(logging.Handler):
    """Ҷамъкунандаи паёмҳои як logger.

    ``caplog`` ин ҷо кор НАМЕКУНАД: танзимоти JSON-логи лоиҳа ``propagate``-ро
    хомӯш мекунад ва handler-и ``caplog`` (ки дар logger-и root аст) сатрро
    умуман намебинад. Бинобар ин handler маҳз ба ҳамон logger часпонида
    мешавад — ҳамин ҳам қарордоди воқеиро дақиқтар месанҷад.
    """

    def __init__(self) -> None:
        super().__init__(level=logging.WARNING)
        self.messages: list[str] = []

    def emit(self, record: logging.LogRecord) -> None:
        self.messages.append(record.getMessage())


@pytest.fixture
def webhook_log():
    logger = logging.getLogger(WEBHOOK_LOGGER)
    handler = _Records()
    logger.addHandler(handler)
    try:
        yield handler
    finally:
        logger.removeHandler(handler)


# =============================================================================
# Ҷадвали нуқтаҳои васл — ЯГОНА ҷои таърифи «домен чӣ тавр эълон мекунад»
# =============================================================================
# Ҳар банд ҲАМОН функсияеро даъват мекунад, ки коди воқеии домен даъват
# мекунад (``_emit``/``_emit_now``/``broadcast_after_commit``/
# ``publish_inventory_event``), бо ҳамон қарордоди аргументҳо. Ин ҷо ҳеҷ
# ``publish_domain_event``-и мустақим нест — вагарна тест танҳо худи ҳастаро
# месанҷид ва васлшавии домен нонамоён мемонд.


def _emit_construction(company) -> None:
    construction_notifications._emit(
        SimpleNamespace(company=company, company_id=company.id, pk=uuid.uuid4(), row_version=1),
        construction_events.TASK_COMPLETED,
        payload_builder=lambda instance: {"task_id": instance.pk, "status": "completed"},
        notifier=_noop,
        actor=None,
    )


def _emit_procurement(company) -> None:
    procurement_notifications._emit(
        SimpleNamespace(company=company, company_id=company.id, pk=uuid.uuid4(), row_version=1),
        procurement_events.PO_APPROVED,
        payload_builder=lambda instance: {"order_id": instance.pk, "status": "approved"},
        subject="PO-1",
        recipient_ids=(),
        marker="approved",
        actor=None,
    )


def _emit_warehouse(company) -> None:
    warehouse_notifications._emit(
        SimpleNamespace(company=company, company_id=company.id, pk=uuid.uuid4(), row_version=1),
        warehouse_events.GOODS_RECEIPT_POSTED,
        payload_builder=lambda instance: {"receipt_id": instance.pk, "status": "posted"},
        subject="GR-1",
        recipient_ids=(),
        marker="posted",
        actor=None,
    )


def _emit_equipment(company) -> None:
    equipment_notifications._emit(
        SimpleNamespace(company=company, company_id=company.id, pk=uuid.uuid4(), row_version=1),
        equipment_events.DOWNTIME_STARTED,
        payload_builder=lambda instance: {"downtime_id": instance.pk, "status": "open"},
        subject="EQ-1",
        recipient_ids=(),
        marker="open",
        actor=None,
    )


def _emit_finance(company) -> None:
    finance_notifications._emit_now(
        SimpleNamespace(company=company, company_id=company.id, pk=uuid.uuid4(), row_version=1),
        finance_events.INVOICE_APPROVED,
        payload_builder=lambda instance: {
            "invoice_id": instance.pk,
            "status": "approved",
            "total_amount": Decimal("100.50"),
        },
        subject="INV-1",
        recipient_ids=(),
        marker="approved",
        actor=None,
    )


def _emit_workforce(company) -> None:
    workforce_notifications._emit_now(
        SimpleNamespace(company=company, company_id=company.id, pk=uuid.uuid4(), row_version=1),
        workforce_events.TIMESHEET_SUBMITTED,
        payload_builder=lambda instance: {
            "timesheet_id": instance.pk,
            "status": "submitted",
            "worker_number": "W-001",
        },
        subject="W-001",
        recipient_ids=(),
        marker="submitted",
        actor=None,
    )


def _emit_portal(company) -> None:
    portal_notifications.broadcast_after_commit(
        company.id,
        portal_events.PAYMENT_CONFIRMED,
        {"payment_id": str(uuid.uuid4()), "status": "confirmed"},
    )


def _emit_executive(company) -> None:
    executive_notifications.publish_webhook(
        company.id,
        executive_events.RISK_CREATED,
        {"risk_id": str(uuid.uuid4()), "status": "open", "level": "high"},
    )


def _emit_properties(company) -> None:
    hooks.publish_inventory_event(
        company.id,
        properties_events.UNIT_STATUS_CHANGED,
        {"unit_id": str(uuid.uuid4()), "from_status": "available", "to_status": "reserved"},
    )


def _emit_crm(company) -> None:
    hooks.publish_inventory_event(
        company.id,
        crm_events.NOTE_CREATED,
        {"note_id": str(uuid.uuid4()), "lead_id": str(uuid.uuid4())},
    )


def _emit_reservations(company) -> None:
    hooks.publish_inventory_event(
        company.id,
        reservations_events.RESERVATION_CREATED,
        {"reservation_id": str(uuid.uuid4()), "status": "active"},
    )


def _emit_documents(company) -> None:
    """Домени ``documents`` (Phase 13) — ҳамон роҳи ``crm``/``reservations``.

    Дар ин апп ``notifications.py`` нест: нуқтаи васли воқеӣ
    ``services_delegation._announce`` мебошад ва он маҳз
    ``publish_domain_event_after_commit``-ро даъват мекунад. Ин ҷо ҳамон роҳ
    бе базаи делегатсия такрор мешавад — тест сарҳади ТРАНСПОРТро месанҷад,
    на сервиси делегатсияро (он тести худро дорад).
    """
    hooks.publish_domain_event_after_commit(
        company,
        documents_events.DELEGATION_CREATED,
        {"delegation_id": str(uuid.uuid4()), "scope": "all"},
    )


#: ``(домен, коди рӯйдод, даъваткунандаи нуқтаи васл)``.
WIRING_POINTS: tuple[tuple[str, str, object], ...] = (
    ("construction", construction_events.TASK_COMPLETED, _emit_construction),
    ("procurement", procurement_events.PO_APPROVED, _emit_procurement),
    ("warehouse", warehouse_events.GOODS_RECEIPT_POSTED, _emit_warehouse),
    ("equipment", equipment_events.DOWNTIME_STARTED, _emit_equipment),
    ("finance", finance_events.INVOICE_APPROVED, _emit_finance),
    ("workforce", workforce_events.TIMESHEET_SUBMITTED, _emit_workforce),
    ("portal", portal_events.PAYMENT_CONFIRMED, _emit_portal),
    ("executive", executive_events.RISK_CREATED, _emit_executive),
    ("properties", properties_events.UNIT_STATUS_CHANGED, _emit_properties),
    ("crm", crm_events.NOTE_CREATED, _emit_crm),
    ("reservations", reservations_events.RESERVATION_CREATED, _emit_reservations),
    ("documents", documents_events.DELEGATION_CREATED, _emit_documents),
)


# =============================================================================
# 1. Амали ВОҚЕИИ домен -> таҳвил
# =============================================================================
@pytest.mark.django_db
def test_real_domain_action_creates_delivery(
    make_company, make_subscription, django_capture_on_commit_callbacks
):
    """Гузариши ВОҚЕИИ вазифа (``transition_task``) таҳвил месозад.

    Ин ягона тестест, ки тамоми занҷири воқеиро мегузарад: сервиси домен ->
    ``transaction.on_commit`` -> ``notifications._emit`` -> ``hooks`` ->
    ``enqueue_event`` -> сатри ``WebhookDelivery``. Тестҳои поёнӣ ҳамон
    нуқтаҳои васлро алоҳида месанҷанд.
    """
    company, owner, _ = make_company(name="Acme LLC", slug="acme-wiring")
    project = Project.objects.create(company=company, name="P1", code="P1")
    task = ConstructionTask.objects.create(
        company=company,
        project=project,
        title="Бетонрезии таҳкурсӣ",
        responsible_user=owner,
        status=ConstructionTask.Status.IN_PROGRESS,
    )
    make_subscription(company, construction_events.TASK_COMPLETED)

    with django_capture_on_commit_callbacks(execute=True):
        services_task.transition_task(
            task=task,
            to_status=ConstructionTask.Status.COMPLETED,
            expected_version=task.row_version,
            actor=owner,
        )

    rows = _deliveries(company, construction_events.TASK_COMPLETED)
    assert len(rows) == 1
    assert rows[0].payload["task_id"] == str(task.pk)


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("domain", "code", "emit"), WIRING_POINTS, ids=[point[0] for point in WIRING_POINTS]
)
def test_each_domain_wiring_point_creates_delivery(
    domain, code, emit, make_company, make_subscription, django_capture_on_commit_callbacks
):
    """Ҳар домен нуқтаи васли КОРКУНАНДА дорад."""
    company, _owner, _ = make_company(name=f"{domain} LLC", slug=f"{domain}-ok")
    make_subscription(company, code)

    with django_capture_on_commit_callbacks(execute=True):
        emit(company)

    rows = _deliveries(company, code)
    assert len(rows) == 1, f"{domain}: рӯйдоди {code} ба webhook нарасид"
    assert rows[0].endpoint.company_id == company.id


# =============================================================================
# 2–3. Дарвозаҳои обуна ва ҳолати endpoint
# =============================================================================
@pytest.mark.django_db
def test_endpoint_not_subscribed_receives_nothing(
    make_company, make_subscription, django_capture_on_commit_callbacks
):
    """Обуна ба коди ДИГАР -> ҳеҷ таҳвил."""
    company, _owner, _ = make_company(name="Acme LLC", slug="acme-nosub")
    make_subscription(company, finance_events.INVOICE_REJECTED)

    with django_capture_on_commit_callbacks(execute=True):
        _emit_finance(company)

    assert _deliveries(company) == []


@pytest.mark.django_db
@pytest.mark.parametrize(
    "status", [WebhookEndpointStatus.PAUSED, WebhookEndpointStatus.DISABLED_BY_FAILURES]
)
def test_inactive_endpoint_receives_nothing(
    status, make_company, make_subscription, django_capture_on_commit_callbacks
):
    """``paused`` ва ``disabled_by_failures`` ҳарду хомӯшанд.

    Ду ҳолат қасдан ҶУДО санҷида мешаванд: якум қарори ОДАМ, дуюм қарори
    СИСТЕМА, ва хатои филтр метавонист танҳо якеро аз назар дур кунад.
    """
    company, _owner, _ = make_company(name="Acme LLC", slug=f"acme-{status}")
    make_subscription(company, finance_events.INVOICE_APPROVED, status=status)

    with django_capture_on_commit_callbacks(execute=True):
        _emit_finance(company)

    assert _deliveries(company) == []


# =============================================================================
# 4. Изолятсияи tenant
# =============================================================================
@pytest.mark.django_db
def test_other_company_endpoint_never_receives(
    make_company, make_subscription, django_capture_on_commit_callbacks
):
    """Endpoint-и ширкати БЕГОНА рӯйдоди моро намегирад.

    Маҳз ин сарҳад дар webhook аз ҳама гаронтар аст: ихроҷ ба сервери ШАРИК
    меравад ва бозгашт надорад.
    """
    company, _owner, _ = make_company(name="Acme LLC", slug="acme-tenant")
    other, _other_owner, _ = make_company(name="Beta LLC", slug="beta-tenant")
    make_subscription(other, finance_events.INVOICE_APPROVED, name="Бегона")

    with django_capture_on_commit_callbacks(execute=True):
        _emit_finance(company)

    assert _deliveries(other) == []
    assert WebhookDelivery.all_objects.count() == 0


# =============================================================================
# 5. Rollback
# =============================================================================
@pytest.mark.django_db(transaction=True)
def test_rollback_creates_no_delivery(make_company, make_subscription):
    """Транзаксияи бекоршуда ҳеҷ таҳвил намемонад.

    ``transaction=True`` ин ҷо ҲАТМист: танҳо дар базаи ВОҚЕАН транзаксионӣ
    ``on_commit``/rollback рафтори худро нишон медиҳанд. Бо ``django_db``-и
    оддӣ тест ҳамеша сабз мешуд ва ҳеҷ чиз намесанҷид.
    """
    company, _owner, _ = make_company(name="Acme LLC", slug="acme-rollback")
    make_subscription(company, properties_events.UNIT_STATUS_CHANGED)

    class _Rollback(Exception):
        pass

    with pytest.raises(_Rollback), transaction.atomic():
        _emit_properties(company)
        raise _Rollback

    assert _deliveries(company) == []


# =============================================================================
# 6. Нокомии webhook доменро намешиканад
# =============================================================================
@pytest.mark.django_db
def test_webhook_failure_does_not_break_domain_action(
    make_company, make_user, make_subscription, django_capture_on_commit_callbacks, monkeypatch
):
    """``enqueue_event`` мепартояд -> амали домен ва огоҳинома ба ҳар ҳол."""
    company, owner, _ = make_company(name="Acme LLC", slug="acme-failsafe")
    # Масъул НАБОЯД худи иҷрокунанда бошад: ``_clean_ids`` иҷрокунандаро аз
    # рӯйхати гирандагон мебарорад ва огоҳинома умуман сохта намешуд — яъне
    # тест «нокомии webhook огоҳиномаро накушт»-ро исбот карда наметавонист.
    worker = make_user("worker@example.com")
    Membership.objects.create(company=company, user=worker, status=Membership.Status.ACTIVE)
    project = Project.objects.create(company=company, name="P2", code="P2")
    task = ConstructionTask.objects.create(
        company=company,
        project=project,
        title="Девори борбардор",
        responsible_user=worker,
        status=ConstructionTask.Status.IN_PROGRESS,
    )
    make_subscription(company, construction_events.TASK_COMPLETED)

    def _boom(*args, **kwargs):
        raise RuntimeError("муҳаррики webhook дастнорас")

    monkeypatch.setattr(services, "enqueue_event", _boom)

    with django_capture_on_commit_callbacks(execute=True):
        services_task.transition_task(
            task=task,
            to_status=ConstructionTask.Status.COMPLETED,
            expected_version=task.row_version,
            actor=owner,
        )

    task.refresh_from_db()
    assert task.status == ConstructionTask.Status.COMPLETED
    assert _deliveries(company) == []
    # Огоҳиномаи ДОХИЛӢ бояд расида бошад — вагарна нокомии канали берунӣ
    # канали дохилиро ҳам мекушт.
    assert Notification.all_objects.filter(
        company=company, type=construction_events.TASK_COMPLETED
    ).exists()


# =============================================================================
# 7. PII — payload-и берунӣ
# =============================================================================
#: Майдонҳое, ки ҲЕҶ ГОҲ ба сервери бегона намераванд. Рӯйхат ДАСТӢ навишта
#: шудааст, на аз ``EXTERNAL_DENY_KEYS`` гирифта: вагарна нест кардани як банд
#: аз худи рӯйхат ҳам кодро ва ҳам тестро якбора «дуруст» мекард.
FORBIDDEN_EXTERNAL_FIELDS: tuple[str, ...] = (
    "salary",
    "base_salary",
    "hourly_rate",
    "net_pay",
    "unit_cost",
    "purchase_price",
    "margin",
    "markup",
    "passport_number",
    "certificate_number",
    "tax_id",
    "birth_date",
    "date_of_birth",
    "address",
    "home_address",
    "phone",
    "email",
    "bank_account",
    # Ном ва насаби корманд: канали ДОХИЛӢ онро мехоҳад, канали БЕРУНӢ не.
    "display_name",
)


@pytest.mark.django_db
def test_external_payload_has_no_pii(
    make_company, make_subscription, django_capture_on_commit_callbacks
):
    """Payload-и webhook маош, нархи харид, ҳуҷҷат, сана ва суроға надорад."""
    company, _owner, _ = make_company(name="Acme LLC", slug="acme-pii")
    make_subscription(company, workforce_events.TIMESHEET_SUBMITTED)

    dirty = {
        "timesheet_id": str(uuid.uuid4()),
        "status": "submitted",
        "worker_number": "W-001",
        # PII, ки коди хатонавишт метавонист илова кунад
        "display_name": "Одинаев Ашрафҷон",
        "salary": "5000.00",
        "base_salary": "4800.00",
        "hourly_rate": "25.00",
        "net_pay": "4200.00",
        "unit_cost": "12.30",
        "purchase_price": "11.00",
        "margin": "1.30",
        "markup": "10",
        "passport_number": "A1234567",
        "certificate_number": "C-99",
        "tax_id": "123456789",
        "birth_date": "1990-01-01",
        "date_of_birth": "1990-01-01",
        "address": "Душанбе, кӯчаи Рӯдакӣ 1",
        "home_address": "Душанбе, кӯчаи Рӯдакӣ 1",
        "phone": "+992900000000",
        "email": "worker@example.com",
        "bank_account": "TJ00 0000 0000",
    }

    with django_capture_on_commit_callbacks(execute=True):
        workforce_notifications._emit_now(
            SimpleNamespace(company=company, company_id=company.id, pk=uuid.uuid4(), row_version=1),
            workforce_events.TIMESHEET_SUBMITTED,
            payload_builder=lambda _instance: dict(dirty),
            subject="W-001",
            recipient_ids=(),
            marker="submitted",
            actor=None,
        )

    rows = _deliveries(company, workforce_events.TIMESHEET_SUBMITTED)
    assert len(rows) == 1
    payload = rows[0].payload
    for field in FORBIDDEN_EXTERNAL_FIELDS:
        assert field not in payload, f"майдони «{field}» ба сервери бегона рафт"
    # Худи рӯйдод бояд маънои худро нигоҳ дорад — вагарна филтр ба «ҳама чизро
    # парто» табдил меёфт ва тест бе он ҳам сабз мемонд.
    assert payload["worker_number"] == "W-001"
    assert payload["status"] == "submitted"


@pytest.mark.django_db
def test_external_deny_list_covers_nested_payload():
    """Калиди манъшуда дар луғати ДОХИЛӢ низ бароварда мешавад."""
    cleaned = hooks.scrub_for_external(
        workforce_events.TIMESHEET_SUBMITTED,
        {"worker_number": "W-1", "team_id": {"display_name": "Ном", "count": 2}},
    )
    assert cleaned["worker_number"] == "W-1"
    assert "display_name" not in cleaned["team_id"]
    assert cleaned["team_id"]["count"] == 2


@pytest.mark.django_db
def test_workforce_internal_channel_still_gets_display_name():
    """Филтри БЕРУНӢ канали дохилиро тағйир НАМЕДИҲАД.

    Бе ин тест касе метавонист ``display_name``-ро аз ``ALLOWED_PAYLOAD_KEYS``
    мебаровард ва огоҳиномаи дохилӣ «Varaqai корманди ???» мешуд.
    """
    internal = workforce_events.scrub_payload({"worker_number": "W-1", "display_name": "Ном"})
    assert internal["display_name"] == "Ном"


# =============================================================================
# 8. Идемпотентӣ
# =============================================================================
@pytest.mark.django_db
def test_repeated_event_creates_single_delivery(
    make_company, make_subscription, django_capture_on_commit_callbacks
):
    """Ду даъвати ЯКХЕЛА -> як сатр (``uq_webhook_delivery_endpoint_event``).

    ``event_id`` аз ``uuid5(ширкат, код, pk, marker, row_version)`` сохта
    мешавад, бинобар ин такрори ҳамон гузариш (retry-и Celery, дубора
    коркарди ҳамон паём) сатри дуюм намедиҳад — вале гузариши НАВБАТӢ
    (``row_version`` дигар) медиҳад.
    """
    company, _owner, _ = make_company(name="Acme LLC", slug="acme-dupe")
    make_subscription(company, finance_events.INVOICE_APPROVED)
    instance = SimpleNamespace(
        company=company, company_id=company.id, pk=uuid.uuid4(), row_version=7
    )

    def _emit_twice() -> None:
        for _ in range(2):
            finance_notifications._emit_now(
                instance,
                finance_events.INVOICE_APPROVED,
                payload_builder=lambda i: {"invoice_id": i.pk, "status": "approved"},
                subject="INV-1",
                recipient_ids=(),
                marker="approved",
                actor=None,
            )

    with django_capture_on_commit_callbacks(execute=True):
        _emit_twice()

    assert len(_deliveries(company, finance_events.INVOICE_APPROVED)) == 1

    # Гузариши ВОҚЕАН нав (``row_version`` афзуд) бояд бигзарад.
    instance.row_version = 8
    with django_capture_on_commit_callbacks(execute=True):
        _emit_twice()

    assert len(_deliveries(company, finance_events.INVOICE_APPROVED)) == 2


@pytest.mark.django_db
def test_stable_event_id_is_deterministic(make_company):
    """``stable_event_id`` вобаста ба тартиби калидҳои луғат нест."""
    company, _owner, _ = make_company(name="Acme LLC", slug="acme-uuid")
    left = hooks.stable_event_id(company, "unit.created", [{"a": 1, "b": 2}])
    right = hooks.stable_event_id(company, "unit.created", [{"b": 2, "a": 1}])
    assert left == right
    assert left != hooks.stable_event_id(company, "unit.archived", [{"a": 1, "b": 2}])


# =============================================================================
# 9. Коди берун аз каталог
# =============================================================================
@pytest.mark.django_db
def test_unknown_event_logs_warning_and_is_not_lost(make_company, make_subscription, webhook_log):
    """Коди ношинос ХОМӮШОНА гум намешавад — ``log.warning`` мемонад."""
    company, _owner, _ = make_company(name="Acme LLC", slug="acme-unknown")
    make_subscription(company, finance_events.INVOICE_APPROVED)

    sent = hooks.publish_domain_event(company, "finance.invoice.teleported", {"x": 1})

    assert sent == 0
    assert _deliveries(company) == []
    assert "webhook_event_not_in_catalog" in webhook_log.messages


@pytest.mark.django_db
def test_unknown_event_payload_is_dropped_entirely():
    """Бе домен рӯйхати сафед нест — payload комилан партофта мешавад."""
    assert hooks.scrub_for_external("nobody.knows.this", {"secret": "x"}) == {}


# =============================================================================
# 10. Пӯшиши каталог — ҳеҷ коди «хомӯшона васлнашуда»
# =============================================================================
def _event_constants() -> dict[str, tuple[str, str]]:
    """``код -> (апп, номи доимӣ)`` аз худи ``apps/<app>/events.py``."""
    import importlib

    mapping: dict[str, tuple[str, str]] = {}
    domains = {definition.domain for definition in EVENT_CATALOG.values()}
    for domain in sorted(domains):
        module = importlib.import_module(f"apps.{domain}.events")
        for name in dir(module):
            if not name.isupper():
                continue
            value = getattr(module, name)
            if isinstance(value, str) and value in EVENT_CATALOG:
                mapping.setdefault(value, (domain, name))
    return mapping


def _is_referenced_outside_event_layer(domain: str, constant: str) -> bool:
    """Оё доимии рӯйдод аз КОДИ ВОҚЕИИ домен даъват мешавад.

    ``events.py`` ва ``notifications.py`` истисно мешаванд: якум ТАЪРИФи ном
    аст, дуюм — нуқтаи васл. Агар код танҳо дар онҳо пайдо шавад, маънояш он
    аст, ки ҳеҷ сервис ё вазифаи даврӣ онро эълон намекунад.
    """
    pattern = re.compile(rf"\b{re.escape(constant)}\b")
    for path in (BACKEND_ROOT / "apps" / domain).rglob("*.py"):
        if path.name in ("events.py", "notifications.py") or "migrations" in path.parts:
            continue
        if pattern.search(path.read_text(encoding="utf-8")):
            return True
    return False


def test_not_yet_wired_entries_are_real_and_explained():
    """Ҳар банди ``NOT_YET_WIRED`` коди ҲАҚИҚӢ бо САБАБи хондашаванда аст."""
    unknown = sorted(set(NOT_YET_WIRED) - set(EVENT_CATALOG))
    assert unknown == [], f"дар NOT_YET_WIRED коди берун аз каталог: {unknown}"
    for code, reason in NOT_YET_WIRED.items():
        assert len(reason.strip()) >= 40, f"сабаби «{code}» хеле кӯтоҳ аст"


def test_every_catalog_code_is_wired_or_declared():
    """ҲАР 136 код ё аз коди воқеӣ фиристода мешавад, ё дар ``NOT_YET_WIRED``.

    Ин тест маҳз он камбудиеро мебандад, ки §W2-A барои он вуҷуд дорад:
    рӯйдоди нав метавонист ба каталог ва ба UI-и обуна афтад, вале аз ҳеҷ ҷо
    фиристода нашавад — ва мизоҷ соатҳо интизори паёме мешуд, ки ҳеҷ гоҳ
    намеояд. Санҷиш СТАТИКӢ аст (сканкунии манбаъ), на рӯйхати дастӣ: рӯйхати
    дастӣ ҳатман аз воқеият дур мешуд.
    """
    constants = _event_constants()
    assert sorted(constants) == sorted(EVENT_CATALOG), "каталог ва доимиҳо аз ҳам фарқ мекунанд"

    silently_unwired: list[str] = []
    wrongly_declared: list[str] = []
    for code, (domain, constant) in constants.items():
        referenced = _is_referenced_outside_event_layer(domain, constant)
        if referenced and code in NOT_YET_WIRED:
            wrongly_declared.append(code)
        if not referenced and code not in NOT_YET_WIRED:
            silently_unwired.append(code)

    assert silently_unwired == [], (
        "Ин кодҳо аз ҳеҷ ҷои воқеии код фиристода намешаванд ва дар "
        f"NOT_YET_WIRED низ нестанд: {sorted(silently_unwired)}"
    )
    assert wrongly_declared == [], (
        "Ин кодҳо аллакай васл шудаанд — онҳоро аз NOT_YET_WIRED бароред: "
        f"{sorted(wrongly_declared)}"
    )


def test_catalog_size_and_domains_are_unchanged():
    """144 код, 13 домен — тағйири беэътибор бояд дар diff намоён шавад.

    Phase 13 се коди ``approval.*`` ва домени ``documents``-ро илова кард
    (136→139, 11→12). Phase 14 чор коди ``message.*``/``automation.*`` ва
    домени ``notifications``-ро илова кард (139→143, 12→13).

    Phase 19 як коди ``reservation.converted``-ро илова кард (143→144), домен
    бетағйир (``reservations`` аллакай буд). Рӯйдод ҚАСДАН аст: гузариши
    «банд → шартнома» (`apps/crm/services_reservation.convert_to_contract`)
    объектро ``booked`` мегузорад ва ӯҳдадориро ба шартнома медиҳад. Бе коди
    ҶУДО шоҳмоти инвентар онро аз ``reservation.released`` фарқ карда
    наметавонист ва квартираи ФУРӮХТАШУДА «озод шуд» намоиш дода мешуд.
    Ҳамин тест маҳз ҳамон корро кард, ки барояш навишта шудааст: илова дар
    diff намоён шуд ва рақам ОШКОРО тасдиқ мешавад.
    """
    assert len(EVENT_CATALOG) == 144
    assert len({definition.domain for definition in EVENT_CATALOG.values()}) == 13
    # Иловаи Phase 19 бо НОМ баста мешавад: рақами танҳо метавонад бо як
    # ҳазфи тасодуфӣ + як иловаи тасодуфӣ ҳам «дуруст» бимонад.
    assert "reservation.converted" in EVENT_CATALOG
    assert EVENT_CATALOG["reservation.converted"].domain == "reservations"


def test_every_domain_has_a_wiring_point():
    """Барои ҳар домени ВАСЛШУДА дар ин файл нуқтаи васл санҷида мешавад.

    *** ЧАРО ШАРТ АЗ «ҲАР ДОМЕНИ КАТАЛОГ» БА «ҲАР ДОМЕНИ ВАСЛШУДА» ГУЗАШТ ***

    Phase 14 домени ``notifications``-ро илова кард, ки ҲАМАИ чор коди он дар
    ``NOT_YET_WIRED`` мебошанд: реестрҳои муштарак (каталог, филтри PII-и
    канали берунӣ, throttle, кодҳои хато) ҚАСДАН пеш аз сервисҳо сохта шуданд,
    то онҳо дар ЯК ҷо ва бо ЯК қарор пайдо шаванд. Талаби нуқтаи васл барои
    чунин домен маънои сохтани emit-и СУНЪӢ дошт — функсияе, ки ба ҷои
    сервиси воқеӣ мустақим ``publish_domain_event`` -ро даъват мекунад. Он
    тестро «сабз» мекард ва ҳеҷ чизи ҳақиқиро намесанҷид — маҳз ҳамон
    ҳолати бардурӯғе, ки ``NOT_YET_WIRED`` барои пешгирии он вуҷуд дорад.

    Шарти нав САХТТАР аст, на мулоимтар: ҳамин ки ЯК коди домен васл шавад,
    он аз ``NOT_YET_WIRED`` мебарояд ва ин тест фавран нуқтаи васлро талаб
    мекунад.
    """
    covered = {domain for domain, _code, _emit in WIRING_POINTS}
    expected = {
        definition.domain for code, definition in EVENT_CATALOG.items() if code not in NOT_YET_WIRED
    }
    assert covered == expected
