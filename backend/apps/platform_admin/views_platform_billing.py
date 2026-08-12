"""View-ҳои биллинги ПЛАТФОРМА — ``/api/v1/platform/…`` (Phase 11.19).

Ҳар чор endpoint ТАНҲО ХОНИШ аст ва ин қасдан: тағйири ҳисобнома ва пардохт
аз ``apps/subscriptions/services_billing`` мегузарад (панҷ инварианти
молиявӣ дар ЯК ҷо). Панели платформа ҳоло тирезаи НАЗОРАТ аст, на дари дуюми
навиштан — аз ин рӯ ҳар view аз ``ReadOnlyPlatformPermission`` мерос
мегирад ва ҳар методи ғайри-SAFE фавран рад мешавад, ҳатто агар рӯзе касе
``post()`` илова кунад.

Ҳамаи чор view ``platform.billing_manage`` талаб мекунанд — нақши
``support`` онро НАДОРАД: маълумоти молиявии ҳамаи муштариён доираи тими
billing аст.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework.response import Response

from apps.common.pagination import DefaultPageNumberPagination

from . import services_platform_billing as billing
from .constants import PlatformPermission, PlatformThrottleScope
from .permissions_platform import ReadOnlyPlatformPermission
from .serializers_platform_billing import (
    PlatformBillingSummarySerializer,
    PlatformInvoiceRowSerializer,
    PlatformPaymentRowSerializer,
    PlatformSubscriptionRowSerializer,
)
from .views_platform import PLATFORM_TAG, PlatformBaseView

__all__ = [
    "PlatformBillingSummaryView",
    "PlatformInvoiceListView",
    "PlatformPaymentListView",
    "PlatformSubscriptionListView",
]


class _BillingReadView(PlatformBaseView):
    """Дарвозаи муштараки чор рӯйхат: ``billing_manage`` + танҳо хониш."""

    permission_classes = [ReadOnlyPlatformPermission]
    required_platform_permission = PlatformPermission.BILLING_MANAGE
    throttle_scope = PlatformThrottleScope.READ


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


class PlatformInvoiceListView(_BillingReadView):
    """``GET /api/v1/platform/invoices/``.

    Филтрҳо: ``status``, ``currency``, ``company``, ``issued_from``,
    ``issued_to``, ``overdue``, ``q``.
    """

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformInvoiceRowSerializer(many=True))
    def get(self, request):
        queryset = billing.invoice_queryset(request.query_params.dict())
        paginator = DefaultPageNumberPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        rows = billing.invoice_rows(page or [])
        return paginator.get_paginated_response(PlatformInvoiceRowSerializer(rows, many=True).data)


class PlatformPaymentListView(_BillingReadView):
    """``GET /api/v1/platform/payments/``.

    Филтрҳо: ``status``, ``provider``, ``company``, ``currency``,
    ``received_from``, ``received_to``.
    """

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformPaymentRowSerializer(many=True))
    def get(self, request):
        queryset = billing.payment_queryset(request.query_params.dict())
        paginator = DefaultPageNumberPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        rows = billing.payment_rows(page or [])
        return paginator.get_paginated_response(PlatformPaymentRowSerializer(rows, many=True).data)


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
