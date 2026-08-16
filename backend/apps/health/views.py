"""Liveness ва readiness — оммавӣ, бе аутентификатсия.

*** ФАРҚИ ДУ SARҲАД ***

``live/`` танҳо мегӯяд «ин ҷараён ҳанӯз ҷавоб медиҳад» ва ҳеҷ вобастагиро
ламс намекунад — вагарна афтидани Redis ба РЕСТАРТИ давомдори ҳамаи pod-ҳо
меовард (kubelet ``livenessProbe``-и ноком → kill).

``ready/`` мегӯяд «ин ҷараён метавонад дархост қабул кунад» ва маҳз он ҷо
вобастагиҳои ҲАТМӢ санҷида мешаванд. То ин мавҷ он танҳо база ва кэшро
медид: broker метавонист мурда бошад ва сарҳад ҳамон вақт ``ready`` мегуфт,
яъне ҳар дархости навишт, ки вазифа ба навбат мемонад, хомӯшона мешикаст.

Мантиқи ченкунӣ дар ``checks.py`` аст, на ин ҷо: ҳамон функсияҳоро панели
оператор (``/platform/operations/health/``) дубора истифода мебарад ва
нусхаи дуюми онҳо ҳатман рӯзе ду ҷавоби мухолиф медод.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from . import checks


class LivenessView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]

    @extend_schema(tags=["health"], responses={200: dict})
    def get(self, request):
        return Response({"status": "alive"})


class ReadinessView(APIView):
    """``GET /api/v1/health/ready/`` — база + кэш + broker.

    Шакли ``checks`` (``{ном: bool}``) қарордоди устувор аст ва тағйир
    наёфт; ``details``/``advisory``/``required`` калидҳои ИЛОВАГӢ мебошанд.

    ``advisory`` (ҳозир танҳо анбор) ба статус ТАЪСИР НАМЕКУНАД — сабаб дар
    docstring-и ``checks``: афтидани MinIO набояд ҳамаи pod-ҳои web-ро аз
    ротация барорад.
    """

    authentication_classes: list = []
    permission_classes = [AllowAny]

    @extend_schema(tags=["health"], responses={200: dict, 503: dict})
    def get(self, request):
        payload = checks.readiness()
        ok = payload["status"] == "ready"
        return Response(
            payload,
            status=status.HTTP_200_OK if ok else status.HTTP_503_SERVICE_UNAVAILABLE,
        )
