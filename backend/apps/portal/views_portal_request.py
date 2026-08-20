"""Дархостҳо ва огоҳиномаҳо дар портали муштарӣ (Phase 9.7).

*** ДУ ҚАБАТИ МАҲДУДИЯТ ***

``throttle_scope_map`` сатили лаҳзавии HTTP аст (ширкат + корбар), ва
``services_request.check_rate_limit`` ҳадди КОРИИ шабонарӯзиро аз ХУДИ
ҷадвал месанҷад. Аввалӣ ҳамлаи лаҳзавиро мебандад, дуюмӣ қоидаи §56-ро.
Танҳо якеаш кофӣ нест: cache пас аз restart сифр мешавад, ва ҳисоби ҷадвал
дар як сония сад дархостро зуд намебандад.

*** ЧАРО ``notifications`` ДАР ҲАМИН ФАЙЛ ***

``Notification`` ба ``CustomerProfile`` ``ForeignKey`` надорад — гиранда
``recipient`` (корбар) аст. Ҳамон қоидаи ``views_portal_progress``: mixin
барои дарвоза ва профил мемонад, вале ``get_queryset`` пурра иваз мешавад.
Файли ҷудогона барои ду viewset-и хурд арзиш надошт ва ҳарду як сарҳадро
тақсим мекунанд.
"""

from __future__ import annotations

from typing import Any

from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope
from apps.common.utils import json_safe
from apps.notifications.models import Notification

from . import services_request, services_upload
from .mixins import CustomerScopedViewSetMixin
from .models_property import CustomerProperty
from .models_request import (
    CustomerRequestMessage,
    CustomerRequestStatus,
    RequestAuthorKind,
)
from .serializers_portal_request import (
    PortalNotificationCountSerializer,
    PortalNotificationReadAllSerializer,
    PortalNotificationSerializer,
    PortalRequestCancelSerializer,
    PortalRequestCreateSerializer,
    PortalRequestDetailSerializer,
    PortalRequestListSerializer,
    PortalRequestMessageCreateSerializer,
    PortalRequestMessageSerializer,
    build_message_row,
    build_notification_row,
    build_request_detail,
    build_request_row,
)

PORTAL_REQUESTS_TAG = "portal-requests"
PORTAL_NOTIFICATIONS_TAG = "portal-notifications"


def resolve_tenant_files(company, file_ids, *, user=None) -> list[Any]:
    """Файлҳоро ТАНҲО дар доираи ҳамин tenant (ва муаллиф) ҳал мекунад.

    Файли ширкати дигар ба queryset намеояд ва 404 медиҳад — ID-и хом ҳеҷ гоҳ
    мустақим қабул намешавад (ҳамон қоидаи ``public_site``).

    ``user`` (ислоҳи Phase 9.8): агар дода шавад, файл ҳатман аз ҷониби ҲАМИН
    корбар ва дар категорияи иҷозатдодашудаи портал бор шуда бошад. Бе ин
    санҷиш муштарии A метавонист замимаи муштарии B-ро ба мукотибаи худ
    гузорад ва онро ба корманд нишон диҳад.

    Функсияи сатҳи МОДУЛ аст, на метод: дар бадани синф номи ``list``-и
    built-in бо action-и ``list``-и viewset бархӯрд мекунад ва аннотатсияи
    ``-> list[...]`` дигар ҳал намешавад.
    """
    from apps.files.models import FileObject

    if not file_ids:
        return []
    rows = list(FileObject.objects.for_company(company).filter(pk__in=file_ids))
    if len(rows) != len(set(file_ids)):
        raise err.CustomerDocumentNotFound(details={"file_ids": [str(item) for item in file_ids]})
    if user is not None:
        for row in rows:
            services_upload.ensure_customer_file(
                company=company,
                user=user,
                file=row,
                categories=frozenset({services_upload.CATEGORY_REQUEST_ATTACHMENT}),
            )
    return rows


class PortalRequestViewSet(
    CustomerScopedViewSetMixin,
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """``/api/v1/portal/requests/`` — рӯйхат, сохтан, мукотиба.

    ``PUT``/``PATCH``/``DELETE`` ҚАСДАН нестанд: паёми фиристодашуда таърих
    аст ва таҳрири он маънои иваз кардани матнеро дошт, ки корманд аллакай
    дида истодааст. Бекор кардан амали ОШКОРИ ``cancel/`` аст.
    """

    queryset = services_request.request_queryset()
    serializer_class = PortalRequestListSerializer
    http_method_names = ["get", "post", "head", "options"]
    customer_field = "customer"
    filterset_fields = ["status", "request_type", "priority"]
    ordering_fields = ["created_at", "last_message_at", "status"]
    ordering = ["-created_at"]
    throttle_classes = [CompanyScopedRateThrottle]
    #: Калиди ``default`` НЕСТ: хониш маҳдудияти алоҳида надорад ва танҳо
    #: навиштан сатили худро мегирад (ҳамон қарори ``LEAD_THROTTLE_SCOPES``).
    throttle_scope_map = {
        "create": ThrottleScope.PORTAL_REQUEST,
        "messages": ThrottleScope.PORTAL_REQUEST,
        "cancel": ThrottleScope.PORTAL_REQUEST,
    }

    # --- хониш ---------------------------------------------------------------
    @extend_schema(
        tags=[PORTAL_REQUESTS_TAG],
        summary="Рӯйхати дархостҳои муштарӣ",
        responses={200: PortalRequestListSerializer(many=True)},
    )
    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        source = page if page is not None else queryset
        data = PortalRequestListSerializer(
            [build_request_row(row) for row in source], many=True
        ).data
        if page is not None:
            return self.get_paginated_response(data)
        return Response(data)

    @extend_schema(
        tags=[PORTAL_REQUESTS_TAG],
        summary="Тафсилоти дархост",
        responses={200: PortalRequestDetailSerializer},
    )
    def retrieve(self, request, *args, **kwargs):
        row = self.get_object()
        return Response(
            PortalRequestDetailSerializer(
                build_request_detail(row, messages_count=row.messages.count())
            ).data
        )

    # --- сохтан --------------------------------------------------------------
    @extend_schema(
        tags=[PORTAL_REQUESTS_TAG],
        summary="Сохтани дархости нав",
        request=PortalRequestCreateSerializer,
        responses={201: PortalRequestDetailSerializer},
    )
    def create(self, request, *args, **kwargs):
        profile = self.get_customer_profile()
        write = PortalRequestCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)

        link = None
        property_id = write.validated_data.get("property")
        if property_id is not None:
            # Эгадорӣ ҲАМИН ҶО санҷида мешавад: объекти муштарии дигар ба
            # queryset намеояд ва 404 медиҳад, на 403.
            link = (
                CustomerProperty.objects.for_company(request.company)
                .filter(pk=property_id, customer=profile)
                .first()
            )
            if link is None:
                raise err.CustomerPropertyNotFound()

        row = services_request.create_request(
            company=request.company,
            customer=profile,
            subject=write.validated_data["subject"],
            description=write.validated_data["description"],
            request_type=write.validated_data["request_type"],
            priority=write.validated_data["priority"],
            property=link,
            actor=request.user,
            request=request,
        )
        body = json_safe(
            PortalRequestDetailSerializer(
                build_request_detail(row, messages_count=row.messages.count())
            ).data
        )
        return Response(body, status=201)

    # --- мукотиба ------------------------------------------------------------
    @extend_schema(
        tags=[PORTAL_REQUESTS_TAG],
        methods=["GET"],
        summary="Паёмҳои дархост",
        responses={200: PortalRequestMessageSerializer(many=True)},
    )
    @extend_schema(
        tags=[PORTAL_REQUESTS_TAG],
        methods=["POST"],
        summary="Фиристодани паём",
        request=PortalRequestMessageCreateSerializer,
        responses={201: PortalRequestMessageSerializer},
    )
    @action(detail=True, methods=["get", "post"], url_path="messages")
    def messages(self, request, pk=None):
        row = self.get_object()
        if request.method == "GET":
            queryset = (
                CustomerRequestMessage.objects.for_company_id(row.company_id)
                .prefetch_related("attachments", "attachments__file")
                .filter(request=row)
                .order_by("created_at")
            )
            page = self.paginate_queryset(queryset)
            source = page if page is not None else queryset
            data = PortalRequestMessageSerializer(
                [build_message_row(item) for item in source], many=True
            ).data
            if page is not None:
                return self.get_paginated_response(data)
            return Response(data)

        write = PortalRequestMessageCreateSerializer(data=request.data)
        write.is_valid(raise_exception=True)
        files = resolve_tenant_files(
            request.company, write.validated_data["file_ids"], user=request.user
        )
        message = services_request.add_message(
            request_row=row,
            author_kind=RequestAuthorKind.CUSTOMER,
            body=write.validated_data["body"],
            author=request.user,
            attachments=files,
            actor=request.user,
            request=request,
        )
        return Response(
            json_safe(PortalRequestMessageSerializer(build_message_row(message)).data), 201
        )

    # --- хонда шуд -----------------------------------------------------------
    @extend_schema(
        tags=[PORTAL_REQUESTS_TAG],
        summary="Ҳамаи паёмҳоро хондашуда кардан",
        request=None,
        responses={200: PortalRequestDetailSerializer},
    )
    @action(detail=True, methods=["post"], url_path="read")
    def read(self, request, pk=None):
        row = services_request.mark_read(
            request_row=self.get_object(),
            side=RequestAuthorKind.CUSTOMER,
            actor=request.user,
        )
        return Response(
            json_safe(
                PortalRequestDetailSerializer(
                    build_request_detail(row, messages_count=row.messages.count())
                ).data
            )
        )

    # --- бекор кардан --------------------------------------------------------
    @extend_schema(
        tags=[PORTAL_REQUESTS_TAG],
        summary="Бекор кардани дархост",
        request=PortalRequestCancelSerializer,
        responses={200: PortalRequestDetailSerializer},
    )
    @action(detail=True, methods=["post"], url_path="cancel")
    def cancel(self, request, pk=None):
        """Ягона гузарише, ки муштарӣ иҷро карда метавонад — ва танҳо аз ``open``.

        Матритсаи ``CUSTOMER_TRANSITIONS`` дар service аст: муштарӣ
        наметавонад дархости худро «ҳалшуда» эълон кунад ва бо ин ҳисоботи
        SLA-и ширкатро таъсир расонад.
        """
        payload = PortalRequestCancelSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services_request.transition_request(
            request_row=self.get_object(),
            to_status=CustomerRequestStatus.CANCELLED,
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            actor_kind=RequestAuthorKind.CUSTOMER,
            reason=payload.validated_data["reason"],
            request=request,
        )
        return Response(
            json_safe(
                PortalRequestDetailSerializer(
                    build_request_detail(row, messages_count=row.messages.count())
                ).data
            )
        )


class PortalNotificationViewSet(
    CustomerScopedViewSetMixin,
    mixins.ListModelMixin,
    viewsets.GenericViewSet,
):
    """``/api/v1/portal/notifications/`` — огоҳиномаҳои ХУДИ корбар (§117).

    Гиранда корбар аст, на ``CustomerProfile``, бинобар ин филтр
    ``recipient=request.user`` аст ва ``customer_field``-и mixin истифода
    намешавад. ``company`` ҳамоно ҳатмист: як корбар метавонад дар ду ширкат
    муштарӣ бошад ва огоҳиномаи ширкати дигар набояд дар ин кабинет пайдо
    шавад.

    *** ЧАРО ``hidden_in_app`` ФИЛТР МЕШАВАД (Phase 16, §W1-B) ***

    Муштарӣ метавонад «дар худи кабинет»-ро хомӯш ва «ба почтаи электронӣ»-ро
    фаъол гузорад. То ин мавҷ чунин ҷуфт ҲЕҶ ЧИЗ намедод — ``notify_customer``
    сатрро умуман намесохт ва мактуб ҳамроҳи он мемурд. Ҳоло сатр сохта
    мешавад, зеро ``DeliveryAttempt`` ба он ``ForeignKey`` дорад ва бе он ҳеҷ
    таҳвили берунӣ лангар надорад — вале он ``hidden_in_app=True`` мегирад.

    Филтр дар ``get_queryset`` аст, на дар ``list``: ҳамин як ҷо ``list``,
    ``unread-count``, ``read-all`` ва ``read``-и як сатрро якбора мепӯшонад.
    Гузоштани он танҳо дар ``list`` маънои онро дошт, ки зангӯла сатри
    ноаёнро мешуморад ва муштарӣ рақами «1»-ро мебинад, ки ҳеҷ гоҳ хонда
    намешавад.
    """

    queryset = Notification.objects.all()
    serializer_class = PortalNotificationSerializer
    http_method_names = ["get", "post", "head", "options"]
    filterset_fields = ["status", "type"]
    ordering_fields = ["created_at"]
    ordering = ["-created_at"]

    def get_queryset(self):
        # ҚАСДАН БЕ ``super()`` — ниг. docstring-и синф.
        company = getattr(self.request, "company", None)
        if company is None:
            raise err.CompanyRequired()
        # Профилро ҳамоно ҳал мекунем: он дарвозаи «портали фаъол»-ро иҷро
        # мекунад (муштарии басташуда огоҳиномаи худро низ намебинад).
        self.get_customer_profile()
        return Notification.objects.for_company(company).filter(
            recipient=self.request.user, hidden_in_app=False
        )

    @extend_schema(
        tags=[PORTAL_NOTIFICATIONS_TAG],
        summary="Огоҳиномаҳои муштарӣ",
        responses={200: PortalNotificationSerializer(many=True)},
    )
    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)
        source = page if page is not None else queryset
        data = PortalNotificationSerializer(
            [build_notification_row(row) for row in source], many=True
        ).data
        if page is not None:
            return self.get_paginated_response(data)
        return Response(data)

    @extend_schema(
        tags=[PORTAL_NOTIFICATIONS_TAG],
        summary="Шумораи огоҳиномаҳои хонданашуда",
        responses={200: PortalNotificationCountSerializer},
    )
    @action(detail=False, methods=["get"], url_path="unread-count")
    def unread_count(self, request):
        count = self.get_queryset().filter(status=Notification.Status.UNREAD).count()
        return Response(PortalNotificationCountSerializer({"count": count}).data)

    @extend_schema(
        tags=[PORTAL_NOTIFICATIONS_TAG],
        summary="Хондашуда кардани як огоҳинома",
        request=None,
        responses={200: PortalNotificationSerializer},
    )
    @action(detail=True, methods=["post"], url_path="read")
    def read(self, request, pk=None):
        from apps.notifications.services import mark_read

        return Response(
            PortalNotificationSerializer(build_notification_row(mark_read(self.get_object()))).data
        )

    @extend_schema(
        tags=[PORTAL_NOTIFICATIONS_TAG],
        summary="Хондашуда кардани ҳама",
        request=None,
        responses={200: PortalNotificationReadAllSerializer},
    )
    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        now = timezone.now()
        updated: Any = (
            self.get_queryset()
            .filter(status=Notification.Status.UNREAD)
            .update(status=Notification.Status.READ, read_at=now, updated_at=now)
        )
        return Response(PortalNotificationReadAllSerializer({"updated": updated}).data)


__all__ = [
    "PORTAL_NOTIFICATIONS_TAG",
    "PORTAL_REQUESTS_TAG",
    "PortalNotificationViewSet",
    "PortalRequestViewSet",
]
