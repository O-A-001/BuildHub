"""Фиристодани ОММАВӢ: пешнамоиши ҳатмӣ ва ҳимояи бебозгашт (Phase 14, §W1-A).

*** ЧАРО МАҲЗ ИН ҶО ХАТАРНОКТАРИН ҶОИ ТАМОМИ ФАЗА АСТ ***

Ҳар амали дигари система бозгашт дорад: ҳуҷҷатро метавон нест кард, ҳисобномаро
бекор, ҳолатро баргардонд. Паёми фиристодашуда бозгашт НАДОРАД. Хатои як
кликӣ — «ба ҳама фирист» ба ҷои «ба ин лоиҳа фирист» — дар як лаҳза ба ҳазорон
одам мерасад ва натиҷаи он на танҳо шармандагӣ, балки ҷаримаи қонунӣ (паёми
маркетингӣ бе розигӣ) ва ба «спам» афтодани домени ширкат аст.

Аз ин рӯ ин модул СЕ ҳимояи ҷудо дорад ва ҳеҷ яке аз онҳо дигареро иваз карда
наметавонад:

1. **Пешнамоиши ҲАТМӢ.** ``plan_bulk`` рақамҳои воқеиро бармегардонад
   (чанд нафар мегиранд, чанд нафар аз рӯи розигӣ рад шуданд, чанд нафар аз
   рӯи танзимот, чанд нафар то субҳ мемонанд). Фиристодан бе план имконнопазир
   аст: ``execute_bulk`` танҳо ``plan_id`` қабул мекунад. Ин на «UX-и хуб»,
   балки маҳз ҳамон таваққуфест, ки хатои кликро мегирад.
2. **Ҳадди fan-out.** ``BULK_MAX_RECIPIENTS`` ва ``BULK_HOURLY_CAP``. То ин
   мавҷ ягон ҳад умуман вуҷуд НАДОШТ: як даъват метавонист сад ҳазор сатр
   созад ва навбати ``notifications``-ро барои ҳамаи tenant-ҳо банд кунад.
3. **Розигӣ дар қабати ИҶРО.** Ниг. бахши алоҳидаи поён — ин муҳимтарин
   қоидаи модул аст.

*** ЧАРО РОЗИГӢ ДУ БОР САНҶИДА МЕШАВАД ***

Байни пешнамоиш ва фиристодан вақт мегузарад — дақиқаҳо, гоҳо соатҳо (маркетолог
планро месозад, бо роҳбар маслиҳат мекунад, баъд тугмаро мезанад). Маҳз дар
ҳамин фосила гиранда метавонад аз паёми ПЕШТАРА тугмаи «бекор кардан»-ро занад.
Агар мо ба рақамҳои план бовар мекардем, паём ба одаме мерафт, ки ҳамагӣ як
дақиқа пеш ошкоро гуфт «дигар нафирист» — ва ин на камбудии UX, балки
вайронкунии қонун аст.

Аз ин рӯ ``execute_bulk`` дарвозаро АЗ НАВ мегузаронад ва маҳз натиҷаи он
ҳақиқат аст. Рақамҳои план ПЕШГӮӢ мебошанд ва ҳеҷ гоҳ ба сифати иҷозат
истифода намешаванд.

*** ЧӢ АЗ ПЛАН ГИРИФТА МЕШАВАД ВА ЧӢ АЗ НАВ ХОНДА МЕШАВАД ***

Ин тақсим қасдан аст ва сарҳади он ошкор:

* аз БАЗА-и ҷорӣ (ҳар бор аз нав): бекоркунии обуна (``MarketingOptOut``),
  танзимоти канал ва соатҳои хомӯшӣ (``services_gate``), узвияти фаъол
  (``Membership``). Ҳамаи инҳо метавонанд байни план ва иҷро иваз шаванд;
* аз ПЛАН (снапшот): худи рӯйхати гирандагон ва байрақи ``marketing_consent``
  бо санаи он. Байрақ хосияти сатри МАНБАЪ аст (контакти CRM, профили муштарӣ),
  ки даъваткунанда додааст — қабати иҷро аз рӯи ``user_id`` онро аз нав сохта
  наметавонад. Барои ҳамин маҳз он чизе, ки МЕТАВОНАД иваз шавад, аз нав хонда
  мешавад, ва он чизе, ки сарчашмаи берунӣ дорад, дар план мемонад.

*** ЧАРО ПЛАН ДАР КЭШ АСТ, НА ДАР ҶАДВАЛИ НАВ ***

Ҷадвали «партияи паём» ба мавҷи API тааллуқ дорад ва он ҷо ҳамроҳи модели
``Message``/``MessageBatch`` меояд. Планро ба ҳамон ҷадвал бастан маънои
сохтани сутунҳое мебуд, ки пас аз як мавҷ бекор мешаванд. План ҳолати
КӮТОҲУМР аст: он пешнамоиш аст, на ҳуҷҷат, ва пас аз ``BULK_PLAN_TTL_SECONDS``
маънои худро гум мекунад (рӯйхат кӯҳна мешавад).

Ва муҳимтарин: гум шудани план ҲЕҶ хатар надорад — маркетолог пешнамоишро аз
нав месозад. Гум шудани ҳимояи ТАКРОР бошад хатари воқеӣ дорад, ва маҳз он дар
БАЗА нигоҳ дошта мешавад (``IdempotencyRecord`` + калиди дедупликатсияи ҳар
сатр) — ниг. ``execute_bulk``.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import logging
import uuid
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any, Final

from django.conf import settings
from django.core.cache import cache
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.common import exceptions as err
from apps.common.locale import locale_for_recipient
from apps.common.utils import normalize_email, normalize_phone

from . import services as notifications
from . import services_consent as consent
from . import services_gate as gate
from . import templates
from .models import Notification
from .templates import TemplateCategory, get_template

log = logging.getLogger("buildhub.notifications")

__all__ = [
    "BULK_TYPE_PREFIX",
    "IDEMPOTENCY_SCOPE",
    "BulkPlan",
    "BulkResult",
    "CustomerRecipient",
    "Outcome",
    "RecipientDecision",
    "customer_recipients",
    "execute_bulk",
    "load_plan",
    "notification_type_for",
    "plan_announcement",
    "plan_bulk",
]

#: Пешванди навъи огоҳиномаи партиявӣ.
#:
#: 【ЧАРО ПЕШВАНД ЛОЗИМ АСТ】Ҳадди соатӣ бояд танҳо паёмҳои ДАСТӢ-и оммавиро
#: бишуморад, на ёддиҳонии худкори вазифаро. Пешванди устувор ба пурсиши
#: ``type__startswith`` имкон медиҳад аз индекси мавҷудаи
#: ``ix_notif_company_type_created`` истифода барад — ҳамон индексе, ки §W0-B
#: барои дафтари вазифаҳои даврӣ сохт.
BULK_TYPE_PREFIX: Final = "message."

#: Доираи ``IdempotencyRecord`` барои иҷрои партия — ниг. ``execute_bulk``.
IDEMPOTENCY_SCOPE: Final = "message_bulk_execute"

#: Пешфарзҳо. Ҳамаашон дар ``settings`` бо асос эълон шудаанд; ``getattr`` бо
#: пешфарзи маҳаллӣ қасдан аст — модул бояд ҳам ТО ва ҳам БАЪДИ илова шудани
#: танзимот якхела кор кунад (ҳамон қарордоди ``tasks_maintenance``).
DEFAULT_MAX_RECIPIENTS: Final = 5_000
DEFAULT_HOURLY_CAP: Final = 20_000
DEFAULT_BATCH_SIZE: Final = 500
DEFAULT_PLAN_TTL_SECONDS: Final = 3_600

#: Чанд сатр ба пешнамоиш меафтад. Панҷ кофист: намуна барои «ин рӯйхат маҳз
#: ҳамон касонест, ки ман фикр мекардам» аст, на содироти рӯйхат.
SAMPLE_SIZE: Final = 5


def _setting(name: str, default: int) -> int:
    return int(getattr(settings, name, default))


class Outcome:
    """Натиҷаи қарор барои ЯК гиранда — кодҳои устувор барои UI ва тест."""

    #: Паём меравад.
    ALLOWED: Final = "allowed"
    #: Розигии маркетингӣ нест ё обуна бекор шудааст.
    BLOCKED_CONSENT: Final = "blocked_consent"
    #: Худи гиранда ин каналро хомӯш кардааст.
    BLOCKED_PREFERENCE: Final = "blocked_preference"
    #: Ҳозир соати хомӯшист — паём меравад, вале ДЕРТАР.
    DEFERRED: Final = "deferred"


@dataclass(frozen=True)
class RecipientDecision:
    """Қарор барои як гиранда — БЕ ҳеҷ PII.

    ``recipient_id`` идентификатор аст, на суроға: план ба UI, ба log ва ба
    кэш меравад ва ҳеҷ яке аз ин се ҷо ҷои e-mail нест (ҳамон қарордоди
    ``events.py`` ва ``MarketingConsentDenied.details``).
    """

    recipient_id: str
    outcome: str
    reason: str = ""

    def as_payload(self) -> dict[str, str]:
        return {"recipient_id": self.recipient_id, "outcome": self.outcome, "reason": self.reason}


@dataclass(frozen=True)
class _Target:
    """Гиранда дар шакли бетараф аз модел — ниг. ``_target_of``."""

    user_id: str
    email: str = ""
    phone: str = ""
    consent: bool = False
    consent_at: Any = None

    def as_payload(self) -> dict[str, Any]:
        return {
            "user_id": self.user_id,
            "email": self.email,
            "phone": self.phone,
            "consent": self.consent,
            "consent_at": _iso(self.consent_at),
        }

    @classmethod
    def from_payload(cls, payload: Mapping[str, Any]) -> _Target:
        return cls(
            user_id=str(payload.get("user_id") or ""),
            email=str(payload.get("email") or ""),
            phone=str(payload.get("phone") or ""),
            consent=bool(payload.get("consent")),
            consent_at=payload.get("consent_at"),
        )


@dataclass(frozen=True)
class BulkPlan:
    """Пешнамоиши партия — рақамҳое, ки UI ПЕШ аз фиристодан нишон медиҳад."""

    plan_id: str
    company_id: str
    template_code: str
    notification_type: str
    total: int
    allowed: int
    blocked_by_consent: int
    blocked_by_preference: int
    deferred: int
    sample: tuple[dict[str, str], ...] = ()
    targets: tuple[_Target, ...] = field(default=(), repr=False)
    created_at: str = ""

    @property
    def will_send(self) -> int:
        """Чанд сатр воқеан сохта мешавад (``allowed`` + ``deferred``).

        ``deferred`` ба ин ҷо дохил аст ва ин ҚАСДАН: паёми ба таъхир афтода
        РАД нашудааст — сатри огоҳинома фавран сохта мешавад ва танҳо канали
        берунӣ (почта/SMS) то охири тирезаи хомӯшӣ интизор мешавад.
        """
        return self.allowed + self.deferred

    def as_payload(self) -> dict[str, Any]:
        return {
            "plan_id": self.plan_id,
            "company_id": self.company_id,
            "template_code": self.template_code,
            "notification_type": self.notification_type,
            "total": self.total,
            "allowed": self.allowed,
            "blocked_by_consent": self.blocked_by_consent,
            "blocked_by_preference": self.blocked_by_preference,
            "deferred": self.deferred,
            "sample": list(self.sample),
            "targets": [target.as_payload() for target in self.targets],
            "created_at": self.created_at,
        }

    @classmethod
    def from_payload(cls, payload: Mapping[str, Any]) -> BulkPlan:
        return cls(
            plan_id=str(payload["plan_id"]),
            company_id=str(payload["company_id"]),
            template_code=str(payload["template_code"]),
            notification_type=str(payload["notification_type"]),
            total=int(payload["total"]),
            allowed=int(payload["allowed"]),
            blocked_by_consent=int(payload["blocked_by_consent"]),
            blocked_by_preference=int(payload["blocked_by_preference"]),
            deferred=int(payload["deferred"]),
            sample=tuple(payload.get("sample") or ()),
            targets=tuple(_Target.from_payload(item) for item in payload.get("targets") or ()),
            created_at=str(payload.get("created_at") or ""),
        )

    def fingerprint(self) -> str:
        """Хулосаи МУНДАРИҶАИ план — барои ``IdempotencyRecord.request_hash``.

        Ду плани гуногун ҳеҷ гоҳ як ``plan_id`` намегиранд (``uuid4``), вале
        сабти идемпотентӣ майдони ҳатмии ``request_hash`` дорад ва пур кардани
        он бо сатри холӣ маънои онро дошт, ки санҷиши «ҳамон калид бо мазмуни
        дигар» абадӣ хомӯш мемонад.
        """
        material = "|".join(
            [self.plan_id, self.company_id, self.template_code, *(t.user_id for t in self.targets)]
        )
        return hashlib.sha256(material.encode("utf-8")).hexdigest()


@dataclass(frozen=True)
class BulkResult:
    """Натиҷаи ВОҚЕИИ иҷро — маҳз ин рақамҳо ба аудит мераванд."""

    plan_id: str
    created: int = 0
    blocked_by_consent: int = 0
    blocked_by_preference: int = 0
    #: Гиранда дигар узви ФАЪОЛИ ин ширкат нест — ниг. ``_eligible_user_ids``.
    not_eligible: int = 0
    duplicates: int = 0
    already_executed: bool = False

    def as_payload(self) -> dict[str, Any]:
        return {
            "plan_id": self.plan_id,
            "created": self.created,
            "blocked_by_consent": self.blocked_by_consent,
            "blocked_by_preference": self.blocked_by_preference,
            "not_eligible": self.not_eligible,
            "duplicates": self.duplicates,
        }

    @classmethod
    def from_payload(cls, payload: Mapping[str, Any], *, already_executed: bool) -> BulkResult:
        return cls(
            plan_id=str(payload.get("plan_id") or ""),
            created=int(payload.get("created") or 0),
            blocked_by_consent=int(payload.get("blocked_by_consent") or 0),
            blocked_by_preference=int(payload.get("blocked_by_preference") or 0),
            not_eligible=int(payload.get("not_eligible") or 0),
            duplicates=int(payload.get("duplicates") or 0),
            already_executed=already_executed,
        )


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def _iso(value: Any) -> str:
    if isinstance(value, dt.datetime | dt.date):
        return value.isoformat()
    return str(value) if value else ""


def notification_type_for(template_code: str) -> str:
    """Навъи огоҳиномаи партиявӣ барои як қолаб."""
    return f"{BULK_TYPE_PREFIX}{template_code}"


def _resolve_template(template: Any) -> Any:
    """Коди қолаб ё худи тавсиф → тавсиф. Коди ношинос — хатои ОШКОР.

    Бар хилофи ``render_email`` (ки қолаби эҳтиётӣ медиҳад, то як мактуб аз
    сабаби хатои имло гум нашавад) ин ҷо истисно партофта мешавад: фиристодани
    ҲАЗОР мактуби «эҳтиётӣ» на камбудии хурд, балки садама аст.
    """
    code = getattr(template, "code", template)
    definition = get_template(str(code))
    if definition is None:
        from .templates import KNOWN_TEMPLATES

        raise err.TemplateNotFound(
            details={"template_code": str(code), "known": list(KNOWN_TEMPLATES)}
        )
    return definition


def _gate_category(template: Any) -> str:
    """Категорияи қолаб → категорияи дарвоза.

    Ҳарду категорияи қолаб ба категорияи ҒАЙРИҲАТМӢ мераванд — яъне танзимоти
    корбар ва соатҳои хомӯшӣ ба ҳарду ТАТБИҚ мешаванд. Ин қасдан аст: паёми
    оммавӣ ҳеҷ гоҳ набояд ба ``MANDATORY_CATEGORIES`` афтад, вагарна як қолаби
    нодуруст тамғагузошташуда тамоми дарвозаро убур мекард ва соати 03:00 ба
    ҳазор нафар мерасид.
    """
    if getattr(template, "category", "") == TemplateCategory.MARKETING:
        return gate.NotificationCategory.MARKETING
    return gate.NotificationCategory.TRANSACTIONAL


def _target_of(item: Any) -> _Target:
    """Ҳар шакли гирандаро ба ``_Target`` табдил медиҳад.

    Се шакл дастгирӣ мешавад ва ҳар се дар код воқеан вомехӯранд:

    * худи ``User`` (ё ``user_id``) — рӯйхати кормандон;
    * объекте, ки ``user``/``user_id`` дорад ва илова бар он розигии
      маркетингиро эълон мекунад (контакти CRM-и бо ҳисоб пайвастшуда, профили
      муштарии портал) — маҳз аз ин ҷо ``consent``/``consent_at`` меояд;
    * ``UUID``/сатри идентификатор.

    ``consent`` пешфарз ``False`` аст — ҳамон қарори
    ``MarketingAudience.recipient_of``: «фиристодан ба рӯйхати сатрҳо» набояд
    роҳи осони убури розигӣ шавад.
    """
    owner = getattr(item, "user", None)
    user_id = getattr(item, "user_id", None)
    if owner is not None:
        base = owner
    elif user_id is not None:
        base = user_id
    else:
        base = item
    resolved_id = getattr(base, "pk", base)
    email = normalize_email(str(getattr(item, "email", "") or getattr(base, "email", "") or ""))
    phone = normalize_phone(
        str(
            getattr(item, "primary_phone", "")
            or getattr(item, "phone", "")
            or getattr(base, "phone", "")
            or ""
        )
    )
    return _Target(
        user_id=str(resolved_id),
        email=email,
        phone=phone,
        consent=bool(getattr(item, "marketing_consent", False)),
        consent_at=getattr(item, "consent_at", None),
    )


def _consent_denial(*, company, template: Any, target: _Target) -> str:
    """``""`` агар розигӣ ҳаст; вагарна коди ``ConsentReason``.

    Қолаби ``transactional`` умуман аз ин ҷо намегузарад — ҳамон қоидаи
    ``require_template_consent``: рамзи тасдиқ ва ҳисобнома набояд аз розигии
    маркетингӣ вобаста бошанд.

    Барои қолаби ``marketing`` ҳар СЕ шарти ``MarketingAudience`` санҷида
    мешавад ва шарти сеюм (бекоркунии обуна) ҲАМЕША аз базаи ҷорӣ мехонад —
    маҳз он метавонад байни план ва иҷро иваз шавад.
    """
    if getattr(template, "category", "") != TemplateCategory.MARKETING:
        return ""
    recipient = consent.MarketingRecipient(
        email=target.email,
        phone=target.phone,
        consent=target.consent,
        consent_at=target.consent_at,
    )
    return consent.MarketingAudience(company).denial_reason(recipient)


def customized_user_ids(
    *, company_id: Any, notification_type: str, user_ids: Sequence[str]
) -> set[str]:
    """Кадом гирандагон УМУМАН сатри танзимот доранд — ЯК пурсиш.

    *** ЧАРО ИН ПУРСИШИ ИЛОВАГӢ АРЗОНТАР АЗ НАБУДАНИ ОН АСТ ***

    ``gate.resolve_channels`` барои ҲАР гиранда як пурсиш мезанад
    (``load_preference``). Дар партияи 5 000-нафара ин 5 000 пурсиш аст — дар
    як дархости пешнамоиши интерактивӣ қобили қабул нест.

    Вале сатри ``NotificationPreference`` танҳо он вақт пайдо мешавад, ки
    корбар ХУДАШ ба чекбокс даст расонад — яъне барои аксарияти мутлақи
    гирандагон он вуҷуд НАДОРАД. Ин пурсиш маҳз ҳамин рӯйхати кӯтоҳро мегирад
    ва боқимонда ``gate.default_preference()`` мешавад — қиматест, ки худи
    модули дарвоза эълон мекунад.

    【ЧАРО ҚОИДАИ БАРТАРИЯТ ИН ҶО ТАКРОР НАМЕШАВАД】``load_preference``
    қоидаи нозуке дорад (сатри навъи мушаххас бартарӣ дорад, соатҳои хомӯшӣ
    метавонанд аз сатри ``*`` оянд). Нусхабардории он маҳз ҳамон хатоест, ки
    ``services_gate`` дар docstring-и худ манъ мекунад. Аз ин рӯ ин ҷо ТАНҲО
    саволи «оё сатр ҳаст?» ҳал мешавад, ва барои ҳар «ҳа» худи дарвоза даъват
    мешавад — қарор ҳамеша дар як ҷо мемонад.

    【ЧАРО ХУДИ ПУРСИШ ИН ҶО НЕСТ — Phase 19】Роҳи марказии таҳвил
    (``services.notify_many`` → ``dispatch_delivery_many``) маҳз ҳамон
    саволро мепурсад. Ду нусхаи як пурсиш маънои онро дошт, ки тағйири
    ``QUIET_HOURS_EVENT_TYPE`` (ё калиди ягонагӣ) дар яке ислоҳ мешавад ва дар
    дигаре не. Ҳоло пурсиш дар ``services_gate`` аст — ҳамон ҷое, ки қоидаи
    танзимот зиндагӣ мекунад — ва ин функсия қарордоди худро нигоҳ медорад.
    """
    return gate.customized_recipient_ids(
        company=company_id, recipients=list(user_ids), notification_type=notification_type
    )


def _channel_decision(
    *, company, template: Any, target: _Target, customized: set[str] | None = None
) -> tuple[str, str]:
    """``(outcome, reason)`` аз дарвозаи канал барои як гиранда.

    Каналҳои қолаб (``TemplateDefinition.channels``) санҷида мешаванд:
    агар ҳадди ақал яке иҷозат дошта бошад — ``allowed``; агар ҳеҷ яке иҷозат
    надошта бошад, вале ҳадди ақал яке ``defer_until`` дошта бошад —
    ``deferred``; вагарна ``blocked_preference``.

    ``customized`` натиҷаи ``customized_user_ids`` аст: барои гирандаи бе сатри
    танзимот дарвоза бе ҳеҷ пурсиш ҳисоб мешавад (``decide_channels`` пурра
    тоза аст). ``None`` маънои «намедонам» дорад ва ҳамеша роҳи пурраи
    ``resolve_channels`` меравад — яъне рафтор бетағйир мемонад.
    """
    notification_type = notification_type_for(template.code)
    category = _gate_category(template)
    if customized is not None and target.user_id not in customized:
        decisions = gate.decide_channels(
            company=company,
            preference=gate.default_preference(),
            category=category,
            recipient=target.user_id,
        )
    else:
        decisions = gate.resolve_channels(
            company=company,
            recipient=target.user_id,
            notification_type=notification_type,
            category=category,
        )
    channels = tuple(getattr(template, "channels", ()) or (gate.Channel.IN_APP,))
    deferred_reason = ""
    blocked_reason = ""
    for channel in channels:
        decision = gate.decision_for(decisions, channel)
        if decision is None:
            continue
        if decision.allowed:
            return Outcome.ALLOWED, ""
        if decision.defer_until is not None:
            deferred_reason = decision.reason
        else:
            blocked_reason = decision.reason
    if deferred_reason:
        return Outcome.DEFERRED, deferred_reason
    return Outcome.BLOCKED_PREFERENCE, blocked_reason or gate.DeliveryReason.CHANNEL_DISABLED


def _decide(
    *, company, template: Any, target: _Target, customized: set[str] | None = None
) -> RecipientDecision:
    """Қарори пурра барои як гиранда — ҳамон тартиб дар план ва дар иҷро.

    Тартиб МАЪНОДОР аст: аввал розигӣ (манъи ҲУҚУҚӢ, ки ҳеҷ танзимот онро
    убур карда наметавонад), баъд танзимоти канал. Баръакс кардани онҳо маънои
    онро дошт, ки гирандаи обунабекоркарда «аз рӯи танзимот» рад мешавад ва
    ҳисоботи ҳуқуқӣ рақами нодуруст медод.

    【ХАРОҶОТИ ОШКОР】Барои қолаби МАРКЕТИНГӢ ҳар гиранда як пурсиши
    ``MarketingOptOut`` мегирад (аз дохили ``MarketingAudience``). Ин ҚАСДАН
    оптимизатсия НАШУДААСТ: қоидаи розигӣ бояд ЯК нусха дошта бошад ва он дар
    ``services_consent`` аст — нусхаи «зудтари» он маҳз ҳамон камбудӣ мебуд, ки
    он модул дар docstring-и худ тавсиф мекунад (нисфи қоида дар ҷои дигар).
    Хароҷот бо ``BULK_MAX_RECIPIENTS`` маҳдуд аст ва барои қолаби
    ТРАНЗАКСИОНӢ умуман сифр мебошад (``_consent_denial`` фавран бармегардад).
    """
    denial = _consent_denial(company=company, template=template, target=target)
    if denial:
        return RecipientDecision(target.user_id, Outcome.BLOCKED_CONSENT, denial)
    outcome, reason = _channel_decision(
        company=company, template=template, target=target, customized=customized
    )
    return RecipientDecision(target.user_id, outcome, reason)


# =============================================================================
# Ҳадди fan-out
# =============================================================================
def _sent_last_hour(company_id: Any) -> int:
    """Чанд паёми оммавӣ дар ин ширкат дар як соати охир рафт."""
    since = timezone.now() - dt.timedelta(hours=1)
    return Notification.all_objects.filter(
        company_id=company_id, type__startswith=BULK_TYPE_PREFIX, created_at__gte=since
    ).count()


def _check_limits(*, company_id: Any, requested: int) -> None:
    """Ду ҳадди мустақил — ҳарду бо рақами ВОҚЕӢ дар ``details``.

    *** ЧАРО ДУ ҲАД, НА ЯК ***

    ``BULK_MAX_RECIPIENTS`` як ДАЪВАТро маҳдуд мекунад ва аз хатои «филтрро
    фаромӯш кардам» муҳофизат мекунад. Вале даҳ даъвати иҷозатдодашуда паси
    ҳам ҳамон зарарро медиҳанд — маҳз барои ҳамин ҳадди СОАТИИ ширкат ҳаст.
    Бе ҳадди дуюм скрипти автоматӣ (ё интегратсияи берунӣ) метавонист дар
    даҳ дақиқа сад ҳазор паём созад ва навбати ҳамаи tenant-ҳоро банд кунад.

    ``details`` рақами ВОҚЕИРО мебарад (``limit`` ва ``requested``) — ҳамон
    қарордоди ``bulk_limit_exceeded``-и Phase 2: мизоҷ бояд бидонад, ки то
    кадом ҳад кам кунад, вагарна ӯ кӯр-кӯрона такрор мекунад.
    """
    limit = _setting("BULK_MAX_RECIPIENTS", DEFAULT_MAX_RECIPIENTS)
    if requested > limit:
        raise err.MessageBulkLimitExceeded(
            details={"limit": limit, "requested": requested, "scope": "per_request"}
        )
    hourly = _setting("BULK_HOURLY_CAP", DEFAULT_HOURLY_CAP)
    already = _sent_last_hour(company_id)
    if already + requested > hourly:
        raise err.MessageBulkLimitExceeded(
            details={
                "limit": hourly,
                "requested": requested,
                "already_sent": already,
                "scope": "per_hour",
            }
        )


# =============================================================================
# Аудиторияи МУШТАРИЁН (Phase 16)
# =============================================================================
#
# *** МАСЪАЛАЕ, КИ ИН БАХШ ҲАЛ МЕКУНАД ***
#
# Phase 14 ``MarketingAudience``-ро ба контактҳои CRM сохт ва ҳамон қоидаи
# розигиро ба ``plan_bulk`` васл кард. Вале як саволи амалӣ ҷавоб надошт:
# «эълон ба ҲАМАИ харидорони ин лоиҳа». Харидор дар ``portal.CustomerProfile``
# зиндагӣ мекунад, ба ``crm.CRMContact`` (PII + розигӣ) ва ба
# ``portal.CustomerProperty`` (лоиҳа/бино/объект) баста аст — се ҷадвале, ки
# ``services_bulk`` то ҳол умуман намедид. Натиҷа: маркетолог рӯйхатро ДАСТӢ
# ба CSV содир мекард ва ҳамон роҳи содирот маҳз ҳамон роҳест, ки
# ``services_consent`` дар docstring-и худ хатарнок меномад — розигӣ дар он
# ҳеҷ ҷо санҷида намешуд.
#
# *** ЧАРО ИН ҶО ФУНКСИЯИ ИНТИХОБ АСТ, НА ҚОИДАИ НАВИ РОЗИГӢ ***
#
# Ин код танҳо ба саволи «КӢ ба ин доира дохил аст» ҷавоб медиҳад. Саволи «оё
# ба ӯ фиристодан МУМКИН аст» ҳамон ҷои пештара мемонад: ``plan_bulk`` →
# ``_decide`` → ``services_consent`` + ``services_gate``. Нусхаи дуюми қоидаи
# розигӣ ин ҷо СОХТА НАМЕШАВАД — маҳз он камбудӣ мебуд, ки ду модули номбурда
# манъ мекунанд.
#
# *** ЧАРО ЭЪЛОН ПАЁМИ ТРАНЗАКСИОНӢ НЕСТ ***
#
# Ҳисобнома, рамзи вуруд ва тасдиқи ҳуҷҷат ба ХУДИ муомилаи ҳамон одам
# тааллуқ доранд ва аз розигӣ озоданд. «Эълон» бошад хабари УМУМӢ аст (кор
# ба охир мерасад, об хомӯш мешавад, тахфифи нав). Онро ҳамчун транзаксионӣ
# тамға задан маънои онро дошт, ки соати 03:00 ба ҳазор нафар SMS меравад ва
# тугмаи «бекор кардан» ҳеҷ маъно надорад.
#
# Категорияи ``marketing`` акнун ИҶБОР карда мешавад — вале як зина болотар,
# дар ``plan_announcement``: маҳз он ҷо аудиторияи харидорон ва қолаб ба ҳам
# мерасанд. ``customer_recipients`` худаш қолабро умуман намебинад ва набояд
# бубинад: вазифаи он «кӣ дар ин доира аст», на «чӣ фиристода мешавад».
# Сарбории дуюм ҳамоно ба ``_gate_category`` меафтад: ҳатто қолаби
# транзаксионии оммавӣ соатҳои хомӯширо эҳтиром мекунад.


@dataclass(frozen=True)
class CustomerRecipient:
    """Харидори портал дар шакли гирандаи ``plan_bulk``.

    *** ЧАРО ХУДИ ``CustomerProfile`` ГИРАНДА ШУДА НАМЕТАВОНАД ***

    ``_target_of`` аз гиранда чор чиз мепурсад: ``user``/``user_id``,
    ``email``, ``primary_phone`` ва — муҳимтарин — ``marketing_consent`` бо
    ``consent_at``. Профили муштарӣ се аввалро дорад (``@property``-и
    read-through), вале розигӣ дар он УМУМАН нест: он хосияти ``CRMContact``
    аст (``ck_crm_contact_marketing_consent_dated``). Агар профил рост ба
    ``plan_bulk`` дода мешуд, ``getattr(item, "marketing_consent", False)``
    ҳамеша ``False`` мешуд ва ҲАР эълони маркетингӣ хомӯшона ба сифр мерасид —
    камбудии аз ҳама бадтар, зеро он мисли «қоида кор мекунад» менамояд.

    Иловаи ``marketing_consent`` ба худи ``CustomerProfile`` роҳи дигар мебуд,
    вале он PII/розигиро дар ду ҷадвал такрор мекард — маҳз он чизе, ки
    ``models_customer`` дар docstring-и худ манъ мекунад.

    ``customer_id``/``customer_number`` барои UI ва аудит ҳастанд ва PII
    НЕСТАНД (``CustomerProfile.__str__`` низ маҳз рақамро медиҳад).
    """

    user_id: str
    email: str = ""
    primary_phone: str = ""
    marketing_consent: bool = False
    consent_at: Any = None
    customer_id: str = ""
    customer_number: str = ""


def _scope_pk(value: Any) -> Any:
    """Модел ё идентификатор → идентификатор; ``None`` бетағйир мемонад."""
    if value is None:
        return None
    return getattr(value, "pk", value)


def _validated_choice_list(
    values: Sequence[str], *, allowed: Iterable[str], field: str
) -> tuple[str, ...]:
    """Рӯйхати додашударо ба маҷмӯи ИҶОЗАТДОДАШУДА мебандад, вагарна 400.

    *** ЧАРО ҚИМАТИ НОМАЪЛУМ РАД МЕШАВАД, НА НОДИДА ГИРИФТА ***

    Ҳамон қоидаи коммити «reject unknown filter values in the register and
    search» (Phase 13). Филтри хомӯшона қабулшуда ду сарнавишти зид дорад ва
    ҳарду бад:

    * қимати имлояш нодуруст (``bayer`` ба ҷои ``buyer``) ба ҳеҷ сатр рост
      намеояд — маркетолог рӯйхати ХОЛӢ мебинад ва фикр мекунад «дар ин лоиҳа
      харидор нест», дар ҳоле ки садто ҳаст;
    * рӯйхати ХОЛӢ (``roles=[]``) ба ``role__in=[]`` мегузарад ва ҳамон
      рӯйхати холиро БЕ ХАТО медиҳад — яъне «ба ҳеҷ кас нафирист» ҳамчун
      муваффақият сабт мешавад.

    Ҳарду ҳолат бесадоянд ва танҳо аз шикоят маълум мешаванд, бинобар ин ин ҷо
    истиснои ОШКОР бо рӯйхати қиматҳои иҷозатдодашуда партофта мешавад — то
    даъваткунанда кӯр-кӯрона такрор накунад.
    """
    allowed_set = {str(item) for item in allowed}
    cleaned = tuple(str(item) for item in values)
    if not cleaned:
        raise err.ValidationError(
            "Рӯйхати холӣ қабул намешавад: ҳадди ақал як қимат нишон диҳед.",
            details={"field": field, "allowed": sorted(allowed_set)},
        )
    unknown = sorted(set(cleaned) - allowed_set)
    if unknown:
        raise err.ValidationError(
            "Қимати номаълум дар филтр.",
            details={"field": field, "unknown": unknown, "allowed": sorted(allowed_set)},
        )
    return cleaned


def customer_recipients(
    *,
    company,
    project: Any = None,
    building: Any = None,
    unit: Any = None,
    roles: Sequence[str] | None = None,
    link_statuses: Sequence[str] | None = None,
) -> list[CustomerRecipient]:
    """Харидорони як лоиҳа/бино/объект — тайёр барои ``plan_bulk``.

    *** ЧАРО ДОИРА ҲАТМӢ АСТ ***

    Ҳадди ақал яке аз ``project``/``building``/``unit`` бояд дода шавад.
    Даъвати бе доира маънои «ба ҳамаи харидорони ширкат» дошт — маҳз ҳамон
    хатои «филтрро фаромӯш кардам», ки docstring-и модул онро хатари
    бебозгашти рақами як меномад. Ҳадди fan-out онро КАМ мекунад, вале
    намебандад: дар ширкати хурд 300 харидор аз ҳад намегузарад ва эълони
    «танҳо ба бинои А» бесадо ба ҳама мерасид. Аз ин рӯ доира дар қабати
    ИНТИХОБ талаб карда мешавад, на дар UI.

    *** КӢ БА РӮЙХАТ МЕАФТАД ***

    Ҳар панҷ шарт ҲАМЗАМОН:

    1. алоқаи муштарӣ↔объект дар ҳамин ширкат (``company_id``) — изолятсия;
    2. алоқа ФАЪОЛ аст (``ACTIVE_PROPERTY_STATUSES``: ҳама ба ҷуз
       ``cancelled``) ва нақши он харидорӣ аст (``buyer``/``co_buyer``);
    3. профили муштарӣ ЗИНДА ва ``portal_status`` фаъол аст;
    4. муштарӣ ҳисоби корбар дорад (``user_id``) — бе он сатри огоҳинома
       умуман сохта намешавад;
    5. муштарӣ такрор намешавад: як харидор метавонад дар ҳамон лоиҳа панҷ
       квартира дошта бошад ва панҷ паёми якхела гирад.

    ``AUTHORIZED_PERSON``/``FUTURE_OWNER`` пешфарз БЕРУН мемонанд: ваколатнома
    ва «эгаи оянда» харидор нестанд ва эълони тиҷоратӣ ба онҳо асос надорад.
    Даъваткунанда метавонад ``roles``-ро ошкоро васеъ кунад — қарор дар як ҷо
    ва НАМОЁН мемонад.

    *** ЧАРО ҲАДД ИН ҶО ҲАМ САНҶИДА МЕШАВАД ***

    ``plan_bulk`` худаш ``_check_limits`` дорад, вале он ПАС аз материализатсияи
    рӯйхат кор мекунад. Пурсиши лоиҳаи калон метавонад даҳҳо ҳазор сатр
    баргардонад ва хотираро пеш аз расидан ба ҳад бихӯрад. Ин ҷо аввал
    ``COUNT(DISTINCT customer)`` меравад — як пурсиши индексдор — ва ҳад бо
    рақами ВОҚЕӢ (на бо рақами буридашуда) партофта мешавад.

    *** ЧАРО ``roles``/``link_statuses`` ВАЛИДАТСИЯ МЕШАВАНД (Phase 16) ***

    То ин ислоҳ ҳар ду параметр ҳар сатри ихтиёриро қабул мекарданд ва рост ба
    ``role__in``/``status__in`` мерафтанд. Ду оқибат:

    * ``link_statuses=["cancelled"]`` инварианти «танҳо алоқаи ФАЪОЛ»-и ҳамин
      docstring-ро мешикаст — эълони тиҷоратӣ ба одаме мерафт, ки шартномаро
      маҳз БЕКОР кардааст;
    * ``roles=[]`` рӯйхати холиро БЕ хато медод.

    Акнун ``roles`` ба ``PropertyRole.values`` ва ``link_statuses`` ба
    ``ACTIVE_PROPERTY_STATUSES`` баста шудаанд. ``cancelled`` қасдан БЕРУН аст:
    он қимати мавҷуди ``PropertyLinkStatus`` мебошад, вале дар ин ҷо иҷозат
    додани он на «васеъ кардани филтр», балки бекор кардани худи инварианти
    аудитория аст. Хато рӯйхати иҷозатдодашударо мебарад — ниг.
    ``_validated_choice_list``.

    *** ЧАРО ИН ҶО, НА ТАНҲО ДАР SERIALIZER ***

    ``customer_recipients`` аз view, аз вазифаи Celery ва аз shell даъват
    мешавад. Санҷиши танҳо дар қабати HTTP маънои онро дошт, ки ҳамон хатои
    имло аз роҳи автоматизатсия бесадо мегузарад.
    """
    from apps.portal.models_customer import ACTIVE_PORTAL_STATUSES
    from apps.portal.models_property import (
        ACTIVE_PROPERTY_STATUSES,
        CustomerProperty,
        PropertyRole,
    )

    company_id = _scope_pk(company)
    scope = {
        "project_id": _scope_pk(project),
        "unit__building_id": _scope_pk(building),
        "unit_id": _scope_pk(unit),
    }
    scope = {key: value for key, value in scope.items() if value is not None}
    if not scope:
        raise err.ValidationError(
            "Эълон бе доира фиристода намешавад: лоиҳа, бино ё объектро нишон диҳед.",
            details={"required_one_of": ["project", "building", "unit"]},
        )

    wanted_roles = (
        _validated_choice_list(roles, allowed=PropertyRole.values, field="roles")
        if roles is not None
        else (PropertyRole.BUYER, PropertyRole.CO_BUYER)
    )
    wanted_statuses = (
        _validated_choice_list(
            link_statuses, allowed=ACTIVE_PROPERTY_STATUSES, field="link_statuses"
        )
        if link_statuses is not None
        else tuple(sorted(ACTIVE_PROPERTY_STATUSES))
    )

    links = CustomerProperty.objects.filter(
        company_id=company_id,
        status__in=list(wanted_statuses),
        role__in=list(wanted_roles),
        # Изолятсия ДУ ҷо: ҳам худи алоқа, ҳам профил. Такрор қасдан аст —
        # алоқа денормализатсияи ``unit.project``-ро дорад ва як сатри вайрони
        # воридотӣ метавонад ба профили ширкати дигар ишора кунад.
        customer__company_id=company_id,
        customer__deleted_at__isnull=True,
        customer__portal_status__in=sorted(ACTIVE_PORTAL_STATUSES),
        customer__user_id__isnull=False,
        **scope,
    )

    _check_limits(company_id=company_id, requested=links.values("customer_id").distinct().count())

    seen: set[str] = set()
    recipients: list[CustomerRecipient] = []
    rows = links.select_related("customer", "customer__contact").order_by(
        "customer__customer_number", "created_at"
    )
    for link in rows.iterator():
        customer = link.customer
        key = str(customer.pk)
        if key in seen:
            continue
        seen.add(key)
        contact = customer.contact
        recipients.append(
            CustomerRecipient(
                user_id=str(customer.user_id),
                email=normalize_email(contact.email or ""),
                primary_phone=normalize_phone(contact.primary_phone or ""),
                marketing_consent=bool(contact.marketing_consent),
                consent_at=contact.consent_at,
                customer_id=key,
                customer_number=customer.customer_number,
            )
        )
    log.info(
        "message_bulk_customer_audience",
        extra={
            "event": "message_bulk_customer_audience",
            "company_id": str(company_id),
            "scope": sorted(scope),
            "recipients": len(recipients),
        },
    )
    return recipients


# =============================================================================
# План
# =============================================================================
def _plan_cache_key(plan_id: str) -> str:
    return f"notifications:bulk_plan:{plan_id}"


def _plan_ttl() -> int:
    return _setting("BULK_PLAN_TTL_SECONDS", DEFAULT_PLAN_TTL_SECONDS)


def load_plan(plan_id: str) -> BulkPlan | None:
    """Плани захирашуда ё ``None`` (мӯҳлаташ гузашт / вуҷуд надошт)."""
    payload = cache.get(_plan_cache_key(str(plan_id)))
    if not payload:
        return None
    return BulkPlan.from_payload(payload)


def plan_bulk(*, company, recipients: Iterable[Any], template: Any, actor: Any = None) -> BulkPlan:
    """Пешнамоиши ҲАТМӢ пеш аз фиристодан.

    Ҳеҷ сатр навишта намешавад ва ҳеҷ паём намеравад — танҳо рақамҳо ҳисоб ва
    план захира мешавад. UI бояд маҳз ҳамин рақамҳоро нишон диҳад: «1 240
    мегиранд, 83 розигӣ надодаанд, 12 хомӯш кардаанд, 40 то соати 07:00
    интизор мешаванд».

    ``actor`` танҳо барои журнал аст — ҳуқуқ дар қабати view санҷида мешавад
    (``message.send``), на ин ҷо: сервис аз HTTP мустақил мемонад ва вазифаи
    даврӣ низ онро даъват карда метавонад.
    """
    definition = _resolve_template(template)
    targets = tuple(_target_of(item) for item in recipients)
    company_id = getattr(company, "pk", company)
    _check_limits(company_id=company_id, requested=len(targets))

    customized = customized_user_ids(
        company_id=company_id,
        notification_type=notification_type_for(definition.code),
        user_ids=[target.user_id for target in targets],
    )
    decisions = [
        _decide(company=company, template=definition, target=target, customized=customized)
        for target in targets
    ]
    counts = {
        Outcome.ALLOWED: 0,
        Outcome.BLOCKED_CONSENT: 0,
        Outcome.BLOCKED_PREFERENCE: 0,
        Outcome.DEFERRED: 0,
    }
    for decision in decisions:
        counts[decision.outcome] = counts.get(decision.outcome, 0) + 1

    plan = BulkPlan(
        plan_id=str(uuid.uuid4()),
        company_id=str(company_id),
        template_code=definition.code,
        notification_type=notification_type_for(definition.code),
        total=len(targets),
        allowed=counts[Outcome.ALLOWED],
        blocked_by_consent=counts[Outcome.BLOCKED_CONSENT],
        blocked_by_preference=counts[Outcome.BLOCKED_PREFERENCE],
        deferred=counts[Outcome.DEFERRED],
        sample=tuple(decision.as_payload() for decision in decisions[:SAMPLE_SIZE]),
        targets=targets,
        created_at=timezone.now().isoformat(),
    )
    cache.set(_plan_cache_key(plan.plan_id), plan.as_payload(), _plan_ttl())
    log.info(
        "message_bulk_planned",
        extra={
            "event": "message_bulk_planned",
            "plan_id": plan.plan_id,
            "company_id": str(company_id),
            "template_code": definition.code,
            "total": plan.total,
            "allowed": plan.allowed,
        },
    )
    return plan


def plan_announcement(
    *,
    company,
    template: Any,
    project: Any = None,
    building: Any = None,
    unit: Any = None,
    roles: Sequence[str] | None = None,
    link_statuses: Sequence[str] | None = None,
    actor: Any = None,
) -> BulkPlan:
    """Пешнамоиши ЭЪЛОН ба харидорони як доира — аудитория + план дар як даъват.

    *** ЧАРО ИН ФУНКСИЯ ЛОЗИМ АСТ (масъалаи 3) ***

    ``customer_recipients`` танҳо ба саволи «кӣ дар ин доира аст» ҷавоб медиҳад
    ва ``plan_bulk`` ҳар қолабро қабул мекунад. Байни ин ду ҳеҷ чиз аудиторияи
    ХАРИДОРонро ба категорияи ``marketing`` намебаст — яъне корманд метавонист
    қолаби ТРАНЗАКСИОНИРО интихоб кунад ва эълони тиҷоратиро ба ҳамаи
    харидорон бе ягон санҷиши ``MarketingOptOut`` фиристад. Роҳ ошкор буд:
    ``_consent_denial`` барои қолаби ғайримаркетингӣ ФАВРАН ``""``
    бармегардонад, ва ҳеҷ хатогӣ, ҳеҷ сатри журнал ин гузаришро намедид.

    Қоидаи доимии лоиҳа — «ҳеҷ marketing ба гирандаи obuna-бекоркарда» — танҳо
    он вақт кор мекунад, ки худи АУДИТОРИЯ категорияро талаб кунад. Маҳз ин ҷо
    ҳамон талаб гузошта шудааст.

    *** ЧАРО ДАР СЕРВИС, НА ДАР VIEW ***

    View ягона даъваткунанда нест: эълон метавонад аз вазифаи даврӣ («кор ба
    охир расид — ба харидорони ҳамин бино хабар деҳ») ё аз автоматизатсия ояд.
    Қоидаи дар ``views_bulk`` гузошташуда маҳз он роҳҳоро кушода мегузошт.

    *** ЧАРО ИЗОЛЯТСИЯИ TENANT ИН ҶО 404 НАМЕДИҲАД ***

    Ин функсия ``project``/``building``/``unit``-и АЛЛАКАЙ ҳалшударо мегирад.
    Саволи «оё ин лоиҳа аз они ин ширкат аст?» дар қабати view ҳал мешавад
    (``views_bulk._resolve_scope``), зеро маҳз он ҷо идентификатори ХОМИ мизоҷ
    меояд. Ин ҷо филтри ``company_id`` ҳимояи ДУЮМ мемонад: ҳатто объекти
    бегонаи аз shell додашуда рӯйхати холӣ медиҳад, на сатри ширкати дигар.
    """
    definition = _resolve_template(template)
    if getattr(definition, "category", "") != TemplateCategory.MARKETING:
        from .templates import templates_for_category

        raise err.ValidationError(
            "Эълон ба харидорон танҳо бо қолаби маркетингӣ фиристода мешавад.",
            details={
                "template_code": definition.code,
                "category": definition.category,
                "expected_category": TemplateCategory.MARKETING,
                "marketing_templates": list(templates_for_category(TemplateCategory.MARKETING)),
            },
        )
    recipients = customer_recipients(
        company=company,
        project=project,
        building=building,
        unit=unit,
        roles=roles,
        link_statuses=link_statuses,
    )
    return plan_bulk(company=company, recipients=recipients, template=definition, actor=actor)


# =============================================================================
# Иҷро
# =============================================================================
def _claim(plan: BulkPlan, actor: Any) -> tuple[Any, BulkResult | None]:
    """Калиди ИДЕМПОТЕНТИИ БАЗА барои иҷрои ин план.

    *** ЧАРО САТҲИ БАЗА, НА ТАНҲО ``@idempotent``-и view ***

    Декоратори view танҳо дархостҳои HTTP-ро бо ``Idempotency-Key``-и мизоҷ
    мепӯшонад. Вале ``execute_bulk`` метавонад аз вазифаи Celery, аз автоматизатсия
    ё аз shell даъват шавад — ва маҳз он ҷо такрор аз ҳама эҳтимолтар аст
    (``acks_late`` + куштани worker = такрори кафолатнок). Калид дар БАЗА ягона
    чизест, ки ҳамаи ин роҳҳоро дар бар мегирад.

    ``IdempotencyRecord``-и мавҷуда истифода мешавад, на ҷадвали нав: он маҳз
    барои ҳамин сохта шудааст, ``uq_idempotency_company_scope_key`` дорад ва
    ``cleanup_idempotency_records`` онро худаш тоза мекунад.
    """
    from apps.common.models import IdempotencyRecord

    expires_at = timezone.now() + dt.timedelta(
        seconds=int(getattr(settings, "IDEMPOTENCY_TTL_SECONDS", 86_400))
    )
    try:
        with transaction.atomic():
            record = IdempotencyRecord.objects.create(
                company_id=plan.company_id,
                user=actor if getattr(actor, "pk", None) else None,
                key=plan.plan_id,
                scope=IDEMPOTENCY_SCOPE,
                method="TASK",
                request_hash=plan.fingerprint(),
                expires_at=expires_at,
            )
    except IntegrityError:
        existing = IdempotencyRecord.objects.filter(
            company_id=plan.company_id, scope=IDEMPOTENCY_SCOPE, key=plan.plan_id
        ).first()
        if existing is None:  # pragma: no cover — мусобиқа гумшуд, баъд сатр рафт
            raise err.Conflict(code="idempotency_in_progress", http_status=409) from None
        if existing.status == IdempotencyRecord.Status.IN_PROGRESS:
            # Иҷрои дигар маҳз ҳозир кор мекунад. Ин ҶАВОБИ ДУРУСТ аст, на
            # камбудӣ: ду worker набояд як партияро дучанд кунанд.
            raise err.Conflict(
                "Иҷрои ин партия ҳоло дар ҷараён аст.",
                code="idempotency_in_progress",
                http_status=409,
            ) from None
        return existing, BulkResult.from_payload(
            existing.response_body or {}, already_executed=True
        )
    return record, None


def _eligible_user_ids(*, company_id: Any, user_ids: Sequence[str]) -> set[str]:
    """Танҳо узвҳои ФАЪОЛИ ҳамон ширкат — ҳимояи изолятсияи tenant.

    Ҳамон далели ``tasks_maintenance.recipients_by_id``: рӯйхати гирандагон
    метавонад аз содирот, аз воридот ё аз плани як соат пеш омада бошад ва дар
    он корманде бошад, ки аллакай аз ширкат рафтааст. Фиристодани паёми ширкат
    ба чунин ҳисоб ихроҷи маълумот аз tenant мебуд.
    """
    from apps.memberships.models import Membership

    if not user_ids:
        return set()
    rows = Membership.objects.filter(
        company_id=company_id, user_id__in=list(user_ids), status=Membership.Status.ACTIVE
    ).values_list("user_id", flat=True)
    return {str(value) for value in rows}


def _dedupe_key(plan_id: str, user_id: str) -> str:
    """Калиди дедупликатсияи як сатр — ҳимояи ДУЮМИ такрор.

    ``IdempotencyRecord`` иҷрои пурраро мебандад, вале иҷрои НИМКОРА (worker
    дар мобайни батчи сеюм кушта шуд) сатри худро озод мекунад, то такрор
    имконпазир бошад. Маҳз он вақт ин калид кор мекунад: сатрҳои аллакай
    сохташуда дубора сохта намешаванд ва такрор аз ҷои қатъшуда давом мекунад.

    Имлои ``dedupe_key`` КАНОНӢ аст — ниг. ``services.DEDUPE_FIELD``.
    """
    return f"bulk:{plan_id}:{user_id}"


def _existing_keys(*, company_id: Any, keys: Sequence[str]) -> set[str]:
    """Кадом калидҳои ин батч аллакай дар база ҳастанд — ЯК пурсиш."""
    if not keys:
        return set()
    rows = Notification.all_objects.filter(
        company_id=company_id, **{f"data__{notifications.DEDUPE_FIELD}__in": list(keys)}
    ).values_list(f"data__{notifications.DEDUPE_FIELD}", flat=True)
    return {str(value) for value in rows}


def execute_bulk(*, plan_id: str, actor: Any = None) -> BulkResult:
    """Планро иҷро мекунад — идемпотент, порча-порча ва бо санҷиши АЗ НАВ.

    Тартиби қадамҳо ва сабаби ҳар яке:

    1. **План хонда мешавад.** Набудани он хато аст, на «ҳама чизро фирист»:
       план мӯҳлат дорад ва рӯйхати кӯҳна метавонад аллакай нодуруст бошад.
    2. **Калиди базавии идемпотентӣ гирифта мешавад** — ниг. ``_claim``.
    3. **Ҳадди соатӣ АЗ НАВ санҷида мешавад.** Байни план ва иҷро партияи
       дигар метавонист рафта бошад.
    4. **Узвияти фаъол санҷида мешавад** — ҳимояи изолятсияи tenant.
    5. **Розигӣ ва дарвоза АЗ НАВ мегузаранд** — муҳимтарин қадам, ниг.
       docstring-и модул.
    6. **``bulk_create`` порча-порча** (``BULK_BATCH_SIZE``), бо санҷиши
       калиди дедупликатсия дар ҳар порча.
    7. **Каналҳои берунӣ ПАС АЗ commit партофта мешаванд.** ``on_commit``
       ҳатмист: task метавонад пеш аз commit-и сатр иҷро шавад ва
       ``Notification`` -ро наёбад — ҳамон далели ``send_email_after_commit``.
       Ва маҳз ``send_notification`` (на ин ҷо) соатҳои хомӯширо иҷро мекунад,
       бинобар ин мантиқи таъхир ду нусха надорад.
    8. **Аудит бо рақами ВОҚЕӢ**, на бо рақами план.
    """
    from apps.audit import services as audit
    from apps.companies.models import Company

    plan = load_plan(plan_id)
    if plan is None:
        raise err.MessageNotFound(
            "Плани фиристодан ёфт нашуд ё мӯҳлаташ гузашт.",
            details={"plan_id": str(plan_id)},
        )

    record, replayed = _claim(plan, actor)
    if replayed is not None:
        return replayed

    company = Company.objects.filter(pk=plan.company_id).first()
    if company is None:  # pragma: no cover — ширкат байни план ва иҷро нест шуд
        _release(record)
        raise err.MessageNotFound(details={"plan_id": plan.plan_id})

    template = _resolve_template(plan.template_code)
    try:
        result = _run(plan=plan, company=company, template=template)
    except Exception:
        # Сабти идемпотентӣ озод мешавад, вагарна нокомии нимкора партияро
        # АБАДӢ мебаст: такрор ``idempotency_in_progress`` мегирифт ва ҳеҷ кас
        # наметавонист онро ба охир расонад. Калиди дедупликатсияи ҳар сатр
        # (``_dedupe_key``) такрори сатрҳои аллакай сохташударо мебандад.
        _release(record)
        raise

    _complete(record, result)
    audit.record(
        "message.bulk_sent",
        company=company,
        actor=actor,
        entity_type="message_bulk",
        entity_id=plan.plan_id,
        entity_label=plan.template_code,
        new_values=result.as_payload(),
        reason="Фиристодани оммавии паём",
        source="api" if actor is not None else "system",
        metadata={"template_code": plan.template_code, "planned_total": plan.total},
    )
    log.info(
        "message_bulk_executed",
        extra={
            "event": "message_bulk_executed",
            "plan_id": plan.plan_id,
            "company_id": str(plan.company_id),
            # 【ЧАРО КАЛИДҲО ИН ҶО ДАСТӢ НАВИШТА МЕШАВАНД】
            # ``as_payload()`` калиди ``created`` дорад, ва ``created``
            # майдони ЗАХИРАШУДАИ ``logging.LogRecord`` аст (вақти сохта
            # шудани сабт). Пахши луғат ба ``extra`` дар ин ҳолат
            # ``KeyError: Attempt to overwrite 'created'`` медиҳад — яъне
            # худи журнал амалро меафтонд. Номҳо қасдан пешванд гирифтанд.
            "rows_created": result.created,
            "rows_blocked_consent": result.blocked_by_consent,
            "rows_blocked_preference": result.blocked_by_preference,
            "rows_not_eligible": result.not_eligible,
            "rows_duplicate": result.duplicates,
        },
    )
    return result


def _run(*, plan: BulkPlan, company: Any, template: Any) -> BulkResult:
    """Ҳастаи иҷро — ниг. ``execute_bulk`` барои тартиби қадамҳо."""
    targets = list(plan.targets)
    user_ids = [target.user_id for target in targets]
    _check_limits(company_id=plan.company_id, requested=len(targets))
    eligible = _eligible_user_ids(company_id=plan.company_id, user_ids=user_ids)
    # Ҳамон прифетчи плана — вагарна иҷро ба ҲАР гиранда як пурсиши танзимот
    # мезад ва мо камбудии ``INSERT``-и сатриро танҳо ба ``SELECT``-и сатрӣ
    # иваз мекардем.
    customized = customized_user_ids(
        company_id=plan.company_id,
        notification_type=plan.notification_type,
        user_ids=user_ids,
    )

    blocked_consent = 0
    blocked_preference = 0
    not_eligible = 0
    approved: list[_Target] = []
    for target in targets:
        if target.user_id not in eligible:
            # На «рад аз рӯи танзимот»: ин одам умуман дигар узви ин ширкат
            # нест. Ҳисобкунаки ҶУДО лозим аст, вагарна ҳисоботи ҳуқуқӣ
            # (чанд нафар аз рӯи розигӣ рад шуданд) рақами нодуруст медод.
            not_eligible += 1
            continue
        decision = _decide(company=company, template=template, target=target, customized=customized)
        if decision.outcome == Outcome.BLOCKED_CONSENT:
            blocked_consent += 1
            continue
        if decision.outcome == Outcome.BLOCKED_PREFERENCE:
            blocked_preference += 1
            continue
        approved.append(target)

    created, duplicates = _create_rows(
        plan=plan, company=company, template=template, targets=approved
    )
    return BulkResult(
        plan_id=plan.plan_id,
        created=created,
        blocked_by_consent=blocked_consent,
        blocked_by_preference=blocked_preference,
        not_eligible=not_eligible,
        duplicates=duplicates,
    )


def _create_rows(
    *, plan: BulkPlan, company: Any, template: Any, targets: list[_Target]
) -> tuple[int, int]:
    """``bulk_create`` порча-порча + партофтани каналҳо пас аз commit."""
    from apps.accounts.models import User

    if not targets:
        return 0, 0
    size = max(1, _setting("BULK_BATCH_SIZE", DEFAULT_BATCH_SIZE))
    # 【ЧАРО МАТН АКНУН ЯК БОР БАРОИ ТАМОМИ ПАРТИЯ RENDER НАМЕШАВАД】
    # Партия ба ҳазор гирандаи ЯК ширкат меравад, вале забони онҳо як нест:
    # ``User.preferred_language`` интихоби ШАХСИИ ҳар кас аст. Як ``subject``
    # барои тамоми партия маънои онро дошт, ки харидори русзабон сатри тоҷикӣ
    # мегирад — ва маҳз ин сатр ба ``Notification.title``-и кабинети ӯ менишинад.
    #
    # Хароҷот СИФР аст: ``rendered`` матнро барои ҳар ЗАБОН як бор месозад,
    # яъне ҳадди аксар се ``format_map`` барои тамоми партия, на ҳазор.
    #
    # 【ЧАРО ``CustomerProfile`` ХОНДА НАМЕШАВАД】``_Target`` танҳо ``user_id``
    # ва ``email`` мебарад, ва ``User.preferred_language`` дар занҷир БОЛОТАР
    # аст (ниг. ``locale_for_recipient``). Яъне карточкаи муштарӣ танҳо он гоҳ
    # чизе медод, ки худи корбар хомӯш бошад — ва он ``NOT NULL`` бо пешфарзи
    # ``tg`` аст. Як ``SELECT``-и иловагӣ барои ҳар порча ҳеҷ натиҷаи дигар
    # намедод.
    rendered: dict[str, tuple[str, str]] = {}

    def _texts(user: Any) -> tuple[str, str]:
        code = locale_for_recipient(user=user, company=company)
        if code not in rendered:
            rendered[code] = _render(template, code)
        return rendered[code]

    channels = tuple(getattr(template, "channels", ()) or ())
    unsubscribe = _unsubscribe_urls(company=company, template=template, targets=targets)
    created = 0
    duplicates = 0

    for start in range(0, len(targets), size):
        chunk = targets[start : start + size]
        keys = {target.user_id: _dedupe_key(plan.plan_id, target.user_id) for target in chunk}
        already = _existing_keys(company_id=plan.company_id, keys=list(keys.values()))
        fresh = [target for target in chunk if keys[target.user_id] not in already]
        duplicates += len(chunk) - len(fresh)
        if not fresh:
            continue
        users = {
            str(user.pk): user
            for user in User.objects.filter(pk__in=[target.user_id for target in fresh])
        }
        rows = []
        for target in fresh:
            user = users.get(target.user_id)
            if user is None:  # pragma: no cover — корбар байни план ва иҷро ҳазф шуд
                continue
            payload: dict[str, Any] = {
                notifications.DEDUPE_FIELD: keys[target.user_id],
                "bulk_plan_id": plan.plan_id,
                "template_code": plan.template_code,
                # Ҳамон категорияе, ки ``_channel_decision`` истифода бурд —
                # то даъвати дуюми дарвоза дар worker ҳамон қарорро гирад.
                gate.CATEGORY_DATA_KEY: _gate_category(template),
            }
            # 【ЧАРО КОНТЕКСТ ДАР ХУДИ САТР МЕНИШИНАД】
            # ``services_delivery._email_payload`` матни мактубро аз
            # ``data["template_code"]`` + ``data["template_context"]`` АЗ НАВ
            # render мекунад — яъне ин ягона роҳест, ки истиноди ШАХСИИ ҳар
            # гиранда ба мактуби ӯ мерасад. ``title``/``body``-и умумӣ бошад
            # бетағйир мемонанд ва ҳеҷ маълумоти шахсиро такрор намекунанд.
            url = unsubscribe.get(target.email, "")
            if url:
                payload["template_context"] = {templates.UNSUBSCRIBE_CONTEXT_KEY: url}
            subject, body = _texts(user)
            rows.append(
                Notification(
                    company=company,
                    recipient=user,
                    type=plan.notification_type,
                    title=subject,
                    body=body,
                    data=payload,
                )
            )
        if not rows:
            continue
        # ЯК ``INSERT`` барои тамоми порча — ниг. docstring-и ``notify_many``.
        Notification.objects.bulk_create(rows, batch_size=size)
        notifications.push_realtime_many(rows)
        created += len(rows)
        _dispatch_channels(rows, channels, marketing=_is_marketing(template))
    return created, duplicates


def _is_marketing(template: Any) -> bool:
    return getattr(template, "category", "") == TemplateCategory.MARKETING


def _unsubscribe_urls(*, company, template: Any, targets: list[_Target]) -> dict[str, str]:
    """Истиноди бекоркунӣ барои ҳар гиранда — танҳо барои қолаби МАРКЕТИНГӢ.

    Қолаби ТРАНЗАКСИОНӢ (ҳисобнома, рамз) истинод намегирад ва набояд гирад:
    «бекор кардани обуна»-и ҳисобнома маънои надорад ва танҳо сатри
    ``MarketingOptOut``-и бемаъно месохт.
    """
    if not _is_marketing(template):
        return {}
    return consent.unsubscribe_urls_for(
        company=company,
        emails=[target.email for target in targets if target.email],
        source="bulk_announcement",
    )


def _render(template: Any, locale: str) -> tuple[str, str]:
    """Матни партия аз реестри ЯГОНАИ қолаб — бо забони ГИРАНДА."""
    from .templates import render_email

    return render_email(template.code, {}, locale=locale)


def _has_unsubscribe_link(row: Any) -> bool:
    """Оё сатр истиноди ВОҚЕИИ бекоркуниро мебарад."""
    data = row.data if isinstance(getattr(row, "data", None), dict) else {}
    context = data.get("template_context")
    if not isinstance(context, dict):
        return False
    return bool(str(context.get(templates.UNSUBSCRIBE_CONTEXT_KEY) or "").strip())


def _dispatch_channels(
    rows: Sequence[Any], channels: Sequence[str], *, marketing: bool = False
) -> None:
    """Каналҳои беруниро ПАС АЗ commit ба навбат мегузорад.

    ``in_app`` ин ҷо НЕСТ: сатри огоҳинома аллакай сохта шуд ва пахши зинда
    рафт — партофтани task барои он танҳо як сатри ``DeliveryAttempt``-и
    иловагӣ медод ва ҳеҷ кори нав намекард.

    *** ДАРВОЗАИ ОХИРИНИ ҲУҚУҚӢ (Phase 19) ***

    Мактуби МАРКЕТИНГӢ бе истиноди кории «бекор кардани обуна» ҲЕҶ ГОҲ
    фиристода намешавад. Ин на такрори санҷиши ``render_email``, балки зинаи
    дигар аст: он ҷо матн сохта мешавад, ин ҷо қарори ФИРИСТОДАН гирифта
    мешавад. Агар танзимоти асоси истинод вайрон бошад, гиранда сатри in-app-и
    худро мегирад ва ҳеҷ мактуби ғайриқонунӣ намеравад — ҳолати намоён ва
    барқароршаванда, на вайронкунии хомӯш.
    """
    external = [channel for channel in channels if channel != gate.Channel.IN_APP]
    if not external:
        return
    if marketing:
        eligible = [row for row in rows if _has_unsubscribe_link(row)]
        skipped = len(rows) - len(eligible)
        if skipped:
            log.warning(
                "message_bulk_email_skipped_without_unsubscribe",
                extra={
                    "event": "message_bulk_email_skipped_without_unsubscribe",
                    "skipped_rows": skipped,
                },
            )
        rows = eligible
        if not rows:
            return
    ids = [str(row.pk) for row in rows]

    def _enqueue() -> None:
        from .tasks import send_notification

        for notification_id in ids:
            for channel in external:
                try:
                    send_notification.apply_async(args=[notification_id, channel])
                except Exception:  # pragma: no cover — брокер дастнорас
                    log.warning(
                        "message_bulk_enqueue_failed",
                        extra={"notification_id": notification_id, "channel": channel},
                    )

    transaction.on_commit(_enqueue)


def _release(record: Any) -> None:
    """Сабти идемпотентиро мебарорад — ниг. ``execute_bulk``."""
    try:
        record.delete()
    except Exception:  # pragma: no cover — сатр аллакай нест
        log.warning("message_bulk_claim_release_failed", extra={"key": str(record.key)})


def _complete(record: Any, result: BulkResult) -> None:
    from apps.common.models import IdempotencyRecord

    record.status = IdempotencyRecord.Status.COMPLETED
    record.response_code = 200
    record.response_body = result.as_payload()
    record.completed_at = timezone.now()
    record.save(
        update_fields=["status", "response_code", "response_body", "completed_at", "updated_at"]
    )
