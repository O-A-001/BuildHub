"""Феҳристи мавод — воҳидҳо, табдилҳо, категорияҳо, мавод ва штрих-кодҳо (Phase 6.3).

*** ЧАРО ТАБДИЛИ ВОҲИДҲО МОДЕЛИ АЛОҲИДА АСТ ***

Дар аввал васваса буд, ки дар `UnitOfMeasure` майдони `base_factor` гузошта
шавад («ҳама чиз ба воҳиди асосии категория табдил меёбад»). Ин барои `kg↔ton`
кор мекунад, вале барои воҳидҳои амалии сохтмон — «халта (50 кг)», «қуттӣ
(24 дона)» — не: коэффисиент на ба категория, балки ба ҶУФТИ мушаххас тааллуқ
дорад. Барои ҳамин ҷуфтҳо сатрҳои ҷудогонаанд ва `services_units.convert`
детерминистӣ аст: аввал ҷуфти мустақим, баъд баръакс, ҳеҷ роҳи транзитивӣ
(A→B→C) ҷустуҷӯ намешавад — роҳи транзитивӣ метавонист вобаста ба тартиби
сатрҳо натиҷаи гуногун диҳад.

*** ЧАРО `MaterialSupplier` ДАР ИН ФАЙЛ НЕСТ ***

Он ба `procurement.Supplier` (мавҷи W2) вобаста аст — ниг.
`models_catalog_links.py`. Import кардани он то W2 мигратсияи шикастаро
месохт.
"""

from __future__ import annotations

from django.db import models

from apps.common.domain import InventoryModel

#: Умқи ҳадди аксари дарахти категорияҳо. Чор сатҳ (гурӯҳ → зергурӯҳ → навъ →
#: зернавъ) барои феҳристи маводи сохтмон кофист; чуқуртар UI ва ҳисоботро
#: мекушад. Санҷиш дар қабати serializer/service аст, на CheckConstraint,
#: зеро умқ аз занҷири волидайн ҳисоб мешавад, на аз сутуни худи сатр.
MAX_CATEGORY_DEPTH = 4


class UnitOfMeasure(InventoryModel):
    """Воҳиди ченак дар доираи ширкат (kg, m3, дона, халта...).

    Ҳар ширкат феҳристи худро дорад: «халта»-и як ширкат 25 кг, дигараш 50 кг
    аст, бинобар ин воҳидҳо глобалӣ нестанд ва ягонагии `code` танҳо дар
    доираи `company` санҷида мешавад.
    """

    class Category(models.TextChoices):
        MASS = "mass", "Mass"
        LENGTH = "length", "Length"
        AREA = "area", "Area"
        VOLUME = "volume", "Volume"
        COUNT = "count", "Count"
        OTHER = "other", "Other"

    code = models.CharField(max_length=32)
    name = models.CharField(max_length=128)
    category = models.CharField(max_length=16, choices=Category.choices, default=Category.OTHER)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "warehouse_unit_of_measure"
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_warehouse_uom_company_code",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "category"]),
            models.Index(fields=["company", "is_active"]),
        ]

    def __str__(self) -> str:
        return self.code


class UnitConversion(InventoryModel):
    """Коэффисиенти табдили ҷуфти воҳидҳои ЯК категория.

    `1 from_unit == factor × to_unit`. Ҷуфти баръакс сатри алоҳида талаб
    НАМЕКУНАД — `convert` худи ҳамин сатрро бо тақсим истифода мебарад. Агар
    ҳарду самт ошкоро сабт шаванд, коэффисиентҳо бояд мутақобил бошанд
    (санҷиш дар `services_units.validate_conversion`), вагарна ду роҳи ҳисоб
    ду натиҷа медод — табдил детерминистӣ намемонд.
    """

    from_unit = models.ForeignKey(
        UnitOfMeasure, on_delete=models.PROTECT, related_name="conversions_from"
    )
    to_unit = models.ForeignKey(
        UnitOfMeasure, on_delete=models.PROTECT, related_name="conversions_to"
    )
    #: 16,6 — на пул, балки коэффисиент: 0.000001 (мг→кг) то миллионҳо.
    factor = models.DecimalField(max_digits=16, decimal_places=6)

    class Meta:
        db_table = "warehouse_unit_conversion"
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(factor__gt=0),
                name="ck_warehouse_unitconv_factor_gt0",
            ),
            # Худтабдил (kg→kg) дар қабати база ҳам манъ аст — serializer
            # инро пештар мегирад, вале constraint роҳи ORM-и хомро мебандад.
            models.CheckConstraint(
                condition=~models.Q(from_unit=models.F("to_unit")),
                name="ck_warehouse_unitconv_not_self",
            ),
            models.UniqueConstraint(
                fields=["company", "from_unit", "to_unit"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_warehouse_unitconv_pair",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "from_unit", "to_unit"]),
        ]

    def __str__(self) -> str:
        return f"{self.from_unit_id}->{self.to_unit_id} x{self.factor}"


class MaterialCategory(InventoryModel):
    """Категорияи мавод — дарахти self-referencing бо умқи ≤ 4.

    Бар хилофи WBS ин ҷо кэши `path`/`depth` нест: дарахт хурд аст (даҳҳо
    сатр, на ҳазорҳо) ва умқ ≤ 4, бинобар ин занҷири волидайнро ҳангоми
    validation якбора хондан арзонтар аз нигоҳдории кэш аст.
    """

    parent = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="children"
    )
    code = models.CharField(max_length=64)
    name = models.CharField(max_length=255)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "warehouse_material_category"
        ordering = ["sort_order", "code"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "code"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_warehouse_matcat_company_code",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "parent"]),
        ]

    def __str__(self) -> str:
        return f"{self.code} {self.name}"


def category_depth(category: MaterialCategory | None) -> int:
    """Умқи гиреҳ аз реша (реша = 1); барои `None` сифр.

    Ҳадди аксар `MAX_CATEGORY_DEPTH` итератсия — занҷир аз он дарозтар шуда
    наметавонад, вале муҳофизат аз маълумоти вайрон (давраи тасодуфӣ дар база)
    боқӣ мемонад: аз `MAX_CATEGORY_DEPTH + 1` зиёд намеравад.
    """
    depth = 0
    node = category
    while node is not None and depth <= MAX_CATEGORY_DEPTH:
        depth += 1
        node = node.parent
    return depth


class Material(InventoryModel):
    """Корти мавод — воҳиди марказии феҳрист.

    `sku` идентификатори доимии тиҷоратист (дар ҳуҷҷатҳо, штрих-кодҳо ва
    ҳисоботҳо истифода мешавад), бинобар ин ягона дар доираи ширкат;
    `code` рамзи иловагии дохилист (масалан, аз системаи муҳосибӣ) ва ягонагӣ
    талаб намекунад. `base_unit` PROTECT аст: ҳазфи воҳиде, ки маводи зинда
    дорад, ҳамаи захира ва ҳаракатҳоро бемаъно мекард.
    """

    class MaterialType(models.TextChoices):
        CEMENT = "cement", "Cement"
        STEEL = "steel", "Steel"
        BRICK = "brick", "Brick"
        SAND = "sand", "Sand"
        AGGREGATE = "aggregate", "Aggregate"
        WOOD = "wood", "Wood"
        CABLE = "cable", "Cable"
        PIPE = "pipe", "Pipe"
        PAINT = "paint", "Paint"
        TILE = "tile", "Tile"
        GLASS = "glass", "Glass"
        INSULATION = "insulation", "Insulation"
        EQUIPMENT_PART = "equipment_part", "Equipment part"
        CONSUMABLE = "consumable", "Consumable"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        ACTIVE = "active", "Active"
        ARCHIVED = "archived", "Archived"

    sku = models.CharField(max_length=64)
    code = models.CharField(max_length=64, blank=True, default="")
    name = models.CharField(max_length=255)
    category = models.ForeignKey(
        MaterialCategory, null=True, blank=True, on_delete=models.PROTECT, related_name="materials"
    )
    base_unit = models.ForeignKey(UnitOfMeasure, on_delete=models.PROTECT, related_name="materials")
    material_type = models.CharField(
        max_length=32, choices=MaterialType.choices, default=MaterialType.OTHER
    )
    description = models.TextField(blank=True, default="")
    brand = models.CharField(max_length=128, blank=True, default="")
    manufacturer = models.CharField(max_length=255, blank=True, default="")
    #: Танҳо сохтори key -> scalar | рӯйхати scalar (санҷиш дар serializer).
    #: JSONField озод НЕСТ: сохтори чуқур ҳам UI-ро мекушад, ҳам ҷустуҷӯро.
    specifications = models.JSONField(default=dict, blank=True)
    dimensions = models.CharField(max_length=128, blank=True, default="")
    weight_kg = models.DecimalField(max_digits=12, decimal_places=3, null=True, blank=True)
    volume_m3 = models.DecimalField(max_digits=12, decimal_places=6, null=True, blank=True)
    reorder_level = models.DecimalField(max_digits=14, decimal_places=3, null=True, blank=True)
    safety_stock = models.DecimalField(max_digits=14, decimal_places=3, null=True, blank=True)
    lead_time_days = models.PositiveIntegerField(null=True, blank=True)
    shelf_life_days = models.PositiveIntegerField(null=True, blank=True)
    batch_tracked = models.BooleanField(default=False)
    serial_tracked = models.BooleanField(default=False)
    expiry_tracked = models.BooleanField(default=False)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT)

    class Meta:
        db_table = "warehouse_material"
        ordering = ["sku"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "sku"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_warehouse_material_company_sku",
            ),
            models.CheckConstraint(
                condition=models.Q(weight_kg__isnull=True) | models.Q(weight_kg__gte=0),
                name="ck_warehouse_material_weight_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(volume_m3__isnull=True) | models.Q(volume_m3__gte=0),
                name="ck_warehouse_material_volume_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(reorder_level__isnull=True) | models.Q(reorder_level__gte=0),
                name="ck_warehouse_material_reorder_gte0",
            ),
            models.CheckConstraint(
                condition=models.Q(safety_stock__isnull=True) | models.Q(safety_stock__gte=0),
                name="ck_warehouse_material_safety_gte0",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "material_type"]),
            models.Index(fields=["company", "category"]),
        ]

    def __str__(self) -> str:
        return f"{self.sku} {self.name}"


class MaterialBarcode(InventoryModel):
    """Штрих-коди мавод — як мавод метавонад чанд код дошта бошад.

    `value` дар доираи ширкат ягона аст (на дар доираи мавод): сканер аз рӯи
    қимат мавод меёбад ва як қимат ба ду мавод ишора карда наметавонад.
    """

    class BarcodeType(models.TextChoices):
        EAN13 = "ean13", "EAN-13"
        CODE128 = "code128", "Code 128"
        QR = "qr", "QR"
        MANUAL = "manual", "Manual"

    material = models.ForeignKey(Material, on_delete=models.CASCADE, related_name="barcodes")
    value = models.CharField(max_length=128)
    barcode_type = models.CharField(
        max_length=16, choices=BarcodeType.choices, default=BarcodeType.MANUAL
    )
    is_generated = models.BooleanField(default=False)

    class Meta:
        db_table = "warehouse_material_barcode"
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "value"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_warehouse_barcode_company_value",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "material"]),
        ]

    def __str__(self) -> str:
        return self.value
