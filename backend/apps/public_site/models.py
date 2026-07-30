"""Моделҳои вебсайти оммавии ширкат (Phase 4.1, қарордоди §4).

Се модел:

* ``PublicSiteSettings`` — OneToOne ба ``Company``: мазмун, брендинг, тема,
  локалҳо, SEO ва парчамҳои feature. Versioned (``row_version``) — ҳар PATCH
  бо ``expected_version`` меояд.
* ``CompanyDomain`` — домейнҳои сайти оммавӣ (subdomain/path/custom) бо давраи
  ҳаёти verification. ``verification_token`` ҲЕҶ ГОҲ ба API ё log намебарояд.
* ``PublicNavigationItem`` — менюи сайти оммавӣ, умқ ≤2, роҳҳо аз allowlist,
  URL-и беруна танҳо http/https.

ҲЕҶ сайт худкор publish намешавад: ҳолати пешфарз ``draft`` аст ва танҳо
``services.publish_site`` (бо валидатсияи пурра) онро ``published`` мекунад.
"""

from __future__ import annotations

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models

from apps.common.models import TenantOwnedModel, TimeStampedModel, UUIDModel, VersionedModel

from . import validators


def default_supported_locales() -> list[str]:
    """Пешфарзи ``supported_locales`` — ҳамаи се забони platform."""
    return list(validators.ALLOWED_LOCALES)


class PublicSiteSettings(UUIDModel, TimeStampedModel, VersionedModel):
    """Танзимоти сайти оммавии ЯК ширкат (OneToOne).

    Сатр lazy сохта мешавад (``services.ensure_site_settings``) ва то publish
    ҳеҷ чизро ба оммa намекушояд. Soft-delete надорад: давраи ҳаёт пурра бо
    ``status`` ва ``is_enabled`` идора мешавад.
    """

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        READY = "ready", "Ready"
        PUBLISHED = "published", "Published"
        UNPUBLISHED = "unpublished", "Unpublished"
        DISABLED = "disabled", "Disabled"

    class HeaderStyle(models.TextChoices):
        DEFAULT = "default", "Default"
        CENTERED = "centered", "Centered"
        MINIMAL = "minimal", "Minimal"
        TRANSPARENT = "transparent", "Transparent"

    class FooterStyle(models.TextChoices):
        DEFAULT = "default", "Default"
        MINIMAL = "minimal", "Minimal"
        EXPANDED = "expanded", "Expanded"

    company = models.OneToOneField(
        "companies.Company", on_delete=models.CASCADE, related_name="public_site"
    )

    # --- давраи ҳаёт ---------------------------------------------------------
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    #: ``False`` — сайт пурра хомӯш аст (public 404), новобаста аз ``status``.
    is_enabled = models.BooleanField(default=True)
    published_at = models.DateTimeField(null=True, blank=True)

    # --- мазмун --------------------------------------------------------------
    site_name = models.CharField(max_length=255, blank=True, default="")
    tagline = models.CharField(max_length=255, blank=True, default="")
    description = models.TextField(blank=True, default="")

    # --- identifier-ҳои оммавӣ ----------------------------------------------
    #: Subdomain-и platform (``<sub>.<base>``); холӣ = ҳанӯз интихоб нашудааст.
    subdomain = models.CharField(
        max_length=63, blank=True, default="", validators=[validators.validate_subdomain]
    )
    #: Slug-и route-и ``/c/<slug>``; пешфарз аз ``company.slug`` пур мешавад.
    path_slug = models.SlugField(max_length=63, blank=True, default="")

    # --- контактҳо -----------------------------------------------------------
    contact_phone = models.CharField(max_length=32, blank=True, default="")
    contact_email = models.EmailField(blank=True, default="")
    whatsapp = models.CharField(max_length=32, blank=True, default="")
    telegram = models.CharField(max_length=64, blank=True, default="")
    instagram = models.CharField(
        max_length=255, blank=True, default="", validators=[validators.validate_external_url]
    )
    facebook = models.CharField(
        max_length=255, blank=True, default="", validators=[validators.validate_external_url]
    )
    youtube = models.CharField(
        max_length=255, blank=True, default="", validators=[validators.validate_external_url]
    )
    address = models.CharField(max_length=512, blank=True, default="")
    map_lat = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    map_lng = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    # --- тема ----------------------------------------------------------------
    primary_color = models.CharField(
        max_length=7, default="#1D4ED8", validators=[validators.validate_hex_color]
    )
    secondary_color = models.CharField(
        max_length=7, default="#0F172A", validators=[validators.validate_hex_color]
    )
    accent_color = models.CharField(
        max_length=7, default="#F59E0B", validators=[validators.validate_hex_color]
    )
    background_color = models.CharField(
        max_length=7, default="#FFFFFF", validators=[validators.validate_hex_color]
    )
    surface_color = models.CharField(
        max_length=7, default="#F8FAFC", validators=[validators.validate_hex_color]
    )
    text_color = models.CharField(
        max_length=7, default="#0F172A", validators=[validators.validate_hex_color]
    )
    heading_font = models.CharField(
        max_length=64, default="Inter", validators=[validators.validate_font]
    )
    body_font = models.CharField(
        max_length=64, default="Inter", validators=[validators.validate_font]
    )
    header_style = models.CharField(
        max_length=20, choices=HeaderStyle.choices, default=HeaderStyle.DEFAULT
    )
    footer_style = models.CharField(
        max_length=20, choices=FooterStyle.choices, default=FooterStyle.DEFAULT
    )

    # --- локалҳо -------------------------------------------------------------
    default_locale = models.CharField(max_length=2, default="tg")
    supported_locales = models.JSONField(
        default=default_supported_locales, validators=[validators.validate_supported_locales]
    )

    # --- feature-ҳо (ҳамаи пешфарзҳо False — сайт «холӣ» оғоз мешавад) -------
    feature_projects = models.BooleanField(default=False)
    feature_apartments = models.BooleanField(default=False)
    feature_favorites = models.BooleanField(default=False)
    feature_compare = models.BooleanField(default=False)
    feature_reservations = models.BooleanField(default=False)
    feature_mortgage = models.BooleanField(default=False)
    feature_map = models.BooleanField(default=False)
    feature_blog = models.BooleanField(default=False)
    feature_promotions = models.BooleanField(default=False)
    feature_contact_form = models.BooleanField(default=False)

    # --- SEO / analytics -----------------------------------------------------
    seo_title = models.CharField(max_length=255, blank=True, default="")
    seo_description = models.CharField(max_length=320, blank=True, default="")
    seo_keywords = models.CharField(max_length=512, blank=True, default="")
    robots_index = models.BooleanField(default=True)
    robots_follow = models.BooleanField(default=True)
    analytics = models.JSONField(
        null=True, blank=True, default=None, validators=[validators.validate_analytics]
    )

    # --- брендинг (файлҳо — танҳо медиаи ҒАЙРИМАХФИИ ҳамин ширкат) -----------
    logo = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    logo_dark = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    favicon = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    og_image = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "public_site_settings"
        verbose_name_plural = "public site settings"
        constraints = [
            # Subdomain дар МИҚЁСИ platform ягона аст; сатри бе subdomain озод.
            models.UniqueConstraint(
                fields=["subdomain"],
                condition=~models.Q(subdomain=""),
                name="uq_public_site_subdomain",
            ),
            # ``path_slug`` низ ягона аст: пешфарзаш ``company.slug`` (unique)
            # аст, вале қимати дастӣ ҳам набояд бо ширкати дигар бархӯрад.
            models.UniqueConstraint(
                fields=["path_slug"],
                condition=~models.Q(path_slug=""),
                name="uq_public_site_path_slug",
            ),
        ]

    def __str__(self) -> str:
        return f"public-site:{self.company_id}:{self.status}"

    @property
    def features(self) -> dict[str, bool]:
        """Ҳамаи парчамҳои feature дар шакли bootstrap (§5) — калид: bool."""
        return {key: bool(getattr(self, f"feature_{key}")) for key in validators.FEATURE_KEYS}

    @property
    def is_public(self) -> bool:
        """Оё сайт ҳоло ба омма дастрас аст (бе назардошти ҳолати ширкат)."""
        return self.is_enabled and self.status == self.Status.PUBLISHED

    def clean(self) -> None:
        """Инвариантҳои байнимайдонӣ, ки validator-и як майдон дида наметавонад.

        ``validate_supported_locales`` ин ҷо ОШКОРО даъват мешавад: Django
        validator-ҳои майдонро барои қимати «холӣ» (аз ҷумла ``[]``) skip
        мекунад, вале рӯйхати холии локалҳо маҳз ҳамон ҳолатест, ки бояд рад
        шавад.
        """
        super().clean()
        errors: dict[str, list[str]] = {}
        try:
            validators.validate_supported_locales(self.supported_locales)
        except DjangoValidationError as exc:
            errors.setdefault("supported_locales", []).extend(exc.messages)
        if self.default_locale not in validators.ALLOWED_LOCALES:
            errors.setdefault("default_locale", []).append("Локали пешфарз нодуруст аст.")
        elif (
            isinstance(self.supported_locales, list)
            and self.supported_locales
            and self.default_locale not in self.supported_locales
        ):
            errors.setdefault("default_locale", []).append(
                "Локали пешфарз бояд дар supported_locales бошад."
            )
        if errors:
            raise DjangoValidationError(errors)


class CompanyDomain(TenantOwnedModel):
    """Домейни сайти оммавии ширкат бо давраи ҳаёти verification.

    ``verification_token`` бо ``secrets`` сохта мешавад ва танҳо дар қабати
    дохилӣ (Django admin/DB) дида мешавад — ҳеҷ serializer ва ҳеҷ log онро
    намебарорад. Тасдиқ қадами ДАСТӢ тавассути manage API аст (муқоисаи token),
    бе ягон DNS-и қалбакӣ.
    """

    class DomainType(models.TextChoices):
        SUBDOMAIN = "subdomain", "Subdomain"
        PATH = "path", "Path"
        CUSTOM = "custom", "Custom"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        VERIFIED = "verified", "Verified"
        ACTIVE = "active", "Active"
        FAILED = "failed", "Failed"
        DISABLED = "disabled", "Disabled"

    domain = models.CharField(max_length=253, validators=[validators.validate_domain_name])
    domain_type = models.CharField(
        max_length=20, choices=DomainType.choices, default=DomainType.CUSTOM
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    verification_token = models.CharField(max_length=64, blank=True, default="", editable=False)
    verified_at = models.DateTimeField(null=True, blank=True)
    is_primary = models.BooleanField(default=False)

    class Meta:
        db_table = "public_site_company_domain"
        ordering = ["domain"]
        constraints = [
            models.UniqueConstraint(
                fields=["domain"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_public_domain_name",
            ),
            models.UniqueConstraint(
                fields=["company"],
                condition=models.Q(is_primary=True, deleted_at__isnull=True),
                name="uq_public_domain_primary_per_company",
            ),
        ]
        indexes = [models.Index(fields=["company", "status"])]

    def __str__(self) -> str:
        return f"{self.domain} ({self.status})"


class PublicNavigationItem(TenantOwnedModel):
    """Банди менюи сайти оммавӣ.

    Умқ ҳадди аксар 2 аст: банд ё решагӣ аст, ё фарзанди банди решагӣ. Ин
    инвариант ҳам занҷири (cycle)-ро имконнопазир мекунад: волид ҳатман
    ``parent IS NULL`` дорад, бинобар ин ҳеҷ банд наметавонад ба воситаи
    фарзандаш ба худ баргардад.
    """

    class DestinationType(models.TextChoices):
        ROUTE = "route", "Route"
        EXTERNAL = "external", "External"

    settings = models.ForeignKey(
        PublicSiteSettings, on_delete=models.CASCADE, related_name="navigation_items"
    )
    label_tg = models.CharField(max_length=100, blank=True, default="")
    label_ru = models.CharField(max_length=100, blank=True, default="")
    label_en = models.CharField(max_length=100, blank=True, default="")
    destination_type = models.CharField(
        max_length=20, choices=DestinationType.choices, default=DestinationType.ROUTE
    )
    route = models.CharField(max_length=32, blank=True, default="")
    external_url = models.CharField(max_length=500, blank=True, default="")
    parent = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.CASCADE, related_name="children"
    )
    order = models.PositiveIntegerField(default=0)
    is_visible = models.BooleanField(default=True)
    open_in_new_tab = models.BooleanField(default=False)
    #: Банд танҳо вақте нишон дода мешавад, ки feature-и мувофиқ фаъол бошад.
    required_feature = models.CharField(max_length=32, blank=True, default="")

    class Meta:
        db_table = "public_site_navigation_item"
        ordering = ["order", "created_at"]
        indexes = [models.Index(fields=["settings", "parent", "order"])]

    def __str__(self) -> str:
        return f"nav:{self.label_tg or self.label_ru or self.label_en or self.route}"

    def clean(self) -> None:
        """Ҳамаи қоидаҳои сохтории банди меню дар ЯК ҷо."""
        super().clean()
        errors: dict[str, list[str]] = {}

        if not (self.label_tg or self.label_ru or self.label_en):
            errors.setdefault("label_tg", []).append("Ақаллан як label лозим аст.")

        if self.destination_type == self.DestinationType.ROUTE:
            if self.route not in validators.ROUTE_ALLOWLIST:
                errors.setdefault("route", []).append("Route бояд аз рӯйхати иҷозатдодашуда бошад.")
            if self.external_url:
                errors.setdefault("external_url", []).append(
                    "Барои destination_type=route external_url холӣ мемонад."
                )
        else:
            if not self.external_url:
                errors.setdefault("external_url", []).append("external_url ҳатмист.")
            else:
                try:
                    validators.validate_external_url(self.external_url)
                except DjangoValidationError as exc:
                    errors.setdefault("external_url", []).extend(exc.messages)
            if self.route:
                errors.setdefault("route", []).append(
                    "Барои destination_type=external route холӣ мемонад."
                )

        if self.required_feature and self.required_feature not in validators.FEATURE_KEYS:
            errors.setdefault("required_feature", []).append("Feature-и номаълум.")

        parent = self.parent
        if parent is not None:
            if parent.pk == self.pk and self.pk is not None:
                errors.setdefault("parent", []).append("Банд волиди худаш шуда наметавонад.")
            elif parent.parent_id is not None:
                errors.setdefault("parent", []).append("Умқи меню ҳадди аксар 2 аст.")
            if parent.settings_id != self.settings_id:
                errors.setdefault("parent", []).append("Волид бояд аз ҳамон сайт бошад.")
            # Банди дорои фарзанд наметавонад худ фарзанд шавад (умқ 3 мешуд).
            if self.pk is not None and self.children.exists():
                errors.setdefault("parent", []).append(
                    "Банди дорои зербандҳо наметавонад фарзанд шавад."
                )

        if errors:
            raise DjangoValidationError(errors)
