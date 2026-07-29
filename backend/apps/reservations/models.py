"""Reservations: soft hold and confirmed reservation of a Unit.

Ин модул як инварианти сахт дорад: **барои як объект (``Unit``) дар як лаҳза
танҳо ЯК reservation-и фаъол вуҷуд дошта метавонад**. Ҳама чизи дигар (нарх,
пешпардохт, мӯҳлат) атрофи ҳамин як қоида сохта шудааст.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import TenantOwnedModel, VersionedModel

# Асоси таърихи append-only ва луғати манбаъ аз app-ҳои мавҷуда гирифта
# мешаванд — аз нав сохтан лозим нест. Вобастагӣ як тарафа аст:
# ``reservations`` -> ``crm``/``properties``; барои ҳамин ``crm`` ба ҷои FK ба
# reservation майдони ``reservation_id`` (UUID) дорад.
from apps.crm.models import _CRMHistoryModel

#: Ҳолатҳое, ки объектро БАНД нигоҳ медоранд.
#:
#: ``pending`` низ дар ин рӯйхат аст, ва ин қарори бошуурона аст: ``pending``
#: маънои «дархост қабул шуд, тасдиқи идора интизор аст»-ро дорад ва дар ин
#: муддат объект ба муштарии дигар пешниҳод шудан НАМЕБОЯД — вагарна ду
#: муштарӣ ҳамон хонаро интизор мешаванд ва як тарафро рад кардан лозим меояд
#: (double-booking). ``draft`` бошад ҳанӯз дархости расмӣ нест (сабти нимкораи
#: агент), бинобар ин объектро банд намекунад; ``expired``/``cancelled``/
#: ``released``/``converted_to_contract`` аллакай хотима ёфтаанд — баъди
#: шартнома банди объект дар сатҳи ``Unit.status`` нигоҳ дошта мешавад.
ACTIVE_RESERVATION_STATUSES = ("pending", "active", "confirmed")


class Reservation(TenantOwnedModel, VersionedModel):
    """Банди объект: «soft hold»-и муваққатӣ ё reservation-и тасдиқшуда.

    *** ИНВАРИАНТИ АСОСӢ ***
    Барои як ``unit`` танҳо ЯК сатр бо ҳолати аз ``ACTIVE_RESERVATION_STATUSES``
    иҷозат дода мешавад. Ин бо ``uq_reservation_active_unit`` дар САТҲИ БАЗА
    баста шудааст, на танҳо дар Python.

    Чаро дар сатҳи база? Санҷиши сатҳи Python-и намуди::

        if Reservation.objects.filter(unit=unit, status__in=ACTIVE).exists():
            raise Conflict

    дар шароити рақобат вайрон мешавад: ду transaction-и ҳамзамон (ду агент, ё
    як дархости такрории клиент) ҳарду ҳамон ``SELECT``-ро иҷро мекунанд, ҳарду
    «холӣ» мебинанд, ва ҳарду ``INSERT`` мекунанд. Ҳеҷ кадоме тағйироти
    дигареро то commit намебинад, бинобар ин санҷиш ҳарду бор муваффақ мешавад
    ва объект ду бор фурӯхта мешавад. Танҳо unique index-и худи база инро
    боздошта метавонад — сатри дуюм ``IntegrityError`` мегирад ва service онро
    ба хатои тозаи 409 (conflict) табдил медиҳад.

    Constraint қисмӣ (``condition=...``) аст, то сатрҳои хотимаёфта
    (``cancelled``/``expired``/``released``) объектро банд накунанд — яъне як
    объект метавонад таърихи дарози reservation дошта бошад, вале фаъолаш танҳо
    яктост. Ҳам PostgreSQL ҳам SQLite партиал unique index-ро (``CREATE UNIQUE
    INDEX ... WHERE ...``) дастгирӣ мекунанд, бинобар ин constraint дар ҳарду
    муҳит якхела кор мекунад (бар хилофи ``nulls_distinct``, ки танҳо
    PostgreSQL 15+ дорад).
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PENDING = "pending", "Pending"
        ACTIVE = "active", "Active"
        CONFIRMED = "confirmed", "Confirmed"
        EXPIRED = "expired", "Expired"
        CANCELLED = "cancelled", "Cancelled"
        RELEASED = "released", "Released"
        CONVERTED_TO_CONTRACT = "converted_to_contract", "Converted to contract"

    class ReservationType(models.TextChoices):
        SOFT_HOLD = "soft_hold", "Soft hold"
        CONFIRMED_RESERVATION = "confirmed_reservation", "Confirmed reservation"

    class DepositStatus(models.TextChoices):
        NOT_REQUIRED = "not_required", "Not required"
        PENDING = "pending", "Pending"
        #: Пардохт дар системаи берунӣ тасдиқ шуд (Phase 2 хазина надорад).
        EXTERNALLY_CONFIRMED = "externally_confirmed", "Externally confirmed"
        WAIVED = "waived", "Waived"

    #: Ҳолатҳои банднигоҳдоранда — ҳамчун атрибути синф барои қабати service.
    ACTIVE_STATUSES = ACTIVE_RESERVATION_STATUSES

    #: Рақами инсонхон (масалан «RES-2026-000123») — аз
    #: ``ReservationNumberSequence`` мегирад.
    reservation_number = models.CharField(max_length=32)

    contact = models.ForeignKey(
        "crm.CRMContact", on_delete=models.PROTECT, related_name="reservations"
    )
    lead = models.ForeignKey(
        "crm.Lead", null=True, blank=True, on_delete=models.SET_NULL, related_name="reservations"
    )
    opportunity = models.ForeignKey(
        "crm.Opportunity",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="reservations",
    )
    unit = models.ForeignKey(
        "properties.Unit", on_delete=models.PROTECT, related_name="reservations"
    )

    status = models.CharField(max_length=24, choices=Status.choices, default=Status.DRAFT)
    reservation_type = models.CharField(
        max_length=24, choices=ReservationType.choices, default=ReservationType.SOFT_HOLD
    )

    # --- мӯҳлат; ҳамеша timezone-aware ---
    hold_started_at = models.DateTimeField(null=True, blank=True)
    hold_expires_at = models.DateTimeField(null=True, blank=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    expired_at = models.DateTimeField(null=True, blank=True)
    released_at = models.DateTimeField(null=True, blank=True)

    # --- нарх дар лаҳзаи банд; пул ҳамеша Decimal ---
    #: Нусхаи пурраи ҳисоби нарх (base/discount/final + формула) — то баъди
    #: тағйири нархи объект шароити ба муштарӣ гуфташуда гум нашавад.
    price_snapshot = models.JSONField(default=dict, blank=True)
    currency = models.CharField(max_length=3, default="TJS")
    base_price_snapshot = models.DecimalField(
        max_digits=16, decimal_places=2, null=True, blank=True
    )
    discount_snapshot = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    final_price_snapshot = models.DecimalField(
        max_digits=16, decimal_places=2, null=True, blank=True
    )

    deposit_required = models.BooleanField(default=False)
    deposit_amount = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    deposit_status = models.CharField(
        max_length=24, choices=DepositStatus.choices, default=DepositStatus.NOT_REQUIRED
    )

    customer_comment = models.CharField(max_length=512, blank=True, default="")
    internal_note = models.CharField(max_length=512, blank=True, default="")
    #: Сабаби амали охирин (бекоркунӣ/озодкунӣ/дарозкунӣ).
    reason = models.CharField(max_length=255, blank=True, default="")

    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    #: ``row_version``-и объект, ки клиент ҳангоми банд дида буд — барои
    #: optimistic locking-и байниҷадвалӣ (``Unit`` дар зери по тағйир нашуд).
    expected_unit_version = models.PositiveIntegerField(null=True, blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "reservations_reservation"
        ordering = ["-created_at"]
        constraints = [
            # *** Инварианти асосӣ: як объект -> як банди фаъол. ***
            models.UniqueConstraint(
                fields=["unit"],
                condition=models.Q(status__in=ACTIVE_RESERVATION_STATUSES, deleted_at__isnull=True),
                name="uq_reservation_active_unit",
            ),
            models.UniqueConstraint(
                fields=["company", "reservation_number"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_reservation_company_number",
            ),
            # Мӯҳлат бояд ба пеш равад, на ба қафо.
            models.CheckConstraint(
                condition=(
                    models.Q(hold_started_at__isnull=True)
                    | models.Q(hold_expires_at__isnull=True)
                    | models.Q(hold_expires_at__gt=models.F("hold_started_at"))
                ),
                name="ck_reservation_hold_window",
            ),
            # Пул ҳеҷ гоҳ манфӣ намешавад.
            models.CheckConstraint(
                condition=(
                    models.Q(base_price_snapshot__isnull=True)
                    | models.Q(base_price_snapshot__gte=0)
                ),
                name="ck_reservation_base_nonneg",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(discount_snapshot__isnull=True) | models.Q(discount_snapshot__gte=0)
                ),
                name="ck_reservation_discount_nonneg",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(final_price_snapshot__isnull=True)
                    | models.Q(final_price_snapshot__gte=0)
                ),
                name="ck_reservation_final_nonneg",
            ),
            models.CheckConstraint(
                condition=models.Q(deposit_amount__isnull=True) | models.Q(deposit_amount__gte=0),
                name="ck_reservation_deposit_nonneg",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "unit", "status"]),
            models.Index(fields=["company", "hold_expires_at"]),
            models.Index(fields=["company", "assigned_to", "status"]),
            models.Index(fields=["company", "contact"]),
        ]

    def __str__(self) -> str:
        return f"{self.reservation_number} [{self.status}]"

    @property
    def is_active_hold(self) -> bool:
        """Оё ин сатр объектро ҳоло банд нигоҳ медорад?"""
        return self.status in ACTIVE_RESERVATION_STATUSES


class ReservationStatusHistory(_CRMHistoryModel):
    """Сабти тағйирнопазири ҳар гузариши ҳолати reservation (append-only)."""

    reservation = models.ForeignKey(
        Reservation, on_delete=models.CASCADE, related_name="status_history"
    )

    class Meta(_CRMHistoryModel.Meta):
        db_table = "reservations_status_history"
        indexes = [
            models.Index(fields=["company", "reservation"]),
            models.Index(fields=["reservation", "created_at"]),
            models.Index(fields=["company", "source"]),
        ]

    def __str__(self) -> str:
        return f"{self.reservation_id}: {self.from_status}->{self.to_status}"


class ReservationNumberSequence(TenantOwnedModel):
    """Ҳисобкунаки рақами reservation — як сатр ба ҳар (ширкат, сол).

    Чаро ҷадвали алоҳида ва на ``Reservation.objects.count() + 1``?

    ``count()`` як хониши оддист: ду дархости ҳамзамон ҳамон адад (масалан 42)
    -ро мехонанд ва ҳарду «RES-2026-000043»-ро месозанд. Дар беҳтарин ҳолат
    unique constraint яке аз онҳоро рад мекунад (корбар хатои бемаънӣ мебинад),
    дар бадтарин ҳолат — агар constraint набошад — ду reservation бо ҳамон
    рақам пайдо мешавад. Ҳамчунин ``count()`` баъди нест кардани сатрҳо рақами
    аллакай истифодашударо аз нав медиҳад.

    Ҳалли дуруст: ``select_for_update()`` дар ҳамин сатри ҳисобкунак. Аввалин
    transaction сатрро қулф мекунад, дуюм дар навбат интизор мешавад, ва баъд
    ``last_number``-и аллакай зиёдшударо мебинад. Пас ҳар рақам маҳз як бор
    дода мешавад ва ҳеҷ гоҳ такрор намешавад::

        with transaction.atomic():
            seq = (ReservationNumberSequence.objects
                   .select_for_update()
                   .get_or_create(company=company, year=year)[0])
            seq.last_number += 1
            seq.save(update_fields=["last_number", "updated_at"])
    """

    year = models.PositiveIntegerField()
    last_number = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "reservations_number_sequence"
        ordering = ["-year"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "year"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_reservation_sequence_year",
            )
        ]
        indexes = [models.Index(fields=["company", "year"])]

    def __str__(self) -> str:
        return f"seq:{self.company_id}:{self.year}={self.last_number}"
