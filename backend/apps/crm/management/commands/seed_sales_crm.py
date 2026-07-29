"""Сиди ДЕТЕРМИНИСТӢ ва ИДЕМПОТЕНТИ маълумоти demo барои фурӯш ва CRM.

Истифода::

    python manage.py seed_sales_crm --demo
    python manage.py seed_sales_crm --demo --company-slug demo
    python manage.py seed_sales_crm --reset-demo          # ТАНҲО тозакунӣ
    python manage.py seed_sales_crm --demo --reset-demo   # тозакунӣ + сиди нав

Фармон занҷири пурраи фурӯшро месозад::

    CRMContact -> Lead (qualified) -> Opportunity -> UnitInterest
               -> PropertyShowing -> Reservation

**Маркери demo.** Ҳар сатре, ки ин фармон месозад, дар як майдони МАВҶУДАи
матнӣ пешванди устувори ``DEMO-``/``demo-`` мегирад. Модели нав ва майдони нав
илова НАМЕШАВАД — маркер аз он майдоне гирифта мешавад, ки аллакай маҳз барои
истиноди беруна пешбинӣ шудааст:

======================  ==============================  ======================
Модел                   Майдони маркер                  Намунаи қимат
======================  ==============================  ======================
``LeadSource``          ``code``                        ``demo-website``
``LostReason``          ``code``                        ``demo-price``
``ActivityType``        ``description``                 ``DEMO-ACTIVITY-TYPE``
``SalesTeam``           ``code``                        ``demo-sales-dushanbe``
``CRMContact``          ``document_reference``          ``DEMO-DOC-001``
``Lead``                ``campaign_reference``          ``DEMO-LEAD-001``
``Opportunity``         ``external_reference``          ``DEMO-DEAL-001``
``UnitInterest``        ``note``                        ``DEMO-INTEREST-001 …``
``CRMActivity``         ``external_reference``          ``DEMO-ACT-001``
``CRMNote``             ``body``                        ``DEMO-NOTE-001 …``
``PropertyShowing``     ``agent_comment``               ``DEMO-SHOWING-001 …``
``Reservation``         ``reservation_number``          ``RES-DEMO-001``
======================  ==============================  ======================

Маҳз ҳамин маркер ``--reset-demo``-ро аз «пок кардани ҳама чиз» фарқ мекунад:
тозакунӣ САТРИ ДАСТИИ КОРБАРРО ҳеҷ гоҳ ламс намекунад, зеро сатри дастӣ ин
пешвандро надорад. Бо ҳамин сабаб upsert низ маҳз бо ҳамин пешванд ҷустуҷӯ
мекунад (ниг. ``_upsert``) — ҳеҷ ҷустуҷӯи «аз рӯи ном» вуҷуд надорад, вагарна
контакти воқеии «Фирӯз Саидов» ҳангоми иҷрои сид аз нав навишта мешуд.

``ActivityType`` истиснои назаррас аст: ``code``-и он луғати БАСТА дорад
(``call``/``email``/…), бинобар ин пешвандро ба ``code`` гузоштан мумкин нест
ва маркер ба ``description`` мегузарад. Агар ширкат аллакай сатри ХУДРО бо
ҳамон код дошта бошад, сид онро ҳамон тавр истифода мебарад ва ҲЕҶ чиз
наменависад — сатри бемаркер ҳангоми тозакунӣ низ намемонад.

``DealStage``-и системавӣ маркер намегирад ва тозакунӣ онро НАМЕБАРАД: ин 12
марҳила қисми конфигуратсияи ВОҚЕИИ ширкатанд (мантиқи конверсия ва ҳисобот ба
онҳо такя мекунад), онҳо тавассути ``ensure_system_deal_stages`` — ҳамон як
хидмати муштарак — сохта мешаванд ва худи модел несткунии онҳоро манъ мекунад.

**Детерминизм.** Ҳеҷ ``random``-и глобалӣ ва ҳеҷ ``datetime.now()``-и бевосита
истифода намешавад. Матнҳо аз ``random.Random(seed)``-и БО SEED-и устувор
интихоб мешаванд (ҳар блок seed-и худро дорад, то тағйир дар як блок матни
блоки дигарро наҷунбонад). Ҳамаи санаҳо нисбат ба ЛАНГАРИ рӯз ҳисоб мешаванд —
соати 09:00-и имрӯз дар минтақаи вақти лоиҳа (``_day_anchor``). Лангар ду
хосият медиҳад: маълумот ҳамеша нисбат ба «ҳозира» мантиқӣ мемонад (банди
мӯҳлатгузашта дар гузашта, намоиши нақшавӣ дар оянда), вале ду иҷро дар як рӯз
АЙНАН ҳамон қиматҳоро медиҳанд — ва ҳамин ба ``_upsert`` имкон медиҳад, ки дар
иҷрои дуюм умуман ҳеҷ чиз нанависад.

**Махфият.** Номҳо тоҷикии реалистӣ, вале email ҳамеша дар домени
``@example.test`` (RFC 6761 — ҳеҷ гоҳ ба почтаи воқеӣ намеравад) ва телефон
танҳо дар диапазони ``+99290000xxxx``. ``document_reference`` ТАНҲО истиноди
ниқобпӯшидаи ``DEMO-DOC-xxx`` аст — ҳеҷ рақами ба шиносномаи ҳақиқӣ монанд
сохта намешавад. Матни ёддоштҳо маълумоти ҳассос надорад.

**Пайванд ба инвентари Phase 2.** Ягон ``Unit`` дар ин ҷо СОХТА НАМЕШАВАД:
объектҳо аз ``Unit.objects.for_company(...)`` интихоб мешаванд ва агар инвентар
намерасад, ``seed_property_inventory --demo`` идемпотентӣ даъват мешавад. Банди
ФАЪОЛ танҳо объекти ``available`` мегирад ва ҳар банди фаъол объекти ҶУДОГОНА —
инварианти «як объект — як банди фаъол» (``uq_reservation_active_unit``) вайрон
намешавад.
"""

from __future__ import annotations

import random
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.companies.models import Company
from apps.crm.models import (
    ActivityType,
    CRMActivity,
    CRMContact,
    CRMHistorySource,
    CRMNote,
    CRMPriority,
    DealStage,
    Lead,
    LeadSource,
    LostReason,
    Opportunity,
    PropertyShowing,
    SalesTeam,
    UnitInterest,
)
from apps.crm.services_interests import price_snapshot as interest_price_snapshot
from apps.crm.services_interests import unit_snapshot as interest_unit_snapshot
from apps.crm.services_opportunities import compute_weighted_value, ensure_system_deal_stages
from apps.memberships.models import Membership
from apps.properties.models import DiscountType, Unit
from apps.reservations.models import Reservation
from apps.reservations.services import price_snapshot as reservation_price_snapshot

# --- Маркерҳо ва seed --------------------------------------------------------
#: Пешванди маркер барои майдонҳои матнии ҲАРФИ КАЛОН (истиноди беруна).
DEMO_PREFIX = "DEMO-"
#: Пешванди маркер барои ``SlugField``-ҳо (``code``-и луғатҳо ва даста).
DEMO_CODE_PREFIX = "demo-"
#: Пешванди рақами банд — маҳз бо ҳамин ``--reset-demo`` бандро мешиносад.
DEMO_RESERVATION_PREFIX = "RES-DEMO-"
#: Домени resolve-нашаванда (RFC 6761): почтаи demo ҳеҷ гоҳ ба берун намеравад.
DEMO_EMAIL_DOMAIN = "example.test"
#: Диапазони телефонҳои demo дар шакли НОРМАЛИЗАТСИЯшуда (танҳо рақам).
DEMO_PHONE_PREFIX = "99290000"
#: Seed-и устувори генератори тасодуфӣ — тағйири он маълумотро дигар мекунад.
DEMO_SEED = "buildhub-sales-crm-demo-v1"

# --- Ҳаҷми маълумот ----------------------------------------------------------
#: Ҳаҷмҳои ҳадафӣ. Танҳо шумораи банд метавонад ба инвентари ВОҚЕӢ мутобиқ шавад
#: (агар объекти озод камтар бошад), боқӣ аз инвентар вобаста нест.
CONTACT_COUNT = 50
LEAD_COUNT = 60
OPPORTUNITY_COUNT = 35
INTEREST_COUNT = 80
ACTIVITY_COUNT = 50
NOTE_COUNT = 20
SHOWING_COUNT = 25
RESERVATION_COUNT = 15

# --- Луғатҳо -----------------------------------------------------------------
#: (code, name, source_type) — 10 манбаи lead.
LEAD_SOURCES: tuple[tuple[str, str, str], ...] = (
    (f"{DEMO_CODE_PREFIX}website", "Сайти расмӣ", LeadSource.SourceType.WEBSITE),
    (f"{DEMO_CODE_PREFIX}call-center", "Занг ба маркази тамос", LeadSource.SourceType.PHONE),
    (f"{DEMO_CODE_PREFIX}walk-in", "Ташриф ба офиси фурӯш", LeadSource.SourceType.WALK_IN),
    (f"{DEMO_CODE_PREFIX}referral", "Тавсияи муштарӣ", LeadSource.SourceType.REFERRAL),
    (f"{DEMO_CODE_PREFIX}instagram", "Instagram", LeadSource.SourceType.SOCIAL_MEDIA),
    (f"{DEMO_CODE_PREFIX}facebook", "Facebook", LeadSource.SourceType.SOCIAL_MEDIA),
    (f"{DEMO_CODE_PREFIX}billboard", "Реклама дар кӯча", LeadSource.SourceType.ADVERTISING),
    (f"{DEMO_CODE_PREFIX}partner-bank", "Шарики бонкӣ", LeadSource.SourceType.PARTNER),
    (f"{DEMO_CODE_PREFIX}expo", "Намоишгоҳи амволи ғайриманқул", LeadSource.SourceType.EVENT),
    (f"{DEMO_CODE_PREFIX}repeat-client", "Муштарии такрорӣ", LeadSource.SourceType.OTHER),
)

#: (code, name) — 8 сабаби гум шудани lead/deal.
LOST_REASONS: tuple[tuple[str, str], ...] = (
    (f"{DEMO_CODE_PREFIX}price-too-high", "Нарх барои муштарӣ баланд аст"),
    (f"{DEMO_CODE_PREFIX}no-financing", "Маблағгузорӣ тасдиқ нашуд"),
    (f"{DEMO_CODE_PREFIX}chose-competitor", "Объекти рақибро интихоб кард"),
    (f"{DEMO_CODE_PREFIX}location", "Ҷойгиршавӣ мувофиқ нест"),
    (f"{DEMO_CODE_PREFIX}timing", "Мӯҳлати супоридан мувофиқ нест"),
    (f"{DEMO_CODE_PREFIX}no-contact", "Муштарӣ ба тамос намебарояд"),
    (f"{DEMO_CODE_PREFIX}changed-plans", "Нақшаи харид тағйир ёфт"),
    (f"{DEMO_CODE_PREFIX}duplicate", "Дархости такрорӣ"),
)

#: (code, name) — 9 навъи фаъолият; ``code`` луғати БАСТАи модел аст.
ACTIVITY_TYPES: tuple[tuple[str, str], ...] = (
    (ActivityType.Code.CALL, "Занги телефонӣ"),
    (ActivityType.Code.EMAIL, "Мактуби электронӣ"),
    (ActivityType.Code.MEETING, "Вохӯрӣ дар офис"),
    (ActivityType.Code.SHOWING, "Намоиши объект"),
    (ActivityType.Code.TASK, "Вазифаи дохилӣ"),
    (ActivityType.Code.MESSAGE, "Паём дар мессенҷер"),
    (ActivityType.Code.NOTE, "Ёддошти хидматӣ"),
    (ActivityType.Code.FOLLOW_UP, "Пайгирии дархост"),
    (ActivityType.Code.OTHER, "Амали дигар"),
)

#: (code, name, city) — 3 дастаи фурӯш.
SALES_TEAMS: tuple[tuple[str, str, str], ...] = (
    (f"{DEMO_CODE_PREFIX}sales-dushanbe", "Фурӯши Душанбе", "Душанбе"),
    (f"{DEMO_CODE_PREFIX}sales-khujand", "Фурӯши Хуҷанд", "Хуҷанд"),
    (f"{DEMO_CODE_PREFIX}sales-online", "Фурӯши онлайн", "Душанбе"),
)

# --- Номҳо (тоҷикии реалистӣ + шакли лотинӣ барои email) ---------------------
MALE_FIRST_NAMES: tuple[tuple[str, str], ...] = (
    ("Фирӯз", "firuz"),
    ("Сомон", "somon"),
    ("Шоҳрух", "shohruh"),
    ("Далер", "daler"),
    ("Рустам", "rustam"),
    ("Комрон", "komron"),
    ("Сино", "sino"),
    ("Умед", "umed"),
    ("Ҷамшед", "jamshed"),
    ("Бахтиёр", "bakhtiyor"),
    ("Хуршед", "khurshed"),
    ("Насим", "nasim"),
    ("Иброҳим", "ibrohim"),
)
MALE_LAST_NAMES: tuple[tuple[str, str], ...] = (
    ("Саидов", "saidov"),
    ("Каримзода", "karimzoda"),
    ("Назаров", "nazarov"),
    ("Шарипов", "sharipov"),
    ("Мирзоев", "mirzoev"),
    ("Ҷалилов", "jalilov"),
    ("Раҷабов", "rajabov"),
    ("Ашӯров", "ashurov"),
    ("Давлатов", "davlatov"),
    ("Икромов", "ikromov"),
    ("Ҳакимов", "hakimov"),
)
FEMALE_FIRST_NAMES: tuple[tuple[str, str], ...] = (
    ("Манижа", "manizha"),
    ("Нозанин", "nozanin"),
    ("Ситора", "sitora"),
    ("Мадина", "madina"),
    ("Зарина", "zarina"),
    ("Гулнора", "gulnora"),
    ("Парвина", "parvina"),
    ("Дилноза", "dilnoza"),
    ("Шаҳноза", "shahnoza"),
    ("Мунира", "munira"),
    ("Малика", "malika"),
    ("Рухшона", "rukhshona"),
)
FEMALE_LAST_NAMES: tuple[tuple[str, str], ...] = (
    ("Раҳимова", "rahimova"),
    ("Юсупова", "yusupova"),
    ("Холова", "kholova"),
    ("Одинаева", "odinaeva"),
    ("Сафарова", "safarova"),
    ("Нуриддинова", "nuriddinova"),
    ("Қосимова", "qosimova"),
    ("Бобоева", "boboeva"),
    ("Тошматова", "toshmatova"),
)

ORGANIZATION_NAMES: tuple[str, str] = ("ҶДММ", "ҶСК")
ORGANIZATION_WORDS: tuple[str, ...] = (
    "Сохтмонсервис",
    "Бинокор",
    "Осиёи Марказӣ",
    "Нурафшон",
    "Пайванд",
    "Ганҷинаи Сомон",
)

CITIES: tuple[str, ...] = ("Душанбе", "Хуҷанд", "Бохтар", "Кӯлоб", "Истаравшан")
DISTRICTS: tuple[str, ...] = ("Сино", "Фирдавсӣ", "Шоҳмансур", "Исмоили Сомонӣ", "И. Сомонӣ")

# --- Нақшаҳои ҳолат (детерминистӣ, дастӣ навишташуда) ------------------------
#: Ҳолати ҳар яке аз 60 lead. Индексҳои 0..34 занҷири пурра доранд (deal мавҷуд
#: аст), бинобар ин ``converted``; боқӣ қубури кушодаи воқеиро тақлид мекунад.
LEAD_STATUS_PLAN: tuple[str, ...] = (
    *([Lead.Status.CONVERTED] * 35),
    *([Lead.Status.QUALIFIED] * 5),
    *([Lead.Status.CONTACTED] * 6),
    *([Lead.Status.ASSIGNED] * 5),
    *([Lead.Status.NEW] * 4),
    *([Lead.Status.UNQUALIFIED] * 2),
    *([Lead.Status.LOST] * 2),
    Lead.Status.ARCHIVED,
)

#: Lead-ҳои «гарм» (hot) — ҳамаашон дар қубури КУШОДА, то dashboard маъно дошта
#: бошад: lead-и converted аллакай ба deal кӯчидааст ва «гарм» будани он чизе
#: намедиҳад.
HOT_LEAD_INDEXES: frozenset[int] = frozenset({35, 36, 40, 41, 51})

#: Lead-ҳои БЕ масъул — дар dashboard-и «тақсимнашуда» пайдо мешаванд.
UNASSIGNED_LEAD_INDEXES: frozenset[int] = frozenset({51, 54, 59})

#: Марҳилаи ҳар яке аз 35 deal. 0..14 занҷири пурра (банди объект доранд);
#: 15..34 қубури боқимонда. ҲАР 12 марҳилаи системавӣ намояндагӣ дорад.
OPPORTUNITY_STAGE_PLAN: tuple[str, ...] = (
    # --- 0..14: занҷирҳои пурра, ҳар кадом як банди объект дорад ---
    DealStage.Code.RESERVATION,
    DealStage.Code.RESERVATION,
    DealStage.Code.RESERVATION,
    DealStage.Code.READY_FOR_CONTRACT,
    DealStage.Code.READY_FOR_CONTRACT,
    DealStage.Code.READY_FOR_CONTRACT,
    DealStage.Code.RESERVATION,
    DealStage.Code.UNIT_SELECTION,
    DealStage.Code.SHOWING,
    DealStage.Code.SHOWING,
    DealStage.Code.CANCELLED,
    DealStage.Code.CANCELLED,
    DealStage.Code.LOST,
    DealStage.Code.LOST,
    DealStage.Code.WON,
    # --- 15..34: қубури кушода ---
    DealStage.Code.NEW,
    DealStage.Code.NEW,
    DealStage.Code.NEW,
    DealStage.Code.CONTACTED,
    DealStage.Code.CONTACTED,
    DealStage.Code.CONTACTED,
    DealStage.Code.QUALIFIED,
    DealStage.Code.QUALIFIED,
    DealStage.Code.QUALIFIED,
    DealStage.Code.NEEDS_ANALYSIS,
    DealStage.Code.NEEDS_ANALYSIS,
    DealStage.Code.UNIT_SELECTION,
    DealStage.Code.SHOWING,
    DealStage.Code.NEGOTIATION,
    DealStage.Code.NEGOTIATION,
    DealStage.Code.RESERVATION,
    DealStage.Code.READY_FOR_CONTRACT,
    DealStage.Code.WON,
    DealStage.Code.LOST,
    DealStage.Code.CANCELLED,
)

#: Марҳилаи ХОТИМАВӢ -> ҳолати deal. Ҳолат аз марҳила ҳосил мешавад, на ҷудо
#: интихоб карда мешавад: вагарна deal-и дар марҳилаи ``won`` бо ҳолати ``open``
#: пайдо мешуд ва ҳисоботи «бурд» бо қубур намехонд.
_CLOSING_STAGE_STATUS: dict[str, str] = {
    DealStage.Code.WON: Opportunity.Status.WON,
    DealStage.Code.LOST: Opportunity.Status.LOST,
    DealStage.Code.CANCELLED: Opportunity.Status.CANCELLED,
}

#: Deal-ҳои «кӯҳна» (stale) — марҳиларо кайҳо боз тарк накардаанд; маҳз ҳамин
#: dashboard-и «диққат лозим аст»-ро санҷидашаванда мекунад.
STALE_OPPORTUNITY_INDEXES: frozenset[int] = frozenset({28, 29, 30})

#: Ҳолати ҳар яке аз 15 банд. Ҳафтои аввал банди ФАЪОЛ аст (``pending``/
#: ``active``/``confirmed``), бинобар ин ҳар кадом объекти ҶУДОГОНАи
#: ``available`` мегирад.
RESERVATION_STATUS_PLAN: tuple[str, ...] = (
    Reservation.Status.ACTIVE,
    Reservation.Status.ACTIVE,
    Reservation.Status.ACTIVE,
    Reservation.Status.CONFIRMED,
    Reservation.Status.CONFIRMED,
    Reservation.Status.CONFIRMED,
    Reservation.Status.PENDING,
    Reservation.Status.DRAFT,
    Reservation.Status.EXPIRED,
    Reservation.Status.EXPIRED,
    Reservation.Status.CANCELLED,
    Reservation.Status.CANCELLED,
    Reservation.Status.RELEASED,
    Reservation.Status.RELEASED,
    Reservation.Status.CONVERTED_TO_CONTRACT,
)

#: Ҳолати ҳар яке аз 25 намоиш — ``scheduled``/``confirmed``/``completed``/
#: ``no_show`` ҳатман намояндагӣ доранд.
SHOWING_STATUS_PLAN: tuple[str, ...] = (
    *([PropertyShowing.Status.COMPLETED] * 8),
    *([PropertyShowing.Status.CONFIRMED] * 4),
    *([PropertyShowing.Status.SCHEDULED] * 3),
    *([PropertyShowing.Status.NO_SHOW] * 3),
    *([PropertyShowing.Status.CANCELLED] * 3),
    *([PropertyShowing.Status.RESCHEDULED] * 2),
    *([PropertyShowing.Status.SCHEDULED] * 2),
)

#: Ҳолати ҳар яке аз 50 фаъолият. Индексҳои 30..34 ``planned``-и вақташон
#: ГУЗАШТАанд — маҳз онҳо «мӯҳлатгузашта»-и dashboard-ро месозанд.
ACTIVITY_STATUS_PLAN: tuple[str, ...] = (
    *([CRMActivity.Status.COMPLETED] * 20),
    *([CRMActivity.Status.PLANNED] * 15),
    *([CRMActivity.Status.IN_PROGRESS] * 5),
    *([CRMActivity.Status.CANCELLED] * 5),
    *([CRMActivity.Status.MISSED] * 5),
)
#: Фаъолиятҳои мӯҳлатгузашта (``planned`` + вақти гузашта).
OVERDUE_ACTIVITY_INDEXES: frozenset[int] = frozenset({30, 31, 32, 33, 34})
#: Фаъолиятҳои ХУСУСӢ — танҳо иҷрокунанда ва идора мебинанд.
PRIVATE_ACTIVITY_INDEXES: frozenset[int] = frozenset({7, 23, 41})
#: Ёддоштҳои ХУСУСӢ.
PRIVATE_NOTE_INDEXES: frozenset[int] = frozenset({2, 8, 13, 17})

#: Контактҳои VIP ва сиёҳ — ҳар ду ҳолат дар demo ҳатман ҳаст.
VIP_CONTACT_INDEXES: frozenset[int] = frozenset({2, 11, 24})
BLACKLISTED_CONTACT_INDEXES: frozenset[int] = frozenset({37, 46})

#: Ҳолатҳои ``Unit``, ки худи ҳамин сид мегузорад — ва танҳо ҳаминҳо ҳангоми
#: ``--reset-demo`` ба ``available`` бармегарданд.
SEED_MANAGED_UNIT_STATUSES: tuple[str, ...] = (
    Unit.Status.RESERVED,
    Unit.Status.BOOKED,
    Unit.Status.SOLD,
)


# --- Ёридиҳандаҳои умумӣ -----------------------------------------------------
def _rng(block: str) -> random.Random:
    """Генератори ҶУДОГОНАи ҳар блок бо seed-и устувор.

    Ҳар блок (контакт, lead, ёддошт …) генератори худро мегирад, то илова
    кардани як сатр дар блоки аввал матни ҳамаи блокҳои баъдиро наҷунбонад —
    вагарна ҳар тағйири хурд тамоми маълумоти demo-ро аз нав менавишт.
    """
    return random.Random(f"{DEMO_SEED}:{block}")


def _day_anchor(now: datetime) -> datetime:
    """Лангари рӯз: соати 09:00-и ИМРӮЗ дар минтақаи вақти лоиҳа.

    Ҳамаи санаҳои маълумоти demo нисбат ба ҳамин лаҳза бо фосилаҳои СОБИТ
    ҳисоб мешаванд. Ин ду талаботро якҷоя қонеъ мекунад: маълумот нисбат ба
    «ҳозира» ҳамеша мантиқӣ мемонад (банди мӯҳлатгузашта дар гузашта, намоиши
    нақшавӣ дар оянда), вале ду иҷро дар як рӯз АЙНАН ҳамон қиматҳоро медиҳанд
    ва иҷрои дуюм ба база чизе наменависад.
    """
    local = timezone.localtime(now)
    return local.replace(hour=9, minute=0, second=0, microsecond=0)


def _differs(row: Any, field: str, value: Any) -> bool:
    """Оё қимати майдон аз қимати ҳадаф фарқ мекунад? (FK-ро аз рӯи ``pk``)"""
    current = getattr(row, field)
    if hasattr(current, "pk") or hasattr(value, "pk"):
        return getattr(current, "pk", None) != getattr(value, "pk", None)
    return bool(current != value)


def _upsert(
    model: Any,
    *,
    company: Any,
    marker_field: str,
    marker: str,
    values: dict,
    frozen: dict | None = None,
) -> Any:
    """Сатри МАРКЕРДОРи demo-ро идемпотентӣ месозад ё навсозӣ мекунад.

    Ҷустуҷӯ ҳамеша бо ПЕШВАНДи устувори маркер меравад (``DEMO-LEAD-001``), на
    бо матни пурра ва ҳаргиз на бо ном: матни намоишӣ метавонад дар нусхаи
    оянда тағйир ёбад, вале шиноса ҳамон мемонад ва иҷрои такрорӣ сатри дуюм
    намесозад. Азбаски филтр ҳатман пешванди demo-ро талаб мекунад, сатри
    ДАСТИИ корбар ба ин ҷустуҷӯ ҳеҷ гоҳ намеафтад ва навишта намешавад.

    ``frozen`` майдонҳое мебарад, ки ТАНҲО ҳангоми сохтан навишта мешаванд —
    snapshot-и нарх ва объект. Онҳо аз рӯи қарордоди домен «мунҷамид»-анд: агар
    сид онҳоро дар иҷрои дуюм аз нав менавишт, ҳамон чизе гум мешуд, ки барои он
    snapshot вуҷуд дорад (нархи ба муштарӣ гуфташуда дар лаҳзаи пешниҳод).

    Навиштан танҳо ҳангоми ВОҚЕАН тағйир ёфтани қимат иҷро мешавад: иҷрои дуюм
    дар як рӯз ягон ``UPDATE`` намедиҳад ва ``updated_at``/``row_version``-ро
    беҳуда намеҷунбонад.
    """
    row = (
        model.objects.filter(company=company, **{f"{marker_field}__startswith": marker})
        .order_by("created_at", "id")
        .first()
    )
    if row is None:
        return model.objects.create(company=company, **values, **(frozen or {}))
    changed = [field for field, value in values.items() if _differs(row, field, value)]
    if changed:
        for field in changed:
            setattr(row, field, values[field])
        row.save(update_fields=[*changed, "updated_at"])
    return row


def _company_users(company: Any) -> list[Any]:
    """Корбарони ФАЪОЛи ширкат бо тартиби устувор (аз рӯи email).

    Сид корбари нав намесозад: масъулиятро танҳо ба аъзоёни ВОҚЕИИ ширкат
    тақсим мекунад. Агар ширкат аъзо надошта бошад, ҳамаи майдонҳои масъул
    ``NULL`` мемонанд — ин ҳам ҳолати эътибории домен аст.
    """
    memberships = (
        Membership.objects.for_company(company)
        .filter(status=Membership.Status.ACTIVE)
        .select_related("user")
        .order_by("user__email")
    )
    return [membership.user for membership in memberships]


def _pick(users: list[Any], index: int) -> Any:
    """Масъулро аз рӯи индекс давра ба давра интихоб мекунад."""
    if not users:
        return None
    return users[index % len(users)]


def _person(index: int) -> dict[str, str]:
    """Ном/насаби тоҷикӣ ва шакли лотинии он барои индекси додашуда.

    Ҷинс аз рӯи ҷуфт-тоқ будани индекс муайян мешавад, то насаб бо ном
    мувофиқ бошад (``-ов`` / ``-ова``) — маълумоти demo набояд ғалати
    ошкорои забонӣ дошта бошад.
    """
    is_female = index % 2 == 1
    slot = index // 2
    if is_female:
        first, first_latin = FEMALE_FIRST_NAMES[slot % len(FEMALE_FIRST_NAMES)]
        last, last_latin = FEMALE_LAST_NAMES[slot % len(FEMALE_LAST_NAMES)]
        gender = CRMContact.Gender.FEMALE
    else:
        first, first_latin = MALE_FIRST_NAMES[slot % len(MALE_FIRST_NAMES)]
        last, last_latin = MALE_LAST_NAMES[slot % len(MALE_LAST_NAMES)]
        gender = CRMContact.Gender.MALE
    return {
        "first_name": first,
        "last_name": last,
        "gender": gender,
        "latin": f"{first_latin}.{last_latin}",
    }


def _demo_email(latin: str, index: int) -> str:
    """``firuz.saidov.001@example.test`` — ҳамеша дар домени санҷишӣ."""
    return f"{latin}.{index + 1:03d}@{DEMO_EMAIL_DOMAIN}"


def _demo_phone(index: int) -> str:
    """``992900000001`` — шакли нормализатсияшуда дар диапазони demo."""
    return f"{DEMO_PHONE_PREFIX}{index + 1:04d}"


# --- Иҷозати тозакунӣ --------------------------------------------------------
def assert_reset_allowed() -> None:
    """``--reset-demo`` берун аз муҳити рушд ТАМОМАН манъ аст.

    Тозакунӣ сатрҳоро ҶИСМОНӢ нест мекунад ва бебозгашт аст. Ду дарвоза:
    ``DEBUG=True`` (мошини рушд) Ё танзимоти ОШКОРОи ``ALLOW_DEMO_RESET=true``.
    ``production.py`` парчамро ба ``False`` мустаҳкам мекунад, бинобар ин ҳатто
    ``.env``-и нодуруст онро кушода наметавонад.
    """
    if settings.DEBUG or getattr(settings, "ALLOW_DEMO_RESET", False):
        return
    raise CommandError(
        "`--reset-demo` дар ин муҳит манъ аст: он маълумотро ҶИСМОНӢ нест мекунад. "
        "Барои иҷозат DEBUG=True бошад ё ALLOW_DEMO_RESET=true гузошта шавад."
    )


# --- Тозакунии маълумоти demo ------------------------------------------------
def _restore_units(company: Any, reservations: list[Any]) -> int:
    """Объектҳои бо банди demo машғулшударо ба ``available`` бармегардонад.

    Танҳо объектҳое ламс мешаванд, ки (1) бо банди МАРКЕРДОРи demo пайвастанд ва
    (2) ҳоло маҳз дар яке аз ҳолатҳое ҳастанд, ки худи ҳамин сид мегузорад
    (``reserved``/``booked``/``sold``). Объекти дастии корбар ба ҳеҷ банди demo
    пайваст нест, бинобар ин ба ин филтр намеафтад.

    Навиштан бо ``queryset.update()`` меравад: ин барқарорсозии ФИКСТУРА аст,
    на амали доменӣ — сатри таърих ва аудити амали сохта набояд пайдо шавад.
    """
    unit_ids = {reservation.unit_id for reservation in reservations}
    if not unit_ids:
        return 0
    return int(
        Unit.objects.for_company(company)
        .filter(pk__in=unit_ids, status__in=SEED_MANAGED_UNIT_STATUSES)
        .update(status=Unit.Status.AVAILABLE, reservation_expires_at=None)
    )


def reset_demo_data(company: Any) -> dict[str, int]:
    """ТАНҲО сатрҳои маркердори demo-ро нест мекунад ва шуморишро бармегардонад.

    Тартиби несткунӣ аз рӯи вобастагиҳо аст ва ихтиёрӣ НЕСТ:

    1. ``Reservation`` — ба ``CRMContact`` ва ``Unit`` бо ``PROTECT`` баста аст,
       бинобар ин ҳатман аввал меравад, вагарна ҳазфи контакт бо ``ProtectedError``
       меафтод;
    2. ``PropertyShowing`` / ``UnitInterest`` / ``CRMActivity`` / ``CRMNote``;
    3. ``Opportunity`` -> ``Lead``;
    4. ``CRMContact``;
    5. дастаҳо ва луғатҳои маркердор.

    ``DealStage``-и системавӣ ҳеҷ гоҳ нест намешавад (ниг. docstring-и модул), ва
    ``ActivityType`` танҳо он гоҳ, ки маркердор бошад ВА ягон фаъолият ба он
    истинод накунад — ``CRMActivity.activity_type`` ``PROTECT`` аст.
    """
    removed: dict[str, int] = {}

    reservations = list(
        Reservation.objects.filter(
            company=company, reservation_number__startswith=DEMO_RESERVATION_PREFIX
        )
    )
    removed["units_released"] = _restore_units(company, reservations)
    removed["reservations"] = len(reservations)
    Reservation.objects.filter(pk__in=[row.pk for row in reservations]).delete()

    plan: tuple[tuple[str, Any, str, str], ...] = (
        ("showings", PropertyShowing, "agent_comment", f"{DEMO_PREFIX}SHOWING-"),
        ("unit_interests", UnitInterest, "note", f"{DEMO_PREFIX}INTEREST-"),
        ("activities", CRMActivity, "external_reference", f"{DEMO_PREFIX}ACT-"),
        ("notes", CRMNote, "body", f"{DEMO_PREFIX}NOTE-"),
        ("opportunities", Opportunity, "external_reference", f"{DEMO_PREFIX}DEAL-"),
        ("leads", Lead, "campaign_reference", f"{DEMO_PREFIX}LEAD-"),
        ("contacts", CRMContact, "document_reference", f"{DEMO_PREFIX}DOC-"),
        ("sales_teams", SalesTeam, "code", DEMO_CODE_PREFIX),
        ("lead_sources", LeadSource, "code", DEMO_CODE_PREFIX),
        ("lost_reasons", LostReason, "code", DEMO_CODE_PREFIX),
    )
    for label, model, field, marker in plan:
        queryset = model.objects.filter(company=company, **{f"{field}__startswith": marker})
        removed[label] = int(queryset.count())
        queryset.delete()

    # ``ActivityType`` танҳо агар ба он ягон фаъолият (ҳатто soft-deleted)
    # истинод накунад — вагарна ``PROTECT`` тамоми тозакуниро меафтонд.
    referenced = set(
        CRMActivity.all_objects.filter(company=company).values_list("activity_type_id", flat=True)
    )
    types = ActivityType.objects.filter(
        company=company, description__startswith=DEMO_PREFIX
    ).exclude(pk__in=referenced)
    removed["activity_types"] = int(types.count())
    types.delete()
    return removed


# --- Инвентар (Phase 2) ------------------------------------------------------
#: Тартиби УСТУВОРи объектҳо. Тартиби пешфарзи модел аз рӯи ``building`` (UUID)
#: меравад ва дар ҳар база дигар хел мешавад, бинобар ин ин ҷо тартиби
#: маънодори «бино -> ошёна -> ҷойгиршавӣ -> рақам» ошкоро гузошта мешавад.
_UNIT_ORDER = ("building__code", "floor_number", "position", "number", "id")


def _available_units(company: Any, *, exclude: set | None = None) -> list[Any]:
    """Объектҳои ОЗОД бо тартиби устувор — танҳо инҳо банди фаъол мегиранд."""
    queryset = Unit.objects.for_company(company).filter(status=Unit.Status.AVAILABLE)
    if exclude:
        queryset = queryset.exclude(pk__in=exclude)
    return list(queryset.order_by(*_UNIT_ORDER))


def _usable_units(company: Any) -> list[Any]:
    """Объектҳое, ки намоиш/таваҷҷуҳ гирифта метавонанд (ба ғайр аз бойгонӣ)."""
    return list(
        Unit.objects.for_company(company)
        .exclude(status=Unit.Status.ARCHIVED)
        .order_by(*_UNIT_ORDER)
    )


def _bootstrap_inventory(company: Any) -> None:
    """``seed_property_inventory --demo``-ро идемпотентӣ даъват мекунад.

    Худи он сид объекти мавҷударо ламс намекунад (мувофиқати ``building``+
    ``number``), бинобар ин даъвати такрорӣ бехатар аст.
    """
    call_command("seed_property_inventory", "--demo", "--company-slug", company.slug, verbosity=0)


def _resolve_reservation_units(company: Any) -> list[Any]:
    """Барои ҳар банди demo объекти УСТУВОР интихоб мекунад.

    Қоидаҳо:

    * агар банд аллакай вуҷуд дошта бошад, объекти ҲАМОН банд гирифта мешавад —
      иҷрои такрорӣ объектро ҳеҷ гоҳ намекӯчонад;
    * банди НАВ танҳо объекти ``available``-и ҳанӯз нагирифташударо мегирад,
      бинобар ин ду банди фаъол ҳеҷ гоҳ ба як объект намерасанд
      (``uq_reservation_active_unit`` дар сатҳи база ҳимояи охирин мемонад);
    * агар объекти озод намерасад, аввал ``seed_property_inventory --demo``
      даъват мешавад; агар баъд аз он ҳам намерасад, ҲАҶМИ бандҳо ба инвентари
      воқеӣ мутобиқ мешавад (рӯйхати кӯтоҳтар бармегардад), на ин ки фармон
      бо хато афтад.
    """
    numbers = [f"{DEMO_RESERVATION_PREFIX}{index + 1:03d}" for index in range(RESERVATION_COUNT)]
    existing = {
        row.reservation_number: row
        for row in Reservation.objects.filter(
            company=company, reservation_number__startswith=DEMO_RESERVATION_PREFIX
        ).select_related("unit")
    }
    taken = {row.unit_id for row in existing.values()}
    wanted = [number for number in numbers if number not in existing]

    pool = _available_units(company, exclude=taken)
    if len(pool) < len(wanted) or not _usable_units(company):
        _bootstrap_inventory(company)
        pool = _available_units(company, exclude=taken)

    resolved: list[Any] = []
    cursor = 0
    for number in numbers:
        row = existing.get(number)
        if row is not None:
            resolved.append(row.unit)
            continue
        if cursor >= len(pool):
            break  # инвентар маҳдуд аст — ҳаҷм ба он мутобиқ мешавад
        resolved.append(pool[cursor])
        cursor += 1
    return resolved


def _sync_unit_status(unit: Any, status: str, expires_at: datetime | None) -> None:
    """Ҳолати объектро бо банди demo ҳамоҳанг мекунад (танҳо ҳангоми фарқ).

    Навиштан бо ``queryset.update()`` меравад, на бо ``change_unit_status``:
    сид ФИКСТУРА месозад, на амали доменӣ. Гузаронидани он аз хидмати ҳолат
    даҳҳо сатри таърих ва аудити амали ҳеҷ гоҳ рухнадода месохт ва журнали
    воқеии ширкатро дурӯғ мекард.
    """
    if unit.status == status and unit.reservation_expires_at == expires_at:
        return
    Unit.objects.filter(pk=unit.pk).update(status=status, reservation_expires_at=expires_at)
    unit.status = status
    unit.reservation_expires_at = expires_at


# --- Луғатҳо -----------------------------------------------------------------
def _seed_lead_sources(company: Any) -> list[Any]:
    rows = []
    for index, (code, name, source_type) in enumerate(LEAD_SOURCES):
        rows.append(
            _upsert(
                LeadSource,
                company=company,
                marker_field="code",
                marker=code,
                values={
                    "code": code,
                    "name": name,
                    "source_type": source_type,
                    "description": f"{DEMO_PREFIX}LEAD-SOURCE",
                    "is_active": True,
                    "sort_order": index * 10,
                },
            )
        )
    return rows


def _seed_lost_reasons(company: Any) -> list[Any]:
    rows = []
    for index, (code, name) in enumerate(LOST_REASONS):
        rows.append(
            _upsert(
                LostReason,
                company=company,
                marker_field="code",
                marker=code,
                values={
                    "code": code,
                    "name": name,
                    "description": f"{DEMO_PREFIX}LOST-REASON",
                    "is_active": True,
                    "sort_order": index * 10,
                },
            )
        )
    return rows


def _seed_activity_types(company: Any) -> list[Any]:
    """9 навъи фаъолият. Сатри ДАСТИИ корбар бо ҳамон код ламс намешавад.

    ``code`` луғати БАСТА аст, бинобар ин пешванди demo ба он намеравад ва
    маркер дар ``description`` меистад. Агар ширкат аллакай сатри худро бо ин
    код дошта бошад, он бе тағйир бармегардонида мешавад — ва азбаски маркер
    надорад, ``--reset-demo`` низ онро намебарад.
    """
    rows = []
    for index, (code, name) in enumerate(ACTIVITY_TYPES):
        existing = ActivityType.objects.filter(company=company, code=code).first()
        if existing is not None and not existing.description.startswith(DEMO_PREFIX):
            rows.append(existing)
            continue
        rows.append(
            _upsert(
                ActivityType,
                company=company,
                marker_field="code",
                marker=code,
                values={
                    "code": code,
                    "name": name,
                    "description": f"{DEMO_PREFIX}ACTIVITY-TYPE",
                    "is_active": True,
                    "sort_order": index * 10,
                },
            )
        )
    return rows


def _seed_sales_teams(company: Any, users: list[Any]) -> list[Any]:
    rows = []
    for index, (code, name, _city) in enumerate(SALES_TEAMS):
        team = _upsert(
            SalesTeam,
            company=company,
            marker_field="code",
            marker=code,
            values={
                "code": code,
                "name": name,
                "manager": _pick(users, index),
                "is_active": True,
            },
        )
        wanted = {user.pk for user in users}
        if set(team.members.values_list("pk", flat=True)) != wanted:
            team.members.set(users)
        rows.append(team)
    return rows


# --- Контактҳо ---------------------------------------------------------------
def _seed_contacts(company: Any, anchor: datetime, users: list[Any]) -> list[Any]:
    """50 контакт: шахс ва ташкилот, бо VIP ва рӯйхати сиёҳ."""
    rng = _rng("contacts")
    rows = []
    for index in range(CONTACT_COUNT):
        person = _person(index)
        is_organization = index % 8 == 7
        organization = ""
        if is_organization:
            form = ORGANIZATION_NAMES[index % len(ORGANIZATION_NAMES)]
            word = ORGANIZATION_WORDS[index % len(ORGANIZATION_WORDS)]
            organization = f"{form} «{word}»"
        display_name = organization or f"{person['last_name']} {person['first_name']}"
        blacklisted = index in BLACKLISTED_CONTACT_INDEXES
        rows.append(
            _upsert(
                CRMContact,
                company=company,
                marker_field="document_reference",
                marker=f"{DEMO_PREFIX}DOC-{index + 1:03d}",
                values={
                    "document_reference": f"{DEMO_PREFIX}DOC-{index + 1:03d}",
                    "contact_type": (
                        CRMContact.ContactType.COMPANY
                        if is_organization
                        else CRMContact.ContactType.PERSON
                    ),
                    "first_name": person["first_name"],
                    "last_name": person["last_name"],
                    "display_name": display_name,
                    "organization_name": organization,
                    "primary_phone": _demo_phone(index),
                    "email": _demo_email(person["latin"], index),
                    "preferred_language": CRMContact.Language.TG,
                    "country": "Тоҷикистон",
                    "city": CITIES[index % len(CITIES)],
                    "district": DISTRICTS[index % len(DISTRICTS)],
                    "address": f"кӯчаи Демо, хонаи {rng.randint(1, 120)}",
                    "gender": person["gender"],
                    "notes": "Маълумоти намоишӣ — ҳеҷ маълумоти ҳақиқии шахсӣ надорад.",
                    "marketing_consent": index % 3 != 0,
                    "personal_data_consent": True,
                    "consent_source": f"{DEMO_PREFIX}SEED",
                    "consent_at": anchor - timedelta(days=90 + index),
                    "is_vip": index in VIP_CONTACT_INDEXES,
                    "is_blacklisted": blacklisted,
                    "blacklist_reason": (
                        "Дархостҳои такрории бардурӯғ (маълумоти намоишӣ)." if blacklisted else ""
                    ),
                    "assigned_to": _pick(users, index),
                    "created_by": _pick(users, 0),
                    "updated_by": _pick(users, 0),
                    "is_active": not blacklisted,
                },
            )
        )
    return rows


# --- Lead --------------------------------------------------------------------
def _seed_leads(
    company: Any,
    anchor: datetime,
    *,
    contacts: list[Any],
    sources: list[Any],
    reasons: list[Any],
    teams: list[Any],
    users: list[Any],
    project: Any,
) -> list[Any]:
    """60 lead: аз ``new`` то ``converted``, бо 5 lead-и «гарм» ва бе масъул."""
    rng = _rng("leads")
    rows = []
    for index in range(LEAD_COUNT):
        contact = contacts[index % len(contacts)]
        status = LEAD_STATUS_PLAN[index]
        is_closed = status in (Lead.Status.LOST, Lead.Status.UNQUALIFIED)
        budget_min = Decimal("180000.00") + Decimal(index) * Decimal("5000.00")
        budget_max = budget_min + Decimal("140000.00")
        rooms_min = 1 + index % 3
        area_min = Decimal("42.00") + Decimal(index % 7) * Decimal("6.00")
        qualified_at = anchor - timedelta(days=40 - index % 30)
        values: dict[str, Any] = {
            "campaign_reference": f"{DEMO_PREFIX}LEAD-{index + 1:03d}",
            "contact": contact,
            "title": f"Дархости {contact.display_name}",
            "source": sources[index % len(sources)],
            "source_detail": f"utm_campaign=demo-{index % 5 + 1}",
            "status": status,
            "priority": (
                CRMPriority.HIGH
                if index in HOT_LEAD_INDEXES
                else [CRMPriority.LOW, CRMPriority.NORMAL, CRMPriority.NORMAL][index % 3]
            ),
            "temperature": (
                Lead.Temperature.HOT
                if index in HOT_LEAD_INDEXES
                else [Lead.Temperature.WARM, Lead.Temperature.COLD][index % 2]
            ),
            "assigned_to": None if index in UNASSIGNED_LEAD_INDEXES else _pick(users, index),
            "team": teams[index % len(teams)] if teams else None,
            "created_by": _pick(users, 0),
            "updated_by": _pick(users, 0),
            "estimated_budget_min": budget_min,
            "estimated_budget_max": budget_max,
            "currency": "TJS",
            "preferred_project": project,
            "preferred_rooms_min": rooms_min,
            "preferred_rooms_max": rooms_min + 1,
            "preferred_area_min": area_min,
            "preferred_area_max": area_min + Decimal("25.00"),
            "preferred_price_min": budget_min,
            "preferred_price_max": budget_max,
            "preferred_floor_min": 2,
            "preferred_floor_max": 2 + index % 8,
            "preferred_location": CITIES[index % len(CITIES)],
            "preferred_features": [],
            "purchase_timeline": [
                Lead.PurchaseTimeline.IMMEDIATE,
                Lead.PurchaseTimeline.ONE_TO_THREE,
                Lead.PurchaseTimeline.THREE_TO_SIX,
                Lead.PurchaseTimeline.SIX_TO_TWELVE,
            ][index % 4],
            "financing_type": [
                Lead.FinancingType.CASH,
                Lead.FinancingType.MORTGAGE,
                Lead.FinancingType.INSTALLMENT,
            ][index % 3],
            "first_contact_at": anchor - timedelta(days=60 - index % 45),
            "last_contact_at": anchor - timedelta(days=5 + index % 12),
            "next_follow_up_at": anchor + timedelta(days=1 + index % 9),
            "qualified_at": (
                qualified_at
                if status in (Lead.Status.QUALIFIED, Lead.Status.CONVERTED, Lead.Status.LOST)
                else None
            ),
            "converted_at": (
                anchor - timedelta(days=30 - index % 25)
                if status == Lead.Status.CONVERTED
                else None
            ),
            "lost_at": anchor - timedelta(days=14) if is_closed else None,
            "lost_reason": reasons[index % len(reasons)] if is_closed else None,
            "lost_comment": "Муштарӣ аз харид даст кашид." if is_closed else "",
            "score": 35 + rng.randrange(0, 13) * 5,
            "archived_at": (anchor - timedelta(days=7) if status == Lead.Status.ARCHIVED else None),
        }
        rows.append(
            _upsert(
                Lead,
                company=company,
                marker_field="campaign_reference",
                marker=f"{DEMO_PREFIX}LEAD-{index + 1:03d}",
                values=values,
            )
        )
    return rows


# --- Opportunity -------------------------------------------------------------
def _seed_opportunities(
    company: Any,
    anchor: datetime,
    *,
    leads: list[Any],
    stages: dict[str, Any],
    reasons: list[Any],
    teams: list[Any],
    users: list[Any],
    project: Any,
    chain_units: list[Any],
) -> list[Any]:
    """35 deal — ҲАР 12 марҳилаи системавӣ намояндагӣ дорад."""
    rows = []
    for index in range(OPPORTUNITY_COUNT):
        lead = leads[index]
        stage_code = OPPORTUNITY_STAGE_PLAN[index]
        stage = stages[stage_code]
        status = _CLOSING_STAGE_STATUS.get(stage_code, Opportunity.Status.OPEN)
        estimated = Decimal("240000.00") + Decimal(index) * Decimal("11000.00")
        probability = [10, 25, 40, 55, 70, 85][index % 6]
        offered = (estimated * Decimal("0.97")).quantize(Decimal("0.01"))
        # Deal-и «кӯҳна» кайҳо боз марҳиларо тарк накардааст — маҳз ҳамин
        # dashboard-и «диққат лозим аст»-ро санҷидашаванда мекунад.
        stage_age_days = 150 + index if index in STALE_OPPORTUNITY_INDEXES else 3 + index % 20
        values: dict[str, Any] = {
            "external_reference": f"{DEMO_PREFIX}DEAL-{index + 1:03d}",
            "lead": lead,
            "contact": lead.contact,
            "title": f"Deal — {lead.contact.display_name}",
            "stage": stage,
            "status": status,
            "priority": [CRMPriority.NORMAL, CRMPriority.HIGH, CRMPriority.URGENT][index % 3],
            "assigned_to": _pick(users, index),
            "sales_team": teams[index % len(teams)] if teams else None,
            "estimated_value": estimated,
            "expected_close_date": (anchor + timedelta(days=15 + index % 45)).date(),
            "probability_percent": probability,
            "weighted_value": compute_weighted_value(estimated, probability),
            "currency": "TJS",
            "primary_project": project,
            "primary_unit": chain_units[index] if index < len(chain_units) else None,
            "offered_price": offered,
            "discount_type": DiscountType.PERCENT,
            "discount_value": Decimal("3.00"),
            "final_offered_price": offered,
            "next_action": "Занги назоратӣ ба муштарӣ",
            "next_action_at": anchor + timedelta(days=2 + index % 7),
            "won_at": (anchor - timedelta(days=6) if status == Opportunity.Status.WON else None),
            "lost_at": (anchor - timedelta(days=9) if status == Opportunity.Status.LOST else None),
            "lost_reason": (
                reasons[index % len(reasons)] if status == Opportunity.Status.LOST else None
            ),
            "lost_comment": (
                "Муштарӣ объекти рақибро интихоб кард." if status == Opportunity.Status.LOST else ""
            ),
            "stage_entered_at": anchor - timedelta(days=stage_age_days),
            "created_by": _pick(users, 0),
            "updated_by": _pick(users, 0),
        }
        rows.append(
            _upsert(
                Opportunity,
                company=company,
                marker_field="external_reference",
                marker=f"{DEMO_PREFIX}DEAL-{index + 1:03d}",
                values=values,
            )
        )
    return rows


# --- UnitInterest ------------------------------------------------------------
def _interest_snapshots(unit: Any, captured_at: datetime) -> dict[str, Any]:
    """Snapshot-и нарх ва объект аз ``Unit``-и ВОҚЕӢ, бо лаҳзаи собити гирифтан.

    Шакли snapshot аз ҳамон хидмати ``services_interests`` гирифта мешавад — ду
    нусхаи қарордоди snapshot нигоҳ дошта намешавад. Танҳо ``captured_at`` ба
    лангари детерминистӣ иваз мешавад, вагарна ҳар иҷрои сид сатрро беҳуда аз
    нав менавишт.
    """
    price = interest_price_snapshot(unit)
    price["captured_at"] = captured_at.isoformat()
    snapshot = interest_unit_snapshot(unit)
    snapshot["captured_at"] = captured_at.isoformat()
    return {"price_snapshot": price, "unit_snapshot": snapshot}


def _seed_unit_interests(
    company: Any,
    anchor: datetime,
    *,
    opportunities: list[Any],
    leads: list[Any],
    units: list[Any],
    chain_units: list[Any],
    users: list[Any],
) -> list[Any]:
    """80 таваҷҷуҳ: ду барои ҳар deal + 10 таваҷҷуҳи танҳо ба lead вобаста.

    Дар доираи як deal объект такрор намешавад (``uq_unit_interest_opp_unit``) ва
    танҳо ЯК таваҷҷуҳи асосӣ мемонад (``uq_unit_interest_primary``).
    """
    rng = _rng("interests")
    rows: list[Any] = []
    counter = 0

    def _unit_at(offset: int, *, avoid: Any = None) -> Any:
        candidate = units[offset % len(units)]
        if avoid is not None and candidate.pk == avoid.pk:
            candidate = units[(offset + 1) % len(units)]
        return candidate

    for index, opportunity in enumerate(opportunities):
        primary_unit = chain_units[index] if index < len(chain_units) else _unit_at(index * 2)
        secondary_unit = _unit_at(index * 2 + 1, avoid=primary_unit)
        # Дар як deal ҳамон объект ду бори ФАЪОЛ намешавад
        # (``uq_unit_interest_opp_unit``); ҳангоми инвентари хеле хурд объекти
        # дуюм умуман сохта намешавад.
        pairs: list[tuple[Any, bool]] = [(primary_unit, True)]
        if secondary_unit.pk != primary_unit.pk:
            pairs.append((secondary_unit, False))
        for slot, (unit, is_primary) in enumerate(pairs):
            counter += 1
            marker = f"{DEMO_PREFIX}INTEREST-{counter:03d}"
            captured_at = anchor - timedelta(days=12 - slot, hours=index % 6)
            level = (
                [
                    UnitInterest.InterestLevel.PREFERRED,
                    UnitInterest.InterestLevel.SHORTLISTED,
                    UnitInterest.InterestLevel.INTERESTED,
                ][index % 3]
                if is_primary
                else [
                    UnitInterest.InterestLevel.VIEWED,
                    UnitInterest.InterestLevel.INTERESTED,
                    UnitInterest.InterestLevel.REJECTED,
                ][index % 3]
            )
            rejected = level == UnitInterest.InterestLevel.REJECTED
            quoted = unit.final_price if unit.final_price is not None else unit.current_price
            rows.append(
                _upsert(
                    UnitInterest,
                    company=company,
                    marker_field="note",
                    marker=marker,
                    values={
                        "note": f"{marker} · Объект ба муштарӣ пешниҳод шуд.",
                        "lead": opportunity.lead,
                        "opportunity": opportunity,
                        "contact": opportunity.contact,
                        "unit": unit,
                        "interest_level": level,
                        "source": CRMHistorySource.MANUAL,
                        "quoted_price": quoted,
                        "quoted_currency": unit.currency,
                        "is_primary": is_primary,
                        "is_active": not rejected,
                        "rejected_at": captured_at if rejected else None,
                        "rejection_reason": "Планировка маъқул нашуд." if rejected else "",
                        "created_by": _pick(users, index),
                    },
                    frozen=_interest_snapshots(unit, captured_at),
                )
            )

    # Таваҷҷуҳи танҳо ба lead вобаста — ҳанӯз ягон deal нест.
    lead_only = leads[OPPORTUNITY_COUNT : OPPORTUNITY_COUNT + (INTEREST_COUNT - counter)]
    for offset, lead in enumerate(lead_only):
        counter += 1
        marker = f"{DEMO_PREFIX}INTEREST-{counter:03d}"
        unit = _unit_at(counter + rng.randrange(0, 3))
        captured_at = anchor - timedelta(days=4, hours=offset)
        rows.append(
            _upsert(
                UnitInterest,
                company=company,
                marker_field="note",
                marker=marker,
                values={
                    "note": f"{marker} · Муштарӣ объектро дар каталог дид.",
                    "lead": lead,
                    "opportunity": None,
                    "contact": lead.contact,
                    "unit": unit,
                    "interest_level": UnitInterest.InterestLevel.VIEWED,
                    "source": CRMHistorySource.SHOWING,
                    "quoted_price": (
                        unit.final_price if unit.final_price is not None else unit.current_price
                    ),
                    "quoted_currency": unit.currency,
                    "is_primary": False,
                    "is_active": True,
                    "rejected_at": None,
                    "rejection_reason": "",
                    "created_by": _pick(users, offset),
                },
                frozen=_interest_snapshots(unit, captured_at),
            )
        )
    return rows


# --- PropertyShowing ---------------------------------------------------------
def _seed_showings(
    company: Any,
    anchor: datetime,
    *,
    opportunities: list[Any],
    chain_units: list[Any],
    units: list[Any],
    users: list[Any],
) -> list[Any]:
    """25 намоиш дар ҳолатҳои гуногун; ``scheduled_end`` ҳамеша >= оғоз."""
    rows = []
    for index in range(SHOWING_COUNT):
        opportunity = opportunities[index % len(opportunities)]
        unit = chain_units[index] if index < len(chain_units) else units[index % len(units)]
        status = SHOWING_STATUS_PLAN[index]
        in_past = status in (
            PropertyShowing.Status.COMPLETED,
            PropertyShowing.Status.NO_SHOW,
            PropertyShowing.Status.CANCELLED,
        )
        if in_past:
            start = anchor - timedelta(days=2 + index, hours=index % 5)
        else:
            start = anchor + timedelta(days=1 + index % 10, hours=index % 6)
        marker = f"{DEMO_PREFIX}SHOWING-{index + 1:03d}"
        rows.append(
            _upsert(
                PropertyShowing,
                company=company,
                marker_field="agent_comment",
                marker=marker,
                values={
                    "agent_comment": f"{marker} · Намоиши намоишӣ барои demo.",
                    "contact": opportunity.contact,
                    "lead": opportunity.lead,
                    "opportunity": opportunity,
                    "unit": unit,
                    "scheduled_start": start,
                    "scheduled_end": start + timedelta(hours=1),
                    "assigned_agent": _pick(users, index),
                    "status": status,
                    "meeting_location": f"Даромадгоҳи {index % 4 + 1}, офиси фурӯш",
                    "customer_comment": "Мехоҳам манзараи ҳавлиро бинам.",
                    "outcome": (
                        "Объект ба муштарӣ маъқул шуд, нархро муҳокима мекунем."
                        if status == PropertyShowing.Status.COMPLETED
                        else ""
                    ),
                    "next_step": (
                        "Пешниҳоди тиҷоратӣ фиристода шавад."
                        if status == PropertyShowing.Status.COMPLETED
                        else "Тасдиқи вақт бо муштарӣ."
                    ),
                    "created_by": _pick(users, 0),
                },
            )
        )
    return rows


# --- Reservation -------------------------------------------------------------
def _reservation_price_fields(unit: Any, captured_at: datetime) -> dict[str, Any]:
    """Майдонҳои нархи банд аз ``Unit``-и ВОҚЕӢ; пул ҳамеша ``Decimal``.

    ``price_snapshot`` шакли ҳамон хидмати ``reservations.services``-ро мегирад
    (як қарордоди snapshot дар тамоми лоиҳа), вале ``captured_at`` ба лангари
    детерминистӣ иваз мешавад.
    """
    snapshot = reservation_price_snapshot(unit)
    snapshot["captured_at"] = captured_at.isoformat()
    final = unit.final_price if unit.final_price is not None else unit.current_price
    return {
        "currency": unit.currency,
        "base_price_snapshot": unit.base_price,
        "discount_snapshot": unit.discount_amount,
        "final_price_snapshot": final,
        "price_snapshot": snapshot,
    }


def _seed_reservations(
    company: Any,
    anchor: datetime,
    *,
    opportunities: list[Any],
    chain_units: list[Any],
    users: list[Any],
) -> list[Any]:
    """То 15 банд; ҳар банди ФАЪОЛ объекти ҷудогонаи ``available`` мегирад.

    Ҳолати объект бо банд ҳамоҳанг карда мешавад (``reserved`` барои банди
    зинда, ``booked`` барои тасдиқшуда, ``sold`` барои ба шартнома кӯчида), то
    шоҳмоти инвентар ва CRM якдигарро рад накунанд.
    """
    rows = []
    for index, unit in enumerate(chain_units):
        opportunity = opportunities[index]
        status = RESERVATION_STATUS_PLAN[index]
        number = f"{DEMO_RESERVATION_PREFIX}{index + 1:03d}"
        started_at: datetime | None = anchor - timedelta(days=2, hours=index)
        expires_at: datetime | None = anchor + timedelta(days=2, hours=index)
        confirmed_at: datetime | None = None
        cancelled_at: datetime | None = None
        expired_at: datetime | None = None
        released_at: datetime | None = None
        reason = ""

        if status == Reservation.Status.DRAFT:
            started_at, expires_at = None, None
        elif status == Reservation.Status.CONFIRMED:
            confirmed_at = anchor - timedelta(days=1)
        elif status == Reservation.Status.EXPIRED:
            started_at = anchor - timedelta(days=12, hours=index)
            expires_at = anchor - timedelta(days=9, hours=index)
            expired_at = expires_at
            reason = "Мӯҳлат гузашт."
        elif status == Reservation.Status.CANCELLED:
            cancelled_at = anchor - timedelta(days=6, hours=index)
            reason = "Муштарӣ аз банд даст кашид."
        elif status == Reservation.Status.RELEASED:
            released_at = anchor - timedelta(days=4, hours=index)
            reason = "Объект бо хоҳиши муштарӣ озод карда шуд."
        elif status == Reservation.Status.CONVERTED_TO_CONTRACT:
            confirmed_at = anchor - timedelta(days=8)
            reason = "Шартнома имзо шуд."

        is_confirmed = status in (
            Reservation.Status.CONFIRMED,
            Reservation.Status.CONVERTED_TO_CONTRACT,
        )
        price_fields = _reservation_price_fields(unit, started_at or anchor)
        final_price = price_fields["final_price_snapshot"]
        deposit = (
            (Decimal(final_price) * Decimal("0.10")).quantize(Decimal("0.01"))
            if is_confirmed and final_price is not None
            else None
        )
        rows.append(
            _upsert(
                Reservation,
                company=company,
                marker_field="reservation_number",
                marker=number,
                values={
                    "reservation_number": number,
                    "contact": opportunity.contact,
                    "lead": opportunity.lead,
                    "opportunity": opportunity,
                    "unit": unit,
                    "status": status,
                    "reservation_type": (
                        Reservation.ReservationType.CONFIRMED_RESERVATION
                        if is_confirmed
                        else Reservation.ReservationType.SOFT_HOLD
                    ),
                    "hold_started_at": started_at,
                    "hold_expires_at": expires_at,
                    "confirmed_at": confirmed_at,
                    "cancelled_at": cancelled_at,
                    "expired_at": expired_at,
                    "released_at": released_at,
                    "deposit_required": is_confirmed,
                    "deposit_amount": deposit,
                    "deposit_status": (
                        Reservation.DepositStatus.EXTERNALLY_CONFIRMED
                        if is_confirmed
                        else Reservation.DepositStatus.NOT_REQUIRED
                    ),
                    "customer_comment": "Муштарӣ шартҳои пардохтро мепурсад.",
                    "internal_note": f"{DEMO_PREFIX}SEED · банди намоишӣ.",
                    "reason": reason,
                    "assigned_to": _pick(users, index),
                    "approved_by": _pick(users, 0) if is_confirmed else None,
                    "expected_unit_version": unit.row_version,
                    "created_by": _pick(users, 0),
                    "updated_by": _pick(users, 0),
                },
                frozen=price_fields,
            )
        )

        if status in Reservation.ACTIVE_STATUSES:
            _sync_unit_status(
                unit,
                Unit.Status.BOOKED if is_confirmed else Unit.Status.RESERVED,
                expires_at,
            )
        elif status == Reservation.Status.CONVERTED_TO_CONTRACT:
            _sync_unit_status(unit, Unit.Status.SOLD, None)
    return rows


# --- CRMActivity -------------------------------------------------------------
def _seed_activities(
    company: Any,
    anchor: datetime,
    *,
    leads: list[Any],
    opportunities: list[Any],
    reservations: list[Any],
    types: list[Any],
    users: list[Any],
) -> list[Any]:
    """50 фаъолият, аз ҷумла 5 фаъолияти МӮҲЛАТГУЗАШТА барои dashboard."""
    rows = []
    for index in range(ACTIVITY_COUNT):
        status = ACTIVITY_STATUS_PLAN[index]
        opportunity = opportunities[index] if index < len(opportunities) else None
        lead = opportunity.lead if opportunity is not None else leads[index % len(leads)]
        contact = lead.contact
        overdue = index in OVERDUE_ACTIVITY_INDEXES
        if status == CRMActivity.Status.COMPLETED or overdue:
            start = anchor - timedelta(days=3 + index % 15, hours=index % 7)
        elif status in (CRMActivity.Status.CANCELLED, CRMActivity.Status.MISSED):
            start = anchor - timedelta(days=2 + index % 9, hours=index % 5)
        else:
            start = anchor + timedelta(days=1 + index % 8, hours=index % 6)
        marker = f"{DEMO_PREFIX}ACT-{index + 1:03d}"
        activity_type = types[index % len(types)]
        rows.append(
            _upsert(
                CRMActivity,
                company=company,
                marker_field="external_reference",
                marker=marker,
                values={
                    "external_reference": marker,
                    "contact": contact,
                    "lead": lead,
                    "opportunity": opportunity,
                    "reservation_id": (
                        reservations[index].pk if index < len(reservations) else None
                    ),
                    "activity_type": activity_type,
                    "subject": f"{activity_type.name} — {contact.display_name}",
                    "description": "Сабти намоишӣ барои demo; маълумоти ҳассос надорад.",
                    "status": status,
                    "priority": [CRMPriority.NORMAL, CRMPriority.HIGH, CRMPriority.LOW][index % 3],
                    "assigned_to": _pick(users, index),
                    "created_by": _pick(users, 0),
                    "scheduled_start": start,
                    "scheduled_end": start + timedelta(minutes=45),
                    "completed_at": (
                        start + timedelta(minutes=50)
                        if status == CRMActivity.Status.COMPLETED
                        else None
                    ),
                    "cancelled_at": (
                        start + timedelta(minutes=5)
                        if status == CRMActivity.Status.CANCELLED
                        else None
                    ),
                    "outcome": (
                        "Муштарӣ ба вохӯрии навбатӣ розӣ шуд."
                        if status == CRMActivity.Status.COMPLETED
                        else ""
                    ),
                    "next_action": "Пешниҳоди нархро фиристед.",
                    "next_action_at": start + timedelta(days=2),
                    "location": "Офиси фурӯш, Душанбе",
                    "is_private": index in PRIVATE_ACTIVITY_INDEXES,
                },
            )
        )
    return rows


# --- CRMNote -----------------------------------------------------------------
NOTE_BODIES: tuple[str, ...] = (
    "Муштарӣ пардохти қисм-қисмро афзал медонад.",
    "Хоҳиши ошёнаи миёна ва манзара ба ҳавлӣ.",
    "Оила бо ду фарзанд — ду хобгоҳ лозим аст.",
    "Тамос танҳо баъд аз соати 18:00.",
    "Ҳуҷҷатҳо барои қарзи бонкӣ омода мешаванд.",
)


def _seed_notes(
    company: Any,
    *,
    contacts: list[Any],
    leads: list[Any],
    opportunities: list[Any],
    users: list[Any],
) -> list[Any]:
    """20 ёддошт (4 хусусӣ). Ёддошт append-only аст — ревизия сохта намешавад."""
    rng = _rng("notes")
    rows = []
    for index in range(NOTE_COUNT):
        marker = f"{DEMO_PREFIX}NOTE-{index + 1:03d}"
        if index < 10:
            opportunity = opportunities[index]
            lead, contact = opportunity.lead, opportunity.contact
        elif index < 15:
            opportunity = None
            lead = leads[index + 25]
            contact = lead.contact
        else:
            opportunity, lead = None, None
            contact = contacts[index + 20]
        body = rng.choice(NOTE_BODIES)
        rows.append(
            _upsert(
                CRMNote,
                company=company,
                marker_field="body",
                marker=marker,
                values={
                    "body": f"{marker} · {body}",
                    "contact": contact,
                    "lead": lead,
                    "opportunity": opportunity,
                    "is_private": index in PRIVATE_NOTE_INDEXES,
                    "is_current": True,
                    "created_by": _pick(users, index),
                    "updated_by": _pick(users, index),
                },
            )
        )
    return rows


# --- Оркестратор -------------------------------------------------------------
def seed_demo_data(company: Any) -> dict[str, int]:
    """Тамоми маълумоти demo-и CRM-ро идемпотентӣ месозад ва шуморишро медиҳад."""
    anchor = _day_anchor(timezone.now())
    users = _company_users(company)

    chain_units = _resolve_reservation_units(company)
    units = _usable_units(company)
    if not units:
        raise CommandError(
            "Барои сиди CRM инвентар лозим аст, вале ягон объект ёфт нашуд. "
            "Иҷро кунед: python manage.py seed_property_inventory --demo"
        )
    project = units[0].project

    ensure_system_deal_stages(company)
    stages = {stage.code: stage for stage in DealStage.objects.filter(company=company)}

    sources = _seed_lead_sources(company)
    reasons = _seed_lost_reasons(company)
    types = _seed_activity_types(company)
    teams = _seed_sales_teams(company, users)

    contacts = _seed_contacts(company, anchor, users)
    leads = _seed_leads(
        company,
        anchor,
        contacts=contacts,
        sources=sources,
        reasons=reasons,
        teams=teams,
        users=users,
        project=project,
    )
    opportunities = _seed_opportunities(
        company,
        anchor,
        leads=leads,
        stages=stages,
        reasons=reasons,
        teams=teams,
        users=users,
        project=project,
        chain_units=chain_units,
    )
    interests = _seed_unit_interests(
        company,
        anchor,
        opportunities=opportunities,
        leads=leads,
        units=units,
        chain_units=chain_units,
        users=users,
    )
    showings = _seed_showings(
        company,
        anchor,
        opportunities=opportunities,
        chain_units=chain_units,
        units=units,
        users=users,
    )
    reservations = _seed_reservations(
        company, anchor, opportunities=opportunities, chain_units=chain_units, users=users
    )
    activities = _seed_activities(
        company,
        anchor,
        leads=leads,
        opportunities=opportunities,
        reservations=reservations,
        types=types,
        users=users,
    )
    notes = _seed_notes(
        company, contacts=contacts, leads=leads, opportunities=opportunities, users=users
    )

    return {
        "lead_sources": len(sources),
        "lost_reasons": len(reasons),
        "activity_types": len(types),
        "deal_stages": len(stages),
        "sales_teams": len(teams),
        "contacts": len(contacts),
        "leads": len(leads),
        "opportunities": len(opportunities),
        "unit_interests": len(interests),
        "showings": len(showings),
        "reservations": len(reservations),
        "activities": len(activities),
        "notes": len(notes),
    }


class Command(BaseCommand):
    help = "Seed deterministic, idempotent demo data for the sales/CRM pipeline."

    def add_arguments(self, parser):
        parser.add_argument("--demo", action="store_true", help="Маълумоти demo созед")
        parser.add_argument(
            "--reset-demo",
            action="store_true",
            help="Аввал ҳамаи сатрҳои МАРКЕРДОРи demo нест карда шаванд",
        )
        parser.add_argument("--company-slug", default="demo")

    def handle(self, *args, **options):
        # Дарвозаи иҷозат ПЕШ аз ҳама коркард мешавад — ҳатто пеш аз ҷустуҷӯи
        # ширкат, то дар муҳити мамнӯъ ҳеҷ query-и ғайризарурӣ нашавад.
        if options["reset_demo"]:
            assert_reset_allowed()

        if not options["demo"] and not options["reset_demo"]:
            self.stdout.write("Pass --demo to create demo CRM data. Nothing to do.")
            return

        company = Company.objects.filter(slug=options["company_slug"]).first()
        if company is None:
            self.stderr.write(
                self.style.ERROR(
                    f"No company with slug '{options['company_slug']}'. "
                    "Run: python manage.py seed_foundation --demo"
                )
            )
            return

        with transaction.atomic():
            if options["reset_demo"]:
                removed = reset_demo_data(company)
                summary = ", ".join(f"{key}={value}" for key, value in sorted(removed.items()))
                self.stdout.write(self.style.WARNING(f"Demo CRM data removed: {summary}"))
            if options["demo"]:
                created = seed_demo_data(company)
                summary = ", ".join(f"{key}={value}" for key, value in sorted(created.items()))
                self.stdout.write(
                    self.style.SUCCESS(f"Demo CRM ready for '{company.slug}': {summary}")
                )
