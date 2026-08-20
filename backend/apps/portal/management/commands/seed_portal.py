"""Сиди ДЕТЕРМИНИСТӢ ва ИДЕМПОТЕНТИИ маълумоти намоишии портал (Phase 9).

Истифода::

    python manage.py seed_portal --demo
    python manage.py seed_portal --demo --company-slug demo
    python manage.py seed_portal --demo --customer-password 'Digar!2026'

*** КОНСОЛИ WINDOWS ***

Тамоми баромади фармон тоҷикист (кириллӣ). Дар ``cmd.exe``/PowerShell саҳифаи
рамзии пешфарз ``cp866``/``cp1251`` аст ва чоп бо ``UnicodeEncodeError``
меафтад — ПЕШ аз иҷро ``PYTHONIOENCODING=utf-8`` гузоред::

    $env:PYTHONIOENCODING = "utf-8"      # PowerShell
    set PYTHONIOENCODING=utf-8           # cmd.exe

Фармон дар ширкати намоишӣ занҷири ПУРРАи Phase 9-ро месозад::

    CRMContact -> CustomerProfile -> даъват -> фаъолсозӣ (ҳисоби воқеии портал)
        -> CustomerProperty (unit-и воқеӣ) -> шартнома (signed -> active)
        -> ҳуҷҷатҳо -> нақшаи қистҳо (12 сатр) -> пардохтҳо + расидҳо
        -> нашри пешрафт (WBS -> эълон -> тасдиқ -> snapshot -> publish)
        -> супоридани объект -> кафолат -> дархостҳо -> огоҳиномаҳо

*** СЕ СЕНАРИЯИ §99 ***

1. ``customer1`` — СОЛИМ: шартномаи фаъол, нақшаи фаъол, пешпардохт, чор
   пардохти тасдиқшуда (яктояш ҚИСМАН), қисти навбатии наздик, ҳуҷҷатҳо,
   нашри пешрафт, дархости кушода бо ҷавоби корманд ва handover-и ``ready``.
2. ``customer2`` — МУШКИЛ: се сатри МӮҲЛАТГУЗАШТА, як пардохти ``rejected``,
   як ``PaymentProof``-и ``submitted``, ҳуҷҷати ҳатмии НОПУРРА, дархости
   ``waiting_customer`` ва handover-и БАСТА (``preparing`` + blocker-ҳо).
3. ``customer3`` — БАЪД АЗ СУПОРИДАН: нақшаи пурра пардохтшуда, handover-и
   ``completed`` бо checklist ва санади қабул, объекти ``handed_over``,
   давраи кафолати фаъол ва даъвои кафолатии ``under_review``.

Илова бар онҳо ``customer4`` сохта мешавад, ки даъвати ӯ ҲАНӮЗ ҚАБУЛ
НАШУДААСТ — маҳз он ҷараёни фаъолсозиро санҷиданӣ мекунад. Токени ХОМи ин
даъват дар баромади фармон чоп мешавад: ин dev-tool аст ва токен дар ҳеҷ
ҷои дигар (база, log, audit) намемонад.

*** ЧАРО ҲАМА ЧИЗ ТАВАССУТИ СЕРВИСҲО ***

Ҳеҷ ``objects.create``-и хом барои амалиёти ДОМЕН нест: рақами муштарӣ,
гузаришҳои ҳолат, ҷамъи ҷадвал, тақсими пардохт, snapshot-и нашр, дарвозаи
омодагии супоридан ва таърихи даъво ҲАМА дар қабати ``services_*`` ҳисоб
мешаванд — сатри «аз паҳлӯ» намоишро аз рӯзи аввал носоз мекард (нақшаи бе
тавозун, пардохти бе расид, handover-и «ready»-и бе далел). Истиснои ошкор
ҳамон ҷойҳоеанд, ки view-и РАСМӢ низ бе service месозад:

* ``properties.Building/Floor/Unit`` — ``ModelViewSet``-и оддӣ бо
  ``serializer.save``; сервиси сохтан вуҷуд надорад. Гузариши ҳолати unit
  бошад ҳатман аз ``properties.services.change_unit_status`` мегузарад;
* ``portal.CustomerProgressPublication`` — ``views_staff_progress`` низ
  ``ModelViewSet`` аст; тарҷума, медиа ва НАШР аз ``services_progress``;
* ``portal.HandoverChecklistTemplate(Item)`` — луғати конфигуратсия бе
  гардиши ҳолат (``ModelViewSet``-и корманд ҳамонро мекунад);
* ``portal.PortalHandoverPolicy`` ин ҷо УМУМАН сохта намешавад — намоиш
  маҳз пешфарзи ``settings``-ро нишон медиҳад (``no_overdue`` + 100%).

*** ЧАРО ДУ КОРБАРИ КОРМАНД ***

Ҷудоии вазифа ҳамон қоидаи Phase 5–8 аст. Муаллиф ``owner@demo.buildhub.local``
аст, тасдиқкунанда — ``approver@demo.buildhub.local``: тасдиқи эълони
пешрафт (``construction.approve``), қарори тасдиқи шартнома, тасдиқи
пардохтҳо, баррасии даъвои кафолатӣ ва тарафи КОРМАНДи қабули санади
супоридан ҳама аз ӯ мераванд. Ҳарду дар ``seed_foundation --demo`` сохта
мешаванд.

*** ОГОҲИНОМАҲО САХТ САБТ НАМЕШАВАНД ***

Ягон ``Notification``-и «намоишӣ» бо даст сохта намешавад. Ҳар як сатри
огоҳинома аз ҳамон сервисе меояд, ки амали кориро иҷро кард — тасдиқи
пардохт, нашри пешрафт, омодагии супоридан, ҷавоб ва ҳалли дархост,
гузариши даъвои кафолатӣ. ``portal.notifications`` онҳоро дар
``transaction.on_commit`` менависад (ниг. docstring-и он модул), яъне онҳо
ПАС аз анҷоми транзаксияи ҳамин фармон пайдо мешаванд — бинобар ин
шумораашон дар ҷадвали ҷамъбаст нест, балки дар сатри алоҳидаи баъдӣ чоп
мешавад.

*** ИДЕМПОТЕНТӢ ***

Тамоми ``handle`` дар ЯК транзаксия аст — иҷрои қисман анҷомёфта вуҷуд
надорад. Дар оғоз муштарии маркердор (контакт бо
``customer1@demo.buildhub.local``) ҷустуҷӯ мешавад: агар бошад, фармон
«гузашт» мегӯяд ва ҲЕҶ чиз наменависад.

*** ВАҚТ ***

Ҳамаи санаҳо аз ``timezone.localdate()`` ҳисоб мешаванд ва ба РӮЗИ АВВАЛИ
моҳ лангар мезананд. Лангари «ҳамон рӯзи моҳ» рад шуд: 31 май минус се моҳ
28 феврал мешавад ва плюс се моҳ 28 май медиҳад — яъне қисти «имрӯза»
тасодуфан МӮҲЛАТГУЗАШТА мешуд ва handover-и муштарии солим дар се рӯзи сол
хомӯшона басташуда мебаромад.

*** PII ВА МАХФИЯТ ***

Номҳо СОХТАи тоҷикианд. Телефони ВОҚЕӢ ҳеҷ ҷо нест — майдони телефон қасдан
холӣ мемонад (``CRMContact`` онро иҷозат медиҳад), то маълумоти намоишӣ ба
рақами шахси воқеӣ монанд нашавад. Пароли намоишӣ ва токени даъват дар
``stdout`` чоп мешаванд — ин ЯГОНА ҷои чопи онҳост ва он қасдан аст: фармон
асбоби маҳаллии QA аст.
"""

from __future__ import annotations

import base64
import datetime as dt
from decimal import Decimal
from typing import Any

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.companies.models import Company
from apps.memberships.models import Membership
from apps.portal import (
    services_contract,
    services_customer,
    services_handover,
    services_installment,
    services_payment,
    services_progress,
    services_property,
    services_request,
    services_upload,
    services_warranty,
)
from apps.portal.models_contract import (
    ContractApprovalDecision,
    CustomerContractStatus,
    CustomerContractType,
    CustomerDocumentType,
    DocumentVisibility,
)
from apps.portal.models_customer import CustomerProfile, PortalLanguage
from apps.portal.models_handover import (
    HandoverChecklistItemResult,
    HandoverChecklistTemplate,
    HandoverChecklistTemplateItem,
    HandoverDefectReporter,
    HandoverDocumentType,
    HandoverStatus,
)
from apps.portal.models_installment import InstallmentFrequency, InstallmentScheduleItem
from apps.portal.models_payment import CustomerPayment
from apps.portal.models_progress import CustomerProgressPublication
from apps.portal.models_property import PropertyLinkStatus
from apps.portal.models_request import (
    CustomerRequestStatus,
    CustomerRequestType,
    RequestAuthorKind,
)
from apps.portal.models_warranty import (
    WarrantyRequestCategory,
    WarrantyRequestStatus,
    WarrantyType,
)
from apps.projects.models import Project
from apps.properties.models import Building, Floor, Unit

# --- Маркерҳо ----------------------------------------------------------------
DEMO_PREFIX = "DEMO-"

OWNER_EMAIL = "owner@demo.buildhub.local"
APPROVER_EMAIL = "approver@demo.buildhub.local"

DEFAULT_PROJECT_CODE = "PRJ-DEMO"
CURRENCY = "TJS"

#: Пароли ПЕШФАРЗи ҳамаи ҳисобҳои намоишӣ (ниг. блоки «PII ВА МАХФИЯТ»).
#: Бо ``--customer-password`` иваз мешавад — сид ба ҳеҷ ваҷҳ парол дар код
#: «сахт» надорад, ҳамаи ҷойҳо аз ``self.customer_password`` мехонанд.
CUSTOMER_PASSWORD = "DemoCustomer!2026"

#: Email-и муштарии АВВАЛ ҳамзамон МАРКЕРи идемпотентист: маҳз ин домени
#: ``demo.buildhub.local`` танҳо аз ҳамин фармон меояд.
CUSTOMER_EMAILS: tuple[str, str, str] = (
    "customer1@demo.buildhub.local",
    "customer2@demo.buildhub.local",
    "customer3@demo.buildhub.local",
)
#: Муштарии ЧОРУМ — даъвати ҳанӯз қабулнашуда (ҷараёни фаъолсозӣ).
PENDING_INVITE_EMAIL = "customer4@demo.buildhub.local"
MARKER_EMAIL = CUSTOMER_EMAILS[0]

#: Номҳои СОХТАи тоҷикӣ: (ном, насаб) барои чор муштарӣ.
CUSTOMER_NAMES: tuple[tuple[str, str], ...] = (
    ("Фирӯза", "Раҳимзода"),
    ("Сафармурод", "Каримзода"),
    ("Гулнора", "Шарифзода"),
    ("Иброҳим", "Назарзода"),
)

# --- Инвентаризатсияи намоишӣ ------------------------------------------------
#: Бино ва квартираҳои МАХСУСИ портал. Онҳо ҷудо аз
#: ``seed_property_inventory`` сохта мешаванд, то фармон аз тартиби иҷрои
#: сидҳои дигар вобаста набошад ва ҳеҷ гоҳ квартираи «бегона»-и намоиширо
#: набандад.
DEMO_BUILDING_CODE = f"{DEMO_PREFIX}PRT"
DEMO_FLOOR_NUMBER = 9
DEMO_UNIT_NUMBERS: tuple[str, str, str] = ("P-901", "P-902", "P-903")

#: (ҳуҷраҳо, масоҳати умумӣ, масоҳати зист) барои се квартира.
DEMO_UNIT_SHAPE: tuple[tuple[int, str, str], ...] = (
    (3, "88.40", "56.20"),
    (2, "64.50", "40.00"),
    (1, "42.80", "26.50"),
)

# --- WBS ва пешрафт ----------------------------------------------------------
DEMO_WBS_CODE = f"{DEMO_PREFIX}P9-01"
#: Ду эълони пешрафт: аввал 65% (нашри аввал), сипас 100% (нашри дуюм).
PROGRESS_STEPS: tuple[str, str] = ("65.00", "100.00")

# --- Молия -------------------------------------------------------------------
#: (ҷамъи шартнома, пешпардохт, шумораи қистҳо, лангари моҳ) барои се муштарӣ.
#:
#: Лангар «чанд моҳ пеш аз моҳи ҷорӣ ҷадвал сар шудааст»-ро мегӯяд ва маҳз ӯ
#: се сенарияро аз ҳам ҷудо мекунад:
#: -2 → се қисти гузашта пардохтшуда, чорум дар ОЯНДА (қарзи мӯҳлатгузашта нест);
#: -5 → шаш қисти расида, вале танҳо ду пардохтшуда (се сатри overdue);
#: -14 → тамоми 12 қист дар гузашта ва ПУРРА пардохтшуда.
PLAN_SPECS: tuple[tuple[str, str, int, int], ...] = (
    ("480000.00", "96000.00", 12, -2),
    ("360000.00", "60000.00", 12, -5),
    ("300000.00", "60000.00", 12, -14),
)

_ZERO = Decimal("0.00")


# --- Мазмуни ВОҚЕИИ файлҳои намоишӣ ------------------------------------------
#: JPEG-и эътибордори 1×1 (630 байт) — base64, то сатрҳо хонда шаванд.
_DEMO_JPEG: bytes = base64.b64decode(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9V"
    "XVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSk"
    "pKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wAARCAABAAEDASIA"
    "AhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQA"
    "AAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3"
    "ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWm"
    "p6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEA"
    "AwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSEx"
    "BhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElK"
    "U1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3"
    "uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDVoooo"
    "A//Z"
)


def _build_demo_pdf() -> bytes:
    """PDF-и як саҳифаи холии ПУРРА эътибордор (бо ҷадвали ``xref``).

    Offset-ҳо ҲИСОБ мешаванд, на дастӣ навишта: ҷадвали ``xref``-и нодуруст
    файлро дар аксари хонандаҳо мешиканад ва рақами дастӣ ҳангоми ҳар тағйири
    сатр хомӯшона кӯҳна мешавад.
    """
    header = b"%PDF-1.4\n"
    objects = [
        b"1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj\n",
        b"2 0 obj\n<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n",
        b"3 0 obj\n<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<<>>>>\nendobj\n",
    ]
    body = header
    offsets: list[int] = []
    for obj in objects:
        offsets.append(len(body))
        body += obj
    xref_at = len(body)
    xref = b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    for offset in offsets:
        xref += b"%010d 00000 n \n" % offset
    trailer = b"trailer\n<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF\n" % (
        len(objects) + 1,
        xref_at,
    )
    return body + xref + trailer


#: PDF-и намоишӣ — як саҳифаи холии A4.
_DEMO_PDF: bytes = _build_demo_pdf()


def _demo_bytes(content_type: str) -> bytes:
    """Мазмуни ВОҚЕИИ файли намоишӣ барои навиштан ба анбор.

    *** ЧАРО SEED БОЯД БАЙТИ ҲАҚИҚӢ НАВИСАД ***

    Пештар ҳар се ёридиҳандаи файл ``initiate_upload`` → фавран
    ``complete_upload`` мекарданд ва ба URL-и presigned ҲЕҶ ГОҲ PUT
    намефиристоданд. То Phase 18.7 ин мегузашт, вале акнун ``complete_upload``
    объектро бо ``head_object`` месанҷад ва барои файли нанавишташуда
    ``file_object_missing`` (409) мебарорад. Азбаски ``handle()``
    ``@transaction.atomic`` аст, ТАМОМИ seed бозмегашт — яъне дар ҳар муҳити
    ВОҚЕИИ S3 намоиш умуман сохта намешуд. Дар CI ин пинҳон буд:
    ``config/settings/test.py`` ``FILE_STORAGE_BACKEND="local"`` мегузорад ва
    ``LocalFileStorage.verifies_uploads`` ``False`` аст.

    Мазмун ҚАСДАН хурд ва ВОҚЕӢ аст, на «чанд байти тасодуфӣ»: файлҳои
    намоишӣ ба браузери демонстратсия мераванд ва JPEG-и вайрон дар
    ``ProgressUpdateCard`` ҳамон расми шикастаро медод, ки мо аз он мегурезем.
    """
    if content_type.startswith("image/"):
        return _DEMO_JPEG
    return _DEMO_PDF


class Command(BaseCommand):
    help = "Сохтани маълумоти намоишии портали муштарӣ (Phase 9) барои як ширкат."

    #: Контексти иҷро — дар ``handle`` пур мешавад ва то охири он зинда мемонад.
    company: Company
    author: Membership
    approver: Membership
    actor: Any
    approver_actor: Any
    project: Project
    building: Building
    units: list[Unit]
    today: dt.date
    counts: dict[str, int]
    customers: list[CustomerProfile]
    links: list[Any]
    contracts: list[Any]
    plans: list[Any]
    handovers: dict[int, Any]
    invite_token: str
    customer_password: str

    def add_arguments(self, parser):
        parser.add_argument("--demo", action="store_true", help="Сохтани маълумоти намоишӣ")
        parser.add_argument("--company-slug", default="demo")
        parser.add_argument("--project-code", default=DEFAULT_PROJECT_CODE)
        parser.add_argument(
            "--customer-password",
            default=CUSTOMER_PASSWORD,
            help="Пароли ҳисобҳои намоишии портал (танҳо барои dev/QA).",
        )

    # --- вуруд ---------------------------------------------------------------
    @transaction.atomic
    def handle(self, *args, **options):
        if not options["demo"]:
            self.stdout.write("Барои маълумоти намоишӣ --demo диҳед. Коре иҷро нашуд.")
            return

        slug = options["company_slug"]
        company = Company.objects.filter(slug=slug).first()
        if company is None:
            self.stderr.write(
                self.style.ERROR(
                    f"Ширкат бо slug '{slug}' нест. "
                    "Аввал давонед: python manage.py seed_foundation --demo"
                )
            )
            return

        author, approver = self._memberships(company)
        if author is None or approver is None:
            self.stderr.write(
                self.style.ERROR(
                    "Дар ширкати намоишӣ ду узви фаъол лозим аст (муаллиф ва "
                    f"{APPROVER_EMAIL}). Давонед: python manage.py seed_foundation --demo"
                )
            )
            return

        project = self._find_project(company, options["project_code"])
        if project is None:
            self.stderr.write(
                self.style.ERROR(
                    f"Дар ширкат '{slug}' лоиҳаи фаъол нест. "
                    "Аввал давонед: python manage.py seed_workforce --demo"
                )
            )
            return

        if self._already_seeded(company):
            self.stdout.write(
                self.style.WARNING("Маълумоти намоишии портал аллакай мавҷуд аст — гузашт.")
            )
            return

        self.company = company
        self.author = author
        self.approver = approver
        self.actor = author.user
        self.approver_actor = approver.user
        self.project = project
        self.today = timezone.localdate()
        self.counts = {}
        self.customers = []
        self.links = []
        self.contracts = []
        self.plans = []
        self.handovers = {}
        self.invite_token = ""
        # Парол аз аргумент меояд; ``accept_invitation`` худаш онро аз
        # ``validate_password``-и Django мегузаронад — сид қоидаи ДУЮМи
        # мустаҳкамӣ намесозад, то ду ҳақиқат пайдо нашавад.
        self.customer_password = options["customer_password"]
        self._seed()
        self._report()
        transaction.on_commit(self._report_notifications)

    def _memberships(self, company):
        """Муаллиф ва тасдиқкунандаи ҷудогона — ниг. блоки «ДУ КОРБАР»."""
        active = Membership.objects.filter(company=company, status=Membership.Status.ACTIVE)
        approver = active.filter(user__email=APPROVER_EMAIL).first()
        author = active.filter(user__email=OWNER_EMAIL).first()
        if author is None:
            author = active.exclude(user__email=APPROVER_EMAIL).first()
        return author, approver

    @staticmethod
    def _find_project(company, project_code: str) -> Project | None:
        """Лоиҳаи намоиширо ТАКРОР истифода мебарад — нав намесозад.

        Лоиҳа пешшарти ошкор аст (``seed_workforce``/``seed_property_inventory``
        онро месозанд): сохтани лоиҳаи дуюм маънои ду «Demo Residence» дар як
        ширкатро дошт.
        """
        project = Project.objects.filter(company=company, code=project_code).first()
        if project is not None:
            return project
        return Project.objects.filter(company=company, status=Project.Status.ACTIVE).first()

    @staticmethod
    def _already_seeded(company) -> bool:
        return (
            CustomerProfile.objects.for_company(company)
            .filter(contact__email=MARKER_EMAIL)
            .exists()
        )

    def _bump(self, key: str, value: int = 1) -> None:
        self.counts[key] = self.counts.get(key, 0) + value

    # --- ёридиҳандаҳои вақт --------------------------------------------------
    def _month_anchor(self, months: int) -> dt.date:
        """Рӯзи АВВАЛИ моҳи ``months`` моҳ пеш/пас — ниг. блоки «ВАҚТ»."""
        return services_installment.add_months(self.today.replace(day=1), months)

    # --- ҷараёни асосӣ -------------------------------------------------------
    def _seed(self) -> None:
        self._seed_inventory()
        self._seed_checklist_template()
        self._seed_customers()
        self._seed_properties()
        self._seed_contracts()
        self._seed_plans()
        self._seed_payments()
        # Нашри пешрафт ПАС аз алоқаҳо: ``services_progress.publish`` гирандаро
        # маҳз аз алоқаҳои фаъол мегирад ва бе онҳо ҳеҷ огоҳинома намерасид.
        self._seed_progress()
        self._seed_handovers()
        self._seed_warranty()
        self._seed_requests()
        self._seed_pending_invitation()

    # --- инвентаризатсия -----------------------------------------------------
    def _make_unit(self, index: int) -> Unit:
        """Квартираи намоишӣ ва гузариши расмии ҳолати он то ``sold``.

        *** ЧАРО ГУЗАРИШ, НА ``status=sold``-и ФАВРӢ ***

        ``services_property.link_property`` ҳолати ``available``-ро ОШКОРО рад
        мекунад (409) — unit бояд ``reserved|booked|sold`` бошад. Роҳи расмии
        расидан ба он ``properties.services.change_unit_status`` аст ва он
        сатри ``UnitStatusHistory``-ро низ менависад. Сохтани unit фавран дар
        ``sold`` таърихи фурӯшро холӣ мегузошт ва шоҳмотбозии намоишӣ
        «фурӯхта шуд, вале кай — номаълум» нишон медод.
        """
        from apps.properties import services as property_services

        rooms, total_area, living_area = DEMO_UNIT_SHAPE[index]
        area = Decimal(total_area)
        price = (area * Decimal("6000.00")).quantize(Decimal("0.01"))
        unit = Unit.objects.create(
            company=self.company,
            project=self.project,
            building=self.building,
            floor=self.floor,
            number=DEMO_UNIT_NUMBERS[index],
            status=Unit.Status.AVAILABLE,
            rooms=rooms,
            floor_number=DEMO_FLOOR_NUMBER,
            position=index + 1,
            total_area=area,
            living_area=Decimal(living_area),
            currency=CURRENCY,
            price_per_m2=Decimal("6000.00"),
            base_price=price,
            final_price=price,
            current_price=price,
            created_by=self.actor,
            updated_by=self.actor,
        )
        self._bump("units")
        for to_status in (Unit.Status.BOOKED, Unit.Status.SOLD):
            unit, _history = property_services.change_unit_status(
                unit,
                to_status=to_status,
                expected_version=unit.row_version,
                actor=self.actor,
                source="seed_portal",
            )
        return unit

    def _seed_inventory(self) -> None:
        """Бино + ошёна + се квартираи ҶУДОГОНАи намоиши портал."""
        self.building, created = Building.objects.get_or_create(
            company=self.company,
            project=self.project,
            code=DEMO_BUILDING_CODE,
            defaults={
                "name": "Бинои намоишии портал",
                "building_number": "9",
                "address": "ш. Душанбе, кӯчаи намоишӣ 1",
                "status": Building.Status.UNDER_CONSTRUCTION,
                "floors_above_ground": DEMO_FLOOR_NUMBER,
                "created_by": self.actor,
                "updated_by": self.actor,
            },
        )
        if created:
            self._bump("buildings")
        self.floor, created = Floor.objects.get_or_create(
            company=self.company,
            building=self.building,
            entrance=None,
            number=DEMO_FLOOR_NUMBER,
            # ``Floor`` майдонҳои ``created_by``/``updated_by`` НАДОРАД
            # (``TenantOwnedModel``, на ``InventoryModel``).
            defaults={
                "label": str(DEMO_FLOOR_NUMBER),
                "floor_type": Floor.FloorType.RESIDENTIAL,
            },
        )
        if created:
            self._bump("floors")
        self.units = [self._make_unit(index) for index in range(3)]

    def _seed_checklist_template(self) -> None:
        """Шаблони рӯйхати санҷиш — луғати конфигуратсия (ниг. docstring-и модул)."""
        template, created = HandoverChecklistTemplate.objects.get_or_create(
            company=self.company,
            code=f"{DEMO_PREFIX}HND-STD",
            defaults={
                "name": "Рӯйхати стандартии қабули квартира",
                "description": "Шаблони намоишии Phase 9.",
                "is_default": True,
                "is_active": True,
                "created_by": self.actor,
                "updated_by": self.actor,
            },
        )
        if created:
            self._bump("checklist_templates")
        rows: tuple[tuple[str, str, int, bool], ...] = (
            ("walls", "Ҳолати деворҳо ва андова", 1, False),
            ("windows", "Тирезаҳо ва дарҳо", 2, False),
            ("water_meter", "Нишондоди ҳисобкунаки об", 3, True),
            ("power_meter", "Нишондоди ҳисобкунаки барқ", 4, True),
            ("keys", "Супоридани калидҳо", 5, False),
        )
        for key, title, order, requires_reading in rows:
            _row, created = HandoverChecklistTemplateItem.objects.get_or_create(
                company=self.company,
                template=template,
                key=key,
                defaults={
                    "title": title,
                    "sort_order": order,
                    "requires_reading": requires_reading,
                    "created_by": self.actor,
                    "updated_by": self.actor,
                },
            )
            if created:
                self._bump("checklist_template_items")
        self.checklist_template = template

    # --- файлҳо --------------------------------------------------------------
    def _staff_file(
        self,
        *,
        filename: str,
        category: str,
        content_type: str = "application/pdf",
        complete: bool = True,
    ):
        """Файли КОРМАНД аз қубури расмии ``files.initiate_upload``.

        ``complete=False`` файли ҳанӯз БОРНАШУДА (``pending``) мемонад — маҳз
        ҳамин ҳолатро ``evaluate_handover_readiness`` ҳамчун
        ``documents_missing`` мешуморад (ниг. сенарияи муштарии дуюм). Барои
        ҳамин ҳолат байт ҚАСДАН навишта НАМЕШАВАД: «бор нашуд» бояд дар анбор
        ҳам рост бошад, на танҳо дар сатри база.
        """
        from apps.files import services as file_services

        content = _demo_bytes(content_type)
        file_object, _presign = file_services.initiate_upload(
            company=self.company,
            uploaded_by=self.actor,
            filename=filename,
            content_type=content_type,
            size=len(content),
            category=category,
            is_private=True,
        )
        self._bump("files")
        if complete:
            file_services.write_bytes(file_object.object_key, content, content_type)
            file_services.complete_upload(file_object)
        return file_object

    def _public_file(self, *, filename: str, category: str = "progress_media"):
        """Файли ОММАВӢ (``is_private=False``) — ЯГОНА навъи акси нашршаванда.

        ``services_progress.add_media`` файли хусусиро ошкоро рад мекунад
        (``PROGRESS_MEDIA_NOT_PUBLIC``) ва «кушодани» файли аллакай хусусӣ
        мамнӯъ аст — бинобар ин акси нашр аз ҳамон оғоз оммавӣ сохта мешавад.
        """
        from apps.files import services as file_services

        content = _demo_bytes("image/jpeg")
        file_object, _presign = file_services.initiate_upload(
            company=self.company,
            uploaded_by=self.actor,
            filename=filename,
            content_type="image/jpeg",
            size=len(content),
            category=category,
            is_private=False,
        )
        self._bump("files")
        file_services.write_bytes(file_object.object_key, content, "image/jpeg")
        return file_services.complete_upload(file_object)

    def _customer_file(self, customer: CustomerProfile, *, filename: str, category: str):
        """Файли МУШТАРӢ — маҳз сарҳади тангшудаи ``services_upload``.

        Далели пардохт бояд аз ҳамон роҳе гузарад, ки худи портал мегузарад:
        ``ensure_customer_file`` баъдтар ``uploaded_by``-ро месанҷад ва файли
        аз номи корманд боршуда он санҷишро намегузашт.
        """
        from apps.files import services as file_services

        content = _demo_bytes("image/jpeg")
        file_object, _presign = services_upload.presign(
            company=self.company,
            user=customer.user,
            filename=filename,
            content_type="image/jpeg",
            size=len(content),
            category=category,
        )
        self._bump("files")
        file_services.write_bytes(file_object.object_key, content, "image/jpeg")
        return services_upload.complete(file_object=file_object)

    # --- муштариён -----------------------------------------------------------
    def _create_profile(self, index: int, email: str) -> CustomerProfile:
        """Контакти CRM + профили портал — ҳарду аз сервиси расмӣ."""
        from apps.crm.services_contacts import create_contact

        first_name, last_name = CUSTOMER_NAMES[index]
        contact = create_contact(
            company=self.company,
            data={
                "contact_type": "person",
                "first_name": first_name,
                "last_name": last_name,
                "email": email,
                # Телефон ҚАСДАН холист — ниг. блоки «PII ВА МАХФИЯТ».
                "primary_phone": "",
                "preferred_language": PortalLanguage.TG,
                "city": "Душанбе",
                "personal_data_consent": True,
            },
            actor=self.actor,
        )
        self._bump("contacts")
        customer = services_customer.create_customer(
            company=self.company,
            contact=contact,
            actor=self.actor,
            preferred_language=PortalLanguage.TG,
            notes="Муштарии намоишии Phase 9.",
        )
        self._bump("customers")
        return customer

    def _seed_customers(self) -> None:
        """Се муштарӣ бо ҳисоби ВОҚЕИИ портал (даъват -> қабули даъват).

        Фаъолсозӣ маҳз аз ``accept_invitation`` мегузарад: он ``Membership``-и
        ``member_type=customer``, нақши ``customer`` ва ``portal_status=active``
        -ро дар як транзаксия менависад. Гузоштани ``portal_status``-и дастӣ
        ҳисоби бе узвият медод — чунин муштарӣ вориди портал шуда наметавонист.
        """
        for index, email in enumerate(CUSTOMER_EMAILS):
            customer = self._create_profile(index, email)
            _invitation, raw_token = services_customer.invite_customer(
                customer=customer, actor=self.actor
            )
            self._bump("invitations")
            customer = services_customer.accept_invitation(
                company=self.company,
                raw_token=raw_token,
                password=self.customer_password,
                first_name=CUSTOMER_NAMES[index][0],
                last_name=CUSTOMER_NAMES[index][1],
            )
            self.customers.append(customer)

    # --- объектҳо ------------------------------------------------------------
    def _seed_properties(self) -> None:
        """Алоқаи муштарӣ ↔ квартира то ҳолати ``active`` (матритсаи 9.2)."""
        for index, customer in enumerate(self.customers):
            link = services_property.link_property(
                company=self.company,
                customer=customer,
                unit=self.units[index],
                actor=self.actor,
            )
            self._bump("properties")
            for to_status in (
                PropertyLinkStatus.CONTRACT_PENDING,
                PropertyLinkStatus.CONTRACTED,
                PropertyLinkStatus.ACTIVE,
            ):
                link = services_property.transition_property(
                    link=link,
                    to_status=to_status,
                    expected_version=link.row_version,
                    actor=self.actor,
                )
            self.links.append(link)

    # --- шартномаҳо ва ҳуҷҷатҳо ----------------------------------------------
    def _attach(
        self,
        customer: CustomerProfile,
        contract,
        link,
        *,
        title: str,
        document_type: str,
        visibility: str,
        filename: str,
        complete: bool = True,
    ) -> None:
        services_contract.attach_document(
            company=self.company,
            customer=customer,
            file=self._staff_file(
                filename=filename, category="customer_document", complete=complete
            ),
            title=title,
            document_type=document_type,
            visibility=visibility,
            contract=contract,
            property=link,
            issued_at=self.today,
            actor=self.actor,
        )
        self._bump("documents")

    def _seed_contracts(self) -> None:
        """Шартнома барои ҳар муштарӣ: ``draft`` → … → ``signed`` → ``active``.

        Ҳуҷҷати ҲАТМИИ муштарии ДУЮМ қасдан НОПУРРА (``pending``) мемонад —
        ин яке аз ду blocker-и сенарияи мушкил аст. Санади имзо бошад дар
        ҳар се ҳолат ҳатмист: бе он ``signed`` умуман нашуданист
        (``_ensure_signature_evidence``).
        """
        for index, customer in enumerate(self.customers):
            link = self.links[index]
            total, _down, _count, _anchor = PLAN_SPECS[index]
            contract = services_contract.create_contract(
                company=self.company,
                customer=customer,
                property=link,
                contract_type=CustomerContractType.SALE_CONTRACT,
                contract_value=Decimal(total),
                currency=CURRENCY,
                external_number=f"{DEMO_PREFIX}EXT-{index + 1:03d}",
                effective_date=self._month_anchor(PLAN_SPECS[index][3]),
                internal_note="Шартномаи намоишии Phase 9 (ёддошти дохилӣ).",
                actor=self.actor,
            )
            self._bump("contracts")

            self._attach(
                customer,
                contract,
                link,
                title="Шартномаи хариду фурӯши квартира",
                document_type=CustomerDocumentType.CONTRACT,
                visibility=DocumentVisibility.CUSTOMER_VISIBLE,
                filename="contract.pdf",
            )
            self._attach(
                customer,
                contract,
                link,
                title="Ҷадвали пардохт",
                document_type=CustomerDocumentType.PAYMENT_SCHEDULE,
                visibility=DocumentVisibility.CUSTOMER_VISIBLE,
                filename="schedule.pdf",
            )
            self._attach(
                customer,
                contract,
                link,
                title="Нусхаи шиносномаи харидор",
                document_type=CustomerDocumentType.OTHER,
                visibility=DocumentVisibility.CUSTOMER_REQUIRED,
                filename="passport.pdf",
                # Муштарии 2: файл ҳанӯз бор нашудааст -> ``documents_missing``.
                complete=index != 1,
            )

            for to_status in (
                CustomerContractStatus.PREPARED,
                CustomerContractStatus.SENT_TO_CUSTOMER,
                CustomerContractStatus.AWAITING_SIGNATURE,
                CustomerContractStatus.SIGNED,
                CustomerContractStatus.ACTIVE,
            ):
                contract = services_contract.transition_contract(
                    contract=contract,
                    to_status=to_status,
                    expected_version=contract.row_version,
                    actor=self.actor,
                    signed_date=self._month_anchor(PLAN_SPECS[index][3]),
                )
            # Тасдиқи ДОХИЛӢ — аз корбари ДИГАР (ҷудоии вазифа).
            services_contract.record_approval(
                contract=contract,
                decision=ContractApprovalDecision.APPROVED,
                actor=self.approver_actor,
                reason="Шартҳо бо шӯъбаи ҳуқуқӣ мувофиқа шуданд.",
            )
            self._bump("contract_approvals")
            self.contracts.append(contract)

    # --- нақшаи қистҳо -------------------------------------------------------
    def _seed_plans(self) -> None:
        """Се нақшаи 12-сатра; ҷамъи ҷадвал ҳатман ба ``financed_amount`` баробар."""
        for index, customer in enumerate(self.customers):
            total, down, count, anchor = PLAN_SPECS[index]
            plan = services_installment.create_plan(
                company=self.company,
                customer=customer,
                property=self.links[index],
                contract=self.contracts[index],
                total_amount=Decimal(total),
                down_payment=Decimal(down),
                currency=CURRENCY,
                frequency=InstallmentFrequency.MONTHLY,
                note="Нақшаи намоишии Phase 9.",
                actor=self.actor,
            )
            self._bump("plans")
            plan = services_installment.generate_schedule(
                plan=plan,
                count=count,
                first_due_date=self._month_anchor(anchor),
                expected_version=plan.row_version,
                actor=self.actor,
            )
            self._bump("plan_items", count)
            plan = services_installment.activate_plan(
                plan=plan, expected_version=plan.row_version, actor=self.actor
            )
            self.plans.append(plan)

    def _items(self, plan) -> list[InstallmentScheduleItem]:
        return list(
            InstallmentScheduleItem.objects.for_company_id(plan.company_id)
            .filter(plan=plan)
            .order_by("sequence")
        )

    # --- пардохтҳо -----------------------------------------------------------
    def _pay(
        self,
        customer: CustomerProfile,
        index: int,
        *,
        amount: Decimal,
        payment_date: dt.date,
        reference: str,
        allocations: list[dict[str, Any]] | None = None,
        method: str = CustomerPayment.Method.BANK_TRANSFER,
        notes: str = "",
    ) -> CustomerPayment:
        """Пардохти ``pending`` бо тақсимоти ошкор, сипас тасдиқ аз APPROVER.

        Тасдиқ ҳамеша ``issue_receipt``-ро низ иҷро мекунад — расид дар
        намоиш маҳз аз ҳамин ҷо пайдо мешавад, на аз дархости муштарӣ.
        """
        payment = services_payment.record_payment(
            company=self.company,
            customer=customer,
            amount=amount,
            payment_date=payment_date,
            method=method,
            currency=CURRENCY,
            reference=reference,
            property=self.links[index],
            contract=self.contracts[index],
            plan=self.plans[index],
            allocations=allocations or [],
            notes=notes,
            actor=self.actor,
        )
        self._bump("payments")
        payment = services_payment.confirm_payment(
            payment=payment,
            expected_version=payment.row_version,
            actor=self.approver_actor,
        )
        self._bump("receipts")
        return payment

    def _seed_payments(self) -> None:
        self._seed_payments_healthy()
        self._seed_payments_troubled()
        self._seed_payments_completed()

    def _seed_payments_healthy(self) -> None:
        """Муштарии 1: пешпардохт + се қисти пурра + чорумин ҚИСМАН.

        Қисти чорум дар ОЯНДА аст, бинобар ин пардохти нопурраи он ба
        ``overdue`` намеравад ва дарвозаи ``no_overdue``-и супоридан кушода
        мемонад — вале дар кабинет ҳамчун «пардохти навбатӣ» дида мешавад.
        """
        index = 0
        customer = self.customers[index]
        plan = self.plans[index]
        _total, down, _count, anchor = PLAN_SPECS[index]

        self._pay(
            customer,
            index,
            amount=Decimal(down),
            payment_date=self._month_anchor(anchor - 1),
            reference=f"{DEMO_PREFIX}CPAY-C1-DOWN",
            notes="Пешпардохти шартнома.",
            method=CustomerPayment.Method.BANK_TRANSFER,
        )

        # Сатр пеш аз ҲАР пардохт аз нав хонда мешавад: ``confirm_payment``
        # ``paid_amount``/``status``/``row_version``-и онро аз нав менависад ва
        # нусхаи кӯҳна дар тақсимоти навбатӣ ҳолати нодуруст меовард.
        for position in range(3):
            item = self._items(plan)[position]
            self._pay(
                customer,
                index,
                amount=item.amount,
                payment_date=item.due_date,
                reference=f"{DEMO_PREFIX}CPAY-C1-{position + 1:02d}",
                allocations=[{"item": item, "amount": item.amount}],
            )
        # Қисти чорум — НИСФ. ``Σ allocations == payment.amount`` нигоҳ дошта
        # мешавад: пардохт худаш низ нисфи қист аст.
        fourth = self._items(plan)[3]
        half = (fourth.amount / 2).quantize(Decimal("0.01"))
        self._pay(
            customer,
            index,
            amount=half,
            payment_date=self.today,
            reference=f"{DEMO_PREFIX}CPAY-C1-04",
            allocations=[{"item": fourth, "amount": half}],
            method=CustomerPayment.Method.CARD_MANUAL,
            notes="Пардохти қисман.",
        )

    def _seed_payments_troubled(self) -> None:
        """Муштарии 2: ду қист пардохтшуда, се сатр МӮҲЛАТГУЗАШТА.

        Илова бар он як пардохти РАДШУДА ва як ``PaymentProof``-и ҳанӯз
        барраснашуда — ҳарду ҳолатҳое, ки корманд дар навбати кории худ
        мебинад.
        """
        index = 1
        customer = self.customers[index]
        plan = self.plans[index]
        _total, down, _count, anchor = PLAN_SPECS[index]

        self._pay(
            customer,
            index,
            amount=Decimal(down),
            payment_date=self._month_anchor(anchor - 1),
            reference=f"{DEMO_PREFIX}CPAY-C2-DOWN",
            notes="Пешпардохти шартнома.",
        )
        for position in range(2):
            item = self._items(plan)[position]
            self._pay(
                customer,
                index,
                amount=item.amount,
                payment_date=item.due_date,
                reference=f"{DEMO_PREFIX}CPAY-C2-{position + 1:02d}",
                allocations=[{"item": item, "amount": item.amount}],
            )

        # Пардохти РАДШУДА: тақсимот надорад — сатри радшуда ба тавозун
        # умуман намедарояд ва ҳеҷ қистро намепӯшонад.
        rejected = services_payment.record_payment(
            company=self.company,
            customer=customer,
            amount=self._items(plan)[2].amount,
            payment_date=self.today - dt.timedelta(days=5),
            method=CustomerPayment.Method.CASH,
            currency=CURRENCY,
            reference=f"{DEMO_PREFIX}CPAY-C2-REJ",
            property=self.links[index],
            contract=self.contracts[index],
            plan=plan,
            notes="Квитансия бо маблағи дигар пешниҳод шуд.",
            actor=self.actor,
        )
        self._bump("payments")
        services_payment.reject_payment(
            payment=rejected,
            reason="Маблағи квитансия ба маблағи эъломшуда мувофиқ нест.",
            expected_version=rejected.row_version,
            actor=self.approver_actor,
        )
        self._bump("rejected_payments")

        # Далели пардохт — ЯГОНА амали навиштани худи муштарӣ.
        services_payment.submit_proof(
            company=self.company,
            customer=customer,
            file=self._customer_file(
                customer, filename="payment-proof.jpg", category="payment_proof"
            ),
            amount_claimed=self._items(plan)[2].amount,
            paid_at_claimed=self.today - dt.timedelta(days=2),
            property=self.links[index],
            actor=customer.user,
        )
        self._bump("payment_proofs")

    def _seed_payments_completed(self) -> None:
        """Муштарии 3: пешпардохт + ЯК пардохти калон ба ҳамаи 12 қист.

        Тақсимот ба ҳамаи сатрҳо дар ЯК пардохт мераваду ``recalc_plan_status``
        нақшаро ба ``completed`` мебарад — маҳз ҳамон ҳолате, ки объекти
        супоридашуда бояд дошта бошад.
        """
        index = 2
        customer = self.customers[index]
        plan = self.plans[index]
        _total, down, _count, anchor = PLAN_SPECS[index]

        self._pay(
            customer,
            index,
            amount=Decimal(down),
            payment_date=self._month_anchor(anchor - 1),
            reference=f"{DEMO_PREFIX}CPAY-C3-DOWN",
            notes="Пешпардохти шартнома.",
        )
        items = self._items(plan)
        total = sum((item.amount for item in items), _ZERO)
        self._pay(
            customer,
            index,
            amount=total,
            payment_date=items[-1].due_date,
            reference=f"{DEMO_PREFIX}CPAY-C3-FULL",
            allocations=[{"item": item, "amount": item.amount} for item in items],
            notes="Пардохти пурраи қарзи боқимонда.",
        )

    # --- пешрафти сохтмон ----------------------------------------------------
    def _building_location(self):
        """Ҷойгиршавии сатҳи БИНО барои эълонҳои пешрафти намоишӣ.

        *** ЧАРО БЕ ИН ФОИЗИ БИНО ВУҶУД НАДОРАД ***

        ``services_rollup._building_rollups`` фоизи биноро ТАНҲО аз рӯи
        ``ConstructionLocation.building_id``-и сатрҳои пешрафт ҷамъ мекунад.
        Эълони бе ҷойгиршавӣ фақат ба ҷамъбасти сатҳи ЛОИҲА меафтад — ва он
        бо тамоми дарахти WBS-и фазаҳои пешин (сохтмон, бригадаҳо) обшор
        мешавад. Дар натиҷа ``published_progress_percent`` барои бинои
        намоишӣ рақами бегона медод ва дарвозаи ``construction_not_ready``-и
        супоридан ҳеҷ гоҳ кушода намешуд.

        Сатр бо ORM сохта мешавад: view-и расмии ``ConstructionLocationViewSet``
        низ онро тавассути ``serializer.save`` месозад — сервиси ҷудогона
        вуҷуд надорад.
        """
        from apps.construction.models import ConstructionLocation

        location, created = ConstructionLocation.objects.get_or_create(
            company=self.company,
            project=self.project,
            kind=ConstructionLocation.Kind.BUILDING,
            building=self.building,
            defaults={
                "label": self.building.name,
                "created_by": self.actor,
                "updated_by": self.actor,
            },
        )
        if created:
            self._bump("construction_locations")
        return location

    def _declare_progress(self, node, percent: str, moment: dt.datetime, *, location=None) -> None:
        """Эълони пешрафт: ``draft`` → ``submitted`` → ``approved``.

        Тасдиқ иҷозати ҶУДОГОНАи ``construction.approve``-ро талаб мекунад ва
        онро approver медиҳад — ҳамон қоидаи «худам кор кардам, худам қабул
        кардам»-и Phase 5.
        """
        from apps.construction import services_progress as construction_progress
        from apps.construction.models_progress import ProgressStatus
        from apps.permissions.services import authz

        update = construction_progress.record_progress_update(
            company=self.company,
            project=self.project,
            wbs_node=node,
            actor=self.actor,
            percent=Decimal(percent),
            note="Эълони намоишии пешрафт.",
            location=location,
            reported_at=moment,
        )
        self._bump("progress_updates")
        update = construction_progress.transition_progress_update(
            instance=update,
            to_status=ProgressStatus.SUBMITTED,
            expected_version=update.row_version,
            actor=self.actor,
        )
        construction_progress.transition_progress_update(
            instance=update,
            to_status=ProgressStatus.APPROVED,
            expected_version=update.row_version,
            actor=self.approver_actor,
            has_permission=lambda code: authz.has_permission(self.approver, code),
        )

    def _publish(self, *, day: dt.date, title: str, period_label: str) -> None:
        """Нашри пешрафт бо матни се забон — ва ҳатман бо ``publish``.

        ``CustomerProgressPublication`` худаш сатри маълумотист (view-и корманд
        низ ``serializer.save`` мекунад), вале snapshot, дарвозаҳо ва
        огоҳиномаҳо ТАНҲО аз ``services_progress.publish`` мераванд.
        """
        publication = CustomerProgressPublication.objects.create(
            company=self.company,
            project=self.project,
            # Нашр ба БИНОи намоишӣ баста мешавад: танҳо он ба snapshot
            # `building_percent` меорад, ва маҳз ҳамон рақамро дарвозаи
            # супоридан (`published_progress_percent`) мехонад.
            building=self.building,
            title=title,
            period_label=period_label,
            as_of_date=day,
            created_by=self.actor,
            updated_by=self.actor,
        )
        self._bump("publications")
        texts: tuple[tuple[str, str, str], ...] = (
            (
                PortalLanguage.TG,
                f"{period_label}: корҳо мутобиқи ҷадвал пеш мераванд.",
                "Корҳои сохтмонӣ дар бинои намоишӣ идома доранд. "
                "Ҳисоботи муфассал дар кабинети шумо дастрас аст.",
            ),
            (
                PortalLanguage.RU,
                f"{period_label}: работы идут по графику.",
                "Строительные работы в демонстрационном доме продолжаются.",
            ),
            (
                PortalLanguage.EN,
                f"{period_label}: works are on schedule.",
                "Construction works in the demo building are in progress.",
            ),
        )
        for locale, summary, body in texts:
            services_progress.set_translation(
                publication=publication,
                locale=locale,
                summary=summary,
                body=body,
                actor=self.actor,
            )
            self._bump("publication_translations")

        # Акси ОММАВӢ ПЕШ аз нашр баста мешавад: ``build_snapshot`` рӯйхати
        # медиаро маҳз дар лаҳзаи ``publish`` мунҷамид мекунад ва акси
        # баъдтар илова шуда дар snapshot-и муштарӣ дида намешуд.
        for order, caption in enumerate(
            (
                "Намои умумии бино",
                "Корҳои дохилии ошёнаи 9",
            ),
            start=1,
        ):
            services_progress.add_media(
                publication=publication,
                file=self._public_file(filename=f"progress-{day:%Y%m}-{order}.jpg"),
                caption=caption,
                sort_order=order,
                actor=self.actor,
            )
            self._bump("publication_media")

        publication = services_progress.publication_queryset().get(pk=publication.pk)
        services_progress.publish(
            publication,
            actor=self.actor,
            expected_version=publication.row_version,
        )

    def _seed_progress(self) -> None:
        """WBS → эълон → тасдиқ → ``ProgressSnapshot`` → ду нашри портал.

        *** ЧАРО ЗАНҶИРИ ПУРРА, НА ``ProgressSnapshot``-и ДАСТӢ ***

        ``services_progress.publish`` бе сурати сатҳи лоиҳа blocker-и
        ``source_snapshot_missing`` медиҳад ва ``evaluate_handover_readiness``
        маҳз фоизи НАШРШУДАро мехонад. Навиштани сурати «аз паҳлӯ» рақамеро
        месохт, ки дар ҳеҷ ҷои сохтмон асос надорад — ва намоиш ду ҳақиқат
        мегирифт. Аз ин рӯ гиреҳи WBS, эълони пешрафт ва
        ``capture_snapshots``-и расмии Phase 5 иҷро мешаванд.
        """
        from apps.construction.services_rollup import capture_snapshots
        from apps.construction.services_wbs import create_node

        node = create_node(
            self.project,
            code=DEMO_WBS_CODE,
            name="Бинои намоишии портал — бастаи корӣ",
            description="Гиреҳи намоишии Phase 9 барои нашри пешрафт.",
            actor=self.actor,
        )
        self._bump("wbs_nodes")
        location = self._building_location()

        first_day = self._month_anchor(-2)
        self._declare_progress(
            node,
            PROGRESS_STEPS[0],
            timezone.make_aware(dt.datetime.combine(first_day, dt.time(12, 0))),
            location=location,
        )
        capture_snapshots(self.project, as_of=first_day, actor=self.actor)
        self._bump("progress_snapshots")
        self._publish(
            day=first_day,
            title="Ҳисоботи пешрафти сохтмон",
            period_label=f"{first_day:%Y-%m}",
        )

        self._declare_progress(node, PROGRESS_STEPS[1], timezone.now(), location=location)
        capture_snapshots(self.project, as_of=self.today, actor=self.actor)
        self._bump("progress_snapshots")
        self._publish(
            day=self.today,
            title="Бино ба истифода омода аст",
            period_label=f"{self.today:%Y-%m}",
        )

    # --- супоридани объект ---------------------------------------------------
    def _seed_handovers(self) -> None:
        self._handover_ready()
        self._handover_blocked()
        self._handover_completed()

    def _handover_ready(self) -> None:
        """Муштарии 1: ``not_ready`` → ``preparing`` → ``ready``.

        Гузариш ба ``ready`` дарвозаи §63-ро ЗИНДА иҷро мекунад: агар ягон
        шарт (шартнома, қарзи гузашта, фоизи нашршуда, ҳуҷҷат, нуқс) риоя
        нашуда бошад, ҳамин ҷо фармон бо ``HANDOVER_NOT_READY`` меафтад — ва
        маҳз ҳамин чизест, ки мо аз сид интизорем.
        """
        index = 0
        handover = services_handover.create_handover(
            company=self.company,
            property=self.links[index],
            actor=self.actor,
            note="Раванди намоишии супоридан (ёддошти дохилӣ).",
        )
        self._bump("handovers")
        for to_status in (HandoverStatus.PREPARING, HandoverStatus.READY):
            handover = services_handover.transition_handover(
                handover=handover,
                to_status=to_status,
                expected_version=handover.row_version,
                actor=self.actor,
            )
        self.handovers[index] = handover

    def _handover_blocked(self) -> None:
        """Муштарии 2: ``preparing`` ва snapshot-и blocker-ҳо.

        ``refresh_readiness`` ОХИРИН иҷро мешавад: маҳз он берун аз ҳар
        гузариш ``blockers_snapshot``-ро менависад ва интерфейс ҳамонро нишон
        медиҳад. Гузариш ба ``ready`` қасдан кӯшиш ҳам намешавад — он 422
        медод ва тамоми транзаксияи сидро мекушт.
        """
        index = 1
        handover = services_handover.create_handover(
            company=self.company,
            property=self.links[index],
            actor=self.actor,
            note="Қарзи мӯҳлатгузашта ва ҳуҷҷати нопурра (ёддошти дохилӣ).",
        )
        self._bump("handovers")
        handover = services_handover.transition_handover(
            handover=handover,
            to_status=HandoverStatus.PREPARING,
            expected_version=handover.row_version,
            actor=self.actor,
        )
        result = services_handover.refresh_readiness(handover, actor=self.actor)
        self.counts["handover_blockers"] = len(result["blockers"])
        self.handovers[index] = handover

    def _handover_completed(self) -> None:
        """Муштарии 3: занҷири пурра то ``completed`` бо checklist ва санад.

        Қабул ду тарафа аст: муштарӣ аз ҳисоби ХУДАШ, корманд аз ҳисоби
        APPROVER. Ҳамон як корбар ҳарду тарафро имзо карда наметавонад — ин
        маҳз ҳамон ҷудоии вазифаест, ки санадро ҳуҷҷати ҳақиқӣ мекунад.
        """
        index = 2
        handover = services_handover.create_handover(
            company=self.company,
            property=self.links[index],
            actor=self.actor,
            note="Санади супоридани намоишӣ (ёддошти дохилӣ).",
        )
        self._bump("handovers")
        for to_status in (HandoverStatus.PREPARING, HandoverStatus.READY):
            handover = services_handover.transition_handover(
                handover=handover,
                to_status=to_status,
                expected_version=handover.row_version,
                actor=self.actor,
            )
        services_handover.schedule_appointment(
            handover=handover,
            scheduled_at=timezone.now() + dt.timedelta(days=2),
            expected_version=handover.row_version,
            location="Даромадгоҳи 1, ошёнаи 9",
            staff=self.approver_actor,
            note="Вохӯрии қабули квартира.",
            actor=self.actor,
        )
        self._bump("handover_appointments")
        handover.refresh_from_db()

        checklist = services_handover.build_checklist(
            handover=handover, template=self.checklist_template, actor=self.actor
        )
        self._bump("checklists")
        readings = {"water_meter": "00124", "power_meter": "01587"}
        for item in checklist.items.all().order_by("sort_order"):
            services_handover.set_checklist_result(
                item=item,
                result=HandoverChecklistItemResult.OK,
                reading_value=readings.get(item.key, ""),
                note="Санҷиш бе эрод.",
                actor=self.actor,
            )
            self._bump("checklist_items")

        for to_status in (
            HandoverStatus.INSPECTION_IN_PROGRESS,
            HandoverStatus.READY_FOR_ACCEPTANCE,
        ):
            handover = services_handover.transition_handover(
                handover=handover,
                to_status=to_status,
                expected_version=handover.row_version,
                actor=self.actor,
            )

        signed_act = self._staff_file(filename="handover-act.pdf", category="handover_document")
        services_handover.add_document(
            handover=handover,
            file=signed_act,
            document_type=HandoverDocumentType.HANDOVER_ACT,
            visibility=DocumentVisibility.CUSTOMER_VISIBLE,
            title="Санади қабулу супоридани квартира",
            actor=self.actor,
        )
        self._bump("handover_documents")

        handover = services_handover.accept_handover(
            handover=handover,
            expected_version=handover.row_version,
            side=HandoverDefectReporter.CUSTOMER,
            actor=self.customers[index].user,
            note="Квартираро бе эрод қабул кардам.",
        )
        handover = services_handover.accept_handover(
            handover=handover,
            expected_version=handover.row_version,
            side=HandoverDefectReporter.STAFF,
            actor=self.approver_actor,
            signed_document=signed_act,
        )
        self._bump("handover_acceptances")
        handover = services_handover.transition_handover(
            handover=handover,
            to_status=HandoverStatus.COMPLETED,
            expected_version=handover.row_version,
            actor=self.actor,
        )
        self.handovers[index] = handover
        # ``_sync_property_status`` алоқаро ба ``handed_over`` бурд — сатри
        # кэшшудаи мо кӯҳна шуд ва даъвои кафолатӣ ҳолати ТОЗАро мехонад.
        self.links[index].refresh_from_db()

    # --- кафолат -------------------------------------------------------------
    def _seed_warranty(self) -> None:
        """Давраи кафолати ФАЪОЛ + як даъвои ``under_review`` (муштарии 3).

        *** ЧАРО ДАВРА ИН ҶО ДИГАР СОХТА НАМЕШАВАД ***

        То ``03e1fee`` ``WarrantyPeriod`` ду роҳи сохтан дошт: endpoint-и
        кормандӣ ва маҳз ҳамин сид. Он commit роҳи СЕЮМ ва ҲОЗИР асосиро
        илова кард — ``services_warranty.start_period_for_handover``, ки аз
        ``transition_handover(... COMPLETED)`` даъват мешавад ва бо сиёсати
        ``auto_start_warranty`` (пешфарз ``True``) кор мекунад. ``_seed_handovers``
        супоридани ҳамин алоқаро (``index = 2``) ба ``completed`` мебарад, яъне
        давра АЛЛАКАЙ сохта шудааст. Даъвати кӯҳнаи ``create_period`` сатри
        ДУЮМро болои он мегузошт.

        Ду давраи фаъол барои ЯК объект қасдан НОДУРУСТ аст ва инро худи
        ``start_period_for_handover`` эълон мекунад: ``active_period`` сатри
        бо ``ends_at``-и ДАРОЗТАРИНро мегирад, бинобар ин муштарӣ ду мӯҳлати
        гуногунро мебинад ва кадомаш «ваъда» будани он ба тасодуф вобаста
        мемонад. Худи он функсия ҳам маҳз бо ҳамин сабаб идемпотентӣ аст.

        Аз ин рӯ сид акнун давраи ВОҚЕИИ супориданро мегирад. Даъват танҳо
        ҳамчун ЗАХИРА мемонад — агар насбе ``auto_start_warranty``-ро хомӯш
        карда бошад, намоиш бе кафолат намемонад.
        """
        index = 2
        link = self.links[index]
        period = services_warranty.active_period(link, on=self.today)
        if period is None:
            services_warranty.create_period(
                company=self.company,
                starts_at=self.today,
                ends_at=self.today + dt.timedelta(days=730),
                warranty_type=WarrantyType.ENGINEERING,
                property=link,
                terms="Кафолати системаҳои муҳандисӣ — 24 моҳ аз рӯзи супоридан.",
                actor=self.actor,
            )
        self._bump("warranty_periods")
        row = services_warranty.create_request(
            company=self.company,
            customer=self.customers[index],
            property=link,
            category=WarrantyRequestCategory.PLUMBING,
            description="Дар ҳаммом аз пайванди қубур об мечакад.",
            location_note="Ҳаммом, зери ҷевон",
            preferred_contact="Тавассути портал",
            actor=self.customers[index].user,
        )
        services_warranty.transition_request(
            row=row,
            to_status=WarrantyRequestStatus.UNDER_REVIEW,
            expected_version=row.row_version,
            actor=self.approver_actor,
        )
        self._bump("warranty_requests")

    # --- дархостҳо -----------------------------------------------------------
    def _seed_requests(self) -> None:
        """Се дархост: ``open``, ``waiting_customer`` ва ``resolved``.

        ``enforce_rate_limit=False`` — сид аз номи КОРМАНД кор мекунад ва
        ҳадди худсарпоии муштарӣ ба он дахл надорад (ҳамон истиснои
        ``views_staff_request``).
        """
        open_request = services_request.create_request(
            company=self.company,
            customer=self.customers[0],
            subject="Кай калидҳоро супорида метавонед?",
            description="Салом! Хостам донам, санаи тахминии супоридани калид кай аст?",
            request_type=CustomerRequestType.HANDOVER_QUESTION,
            property=self.links[0],
            actor=self.customers[0].user,
            enforce_rate_limit=False,
        )
        self._bump("requests")
        services_request.add_message(
            request_row=open_request,
            author_kind=RequestAuthorKind.STAFF,
            body="Салом! Объект ба супоридан омода аст, санаи вохӯриро дар ҳафтаи оянда таъин мекунем.",
            author=self.actor,
            actor=self.actor,
        )
        self._bump("request_messages")
        # ``add_message`` версияи сатрро зиёд кард — нусхаи ҷории мо кӯҳна аст
        # ва ``expected_version``-и он ``stale_version`` мегирифт.
        open_request.refresh_from_db()
        services_request.assign_request(
            request_row=open_request,
            assignee=self.approver_actor,
            expected_version=open_request.row_version,
            actor=self.actor,
        )

        waiting = services_request.create_request(
            company=self.company,
            customer=self.customers[1],
            subject="Пардохти моҳи гузашта дар кабинет дида намешавад",
            description="Пул гузаронидам, вале дар кабинет дида намешавад.",
            request_type=CustomerRequestType.PAYMENT_QUESTION,
            property=self.links[1],
            actor=self.customers[1].user,
            enforce_rate_limit=False,
        )
        self._bump("requests")
        services_request.add_message(
            request_row=waiting,
            author_kind=RequestAuthorKind.STAFF,
            body="Лутфан нусхаи квитансияи бонкиро бор кунед — бе он пардохтро тасдиқ карда наметавонем.",
            author=self.actor,
            actor=self.actor,
        )
        self._bump("request_messages")
        waiting.refresh_from_db()
        services_request.transition_request(
            request_row=waiting,
            to_status=CustomerRequestStatus.WAITING_CUSTOMER,
            expected_version=waiting.row_version,
            actor=self.actor,
        )

        # Дархости ҲАЛШУДА — муштарии 3 (объекташ аллакай супорида шудааст).
        # ``resolved`` ҳолати ХОТИМА НЕСТ: сабаб ҳатмист (``REASON_REQUIRED``)
        # ва худи гузариш ба муштарӣ огоҳиномаи ``request.resolved`` мефиристад
        # — маҳз ҳамин занҷир дар QA санҷида мешавад.
        resolved = services_request.create_request(
            company=self.company,
            customer=self.customers[2],
            subject="Нусхаи санади қабулро гирифта метавонам?",
            description="Санади қабулро барои бақайдгирӣ дар шакли электронӣ лозим дорам.",
            request_type=CustomerRequestType.DOCUMENT_REQUEST,
            property=self.links[2],
            actor=self.customers[2].user,
            enforce_rate_limit=False,
        )
        self._bump("requests")
        services_request.add_message(
            request_row=resolved,
            author_kind=RequestAuthorKind.STAFF,
            body="Санади қабул ба бахши «Ҳуҷҷатҳо»-и кабинети шумо илова карда шуд.",
            author=self.actor,
            actor=self.actor,
        )
        self._bump("request_messages")
        resolved.refresh_from_db()
        services_request.transition_request(
            request_row=resolved,
            to_status=CustomerRequestStatus.RESOLVED,
            expected_version=resolved.row_version,
            actor=self.approver_actor,
            reason="Ҳуҷҷат ба кабинети муштарӣ дастрас карда шуд.",
        )
        self._bump("resolved_requests")

    # --- даъвати қабулнашуда -------------------------------------------------
    def _seed_pending_invitation(self) -> None:
        """Муштарии 4: профил ҳаст, ҳисоби портал ҳанӯз НЕ.

        Токени ХОМ ба ``self.invite_token`` мемонад ва ТАНҲО дар ҷамъбасти
        ``stdout`` чоп мешавад — дар база ҳамон ``sha256`` мемонад.
        """
        customer = self._create_profile(3, PENDING_INVITE_EMAIL)
        _invitation, raw_token = services_customer.invite_customer(
            customer=customer, actor=self.actor
        )
        self._bump("invitations")
        self._bump("pending_invitations")
        self.invite_token = raw_token

    # --- ҷамъбаст ------------------------------------------------------------
    def _report(self) -> None:
        labels: tuple[tuple[str, str], ...] = (
            ("buildings", "Биноҳо"),
            ("floors", "Ошёнаҳо"),
            ("units", "Квартираҳо"),
            ("contacts", "Контактҳои CRM"),
            ("customers", "Муштариён"),
            ("invitations", "Даъватномаҳо"),
            ("pending_invitations", "Даъватҳои қабулнашуда"),
            ("properties", "Алоқаҳои объект"),
            ("contracts", "Шартномаҳо"),
            ("contract_approvals", "Тасдиқҳои шартнома"),
            ("documents", "Ҳуҷҷатҳои муштарӣ"),
            ("files", "Файлҳо"),
            ("plans", "Нақшаҳои қистҳо"),
            ("plan_items", "Сатрҳои ҷадвал"),
            ("payments", "Пардохтҳо"),
            ("rejected_payments", "Пардохтҳои радшуда"),
            ("receipts", "Расидҳо"),
            ("payment_proofs", "Далелҳои пардохт"),
            ("wbs_nodes", "Гиреҳҳои WBS"),
            ("progress_updates", "Эълонҳои пешрафт"),
            ("progress_snapshots", "Суратҳои пешрафт"),
            ("publications", "Нашрҳои пешрафт"),
            ("publication_translations", "Тарҷумаҳои нашр"),
            ("publication_media", "Аксҳои оммавии нашр"),
            ("checklist_templates", "Шаблонҳои рӯйхати санҷиш"),
            ("checklist_template_items", "Сатрҳои шаблон"),
            ("handovers", "Равандҳои супоридан"),
            ("handover_appointments", "Вохӯриҳои супоридан"),
            ("checklists", "Рӯйхатҳои санҷиш"),
            ("checklist_items", "Сатрҳои санҷидашуда"),
            ("handover_documents", "Ҳуҷҷатҳои санади супоридан"),
            ("handover_acceptances", "Санадҳои қабул"),
            ("handover_blockers", "Blocker-ҳои супоридан (муштарии 2)"),
            ("warranty_periods", "Давраҳои кафолат"),
            ("warranty_requests", "Даъвоҳои кафолатӣ"),
            ("requests", "Дархостҳои муштарӣ"),
            ("request_messages", "Паёмҳои дархост"),
            ("resolved_requests", "Дархостҳои ҳалшуда"),
        )
        self.stdout.write(self.style.SUCCESS("Маълумоти намоишии портал сохта шуд:"))
        for key, label in labels:
            value = self.counts.get(key, 0)
            if value:
                self.stdout.write(f"  {label}: {value}")
        # Ин се калид ҳолатро мешуморанд, на сатри НАВ: пардохти радшуда ва
        # дархости ҳалшуда аллакай дар ``payments``/``requests`` ҳисоб
        # шудаанд, blocker бошад умуман объект нест.
        derived = {"handover_blockers", "resolved_requests", "rejected_payments"}
        total = sum(value for key, value in self.counts.items() if key not in derived)
        self.stdout.write(self.style.SUCCESS(f"Ҳамагӣ объектҳои нав: {total}"))

        self.stdout.write("")
        self.stdout.write(
            self.style.SUCCESS("Ҳисобҳои намоишии портал (танҳо барои QA-и маҳаллӣ):")
        )
        scenarios = (
            "сенарияи солим (шартнома, қистҳо, handover=ready)",
            "сенарияи мушкил (қисти гузашта, пардохти радшуда, handover=баста)",
            "сенарияи баъд аз супоридан (handed_over, кафолат)",
        )
        for email, scenario in zip(CUSTOMER_EMAILS, scenarios, strict=True):
            self.stdout.write(f"  {email} / {self.customer_password} — {scenario}")
        self.stdout.write(
            f"  {PENDING_INVITE_EMAIL} — даъвати ҚАБУЛНАШУДА; парол ҳангоми фаъолсозӣ гузошта мешавад"
        )
        self.stdout.write(f"  Токени даъват: {self.invite_token}")
        self.stdout.write(
            "  POST /api/v1/portal/auth/activate/ бо {token, password} — ҷараёни фаъолсозӣ"
        )

    def _report_notifications(self) -> None:
        """Шумораи огоҳиномаҳо — ПАС аз commit (ниг. блоки «ОГОҲИНОМАҲО»).

        Callback охирин сабт мешавад, бинобар ин ҳамаи ``on_commit``-и
        сервисҳо аллакай кор кардаанд. Дар тести ``django_db``-и ғайри-
        транзаксионӣ ин сатр умуман чоп намешавад — ва ин дуруст аст.
        """
        from apps.notifications.models import Notification

        total = Notification.objects.for_company(self.company).count()
        self.stdout.write(f"  Огоҳиномаҳои муштарӣ (пас аз commit): {total}")
