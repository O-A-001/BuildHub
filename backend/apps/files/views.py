from __future__ import annotations

from django.db.models import Q
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.mixins import TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope

from . import services
from .models import FileObject
from .serializers import (
    CompleteUploadSerializer,
    FileObjectSerializer,
    PresignUploadSerializer,
)

# =============================================================================
# Дастрасии сатҳи ОБЪЕКТ (W2-B)
# =============================================================================
#
# *** МАСЪАЛА ***
#
# `TenantScopedViewSetMixin` танҳо ба саволи «файли КАДОМ ширкат?» ҷавоб
# медиҳад. Дар дохили як ширкат ҳеҷ санҷише набуд: `file.view` (18 шаблони
# нақш аз 19 — аз ҷумла `employee`, `contractor`, `foreman`) кофӣ буд, то
# корбар ТАМОМИ файлҳои ширкатро бинад ва кашад. Probe исбот кард: ҳисоби
# `file.view`-дор бе `compliance.export_company` архиви GDPR-и директорро аз
# `/files/` кашид — `memberships.csv`, `company.csv`, `billing_invoices.csv`.
#
# *** ЧАРО ҲАЛ ОМЕХТА АСТ (қатъи категория + соҳибӣ) ***
#
# Ду қабат ду вазифаи ГУНОГУН доранд:
#
# 1. **Соҳибӣ** — дарвозаи асосӣ ва ПЕШФАРЗИ БЕХАТАР. Ҳар категорияи НАВ, ки
#    касе фардо илова мекунад, худ ба худ пӯшида мемонад: файли хусусиро
#    танҳо худи боркунанда мебинад. Рӯйхати категорияҳо кӯҳна шавад ҳам, ин
#    қабат эскалатсияи БАЙНИ КОРБАРОНро намегузорад.
# 2. **Қатъи категорияҳои домен** — вазифаи он бехатарӣ НЕСТ, балки
#    ЯКПОРЧАГИИ АУДИТ ва ГЕЙТИ ДОМЕНӢ. Ҳар домен endpoint-и худро дорад
#    (`/compliance/exports/{id}/download-url/` бо `compliance_export.downloaded`,
#    `/crm/attachments/{id}/download-url/`, `/construction/documents/{id}/
#    revisions/{rid}/download-url/`, `/project-documents/{id}/download/` бо
#    `view_confidential` ва ғ.). Агар роҳи умумӣ кушода бошад, ҳатто СОҲИБИ
#    файл метавонист аз гейти домен ва сабти дурусти аудит хомӯшона гурезад:
#    назорати мутобиқат «архиви GDPR кашида шуд»-ро НАМЕДИД, танҳо
#    `file.downloaded`-и дараҷаи `notice`-ро медид.
#
# *** ЧАРО ИН ҶАРАЁНИ КОРИРО НАМЕШИКАНАД ***
#
# Ҷустуҷӯи пурраи frontend: `/files/{id}/download-url/` ЯГОН даъваткунанда
# надорад — `FilesApi.fileDownloadUrl` эълон шудааст, вале ҳеҷ ҷо истифода
# намешавад; `list`/`retrieve`/`DELETE`-и умумӣ низ ҳамин тавр. Ягона
# истифодаи ВОҚЕИИ `FileViewSet` ҷуфти `presign-upload` → `complete-upload`
# аст — ва он БЕТАҒЙИР мемонад (қатъи категория ба он умуман дахл намекунад,
# вагарна боркунии `project-documents` мешикаст). Домен файлро бо
# `file_services.download_url` РОСТ мекашад ва аз ин viewset намегузарад.
# Худи лоиҳа ин ниятро аллакай ҳуҷҷатӣ кардааст —
# `warehouse/serializers_receiving.py` ва `equipment/serializers.py` менависанд,
# ки id-и файл ҚАСДАН дар ҷавоб нест, зеро `/files/{id}/download-url/`-и умумӣ
# «танҳо `file.view`-ро талаб мекунад». Ин тағйирот ҳамон ниятро ИҶРО мекунад.

#: Категорияҳо/фазоҳои номӣ, ки соҳиби ДОМЕНӢ доранд — сарҳади умумии
#: `/files/` онҳоро НАМЕДИҲАД (ҳатто ба боркунандаашон). Муқоиса аз рӯи
#: ПЕШВАНД аст, то `crm/exports`, `crm/imports/leads` ва `construction_defect`
#: бо як сатр фаро гирифта шаванд.
DOMAIN_OWNED_CATEGORY_PREFIXES: tuple[str, ...] = (
    "compliance",  # compliance/exports — архиви GDPR
    "crm",  # crm/exports, crm/imports/*, crm/import-errors, crm/contact
    "construction",  # construction/* ва construction_defect
    "warehouse/",  # warehouse/receiving
    "equipment/",  # equipment/downtime
    "customer_document",  # портали муштарӣ
    "payment_proof",
    "handover_document",
    "request_attachment",
    "warranty_evidence",
    "project-documents",  # /project-documents/{id}/download/ (view_confidential)
    "project-media",
    "building-documents",
    "building-media",
    "unit-documents",
    "unit-media",
)

#: Амалҳое, ки ба файли МАВҶУДА даст мерасонанд. `complete_upload` қасдан
#: НЕСТ: он қадами дуюми боркунии ХУДИ корбар аст ва қатъи категория онро
#: мешикаст (масалан `project-documents` маҳз аз ҳамин ҷо `ready` мешавад).
_OBJECT_ACCESS_ACTIONS = frozenset({"list", "retrieve", "download_url", "destroy"})


class FileViewSet(
    TenantScopedViewSetMixin,
    mixins.RetrieveModelMixin,
    mixins.ListModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    serializer_class = FileObjectSerializer
    queryset = FileObject.objects.all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": "file.view",
        "retrieve": "file.view",
        "destroy": "file.delete",
        "presign_upload": "file.upload",
        "complete_upload": "file.upload",
        "download_url": "file.view",
    }
    # *** ЧАРО ТАНҲО АМАЛҲОИ НАВИШТАН (Phase 18.7) ***
    #
    # `throttle_scope_map` ба ҳар амал scope-и ХУДРО медиҳад. Хониш (`list`,
    # `retrieve`) ин ҷо нест: он арзон аст ва сатр намесозад.
    #
    # Хатар дар `presign_upload` буд — probe-и зинда бо 150 дархости ҳамзамон
    # пули пайвасти Postgres-ро тамом кард ва тамоми backend ба 500 афтод, бе
    # ягон 429. `complete_upload` ҳамон scope-ро мегирад, зеро ҳар боркунӣ ҷуфти
    # `presign` + `complete` аст ва ду сатили ҷудо ҳадро дар амал дучанд мекард.
    #
    # `download_url` низ дохил шуд: он ба анбор муроҷиати имзо мекунад ва цикли
    # бемаҳдудияти он ҳамон боркуниро ба анбор медиҳад.
    #
    # `throttle_classes` ошкоро гузошта мешавад: `ScopedRateThrottle`-и
    # ПЕШФАРЗИ DRF танҳо `view.throttle_scope`-и СОБИТро мехонад ва
    # `throttle_scope_map`-ро УМУМАН намебинад — яъне бе ин сатр харитаи поён
    # хомӯшона бетаъсир мемонд ва сарҳад ҳамон тавр кушода мешуд.
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope_map = {
        "presign_upload": ThrottleScope.FILE_WRITE,
        "complete_upload": ThrottleScope.FILE_WRITE,
        "download_url": ThrottleScope.FILE_WRITE,
        "destroy": ThrottleScope.FILE_WRITE,
    }

    def get_queryset(self):
        """Ба доираи tenant дастрасии сатҳи ОБЪЕКТро илова мекунад.

        Филтр дар `get_queryset` аст, на дар `get_object`/`check_object_
        permissions`, зеро танҳо ҳамин ҷой ҳам `list`-ро (файл дар рӯйхат
        УМУМАН намебарояд) ва ҳам `retrieve`/`download_url`/`destroy`-ро (як
        роҳ бо `get_object` → **404**) бо ЯК қоида фаро мегирад. 404, на 403 —
        қоидаи `TenantScopedViewSetMixin` ва 06-api/errors.md §14: мавҷудияти
        сатри бегона набояд ошкор шавад. Ҳамон коди ҷавоб, ки изолятсияи
        байнитенантӣ медиҳад.
        """
        queryset = super().get_queryset()
        if self.action not in _OBJECT_ACCESS_ACTIONS:
            return queryset

        for prefix in DOMAIN_OWNED_CATEGORY_PREFIXES:
            queryset = queryset.exclude(category__startswith=prefix)

        # Файли `is_private=False` (муқоваи оммавӣ, логотип, банер) аллакай дар
        # сайти оммавӣ бе ҳеҷ авторизатсия дода мешавад — пинҳон кардани он аз
        # корманди ҲАМОН ширкат ҳеҷ чизро ҳимоя намекард, вале таҳрири медиаи
        # оммавиро мешикаст.
        user = getattr(self.request, "user", None)
        return queryset.filter(Q(is_private=False) | Q(uploaded_by=user))

    @extend_schema(tags=["files"], request=PresignUploadSerializer)
    @action(detail=False, methods=["post"], url_path="presign-upload")
    def presign_upload(self, request):
        data = PresignUploadSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        file_object, presign = services.initiate_upload(
            company=request.company,
            uploaded_by=request.user,
            filename=data.validated_data["filename"],
            content_type=data.validated_data["content_type"],
            size=data.validated_data["size"],
            category=data.validated_data["category"],
            is_private=data.validated_data["is_private"],
            request=request,
        )
        return Response(
            {"file": FileObjectSerializer(file_object).data, "upload": presign}, status=201
        )

    @extend_schema(tags=["files"], request=CompleteUploadSerializer)
    @action(detail=False, methods=["post"], url_path="complete-upload")
    @idempotent("file_complete", required=False)
    def complete_upload(self, request):
        data = CompleteUploadSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        file_object = self.get_queryset().filter(id=data.validated_data["file_id"]).first()
        if file_object is None:
            raise err.AppError("Файл ёфт нашуд.", code="file_not_found", http_status=404)
        services.complete_upload(
            file_object, checksum=data.validated_data.get("checksum", ""), request=request
        )
        return Response(FileObjectSerializer(file_object).data)

    @extend_schema(tags=["files"])
    @action(detail=True, methods=["get"], url_path="download-url")
    def download_url(self, request, pk=None):
        file_object = self.get_object()
        url = services.download_url(file_object, actor=request.user, request=request)
        return Response({"url": url, "expires_in": None})

    def perform_destroy(self, instance):
        services.delete_file(instance, by=self.request.user, request=self.request)
