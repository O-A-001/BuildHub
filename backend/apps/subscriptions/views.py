from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.permissions_drf import HasPermission

from .models import Subscription
from .serializers import SubscriptionSerializer


class CurrentSubscriptionView(APIView):
    permission_classes = [HasPermission]
    required_permission = "subscription.view"

    @extend_schema(tags=["subscriptions"], responses=SubscriptionSerializer)
    def get(self, request):
        subscription = Subscription.objects.for_company(request.company).first()
        if subscription is None:
            raise err.NotFound("Обуна ёфт нашуд.")
        return Response(SubscriptionSerializer(subscription).data)
