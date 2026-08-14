"""Сарҳади BuildHub Field — ``/api/v1/field/…`` (Phase 15).

Як endpoint: ``GET /field/today/``.

*** ЧАРО ДАРВОЗАИ ВУРУД ``construction.view`` АСТ ***

Ин коди МАВҶУД аст ва маҳз ҳамон аудиторияро мекушояд, ки PWA-и объект барои
он сохта шудааст: ``foreman``, ``engineer``, ``project_manager``,
``contractor``, роҳбарият. Коди нави ``field.view`` тозатар мебуд (ҷамъбасти
рӯзи ХУДИ корбар аслан ба ҳеҷ домен вобаста нест), вале реестри иҷозатҳо
``apps/permissions/constants.py`` файли муштараки ҳамаи мавҷҳост ва ин мавҷ
онро ТАҒЙИР НАМЕДИҲАД — талабот дар ҳисоботи мавҷ сабт шудааст.

Оқибати ошкори ин интихоб: ``warehouse_manager``/``hr_manager``, ки
``construction.view`` надоранд, ба ``/field/today/`` роҳ надоранд. Ин қарзи
ОШКОР аст, на камбудии хомӯш.

*** ЧАРО ``RequiresFeature`` ДАР РӮЙХАТИ PERMISSION НЕСТ ***

Ҳамон қарори ``apps/documents/views.py``. ``RequiresFeature`` дарвозаи БУТУН
аст: ширкати бе плани ``construction`` тамоми ҷамъбастро бо 403 гум мекард —
аз ҷумла зангӯлаи огоҳинома ва сабади тасдиқ, ки ба ҳеҷ план вобаста нестанд.
Ҷои маҳдудияти план ин ҷо нест, балки дар ҳар БАХШ:
``services_today.feature_allowed`` ҳамон қоидаро иҷро мекунад ва бахши
нахаридашуда УМУМАН дар ҷавоб намеояд.

*** ЧАРО SCOPE-и ҶУДОИ THROTTLE ***

Як дархости ``today/`` то ду даҳҳо пурсиши сабук месозад (ҳашт бахш × ҳисоб +
пешнамоиш). Ин аз ``GET``-и оддии домен гаронтар аст ва аз он бештар даъват
мешавад: PWA онро ҳангоми ҳар бозгашт ба экран мекашад. Ҳамон мантиқи
``document_search``/``crm_matching``: гаронтар → сатили ХУДАШ, то он буҷаи
хониши оддии дигар модулҳоро нахӯрад.
"""

from __future__ import annotations

from typing import ClassVar

from drf_spectacular.utils import extend_schema
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.permissions_drf import HasPermission
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope

from . import services_today
from .serializers import FieldTodaySerializer

__all__ = ["FIELD_TAG", "VIEW_PERMISSION", "FieldTodayView"]

#: Тэги OpenAPI — ЯК сатр барои тамоми модул.
FIELD_TAG = "Field"

VIEW_PERMISSION = "construction.view"

#: Калиди «ҳеҷ гоҳ иҷозат надеҳ» барои методи ношинос — ҳамон намунаи
#: ``apps/documents/views.py`` ва ``apps/executive/views_dashboard.py``. Коди
#: мавҷуднабуда ба ҳеҷ нақш дода намешавад, бинобар ин ``authz.has_permission``
#: ҳамеша ``False`` медиҳад.
_PERMISSION_DENY_ALL = "field.__unmapped_method__"


class FieldTodayView(APIView):
    """``GET /field/today/`` — «рӯзи ман» дар ЯК дархост.

    ``APIView`` атрибути ``action`` надорад, бинобар ин иҷозат аз рӯи МЕТОД
    ҳал мешавад ва методи ба харита нарасида коди бесоҳиб мегирад — қоидаи
    «пешфарз рад кун».
    """

    permission_classes = [HasPermission]
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = ThrottleScope.FIELD_TODAY
    http_method_names = ["get", "head", "options"]
    _METHOD_PERMISSIONS: ClassVar[dict[str, str]] = {
        "GET": VIEW_PERMISSION,
        "HEAD": VIEW_PERMISSION,
        "OPTIONS": VIEW_PERMISSION,
    }

    def get_required_permission(self, request: Request) -> str:
        return self._METHOD_PERMISSIONS.get(request.method or "", _PERMISSION_DENY_ALL)

    @extend_schema(
        tags=[FIELD_TAG],
        summary="Ҷамъбасти рӯзи корбар барои PWA-и объект",
        description=(
            "Бахше, ки корбар иҷозати он надорад ё плани ширкат онро "
            "намедиҳад, дар ҷавоб УМУМАН нест (403 дода намешавад). "
            "Рӯйхати `sections` номи бахшҳои мавҷударо медиҳад."
        ),
        responses={200: FieldTodaySerializer},
    )
    def get(self, request: Request) -> Response:
        return Response(
            services_today.build_today(
                request.company,
                user=request.user,
                membership=request.membership,
            )
        )
