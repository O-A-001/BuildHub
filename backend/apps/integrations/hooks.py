"""ЯГОНА нуқтаи вуруди рӯйдоди домен ба муҳаррики webhook (Phase 12, §W1-B/W2-A).

*** ЧАРО ФАЙЛИ ҶУДО ВА НА ДАСТ РАСОНИДАН БА МУҲАРРИК ***

Дар 9 апп функсияҳои ``notify_after_commit``/``_emit_now``/``_emit`` ҳастанд ва
маҳз онҳо ҷои табиии даъвати webhook мебошанд. Ин ҷо як сарҳади УСТУВОР эълон
мешавад: қабати домен ``publish_domain_event`` -ро даъват мекунад ва дигар ҳеҷ
чиз дар бораи webhook намедонад. Муҳаррик метавонад иваз шавад (навбати дигар,
брокери дигар) бе ламс кардани ягон апп-и домен.

╔══════════════════════════════════════════════════════════════════════════╗
║  ҲОЛАТ (W2-A): ВАСЛКУНӢ АНҶОМ ЁФТ                                        ║
║                                                                          ║
║  Рӯйдоди ВОҚЕИИ домен акнун ба муҳаррик мерасад. Нуқтаҳои васл:          ║
║    * ``apps/<domain>/notifications.py`` — ``_emit``/``_emit_now``/       ║
║      ``broadcast_after_commit`` (construction, procurement, warehouse,   ║
║      equipment, finance, workforce, portal, executive);                  ║
║    * ``apps/{properties,crm,reservations}`` — ``publish_inventory_event``║
║      аз ҳамон ҷое, ки ``broadcast_*`` даъват мешавад (худи ``events.py`` ║
║      ДАСТ НАХӮРД — ниг. шарҳи ``publish_inventory_event``);              ║
║    * ``apps/construction/tasks_maintenance.py::send_notifications`` —    ║
║      ҳастаи МУШТАРАКИ ҳамаи вазифаҳои даврӣ (6 апп).                     ║
║                                                                          ║
║  Рӯйхати кодҳои ҲАНӮЗ васлнашуда бо САБАБ дар                            ║
║  ``tests/test_integrations_event_wiring.py::NOT_YET_WIRED`` аст ва тести ║
║  пӯшиш нагузоштааст, ки коде хомӯшона аз ҳисоб барояд.                   ║
╚══════════════════════════════════════════════════════════════════════════╝

*** СЕ ҚОИДАИ ҚАТЪӢ ***

1. **ПАС АЗ COMMIT.** Рӯйдод ФАКТи анҷомёфтаро эълон мекунад. Агар таҳвил пеш
   аз commit сохта шавад, мизоҷи берунӣ ҳодисаеро мебинад, ки баъд rollback
   шуд — ва он ҳеҷ гоҳ барнамегардад. Даъваткунандае, ки аллакай дар
   ``on_commit`` аст, ``publish_domain_event`` -ро мустақим мегирад; ҳар
   даъваткунандаи ДОХИЛИ транзаксия — ``publish_domain_event_after_commit``.
2. **НОКОМИИ WEBHOOK ДОМЕНРО НАМЕШИКАНАД.** Ҳамаи истисноҳо ин ҷо фурӯ бурда
   мешаванд; огоҳиномаи дохилӣ ва пахши WebSocket ба ҳар ҳол кор мекунанд.
3. **PAYLOAD АЗ ДУ ФИЛТР МЕГУЗАРАД.** Аввал ``scrub_payload``-и ҲАМОН домен
   (рӯйхати сафеди аллакай санҷидашуда), сипас ``EXTERNAL_DENY_KEYS`` — ниг.
   поён.

*** ЧАРО ФИЛТРИ ДУЮМ (``EXTERNAL_DENY_KEYS``) ЛОЗИМ АСТ ***

``scrub_payload``-и домен барои канали ДОХИЛӢ навишта шудааст: гурӯҳи
``company.<id>`` ва сатри ``Notification`` дар дохили ҳамон ширкат мемонанд.
Payload-и webhook бошад ба сервери БЕГОНА меравад. Аз ин рӯ калиде ҳаст, ки
дар канали дохилӣ дуруст аст, вале дар канали берунӣ не — намунаи равшан
``display_name``-и корманд (ном ва насаби шахси воқеӣ; ҳамкор онро мебинад,
сервери шарик набояд бинад).

Филтр дар ЯК ҷои марказӣ аст, на дар 11 домен: рӯйхати парокандашуда ҳатман
аз ҳам дур мешуд ва як домен калиди наверо бе манъ мегузошт. Инчунин ин ҷо
калидҳои маош, нархи харид/маржа, ҳуҷҷати шахсӣ, санаи таваллуд ва суроға
ҳамчун МУДОФИАИ ЧУҚУР манъ мешаванд — ҳатто агар домен онҳоро ба рӯйхати
сафеди худ илова кунад, ба канали берунӣ намераванд.
"""

from __future__ import annotations

import json
import logging
import uuid
from collections.abc import Mapping, Sequence
from typing import Any, Final

from django.db import transaction

log = logging.getLogger("buildhub.integrations.webhook")

__all__ = [
    "EXTERNAL_DENY_KEYS",
    "EXTERNAL_DENY_KEYS_BY_DOMAIN",
    "domain_of_event",
    "publish_domain_event",
    "publish_domain_event_after_commit",
    "publish_inventory_event",
    "scrub_for_external",
    "stable_event_id",
]


# =============================================================================
# Филтри канали БЕРУНӢ
# =============================================================================
#: Калидҳое, ки ҳеҷ гоҳ ба сервери бегона намераванд — новобаста аз он ки
#: рӯйхати сафеди домен чӣ мегӯяд. Рӯйхат бо КАТЕГОРИЯ гурӯҳбандӣ шудааст, то
#: илова кардани калиди нав саволи «ин ба кадом гурӯҳ дохил аст?»-ро талаб
#: кунад, на танҳо як сатри нав.
#:
#: Аксари ин калидҳо ҲОЗИР дар ҳеҷ ``ALLOWED_PAYLOAD_KEYS`` нестанд — ва маҳз
#: барои ҳамин ин ҷоянд: рӯзе домен майдони наверо ба рӯйхати сафеди худ
#: илова мекунад ва ҳеҷ кас дар бораи канали берунӣ фикр намекунад.
EXTERNAL_DENY_KEYS: Final[frozenset[str]] = frozenset(
    {
        # --- Маош ва пардохти корманд ---------------------------------------
        "salary",
        "base_salary",
        "monthly_salary",
        "wage",
        "wages",
        "hourly_rate",
        "daily_rate",
        "pay_rate",
        "gross_pay",
        "net_pay",
        "payroll",
        "payroll_amount",
        "bonus",
        "bonus_amount",
        "penalty_amount",
        # --- Нархи харид, маржа, тахфиф -------------------------------------
        "unit_cost",
        "unit_price",
        "cost_price",
        "purchase_price",
        "buy_price",
        "vendor_price",
        "supplier_price",
        "margin",
        "margin_percent",
        "markup",
        "markup_percent",
        "profit",
        "profit_amount",
        "discount_amount",
        "discount_percent",
        # --- Ҳуҷҷати шахсӣ ---------------------------------------------------
        "passport",
        "passport_number",
        "id_number",
        "identity_number",
        "national_id",
        "tax_id",
        "inn",
        "snils",
        "certificate_number",
        "document_serial",
        "license_number",
        "driver_license",
        # --- Санаи таваллуд --------------------------------------------------
        "birth_date",
        "birthdate",
        "date_of_birth",
        "dob",
        # --- Суроға, тамос, реквизит -----------------------------------------
        "address",
        "home_address",
        "residential_address",
        "registration_address",
        "phone",
        "phone_number",
        "mobile",
        "personal_phone",
        "email",
        "personal_email",
        "bank_account",
        "iban",
        "card_number",
        # --- Мазмуни ПАЁМ ва суроғаи гиранда (Phase 14) ----------------------
        # 【ЧАРО ИН ГУРӮҲ АЗ ҲАМАИ БОЛОӢ ХАТАРНОКТАР АСТ】
        # Ҳамаи калидҳои боло майдонҳои ҶУДОГОНАи маълумотанд: маош, нарх,
        # рақами ҳуҷҷат. Мазмуни паём бошад метавонад ҲАР ЯКИ онҳоро дар матни
        # озод дар бар гирад — «Ҳисобномаи №12 барои Раҳимов А., 48 000 сомонӣ,
        # телефон +992...». Як калиди ``message_body`` тамоми рӯйхати болоро
        # бекор мекард ва ҳеҷ филтри дигар инро намедид.
        #
        # Маҳз барои ҳамин филтр ин ҷост, на танҳо дар рӯйхати сафеди
        # ``apps/notifications/events.py``: рӯйхати сафед метавонад рӯзе барои
        # UI-и «паёми охирин» васеъ шавад ва он гоҳ мазмун БЕ ягон огоҳӣ ба
        # сервери шарик мерафт. Ду филтри мустақил маҳз барои ҳамин ҳастанд.
        #
        # ``to``/``cc`` шакли ``email``-и аллакай манъшуда мебошанд, вале бо
        # номи ДИГАР — ҳамон доми ``phone``/``personal_phone``.
        "recipient_email",
        "recipient_phone",
        "message_body",
        "subject",
        "to",
        "cc",
    }
)

#: Калидҳое, ки барои канали ДОХИЛӢ дурустанд, вале барои БЕРУНӢ не.
#:
#: ``workforce.display_name`` — ном ва насаби корманд. ``worker_ref`` онро ба
#: ҲАР payload-и workforce мегузорад ва барои ҳамкор ин дуруст аст (бе ном
#: огоҳинома маъно надорад). Сервери шарик бошад танҳо ``worker_number``-ро
#: мегирад — ҳувияти техникӣ, ки ба шахси воқеӣ ишора намекунад.
EXTERNAL_DENY_KEYS_BY_DOMAIN: Final[Mapping[str, frozenset[str]]] = {
    "workforce": frozenset({"display_name"}),
}

#: Фазои номҳо барои ``uuid5`` — то ``event_id`` байни иҷроҳо ва байни
#: процессҳо ЯКХЕЛА бошад (``uuid4`` ҳар бор нав мебуд ва
#: ``uq_webhook_delivery_endpoint_event`` ҳеҷ гоҳ кор намекард).
_EVENT_NAMESPACE: Final = uuid.UUID("6f1a7c1e-3f5f-4f0e-9a3f-2c6d5b0f7a11")


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def domain_of_event(event_code: str) -> str:
    """Домени як код аз каталог; коди ношинос → сатри холӣ.

    ``import`` дарунӣ аст: ``event_catalog`` ҳамаи ``apps/*/events.py`` -ро
    мекашад ва import-и сатҳи модул занҷири нави вобастагӣ месохт — маҳз он
    чизе, ки ин файл барои пешгирии он вуҷуд дорад.
    """
    from .event_catalog import EVENT_CATALOG

    definition = EVENT_CATALOG.get(event_code)
    return definition.domain if definition is not None else ""


def _domain_scrubber(domain: str):
    """``scrub_payload``-и як домен ё ``None``.

    Ҳеҷ рӯйхати нав сохта НАМЕШАВАД: филтри домен аллакай навишта, шарҳ дода
    ва бо тест пӯшонида шудааст. Ин ҷо танҳо ҳамон функсия ёфта мешавад.
    """
    import importlib

    try:
        module = importlib.import_module(f"apps.{domain}.events")
    except ImportError:  # pragma: no cover — домени каталог ҳамеша апп дорад
        return None
    return getattr(module, "scrub_payload", None)


def _strip_external(value: Any, denied: frozenset[str]) -> Any:
    """Калидҳои манъшударо РЕКУРСИВӢ мебарорад.

    Рекурсия ҳатмист: ``scrub_payload`` ба луғати дохилӣ низ роҳ медиҳад ва
    ``{"worker": {"display_name": ...}}`` бе ин филтрро давр мезад.
    """
    if isinstance(value, Mapping):
        clean: dict[str, Any] = {}
        for key, item in value.items():
            name = str(key)
            if name in denied:
                log.debug("webhook_external_key_dropped", extra={"payload_key": name})
                continue
            clean[name] = _strip_external(item, denied)
        return clean
    if isinstance(value, (list, tuple)):
        return [_strip_external(item, denied) for item in value]
    return value


def scrub_for_external(event_code: str, payload: Any) -> dict[str, Any]:
    """Payload-и домен → payload-и бехатари канали БЕРУНӢ.

    Ду филтр пай дар пай: рӯйхати САФЕДи домен, сипас рӯйхати СИЁҲи берунӣ.
    Тартиб муҳим аст — рӯйхати сафед аввал меояд, то калиди номаълум ҳатто ба
    филтри дуюм нарасад.

    Домени ношинос (коди берун аз каталог) луғати ХОЛӢ медиҳад: бе рӯйхати
    сафеди домен ҳеҷ кафолате нест, ки чӣ дар payload аст, ва «нафиристодан»
    ягона ҷавоби бехатар мебошад.
    """
    domain = domain_of_event(event_code)
    if not domain:
        return {}
    scrub = _domain_scrubber(domain)
    if scrub is None:  # pragma: no cover — ҳар домени каталог ``scrub_payload`` дорад
        log.warning("webhook_scrubber_missing", extra={"event_code": event_code})
        return {}
    cleaned = scrub(payload if isinstance(payload, Mapping) else {})
    denied = EXTERNAL_DENY_KEYS | EXTERNAL_DENY_KEYS_BY_DOMAIN.get(domain, frozenset())
    return _strip_external(cleaned, denied)


def stable_event_id(company: Any, event_code: str, parts: Sequence[Any]) -> uuid.UUID:
    """``event_id``-и УСТУВОР аз (ширкат, код, нишонаҳои гузариш).

    ``uuid5`` (на ``uuid4``) қасдан: ду даъвати ЯКХЕЛА бояд ҳамон идентификатор
    диҳанд, вагарна ``uq_webhook_delivery_endpoint_event`` ҳеҷ гоҳ такрорро
    намегирифт ва retry-и Celery ба мизоҷ ду ҳодисаи якхела мефиристод.

    ``parts`` одатан ``(pk, marker, row_version)`` аст: ``pk`` объектро,
    ``marker`` гузаришро (``status``, ``completed_at``) ва ``row_version``
    таҳрири навбатиро ҷудо мекунад. Гузариши ВОҚЕИИ навбатӣ ҳамеша ҳадди ақал
    яке аз ин серо иваз мекунад, бинобар ин ҳодисаи ҳақиқӣ гум намешавад.

    Луғат бо ``sort_keys`` серияликунонӣ мешавад: тартиби калидҳо набояд ба
    натиҷа таъсир кунад, вагарна ҳамон рӯйдод аз ду роҳи гуногун ду
    идентификатор мегирифт.
    """
    company_key = getattr(company, "pk", company)
    name = "|".join([str(company_key), event_code, *(_part_text(part) for part in parts)])
    return uuid.uuid5(_EVENT_NAMESPACE, name)


def _part_text(part: Any) -> str:
    """Як порчаи ``dedupe`` → сатри такроршаванда."""
    if isinstance(part, (Mapping, list, tuple)):
        return json.dumps(part, sort_keys=True, default=str, ensure_ascii=False)
    return str(part)


# =============================================================================
# Нуқтаи вуруд
# =============================================================================
def publish_domain_event(
    company,
    event_code: str,
    payload: Any = None,
    *,
    event_id: Any = None,
    dedupe: Sequence[Any] = (),
) -> int:
    """Рӯйдоди доменро ба муҳаррики webhook медиҳад; шумораи таҳвилро медиҳад.

    **Даъваткунанда бояд АЛЛАКАЙ пас аз commit бошад.** Агар не — ниг.
    ``publish_domain_event_after_commit``.

    Қарордоди сахт барои даъваткунандагони домен:

    * **ҳеҷ гоҳ истисно намепартояд** — афтондани транзаксияи пардохт аз сабаби
      webhook номумкин аст;
    * **ҳеҷ гоҳ блок намекунад** — ``enqueue_event`` танҳо сатр менависад ва
      task-ро дар ``on_commit`` мепартояд;
    * **payload аз ``scrub_for_external`` мегузарад** — даъваткунанда набояд
      дар ин бора фикр кунад ва ``__dict__``/``model_to_dict`` ҳеҷ гоҳ ба ин ҷо
      намерасад (рӯйхати сафеди домен онро ба ҳар ҳол мепартояд);
    * ``dedupe`` (ё ``event_id``-и ошкор) идемпотентии ФИРИСТАНДА аст.

    Коди берун аз ``EVENT_CATALOG`` ХОМӮШОНА гум намешавад: ``log.warning``
    навишта мешавад ва ``0`` бармегардад. Бе ин огоҳӣ хатои имлоӣ дар номи
    рӯйдод солҳо нонамоён мемонд — обуна кор мекард, вале ҳеҷ гоҳ намеомад.
    """
    try:
        from .event_catalog import is_known_event

        if not is_known_event(event_code):
            log.warning(
                "webhook_event_not_in_catalog",
                extra={
                    "event_code": event_code,
                    "company_id": str(getattr(company, "pk", company) or ""),
                },
            )
            return 0

        clean = scrub_for_external(event_code, payload)
        identifier = event_id or stable_event_id(company, event_code, dedupe or (clean,))

        from .services_webhook import enqueue_event

        return len(enqueue_event(company, event_code, clean, event_id=identifier))
    except Exception:  # pragma: no cover — қабати рӯйдод ҳеҷ гоҳ доменро намеафтонад
        log.warning(
            "webhook_publish_failed",
            extra={"event_code": event_code, "company_id": str(getattr(company, "pk", "") or "")},
        )
        return 0


def publish_domain_event_after_commit(
    company,
    event_code: str,
    payload: Any = None,
    *,
    event_id: Any = None,
    dedupe: Sequence[Any] = (),
) -> None:
    """Ҳамон чиз, вале ҳатман ПАС аз commit-и транзаксияи ҷорӣ.

    Барои даъваткунандае, ки ДАРУНИ ``transaction.atomic`` аст (сервисҳои
    ``properties``/``crm``/``reservations``, ҳастаи вазифаҳои даврӣ). Берун аз
    транзаксия ``transaction.on_commit`` callback-ро ФАВРАН иҷро мекунад,
    бинобар ин ин функсия ҳеҷ гоҳ аз ``publish_domain_event`` бадтар нест.

    Payload ҲОЗИР тоза мешавад, на дар callback: то он лаҳза объекти домен
    метавонад аллакай тағйир ёфта бошад ва рӯйдод ҳолати НОДУРУСТро мебурд.
    """
    try:
        clean = scrub_for_external(event_code, payload)
        frozen = tuple(dedupe) if dedupe else ()
    except Exception:  # pragma: no cover — тозакунӣ ҳеҷ гоҳ доменро намеафтонад
        log.warning("webhook_scrub_failed", extra={"event_code": event_code})
        return

    def _fire() -> None:
        publish_domain_event(company, event_code, clean, event_id=event_id, dedupe=frozen)

    try:
        transaction.on_commit(_fire)
    except Exception:  # pragma: no cover — реҷаи бе базаи транзаксионӣ
        log.warning("webhook_on_commit_failed", extra={"event_code": event_code})


def publish_inventory_event(
    company_id: Any,
    event_code: str,
    payload: Any = None,
    *,
    dedupe: Sequence[Any] = (),
) -> None:
    """Рӯйдоди ``unit.*``/``crm.*``/``reservation.*`` — аз ҷои даъвати домен.

    *** ЧАРО ФУНКСИЯИ ҶУДО ВА ЧАРО ДАР ХУДИ ``broadcast_*`` НЕСТ ***

    Дар ин се апп ``notifications.py`` нест ва пахш аз
    ``apps/properties/events.py::broadcast_inventory`` (ва ҳамтоёни он дар
    ``crm``/``reservations``) мегузарад. Васл кардани webhook МАҲЗ дар он ҷо
    ду қоидаро мешикаст:

    1. ``broadcast_*`` ДАРУНИ транзаксияи сервис даъват мешавад — рӯйдод пеш
       аз commit мерафт ва мизоҷ ҳодисаи rollback-шударо мегирифт;
    2. ``events.py`` қасдан ҳеҷ вобастагии беруна надорад (``docstring``:
       «ин қабати ТРАНСПОРТ аст») — import-и ``integrations`` онро ба ҳалқаи
       import наздик мекард ва санҷиши воҳидии он базаро талаб мекард.

    Бинобар ин ``events.py`` ДАСТ НАХӮРД ва даъват аз ҳамон ҷои домен
    (``services_*._broadcast``, ``views.UnitViewSet._broadcast``) илова шуд —
    як сатр дар паҳлӯи пахши мавҷуда.

    ``company_id`` (на объекти ``Company``) қабул мешавад, зеро маҳз ҳамин
    чиз дар он ҷо дастрас аст; ``for_company`` бо идентификатор низ кор
    мекунад.
    """
    publish_domain_event_after_commit(company_id, event_code, payload, dedupe=dedupe)
