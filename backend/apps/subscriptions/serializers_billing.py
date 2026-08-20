"""Serializer-ҳои биллинги платформа ва давраи ҳаёти обуна (Phase 11.7–11.10).

*** ЧАРО ҲАР НОМ БО ``Billing``/``Saas`` СAР МЕШАВАД ***

``drf-spectacular`` номи компонентро аз номи СИНФ мегирад. Дар система
аллакай ``InvoiceSerializer`` (таъминот), ``PaymentSerializer`` (портал) ва
``CustomerPaymentSerializer`` ҳастанд. Синфи ҳамноми нав ба бархӯрди
компонент мебурд ва spectacular ба ҳарду номи хэшдор мебахшид
(``Invoice2Serializer``) — яъне ҳар client-и тавлидшуда ном ҷойиваз мекард.
Гейти ``--fail-on-warn`` маҳз ҳаминро мегирад. Префикс ин масъаларо як бор
ва ошкоро мебандад.

*** ЧАРО ``amount_due`` ДАР ҶАВОБ ҲАСТ, ВАЛЕ ДАР МОДЕЛ СУТУН НЕСТ ***

Он ``property`` аст (ниг. ``models_billing``). UI ҳамеша «боқимонда»-ро
мехонад ва ҳисоб кардани он дар frontend маънои нусхаи дуюми қоидаи ҳисоб
дошт. ``DecimalField(read_only=True)`` ҳамон қиматро аз property мегирад.
"""

from __future__ import annotations

from decimal import Decimal

from rest_framework import serializers

from .models_billing import (
    BillingInvoice,
    BillingInvoiceLine,
    BillingPayment,
    BillingProfile,
)

__all__ = [
    "BillingCheckoutRequestSerializer",
    "BillingCheckoutSerializer",
    "BillingInvoiceDetailSerializer",
    "BillingInvoiceLineSerializer",
    "BillingInvoiceSerializer",
    "BillingPaymentDeclareSerializer",
    "BillingPaymentSerializer",
    "BillingProfileSerializer",
    "BillingProfileWriteSerializer",
    "BillingProviderSerializer",
    "SaasCancelRequestSerializer",
    "SaasPlanChangePreviewSerializer",
    "SaasPlanChangeRequestSerializer",
    "SaasUsageMetricSerializer",
    "SaasUsageSerializer",
]


class BillingProfileSerializer(serializers.ModelSerializer):
    """Реквизитҳои ҳисобу китоб — хониш (``billing.view``)."""

    class Meta:
        model = BillingProfile
        fields = [
            "id",
            "legal_name",
            "billing_email",
            "address",
            "city",
            "country",
            "tax_id",
            "currency",
            "notes",
            # `row_version` ба ХОНИШ дохил мешавад, зеро мизоҷ бе он
            # `expected_version`-и навбатиро сохта наметавонад — ҳамон
            # қарордоди `subscriptions/current/`.
            "row_version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class BillingProfileWriteSerializer(serializers.Serializer):
    """Навиштани профил (``billing.manage``).

    ``ModelSerializer`` истифода НАМЕШАВАД: сохтан/навсозӣ аз ``services_billing.
    upsert_profile`` мегузарад (аудит + санҷиши валюта дар ЯК ҷо), ва
    ``ModelSerializer.save()`` роҳи дуюми навиштанро мекушод.

    *** ЧАРО ``expected_version`` ҲАТМИСТ ***

    Ин ҳуҷҷати молиявист ва қоидаи §32 ба он дахл дорад. Бе он ду маъмури
    ҳамзамон хомӯшона аз болои ҳам менавиштанд ва ҳисобномаи навбатӣ бо
    реквизити нодуруст мебаромад.

    ``0`` маънои «ҳанӯз профил НЕСТ»-ро дорад — ҳамин тавр аввалин навиштан ва
    навсозӣ ЯК қарордод доранд ва мизоҷ ду роҳи ҷудо намесозад.
    """

    expected_version = serializers.IntegerField(min_value=0)
    legal_name = serializers.CharField(max_length=255, required=False, allow_blank=True)
    billing_email = serializers.EmailField(required=False, allow_blank=True)
    address = serializers.CharField(max_length=255, required=False, allow_blank=True)
    city = serializers.CharField(max_length=100, required=False, allow_blank=True)
    country = serializers.CharField(max_length=100, required=False, allow_blank=True)
    tax_id = serializers.CharField(max_length=64, required=False, allow_blank=True)
    currency = serializers.CharField(max_length=3, required=False, allow_blank=True)
    notes = serializers.CharField(max_length=500, required=False, allow_blank=True)


class BillingInvoiceLineSerializer(serializers.ModelSerializer):
    class Meta:
        model = BillingInvoiceLine
        fields = ["id", "description", "quantity", "unit_price", "amount", "sort_order"]
        read_only_fields = fields


class BillingInvoiceSerializer(serializers.ModelSerializer):
    """Сатри рӯйхати ҳисобномаҳо — БЕ сатрҳои дохилӣ."""

    amount_due = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)

    class Meta:
        model = BillingInvoice
        fields = [
            "id",
            "number",
            "plan_code",
            "period_start",
            "period_end",
            "subtotal",
            "discount",
            "tax",
            "total",
            "amount_paid",
            "amount_due",
            "currency",
            "status",
            "issued_at",
            "due_date",
            "paid_at",
            "void_reason",
            "created_at",
        ]
        read_only_fields = fields


class BillingInvoiceDetailSerializer(BillingInvoiceSerializer):
    """Ҳисобномаи пурра — бо сатрҳо ва пардохтҳо дар ЯК дархост.

    Экрани ҳисобнома ҳарду-ро якбора нишон медиҳад; се дархост ҳолати
    ним-боршударо месохт (ҳамон қарори ``SubscriptionSerializer``).
    """

    lines = BillingInvoiceLineSerializer(many=True, read_only=True)
    payments = serializers.SerializerMethodField()

    class Meta(BillingInvoiceSerializer.Meta):
        fields = [*BillingInvoiceSerializer.Meta.fields, "lines", "payments"]
        read_only_fields = fields

    def get_payments(self, obj: BillingInvoice) -> list[dict]:
        # ``list(...)`` ҳатмист: ``ReturnDict``/``ReturnList``-и DRF ба
        # ``list[dict]``-и эълоншуда рост намеояд ва ҳамин annotation-ро
        # ``drf-spectacular`` барои сохти ҷавоб мехонад.
        return list(
            BillingPaymentSerializer(
                BillingPayment.objects.filter(invoice=obj).order_by("-received_at", "-created_at"),
                many=True,
            ).data
        )


class BillingPaymentSerializer(serializers.ModelSerializer):
    """Пардохт. ``invoice_number`` ҳамроҳ меояд, то рӯйхат JOIN-и клиент нахоҳад."""

    invoice_number = serializers.CharField(source="invoice.number", read_only=True, default="")

    class Meta:
        model = BillingPayment
        fields = [
            "id",
            "invoice",
            "invoice_number",
            "provider",
            "external_id",
            "amount",
            "currency",
            "status",
            "received_at",
            "reference",
            "failure_reason",
            "refunded_at",
            "refund_reason",
            "created_at",
        ]
        read_only_fields = fields


class BillingProviderSerializer(serializers.Serializer):
    """Каталоги provider-ҳо. ``is_demo`` ҲАМЕША дар ҷавоб аст — §11.9."""

    code = serializers.CharField(read_only=True)
    is_demo = serializers.BooleanField(read_only=True)
    display_name = serializers.CharField(read_only=True)


class BillingCheckoutRequestSerializer(serializers.Serializer):
    """Дархости кушодани пардохт (Phase 17.1).

    ``return_path`` маҳз РОҲ аст, на URL: қабули URL-и мутлақ ин сарҳадро ба
    redirect-и кушода табдил медод, зеро провайдер браузери корбарро ба он
    мебарад (ниг. ``services_billing._safe_return_url``).

    ``provider`` ихтиёрист — набудани он ба provider-и пешфарзи танзимот
    меафтад. Коди ношинос (аз ҷумла provider-и воқеии бе калид) 422 мегирад.
    """

    provider = serializers.SlugField(max_length=20, required=False, allow_blank=True, default="")
    return_path = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )


class BillingCheckoutSerializer(serializers.Serializer):
    """Ҷавоби checkout — қарордоди тугмаи «Пардохт»-и UI.

    ``checkout_url`` ``allow_null`` аст ва ин маънои МАЪНОДОР дорад: provider-и
    дастӣ саҳифаи пардохт НАДОРАД ва ``None`` ба UI мегӯяд «дастурро нишон
    деҳ». URL-и сохта дар ин ҷо тугмаеро месохт, ки ба ҳеҷ ҷо намебарад.

    ``is_demo`` ҲАМЕША дар ҷавоб аст — §11.9.
    """

    provider = serializers.CharField(read_only=True)
    is_demo = serializers.BooleanField(read_only=True)
    checkout_url = serializers.CharField(read_only=True, allow_null=True)
    instructions = serializers.CharField(read_only=True, allow_blank=True)
    reference = serializers.CharField(read_only=True)
    amount = serializers.CharField(read_only=True)
    currency = serializers.CharField(read_only=True)
    return_url = serializers.CharField(read_only=True, allow_null=True)


class BillingPaymentDeclareSerializer(serializers.Serializer):
    """Эъломияи боҷи бонкӣ аз тарафи муштарӣ (Phase 17.2).

    Ин ЭЪЛОМИЯ аст, на тасдиқ: сатр бо ҳолати ``pending`` менишинад ва ба
    ``amount_paid`` дахл надорад. Сабаб дар ``services_billing`` ошкоро
    навишта шудааст — тасдиқи худи муштарӣ хидмати ройгон мешуд.

    ``reference`` ҲАТМӢ ва ``allow_blank=False``: оператор эъломияро маҳз бо
    рақами боҷ ба дафтари бонк мебандад.
    """

    amount = serializers.DecimalField(max_digits=16, decimal_places=2, min_value=Decimal("0.01"))
    reference = serializers.CharField(max_length=255)


# =============================================================================
# Обуна
# =============================================================================
class SaasPlanChangeRequestSerializer(serializers.Serializer):
    """Дархости ивази план.

    ``expected_version`` ҳатмист (§32): бе он ду дархости ҳамзамон ҳарду
    мегузаштанд. ``force`` дарвозаи ошкори §12 аст ва иҷозати
    ``subscription.change`` дар қабати view санҷида мешавад.
    """

    plan_code = serializers.SlugField(max_length=50)
    expected_version = serializers.IntegerField(min_value=0)
    force = serializers.BooleanField(required=False, default=False)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class SaasOverLimitSerializer(serializers.Serializer):
    resource = serializers.CharField(read_only=True)
    current = serializers.IntegerField(read_only=True)
    limit = serializers.IntegerField(read_only=True)


class SaasPlanChangePreviewSerializer(serializers.Serializer):
    """Ҷавоби ``plan-change-preview`` — қарордоди тугмаи «Гузариш»-и UI."""

    current_plan_code = serializers.CharField(read_only=True)
    new_plan_code = serializers.CharField(read_only=True)
    direction = serializers.CharField(read_only=True)
    blocked = serializers.BooleanField(read_only=True)
    over_limits = SaasOverLimitSerializer(many=True, read_only=True)
    proration = serializers.CharField(read_only=True)
    effective = serializers.CharField(read_only=True)


class SaasCancelRequestSerializer(serializers.Serializer):
    """Бекоркунӣ. Пешфарз — дар ОХИРИ давра (ниг. ``services_subscription.cancel``)."""

    at_period_end = serializers.BooleanField(required=False, default=True)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class SaasUsageMetricSerializer(serializers.Serializer):
    """Як метрика бо ҳудуд ва фоиз.

    ``limit`` ``allow_null`` аст: ``None`` = бемаҳдудият (ниг.
    ``services_entitlements.get_limit``). ``percent`` дар ин ҳолат низ
    ``None`` мешавад — фоизи бемаҳдудият маъно надорад ва ``0`` дар UI
    «ҳанӯз ҳеҷ чиз истифода нашуд»-ро менамуд.
    """

    resource = serializers.CharField(read_only=True)
    unit = serializers.CharField(read_only=True)
    current = serializers.IntegerField(read_only=True)
    limit = serializers.IntegerField(read_only=True, allow_null=True)
    percent = serializers.IntegerField(read_only=True, allow_null=True)
    over_limit = serializers.BooleanField(read_only=True)


class SaasUsageSerializer(serializers.Serializer):
    """``GET /api/v1/usage/`` — метрикаҳо + ҳолати «аз ҳад болотар»."""

    plan_code = serializers.CharField(read_only=True)
    status = serializers.CharField(read_only=True)
    is_active = serializers.BooleanField(read_only=True)
    over_limit_since = serializers.DateTimeField(read_only=True, allow_null=True)
    over_limit_resources = serializers.ListField(child=serializers.CharField(), read_only=True)
    metrics = SaasUsageMetricSerializer(many=True, read_only=True)
