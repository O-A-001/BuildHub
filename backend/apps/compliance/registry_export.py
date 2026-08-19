"""Реестри ОШКОРи он чи ба архиви содирот меравад — домен ба домен.

*** ЧАРО РЕЕСТР, НА СКАНКУНИИ ХУДКОР ***

Дар система зиёда аз 300 модели tenant-owned ҳаст. Сканкунии худкори
``TenantOwnedModel.__subclasses__()`` дар назари аввал ҷолиб менамуд, вале се
чизро мешикаст: (а) ҳар модели НАВ хомӯшона ба архиви PII меафтод ва ҳеҷ кас
онро аз назар намегузаронд; (б) панҷ модел ``company`` доранд, вале аз
``TenantOwnedModel`` мерос НАМЕГИРАНД (``notifications.MarketingOptOut``,
``NotificationPreference``, ``audit.AuditEvent``) — сканкунӣ онҳоро гум мекард;
(в) сирру калид (``ApiKey.secret_hash``, ``WebhookEndpoint``) якҷоя бо ҳама чиз
содир мешуд.

Аз ин рӯ рӯйхат ДАСТӢ ва ошкор аст. Он чи дар архив НЕСТ низ ошкоро навишта
шудааст — ниг. ``EXCLUDED_NOTES`` ва ``README.txt``-и худи архив.

*** ИЗОЛЯТСИЯИ TENANT ***

Ҳар dataset ``company_path`` дорад (пешфарз ``"company"``) ва queryset ҲАМЕША
бо ``filter(**{company_path: company})`` маҳдуд мешавад. Ҳеҷ роҳи дигари
сохтани queryset вуҷуд надорад — ин ҷои асосии хатари ихроҷ аст, бинобар ин
он ЯК ҷо аст ва ``validate()`` ҳангоми оғози Django месанҷад, ки чунин роҳ дар
модел воқеан вуҷуд дорад.

*** ЧАРО ``values()``, НА ОБЪЕКТИ МОДЕЛ ***

``queryset.values(*columns)`` танҳо сутунҳои НОМБАРШУДАро мехонад. Бо объекти
модел ҳар ``property``-и тасодуфӣ (масалан ``CustomerProfile.email``, ки ба
``CRMContact`` мегузарад) метавонист майдони ҳассосро бе ном ба файл барорад.
Ин ҷо чунин чиз имконнопазир аст: сутун ё дар рӯйхат ҳаст, ё дар файл нест.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from importlib import import_module
from typing import Any

__all__ = [
    "COMPANY_DATASETS",
    "EXCLUDED_NOTES",
    "REDACTED_PLACEHOLDER",
    "USER_DATASETS",
    "Dataset",
    "datasets_for",
    "validate",
]

#: Қимате, ки ба ҷои майдони ҳассос навишта мешавад. Сутун МЕМОНАД (то
#: хонанда бидонад, ки чунин майдон вуҷуд дорад), вале қимат намеравад.
REDACTED_PLACEHOLDER = "***redacted***"


@dataclass(frozen=True)
class Dataset:
    """Як файли CSV дар архив.

    ``key``          — номи файл (``<key>.csv``) ва калид дар manifest;
    ``model_path``   — ``"apps.crm.models.CRMContact"``;
    ``company_path`` — роҳи ORM то ``Company`` (изолятсияи tenant);
    ``subject_path`` — роҳи ORM то корбар-соҳиб; танҳо барои scope-и ``user``;
    ``fields``       — сутунҳо; ``()`` маънои «ҳамаи сутунҳои конкретӣ»;
    ``exclude``      — сутунҳое, ки аз рӯйхати худкор мебароянд;
    ``redact``       — сутунҳое, ки МЕМОНАНД, вале қиматашон ``***`` мешавад.
    """

    key: str
    title: str
    model_path: str
    company_path: str = "company"
    subject_path: str = ""
    fields: tuple[str, ...] = ()
    exclude: frozenset[str] = field(default_factory=frozenset)
    redact: frozenset[str] = field(default_factory=frozenset)
    #: Сатрҳои soft-delete-шуда низ дохил шаванд? Пешфарз НЕ: содирот
    #: «маълумоти ман» аст, на «сабади партови ман».
    include_deleted: bool = False

    def model(self) -> Any:
        module_path, _, class_name = self.model_path.rpartition(".")
        return getattr(import_module(module_path), class_name)

    def columns(self) -> list[str]:
        """Рӯйхати ниҳоии сутунҳо — устувор ва такроршаванда."""
        if self.fields:
            return list(self.fields)
        model = self.model()
        names = [f.attname for f in model._meta.concrete_fields]
        return [name for name in names if name not in self.exclude]

    def redacted_columns(self) -> frozenset[str]:
        """Сутунҳое, ки қиматашон ба ``***`` иваз мешавад.

        Ба рӯйхати худи dataset рӯйхати УМУМИИ ``_ALWAYS_REDACT`` илова
        мешавад: майдони номаш ``token_hash``/``secret_hash``/``ip_hash`` дар
        ҳар модел ҳамон маънои якхеларо дорад ва набояд ба ёд овардани
        барномасоз вобаста бошад.
        """
        columns = set(self.columns())
        return frozenset(self.redact | (_ALWAYS_REDACT & columns))


def _d(key: str, title: str, model_path: str, **kwargs: Any) -> Dataset:
    """Кӯтоҳнавис — рӯйхати поён бе он хонданашаванда мешуд."""
    return Dataset(key=key, title=title, model_path=model_path, **kwargs)


#: Сутунҳои ҳассос, ки дар ҲАР dataset ниқоб мешаванд, агар вуҷуд дошта бошанд.
#: Ниқоб, на хориҷ: хонанда бояд бидонад, ки чунин майдон дар система ҳаст.
_ALWAYS_REDACT = frozenset({"token_hash", "secret_hash", "ip_hash", "fingerprint", "password"})


# =============================================================================
# Содироти МАЪЛУМОТИ ШИРКАТ (``scope=company``)
# =============================================================================
COMPANY_DATASETS: tuple[Dataset, ...] = (
    # --- профил ва сохтори ташкилӣ ---
    _d("company", "Профили ширкат", "apps.companies.models.Company", company_path="pk"),
    _d("branches", "Филиалҳо", "apps.companies.models.Branch"),
    _d(
        "memberships",
        "Аъзоён (кормандон ва муштариёни портал)",
        "apps.memberships.models.Membership",
        fields=(
            "id",
            "user_id",
            "user__email",
            "user__first_name",
            "user__last_name",
            "branch_id",
            "status",
            "member_type",
            "job_title",
            "invited_by_id",
            "joined_at",
            "suspended_at",
            "created_at",
        ),
    ),
    _d(
        "invitations",
        "Даъватномаҳо",
        "apps.memberships.models.Invitation",
        redact=frozenset({"token_hash"}),
    ),
    # --- амволи ғайриманқул ---
    _d("projects", "Лоиҳаҳо", "apps.projects.models.Project"),
    _d("buildings", "Биноҳо", "apps.properties.models.Building"),
    _d("units", "Объектҳо (квартираҳо)", "apps.properties.models.Unit"),
    # --- CRM ---
    _d("crm_contacts", "Контактҳои CRM", "apps.crm.models.CRMContact"),
    _d("crm_leads", "Lead-ҳо", "apps.crm.models.Lead"),
    _d("crm_opportunities", "Deal-ҳо", "apps.crm.models.Opportunity"),
    _d("crm_activities", "Фаъолиятҳои CRM", "apps.crm.models.CRMActivity"),
    _d("crm_showings", "Намоишҳои объект", "apps.crm.models.PropertyShowing"),
    _d("reservations", "Бандҳои объект", "apps.reservations.models.Reservation"),
    # --- портали муштарӣ ---
    _d("customers", "Профилҳои муштарии портал", "apps.portal.models_customer.CustomerProfile"),
    _d(
        "customer_contracts",
        "Шартномаҳои муштарӣ",
        "apps.portal.models_contract.CustomerContract",
    ),
    _d(
        "installment_plans",
        "Нақшаҳои қистҳо",
        "apps.portal.models_installment.InstallmentPlan",
    ),
    _d("customer_payments", "Пардохтҳои муштарӣ", "apps.portal.models_payment.CustomerPayment"),
    _d("customer_requests", "Дархостҳои муштарӣ", "apps.portal.models_request.CustomerRequest"),
    # --- қувваи корӣ ---
    _d("workers", "Кормандон", "apps.workforce.models_worker.WorkerProfile"),
    _d("worker_timesheets", "Varaqaҳои корвақт", "apps.workforce.models_time.Timesheet"),
    _d(
        "attendance",
        "Ҳозирӣ",
        "apps.workforce.models_attendance.AttendanceRecord",
    ),
    # --- таъминот ва анбор ---
    _d("suppliers", "Таъминкунандагон", "apps.procurement.models_suppliers.Supplier"),
    _d(
        "purchase_orders",
        "Фармоишҳои харид",
        "apps.procurement.models_orders.PurchaseOrder",
    ),
    _d("materials", "Маводҳо", "apps.warehouse.models_catalog.Material"),
    _d("warehouses", "Анборҳо", "apps.warehouse.models_stock.Warehouse"),
    _d("stock_items", "Бақияи анбор", "apps.warehouse.models_stock.StockItem"),
    _d("equipment", "Таҷҳизот", "apps.equipment.models_equipment.Equipment"),
    # --- сохтмон ---
    _d("construction_tasks", "Вазифаҳои сохтмон", "apps.construction.models_task.ConstructionTask"),
    _d(
        "construction_documents",
        "Ҳуҷҷатҳои сохтмон",
        "apps.construction.models_document.ConstructionDocument",
    ),
    _d(
        "daily_reports",
        "Ҳисоботи ҳаррӯзаи объект",
        "apps.construction.models_daily.DailySiteReport",
    ),
    # --- молия ---
    _d("finance_contracts", "Шартномаҳои лоиҳа", "apps.finance.models_contract.ProjectContract"),
    _d(
        "vendor_invoices", "Ҳисобномаҳои таъминкунанда", "apps.finance.models_invoice.VendorInvoice"
    ),
    _d("finance_payments", "Пардохтҳо", "apps.finance.models_invoice.PaymentRecord"),
    _d("budgets", "Буҷетҳо", "apps.finance.models_budget.ProjectBudget"),
    _d(
        "cost_transactions",
        "Транзаксияҳои хароҷот",
        "apps.finance.models_cost.ProjectCostTransaction",
    ),
    # --- вебсайти оммавӣ ---
    _d(
        "public_inquiries",
        "Муроҷиатҳои вебсайти оммавӣ",
        "apps.public_site.models_inquiry.PublicInquiry",
    ),
    # --- обунаи SaaS (BuildHub → ширкат) ---
    _d(
        "billing_invoices", "Ҳисобномаҳои обуна", "apps.subscriptions.models_billing.BillingInvoice"
    ),
    _d("billing_payments", "Пардохтҳои обуна", "apps.subscriptions.models_billing.BillingPayment"),
    # --- метаданнаи файлҳо (БЕ худи байтҳо — ниг. EXCLUDED_NOTES) ---
    _d(
        "files",
        "Метаданнаи файлҳо (бе мазмун)",
        "apps.files.models.FileObject",
        exclude=frozenset({"object_key", "bucket"}),
    ),
)


# =============================================================================
# Содироти МАЪЛУМОТИ ШАХСИИ ЯК КОРБАР (``scope=user``, DSAR)
# =============================================================================
#
# 【ЧАРО ИН РӮЙХАТ ХЕЛЕ КӮТОҲТАР АСТ】DSAR «маълумоти ШАХСИИ ман» аст, на
# «ҳар сатре, ки ман сохтам». Сатри CRM, ки корбар сохт, маълумоти шахсии
# МУШТАРӢ мебошад ва моли ШИРКАТ аст — он ба содироти ширкат меравад, на ба
# DSAR-и корманд. Илова кардани он ҳам ҳаҷмро таркиш медод, ҳам ба корманд
# нусхаи базаи муштариёнро медод.
USER_DATASETS: tuple[Dataset, ...] = (
    _d(
        "account",
        "Ҳисоби корбар",
        "apps.accounts.models.User",
        company_path="",  # модели ГЛОБАЛӢ — ниг. эзоҳи `_subject_queryset`
        subject_path="pk",
        fields=(
            "id",
            "email",
            "phone",
            "first_name",
            "last_name",
            "preferred_language",
            "timezone",
            "is_active",
            "email_verified_at",
            "phone_verified_at",
            "last_login",
            "created_at",
        ),
    ),
    _d(
        "membership",
        "Узвияти ман дар ин ширкат",
        "apps.memberships.models.Membership",
        subject_path="user",
    ),
    _d(
        "worker_profile",
        "Профили кормандии ман",
        "apps.workforce.models_worker.WorkerProfile",
        subject_path="user",
    ),
    _d(
        "customer_profile",
        "Профили муштарии ман",
        "apps.portal.models_customer.CustomerProfile",
        subject_path="user",
    ),
    _d(
        "notifications",
        "Огоҳиномаҳои ман",
        "apps.notifications.models.Notification",
        subject_path="recipient",
    ),
    _d(
        "notification_preferences",
        "Танзимоти огоҳиномаи ман",
        "apps.notifications.models.NotificationPreference",
        subject_path="user",
    ),
    _d(
        "audit_events",
        "Амалҳои ман дар журнали аудит",
        "apps.audit.models.AuditEvent",
        subject_path="actor",
    ),
)


#: Он чи дар архив НЕСТ ва ЧАРО. Ин матн айнан ба ``README.txt``-и архив ва ба
#: ``manifest.json`` меравад — «набудан»-и хомӯшона қабул нест.
EXCLUDED_NOTES: dict[str, str] = {
    "file_contents": (
        "Худи файлҳо (расм, PDF, скан) дар архив НЕСТАНД — танҳо метаданнаи "
        "онҳо (ном, андоза, навъ, сана). Онҳоро аз API-и файлҳо бо ҳуқуқи "
        "муқаррарӣ бор кардан мумкин аст."
    ),
    "secrets": (
        "Калидҳои API, сирри webhook, hash-и токени даъватнома ва танзимоти "
        "интегратсия содир НАМЕШАВАНД. Онҳо ба маълумоти шумо тааллуқ доранд, "
        "вале нусхаи онҳо дар як архиви қобили интиқол хатари амниятист."
    ),
    # 【ЧАРО МАТН ДАҚИҚ ШУД】Шакли пештара ба корбар мегуфт, ки журналро
    # «тавассути API-и /audit/ бо филтри давра» гирифтан мумкин аст. Ҳарду
    # ҷузъ нодуруст буданд: роҳ /api/v1/audit-events/ аст ва филтри сана
    # УМУМАН вуҷуд надошт. Ин матн айнан ба README.txt-и архиви DSAR меравад,
    # яъне ваъдаи иҷронашаванда ба корбар ҳамчун ҳуҷҷати расмӣ мерасид.
    # Ҳоло ``apps/audit/filters.py`` ``occurred_after``/``occurred_before``
    # дорад ва ҳар се ҷузъи ин ҷумла санҷиданашаванда нест.
    "audit_log": (
        "Журнали пурраи аудити ширкат дар содироти ширкат нест — он метавонад "
        "миллионҳо сатр бошад. Онро тавассути GET /api/v1/audit-events/ бо "
        "иҷозати `audit.view` гирифтан мумкин аст; давра бо параметрҳои "
        "`occurred_after` ва `occurred_before` (ISO-8601) маҳдуд мешавад. "
        "Дар DSAR-и корбар танҳо амалҳои ХУДИ ӯ ҳастанд."
    ),
    "other_tenants": ("Ҳеҷ сатре аз ширкати дигар. Ҳар пурсиш бо филтри ширкат маҳдуд аст."),
    "user_sessions": (
        "Сессияҳо ва дастгоҳҳои корбар дар DSAR нестанд: онҳо ба ҳисоби ГЛОБАЛИИ "
        "корбар тааллуқ доранд ва метавонанд фаъолияти ӯро дар ширкати ДИГАР "
        "ошкор кунанд."
    ),
    "derived_analytics": (
        "Ҷамъбастҳои ҳисобшаванда (KPI, snapshot-и аналитика, кэш) содир "
        "намешаванд — онҳо аз ҳамон сатрҳои хоми боло аз нав ҳисоб мешаванд."
    ),
}


def datasets_for(scope: str) -> tuple[Dataset, ...]:
    """Реестри dataset-ҳо барои scope-и додашуда."""
    from .models import ExportScope

    return USER_DATASETS if scope == ExportScope.USER else COMPANY_DATASETS


def validate() -> None:
    """Инвариантҳои реестрро ҳангоми оғози Django месанҷад (fail fast).

    Се чиз санҷида мешавад ва ҳар кадоме хатои ВАҚТИ DEPLOY медиҳад, на 500-и
    корбари зинда:

    1. модел воқеан вуҷуд дорад ва import мешавад;
    2. ҳар сутуни ошкоро номбаршуда дар модел ҳаст (роҳи ``__`` низ);
    3. ``company_path``/``subject_path`` роҳи ВОҚЕИИ ORM аст — маҳз ин
       изолятсияи tenant-ро сохторӣ мекунад, на бо диққати барномасоз.
    """
    from django.core.exceptions import FieldError

    seen: set[str] = set()
    for scope_name, datasets in (("company", COMPANY_DATASETS), ("user", USER_DATASETS)):
        for dataset in datasets:
            tag = f"{scope_name}:{dataset.key}"
            if tag in seen:
                raise ValueError(f"compliance: калиди такрории dataset — {tag}")
            seen.add(tag)
            model = dataset.model()
            queryset = model._default_manager.all()
            columns = dataset.columns()
            if not columns:
                raise ValueError(f"compliance: dataset бе сутун — {tag}")
            try:
                queryset.values(*columns)
            except (FieldError, ValueError) as exc:
                raise ValueError(f"compliance: сутуни номаълум дар {tag}: {exc}") from exc
            for path_name in ("company_path", "subject_path"):
                path = getattr(dataset, path_name)
                if not path:
                    continue
                try:
                    queryset.filter(**{path: None})
                except (FieldError, ValueError) as exc:
                    raise ValueError(
                        f"compliance: {path_name}={path!r} дар {tag} роҳи ORM нест: {exc}"
                    ) from exc
