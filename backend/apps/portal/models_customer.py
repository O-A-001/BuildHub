"""Шахсияти муштарӣ ва дастрасии ӯ ба портал (Phase 9.1).

*** ЯГОНА МАНБАИ PII — ``crm.CRMContact`` ***

``CustomerProfile`` ном/телефон/email/суроғаи муштариро ТАКРОР НАМЕКУНАД: он
ба ``CRMContact`` робитаи ``OneToOne`` дорад ва ҳамаи маълумоти шахсӣ маҳз он
ҷо мемонад. Ин ҷо танҳо ``@property``-ҳои read-through ҳастанд
(``display_name``, ``primary_phone``, ``email``). Такрори PII дар ду ҷадвал
ду ҷои навсозӣ, ду ҷои маскинг ва ду ҷои ихроҷи тасодуфӣ медод — ва
муттаҳидкунии контактҳои CRM (``services_contacts.merge``) профили порталро
бесадо кӯҳна мекард.

*** ЧАРО ``CustomerPortalAccess`` ва ``CustomerSessionAudit`` СОХТА НАШУДАНД ***

Ҳарду вазифаро зерсохтори МАВҶУДА иҷро мекунад:

* «оё ин корбар ба портал роҳ дорад» — ``memberships.Membership`` бо
  ``member_type="customer"`` + ``CustomerProfile.portal_status``. Ҷадвали
  сеюм танҳо се манбаи ҳақиқат месохт, ки бо ҳам аз ҳамоҳангӣ мебаромаданд;
* «кӣ, кай ва аз куҷо ворид шуд» — ``authentication.UserSession`` (оила,
  IP, user-agent, revoke бо сабаб) ва ``audit.AuditEvent``. Онҳо аллакай дар
  панели амниятӣ ва дар ``logout_all`` истифода мешаванд.

*** ТОКЕН ***

``CustomerInvitation.token_hash`` — ТАНҲО sha256. Коди хом як бор ба
даъваткунанда бармегардад ва дар ҳеҷ ҷо (база, log, audit, ҷавоби API-и
production) намемонад.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.common import exceptions as err
from apps.common.domain import InventoryModel

__all__ = [
    "ACTIVE_PORTAL_STATUSES",
    "CustomerInvitation",
    "CustomerPreference",
    "CustomerProfile",
    "PortalLanguage",
    "PortalStatus",
]


class PortalStatus(models.TextChoices):
    """Ҳолати дастрасии муштарӣ ба портал.

    ``invited`` — даъватнома фиристода шуд, вале ҳанӯз фаъол нашудааст;
    ``active`` — ЯГОНА ҳолате, ки вуруд ва хониши портал иҷозат дода мешавад;
    ``suspended`` — муваққатан баста (қарзи кушода, тафтиш);
    ``disabled`` — баста бо қарори корманд;
    ``archived`` — муомила хотима ёфт, ҳисоб бойгонӣ шуд.
    """

    INVITED = "invited", "Invited"
    ACTIVE = "active", "Active"
    SUSPENDED = "suspended", "Suspended"
    DISABLED = "disabled", "Disabled"
    ARCHIVED = "archived", "Archived"


#: Ҳолатҳое, ки портал барояшон КУШОДА аст. Қасдан як элемент — ҳар ҳолати
#: нав бояд ошкоро ин ҷо илова шавад, вагарна пӯшида мемонад («пешфарз рад
#: кун»).
ACTIVE_PORTAL_STATUSES: frozenset[str] = frozenset({PortalStatus.ACTIVE})


class PortalLanguage(models.TextChoices):
    """Забони интерфейси портал.

    Қиматҳо ва label-ҳо АЙНАН ба ``crm.CRMContact.Language`` баробаранд, то
    drf-spectacular ҳарду майдонро ба ЯК компоненти OpenAPI ҷамъ кунад ва
    ду enum-и якхела бо номҳои hash-дор пайдо нашавад.
    """

    TG = "tg", "Tajik"
    RU = "ru", "Russian"
    EN = "en", "English"


class CustomerProfile(InventoryModel):
    """Муштарии портал дар доираи ЯК ширкат.

    Як ``CRMContact`` метавонад ҳамзамон lead, харидор ва ҳамхаридор бошад,
    вале профили порталаш ЯКТОст — ``OneToOneField`` ин инвариантро дар сатҳи
    база мебандад.

    ``customer_number`` (``CUS-000001``) пас аз сохтан ТАҒЙИРНОПАЗИР аст:
    он дар шартнома, расид ва мукотиба сабт мешавад. ``save()`` кӯшиши
    тағйирро рад мекунад (ҳамон гвардияи ``WorkerProfile.worker_number``).
    """

    #: Ҳолатҳои портал ҳамчун атрибути синф — қабати service ва serializer.
    Status = PortalStatus
    Language = PortalLanguage

    contact = models.OneToOneField(
        "crm.CRMContact",
        on_delete=models.PROTECT,
        related_name="portal_profile",
    )
    #: То фаъолсозӣ холист: даъватнома пеш аз ҳисоби корбар меояд.
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="customer_profiles",
    )
    #: Пас аз қабули даъватнома пур мешавад — дарвозаи ``member_type``.
    membership = models.ForeignKey(
        "memberships.Membership",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="customer_profiles",
    )
    customer_number = models.CharField(max_length=32)
    portal_status = models.CharField(
        max_length=16,
        choices=PortalStatus.choices,
        default=PortalStatus.INVITED,
        db_index=True,
    )
    preferred_language = models.CharField(
        max_length=2, choices=PortalLanguage.choices, default=PortalLanguage.TG
    )
    phone_verified = models.BooleanField(default=False)
    email_verified = models.BooleanField(default=False)
    last_login_at = models.DateTimeField(null=True, blank=True)
    #: Ёддошти ДОХИЛӢ — ба муштарӣ ҳеҷ гоҳ нишон дода намешавад (§81).
    notes = models.TextField(blank=True, default="")

    #: Қимати аз база хондашуда — барои санҷиши тағйирнопазирии рақам.
    _loaded_customer_number: str | None = None

    class Meta:
        db_table = "portal_customer_profile"
        ordering = ["customer_number"]
        constraints = [
            # Рақам ҳеҷ гоҳ такроран бахшида намешавад — шарти ``deleted``
            # НАДОРАД (ҳамон мантиқи ``uq_worker_company_number``).
            models.UniqueConstraint(
                fields=["company", "customer_number"],
                name="uq_customer_company_number",
            ),
            # Як корбар -> як профили ЗИНДА дар доираи ширкат. Партиал аст, то
            # профили soft-delete-шуда корбарро абадан банд накунад.
            models.UniqueConstraint(
                fields=["company", "user"],
                condition=models.Q(deleted_at__isnull=True, user__isnull=False),
                name="uq_customer_company_user_alive",
            ),
            # Такрори ``OneToOneField``-и болост, вале ошкоро: як контакт -> як
            # профили ЗИНДА дар доираи ширкат.
            models.UniqueConstraint(
                fields=["company", "contact"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_customer_company_contact_alive",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "portal_status"]),
            models.Index(fields=["company", "created_at"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/customers/``:
            # ``?updated_since=`` + тартиби курсорӣ ``(-updated_at, -id)``.
            models.Index(fields=["company", "updated_at"], name="idx_customer_company_updated"),
        ]

    # --- read-through PII (манбаъ — CRMContact) -------------------------------
    @property
    def display_name(self) -> str:
        contact = self.contact
        return contact.display_name or contact.organization_name or ""

    @property
    def primary_phone(self) -> str:
        return self.contact.primary_phone or ""

    @property
    def email(self) -> str:
        return self.contact.email or ""

    @property
    def is_portal_active(self) -> bool:
        return self.portal_status in ACTIVE_PORTAL_STATUSES and not self.is_deleted

    def __str__(self) -> str:
        # БЕ PII: ин сатр ба ``entity_label``-и audit ва ба log меравад.
        return self.customer_number

    @classmethod
    def from_db(cls, db, field_names, values):
        instance = super().from_db(db, field_names, values)
        instance._loaded_customer_number = getattr(instance, "customer_number", None)
        return instance

    def save(self, *args, **kwargs) -> None:
        loaded = self._loaded_customer_number
        if not self._state.adding and loaded is not None and self.customer_number != loaded:
            raise err.ImmutableRecord(
                "customer_number пас аз сохтан тағйир намеёбад.",
                details={"customer_id": str(self.pk), "customer_number": loaded},
            )
        super().save(*args, **kwargs)
        self._loaded_customer_number = self.customer_number


class CustomerPreference(InventoryModel):
    """Танзимоти огоҳиномаи муштарӣ.

    ``event_types``-и ХОЛӢ маънои «ҲАМА рӯйдодҳо»-ро дорад — то муштарии нав
    бе ягон амал огоҳинома гирад. Рӯйхати ошкор танҳо ҳангоми маҳдуд кардан
    пур мешавад (луғати рӯйдодҳо — ``apps/portal/events.py``).
    """

    customer = models.OneToOneField(
        CustomerProfile, on_delete=models.CASCADE, related_name="preference"
    )
    channel_in_app = models.BooleanField(default=True)
    channel_email = models.BooleanField(default=True)
    channel_sms = models.BooleanField(default=False)
    event_types = models.JSONField(default=list, blank=True)

    class Meta:
        db_table = "portal_customer_preference"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"preference:{self.customer_id}"


class CustomerInvitation(InventoryModel):
    """Даъвати муштарӣ ба портал — модели ҶУДОГОНА аз ``memberships.Invitation``.

    Чаро ҷудогона. Даъвати кормандӣ нақш ва scope-и RBAC-ро бо худ мебарад ва
    дар ``accept_invitation``-и Phase 1 мантиқи «нақшро аз нав бо ваколати
    даъваткунанда тафтиш кун» дорад. Муштарӣ ҳеҷ нақш надорад
    (``ROLE_TEMPLATES["customer"]`` қасдан холист), вале ба ҷои он ба
    ``CustomerProfile`` баста мешавад. Илова кардани ҳарду мантиқ ба як ҷадвал
    маънои онро дошт, ки ҳар тағйири flow-и кормандӣ порталро низ мешиканад.

    Намунаи хеш/TTL/идемпотентӣ бошад АЙНАН аз Phase 1 гирифта шудааст.
    """

    class Channel(models.TextChoices):
        EMAIL = "email", "Email"
        PHONE = "phone", "Phone"

    customer = models.ForeignKey(
        CustomerProfile, on_delete=models.CASCADE, related_name="invitations"
    )
    channel = models.CharField(max_length=10, choices=Channel.choices, default=Channel.EMAIL)
    #: Гиранда дар шакли нормализатсияшуда (email — хурд, телефон — ``+992…``).
    target_normalized = models.CharField(max_length=255, db_index=True)
    #: sha256-и токен; коди ХОМ ҳеҷ гоҳ нигоҳ дошта намешавад.
    token_hash = models.CharField(max_length=64, db_index=True)
    expires_at = models.DateTimeField()
    accepted_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    attempt_count = models.PositiveSmallIntegerField(default=0)
    max_attempts = models.PositiveSmallIntegerField(default=5)
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    class Meta:
        db_table = "portal_customer_invitation"
        ordering = ["-created_at"]
        constraints = [
            # Як даъвати ФАЪОЛ ба як муштарӣ. Даъвати нав аввал кӯҳнаро бекор
            # мекунад (``services_customer.invite_customer``), бинобар ин ин
            # constraint танҳо race-и ду корманди ҳамзамонро мебандад.
            models.UniqueConstraint(
                fields=["customer"],
                condition=models.Q(
                    accepted_at__isnull=True,
                    revoked_at__isnull=True,
                    deleted_at__isnull=True,
                ),
                name="uq_customer_active_invitation",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "token_hash"]),
            models.Index(fields=["company", "expires_at"]),
        ]

    @property
    def is_pending(self) -> bool:
        return (
            self.accepted_at is None
            and self.revoked_at is None
            and self.expires_at > timezone.now()
        )

    @property
    def status(self) -> str:
        if self.accepted_at is not None:
            return "accepted"
        if self.revoked_at is not None:
            return "revoked"
        if self.expires_at <= timezone.now():
            return "expired"
        return "pending"

    def __str__(self) -> str:
        # БЕ PII: гиранда (email/телефон) ба ин сатр НАМЕОЯД.
        return f"customer-invite:{self.customer_id}:{self.status}"
