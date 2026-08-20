"""API-и вазифаҳои сохтмон (Phase 5.3).

Чор қоидаи ҳатмии ин файл:

1. **Ҳар action калиди худро дар ``required_permissions`` дорад.** Калиди набуда
   маънои «БЕ санҷиш»-ро дорад (ниг. ``HasPermission._required_code``) — яъне
   як action-и фаромӯшшуда фавран сӯрохи амниятӣ мешавад, на хато. Барои ҳамин
   ҳатто ``history`` ва ``allowed_actions`` дар харита ҳастанд.
2. **Ҳеҷ мантиқи домен дар view нест.** View танҳо payload месанҷад,
   ``expected_version``-ро мегирад ва ба ``services_task`` медиҳад; матритса,
   қулф, таърих ва аудит дар қабати service мемонанд.
3. **``DELETE`` вуҷуд надорад.** Вазифа бо ``archive`` пӯшида мешавад — ҳазфи
   кори сабтшуда таърихи сохтмонро нобуд мекард ва ҳеҷ роҳи барқарорӣ намемонд.
4. **Иҷозат вобаста ба МЕТОД ҳисоб мешавад.** Як action метавонад ҳам хониш ва
   ҳам навишт бошад (``checklist``, ``comments``, ``attachments``); харитаи
   якхела барои ҳарду маънои онро дошт, ки хониш ҳамон иҷозати навиштро талаб
   мекунад ё баръакс.
5. **Ҳар навишт бо ``@_idempotent_write`` пӯшида мешавад.** Аудити Phase 18
   нишон дод, ки декоратор танҳо дар 4 action аз 10 буд ва маҳз онҳое, ки
   навбати офлайни телефон истифода мебарад (``comments``, ``partial_update``),
   бе он монда буданд. Ягона истиснои ошкор ``followers``/``unfollow`` аст:
   онҳо дар қабати ``services_task`` дедупликатсия доранд (сатри дуюм умуман
   сохта намешавад), пас сабти идемпотентӣ он ҷо кори бекора мебуд.
"""

from __future__ import annotations

import functools
from typing import TYPE_CHECKING

from django.db.models import Prefetch
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.mixins import (
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
)
from apps.common.permissions_drf import HasPermission
from apps.common.protocols import GenericViewProtocol
from apps.common.versioning import parse_expected_version
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_task
from .api_json import jsonable
from .filters_field import ConstructionTaskFieldFilter
from .models_task import (
    ConstructionTask,
    ConstructionTaskAttachment,
    ConstructionTaskChecklistItem,
)
from .serializers_task import (
    ChecklistItemCompleteSerializer,
    ChecklistItemCreateSerializer,
    ConstructionTaskCreateSerializer,
    ConstructionTaskListSerializer,
    ConstructionTaskSerializer,
    ConstructionTaskUpdateSerializer,
    TaskAllowedTransitionSerializer,
    TaskArchiveSerializer,
    TaskAssigneeSerializer,
    TaskAssignSerializer,
    TaskAttachmentCompleteSerializer,
    TaskAttachmentCreateSerializer,
    TaskAttachmentSerializer,
    TaskAttachmentUploadSerializer,
    TaskChecklistItemSerializer,
    TaskCommentCreateSerializer,
    TaskCommentSerializer,
    TaskDownloadUrlSerializer,
    TaskFollowerSerializer,
    TaskFollowSerializer,
    TaskHistorySerializer,
    TaskTransitionSerializer,
)

if TYPE_CHECKING:
    # Дар runtime синфи асосӣ ``object`` мемонад (ниг. ``apps/common/protocols.py``).
    _ViewBase = GenericViewProtocol
else:
    _ViewBase = object

TAGS = ["construction-tasks"]

#: Scope-и ЯГОНАи идемпотентии оилаи вазифа (Phase 15).
#:
#: Як scope барои ҳамаи mutation-ҳо, на як барои ҳар роҳ: навбати офлайни
#: телефон ҳамон ``Idempotency-Key``-ро такрор мефиристад ва бо scope-ҳои
#: ҷудогона ҳамон калид дар ду роҳ ду навишти ЗИДДИРО мегузаронд (масалан
#: ``transition`` ва ``assign``). Ҳоло калиди такрорӣ бо роҳи дигар ``409
#: idempotency_key_conflict`` мегирад — зеро hash-и дархост ``path``-ро низ
#: дар бар мегирад.
_MUTATE_SCOPE = "construction_task_mutate"

#: Action-ҳое, ки ҳам ``GET`` ва ҳам ``POST`` доранд: иҷозати онҳо аз рӯи метод
#: ҳисоб мешавад, на аз рӯи ном.
_READ_WRITE_ACTIONS: dict[str, tuple[str, str]] = {
    "checklist": (services_task.VIEW_PERMISSION, services_task.MANAGE_PERMISSION),
    "comments": (services_task.VIEW_PERMISSION, services_task.MANAGE_PERMISSION),
    "attachments": (services_task.VIEW_PERMISSION, services_task.MANAGE_PERMISSION),
    "followers": (services_task.VIEW_PERMISSION, services_task.MANAGE_PERMISSION),
}

#: Методҳое, ки ҳеҷ чиз тағйир намедиҳанд — барои онҳо идемпотентӣ маъно надорад.
_SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})


def _idempotent_write(func):
    """``@idempotent(_MUTATE_SCOPE, required=False)``, вале ТАНҲО барои навишт.

    *** ЧАРО ГЕЙТИ МЕТОД, ВА НА ХУДИ ``@idempotent`` ***

    Се action-и ин ViewSet як роҳ бо ДУ метод доранд (``checklist``,
    ``comments``, ``attachments`` — ниг. қоидаи 4-и docstring-и модул). Худи
    ``idempotent`` метод намебинад: агар ``GET`` бо сарлавҳаи ``Idempotency-Key``
    ояд (навбати офлайн ҳамон калидро дар ҳар дархости худ мегузорад), он
    ``IdempotencyRecord`` месозад ва — бадтараш — ҷавоби РӮЙХАТро 24 соат кэш
    мекунад: хониши дуюм рӯйхати кӯҳнаро мегирад ва шарҳи навро НАМЕБИНАД.

    ``required=False`` инро НАМЕБАНДАД: он танҳо дархости БЕ калидро мегузаронад.
    """
    wrapped = idempotent(_MUTATE_SCOPE, required=False)(func)

    @functools.wraps(func)
    def dispatch(self, request, *args, **kwargs):
        if request.method in _SAFE_METHODS:
            return func(self, request, *args, **kwargs)
        return wrapped(self, request, *args, **kwargs)

    return dispatch


class _TaskActorMixin(_ViewBase):
    """Ҷузъҳои муштарак: иҷозат ва ``expected_version``."""

    def _has_permission(self, code: str) -> bool:
        """Иҷозати корбари ҷориро месанҷад — барои гейти ``verified``."""
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, code)

    def _expected_version(self) -> int:
        """``expected_version``-и ҲАТМӢ.

        Ҳатман ПЕШ аз санҷиши serializer даъват мешавад, то набудани он коди
        устувори ``expected_version_required`` диҳад, на хатои умумии майдон.
        """
        return parse_expected_version(self.request.data, required=True)


class ConstructionTaskViewSet(
    _TaskActorMixin,
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Вазифаи сохтмон: рӯйхат, сохтан, таҳрир, гузариш, таъин, рӯйхати санҷиш."""

    audit_entity = services_task.ENTITY
    # ``select_related`` ҳатмист: serializer-и рӯйхат номи лоиҳа, коди гиреҳ ва
    # нишонаи ҷойгиршавиро мехонад — бе он ҳар сатр се дархости иловагӣ медод.
    #: Вазифаи сохтмон = НАҚШАИ КОРҲО-и лоиҳа; ``project`` майдони ҳатмист.
    project_scope_field = "project_id"
    queryset = ConstructionTask.objects.select_related(
        "project", "wbs_node", "location", "responsible_user"
    ).all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permissions = {
        "list": services_task.VIEW_PERMISSION,
        "retrieve": services_task.VIEW_PERMISSION,
        "history": services_task.VIEW_PERMISSION,
        "allowed_actions": services_task.VIEW_PERMISSION,
        "create": services_task.MANAGE_PERMISSION,
        "partial_update": services_task.MANAGE_PERMISSION,
        "transition": services_task.MANAGE_PERMISSION,
        "assign": services_task.ASSIGN_PERMISSION,
        "complete_checklist_item": services_task.MANAGE_PERMISSION,
        "complete_attachment": services_task.MANAGE_PERMISSION,
        "download_attachment": services_task.VIEW_PERMISSION,
        "assignees": services_task.VIEW_PERMISSION,
        "unfollow": services_task.MANAGE_PERMISSION,
        "archive": services_task.ARCHIVE_PERMISSION,
        "restore": services_task.ARCHIVE_PERMISSION,
        # ``checklist``/``comments``/``attachments``/``followers`` вобаста ба
        # метод ҳисоб мешаванд — ниг. ``get_required_permission``.
    }
    http_method_names = ["get", "post", "patch", "head", "options"]
    # Филтрҳо аз ``filters_field`` меоянд: ба ғайр аз майдонҳои кӯҳна он
    # «аз они ман», бригада, тирезаи сана ва ``overdue``-ро низ медиҳад.
    filterset_class = ConstructionTaskFieldFilter
    search_fields = ["title", "description"]
    ordering_fields = [
        "created_at",
        "planned_end_date",
        "planned_start_date",
        "status",
        "progress_percent",
    ]
    ordering = ["-created_at"]

    def get_required_permission(self, request) -> str | None:
        """Иҷозат аз рӯи action ВА метод — ниг. қоидаи 4-и docstring-и модул."""
        pair = _READ_WRITE_ACTIONS.get(str(self.action))
        if pair is not None:
            read_code, write_code = pair
            return read_code if request.method in ("GET", "HEAD", "OPTIONS") else write_code
        return self.required_permissions.get(str(self.action))

    def get_queryset(self):
        """Tenant + қоидаи бойгонӣ дар ЯК ҷой.

        Вазифаи бойгонишуда аз рӯйхат бароварда мешавад, вале аз ``retrieve``
        НЕ: пайванди мустақим ба сабти бойгонишуда бояд кор кунад, вагарна
        истиноди ҳисобот пас аз бойгонӣ 404 медод.
        """
        queryset = super().get_queryset()
        if self.action == "retrieve":
            queryset = queryset.prefetch_related(
                Prefetch(
                    "checklist_items",
                    queryset=ConstructionTaskChecklistItem.objects.select_related("completed_by"),
                ),
                "task_assignees__user",
                "predecessors",
            )
        include_archived = str(self.request.query_params.get("include_archived", "")).lower() in (
            "1",
            "true",
            "yes",
        )
        if self.action == "list" and not include_archived:
            queryset = queryset.filter(archived_at__isnull=True)
        return queryset

    def get_serializer_class(self):
        if self.action == "list":
            return ConstructionTaskListSerializer
        if self.action == "create":
            return ConstructionTaskCreateSerializer
        if self.action == "partial_update":
            return ConstructionTaskUpdateSerializer
        return ConstructionTaskSerializer

    def _render(self, task: ConstructionTask, *, status_code: int = 200) -> Response:
        """Ҷавоби вазифа — ҲАМЕША аз ``jsonable`` мегузарад (ниг. ``api_json``).

        ``@idempotent`` ҳамин ``response.data``-ро ба ``JSONField`` менависад ва
        ``UUID``-и хоми FK он ҷо ``TypeError`` (500) медод.
        """
        return Response(
            jsonable(ConstructionTaskSerializer(task, context=self.get_serializer_context()).data),
            status=status_code,
        )

    # --- сохтан ва навсозӣ ---------------------------------------------------
    @extend_schema(
        tags=TAGS,
        request=ConstructionTaskCreateSerializer,
        responses=ConstructionTaskSerializer,
    )
    @_idempotent_write
    def create(self, request, *args, **kwargs):
        """Вазифаи нав — ҳамеша дар ҳолати ``draft``.

        ``create`` дар ин ViewSet ошкоро навишта шудааст (``CreateModelMixin``
        нест), бинобар ин декоратор ҳамин ҷо мешинад — ҳамон тавре ки
        ``views_defect.create`` кор мекунад.
        """
        payload = ConstructionTaskCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        task = services_task.create_task(
            company=request.company,
            actor=request.user,
            project=data["project"],
            title=data["title"],
            wbs_node=data.get("wbs_node"),
            location=data.get("location"),
            description=data.get("description", ""),
            priority=data.get("priority", ConstructionTask.Priority.NORMAL),
            planned_start_date=data.get("planned_start_date"),
            planned_end_date=data.get("planned_end_date"),
            estimated_hours=data.get("estimated_hours"),
            responsible_user=data.get("responsible_user"),
            predecessors=data.get("predecessors"),
            request=request,
        )
        return self._render(task, status_code=201)

    @extend_schema(
        tags=TAGS,
        request=ConstructionTaskUpdateSerializer,
        responses=ConstructionTaskSerializer,
    )
    @_idempotent_write
    def partial_update(self, request, *args, **kwargs):
        """``PATCH``-и майдонҳои маълумотӣ — ``status`` дар payload НЕСТ.

        Бе декоратор такрори ДАҚИҚАН ҳамон ``PATCH`` (навбати офлайн пас аз
        ҷавоби гумшуда) 409 ``stale_version`` мегирифт: навишти якум
        ``row_version``-ро сарф карда буд ва корбар хатои БАРДУРӮҒи «касе
        онро иваз кард» медид.
        """
        task = self.get_object()
        expected = self._expected_version()
        payload = ConstructionTaskUpdateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        data = dict(payload.validated_data)
        data.pop("expected_version", None)
        predecessors = data.pop("predecessors", None)
        # Худи МАВҶУДИЯТИ калид дар payload аҳамият дорад: ``None`` метавонад
        # «тоза кун» бошад, бинобар ин парчами ҷудогона фиристода мешавад.
        set_wbs_node = "wbs_node" in data
        set_location = "location" in data
        wbs_node = data.pop("wbs_node", None)
        location = data.pop("location", None)
        task = services_task.update_task(
            task=task,
            expected_version=expected,
            actor=request.user,
            fields=data,
            wbs_node=wbs_node,
            location=location,
            predecessors=predecessors,
            set_wbs_node=set_wbs_node,
            set_location=set_location,
            request=request,
        )
        return self._render(task)

    # --- гузариши ҳолат ------------------------------------------------------
    @extend_schema(
        tags=TAGS, request=TaskTransitionSerializer, responses=ConstructionTaskSerializer
    )
    @action(detail=True, methods=["post"])
    @_idempotent_write
    def transition(self, request, pk=None):
        """Гузариши ҳолат — матритса, сабаб ва иҷозат дар қабати service."""
        task = self.get_object()
        expected = self._expected_version()
        payload = TaskTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        task, _history = services_task.transition_task(
            task=task,
            to_status=data["to_status"],
            expected_version=expected,
            actor=request.user,
            reason=data.get("reason", ""),
            progress_percent=data.get("progress_percent"),
            has_permission=self._has_permission,
            request=request,
        )
        return self._render(task)

    @extend_schema(tags=TAGS, request=TaskAssignSerializer, responses=ConstructionTaskSerializer)
    @action(detail=True, methods=["post"])
    @_idempotent_write
    def assign(self, request, pk=None):
        """Таъини масъул ва бригада — ҳарду рӯйхат ошкоро ИВАЗ мешаванд."""
        task = self.get_object()
        expected = self._expected_version()
        payload = TaskAssignSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        task = services_task.assign_task(
            task=task,
            expected_version=expected,
            actor=request.user,
            responsible_user=data.get("responsible_user"),
            set_responsible="responsible_user" in data,
            assignees=data.get("assignees"),
            note=data.get("note", ""),
            request=request,
        )
        return self._render(task)

    # --- рӯйхати санҷиш ------------------------------------------------------
    @extend_schema(tags=TAGS, responses=TaskChecklistItemSerializer(many=True))
    @action(detail=True, methods=["get", "post"])
    @_idempotent_write
    def checklist(self, request, pk=None):
        """``GET`` — рӯйхат; ``POST`` — банди нав (version-и ВАЗИФА ҳатмист)."""
        task = self.get_object()
        if request.method == "GET":
            items = task.checklist_items.select_related("completed_by").all()
            return Response(TaskChecklistItemSerializer(items, many=True).data)
        expected = self._expected_version()
        payload = ChecklistItemCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        item = services_task.add_checklist_item(
            task=task,
            expected_version=expected,
            actor=request.user,
            text=data["text"],
            is_required=data.get("is_required", False),
            position=data.get("position"),
            request=request,
        )
        return Response(TaskChecklistItemSerializer(item).data, status=201)

    @extend_schema(
        tags=TAGS,
        request=ChecklistItemCompleteSerializer,
        responses=TaskChecklistItemSerializer,
        parameters=[OpenApiParameter("item_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
    )
    @action(
        detail=True,
        methods=["post"],
        url_path=r"checklist/(?P<item_id>[^/.]+)/complete",
    )
    @_idempotent_write
    def complete_checklist_item(self, request, pk=None, item_id=None):
        """Пур кардани банди рӯйхат — далели иҷро ихтиёрӣ, вале ҳатман private."""
        task = self.get_object()
        expected = self._expected_version()
        payload = ChecklistItemCompleteSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        item = services_task.complete_checklist_item(
            task=task,
            item_id=item_id,
            expected_version=expected,
            actor=request.user,
            evidence=data.get("evidence"),
            note=data.get("note", ""),
            request=request,
        )
        return Response(jsonable(TaskChecklistItemSerializer(item).data))

    # --- шарҳҳо --------------------------------------------------------------
    @extend_schema(tags=TAGS, responses=TaskCommentSerializer(many=True))
    @action(detail=True, methods=["get", "post"])
    @_idempotent_write
    def comments(self, request, pk=None):
        """``GET`` — шарҳҳо; ``POST`` — шарҳи нав (матн тоза мешавад).

        *** ЧАРО МАҲЗ ИН ҶО ДЕКОРАТОР МУҲИМТАРИН АСТ ***

        Шарҳ ``expected_version`` НАДОРАД (ду шарҳи ҳамзамон ихтилоф надоранд),
        яъне қулфи optimistic ин ҷо умуман кор намекунад. Бе ``@idempotent``
        ин ягона mutation-и оила буд, ки НА қулф ва НА идемпотентӣ дошт: ҳар
        такрори навбати офлайн сатри НАВ месохт ва прораб як эзоҳро панҷ бор
        дар лента медид.
        """
        task = self.get_object()
        if request.method == "GET":
            rows = task.comments.select_related("author").all()
            page = self.paginate_queryset(rows)
            if page is not None:
                return self.get_paginated_response(TaskCommentSerializer(page, many=True).data)
            return Response(TaskCommentSerializer(rows, many=True).data)
        payload = TaskCommentCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        comment = services_task.add_comment(
            task=task,
            actor=request.user,
            body=payload.validated_data["body"],
            request=request,
        )
        return Response(TaskCommentSerializer(comment).data, status=201)

    # --- замимаҳо ------------------------------------------------------------
    @extend_schema(tags=TAGS, responses=TaskAttachmentUploadSerializer)
    @action(detail=True, methods=["get", "post"])
    @_idempotent_write
    def attachments(self, request, pk=None):
        """``GET`` — рӯйхат; ``POST`` — оғози боркунӣ (presigned PUT)."""
        task = self.get_object()
        if request.method == "GET":
            rows = task.attachments.select_related("file", "uploaded_by").all()
            return Response(TaskAttachmentSerializer(rows, many=True).data)
        payload = TaskAttachmentCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        attachment, presign = services_task.request_attachment_upload(
            task=task,
            actor=request.user,
            kind=data["kind"],
            filename=data["filename"],
            content_type=data["content_type"],
            size=data["size"],
            caption=data.get("caption", ""),
            request=request,
        )
        return Response(
            {"attachment": TaskAttachmentSerializer(attachment).data, "upload": presign},
            status=201,
        )

    def _attachment(self, task: ConstructionTask, attachment_id) -> ConstructionTaskAttachment:
        """Замимаи ҲАМИН вазифа — вагарна 404 (на 403, то мавҷудият напарад)."""
        attachment = (
            ConstructionTaskAttachment.objects.for_company(self.request.company)
            .select_related("file", "task")
            .filter(pk=attachment_id, task=task)
            .first()
        )
        if attachment is None:
            raise err.NotFound()
        return attachment

    @extend_schema(
        tags=TAGS,
        request=TaskAttachmentCompleteSerializer,
        responses=TaskAttachmentSerializer,
        parameters=[OpenApiParameter("attachment_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
    )
    @action(
        detail=True,
        methods=["post"],
        url_path=r"attachments/(?P<attachment_id>[^/.]+)/complete",
    )
    @_idempotent_write
    def complete_attachment(self, request, pk=None, attachment_id=None):
        """Анҷоми боркунӣ — файл ``ready`` мешавад (идемпотент)."""
        task = self.get_object()
        attachment = self._attachment(task, attachment_id)
        payload = TaskAttachmentCompleteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        attachment = services_task.complete_attachment_upload(
            attachment=attachment,
            actor=request.user,
            checksum=payload.validated_data.get("checksum", ""),
            request=request,
        )
        attachment.refresh_from_db()
        return Response(jsonable(TaskAttachmentSerializer(attachment).data))

    @extend_schema(
        tags=TAGS,
        responses=TaskDownloadUrlSerializer,
        parameters=[OpenApiParameter("attachment_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
    )
    @action(
        detail=True,
        methods=["get"],
        url_path=r"attachments/(?P<attachment_id>[^/.]+)/download",
    )
    def download_attachment(self, request, pk=None, attachment_id=None):
        """URL-и имзошудаи КӮТОҲУМР — ҳамаи файлҳои Phase 5 private мебошанд."""
        task = self.get_object()
        attachment = self._attachment(task, attachment_id)
        url, ttl = services_task.attachment_download_url(
            attachment=attachment, actor=request.user, request=request
        )
        return Response({"url": url, "expires_in": ttl})

    # --- нозирон -------------------------------------------------------------
    @extend_schema(tags=TAGS, responses=TaskFollowerSerializer(many=True))
    @action(detail=True, methods=["get", "post"])
    def followers(self, request, pk=None):
        """``GET`` — нозирон; ``POST`` — илова кардани нозир (идемпотент)."""
        task = self.get_object()
        if request.method == "GET":
            rows = task.followers.select_related("user").all()
            return Response(TaskFollowerSerializer(rows, many=True).data)
        payload = TaskFollowSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        follower = services_task.follow_task(
            task=task, actor=request.user, user=payload.validated_data["user"], request=request
        )
        return Response(TaskFollowerSerializer(follower).data, status=201)

    @extend_schema(tags=TAGS, request=TaskFollowSerializer, responses=None)
    @action(detail=True, methods=["post"])
    def unfollow(self, request, pk=None):
        """Хориҷ кардани нозир (идемпотент — набудани сатр хато нест)."""
        task = self.get_object()
        payload = TaskFollowSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        services_task.unfollow_task(
            task=task, actor=request.user, user=payload.validated_data["user"], request=request
        )
        return Response(status=204)

    # --- бойгонӣ, таърих -----------------------------------------------------
    @extend_schema(tags=TAGS, request=TaskArchiveSerializer, responses=ConstructionTaskSerializer)
    @action(detail=True, methods=["post"])
    @_idempotent_write
    def archive(self, request, pk=None):
        """Вазифаро ба бойгонӣ мебарад — ҳазфи ҷисмонӣ вуҷуд надорад."""
        task = self.get_object()
        expected = self._expected_version()
        payload = TaskArchiveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        task = services_task.archive_task(
            task=task,
            expected_version=expected,
            actor=request.user,
            reason=payload.validated_data.get("reason", ""),
            request=request,
        )
        return self._render(task)

    @extend_schema(tags=TAGS, request=TaskArchiveSerializer, responses=ConstructionTaskSerializer)
    @action(detail=True, methods=["post"])
    @_idempotent_write
    def restore(self, request, pk=None):
        """Вазифаи бойгонишударо бармегардонад."""
        task = self.get_object()
        expected = self._expected_version()
        payload = TaskArchiveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        task = services_task.restore_task(
            task=task,
            expected_version=expected,
            actor=request.user,
            reason=payload.validated_data.get("reason", ""),
            request=request,
        )
        return self._render(task)

    @extend_schema(tags=TAGS, responses=TaskHistorySerializer(many=True))
    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        """Таърихи append-only-и гузаришҳои ҳамин вазифа."""
        task = self.get_object()
        rows = services_task.task_history(task).select_related("changed_by")
        page = self.paginate_queryset(rows)
        if page is not None:
            return self.get_paginated_response(TaskHistorySerializer(page, many=True).data)
        return Response(TaskHistorySerializer(rows, many=True).data)

    @extend_schema(tags=TAGS, responses=TaskAllowedTransitionSerializer(many=True))
    @action(detail=True, methods=["get"], url_path="allowed-actions")
    def allowed_actions(self, request, pk=None):
        """Гузаришҳои имконпазир бо талаботи сабаб/иҷозати ҳар яке.

        Манбаъ ҲАМОН матритсаи service аст, бинобар ин UI ва сервер ҳеҷ гоҳ
        ду ҷавоби гуногун дода наметавонанд.
        """
        task = self.get_object()
        return Response(services_task.allowed_transitions_detail(task.status))

    @extend_schema(tags=TAGS, responses=TaskAssigneeSerializer(many=True))
    @action(detail=True, methods=["get"], url_path="assignees")
    def assignees(self, request, pk=None):
        """Бригадаи ҷории вазифа."""
        task = self.get_object()
        rows = task.task_assignees.select_related("user").all()
        return Response(TaskAssigneeSerializer(rows, many=True).data)
