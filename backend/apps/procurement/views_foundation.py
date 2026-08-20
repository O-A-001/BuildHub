"""API-и пойдевори таъминот (Phase 6.1): танзимот ва сиёсатҳои тасдиқ.

*** ЧАРО ``NumberSequence`` ИН ҶО НЕСТ ***

Рақамгузорӣ механизми дохилист: онро ``services_sequences.allocate_number``
дар лаҳзаи сохтани ҳуҷҷат даъват мекунад. API-и он маънои «рақамро дастӣ
гирифтан» медод — рақами гирифташуда вале истифоданашуда сӯрохи доимӣ
месохт ва ҳисобкунакро ба воситаи фишор додан мумкин мешуд.

View-ҳо лоғаранд (қарордоди Phase 5): tenant-scope (cross-tenant -> 404),
иҷозат (``HasPermission`` + ``required_permissions``) ва табдили шакл;
version-и ҳатмӣ ва қулфи сатрро ``InventoryViewSetMixin`` медиҳад.
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.response import Response

from apps.common.api.schema import SingletonAutoSchema
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from .models_foundation import ApprovalPolicy, ProcurementSettings
from .serializers_foundation import (
    ApprovalPolicySerializer,
    ApprovalPolicyWriteSerializer,
    ProcurementSettingsSerializer,
)


class ProcurementSettingsViewSet(
    InventoryViewSetMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Танзимоти таъминот — singleton-и ширкат.

    ``GET settings/`` ХУДИ объектро бармегардонад (на рӯйхат): клиент ID-и
    сатрро пешакӣ намедонад ва singleton «рӯйхати аз як элемент» танҳо шакли
    иловагӣ мебуд. Дар аввалин хониш сатр бо пешфарзҳо lazily сохта мешавад.
    ``PATCH settings/{id}/`` муқаррарӣ аст — бо ``expected_version``-и ҳатмӣ
    ва қулфи сатр (``InventoryViewSetMixin.update``).
    """

    # *** ЧАРО `SingletonAutoSchema` ВА `pagination_class = None` ***
    #
    # Ин сарҳад singleton аст ва ҶАВОБИ ҲАМВОР медиҳад, вале схема
    # `PaginatedXList` бо параметрҳои `page`/`page_size` ваъда медод — яъне
    # ҳар мизоҷи аз схема ТАВЛИДШУДА маҳз дар ин ҷо мешикаст. Сабаб ва чаро
    # `@extend_schema(responses=…)` кифоя набуд — дар
    # `apps/common/api/schema.py`.
    schema = SingletonAutoSchema()
    pagination_class = None


    queryset = ProcurementSettings.objects.all()
    serializer_class = ProcurementSettingsSerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PROCUREMENT
    required_permissions = {
        "list": "procurement.view",
        "retrieve": "procurement.view",
        "update": "procurement.manage",
        "partial_update": "procurement.manage",
    }
    http_method_names = ["get", "patch", "head", "options"]
    filter_backends: list = []
    audit_entity = "procurement_settings"

    @extend_schema(
        tags=["procurement-settings"],
        # `operation_id` ОШКОР аст: пас аз `SingletonAutoSchema` ин GET дигар
        # `…_list` ном намегирад ва бо GET-и `{id}/` бархӯрд мекард —
        # spectacular ба ном рақам мечаспонд ва мизоҷи тавлидшуда методи
        # `…Retrieve2` мегирифт.
        operation_id="procurement_settings_current",
        responses=ProcurementSettingsSerializer,
    )
    def list(self, request, *args, **kwargs):
        instance, _created = ProcurementSettings.objects.get_or_create(
            company=request.company,
            defaults={"created_by": request.user, "updated_by": request.user},
        )
        return Response(self.get_serializer(instance).data)


class ApprovalPolicyViewSet(
    InventoryViewSetMixin,
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """CRUD-и сиёсатҳои тасдиқ; занҷири қадамҳо дар дохили сиёсат идора мешавад."""

    queryset = ApprovalPolicy.objects.prefetch_related("steps").all()
    serializer_class = ApprovalPolicySerializer
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.PROCUREMENT
    required_permissions = {
        "list": "procurement.view",
        "retrieve": "procurement.view",
        "create": "procurement.manage",
        "update": "procurement.manage",
        "partial_update": "procurement.manage",
        "destroy": "procurement.manage",
    }
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["document_type", "is_active"]
    ordering_fields = ["document_type", "min_amount", "created_at"]
    ordering = ["document_type", "min_amount"]
    audit_entity = "procurement_approval_policy"
    detail_serializer_class = ApprovalPolicySerializer

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return ApprovalPolicyWriteSerializer
        return ApprovalPolicySerializer

    @extend_schema(
        tags=["procurement-approval-policies"],
        request=ApprovalPolicyWriteSerializer,
        responses=ApprovalPolicySerializer,
    )
    @idempotent("approval_policy_create", required=False)
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    @extend_schema(tags=["procurement-approval-policies"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        """Soft-delete бо ``expected_version``-и ҳатмӣ — мутатсияи versioned.

        Қадамҳо низ soft-delete мешаванд, то сиёсати нави ҳамин навъ битавонад
        ҳамон рақамҳои тартибиро истифода барад (constraint шарти
        ``deleted_at__isnull`` дорад).
        """
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            for step in list(instance.steps.all()):
                step.soft_delete(by=request.user)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=204)
