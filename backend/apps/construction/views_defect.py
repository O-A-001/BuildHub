"""API-и нуқсҳо (Phase 5.7).

Чор қоидаи ҳатмии ин файл:

1. **Ҳар action калиди худро дар ``required_permissions`` дорад.** Калиди набуда
   маънои «БЕ санҷиш»-ро дорад (ниг. ``HasPermission._required_code``) — яъне
   як action-и фаромӯшшуда фавран сӯрохи амниятӣ мешавад, на хато. Барои ҳамин
   ҳатто ``history`` ва ``allowed_actions`` дар харита ҳастанд.
2. **Ҳеҷ мантиқи домен дар view нест.** View танҳо payload месанҷад,
   ``expected_version``-ро мегирад ва ба service медиҳад; матритса, қулф,
   сиёсати далел, таърих, аудит ва огоҳинома дар ``services_defect`` мемонанд.
3. **``DELETE`` ва ``PUT`` вуҷуд надоранд.** Нуқс ҳеҷ гоҳ нест намешавад: ба он
   акти таҳвил, санади қабул ва далели аксӣ истинод мекунанд. Ба ҷои он
   ``archive`` ҳаст ва он ТАНҲО пас аз баста шудани нуқс кор мекунад.
4. **``by-code`` auth талаб мекунад ва аз ҳамон queryset мегузарад.** Рамзи
   кӯтоҳ калид нест — вай танҳо индекси хондашавандаи ҳамон рӯйхат аст.
   Бинобар ин ``by_code`` ``self.get_queryset()``-ро ба service медиҳад, на
   ``request.company``: вагарна вай ягона роҳе мешуд, ки қабати ДУЮМ
   (``ProjectScopedViewSetMixin``) аз он нагузарад — ва маҳз ҳамин дар аудит
   ҳамчун роҳи паҳлӯии доира чен шуд. Рамзи ширкати ДИГАР ва рамзи лоиҳаи
   БЕРУН АЗ ДОИРА ҳарду ``404`` мегиранд, на ``403``.
"""

from __future__ import annotations

from typing import Any

from django.utils import timezone
from django_filters import rest_framework as filters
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
from apps.common.versioning import parse_expected_version
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_defect as services
from .api_json import jsonable
from .models import ConstructionStatusHistory
from .models_defect import ConstructionDefect, DefectEvidence
from .serializers_defect import (
    DefectAllowedActionSerializer,
    DefectArchiveSerializer,
    DefectAssignmentSerializer,
    DefectAssignSerializer,
    DefectCommentCreateSerializer,
    DefectCommentSerializer,
    DefectCreateSerializer,
    DefectDownloadResponseSerializer,
    DefectEvidenceCompleteSerializer,
    DefectEvidenceSerializer,
    DefectEvidenceUploadResponseSerializer,
    DefectEvidenceUploadSerializer,
    DefectHistorySerializer,
    DefectListSerializer,
    DefectReopenSerializer,
    DefectResolveSerializer,
    DefectSerializer,
    DefectStatusChangeSerializer,
    DefectUpdateSerializer,
    DefectVerificationSerializer,
    DefectVerifySerializer,
)

#: Scope-и ЯГОНАи идемпотентии оилаи нуқс (Phase 15) — ниг.
#: ``views_task._MUTATE_SCOPE``.
_MUTATE_SCOPE = "construction_defect_mutate"


class DefectFilter(filters.FilterSet):
    """Филтри нуқс — саволҳои амалии сайт, на «ҳар майдон филтр шавад».

    Дар ин ҷо танҳо он чизе ҳаст, ки ``filterset_fields``-и оддӣ ифода карда
    наметавонад: чанд шиддат якҷоя, мӯҳлат ва «кушода».
    """

    #: Чанд шиддат якҷоя: `?severity_in=high,critical` — рӯйхати кории прораб
    #: маҳз ҳамин шакл дорад ва бе он клиент маҷбур буд ду дархост фиристад.
    severity_in = filters.BaseInFilter(field_name="severity")
    status_in = filters.BaseInFilter(field_name="status")
    # Манбаъҳо бо ``field_name``-и сутуни воқеӣ эълон мешаванд, на аз рӯи
    # ``Meta.fields``: истиноди lazy ба ``Inspection``/``ConstructionTask``
    # ҳангоми сохта шудани синфи FilterSet ҳанӯз ҳалнашуда буда метавонад ва
    # ``django-filter`` дар ҳамон лаҳза модели алоқамандро ҷустуҷӯ мекунад.
    source_inspection = filters.UUIDFilter(field_name="source_inspection_id")
    source_task = filters.UUIDFilter(field_name="source_task_id")
    due_before = filters.DateFilter(field_name="due_date", lookup_expr="lte")
    due_after = filters.DateFilter(field_name="due_date", lookup_expr="gte")
    detected_after = filters.IsoDateTimeFilter(field_name="detected_at", lookup_expr="gte")
    detected_before = filters.IsoDateTimeFilter(field_name="detected_at", lookup_expr="lte")
    overdue = filters.BooleanFilter(method="filter_overdue")
    is_open = filters.BooleanFilter(method="filter_is_open")

    class Meta:
        model = ConstructionDefect
        fields = [
            "project",
            "location",
            "status",
            "severity",
            "priority",
            "category",
            "assigned_to",
            "responsible_party_kind",
        ]

    def filter_overdue(self, queryset, name, value):
        """«Мӯҳлат гузашт» — ҲИСОБ мешавад, на аз майдон гирифта мешавад.

        Шарт: мӯҳлат ҳаст, аз имрӯз кӯҳна аст ВА нуқс ҳанӯз баста нашудааст.
        Нуқси басташуда ҳеҷ гоҳ «мӯҳлаташ гузашта» нест — вагарна ҷадвали
        кории прораб бо кори аллакай қабулшуда пур мешуд.
        """
        if value is None:
            return queryset
        condition = {
            "due_date__isnull": False,
            "due_date__lt": timezone.localdate(),
            "status__in": sorted(services.OPEN_STATUSES),
        }
        return queryset.filter(**condition) if value else queryset.exclude(**condition)

    def filter_is_open(self, queryset, name, value):
        if value is None:
            return queryset
        statuses = sorted(services.OPEN_STATUSES)
        return (
            queryset.filter(status__in=statuses) if value else queryset.exclude(status__in=statuses)
        )


class ConstructionDefectViewSet(
    AuditContextMixin,
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Нуқсҳои сохтмон: рӯйхат, сохтан, таҳрир ва ҳамаи гузаришҳои ҳолат."""

    audit_entity = services.ENTITY
    # ``select_related`` барои serializer-и рӯйхат ҲАТМист: он ``location.label``,
    # ``project.name`` ва номи масъулро мехонад — бе он ҳар сатри саҳифа се
    # дархости иловагӣ медод.
    #: Нуқс дар объекти ЛОИҲА ошкор мешавад — доира бевосита ``project``.
    project_scope_field = "project_id"
    queryset = ConstructionDefect.objects.select_related("project", "location", "assigned_to").all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CONSTRUCTION
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "by_code": services.VIEW_PERMISSION,
        "history": services.VIEW_PERMISSION,
        "allowed_actions": services.VIEW_PERMISSION,
        "assignments": services.VIEW_PERMISSION,
        "verifications": services.VIEW_PERMISSION,
        "create": services.MANAGE_PERMISSION,
        "partial_update": services.MANAGE_PERMISSION,
        "change_status": services.MANAGE_PERMISSION,
        "resolve": services.MANAGE_PERMISSION,
        "reopen": services.MANAGE_PERMISSION,
        "comments": services.MANAGE_PERMISSION,
        "evidence": services.MANAGE_PERMISSION,
        "evidence_complete": services.MANAGE_PERMISSION,
        "evidence_download": services.VIEW_PERMISSION,
        "assign": services.ASSIGN_PERMISSION,
        "verify": services.APPROVE_PERMISSION,
        "archive": services.ARCHIVE_PERMISSION,
    }
    # ``delete`` ва ``put`` умуман нестанд — ниг. docstring-и модул.
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_class = DefectFilter
    search_fields = ["short_code", "title", "description", "responsible_party"]
    ordering_fields = ["detected_at", "due_date", "severity", "status", "created_at"]
    ordering = ["-detected_at"]

    def get_required_permission(self, request):
        """``comments``/``evidence`` дар GET танҳо ``view`` талаб мекунанд.

        Ҳамон як action ҳам мехонад ва ҳам менависад; бе ин ҷудокунӣ хондани
        шарҳҳо иҷозати ``manage``-ро талаб мекард ва пудратчии танҳо-бинанда
        timeline-и нуқси худро намедид.
        """
        if self.action in ("comments", "evidence") and request.method == "GET":
            return services.VIEW_PERMISSION
        return self.required_permissions.get(self.action)

    def get_queryset(self):
        qs = super().get_queryset()
        include_archived = str(self.request.query_params.get("include_archived", "")).lower() in (
            "1",
            "true",
            "yes",
        )
        if not include_archived and self.action == "list":
            qs = qs.filter(archived_at__isnull=True)
        return qs

    def get_serializer_class(self):
        if self.action == "list":
            return DefectListSerializer
        if self.action == "create":
            return DefectCreateSerializer
        if self.action == "partial_update":
            return DefectUpdateSerializer
        return DefectSerializer

    # --- ёридиҳандаҳо --------------------------------------------------------
    def _has_permission(self, code: str) -> bool:
        """Иҷозати корбари ҷориро месанҷад (барои service ва allowed-actions)."""
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, code)

    def _expected_version(self) -> int:
        """``expected_version``-и ҳатмиро аз payload мегирад.

        Ҳатман ПЕШ аз санҷиши serializer даъват мешавад, то набудани он коди
        устувори ``expected_version_required`` диҳад, на хатои умумии майдон.
        """
        return parse_expected_version(self.request.data, required=True)

    def _service_kwargs(self) -> dict[str, Any]:
        return {
            "actor": self.request.user,
            "request": self.request,
            "has_permission": self._has_permission,
        }

    def _render(self, defect: ConstructionDefect, *, status_code: int = 200) -> Response:
        """Ҷавоби нуқс — ҲАМЕША аз ``jsonable`` (ниг. ``api_json``).

        ``@idempotent`` ҳамин баданро ба ``JSONField`` менависад ва ``UUID``-и
        хоми FK (``project``, ``source_inspection``…) он ҷо 500 медод.
        """
        data = jsonable(DefectSerializer(defect, context=self.get_serializer_context()).data)
        return Response(data, status=status_code)

    def _evidence(self, defect: ConstructionDefect, evidence_id: str) -> DefectEvidence:
        """Далели ҳамин нуқс — вагарна 404 (на 403)."""
        evidence = (
            DefectEvidence.objects.for_company(self.request.company)
            .filter(defect=defect, pk=evidence_id)
            .select_related("file", "defect")
            .first()
        )
        if evidence is None:
            raise err.NotFound(details={"entity": "defect_evidence"})
        return evidence

    # --- сохтан ва навсозӣ ---------------------------------------------------
    @extend_schema(tags=["construction-defects"], request=DefectCreateSerializer)
    @idempotent(_MUTATE_SCOPE, required=False)
    def create(self, request, *args, **kwargs):
        """Нуқси нав — ҳамеша дар ҳолати ``open``."""
        payload = DefectCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = dict(payload.validated_data)
        defect = services.create_defect(
            company=request.company,
            project=data.pop("project"),
            location=data.pop("location"),
            title=data.pop("title"),
            actor=request.user,
            request=request,
            **data,
        )
        return self._render(defect, status_code=201)

    @extend_schema(tags=["construction-defects"], request=DefectUpdateSerializer)
    def partial_update(self, request, *args, **kwargs):
        """Навсозии оддӣ — ``status`` ва ``assigned_to`` дар payload НЕСТАНД."""
        defect = self.get_object()
        expected = self._expected_version()
        payload = DefectUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        fields = dict(payload.validated_data)
        fields.pop("expected_version", None)
        updated = services.update_defect(
            defect,
            expected_version=expected,
            actor=request.user,
            request=request,
            **fields,
        )
        return self._render(updated)

    # --- гузаришҳои ҳолат ----------------------------------------------------
    @extend_schema(
        tags=["construction-defects"], request=DefectAssignSerializer, responses=DefectSerializer
    )
    @action(detail=True, methods=["post"])
    @idempotent(_MUTATE_SCOPE, required=False)
    def assign(self, request, pk=None):
        """Таъини масъул. Азнавтаъинкунӣ ҳолатро тағйир намедиҳад."""
        defect = self.get_object()
        expected = self._expected_version()
        payload = DefectAssignSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        updated, _assignment = services.assign_defect(
            defect,
            assignee=data["assigned_to"],
            expected_version=expected,
            due_date=data.get("due_date"),
            note=data.get("note", ""),
            **self._service_kwargs(),
        )
        return self._render(updated)

    @extend_schema(
        tags=["construction-defects"], request=DefectResolveSerializer, responses=DefectSerializer
    )
    @action(detail=True, methods=["post"])
    @idempotent(_MUTATE_SCOPE, required=False)
    def resolve(self, request, pk=None):
        """«Ҳал шуд» — далели «баъд» ё шарҳ ҲАТМист (санҷиш дар service)."""
        defect = self.get_object()
        expected = self._expected_version()
        payload = DefectResolveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        updated, _history = services.resolve_defect(
            defect,
            expected_version=expected,
            note=payload.validated_data.get("note", ""),
            **self._service_kwargs(),
        )
        return self._render(updated)

    @extend_schema(
        tags=["construction-defects"], request=DefectVerifySerializer, responses=DefectSerializer
    )
    @action(detail=True, methods=["post"])
    @idempotent(_MUTATE_SCOPE, required=False)
    def verify(self, request, pk=None):
        """Қабул — ``construction.approve`` ва корбари ДИГАР аз ҳалкунанда."""
        defect = self.get_object()
        expected = self._expected_version()
        payload = DefectVerifySerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        updated, _verification = services.verify_defect(
            defect,
            expected_version=expected,
            passed=data.get("passed", True),
            note=data.get("note", ""),
            **self._service_kwargs(),
        )
        return self._render(updated)

    @extend_schema(
        tags=["construction-defects"], request=DefectReopenSerializer, responses=DefectSerializer
    )
    @action(detail=True, methods=["post"])
    def reopen(self, request, pk=None):
        """Бозкушоӣ — ``reason`` ҲАТМист."""
        defect = self.get_object()
        expected = self._expected_version()
        payload = DefectReopenSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        updated, _history = services.reopen_defect(
            defect,
            expected_version=expected,
            reason=payload.validated_data["reason"],
            **self._service_kwargs(),
        )
        return self._render(updated)

    @extend_schema(
        tags=["construction-defects"],
        request=DefectStatusChangeSerializer,
        responses=DefectSerializer,
    )
    @action(detail=True, methods=["post"], url_path="status")
    def change_status(self, request, pk=None):
        """Гузариши оддӣ. ``assign``/``resolve``/``verify``/``reopen`` рад мешаванд."""
        defect = self.get_object()
        expected = self._expected_version()
        payload = DefectStatusChangeSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        updated, _history = services.change_defect_status(
            defect,
            to_status=data["to_status"],
            expected_version=expected,
            reason=data.get("reason", ""),
            **self._service_kwargs(),
        )
        return self._render(updated)

    @extend_schema(
        tags=["construction-defects"], request=DefectArchiveSerializer, responses=DefectSerializer
    )
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        """Бойгонӣ — ТАНҲО пас аз баста шудани нуқс."""
        defect = self.get_object()
        expected = self._expected_version()
        payload = DefectArchiveSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        updated = services.archive_defect(
            defect,
            expected_version=expected,
            reason=payload.validated_data.get("reason", ""),
            **self._service_kwargs(),
        )
        return self._render(updated)

    # --- ҷустуҷӯ аз рӯи рамзи чопшуда ----------------------------------------
    @extend_schema(tags=["construction-defects"], responses=DefectSerializer)
    @action(detail=False, methods=["get"], url_path="by-code/(?P<short_code>[^/.]+)")
    def by_code(self, request, short_code=None):
        """Кушодани нуқс аз рӯи рамзи чопшуда — auth ва ``construction.view``.

        ``self.get_queryset()`` дода мешавад, на ``request.company``: ҳамон
        queryset ҳам ``TenantScopedViewSetMixin`` ва ҳам
        ``ProjectScopedViewSetMixin``-ро дар бар мегирад, пас рамзи чопии
        нуқси лоиҳаи БЕРУН АЗ ДОИРА ҳамон ``404``-ро мегирад, ки ``retrieve``
        медиҳад. Бе ин рамзи кӯтоҳ роҳи паҳлӯии доира буд.
        """
        defect = services.defect_by_short_code(self.get_queryset(), short_code or "")
        return self._render(defect)

    # --- шарҳ, далел, таърих --------------------------------------------------
    @extend_schema(
        tags=["construction-defects"],
        methods=["GET"],
        responses=DefectCommentSerializer(many=True),
    )
    @extend_schema(
        tags=["construction-defects"],
        methods=["POST"],
        request=DefectCommentCreateSerializer,
        responses=DefectCommentSerializer,
    )
    @action(detail=True, methods=["get", "post"])
    def comments(self, request, pk=None):
        """Шарҳҳои нуқс. Шарҳ таҳрир ва нест намешавад."""
        defect = self.get_object()
        if request.method == "POST":
            payload = DefectCommentCreateSerializer(data=request.data)
            payload.is_valid(raise_exception=True)
            comment = services.add_comment(
                defect,
                author=request.user,
                body=payload.validated_data["body"],
                is_internal=payload.validated_data.get("is_internal", False),
                request=request,
            )
            return Response(DefectCommentSerializer(comment).data, status=201)
        queryset = defect.comments.select_related("author").all()
        return Response(DefectCommentSerializer(queryset, many=True).data)

    @extend_schema(
        tags=["construction-defects"],
        methods=["GET"],
        responses=DefectEvidenceSerializer(many=True),
    )
    @extend_schema(
        tags=["construction-defects"],
        methods=["POST"],
        request=DefectEvidenceUploadSerializer,
        responses=DefectEvidenceUploadResponseSerializer,
    )
    @action(detail=True, methods=["get", "post"])
    def evidence(self, request, pk=None):
        """Далелҳои «то/баъд». ``POST`` presign медиҳад, файл ҳамеша private."""
        defect = self.get_object()
        if request.method == "POST":
            payload = DefectEvidenceUploadSerializer(data=request.data)
            payload.is_valid(raise_exception=True)
            data = payload.validated_data
            item, presign = services.request_evidence_upload(
                defect,
                kind=data["kind"],
                filename=data["filename"],
                content_type=data["content_type"],
                size=data["size"],
                caption=data.get("caption", ""),
                taken_at=data.get("taken_at"),
                actor=request.user,
                request=request,
            )
            body = {"evidence": DefectEvidenceSerializer(item).data, "upload": presign}
            return Response(body, status=201)
        queryset = defect.evidence.select_related("file").all()
        return Response(DefectEvidenceSerializer(queryset, many=True).data)

    @extend_schema(
        tags=["construction-defects"],
        request=DefectEvidenceCompleteSerializer,
        responses=DefectEvidenceSerializer,
        parameters=[OpenApiParameter("evidence_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
    )
    @action(
        detail=True,
        methods=["post"],
        url_path="evidence/(?P<evidence_id>[^/.]+)/complete",
    )
    @idempotent(_MUTATE_SCOPE, required=False)
    def evidence_complete(self, request, pk=None, evidence_id=None):
        """Тасдиқи анҷоми боркунӣ — idempotent."""
        defect = self.get_object()
        item = self._evidence(defect, str(evidence_id))
        payload = DefectEvidenceCompleteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        item = services.complete_evidence_upload(
            item,
            actor=request.user,
            checksum=payload.validated_data.get("checksum", ""),
            request=request,
        )
        item.refresh_from_db()
        return Response(jsonable(DefectEvidenceSerializer(item).data))

    @extend_schema(
        tags=["construction-defects"],
        responses=DefectDownloadResponseSerializer,
        parameters=[OpenApiParameter("evidence_id", OpenApiTypes.UUID, OpenApiParameter.PATH)],
    )
    @action(
        detail=True,
        methods=["get"],
        url_path="evidence/(?P<evidence_id>[^/.]+)/download",
    )
    def evidence_download(self, request, pk=None, evidence_id=None):
        """URL-и имзошудаи кӯтоҳумр + сабти аудити «кӣ кай гирифт»."""
        defect = self.get_object()
        item = self._evidence(defect, str(evidence_id))
        url = services.evidence_download_url(item, actor=request.user, request=request)
        return Response(DefectDownloadResponseSerializer({"url": url}).data)

    @extend_schema(tags=["construction-defects"], responses=DefectHistorySerializer(many=True))
    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        """Таърихи гузаришҳо аз ҷадвали МУШТАРАКи модули сохтмон."""
        defect = self.get_object()
        queryset = (
            ConstructionStatusHistory.objects.for_company(request.company)
            .filter(entity_type=services.ENTITY, entity_id=defect.pk)
            .select_related("changed_by")
        )
        return Response(DefectHistorySerializer(queryset, many=True).data)

    @extend_schema(tags=["construction-defects"], responses=DefectAssignmentSerializer(many=True))
    @action(detail=True, methods=["get"])
    def assignments(self, request, pk=None):
        """Таърихи таъинот — «кӣ кай масъул буд»."""
        defect = self.get_object()
        queryset = defect.assignments.select_related("assigned_to", "assigned_by").all()
        return Response(DefectAssignmentSerializer(queryset, many=True).data)

    @extend_schema(tags=["construction-defects"], responses=DefectVerificationSerializer(many=True))
    @action(detail=True, methods=["get"])
    def verifications(self, request, pk=None):
        """Ҳамаи кӯшишҳои қабул — ҳам муваффақ ва ҳам номуваффақ."""
        defect = self.get_object()
        queryset = defect.verifications.select_related("verified_by", "resolved_by").all()
        return Response(DefectVerificationSerializer(queryset, many=True).data)

    @extend_schema(
        tags=["construction-defects"], responses=DefectAllowedActionSerializer(many=True)
    )
    @action(detail=True, methods=["get"], url_path="allowed-actions")
    def allowed_actions(self, request, pk=None):
        """Чӣ кор кардан мумкин аст — то UI тугмаҳои бемаъно нанамояд."""
        defect = self.get_object()
        data = services.allowed_actions_detail(defect)
        return Response(DefectAllowedActionSerializer(data, many=True).data)
