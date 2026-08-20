from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit import services as audit
from apps.common.mixins import TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import safe_json

from .models import Branch
from .serializers import BranchSerializer, CompanySerializer, CompanyUpdateSerializer


class CurrentCompanyView(APIView):
    permission_classes = [HasPermission]
    required_permissions = {"GET": "company.view", "PATCH": "company.manage_settings"}

    def get_required_permission(self, request):
        # HEAD must enforce the same permission as GET (DRF routes HEAD->get).
        method = "GET" if request.method == "HEAD" else request.method
        return self.required_permissions.get(method)

    @extend_schema(tags=["companies"], responses=CompanySerializer)
    def get(self, request):
        return Response(CompanySerializer(request.company).data)

    @extend_schema(tags=["companies"], request=CompanyUpdateSerializer, responses=CompanySerializer)
    def patch(self, request):
        company = request.company
        old = CompanySerializer(company).data
        serializer = CompanyUpdateSerializer(company, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        audit.record(
            "company.updated",
            company=company,
            actor=request.user,
            membership=request.membership,
            entity_type="company",
            entity_id=company.pk,
            old_values=safe_json(old),
            new_values=safe_json(CompanySerializer(company).data),
            severity="notice",
            request=request,
        )
        return Response(CompanySerializer(company).data)


class BranchViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    serializer_class = BranchSerializer
    queryset = Branch.objects.all()
    permission_classes = [HasPermission]
    #: Бе ин `?status=` хомӯшона партофта мешуд: `DjangoFilterBackend`
    #: параметри эълоннашударо сарфи назар мекунад, ва `?status=inactive`
    #: ҲАМАИ филиалҳоро бармегардонд — рӯйхате, ки маънои муқобилро
    #: мефаҳмонад. Ҳамон намуна дар `/memberships/` низ буд.
    filterset_fields = ["status"]
    required_permissions = {
        "list": "branch.view",
        "retrieve": "branch.view",
        "create": "branch.create",
        "update": "branch.update",
        "partial_update": "branch.update",
        "destroy": "branch.archive",
    }
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def perform_create(self, serializer):
        branch = serializer.save(company=self.request.company)
        audit.record(
            "branch.created",
            company=self.request.company,
            actor=self.request.user,
            membership=self.request.membership,
            entity_type="branch",
            entity_id=branch.pk,
            entity_label=branch.name,
            new_values=safe_json(serializer.data),
            request=self.request,
        )

    def perform_update(self, serializer):
        before = BranchSerializer(serializer.instance).data
        branch = serializer.save()
        audit.record(
            "branch.updated",
            company=self.request.company,
            actor=self.request.user,
            membership=self.request.membership,
            entity_type="branch",
            entity_id=branch.pk,
            old_values=safe_json(before),
            new_values=safe_json(serializer.data),
            request=self.request,
        )

    def perform_destroy(self, instance):
        instance.soft_delete(by=self.request.user)
        audit.record(
            "branch.archived",
            company=self.request.company,
            actor=self.request.user,
            membership=self.request.membership,
            entity_type="branch",
            entity_id=instance.pk,
            severity="warning",
            request=self.request,
        )
