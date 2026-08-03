"""Моделҳои CMS-и мазмуни оммавӣ (Phase 4.12).

ЧАРО ЯК МОДЕЛ БО НАВЪ, НА ШАШ МОДЕЛИ ҶУДОГОНА
---------------------------------------------
Хабар, блог, FAQ, аксия, баннер ва саҳифаи статикӣ АЙНАН як давраи ҳаётро
доранд: draft → preview → publish → unpublish, нашри ҷадвалбандӣшуда, slug-и
дар доираи tenant ягона, тарҷумаи се локал, SEO, медиа, тартиб ва snapshot.
Шаш модели ҷудогона маънои шаш нусхаи ҲАМИН мантиқ мебуд — ва таҷрибаи
Phase 4.3–4.5 нишон дод, ки нусхаи дуюми қоидаи нашр ҳатман аз аслӣ дур
мешавад (маҳз бинобар ин `unit_publish_blockers` ЯГОНА функсия аст).

Фарқи воқеии навъҳо танҳо дар чанд майдони иловагист, ки ҳар кадом ба ЯК навъ
тааллуқ доранд ва барои дигарон ҳамеша холианд:

* аксия — ``promo_starts_at``, ``promo_ends_at``, ``promo_badge``;
* баннер — ``banner_placement``, ``banner_link_url``.

Инҳо дар ``clean()`` бо навъ баста мешаванд: майдони «бегона» пур карда шавад,
``ValidationError`` мебарояд — яъне сохтори як модел заифии қиматҳои «озод»-ро
намеорад.

**FAQ** модели алоҳида НАДОРАД: як сатри ``content_type=faq`` худаш як банди
савол-ҷавоб аст (сарлавҳа = савол, ``body_html`` = ҷавоб), ва гурӯҳбандӣ
тавассути ``PublicContentCategory`` меравад. Модели ``FAQItem``-и ҷудогона
танҳо ҳамон се майдонро такрор мекард.

САРҲАДИ ОММАВӢ
--------------
Ҳеҷ ID-и дохилӣ ба омма намебарояд: сарҳад бо ``public_id`` (UUID-и ҷудогона)
ва ``slug`` кор мекунад. Матн ба омма ҲАМЕША аз ``published_snapshot`` меравад,
на аз ҷадвали зиндаи тарҷумаҳо — ҳамон қоидаи Phase 4.5: вагарна меҳмон
метавонист бо ҷустуҷӯ матни ҳанӯз нанашршударо барқарор кунад.
"""

from __future__ import annotations

import uuid

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models
from django.db.models.functions import Lower

from apps.common.models import TenantOwnedModel, VersionedModel

from . import validators
from .sanitizer import sanitize_html, sanitize_plain

#: Slug-ҳое, ки route-и ВОҚЕИИ frontend аллакай ишғол кардаанд. Саҳифаи
#: статикӣ бо чунин slug ҳеҷ гоҳ дида намешуд (сегменти статикии Next.js
#: ҳамеша аз сегменти динамикӣ болотар аст), бинобар ин муаллиф бояд ҳанӯз
#: дар вақти навиштан хатои возеҳ гирад, на саҳифаи «хомӯшона нонамоён».
RESERVED_PAGE_SLUGS: frozenset[str] = frozenset(
    {
        "about",
        "apartments",
        "blog",
        "compare",
        "contact",
        "faq",
        "favorites",
        "home",
        "map",
        "mortgage",
        "news",
        "projects",
        "promotions",
        "search",
        "sitemap",
        "robots",
        "api",
        "_next",
        "static",
    }
)

#: Навъ → парчами feature-и ``PublicSiteSettings``. ``None`` маънои «ҳамеша
#: дастрас» дорад.
#:
#: ЭЗОҲ: ``PublicSiteSettings`` парчами ``feature_news``/``feature_faq``
#: НАДОРАД ва илова кардани онҳо migration-и модели ширкати дигар (файли
#: муштарак) мехост. Хабар ва блог ҳарду ба ``feature_blog`` баста шудаанд —
#: онҳо як бахши «нашрия»-и сайтанд ва дар амал якҷоя фаъол/хомӯш мешаванд.
FEATURE_BY_TYPE: dict[str, str | None] = {
    "news": "blog",
    "blog": "blog",
    "faq": None,
    "promotion": "promotions",
    "banner": None,
    "page": None,
}


class PublicContentCategory(TenantOwnedModel, VersionedModel):
    """Гурӯҳи мазмун дар доираи ЯК навъ (рубрикаи хабар, бахши FAQ ва ғ.).

    Категория ба навъ баста аст: рубрикаи «Ҳуҷҷатҳо»-и FAQ набояд дар
    интихобкунандаи блог пайдо шавад.
    """

    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    content_type = models.CharField(max_length=20)
    slug = models.SlugField(max_length=80)
    name_tg = models.CharField(max_length=120, blank=True, default="")
    name_ru = models.CharField(max_length=120, blank=True, default="")
    name_en = models.CharField(max_length=120, blank=True, default="")
    order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "public_site_content_category"
        ordering = ["order", "slug"]
        constraints = [
            models.UniqueConstraint(
                Lower("slug"),
                "company",
                "content_type",
                condition=models.Q(deleted_at__isnull=True),
                name="uq_public_content_category_slug",
            )
        ]
        indexes = [models.Index(fields=["company", "content_type", "order"])]

    def __str__(self) -> str:
        return f"{self.content_type}:{self.slug}"

    def label(self, locale: str) -> str:
        """Номи локализатсияшуда бо fallback ба ҳар номи мавҷуд, баъд slug."""
        return (
            getattr(self, f"name_{locale}", "")
            or self.name_tg
            or self.name_ru
            or self.name_en
            or self.slug
        )

    def clean(self) -> None:
        super().clean()
        errors: dict[str, str] = {}
        if self.content_type not in PublicContentPage.ContentType.values:
            errors["content_type"] = "Навъи мазмун дастгирӣ намешавад."
        if not (self.name_tg or self.name_ru or self.name_en):
            errors["name_tg"] = "Ақаллан як номи локализатсияшуда лозим аст."
        for field in ("name_tg", "name_ru", "name_en"):
            value = getattr(self, field, "") or ""
            cleaned = sanitize_plain(value, maximum=120)
            if cleaned != value.strip():
                errors[field] = "Ном набояд разметкаи HTML дошта бошад."
        if errors:
            raise DjangoValidationError(errors)


class PublicContentPage(TenantOwnedModel, VersionedModel):
    """Як воҳиди мазмуни оммавӣ (хабар / мақола / FAQ / аксия / баннер / саҳифа)."""

    class ContentType(models.TextChoices):
        NEWS = "news", "News"
        BLOG = "blog", "Blog"
        FAQ = "faq", "FAQ"
        PROMOTION = "promotion", "Promotion"
        BANNER = "banner", "Banner"
        PAGE = "page", "Static page"

    class Status(models.TextChoices):
        #: Ҳанӯз ҳеҷ гоҳ нашр нашудааст.
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"
        #: Нашр шуда буд ва гирифта шуд — фарқи он аз ``draft`` барои аудит ва
        #: барои интерфейси dashboard муҳим аст (ҳамон намунаи Phase 4.5).
        UNPUBLISHED = "unpublished", "Unpublished"

    class BannerPlacement(models.TextChoices):
        HOME_TOP = "home_top", "Homepage top"
        HOME_BOTTOM = "home_bottom", "Homepage bottom"
        CATALOG_TOP = "catalog_top", "Catalog top"
        SIDEBAR = "sidebar", "Sidebar"

    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    site = models.ForeignKey(
        "public_site.PublicSiteSettings", on_delete=models.CASCADE, related_name="content_pages"
    )
    content_type = models.CharField(max_length=20, choices=ContentType.choices)
    slug = models.SlugField(max_length=100)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    category = models.ForeignKey(
        PublicContentCategory,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="pages",
    )
    display_order = models.PositiveIntegerField(default=0)
    is_featured = models.BooleanField(default=False)

    # --- медиа (танҳо файли ҒАЙРИМАХФИИ ҲАМИН ширкат) ------------------------
    cover_image = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    og_image = models.ForeignKey(
        "files.FileObject", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    # --- ҷадвал --------------------------------------------------------------
    #: Вақти нашри ХУДКОР. ``NULL`` = ҷадвал нест. Гузаштани вақт худаш ҳеҷ
    #: чизро нашр намекунад — task-и Celery қоидаҳои ҳамон ``publish_page``-ро
    #: мегузаронад, бинобар ин саҳифаи нотайёр бо ҷадвал ҳам берун намебарояд.
    publish_at = models.DateTimeField(null=True, blank=True)
    unpublish_at = models.DateTimeField(null=True, blank=True)

    published_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    #: Мазмуни АТОМАРИИ нашршуда барои ҳар локал. Манбаи ЯГОНАИ ҷавоби оммавӣ.
    published_snapshot = models.JSONField(default=dict, blank=True)

    # --- майдонҳои маҳз ``promotion`` ----------------------------------------
    promo_starts_at = models.DateTimeField(null=True, blank=True)
    promo_ends_at = models.DateTimeField(null=True, blank=True)
    promo_badge = models.CharField(max_length=40, blank=True, default="")

    # --- майдонҳои маҳз ``banner`` -------------------------------------------
    banner_placement = models.CharField(
        max_length=20, choices=BannerPlacement.choices, blank=True, default=""
    )
    banner_link_url = models.CharField(max_length=500, blank=True, default="")

    class Meta:
        db_table = "public_site_content_page"
        ordering = ["display_order", "-published_at", "public_id"]
        constraints = [
            # Slug дар доираи (ширкат, навъ) ягона ва БЕ ҳассосият ба ҳарф:
            # `Salom` ва `salom` як URL медиҳанд ва набояд ҳарду вуҷуд дошта
            # бошанд — вагарна кадомаш кушода мешуд аз collation вобаста мебуд.
            models.UniqueConstraint(
                Lower("slug"),
                "company",
                "content_type",
                condition=models.Q(deleted_at__isnull=True),
                name="uq_public_content_slug",
            ),
            models.CheckConstraint(
                condition=models.Q(promo_ends_at__isnull=True)
                | models.Q(promo_starts_at__isnull=True)
                | models.Q(promo_ends_at__gt=models.F("promo_starts_at")),
                name="ck_public_content_promo_window",
            ),
            models.CheckConstraint(
                condition=models.Q(unpublish_at__isnull=True)
                | models.Q(publish_at__isnull=True)
                | models.Q(unpublish_at__gt=models.F("publish_at")),
                name="ck_public_content_schedule_window",
            ),
        ]
        indexes = [
            # Рӯйхати оммавии як навъ бо тартиби пешфарз — саҳифаи аввал.
            models.Index(fields=["company", "content_type", "status", "display_order"]),
            # Тартиби «навтарин» ва tie-breaker-и ҳамаи рӯйхатҳо.
            models.Index(fields=["company", "content_type", "status", "published_at"]),
            # Сканкунии task-и ҷадвал: ду ҳолати гузариш.
            models.Index(fields=["status", "publish_at"]),
            models.Index(fields=["status", "unpublish_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.content_type}:{self.slug}:{self.status}"

    @property
    def is_public(self) -> bool:
        return self.status == self.Status.PUBLISHED

    @property
    def required_feature(self) -> str | None:
        return FEATURE_BY_TYPE.get(self.content_type)

    def clean(self) -> None:
        """Ҳамаи инвариантҳои сохторӣ дар ЯК ҷо."""
        super().clean()
        errors: dict[str, str] = {}

        if self.site_id and self.company_id != self.site.company_id:
            errors["company"] = "Саҳифа ва сайт бояд аз як tenant бошанд."

        slug = (self.slug or "").strip().lower()
        if not slug:
            errors["slug"] = "Slug ҳатмист."
        elif self.content_type == self.ContentType.PAGE and slug in RESERVED_PAGE_SLUGS:
            errors["slug"] = "Ин slug бо route-и мавҷудаи сайт бархӯрд мекунад."
        elif validators.ALLOWED_LOCALES and slug in validators.ALLOWED_LOCALES:
            # `/tg/tg` — сегменти локал; ҳеҷ гоҳ дастрас намешавад.
            errors["slug"] = "Slug наметавонад коди забон бошад."
        self.slug = slug

        if self.category_id is not None:
            category = self.category
            if category is None:
                errors["category"] = "Категория ёфт нашуд."
            elif category.company_id != self.company_id:
                errors["category"] = "Категория ва саҳифа бояд аз як tenant бошанд."
            elif category.content_type != self.content_type:
                errors["category"] = "Категория ба навъи дигари мазмун тааллуқ дорад."

        promo_fields_used = bool(
            self.promo_starts_at or self.promo_ends_at or self.promo_badge.strip()
        )
        if promo_fields_used and self.content_type != self.ContentType.PROMOTION:
            errors["promo_badge"] = "Майдонҳои аксия танҳо барои навъи promotion."
        banner_fields_used = bool(self.banner_placement or self.banner_link_url.strip())
        if banner_fields_used and self.content_type != self.ContentType.BANNER:
            errors["banner_placement"] = "Майдонҳои баннер танҳо барои навъи banner."
        if self.content_type == self.ContentType.BANNER and not self.banner_placement:
            errors["banner_placement"] = "Ҷойгиршавии баннер ҳатмист."
        if self.banner_link_url:
            try:
                validators.validate_external_url(self.banner_link_url)
            except DjangoValidationError as exc:
                errors["banner_link_url"] = "; ".join(exc.messages)
        if self.promo_badge:
            self.promo_badge = sanitize_plain(self.promo_badge, maximum=40)

        if (
            self.promo_starts_at
            and self.promo_ends_at
            and self.promo_ends_at <= self.promo_starts_at
        ):
            errors["promo_ends_at"] = "Охири аксия бояд аз оғози он дертар бошад."
        if self.publish_at and self.unpublish_at and self.unpublish_at <= self.publish_at:
            errors["unpublish_at"] = "Вақти unpublish бояд аз вақти publish дертар бошад."

        if errors:
            raise DjangoValidationError(errors)


class PublicContentTranslation(TenantOwnedModel, VersionedModel):
    """Мазмуни як локали як саҳифа.

    ``body_html`` ҲАМЕША ҳангоми ``clean()`` аз ``sanitize_html`` мегузарад:
    сарҳади sanitize дар қабати МОДЕЛ аст, на танҳо дар serializer. Ҳар роҳи
    навишт (API, admin, migration-и маълумот, скрипти хидматӣ) ҳамон ҳимояро
    мегирад — serializer-и ягона кофӣ нест, зеро роҳҳои дигар онро гузашта
    метавонанд.
    """

    page = models.ForeignKey(
        PublicContentPage, on_delete=models.CASCADE, related_name="translations"
    )
    locale = models.CharField(
        max_length=2, choices=[(value, value) for value in validators.ALLOWED_LOCALES]
    )
    title = models.CharField(max_length=255, blank=True, default="")
    summary = models.CharField(max_length=320, blank=True, default="")
    body_html = models.TextField(blank=True, default="")
    seo_title = models.CharField(max_length=255, blank=True, default="")
    seo_description = models.CharField(max_length=320, blank=True, default="")
    cta_label = models.CharField(max_length=80, blank=True, default="")
    cta_url = models.CharField(max_length=500, blank=True, default="")
    image_alt = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "public_site_content_translation"
        constraints = [
            models.UniqueConstraint(
                fields=["page", "locale"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_public_content_translation",
            ),
            models.CheckConstraint(
                condition=models.Q(locale__in=list(validators.ALLOWED_LOCALES)),
                name="ck_public_content_translation_locale",
            ),
        ]
        indexes = [models.Index(fields=["company", "locale"])]

    def __str__(self) -> str:
        return f"{self.page_id}:{self.locale}"

    def clean(self) -> None:
        super().clean()
        errors: dict[str, str] = {}
        if self.page_id and self.company_id != self.page.company_id:
            errors["company"] = "Тарҷума ва саҳифа бояд аз як tenant бошанд."
        if self.locale not in validators.ALLOWED_LOCALES:
            errors["locale"] = "Локали дастгиринашаванда."
        if self.cta_url:
            try:
                validators.validate_external_url(self.cta_url)
            except DjangoValidationError as exc:
                errors["cta_url"] = "; ".join(exc.messages)
        self.title = sanitize_plain(self.title, maximum=255)
        self.summary = sanitize_plain(self.summary, maximum=320)
        self.seo_title = sanitize_plain(self.seo_title, maximum=255)
        self.seo_description = sanitize_plain(self.seo_description, maximum=320)
        self.cta_label = sanitize_plain(self.cta_label, maximum=80)
        self.image_alt = sanitize_plain(self.image_alt, maximum=255)
        self.body_html = sanitize_html(self.body_html)
        if errors:
            raise DjangoValidationError(errors)
