"""CRM domain: dictionaries, contacts, leads, opportunities, activities.

Қабатҳои модул:

- Луғатҳо (``LeadSource``, ``LostReason``, ``ActivityType``, ``DealStage``) —
  ``company`` метавонад NULL бошад: сатри глобалӣ (аз ҷониби платформа дода
  мешавад) ё сатри як ширкат. Барои ҳамин ҳар луғат ДУ unique constraint-и
  қисмӣ дорад — дар SQL ``NULL != NULL``, бинобар ин як
  ``UniqueConstraint(["company", "code"])`` сатрҳои глобалиро ҳимоя намекунад
  (ду сатри ``company IS NULL`` бо ҳамон ``code`` иҷозат дода мешуданд).
  Ҳамин ҳиллаи ``UnitType``/``UnitFeatureDefinition``-и Phase 2 такрор мешавад
  ва ҳам дар PostgreSQL ҳам дар SQLite якхела кор мекунад.
- Субъектҳо (``CRMContact``, ``Lead``, ``Opportunity``) — ``TenantOwnedModel`` +
  ``VersionedModel``: ҷудокунии tenant + optimistic locking (``row_version``).
- Таърих (``LeadStatusHistory``, ``OpportunityStageHistory``) — аз
  ``_AppendOnlyModel``-и ``apps.properties.models`` ирс мегирад: танҳо INSERT,
  UPDATE/DELETE дар сатҳи модел манъ аст.

Қоидаҳои умумӣ: пул ҳамеша ``Decimal`` ва бо ``currency`` тамға мешавад;
ҳамаи майдонҳои вақт timezone-aware (``DateTimeField`` + ``USE_TZ``).
"""

from __future__ import annotations

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models

from apps.common.models import (
    TenantOwnedModel,
    TimeStampedModel,
    UUIDModel,
    VersionedModel,
)

# ``DiscountType``-и мавҷуда (none|percent|fixed) аз нав таъриф намешавад —
# ҳамон луғати нархгузории Phase 2 барои пешниҳоди deal истифода мешавад.
from apps.properties.models import DiscountType, _AppendOnlyModel


class CRMPriority(models.TextChoices):
    """Дараҷаи муҳиммӣ — барои lead, deal ва фаъолият якхела."""

    LOW = "low", "Low"
    NORMAL = "normal", "Normal"
    HIGH = "high", "High"
    URGENT = "urgent", "Urgent"


class CRMHistorySource(models.TextChoices):
    """Манбаи тағйирот дар CRM — аз кадом ҷараён сар зад."""

    MANUAL = "manual", "Manual"
    API = "api", "API"
    IMPORT = "import", "Import"
    AUTOMATION = "automation", "Automation"
    BULK_UPDATE = "bulk_update", "Bulk update"
    CONVERSION = "conversion", "Conversion"
    #: Сатр ҳамчун ТАЪСИРИ ПАҲЛӮИИ намоиши объект пайдо шуд (на дасти агент).
    #:
    #: Ин қимат ҷудо аст, зеро ҳисоботи «таваҷҷуҳ аз куҷо меояд» бояд байни
    #: интихоби бошууронаи агент ва сабти худкори ҷараёни намоиш фарқ гузорад:
    #: бе он ҳар намоиш оморро ҳамчун «интихоби дастӣ» варам мекард.
    SHOWING = "showing", "Showing"
    SYSTEM = "system", "System"


# --- Луғатҳо (dictionaries) -------------------------------------------------
class _DictionaryModel(UUIDModel, TimeStampedModel):
    """Асоси луғати «глобалӣ ё аз они ширкат».

    ``company IS NULL`` маънои сатри глобалиро дорад: ҳамаи ширкатҳо онро
    мебинанд, вале танҳо платформа онро тағйир медиҳад. ``code`` дар зерсинфҳо
    эълон мешавад, зеро баъзе луғатҳо (масалан ``ActivityType``) рӯйхати
    маҳдуди ``choices`` доранд ва Django майдони синфи абстрактиро аз нав
    таъриф кардан намемонад.
    """

    company = models.ForeignKey(
        "companies.Company",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="%(app_label)s_%(class)s_set",
    )
    name = models.CharField(max_length=120)
    description = models.CharField(max_length=255, blank=True, default="")
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        abstract = True
        ordering = ["sort_order", "name"]

    def __str__(self) -> str:
        scope = "global" if self.company_id is None else str(self.company_id)
        return f"{getattr(self, 'code', '')}@{scope}"


class LeadSource(_DictionaryModel):
    """Манбаи lead (сайт, занг, тавсия ва ғ.)."""

    class SourceType(models.TextChoices):
        WEBSITE = "website", "Website"
        PHONE = "phone", "Phone"
        WALK_IN = "walk_in", "Walk in"
        REFERRAL = "referral", "Referral"
        SOCIAL_MEDIA = "social_media", "Social media"
        ADVERTISING = "advertising", "Advertising"
        PARTNER = "partner", "Partner"
        EVENT = "event", "Event"
        IMPORT = "import", "Import"
        MANUAL = "manual", "Manual"
        OTHER = "other", "Other"

    code = models.SlugField(max_length=40)
    source_type = models.CharField(
        max_length=20, choices=SourceType.choices, default=SourceType.OTHER
    )

    class Meta(_DictionaryModel.Meta):
        db_table = "crm_lead_source"
        constraints = [
            models.UniqueConstraint(
                fields=["code"],
                condition=models.Q(company__isnull=True),
                name="uq_lead_source_global_code",
            ),
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(company__isnull=False),
                name="uq_lead_source_company_code",
            ),
        ]
        indexes = [models.Index(fields=["company", "is_active"])]


class LostReason(_DictionaryModel):
    """Сабаби гум шудани lead ё deal."""

    code = models.SlugField(max_length=40)

    class Meta(_DictionaryModel.Meta):
        db_table = "crm_lost_reason"
        constraints = [
            models.UniqueConstraint(
                fields=["code"],
                condition=models.Q(company__isnull=True),
                name="uq_lost_reason_global_code",
            ),
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(company__isnull=False),
                name="uq_lost_reason_company_code",
            ),
        ]
        indexes = [models.Index(fields=["company", "is_active"])]


class ActivityType(_DictionaryModel):
    """Навъи фаъолият (занг, вохӯрӣ, намоиш ва ғ.).

    ``code`` рӯйхати маҳдуд дорад, то ҳисоботи байни ширкатҳо муқоисашаванда
    монад; ``name`` бошад матни озоди ширкат аст.
    """

    class Code(models.TextChoices):
        CALL = "call", "Call"
        EMAIL = "email", "Email"
        MEETING = "meeting", "Meeting"
        SHOWING = "showing", "Showing"
        TASK = "task", "Task"
        MESSAGE = "message", "Message"
        NOTE = "note", "Note"
        FOLLOW_UP = "follow_up", "Follow up"
        OTHER = "other", "Other"

    code = models.CharField(max_length=20, choices=Code.choices, default=Code.OTHER)

    class Meta(_DictionaryModel.Meta):
        db_table = "crm_activity_type"
        constraints = [
            models.UniqueConstraint(
                fields=["code"],
                condition=models.Q(company__isnull=True),
                name="uq_activity_type_global_code",
            ),
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(company__isnull=False),
                name="uq_activity_type_company_code",
            ),
        ]
        indexes = [models.Index(fields=["company", "is_active"])]


class DealStage(_DictionaryModel):
    """Марҳилаи қубурии фурӯш (pipeline stage).

    Марҳилаҳои ``is_system=True`` нест карда намешаванд: ба онҳо мантиқи
    хидматӣ (конверсия, mark-won/lost, ҳисобот) вобаста аст. Ҳимоя дар
    ``delete()`` гузошта шудааст, то ҳатто коди дохилӣ тасодуфан онҳоро набарад.
    """

    class Code(models.TextChoices):
        NEW = "new", "New"
        CONTACTED = "contacted", "Contacted"
        QUALIFIED = "qualified", "Qualified"
        NEEDS_ANALYSIS = "needs_analysis", "Needs analysis"
        UNIT_SELECTION = "unit_selection", "Unit selection"
        SHOWING = "showing", "Showing"
        NEGOTIATION = "negotiation", "Negotiation"
        RESERVATION = "reservation", "Reservation"
        READY_FOR_CONTRACT = "ready_for_contract", "Ready for contract"
        WON = "won", "Won"
        LOST = "lost", "Lost"
        CANCELLED = "cancelled", "Cancelled"

    #: Марҳилаҳое, ки ҳангоми сохтани ширкат seed мешаванд.
    SYSTEM_CODES = tuple(c.value for c in Code)

    # *** ЧАРО МАҲЗ ИН ҶО `blank=True`, НА ДАР СИНФИ БАЗАВӢ ***
    #
    # Сатри холӣ маънои «ширкат ном НАДОДААСТ»-ро дорад ва танҳо барои 12
    # марҳилаи СИСТЕМАВӢ ҳолати оддист: матни онҳо аз ҷадвали тарҷумаи
    # `crm.meta.LABELS["DealStageCode"]` барои локали дархост ҳал мешавад.
    # То ин ҷо `ensure_system_deal_stages` номи АНГЛИСИРО дар сатри пойгоҳ
    # яхбаста мекард, ва ширкати тоҷикӣ қубури худро «New · Contacted ·
    # Qualified · Needs Analysis …» медид — дар ҳар се локал якхела.
    #
    # `LeadSource`, `LostReason` ва `ActivityType` ин иҷозатро НАМЕГИРАНД:
    # онҳо ҷадвали тарҷума надоранд ва номи холӣ дар онҳо танҳо сатри холӣ
    # мебуд. Аз ин рӯ майдон дар ҳамин ҷо бекор карда мешавад, на дар
    # `_DictionaryModel` (Django ин корро барои синфи ABSTRACT иҷозат медиҳад).
    name = models.CharField(max_length=120, blank=True, default="")

    code = models.SlugField(max_length=40)
    #: Марҳилаи хотимавӣ (won/lost/cancelled) — deal баъди он ҳаракат намекунад.
    is_closed = models.BooleanField(default=False)
    is_system = models.BooleanField(default=False)
    color = models.CharField(max_length=16, blank=True, default="")
    icon = models.CharField(max_length=64, blank=True, default="")

    class Meta(_DictionaryModel.Meta):
        db_table = "crm_deal_stage"
        constraints = [
            models.UniqueConstraint(
                fields=["code"],
                condition=models.Q(company__isnull=True),
                name="uq_deal_stage_global_code",
            ),
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(company__isnull=False),
                name="uq_deal_stage_company_code",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "is_active"]),
            models.Index(fields=["company", "sort_order"]),
        ]

    def delete(self, *args, **kwargs):
        """Марҳилаи системавӣ нест карда намешавад."""
        if self.is_system:
            raise DjangoValidationError("System deal stages cannot be deleted.")
        return super().delete(*args, **kwargs)


# --- Дастаи фурӯш ------------------------------------------------------------
class SalesTeam(TenantOwnedModel):
    """Дастаи фурӯш: роҳбар, аъзоён ва лоиҳаҳои таҳти масъулият."""

    name = models.CharField(max_length=150)
    code = models.SlugField(max_length=40)
    manager = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    members = models.ManyToManyField(
        settings.AUTH_USER_MODEL, blank=True, related_name="crm_sales_teams"
    )
    projects = models.ManyToManyField(
        "projects.Project", blank=True, related_name="crm_sales_teams"
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "crm_sales_team"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_sales_team_company_code",
            )
        ]
        indexes = [models.Index(fields=["company", "is_active"])]

    def __str__(self) -> str:
        return f"{self.name} [{self.code}]"


# --- Контакт -----------------------------------------------------------------
class CRMContact(TenantOwnedModel, VersionedModel):
    """Шахс ё ташкилоти воқеӣ дар CRM — манбаи ягонаи маълумоти муштарӣ.

    ``primary_phone`` ва ``email`` дар ин ҷо дар шакли НОРМАЛИЗАТСИЯшуда нигоҳ
    дошта мешаванд (телефон — танҳо рақам, email — ҳарфи хурд). Барои ҳамин
    unique constraint-и қисмӣ дар сатҳи база кор мекунад: ду сабти якхела бо
    формати гуногуни навишт («+992 44 600 61 61» ва «992446006161») ба як
    сатр меафтанд. Шакли барои корбар намоишшаванда дар ``ContactPhone``/
    ``ContactEmail`` (майдонҳои ``*_display``) нигоҳ дошта мешавад.

    Дар бораи ``document_reference``: ин ҷо ТАНҲО истинод/рақами ниқобпӯшидаи
    санад (масалан «passport ****1234») нигоҳ дошта мешавад — сурат ё нусхаи
    пурраи санад НЕ. Сабабҳо: (1) маълумоти шахсии ҳассос набояд дар ҷадвали
    асосии CRM, ки ҳар агент онро мехонад, паҳн шавад; (2) файлҳои санад ба
    ``files.FileObject`` бо иҷозати ҷудогонаи ``crm_attachment.view_confidential``
    гузошта мешаванд, то дидани онҳо алоҳида ҳисоб карда шавад; (3) нигоҳдории
    камтарини маълумот (data minimisation) — талаби қонунгузории маълумоти
    шахсӣ ва шарти ``personal_data_consent``.
    """

    class ContactType(models.TextChoices):
        PERSON = "person", "Person"
        COMPANY = "company", "Company"

    class Language(models.TextChoices):
        TG = "tg", "Tajik"
        RU = "ru", "Russian"
        EN = "en", "English"

    class Gender(models.TextChoices):
        MALE = "male", "Male"
        FEMALE = "female", "Female"
        UNSPECIFIED = "unspecified", "Unspecified"

    contact_type = models.CharField(
        max_length=16, choices=ContactType.choices, default=ContactType.PERSON
    )

    # --- шиносоӣ (identity) ---
    first_name = models.CharField(max_length=100, blank=True, default="")
    last_name = models.CharField(max_length=100, blank=True, default="")
    middle_name = models.CharField(max_length=100, blank=True, default="")
    #: Номи намоишӣ — дар service аз ном/насаб ё номи ташкилот сохта мешавад.
    display_name = models.CharField(max_length=255, blank=True, default="")
    organization_name = models.CharField(max_length=255, blank=True, default="")
    tax_id = models.CharField(max_length=64, blank=True, default="")
    registration_number = models.CharField(max_length=64, blank=True, default="")

    # --- тамос (contacts); шакли нормализатсияшуда ---
    primary_phone = models.CharField(max_length=32, blank=True, default="")
    secondary_phone = models.CharField(max_length=32, blank=True, default="")
    email = models.EmailField(max_length=254, blank=True, default="")
    preferred_language = models.CharField(
        max_length=2, choices=Language.choices, default=Language.TG
    )

    # --- ҷойгиршавӣ (location) ---
    country = models.CharField(max_length=100, blank=True, default="")
    region = models.CharField(max_length=100, blank=True, default="")
    city = models.CharField(max_length=100, blank=True, default="")
    district = models.CharField(max_length=100, blank=True, default="")
    address = models.CharField(max_length=512, blank=True, default="")

    # --- маълумоти шахсӣ (personal) ---
    birth_date = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=16, choices=Gender.choices, default=Gender.UNSPECIFIED)
    #: Танҳо истиноди ниқобпӯшида — ба docstring-и синф нигар.
    document_reference = models.CharField(max_length=128, blank=True, default="")
    notes = models.TextField(blank=True, default="")

    # --- ризоият (consent) ---
    marketing_consent = models.BooleanField(default=False)
    personal_data_consent = models.BooleanField(default=False)
    consent_source = models.CharField(max_length=64, blank=True, default="")
    consent_at = models.DateTimeField(null=True, blank=True)

    # --- ҳолати махсус ---
    is_vip = models.BooleanField(default=False)
    is_blacklisted = models.BooleanField(default=False)
    blacklist_reason = models.CharField(max_length=255, blank=True, default="")

    # --- масъулият ва аудит ---
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    is_active = models.BooleanField(default=True)
    archived_at = models.DateTimeField(null=True, blank=True, db_index=True)

    class Meta:
        db_table = "crm_contact"
        ordering = ["display_name", "-created_at"]
        constraints = [
            # Телефон/email танҳо ҳангоми пур будан ягона аст: сатрҳои холӣ
            # набояд якдигарро банд кунанд, бинобар ин constraint қисмӣ аст.
            models.UniqueConstraint(
                fields=["company", "primary_phone"],
                condition=models.Q(deleted_at__isnull=True) & ~models.Q(primary_phone=""),
                name="uq_crm_contact_company_phone",
            ),
            models.UniqueConstraint(
                fields=["company", "email"],
                condition=models.Q(deleted_at__isnull=True) & ~models.Q(email=""),
                name="uq_crm_contact_company_email",
            ),
            # *** РОЗИГИИ БЕ САНА РОЗИГӢ НЕСТ (Phase 14, W0-A) ***
            #
            # То ин ҷо сатри ``marketing_consent=True`` бо ``consent_at=NULL``
            # комилан имконпазир буд. Чор роҳи навиштани розигӣ (форма,
            # CRM API, API-и берунӣ, табдили lead) ҳар кадом ба таври ҷудогона
            # санаро мегузоштанд — ва танҳо se-и онҳо. Ҳар роҳи нав (воридот аз
            # CSV, автоматизатсия) метавонист онро фаромӯш кунад.
            #
            # Чаро сана ҲАТМИСТ: розигӣ мӯҳлат дорад ва бояд исбот шавад. Пас
            # аз шикояти «ман ҳеҷ гоҳ розӣ нашуда будам» ҷавоби «дар система
            # байрақи True ҳаст, вале кай ва аз куҷо — намедонем» ҳеҷ арзиши
            # ҳуқуқӣ надорад. Байрақи бе сана розигии БЕЭЪТИБОР аст, бинобар ин
            # он дар сатҳи БАЗА манъ карда мешавад, на дар serializer: маҳз
            # сатҳи база ягона қабатест, ки ҳеҷ роҳи нав онро убур карда
            # наметавонад.
            #
            # ``personal_data_consent`` қасдан ба ин маҳдудият ДОХИЛ НЕСТ: он
            # шарти коркарди маълумот аст ва ҳангоми сохтани контакт аз ҳар
            # манбаъ (аз ҷумла воридоти мерос) гузошта мешавад; ҳамон
            # сахтгирӣ дар ҳамон миграция маънои шикастани воридоти мавҷударо
            # дошт. Дарвозаи фиристодан танҳо ``marketing_consent``-ро мехонад.
            models.CheckConstraint(
                condition=models.Q(marketing_consent=False) | models.Q(consent_at__isnull=False),
                name="ck_crm_contact_marketing_consent_dated",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "display_name"]),
            models.Index(fields=["company", "assigned_to"]),
            models.Index(fields=["company", "city"]),
            models.Index(fields=["company", "is_vip"]),
            models.Index(fields=["company", "created_at"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/``: ``?updated_since=``
            # + тартиби курсорӣ ``(-updated_at, -id)``. Индекси ``created_at``-и
            # боло ин корро намекунад — сатри ТАҲРИРшуда ҷои худро дар он
            # намеғунҷонад ва мизоҷ тағйирро гум мекард.
            models.Index(fields=["company", "updated_at"], name="idx_contact_company_updated"),
        ]

    def __str__(self) -> str:
        return self.display_name or self.organization_name or str(self.id)

    @property
    def is_archived(self) -> bool:
        return self.archived_at is not None


class ContactPhone(TenantOwnedModel):
    """Телефони иловагии контакт: ҳам шакли нормализатсияшуда, ҳам намоишӣ."""

    class PhoneType(models.TextChoices):
        MOBILE = "mobile", "Mobile"
        HOME = "home", "Home"
        WORK = "work", "Work"
        OTHER = "other", "Other"

    contact = models.ForeignKey(CRMContact, on_delete=models.CASCADE, related_name="phones")
    #: Танҳо рақамҳо — калиди муқоиса ва ҷустуҷӯ.
    phone_normalized = models.CharField(max_length=32)
    #: Шакли барои корбар (бо қавс ва фосила).
    phone_display = models.CharField(max_length=64, blank=True, default="")
    phone_type = models.CharField(
        max_length=16, choices=PhoneType.choices, default=PhoneType.MOBILE
    )
    is_primary = models.BooleanField(default=False)
    is_verified = models.BooleanField(default=False)

    class Meta:
        db_table = "crm_contact_phone"
        ordering = ["-is_primary", "created_at"]
        constraints = [
            # Барои як контакт танҳо ЯК телефони асосӣ.
            models.UniqueConstraint(
                fields=["contact"],
                condition=models.Q(deleted_at__isnull=True, is_primary=True),
                name="uq_contact_phone_primary",
            ),
            models.UniqueConstraint(
                fields=["company", "phone_normalized"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_contact_phone_company_number",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "contact"]),
            models.Index(fields=["company", "phone_normalized"]),
        ]

    def __str__(self) -> str:
        return self.phone_display or self.phone_normalized


class ContactEmail(TenantOwnedModel):
    """Email-и иловагии контакт: шакли нормализатсияшуда + намоишӣ."""

    class EmailType(models.TextChoices):
        PERSONAL = "personal", "Personal"
        WORK = "work", "Work"
        OTHER = "other", "Other"

    contact = models.ForeignKey(CRMContact, on_delete=models.CASCADE, related_name="emails")
    #: Ҳарфи хурд — калиди муқоиса.
    email_normalized = models.EmailField(max_length=254)
    email_display = models.CharField(max_length=254, blank=True, default="")
    email_type = models.CharField(
        max_length=16, choices=EmailType.choices, default=EmailType.PERSONAL
    )
    is_primary = models.BooleanField(default=False)
    is_verified = models.BooleanField(default=False)

    class Meta:
        db_table = "crm_contact_email"
        ordering = ["-is_primary", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["contact"],
                condition=models.Q(deleted_at__isnull=True, is_primary=True),
                name="uq_contact_email_primary",
            ),
            models.UniqueConstraint(
                fields=["company", "email_normalized"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_contact_email_company_addr",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "contact"]),
            models.Index(fields=["company", "email_normalized"]),
        ]

    def __str__(self) -> str:
        return self.email_display or self.email_normalized


# --- Lead --------------------------------------------------------------------
class Lead(TenantOwnedModel, VersionedModel):
    """Дархости эҳтимолии харид — марҳилаи аввали қубури фурӯш.

    Талаботи муштарӣ (буҷа, масоҳат, ошёна, шумораи хона) ҳамчун ДОИРА нигоҳ
    дошта мешавад: ``*_min``/``*_max``. Дуруст будани доира дар сатҳи база бо
    ``CheckConstraint`` кафолат дода мешавад — ҳатто воридоти оммавӣ (import)
    доираи чаппа сохта наметавонад.
    """

    class Status(models.TextChoices):
        NEW = "new", "New"
        ASSIGNED = "assigned", "Assigned"
        CONTACTED = "contacted", "Contacted"
        QUALIFIED = "qualified", "Qualified"
        UNQUALIFIED = "unqualified", "Unqualified"
        CONVERTED = "converted", "Converted"
        LOST = "lost", "Lost"
        ARCHIVED = "archived", "Archived"

    class Temperature(models.TextChoices):
        COLD = "cold", "Cold"
        WARM = "warm", "Warm"
        HOT = "hot", "Hot"

    class PurchaseTimeline(models.TextChoices):
        IMMEDIATE = "immediate", "Immediate"
        ONE_TO_THREE = "1_3_months", "1-3 months"
        THREE_TO_SIX = "3_6_months", "3-6 months"
        SIX_TO_TWELVE = "6_12_months", "6-12 months"
        OVER_YEAR = "over_year", "Over a year"
        UNKNOWN = "unknown", "Unknown"

    class FinancingType(models.TextChoices):
        CASH = "cash", "Cash"
        INSTALLMENT = "installment", "Installment"
        MORTGAGE = "mortgage", "Mortgage"
        UNKNOWN = "unknown", "Unknown"

    Priority = CRMPriority

    contact = models.ForeignKey(CRMContact, on_delete=models.CASCADE, related_name="leads")
    title = models.CharField(max_length=255, blank=True, default="")
    source = models.ForeignKey(
        LeadSource, null=True, blank=True, on_delete=models.SET_NULL, related_name="leads"
    )
    source_detail = models.CharField(max_length=255, blank=True, default="")
    #: Истиноди кампания/UTM — танҳо матн, бе FK ба системаи маркетинг.
    campaign_reference = models.CharField(max_length=128, blank=True, default="")

    status = models.CharField(max_length=20, choices=Status.choices, default=Status.NEW)
    priority = models.CharField(
        max_length=16, choices=CRMPriority.choices, default=CRMPriority.NORMAL
    )
    temperature = models.CharField(
        max_length=16, choices=Temperature.choices, default=Temperature.WARM
    )

    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    team = models.ForeignKey(
        SalesTeam, null=True, blank=True, on_delete=models.SET_NULL, related_name="leads"
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    # --- буҷа; пул ҳамеша Decimal ---
    estimated_budget_min = models.DecimalField(
        max_digits=16, decimal_places=2, null=True, blank=True
    )
    estimated_budget_max = models.DecimalField(
        max_digits=16, decimal_places=2, null=True, blank=True
    )
    currency = models.CharField(max_length=3, default="TJS")

    # --- талаботи объект (preferences) ---
    preferred_project = models.ForeignKey(
        "projects.Project", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    preferred_unit_type = models.ForeignKey(
        "properties.UnitType", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    preferred_rooms_min = models.PositiveSmallIntegerField(null=True, blank=True)
    preferred_rooms_max = models.PositiveSmallIntegerField(null=True, blank=True)
    preferred_area_min = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    preferred_area_max = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    preferred_price_min = models.DecimalField(
        max_digits=16, decimal_places=2, null=True, blank=True
    )
    preferred_price_max = models.DecimalField(
        max_digits=16, decimal_places=2, null=True, blank=True
    )
    preferred_floor_min = models.IntegerField(null=True, blank=True)
    preferred_floor_max = models.IntegerField(null=True, blank=True)
    preferred_location = models.CharField(max_length=255, blank=True, default="")
    #: Рӯйхати кодҳои хусусият (``UnitFeatureDefinition.code``).
    preferred_features = models.JSONField(default=list, blank=True)
    purchase_timeline = models.CharField(
        max_length=20, choices=PurchaseTimeline.choices, default=PurchaseTimeline.UNKNOWN
    )
    financing_type = models.CharField(
        max_length=20, choices=FinancingType.choices, default=FinancingType.UNKNOWN
    )

    # --- ҷадвали вақт (timeline); ҳамеша timezone-aware ---
    first_contact_at = models.DateTimeField(null=True, blank=True)
    last_contact_at = models.DateTimeField(null=True, blank=True)
    next_follow_up_at = models.DateTimeField(null=True, blank=True)
    qualified_at = models.DateTimeField(null=True, blank=True)
    converted_at = models.DateTimeField(null=True, blank=True)
    lost_at = models.DateTimeField(null=True, blank=True)

    lost_reason = models.ForeignKey(
        LostReason, null=True, blank=True, on_delete=models.SET_NULL, related_name="leads"
    )
    lost_comment = models.CharField(max_length=512, blank=True, default="")
    #: Холи scoring (0..100) — дар service ҳисоб мешавад.
    score = models.PositiveSmallIntegerField(default=0)
    archived_at = models.DateTimeField(null=True, blank=True, db_index=True)

    class Meta:
        db_table = "crm_lead"
        ordering = ["-created_at"]
        constraints = [
            # Доираҳо: min <= max (танҳо агар ҳарду қимат дода шуда бошанд).
            models.CheckConstraint(
                condition=(
                    models.Q(estimated_budget_min__isnull=True)
                    | models.Q(estimated_budget_max__isnull=True)
                    | models.Q(estimated_budget_min__lte=models.F("estimated_budget_max"))
                ),
                name="ck_lead_budget_range",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(preferred_area_min__isnull=True)
                    | models.Q(preferred_area_max__isnull=True)
                    | models.Q(preferred_area_min__lte=models.F("preferred_area_max"))
                ),
                name="ck_lead_area_range",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(preferred_price_min__isnull=True)
                    | models.Q(preferred_price_max__isnull=True)
                    | models.Q(preferred_price_min__lte=models.F("preferred_price_max"))
                ),
                name="ck_lead_price_range",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(preferred_rooms_min__isnull=True)
                    | models.Q(preferred_rooms_max__isnull=True)
                    | models.Q(preferred_rooms_min__lte=models.F("preferred_rooms_max"))
                ),
                name="ck_lead_rooms_range",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(preferred_floor_min__isnull=True)
                    | models.Q(preferred_floor_max__isnull=True)
                    | models.Q(preferred_floor_min__lte=models.F("preferred_floor_max"))
                ),
                name="ck_lead_floor_range",
            ),
            # Пул ва масоҳат ҳеҷ гоҳ манфӣ намешавад.
            models.CheckConstraint(
                condition=(
                    models.Q(estimated_budget_min__isnull=True)
                    | models.Q(estimated_budget_min__gte=0)
                ),
                name="ck_lead_budget_min_nonneg",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(estimated_budget_max__isnull=True)
                    | models.Q(estimated_budget_max__gte=0)
                ),
                name="ck_lead_budget_max_nonneg",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(preferred_price_min__isnull=True)
                    | models.Q(preferred_price_min__gte=0)
                ),
                name="ck_lead_price_min_nonneg",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(preferred_price_max__isnull=True)
                    | models.Q(preferred_price_max__gte=0)
                ),
                name="ck_lead_price_max_nonneg",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(preferred_area_min__isnull=True) | models.Q(preferred_area_min__gte=0)
                ),
                name="ck_lead_area_min_nonneg",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(preferred_area_max__isnull=True) | models.Q(preferred_area_max__gte=0)
                ),
                name="ck_lead_area_max_nonneg",
            ),
            models.CheckConstraint(
                condition=models.Q(score__gte=0) & models.Q(score__lte=100),
                name="ck_lead_score_range",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "assigned_to", "status"]),
            models.Index(fields=["company", "source"]),
            models.Index(fields=["company", "next_follow_up_at"]),
            models.Index(fields=["company", "created_at"]),
            models.Index(fields=["company", "temperature"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/`` — ниг. ``CRMContact.Meta``.
            models.Index(fields=["company", "updated_at"], name="idx_lead_company_updated"),
        ]

    def __str__(self) -> str:
        return self.title or f"lead:{self.id}"

    @property
    def is_archived(self) -> bool:
        return self.archived_at is not None


class _CRMHistoryModel(_AppendOnlyModel):
    """Асоси абстрактии сабтҳои таърихи CRM (append-only).

    Ҳамон сохти ``UnitStatusHistory``-и Phase 2: гузариш (from -> to), сабаб,
    манба, metadata, иҷрокунанда ва ``row_version``-и пеш/баъд. ``version_*``
    имкон медиҳад, ки сабт бо optimistic locking мувофиқа карда шавад.
    """

    Source = CRMHistorySource

    from_status = models.CharField(max_length=32, blank=True, default="")
    to_status = models.CharField(max_length=32, blank=True, default="")
    reason = models.CharField(max_length=255, blank=True, default="")
    source = models.CharField(
        max_length=20, choices=CRMHistorySource.choices, default=CRMHistorySource.MANUAL
    )
    metadata = models.JSONField(default=dict, blank=True)
    #: Нақши иҷрокунанда дар лаҳзаи тағйирот (барои таърих).
    actor_role = models.CharField(max_length=64, blank=True, default="")
    version_before = models.PositiveIntegerField(null=True, blank=True)
    version_after = models.PositiveIntegerField(null=True, blank=True)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        abstract = True
        ordering = ["-created_at"]


class LeadStatusHistory(_CRMHistoryModel):
    """Сабти тағйирнопазири ҳар гузариши ҳолати lead."""

    lead = models.ForeignKey(Lead, on_delete=models.CASCADE, related_name="status_history")

    class Meta(_CRMHistoryModel.Meta):
        db_table = "crm_lead_status_history"
        indexes = [
            models.Index(fields=["company", "lead"]),
            models.Index(fields=["lead", "created_at"]),
            models.Index(fields=["company", "source"]),
        ]

    def __str__(self) -> str:
        return f"{self.lead_id}: {self.from_status}->{self.to_status}"


# --- Opportunity (deal) ------------------------------------------------------
class Opportunity(TenantOwnedModel, VersionedModel):
    """Deal — lead-и тасдиқшуда, ки бо марҳилаҳои pipeline пеш меравад.

    Як ``Lead`` танҳо ЯК ``Opportunity`` дошта метавонад. Ин дар сатҳи база бо
    unique constraint-и қисмӣ (``lead IS NOT NULL``) баста шудааст, то амали
    конверсия idempotent монад: агар дархост такрор шавад ё ду корбар ҳамзамон
    «convert» пахш кунанд, сатри дуюм бо ``IntegrityError`` рад мешавад ва
    service онро ба ҳамон deal-и мавҷуда бармегардонад.
    """

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        WON = "won", "Won"
        LOST = "lost", "Lost"
        CANCELLED = "cancelled", "Cancelled"
        ARCHIVED = "archived", "Archived"

    Priority = CRMPriority

    lead = models.ForeignKey(
        Lead, null=True, blank=True, on_delete=models.SET_NULL, related_name="opportunities"
    )
    contact = models.ForeignKey(CRMContact, on_delete=models.CASCADE, related_name="opportunities")
    title = models.CharField(max_length=255, blank=True, default="")
    stage = models.ForeignKey(DealStage, on_delete=models.PROTECT, related_name="opportunities")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN)
    priority = models.CharField(
        max_length=16, choices=CRMPriority.choices, default=CRMPriority.NORMAL
    )

    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    sales_team = models.ForeignKey(
        SalesTeam, null=True, blank=True, on_delete=models.SET_NULL, related_name="opportunities"
    )

    # --- пешбинии арзиш; пул ҳамеша Decimal ---
    estimated_value = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    expected_close_date = models.DateField(null=True, blank=True)
    probability_percent = models.PositiveSmallIntegerField(default=0)
    #: ``estimated_value * probability_percent / 100`` — дар service ҳисоб мешавад.
    weighted_value = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, default="TJS")

    primary_project = models.ForeignKey(
        "projects.Project", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    primary_unit = models.ForeignKey(
        "properties.Unit", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    # --- пешниҳоди нарх (offer) ---
    offered_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    discount_type = models.CharField(
        max_length=20, choices=DiscountType.choices, default=DiscountType.NONE
    )
    #: Фоиз (0..100) ё маблағи собит — вобаста ба ``discount_type``.
    discount_value = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    final_offered_price = models.DecimalField(
        max_digits=16, decimal_places=2, null=True, blank=True
    )

    next_action = models.CharField(max_length=255, blank=True, default="")
    next_action_at = models.DateTimeField(null=True, blank=True)
    won_at = models.DateTimeField(null=True, blank=True)
    lost_at = models.DateTimeField(null=True, blank=True)
    lost_reason = models.ForeignKey(
        LostReason, null=True, blank=True, on_delete=models.SET_NULL, related_name="opportunities"
    )
    lost_comment = models.CharField(max_length=512, blank=True, default="")
    #: Истиноди системаи берунӣ (шартнома/1C) ҳангоми mark-won.
    external_reference = models.CharField(max_length=128, blank=True, default="")
    #: Лаҳзаи вуруд ба марҳилаи ҷорӣ — барои ҳисоби «синну сол дар марҳила».
    stage_entered_at = models.DateTimeField(null=True, blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    archived_at = models.DateTimeField(null=True, blank=True, db_index=True)

    class Meta:
        db_table = "crm_opportunity"
        ordering = ["-created_at"]
        constraints = [
            # Конверсия idempotent: як lead -> як deal (сатрҳои нестшуда ҳисоб
            # намешаванд, то баъди soft-delete конверсияи нав имконпазир монад).
            models.UniqueConstraint(
                fields=["lead"],
                condition=models.Q(deleted_at__isnull=True, lead__isnull=False),
                name="uq_opportunity_lead",
            ),
            models.CheckConstraint(
                condition=models.Q(probability_percent__gte=0)
                & models.Q(probability_percent__lte=100),
                name="ck_opportunity_probability",
            ),
            models.CheckConstraint(
                condition=models.Q(estimated_value__isnull=True) | models.Q(estimated_value__gte=0),
                name="ck_opportunity_value_nonneg",
            ),
            models.CheckConstraint(
                condition=models.Q(weighted_value__isnull=True) | models.Q(weighted_value__gte=0),
                name="ck_opportunity_weighted_nonneg",
            ),
            models.CheckConstraint(
                condition=models.Q(offered_price__isnull=True) | models.Q(offered_price__gte=0),
                name="ck_opportunity_offered_nonneg",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(final_offered_price__isnull=True)
                    | models.Q(final_offered_price__gte=0)
                ),
                name="ck_opportunity_final_nonneg",
            ),
            models.CheckConstraint(
                condition=models.Q(discount_value__gte=0),
                name="ck_opportunity_discount_nonneg",
            ),
            # Тахфифи фоизӣ бояд дар ҳудуди 0..100 бошад.
            models.CheckConstraint(
                condition=(
                    ~models.Q(discount_type="percent")
                    | (models.Q(discount_value__gte=0) & models.Q(discount_value__lte=100))
                ),
                name="ck_opportunity_percent_range",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "stage"]),
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "assigned_to", "status"]),
            models.Index(fields=["company", "expected_close_date"]),
            models.Index(fields=["company", "stage_entered_at"]),
            # Синхронизатсияи инкременталии ``/api/ext/v1/`` — ниг. ``CRMContact.Meta``.
            models.Index(fields=["company", "updated_at"], name="idx_opp_company_updated"),
        ]

    def __str__(self) -> str:
        return self.title or f"deal:{self.id}"

    @property
    def is_archived(self) -> bool:
        return self.archived_at is not None


class OpportunityStageHistory(_CRMHistoryModel):
    """Сабти тағйирнопазири ҳар гузариши марҳила/ҳолати deal."""

    opportunity = models.ForeignKey(
        Opportunity, on_delete=models.CASCADE, related_name="stage_history"
    )
    from_stage = models.ForeignKey(
        DealStage, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    to_stage = models.ForeignKey(
        DealStage, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta(_CRMHistoryModel.Meta):
        db_table = "crm_opportunity_stage_history"
        indexes = [
            models.Index(fields=["company", "opportunity"]),
            models.Index(fields=["opportunity", "created_at"]),
            models.Index(fields=["company", "source"]),
        ]

    def __str__(self) -> str:
        return f"{self.opportunity_id}: {self.from_stage_id}->{self.to_stage_id}"


# --- Таваҷҷуҳ ба объект ------------------------------------------------------
class UnitInterest(TenantOwnedModel, VersionedModel):
    """Таваҷҷуҳи муштарӣ ба як объекти мушаххас.

    ``price_snapshot``/``unit_snapshot`` нархи пешниҳодшуда ва хусусиятҳои
    объектро дар лаҳзаи пешниҳод «мунҷамид» мекунанд: агар баъдтар нархи
    объект тағйир ёбад, он чи ба муштарӣ гуфта шуда буд гум намешавад.
    """

    class InterestLevel(models.TextChoices):
        VIEWED = "viewed", "Viewed"
        INTERESTED = "interested", "Interested"
        SHORTLISTED = "shortlisted", "Shortlisted"
        PREFERRED = "preferred", "Preferred"
        REJECTED = "rejected", "Rejected"

    lead = models.ForeignKey(
        Lead, null=True, blank=True, on_delete=models.CASCADE, related_name="unit_interests"
    )
    opportunity = models.ForeignKey(
        Opportunity, null=True, blank=True, on_delete=models.CASCADE, related_name="unit_interests"
    )
    contact = models.ForeignKey(CRMContact, on_delete=models.CASCADE, related_name="unit_interests")
    unit = models.ForeignKey(
        "properties.Unit", on_delete=models.CASCADE, related_name="crm_interests"
    )
    interest_level = models.CharField(
        max_length=20, choices=InterestLevel.choices, default=InterestLevel.INTERESTED
    )
    source = models.CharField(
        max_length=20, choices=CRMHistorySource.choices, default=CRMHistorySource.MANUAL
    )
    note = models.CharField(max_length=512, blank=True, default="")
    quoted_price = models.DecimalField(max_digits=16, decimal_places=2, null=True, blank=True)
    quoted_currency = models.CharField(max_length=3, default="TJS")
    price_snapshot = models.JSONField(default=dict, blank=True)
    unit_snapshot = models.JSONField(default=dict, blank=True)
    is_primary = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    rejected_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.CharField(max_length=255, blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "crm_unit_interest"
        ordering = ["-is_primary", "-created_at"]
        constraints = [
            # Дар як deal танҳо ЯК объекти асосӣ.
            models.UniqueConstraint(
                fields=["opportunity"],
                condition=models.Q(
                    deleted_at__isnull=True,
                    is_primary=True,
                    is_active=True,
                    opportunity__isnull=False,
                ),
                name="uq_unit_interest_primary",
            ),
            # Дар як deal ҳамон объект ду бори фаъол намешавад.
            models.UniqueConstraint(
                fields=["opportunity", "unit"],
                condition=models.Q(
                    deleted_at__isnull=True, is_active=True, opportunity__isnull=False
                ),
                name="uq_unit_interest_opp_unit",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "unit"]),
            models.Index(fields=["company", "opportunity"]),
            models.Index(fields=["company", "interest_level"]),
        ]

    def __str__(self) -> str:
        return f"interest:{self.unit_id}:{self.interest_level}"


class UnitInterestHistory(_CRMHistoryModel):
    """Сабти тағйирнопазири ҳар тағйири таваҷҷуҳ ба объект.

    Ҳамон базаи append-only-и ``LeadStatusHistory`` ва
    ``OpportunityStageHistory`` истифода мешавад, бинобар ин ``reason``,
    ``source``, ``metadata``, ``actor_role``, ``changed_by`` ва
    ``version_before``/``version_after`` дар ҳамаи ҷадвалҳои таърихи CRM як
    хеланд ва ҳисоботи муштарак онҳоро якхела мехонад.

    ``from_level``/``to_level`` номҳои домении ҳамин ҷадваланд. Майдонҳои
    умумии меросии ``from_status``/``to_status`` низ ҳамон қиматҳоро мегиранд:
    ҳисоботи «тамоми таърихи CRM» бо як номи майдон кор мекунад ва дар бораи
    сохти ҳар ҷадвал донистан лозим намешавад.

    ``from_is_primary``/``to_is_primary`` метавонанд ``NULL`` бошанд: дар сатри
    аввал (лаҳзаи сохтани таваҷҷуҳ) ҳолати «пеш аз» умуман вуҷуд надорад ва
    навиштани ``False`` маълумоти бардурӯғ медод.
    """

    unit_interest = models.ForeignKey(
        UnitInterest, on_delete=models.CASCADE, related_name="history"
    )
    from_level = models.CharField(max_length=20, blank=True, default="")
    to_level = models.CharField(max_length=20, blank=True, default="")
    from_is_primary = models.BooleanField(null=True, blank=True)
    to_is_primary = models.BooleanField(null=True, blank=True)

    class Meta(_CRMHistoryModel.Meta):
        db_table = "crm_unit_interest_history"
        indexes = [
            models.Index(fields=["company", "unit_interest"]),
            models.Index(fields=["unit_interest", "created_at"]),
            models.Index(fields=["company", "source"]),
        ]

    def __str__(self) -> str:
        return f"{self.unit_interest_id}: {self.from_level}->{self.to_level}"


# --- Фаъолият, ёддошт, намоиш ------------------------------------------------
class CRMActivity(TenantOwnedModel, VersionedModel):
    """Фаъолият: занг, вохӯрӣ, вазифа, ёддиҳонӣ ва ғ.

    Фаъолият метавонад ба контакт, lead, deal ё ба reservation пайваст бошад.
    Барои reservation ба ҷои ``ForeignKey`` майдони ``reservation_id`` (UUID)
    истифода мешавад: ``apps.reservations`` аз ``apps.crm`` вобаста аст (Ба
    ``crm.CRMContact``/``crm.Lead`` FK дорад), бинобар ин FK-и муқобил
    вобастагии ДАВРИИ байни app-ҳо ва migration-ҳо месохт. UUID + index
    ҳамон ҷустуҷӯро медиҳад, вале сарҳади app-ро вайрон намекунад;
    ягонагии истинод дар қабати service тафтиш мешавад.
    """

    class Status(models.TextChoices):
        PLANNED = "planned", "Planned"
        IN_PROGRESS = "in_progress", "In progress"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"
        MISSED = "missed", "Missed"

    Priority = CRMPriority

    contact = models.ForeignKey(
        CRMContact, null=True, blank=True, on_delete=models.CASCADE, related_name="activities"
    )
    lead = models.ForeignKey(
        Lead, null=True, blank=True, on_delete=models.CASCADE, related_name="activities"
    )
    opportunity = models.ForeignKey(
        Opportunity, null=True, blank=True, on_delete=models.CASCADE, related_name="activities"
    )
    #: Истиноди reservation бе FK — ба docstring-и синф нигар.
    reservation_id = models.UUIDField(null=True, blank=True, db_index=True)

    activity_type = models.ForeignKey(
        ActivityType, on_delete=models.PROTECT, related_name="activities"
    )
    subject = models.CharField(max_length=255, blank=True, default="")
    description = models.TextField(blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PLANNED)
    priority = models.CharField(
        max_length=16, choices=CRMPriority.choices, default=CRMPriority.NORMAL
    )

    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    scheduled_start = models.DateTimeField(null=True, blank=True)
    scheduled_end = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    outcome = models.CharField(max_length=512, blank=True, default="")
    next_action = models.CharField(max_length=255, blank=True, default="")
    next_action_at = models.DateTimeField(null=True, blank=True)
    location = models.CharField(max_length=255, blank=True, default="")
    meeting_link = models.URLField(max_length=512, blank=True, default="")
    external_reference = models.CharField(max_length=128, blank=True, default="")
    #: Танҳо иҷрокунанда ва идораи дорои ``crm_activity.view_private`` мебинад.
    is_private = models.BooleanField(default=False)
    #: Ёддиҳонӣ як бор фиристода мешавад — ин майдон idempotency медиҳад.
    reminder_sent_at = models.DateTimeField(null=True, blank=True)
    #: Лаҳзаи «мӯҳлат гузашт» тамға шудан — то job такрор кор накунад.
    overdue_marked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "crm_activity"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(scheduled_start__isnull=True)
                    | models.Q(scheduled_end__isnull=True)
                    | models.Q(scheduled_end__gte=models.F("scheduled_start"))
                ),
                name="ck_crm_activity_time_order",
            ),
            # Фаъолияти «беватан» намешавад: ҳадди ақал як пайванд лозим аст.
            models.CheckConstraint(
                condition=(
                    models.Q(contact__isnull=False)
                    | models.Q(lead__isnull=False)
                    | models.Q(opportunity__isnull=False)
                    | models.Q(reservation_id__isnull=False)
                ),
                name="ck_crm_activity_has_link",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "assigned_to", "status"]),
            models.Index(fields=["company", "scheduled_start"]),
            models.Index(fields=["company", "activity_type"]),
        ]

    def __str__(self) -> str:
        return self.subject or f"activity:{self.id}"


class CRMActivityHistory(_CRMHistoryModel):
    """Сабти тағйирнопазири ҳар гузариши ҳолати фаъолият.

    Ҳамон базаи append-only-и ``LeadStatusHistory``/``OpportunityStageHistory``
    истифода мешавад, бинобар ин ``from_status``/``to_status``, ``reason``,
    ``source``, ``metadata``, ``actor_role``, ``changed_by`` ва
    ``version_before``/``version_after`` дар ҳамаи ҷадвалҳои таърихи CRM як
    хеланд ва ҳисоботи муштарак онҳоро бо ЯК номи майдон мехонад.

    Ҷадвали ҷудогона (на майдони ``metadata``-и худи фаъолият) лозим аст, зеро
    ``CRMActivity`` сатри ТАҒЙИРЁБАНДА аст: ҳар навсозӣ ҳолати пешинаро пахш
    мекунад, ҳол он ки «кай ва чаро вохӯрӣ бекор шуд» маҳз он маълумотест, ки
    баъдтар дар баҳс лозим мешавад.
    """

    activity = models.ForeignKey(CRMActivity, on_delete=models.CASCADE, related_name="history")

    class Meta(_CRMHistoryModel.Meta):
        db_table = "crm_activity_history"
        indexes = [
            models.Index(fields=["company", "activity"]),
            models.Index(fields=["activity", "created_at"]),
            models.Index(fields=["company", "source"]),
        ]

    def __str__(self) -> str:
        return f"{self.activity_id}: {self.from_status}->{self.to_status}"


class CRMNote(TenantOwnedModel, VersionedModel):
    """Ёддошти матнӣ дар бораи контакт, lead, deal ё reservation — APPEND-ONLY.

    Ёддошт ҲЕҶ ГОҲ дар ҷои худ таҳрир намешавад. Таҳрир сатри НАВ месозад, ки
    бо ``supersedes`` ба сатри кӯҳна ишора мекунад, ва сатри кӯҳна
    ``is_current=False`` мешавад. Сабаб: ёддошти CRM далели муошират аст
    («ба муштарӣ ваъда додем, ки нарх намеафзояд»); агар матнро ҷои худ иваз
    кардан мумкин мебуд, ҳар баҳс бо мизоҷ ба «калимаи ман бар зидди калимаи ту»
    табдил меёфт. Занҷири ревизияҳо кӣ, кай ва чиро навишт нигоҳ медорад.

    ``is_current`` парчами сатри ОХИРИНи занҷир аст. Дар сатҳи база бо
    ``uq_crm_note_current_revision`` муҳофизат мешавад: як сатр наметавонад ду
    вориси ҷорӣ дошта бошад, яъне ду дархости ҳамзамони ``revise`` шохаи дуюм
    сохта наметавонанд — дуюмаш бо ``IntegrityError`` рад мешавад. Constraint
    қисмист (``deleted_at IS NULL``), то бойгонии soft ҷои занҷирро озод кунад.
    """

    # ``CRMContact`` аллакай майдони матнии ``notes`` дорад, бинобар ин номи
    # баръакс ``crm_notes`` аст — вагарна бархӯрди ном (fields.E302) мешавад.
    contact = models.ForeignKey(
        CRMContact, null=True, blank=True, on_delete=models.CASCADE, related_name="crm_notes"
    )
    lead = models.ForeignKey(
        Lead, null=True, blank=True, on_delete=models.CASCADE, related_name="notes"
    )
    opportunity = models.ForeignKey(
        Opportunity, null=True, blank=True, on_delete=models.CASCADE, related_name="notes"
    )
    #: Истиноди reservation бе FK — ҳамон сабаби ``CRMActivity``.
    reservation_id = models.UUIDField(null=True, blank=True, db_index=True)
    body = models.TextField()
    is_private = models.BooleanField(default=False)
    #: Сатри кӯҳнае, ки ин ревизия онро иваз мекунад (``NULL`` — сатри аввал).
    #:
    #: ``SET_NULL``, на ``PROTECT``: ёддоштҳо ба контакт/lead/deal бо ``CASCADE``
    #: баста шудаанд, бинобар ин ҳангоми нест шудани контакт тамоми занҷир дар
    #: як амал нест мешавад — бо ``PROTECT`` ҳамон амал бо ``ProtectedError``
    #: меафтод. Дар кори муқаррарӣ сатр ҳеҷ гоҳ ҳазфи сахт намешавад.
    supersedes = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.SET_NULL, related_name="revisions"
    )
    #: Оё ин сатр ревизияи ОХИРИНи занҷир аст — ниг. docstring-и синф.
    is_current = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "crm_note"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(contact__isnull=False)
                    | models.Q(lead__isnull=False)
                    | models.Q(opportunity__isnull=False)
                    | models.Q(reservation_id__isnull=False)
                ),
                name="ck_crm_note_has_link",
            ),
            # Дар як занҷир танҳо ЯК сатри ҷорӣ: як сатри кӯҳна наметавонад ду
            # вориси ``is_current`` дошта бошад. Ин ҳимояи охирини рақобат аст —
            # ду ``revise``-и ҳамзамон шохаи дуюм сохта наметавонанд.
            models.UniqueConstraint(
                fields=["supersedes"],
                condition=models.Q(
                    deleted_at__isnull=True, is_current=True, supersedes__isnull=False
                ),
                name="uq_crm_note_current_revision",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "contact"]),
            models.Index(fields=["company", "lead"]),
            models.Index(fields=["company", "opportunity"]),
            models.Index(fields=["company", "is_current"]),
        ]

    def __str__(self) -> str:
        return f"note:{self.id}"


class PropertyShowing(TenantOwnedModel, VersionedModel):
    """Намоиши объект ба муштарӣ (вохӯрии сайти сохтмон/хона)."""

    class Status(models.TextChoices):
        SCHEDULED = "scheduled", "Scheduled"
        CONFIRMED = "confirmed", "Confirmed"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"
        NO_SHOW = "no_show", "No show"
        RESCHEDULED = "rescheduled", "Rescheduled"

    contact = models.ForeignKey(CRMContact, on_delete=models.CASCADE, related_name="showings")
    lead = models.ForeignKey(
        Lead, null=True, blank=True, on_delete=models.SET_NULL, related_name="showings"
    )
    opportunity = models.ForeignKey(
        Opportunity, null=True, blank=True, on_delete=models.SET_NULL, related_name="showings"
    )
    unit = models.ForeignKey(
        "properties.Unit", on_delete=models.CASCADE, related_name="crm_showings"
    )
    scheduled_start = models.DateTimeField()
    scheduled_end = models.DateTimeField()
    assigned_agent = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.SCHEDULED)
    meeting_location = models.CharField(max_length=255, blank=True, default="")
    customer_comment = models.CharField(max_length=512, blank=True, default="")
    agent_comment = models.CharField(max_length=512, blank=True, default="")
    outcome = models.CharField(max_length=512, blank=True, default="")
    next_step = models.CharField(max_length=255, blank=True, default="")
    #: Ёддиҳонӣ як бор — idempotency барои job.
    reminder_sent_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "crm_property_showing"
        ordering = ["-scheduled_start"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(scheduled_end__gte=models.F("scheduled_start")),
                name="ck_showing_time_order",
            )
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "assigned_agent", "scheduled_start"]),
            models.Index(fields=["company", "unit"]),
            models.Index(fields=["company", "scheduled_start"]),
        ]

    def __str__(self) -> str:
        return f"showing:{self.unit_id}@{self.scheduled_start:%Y-%m-%d %H:%M}"


class ShowingStatusHistory(_CRMHistoryModel):
    """Сабти тағйирнопазири ҳар гузариши ҳолати намоиш.

    Ҳамон базаи append-only-и ``LeadStatusHistory``/``CRMActivityHistory``
    истифода мешавад, бинобар ин ``from_status``/``to_status``, ``reason``,
    ``source``, ``metadata``, ``actor_role``, ``changed_by`` ва
    ``version_before``/``version_after`` дар ҳамаи ҷадвалҳои таърихи CRM як
    хеланд ва ҳисоботи муштарак онҳоро бо ЯК номи майдон мехонад.

    Ҷадвали ҷудогона (на майдони ``metadata``-и худи намоиш) лозим аст, зеро
    ``PropertyShowing`` сатри ТАҒЙИРЁБАНДА аст: ҳар навсозӣ вақти пешинаро пахш
    мекунад, ҳол он ки маҳз «кай ва чанд бор вохӯрӣ кӯчид ва чаро мизоҷ наомад»
    маълумотест, ки талаботи марҳилаи deal ва баҳси баъдӣ ба он такя мекунад.
    """

    showing = models.ForeignKey(PropertyShowing, on_delete=models.CASCADE, related_name="history")

    class Meta(_CRMHistoryModel.Meta):
        db_table = "crm_showing_status_history"
        indexes = [
            models.Index(fields=["company", "showing"]),
            models.Index(fields=["showing", "created_at"]),
            models.Index(fields=["company", "source"]),
        ]

    def __str__(self) -> str:
        return f"{self.showing_id}: {self.from_status}->{self.to_status}"


# Замимаҳои CRM дар модули алоҳида зиндагӣ мекунанд; барои он ки Django онҳоро
# ҳангоми боркунии app бинад, модул бояд аз ин ҷо импорт шавад (ҳамон ҳиллаи
# ``apps/properties/models.py``; вобастагии даврӣ нест — attachment_models
# танҳо моделҳои ҳамин модулро мегирад).
from .attachment_models import *  # noqa: E402,F403

# Ҷадвали содироти CRM (``CRMExportJob``) низ дар модули алоҳида аст — ҳамон
# ҳилла; вобастагии даврӣ нест: export_models танҳо ба ``files``/``common``
# такя мекунад.
from .export_models import *  # noqa: E402,F403

# Ҷадвали воридоти CRM (``CRMImportJob``) — ҳамон ҳилла; вобастагии даврӣ
# нест: import_models танҳо ба ``files``/``common`` такя мекунад. Бе ин import
# makemigrations моделро намебинад ва migration-и DeleteModel-и бардурӯғ
# месохт.
from .import_models import CRMImportJob as CRMImportJob  # noqa: E402
