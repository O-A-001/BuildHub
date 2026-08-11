"""Нашри пешрафти сохтмон ба портали муштарӣ (Phase 9.6).

*** ПРИНСИПИ ҚАТЪӢ: МАЪЛУМОТИ ДОХИЛӢ БЕВОСИТА ҲЕҶ ГОҲ НАМЕРАВАД ***

Тарҳи аввалия «як flag дар ``ProgressUpdate``» буд — ва аудити Phase 5 онро
рад кард бо се сабаби техникӣ, на завқӣ:

1. ``ProgressUpdate``/``ProgressMeasurement`` леджери APPEND-ONLY бо
   бозгардонӣ мебошанд: ``EFFECTIVE_STATUSES`` ҳам ``approved``, ҳам
   ``reversed``-ро дар бар мегирад. Сатре, ки метавонад баъдан бозгардонида
   шавад, ҳеҷ гоҳ «нашршуда» шуда наметавонад — вагарна муштарӣ рақамеро
   медид, ки худи сохтмон онро аллакай бекор кардааст.
2. Ҳамаи акси Phase 5 бо ``is_private=True`` МАҶБУРӢ бор мешаванд
   (``services_progress.request_evidence_upload`` ин flag-ро ҳамчун собит
   мегузорад). Акси майдон чеҳраи коргар, рақами техника ва саҳифаи
   шартномаро дар бар мегирад. «Кушодани» файли МАВҶУДА бинобар ин МАМНӮЪ
   аст: нашр танҳо файли аз аввал ОММАВӢ (``is_private=False``) қабул мекунад.
3. ``variance``, ``at_risk``, ``schedule_delay_days``, ``forecast_completion``-и
   дақиқ, номи пудратчӣ, хароҷот ва нуқсҳои дохилӣ маълумоти ШАРТНОМАВИИ
   байни ширкат ва пудратчӣ мебошанд. Онҳо ба харидор ҳеҷ рабте надоранд ва
   ошкор шудани онҳо мавқеи гуфтушуниди ширкатро вайрон мекунад.

*** НАМУНАИ ГИРИФТАШУДА — ``properties.BuildingPublicProfile`` (Phase 4) ***

Ҳамон се ҷузъ: profile-и ҷудогона + ``publication_status`` +
``published_snapshot``-и ЯХКАРДА. Snapshot ҷои ягонаи ҳақиқат барои муштарист:
ҳатто агар пас аз нашр дар WBS чизе тағйир ёбад (ё бозгардонида шавад),
муштарӣ ҳамон рақамеро мебинад, ки ширкат ОШКОРО тасдиқ кардааст. Ҳисоби
дубораи «зинда» ҳангоми хониш маънои онро дошт, ки як бозгардонии дохилӣ
бесадо фоизи кабинети харидорро паст мекард.

*** ЧАРО ТАРҶУМА ҶАДВАЛИ ҶУДОГОНА АСТ ***

Матни таҳририӣ (хулоса ва шарҳ) ба се забон меравад (tg/ru/en) ва ба
``BuildingPublicTranslation``-и Phase 4 комилан монанд аст. Се ҷуфти сутун дар
худи publication ҳар забони навро ба мигратсияи схема табдил медод.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel

from .models_customer import PortalLanguage

__all__ = [
    "CUSTOMER_VISIBLE_PUBLICATION_STATUSES",
    "DEFAULT_PUBLICATION_LOCALE",
    "CustomerProgressMedia",
    "CustomerProgressPublication",
    "CustomerProgressTranslation",
    "ProgressPublicationStatus",
]


class ProgressPublicationStatus(models.TextChoices):
    """Ҳолати нашр.

    ``unpublished`` аз ``draft`` ФАРҚ мекунад: сатри як бор нашршуда таърих
    дорад (``published_at``, ``published_snapshot``) ва баргардонидани он ба
    ``draft`` он таърихро дурӯғ мекард. Ҳарду ҳолат барои муштарӣ якхелаанд —
    вуҷуд надоранд.
    """

    DRAFT = "draft", "Draft"
    PUBLISHED = "published", "Published"
    UNPUBLISHED = "unpublished", "Unpublished"


#: Ягона ҳолате, ки ба портал мебарояд. Қасдан як элемент: ҳолати нав бояд
#: ОШКОРО ин ҷо илова шавад, вагарна пӯшида мемонад («пешфарз рад кун»).
CUSTOMER_VISIBLE_PUBLICATION_STATUSES: frozenset[str] = frozenset(
    {ProgressPublicationStatus.PUBLISHED}
)

#: Забони ҳатмии матни таҳририӣ — бе он нашр blocker мегирад.
DEFAULT_PUBLICATION_LOCALE: str = PortalLanguage.TG


class CustomerProgressPublication(InventoryModel):
    """Нашри пешрафт барои як лоиҳа (ё як бино) дар як давр.

    ``published_snapshot`` ЯХКАРДА аст: ба он МАҲЗ он чизе меафтад, ки
    ``services_progress.build_snapshot`` ошкоро интихоб мекунад. Ҳеҷ гоҳ
    ``ModelSerializer``-и ин модел ба портал дода намешавад — allowlist-и
    дастӣ дар ``serializers_portal_progress`` ҷои ягонаи баромад аст.

    ``source_snapshot`` пайванди АУДИТ аст: он ҷавоб медиҳад «ин рақам аз
    кадом ҷамъбасти яхкардашудаи сохтмон омад». ``SET_NULL`` аст, то тозакунии
    бойгонии ``ProgressSnapshot`` нашри таърихиро нест накунад.
    """

    Status = ProgressPublicationStatus

    project = models.ForeignKey(
        "projects.Project",
        on_delete=models.PROTECT,
        related_name="customer_progress_publications",
    )
    #: ``NULL`` = нашри сатҳи ЛОИҲА (ба ҳамаи харидорони лоиҳа мерасад).
    building = models.ForeignKey(
        "properties.Building",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="customer_progress_publications",
    )
    title = models.CharField(max_length=255)
    #: Матни озоди давр («Августи 2026», «Семоҳаи III»). Сана НЕ — ниг.
    #: ``as_of_date``.
    period_label = models.CharField(max_length=64, blank=True, default="")
    as_of_date = models.DateField(db_index=True)
    publication_status = models.CharField(
        max_length=16,
        choices=ProgressPublicationStatus.choices,
        default=ProgressPublicationStatus.DRAFT,
        db_index=True,
    )
    published_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    #: ЯХКАРДА — ниг. docstring-и синф ва модул.
    published_snapshot = models.JSONField(default=dict, blank=True)

    # --- дарвозаҳои намоён будан ---------------------------------------------
    # Ҳар яке ба ЯК бахши snapshot баста аст. Хомӯш кардан маънои «дар snapshot
    # умуман набошад»-ро дорад, на «дар serializer пинҳон шавад»: маълумоте, ки
    # дар база нест, аз ҳеҷ хатои serializer намебарояд.
    show_percent = models.BooleanField(default=True)
    show_milestones = models.BooleanField(default=True)
    show_photos = models.BooleanField(default=True)
    #: Пешфарз ХОМӮШ: пешгӯии анҷом ӯҳдадории шартномавӣ нест ва ҳатто дар
    #: сатҳи МОҲ ошкор кардани он қарори ошкори роҳбарият бошад.
    show_forecast_month = models.BooleanField(default=False)

    source_snapshot = models.ForeignKey(
        "construction.ProgressSnapshot",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    class Meta:
        db_table = "portal_customer_progress_publication"
        ordering = ["-as_of_date", "-created_at"]
        constraints = [
            # Як нашри ЗИНДА барои ҷуфти (лоиҳа, бино, сана). Ду маҳдудияти
            # ҶУДОГОНА, зеро дар PostgreSQL ``NULL`` ба ``NULL`` баробар нест
            # ва маҳдудияти ягона сатҳи лоиҳаро (``building=NULL``) умуман
            # ҳифз намекард — ҳамон дарси ``uq_progress_snap_project_date``.
            models.UniqueConstraint(
                fields=["company", "project", "building", "as_of_date"],
                condition=models.Q(deleted_at__isnull=True, building__isnull=False),
                name="uq_progress_publication_building_date",
            ),
            models.UniqueConstraint(
                fields=["company", "project", "as_of_date"],
                condition=models.Q(deleted_at__isnull=True, building__isnull=True),
                name="uq_progress_publication_project_date",
            ),
            # «Нашршуда, вале кай нашр шуд номаълум» ҳолати номумкин аст:
            # маҳз ``published_at`` тартиби «охирин нашр»-и порталро месозад.
            models.CheckConstraint(
                condition=~models.Q(publication_status=ProgressPublicationStatus.PUBLISHED)
                | models.Q(published_at__isnull=False),
                name="ck_progress_publication_published_needs_at",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "publication_status", "-as_of_date"]),
            models.Index(fields=["company", "project", "publication_status"]),
            models.Index(fields=["company", "building", "publication_status"]),
        ]

    @property
    def is_customer_visible(self) -> bool:
        return (
            self.publication_status in CUSTOMER_VISIBLE_PUBLICATION_STATUSES and not self.is_deleted
        )

    def __str__(self) -> str:
        # БЕ матни таҳририӣ — ин сатр ба audit ва log меравад.
        return f"progress-publication:{self.project_id}:{self.as_of_date}"


class CustomerProgressTranslation(InventoryModel):
    """Матни таҳририии нашр дар як забон.

    ``locale`` ҳамон се қимати ``PortalLanguage``-ро мегирад (``CheckConstraint``
    дар сатҳи БАЗА, на танҳо ``choices``): ``choices`` танҳо форма ва схемаро
    маҳдуд мекунад ва скрипти migration ё ``bulk_create`` онро намебинад.
    """

    publication = models.ForeignKey(
        CustomerProgressPublication, on_delete=models.CASCADE, related_name="translations"
    )
    locale = models.CharField(max_length=2, choices=PortalLanguage.choices)
    summary = models.CharField(max_length=500, blank=True, default="")
    body = models.TextField(blank=True, default="")

    class Meta:
        db_table = "portal_customer_progress_translation"
        ordering = ["locale"]
        constraints = [
            models.UniqueConstraint(
                fields=["publication", "locale"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_progress_translation_locale",
            ),
            models.CheckConstraint(
                condition=models.Q(locale__in=list(PortalLanguage.values)),
                name="ck_progress_translation_locale",
            ),
        ]

    def __str__(self) -> str:
        return f"progress-translation:{self.publication_id}:{self.locale}"


class CustomerProgressMedia(InventoryModel):
    """Акси нашр — ТАНҲО файли аз аввал ОММАВӢ.

    ``PROTECT``: акс, ки муштарӣ мебинад, набояд бо нест кардани сатри
    ``FileObject`` ба пайванди шикаста табдил ёбад.

    Санҷиши ``is_private`` дар ин ҷадвал ТАКРОР намешавад ва ҳамчун майдон
    нигоҳ дошта намешавад: манбаи ягонаи ҳақиқат худи ``FileObject.is_private``
    аст. Нусхаи он дар ин ҷо метавонист аз ҳақиқат ҷудо шавад ва маҳз ҳамон
    нусхаи кӯҳна акси хусусиро мекушод. Ба ҷои он қоида ду бор ҳамчун ФИЛТР
    иҷро мешавад: ҳангоми ``publish`` (blocker) ва ҳангоми сохтани snapshot.
    """

    publication = models.ForeignKey(
        CustomerProgressPublication, on_delete=models.CASCADE, related_name="media"
    )
    file = models.ForeignKey("files.FileObject", on_delete=models.PROTECT, related_name="+")
    caption = models.CharField(max_length=255, blank=True, default="")
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        db_table = "portal_customer_progress_media"
        ordering = ["sort_order", "created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["publication", "file"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_progress_media_file",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "publication"]),
        ]

    def __str__(self) -> str:
        # БЕ ``object_key`` ва БЕ ``caption``.
        return f"progress-media:{self.publication_id}:{self.pk}"
