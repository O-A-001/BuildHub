"""API-и ``CRMActivity`` ва ``CRMNote``.

Чор қоидаи ҳатмии ин файл:

1. **Ҳар action калиди худро дар ``required_permissions`` дорад.** Калиди набуда
   маънои «БЕ санҷиш»-ро дорад (ниг. ``HasPermission._required_code``) — яъне як
   action-и фаромӯшшуда фавран сӯрохи амниятӣ мешавад, на хато. Барои ҳамин
   ҳатто ``allowed_actions`` ва ``history`` дар харита ҳастанд.
2. **Ҳеҷ мантиқи домен дар view нест.** View танҳо payload-ро месанҷад,
   ``expected_version``-ро мегирад ва ба service медиҳад; матритса, қулф,
   таърих ва аудит дар қабати service мемонанд.
3. **``DELETE`` вуҷуд надорад.** Фаъолият бо ``cancel`` баста мешавад, ёддошт бо
   ``archive`` (soft). ``http_method_names`` инро дар сатҳи транспорт мебандад ва
   ``mixins.DestroyModelMixin`` умуман васл намешавад.
4. **Сатри ШАХСӢ дар queryset филтр мешавад, на дар serializer.** Маҳз ин
   кафолат медиҳад, ки бегона ҳам дар рӯйхат сатрро намебинад ва ҳам дар detail
   404 мегирад — на 403. Худи мавҷудияти вохӯрии шахсӣ низ маълумот аст.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.mixins import AuditContextMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.protocols import GenericViewProtocol
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope
from apps.common.versioning import parse_expected_version
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_activities, services_notes
from .filters_activities import ActivityFilter, NoteFilter
from .models import CRMActivity, CRMHistorySource, CRMNote
from .serializers_activities import (
    ActivityAllowedActionsSerializer,
    ActivityCreateSerializer,
    ActivityHistorySerializer,
    ActivityListSerializer,
    ActivitySerializer,
    ActivityUpdateSerializer,
    ArchiveNoteSerializer,
    CancelActivitySerializer,
    CompleteActivitySerializer,
    NoteAllowedActionsSerializer,
    NoteCreateSerializer,
    NoteListSerializer,
    NoteSerializer,
    ReopenActivitySerializer,
    RescheduleActivitySerializer,
    ReviseNoteSerializer,
)

#: Ҳар action ошкоро номбар шудааст: калиди набуда маънои «бе маҳдудият»-ро
#: дорад, бинобар ин рӯйхати пурра дар як ҷо нигоҳ дошта мешавад.
ACTIVITY_THROTTLE_SCOPES: dict[str, str] = {
    "list": ThrottleScope.CRM_READ,
    "retrieve": ThrottleScope.CRM_READ,
    "history": ThrottleScope.CRM_READ,
    "allowed_actions": ThrottleScope.CRM_READ,
    "create": ThrottleScope.CRM_WRITE,
    "partial_update": ThrottleScope.CRM_WRITE,
    "complete": ThrottleScope.CRM_WRITE,
    "cancel": ThrottleScope.CRM_WRITE,
    "reschedule": ThrottleScope.CRM_WRITE,
    "reopen": ThrottleScope.CRM_WRITE,
    "default": ThrottleScope.CRM_WRITE,
}

NOTE_THROTTLE_SCOPES: dict[str, str] = {
    "list": ThrottleScope.CRM_READ,
    "retrieve": ThrottleScope.CRM_READ,
    "allowed_actions": ThrottleScope.CRM_READ,
    "create": ThrottleScope.CRM_WRITE,
    "revise": ThrottleScope.CRM_WRITE,
    "archive": ThrottleScope.CRM_WRITE,
    "default": ThrottleScope.CRM_WRITE,
}


if TYPE_CHECKING:
    # Дар runtime синфи асосӣ ``object`` мемонад (ниг. ``apps/common/protocols.py``):
    # protocol танҳо ба type checker мегӯяд, ки mixin ҳамеша бо viewset якҷоя
    # истифода мешавад ва ``self.request`` воқеан вуҷуд дорад.
    _ViewBase = GenericViewProtocol
else:
    _ViewBase = object


class _CRMActorMixin(_ViewBase):
    """Ҷузъҳои муштараки ҳарду viewset: иҷозат, нақш ва ``expected_version``."""

    def _has_permission(self, code: str) -> bool:
        """Иҷозати корбари ҷориро месанҷад (барои service ва allowed-actions)."""
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, code)

    def _actor_role(self) -> str:
        """Нақши иҷрокунанда дар лаҳзаи амал — барои сатри таърих."""
        membership = getattr(self.request, "membership", None)
        if membership is None:
            return ""
        return ",".join(membership.membership_roles.values_list("role__code", flat=True))[:64]

    def _expected_version(self) -> int:
        """``expected_version``-и ҳатмиро аз payload мегирад.

        Ҳатман ПЕШ аз санҷиши serializer даъват мешавад, то набудани он коди
        устувори ``expected_version_required`` диҳад, на хатои умумии майдон.
        """
        return parse_expected_version(self.request.data, required=True)

    def _service_kwargs(self) -> dict[str, Any]:
        return {"actor": self.request.user, "actor_role": self._actor_role()}


class CRMActivityViewSet(
    _CRMActorMixin,
    AuditContextMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Фаъолият: рӯйхат, сохтан, таҳрир, хотима, бекоркунӣ, азнавтаъинкунӣ."""

    audit_entity = services_activities.ACTIVITY_ENTITY
    # ``select_related`` барои serializer-и рӯйхат ҳатмист: он
    # ``activity_type.code`` ва ``contact.display_name``-ро мехонад, бинобар ин
    # бе он ҳар сатр дархости иловагӣ медод. Ҳудуд бо тест муҳофизат мешавад.
    queryset = CRMActivity.objects.select_related(
        "activity_type", "contact", "assigned_to", "lead", "opportunity"
    ).all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CRM
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope_map = ACTIVITY_THROTTLE_SCOPES
    required_permissions = {
        "list": services_activities.VIEW_PERMISSION,
        "retrieve": services_activities.VIEW_PERMISSION,
        "history": services_activities.VIEW_PERMISSION,
        "allowed_actions": services_activities.VIEW_PERMISSION,
        "create": services_activities.CREATE_PERMISSION,
        "partial_update": services_activities.UPDATE_PERMISSION,
        "complete": services_activities.COMPLETE_PERMISSION,
        "cancel": services_activities.CANCEL_PERMISSION,
        "reschedule": services_activities.UPDATE_PERMISSION,
        "reopen": services_activities.REOPEN_PERMISSION,
    }
    # ``delete`` ва ``put`` умуман нестанд — ниг. docstring-и модул.
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_class = ActivityFilter
    search_fields = ["subject", "description", "outcome", "location", "external_reference"]
    ordering_fields = ["created_at", "scheduled_start", "scheduled_end", "priority", "status"]
    ordering = ["-created_at"]

    def get_queryset(self):
        """Tenant + қоидаи фаъолияти ШАХСӢ дар ЯК ҷой.

        Филтри шахсӣ маҳз дар queryset аст, то ҳам ``list``, ҳам ``retrieve`` ва
        ҳам ҳамаи action-ҳои detail (``get_object``) якхела рафтор кунанд:
        бегона сатрро дар рӯйхат намебинад ва дар detail 404 мегирад.
        """
        return services_activities.visible_activities(
            super().get_queryset(),
            user=self.request.user,
            has_permission=self._has_permission,
        )

    def get_serializer_class(self):
        if self.action == "list":
            return ActivityListSerializer
        if self.action == "create":
            return ActivityCreateSerializer
        if self.action == "partial_update":
            return ActivityUpdateSerializer
        return ActivitySerializer

    def _render(self, activity: CRMActivity, *, status_code: int = 200) -> Response:
        return Response(
            ActivitySerializer(activity, context=self.get_serializer_context()).data,
            status=status_code,
        )

    # --- сохтан ва навсозӣ ---------------------------------------------------
    @extend_schema(
        tags=["crm-activities"], request=ActivityCreateSerializer, responses=ActivitySerializer
    )
    def create(self, request, *args, **kwargs):
        """Фаъолияти нав — ҳамеша дар ҳолати ``planned``."""
        payload = ActivityCreateSerializer(data=request.data, context=self.get_serializer_context())
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        activity = services_activities.create_activity(
            company=request.company,
            activity_type=data["activity_type"],
            contact=data.get("contact"),
            lead=data.get("lead"),
            opportunity=data.get("opportunity"),
            reservation_id=data.get("reservation_id"),
            subject=data.get("subject", ""),
            description=data.get("description", ""),
            priority=data["priority"],
            assigned_to=data.get("assigned_to"),
            scheduled_start=data.get("scheduled_start"),
            scheduled_end=data.get("scheduled_end"),
            location=data.get("location", ""),
            meeting_link=data.get("meeting_link", ""),
            external_reference=data.get("external_reference", ""),
            next_action=data.get("next_action", ""),
            next_action_at=data.get("next_action_at"),
            is_private=data.get("is_private", False),
            allow_overlap=data.get("allow_overlap", False),
            source=CRMHistorySource.API,
            **self._service_kwargs(),
        )
        return self._render(activity, status_code=201)

    @extend_schema(
        tags=["crm-activities"], request=ActivityUpdateSerializer, responses=ActivitySerializer
    )
    def partial_update(self, request, *args, **kwargs):
        """Навсозии оддӣ — ``status``/``outcome`` дар payload УМУМАН нестанд.

        ``PUT`` қасдан вуҷуд надорад: навсозии пурра маънои «ҳамаи майдонҳоро
        фиристед»-ро медод ва он майдонҳои танҳо аз action тағйирёбандаро ба
        payload-и клиент мекашид.
        """
        activity = self.get_object()
        expected = self._expected_version()
        payload = ActivityUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        fields = dict(payload.validated_data)
        fields.pop("expected_version", None)
        allow_overlap = fields.pop("allow_overlap", False)
        activity = services_activities.update_activity(
            activity=activity,
            expected_version=expected,
            allow_overlap=allow_overlap,
            history_source=CRMHistorySource.API,
            **self._service_kwargs(),
            **fields,
        )
        return self._render(activity)

    # --- action-ҳо -----------------------------------------------------------
    @extend_schema(
        tags=["crm-activities"], request=CompleteActivitySerializer, responses=ActivitySerializer
    )
    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        """Хотимаи фаъолият — ``outcome`` ҲАТМист."""
        activity = self.get_object()
        expected = self._expected_version()
        payload = CompleteActivitySerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        activity, _history = services_activities.complete_activity(
            activity=activity,
            expected_version=expected,
            outcome=data["outcome"],
            next_action=data.get("next_action", ""),
            next_action_at=data.get("next_action_at"),
            reason=data.get("reason", ""),
            source=CRMHistorySource.API,
            **self._service_kwargs(),
        )
        return self._render(activity)

    @extend_schema(
        tags=["crm-activities"], request=CancelActivitySerializer, responses=ActivitySerializer
    )
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        """Бекоркунии фаъолият — ``reason`` ҲАТМист."""
        activity = self.get_object()
        expected = self._expected_version()
        payload = CancelActivitySerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        activity, _history = services_activities.cancel_activity(
            activity=activity,
            expected_version=expected,
            reason=payload.validated_data["reason"],
            source=CRMHistorySource.API,
            **self._service_kwargs(),
        )
        return self._render(activity)

    @extend_schema(
        tags=["crm-activities"], request=RescheduleActivitySerializer, responses=ActivitySerializer
    )
    @action(detail=True, methods=["post"])
    def reschedule(self, request, pk=None):
        """Азнавтаъинкунии вақт; ``missed`` дар ҳамин амал ба ``planned`` бармегардад."""
        activity = self.get_object()
        expected = self._expected_version()
        payload = RescheduleActivitySerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        activity, _history = services_activities.reschedule_activity(
            activity=activity,
            expected_version=expected,
            scheduled_start=data["scheduled_start"],
            scheduled_end=data["scheduled_end"],
            reason=data.get("reason", ""),
            allow_overlap=data.get("allow_overlap", False),
            source=CRMHistorySource.API,
            **self._service_kwargs(),
        )
        return self._render(activity)

    @extend_schema(
        tags=["crm-activities"], request=ReopenActivitySerializer, responses=ActivitySerializer
    )
    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        """Аз нав кушодани фаъолияти хотимаёфта — иҷозати алоҳида ва сабаби ҳатмӣ."""
        activity = self.get_object()
        expected = self._expected_version()
        payload = ReopenActivitySerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        activity, _history = services_activities.reopen_activity(
            activity=activity,
            expected_version=expected,
            reason=payload.validated_data["reason"],
            has_permission=self._has_permission,
            source=CRMHistorySource.API,
            **self._service_kwargs(),
        )
        return self._render(activity)

    @extend_schema(tags=["crm-activities"], responses=ActivityAllowedActionsSerializer)
    @action(detail=True, methods=["get"], url_path="allowed-actions")
    def allowed_actions(self, request, pk=None):
        """Амалҳои имконпазир — frontend бояд МАҲЗ ҳаминро истифода барад."""
        activity = self.get_object()
        return Response(
            services_activities.allowed_actions(activity, has_permission=self._has_permission)
        )

    @extend_schema(tags=["crm-activities"], responses=ActivityHistorySerializer(many=True))
    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        """Таърихи append-only-и гузаришҳои фаъолият."""
        activity = self.get_object()
        queryset = activity.history.for_company(request.company).order_by("-created_at")
        page = self.paginate_queryset(queryset)
        serializer = ActivityHistorySerializer(page, many=True)
        return self.get_paginated_response(serializer.data)


class CRMNoteViewSet(
    _CRMActorMixin,
    AuditContextMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Ёддошт: рӯйхат, сохтан, ревизия ва бойгонӣ.

    ``PATCH`` низ вуҷуд НАДОРАД (на танҳо ``DELETE``): ёддошт append-only аст ва
    таҳрир ҳамеша сатри нав месозад — ``POST {id}/revise/``.
    """

    audit_entity = services_notes.NOTE_ENTITY
    queryset = CRMNote.objects.select_related("contact", "created_by").all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CRM
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope_map = NOTE_THROTTLE_SCOPES
    required_permissions = {
        "list": services_notes.VIEW_PERMISSION,
        "retrieve": services_notes.VIEW_PERMISSION,
        "allowed_actions": services_notes.VIEW_PERMISSION,
        "create": services_notes.CREATE_PERMISSION,
        "revise": services_notes.REVISE_PERMISSION,
        "archive": services_notes.ARCHIVE_PERMISSION,
    }
    http_method_names = ["get", "post", "head", "options"]
    filterset_class = NoteFilter
    ordering_fields = ["created_at", "is_current"]
    ordering = ["-created_at"]

    def get_queryset(self):
        """Tenant + қоидаи ёддошти ШАХСӢ дар ЯК ҷой (ҳамон қоидаи фаъолият)."""
        return services_notes.visible_notes(
            super().get_queryset(),
            user=self.request.user,
            has_permission=self._has_permission,
        )

    def get_serializer_class(self):
        if self.action == "list":
            return NoteListSerializer
        if self.action == "create":
            return NoteCreateSerializer
        return NoteSerializer

    def _render(self, note: CRMNote, *, status_code: int = 200) -> Response:
        return Response(
            NoteSerializer(note, context=self.get_serializer_context()).data, status=status_code
        )

    @extend_schema(tags=["crm-notes"], request=NoteCreateSerializer, responses=NoteSerializer)
    def create(self, request, *args, **kwargs):
        """Ёддошти нав — сатри аввали занҷир."""
        payload = NoteCreateSerializer(data=request.data, context=self.get_serializer_context())
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        note = services_notes.create_note(
            company=request.company,
            body=data["body"],
            contact=data.get("contact"),
            lead=data.get("lead"),
            opportunity=data.get("opportunity"),
            reservation_id=data.get("reservation_id"),
            is_private=data.get("is_private", False),
            **self._service_kwargs(),
        )
        return self._render(note, status_code=201)

    @extend_schema(tags=["crm-notes"], request=ReviseNoteSerializer, responses=NoteSerializer)
    @action(detail=True, methods=["post"])
    def revise(self, request, pk=None):
        """Ревизияи нав — сатри кӯҳна ``is_current=False`` мешавад.

        Ҷавоб сатри НАВ аст (бо ``id``-и нав ва ``supersedes``-и пур): клиент
        бояд фавран ба ревизияи ҷорӣ гузарад, вагарна дархости навбатии ӯ
        ``note_not_current`` мегирифт.
        """
        note = self.get_object()
        expected = self._expected_version()
        payload = ReviseNoteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        revision, _previous = services_notes.revise_note(
            note=note,
            expected_version=expected,
            body=data["body"],
            is_private=data.get("is_private"),
            reason=data.get("reason", ""),
            **self._service_kwargs(),
        )
        return self._render(revision, status_code=201)

    @extend_schema(tags=["crm-notes"], request=ArchiveNoteSerializer, responses=NoteSerializer)
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        """Бойгонии SOFT — сатр дар база мемонад, вале аз рӯйхат мебарояд."""
        note = self.get_object()
        expected = self._expected_version()
        payload = ArchiveNoteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        note = services_notes.archive_note(
            note=note,
            expected_version=expected,
            reason=payload.validated_data.get("reason", ""),
            **self._service_kwargs(),
        )
        return self._render(note)

    @extend_schema(tags=["crm-notes"], responses=NoteAllowedActionsSerializer)
    @action(detail=True, methods=["get"], url_path="allowed-actions")
    def allowed_actions(self, request, pk=None):
        """Амалҳои имконпазир барои ин ёддошт."""
        note = self.get_object()
        return Response(services_notes.allowed_actions(note, has_permission=self._has_permission))
