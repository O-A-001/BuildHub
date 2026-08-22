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

*** ЧАРО ҚОЛАБ АКНУН СЕ ЗАБОН ДОРАД (ин мавҷ) ***

Ҳар нӯҳ қолаб АЙНАН як матн доштанд — тоҷикӣ — ва ``render_email`` ҳатто
параметри забон надошт. Дар стенди зинда ин чунин рафтор дод:

    корбар: preferred_language = "en"
    огоҳиномаи ``saas.payment_due`` -> қабати таҳвил -> Mailpit
    -> Subject: «BuildHub — пардохт қабул шуд»

(Ду қолаби ``welcome`` ва ``verify_email`` дар маҳсулот ҳеҷ даъваткунанда
НАДОРАНД — роҳи зиндаи тасдиқи почта дар ``apps/authentication`` матни САХТА
дорад, ниг. ҳисоботи мавҷ. Барои санҷиши зинда бинобар ин қолаби
``payment_received`` гирифта шуд: он воқеан аз ``services_billing`` меравад.)

Яъне интихоби ОШКОРи корбар дар сарҳади HTTP эҳтиром мешуд
(``common.locale.resolve_locale``) ва дар сарҳади ПОЧТА хомӯшона партофта
мешуд. Барои муштарии русзабони ширкати русзабон ин на нофаҳмии хурд, балки
мактуби умуман нахондашаванда буд.

Муҳаррики нави тарҷума сохта НАШУД ва ``django.po`` фаъол НАГАРДИД: матни
BuildHub аллакай дар ҷадвалҳои маълумот зиндагӣ мекунад (``crm.meta.LABELS``,
``properties.public_catalog``) ва реестри қолаб маҳз ҳамон шаклро мегирад —
``{locale: TemplateText}``. Сабаби пурра дар docstring-и ``TemplateDefinition``.

Занҷири интихоби забон дар ин файл ҲИСОБ НАМЕШАВАД. Он дар
``apps.common.locale.locale_for_recipient`` аст ва ин ҷо танҳо натиҷаи тайёр
қабул мегардад — вагарна реестри МАТН ба моделҳои ``accounts``, ``portal`` ва
``crm`` вобаста мешуд ва ҳар тести воҳидии қолаб базаро талаб мекард.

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

from apps.common.locale import DEFAULT_LOCALE, LOCALES, normalize_locale

from .channels import ChannelCode

log = logging.getLogger("buildhub.notifications")

__all__ = [
    "BILLING_TEMPLATES",
    "KNOWN_TEMPLATES",
    "TEMPLATE_FALLBACK_LOCALE",
    "TEMPLATE_LOCALES",
    "TEMPLATE_REGISTRY",
    "UNSUBSCRIBE_CONTEXT_KEY",
    "UNSUBSCRIBE_FOOTERS",
    "EmailTemplate",
    "MessageTemplate",
    "TemplateCategory",
    "TemplateDefinition",
    "TemplateText",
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
class TemplateText:
    """Матни ЯК қолаб дар ЯК забон.

    Ҷуфти ``(subject, body)`` ҳамчун ``tuple`` низ имкон дошт ва ду сатр кам
    мешуд, вале он гоҳ ҳар даъваткунанда тартиби элементҳоро аз ёд медонист —
    ва ``body, subject`` -и ҷойҳояшон иваз шуда мактуберо месохт, ки мавзӯаш
    се сатр ва матнаш як ҷумла аст. Ном майдонҳоро месанҷад.

    ``subject``/``body`` ҳамоно сатрҳои ``str.format`` мебошанд — қарори
    docstring-и ``TemplateDefinition`` дар бораи ``django.templates`` тағйир
    наёфт.
    """

    subject: str
    body: str


@dataclass(frozen=True)
class TemplateDefinition:
    """Як қолаб: матн дар ҳар забон + қарордоди канал ва категория.

    ``frozen=True`` — реестр дар runtime тағйир намеёбад ва ҳеҷ даъваткунанда
    наметавонад тасодуфан ба нусхаи муштарак нависад (ҳамон қарори
    ``ProviderDefinition``/``EventDefinition``).

    *** ЧАРО МАТН АКНУН ЛУҒАТИ ``{locale: TemplateText}`` АСТ ***

    То ин мавҷ ``subject``/``body`` ду САТРи оддӣ буданд ва ҳамеша тоҷикӣ.
    Натиҷа дар стенди зинда дида шуд: корбаре, ки дар профили худ ``en``-ро
    ошкоро интихоб кардааст, интерфейси англисӣ мебинад ва мактуби ТОҶИКӢ
    мегирад. Яъне ``User.preferred_language`` дар сарҳади HTTP эҳтиром мешуд ва
    дар сарҳади ПОЧТА — не.

    Ду шакли имконпазир санҷида шуд:

    1. **``subject``/``body``-и тоҷикӣ мемонанд + майдони ҷудогонаи
       ``translations``.** РАД ШУД. Он забони давлатиро ба «матни аслӣ» ва ду
       забони дигарро ба «замима» табдил медод — дар ҳоле ки барои ширкати
       русзабон маҳз ``ru`` матни аслист. Бадтараш: ду ҷои сохти ҷудогона
       (майдони сатрӣ ва луғат) маънои ду роҳи хониш ва ду ҷои фаромӯшӣ дошт.
    2. **Луғати ягонаи ``{locale: TemplateText}``.** ҚАБУЛ ШУД — ҳамон се
       қабати ``crm.meta.LABELS`` ва ``properties.public_catalog.PUBLIC_*_LABELS``.
       Ҳар се забони як қолаб дар ЯК literal мешинанд ва ҳангоми таҳрири матн
       дар як экран дида мешаванд; фаромӯш кардани яке душвор мешавад.

    *** ЧАРО ПАРИТЕТ АЗ ТАРАФИ ИМЗО КАФОЛАТ ДОДА МЕШАВАД, НА АЗ ТАРАФИ ТЕСТ ***

    Луғати озод имкон медод, ки қолаби нав танҳо бо ``tg`` эълон шавад ва
    камбудӣ ТАНҲО пас аз шикояти муштарии русзабон маълум гардад. Аз ин рӯ ҳар
    қолаб маҳз тавассути ``_template`` сохта мешавад ва он се аргументи
    ``tg``/``ru``/``en``-и ҲАТМӢ дорад: қолаби нопурра ҳатто ``import``
    намешавад. Тести паритет ҳамоно мемонад — вале ӯ акнун саволи ДИГАРро
    месанҷад: «оё забони НАВи ``LOCALES`` дар реестр пайдо шуд?».

    ``text_for`` бо вуҷуди ин fallback дорад ва ин такрор НЕСТ: он ҳолати
    «забони чорум ба ``LOCALES`` илова шуд, вале ҳанӯз тарҷума надорад»-ро
    коркард мекунад. Дар он лаҳза беҳтараш мактуби тоҷикӣ равад, назар ба он ки
    ``KeyError`` таҳвилро бикушад ё калиди хоми ``{subject}`` ба муштарӣ равад.
    """

    code: str
    #: ``locale`` -> матн. Ҳамеша ҳадди ақал ``DEFAULT_LOCALE``-ро дорад.
    texts: Mapping[str, TemplateText]
    #: Кодҳои канал аз ``channels.ChannelCode`` — қолаб барои КАДОМ каналҳо
    #: навишта шудааст. Ин рӯйхати ДАСТРАСӢ нест: канал метавонад дар ин насб
    #: хомӯш бошад ва он саволи ҷудо аст (``channels.available_channels``).
    channels: tuple[str, ...]
    #: ``TemplateCategory`` — вуруди дарвозаи розигӣ.
    category: str

    def text_for(self, locale: Any = None) -> TemplateText:
        """Матн бо забони дархостшуда ё бо забони ЗАХИРА.

        Локали ношинос (``de``, ``None``, сатри холӣ) хато НАМЕДИҲАД: ҳамон
        далели ``normalize_locale`` — ин ҷо сарҳади ДОХИЛӢ аст ва рад кардани
        таҳвил аз сабаби рамзи бади забон мактубро тамоман нест мекард.
        """
        code = normalize_locale(locale) or DEFAULT_LOCALE
        text = self.texts.get(code)
        if text is not None:
            return text
        fallback = self.texts.get(DEFAULT_LOCALE)
        if fallback is not None:
            return fallback
        # Ба ин ҷо расидан маънои қолаби вайроншударо дорад (``_template`` онро
        # намегузорад). Ҳатто он гоҳ мактуб бояд равад — вале БЕ калиди хом.
        return TemplateText(*_FALLBACK_TEXTS[DEFAULT_LOCALE])

    @property
    def locales(self) -> tuple[str, ...]:
        """Забонҳое, ки ин қолаб ВОҚЕАН тарҷума дорад — вуруди тести паритет."""
        return tuple(self.texts)


def _texts(*, tg: TemplateText, ru: TemplateText, en: TemplateText) -> dict[str, TemplateText]:
    """Се забон — ва ҳар се ҲАТМӢ.

    Аргументҳо танҳо-калидӣ ва бе пешфарзанд: маҳз ҳамин имзо «қолаби нав бе
    тарҷума»-ро аз хатои ВАҚТИ ИҶРО ба хатои ``import`` табдил медиҳад.
    """
    return {"tg": tg, "ru": ru, "en": en}


def _template(
    code: str,
    *,
    tg: TemplateText,
    ru: TemplateText,
    en: TemplateText,
    channels: tuple[str, ...] = (ChannelCode.EMAIL,),
    category: str = TemplateCategory.TRANSACTIONAL,
) -> TemplateDefinition:
    """Қолаб бо пешфарзи «танҳо-почта, транзаксионӣ».

    Пешфарзи ``channels=(EMAIL,)`` ҳамон қарори ``_email_only``-и пешинро нигоҳ
    медорад: ҳашт қолаби биллинг ба ҳодисаи ҲИСОБИ ширкат тааллуқ доранд ва
    гиранда метавонад умуман ҳисоби BuildHub надошта бошад (муҳосиби беруна дар
    профили ҳисоб). Огоҳиномаи дохилии биллинг қабати ҶУДОст ва аз ``notify()``
    меояд.
    """
    return TemplateDefinition(
        code=code,
        texts=_texts(tg=tg, ru=ru, en=en),
        channels=channels,
        category=category,
    )


#: Манбаи ЯГОНАИ ҳақиқат. Илова кардани қолаб МАҲЗ ин ҷост.
#:
#: 【ЧАРО МАТН КӮТОҲ АСТ】Мактуб ҳеҷ маълумоти ҳассосро такрор намекунад:
#: рақами ҳисобнома ва маблағ ҳатмианд (бе онҳо мактуб бефоида аст), вале
#: рӯйхати сатрҳо, реквизит ва ҳолати дохилии ширкат — не. Тафсилот дар
#: кабинет аст ва он дарвозаи ``billing.view`` дорад.
#:
#: 【ЧАРО ҶОЙГИРАНДАҲО ДАР ҲАР СЕ ЗАБОН ЯКХЕЛААНД】``{invoice_number}`` ва
#: ҳамтоёни он қисми ҚАРОРДОД бо даъваткунандаанд, на қисми матн. Тарҷумаи
#: номи калид (``{номер_счёта}``) маънои онро дошт, ки ҳамон контексти
#: ``services_billing`` барои як забон кор мекунад ва барои дигаре «—»
#: мегузорад — камбудии хомӯше, ки танҳо гирандаи он забон мебинад.
TEMPLATE_REGISTRY: Final[dict[str, TemplateDefinition]] = {
    EmailTemplate.WELCOME: _template(
        EmailTemplate.WELCOME,
        tg=TemplateText(
            "BuildHub — хуш омадед, {company_name}",
            "Салом, {recipient_name}!\n\n"
            "Корфазои «{company_name}» омода аст.\n"
            "Плани ҷорӣ: {plan_name}.\n\n"
            "Ҳамкорон: BuildHub",
        ),
        ru=TemplateText(
            "BuildHub — добро пожаловать, {company_name}",
            "Здравствуйте, {recipient_name}!\n\n"
            "Рабочее пространство «{company_name}» готово к работе.\n"
            "Текущий тариф: {plan_name}.\n\n"
            "С уважением, команда BuildHub",
        ),
        en=TemplateText(
            "BuildHub — welcome, {company_name}",
            "Hello {recipient_name},\n\n"
            "Your «{company_name}» workspace is ready.\n"
            "Current plan: {plan_name}.\n\n"
            "Best regards,\nThe BuildHub team",
        ),
    ),
    EmailTemplate.VERIFY_EMAIL: _template(
        EmailTemplate.VERIFY_EMAIL,
        tg=TemplateText(
            "BuildHub — тасдиқи почтаи электронӣ",
            "Салом, {recipient_name}!\n\n"
            "Рамзи тасдиқ: {code}\n"
            "Мӯҳлат: {expires_in_minutes} дақиқа.\n\n"
            "Агар шумо ин дархостро надода бошед, ин мактубро нодида гиред.",
        ),
        ru=TemplateText(
            "BuildHub — подтверждение адреса электронной почты",
            "Здравствуйте, {recipient_name}!\n\n"
            "Код подтверждения: {code}\n"
            "Срок действия: {expires_in_minutes} мин.\n\n"
            "Если вы не запрашивали подтверждение, просто проигнорируйте это письмо.",
        ),
        en=TemplateText(
            "BuildHub — confirm your email address",
            "Hello {recipient_name},\n\n"
            "Confirmation code: {code}\n"
            "Valid for {expires_in_minutes} minutes.\n\n"
            "If you did not request this, you can safely ignore this email.",
        ),
    ),
    EmailTemplate.INVOICE_ISSUED: _template(
        EmailTemplate.INVOICE_ISSUED,
        tg=TemplateText(
            "BuildHub — ҳисобномаи {invoice_number}",
            "Салом!\n\n"
            "Барои «{company_name}» ҳисобномаи {invoice_number} бароварда шуд.\n"
            "Маблағ: {amount} {currency}\n"
            "Мӯҳлати пардохт: {due_date}\n\n"
            "Ҳисобномаро дар бахши «Ҳисобу китоб»-и кабинет дида метавонед.",
        ),
        ru=TemplateText(
            "BuildHub — счёт {invoice_number}",
            "Здравствуйте!\n\n"
            "Для компании «{company_name}» выставлен счёт {invoice_number}.\n"
            "Сумма: {amount} {currency}\n"
            "Срок оплаты: {due_date}\n\n"
            "Счёт доступен в разделе «Биллинг» вашего кабинета.",
        ),
        en=TemplateText(
            "BuildHub — invoice {invoice_number}",
            "Hello,\n\n"
            "Invoice {invoice_number} has been issued for «{company_name}».\n"
            "Amount: {amount} {currency}\n"
            "Due date: {due_date}\n\n"
            "You can view the invoice in the Billing section of your account.",
        ),
    ),
    EmailTemplate.PAYMENT_RECEIVED: _template(
        EmailTemplate.PAYMENT_RECEIVED,
        tg=TemplateText(
            "BuildHub — пардохт қабул шуд",
            "Салом!\n\n"
            "Пардохти {amount} {currency} барои ҳисобномаи {invoice_number} қабул шуд.\n"
            "Ташаккур!",
        ),
        ru=TemplateText(
            "BuildHub — платёж получен",
            "Здравствуйте!\n\n"
            "Платёж на сумму {amount} {currency} по счёту {invoice_number} получен.\n"
            "Благодарим вас!",
        ),
        en=TemplateText(
            "BuildHub — payment received",
            "Hello,\n\n"
            "We have received your payment of {amount} {currency} for invoice {invoice_number}.\n"
            "Thank you!",
        ),
    ),
    EmailTemplate.PAYMENT_FAILED: _template(
        EmailTemplate.PAYMENT_FAILED,
        tg=TemplateText(
            "BuildHub — пардохт анҷом наёфт",
            "Салом!\n\n"
            "Пардохт барои ҳисобномаи {invoice_number} анҷом наёфт.\n"
            "Лутфан амалро такрор кунед ё ба дастгирӣ муроҷиат намоед.",
        ),
        ru=TemplateText(
            "BuildHub — платёж не прошёл",
            "Здравствуйте!\n\n"
            "Платёж по счёту {invoice_number} не прошёл.\n"
            "Пожалуйста, повторите попытку или обратитесь в службу поддержки.",
        ),
        en=TemplateText(
            "BuildHub — payment failed",
            "Hello,\n\n"
            "The payment for invoice {invoice_number} could not be completed.\n"
            "Please try again or contact our support team.",
        ),
    ),
    EmailTemplate.TRIAL_ENDING: _template(
        EmailTemplate.TRIAL_ENDING,
        tg=TemplateText(
            "BuildHub — мӯҳлати санҷишӣ ба охир мерасад",
            "Салом!\n\n"
            "Мӯҳлати санҷишии «{company_name}» пас аз {days_left} рӯз ба охир мерасад.\n"
            "Барои идома планро интихоб кунед.",
        ),
        ru=TemplateText(
            "BuildHub — пробный период заканчивается",
            "Здравствуйте!\n\n"
            "Пробный период компании «{company_name}» заканчивается через {days_left} дн.\n"
            "Чтобы продолжить работу, выберите тарифный план.",
        ),
        en=TemplateText(
            "BuildHub — your trial is ending",
            "Hello,\n\n"
            "The trial period for «{company_name}» ends in {days_left} days.\n"
            "Choose a plan to keep working without interruption.",
        ),
    ),
    EmailTemplate.SUBSCRIPTION_CANCELLED: _template(
        EmailTemplate.SUBSCRIPTION_CANCELLED,
        tg=TemplateText(
            "BuildHub — обуна бекор шуд",
            "Салом!\n\n"
            "Обунаи «{company_name}» бекор карда шуд.\n"
            "Дастрасӣ то {access_until} нигоҳ дошта мешавад.\n"
            "Маълумоти шумо нест карда намешавад.",
        ),
        ru=TemplateText(
            "BuildHub — подписка отменена",
            "Здравствуйте!\n\n"
            "Подписка компании «{company_name}» отменена.\n"
            "Доступ сохраняется до {access_until}.\n"
            "Ваши данные не удаляются.",
        ),
        en=TemplateText(
            "BuildHub — subscription cancelled",
            "Hello,\n\n"
            "The subscription for «{company_name}» has been cancelled.\n"
            "Access remains available until {access_until}.\n"
            "Your data will not be deleted.",
        ),
    ),
    EmailTemplate.COMPANY_SUSPENDED: _template(
        EmailTemplate.COMPANY_SUSPENDED,
        tg=TemplateText(
            "BuildHub — дастрасии ширкат боздошта шуд",
            "Салом!\n\n"
            "Дастрасии «{company_name}» муваққатан боздошта шуд.\n"
            "Маълумоти шумо нест карда намешавад.\n"
            "Барои барқарорсозӣ ба дастгирӣ муроҷиат кунед.",
        ),
        ru=TemplateText(
            "BuildHub — доступ компании приостановлен",
            "Здравствуйте!\n\n"
            "Доступ компании «{company_name}» временно приостановлен.\n"
            "Ваши данные не удаляются.\n"
            "Для восстановления доступа обратитесь в службу поддержки.",
        ),
        en=TemplateText(
            "BuildHub — company access suspended",
            "Hello,\n\n"
            "Access for «{company_name}» has been temporarily suspended.\n"
            "Your data will not be deleted.\n"
            "Please contact support to restore access.",
        ),
    ),
    # --- Паёми корӣ (Phase 16) ------------------------------------------------
    #
    # 【ЧАРО МАТН БЕ ҶОЙГИРАНДА (placeholder) АСТ】
    # ``services_bulk._render`` қолабро бо контексти ХОЛӢ render мекунад
    # (``render_email(code, {}, locale=…)``) — партия ҳеҷ маълумоти шахсиро дар
    # матн такрор намекунад. Ҳар ``{…}`` дар ин ҷо ба «—» табдил меёфт ва ба
    # ҳазор нафар мактуби нимкора мерафт. Тафсилот дар кабинет аст ва он
    # дарвозаи эгадории худро дорад — ҳамон қоидаи ``EVENT_TITLES``-и портал.
    MessageTemplate.PORTAL_ANNOUNCEMENT: _template(
        MessageTemplate.PORTAL_ANNOUNCEMENT,
        # 【ЧАРО ҶУМЛАИ «БЕКОР КАРДАНИ ОБУНА» АЗ ИН ҶО РАФТ】
        # Ҳамин матн ҳам ба ``Notification.body``-и in-app меравад
        # (``services_bulk._render``), ҳам ба мактуб. Дар кабинет ҳеҷ «поёни
        # мактуб» вуҷуд надорад ва ҷумла ба дастури иҷронашаванда табдил
        # меёфт. Бадтараш: дар ХУДИ мактуб низ ҳеҷ истинод набуд — матн
        # ``{unsubscribe_url}`` надошт ва ҳеҷ токен ҳеҷ гоҳ дода намешуд.
        # Акнун истинод дар ``UNSUBSCRIBE_FOOTERS`` аст ва ТАНҲО он ҷо часпонда
        # мешавад, ки URL-и ВОҚЕӢ мавҷуд бошад — ниг. ``render_email``.
        tg=TemplateText(
            "BuildHub — хабари нав дар бораи лоиҳаи шумо",
            "Салом!\n\n"
            "Дар бораи лоиҳаи шумо хабари нав ҳаст.\n"
            "Тафсилотро дар кабинети муштарии BuildHub бинед.",
        ),
        ru=TemplateText(
            "BuildHub — новости по вашему объекту",
            "Здравствуйте!\n\n"
            "По вашему объекту появилась новая информация.\n"
            "Подробности — в личном кабинете BuildHub.",
        ),
        en=TemplateText(
            "BuildHub — an update about your project",
            "Hello,\n\n"
            "There is a new update about your project.\n"
            "You can see the details in your BuildHub customer portal.",
        ),
        channels=(ChannelCode.IN_APP, ChannelCode.EMAIL),
        category=TemplateCategory.MARKETING,
    ),
}

#: Забонҳое, ки реестр тарҷума дорад — ҳамон забонҳои МАҲСУЛОТ.
#:
#: Ҳамон қарори ``crm.meta.LABEL_LOCALES``: рӯйхати ҷудогонаи «забонҳои почта»
#: сохта НАМЕШАВАД. Забони нави маҳсулот бе мактуби худ маънои надорад — корбар
#: интерфейсро бо он забон мебинад ва мактубро бо забони дигар мегирад, яъне
#: маҳз ҳамон камбудӣ, ки ин мавҷ мебандад. Тести паритет ин мувофиқатро
#: месанҷад.
TEMPLATE_LOCALES: Final[tuple[str, ...]] = LOCALES

#: Локали ЗАХИРАи матн — забони пешфарзи маҳсулот.
TEMPLATE_FALLBACK_LOCALE: Final[str] = DEFAULT_LOCALE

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
#:
#: Ин ҷо низ се забон ҳаст ва ин на ороиш: маҳз ҳолати «код ношинос» ҳолатест,
#: ки дар он мо матни аслиро надорем — гузоштани сатри тоҷикӣ ба гирандаи
#: англисӣ ду камбудиро дар як мактуб ҷамъ мекард.
_FALLBACK_TEXTS: Final[dict[str, tuple[str, str]]] = {
    "tg": ("BuildHub — огоҳинома", "Салом!\n\nДар кабинети худ маълумоти навро бинед."),
    "ru": (
        "BuildHub — уведомление",
        "Здравствуйте!\n\nНовая информация доступна в вашем кабинете.",
    ),
    "en": ("BuildHub — notification", "Hello,\n\nNew information is available in your account."),
}

#: Калиди контекст, ки истиноди воқеии бекоркуниро мебарад.
UNSUBSCRIBE_CONTEXT_KEY: Final = "unsubscribe_url"

#: Поёни ҲАТМИИ ҳар мактуби МАРКЕТИНГӢ — дар ҳар се забон.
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
#:
#: 【ЧАРО ПОЁН ҲАМ ТАРҶУМА ДОРАД】Ин ягона ҷумлаи ҲУҚУҚИИ мактуб аст. Дастуре,
#: ки гиранда намефаҳмад, аз набудани дастур фарқ надорад — ва маҳз ҳамон
#: талаби қонунро вайрон мекунад, ки ин поён барои он гузошта шудааст.
UNSUBSCRIBE_FOOTERS: Final[dict[str, str]] = {
    "tg": (
        "\n\n—\nАгар шумо чунин хабарҳоро гирифтан нахоҳед, обунаро бекор кунед:"
        "\n{unsubscribe_url}\n"
    ),
    "ru": (
        "\n\n—\nЕсли вы больше не хотите получать такие письма, отпишитесь:" "\n{unsubscribe_url}\n"
    ),
    "en": (
        "\n\n—\nIf you no longer wish to receive these emails, unsubscribe here:"
        "\n{unsubscribe_url}\n"
    ),
}


def render_email(
    template_code: str,
    context: Mapping[str, Any] | None = None,
    *,
    locale: Any = None,
) -> tuple[str, str]:
    """``(subject, body)``-и қолаб бо забони ГИРАНДА.

    Коди ношинос ``KeyError`` НАМЕДИҲАД, балки қолаби эҳтиётии ошкорро
    бармегардонад: даъваткунандаи он ҳамеша коди мо аст ва хатои имло бояд
    дар тест ошкор шавад, на дар вақти иҷро ба 500 табдил ёбад.

    *** ЧАРО ``locale`` ТАНҲО-КАЛИДӢ ВА БО ПЕШФАРЗИ ``None`` АСТ ***

    Аргументи сеюми ПОЗИТСИОНӢ имкон дошт, вале ``render_email(code, ctx, "ru")``
    ва ``render_email(code, "ru")``-и хатогӣ якхела менамуданд ва дуюмаш
    сатри ``"ru"``-ро ҳамчун КОНТЕКСТ мегирифт — мактуби бе ҳеҷ қимат.

    Пешфарзи ``None`` (на ``DEFAULT_LOCALE``) ҳам қасдан аст: ҳамаи
    даъваткунандагони мавҷуда (``subscriptions``) бе тағйир кор мекунанд ва
    ҳамон забони пештараро мегиранд. Занҷири ВОҚЕИИ гиранда дар қабати таҳвил
    ҳисоб мешавад (``common.locale.locale_for_recipient``) — ин ҷо танҳо
    натиҷаи он қабул мегардад, вагарна реестри матн ба моделҳои ``accounts``,
    ``portal`` ва ``crm`` вобаста мешуд.

    *** ПОЁНИ БЕКОРКУНӢ (Phase 19) ***

    Барои қолаби ``MARKETING`` поёни ``UNSUBSCRIBE_FOOTERS[locale]`` часпонда
    мешавад — вале ТАНҲО он вақт, ки контекст истиноди ВОҚЕИРО дошта бошад. Ду
    сабаб:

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
    code = normalize_locale(locale) or TEMPLATE_FALLBACK_LOCALE
    definition = TEMPLATE_REGISTRY.get(str(template_code))
    if definition is not None:
        text = definition.text_for(code)
        subject, body = text.subject, text.body
    else:
        subject, body = _FALLBACK_TEXTS.get(code) or _FALLBACK_TEXTS[TEMPLATE_FALLBACK_LOCALE]
    values = {str(key): value for key, value in (context or {}).items()}
    if (
        definition is not None
        and definition.category == TemplateCategory.MARKETING
        and str(values.get(UNSUBSCRIBE_CONTEXT_KEY) or "").strip()
    ):
        body = body + (
            UNSUBSCRIBE_FOOTERS.get(code) or UNSUBSCRIBE_FOOTERS[TEMPLATE_FALLBACK_LOCALE]
        )
    safe = _SafeContext(values)
    return subject.format_map(safe), body.format_map(safe)


def send_email(
    *,
    template_code: str,
    to: str | list[str],
    context: Mapping[str, Any] | None = None,
    locale: Any = None,
) -> bool:
    """Мактубро мефиристад; ``False`` — нарафт (вале истисно намепартояд).

    Гиранда, мавзӯъ ва матн ба ЛОГ намераванд — танҳо коди қолаб ва натиҷа.

    ``locale`` ба ҲАМАИ гирандагони ``to`` як хел татбиқ мешавад. Ин маҳдудият
    ошкор аст ва барои даъваткунандаи воқеӣ кофист: ``to`` дар маҳсулот ё як
    суроға аст, ё рӯйхати тамосҳои ЯК ширкат (``_email_billing_contact``).
    Партияи бисёрзабона роҳи ХУДРО дорад — ``services_bulk``, ки барои ҳар
    гиранда алоҳида render мекунад.
    """
    recipients = [to] if isinstance(to, str) else [item for item in (to or []) if item]
    recipients = [item for item in recipients if item]
    if not recipients:
        return False
    subject, body = render_email(template_code, context, locale=locale)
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
    locale: Any = None,
) -> None:
    """``send_email`` пас аз commit — ҳамон далели ``notifications.notify_company``.

    Мактуб ФАКТи анҷомёфтаро эълон мекунад ва баргардонида намешавад: агар он
    дар дохили транзаксия мерафт, rollback-и баъдӣ ҳисобномаро нест мекард,
    вале муштарӣ мактуби «ҳисобномаи шумо тайёр аст»-ро аллакай гирифта буд.

    ``locale`` низ дар ``closure`` ЯХ КАРДА мешавад: он метавонад аз объекти
    моделе омада бошад, ки то ``on_commit`` тағйир меёбад.
    """
    frozen = dict(context or {})
    frozen_locale = normalize_locale(locale)
    transaction.on_commit(
        lambda: send_email(template_code=template_code, to=to, context=frozen, locale=frozen_locale)
    )
