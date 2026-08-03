"""Шаблонҳои WBS — дарахти омодаи кор, ки ба лоиҳа татбиқ мешавад (Phase 5.1).

*** ЧАРО ШАБЛОН ҶАДВАЛИ ҶУДОГОНА ДОРАД, НА «ЛОИҲАИ НАМУНАВӢ» ***

Роҳи осон ин буд, ки як лоиҳаи «эталон» нигоҳ дошта шавад ва WBS-и он нусха
бардошта шавад. Ин ду камбудии ҷиддӣ меовард: эталон дар ҳамаи ҳисоботҳо,
ҷустуҷӯ ва ҳисоби пешрафт ҳамчун лоиҳаи ВОҚЕӢ пайдо мешуд, ва ҳар тағйири
эталон ба таърихи лоиҳаҳои аллакай сохташуда рабт пайдо мекард. Ҷадвали
ҷудогона ин ду чизро аз ҳам ҷудо мекунад: шаблон ҳеҷ гоҳ дар домени иҷроӣ
намеояд ва пас аз татбиқ бо гиреҳҳои сохташуда ҳеҷ пайванди зинда надорад.

*** ЧАРО `WbsTemplateApplication` ***

«Идемпотентӣ бо калид» бе ҷадвали сабт имконнопазир аст: агар клиент дар
шабакаи бад POST-ро такрор кунад, бе ин сатр дарахт ДУ маротиба сохта мешуд
ва кодҳои такрорӣ бо суффикс «-2» пайдо мешуданд — яъне такрори хомӯшона на
ҳамчун хато, балки ҳамчун маълумоти дуруст менамуд. Сатри татбиқ калидро дар
доираи (ширкат, лоиҳа) ЯГОНА мекунад ва такрор ҳамон натиҷаро бармегардонад.

Дарахти шаблон ҳамон қарордоди `path`/`depth`-и `WorkBreakdownNode`-ро дорад,
то ҳисоби умқи натиҷавӣ пеш аз татбиқ БЕ рекурсия имконпазир бошад.
"""

from __future__ import annotations

import uuid
from decimal import Decimal
from typing import TYPE_CHECKING

from django.conf import settings
from django.db import models

from apps.common.domain import InventoryModel
from apps.common.models import TenantOwnedModel

from .models import MAX_WBS_DEPTH, WorkBreakdownNode


class WbsTemplate(InventoryModel):
    """Шаблони сохтори кор дар доираи як ширкат.

    Шаблон ҳамеша ба ширкат тааллуқ дорад — ҳатто «системӣ». Шаблони воқеан
    глобалӣ (бе ширкат) маънои онро дошт, ки як ҷадвал ҳам tenant-ӣ ва ҳам
    глобалӣ бошад ва ҳар пурсиш истисно гирад; ба ҷои он шаблонҳои системӣ
    ҳангоми сохтани ширкат нусхабардорӣ мешаванд ва бо `is_system` қулф
    мемонанд.
    """

    class Scope(models.TextChoices):
        RESIDENTIAL = "residential", "Residential"
        COMMERCIAL = "commercial", "Commercial"
        MIXED = "mixed", "Mixed use"
        INFRASTRUCTURE = "infrastructure", "Infrastructure"
        GENERIC = "generic", "Generic"

    code = models.CharField(max_length=64)
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    scope = models.CharField(max_length=20, choices=Scope.choices, default=Scope.GENERIC)
    #: Танҳо хондан аз API: шаблони системӣ таҳрир ва нест карда намешавад.
    #: Санҷиш дар қабати service аст, на дар serializer — ҳар роҳи навиштан
    #: (import, seed, API) аз ҳамон як дарвоза мегузарад.
    is_system = models.BooleanField(default=False)
    #: Версияи МАЗМУН (на `row_version`-и optimistic lock). Ҳар нашри нави
    #: шаблон сатри нав бо ҳамон `code` ва `version`-и калонтар месозад, то
    #: татбиқҳои кӯҳна маълум монанд, ки аз кадом мазмун омадаанд.
    version = models.PositiveIntegerField(default=1)
    is_active = models.BooleanField(default=True)

    class Meta:
        app_label = "construction"
        db_table = "construction_wbs_template"
        ordering = ["name", "-version"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code", "version"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_wbs_template_code_version",
            ),
            models.CheckConstraint(
                condition=models.Q(version__gte=1),
                name="ck_wbs_template_version_positive",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "is_active"]),
            models.Index(fields=["company", "scope"]),
        ]

    def __str__(self) -> str:
        return f"{self.code} v{self.version} — {self.name}"


class WbsTemplateNode(InventoryModel):
    """Гиреҳи дарахти шаблон.

    `path`/`depth` ҳамон маънои `WorkBreakdownNode`-ро доранд (ниг. docstring-и
    он): `path` занҷири UUID-ҳои волидайн бо `/` аст ва ХУДИ гиреҳро дар бар
    намегирад. Ин такрори «беҳуда» нест — маҳз ҳамин кэш имкон медиҳад, ки
    баландии шаблон бо ЯК пурсиши `MAX(depth)` гирифта шавад ва пеш аз татбиқ
    маълум шавад, ки дарахти натиҷавӣ аз `MAX_WBS_DEPTH` мегузарад ё не.
    """

    template = models.ForeignKey(WbsTemplate, on_delete=models.CASCADE, related_name="nodes")
    parent = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.CASCADE, related_name="children"
    )
    path = models.CharField(max_length=512, blank=True, default="", db_index=True)
    depth = models.PositiveSmallIntegerField(default=0)

    node_type = models.CharField(
        max_length=20,
        choices=WorkBreakdownNode.NodeType.choices,
        default=WorkBreakdownNode.NodeType.WORK_PACKAGE,
    )
    code = models.CharField(max_length=64)
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    sort_order = models.PositiveIntegerField(default=0)
    weight = models.DecimalField(max_digits=10, decimal_places=4, default=Decimal("1"))
    #: Давомнокии пешниҳодӣ — ҳангоми татбиқ ба ҷадвал нусха карда мешавад
    #: (Phase 5.2 онро мехонад). Nullable: на ҳар банди шаблон мӯҳлат дорад.
    default_duration_days = models.PositiveSmallIntegerField(null=True, blank=True)

    if TYPE_CHECKING:
        # *** ЧАРО ИН ЭЪЛОНҲО ***
        # `django-stubs` сутуни `<fk>_id`-ро танҳо барои моделҳое месозад, ки
        # Django худаш бор кардааст — яъне барои `models.py`. Ин модул то
        # васли barrel-и оркестратор бор намешавад, бинобар ин `parent_id`
        # барои type checker вуҷуд надорад. Хондани `parent.id` ба ҷои он
        # барои ҲАР гиреҳи шаблон як пурсиши иловагӣ меовард — эълони
        # `TYPE_CHECKING` ройгон аст ва дар runtime тамоман ноаён аст.
        template_id: uuid.UUID
        parent_id: uuid.UUID | None

    class Meta:
        app_label = "construction"
        db_table = "construction_wbs_template_node"
        ordering = ["template", "path", "sort_order", "code"]
        constraints = [
            models.UniqueConstraint(
                fields=["template", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_wbs_template_node_code",
            ),
            models.CheckConstraint(
                condition=models.Q(depth__lte=MAX_WBS_DEPTH),
                name="ck_wbs_template_depth_bounded",
            ),
            models.CheckConstraint(
                condition=models.Q(weight__gt=0),
                name="ck_wbs_template_weight_positive",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "template"]),
            models.Index(fields=["template", "parent", "sort_order"]),
        ]

    def __str__(self) -> str:
        return f"{self.code} — {self.name}"


class WbsTemplateApplication(TenantOwnedModel):
    """Сабти як татбиқи шаблон ба лоиҳа — калиди идемпотентӣ.

    Сатр пас аз сохтан тағйир намеёбад: он ҳуҷҷати «чӣ шуд» аст, на ҳолати
    зинда. Барои ҳамин `VersionedModel` надорад — чизе нест, ки бо optimistic
    lock муҳофизат шавад.
    """

    template = models.ForeignKey(WbsTemplate, on_delete=models.PROTECT, related_name="applications")
    project = models.ForeignKey(
        "projects.Project", on_delete=models.CASCADE, related_name="wbs_template_applications"
    )
    #: Гиреҳе, ки дарахти шаблон ба зери он часпонида шуд (`NULL` = решаи лоиҳа).
    parent = models.ForeignKey(
        WorkBreakdownNode, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    idempotency_key = models.CharField(max_length=128)
    #: Версияи мазмуни шаблон дар лаҳзаи татбиқ — шаблон баъдтар нашри нав
    #: мегирад ва бе ин сабт маълум намешуд, ки лоиҳа аз кадом мазмун сохта шуд.
    template_version = models.PositiveIntegerField(default=1)
    created_count = models.PositiveIntegerField(default=0)
    #: `code`-и шаблон -> коди воқеан сохташуда. Танҳо кодҳои ТАҒЙИРЁФТА
    #: (бо суффикс) сабт мешаванд, то сатр беҳуда варам накунад.
    renamed_codes = models.JSONField(default=dict, blank=True)
    root_node_ids = models.JSONField(default=list, blank=True)
    #: `WbsTemplateNode.id` -> `WorkBreakdownNode.id`. Маҳз ин харита такрори
    #: дархостро ба ҷавоби МАЪНОДОР мубаддал мекунад: гиреҳҳои воқеӣ аз база
    #: хонда мешаванд, на суратгирии JSON-и лаҳзаи татбиқ, бинобар ин ҷавоби
    #: идемпотентӣ ҳолати ҳозираи дарахтро нишон медиҳад.
    node_map = models.JSONField(default=dict, blank=True)
    applied_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    applied_at = models.DateTimeField(auto_now_add=True, db_index=True)

    if TYPE_CHECKING:
        # Ниг. шарҳи ҳамноми `WbsTemplateNode`.
        template_id: uuid.UUID
        project_id: uuid.UUID
        parent_id: uuid.UUID | None

    class Meta:
        app_label = "construction"
        db_table = "construction_wbs_template_application"
        ordering = ["-applied_at"]
        constraints = [
            # Калид дар доираи (ширкат, лоиҳа) ягона аст, на дар доираи шаблон:
            # такрори дархост бо ҳамон калид, вале шаблони дигар ҳам бояд
            # такрор ҳисоб шавад — вагарна retry-и нодуруст ду дарахт месохт.
            models.UniqueConstraint(
                fields=["company", "project", "idempotency_key"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_wbs_template_application_key",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "project"]),
        ]

    def __str__(self) -> str:
        # Калид ҳам шаблон, ҳам ҷои часпишро дар бар мегирад, бинобар ин барои
        # log ва audit аз ҷуфти ID хондатар аст.
        return f"apply:{self.idempotency_key}"
