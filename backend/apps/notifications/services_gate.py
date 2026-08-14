"""ДАРВОЗАИ ЯГОНАИ фиристодан: канал, соатҳои хомӯшӣ ва категорияи ҳатмӣ.

*** МАСЪАЛАЕ, КИ ИН МОДУЛ ҲАЛ МЕКУНАД ***

``NotificationPreference`` аз Phase 1 вуҷуд дорад ва панҷ майдон
(``in_app_enabled``, ``email_enabled``, ``sms_enabled``, ``quiet_hours_start``,
``quiet_hours_end``) дорад. Аудити Phase 14 нишон дод, ки **ҳеҷ ҷои код онҳоро
ҳангоми ФИРИСТОДАН намехонад**: сатр танҳо тавассути CRUD-и
``NotificationPreferenceView`` навишта мешуд ва ҳеҷ гоҳ хонда намешуд. Яъне
корбар чекбоксро хомӯш мекард ва ҳамоно паём мегирифт — UI дурӯғ мегуфт.

То он даме, ки каналҳои нав (email-и воқеӣ, SMS, push) васл нашудаанд, ин
камбудӣ «танҳо» дурӯғи UI буд. Пас аз васл шудани онҳо ҳамон камбудӣ ба
фиристодани паём ба нимишаб ва ба вайронкунии қонуни маълумоти шахсӣ табдил
меёбад. Аз ин рӯ дарвоза ПЕШ аз каналҳо сохта мешавад, на баъд аз онҳо.

*** ҚОИДА: ЯГОНА РОҲИ САНҶИШ ***

Ҳар қабате, ки паём мефиристад — ``services.notify``, вазифаҳои Celery-и канал,
``apps/portal/notifications.py`` — аз ҳамин модул мегузарад. Санҷиши
такрории «дастӣ» (``if pref.email_enabled: ...``) дар ҷои дигар МАНЪ аст:
маҳз ҳамон нусхабардорӣ буд, ки ``quiet_hours_*``-ро дар тӯли се фаза аз
назар дур монд.

*** ТАРТИБИ ҚОИДАҲО (тартиб МАЪНОДОР аст) ***

1. **Категорияи ҲАТМӢ** (``MANDATORY_CATEGORIES``) — ҳеҷ танзимот ва ҳеҷ соати
   хомӯшӣ онро пахш карда наметавонад. Рамзи OTP, огоҳии вуруди нав ва
   ҳисобномаи мӯҳлаташ гузашта ҳатто соати 03:00 бояд расанд: ин паёмҳо на
   «хабар», балки қисми худи амалиёт ё талаби қонунанд. Агар ин қоида набошад,
   корбар бо як чекбокс худро аз ҳисоби худ маҳрум мекунад ва мо надонем чаро.
2. **Канали хомӯш** → ``channel_disabled``. Ин қарори ОШКОРИ корбар аст ва
   болотар аз соатҳои хомӯшӣ меистад: хомӯш кардани email маънои «ҳеҷ гоҳ»-ро
   дорад, на «дертар».
3. **Соатҳои хомӯшӣ** → ``in_app`` ҲАМЕША мегузарад, ``email``/``sms``
   ба ТАЪХИР меафтанд (``defer_until``), на партофта мешаванд.

   Чаро ``in_app`` истисно аст: он «занг намезанад». Сатри огоҳинома дар
   рӯйхат ҳосил мешавад ва корбар онро субҳ мебинад — маҳз ҳамон рафторе, ки
   ӯ интизор аст. Партофтани он маънои ГУМ шудани далели рӯйдодро дошт.

   Чаро ``defer``, на ``drop``: паёме, ки соати 23:00 ҳосил шуд ва партофта
   шуд, дигар ҳеҷ гоҳ намеояд. ``defer_until`` ба қабати навбат мегӯяд, ки
   ҳамон паёмро дар охири тиреза фиристад.

*** МИНТАҚАИ ВАҚТ: АЗ ШИРКАТ ***

Соати «ҳозир» аз ``company_timezone`` (``apps/common/company_time.py``)
гирифта мешавад — ҳамон манбаи ҳақиқате, ки биллинг «имрӯз»-ро аз он мегирад.

【НУҚТАИ ИВАЗИ ОЯНДА】Агар рӯзе минтақаи вақти ШАХСИИ корбар пайдо шавад
(``User.timezone``), ягона ҷои тағйир функсияи ``_recipient_timezone``-и ҳамин
модул аст: он ҳоло қасдан ба ``company_timezone`` мегузарад ва ҳамаи қоидаҳои
боло аз он мехонанд. Ҳеҷ ҷои дигари код ба минтақаи вақт даст намерасонад.

*** НАБУДАНИ ТАНЗИМОТ ***

Сатри ``NotificationPreference`` барои аксарияти ҷуфтҳои (корбар, рӯйдод)
вуҷуд НАДОРАД — он танҳо ҳангоми даст расондани корбар ба чекбокс сохта
мешавад. Набудани сатр набояд ҳеҷ чизро банд кунад ва набояд садама диҳад:
пешфарз аз ХУДИ майдонҳои модел гирифта мешавад (ниг. ``default_preference``).
"""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass
from typing import Final
from zoneinfo import ZoneInfo

from django.utils import timezone

from apps.common.company_time import company_timezone

from .models import NotificationPreference

__all__ = [
    "ALL_CHANNELS",
    "DEFAULT_CATEGORY",
    "MANDATORY_CATEGORIES",
    "QUIET_HOURS_EVENT_TYPE",
    "Channel",
    "ChannelPreference",
    "DeliveryDecision",
    "DeliveryReason",
    "NotificationCategory",
    "decide_channels",
    "decision_for",
    "default_preference",
    "in_quiet_window",
    "is_allowed",
    "load_preference",
    "quiet_window_end",
    "resolve_channels",
]


class Channel:
    """Номҳои каналҳо — айнан ҳамон сатрҳои ``DeliveryAttempt.Channel``.

    Такрор шуда мешаванд, на import, зеро ``DeliveryAttempt`` сабти ФАКТИ
    кӯшиши таҳвил аст, дарвоза бошад пеш аз ҳар сабт кор мекунад ва набояд ба
    модели журнал вобаста бошад.
    """

    IN_APP: Final = "in_app"
    EMAIL: Final = "email"
    SMS: Final = "sms"


#: Тартиб МАЪНОДОР аст: ``resolve_channels`` маҳз бо ҳамин тартиб бармегардонад,
#: то тестҳо ва log-ҳо ҳамеша як хел хонда шаванд.
ALL_CHANNELS: Final[tuple[str, ...]] = (Channel.IN_APP, Channel.EMAIL, Channel.SMS)

#: ``event_type``-и сатри «ҳамагонӣ» — маҳз он соатҳои хомӯшии КОРБАРро нигоҳ
#: медорад.
#:
#: 【ЧАРО ЛОЗИМ ШУД】``NotificationPreference`` калиди ягонаи
#: ``(user, company, event_type)`` дорад, яъне ҳар сатр ба ЯК навъи рӯйдод
#: тааллуқ дорад. Вале «шаб ба ман паём нафирист» хосияти КОРБАР аст, на
#: хосияти навъи рӯйдод: корбар онро як бор мегузорад ва интизор аст, ки он ба
#: ҲАМА рӯйдодҳо расад. Тағйири схема (кӯчонидани ду майдон ба ҷадвали нави
#: «танзимоти корбар») ҳам миграцияи маълумот мехост, ҳам API-и мавҷударо
#: мешикаст. Ба ҷои он сатри ``event_type="*"`` қарордоди ошкор шуд: сатри
#: навъи МУШАХХАС бартарӣ дорад, вагарна сатри ``*`` хонда мешавад.
QUIET_HOURS_EVENT_TYPE: Final = "*"


class NotificationCategory:
    """Категорияи маъноии паём — на навъи он.

    ``notification_type`` («чӣ рӯй дод») даҳҳо қимат дорад ва бо ҳар фаза зиёд
    мешавад; категория («ин паём чӣ қадар ҳатмист») панҷ-шаш қимат дорад ва
    маҳз он қоидаи дарвозаро муайян мекунад. Ҷудо кардани ин ду маънои онро
    дорад, ки рӯйдоди нав ба таври ХУДКОР ба категорияи дурусти худ меафтад ва
    рӯйхати ``MANDATORY_CATEGORIES`` бетағйир мемонад.
    """

    #: Бехатарии ҳисоб: вуруди нав, тағйири парол, дастгоҳи нашинос.
    SECURITY: Final = "security"
    #: Худи амалиёти вуруд: рамзи OTP, тасдиқи email, даъватнома.
    AUTH: Final = "auth"
    #: Ҳисобнома, мӯҳлати пардохт, бастани дастрасӣ аз рӯи қарз.
    BILLING: Final = "billing"
    #: Талаботи ҳуқуқӣ: тағйири шартнома, огоҳии қонунӣ, нигоҳдории маълумот.
    LEGAL: Final = "legal"
    #: Натиҷаи амали худи корбар (ҳуҷҷат тасдиқ шуд, пардохт қабул шуд).
    TRANSACTIONAL: Final = "transactional"
    #: Ҷараёни кории ҳаррӯза: вазифаи нав, ҳисоботи рӯзона, ёдоварӣ.
    OPERATIONAL: Final = "operational"
    #: Таблиғ ва хабарнома — ЯГОНА категорияе, ки розигӣ талаб мекунад
    #: (ниг. ``services_consent.py``).
    MARKETING: Final = "marketing"


#: Категорияи пешфарз, вақте даъваткунанда онро эълон намекунад.
#:
#: ``OPERATIONAL``, на ``TRANSACTIONAL``: даъваткунандаи бе категория ҳамеша
#: як огоҳиномаи кории оддист ва бояд ба танзимоти корбар ТОБЕЪ бошад. Агар
#: пешфарз ба категорияи ҳатмӣ мебуд, ҳар ҷои фаромӯшшуда дарвозаро убур
#: мекард — маҳз ҳамон камбудие, ки ин модул ислоҳ мекунад.
DEFAULT_CATEGORY: Final = NotificationCategory.OPERATIONAL

#: Категорияҳое, ки ҲЕҶ танзимот ва ҳеҷ соати хомӯшӣ пахш карда наметавонад.
#:
#: Ҳар як бо сабаби ошкор:
#:
#: * ``SECURITY`` — «ба ҳисоби шумо аз дастгоҳи нав даромаданд». Агар корбар
#:   инро хомӯш карда тавонад, рабояндаи ҳисоб онро аввалин кор хомӯш мекунад.
#: * ``AUTH`` — рамзи OTP қисми ХУДИ вуруд аст. Нарасидани он на «паёми
#:   гумшуда», балки «корбар ба система дароварда намешавад» аст.
#: * ``BILLING`` — огоҳии қарз ва мӯҳлат: пас аз он дастрасӣ баста мешавад.
#:   «Ман огоҳ нашудам» ҳам шикояти воқеӣ аст, ҳам хатари ҳуқуқӣ.
#: * ``LEGAL`` — огоҳии ҳатмии қонунӣ; хомӯш кардани он умуман ҳуқуқи мо нест.
#:
#: ``TRANSACTIONAL`` ҚАСДАН ин ҷо НЕСТ: «ҳуҷҷат тасдиқ шуд» паёми муфид аст,
#: вале корбар ҳақ дорад онро хомӯш кунад ва он метавонад то субҳ интизор
#: шавад.
MANDATORY_CATEGORIES: Final[frozenset[str]] = frozenset(
    {
        NotificationCategory.SECURITY,
        NotificationCategory.AUTH,
        NotificationCategory.BILLING,
        NotificationCategory.LEGAL,
    }
)


class DeliveryReason:
    """Кодҳои УСТУВОРИ сабаб — ба log, ба метрика ва ба тестҳо мераванд.

    Сатрҳои озод ин ҷо манъ аст: сабаб дар ``DeliveryAttempt.error_code`` ва дар
    log нигоҳ дошта мешавад ва тағйири матн таҳлили таърихиро мешиканад.
    """

    #: Иҷозат дода шуд.
    ALLOWED: Final = ""
    #: Корбар ин каналро ОШКОРО хомӯш кардааст.
    CHANNEL_DISABLED: Final = "channel_disabled"
    #: Дар тирезаи соатҳои хомӯшӣ — паём ба ``defer_until`` кӯчонида мешавад.
    QUIET_HOURS: Final = "quiet_hours"


@dataclass(frozen=True)
class DeliveryDecision:
    """Қарори дарвоза барои ЯК канал.

    ``defer_until`` танҳо ҳамроҳи ``allowed=False`` ва
    ``reason=QUIET_HOURS`` пур мешавад: он ба даъваткунанда мегӯяд, ки паём
    РАД нашудааст, балки ба ҳамон лаҳза кӯчонида шудааст. ``allowed=False``
    бо ``defer_until=None`` маънои радди ҚАТЪӢ дорад.
    """

    allowed: bool
    channel: str
    reason: str
    defer_until: dt.datetime | None = None


@dataclass(frozen=True)
class ChannelPreference:
    """Танзимоти каналҳо дар шакли БЕТАРАФ аз модел.

    【ЧАРО НЕ ХУДИ ``NotificationPreference``】Дарвоза бояд ҳам корманд
    (``NotificationPreference``), ҳам муштарӣ (``portal.CustomerPreference``)-ро
    хизмат кунад — ва ин ду модел дар ду апп бо номҳои гуногуни майдон
    зиндагӣ мекунанд. Агар дарвоза модели мушаххасро мегирифт,
    ``apps.notifications`` ба ``apps.portal`` вобастагии баръакс пайдо мекард.
    Ҳарду тараф ба ҷои он ҳамин dataclass-и оддиро месозанд ва мантиқи қарор
    ЯГОНА мемонад.
    """

    in_app: bool = True
    email: bool = True
    sms: bool = False
    quiet_hours_start: dt.time | None = None
    quiet_hours_end: dt.time | None = None

    def enabled(self, channel: str) -> bool:
        if channel == Channel.IN_APP:
            return self.in_app
        if channel == Channel.EMAIL:
            return self.email
        if channel == Channel.SMS:
            return self.sms
        # Канали ношинос ҳеҷ гоҳ хомӯшона намегузарад.
        return False


def _field_default(name: str) -> bool:
    """Пешфарзи майдони ``NotificationPreference`` — манбаи ЯГОНАИ ҳақиқат.

    Қиматҳо ин ҷо ТАКРОР навишта намешаванд. Агар рӯзе ``sms_enabled`` дар
    модел ба ``True`` барояд, дарвоза худ ба худ ҳамон қарорро мегирад ва ду
    ҷои ба ҳам номувофиқ пайдо намешавад.

    ``getattr`` истифода мешавад, зеро ``_meta.get_field`` навъи муттаҳидаро
    (``Field | ForeignObjectRel | GenericForeignKey``) бармегардонад ва танҳо
    аввалӣ ``default`` дорад. Ҳамаи се майдони ин ҷо ``BooleanField``-анд —
    fallback-и ``False`` танҳо барои type checker аст ва ҳеҷ гоҳ намерасад.
    """
    field = NotificationPreference._meta.get_field(name)
    return bool(getattr(field, "default", False))


def default_preference() -> ChannelPreference:
    """Пешфарз, вақте сатри танзимот вуҷуд НАДОРАД.

    *** ЧАРО ПЕШФАРЗ АЗ МОДЕЛ ГИРИФТА МЕШАВАД, НА «ҲАМА ФАЪОЛ» ***

    Ҳадафи дарвоза ин аст, ки набудани сатр ҳеҷ чизро БАНД накунад ва садама
    надиҳад. Вале «ҳама фаъол» барои ``sms`` қарори дигар аст: худи модел
    ``sms_enabled = False`` эълон мекунад (SMS ҳанӯз васл нашудааст) ва дар
    аксари қонунгузориҳо SMS-и таблиғотӣ/иттилоотӣ розигии ОШКОР талаб
    мекунад. Пешфарзи «фаъол» маънои онро дошт, ки рӯзи васл шудани провайдер
    ҳамаи корбарони бе сатри танзимот якбора SMS мегиранд — бе ягон розигӣ.

    Аз ин рӯ: ``in_app=True``, ``email=True``, ``sms=False`` — айнан ҳамон
    чизе, ки худи модел мегӯяд. Соатҳои хомӯшӣ пешфарз НЕСТ (``None``): тирезаи
    хомӯшии тахминӣ паёмҳои кориро ба таъхир мепартофт.
    """
    return ChannelPreference(
        in_app=_field_default("in_app_enabled"),
        email=_field_default("email_enabled"),
        sms=_field_default("sms_enabled"),
        quiet_hours_start=None,
        quiet_hours_end=None,
    )


def _from_row(row: NotificationPreference) -> ChannelPreference:
    return ChannelPreference(
        in_app=bool(row.in_app_enabled),
        email=bool(row.email_enabled),
        sms=bool(row.sms_enabled),
        quiet_hours_start=row.quiet_hours_start,
        quiet_hours_end=row.quiet_hours_end,
    )


def load_preference(*, company, recipient, notification_type: str) -> ChannelPreference:
    """Танзимоти корманд барои як навъи рӯйдод.

    Ду сатр хонда мешавад (як пурсиш): сатри навъи МУШАХХАС ва сатри
    ``QUIET_HOURS_EVENT_TYPE``. Сатри мушаххас ҲАМЕША бартарӣ дорад; сатри
    ``*`` пуркунандаи умумист — ҳам барои каналҳо, ҳам барои соатҳои хомӯшӣ.

    *** ЧАРО САТРИ ``*`` ПАРЧАМИ КАНАЛРО НИЗ МЕДИҲАД ***

    Дар аввал ин сатр танҳо соатҳои хомӯширо медод ва парчами канал ҳамеша ё
    аз сатри мушаххас, ё аз пешфарз меомад. QA-и зинда нишон дод, ки ин
    маҳз ҳамон нуқсеро бармегардонад, ки тамоми ин фаза барои куштани он
    вуҷуд дорад: экрани танзимот `in_app_enabled`/`email_enabled`/
    `sms_enabled`-ро маҳз ба сатри ``*`` менависад (он ҷои ЯГОНАи «танзимоти
    умумии ман» аст), ва дарвоза онҳоро нодида мегирифт. Корбар почтаро
    хомӯш мекард, сатр сабт мешуд, ва почта ҳамоно мерафт.

    Тартиби ҳал: сатри мушаххас → сатри ``*`` → пешфарзи модел.
    """
    company_id = getattr(company, "pk", company)
    recipient_id = getattr(recipient, "pk", recipient)
    if company_id is None or recipient_id is None:
        return default_preference()

    rows = {
        row.event_type: row
        for row in NotificationPreference.objects.filter(
            user_id=recipient_id,
            company_id=company_id,
            event_type__in=[notification_type, QUIET_HOURS_EVENT_TYPE],
        )
    }
    exact = rows.get(notification_type)
    wildcard = rows.get(QUIET_HOURS_EVENT_TYPE)

    if exact is None and wildcard is None:
        return default_preference()

    fallback = _from_row(wildcard) if wildcard is not None else default_preference()
    if exact is None:
        return fallback

    base = _from_row(exact)
    # Соатҳои хомӯшии сатри мушаххас танҳо ҳамон вақт эътибор доранд, ки он
    # воқеан тиреза эълон кунад — вагарна тирезаи умумӣ кор мекунад.
    has_own_window = base.quiet_hours_start is not None or base.quiet_hours_end is not None
    return ChannelPreference(
        in_app=base.in_app,
        email=base.email,
        sms=base.sms,
        quiet_hours_start=base.quiet_hours_start if has_own_window else fallback.quiet_hours_start,
        quiet_hours_end=base.quiet_hours_end if has_own_window else fallback.quiet_hours_end,
    )


def _recipient_timezone(company, recipient) -> ZoneInfo:
    """Минтақаи вақте, ки соатҳои хомӯшӣ дар он ҳисоб мешаванд.

    ҲОЛО — минтақаи ШИРКАТ. ``recipient`` қасдан қабул мешавад, вале истифода
    намешавад: маҳз ҳамин ҷо ягона нуқтаи ивазкунӣ аст, агар рӯзе минтақаи
    вақти шахсии корбар пайдо шавад. Ҳамаи қоидаҳои дарвоза аз ҳамин функсия
    мехонанд, бинобар ин он тағйир ба як сатр мешавад ва ҳеҷ ҷои дигар
    даст расондан лозим намеояд.
    """
    del recipient  # ниг. docstring — нуқтаи васли ояндаи `User.timezone`
    return company_timezone(company)


def in_quiet_window(now_time: dt.time, start: dt.time | None, end: dt.time | None) -> bool:
    """Оё ``now_time`` дар тирезаи ``[start, end)`` аст.

    *** ҲОЛАТИ КЛАССИКИИ ХАТО: ТИРЕЗАИ АЗ НИМИШАБ ГУЗАРАНДА ***

    Тирезаи воқеии «шаб» ``22:00–07:00`` аст, яъне ``start > end``. Муқоисаи
    соддалавҳонаи ``start <= now < end`` барои чунин тиреза ҲЕҶ ГОҲ рост
    намеояд ва соатҳои хомӯшӣ хомӯшона кор намекунанд — маҳз ҳамин хатои
    маъмул. Аз ин рӯ ду шоха ошкоро ҷудо шудаанд.

    Фосила НИМКУШОДА аст (``>= start``, ``< end``) — ҳамон қарордоди
    ``company_day_bounds``: лаҳзаи маҳз ``end`` аллакай БЕРУН аст, вагарна
    ``defer_until`` ба худи ҳамон лаҳза мерасид ва паём боз ба тиреза меафтод.

    ``start == end`` ҳамчун «тиреза НЕСТ» хонда мешавад, на «24 соат хомӯш»:
    тирезаи шабонарӯзӣ маънои «ҳеҷ гоҳ нафирист»-ро дошт ва ин бо як хатои
    воридкунӣ ҳамаи паёмҳои корбарро абадӣ мебаст.
    """
    if start is None or end is None or start == end:
        return False
    if start < end:
        return start <= now_time < end
    return now_time >= start or now_time < end


def quiet_window_end(
    *, company, recipient, moment: dt.datetime, start: dt.time | None, end: dt.time | None
) -> dt.datetime | None:
    """Лаҳзаи БАСТА ШУДАНИ тиреза (aware, UTC) — қимати ``defer_until``.

    Барои тирезаи аз нимишаб гузаранда (``22:00–07:00``) ду ҳолати гуногун
    вуҷуд дорад ва ҳарду бояд ҷавоби дуруст диҳанд:

    * соати 23:00 — тиреза ПАГОҲ соати 07:00 баста мешавад;
    * соати 03:00 — тиреза ҲАМИН РӮЗ соати 07:00 баста мешавад.

    Ҳамин ҷуфт маъмултарин хатои ҳисоб аст (ҳарду ҳолат «имрӯз соати 07:00»
    ҳисоб мешаванд ва паёми соати 23:00 ба ГУЗАШТА кӯчонида мешавад — яъне
    фавран мебарояд ва тиреза бемаъно мешавад).

    ЭЗОҲ дар бораи DST: ``datetime.combine(..., tzinfo=zone)`` соати такрории
    гузариши тобистонаро бо ``fold=0`` мегирад. Хатои ҳадди аксар як соат аст
    ва танҳо ду бор дар як сол — барои таъхири огоҳинома қобили қабул; барои
    сана (биллинг) ҳамон қарори ``company_day_bounds`` кор мекунад.
    """
    if start is None or end is None or start == end:
        return None
    zone = _recipient_timezone(company, recipient)
    local = moment.astimezone(zone)
    today = local.date()
    # Тирезаи оддӣ (22:00→23:00) ва шохаи «ҳанӯз пеш аз end» (03:00 дар
    # 22:00–07:00) ҳарду ҲАМИН РӮЗ баста мешаванд.
    day = today
    if start > end and local.time() >= start:
        # Мо дар қисми ПЕШ АЗ нимишаби тиреза ҳастем — он пагоҳ баста мешавад.
        day = today + dt.timedelta(days=1)
    closes = dt.datetime.combine(day, end, tzinfo=zone)
    return closes.astimezone(dt.UTC)


def decide_channels(
    *,
    company,
    preference: ChannelPreference,
    category: str = DEFAULT_CATEGORY,
    recipient=None,
    moment: dt.datetime | None = None,
    channels: tuple[str, ...] = ALL_CHANNELS,
) -> tuple[DeliveryDecision, ...]:
    """Ядрои қарор — ҳам корманд, ҳам муштарӣ аз ҳамин ҷо мегузаранд.

    ``preference`` аллакай аз модели мушаххас ҷудо карда шудааст, бинобар ин
    ин функсия ба ҳеҷ ҷадвал даст намерасонад ва пурра тестшаванда аст.
    """
    instant = moment or timezone.now()
    if timezone.is_naive(instant):
        instant = timezone.make_aware(instant, timezone.get_current_timezone())

    mandatory = category in MANDATORY_CATEGORIES
    local_time = instant.astimezone(_recipient_timezone(company, recipient)).time()
    quiet = not mandatory and in_quiet_window(
        local_time, preference.quiet_hours_start, preference.quiet_hours_end
    )
    defer_until = (
        quiet_window_end(
            company=company,
            recipient=recipient,
            moment=instant,
            start=preference.quiet_hours_start,
            end=preference.quiet_hours_end,
        )
        if quiet
        else None
    )

    decisions: list[DeliveryDecision] = []
    for channel in channels:
        # 1. Категорияи ҳатмӣ — болотар аз ҳама.
        if mandatory:
            decisions.append(DeliveryDecision(True, channel, DeliveryReason.ALLOWED, None))
            continue
        # 2. Қарори ошкори корбар.
        if not preference.enabled(channel):
            decisions.append(
                DeliveryDecision(False, channel, DeliveryReason.CHANNEL_DISABLED, None)
            )
            continue
        # 3. Соатҳои хомӯшӣ — `in_app` намегузарад, зеро он «занг намезанад».
        if quiet and channel != Channel.IN_APP:
            decisions.append(
                DeliveryDecision(False, channel, DeliveryReason.QUIET_HOURS, defer_until)
            )
            continue
        decisions.append(DeliveryDecision(True, channel, DeliveryReason.ALLOWED, None))
    return tuple(decisions)


def resolve_channels(
    *,
    company,
    recipient,
    notification_type: str,
    category: str = DEFAULT_CATEGORY,
    moment: dt.datetime | None = None,
) -> tuple[DeliveryDecision, ...]:
    """Дарвозаи ЯГОНА барои гирандаи КОРМАНД.

    Ҳамеша се қарор бармегардонад (``in_app``, ``email``, ``sms``) — ҳатто
    барои каналҳои ҳанӯз васлнашуда. Даъваткунанда каналҳои ба худ лозимаро
    интихоб мекунад ва ҳеҷ гоҳ маҷбур намешавад «набудани қарор»-ро тафсир
    кунад.
    """
    preference = load_preference(
        company=company, recipient=recipient, notification_type=notification_type
    )
    return decide_channels(
        company=company,
        preference=preference,
        category=category,
        recipient=recipient,
        moment=moment,
    )


def decision_for(decisions: tuple[DeliveryDecision, ...], channel: str) -> DeliveryDecision | None:
    """Қарори як канал аз натиҷаи ``resolve_channels``."""
    for decision in decisions:
        if decision.channel == channel:
            return decision
    return None


def is_allowed(decisions: tuple[DeliveryDecision, ...], channel: str) -> bool:
    """Кӯтоҳнавис барои даъваткунандагоне, ки танҳо ҳа/не мехоҳанд."""
    decision = decision_for(decisions, channel)
    return bool(decision and decision.allowed)
