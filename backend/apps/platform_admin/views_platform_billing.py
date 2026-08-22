"""View-ҳои биллинги ПЛАТФОРМА — ``/api/v1/platform/…`` (Phase 11.19 + 17.2).

*** ЧӢ ТАҒЙИР ЁФТ ДАР 17.2 ***

То ин мавҷ ҳар чор сарҳад ТАНҲО ХОНИШ буд ва он қасдан навишта шуда буд:
«панел тирезаи назорат аст, на дари дуюми навиштан». Вале дар амал ин
маънои дигар дошт — пардохти ДАСТӢ ягона модели пардохти воқеии система аст
ва оператор онро сабт карда наметавонист. Пул ба ҳисоби бонк меомад ва
ҳисобномаи муштарӣ то абад ``open`` мемонд.

Қоидаи аслӣ ВАЙРОН НАШУД: панҷ инварианти молиявӣ ҳанӯз дар ЯК ҷо
(``apps/subscriptions/services_billing.py``) мебошанд ва ин ҷо ҳеҷ ҳисоби пул
нест. Тағйир танҳо дар он аст, ки акнун ҳамон сервисҳо аз панел ДАЪВАТ
мешаванд (ниг. ``services_billing_ops``).

*** ЧАРО ``billing/summary/`` ҲАНӮЗ ``ReadOnlyPlatformPermission`` АСТ ***

Он саҳифаи ҲИСОБОТӢ аст ва ҳеҷ гоҳ набояд навиштан қабул кунад. Тести
``test_billing_endpoints_reject_writes`` маҳз ҳамонро месанҷад.

*** ЧАРО ``throttle_scope_map`` ДАР КОЛЛЕКСИЯҲО ***

Як роҳ (``invoices/``) ду амали комилан гуногун дорад: рӯйхати саҳифавӣ
(тез-тез, арзон) ва сохтани ҳуҷҷат (кам, гарон ва бебозгашт). Як scope барои
ҳарду ё рӯйхатро то ``30/min`` мебаст, ё сохтанро то ``120/min`` мекушод.

``property`` дар ин ҷо кор НАМЕКУНАД ва ин доми санҷидашуда аст:
``check_throttle_scopes`` scope-ро аз САТҲИ СИНФ мехонад ва объекти
property-ро ҳамчун номи scope мегирад — ``manage.py check`` фавран меафтад.
Роҳи дуруст ``throttle_scope_map``-и синфист, ки ҳамон санҷиш ҳарду қиматро
дар он мебинад; ``get_scope`` онро аз рӯи ``view.action`` мехонад ва
``APIView`` ин атрибутро надорад, бинобар ин ``initial()`` методи HTTP-ро
ҳамчун ``action`` мегузорад.

Ҳамаи сарҳадҳо ``platform.billing_manage`` талаб мекунанд — нақши ``support``
онро НАДОРАД.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework.response import Response

from apps.common.idempotency import idempotent
from apps.common.pagination import DefaultPageNumberPagination

from . import services_billing_ops as ops
from . import services_platform_billing as billing
from .constants import PlatformPermission, PlatformThrottleScope
from .permissions_platform import HasPlatformPermission, ReadOnlyPlatformPermission
from .serializers_platform_billing import (
    PlatformBillingSummarySerializer,
    PlatformCancelSubscriptionSerializer,
    PlatformChangePlanSerializer,
    PlatformInvoiceCreateSerializer,
    PlatformInvoiceRowSerializer,
    PlatformPaymentCreateSerializer,
    PlatformPaymentReasonSerializer,
    PlatformPaymentRowSerializer,
    PlatformReactivateSubscriptionSerializer,
    PlatformSubscriptionRowSerializer,
    PlatformVoidInvoiceSerializer,
)
from .views_platform import PLATFORM_TAG, PlatformBaseView

__all__ = [
    "PlatformBillingSummaryView",
    "PlatformInvoiceIssueView",
    "PlatformInvoiceListView",
    "PlatformInvoiceVoidView",
    "PlatformPaymentConfirmView",
    "PlatformPaymentListView",
    "PlatformPaymentRefundView",
    "PlatformPaymentRejectView",
    "PlatformSubscriptionCancelView",
    "PlatformSubscriptionChangePlanView",
    "PlatformSubscriptionListView",
    "PlatformSubscriptionReactivateView",
]


class _BillingReadView(PlatformBaseView):
    """Дарвозаи хониши сирф: ``billing_manage`` + ҳар методи ғайри-SAFE рад."""

    permission_classes = [ReadOnlyPlatformPermission]
    required_platform_permission = PlatformPermission.BILLING_MANAGE
    throttle_scope = PlatformThrottleScope.READ


class _BillingCollectionView(PlatformBaseView):
    """Коллексияи ``GET`` (рӯйхат) + ``POST`` (сохтан) бо scope-и ҶУДО."""

    permission_classes = [HasPlatformPermission]
    required_platform_permission = PlatformPermission.BILLING_MANAGE
    #: ``BaseScopedRateThrottle.get_scope`` аввал ҳамин харитаро аз рӯи
    #: ``view.action`` мехонад ва баъд ба ``"default"`` бармегардад. Ҳарду
    #: қимат дар САТҲИ СИНФ эълон мешаванд, то санҷиши оғози
    #: ``check_throttle_scopes`` онҳоро бубинад — ``property`` он ҷо объекти
    #: property медод ва санҷиш меафтод.
    throttle_scope_map = {
        "default": PlatformThrottleScope.READ,
        "post": PlatformThrottleScope.WRITE,
    }

    def initial(self, request, *args, **kwargs):
        """``APIView`` атрибути ``action`` надорад — методи HTTP ҷои онро мегирад.

        Ин ҷо гузошта мешавад, на дар ``dispatch``: ``initial()`` худаш
        ``check_throttles``-ро даъват мекунад ва то он лаҳза ``action`` бояд
        тайёр бошад.
        """
        self.action = request.method.lower()
        super().initial(request, *args, **kwargs)


class _BillingActionView(PlatformBaseView):
    """Амали ягонаи навишт аз рӯи ID (issue/void/cancel/…)."""

    permission_classes = [HasPlatformPermission]
    required_platform_permission = PlatformPermission.BILLING_MANAGE
    throttle_scope = PlatformThrottleScope.WRITE


# =============================================================================
# 1. Обунаҳо
# =============================================================================
class PlatformSubscriptionListView(_BillingReadView):
    """``GET /api/v1/platform/subscriptions/``.

    Филтрҳо: ``status``, ``plan_code``, ``trial``, ``past_due``, ``company``,
    ``q``. ``past_due=true`` ``grace_period``-ро ҲАМ мегирад — ниг.
    ``subscription_queryset``.
    """

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformSubscriptionRowSerializer(many=True))
    def get(self, request):
        queryset = billing.subscription_queryset(request.query_params.dict())
        paginator = DefaultPageNumberPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        rows = billing.subscription_rows(page or [])
        return paginator.get_paginated_response(
            PlatformSubscriptionRowSerializer(rows, many=True).data
        )


class PlatformSubscriptionChangePlanView(_BillingActionView):
    """``POST …/subscriptions/{id}/change-plan/``.

    ``expected_version`` ҲАТМИСТ — мизоҷ онро аз ``row_version``-и ҳамон
    сатри рӯйхат мегирад. Номувофиқӣ 409 ``saas_stale_version`` медиҳад ва
    ин маҳз он чизест, ки ду операторро аз пӯшонидани кори ҳамдигар нигоҳ
    медорад.
    """

    @extend_schema(
        tags=[PLATFORM_TAG],
        request=PlatformChangePlanSerializer,
        responses=PlatformSubscriptionRowSerializer,
    )
    def post(self, request, subscription_id):
        payload = PlatformChangePlanSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        subscription = ops.get_subscription_or_404(subscription_id)
        result = ops.change_subscription_plan(
            subscription,
            actor=request.user,
            plan_code=payload.validated_data["plan_code"],
            expected_version=payload.validated_data["expected_version"],
            force=payload.validated_data.get("force", False),
            reason=payload.validated_data.get("reason", ""),
            request=request,
        )
        return Response(_subscription_row(result))


class PlatformSubscriptionCancelView(_BillingActionView):
    """``POST …/subscriptions/{id}/cancel/`` — пешфарз дар охири давра."""

    @extend_schema(
        tags=[PLATFORM_TAG],
        request=PlatformCancelSubscriptionSerializer,
        responses=PlatformSubscriptionRowSerializer,
    )
    def post(self, request, subscription_id):
        payload = PlatformCancelSubscriptionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        subscription = ops.get_subscription_or_404(subscription_id)
        result = ops.cancel_subscription(
            subscription,
            actor=request.user,
            at_period_end=payload.validated_data.get("at_period_end", True),
            reason=payload.validated_data.get("reason", ""),
            request=request,
        )
        return Response(_subscription_row(result))


class PlatformSubscriptionReactivateView(_BillingActionView):
    """``POST …/subscriptions/{id}/reactivate/``."""

    @extend_schema(
        tags=[PLATFORM_TAG],
        request=PlatformReactivateSubscriptionSerializer,
        responses=PlatformSubscriptionRowSerializer,
    )
    def post(self, request, subscription_id):
        payload = PlatformReactivateSubscriptionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        subscription = ops.get_subscription_or_404(subscription_id)
        result = ops.reactivate_subscription(
            subscription,
            actor=request.user,
            reason=payload.validated_data.get("reason", ""),
            request=request,
        )
        return Response(_subscription_row(result))


def _subscription_row(subscription) -> dict:
    """Ҷавоби ЯГОНАИ ҳар се мутатсия — ҳамон сатри рӯйхат.

    Мизоҷ пас аз амал ``row_version``-и НАВро мегирад ва метавонад фавран
    амали дигар кунад, бе дархости иловагӣ.
    """
    return PlatformSubscriptionRowSerializer(billing.subscription_rows([subscription])[0]).data


# =============================================================================
# 2. Ҳисобномаҳо
# =============================================================================
class PlatformInvoiceListView(_BillingCollectionView):
    """``GET`` рӯйхат / ``POST`` ҳисобномаи ДАСТӢ.

    Филтрҳои ``GET``: ``status``, ``currency``, ``company``, ``issued_from``,
    ``issued_to``, ``overdue``, ``q``.
    """

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformInvoiceRowSerializer(many=True))
    def get(self, request):
        queryset = billing.invoice_queryset(request.query_params.dict())
        paginator = DefaultPageNumberPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        rows = billing.invoice_rows(page or [])
        return paginator.get_paginated_response(PlatformInvoiceRowSerializer(rows, many=True).data)

    @extend_schema(
        tags=[PLATFORM_TAG],
        request=PlatformInvoiceCreateSerializer,
        responses=PlatformInvoiceRowSerializer,
    )
    @idempotent("platform_invoice_create", required=False)
    def post(self, request):
        payload = PlatformInvoiceCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        company = self.get_company_or_404(data["company_id"])
        invoice = ops.create_invoice(
            company,
            actor=request.user,
            lines=[dict(line) for line in data["lines"]],
            period_start=data["period_start"],
            period_end=data["period_end"],
            plan_code=data.get("plan_code", ""),
            discount=data.get("discount", "0"),
            tax=data.get("tax", "0"),
            currency=data.get("currency", "TJS"),
            due_date=data.get("due_date"),
            issue=data.get("issue", True),
            request=request,
        )
        return Response(_invoice_row(invoice), status=201)


class PlatformInvoiceIssueView(_BillingActionView):
    """``POST …/invoices/{id}/issue/`` — ``draft`` → ``open``."""

    @extend_schema(tags=[PLATFORM_TAG], request=None, responses=PlatformInvoiceRowSerializer)
    def post(self, request, invoice_id):
        invoice = ops.get_invoice_or_404(invoice_id)
        result = ops.issue_invoice(invoice, actor=request.user, request=request)
        return Response(_invoice_row(result))


class PlatformInvoiceVoidView(_BillingActionView):
    """``POST …/invoices/{id}/void/`` — сабаб ҲАТМИСТ."""

    @extend_schema(
        tags=[PLATFORM_TAG],
        request=PlatformVoidInvoiceSerializer,
        responses=PlatformInvoiceRowSerializer,
    )
    def post(self, request, invoice_id):
        payload = PlatformVoidInvoiceSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        invoice = ops.get_invoice_or_404(invoice_id)
        result = ops.void_invoice(
            invoice,
            actor=request.user,
            reason=payload.validated_data["reason"],
            request=request,
        )
        return Response(_invoice_row(result))


def _invoice_row(invoice) -> dict:
    """Сатр аз нав аз база хонда мешавад, то ``amount_paid``/``status`` тоза бошанд."""
    fresh = ops.get_invoice_or_404(invoice.pk)
    return PlatformInvoiceRowSerializer(billing.invoice_rows([fresh])[0]).data


# =============================================================================
# 3. Пардохтҳо
# =============================================================================
class PlatformPaymentListView(_BillingCollectionView):
    """``GET`` рӯйхат / ``POST`` сабти боҷи бонкии ДАСТӢ.

    Филтрҳои ``GET``: ``status``, ``provider``, ``company``, ``currency``,
    ``received_from``, ``received_to``.
    """

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformPaymentRowSerializer(many=True))
    def get(self, request):
        queryset = billing.payment_queryset(request.query_params.dict())
        paginator = DefaultPageNumberPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        rows = billing.payment_rows(page or [])
        return paginator.get_paginated_response(PlatformPaymentRowSerializer(rows, many=True).data)

    @extend_schema(
        tags=[PLATFORM_TAG],
        request=PlatformPaymentCreateSerializer,
        responses=PlatformPaymentRowSerializer,
    )
    @idempotent("platform_payment_record", required=False)
    def post(self, request):
        payload = PlatformPaymentCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        company = self.get_company_or_404(data["company_id"])
        invoice = None
        if data.get("invoice_id"):
            invoice = ops.get_invoice_or_404(data["invoice_id"])
        payment = ops.record_manual_payment(
            company,
            actor=request.user,
            amount=data["amount"],
            currency=data.get("currency", "TJS"),
            invoice=invoice,
            external_id=data.get("external_id", ""),
            reference=data.get("reference", ""),
            status=data.get("status"),
            failure_reason=data.get("failure_reason", ""),
            request=request,
        )
        return Response(
            PlatformPaymentRowSerializer(billing.payment_rows([payment])[0]).data, status=201
        )


def _payment_row(payment) -> dict:
    """Сатр аз нав аз база хонда мешавад — ҳамон сабаби ``_invoice_row``.

    ``confirm``/``refund`` ҳисобномаро аз нав мешуморанд ва ``received_at``-ро
    мегузоранд; объекти дар хотира буда метавонад аз он қафо монад.
    """
    fresh = ops.get_payment_or_404(payment.pk)
    return PlatformPaymentRowSerializer(billing.payment_rows([fresh])[0]).data


class PlatformPaymentConfirmView(_BillingActionView):
    """``POST …/payments/{id}/confirm/`` — ``pending`` → ``succeeded`` (P0-2).

    *** ЧАРО ИН САРҲАД ТО ҲОЛ НАБУД ВА ЧАРО ИН МУҲИМ АСТ ***

    ``services_billing.confirm_payment`` аз аввал тайёр буд ва docstring-и он
    ошкоро менавишт, ки сарҳади он «ба ``apps/platform_admin`` тааллуқ дорад».
    Он ҷо сохта нашуд — яъне муштарӣ боҷи бонкиро эълон карда метавонист, вале
    ҳеҷ кас онро аз панел тасдиқ карда наметавонист. Дар як вақт занҷири
    dunning ҳамон муштариро ба ``suspended`` мебурд.

    *** ЧАРО БЕ ``@idempotent`` ***

    Идемпотентӣ дар ХУДИ сервис аст ва он аз калиди HTTP қавитар мебошад:
    ``confirm_payment`` сатрро бо ``select_for_update`` мегирад ва пардохти
    аллакай ``succeeded``-ро БЕТАҒЙИР бармегардонад. Яъне зеркунии дукарата,
    ду ҷадвали браузер ва такрори фармон — ҳама ҳамон як натиҷа медиҳанд, ҳатто
    бе ҳеҷ сарлавҳа. Илова кардани ``@idempotent`` ин ҷо қабати дуюми
    ҳимояро месохт, ки ба саволи дигар ҷавоб медиҳад (такрори ДАРХОСТ, на
    такрори АМАЛ) ва оператореро, ки бе калид кор мекунад, беҳуда мебаст.
    """

    @extend_schema(tags=[PLATFORM_TAG], request=None, responses=PlatformPaymentRowSerializer)
    def post(self, request, payment_id):
        payment = ops.get_payment_or_404(payment_id)
        result = ops.confirm_payment(payment, actor=request.user, request=request)
        return Response(_payment_row(result))


class PlatformPaymentRejectView(_BillingActionView):
    """``POST …/payments/{id}/reject/`` — ``pending`` → ``failed``. Сабаб ҲАТМИСТ.

    Эъломияи радшуда ҲАЗФ намешавад: ҳазф калиди такрорро
    (``claim:<ҳисобнома>:<рақами боҷ>``) озод мекард ва ҳамон эъломияи
    бардурӯғ метавонист беохир такрор шавад, бе ҳеҷ из.
    """

    @extend_schema(
        tags=[PLATFORM_TAG],
        request=PlatformPaymentReasonSerializer,
        responses=PlatformPaymentRowSerializer,
    )
    def post(self, request, payment_id):
        payload = PlatformPaymentReasonSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        payment = ops.get_payment_or_404(payment_id)
        result = ops.reject_payment(
            payment,
            actor=request.user,
            reason=payload.validated_data["reason"],
            request=request,
        )
        return Response(_payment_row(result))


class PlatformPaymentRefundView(_BillingActionView):
    """``POST …/payments/{id}/refund/`` — ``succeeded`` → ``refunded``.

    Танҳо баргардонидани ПУРРА (ниг. ``services_billing.refund_payment``:
    гранулярия пардохт аст, на маблағ). Даъвати ВОҚЕИИ provider дарун аст ва
    нокомии он тамоми амалро бекор мекунад.
    """

    @extend_schema(
        tags=[PLATFORM_TAG],
        request=PlatformPaymentReasonSerializer,
        responses=PlatformPaymentRowSerializer,
    )
    def post(self, request, payment_id):
        payload = PlatformPaymentReasonSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        payment = ops.get_payment_or_404(payment_id)
        result = ops.refund_payment(
            payment,
            actor=request.user,
            reason=payload.validated_data["reason"],
            request=request,
        )
        return Response(_payment_row(result))


class PlatformBillingSummaryView(_BillingReadView):
    """``GET /api/v1/platform/billing/summary/`` — §21.

    Ҳамаи таърифҳо (MRR, ARR, overdue, trials_ending, paid_this_month, churn,
    plan_distribution) дар docstring-и
    ``services_platform_billing.billing_summary`` ҳастанд ва тестҳо маҳз ҳамон
    таърифҳоро бо рақами дақиқ месанҷанд.
    """

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformBillingSummarySerializer)
    def get(self, request):
        return Response(PlatformBillingSummarySerializer(billing.billing_summary()).data)
