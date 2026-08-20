"""Супоридани объект, қабул ва санади он (Phase 9.8, §63).

*** ЧАРО МУҲАРРИКИ НУҚС ТАКРОР НАМЕШАВАД ***

Phase 5 аллакай ``construction.ConstructionDefect``-и пурра дорад: матритсаи
гузариш, таъинот, далел, тасдиқ ва таърих. Сохтани «нуқси handover»-и мустақил
маънои ДУ муҳаррики нуқсро дошт — прораб дар як рӯйхат кор мекард, кабинети
муштарӣ дар дигаре, ва саволи «чанд нуқси кушода дорем» ду ҷавоби гуногун
мегирифт.

Бинобар ин ``HandoverDefect`` муҳаррик НЕСТ, балки ПРОЕКСИЯи бехатари он
барои муштарӣ аст: нуқси воқеӣ тавассути
``apps.construction.services_defect.create_defect(...)`` сохта мешавад ва
``construction_defect`` ба он FK мегирад. Дар ин ҷадвал танҳо он чиз мемонад,
ки муштарӣ дидан МЕТАВОНАД: сарлавҳа, тавсиф, кӣ хабар дод ва ҳолати
кэшшуда. Масъул, ёддошти дохилӣ, шарҳи ``is_internal`` ва таърихи дохилӣ
ҲАРГИЗ ба ин ҷадвал намеоянд (§75).

*** ЧАРО ``status_cache`` ВА НА JOIN ***

Кабинети муштарӣ рӯйхати нуқсҳоро бо ҳолаташон нишон медиҳад. JOIN ба
``construction_defect`` дар ҳар дархост маънои он дошт, ки як хатои
scope-и tenant дар Phase 5 фавран ба портал мерасад. Кэш нусхаи ЯКТАРАФА
аст: онро танҳо ``services_handover.sync_defect_status`` менависад ва ҳеҷ
serializer ба он дастрасии навиштан надорад.

*** ЧАРО E-SIGNATURE НЕСТ ***

Имзои рақамии ҲУҚУҚӢ (сертификат, timestamp authority, санҷиши бутунӣ) як
маҳсулоти ҷудогона аст ва «қуттии check + ном» онро ТАҚЛИД мекунад — яъне
ҳуҷҷате месозад, ки дар суд арзиш надорад, вале дар UI чунин менамояд.
Бинобар ин ``HandoverAcceptance`` ду чизи ОШКОР дорад: тасдиқи содда (кӣ ва
кай тугмаро пахш кард) ва ``signed_document`` — санади КОҒАЗИИ имзошуда, ки
скан карда бор мешавад. Ҳарду далели воқеӣ; ҳеҷ иддаои ҳуқуқии сохта нест.

*** ЯК РАВАНДИ ФАЪОЛ БА ЯК ОБЪЕКТ ***

Партиал unique дар сатҳи БАЗА: ду дархости ҳамзамони «супоридан оғоз кун» дар
сатҳи Python ҳарду «холӣ» мебинанд (ҳамон дарси ``CustomerProperty``).
``completed`` ва ``cancelled`` фаъол ҳисоб намешаванд — таърих мемонад.
"""

from __future__ import annotations

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models

from apps.common.domain import InventoryModel

from .models_contract import DocumentVisibility
from .models_customer import CustomerProfile
from .models_property import CustomerProperty

# ``models_warranty`` ба ``models_handover`` вобастагӣ НАДОРАД (танҳо ба
# ``models_customer``/``models_property``), бинобар ин ин самт даврӣ намешавад.
from .models_warranty import WarrantyType

#: Псевдоними декоратори стандартии ``property`` — ҳамон сабаби
#: ``models_contract.python_property``: майдони модел ``property`` ном дорад ва
#: дар БАДАНИ синф built-in-ро мепӯшонад.
python_property = property

__all__ = [
    "ACTIVE_HANDOVER_STATUSES",
    "CUSTOMER_VISIBLE_HANDOVER_DOCUMENTS",
    "OPEN_HANDOVER_DEFECT_STATUSES",
    "TERMINAL_HANDOVER_STATUSES",
    "HandoverAcceptance",
    "HandoverAppointment",
    "HandoverAppointmentStatus",
    "HandoverChecklist",
    "HandoverChecklistItem",
    "HandoverChecklistItemResult",
    "HandoverChecklistTemplate",
    "HandoverChecklistTemplateItem",
    "HandoverDefect",
    "HandoverDefectReporter",
    "HandoverDocument",
    "HandoverDocumentType",
    "HandoverPaymentPolicy",
    "HandoverStatus",
    "PortalHandoverPolicy",
    "PropertyHandover",
]


class HandoverPaymentPolicy(models.TextChoices):
    """Сиёсати пардохт пеш аз супоридан (§63).

    ``none`` — қарз ба супоридан халал НАМЕРАСОНАД (ширкат калидро медиҳад ва
    қарзро алоҳида ситонад); ``no_overdue`` — танҳо қисти ГУЗАШТА мамониат
    мекунад; ``fully_paid`` — ҳар қарзи кушода мамониат мекунад.
    """

    NONE = "none", "No payment gate"
    NO_OVERDUE = "no_overdue", "No overdue installments"
    FULLY_PAID = "fully_paid", "Fully paid"


class HandoverStatus(models.TextChoices):
    """Ҳолати раванди супоридан — луғати БАСТА.

    ``issues_found`` ва ``awaiting_resolution`` ҶУДОанд: якум лаҳзаи «нуқс
    ёфтем» аст (санҷиш ҳанӯз давом дорад), дуюм «санҷиш тамом шуд, интизори
    бартарафкунӣ ҳастем». Ҳисоботи «чанд рӯз интизор мондем» маҳз ҳамин
    фарқро талаб мекунад.
    """

    NOT_READY = "not_ready", "Not ready"
    PREPARING = "preparing", "Preparing"
    READY = "ready", "Ready"
    SCHEDULED = "scheduled", "Scheduled"
    INSPECTION_IN_PROGRESS = "inspection_in_progress", "Inspection in progress"
    ISSUES_FOUND = "issues_found", "Issues found"
    AWAITING_RESOLUTION = "awaiting_resolution", "Awaiting resolution"
    READY_FOR_ACCEPTANCE = "ready_for_acceptance", "Ready for acceptance"
    ACCEPTED = "accepted", "Accepted"
    COMPLETED = "completed", "Completed"
    CANCELLED = "cancelled", "Cancelled"


#: Ҳолатҳои ХОТИМА — раванд дигар фаъол нест ва партиал unique онҳоро
#: намебандад.
TERMINAL_HANDOVER_STATUSES: frozenset[str] = frozenset(
    {HandoverStatus.COMPLETED, HandoverStatus.CANCELLED}
)

#: Ҳолатҳои ФАЪОЛ — ҳамаи боқимонда.
ACTIVE_HANDOVER_STATUSES: frozenset[str] = frozenset(
    set(HandoverStatus.values) - TERMINAL_HANDOVER_STATUSES
)


class HandoverAppointmentStatus(models.TextChoices):
    """Ҳолати вохӯрии супоридан."""

    PROPOSED = "proposed", "Proposed"
    CONFIRMED = "confirmed", "Confirmed"
    RESCHEDULED = "rescheduled", "Rescheduled"
    COMPLETED = "completed", "Completed"
    CANCELLED = "cancelled", "Cancelled"


class HandoverChecklistItemResult(models.TextChoices):
    """Натиҷаи як сатри рӯйхати санҷиш."""

    PENDING = "pending", "Pending"
    OK = "ok", "OK"
    ISSUE = "issue", "Issue"
    NOT_APPLICABLE = "not_applicable", "Not applicable"


class HandoverDocumentType(models.TextChoices):
    """Навъи ҳуҷҷати санади супоридан."""

    HANDOVER_ACT = "handover_act", "Handover act"
    KEYS_RECEIPT = "keys_receipt", "Keys receipt"
    TECHNICAL_PASSPORT = "technical_passport", "Technical passport"
    METER_READINGS = "meter_readings", "Meter readings"
    WARRANTY = "warranty", "Warranty"
    OTHER = "other", "Other"


class HandoverDefectReporter(models.TextChoices):
    """Кӣ нуқсро хабар дод."""

    CUSTOMER = "customer", "Customer"
    STAFF = "staff", "Staff"


#: Ҳолатҳои ``ConstructionDefect``, ки нуқсро КУШОДА мешуморанд.
#:
#: Рӯйхат ин ҷо ҳамчун сатрҳои оддӣ навишта мешавад ва НЕ ба
#: ``construction.DefectStatus`` import мекунад: ``apps.portal.models_*`` бояд
#: аз доменҳои дигар вобастагии сахти import надошта бошад (ҳамон қарори
#: ``crm_activity_id``-и ``models_request``). Мутобиқатро тести
#: ``test_portal_handover`` месанҷад.
OPEN_HANDOVER_DEFECT_STATUSES: frozenset[str] = frozenset(
    {
        "open",
        "assigned",
        "in_progress",
        "ready_for_review",
        "reopened",
    }
)

#: Ҳуҷҷатҳое, ки муштарӣ мебинад. ``customer_required`` дар ин домен маъно
#: надорад (санади супоридан аз муштарӣ ҳуҷҷат талаб намекунад), вале
#: ``DocumentVisibility`` ҚАСДАН аз ``models_contract`` дубора истифода
#: мешавад: enum-и дуюми ҳамном ба spectacular бархӯрд медод ва мо як
#: компоненти оммавиро ба ду тақсим мекардем.
CUSTOMER_VISIBLE_HANDOVER_DOCUMENTS: frozenset[str] = frozenset(
    {DocumentVisibility.CUSTOMER_VISIBLE, DocumentVisibility.CUSTOMER_REQUIRED}
)


class PortalHandoverPolicy(InventoryModel):
    """Сиёсати супоридани як ШИРКАТ — singleton дар доираи tenant.

    *** ЧАРО МОДЕЛ, НА ТАНҲО SETTINGS ***

    ``settings.PORTAL_HANDOVER_*`` ПЕШФАРЗи насб аст ва барои ҳамаи tenant-ҳо
    як хел. Вале «кай калидро додан мумкин аст» қарори ТИҶОРАТии ҳар ширкат
    аст: як ширкат то сентҳои охирин интизор мешавад, дигаре бо қарзи хурд ҳам
    месупорад. Танзимоти сатҳи процесс инро ифода карда наметавонад.

    Сатр ИХТИЁРӢ аст: агар набошад, пешфарзи ``settings`` кор мекунад
    (``services_handover.resolve_policy``). Ин муҳим аст, зеро ҳеҷ migration-и
    маълумот барои даҳҳо tenant лозим намешавад.

    *** ENDPOINT ***

    ``GET`` ва ``PATCH /api/v1/customers/handover-policy/``
    (``views_staff_handover.PortalHandoverPolicyViewSet``). То ин мавҷ модел
    ҳеҷ endpoint НАДОШТ ва «қарори ТИҶОРАТии ҳар ширкат»-и ҳамин docstring
    амалан танҳо аз Django admin ё seed иваз мешуд. ``GET`` сатрро дар
    аввалин муроҷиат аз сиёсати АЛЛАКАЙ АМАЛКУНАНДА месозад
    (``services_handover.materialize_policy``), то ``PATCH`` ``id`` ва
    ``row_version``-и қулфи оптимистӣ дошта бошад.

    *** ҲАДДИ 0 = ДАРВОЗАИ СОХТМОН ХОМӮШ ***

    ``progress_threshold_percent=0`` маънои «аз сохтмон ҳеҷ фоиз талаб
    намекунам»-ро дорад ва дарвозаи сеюми ``evaluate_handover_readiness``-ро
    ПУРРА хомӯш мекунад — аз ҷумла ҳолати «нашри пешрафт умуман нест». Бе ин
    ширкате, ки модули WBS-ро истифода намебарад, ҳеҷ гоҳ ҳеҷ объект супорида
    наметавонист.
    """

    PaymentPolicy = HandoverPaymentPolicy

    payment_policy = models.CharField(
        max_length=16,
        choices=HandoverPaymentPolicy.choices,
        default=HandoverPaymentPolicy.NO_OVERDUE,
    )
    #: Ҳадди фоизи нашршудаи сохтмон (0..100).
    progress_threshold_percent = models.PositiveSmallIntegerField(default=100)
    #: Оё ҳуҷҷатҳои ҳатмии шартнома (``customer_required``) пур шуда бошанд.
    require_contract_documents = models.BooleanField(default=True)
    #: Оё нуқси кушода супоридани объектро мебандад.
    block_on_open_defects = models.BooleanField(default=True)

    # --- кафолат пас аз супоридан ---------------------------------------------
    #: Оё анҷоми супоридан давраи кафолатро ХУДКОР оғоз кунад.
    #:
    #: 【ЧАРО ПЕШФАРЗ ``True``】То ин ҷо ``WarrantyPeriod`` ТАНҲО дастӣ (аз
    #: endpoint-и кормандӣ, ки UI надошт) ё аз seed сохта мешуд. Дар натиҷа
    #: ``POST /portal/warranty/`` ҳамеша ``WarrantyExpired`` медод ва тамоми
    #: модули кафолат дар истеҳсол МУРДА буд. Пешфарзи ``False`` ҳамон ҳолатро
    #: нигоҳ медошт ва «ислоҳ»-ро ба хомӯшии дигар табдил медод.
    auto_start_warranty = models.BooleanField(default=True)
    #: Давомнокии кафолат ба МОҲ — рақами ЭЪЛОНШУДАИ ширкат.
    #:
    #: 【ЧАРО ИН МУҲАРРИКИ ТАФСИРИ ҲУҚУҚӢ НЕСТ】``models_warranty`` ошкоро
    #: мегӯяд, ки система қоидаи кафолатро ТАФСИР НАМЕКУНАД. Ин майдон низ
    #: тафсир намекунад: он рақами худи ШИРКАТ аст (ҳамон тавре, ки
    #: ``payment_policy`` қарори тиҷоратии ӯст), ва система онро танҳо ба сана
    #: табдил медиҳад. Ҳар давраи худкорсохта баъдан бо ҳамон
    #: ``/customers/warranty-periods/{id}/`` ислоҳ карда мешавад.
    warranty_months = models.PositiveSmallIntegerField(default=24)
    #: Навъи фарогирии давраи худкор (луғати ``WarrantyType``).
    warranty_type = models.CharField(max_length=16, default=WarrantyType.OTHER)
    #: Матни шартҳо — АЙНАН он чи дар шартномаи ин ширкат навишта шудааст.
    warranty_terms = models.TextField(blank=True, default="")

    class Meta:
        db_table = "portal_handover_policy"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_portal_handover_policy_company",
            ),
            models.CheckConstraint(
                condition=models.Q(progress_threshold_percent__lte=100),
                name="ck_portal_handover_policy_threshold",
            ),
            # Кафолати сифр-моҳа маънои надорад: он ё хомӯш аст
            # (``auto_start_warranty=False``), ё мӯҳлати ҳақиқӣ дорад.
            models.CheckConstraint(
                condition=models.Q(warranty_months__gte=1),
                name="ck_portal_handover_policy_warranty_months",
            ),
        ]

    def __str__(self) -> str:
        return f"handover-policy:{self.company_id}:{self.payment_policy}"


class PropertyHandover(InventoryModel):
    """Раванди супоридани як объект ба як муштарӣ."""

    Status = HandoverStatus

    customer = models.ForeignKey(
        CustomerProfile, on_delete=models.CASCADE, related_name="handovers"
    )
    #: ``PROTECT``: объекте, ки санади супоридан дорад, ҳеҷ гоҳ хомӯшона нест
    #: намешавад — санад бе объект маънои ҳуқуқии худро гум мекунад.
    property = models.ForeignKey(
        CustomerProperty, on_delete=models.PROTECT, related_name="handovers"
    )
    handover_number = models.CharField(max_length=32)
    status = models.CharField(
        max_length=24,
        choices=HandoverStatus.choices,
        default=HandoverStatus.NOT_READY,
        db_index=True,
    )
    readiness_checked_at = models.DateTimeField(null=True, blank=True)
    #: Сабабҳои охирини «тайёр нест» — рӯйхати ``{"code", "message"}``.
    #:
    #: 【ЧАРО SNAPSHOT】Ҳисоби зинда ба ҳар кушодани саҳифа даҳҳо пурсиш медод
    #: ва ҷавоби «чаро он вақт рад шуд» умуман намемонд. Ин майдон ТАНҲО дар
    #: ``evaluate_handover_readiness`` навишта мешавад.
    blockers_snapshot = models.JSONField(default=list, blank=True)
    accepted_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    cancel_reason = models.CharField(max_length=255, blank=True, default="")
    #: Ёддошти КОРМАНД. Ба портал ҲАРГИЗ намеравад (§75) — serializer-и портал
    #: онро умуман надорад.
    note = models.TextField(blank=True, default="")

    class Meta:
        db_table = "portal_property_handover"
        ordering = ["-created_at"]
        constraints = [
            # Рақам ҳеҷ гоҳ такроран бахшида намешавад — шарти ``deleted``
            # НАДОРАД (ҳамон мантиқи ``uq_customer_request_number``).
            models.UniqueConstraint(
                fields=["company", "handover_number"],
                name="uq_property_handover_number",
            ),
            # Як раванди ФАЪОЛ ба як объект — ниг. docstring-и модул.
            models.UniqueConstraint(
                fields=["property"],
                condition=models.Q(deleted_at__isnull=True)
                & ~models.Q(status__in=[HandoverStatus.COMPLETED, HandoverStatus.CANCELLED]),
                name="uq_property_handover_active",
            ),
            # «Қабул шуд, вале кай қабул шуд номаълум» санадро бемаъно
            # мекунад — ҳамон дарси ``ck_customer_request_resolved_needs_at``.
            models.CheckConstraint(
                condition=~models.Q(status=HandoverStatus.ACCEPTED)
                | models.Q(accepted_at__isnull=False),
                name="ck_property_handover_accepted_needs_at",
            ),
            models.CheckConstraint(
                condition=~models.Q(status=HandoverStatus.CANCELLED) | ~models.Q(cancel_reason=""),
                name="ck_property_handover_cancel_reason",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status", "-created_at"]),
            models.Index(fields=["customer", "status"]),
            models.Index(fields=["company", "property"]),
        ]

    @python_property
    def is_active(self) -> bool:
        return self.status in ACTIVE_HANDOVER_STATUSES and not self.is_deleted

    @python_property
    def is_accepted(self) -> bool:
        return self.status in {HandoverStatus.ACCEPTED, HandoverStatus.COMPLETED}

    def __str__(self) -> str:
        # БЕ PII — танҳо рақами санад.
        return self.handover_number


class HandoverAppointment(InventoryModel):
    """Вохӯрии супоридан — сана, ҷой ва корманди масъул.

    Сатр ҳангоми ``reschedule`` ИВАЗ намешавад: сатри кӯҳна ба
    ``rescheduled`` мегузарад ва сатри НАВ сохта мешавад. Бе ин таърих
    «чанд бор кӯчонида шуд» гум мешуд ва маҳз ҳамин рақам сифати кори
    шӯъбаро нишон медиҳад.
    """

    Status = HandoverAppointmentStatus

    handover = models.ForeignKey(
        PropertyHandover, on_delete=models.CASCADE, related_name="appointments"
    )
    #: ҲАТМАН timezone-aware — ``DateTimeField`` бо ``USE_TZ=True``.
    scheduled_at = models.DateTimeField(db_index=True)
    location = models.CharField(max_length=255, blank=True, default="")
    staff = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    status = models.CharField(
        max_length=16,
        choices=HandoverAppointmentStatus.choices,
        default=HandoverAppointmentStatus.PROPOSED,
    )
    note = models.CharField(max_length=500, blank=True, default="")

    class Meta:
        db_table = "portal_handover_appointment"
        ordering = ["-scheduled_at"]
        indexes = [
            models.Index(fields=["company", "handover"]),
            models.Index(fields=["company", "status", "scheduled_at"]),
        ]

    def __str__(self) -> str:
        return f"handover-appointment:{self.handover_id}:{self.status}"


class HandoverChecklistTemplate(InventoryModel):
    """Шаблони рӯйхати санҷиши ШИРКАТ.

    Шаблон аз рӯйхати воқеӣ ҶУДОст: тағйири шаблон набояд санади дирӯз
    имзошударо тағйир диҳад. ``HandoverChecklist`` нусхаи ЯХКАРДАШУДАи
    шаблон дар лаҳзаи оғози санҷиш аст.
    """

    name = models.CharField(max_length=255)
    code = models.CharField(max_length=64)
    description = models.TextField(blank=True, default="")
    #: Доираи амал: ``NULL`` = тамоми ШИРКАТ, вагарна ТАНҲО ҳамин лоиҳа.
    #:
    #: 【ЧАРО МАЙДОНИ НАВ, НА ҶАДВАЛИ АЛОҚА】Як шаблон ба як лоиҳа тааллуқ
    #: дорад ё ба тамоми ширкат — муносибати M2M ҳеҷ ҳолати воқеиро ифода
    #: намекунад ва «кадом шаблони пешфарз»-ро дубора номуайян мекард.
    #: ``PROTECT`` ҳамон қарори ``WarrantyPeriod.project``: лоиҳае, ки
    #: шаблони худро дорад, хомӯшона нест намешавад.
    project = models.ForeignKey(
        "projects.Project",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="handover_checklist_templates",
    )
    is_default = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "portal_handover_checklist_template"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_handover_template_code",
            ),
            # Як шаблони ПЕШФАРЗи УМУМИИШИРКАТӢ: ду пешфарз маънои «кадомашро
            # гирем»-и тасодуфиро дошт.
            #
            # 【ЧАРО ДУ CONSTRAINT, НА ЯК】Дар PostgreSQL ``NULL != NULL``,
            # бинобар ин ``UniqueConstraint(["company", "project"])`` ба
            # шаблонҳои умумиишкатӣ (``project IS NULL``) УМУМАН татбиқ
            # намешавад ва ду пешфарзи ширкат иҷозат дода мешуд — маҳз ҳамон
            # номуайяние, ки constraint-и аслӣ мебаст. Аз ин рӯ доира ошкоро
            # ба ду шарти ҶУДО тақсим мешавад.
            models.UniqueConstraint(
                fields=["company"],
                condition=models.Q(deleted_at__isnull=True, is_default=True, project__isnull=True),
                name="uq_handover_template_default",
            ),
            models.UniqueConstraint(
                fields=["company", "project"],
                condition=models.Q(deleted_at__isnull=True, is_default=True, project__isnull=False),
                name="uq_handover_template_default_project",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "is_active"]),
            models.Index(fields=["company", "project", "is_active"]),
        ]

    def __str__(self) -> str:
        return f"handover-template:{self.code}"


class HandoverChecklistTemplateItem(InventoryModel):
    """Як сатри шаблон."""

    template = models.ForeignKey(
        HandoverChecklistTemplate, on_delete=models.CASCADE, related_name="items"
    )
    key = models.CharField(max_length=64)
    title = models.CharField(max_length=255)
    sort_order = models.PositiveSmallIntegerField(default=0)
    #: Сатри ҳисобкунак (об, барқ, газ) — ``reading_value``-и ҳатмӣ мехоҳад.
    requires_reading = models.BooleanField(default=False)
    is_required = models.BooleanField(default=True)

    class Meta:
        db_table = "portal_handover_checklist_template_item"
        ordering = ["template", "sort_order", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["template", "key"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_handover_template_item_key",
            ),
        ]
        indexes = [models.Index(fields=["company", "template"])]

    def __str__(self) -> str:
        return f"handover-template-item:{self.template_id}:{self.key}"


class HandoverChecklist(InventoryModel):
    """Рӯйхати санҷиши ЯК раванди супоридан (нусхаи яхкардашудаи шаблон)."""

    handover = models.OneToOneField(
        PropertyHandover, on_delete=models.CASCADE, related_name="checklist"
    )
    template = models.ForeignKey(
        HandoverChecklistTemplate,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="checklists",
    )
    #: Номи шаблон дар лаҳзаи нусхабардорӣ — шаблон баъдтар иваз шуда
    #: метавонад ва санад бояд номи ҲАМОН вақтро нигоҳ дорад.
    template_name = models.CharField(max_length=255, blank=True, default="")
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "portal_handover_checklist"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["company", "handover"])]

    def __str__(self) -> str:
        return f"handover-checklist:{self.handover_id}"


class HandoverChecklistItem(InventoryModel):
    """Як сатри санҷиши воқеӣ."""

    Result = HandoverChecklistItemResult

    checklist = models.ForeignKey(HandoverChecklist, on_delete=models.CASCADE, related_name="items")
    key = models.CharField(max_length=64, blank=True, default="")
    title = models.CharField(max_length=255)
    sort_order = models.PositiveSmallIntegerField(default=0)
    result = models.CharField(
        max_length=16,
        choices=HandoverChecklistItemResult.choices,
        default=HandoverChecklistItemResult.PENDING,
    )
    requires_reading = models.BooleanField(default=False)
    #: Нишондоди ҳисобкунак ҳамчун МАТН, на адад.
    #:
    #: 【ЧАРО】Ҳисобкунакҳо форматҳои гуногун доранд (``01234.5``, «рақами
    #: ҳисобкунак + нишондод») ва ҳар як табдили худсарона ба ``Decimal``
    #: сифрҳои пешвандро мебуррид — санади супоридан бошад бояд АЙНАН он чиро
    #: нишон диҳад, ки дар ҷои воқеӣ навишта шуд.
    reading_value = models.CharField(max_length=64, blank=True, default="")
    note = models.CharField(max_length=500, blank=True, default="")
    checked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    checked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "portal_handover_checklist_item"
        ordering = ["checklist", "sort_order", "created_at"]
        constraints = [
            # Сатри ҳисобкунаки «ok» бе нишондод санади нопурра медиҳад.
            models.CheckConstraint(
                condition=~(
                    models.Q(requires_reading=True)
                    & models.Q(result=HandoverChecklistItemResult.OK)
                )
                | ~models.Q(reading_value=""),
                name="ck_handover_item_reading_required",
            ),
        ]
        indexes = [models.Index(fields=["company", "checklist", "result"])]

    def __str__(self) -> str:
        return f"handover-checklist-item:{self.checklist_id}:{self.result}"


class HandoverDefect(InventoryModel):
    """ПРОЕКСИЯи бехатари нуқс барои муштарӣ — ниг. docstring-и модул."""

    ReporterKind = HandoverDefectReporter

    handover = models.ForeignKey(PropertyHandover, on_delete=models.CASCADE, related_name="defects")
    checklist_item = models.ForeignKey(
        HandoverChecklistItem,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="defects",
    )
    #: Нуқси ВОҚЕӢ дар Phase 5. ``SET_NULL``: архиви сохтмон набояд сатри
    #: кабинети муштариро нест кунад.
    construction_defect = models.ForeignKey(
        "construction.ConstructionDefect",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="handover_defects",
    )
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    reported_by_kind = models.CharField(
        max_length=16,
        choices=HandoverDefectReporter.choices,
        default=HandoverDefectReporter.STAFF,
    )
    #: Кэши ЯКТАРАФА — ниг. docstring-и модул. Пешфарз ``open``, зеро нуқс
    #: ҳамеша кушода таваллуд мешавад (``services_defect.create_defect``).
    status_cache = models.CharField(max_length=24, default="open", db_index=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "portal_handover_defect"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["handover", "construction_defect"],
                condition=models.Q(deleted_at__isnull=True, construction_defect__isnull=False),
                name="uq_handover_defect_source",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "handover", "status_cache"]),
            models.Index(fields=["company", "status_cache"]),
        ]

    @python_property
    def is_open(self) -> bool:
        return self.status_cache in OPEN_HANDOVER_DEFECT_STATUSES and not self.is_deleted

    def __str__(self) -> str:
        # БЕ ``title``: матни муаллиф ба audit ва log намеравад.
        return f"handover-defect:{self.handover_id}:{self.status_cache}"


class HandoverDocument(InventoryModel):
    """Ҳуҷҷати санади супоридан.

    ``visibility`` пешфарз ``internal`` аст — ҳамон дарси
    ``CustomerContractDocument``: ҳуҷҷати нав то қарори ОШКОРИ корманд ба
    портал НАМЕРАВАД.
    """

    Type = HandoverDocumentType
    Visibility = DocumentVisibility

    handover = models.ForeignKey(
        PropertyHandover, on_delete=models.CASCADE, related_name="documents"
    )
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    document_type = models.CharField(
        max_length=24,
        choices=HandoverDocumentType.choices,
        default=HandoverDocumentType.OTHER,
    )
    visibility = models.CharField(
        max_length=20,
        choices=DocumentVisibility.choices,
        default=DocumentVisibility.INTERNAL,
        db_index=True,
    )
    title = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "portal_handover_document"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["handover", "file"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_handover_document_file",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "handover", "visibility"]),
            models.Index(fields=["company", "document_type"]),
        ]

    @python_property
    def is_customer_visible(self) -> bool:
        return self.visibility in CUSTOMER_VISIBLE_HANDOVER_DOCUMENTS

    def __str__(self) -> str:
        return f"handover-document:{self.handover_id}:{self.document_type}"


class HandoverAcceptance(InventoryModel):
    """Тасдиқи ДУТАРАФА — ниг. блоки «ЧАРО E-SIGNATURE НЕСТ».

    Сатр ЯГОНА аст ва ду тарафро дар бар мегирад: муштарӣ ва корманд.
    Ду сатри ҷудогона маънои он дошт, ки «кай ҳарду розӣ шуданд» ҳисоби
    иловагӣ талаб мекард ва ҳолати «нисфи қабул» дар база пайдо мешуд.
    """

    handover = models.OneToOneField(
        PropertyHandover, on_delete=models.CASCADE, related_name="acceptance"
    )
    accepted_by_customer = models.BooleanField(default=False)
    accepted_by_customer_at = models.DateTimeField(null=True, blank=True)
    accepted_by_customer_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    accepted_by_staff = models.BooleanField(default=False)
    accepted_by_staff_at = models.DateTimeField(null=True, blank=True)
    accepted_by_staff_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    #: Санади КОҒАЗИИ имзошуда (скан) — далели воқеӣ, на иддаои ҳуқуқӣ.
    signed_document = models.ForeignKey(
        "files.FileObject",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
    )
    note = models.CharField(max_length=500, blank=True, default="")

    class Meta:
        db_table = "portal_handover_acceptance"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(accepted_by_customer=False)
                | models.Q(accepted_by_customer_at__isnull=False),
                name="ck_handover_acceptance_customer_at",
            ),
            models.CheckConstraint(
                condition=models.Q(accepted_by_staff=False)
                | models.Q(accepted_by_staff_at__isnull=False),
                name="ck_handover_acceptance_staff_at",
            ),
        ]
        indexes = [models.Index(fields=["company", "handover"])]

    @python_property
    def is_complete(self) -> bool:
        return self.accepted_by_customer and self.accepted_by_staff

    def save(self, *args, **kwargs) -> None:
        """Тасдиқ ПАС гирифта намешавад.

        «Ман тугмаро тасодуфан пахш кардам» бо роҳи ОШКОР ҳал мешавад —
        бекор кардани ХУДИ раванд (``cancelled`` бо сабаб). Хомӯшона аз
        ``True`` ба ``False`` баргаштан маънои онро дошт, ки санади қабул
        таърихи боэътимод надорад.
        """
        if not self._state.adding:
            previous = type(self).all_objects.filter(pk=self.pk).first()
            if previous is not None:
                if previous.accepted_by_customer and not self.accepted_by_customer:
                    raise DjangoValidationError("Қабули муштарӣ пас гирифта намешавад.")
                if previous.accepted_by_staff and not self.accepted_by_staff:
                    raise DjangoValidationError("Қабули корманд пас гирифта намешавад.")
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"handover-acceptance:{self.handover_id}"
