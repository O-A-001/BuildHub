"""API-и таъиноти нақши лоиҳа — `/api/v1/construction/role-assignments/`.

*** ЧАРО ИН САРҲАД БАРОИ ТАМОМИ МАҲСУЛОТ ҲАЁТӢ АСТ ***

Доираи лоиҳа дар ҳашт домен fail-closed аст: бе ``ConstructionRoleAssignment``
корбар ҲЕҶ лоиҳа намебинад (``authz.project_scope_ids`` барои ӯ ``()``
медиҳад). То ин ҷо ҳамон ҷадвал ҳеҷ API надошт, яъне ягона роҳи таъин кардани
одам ба лоиҳа ``manage.py shell`` буд. Дар насби воқеӣ ин чунин менамуд:

    POST /auth/select-company/            → токени муҳандис
    GET  /api/v1/projects/                → count=0
    GET  /api/v1/construction/tasks/      → count=0
    GET  /api/v1/finance/invoices/        → count=0
    # ва ҳеҷ роҳи ислоҳ дар худи маҳсулот НЕСТ

*** ЧАРО ``RequiresFeature`` ИН ҶО НЕСТ ***

Ҳамаи viewset-ҳои дигари ``apps/construction`` ``Feature.CONSTRUCTION``
талаб мекунанд, ва ин ҷо ҚАСДАН чунин нест. Доираи лоиҳа ба МОДУЛИ сохтмон
тааллуқ надорад — онро молия, харид, анбор, кадрҳо ва портал низ мехонанд.
Гейти feature ин сарҳадро мебаст ва ширкати бе модули сохтмон ҳеҷ гоҳ
касро ба лоиҳа таъин карда наметавонист: маҳсулоти ХОЛӢ барои ҳамаи
доменҳои дигар низ. Ҷадвал дар ``apps.construction`` танҳо бо сабаби
таърихӣ зиндагӣ мекунад.

*** ЧАРО САХТГИРИИ ХОНИШ ВА НАВИШТ ФАРҚ МЕКУНАД ***

Хондан — ``project.view`` (хатари ``low``): «кӣ дар ин лоиҳа масъул аст»
саволи ҳаррӯзаи ҳар прораб ва ҳар муҳандис аст ва ҷадвал ҳеҷ маълумоти
ҳассос надорад. Сохтан/бардоштан — ``role.assign`` (хатари ``high``), маҳз
ҳамон коде, ки ``MembershipViewSet.roles``/``remove_roles`` талаб мекунанд:
ин амал ба одам дастрасии ВОҚЕИИ маълумот медиҳад, яъне ҳамон вазни додани
нақшро дорад. Бардоштан ҳамон кодро мехоҳад, ки додан — вагарна касе, ки
таъин карда наметавонад, онро аз каси дигар мегирифт.
"""

from __future__ import annotations

from typing import Any

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.mixins import (
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
)
from apps.common.permissions_drf import HasPermission

from . import services_assignment
from .models import ConstructionRoleAssignment
from .serializers_assignment import (
    ConstructionRoleAssignmentCreateSerializer,
    ConstructionRoleAssignmentSerializer,
    ConstructionRoleAssignmentUpdateSerializer,
)


@extend_schema(tags=["construction-role-assignments"])
class ConstructionRoleAssignmentViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """CRUD-и таъиноти лоиҳа: рӯйхат, сохтан, иваз кардани нақш, бардоштан."""

    #: Сатр ҲАМЕША лоиҳа дорад (FK-и ҳатмӣ) — ``nullable`` лозим нест.
    #: Натиҷаи амалӣ: касе, ки худаш ба ду лоиҳа маҳдуд аст, танҳо таъиноти
    #: ҳамон ду лоиҳаро мебинад ва бармедорад; таъиноти лоиҳаи сеюм барояш
    #: 404 аст, на 403 (қарордоди 06-api/errors.md §14).
    project_scope_field = "project_id"
    queryset = ConstructionRoleAssignment.objects.select_related(
        "project", "user", "location"
    ).all()
    serializer_class = ConstructionRoleAssignmentSerializer
    permission_classes = [HasPermission]
    required_permissions = {
        "list": "project.view",
        "retrieve": "project.view",
        "create": "role.assign",
        "partial_update": "role.assign",
        "destroy": "role.assign",
    }
    #: ``PUT`` нест: майдони пурраи ивазшаванда танҳо ``role`` аст ва
    #: ``PUT``-и «пурра» ҳамон як майдонро мегирифт — ду роҳи як кор.
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["project", "user", "role", "is_primary"]
    ordering_fields = ["assigned_at", "role", "created_at"]
    ordering = ["project", "role", "-is_primary"]

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return ConstructionRoleAssignmentCreateSerializer
        if self.action == "partial_update":
            return ConstructionRoleAssignmentUpdateSerializer
        return ConstructionRoleAssignmentSerializer

    @extend_schema(
        request=ConstructionRoleAssignmentCreateSerializer,
        responses=ConstructionRoleAssignmentSerializer,
    )
    def create(self, request: Any, *args: Any, **kwargs: Any) -> Response:
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        data = write.validated_data
        assignment, created = services_assignment.assign_role(
            request.company,
            data["project"],
            data["user"],
            data["role"],
            location=data.get("location"),
            is_primary=data.get("is_primary", False),
            actor=request.user,
            request=request,
        )
        # Такрори ҳамон дархост ``200`` медиҳад, на ``201``: ҳеҷ сатри нав
        # насохта шуд. Ҳамон қарордоди ``ConstructionLocationViewSet.create``
        # — клиент бояд фарқи «сохтам» ва «аллакай буд»-ро бидонад.
        return Response(
            ConstructionRoleAssignmentSerializer(assignment).data,
            status=201 if created else 200,
        )

    @extend_schema(
        request=ConstructionRoleAssignmentUpdateSerializer,
        responses=ConstructionRoleAssignmentSerializer,
    )
    def partial_update(self, request: Any, *args: Any, **kwargs: Any) -> Response:
        assignment = self.get_object()
        write = self.get_serializer(data=request.data, partial=True)
        write.is_valid(raise_exception=True)
        role = write.validated_data.get("role", assignment.role)
        if role != assignment.role and self._duplicate_exists(assignment, role):
            # Бе ин санҷиш ``uq_construction_role_unique`` ба ``IntegrityError``
            # — яъне **500** — мебурд. Ҳамон корбар аллакай ҳамон нақшро дар
            # ҳамон лоиҳа дорад; ҷавоб бояд инро БИГӮЯД.
            raise err.Conflict(
                "Ин корбар аллакай ҳамин нақшро дар ҳамин лоиҳа дорад.",
                details={
                    "reason": "duplicate_role_assignment",
                    "project": str(assignment.project_id),
                    "user": str(assignment.user_id),
                    "role": role,
                },
            )
        services_assignment.update_role(
            assignment,
            role=role,
            is_primary=write.validated_data.get("is_primary"),
            actor=request.user,
            request=request,
        )
        return Response(ConstructionRoleAssignmentSerializer(assignment).data)

    def _duplicate_exists(self, assignment: ConstructionRoleAssignment, role: str) -> bool:
        return (
            ConstructionRoleAssignment.objects.for_company_id(assignment.company_id)
            .filter(project_id=assignment.project_id, user_id=assignment.user_id, role=role)
            .exclude(pk=assignment.pk)
            .exists()
        )

    def perform_destroy(self, instance: ConstructionRoleAssignment) -> None:
        services_assignment.remove_assignment(
            instance, actor=self.request.user, request=self.request
        )
