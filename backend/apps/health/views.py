"""Liveness and readiness endpoints (public, unauthenticated)."""

from __future__ import annotations

from django.db import connections
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


class LivenessView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]

    @extend_schema(tags=["health"], responses={200: dict})
    def get(self, request):
        return Response({"status": "alive"})


class ReadinessView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]

    @extend_schema(tags=["health"], responses={200: dict, 503: dict})
    def get(self, request):
        checks = {"database": self._check_db(), "cache": self._check_cache()}
        ok = all(checks.values())
        return Response(
            {"status": "ready" if ok else "degraded", "checks": checks},
            status=status.HTTP_200_OK if ok else status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    def _check_db(self) -> bool:
        try:
            with connections["default"].cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
            return True
        except Exception:
            return False

    def _check_cache(self) -> bool:
        try:
            from django.core.cache import cache

            cache.set("_health", "1", 5)
            return cache.get("_health") == "1"
        except Exception:
            return False
