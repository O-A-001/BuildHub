"""Реестри ЯГОНАИ қолабҳои паём (Phase 14, §W0-B).

*** ЧАРО ИН ФАЙЛ КӮЧОНИДА ШУД, НА АЗ НАВ НАВИШТА ***

Реестри қолаб дар лоиҳа АЛЛАКАЙ буд: ``apps/subscriptions/services_email.py``
(Phase 11.21) — ҳашт қолаби биллинг, ``render_email``, ``send_email``,
``send_email_after_commit`` ва ``_SafeContext``. Phase 14 ба ҳамон чиз ниёз
дорад, вале барои паёми корӣ (message/automation), на барои биллинг.

Ду роҳи имконпазир буд ва ҳарду санҷида шуданд:

1. **``apps.notifications`` аз ``apps.subscriptions`` import кунад.** РАД ШУД.
   Ин қабати ИРТИБОТро (ҳастаи система, ки ҳамаи 12 домен онро даъват
   мекунанд) ба аппи БИЛЛИНГ вобаста мекард. Пас аз он ҳар нусхаи BuildHub бе
   модули обуна — ва ҳар тести воҳидии огоҳинома — маҷбур мешуд ҷадвалҳои
   ``subscriptions``-ро бор кунад. Самти вобастагӣ баръакс аст: биллинг
   МИЗОҶИ қабати иртибот аст.
2. **Реестр ба ``apps/notifications/templates.py`` кӯчонида шавад ва
   ``services_email`` онро re-export кунад.** ҚАБУЛ ШУД. Ҳашт коди биллинг ва
   ҳар се функсияи он БЕТАҒЙИР мемонанд (``services_email.render_email`` ҳамон
   тавр кор мекунад ва ``tests/test_saas_billing.py`` даст нахӯрд), вале
   манбаи ҳақиқат ЯКТО мешавад.

Реестри ДУЮМ сохта НАШУД — маҳз ҳамин доми асосии ин вазифа буд: ду луғати
қолаб маънои онро дошт, ки тағйири матни «пардохт қабул шуд» дар як ҷо ва
фаромӯш шудани он дар ҷои дигар ҳеҷ хатогӣ намедиҳад ва танҳо аз шикояти
муштарӣ маълум мешавад.

*** ЧАРО ҚОЛАБҲО ДАР КОД, НА ДАР БАЗА (қарори Phase 11.21 нигоҳ дошта шуд) ***

Ҳамон далели ``feature_registry``/``kpi_registry``: қолаб қисми КОД аст ва бо
код версия мешавад. Қолаби дар база маънои онро дошт, ки муҳити нав (тест, CI,
dev) мактубҳои ХОЛӢ мефиристад, то касе seed накунад — ва ин хатогӣ танҳо аз
шикояти муштарӣ маълум мешуд.

*** ДУ МАЙДОНИ НАВИ PHASE 14 ***

``TemplateDefinition.channels`` — қолаб барои КАДОМ каналҳо навишта шудааст.
Матни 400-аломата барои SMS қобили қабул нест ва бе ин майдон дарвозаи паём
маҷбур мешуд онро аз дарозии сатр «тахмин» кунад.

``TemplateDefinition.category`` — ``transactional`` ё ``marketing``. Ин майдон
барои ДАРВОЗАИ РОЗИГӢ ҲАТМИСТ (агенти дуюм, ``services_consent``): паёми
транзаксионӣ (ҳисобнома, рамзи тасдиқ, огоҳии мӯҳлат) розигии алоҳида ТАЛАБ
НАМЕКУНАД ва хомӯш кардани он мизоҷро аз маълумоти ҳаётан муҳим маҳрум
мекард; паёми маркетингӣ бе розигии ОШКОР умуман фиристода намешавад. Бе ин
майдон дарвоза маҷбур мешуд рӯйхати сахти кодҳоро дар худ нигоҳ дорад — яъне
реестри СЕЮМ.

Ҳамаи ҳашт қолаби биллинг ``transactional`` мебошанд: ҳар кадоми онҳо ба
ҳодисаи молиявии рухдода посух медиҳад, на ба таклифи фурӯш.

*** ҚОЛАБИ НӮҲУМ: ЧАРО ЭЪЛОНИ ПОРТАЛ ИН ҶО САБТ ШУД (Phase 16) ***

То ин мавҷ реестр АЙНАН ҳашт қолаби биллинг дошт ва ҳамаашон
``transactional`` буданд. Натиҷа хомӯш, вале вазнин буд: ``services_bulk``
розигии маркетингиро танҳо барои қолаби ``marketing`` месанҷад
(``_consent_denial`` барои ҳар қолаби дигар ФАВРАН ``""`` бармегардонад) —
яъне дар МАҲСУЛОТ ҳеҷ роҳе набуд, ки ин дарвоза умуман кор кунад. Ҳамаи
тестҳои розигӣ реестрро ``monkeypatch`` мекарданд, ва «дарвозаи розигӣ дур
зада намешавад» танҳо дар бораи қолаби САХТА гуфта мешуд.

``portal.announcement`` маҳз ҳамон қолаби ВОҚЕИИ маркетингӣ аст: «эълон ба
харидорони ин лоиҳа». Он ба ҳодисаи муомилаи ХУДИ гиранда посух намедиҳад
(кор ба охир мерасад, об хомӯш мешавад, тахфифи нав) — яъне аз рӯи таърифи
``TemplateCategory`` он маркетингист ва бе розигии ошкор намеравад.

Канали ``in_app`` дар он ҳаст ва ин ҚАСДАН: сатри огоҳинома дар кабинети
муштарӣ худи ТАҲВИЛи in-app аст, на «замима»-и мактуб. Бе он ``_channel_decision``
харидореро, ки почтаро хомӯш кардааст, ``blocked_preference`` мешумурд —
ҳатто агар ӯ ҳамон эълонро дар кабинет бо хушӣ мехонд.

*** БЕХАТАРӢ (қарори Phase 11.21 нигоҳ дошта шуд) ***

* ҳеҷ секрет, токен ё калиди API дар контекст ва дар лог нест — ``send_email``
  танҳо ``template_code`` ва ҳолати натиҷаро сабт мекунад, на гирандаро ва на
  матнро (email суроғаи шахсист, §PII);
* provider ҳамон ``django.core.mail`` аст (dev: Mailpit/console, тест:
  locmem). Ҳеҷ provider-и қалбакии «истеҳсолӣ» сохта намешавад;
* нокомии фиристодан ҲЕҶ ГОҲ амали кориро намепартояд: сервиси биллинг набояд
  аз сабаби SMTP-и хомӯш rollback шавад.
"""

from __future__ import annotations

import logging
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any, Final

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction

from .channels import ChannelCode

log = logging.getLogger("buildhub.notifications")

__all__ = [
    "BILLING_TEMPLATES",
    "KNOWN_TEMPLATES",
    "TEMPLATE_REGISTRY",
    "UNSUBSCRIBE_CONTEXT_KEY",
    "UNSUBSCRIBE_FOOTER",
    "EmailTemplate",
    "MessageTemplate",
    "TemplateCategory",
    "TemplateDefinition",
    "get_template",
    "is_known_template",
    "render_email",
    "send_email",
    "send_email_after_commit",
    "templates_for_category",
]


class TemplateCategory:
    """Ду категория — ва ҳамагӣ ду.

    Зинаи сеюм («хидматӣ», «системавӣ») қасдан вуҷуд надорад: дарвозаи розигӣ
    ба саволи БУЛӢ ҷавоб медиҳад — «оё барои ин паём розигии ошкор лозим
    аст?». Ҳар категорияи иловагӣ ҳамон саволро такрор мекард ва танҳо ҷои
    хатоеро месохт, ки паёми маркетингӣ ҳамчун «хидматӣ» тамға хӯрад ва аз
    дарвоза гузарад.
    """

    #: Посух ба ҳодисаи рухдода: ҳисобнома, рамз, огоҳии мӯҳлат, тағйири
    #: ҳолат. Розигии алоҳида талаб НАМЕКУНАД — хомӯш кардани он мизоҷро аз
    #: маълумоти ҳаётан муҳим маҳрум мекунад.
    TRANSACTIONAL: Final = "transactional"
    #: Таклиф, хабарнома, кампания. БЕ розигии ОШКОР фиристода намешавад.
    MARKETING: Final = "marketing"


class EmailTemplate:
    """Кодҳои устувори қолаб — ҳамон рӯйхати §11.21.

    Синф дар ``apps/subscriptions/services_email.py`` re-export мешавад ва
    даъваткунандагони мавҷуда (``services_billing``, ``services_subscription``,
    ``tasks_billing``) ҳатто намедонанд, ки он ҷои худро иваз кард.
    """

    WELCOME: Final = "welcome"
    VERIFY_EMAIL: Final = "verify_email"
    INVOICE_ISSUED: Final = "invoice_issued"
    PAYMENT_RECEIVED: Final = "payment_received"
    PAYMENT_FAILED: Final = "payment_failed"
    TRIAL_ENDING: Final = "trial_ending"
    SUBSCRIPTION_CANCELLED: Final = "subscription_cancelled"
    COMPANY_SUSPENDED: Final = "company_suspended"


class MessageTemplate:
    """Кодҳои қолаби ПАЁМИ КОРӢ — ҳамон реестр, вале сарчашмаи дигар.

    Синфи ҷудо аз ``EmailTemplate`` аст ва ин на ороиш: ``EmailTemplate`` дар
    ``apps/subscriptions/services_email.py`` re-export мешавад ва қарордоди
    БИЛЛИНГ аст. Илова кардани коди эълон ба он маънои онро дошт, ки
    ``tasks_billing`` ва ``services_subscription`` ногаҳон коди маркетингиро
    дар namespace-и худ мебинанд — ва хатои «қолаби нодурустро интихоб кардам»
    маҳз аз ҳамин ҷо мебарояд.
    """

    #: Эълон ба харидорони як лоиҳа/бино/объект — ниг. ``services_bulk``.
    PORTAL_ANNOUNCEMENT: Final = "portal.announcement"


@dataclass(frozen=True)
class TemplateDefinition:
    """Як қолаб: матн + қарордоди канал ва категория.

    ``frozen=True`` — реестр дар runtime тағйир намеёбад ва ҳеҷ даъваткунанда
    наметавонад тасодуфан ба нусхаи муштарак нависад (ҳамон қарори
    ``ProviderDefinition``/``EventDefinition``).

    ``subject`` ва ``body`` сатрҳои ``str.format`` мебошанд. ``django.templates``
    қасдан истифода НАМЕШАВАД: мактубҳо матни оддии кӯтоҳанд, ``APP_DIRS``
    ҷустуҷӯи файлро дар вақти иҷро меовард ва ҳар қолаби фаромӯшшуда
    ``TemplateDoesNotExist``-и вақти иҷро медод — дар ҳоле ки ин ҷо калиди
    набуда фавран дар тест ошкор мешавад.
    """

    code: str
    subject: str
    body: str
    #: Кодҳои канал аз ``channels.ChannelCode`` — қолаб барои КАДОМ каналҳо
    #: навишта шудааст. Ин рӯйхати ДАСТРАСӢ нест: канал метавонад дар ин насб
    #: хомӯш бошад ва он саволи ҷудо аст (``channels.available_channels``).
    channels: tuple[str, ...]
    #: ``TemplateCategory`` — вуруди дарвозаи розигӣ.
    category: str


def _email_only(
    code: str, subject: str, body: str, *, category: str = TemplateCategory.TRANSACTIONAL
) -> TemplateDefinition:
    """Қолаби танҳо-почта — ҳамаи ҳашт қолаби биллинг ҳамин шакланд.

    Ҳеҷ яке аз онҳо ба ``in_app`` дода намешавад ва ин ҚАСДАН аст: онҳо ба
    ҳодисаи ҲИСОБИ ширкат тааллуқ доранд ва гиранда метавонад умуман ҳисоби
    BuildHub надошта бошад (муҳосиби беруна дар профили ҳисоб). Огоҳиномаи
    дохилии биллинг қабати ҶУДОст ва аз ``notify()`` меояд.
    """
    return TemplateDefinition(
        code=code,
        subject=subject,
        body=body,
        channels=(ChannelCode.EMAIL,),
        category=category,
    )


#: Манбаи ЯГОНАИ ҳақиқат. Илова кардани қолаб МАҲЗ ин ҷост.
#:
#: 【ЧАРО МАТН КӮТОҲ АСТ】Мактуб ҳеҷ маълумоти ҳассосро такрор намекунад:
#: рақами ҳисобнома ва маблағ ҳатмианд (бе онҳо мактуб бефоида аст), вале
#: рӯйхати сатрҳо, реквизит ва ҳолати дохилии ширкат — не. Тафсилот дар
#: кабинет аст ва он дарвозаи ``billing.view`` дорад.
TEMPLATE_REGISTRY: Final[dict[str, TemplateDefinition]] = {
    EmailTemplate.WELCOME: _email_only(
        EmailTemplate.WELCOME,
        "BuildHub — хуш омадед, {company_name}",
        "Салом, {recipient_name}!\n\n"
        "Корфазои «{company_name}» омода аст.\n"
        "Плани ҷорӣ: {plan_name}.\n\n"
        "Ҳамкорон: BuildHub",
    ),
    EmailTemplate.VERIFY_EMAIL: _email_only(
        EmailTemplate.VERIFY_EMAIL,
        "BuildHub — тасдиқи почтаи электронӣ",
        "Салом, {recipient_name}!\n\n"
        "Рамзи тасдиқ: {code}\n"
        "Мӯҳлат: {expires_in_minutes} дақиқа.\n\n"
        "Агар шумо ин дархостро надода бошед, ин мактубро нодида гиред.",
    ),
    EmailTemplate.INVOICE_ISSUED: _email_only(
        EmailTemplate.INVOICE_ISSUED,
        "BuildHub — ҳисобномаи {invoice_number}",
        "Салом!\n\n"
        "Барои «{company_name}» ҳисобномаи {invoice_number} бароварда шуд.\n"
        "Маблағ: {amount} {currency}\n"
        "Мӯҳлати пардохт: {due_date}\n\n"
        "Ҳисобномаро дар бахши «Ҳисобу китоб»-и кабинет дида метавонед.",
    ),
    EmailTemplate.PAYMENT_RECEIVED: _email_only(
        EmailTemplate.PAYMENT_RECEIVED,
        "BuildHub — пардохт қабул шуд",
        "Салом!\n\n"
        "Пардохти {amount} {currency} барои ҳисобномаи {invoice_number} қабул шуд.\n"
        "Ташаккур!",
    ),
    EmailTemplate.PAYMENT_FAILED: _email_only(
        EmailTemplate.PAYMENT_FAILED,
        "BuildHub — пардохт анҷом наёфт",
        "Салом!\n\n"
        "Пардохт барои ҳисобномаи {invoice_number} анҷом наёфт.\n"
        "Лутфан амалро такрор кунед ё ба дастгирӣ муроҷиат намоед.",
    ),
    EmailTemplate.TRIAL_ENDING: _email_only(
        EmailTemplate.TRIAL_ENDING,
        "BuildHub — мӯҳлати санҷишӣ ба охир мерасад",
        "Салом!\n\n"
        "Мӯҳлати санҷишии «{company_name}» пас аз {days_left} рӯз ба охир мерасад.\n"
        "Барои идома планро интихоб кунед.",
    ),
    EmailTemplate.SUBSCRIPTION_CANCELLED: _email_only(
        EmailTemplate.SUBSCRIPTION_CANCELLED,
        "BuildHub — обуна бекор шуд",
        "Салом!\n\n"
        "Обунаи «{company_name}» бекор карда шуд.\n"
        "Дастрасӣ то {access_until} нигоҳ дошта мешавад.\n"
        "Маълумоти шумо нест карда намешавад.",
    ),
    EmailTemplate.COMPANY_SUSPENDED: _email_only(
        EmailTemplate.COMPANY_SUSPENDED,
        "BuildHub — дастрасии ширкат боздошта шуд",
        "Салом!\n\n"
        "Дастрасии «{company_name}» муваққатан боздошта шуд.\n"
        "Маълумоти шумо нест карда намешавад.\n"
        "Барои барқарорсозӣ ба дастгирӣ муроҷиат кунед.",
    ),
    # --- Паёми корӣ (Phase 16) ------------------------------------------------
    #
    # 【ЧАРО МАТН БЕ ҶОЙГИРАНДА (placeholder) АСТ】
    # ``services_bulk._render`` қолабро бо контексти ХОЛӢ render мекунад
    # (``render_email(code, {})``) — партия ҳеҷ маълумоти шахсиро дар матн
    # такрор намекунад. Ҳар ``{…}`` дар ин ҷо ба «—» табдил меёфт ва ба
    # ҳазор нафар мактуби нимкора мерафт. Тафсилот дар кабинет аст ва он
    # дарвозаи эгадории худро дорад — ҳамон қоидаи ``EVENT_TITLES``-и портал.
    MessageTemplate.PORTAL_ANNOUNCEMENT: TemplateDefinition(
        code=MessageTemplate.PORTAL_ANNOUNCEMENT,
        subject="BuildHub — хабари нав дар бораи лоиҳаи шумо",
        # 【ЧАРО ҶУМЛАИ «БЕКОР КАРДАНИ ОБУНА» АЗ ИН ҶО РАФТ】
        # Ҳамин матн ҳам ба ``Notification.body``-и in-app меравад
        # (``services_bulk._render``), ҳам ба мактуб. Дар кабинет ҳеҷ «поёни
        # мактуб» вуҷуд надорад ва ҷумла ба дастури иҷронашаванда табдил
        # меёфт. Бадтараш: дар ХУДИ мактуб низ ҳеҷ истинод набуд — матн
        # ``{unsubscribe_url}`` надошт ва ҳеҷ токен ҳеҷ гоҳ дода намешуд.
        # Акнун истинод дар ``UNSUBSCRIBE_FOOTER`` аст ва ТАНҲО он ҷо часпонда
        # мешавад, ки URL-и ВОҚЕӢ мавҷуд бошад — ниг. ``render_email``.
        body=(
            "Салом!\n\n"
            "Дар бораи лоиҳаи шумо хабари нав ҳаст.\n"
            "Тафсилотро дар кабинети муштарии BuildHub бинед."
        ),
        channels=(ChannelCode.IN_APP, ChannelCode.EMAIL),
        category=TemplateCategory.MARKETING,
    ),
}

#: Ҳашт коди БИЛЛИНГ — ҳамон рӯйхати §11.21, ҷудо аз реестри пурра.
#:
#: 【ЧАРО ИН ҶУДОӢ ЛОЗИМ ШУД】То Phase 16 ``KNOWN_TEMPLATES`` ва «рӯйхати
#: биллинг» як чиз буданд ва ду тест маҳз ба ҳамин рост меомаданд
#: («ҳар қолаб ``transactional`` аст»). Пас аз қолаби нӯҳум ин дигар рост
#: нест — вале даъвои аслӣ («ҳеҷ мактуби БИЛЛИНГ маркетингӣ нашавад») ҳамоно
#: ҳаётан муҳим аст. Ҷудо кардани рӯйхат маҳз ҳамон даъворо нигоҳ медорад ва
#: ҳар қолаби нави корӣ онро дигар намешиканад.
BILLING_TEMPLATES: Final[tuple[str, ...]] = (
    EmailTemplate.WELCOME,
    EmailTemplate.VERIFY_EMAIL,
    EmailTemplate.INVOICE_ISSUED,
    EmailTemplate.PAYMENT_RECEIVED,
    EmailTemplate.PAYMENT_FAILED,
    EmailTemplate.TRIAL_ENDING,
    EmailTemplate.SUBSCRIPTION_CANCELLED,
    EmailTemplate.COMPANY_SUSPENDED,
)

#: Рӯйхати оммавии ҲАМАИ кодҳо (биллинг + паёми корӣ).
KNOWN_TEMPLATES: Final[tuple[str, ...]] = tuple(TEMPLATE_REGISTRY)


def is_known_template(code: str) -> bool:
    return str(code) in TEMPLATE_REGISTRY


def get_template(code: str) -> TemplateDefinition | None:
    """Тавсифи қолаб ё ``None`` — ҳамон қарордоди ``get_provider``/``get_channel``."""
    return TEMPLATE_REGISTRY.get(str(code))


def templates_for_category(category: str) -> tuple[str, ...]:
    """Кодҳои як категория бо тартиби реестр — вуруди дарвозаи розигӣ."""
    value = str(category)
    return tuple(
        code for code, definition in TEMPLATE_REGISTRY.items() if definition.category == value
    )


class _SafeContext(dict):
    """Луғате, ки калиди набударо ба ҷои ``KeyError`` ба «—» табдил медиҳад.

    Мактуб набояд аз сабаби як калиди фаромӯшшуда ФИРИСТОДА НАШАВАД. Хатои
    қолаб дар тест ошкор мешавад (``test_saas_billing`` ҳар қолабро render
    мекунад), вале дар истеҳсол беҳтараш мактуби нопурра равад, назар ба он ки
    муштарӣ дар бораи ҳисобномаи худ умуман нашунавад.
    """

    def __missing__(self, key: str) -> str:
        return "—"


#: Қолаби эҳтиётӣ барои коди НОШИНОС — ниг. ``render_email``.
_FALLBACK: Final[tuple[str, str]] = (
    "BuildHub — огоҳинома",
    "Салом!\n\nДар кабинети худ маълумоти навро бинед.",
)

#: Калиди контекст, ки истиноди воқеии бекоркуниро мебарад.
UNSUBSCRIBE_CONTEXT_KEY: Final = "unsubscribe_url"

#: Поёни ҲАТМИИ ҳар мактуби МАРКЕТИНГӢ.
#:
#: *** ЧАРО ПОЁН ҶУДО АСТ, НА ҚИСМИ МАТНИ ҚОЛАБ ***
#:
#: Матни қолаб ду ҷои истифода дорад: ``Notification.title``/``body``-и in-app
#: (``services_bulk._render`` бо контексти ХОЛӢ) ва худи мактуб
#: (``services_delivery._email_payload`` бо ``data["template_context"]``).
#: ``{unsubscribe_url}`` дар ХУДИ матн маънои онро дошт, ки сатри in-app
#: «Бекор кардани обуна: —» нишон медиҳад — ``_SafeContext`` калиди набударо
#: ба «—» табдил медиҳад. Поёни ҷудо танҳо он ҷо пайдо мешавад, ки URL-и
#: ВОҚЕӢ дода шудааст.
UNSUBSCRIBE_FOOTER: Final = (
    "\n\n—\nАгар шумо чунин хабарҳоро гирифтан нахоҳед, обунаро бекор кунед:\n{unsubscribe_url}\n"
)


def render_email(template_code: str, context: Mapping[str, Any] | None = None) -> tuple[str, str]:
    """``(subject, body)``-и қолаб.

    Коди ношинос ``KeyError`` НАМЕДИҲАД, балки қолаби эҳтиётии ошкорро
    бармегардонад: даъваткунандаи он ҳамеша коди мо аст ва хатои имло бояд
    дар тест ошкор шавад, на дар вақти иҷро ба 500 табдил ёбад.

    *** ПОЁНИ БЕКОРКУНӢ (Phase 19) ***

    Барои қолаби ``MARKETING`` поёни ``UNSUBSCRIBE_FOOTER`` часпонда мешавад —
    вале ТАНҲО он вақт, ки контекст истиноди ВОҚЕИРО дошта бошад. Ду сабаб:

    * поён набояд ба сатри in-app афтад (он ҳамон қолабро бо контексти холӣ
      render мекунад — ниг. ``services_bulk._render``);
    * поёни «Бекор кардани обуна: —» аз набудани поён БАДТАР аст: он ба
      гиранда дастури иҷронашаванда медиҳад ва маҳз ҳамон камбудии ҳуқуқист,
      ки ин мавҷ мебандад.

    Агар қолаб маркетингӣ бошад ва URL НАБОШАД, поён гузошта намешавад ва ин
    ҷо ҳеҷ огоҳӣ навишта НАМЕШАВАД — ҳамин функсия сатри in-app-ро низ render
    мекунад (``services_bulk._render`` бо контексти ХОЛӢ), ва огоҳӣ дар он роҳ
    садои беҳуда мебуд. Қарори «мактуб фиристода нашавад» дар
    ``services_bulk._dispatch_channels`` гирифта мешавад ва маҳз он ҷо
    ``message_bulk_email_skipped_without_unsubscribe`` навишта мешавад.
    """
    definition = TEMPLATE_REGISTRY.get(str(template_code))
    subject, body = (definition.subject, definition.body) if definition else _FALLBACK
    values = {str(key): value for key, value in (context or {}).items()}
    if (
        definition is not None
        and definition.category == TemplateCategory.MARKETING
        and str(values.get(UNSUBSCRIBE_CONTEXT_KEY) or "").strip()
    ):
        body = body + UNSUBSCRIBE_FOOTER
    safe = _SafeContext(values)
    return subject.format_map(safe), body.format_map(safe)


def send_email(
    *,
    template_code: str,
    to: str | list[str],
    context: Mapping[str, Any] | None = None,
) -> bool:
    """Мактубро мефиристад; ``False`` — нарафт (вале истисно намепартояд).

    Гиранда, мавзӯъ ва матн ба ЛОГ намераванд — танҳо коди қолаб ва натиҷа.
    """
    recipients = [to] if isinstance(to, str) else [item for item in (to or []) if item]
    recipients = [item for item in recipients if item]
    if not recipients:
        return False
    subject, body = render_email(template_code, context)
    try:
        send_mail(
            subject,
            body,
            settings.DEFAULT_FROM_EMAIL,
            recipients,
            fail_silently=False,
        )
    except Exception:
        log.warning(
            "saas_email_failed",
            extra={"template_code": template_code, "recipient_count": len(recipients)},
        )
        return False
    return True


def send_email_after_commit(
    *,
    template_code: str,
    to: str | list[str],
    context: Mapping[str, Any] | None = None,
) -> None:
    """``send_email`` пас аз commit — ҳамон далели ``notifications.notify_company``.

    Мактуб ФАКТи анҷомёфтаро эълон мекунад ва баргардонида намешавад: агар он
    дар дохили транзаксия мерафт, rollback-и баъдӣ ҳисобномаро нест мекард,
    вале муштарӣ мактуби «ҳисобномаи шумо тайёр аст»-ро аллакай гирифта буд.
    """
    frozen = dict(context or {})
    transaction.on_commit(lambda: send_email(template_code=template_code, to=to, context=frozen))
