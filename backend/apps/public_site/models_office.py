"""Моделҳои офисҳои оммавии ширкат (Phase 4.13).

Ду модел, ҳамон намунаи ``ProjectPublicProfile`` (4.3) / ``UnitPublicProfile``
(4.5):

* ``PublicOffice`` — сатри ВОҚЕИИ офис: суроға, координат, телефонҳо,
  email-ҳо, соатҳои корӣ, тартиб, ``is_primary`` ва ҳолати нашр;
* ``PublicOfficeTranslation`` — матни локализатсияшуда барои ``tg|ru|en``.

ЧАРО МОДЕЛИ АЛОҲИДА, НА МАЙДОНҲОИ ``PublicSiteSettings``. То Phase 4.13 сайт
маҳз ЯК нуқта дошт (``address`` + ``map_lat``/``map_lng``). Ширкати воқеӣ
дафтари марказӣ, офиси фурӯш дар ҳар лоиҳа ва нуқтаи қабули ҳуҷҷат дорад;
онҳо соатҳои корӣ ва телефонҳои гуногун доранд. Гузоштани рӯйхат ба JSON-и
танзимот маънои аз даст додани валидатсия, тартиб ва ҳолати нашри сатрӣ
мебуд.

ҚОИДАҲОИ САРҲАД (ҳамон қоидаҳои 4.3–4.5):

1. **Ҳеҷ офис худкор нашр намешавад.** Сатр ҳамеша ҳамчун ``draft`` таваллуд
   мешавад; танҳо ``services_office.publish_office`` онро ба ``published``
   мебарорад.
2. **Матн ҲАМЕША аз ``published_snapshot``.** Агар сарҳади оммавӣ ба ҷадвали
   зиндаи тарҷумаҳо мерафт, меҳмон матни ҳанӯз нанашршудаи таҳриргарро
   мехонд.
3. **Ҳеҷ ID-и хом.** ``public_id``-и ҷудогона вуҷуд дорад ва маҳз ҳамон ба
   сарҳади оммавӣ мебарояд; ``id``-и база ҳеҷ гоҳ.
4. **``show_*`` дарвозаи намоиш аст, на ороиш.** ``show_map=False`` маънои
   «координат умуман дода намешавад»-ро дорад, на «дар харита хурдтар».
   Ҳамон қоидаи «filter-what-you-show»-и Phase 4.5.

``publication_status`` се ҳолат дорад: ``draft`` (ҳеҷ гоҳ нашр нашудааст),
``published``, ``unpublished`` (нашр шуда буд ва гирифта шуд) — фарқи draft ва
unpublished барои аудит ва барои интерфейси dashboard муҳим аст.
"""

from __future__ import annotations

import uuid

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models

from apps.common.models import TenantOwnedModel, TimeStampedModel, UUIDModel, VersionedModel

from . import validators
from .validators_office import (
    validate_office_emails,
    validate_office_phones,
    validate_working_hours,
)


class PublicOffice(TenantOwnedModel, VersionedModel):
    """Офиси оммавии ширкат бо давраи ҳаёти нашри худ."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"
        UNPUBLISHED = "unpublished", "Unpublished"

    class OfficeType(models.TextChoices):
        HEAD = "head", "Head office"
        SALES = "sales", "Sales office"
        SHOWROOM = "showroom", "Showroom"
        SERVICE = "service", "Service point"
        OTHER = "other", "Other"

    #: Идентификатори ОММАВӢ — маҳз ҳамин ба API мебарояд, на ``id``.
    public_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)

    #: Номи ДОХИЛӢ — дар dashboard нишон дода мешавад ва вақте ба кор меравад,
    #: ки тарҷумаи локали дархост ва локали пешфарз ҳарду холӣ бошанд.
    name = models.CharField(max_length=160)
    office_type = models.CharField(
        max_length=20, choices=OfficeType.choices, default=OfficeType.SALES
    )

    # --- ҷойгиршавӣ ---------------------------------------------------------
    #: Суроғаи ОММАВИИ офис. Баръакси ``Project.address`` (ки дохилӣ аст ва
    #: ҳеҷ гоҳ ба омма намебарояд), суроғаи офис худ маълумоти оммавист —
    #: маҳз барои он ки муштарӣ онро ёбад.
    address = models.CharField(max_length=512, blank=True, default="")
    city = models.CharField(max_length=120, blank=True, default="")
    district = models.CharField(max_length=120, blank=True, default="")
    region = models.CharField(max_length=120, blank=True, default="")
    country = models.CharField(max_length=120, blank=True, default="")
    postal_code = models.CharField(max_length=20, blank=True, default="")
    #: Дақиқии ҳамон ``PublicSiteSettings.map_lat`` — 6 рақами баъди вергул.
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)

    # --- тамос --------------------------------------------------------------
    #: Рӯйхати сатрҳо; валидатсия дар ``validators_office`` (як манбаи ҳақиқат).
    phones = models.JSONField(default=list, blank=True, validators=[validate_office_phones])
    emails = models.JSONField(default=list, blank=True, validators=[validate_office_emails])
    #: ``[{"day": 0..6, "is_closed": bool, "opens": "HH:MM", "closes": "HH:MM"}]``
    working_hours = models.JSONField(default=list, blank=True, validators=[validate_working_hours])

    # --- намоиш -------------------------------------------------------------
    display_order = models.PositiveIntegerField(default=0)
    #: Дар як ширкат танҳо ЯК офиси асосӣ (constraint-и қисмӣ дар поён).
    is_primary = models.BooleanField(default=False)

    show_map = models.BooleanField(default=True)
    show_phones = models.BooleanField(default=True)
    show_emails = models.BooleanField(default=True)
    show_working_hours = models.BooleanField(default=True)

    # --- давраи ҳаёти нашр ---------------------------------------------------
    publication_status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.DRAFT
    )
    is_public = models.BooleanField(default=False)
    published_snapshot = models.JSONField(default=dict, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        db_table = "public_site_office"
        ordering = ["display_order", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company"],
                condition=models.Q(is_primary=True, deleted_at__isnull=True),
                name="uq_public_office_primary_per_company",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "publication_status", "display_order"]),
            models.Index(fields=["company", "is_primary"]),
        ]

    def __str__(self) -> str:
        return f"office:{self.name}:{self.publication_status}"

    @property
    def has_coordinates(self) -> bool:
        """Оё офис координати ВОҚЕӢ дорад (ҳарду майдон пур)."""
        return self.latitude is not None and self.longitude is not None

    def clean(self) -> None:
        """Инвариантҳои байнимайдонӣ, ки validator-и як майдон дида наметавонад."""
        super().clean()
        errors: dict[str, list[str]] = {}
        if not str(self.name or "").strip():
            errors.setdefault("name", []).append("Номи офис ҳатмист.")
        # Координата ҳамеша ҶУФТ аст: як нимаи он харитаро ба нуқтаи тасодуфӣ
        # мебарад, бинобар ин «нимкоордината» дар сатҳи модел рад мешавад.
        if (self.latitude is None) != (self.longitude is None):
            errors.setdefault("latitude", []).append("Координата бояд ҳарду майдонро дошта бошад.")
        if errors:
            raise DjangoValidationError(errors)


class PublicOfficeTranslation(UUIDModel, TimeStampedModel, VersionedModel):
    """Матни локализатсияшудаи як офис барои як локал.

    ``TenantOwnedModel`` НЕСТ: сатр пурра ба ``office`` вобаста аст ва бо
    ``CASCADE`` мемирад; tenant аз ҳамон офис хонда мешавад. Ҳамин намунаи
    ``UnitPublicTranslation`` аст — ду сарчашмаи ``company_id`` дар як занҷир
    имконияти номувофиқатӣ месозад.
    """

    office = models.ForeignKey(PublicOffice, on_delete=models.CASCADE, related_name="translations")
    locale = models.CharField(max_length=5)
    #: Номи намоишии офис («Дафтари марказӣ», «Отдел продаж»).
    title = models.CharField(max_length=160)
    #: Суроға дар забони дархост — на ҳамеша транслитератсияи як сатр.
    address_line = models.CharField(max_length=512, blank=True, default="")
    #: Тавсифи кӯтоҳ: чӣ кор мекунад, кӣ қабул мекунад.
    description = models.CharField(max_length=500, blank=True, default="")
    #: Роҳи расидан (нақлиёт, нишонаҳо) — матни озоди кӯтоҳ.
    directions = models.CharField(max_length=500, blank=True, default="")

    class Meta:
        db_table = "public_site_office_translation"
        constraints = [
            models.UniqueConstraint(
                fields=["office", "locale"],
                name="uq_public_office_translation_locale",
            ),
            # Ҳамон қоидаи ``UnitPublicTranslation``: локали нодуруст ба
            # snapshot меафтод ва дар сайт сатри холӣ месохт — дар САТҲИ БАЗА
            # баста мешавад (ҳам PostgreSQL, ҳам SQLite ин шаклро мефаҳманд).
            models.CheckConstraint(
                condition=models.Q(locale__in=list(validators.ALLOWED_LOCALES)),
                name="ck_public_office_translation_locale",
            ),
        ]
        indexes = [models.Index(fields=["office", "locale"])]

    def __str__(self) -> str:
        return f"{self.office_id}:{self.locale}"


# --- Bekorkunии cache -----------------------------------------------------------
#
# Қабати service ҳар амали худро худаш бекор мекунад, вале сигнал ҳимояи
# ОХИРИН аст: миграция, ислоҳи дастӣ дар admin ва ҳар коди ояндае, ки сатрро
# мустақиман менависад, набояд cache-и оммавиро кӯҳна монад. Ҳамон намунаи
# ``apps/projects/public_cache.py``; ҳисобкунак ҲАМОН аст (ниг. эзоҳи
# ``services_office._invalidate``), бинобар ин ду манбаи ҳақиқат пайдо намешавад.
def _invalidate_office_cache(sender, instance, **kwargs) -> None:  # pragma: no cover - сигнал
    from apps.projects.public_cache import invalidate_company

    company_id = getattr(instance, "company_id", None)
    if company_id is None:
        company_id = getattr(getattr(instance, "office", None), "company_id", None)
    if company_id is not None:
        invalidate_company(company_id)


for _model in (PublicOffice, PublicOfficeTranslation):
    models.signals.post_save.connect(
        _invalidate_office_cache,
        sender=_model,
        dispatch_uid=f"public_office_{_model.__name__.lower()}_saved",
    )
    models.signals.post_delete.connect(
        _invalidate_office_cache,
        sender=_model,
        dispatch_uid=f"public_office_{_model.__name__.lower()}_deleted",
    )
