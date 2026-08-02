"""Дархостҳои оммавии сайт (Phase 4.9): муроҷиат ва дархости банд.

Ду навъи дархост аз меҳмони беном қабул мешавад:

* ``PublicInquiry`` — формаи муроҷиат (савол, занги баргардон, таваҷҷуҳ ба
  лоиҳа ё квартира);
* ``PublicReservationRequest`` — дархости банд кардани квартираи мушаххас.

**Чаро ду модели ҷудогона ва на як модели «навъдор».** Дархости банд ҳамеша ба
объекти мушаххас баста аст (майдони ``unit`` ҲАТМИСТ, дар сатҳи база ҳам), ба
``Opportunity`` мебарояд ва пас аз тасдиқи менеҷер ба ``Reservation``-и
дохилӣ табдил меёбад. Муроҷиати оддӣ ҳеҷ яке аз инҳоро надорад. Дар як ҷадвали
муштарак ``unit`` бояд nullable мешуд ва «ҳатмӣ будан»-и он танҳо дар Python
мемонд — маҳз ҳамон ҷоест, ки воридоти нодуруст мегузарад.

**Инварианти марказӣ: сайти оммавӣ банди тасдиқшуда НАМЕСОЗАД.** Ҷараён:
меҳмон → дархост (``new``) → CRM (Contact/Lead/UnitInterest) → тасдиқи
менеҷер → ``reservations.Reservation``-и дохилӣ. Бе ин, ҳар бот метавонист
тамоми инвентарро аз бозор бигирад.

**Маълумоти шахсӣ.** IP-и хом ҲЕҶ ГОҲ нигоҳ дошта намешавад — танҳо
``ip_hash`` (HMAC бо калиди сервер), ки барои ошкор кардани такрор ва суиистифода
кофист, вале худи суроғаро барнамегардонад. Телефон дар ду шакл нигоҳ дошта
мешавад: ``phone`` (нормализатсияшуда — калиди муқоиса) ва ``phone_display``
(шакли аслии корбар) — ҳамон ҷудокунии ``crm.ContactPhone``.

``consent_given`` бо ``CheckConstraint`` дар сатҳи база ба ``True`` маҳдуд аст:
сатри бе ризоият дар ин ҷадвал вуҷуд дошта наметавонад, новобаста аз он ки
кадом роҳи вуруд онро сохтанӣ шудааст.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import TenantOwnedModel, VersionedModel


class PublicRequestStatus(models.TextChoices):
    """Ҳолати дархости оммавӣ — ягона барои ҳарду модел.

    ``converted`` маънои «ба объекти дохилӣ табдил ёфт»-ро дорад: барои
    муроҷиат ин lead-и коркардшуда, барои дархости банд —
    ``reservations.Reservation``-и воқеӣ.
    """

    NEW = "new", "New"
    REVIEWED = "reviewed", "Reviewed"
    CONVERTED = "converted", "Converted"
    REJECTED = "rejected", "Rejected"


class PublicRequestKind(models.TextChoices):
    """Навъи дархост — калиди ҳисобкунаки рақами истинод."""

    INQUIRY = "inquiry", "Inquiry"
    RESERVATION = "reservation_request", "Reservation request"


class PublicRequestLanguage(models.TextChoices):
    """Забони афзали меҳмон — ҳамон се забони platform."""

    TG = "tg", "Tajik"
    RU = "ru", "Russian"
    EN = "en", "English"


class PublicRequestNumberSequence(TenantOwnedModel):
    """Ҳисобкунаки рақами истинод — як сатр ба ҳар (ширкат, навъ, сол).

    Ҳамон намунаи ``reservations.ReservationNumberSequence`` ва бо ҳамон сабаб:
    ``count() + 1`` дар ду дархости ҳамзамон ҳамон рақамро медиҳад. Ин ҷо
    ``select_for_update()`` дар сатри ҳисобкунак истифода мешавад, бинобар ин
    ҳар рақам МАҲЗ як бор дода мешавад.

    Навъ дар калид ҳаст, то муроҷиат ва дархости банд ду занҷири рақами
    мустақил дошта бошанд: ``INQ-2026-000001`` ва ``REQ-2026-000001``
    метавонанд ҳамзамон вуҷуд дошта бошанд ва ҳеҷ кадом «холигӣ» надорад.
    """

    kind = models.CharField(max_length=24, choices=PublicRequestKind.choices)
    year = models.PositiveIntegerField()
    last_number = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "public_site_request_sequence"
        ordering = ["-year", "kind"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "kind", "year"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_public_request_sequence",
            )
        ]
        indexes = [models.Index(fields=["company", "kind", "year"])]

    def __str__(self) -> str:
        return f"seq:{self.company_id}:{self.kind}:{self.year}={self.last_number}"


class _PublicRequestBase(TenantOwnedModel, VersionedModel):
    """Майдонҳои муштараки ҳар дархости оммавӣ.

    Абстрактӣ аст: ҳар зерсинф ҷадвали худро дорад. Умумият дар сатҳи код
    нигоҳ дошта мешавад (як маҷмӯи майдон, як маҷмӯи қоида), вале дар сатҳи
    база ду ҷадвали мустақил мемонад — ҳар кадом constraint-ҳои худро дорад.
    """

    #: Рақами истиноди инсонхон (``INQ-2026-000001``) — ягона чизест, ки ба
    #: меҳмон бармегардад. ID-и дохилӣ ҳеҷ гоҳ ба сарҳади оммавӣ намебарояд.
    reference = models.CharField(max_length=32)
    status = models.CharField(
        max_length=16, choices=PublicRequestStatus.choices, default=PublicRequestStatus.NEW
    )

    # --- маълумоти меҳмон ---
    full_name = models.CharField(max_length=150)
    #: Танҳо рақамҳо (``crm.normalizers.normalize_phone``) — калиди муқоиса.
    phone = models.CharField(max_length=32)
    #: Шакли аслии вуруди корбар — танҳо барои намоиш ба менеҷер.
    phone_display = models.CharField(max_length=64, blank=True, default="")
    email = models.EmailField(max_length=254, blank=True, default="")
    preferred_language = models.CharField(
        max_length=2, choices=PublicRequestLanguage.choices, default=PublicRequestLanguage.TG
    )
    message = models.TextField(blank=True, default="")

    # --- контексти сарчашма ---
    #: Роҳи саҳифаи сарчашма (танҳо path, бе host ва бе query) — фаҳмидани он
    #: ки форма аз куҷо фиристода шуд, вале бе ягон токени эҳтимолии дар query.
    source_page = models.CharField(max_length=512, blank=True, default="")
    source_locale = models.CharField(max_length=2, blank=True, default="")
    #: Истиноди кампания/UTM — ҳамон формати ``crm.Lead.campaign_reference``.
    campaign_reference = models.CharField(max_length=128, blank=True, default="")

    # --- ризоият ---
    consent_given = models.BooleanField(default=False)
    consent_at = models.DateTimeField(null=True, blank=True)
    consent_source = models.CharField(max_length=64, blank=True, default="")
    marketing_consent = models.BooleanField(default=False)

    # --- зидди суиистифода (ҳеҷ PII) ---
    #: HMAC-и IP; худи суроға ҳеҷ гоҳ нигоҳ дошта намешавад.
    ip_hash = models.CharField(max_length=64, blank=True, default="")
    user_agent = models.CharField(max_length=400, blank=True, default="")
    #: Нақши мазмуни форма — такрори ҳамон форма нусхаи нав намесозад.
    fingerprint = models.CharField(max_length=64, blank=True, default="")
    #: Калиди идемпотентии клиент (ихтиёрӣ) — ҳимоя аз дубораи дукаратаи тугма.
    idempotency_key = models.CharField(max_length=64, blank=True, default="")

    # --- пайвандҳои CRM (пас аз коркард пур мешаванд) ---
    contact = models.ForeignKey(
        "crm.CRMContact", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    lead = models.ForeignKey(
        "crm.Lead", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    unit_interest = models.ForeignKey(
        "crm.UnitInterest", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    activity = models.ForeignKey(
        "crm.CRMActivity", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    # --- коркарди дохилӣ ---
    processed_at = models.DateTimeField(null=True, blank=True)
    processed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    internal_note = models.CharField(max_length=512, blank=True, default="")
    rejection_reason = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        abstract = True
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.reference}:{self.status}"


class PublicInquiry(_PublicRequestBase):
    """Муроҷиати оммавӣ аз формаи сайт.

    ``project``/``unit`` ихтиёрианд: форма ҳам дар саҳифаи умумии «Тамос», ҳам
    дар корти лоиҳа ва ҳам дар саҳифаи квартира истифода мешавад. Ҳарду FK
    ``SET_NULL`` доранд — нест шудани объект набояд муроҷиати муштариро нест
    кунад, вагарна таърихи гуфтугӯ гум мешуд.
    """

    class Topic(models.TextChoices):
        GENERAL = "general", "General question"
        APARTMENT = "apartment", "Apartment"
        PROJECT = "project", "Project"
        CALLBACK = "callback", "Call back"
        VIEWING = "viewing", "Viewing"
        MORTGAGE = "mortgage", "Mortgage"

    topic = models.CharField(max_length=16, choices=Topic.choices, default=Topic.GENERAL)
    project = models.ForeignKey(
        "projects.Project", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    unit = models.ForeignKey(
        "properties.Unit", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta(_PublicRequestBase.Meta):
        db_table = "public_site_inquiry"
        constraints = [
            models.UniqueConstraint(
                fields=["company", "reference"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_public_inquiry_reference",
            ),
            # Калиди холӣ набояд якдигарро банд кунад — constraint қисмист.
            models.UniqueConstraint(
                fields=["company", "idempotency_key"],
                condition=models.Q(deleted_at__isnull=True) & ~models.Q(idempotency_key=""),
                name="uq_public_inquiry_idempotency",
            ),
            # Сатри бе ризоият дар ин ҷадвал вуҷуд дошта наметавонад.
            models.CheckConstraint(
                condition=models.Q(consent_given=True),
                name="ck_public_inquiry_consent",
            ),
            models.CheckConstraint(
                condition=~models.Q(phone=""),
                name="ck_public_inquiry_phone",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status", "-created_at"]),
            models.Index(fields=["company", "fingerprint"]),
            models.Index(fields=["company", "phone"]),
            models.Index(fields=["company", "unit"]),
        ]


class PublicReservationRequest(_PublicRequestBase):
    """Дархости банди квартира аз сайти оммавӣ.

    ``unit`` ҲАТМИСТ ва ``reservation_id`` то тасдиқи менеҷер ``NULL`` мемонад.
    Пас аз тасдиқ он ба ``reservations.Reservation``-и воқеӣ ишора мекунад —
    ``UUIDField`` аст, на ``ForeignKey``, бо ҳамон сабаби
    ``crm.CRMActivity.reservation_id``: ``apps.reservations`` аз ``apps.crm``
    вобаста аст ва FK-и муқобил вобастагии даврии migration месохт.
    """

    class ContactTime(models.TextChoices):
        ANY = "any", "Any time"
        MORNING = "morning", "Morning"
        AFTERNOON = "afternoon", "Afternoon"
        EVENING = "evening", "Evening"

    class FinancingType(models.TextChoices):
        CASH = "cash", "Cash"
        INSTALLMENT = "installment", "Installment"
        MORTGAGE = "mortgage", "Mortgage"
        UNKNOWN = "unknown", "Unknown"

    unit = models.ForeignKey("properties.Unit", on_delete=models.CASCADE, related_name="+")
    financing_type = models.CharField(
        max_length=20, choices=FinancingType.choices, default=FinancingType.UNKNOWN
    )
    preferred_contact_time = models.CharField(
        max_length=16, choices=ContactTime.choices, default=ContactTime.ANY
    )
    opportunity = models.ForeignKey(
        "crm.Opportunity", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    #: Банди дохилии сохташуда — ниг. docstring-и синф.
    reservation_id = models.UUIDField(null=True, blank=True, db_index=True)

    class Meta(_PublicRequestBase.Meta):
        db_table = "public_site_reservation_request"
        constraints = [
            models.UniqueConstraint(
                fields=["company", "reference"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_public_reservation_request_reference",
            ),
            models.UniqueConstraint(
                fields=["company", "idempotency_key"],
                condition=models.Q(deleted_at__isnull=True) & ~models.Q(idempotency_key=""),
                name="uq_public_reservation_request_idempotency",
            ),
            models.CheckConstraint(
                condition=models.Q(consent_given=True),
                name="ck_public_reservation_request_consent",
            ),
            models.CheckConstraint(
                condition=~models.Q(phone=""),
                name="ck_public_reservation_request_phone",
            ),
            # ``converted`` бе банди воқеӣ маънои надорад: ҳолат ва натиҷа
            # набояд аз ҳам ҷудо шаванд.
            models.CheckConstraint(
                condition=(
                    ~models.Q(status=PublicRequestStatus.CONVERTED)
                    | models.Q(reservation_id__isnull=False)
                ),
                name="ck_public_reservation_request_converted",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status", "-created_at"]),
            models.Index(fields=["company", "fingerprint"]),
            models.Index(fields=["company", "phone"]),
            models.Index(fields=["company", "unit"]),
        ]
