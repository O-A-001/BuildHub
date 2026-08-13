"""Serializer-ҳои доменҳои АМАЛИЁТИИ сарҳади берунӣ (Phase 12, §W1-C).

*** ЧАРО ҲАР ҶО РӮЙХАТИ ОШКОРИ ``fields``, ҲЕҶ ГОҲ ``__all__`` ***

``fields = "__all__"`` дар сарҳади ДОХИЛӢ хатои услуб аст; дар сарҳади БЕРУНӢ
он дари кушода аст. Мавҷи оянда ба ``WorkerProfile`` майдони ``salary``-ро
илова мекунад — ва он ҳамон рӯз, бе як сатри код, бе review, ба ҳар мизоҷи
беруна равон мешавад. Рӯйхати сафед ин ҳодисаро ба хатои МУШАХХАС табдил
медиҳад: майдони нав то он даме, ки касе онро ошкоро нанависад, аз сарҳад
намебарояд.

*** ЧӢ ҚАСДАН БЕРУН МОНД ***

* ``created_by``/``updated_by``/``deleted_by``/``posted_by``/``reported_by``
  — инҳо кормандони ДОХИЛии мост. Мизоҷи берунӣ ба феҳристи кормандони мо
  ҳақ надорад ва ҳар яке аз ин FK-ҳо як номи воқеиро берун мебарорад.
* ``notes``/``reason``/``blocked_reason``/``cancel_reason``/``match_flags``
  — эзоҳи ДОХИЛӢ. Он барои муколамаи дохилӣ навишта шудааст ва мизоҷ онро
  дар ҳисоботи худ намоиш медиҳад.
* **молия:** ``StockItem.average_cost`` (нархи хариди мо → маржа бо як
  тарҳ ҳисоб мешавад), ``discount_amount`` (тахфифи шартномавӣ),
  ``PaymentRecord.payment_reference`` дар шакли ХОМ (реквизити бонкӣ).
  ``total_amount`` кофист: он ҳуҷҷати расмӣ аст ва мизоҷ ҳақ дорад онро
  бигирад.
* **кадрҳо:** ``date_of_birth``, ``gender``, ``personal_phone``,
  ``personal_email``, ``work_phone``, ``work_email``, ``photo``, ``user``,
  ``primary_branch``, суроға ва тамоси фавқулодда — маълумоти ШАХСӢ. Аз
  ``WorkerProfile`` танҳо шиноса, ном, вазифа, ҳолат ва сана-ҳои шуғл
  мебароянд. Дар модел ҳоло ҳеҷ майдони музд нест — вале тести
  ``test_employees_never_expose_pii_or_pay`` номи онро ПЕШАКӢ манъ мекунад, то
  мавҷи муздгирии оянда онро хомӯшона илова карда натавонад.
* ``ProgressUpdate.location``, ``AttendanceRecord.project``/``shift`` —
  на бо сабаби махфият, балки бо сабаби АНДОЗА: ҳар майдони қарордоди
  оммавӣ абадист ва бе талаботи маълум илова намешавад.

*** ЧАРО ПУЛ САТР АСТ ***

``Decimal`` дар JSON ба ``float`` табдил меёфт ва ``1234.56`` дар мизоҷи
JavaScript ба ``1234.5599999999999`` мешуд. Дар ҳисоботи молиявӣ ин хато
ғайри қобили шарҳ аст. DRF бо ``COERCE_DECIMAL_TO_STRING`` ҳамин корро
мекунад, вале ин ҷо ҳар майдони пулӣ ОШКОР эълон мешавад: танзими глобалӣ
метавонад иваз шавад, қарордоди оммавӣ — не.
"""

from __future__ import annotations

from typing import Any, ClassVar

from rest_framework import serializers

from apps.construction.models_progress import ProgressUpdate
from apps.construction.models_task import ConstructionTask
from apps.finance.models_invoice import PaymentRecord, VendorInvoice
from apps.finance.services_payment import mask_reference
from apps.procurement.models_orders import PurchaseOrder
from apps.procurement.models_suppliers import Supplier
from apps.warehouse.models_stock import StockItem, StockMovement
from apps.workforce.models_attendance import AttendanceRecord
from apps.workforce.models_worker import WorkerProfile

__all__ = [
    "EXT_OPS_SERIALIZERS",
    "ExtAttendanceSerializer",
    "ExtConstructionTaskSerializer",
    "ExtEmployeeSerializer",
    "ExtPaymentSerializer",
    "ExtProgressSerializer",
    "ExtPurchaseOrderSerializer",
    "ExtStockItemSerializer",
    "ExtStockMovementSerializer",
    "ExtSupplierSerializer",
    "ExtVendorInvoiceSerializer",
    "declared_fields",
]


def money() -> serializers.DecimalField:
    """Майдони ПУЛӢ — ҳамеша сатр, ҳеҷ гоҳ ``float`` (ниг. docstring-и модул)."""
    return serializers.DecimalField(
        max_digits=18, decimal_places=2, read_only=True, coerce_to_string=True
    )


def quantity(decimal_places: int) -> serializers.DecimalField:
    """Миқдор/фоиз — ҳамон қоида: сатр, на ``float``.

    Аниқӣ аз модел меояд (3 барои захира, 2 барои фоиз, 4 барои ченкунӣ) —
    буридани он дар сарҳад маънои гум кардани маълумотро дошт.
    """
    return serializers.DecimalField(
        max_digits=18, decimal_places=decimal_places, read_only=True, coerce_to_string=True
    )


def fk(source: str) -> serializers.UUIDField:
    """Пайванд ҳамчун UUID-и хом, БЕ ҷадвали дигар.

    ``PrimaryKeyRelatedField`` ҳамон қиматро медиҳад, вале объекти ``UUID``
    бармегардонад; ``UUIDField`` сатри канонӣ медиҳад — маҳз он чизе, ки
    мизоҷи мошинӣ бо ``==`` муқоиса мекунад. Ҳарду ба база намебароянд:
    қимат аз сутуни ``*_id``-и худи сатр гирифта мешавад.
    """
    return serializers.UUIDField(source=source, read_only=True)


# =============================================================================
# construction.read
# =============================================================================
class ExtConstructionTaskSerializer(serializers.ModelSerializer):
    """``/construction/tasks/`` — воҳиди кории сохтмон.

    ``responsible_user``/``completed_by``/``verified_by`` берун монданд: онҳо
    номи корманди МОро мебароранд. Санаҳои воқеӣ ва фоиз мемонанд — маҳз онҳо
    ба ҷадвали кории мизоҷ лозиманд.
    """

    project = fk("project_id")
    wbs_node = fk("wbs_node_id")
    location = fk("location_id")
    progress_percent = quantity(2)
    estimated_hours = quantity(2)

    class Meta:
        model = ConstructionTask
        fields: ClassVar[tuple[str, ...]] = (
            "id",
            "project",
            "wbs_node",
            "location",
            "title",
            "description",
            "status",
            "priority",
            "planned_start_date",
            "planned_end_date",
            "actual_start_date",
            "actual_end_date",
            "progress_percent",
            "estimated_hours",
            "started_at",
            "completed_at",
            "verified_at",
            "created_at",
            "updated_at",
        )


class ExtProgressSerializer(serializers.ModelSerializer):
    """``/construction/progress/`` — эъломияи пешрафти ТАСДИҚШУДА.

    ``wbs_code``/``wbs_name`` ошкоро кушода мешаванд: бе онҳо мизоҷ маҷбур
    буд барои ҳар сатр як дархости иловагӣ занад, то бифаҳмад пешрафт ба
    кадом кор тааллуқ дорад — маҳз ҳамон N+1, вале дар тарафи ӯ.
    """

    project = fk("project_id")
    wbs_node = fk("wbs_node_id")
    wbs_code = serializers.CharField(source="wbs_node.code", read_only=True)
    wbs_name = serializers.CharField(source="wbs_node.name", read_only=True)
    percent = quantity(2)
    previous_percent = quantity(2)
    delta_percent = quantity(2)

    class Meta:
        model = ProgressUpdate
        fields: ClassVar[tuple[str, ...]] = (
            "id",
            "project",
            "wbs_node",
            "wbs_code",
            "wbs_name",
            "task_id",
            "method",
            "status",
            "percent",
            "previous_percent",
            "delta_percent",
            "reported_at",
            "approved_at",
            "created_at",
            "updated_at",
        )


# =============================================================================
# procurement.read
# =============================================================================
class ExtPurchaseOrderSerializer(serializers.ModelSerializer):
    """``/procurement/orders/`` — фармоиши харид.

    ``discount_amount`` берун монд: он натиҷаи гуфтушуниди ШАРТНОМАВИИ мо бо
    таъминкунанда аст. ``subtotal``/``tax_amount``/``total_amount`` кофиянд —
    ``total_amount`` худи маблағи ҳуҷҷат аст ва ҳеҷ ҳисоби иловагӣ намехоҳад.
    """

    supplier = fk("supplier_id")
    supplier_name = serializers.CharField(source="supplier.legal_name", read_only=True)
    project = fk("project_id")
    warehouse = fk("warehouse_id")
    subtotal = money()
    tax_percent = quantity(2)
    tax_amount = money()
    total_amount = money()

    class Meta:
        model = PurchaseOrder
        fields: ClassVar[tuple[str, ...]] = (
            "id",
            "number",
            "status",
            "supplier",
            "supplier_name",
            "project",
            "warehouse",
            "currency",
            "subtotal",
            "tax_percent",
            "tax_amount",
            "total_amount",
            "delivery_terms",
            "payment_terms",
            "issued_at",
            "created_at",
            "updated_at",
        )


class ExtSupplierSerializer(serializers.ModelSerializer):
    """``/procurement/suppliers/`` — корти таъминкунанда.

    ``rating``/``risk_status``/``notes`` берун монданд: онҳо БАҲОи ДОХИЛИИ
    мо дар бораи тарафи сеюманд. Агар ҳамон таъминкунанда рӯзе калиди API
    гирад (ё мизоҷ ҳисоботро бо ӯ мубодила кунад), ин се майдон ҳуҷҷати
    даъво мешуданд. Реквизитҳои расмӣ (``tax_id``, ``registration_number``)
    мемонанд — онҳо аллакай дар ҳар ҳуҷҷати расмӣ ҳастанд.
    """

    minimum_order_amount = money()

    class Meta:
        model = Supplier
        fields: ClassVar[tuple[str, ...]] = (
            "id",
            "supplier_code",
            "legal_name",
            "display_name",
            "tax_id",
            "registration_number",
            "status",
            "currency",
            "payment_terms",
            "lead_time_days",
            "minimum_order_amount",
            "created_at",
            "updated_at",
        )


# =============================================================================
# warehouse.read
# =============================================================================
class ExtStockItemSerializer(serializers.ModelSerializer):
    """``/warehouse/stock/`` — бақияи ҷорӣ аз рӯи анбор/мавод.

    ``average_cost`` БЕРУН аст ва ин муҳимтарин хориҷкунии ин файл аст:
    он нархи миёнаи ХАРИДи мост. Мизоҷе, ки ҳам ин рақамро мебинад ва ҳам
    нархи фурӯши моро, маржаи моро бо як тарҳ мегирад.

    ``quantity_available`` (= ``on_hand - reserved``) ҳисоб карда мешавад ва
    дар база нест — вале маҳз ӯ ба BI лозим аст, вагарна ҳар мизоҷ ҳамин
    тарҳро худаш такрор мекард ва як рӯз хато мекард.
    """

    warehouse = fk("warehouse_id")
    warehouse_code = serializers.CharField(source="warehouse.code", read_only=True)
    material = fk("material_id")
    material_sku = serializers.CharField(source="material.sku", read_only=True)
    material_name = serializers.CharField(source="material.name", read_only=True)
    unit = serializers.CharField(source="material.base_unit.code", read_only=True)
    quantity_on_hand = quantity(3)
    quantity_reserved = quantity(3)
    quantity_in_transit = quantity(3)
    quantity_available = quantity(3)

    class Meta:
        model = StockItem
        fields: ClassVar[tuple[str, ...]] = (
            "id",
            "warehouse",
            "warehouse_code",
            "material",
            "material_sku",
            "material_name",
            "unit",
            "quantity_on_hand",
            "quantity_reserved",
            "quantity_in_transit",
            "quantity_available",
            "created_at",
            "updated_at",
        )


class ExtStockMovementSerializer(serializers.ModelSerializer):
    """``/warehouse/movements/`` — сарлавҳаи ҳуҷҷати ҳаракат.

    Сатрҳо (``StockMovementLine``) қасдан ин ҷо НЕСТАНД: рӯйхати сарлавҳаҳо
    бо сатрҳо ба ``prefetch``-и беохир табдил меёфт ва як саҳифаи 200-сатра
    метавонист ҳазорҳо сатри фарзандро кашад. Барои BI сарлавҳа + ``reference_*``
    кофист, то ҳуҷҷати манбаъро худаш пайваст кунад.
    """

    warehouse = fk("warehouse_id")
    destination_warehouse = fk("destination_warehouse_id")

    class Meta:
        model = StockMovement
        fields: ClassVar[tuple[str, ...]] = (
            "id",
            "number",
            "movement_type",
            "status",
            "warehouse",
            "destination_warehouse",
            "reference_type",
            "reference_id",
            "posted_at",
            "created_at",
            "updated_at",
        )


# =============================================================================
# finance.read
# =============================================================================
class ExtVendorInvoiceSerializer(serializers.ModelSerializer):
    """``/finance/invoices/`` — ҳисобномаи таъминкунанда.

    Маҳз ин ресурс интегратсияи 1С/бухгалтериро мебандад. Аз ин рӯ
    ``outstanding_amount`` (қарзи боқимонда) ошкоро дода мешавад: он ТАРҲи
    оддист, вале ҳар мизоҷ онро худаш ҳисоб карда, як рӯз ``paid_amount``-и
    кӯҳнаро истифода мебурд.

    ``match_status``/``match_flags`` берун монданд — онҳо натиҷаи назорати
    ДОХИЛИИ мутобиқати сеҷониба мебошанд, на ҳолати ҳуҷҷат.
    """

    project = fk("project_id")
    supplier = fk("supplier_id")
    supplier_name = serializers.SerializerMethodField()
    purchase_order = fk("purchase_order_id")
    subtotal = money()
    tax_amount = money()
    total_amount = money()
    paid_amount = money()
    outstanding_amount = money()

    class Meta:
        model = VendorInvoice
        fields: ClassVar[tuple[str, ...]] = (
            "id",
            "number",
            "invoice_number",
            "status",
            "project",
            "supplier",
            "supplier_name",
            "purchase_order",
            "invoice_date",
            "due_date",
            "currency",
            "subtotal",
            "tax_amount",
            "total_amount",
            "paid_amount",
            "outstanding_amount",
            "created_at",
            "updated_at",
        )

    def get_supplier_name(self, obj: VendorInvoice) -> str:
        """Номи тарафи муқобил аз ҳамон манбае, ки пур шудааст.

        ``counterparty_label``-и модел ``str(supplier)`` медиҳад (код + ном) —
        барои мизоҷи мошинӣ ин ду маълумот дар як сатр аст. Ин ҷо танҳо НОМ
        меравад; код аллакай дар ``/procurement/suppliers/`` ҳаст.
        """
        supplier = obj.supplier
        if supplier is not None:
            return supplier.legal_name
        return obj.counterparty_name


class ExtPaymentSerializer(serializers.ModelSerializer):
    """``/finance/payments/`` — пардохти воқеӣ.

    ``payment_reference`` (рақами супоришномаи бонкӣ) ХОМ берун НАМЕРАВАД.
    Вале онро тамоман нест кардан ҳам нодуруст мебуд: маҳз ӯ ягона калиди
    мутобиқати пардохт бо выпискаи бонк аст. Аз ин рӯ ҳамон қоидаи Phase 6
    кор мефармояд — ``mask_reference`` (танҳо 4 аломати охир). Функсия аз
    ``services_payment`` ГИРИФТА мешавад, на такрор: нусхаи дуюм рӯзе аз
    аслаш ҷудо мешуд ва ду дараҷаи махфият пайдо мешуд.
    """

    project = fk("project_id")
    supplier = fk("supplier_id")
    invoice = fk("invoice_id")
    amount = money()
    payment_reference_masked = serializers.SerializerMethodField()

    class Meta:
        model = PaymentRecord
        fields: ClassVar[tuple[str, ...]] = (
            "id",
            "number",
            "status",
            "project",
            "supplier",
            "invoice",
            "payment_date",
            "currency",
            "amount",
            "method",
            "payment_reference_masked",
            "created_at",
            "updated_at",
        )

    def get_payment_reference_masked(self, obj: PaymentRecord) -> str:
        return mask_reference(obj.payment_reference)


# =============================================================================
# workforce.read
# =============================================================================
class ExtEmployeeSerializer(serializers.ModelSerializer):
    """``/workforce/employees/`` — феҳристи кормандон БЕ ҳеҷ PII.

    Рӯйхат қасдан кӯтоҳтарини тамоми файл аст: шиноса, ном, вазифа, ҳолат ва
    сана-ҳои шуғл. Ҳар чизи дигар — санаи таваллуд, ҷинс, ҳуҷҷат, суроға,
    телефон, e-mail, акс — маълумоти ШАХСИИ корманд аст ва ба мизоҷи мо
    тааллуқ надорад: ризоияти корманд ба мо дода шудааст, на ба тарафи сеюм.

    Ҳатто ``work_phone``/``work_email`` берун монданд. Онҳо камтар ҳассосанд,
    вале ба ягон кейси эълоншуда (муздгирӣ, ҳозирӣ, ҳисоби қувваи корӣ) лозим
    нестанд — ва ҳар майдони «эҳтимол лозим шавад» дар қарордоди оммавӣ абадӣ
    мемонад.
    """

    trade = serializers.SerializerMethodField()

    class Meta:
        model = WorkerProfile
        fields: ClassVar[tuple[str, ...]] = (
            "id",
            "worker_number",
            "first_name",
            "last_name",
            "display_name",
            "employment_type",
            "trade",
            "status",
            "hire_date",
            "end_date",
            "created_at",
            "updated_at",
        )

    def get_trade(self, obj: WorkerProfile) -> str | None:
        """Номи касби асосӣ (``None`` — таъин нашудааст).

        ``SerializerMethodField``, на ``source="primary_trade.name"``: FK
        nullable аст ва DRF занҷири ``None.name``-ро ба ``SkipField`` табдил
        медиҳад — яъне калиди ``trade`` дар як сатр ҲАСТ ва дар дигаре НЕСТ.
        Шакли ноустувори ҷавоб маҳз он чизест, ки парсери мизоҷро мешиканад.
        """
        trade = obj.primary_trade
        return trade.name if trade is not None else None


class ExtAttendanceSerializer(serializers.ModelSerializer):
    """``/workforce/attendance/`` — танҳо вақт ва ҳолат.

    Маҳз ин ресурс ба системаи муздгирии мизоҷ меравад. Аз ин рӯ ҳисоби музд
    дар тарафи ӯ мемонад: мо соатҳоро медиҳем, вай тарифи худро медонад.
    Ҳеҷ тариф, ҳеҷ маблағ ва ҳеҷ маълумоти шахсӣ аз ин ҷо намебарояд —
    ``worker`` танҳо UUID аст ва номро мизоҷ аз ``/workforce/employees/``
    мегирад.
    """

    employee = fk("worker_id")

    class Meta:
        model = AttendanceRecord
        fields: ClassVar[tuple[str, ...]] = (
            "id",
            "employee",
            "date",
            "check_in",
            "check_out",
            "worked_minutes",
            "break_minutes",
            "late_minutes",
            "early_leave_minutes",
            "overtime_minutes",
            "status",
            "created_at",
            "updated_at",
        )


#: Ҳамаи serializer-ҳои ин модул — барои тести назорати рӯйхати сафед.
#:
#: Рӯйхат ошкор аст, на ``vars(module)``-и худкор: тест бояд ба ФАРОМӮШ
#: КАРДАНи сабти нав низ дошта бошад — ``__all__`` ва ин кортеж ҳамеша
#: баробаранд ва тест маҳз ҳамин баробариро месанҷад.
EXT_OPS_SERIALIZERS: tuple[type[serializers.ModelSerializer], ...] = (
    ExtConstructionTaskSerializer,
    ExtProgressSerializer,
    ExtPurchaseOrderSerializer,
    ExtSupplierSerializer,
    ExtStockItemSerializer,
    ExtStockMovementSerializer,
    ExtVendorInvoiceSerializer,
    ExtPaymentSerializer,
    ExtEmployeeSerializer,
    ExtAttendanceSerializer,
)


def declared_fields(serializer_class: type[serializers.ModelSerializer]) -> tuple[str, ...]:
    """Рӯйхати сафеди эъломшуда — ёридиҳанда барои тест ва ҳуҷҷат."""
    meta: Any = serializer_class.Meta
    return tuple(meta.fields)
