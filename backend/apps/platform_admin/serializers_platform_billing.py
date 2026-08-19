"""Serializer-ҳои биллинги ПЛАТФОРМА (Phase 11.19).

*** ЧАРО ПРЕФИКСИ ``Platform`` ***

``BillingInvoiceSerializer``/``BillingPaymentSerializer`` аллакай банданд
(``apps/subscriptions/serializers_billing.py`` — ҳамон ҳуҷҷат аз назари
МУШТАРӢ). Ин ҷо ҷавоби ОПЕРАТОР аст ва он майдонҳои дигар дорад: ном ва ID-и
ширкат, ҳиссаи MRR, ``external_id``-и provider. Як синфи муштарак ду
сарҳадро ба ҳам мечаспонд — ва рӯзе ``company_name`` ба ҷавоби муштарӣ
мебаромад, яъне номи ширкати бегона аз API-и tenant-ӣ дида мешуд.

``drf-spectacular`` низ ҳамин ҷудоиро талаб мекунад: ду синфи ҳамном
компоненти хэшдор месозанд ва гейти ``--fail-on-warn`` онро мегирад.

*** ЧАРО ``Serializer``, НА ``ModelSerializer`` ***

Сатрҳо аз ``services_platform_billing`` ҳамчун ``dict`` меоянд (онҳо аз чанд
ҷадвал ҷамъ мешаванд ва майдони ҳисобшуда доранд). ``ModelSerializer`` ин ҷо
танҳо васвасаи ``fields = "__all__"`` меовард — яъне ҳар майдони нави модел
худ ба худ ба сарҳади платформа мебаромад.
"""

from __future__ import annotations

from decimal import Decimal

from rest_framework import serializers

from apps.common.utils.money import SUPPORTED_CURRENCIES
from apps.subscriptions.models_billing import PaymentStatus

__all__ = [
    "PlatformBillingSummarySerializer",
    "PlatformCancelSubscriptionSerializer",
    "PlatformChangePlanSerializer",
    "PlatformInvoiceCreateSerializer",
    "PlatformInvoiceLineSerializer",
    "PlatformInvoiceRowSerializer",
    "PlatformPaymentCreateSerializer",
    "PlatformPaymentReasonSerializer",
    "PlatformPaymentRowSerializer",
    "PlatformReactivateSubscriptionSerializer",
    "PlatformSubscriptionRowSerializer",
    "PlatformVoidInvoiceSerializer",
]


def _money_field(**kwargs) -> serializers.DecimalField:
    """Ҳамон қарордоди ``apps/common/utils/money.py`` — ҳеҷ ҷо ``FloatField``."""
    return serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True, **kwargs)


class PlatformSubscriptionRowSerializer(serializers.Serializer):
    """Сатри рӯйхати обунаҳо. ``mrr`` ҳиссаи ҲАМИН обуна аст, на ҷамъи умумӣ."""

    id = serializers.UUIDField(read_only=True)
    company_id = serializers.UUIDField(read_only=True)
    company_name = serializers.CharField(read_only=True, allow_blank=True)
    company_slug = serializers.CharField(read_only=True, allow_blank=True)
    plan_code = serializers.CharField(read_only=True, allow_blank=True)
    plan_name = serializers.CharField(read_only=True, allow_blank=True)
    billing_period = serializers.CharField(read_only=True, allow_blank=True)
    status = serializers.CharField(read_only=True)
    is_trial = serializers.BooleanField(read_only=True)
    trial_ends_at = serializers.DateTimeField(read_only=True, allow_null=True)
    current_period_end = serializers.DateTimeField(read_only=True, allow_null=True)
    cancel_at_period_end = serializers.BooleanField(read_only=True)
    grace_until = serializers.DateTimeField(read_only=True, allow_null=True)
    mrr = _money_field()
    #: Версияи сатр — мизоҷ онро ба ``change-plan/`` ҳамчун
    #: ``expected_version`` бармегардонад (optimistic locking).
    row_version = serializers.IntegerField(read_only=True)
    created_at = serializers.DateTimeField(read_only=True)


class PlatformInvoiceRowSerializer(serializers.Serializer):
    """Сатри рӯйхати ҳисобномаҳои ПЛАТФОРМА (BuildHub → ширкат)."""

    id = serializers.UUIDField(read_only=True)
    number = serializers.CharField(read_only=True)
    company_id = serializers.UUIDField(read_only=True)
    company_name = serializers.CharField(read_only=True, allow_blank=True)
    plan_code = serializers.CharField(read_only=True, allow_blank=True)
    period_start = serializers.DateTimeField(read_only=True)
    period_end = serializers.DateTimeField(read_only=True)
    subtotal = _money_field()
    discount = _money_field()
    tax = _money_field()
    total = _money_field()
    amount_paid = _money_field()
    #: ``property``-и модел (``total − amount_paid``) — сутун НЕСТ ва ҳеҷ гоҳ
    #: набояд бошад (ниг. ``models_billing``).
    amount_due = _money_field()
    currency = serializers.CharField(read_only=True)
    status = serializers.CharField(read_only=True)
    issued_at = serializers.DateTimeField(read_only=True, allow_null=True)
    due_date = serializers.DateField(read_only=True, allow_null=True)
    paid_at = serializers.DateTimeField(read_only=True, allow_null=True)
    created_at = serializers.DateTimeField(read_only=True)


class PlatformPaymentRowSerializer(serializers.Serializer):
    """Сатри рӯйхати пардохтҳо.

    ``external_id`` ин ҷо ҲАСТ (дар ҷавоби муштарӣ низ ҳаст) — он барои
    муқоиса бо дафтари provider ва барои таҳқиқи replay лозим аст.
    """

    id = serializers.UUIDField(read_only=True)
    company_id = serializers.UUIDField(read_only=True)
    company_name = serializers.CharField(read_only=True, allow_blank=True)
    invoice_id = serializers.UUIDField(read_only=True, allow_null=True)
    invoice_number = serializers.CharField(read_only=True, allow_blank=True)
    provider = serializers.CharField(read_only=True)
    external_id = serializers.CharField(read_only=True)
    amount = _money_field()
    currency = serializers.CharField(read_only=True)
    status = serializers.CharField(read_only=True)
    received_at = serializers.DateTimeField(read_only=True, allow_null=True)
    reference = serializers.CharField(read_only=True, allow_blank=True)
    failure_reason = serializers.CharField(read_only=True, allow_blank=True)
    created_at = serializers.DateTimeField(read_only=True)


class PlatformMoneyBucketSerializer(serializers.Serializer):
    """``{count, amount}`` — шакли ЯГОНАИ ҳар «сатили пулӣ»-и ҷамъбаст."""

    count = serializers.IntegerField(read_only=True)
    amount = _money_field()


class PlatformPlanDistributionSerializer(serializers.Serializer):
    plan_code = serializers.CharField(read_only=True, allow_blank=True)
    plan_name = serializers.CharField(read_only=True, allow_blank=True)
    count = serializers.IntegerField(read_only=True)
    mrr = _money_field()


class PlatformBillingSummarySerializer(serializers.Serializer):
    """Ҷамъбасти §21. Таърифи ҲАР майдон дар ``billing_summary``-и сервис аст."""

    mrr = _money_field()
    arr = _money_field()
    currency = serializers.CharField(read_only=True)
    active_subscriptions = serializers.IntegerField(read_only=True)
    trials_ending = serializers.IntegerField(read_only=True)
    trials_ending_window_days = serializers.IntegerField(read_only=True)
    overdue_invoices = PlatformMoneyBucketSerializer(read_only=True)
    paid_this_month = PlatformMoneyBucketSerializer(read_only=True)
    churn_count = serializers.IntegerField(read_only=True)
    plan_distribution = PlatformPlanDistributionSerializer(many=True, read_only=True)
    period_start = serializers.DateTimeField(read_only=True)
    period_end = serializers.DateTimeField(read_only=True)
    generated_at = serializers.DateTimeField(read_only=True)


# =============================================================================
# Serializer-ҳои ВОРИД — мутатсияи биллинги платформа (Phase 17.2)
# =============================================================================
#
# *** ЧАРО ҲАМАИ ПУЛ ``DecimalField``, НА ``FloatField`` ***
#
# ``FloatField`` дар DRF қимати воридотиро ба ``float`` табдил медиҳад ва
# ҳамон лаҳза 0.1 + 0.2 = 0.30000000000000004 мешавад. ``services_billing``
# ҳама ҷо ``Decimal`` интизор аст ва ``to_money`` онро гирд мекунад — вале
# он гоҳ хато аллакай ба маблағ ворид шудааст.


class PlatformInvoiceLineSerializer(serializers.Serializer):
    """Як сатри ҳисобномаи дастӣ.

    ``amount`` ихтиёрист: агар дода нашавад, ``create_invoice`` онро аз
    ``quantity × unit_price`` ҳисоб мекунад. Он ҷое лозим мешавад, ки
    тахфифи САТРӢ ҳаст ва ҷамъ ба зарб рост намеояд.
    """

    description = serializers.CharField(max_length=255)
    # ``Decimal``, на ``"1"``: пешфарзи сатрӣ ба ҳамон роҳи ``float``
    # мерафт, ки боло манъ шуд, ва mypy онро дуруст рад мекунад.
    quantity = serializers.DecimalField(max_digits=16, decimal_places=2, default=Decimal("1"))
    unit_price = serializers.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0"))
    amount = serializers.DecimalField(
        max_digits=16, decimal_places=2, required=False, allow_null=True
    )
    sort_order = serializers.IntegerField(required=False)


class PlatformInvoiceCreateSerializer(serializers.Serializer):
    """``POST /platform/invoices/`` — ҳисобномаи ДАСТӢ.

    ``company_id`` ҳатмист ва дар бадан меистад, на дар роҳ: як оператор дар
    як саҳифа барои чанд муштарӣ ҳуҷҷат месозад ва роҳи алоҳида барои ҳар
    ширкат саҳифаро ба се дархост тақсим мекард.
    """

    company_id = serializers.UUIDField()
    lines = PlatformInvoiceLineSerializer(many=True, allow_empty=False)
    period_start = serializers.DateTimeField()
    period_end = serializers.DateTimeField()
    plan_code = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    discount = serializers.DecimalField(
        max_digits=16, decimal_places=2, required=False, default=Decimal("0")
    )
    tax = serializers.DecimalField(
        max_digits=16, decimal_places=2, required=False, default=Decimal("0")
    )
    currency = serializers.CharField(max_length=3, required=False, default="TJS")
    due_date = serializers.DateField(required=False, allow_null=True)
    #: Пешфарз ``True``: оператор одатан ҳуҷҷатро фавран мебарорад.
    #: ``False`` ``draft`` мемонад ва баъд ``…/issue/`` онро мебарорад.
    issue = serializers.BooleanField(required=False, default=True)


class PlatformPaymentCreateSerializer(serializers.Serializer):
    """``POST /platform/payments/`` — сабти боҷи бонкии ВОҚЕӢ.

    ``external_id`` (рақами амалиёти бонкӣ) ихтиёрист, вале ТАВСИЯ мешавад:
    ҷуфти ``(provider, external_id)`` дар база ЯГОНА аст ва маҳз он такрори
    ҳамон варақаро дар сатҳи база мебандад.

    *** ЧАРО ``currency`` ``ChoiceField`` АСТ, НА ``CharField(max_length=3)`` ***

    ``CharField`` ҳар се ҳарфро мегузаронд ва ``ZZZ`` бо ``201`` дар ҷадвал
    менишаст: на модел (``CharField(max_length=3)`` бе ``choices``), на
    ``record_payment``-и он вақта асъорро намесанҷиданд. ``choices`` дарвозаро
    ба сарҳади БЕРУНӢ мебарорад — оператор ба ҷои ``422``-и домен ``400``-и
    майдонӣ бо рӯйхати иҷозатдодашуда мегирад ва схемаи OpenAPI ҳамон рӯйхатро
    ба клиент мебарад.
    """

    company_id = serializers.UUIDField()
    amount = serializers.DecimalField(max_digits=16, decimal_places=2, min_value=Decimal("0.01"))
    currency = serializers.ChoiceField(
        choices=[(code, code) for code in SUPPORTED_CURRENCIES], required=False, default="TJS"
    )
    invoice_id = serializers.UUIDField(required=False, allow_null=True)
    external_id = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )
    reference = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    #: ``failed`` низ иҷозат аст: боҷи баргардонидашуда ҳолати воқеист ва
    #: сабти он огоҳиномаи ``payment_failed``-и муштариро ба кор меандозад.
    status = serializers.ChoiceField(
        choices=[PaymentStatus.SUCCEEDED, PaymentStatus.PENDING, PaymentStatus.FAILED],
        required=False,
        default=PaymentStatus.SUCCEEDED,
    )
    failure_reason = serializers.CharField(
        max_length=255, required=False, allow_blank=True, default=""
    )


class PlatformPaymentReasonSerializer(serializers.Serializer):
    """Сабаби РАД кардан ё БАРГАРДОНИДАНИ пардохт (P0-2).

    *** ЧАРО ҶУДО АЗ ``PlatformVoidInvoiceSerializer`` ***

    Шакли ҳозираи ҳарду як аст (як майдони ``reason``), вале онҳо ба ду
    ҳуҷҷати ГУНОГУН тааллуқ доранд ва ба ду сарҳади ҷудо мераванд. Синфи
    муштарак ҳамон доми ``Platform``-префикси ин файл мебуд: рӯзе ба бекор
    кардани ҳисобнома майдони иловагӣ лозим мешуд (масалан ``credit_note``) ва
    он худ ба худ ба сарҳади пардохт мебаромад.

    ``allow_blank=False`` (пешфарз) қасдан: сатри холӣ бояд 400-и валидатсия
    диҳад — то мизоҷ майдони дақиқро равшан кунад — на 422-и қоидаи домен, ки
    ``reject_payment``/``refund_payment`` худашон мепартоянд.
    """

    reason = serializers.CharField(max_length=255)


class PlatformVoidInvoiceSerializer(serializers.Serializer):
    """Сабаб ҲАТМИСТ — ``void_invoice`` бе он кор намекунад.

    ``allow_blank=False`` (пешфарз) қасдан: сатри холӣ бояд 400-и валидатсия
    диҳад, на 422-и қоидаи домен, то мизоҷ майдони дақиқро нишон диҳад.
    """

    reason = serializers.CharField(max_length=255)


class PlatformChangePlanSerializer(serializers.Serializer):
    """Иваз кардани план. ``expected_version`` ҳатмист ва пешфарз НАДОРАД.

    Пешфарзи «версияи охирин» optimistic locking-ро хомӯш мекард: ду
    оператор ҳамзамон ду планро таъин мекарданд ва дуюмӣ якумиро хомӯшона
    мепӯшонд. Версия аз ``row_version``-и ҳамон сатри рӯйхат меояд.
    """

    plan_code = serializers.CharField(max_length=64)
    expected_version = serializers.IntegerField()
    #: Танҳо downgrade-и аз ҳад зиёдро мекушояд — қарори ОШКОРи оператор
    #: пас аз дидани ``over_limits`` дар ҷавоби 409.
    force = serializers.BooleanField(required=False, default=False)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class PlatformCancelSubscriptionSerializer(serializers.Serializer):
    """``at_period_end`` пешфарз ``True`` — хомӯшкунии фаврӣ қарори ошкор аст."""

    at_period_end = serializers.BooleanField(required=False, default=True)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class PlatformReactivateSubscriptionSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
