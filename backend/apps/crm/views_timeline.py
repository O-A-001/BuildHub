"""API-и timeline-и ягонаи CRM — ``GET /api/v1/crm/timeline/``.

Се қоидаи ин файл:

1. **Ҳеҷ мантиқи домен дар view нест.** Тамоми ҷамъоварӣ, тартиб ва қоидаи
   рӯйдоди хусусӣ дар ``apps.crm.timeline`` мемонанд; view танҳо иҷозат,
   тафтиши параметрҳо, саҳифабандӣ ва render.
2. **Танҳо ХОНИШ.** ``GenericAPIView`` бо як методи ``get`` — ҳеҷ ``POST``/
   ``PATCH``/``DELETE`` вуҷуд надорад, зеро timeline модели худро надорад ва
   навиштан ба он маъно надорад.
3. **Саҳифабандии СТАНДАРТИИ лоиҳа.** ``paginate_queryset`` ҳамон
   ``DefaultPageNumberPagination``-ро истифода мебарад, бинобар ин ``count``/
   ``next``/``previous``/``results`` айнан мисли дигар рӯйхатҳои API мебошанд.
   Django-и ``Paginator`` бо рӯйхати оддии Python низ кор мекунад — queryset
   ҳатмӣ нест, ва ``count`` ҳамеша дарозии лентаи АЛЛАКАЙ филтршуда аст.
"""

from __future__ import annotations

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics
from rest_framework.request import Request
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import timeline
from .serializers_timeline import TimelineEventSerializer, TimelineQuerySerializer


class CRMTimelineView(generics.GenericAPIView):
    """Лентаи ягонаи рӯйдодҳои CRM бо филтр ва саҳифабандӣ."""

    serializer_class = TimelineEventSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CRM
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = ThrottleScope.CRM_READ
    # Филтрҳо дастӣ хонда мешаванд: backend-ҳои DRF ба ``QuerySet`` эҳтиёҷ
    # доранд, вале лентаи мо аз чанд ҷадвал дар хотира ҷамъ мешавад.
    filter_backends: list = []

    def get_required_permission(self, request: Request) -> str:
        """``crm_contact.view`` Ё ``crm_lead.view`` — ЯКЕ кофист.

        **Чаро якеаш кофист.** Timeline сабти нав НЕСТ, балки бознамоии он
        сатрҳоест, ки корбар аллакай ҳуқуқи диданашонро дорад: агенте, ки танҳо
        ``crm_lead.view`` дорад, ҳамон lead-ҳо ва фаъолиятҳоро дар саҳифаҳои
        худашон мебинад — талаб кардани ҲАР ДУ иҷозат ба ӯ танҳо лентаи холӣ
        медод ва ӯро маҷбур мекард маълумотро аз чанд саҳифа дастӣ ҷамъ кунад.
        Баръакс, талаб накардани ҳеҷ иҷозат timeline-ро ба роҳи убури RBAC
        табдил медод: ҳар корбари ширкат номи муштариён ва ҳаракати deal-ҳоро
        мехонд.

        **Чаро ин хатари нав намеорад.** Ҳар сатри лента ба ҳар ҳол аз се
        филтри ҳатмӣ мегузарад: ``for_company`` (изолятсияи tenant), қоидаи
        рӯйдоди хусусӣ (``crm_activity.view_private``/``crm_note.view_private``)
        ва филтрҳои сохтории худи дархост. Яъне «яке кофист» доираи маълумотро
        васеъ намекунад — он танҳо ду роҳи ВУРУДи баробарро эътироф мекунад.

        Агар ҳеҷ кадоме набошад, ``permission_denied``-и ошкоро бо рӯйхати
        ПУРРАи вариантҳо партофта мешавад, то клиент бидонад кадомашро пурсад.
        """
        from apps.permissions.services import authz

        for code in timeline.VIEW_PERMISSIONS:
            if authz.has_permission(request.membership, code):
                return code
        raise err.PermissionDenied(
            details={
                "required_permission": timeline.VIEW_PERMISSIONS[0],
                "required_any_of": list(timeline.VIEW_PERMISSIONS),
            }
        )

    def _has_permission(self, code: str) -> bool:
        """Иҷозати корбари ҷорӣ — барои қоидаи рӯйдоди хусусӣ."""
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, code)

    @extend_schema(
        tags=["crm-timeline"],
        parameters=[
            TimelineQuerySerializer,
            OpenApiParameter(
                name="page",
                type=int,
                location=OpenApiParameter.QUERY,
                description="Рақами саҳифа (саҳифабандии стандартии лоиҳа).",
            ),
            OpenApiParameter(
                name="page_size",
                type=int,
                location=OpenApiParameter.QUERY,
                description="Андозаи саҳифа (ҳадди боло аз танзимоти лоиҳа).",
            ),
        ],
        responses=TimelineEventSerializer(many=True),
    )
    def get(self, request: Request, *args, **kwargs) -> Response:
        """Лентаи рӯйдодҳо — тартиби детерминистӣ ва ``count``-и дуруст.

        Иҷрокунандагон танҳо барои САҲИФАИ ҷорӣ ҳал мешаванд, на барои тамоми
        лента: сатрҳои берун аз саҳифа ба ҳар ҳол render намешаванд, ва ин
        дархости ``IN``-ро ба андозаи саҳифа маҳдуд мекунад.
        """
        params = TimelineQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)

        query = timeline.build_query(
            company=request.company,
            viewer=request.user,
            has_permission=self._has_permission,
            **params.validated_data,
        )
        events = timeline.build_timeline(query)

        page = self.paginate_queryset(events)
        rows = page if page is not None else events
        actors = timeline.resolve_actors(event.actor_id for event in rows)
        data = TimelineEventSerializer(rows, many=True, context={"actors": actors}).data
        if page is None:  # pragma: no cover - саҳифабандӣ ҳамеша фаъол аст
            return Response(data)
        return self.get_paginated_response(data)
