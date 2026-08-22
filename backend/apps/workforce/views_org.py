"""API-и 8.3: пудратчиён, пайвандҳо, дастаҳо ва узвият.

Се қоидаи ҳатмии viewset-ҳои лоиҳа (ҳамон услуби 8.1):

1. **Ҳар action калиди худро дар ``required_permissions`` дорад** ва калиди
   ``default`` ба коди «ҳеҷ кас надорад» баста аст.
2. **Ҳар mutation бо ``expected_version`` дар дохили transaction пас аз
   ``select_for_update`` меравад.**
3. **DELETE = soft-delete бо version.**

*** PII ***

``contact_phone``-и пудратчӣ бе ``workforce.view_sensitive`` маск мешавад;
audit-и навсозии пудратчӣ танҳо НОМҲОИ майдонҳоро сабт мекунад, на
қиматҳоро — телефони пурра ба ҳеҷ log/audit намеравад.
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin, ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import json_safe, safe_json
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_org
from .models_org import ContractorWorkerLink, WorkforceContractor, WorkTeam, WorkTeamMember
from .serializers_org import (
    ContractorTransitionSerializer,
    ContractorWorkerLinkCreateSerializer,
    ContractorWorkerLinkEndSerializer,
    ContractorWorkerLinkSerializer,
    TeamAddMemberSerializer,
    TeamRemoveMemberSerializer,
    TeamSetLeaderSerializer,
    WorkforceContractorSerializer,
    WorkforceContractorWriteSerializer,
    WorkTeamMemberSerializer,
    WorkTeamMemberUpdateSerializer,
    WorkTeamSerializer,
    WorkTeamWriteSerializer,
)
from .views_worker import (
    _PERMISSION_DENY_ALL,
    SENSITIVE_PERMISSION,
    VIEW_PERMISSION,
    _wants_archived,
)

CONTRACTORS_PERMISSION = "workforce.manage_contractors"
TEAMS_PERMISSION = "workforce.manage_teams"


class _PiiContextMixin(AuditContextMixin):
    """``pii_visible`` ЯК БОР дар context ҳисоб мешавад (ҳамон услуби 8.1)."""

    def get_serializer_context(self):
        context = super().get_serializer_context()
        # Lazy import — ҳамон сабаби permissions_drf: давраи import.
        from apps.permissions.services import authz

        membership = context.get("membership")
        context["pii_visible"] = authz.has_permission(membership, SENSITIVE_PERMISSION)
        return context


# *** ЧАРО ПУДРАТЧӢ ВА ПАЙВАНДҲОИ ОН ДОИРА НАМЕГИРАНД ***
# ``WorkforceContractor`` контрагенти ШИРКАТ аст (шартнома, ИНН, ҳолати
# ҳамкорӣ) ва майдони ``project`` надорад — вай дар даҳ лоиҳа якбора кор
# карда метавонад. ``ContractorWorkerLink`` низ ҳамин тавр: он мегӯяд «ин
# коргар ба ин пудратчӣ тааллуқ дорад», на «дар кадом объект кор мекунад».
# Кори пудратчӣ дар лоиҳа тавассути ``WorkerAssignment``/``TeamAssignment``
# дида мешавад — ва ОНҲО доира доранд.
class WorkforceContractorViewSet(_PiiContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Пудратчӣ: CRUD + гузаришҳои ҳолат аз action-ҳо (матритса дар service)."""

    queryset = WorkforceContractor.objects.select_related("supplier").all()
    serializer_class = WorkforceContractorSerializer
    detail_serializer_class = WorkforceContractorSerializer
    audit_entity = services_org.CONTRACTOR_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "supplier"]
    # ДИҚҚАТ: contact_phone ҚАСДАН дар search нест — ҷустуҷӯ набояд PII-ро
    # ошкор кунад ё мавҷудияти рақамро тасдиқ кунад.
    search_fields = ["name", "code", "specialization", "contact_name"]
    ordering_fields = ["code", "name", "status", "insurance_expiry", "created_at"]
    ordering = ["code"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": CONTRACTORS_PERMISSION,
        "update": CONTRACTORS_PERMISSION,
        "partial_update": CONTRACTORS_PERMISSION,
        "destroy": CONTRACTORS_PERMISSION,
        "approve": CONTRACTORS_PERMISSION,
        "activate": CONTRACTORS_PERMISSION,
        "suspend": CONTRACTORS_PERMISSION,
        "block": CONTRACTORS_PERMISSION,
        "archive": CONTRACTORS_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return WorkforceContractorWriteSerializer
        return WorkforceContractorSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action == "list" and not _wants_archived(self.request):
            queryset = queryset.filter(archived_at__isnull=True)
        return queryset

    @extend_schema(
        tags=["workforce-contractors"],
        request=WorkforceContractorWriteSerializer,
        responses=WorkforceContractorSerializer,
    )
    @idempotent("workforce_contractor_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        self.perform_create(write)
        rendered = json_safe(self._render(write.instance))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def perform_create(self, serializer):
        instance = serializer.save(
            company=self.request.company, **self._actor_kwargs(creating=True)
        )
        # Бе PII: танҳо код/ном/ҳолат ба audit меравад, на contact_phone.
        self._record(
            "created",
            instance,
            new={"code": instance.code, "name": instance.name, "status": instance.status},
            severity="notice",
        )

    def perform_update(self, serializer):
        """Audit-и навсозӣ БЕ қиматҳо: танҳо номи майдонҳои тағйирёфта.

        Diff-и пешфарз тамоми serializer.data-ро сабт мекард — яъне
        ``contact_phone``-и пурра ба audit мерафт.
        """
        instance = serializer.instance
        kwargs = self._actor_kwargs(creating=False)
        kwargs["row_version"] = instance.row_version + 1
        updated = serializer.save(**kwargs)
        self._record("updated", updated, new={"fields": sorted(serializer.validated_data.keys())})

    @extend_schema(tags=["workforce-contractors"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- гузаришҳои ҳолат -----------------------------------------------------
    def _transition(self, request, new_status: str):
        payload = ContractorTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        expected = payload.validated_data["expected_version"]
        with transaction.atomic():
            contractor = self.locked_instance(expected_version=expected)
            services_org.contractor_transition(
                contractor,
                new_status,
                membership=request.membership,
                reason=payload.validated_data.get("reason", ""),
                request=request,
            )
        return Response(json_safe(self._render(contractor)))

    @extend_schema(
        tags=["workforce-contractors"],
        request=ContractorTransitionSerializer,
        responses=WorkforceContractorSerializer,
    )
    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        return self._transition(request, WorkforceContractor.Status.APPROVED)

    @extend_schema(
        tags=["workforce-contractors"],
        request=ContractorTransitionSerializer,
        responses=WorkforceContractorSerializer,
    )
    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        return self._transition(request, WorkforceContractor.Status.ACTIVE)

    @extend_schema(
        tags=["workforce-contractors"],
        request=ContractorTransitionSerializer,
        responses=WorkforceContractorSerializer,
    )
    @action(detail=True, methods=["post"])
    def suspend(self, request, pk=None):
        return self._transition(request, WorkforceContractor.Status.SUSPENDED)

    @extend_schema(
        tags=["workforce-contractors"],
        request=ContractorTransitionSerializer,
        responses=WorkforceContractorSerializer,
    )
    @action(detail=True, methods=["post"])
    def block(self, request, pk=None):
        return self._transition(request, WorkforceContractor.Status.BLOCKED)

    @extend_schema(
        tags=["workforce-contractors"],
        request=ContractorTransitionSerializer,
        responses=WorkforceContractorSerializer,
    )
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        return self._transition(request, WorkforceContractor.Status.ARCHIVED)


class ContractorWorkerLinkViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """Пайванди корманд-пудратчӣ: сохтан аз service (дарвозаи blocked + дубликат).

    Анҷоми пайванд action-и ҷудогонаи ``end`` аст, на PATCH — таърих танҳо
    ``ended_at`` мегирад ва сатр ҳеҷ гоҳ «аз нав кушода» намешавад.
    """

    queryset = ContractorWorkerLink.objects.select_related("contractor", "worker").all()
    serializer_class = ContractorWorkerLinkSerializer
    detail_serializer_class = ContractorWorkerLinkSerializer
    audit_entity = services_org.LINK_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "post", "delete", "head", "options"]
    filterset_fields = ["contractor", "worker"]
    search_fields: list[str] = []
    ordering_fields = ["started_at", "ended_at", "created_at"]
    ordering = ["-started_at", "-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": CONTRACTORS_PERMISSION,
        "destroy": CONTRACTORS_PERMISSION,
        "end": CONTRACTORS_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return ContractorWorkerLinkCreateSerializer
        return ContractorWorkerLinkSerializer

    @extend_schema(
        tags=["workforce-contractors"],
        request=ContractorWorkerLinkCreateSerializer,
        responses=ContractorWorkerLinkSerializer,
    )
    @idempotent("contractor_worker_link_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        link = services_org.link_worker(
            write.validated_data["contractor"],
            write.validated_data["worker"],
            membership=request.membership,
            started_at=write.validated_data.get("started_at"),
            request=request,
        )
        rendered = json_safe(self._render(link))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    @extend_schema(
        tags=["workforce-contractors"],
        request=ContractorWorkerLinkEndSerializer,
        responses=ContractorWorkerLinkSerializer,
    )
    @action(detail=True, methods=["post"])
    def end(self, request, pk=None):
        payload = ContractorWorkerLinkEndSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            link = self.locked_instance(expected_version=payload.validated_data["expected_version"])
            services_org.end_link(
                link,
                membership=request.membership,
                ended_at=payload.validated_data.get("ended_at"),
                request=request,
            )
        return Response(json_safe(self._render(link)))

    @extend_schema(tags=["workforce-contractors"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)


class WorkTeamViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Даста/бригада: CRUD + set-leader/add-member/remove-member.

    ``leader`` танҳо аз action тағйир меёбад (инвариант: узви фаъол); узвият
    танҳо аз action-ҳо — таърих бо ``left_at`` нигоҳ дошта мешавад.
    """

    #: ``WorkTeam.project`` ИХТИЁРӢ аст (``null=True, SET_NULL``): дастаи
    #: бе лоиҳа резерви УМУМИШИРКАТист ва ҳанӯз ба объект нафиристодаанд.
    #: Бе ``nullable`` мудири лоиҳа наметавонист дастаи озодро ба лоиҳаи худ
    #: таъин кунад — вай онро дар рӯйхат умуман намедид.
    project_scope_field = "project_id"
    project_scope_nullable = True
    queryset = (
        WorkTeam.objects.select_related("project", "leader")
        .prefetch_related("members__worker")
        .all()
    )
    serializer_class = WorkTeamSerializer
    detail_serializer_class = WorkTeamSerializer
    audit_entity = services_org.TEAM_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "team_type", "project"]
    search_fields = ["name", "code"]
    ordering_fields = ["code", "name", "status", "created_at"]
    ordering = ["code"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": TEAMS_PERMISSION,
        "update": TEAMS_PERMISSION,
        "partial_update": TEAMS_PERMISSION,
        "destroy": TEAMS_PERMISSION,
        "set_leader": TEAMS_PERMISSION,
        "add_member": TEAMS_PERMISSION,
        "remove_member": TEAMS_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return WorkTeamWriteSerializer
        return WorkTeamSerializer

    def _sync_archived_at(self, team: WorkTeam) -> None:
        """``archived_at``-ро бо ҳолати навишташуда ҳамоҳанг мекунад.

        Ҳолати даста матритса надорад (се қимати одӣ), вале маркери бойгонӣ
        бояд бо он мувофиқ бошад, то ``is_archived`` дурӯғ нагӯяд.
        """
        from django.utils import timezone

        if team.status == WorkTeam.Status.ARCHIVED and team.archived_at is None:
            team.archived_at = timezone.now()
            team.save(update_fields=["archived_at", "updated_at"])
        elif team.status != WorkTeam.Status.ARCHIVED and team.archived_at is not None:
            team.archived_at = None
            team.save(update_fields=["archived_at", "updated_at"])

    @extend_schema(
        tags=["workforce-teams"],
        request=WorkTeamWriteSerializer,
        responses=WorkTeamSerializer,
    )
    @idempotent("work_team_create", required=False)
    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        self.perform_create(write)
        rendered = json_safe(self._render(write.instance))
        return Response(rendered, status=201, headers=self.get_success_headers(rendered))

    def perform_create(self, serializer):
        instance = serializer.save(
            company=self.request.company, **self._actor_kwargs(creating=True)
        )
        self._sync_archived_at(instance)
        self._record("created", instance, new=safe_json(serializer.data), severity="notice")

    def perform_update(self, serializer):
        super().perform_update(serializer)
        self._sync_archived_at(serializer.instance)

    @extend_schema(tags=["workforce-teams"], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- амалҳои узвият ---------------------------------------------------------
    @extend_schema(
        tags=["workforce-teams"],
        request=TeamSetLeaderSerializer,
        responses=WorkTeamSerializer,
    )
    @action(detail=True, methods=["post"], url_path="set-leader")
    def set_leader(self, request, pk=None):
        payload = TeamSetLeaderSerializer(data=request.data, context=self.get_serializer_context())
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            team = self.locked_instance(expected_version=payload.validated_data["expected_version"])
            services_org.set_leader(
                team,
                payload.validated_data["worker"],
                membership=request.membership,
                request=request,
            )
        return Response(json_safe(self._render(team)))

    @extend_schema(
        tags=["workforce-teams"],
        request=TeamAddMemberSerializer,
        responses=WorkTeamMemberSerializer,
    )
    @action(detail=True, methods=["post"], url_path="add-member")
    def add_member(self, request, pk=None):
        payload = TeamAddMemberSerializer(data=request.data, context=self.get_serializer_context())
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            team = self.locked_instance(expected_version=payload.validated_data["expected_version"])
            member = services_org.add_member(
                team,
                payload.validated_data["worker"],
                membership=request.membership,
                role=payload.validated_data.get("role", WorkTeamMember.Role.MEMBER),
                joined_at=payload.validated_data.get("joined_at"),
                is_primary=payload.validated_data.get("is_primary", False),
                request=request,
            )
        rendered = json_safe(
            WorkTeamMemberSerializer(member, context=self.get_serializer_context()).data
        )
        return Response(rendered, status=201)

    @extend_schema(
        tags=["workforce-teams"],
        request=TeamRemoveMemberSerializer,
        responses=WorkTeamMemberSerializer,
    )
    @action(detail=True, methods=["post"], url_path="remove-member")
    def remove_member(self, request, pk=None):
        payload = TeamRemoveMemberSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        with transaction.atomic():
            team = self.locked_instance(expected_version=payload.validated_data["expected_version"])
            member = services_org.remove_member(
                team,
                payload.validated_data["worker"],
                membership=request.membership,
                left_at=payload.validated_data.get("left_at"),
                request=request,
            )
        rendered = json_safe(
            WorkTeamMemberSerializer(member, context=self.get_serializer_context()).data
        )
        return Response(rendered)


class WorkTeamMemberViewSet(
    AuditContextMixin, ProjectScopedViewSetMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """Узвият: хондан + навсозии role/is_primary. Сохтан/хуруҷ — аз action-ҳои даста."""

    #: Узви даста доираро аз ДАСТА мерос мегирад; ``nullable`` ҳамон сабаб —
    #: дастаи бе лоиҳа резерви умумиширкатист.
    project_scope_field = "team__project_id"
    project_scope_nullable = True
    queryset = WorkTeamMember.objects.select_related("team", "worker").all()
    serializer_class = WorkTeamMemberSerializer
    detail_serializer_class = WorkTeamMemberSerializer
    audit_entity = services_org.TEAM_MEMBER_ENTITY
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    http_method_names = ["get", "patch", "head", "options"]
    filterset_fields = ["team", "worker", "role", "is_primary"]
    search_fields: list[str] = []
    ordering_fields = ["joined_at", "left_at", "created_at"]
    ordering = ["-joined_at", "-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "update": TEAMS_PERMISSION,
        "partial_update": TEAMS_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"update", "partial_update"}:
            return WorkTeamMemberUpdateSerializer
        return WorkTeamMemberSerializer
