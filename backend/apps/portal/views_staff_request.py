"""Мизи кории КОРМАНД барои дархостҳо — ``/api/v1/customers/…`` (9.7).

Ҳамон се қоидаи viewset-ҳои лоиҳа: калиди иҷозат барои ҲАР action (+
``default``-и пӯшида), ``expected_version`` барои ҳар mutation, ва
soft-delete бо version.

*** ЧАРО СОХТАН НИЗ ``manage_requests`` МЕГИРАД ***

Корманд метавонад аз номи муштарӣ (занг, вохӯрӣ) дархост созад. Ин ҳамон
мукотибаест, ки муштарӣ дар кабинети худ мебинад — яъне навиштан ба сарҳади
муштарӣ, на танҳо ёддошти дохилӣ.
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import safe_json
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_request
from .models_request import CustomerRequestMessage, RequestAuthorKind
from .serializers_staff_request import (
    CustomerRequestAssignSerializer,
    CustomerRequestCreateSerializer,
    CustomerRequestMessageCreateSerializer,
    CustomerRequestMessageSerializer,
    CustomerRequestSerializer,
    CustomerRequestStatusHistorySerializer,
    CustomerRequestTransitionSerializer,
    CustomerRequestUpdateSerializer,
)

VIEW_PERMISSION = "customers.view"
MANAGE_REQUESTS = "customers.manage_requests"

#: Коди «ҳеҷ кас надорад» — action-и ба ``required_permissions``
#: илованашуда бо он пӯшида мемонад (доми Phase 5).
_PERMISSION_DENY_ALL = "customers.__unmapped_action__"

STAFF_TAG = "customers-requests"


class CustomerRequestViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Дархостҳои муштарӣ барои корманд: рӯйхат, ҷавоб, таъинот, гузариш."""

    queryset = services_request.request_queryset()
    serializer_class = CustomerRequestSerializer
    detail_serializer_class = CustomerRequestSerializer
    audit_entity = services_request.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "request_type", "priority", "customer", "assigned_to"]
    search_fields = ["request_number", "subject"]
    ordering_fields = ["created_at", "last_message_at", "status", "priority"]
    ordering = ["-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "history": VIEW_PERMISSION,
        "create": MANAGE_REQUESTS,
        "update": MANAGE_REQUESTS,
        "partial_update": MANAGE_REQUESTS,
        "destroy": MANAGE_REQUESTS,
        "messages": MANAGE_REQUESTS,
        "read": MANAGE_REQUESTS,
        "assign": MANAGE_REQUESTS,
        "transition": MANAGE_REQUESTS,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_queryset(self):  # type: ignore[override]
        """Рӯйхат ҳисоби паёмҳоро БО ЯК query мегирад, на бо як query ба ҳар сатр.

        *** ЧАРО ТАНҲО БАРОИ ``list`` ***

        ``messages_count`` пештар дар serializer ``obj.messages.count()`` буд —
        як ``SELECT COUNT(*)``-и алоҳида ба ҳар сатри саҳифа. Аннотатсия онро
        ба як ``LEFT JOIN``-и ҷамъбастӣ табдил медиҳад.

        Вале аннотатсия ба ҲАМАИ action-ҳо гузошта намешавад: роҳҳои mutation
        ҳамин queryset-ро барои ``get_object()`` мегиранд ва баъд сатрро қулф
        мекунанд; queryset-и ҷамъбастӣ он ҷо кори иловагӣ аст ва ба ҳеҷ ваҷҳ
        лозим нест. Барои як объект serializer ҳамон роҳи кӯҳнаро мегирад ва
        рақам дуруст мемонад (ниг. ``get_messages_count``).

        *** ЧАРО SUBQUERY, НА ``Count("messages")`` ***

        ``.annotate(Count("messages"))`` ба query-и берунӣ ``GROUP BY`` илова
        мекунад, ва ин queryset ``select_related``-и панҷҷадвала дорад — яъне
        ``GROUP BY`` тамоми сутунҳои ҳар панҷ ҷадвалро дар бар мегирифт ва
        гурӯҳбандӣ ПЕШ аз ``LIMIT`` рӯи ҳамаи сатрҳои филтршуда мерафт. Барои
        як саҳифаи 25-сатра ин метавонист аз худи N+1 гаронтар барояд.

        Subquery-и коррелятсионӣ бошад дар рӯйхати ``SELECT`` мемонад: ҳеҷ
        ``GROUP BY``-и берунӣ нест ва он танҳо барои сатрҳои ВОҚЕАН
        баргардонидашуда ҳисоб мешавад.

        ``CustomerRequestMessage.objects`` менеджери ЗИНДА аст (``AliveManager``
        сатрҳои нарм-ҳазфшударо мебарорад) — маҳз ҳамон менеджере, ки
        ``obj.messages`` истифода мебарад. Бинобар ин рақам бе ягон филтри
        дастӣ дақиқ ҳамон мемонад; такрори дастии ``deleted_at__isnull=True``
        хатари аз ҳам ҷудо шудани ду мантиқро меовард.
        """
        queryset = super().get_queryset()
        if self.action != "list":
            return queryset
        from django.db.models import Count, IntegerField, OuterRef, Subquery
        from django.db.models.functions import Coalesce

        per_request = (
            CustomerRequestMessage.objects.filter(request=OuterRef("pk"))
            .order_by()
            .values("request")
            .annotate(total=Count("pk"))
            .values("total")
        )
        # ``Coalesce``: дархости бе паём аз subquery ``NULL`` медиҳад, вале
        # қарордоди майдон адад аст — ``0``, на ``null``.
        return queryset.annotate(
            messages_count=Coalesce(Subquery(per_request, output_field=IntegerField()), 0)
        )

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return CustomerRequestCreateSerializer
        if self.action in {"update", "partial_update"}:
            return CustomerRequestUpdateSerializer
        return CustomerRequestSerializer

    # --- CRUD -----------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_TAG],
        request=CustomerRequestCreateSerializer,
        responses={201: CustomerRequestSerializer},
    )
    @idempotent("customer_request_create", required=False)
    def create(self, request, *args, **kwargs):
        write = CustomerRequestCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        row = services_request.create_request(
            company=request.company,
            customer=write.validated_data["customer"],
            subject=write.validated_data["subject"],
            description=write.validated_data["description"],
            request_type=write.validated_data["request_type"],
            priority=write.validated_data["priority"],
            property=write.validated_data["property"],
            actor=request.user,
            request=request,
            # Ҳадди §56 худсарпоии ПОРТАЛро мебандад, на кори корманд.
            enforce_rate_limit=False,
        )
        body = safe_json(self._render(row))
        return Response(body, status=201, headers=self.get_success_headers(body))

    @extend_schema(tags=[STAFF_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- мукотиба -------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_TAG],
        methods=["GET"],
        summary="Паёмҳои дархост",
        responses={200: CustomerRequestMessageSerializer(many=True)},
    )
    @extend_schema(
        tags=[STAFF_TAG],
        methods=["POST"],
        summary="Ҷавоб ба муштарӣ",
        request=CustomerRequestMessageCreateSerializer,
        responses={201: CustomerRequestMessageSerializer},
    )
    @action(detail=True, methods=["get", "post"], url_path="messages")
    def messages(self, request, pk=None):
        row = self.get_object()
        if request.method == "GET":
            queryset = (
                CustomerRequestMessage.objects.for_company(request.company)
                .prefetch_related("attachments", "attachments__file")
                .filter(request=row)
                .order_by("created_at")
            )
            page = self.paginate_queryset(queryset)
            source = page if page is not None else queryset
            data = CustomerRequestMessageSerializer(source, many=True).data
            if page is not None:
                return self.get_paginated_response(data)
            return Response(data)

        write = CustomerRequestMessageCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        message = services_request.add_message(
            request_row=row,
            author_kind=RequestAuthorKind.STAFF,
            body=write.validated_data["body"],
            author=request.user,
            attachments=list(write.validated_data["files"]),
            actor=request.user,
            request=request,
        )
        return Response(safe_json(CustomerRequestMessageSerializer(message).data), status=201)

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Хондашуда кардани паёмҳои муштарӣ",
        request=None,
        responses={200: CustomerRequestSerializer},
    )
    @action(detail=True, methods=["post"], url_path="read")
    def read(self, request, pk=None):
        row = services_request.mark_read(
            request_row=self.get_object(),
            side=RequestAuthorKind.STAFF,
            actor=request.user,
        )
        return Response(safe_json(self._render(row)))

    # --- таъинот ва гузариш ---------------------------------------------------
    @extend_schema(
        tags=[STAFF_TAG],
        summary="Таъини масъул",
        request=CustomerRequestAssignSerializer,
        responses={200: CustomerRequestSerializer},
    )
    @action(detail=True, methods=["post"], url_path="assign")
    def assign(self, request, pk=None):
        payload = CustomerRequestAssignSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        assignee = None
        user_id = payload.validated_data.get("assigned_to")
        if user_id is not None:
            from django.contrib.auth import get_user_model

            assignee = get_user_model().objects.filter(pk=user_id).first()
            if assignee is None:
                raise err.ValidationError(
                    "Корбари интихобшуда вуҷуд надорад.",
                    details={"assigned_to": str(user_id)},
                )
        row = services_request.assign_request(
            request_row=self.get_object(),
            assignee=assignee,
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            request=request,
        )
        return Response(safe_json(self._render(row)))

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Гузариши ҳолати дархост",
        request=CustomerRequestTransitionSerializer,
        responses={200: CustomerRequestSerializer},
    )
    @action(detail=True, methods=["post"], url_path="transition")
    def transition(self, request, pk=None):
        payload = CustomerRequestTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services_request.transition_request(
            request_row=self.get_object(),
            to_status=payload.validated_data["to_status"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            actor_kind=RequestAuthorKind.STAFF,
            reason=payload.validated_data["reason"],
            request=request,
        )
        return Response(safe_json(self._render(row)))

    @extend_schema(
        tags=[STAFF_TAG],
        summary="Таърихи ҳолати дархост",
        responses={200: CustomerRequestStatusHistorySerializer(many=True)},
    )
    @action(detail=True, methods=["get"], url_path="history")
    def history(self, request, pk=None):
        rows = self.get_object().status_history.all().order_by("created_at")
        return Response(CustomerRequestStatusHistorySerializer(rows, many=True).data)


__all__ = ["STAFF_TAG", "CustomerRequestViewSet"]
