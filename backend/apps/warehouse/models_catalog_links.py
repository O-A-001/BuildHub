"""Пайванди Material -> procurement.Supplier (ФАЪОЛ НЕСТ — то мавҷи W2).

*** ЧАРО ИН ФАЙЛ ҲОЛО ДАР БАРЕЛИ `models.py` НЕСТ ***

`MaterialSupplier` ба `procurement.Supplier` истинод мекунад, ки онро мавҷи
W2 месозад. Агар ин модул ҲОЗИР import мешуд, Django ҳангоми боркунии app
истиноди ҳалнашударо ба реестр меандохт: `manage.py check` бо
`fields.E300` меафтод ва `makemigrations warehouse` мигратсияи вобаста ба
app-и ҳанӯз холиро месохт. Барои ҳамин:

1. ИН ФАЙЛРО ТО W2 ДАР ҲЕҶ ҶО IMPORT НАКУН (на дар `models.py`, на дар
   serializer/view).
2. Оркестратор дар W2, пас аз пайдо шудани `procurement.Supplier`, сатри
   `from .models_catalog_links import *  # noqa: E402,F403`-ро ба барели
   `apps/warehouse/models.py` илова мекунад ва мигратсияи навбатии warehouse
   ин ҷадвалро месозад.

Худи модел аллакай пурра навишта шудааст, то W2 танҳо фаъолсозиро талаб
кунад, на тарҳрезиро.
"""

from __future__ import annotations

from django.db import models

from apps.common.domain import InventoryModel

from .models_catalog import Material, UnitOfMeasure

__all__ = ["MaterialSupplier"]


class MaterialSupplier(InventoryModel):
    """Кадом таъминкунанда ин маводро бо кадом шарт медиҳад.

    Нархи охирин ин ҷо КЭШИ маълумотӣ аст (аз нархномаҳо/PO-ҳо навсозӣ
    мешавад), на манбаи ҳақиқат — манбаъ ҳуҷҷатҳои procurement мебошанд.
    """

    material = models.ForeignKey(Material, on_delete=models.CASCADE, related_name="supplier_links")
    #: Истиноди сатрӣ ҚАСДАН: модел дар мавҷи W2 сохта мешавад.
    supplier = models.ForeignKey(
        "procurement.Supplier", on_delete=models.CASCADE, related_name="material_links"
    )
    supplier_sku = models.CharField(max_length=64, blank=True, default="")
    #: Воҳиди харид метавонад аз воҳиди асосии мавод фарқ кунад (халта vs кг).
    purchase_unit = models.ForeignKey(
        UnitOfMeasure, null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    last_price = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, default="TJS")
    min_order_qty = models.DecimalField(max_digits=14, decimal_places=3, null=True, blank=True)
    lead_time_days = models.PositiveIntegerField(null=True, blank=True)
    is_preferred = models.BooleanField(default=False)

    class Meta:
        db_table = "warehouse_material_supplier"
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "material", "supplier"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_warehouse_matsupplier_pair",
            ),
            models.CheckConstraint(
                condition=models.Q(last_price__isnull=True) | models.Q(last_price__gte=0),
                name="ck_warehouse_matsupplier_price_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(min_order_qty__isnull=True) | models.Q(min_order_qty__gt=0),
                name="ck_warehouse_matsupplier_moq_gt0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "material", "is_preferred"]),
        ]

    def __str__(self) -> str:
        # `material_id`/`supplier_id`-ро истифода намебарем: то фаъолсозии W2
        # модели `procurement.Supplier` вуҷуд надорад ва django-stubs барои
        # синфи бо истиноди ҳалнашуда атрибутҳои `*_id`-ро намесозад.
        return self.supplier_sku or str(self.pk)
