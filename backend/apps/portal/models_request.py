"""Дархост, мукотиба ва таърихи он (Phase 9.7).

*** ЧАРО СИСТЕМАИ ДУЮМИ SUPPORT СОХТА НАМЕШАВАД ***

Дар CRM аллакай ``CRMActivity`` бо таърих, таъинот ва timeline вуҷуд дорад.
Вале он воситаи КОРМАНД аст: он ба ``CRMContact`` баста мешавад, ҳеҷ мафҳуми
«хонданашуда барои муштарӣ» надорад ва ҳар майдони нави он ба сарҳади портал
меафтад. Аз тарафи дигар, партофтани CRM маънои ду ҷои «муштарӣ бо мо чӣ гуна
муошират кард»-ро дошт.

Ҳалли қабулшуда — ЯК ҷадвали худӣ + пайванди МУЛОИМ: ҳангоми сохтани дархост
``crm.services_activities.create_activity`` даъват мешавад ва ``crm_activity_id``
нигоҳ дошта мешавад, бинобар ин дархост дар timeline-и CRM пайдо мешавад, вале
матни он ва ҳисоби хонданашуда дар ҳамин ҷо мемонанд. Пайванд БЕ ``ForeignKey``
аст (ҳамон қарори ``CRMActivity.reservation_id``): portal ба CRM вобастагии
сахти схема намегирад ва тозакунии таърихи CRM дархости муштариро нест
намекунад.

*** МАТНИ ПАЁМ — МАТНИ ОДДӢ ***

``body`` ҳеҷ HTML қабул намекунад. Тозакунӣ дар serializer аст (сарҳади
вуруд), вале сабаб дар ин ҷо навишта мешавад: ин матн ҳам ба кабинети
муштарӣ, ҳам ба мизи кории корманд меравад. Як тег дар он маънои XSS-и
байнисарҳадӣ дошт — муштарӣ ба корманд ва баръакс.

*** ШУМОРАИ ХОНДАНАШУДА ДАР САТР, НА ҲИСОБИ ЗИНДА ***

``unread_for_customer``/``unread_for_staff`` денормализатсия шудаанд. Ҳисоби
зинда (``COUNT`` бо ``read_by_*_at IS NULL``) барои ҲАР сатри рӯйхат як
пурсиши иловагӣ медод — рӯйхати 25 дархост 25 пурсиш. Ҳарду ҳисобкунак танҳо
дар қабати service тағйир меёбанд ва ҳеҷ serializer онҳоро навишта наметавонад.
"""

from __future__ import annotations

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models

from apps.common.domain import InventoryModel

from .models_customer import CustomerProfile
from .models_property import CustomerProperty

#: Псевдоними декоратори стандартии ``property`` — ҳамон сабаби
#: ``models_contract.python_property``: дар ``CustomerRequest`` майдони модел
#: ``property`` ном дорад ва дар БАДАНИ синф built-in-ро мепӯшонад.
python_property = property

__all__ = [
    "CLOSED_REQUEST_STATUSES",
    "OPEN_REQUEST_STATUSES",
    "CustomerRequest",
    "CustomerRequestAttachment",
    "CustomerRequestMessage",
    "CustomerRequestPriority",
    "CustomerRequestStatus",
    "CustomerRequestStatusHistory",
    "CustomerRequestType",
    "RequestAuthorKind",
]


class CustomerRequestType(models.TextChoices):
    """Мавзӯи дархост — таснифоти БАСТА.

    Матни озод ин ҷо намеояд: ҳисоботи «муштариён бештар аз чӣ мепурсанд»
    танҳо бо луғати баста маъно дорад ва ҳамин луғат маршрути таъиноти
    кормандро месозад.
    """

    GENERAL = "general", "General"
    DOCUMENT_REQUEST = "document_request", "Document request"
    PAYMENT_QUESTION = "payment_question", "Payment question"
    CONTRACT_QUESTION = "contract_question", "Contract question"
    PROPERTY_QUESTION = "property_question", "Property question"
    HANDOVER_QUESTION = "handover_question", "Handover question"
    DEFECT_WARRANTY = "defect_warranty", "Defect / warranty"
    APPOINTMENT = "appointment", "Appointment"
    OTHER = "other", "Other"


class CustomerRequestPriority(models.TextChoices):
    """Дараҷаи муҳиммӣ.

    Қиматҳо ва label-ҳо АЙНАН ба ``crm.CRMPriority`` баробаранд, то
    drf-spectacular ҳарду майдонро ба ЯК компоненти OpenAPI ҷамъ кунад ва
    enum-и дуюми hash-дор пайдо нашавад (ҳамон қарори ``PortalLanguage``).
    """

    LOW = "low", "Low"
    NORMAL = "normal", "Normal"
    HIGH = "high", "High"
    URGENT = "urgent", "Urgent"


class CustomerRequestStatus(models.TextChoices):
    """Ҳолати дархост.

    ``waiting_customer`` ҳолати ҶУДОГОНА аст, на ``in_progress``: маҳз он
    ҷавоб медиҳад «мо интизори кӣ ҳастем» ва SLA-и корманд ҳангоми интизори
    муштарӣ ҳисоб намешавад.
    """

    OPEN = "open", "Open"
    IN_PROGRESS = "in_progress", "In progress"
    WAITING_CUSTOMER = "waiting_customer", "Waiting for customer"
    RESOLVED = "resolved", "Resolved"
    CLOSED = "closed", "Closed"
    CANCELLED = "cancelled", "Cancelled"


class RequestAuthorKind(models.TextChoices):
    """Кӣ навишт. ``system`` сатри ХУДКОР аст (гузариши ҳолат ва ғ.)."""

    CUSTOMER = "customer", "Customer"
    STAFF = "staff", "Staff"
    SYSTEM = "system", "System"


#: Ҳолатҳое, ки дархост ҳанӯз КОР талаб мекунад.
OPEN_REQUEST_STATUSES: frozenset[str] = frozenset(
    {
        CustomerRequestStatus.OPEN,
        CustomerRequestStatus.IN_PROGRESS,
        CustomerRequestStatus.WAITING_CUSTOMER,
    }
)

#: Ҳолатҳои ХОТИМА — паёми нав қабул намекунанд.
CLOSED_REQUEST_STATUSES: frozenset[str] = frozenset(
    {CustomerRequestStatus.CLOSED, CustomerRequestStatus.CANCELLED}
)


class CustomerRequest(InventoryModel):
    """Муроҷиати муштарӣ ба ширкат.

    ``request_number`` (``REQ-2026-000001``) аз ҳамон ҳисобкунаки ягонаи
    ``procurement.NumberSequence`` меояд — реестри дуюми рақам сохта намешавад
    (ҳамон қарори Phase 7/9.3).

    ``property`` ИХТИЁРӢ аст: «кай шартномаро имзо мекунем» ба ҳеҷ квартира
    баста нест. Вале агар дода шавад, он бояд ба ҲАМИН муштарӣ тааллуқ дошта
    бошад — санҷиш дар қабати service.
    """

    Type = CustomerRequestType
    Priority = CustomerRequestPriority
    Status = CustomerRequestStatus

    customer = models.ForeignKey(CustomerProfile, on_delete=models.CASCADE, related_name="requests")
    property = models.ForeignKey(
        CustomerProperty,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="requests",
    )
    request_number = models.CharField(max_length=32)
    request_type = models.CharField(
        max_length=24,
        choices=CustomerRequestType.choices,
        default=CustomerRequestType.GENERAL,
        db_index=True,
    )
    subject = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    priority = models.CharField(
        max_length=16,
        choices=CustomerRequestPriority.choices,
        default=CustomerRequestPriority.NORMAL,
    )
    status = models.CharField(
        max_length=24,
        choices=CustomerRequestStatus.choices,
        default=CustomerRequestStatus.OPEN,
        db_index=True,
    )
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    resolved_at = models.DateTimeField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)
    last_message_at = models.DateTimeField(null=True, blank=True)
    #: Денормализатсия — ниг. docstring-и модул.
    unread_for_customer = models.PositiveIntegerField(default=0)
    unread_for_staff = models.PositiveIntegerField(default=0)
    #: Пайванди МУЛОИМ ба ``crm.CRMActivity`` — БЕ ``ForeignKey`` (ниг.
    #: docstring-и модул).
    crm_activity_id = models.UUIDField(null=True, blank=True, db_index=True)

    class Meta:
        db_table = "portal_customer_request"
        ordering = ["-created_at"]
        constraints = [
            # Рақам ҳеҷ гоҳ такроран бахшида намешавад — шарти ``deleted``
            # НАДОРАД (ҳамон мантиқи ``uq_customer_company_number``).
            models.UniqueConstraint(
                fields=["company", "request_number"],
                name="uq_customer_request_number",
            ),
            # «Ҳал шуд, вале кай ҳал шуд номаълум» ҳисоботи SLA-ро бемаъно
            # мекунад — ҳамон дарси ``ck_milestone_achieved_needs_date``.
            models.CheckConstraint(
                condition=~models.Q(status=CustomerRequestStatus.RESOLVED)
                | models.Q(resolved_at__isnull=False),
                name="ck_customer_request_resolved_needs_at",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status", "-created_at"]),
            models.Index(fields=["customer", "status"]),
            models.Index(fields=["company", "assigned_to", "status"]),
            models.Index(fields=["company", "request_type"]),
        ]

    @python_property
    def is_open(self) -> bool:
        return self.status in OPEN_REQUEST_STATUSES and not self.is_deleted

    @python_property
    def accepts_messages(self) -> bool:
        return self.status not in CLOSED_REQUEST_STATUSES and not self.is_deleted

    def __str__(self) -> str:
        # БЕ ``subject``: матни муаллиф ба audit ва log намеравад.
        return self.request_number


class CustomerRequestMessage(InventoryModel):
    """Як паём дар мукотиба.

    ``author`` барои ``author_kind="system"`` холист — сатри худкор муаллифи
    инсонӣ надорад. ``read_by_*_at`` дар ҳар паём алоҳида мемонад, то «кай
    хонда шуд» ба саволи баҳсҳо ҷавоб диҳад; ҳисобкунакҳои ҷамъбастӣ дар худи
    ``CustomerRequest`` мемонанд.
    """

    AuthorKind = RequestAuthorKind

    request = models.ForeignKey(CustomerRequest, on_delete=models.CASCADE, related_name="messages")
    author_kind = models.CharField(max_length=16, choices=RequestAuthorKind.choices)
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    #: Матни ОДДӢ — ҳеҷ HTML (ниг. docstring-и модул).
    body = models.TextField()
    read_by_customer_at = models.DateTimeField(null=True, blank=True)
    read_by_staff_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "portal_customer_request_message"
        ordering = ["created_at"]
        constraints = [
            # Паёми ``customer``/``staff`` бе муаллиф маънои «кӣ гуфт»-ро гум
            # мекунад; ``system`` баръакс муаллиф НАДОРАД.
            models.CheckConstraint(
                condition=models.Q(author_kind=RequestAuthorKind.SYSTEM)
                | models.Q(author__isnull=False),
                name="ck_request_message_author_required",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "request", "created_at"]),
            models.Index(fields=["request", "author_kind"]),
        ]

    def __str__(self) -> str:
        # БЕ матн.
        return f"request-message:{self.request_id}:{self.author_kind}"


class CustomerRequestAttachment(InventoryModel):
    """Файли ба паём вобаста.

    ``PROTECT``: замимае, ки тарафи дигар аллакай дидааст, бо нест кардани
    сатри ``FileObject`` ба пайванди шикаста табдил намеёбад. URL ҳамеша
    имзошуда ва кӯтоҳмуддат аст ва танҳо пас аз санҷиши эгадорӣ дода мешавад
    (``views_portal_request``).
    """

    message = models.ForeignKey(
        CustomerRequestMessage, on_delete=models.CASCADE, related_name="attachments"
    )
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    caption = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "portal_customer_request_attachment"
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["message", "file"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_request_attachment_file",
            ),
        ]
        indexes = [models.Index(fields=["company", "message"])]

    def __str__(self) -> str:
        # БЕ ``object_key`` ва БЕ номи файл.
        return f"request-attachment:{self.message_id}:{self.pk}"


class CustomerRequestStatusHistory(InventoryModel):
    """Таърихи ҳолат — APPEND-ONLY.

    Сатр ҳеҷ гоҳ таҳрир ва нест намешавад: гузариши ислоҳшуда гузариши ДУЮМ
    аст, на таҳрири якум. Ҳимоя дар сатҳи Python аст (``save``/``delete``), то
    ҳатто коди дохилӣ тасодуфан таърихро тағйир надиҳад — ҳамон қарордоди
    ``properties._AppendOnlyModel``. CASCADE-и база кор мекунад, зеро collector
    -и Django бо SQL-и queryset нест мекунад.
    """

    request = models.ForeignKey(
        CustomerRequest, on_delete=models.CASCADE, related_name="status_history"
    )
    from_status = models.CharField(max_length=24, blank=True, default="")
    to_status = models.CharField(max_length=24, choices=CustomerRequestStatus.choices)
    reason = models.CharField(max_length=255, blank=True, default="")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    actor_kind = models.CharField(
        max_length=16, choices=RequestAuthorKind.choices, default=RequestAuthorKind.STAFF
    )

    class Meta:
        db_table = "portal_customer_request_status_history"
        ordering = ["request", "created_at"]
        indexes = [models.Index(fields=["company", "request"])]

    def save(self, *args, **kwargs) -> None:
        if not self._state.adding:
            raise DjangoValidationError("Таърихи ҳолати дархост тағйирнопазир аст.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):  # pragma: no cover — роҳи муҳофизатшуда
        raise DjangoValidationError("Таърихи ҳолати дархост нест карда намешавад.")

    def __str__(self) -> str:
        return f"request-status:{self.request_id}:{self.to_status}"
