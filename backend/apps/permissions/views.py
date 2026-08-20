from __future__ import annotations

from django.db.models import Q
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.generics import ListAPIView
from rest_framework.response import Response

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.permissions_drf import HasPermission

from .models import Permission, Role, RolePermission
from .serializers import (
    PermissionSerializer,
    RoleCreateSerializer,
    RoleSerializer,
    RoleUpdateSerializer,
)


class PermissionListView(ListAPIView):
    serializer_class = PermissionSerializer
    queryset = Permission.objects.all()
    permission_classes = [HasPermission]
    required_permission = "permission.view"
    pagination_class = None

    @extend_schema(tags=["permissions"])
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)


class RoleViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = RoleSerializer
    permission_classes = [HasPermission]
    #: `Role` майдони `status` надорад — вале `is_active` ва `is_system` дорад,
    #: ва бе эълон ҳарду хомӯшона партофта мешуданд. Феҳристи нақшҳо ҳам
    #: нақши системавӣ ва ҳам нақши фармоишии ширкатро дар бар мегирад, пас
    #: ҷудо кардани онҳо дархости табиист.
    filterset_fields = ["is_active", "is_system"]
    required_permissions = {
        "list": "role.view",
        "retrieve": "role.view",
        "create": "role.create",
        "partial_update": "role.update",
    }

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Role.objects.none()
        company = self.request.company
        # ``role_permissions__permission``, на танҳо ``role_permissions``:
        # serializer коди худи ИҶОЗАТро мехонад, бинобар ин бе сатҳи дуюм
        # ҳар сатри пайванд боз як ``SELECT`` ба ``permissions_permission``
        # мезад — N+1 танҳо як зина поёнтар мерафт.
        return Role.objects.filter(Q(company=company) | Q(company__isnull=True)).prefetch_related(
            "role_permissions__permission"
        )

    def _set_permissions(self, role, codes):
        perms = list(Permission.objects.filter(code__in=codes))
        RolePermission.objects.filter(role=role).delete()
        RolePermission.objects.bulk_create([RolePermission(role=role, permission=p) for p in perms])

    @extend_schema(tags=["permissions"], request=RoleCreateSerializer, responses=RoleSerializer)
    def create(self, request):
        data = RoleCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        # System template codes are reserved: a custom role named e.g. "owner"
        # must never exist (authz also requires is_system for the owner
        # short-circuit — this is defense in depth).
        from apps.permissions.constants import ROLE_TEMPLATES

        if data.validated_data["code"] in ROLE_TEMPLATES:
            raise err.ValidationError(
                "Ин код барои нақшҳои системавӣ ҳифз шудааст.",
                details={"code": data.validated_data["code"], "reason": "reserved_system_code"},
            )
        if Role.objects.filter(company=request.company, code=data.validated_data["code"]).exists():
            raise err.Conflict("Нақш бо ин код аллакай вуҷуд дорад.")
        role = Role.objects.create(
            company=request.company,
            code=data.validated_data["code"],
            name=data.validated_data["name"],
            description=data.validated_data.get("description", ""),
            is_system=False,
            is_custom=True,
            is_active=True,
        )
        self._set_permissions(role, data.validated_data.get("permissions", []))
        audit.record(
            "role.created",
            company=request.company,
            actor=request.user,
            membership=request.membership,
            entity_type="role",
            entity_id=role.pk,
            entity_label=role.code,
            new_values={"permissions": data.validated_data.get("permissions", [])},
            severity="warning",
            request=request,
        )
        return Response(RoleSerializer(role).data, status=201)

    @extend_schema(tags=["permissions"], request=RoleUpdateSerializer, responses=RoleSerializer)
    def partial_update(self, request, pk=None):
        role = self.get_object()
        if role.is_system or role.company_id != request.company.id:
            raise err.PermissionDenied("Нақши системавиро тағйир додан мумкин нест.")
        data = RoleUpdateSerializer(data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        for field in ("name", "description", "is_active"):
            if field in data.validated_data:
                setattr(role, field, data.validated_data[field])
        role.save()
        if "permissions" in data.validated_data:
            self._set_permissions(role, data.validated_data["permissions"])
        audit.record(
            "role.updated",
            company=request.company,
            actor=request.user,
            membership=request.membership,
            entity_type="role",
            entity_id=role.pk,
            severity="warning",
            request=request,
        )
        return Response(RoleSerializer(role).data)
