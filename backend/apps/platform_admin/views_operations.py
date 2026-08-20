"""View-ҳои саҳифаи «Амалиёт»-и платформа — ``/api/v1/platform/operations/…``.

Ҳамон се қоидаи ҳатмии ``views_platform``: занҷири иҷозати платформа, коди
ошкори ``required_platform_permission`` ва ``throttle_scope``.

*** ЧАРО ``operations_view``, НА ``billing_manage`` ***

Ин саҳифа саволи ТЕХНИКӢ мепурсад ва ҳеҷ рақами молиявӣ надорад. Оператори
дастгирӣ маҳз ҳамон касест, ки бояд бубинад webhook-и муштарӣ мурдааст —
бастани он ба нақши billing ин корро ғайриимкон мекард.

*** ХОНИШ ВА НАВИШТ ДУ КОДИ ҶУДО ДОРАНД ***

Ҳамаи ХОНИШҳо бо ``operations_view`` кушодаанд (ҳар се нақш). Ягона
НАВИШТи саҳифа — қайди «нокомии вазифа ҳал шуд» — ``operations_manage``
талаб мекунад ва ба ``billing`` дода намешавад: он сатрро аз рӯйхати
пешфарз мебарорад, яъне «дидан» ва «пинҳон кардан» як ваколат нестанд.

*** ЧАРО ``health/`` ҶУДО АЗ ``/api/v1/health/ready/`` ***

``ready/`` probe-и Kubernetes аст: тез, оммавӣ ва танҳо вобастагиҳои ҲАТМӢ.
Ин ҷо бошад ping-и воқеии worker ва ``head_bucket``-и анбор иҷро мешавад —
кори сусттар, ки дар probe набояд бошад ва натиҷаи он набояд оммавӣ бошад
(номи worker ва bucket маълумоти инфрасохтор аст).
"""

from __future__ import annotations

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.pagination import DefaultPageNumberPagination
from apps.health import checks as health_checks

from . import services_operations as ops
from .constants import PlatformPermission, PlatformThrottleScope
from .models import TaskFailure
from .permissions_platform import HasPlatformPermission, ReadOnlyPlatformPermission
from .serializers_operations import (
    PlatformAttentionFeedSerializer,
    PlatformHealthSerializer,
    PlatformNotificationDeliveryRowSerializer,
    PlatformOperationsSummarySerializer,
    PlatformTaskFailureResolveSerializer,
    PlatformTaskFailureRowSerializer,
    PlatformWebhookDeliveryRowSerializer,
)
from .views_platform import PLATFORM_TAG, PlatformBaseView

__all__ = [
    "PlatformAttentionView",
    "PlatformNotificationDeliveryListView",
    "PlatformOperationsHealthView",
    "PlatformOperationsSummaryView",
    "PlatformTaskFailureListView",
    "PlatformTaskFailureResolveView",
    "PlatformWebhookDeliveryListView",
]

#: Параметри муштараки тирезаи вақт — се рӯйхат онро якхела мефаҳманд.
HOURS_PARAM = OpenApiParameter(
    name="hours",
    required=False,
    type=int,
    description="Тирезаи вақт бо соат (1–720, пешфарз 24).",
)


class _OperationsReadView(PlatformBaseView):
    """Дарвозаи муштараки ҳамаи хонишҳои амалиётӣ."""

    permission_classes = [ReadOnlyPlatformPermission]
    required_platform_permission = PlatformPermission.OPERATIONS_VIEW
    throttle_scope = PlatformThrottleScope.READ


class PlatformOperationsSummaryView(_OperationsReadView):
    """``GET /api/v1/platform/operations/`` — панҷ рақами саҳифа."""

    @extend_schema(
        tags=[PLATFORM_TAG],
        parameters=[HOURS_PARAM],
        responses=PlatformOperationsSummarySerializer,
    )
    def get(self, request):
        hours = ops.parse_window_hours(request.query_params.get("hours"))
        snapshot = ops.operations_summary(hours=hours)
        return Response(PlatformOperationsSummarySerializer(snapshot).data)


class PlatformAttentionView(_OperationsReadView):
    """``GET /api/v1/platform/operations/attention/`` — феҳристи cross-tenant.

    Саҳифабандӣ НЕСТ ва ин қасдан: феҳрист аллакай дар сервис бо
    ``ATTENTION_FEED_LIMIT`` барои ҳар код маҳдуд аст ва ҷамъан аз шаст сатр
    зиёд намешавад. Саҳифабандии рӯйхати дар хотира сохташуда танҳо иллюзияи
    пуррагӣ медод — ``row_limit_per_code`` дар ҷавоб ҳақиқатро мегӯяд.

    Филтрҳо: ``severity``, ``code``, ``company``, ``hours``.
    """

    @extend_schema(
        tags=[PLATFORM_TAG],
        parameters=[HOURS_PARAM],
        responses=PlatformAttentionFeedSerializer,
    )
    def get(self, request):
        feed = ops.attention_feed(request.query_params.dict())
        return Response(PlatformAttentionFeedSerializer(feed).data)


class PlatformWebhookDeliveryListView(_OperationsReadView):
    """``GET …/operations/webhook-deliveries/`` — таҳвили webhook аз ҳама ширкат.

    Пешфарз танҳо ``failed``/``exhausted``. Филтрҳо: ``status``, ``company``,
    ``event_code``, ``endpoint``, ``hours``.
    """

    @extend_schema(
        tags=[PLATFORM_TAG],
        parameters=[HOURS_PARAM],
        responses=PlatformWebhookDeliveryRowSerializer(many=True),
    )
    def get(self, request):
        queryset = ops.webhook_delivery_queryset(request.query_params.dict())
        paginator = DefaultPageNumberPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        rows = ops.webhook_delivery_rows(page or [])
        return paginator.get_paginated_response(
            PlatformWebhookDeliveryRowSerializer(rows, many=True).data
        )


class PlatformNotificationDeliveryListView(_OperationsReadView):
    """``GET …/operations/notification-deliveries/`` — кӯшишҳои таҳвили паём.

    Пешфарз танҳо ``failed``. Филтрҳо: ``status``, ``channel``, ``company``,
    ``provider``, ``error_code``, ``hours``.
    """

    @extend_schema(
        tags=[PLATFORM_TAG],
        parameters=[HOURS_PARAM],
        responses=PlatformNotificationDeliveryRowSerializer(many=True),
    )
    def get(self, request):
        queryset = ops.notification_delivery_queryset(request.query_params.dict())
        paginator = DefaultPageNumberPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        rows = ops.notification_delivery_rows(page or [])
        return paginator.get_paginated_response(
            PlatformNotificationDeliveryRowSerializer(rows, many=True).data
        )


class PlatformTaskFailureListView(_OperationsReadView):
    """``GET …/operations/task-failures/`` — вазифаҳои ноками Celery.

    Пешфарз танҳо КУШОДА (``?resolved=true`` ҳалшударо мебинад). Филтрҳо:
    ``resolved``, ``task_name``, ``queue``, ``q``.
    """

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformTaskFailureRowSerializer(many=True))
    def get(self, request):
        queryset = ops.task_failure_queryset(request.query_params.dict())
        paginator = DefaultPageNumberPagination()
        page = paginator.paginate_queryset(queryset, request, view=self)
        rows = ops.task_failure_rows(page or [])
        return paginator.get_paginated_response(
            PlatformTaskFailureRowSerializer(rows, many=True).data
        )


class PlatformTaskFailureResolveView(PlatformBaseView):
    """``POST …/operations/task-failures/{id}/resolve/`` — қайди «ҳал шуд».

    Ин ягона амали НАВИШТи саҳифа аст, бинобар ин синфи дарвоза
    ``HasPlatformPermission`` (на ``ReadOnly``) ва ``throttle_scope``-и
    навишт мебошад.

    *** ЧАРО ``operations_manage``, НА ``operations_view`` ***

    То ин ҷо ҳамон коди ХОНИШ ин навиштанро низ мепӯшонид, яъне ҳар се нақши
    платформа метавонистанд нокомии зиндаро «ҳалшуда» эълон кунанд. Пас аз он
    сатр аз рӯйхати пешфарз мебарояд ва ``task_failures_open`` паст мешавад —
    як click мушкили ҲАНӮЗ зиндаро аз чашми ҳамаи операторон пинҳон мекунад.
    Хониш бо ``operations_view`` бетағйир мемонад: дидан ҳақи ҳама аст,
    эълони «ҳал шуд» не.
    """

    permission_classes = [HasPlatformPermission]
    required_platform_permission = PlatformPermission.OPERATIONS_MANAGE
    throttle_scope = PlatformThrottleScope.WRITE

    @extend_schema(
        tags=[PLATFORM_TAG],
        request=PlatformTaskFailureResolveSerializer,
        responses=PlatformTaskFailureRowSerializer,
    )
    def post(self, request, failure_id):
        payload = PlatformTaskFailureResolveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        failure = TaskFailure.objects.filter(pk=failure_id).first()
        if failure is None:
            raise err.NotFound("Сабти нокомии вазифа ёфт нашуд.")
        row = ops.resolve_task_failure(
            failure,
            actor=request.user,
            note=payload.validated_data.get("note", ""),
            request=request,
        )
        return Response(PlatformTaskFailureRowSerializer(ops.task_failure_rows([row])[0]).data)


class PlatformOperationsHealthView(_OperationsReadView):
    """``GET …/operations/health/`` — ченкунии ЗИНДАи вобастагиҳо.

    Ҳеҷ чиз кэш намешавад: рақами кэшшуда дар саҳифаи саломатӣ маънои
    «дақиқаи пеш ҳама хуб буд»-ро дорад ва ҳамон лаҳза, ки лозим мешавад,
    хатост.

    ``celery_workers.worker_count == 0`` маънои «дар ``timeout`` сония ҳеҷ
    worker ҷавоб надод»-ро дорад — на бештар. Ин ягона ченкунии ВОҚЕИИ зинда
    будани Celery дар система аст.
    """

    @extend_schema(tags=[PLATFORM_TAG], responses=PlatformHealthSerializer)
    def get(self, request):
        return Response(PlatformHealthSerializer(health_checks.deep_status()).data)
