"""Мизи кории КОРМАНД — супоридан ва кафолат (``/api/v1/customers/…``, 9.8).

Ҳамон се қоидаи viewset-ҳои лоиҳа: калиди иҷозат барои ҲАР action (+
``default``-и пӯшида), ``expected_version`` барои ҳар mutation ва
soft-delete бо version.

*** ЧАРО ДУ ИҶОЗАТИ ҶУДО ***

``customers.manage_handover`` иҷозати БАЛАНДХАТАР аст: он калиди квартираро
медиҳад ва санади ҳуқуқӣ мебандад. ``customers.manage_warranty`` бошад кори
ҳаррӯзаи шӯъбаи хидматрасонист. Дар як иҷозат ҷамъ кардани онҳо маънои онро
дошт, ки барои қабули даъвои оддии кафолатӣ ба корманд ҳуқуқи бастани санади
супоридан дода мешуд.
"""

from __future__ import annotations

from django.db import transaction
from drf_spectacular.utils import extend_schema
from rest_framework import mixins, viewsets
from rest_framework import status as http_status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.api.schema import SingletonAutoSchema
from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import json_safe
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_handover, services_warranty
from .models_handover import (
    HandoverAcceptance,
    HandoverAppointment,
    HandoverChecklistItem,
    HandoverDefectReporter,
    HandoverDocument,
    PortalHandoverPolicy,
)
from .models_warranty import WarrantyPeriod
from .serializers_staff_handover import (
    HandoverAcceptanceSerializer,
    HandoverAcceptStaffSerializer,
    HandoverAppointmentSerializer,
    HandoverChecklistCreateSerializer,
    HandoverChecklistItemUpdateSerializer,
    HandoverChecklistMissingSerializer,
    HandoverChecklistSerializer,
    HandoverChecklistTemplateCreateSerializer,
    HandoverChecklistTemplateItemCreateSerializer,
    HandoverChecklistTemplateItemSerializer,
    HandoverChecklistTemplateItemUpdateSerializer,
    HandoverChecklistTemplateReorderSerializer,
    HandoverChecklistTemplateSerializer,
    HandoverChecklistTemplateUpdateSerializer,
    HandoverDefectCreateSerializer,
    HandoverDefectSerializer,
    HandoverDocumentCreateSerializer,
    HandoverDocumentSerializer,
    HandoverReadinessSerializer,
    HandoverScheduleSerializer,
    HandoverTransitionSerializer,
    PortalHandoverPolicySerializer,
    PropertyHandoverCreateSerializer,
    PropertyHandoverSerializer,
    PropertyHandoverUpdateSerializer,
    WarrantyPeriodCreateSerializer,
    WarrantyPeriodSerializer,
    WarrantyRequestCreateSerializer,
    WarrantyRequestSerializer,
    WarrantyStatusHistorySerializer,
    WarrantyTransitionSerializer,
)

VIEW_PERMISSION = "customers.view"
MANAGE_HANDOVER = "customers.manage_handover"
MANAGE_WARRANTY = "customers.manage_warranty"

#: Коди «ҳеҷ кас надорад» — action-и ба ``required_permissions``
#: илованашуда бо он пӯшида мемонад (доми Phase 5).
_PERMISSION_DENY_ALL = "customers.__unmapped_action__"

STAFF_HANDOVER_TAG = "customers-handover"
STAFF_WARRANTY_TAG = "customers-warranty"


class CustomerHandoverViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """``/api/v1/customers/handovers/`` — тамоми раванди супоридан."""

    queryset = services_handover.handover_queryset()
    serializer_class = PropertyHandoverSerializer
    detail_serializer_class = PropertyHandoverSerializer
    audit_entity = services_handover.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "customer", "property"]
    search_fields = ["handover_number"]
    ordering_fields = ["created_at", "status"]
    ordering = ["-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "readiness": VIEW_PERMISSION,
        "appointments": VIEW_PERMISSION,
        "acceptance": VIEW_PERMISSION,
        "checklist": MANAGE_HANDOVER,
        "defects": MANAGE_HANDOVER,
        "documents": MANAGE_HANDOVER,
        "create": MANAGE_HANDOVER,
        "update": MANAGE_HANDOVER,
        "partial_update": MANAGE_HANDOVER,
        "destroy": MANAGE_HANDOVER,
        "transition": MANAGE_HANDOVER,
        "schedule": MANAGE_HANDOVER,
        "accept": MANAGE_HANDOVER,
        "default": _PERMISSION_DENY_ALL,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action == "create":
            return PropertyHandoverCreateSerializer
        if self.action in {"update", "partial_update"}:
            return PropertyHandoverUpdateSerializer
        return PropertyHandoverSerializer

    # --- CRUD -----------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        request=PropertyHandoverCreateSerializer,
        responses={201: PropertyHandoverSerializer},
    )
    @idempotent("customer_handover_create", required=False)
    def create(self, request, *args, **kwargs):
        write = PropertyHandoverCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        row = services_handover.create_handover(
            company=request.company,
            property=write.validated_data["property"],
            note=write.validated_data.get("note", ""),
            actor=request.user,
            request=request,
        )
        body = json_safe(PropertyHandoverSerializer(row).data)
        return Response(body, status=201, headers=self.get_success_headers(body))

    @extend_schema(tags=[STAFF_HANDOVER_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    # --- омодагӣ ---------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Санҷиши омодагии супоридан (§63)",
        responses={200: HandoverReadinessSerializer},
    )
    @action(detail=True, methods=["get"], url_path="readiness")
    def readiness(self, request, pk=None):
        handover = self.get_object()
        result = services_handover.refresh_readiness(handover, actor=request.user)
        # *** ЧАРО ИН ҶО ``safe_json`` НЕСТ ***
        # ``mask_sensitive`` калиди ``code``-ро СЕКРЕТ мешуморад (он барои
        # ``otp_code``/``recovery_code`` навишта шудааст) ва ҳар blocker-ро ба
        # ``"***"`` табдил медод — яъне корманд рӯйхати сабабҳоро умуман
        # намедид. Ин ҷавоб ҳеҷ сирр надорад: сатрҳои ``code``/``message``-и
        # СЕРВЕР ва ду адад.
        return Response(HandoverReadinessSerializer(result).data)

    # --- гузариш ---------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Гузариши ҳолати супоридан",
        request=HandoverTransitionSerializer,
        responses={200: PropertyHandoverSerializer},
    )
    @action(detail=True, methods=["post"], url_path="transition")
    def transition(self, request, pk=None):
        payload = HandoverTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services_handover.transition_handover(
            handover=self.get_object(),
            to_status=payload.validated_data["to_status"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            reason=payload.validated_data.get("reason", ""),
            request=request,
        )
        return Response(json_safe(PropertyHandoverSerializer(row).data))

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Таъини вохӯрии супоридан",
        request=HandoverScheduleSerializer,
        responses={201: HandoverAppointmentSerializer},
    )
    @action(detail=True, methods=["post"], url_path="schedule")
    def schedule(self, request, pk=None):
        payload = HandoverScheduleSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        staff = None
        user_id = payload.validated_data.get("staff")
        if user_id is not None:
            from apps.memberships.models import Membership

            membership = (
                Membership.objects.filter(
                    company=request.company, user_id=user_id, status=Membership.Status.ACTIVE
                )
                .select_related("user")
                .first()
            )
            if membership is None:
                raise err.ValidationError(
                    "Корманди интихобшуда узви фаъоли ин ширкат нест.",
                    details={"staff": str(user_id)},
                )
            staff = membership.user
        appointment = services_handover.schedule_appointment(
            handover=self.get_object(),
            scheduled_at=payload.validated_data["scheduled_at"],
            expected_version=payload.validated_data["expected_version"],
            location=payload.validated_data.get("location", ""),
            staff=staff,
            note=payload.validated_data.get("note", ""),
            actor=request.user,
            request=request,
        )
        return Response(json_safe(HandoverAppointmentSerializer(appointment).data), status=201)

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Қабули объект аз ҷониби корманд",
        request=HandoverAcceptStaffSerializer,
        responses={200: PropertyHandoverSerializer},
    )
    @action(detail=True, methods=["post"], url_path="accept")
    def accept(self, request, pk=None):
        payload = HandoverAcceptStaffSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        row = services_handover.accept_handover(
            handover=self.get_object(),
            expected_version=payload.validated_data["expected_version"],
            side=HandoverDefectReporter.STAFF,
            actor=request.user,
            signed_document=payload.validated_data.get("signed_document"),
            note=payload.validated_data.get("note", ""),
            request=request,
        )
        return Response(json_safe(PropertyHandoverSerializer(row).data))

    # --- рӯйхати санҷиш --------------------------------------------------------
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        methods=["GET"],
        summary="Рӯйхати санҷиши супоридан",
        responses={200: HandoverChecklistSerializer},
    )
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        methods=["POST"],
        summary="Сохтани рӯйхат ё гузоштани натиҷаи сатр",
        request=HandoverChecklistItemUpdateSerializer,
        responses={200: HandoverChecklistSerializer},
    )
    @action(detail=True, methods=["get", "post"], url_path="checklist")
    def checklist(self, request, pk=None):
        handover = self.get_object()
        if request.method == "GET":
            row = getattr(handover, "checklist", None)
            if row is None:
                # *** ЧАРО ИН ҶАВОБ АКНУН ``template_state`` ДОРАД ***
                # Пештар ин ҷо ``{"detail": None, "items": []}``-и холӣ буд ва
                # корманд то пахши «Сохтан» намедонист, ки рӯйхат холӣ мебарояд
                # ё не. Маҳз ҳамин хомӯшӣ камбудии аслиро пинҳон мекард. Ҳоло
                # ҳолати шаблон ПЕШАКӢ дода мешавад ва «шаблон нест» аз
                # «шаблон холӣ» фарқ мекунад.
                template, state = services_handover.pending_template_state(handover)
                return Response(
                    HandoverChecklistMissingSerializer(
                        {
                            "detail": None,
                            "items": [],
                            "template_state": state,
                            "template": template.pk if template is not None else None,
                            "template_name": template.name if template is not None else "",
                        }
                    ).data
                )
            return Response(json_safe(HandoverChecklistSerializer(row).data))

        # POST бо ``item`` натиҷаро мегузорад; POST бе он рӯйхатро месозад.
        if "item" in request.data:
            update = HandoverChecklistItemUpdateSerializer(
                data=request.data, context=self.get_serializer_context()
            )
            update.is_valid(raise_exception=True)
            item: HandoverChecklistItem = update.validated_data["item"]
            if item.checklist.handover_id != handover.pk:
                raise err.CustomerWrongTenant(details={"item": str(item.pk)})
            services_handover.set_checklist_result(
                item=item,
                result=update.validated_data["result"],
                reading_value=update.validated_data.get("reading_value", ""),
                note=update.validated_data.get("note", ""),
                actor=request.user,
                request=request,
            )
            handover.refresh_from_db()
            return Response(json_safe(HandoverChecklistSerializer(handover.checklist).data))

        create = HandoverChecklistCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        create.is_valid(raise_exception=True)
        checklist = services_handover.build_checklist(
            handover=handover,
            template=create.validated_data.get("template"),
            actor=request.user,
        )
        return Response(json_safe(HandoverChecklistSerializer(checklist).data), status=201)

    # --- нуқсҳо ---------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        methods=["GET"],
        summary="Нуқсҳои супоридан",
        responses={200: HandoverDefectSerializer(many=True)},
    )
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        methods=["POST"],
        summary="Сабти нуқс (нуқси воқеии Phase 5 сохта мешавад)",
        request=HandoverDefectCreateSerializer,
        responses={201: HandoverDefectSerializer},
    )
    @action(detail=True, methods=["get", "post"], url_path="defects")
    def defects(self, request, pk=None):
        handover = self.get_object()
        if request.method == "GET":
            services_handover.sync_handover_defects(handover)
            rows = handover.defects.filter(deleted_at__isnull=True).order_by("-created_at")
            return Response(json_safe(HandoverDefectSerializer(rows, many=True).data))

        payload = HandoverDefectCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        row = services_handover.add_defect(
            handover=handover,
            title=payload.validated_data["title"],
            description=payload.validated_data.get("description", ""),
            checklist_item=payload.validated_data.get("checklist_item"),
            reported_by_kind=payload.validated_data["reported_by_kind"],
            severity=payload.validated_data.get("severity", "medium"),
            actor=request.user,
            request=request,
        )
        return Response(json_safe(HandoverDefectSerializer(row).data), status=201)

    # --- ҳуҷҷатҳо --------------------------------------------------------------
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        methods=["GET"],
        summary="Ҳуҷҷатҳои супоридан",
        responses={200: HandoverDocumentSerializer(many=True)},
    )
    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        methods=["POST"],
        summary="Васли ҳуҷҷат",
        request=HandoverDocumentCreateSerializer,
        responses={201: HandoverDocumentSerializer},
    )
    @action(detail=True, methods=["get", "post"], url_path="documents")
    def documents(self, request, pk=None):
        handover = self.get_object()
        if request.method == "GET":
            rows = (
                HandoverDocument.objects.for_company(request.company)
                .select_related("file")
                .filter(handover=handover)
                .order_by("-created_at")
            )
            return Response(json_safe(HandoverDocumentSerializer(rows, many=True).data))

        payload = HandoverDocumentCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        payload.is_valid(raise_exception=True)
        row = services_handover.add_document(
            handover=handover,
            file=payload.validated_data["file"],
            document_type=payload.validated_data["document_type"],
            visibility=payload.validated_data["visibility"],
            title=payload.validated_data.get("title", ""),
            actor=request.user,
            request=request,
        )
        return Response(json_safe(HandoverDocumentSerializer(row).data), status=201)

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Вохӯриҳои супоридан",
        responses={200: HandoverAppointmentSerializer(many=True)},
    )
    @action(detail=True, methods=["get"], url_path="appointments")
    def appointments(self, request, pk=None):
        rows = (
            HandoverAppointment.objects.for_company(request.company)
            .filter(handover=self.get_object())
            .order_by("-scheduled_at")
        )
        return Response(json_safe(HandoverAppointmentSerializer(rows, many=True).data))

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Ҳолати қабули дутарафа",
        responses={200: HandoverAcceptanceSerializer},
    )
    @action(detail=True, methods=["get"], url_path="acceptance")
    def acceptance(self, request, pk=None):
        row = (
            HandoverAcceptance.objects.for_company(request.company)
            .filter(handover=self.get_object())
            .first()
        )
        if row is None:
            raise err.HandoverNotFound("Санади қабул ҳанӯз сохта нашудааст.")
        return Response(json_safe(HandoverAcceptanceSerializer(row).data))


class PortalHandoverPolicyViewSet(
    AuditContextMixin,
    InventoryViewSetMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """``/api/v1/customers/handover-policy/`` — сиёсати супоридани ШИРКАТ.

    *** ЧАРО ИН ENDPOINT УМУМАН ПАЙДО ШУД ***

    ``PortalHandoverPolicy`` аз рӯзи сохта шуданаш сиёсати ТИҶОРАТии
    «кай калидро додан мумкин аст»-ро нигоҳ медошт, вале ҳеҷ роҳи маҳсулотии
    тағйир надошт — танҳо Django admin ё seed. Оқибаташ дар ширкати воқеӣ
    дида шуд: ширкате, ки модули WBS-и сохтмонро истифода намебарад, ҳеҷ гоҳ
    фоизи НАШРШУДА надорад, ҳадди пешфарзи 100 ҳеҷ гоҳ иҷро намешавад ва
    ``construction_not_ready`` абадӣ мемонад — ҳеҷ объект супорида намешавад.

    *** ЧАРО ``GET`` РӮЙХАТ НЕСТ ***

    Сатр singleton аст ва клиент ``id``-и онро пешакӣ намедонад. ``GET
    handover-policy/`` ХУДИ объектро медиҳад (ҳамон қарори
    ``ProcurementSettingsViewSet``), ва дар аввалин хониш онро lazily аз
    сиёсати АЛЛАКАЙ АМАЛКУНАНДА месозад (``services_handover
    .materialize_policy``) — бе ин ``PATCH`` ба ``id``/``row_version``-и
    мавҷуднабуда такя мекард.

    *** ЧАРО ХОНИШ ВА НАВИШТ ДУ ИҶОЗАТИ ҶУДО ***

    Ҳадди омодагӣ, дарвозаи пардохт ва мӯҳлати кафолат қарори ТИҶОРАТианд, на
    танзими техникӣ: ҳамон ``customers.manage_handover``, ки калиди квартираро
    медиҳад. Хониш бошад ба ҳар корманди ``customers.view`` лозим аст —
    вагарна фурӯшанда сабаби «чаро объект супорида намешавад»-ро дида
    наметавонист. Ҳеҷ иҷозати НАВ сохта нашуд.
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


    queryset = PortalHandoverPolicy.objects.all()
    serializer_class = PortalHandoverPolicySerializer
    detail_serializer_class = PortalHandoverPolicySerializer
    audit_entity = services_handover.POLICY_ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "patch", "head", "options"]
    filter_backends: list = []
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "update": MANAGE_HANDOVER,
        "partial_update": MANAGE_HANDOVER,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Сиёсати супоридани ширкат (singleton)",
        # `operation_id` ОШКОР аст: пас аз `SingletonAutoSchema` ин GET дигар
        # `…_list` ном намегирад ва бо GET-и `{id}/` бархӯрд мекард —
        # spectacular ба ном рақам мечаспонд ва мизоҷи тавлидшуда методи
        # `…Retrieve2` мегирифт.
        operation_id="customers_handover_policy_current",
        responses={200: PortalHandoverPolicySerializer},
    )
    def list(self, request, *args, **kwargs):
        instance = services_handover.materialize_policy(request.company, actor=request.user)
        return Response(json_safe(self.get_serializer(instance).data))

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Тағйири сиёсати супоридан",
        request=PortalHandoverPolicySerializer,
        responses={200: PortalHandoverPolicySerializer},
    )
    def partial_update(self, request, *args, **kwargs):
        return super().partial_update(request, *args, **kwargs)


class HandoverChecklistTemplateViewSet(
    AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """``/api/v1/customers/handover-templates/`` — шаблони рӯйхати санҷиш.

    *** ЧАРО ИН ENDPOINT УМУМАН ПАЙДО ШУД ***

    ``HandoverChecklistTemplate`` аз рӯзи сохта шуданаш ТАНҲО аз ``seed_portal``
    сохта мешуд. Дар ҳар ширкати ВОҚЕӢ (яъне бе seed-и намоишӣ) ин маънои
    ҳамин буд:

        POST /customers/handovers/{id}/checklist/  → 201
        GET  /customers/handovers/{id}/checklist/  → 200, 0 банд

    Санҷиши супоридан — ядрои тамоми ҷараён — бе ҳеҷ банд маънои худро гум
    мекард. Ин viewset маҳз ҳамон холигиро мебандад.

    *** ЧАРО ДУ ROUTE, НА ЯК БО РОҲИ ТУДАРТУ ***

    Бандҳо viewset-и ҶУДО доранд (``handover-template-items``). Роҳи тудартуи
    ``items/(?P<item_id>…)`` дар ``DefaultRouter`` ба доми маълум мебурд:
    action-ҳои иловагӣ аз рӯи НОМИ метод ба тартиб дароварда мешаванд ва
    ``items/reorder/`` ба намунаи умумии ``items/{item_id}/`` меафтад. Ду
    route-и ҳамвор ҳамон қулайиро бе ҳеҷ доми ноаён медиҳанд ва ба
    ``InventoryViewSetMixin`` пурра рост меоянд.

    *** ЧАРО ХОНИШ ВА ИДОРА ДУ ИҶОЗАТИ ҶУДО ***

    Ҳамон қарордоди ``PortalHandoverPolicyViewSet``: хониш ба ҳар корманди
    ``customers.view`` лозим аст (вагарна ӯ намебинад, ки чаро рӯйхати санҷиш
    холӣ баромад), навишт бошад ``customers.manage_handover`` мехоҳад — ҳамон
    иҷозате, ки калиди квартираро медиҳад. Ҳеҷ иҷозати НАВ сохта нашуд.
    """

    queryset = services_handover.template_queryset()
    serializer_class = HandoverChecklistTemplateSerializer
    detail_serializer_class = HandoverChecklistTemplateSerializer
    audit_entity = services_handover.TEMPLATE_ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["project", "is_active", "is_default"]
    search_fields = ["name", "code"]
    ordering_fields = ["name", "code", "created_at"]
    ordering = ["name"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_HANDOVER,
        "partial_update": MANAGE_HANDOVER,
        "destroy": MANAGE_HANDOVER,
        "archive": MANAGE_HANDOVER,
        "restore": MANAGE_HANDOVER,
        "reorder_items": MANAGE_HANDOVER,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Шаблони нави рӯйхати санҷиш",
        request=HandoverChecklistTemplateCreateSerializer,
        responses={201: HandoverChecklistTemplateSerializer},
    )
    def create(self, request, *args, **kwargs):
        write = HandoverChecklistTemplateCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        row = services_handover.create_template(
            company=request.company,
            name=write.validated_data["name"],
            code=write.validated_data["code"],
            description=write.validated_data.get("description", ""),
            project=write.validated_data.get("project"),
            is_default=write.validated_data.get("is_default", False),
            is_active=write.validated_data.get("is_active", True),
            actor=request.user,
            request=request,
        )
        # *** ЧАРО ИН ҶО ``safe_json`` НЕСТ ***
        # ``mask_sensitive`` калиди ``code``-ро СЕКРЕТ мешуморад (он барои
        # ``otp_code``/``recovery_code`` навишта шудааст) ва ҷавоби ``POST``
        # ``code: "***"`` бармегардонд — ҳол он ки ҳамон сатр дар ``GET`` рамзи
        # ВОҚЕИРО медод. Дар стенди зинда маҳз ҳамин фарқ дида шуд. Ин ҷавоб
        # ҳеҷ сирр надорад: ном, рамзи шаблон ва рӯйхати бандҳо. Ҳамон қарори
        # ``readiness``-и ҳамин файл.
        body = HandoverChecklistTemplateSerializer(row).data
        return Response(body, status=201, headers=self.get_success_headers(body))

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Таҳрири шаблон",
        request=HandoverChecklistTemplateUpdateSerializer,
        responses={200: HandoverChecklistTemplateSerializer},
    )
    def partial_update(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        write = HandoverChecklistTemplateUpdateSerializer(
            data=request.data, context=self.get_serializer_context(), partial=True
        )
        write.is_valid(raise_exception=True)
        row = services_handover.update_template(
            # ``get_object`` доираи tenant-ро мегузорад: шаблони ширкати
            # бегона ба ин ҷо намерасад ва 404 мегирад, на 403.
            template=self.get_object(),
            expected_version=expected,
            changes=dict(write.validated_data),
            actor=request.user,
            request=request,
        )
        # ``safe_json`` НЕСТ — ниг. эзоҳи ``create`` (калиди ``code``).
        return Response(HandoverChecklistTemplateSerializer(row).data)

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Нест кардани шаблон (шаблони ПЕШФАРЗ рад мешавад)",
        responses={204: None},
    )
    def destroy(self, request, *args, **kwargs):
        services_handover.delete_template(
            template=self.get_object(),
            expected_version=self.get_expected_version(),
            actor=request.user,
            request=request,
        )
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Бойгонӣ — шаблон аз интихоби ХУДКОР мебарояд",
        request=None,
        responses={200: HandoverChecklistTemplateSerializer},
    )
    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        row = services_handover.archive_template(
            template=self.get_object(),
            expected_version=self.get_expected_version(),
            actor=request.user,
            request=request,
        )
        # ``safe_json`` НЕСТ — ниг. эзоҳи ``create`` (калиди ``code``).
        return Response(HandoverChecklistTemplateSerializer(row).data)

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Баргардонидан аз бойгонӣ (пешфарз барқарор НАМЕШАВАД)",
        request=None,
        responses={200: HandoverChecklistTemplateSerializer},
    )
    @action(detail=True, methods=["post"])
    def restore(self, request, pk=None):
        row = services_handover.restore_template(
            template=self.get_object(),
            expected_version=self.get_expected_version(),
            actor=request.user,
            request=request,
        )
        # ``safe_json`` НЕСТ — ниг. эзоҳи ``create`` (калиди ``code``).
        return Response(HandoverChecklistTemplateSerializer(row).data)

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Тартиби нави бандҳо (ҳар банд version-и ХУД дорад)",
        request=HandoverChecklistTemplateReorderSerializer,
        responses={200: HandoverChecklistTemplateSerializer},
    )
    @action(detail=True, methods=["post"], url_path="reorder-items")
    def reorder_items(self, request, pk=None):
        template = self.get_object()
        payload = HandoverChecklistTemplateReorderSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        services_handover.reorder_template_items(
            template=template,
            items=list(payload.validated_data["items"]),
            actor=request.user,
            request=request,
        )
        template.refresh_from_db()
        # ``safe_json`` НЕСТ — ниг. эзоҳи ``create`` (калиди ``code``).
        return Response(HandoverChecklistTemplateSerializer(template).data)


class HandoverChecklistTemplateItemViewSet(
    AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """``/api/v1/customers/handover-template-items/`` — бандҳои шаблон.

    Route-и ҳамвор бо филтри ҳатмии ``?template=`` дар UI. Сарҳади tenant
    ҳамон сарҳади ``TenantScopedViewSetMixin`` аст: банди ширкати бегона дар
    queryset нест → 404.
    """

    queryset = services_handover.template_item_queryset()
    serializer_class = HandoverChecklistTemplateItemSerializer
    detail_serializer_class = HandoverChecklistTemplateItemSerializer
    audit_entity = services_handover.TEMPLATE_ITEM_ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["template"]
    ordering_fields = ["sort_order", "created_at"]
    ordering = ["sort_order", "created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_HANDOVER,
        "partial_update": MANAGE_HANDOVER,
        "destroy": MANAGE_HANDOVER,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Банди нави шаблон (бе `sort_order` ба ОХИР меафтад)",
        request=HandoverChecklistTemplateItemCreateSerializer,
        responses={201: HandoverChecklistTemplateItemSerializer},
    )
    def create(self, request, *args, **kwargs):
        write = HandoverChecklistTemplateItemCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        row = services_handover.add_template_item(
            template=write.validated_data["template"],
            key=write.validated_data["key"],
            title=write.validated_data["title"],
            sort_order=write.validated_data.get("sort_order"),
            requires_reading=write.validated_data.get("requires_reading", False),
            actor=request.user,
            request=request,
        )
        body = json_safe(HandoverChecklistTemplateItemSerializer(row).data)
        return Response(body, status=201, headers=self.get_success_headers(body))

    @extend_schema(
        tags=[STAFF_HANDOVER_TAG],
        summary="Таҳрири банд",
        request=HandoverChecklistTemplateItemUpdateSerializer,
        responses={200: HandoverChecklistTemplateItemSerializer},
    )
    def partial_update(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        write = HandoverChecklistTemplateItemUpdateSerializer(
            data=request.data, context=self.get_serializer_context(), partial=True
        )
        write.is_valid(raise_exception=True)
        row = services_handover.update_template_item(
            item=self.get_object(),
            expected_version=expected,
            changes=dict(write.validated_data),
            actor=request.user,
            request=request,
        )
        return Response(json_safe(HandoverChecklistTemplateItemSerializer(row).data))

    @extend_schema(tags=[STAFF_HANDOVER_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        services_handover.delete_template_item(
            item=self.get_object(),
            expected_version=self.get_expected_version(),
            actor=request.user,
            request=request,
        )
        return Response(status=http_status.HTTP_204_NO_CONTENT)


class WarrantyPeriodViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """``/api/v1/customers/warranty-periods/`` — давраҳои кафолат."""

    queryset = WarrantyPeriod.objects.select_related("property", "unit", "project").all()
    serializer_class = WarrantyPeriodSerializer
    detail_serializer_class = WarrantyPeriodSerializer
    audit_entity = services_warranty.PERIOD_ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["warranty_type", "property", "unit", "project"]
    ordering_fields = ["ends_at", "starts_at", "created_at"]
    ordering = ["-ends_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "create": MANAGE_WARRANTY,
        "update": MANAGE_WARRANTY,
        "partial_update": MANAGE_WARRANTY,
        "destroy": MANAGE_WARRANTY,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(
        tags=[STAFF_WARRANTY_TAG],
        request=WarrantyPeriodCreateSerializer,
        responses={201: WarrantyPeriodSerializer},
    )
    def create(self, request, *args, **kwargs):
        write = WarrantyPeriodCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        unit = None
        project = None
        if write.validated_data.get("unit") is not None:
            from apps.properties.models import Unit

            unit = (
                Unit.objects.for_company(request.company)
                .filter(pk=write.validated_data["unit"])
                .first()
            )
            if unit is None:
                raise err.ValidationError(
                    "Квартира ёфт нашуд.", details={"unit": str(write.validated_data["unit"])}
                )
        if write.validated_data.get("project") is not None:
            from apps.projects.models import Project

            project = (
                Project.objects.for_company(request.company)
                .filter(pk=write.validated_data["project"])
                .first()
            )
            if project is None:
                raise err.ValidationError(
                    "Лоиҳа ёфт нашуд.",
                    details={"project": str(write.validated_data["project"])},
                )
        row = services_warranty.create_period(
            company=request.company,
            starts_at=write.validated_data["starts_at"],
            ends_at=write.validated_data["ends_at"],
            warranty_type=write.validated_data["warranty_type"],
            property=write.validated_data.get("property"),
            unit=unit,
            project=project,
            terms=write.validated_data.get("terms", ""),
            actor=request.user,
            request=request,
        )
        body = json_safe(WarrantyPeriodSerializer(row).data)
        return Response(body, status=201, headers=self.get_success_headers(body))

    @extend_schema(tags=[STAFF_WARRANTY_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)


class CustomerWarrantyRequestViewSet(
    AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet
):
    """``/api/v1/customers/warranty-requests/`` — даъвоҳои кафолатӣ."""

    queryset = services_warranty.request_queryset()
    serializer_class = WarrantyRequestSerializer
    detail_serializer_class = WarrantyRequestSerializer
    audit_entity = services_warranty.ENTITY_TYPE
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CUSTOMER_PORTAL
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["status", "category", "customer", "property"]
    search_fields = ["request_number"]
    ordering_fields = ["created_at", "status"]
    ordering = ["-created_at"]
    required_permissions = {
        "list": VIEW_PERMISSION,
        "retrieve": VIEW_PERMISSION,
        "history": VIEW_PERMISSION,
        "create": MANAGE_WARRANTY,
        "update": MANAGE_WARRANTY,
        "partial_update": MANAGE_WARRANTY,
        "destroy": MANAGE_WARRANTY,
        "transition": MANAGE_WARRANTY,
        "default": _PERMISSION_DENY_ALL,
    }

    @extend_schema(
        tags=[STAFF_WARRANTY_TAG],
        request=WarrantyRequestCreateSerializer,
        responses={201: WarrantyRequestSerializer},
    )
    @idempotent("customer_warranty_create", required=False)
    def create(self, request, *args, **kwargs):
        write = WarrantyRequestCreateSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        row = services_warranty.create_request(
            company=request.company,
            customer=write.validated_data["customer"],
            property=write.validated_data["property"],
            description=write.validated_data["description"],
            category=write.validated_data["category"],
            location_note=write.validated_data.get("location_note", ""),
            preferred_contact=write.validated_data.get("preferred_contact", ""),
            actor=request.user,
            allow_expired=write.validated_data.get("allow_expired", False),
            request=request,
        )
        body = json_safe(WarrantyRequestSerializer(row).data)
        return Response(body, status=201, headers=self.get_success_headers(body))

    @extend_schema(tags=[STAFF_WARRANTY_TAG], responses={204: None})
    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)

    @extend_schema(
        tags=[STAFF_WARRANTY_TAG],
        summary="Гузариши ҳолати даъвои кафолатӣ",
        request=WarrantyTransitionSerializer,
        responses={200: WarrantyRequestSerializer},
    )
    @action(detail=True, methods=["post"], url_path="transition")
    def transition(self, request, pk=None):
        payload = WarrantyTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        row = services_warranty.transition_request(
            row=self.get_object(),
            to_status=payload.validated_data["to_status"],
            expected_version=payload.validated_data["expected_version"],
            actor=request.user,
            reason=payload.validated_data.get("reason", ""),
            scheduled_at=payload.validated_data.get("scheduled_at"),
            create_internal_defect=payload.validated_data.get("create_internal_defect", False),
            request=request,
        )
        return Response(json_safe(WarrantyRequestSerializer(row).data))

    @extend_schema(
        tags=[STAFF_WARRANTY_TAG],
        summary="Таърихи ҳолати даъво",
        responses={200: WarrantyStatusHistorySerializer(many=True)},
    )
    @action(detail=True, methods=["get"], url_path="history")
    def history(self, request, pk=None):
        rows = self.get_object().status_history.all().order_by("created_at")
        return Response(WarrantyStatusHistorySerializer(rows, many=True).data)


__all__ = [
    "MANAGE_HANDOVER",
    "MANAGE_WARRANTY",
    "STAFF_HANDOVER_TAG",
    "STAFF_WARRANTY_TAG",
    "CustomerHandoverViewSet",
    "CustomerWarrantyRequestViewSet",
    "HandoverChecklistTemplateItemViewSet",
    "HandoverChecklistTemplateViewSet",
    "PortalHandoverPolicyViewSet",
    "WarrantyPeriodViewSet",
]
