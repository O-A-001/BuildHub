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

from django.conf import settings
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

    ``verification_token`` бо ``secrets`` сохта мешавад ва ба соҳиби худи
    домен (иҷозати ``public_site.manage_domain``, доираи tenant) ОШКОРО дода
    мешавад — маҳз ӯ бояд онро дар сабти DNS TXT гузорад. Тасдиқ дар
    ``dns_check`` бо хондани ҲАМОН сабт аз берун мегузарад.
    """

    class DomainType(models.TextChoices):
        SUBDOMAIN = "subdomain", "Subdomain"
        PATH = "path", "Path"
        CUSTOM = "custom", "Custom"

    class Status(models.TextChoices):
        """Давраи ҳаёти домен — ҳар ҳолат маънои ДАҚИҚ ва санҷидашаванда дорад.

        * ``pending`` — сабт сохта шуд, токен ҳаст, вале DNS ҳанӯз санҷида
          нашудааст (ё санҷиш ҳанӯз натиҷаи мусбат надодааст).
        * ``verified`` — сабти TXT дар зонаи домен ЁФТ ШУД ва бо токен рост
          омад. Ин исботи моликияти домен аст ва БАС: сайт ҳанӯз аз ин ном
          хизмат намерасонад, зеро платформа nginx/TLS-ро худкор танзим
          намекунад. Маҳз барои ҳамин ин ҳолат зинда аст — пеш он қимати
          МУРДА буд, чунки тасдиқ мустақим ба ``active`` мегузашт ва
          «домен фаъол аст»-и дурӯғ нишон медод.
        * ``active`` — оператор конфигуратсияи хизматрасониро (``server_name``
          + сертификат) ВОҚЕАН насб кардааст ва домен онлайн аст. Танҳо
          ҳамин ҳолат дар ``resolution.py`` ба tenant ҳал мешавад. Гузариш
          ба он қадами ДАСТИИ инсон аст (PATCH ``status=active``), зеро
          танҳо инсон медонад, ки nginx танзим шудааст ё не.
        * ``failed`` — охирин санҷиш ноком шуд; сабаб дар ``failure_reason``.
        * ``disabled`` — соҳиб домейнро худаш хомӯш кардааст.
        """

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

    # --- Натиҷаи санҷиши DNS/TLS (Phase 17.4) ---------------------------------
    #: Сабаби мошинхонии охирин нокомӣ (``dns_check.FailureReason``). Бе он
    #: корбар танҳо «Ноком»-ро медид ва намедонист, ки сабт умуман нест ё
    #: токен рост намеояд.
    failure_reason = models.CharField(max_length=32, blank=True, default="")
    #: Вақти охирин санҷиш — новобаста аз натиҷа.
    last_checked_at = models.DateTimeField(null=True, blank=True)
    #: Шумораи кӯшишҳои пайдарпайи НОКОМ. Task-и даврӣ пас аз ҳадди
    #: ``AUTO_RECHECK_MAX_ATTEMPTS`` сатрро сарфи назар мекунад, то домени
    #: партофташуда абадӣ пурсиши DNS тавлид накунад.
    check_attempts = models.PositiveIntegerField(default=0)
    #: Ҳолати ВОҚЕИИ сертификат (``dns_check.TlsStatus``) — натиҷаи handshake,
    #: на ният. Платформа ACME надорад, бинобар ин ин майдон ҳеҷ гоҳ ваъда
    #: намедиҳад, танҳо мушоҳидаро сабт мекунад.
    tls_status = models.CharField(max_length=16, blank=True, default="unknown")
    tls_checked_at = models.DateTimeField(null=True, blank=True)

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
        indexes = [
            models.Index(fields=["company", "status"]),
            # Task-и даврӣ сатрҳоро БАРОИ ҲАМАИ ширкатҳо аз рӯи ҳолат интихоб
            # мекунад ва аз рӯи «кайҳо санҷида шуд» тартиб медиҳад — бе ин
            # индекс он ҳар 15 дақиқа тамоми ҷадвалро мехонд.
            models.Index(fields=["status", "last_checked_at"], name="ix_domain_recheck"),
        ]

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


class LandingPage(TenantOwnedModel, VersionedModel):
    """Editable homepage plus the last atomically published public snapshot."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"
        UNPUBLISHED = "unpublished", "Unpublished"

    site = models.OneToOneField(
        PublicSiteSettings, on_delete=models.CASCADE, related_name="landing_page"
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    title = models.CharField(max_length=255, blank=True, default="")
    slug = models.SlugField(max_length=80, default="home")
    seo_title = models.CharField(max_length=255, blank=True, default="")
    seo_description = models.CharField(max_length=320, blank=True, default="")
    og_image = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    is_homepage = models.BooleanField(default=True)
    published_snapshot = models.JSONField(default=dict, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "public_site_landing_page"
        constraints = [
            models.UniqueConstraint(
                fields=["company"],
                condition=models.Q(is_homepage=True, deleted_at__isnull=True),
                name="uq_public_homepage_per_company",
            )
        ]
        indexes = [models.Index(fields=["company", "status"])]

    def __str__(self) -> str:
        return f"homepage:{self.company_id}:{self.status}"


class LandingPageTranslation(TenantOwnedModel, VersionedModel):
    """Localized homepage title and SEO metadata."""

    landing_page = models.ForeignKey(
        LandingPage, on_delete=models.CASCADE, related_name="translations"
    )
    locale = models.CharField(
        max_length=2, choices=[(value, value) for value in validators.ALLOWED_LOCALES]
    )
    title = models.CharField(max_length=255, blank=True, default="")
    seo_title = models.CharField(max_length=255, blank=True, default="")
    seo_description = models.CharField(max_length=320, blank=True, default="")

    class Meta:
        db_table = "public_site_landing_page_translation"
        constraints = [
            models.UniqueConstraint(
                fields=["landing_page", "locale"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_public_page_translation",
            )
        ]
        indexes = [models.Index(fields=["company", "locale"])]

    def clean(self) -> None:
        super().clean()
        if self.landing_page_id and self.company_id != self.landing_page.company_id:
            raise DjangoValidationError({"company": "Translation and page tenants must match."})


class LandingPageSection(TenantOwnedModel, VersionedModel):
    """One ordered and schema-validated section in the editable homepage."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"

    class SectionType(models.TextChoices):
        HERO = "hero", "Hero"
        COMPANY_INTRO = "company_intro", "Company intro"
        FEATURED_PROJECTS = "featured_projects", "Featured projects"
        FEATURED_APARTMENTS = "featured_apartments", "Featured apartments"
        STATISTICS = "statistics", "Statistics"
        ADVANTAGES = "advantages", "Advantages"
        TESTIMONIALS = "testimonials", "Testimonials"
        PARTNERS = "partners", "Partners"
        CONTACT_PREVIEW = "contact_preview", "Contact preview"
        CTA = "cta", "Call to action"

    landing_page = models.ForeignKey(LandingPage, on_delete=models.CASCADE, related_name="sections")
    section_type = models.CharField(max_length=32, choices=SectionType.choices)
    position = models.PositiveIntegerField(default=0)
    is_enabled = models.BooleanField(default=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    layout_variant = models.CharField(max_length=40, blank=True, default="")
    background_variant = models.CharField(max_length=20, default="default")
    anchor_id = models.CharField(
        max_length=64, blank=True, default="", validators=[validators.validate_anchor]
    )
    settings = models.JSONField(default=dict, blank=True)
    image = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    featured_projects = models.ManyToManyField("projects.Project", blank=True, related_name="+")
    featured_units = models.ManyToManyField("properties.Unit", blank=True, related_name="+")
    testimonials = models.ManyToManyField("public_site.Testimonial", blank=True, related_name="+")
    partners = models.ManyToManyField("public_site.Partner", blank=True, related_name="+")
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "public_site_landing_section"
        ordering = ["position", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["landing_page", "position"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_public_section_position",
            ),
            models.UniqueConstraint(
                fields=["landing_page", "anchor_id"],
                condition=~models.Q(anchor_id="") & models.Q(deleted_at__isnull=True),
                name="uq_public_section_anchor",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "landing_page", "position"]),
            models.Index(fields=["landing_page", "status", "is_enabled"]),
        ]

    def clean(self) -> None:
        super().clean()
        from .landing_schemas import (
            BACKGROUND_VARIANTS,
            LAYOUT_VARIANTS,
            validate_settings,
        )

        errors: dict[str, list[str]] = {}
        if self.landing_page_id and self.company_id != self.landing_page.company_id:
            errors.setdefault("company", []).append("Section and page tenants must match.")
        if self.layout_variant and self.layout_variant not in LAYOUT_VARIANTS.get(
            self.section_type, ()
        ):
            errors.setdefault("layout_variant", []).append("Layout variant is not supported.")
        if self.background_variant not in BACKGROUND_VARIANTS:
            errors.setdefault("background_variant", []).append(
                "Background variant is not supported."
            )
        try:
            self.settings = validate_settings(self.section_type, self.settings)
        except Exception as exc:
            details = getattr(exc, "details", None)
            if details:
                errors.setdefault("settings", []).append(str(details))
            else:
                raise
        if errors:
            raise DjangoValidationError(errors)

    def __str__(self) -> str:
        return f"{self.section_type}@{self.position}:{self.landing_page_id}"


class LandingPageSectionTranslation(TenantOwnedModel, VersionedModel):
    """Locale-specific plain-text content for one landing section."""

    section = models.ForeignKey(
        LandingPageSection, on_delete=models.CASCADE, related_name="translations"
    )
    locale = models.CharField(
        max_length=2, choices=[(value, value) for value in validators.ALLOWED_LOCALES]
    )
    eyebrow = models.CharField(max_length=120, blank=True, default="")
    title = models.CharField(max_length=255, blank=True, default="")
    subtitle = models.CharField(max_length=320, blank=True, default="")
    body = models.TextField(blank=True, default="")
    primary_cta_label = models.CharField(max_length=100, blank=True, default="")
    secondary_cta_label = models.CharField(max_length=100, blank=True, default="")
    image_alt = models.CharField(max_length=255, blank=True, default="")
    items = models.JSONField(default=list, blank=True)

    class Meta:
        db_table = "public_site_landing_section_translation"
        constraints = [
            models.UniqueConstraint(
                fields=["section", "locale"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_public_section_translation",
            )
        ]
        indexes = [models.Index(fields=["company", "locale"])]

    def clean(self) -> None:
        super().clean()
        if self.section_id and self.company_id != self.section.company_id:
            raise DjangoValidationError({"company": "Translation and section tenants must match."})
        if self.locale not in validators.ALLOWED_LOCALES:
            raise DjangoValidationError({"locale": "Unsupported locale."})


class Testimonial(TenantOwnedModel, VersionedModel):
    """Consent-backed customer quote; consent evidence is internal-only."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"
        ARCHIVED = "archived", "Archived"

    locale = models.CharField(
        max_length=2, choices=[(value, value) for value in validators.ALLOWED_LOCALES]
    )
    author_name = models.CharField(max_length=120)
    author_role = models.CharField(max_length=160, blank=True, default="")
    quote = models.CharField(max_length=1200)
    avatar = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    rating = models.PositiveSmallIntegerField(null=True, blank=True)
    order = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    consent_reference = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "public_site_testimonial"
        ordering = ["order", "created_at"]
        indexes = [models.Index(fields=["company", "status", "locale"])]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(rating__isnull=True)
                | (models.Q(rating__gte=1) & models.Q(rating__lte=5)),
                name="ck_public_testimonial_rating",
            )
        ]

    def clean(self) -> None:
        super().clean()
        from apps.files.models import FileObject

        from .landing_schemas import PLAIN_TEXT_FORBIDDEN

        errors: dict[str, str] = {}
        for field in ("author_name", "author_role", "quote"):
            if PLAIN_TEXT_FORBIDDEN.search(str(getattr(self, field) or "")):
                errors[field] = "Executable or embedded markup is not allowed."
        if self.status == self.Status.PUBLISHED and not self.consent_reference.strip():
            errors["consent_reference"] = "Publication requires an internal consent reference."
        if self.avatar_id:
            avatar = self.avatar
            if avatar is None:
                errors["avatar"] = "Avatar was not found."
            elif avatar.company_id != self.company_id:
                errors["avatar"] = "Avatar and testimonial tenants must match."
            elif avatar.is_private:
                errors["avatar"] = "A public testimonial cannot use private media."
            elif avatar.status not in (
                FileObject.Status.READY,
                FileObject.Status.UPLOADED,
            ):
                errors["avatar"] = "Avatar is not ready for public use."
        if errors:
            raise DjangoValidationError(errors)


class Partner(TenantOwnedModel, VersionedModel):
    """Public partner logo and optional validated website."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"
        ARCHIVED = "archived", "Archived"

    name = models.CharField(max_length=160)
    logo = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    public_url = models.CharField(max_length=500, blank=True, default="")
    alt_tg = models.CharField(max_length=255, blank=True, default="")
    alt_ru = models.CharField(max_length=255, blank=True, default="")
    alt_en = models.CharField(max_length=255, blank=True, default="")
    order = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)

    class Meta:
        db_table = "public_site_partner"
        ordering = ["order", "name"]
        indexes = [models.Index(fields=["company", "status"])]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "name"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_public_partner_name",
            )
        ]

    def clean(self) -> None:
        super().clean()
        from apps.files.models import FileObject

        from .landing_schemas import PLAIN_TEXT_FORBIDDEN

        errors: dict[str, str] = {}
        if self.public_url:
            try:
                validators.validate_external_url(self.public_url)
            except DjangoValidationError as exc:
                errors["public_url"] = "; ".join(exc.messages)
        for field in ("name", "alt_tg", "alt_ru", "alt_en"):
            if PLAIN_TEXT_FORBIDDEN.search(str(getattr(self, field) or "")):
                errors[field] = "Executable or embedded markup is not allowed."
        if self.logo_id:
            if self.logo.company_id != self.company_id:
                errors["logo"] = "Logo and partner tenants must match."
            elif self.logo.is_private:
                errors["logo"] = "A public partner cannot use private media."
            elif self.logo.status not in (
                FileObject.Status.READY,
                FileObject.Status.UPLOADED,
            ):
                errors["logo"] = "Logo is not ready for public use."
        if errors:
            raise DjangoValidationError(errors)


# Phase 4.12 — CMS-и мазмуни оммавӣ (хабар, блог, FAQ, аксия, баннер,
# саҳифаи статикӣ). Ҳамон сабаби ``models_office``: Django ТАНҲО
# ``models.py``-ро худкор import мекунад, бинобар ин моделҳои модули
# ҷудогона бе ҳамин як сатр ба реестр ва ба migration-ҳо намерасиданд.
from .models_content import (  # noqa: E402,F401
    PublicContentCategory,
    PublicContentPage,
    PublicContentTranslation,
)

# --- Phase 4.9 — дархостҳои оммавӣ ------------------------------------------
# Моделҳо дар модули ҷудогона (``models_inquiry.py``) зиндагӣ мекунанд, вале
# Django реестри худро танҳо аз ``<app>.models`` пур мекунад. Бе ин import
# синфҳо ҳеҷ гоҳ сабт намешуданд ва migration/queryset кор намекард. Ҳамаи
# майдонҳо ва шарҳҳо дар ҳамон файланд — ин ҷо танҳо васлкунӣ аст.
from .models_inquiry import (  # noqa: E402,F401  (васли реестр, на re-export)
    PublicInquiry,
    PublicRequestKind,
    PublicRequestLanguage,
    PublicRequestNumberSequence,
    PublicRequestStatus,
    PublicReservationRequest,
)

# --- Phase 4.13 — офисҳои оммавӣ ---------------------------------------------
# Ҳамон сабаби блокҳои боло: Django реестри худро танҳо аз ``<app>.models`` пур
# мекунад, бинобар ин моделҳои ``models_office.py`` бе ин як сатр ба реестр ва
# ба migration-ҳо намерасиданд. Ҳеҷ мантиқ ин ҷо такрор намешавад.
from .models_office import PublicOffice, PublicOfficeTranslation  # noqa: E402,F401
