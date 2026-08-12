"""Сарҳади онбординг (Phase 11.3).

*** ЧАРО ҲЕҶ ID ДАР URL НЕСТ ***

Онбординг ба ШИРКАТ тааллуқ дорад ва ширкат ҳамеша аз ``request.company``
меояд (``HasPermission`` → ``HasActiveCompany`` → ``resolve_request_tenant``).
Аз ин рӯ ин ҷо ҳеҷ калиди дархостӣ вуҷуд надорад, ки бо он ба tenant-и бегона
расидан мумкин бошад: корбари ширкати A бо сарлавҳаи ширкати B узвият надорад
ва ҳанӯз то мантиқи онбординг рад мешавад — ҳамон қоидаи ``data-isolation.md``.

Иҷозат: ``company.manage`` — онбординг танзими ШИРКАТро идора мекунад
(брендинг, минтақа, даъвати даста), бинобар ин ҳамон дарвозаи танзимот, на
``company.view``-и хониш.
"""

from __future__ import annotations

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.permissions_drf import HasPermission

from . import services_onboarding
from .serializers_onboarding import OnboardingStateSerializer

ONBOARDING_TAG = "onboarding"
#: Онбординг як танзимоти ширкат аст — ҳамон иҷозати идораи ширкат.
ONBOARDING_PERMISSION = "company.manage"

_STEP_PARAM = OpenApiParameter(
    name="code",
    location=OpenApiParameter.PATH,
    description="Коди қадами онбординг (реестри `apps/companies/onboarding_steps.py`).",
    required=True,
    type=str,
)


class OnboardingStateView(APIView):
    """``GET /api/v1/onboarding/`` — ҳолати пурраи роҳбалад."""

    permission_classes = [HasPermission]
    required_permission = ONBOARDING_PERMISSION

    @extend_schema(
        tags=[ONBOARDING_TAG],
        summary="Ҳолати онбординги ширкат",
        responses={200: OnboardingStateSerializer},
    )
    def get(self, request):
        state = services_onboarding.state(request.company)
        return Response(OnboardingStateSerializer(state).data)


class OnboardingStepCompleteView(APIView):
    """``POST /api/v1/onboarding/steps/{code}/complete/``.

    Шарти ВОҚЕИИ қадам иҷро мешавад; нокомӣ 422 ``onboarding_step_invalid``
    бо сабаби мошинӣ медиҳад (§5: ҳеҷ completion-и қалбакӣ).
    """

    permission_classes = [HasPermission]
    required_permission = ONBOARDING_PERMISSION

    @extend_schema(
        tags=[ONBOARDING_TAG],
        summary="Тасдиқи қадами онбординг",
        parameters=[_STEP_PARAM],
        request=None,
        responses={200: OnboardingStateSerializer},
    )
    def post(self, request, code: str):
        state = services_onboarding.complete_step(
            request.company, code, actor=request.user, request=request
        )
        return Response(OnboardingStateSerializer(state).data)


class OnboardingStepSkipView(APIView):
    """``POST /api/v1/onboarding/steps/{code}/skip/`` — танҳо қадами ғайриҳатмӣ."""

    permission_classes = [HasPermission]
    required_permission = ONBOARDING_PERMISSION

    @extend_schema(
        tags=[ONBOARDING_TAG],
        summary="Партофтани қадами ғайриҳатмӣ",
        parameters=[_STEP_PARAM],
        request=None,
        responses={200: OnboardingStateSerializer},
    )
    def post(self, request, code: str):
        state = services_onboarding.skip_step(
            request.company, code, actor=request.user, request=request
        )
        return Response(OnboardingStateSerializer(state).data)


class OnboardingFinishView(APIView):
    """``POST /api/v1/onboarding/finish/`` — ҷамъбаст."""

    permission_classes = [HasPermission]
    required_permission = ONBOARDING_PERMISSION

    @extend_schema(
        tags=[ONBOARDING_TAG],
        summary="Хотимаи онбординг",
        request=None,
        responses={200: OnboardingStateSerializer},
    )
    def post(self, request):
        state = services_onboarding.finish(request.company, actor=request.user, request=request)
        return Response(OnboardingStateSerializer(state).data)
