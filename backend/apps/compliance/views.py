"""API-и риояи қонун: содироти маълумот ва несткунии ҳисоб.

Се қоидаи ҳатмии ин файл (ҳамон қоидаҳои ``apps/crm/views_exports.py``):

1. **Ҳеҷ мантиқи домен дар view нест.** View танҳо payload месанҷад ва ба
   service медиҳад; гейт, изолятсия, audit ва давраи ҳаёт дар service.
2. **Намоёнӣ дар ``get_queryset`` маҳдуд аст**, бинобар ин объекти корбари
   дигар ё ширкати дигар — 404, на 403.
3. **Таҳрир вуҷуд надорад.** Танҳо GET ва POST; давраи ҳаётро worker ва
   task-и даврӣ пеш мебаранд.

*** ЧАРО ``RequiresFeature`` ИН ҶО НЕСТ ***

Ҳамаи viewset-ҳои дигар феҷери плани обунаро талаб мекунанд. Ин ҷо не:
гирифтани нусхаи маълумоти худ ва бастани ҳисоби худ ҲУҚУҚанд, на функсияи
фурӯхташаванда. Гузоштани онҳо ба плани гарон маънои «барои гирифтани
маълумоти худатон пул диҳед»-ро дошт.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.idempotency import idempotent
from apps.common.mixins import AuditContextMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope

from . import services_deletion, services_export
from .models import AccountDeletionRequest, DataExportJob
from .serializers import (
    AccountDeletionRequestCreateSerializer,
    AccountDeletionRequestSerializer,
    DataExportJobCreateSerializer,
    DataExportJobSerializer,
    DeletionDisclosureSerializer,
    ExportDownloadUrlSerializer,
)
from .tasks import run_data_export_job

#: Ҳар action ошкоро номбар шудааст — калиди набуда маънои «бе маҳдудият».
#:
#: 【ЧАРО SCOPE-ҳои МАВҶУДА】``document_export`` (10/дақиқа) ва
#: ``document_search`` (60/дақиқа) аллакай дар ``DEFAULT_THROTTLE_RATES``
#: ҳастанд ва маҳз ҳамон дараҷаи хатарро ифода мекунанд — амали нодир ва
#: гарон. Scope-и НАВ калиди нави settings талаб мекард ва
#: ``check_throttle_scopes`` (``buildhub.E001``) то он вақт deploy-ро мебаст.
_THROTTLES: dict[str, str] = {
    "list": ThrottleScope.DOCUMENT_SEARCH,
    "retrieve": ThrottleScope.DOCUMENT_SEARCH,
    "disclosure": ThrottleScope.DOCUMENT_SEARCH,
    "create": ThrottleScope.DOCUMENT_EXPORT,
    "download_url": ThrottleScope.DOCUMENT_EXPORT,
    "cancel": ThrottleScope.DOCUMENT_EXPORT,
    "default": ThrottleScope.DOCUMENT_EXPORT,
}


class _ComplianceViewSetBase(
    AuditContextMixin,
    TenantScopedViewSetMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Пойгоҳи муштарак: throttle, метод ва санҷандаи иҷозат."""

    permission_classes = [HasPermission]
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope_map = _THROTTLES
    http_method_names = ["get", "post", "head", "options"]

    def get_required_permission(self, request) -> str | None:
        """Ҳеҷ гейти сатҳи HTTP: қоидаҳо ба scope вобастаанд.

        ``compliance.export_company`` танҳо барои ``scope=company`` лозим аст,
        вале ``scope=user``-и ХУДӢ ҳеҷ иҷозат намехоҳад — як коди собит ин
        фарқро ифода карда наметавонист. Гейт дар service аст ва он ҳангоми
        ИҶРОи task аз нав санҷида мешавад.
        """
        return None

    def _has_permission(self, code: str) -> bool:
        from apps.permissions.services import authz

        return authz.has_permission(self.request.membership, code)


class DataExportJobViewSet(_ComplianceViewSetBase):
    """Содироти маълумот: сохтани job, ҳолат, рӯйхати худӣ, download-url."""

    queryset = DataExportJob.objects.select_related("result_file").all()
    serializer_class = DataExportJobSerializer
    filterset_fields = ["scope", "status"]
    ordering_fields = ["created_at", "expires_at"]
    ordering = ["-created_at"]

    def get_queryset(self):
        """Танҳо job-ҳои ХУДӢ — ниг. ``services_export.visible_export_jobs``."""
        return super().get_queryset().filter(created_by=self.request.user)

    @extend_schema(
        tags=["compliance"],
        request=DataExportJobCreateSerializer,
        responses=DataExportJobSerializer,
    )
    @idempotent("compliance_export_create", required=False)
    def create(self, request, *args, **kwargs):
        """Job-и содирот месозад ва онро ба навбати ``files`` мефиристад."""
        payload = DataExportJobCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        job = services_export.create_export_job(
            company=request.company,
            actor=request.user,
            scope=data["scope"],
            subject_user_id=data.get("subject_user_id"),
            has_permission=self._has_permission,
            request=request,
        )
        run_data_export_job.delay(str(job.pk))
        job.refresh_from_db()  # дар ҳолати eager task аллакай иҷро шудааст
        return Response(
            DataExportJobSerializer(job, context=self.get_serializer_context()).data, status=201
        )

    @extend_schema(tags=["compliance"], request=None, responses=ExportDownloadUrlSerializer)
    @action(detail=True, methods=["post"], url_path="download-url")
    def download_url(self, request, pk=None):
        """URL-и имзошудаи кӯтоҳумр; баъди ``expires_at`` — 410 бо коди возеҳ."""
        job = self.get_object()
        url, expires_in = services_export.issue_export_download_url(
            job=job, actor=request.user, request=request
        )
        return Response({"url": url, "expires_in": expires_in})


class AccountDeletionRequestViewSet(_ComplianceViewSetBase):
    """Дархости несткунии ҳисоб: сохтан, дидан, бекор кардан + ошкорнома."""

    queryset = AccountDeletionRequest.objects.select_related("subject_user").all()
    serializer_class = AccountDeletionRequestSerializer
    filterset_fields = ["scope", "status"]
    ordering_fields = ["created_at", "execute_after"]
    ordering = ["-created_at"]

    def get_queryset(self):
        """Бо иҷозати маъмурӣ — тамоми ширкат, вагарна танҳо дархостҳои ХУДӢ."""
        queryset = super().get_queryset()
        if self._has_permission(services_deletion.DELETION_PERMISSION):
            return queryset
        return queryset.filter(subject_user=self.request.user)

    @extend_schema(tags=["compliance"], responses=DeletionDisclosureSerializer)
    @action(detail=False, methods=["get"])
    def disclosure(self, request):
        """Матни ошкори «чӣ мешавад ва чӣ мемонад» пеш аз тасдиқ.

        UI бояд маҳз ҳамин матнро нишон диҳад: он аз ҲАМОН реестре меояд, ки
        амалро иҷро мекунад, бинобар ин ваъда ва рафтор аз ҳам ҷудо шуда
        наметавонанд.
        """
        return Response(services_deletion.effect_disclosure())

    @extend_schema(
        tags=["compliance"],
        request=AccountDeletionRequestCreateSerializer,
        responses=AccountDeletionRequestSerializer,
    )
    @idempotent("compliance_deletion_request", required=False)
    def create(self, request, *args, **kwargs):
        """Дархости несткуниро месозад ва давраи интизориро оғоз мекунад."""
        payload = AccountDeletionRequestCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        row = services_deletion.request_deletion(
            company=request.company,
            actor=request.user,
            scope=data["scope"],
            subject_user_id=data.get("subject_user_id"),
            reason=data.get("reason") or "",
            has_permission=self._has_permission,
            request=request,
        )
        body = AccountDeletionRequestSerializer(row, context=self.get_serializer_context()).data
        # Ошкорнома ҲАМРОҲИ ҷавоб бармегардад — то UI ҳатто дар экрани
        # «қабул шуд» ҳамон матни ростро такрор кунад, на «нест шуд».
        body["disclosure"] = services_deletion.effect_disclosure()
        return Response(body, status=201)

    @extend_schema(tags=["compliance"], request=None, responses=AccountDeletionRequestSerializer)
    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        """Дархостро дар давраи интизорӣ бекор мекунад.

        ``has_permission`` ҲАМОН чизест, ки ба ``create`` дода мешавад — гейт
        дар service меистад ва оинаи гейти сохтан аст: амри маъмурро танҳо
        маъмур бекор карда метавонад (ниг. ``services_deletion.cancel_deletion``).
        """
        row = services_deletion.cancel_deletion(
            row=self.get_object(),
            actor=request.user,
            has_permission=self._has_permission,
            request=request,
        )
        return Response(
            AccountDeletionRequestSerializer(row, context=self.get_serializer_context()).data
        )
