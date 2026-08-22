"""Serializer-ҳои мизи кории КОРМАНД — супоридан ва кафолат (Phase 9.8).

Ин ҷо ``ModelSerializer`` иҷозат дода мешавад: гиранда корманди дорои
``customers.manage_handover``/``manage_warranty`` аст ва майдонҳои хидматӣ
(``note``, ``blockers_snapshot``, ``construction_defect``) маҳз ба ӯ лозим
доранд. Сарҳади муштарӣ файли ҶУДОГОНА дорад
(``serializers_portal_handover``) — ҳамон қарордоди 9.3–9.7.

*** ЧАРО ҲОЛАТ ДАР WRITE SERIALIZER НЕСТ ***

``status``, ``handover_number``, ``accepted_at``, ``completed_at`` ва
``blockers_snapshot`` ҳама аз сервис меоянд. Дар serializer навишташаванда
буданашон маънои онро дошт, ки як ``PATCH`` метавонад матритсаи гузариш ва
дарвозаи §63-ро давр занад.
"""

from __future__ import annotations

from rest_framework import serializers

from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
)
from apps.files.models import FileObject
from apps.projects.models import Project

from .models_customer import CustomerProfile
from .models_handover import (
    HandoverAcceptance,
    HandoverAppointment,
    HandoverChecklist,
    HandoverChecklistItem,
    HandoverChecklistItemResult,
    HandoverChecklistTemplate,
    HandoverChecklistTemplateItem,
    HandoverDefect,
    HandoverDefectReporter,
    HandoverDocument,
    HandoverDocumentType,
    HandoverStatus,
    PortalHandoverPolicy,
    PropertyHandover,
)
from .models_property import CustomerProperty
from .models_warranty import (
    WarrantyPeriod,
    WarrantyRequest,
    WarrantyRequestCategory,
    WarrantyRequestStatus,
    WarrantyStatusHistory,
    WarrantyType,
)
from .serializers_portal_request import PlainTextField

_AUDIT_FIELDS = ["archived_at", "created_at", "updated_at", "row_version"]


# =============================================================================
# Супоридан
# =============================================================================
class HandoverAppointmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = HandoverAppointment
        fields = [
            "id",
            "handover",
            "scheduled_at",
            "location",
            "staff",
            "status",
            "note",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class HandoverChecklistItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = HandoverChecklistItem
        fields = [
            "id",
            "checklist",
            "key",
            "title",
            "sort_order",
            "result",
            "requires_reading",
            "reading_value",
            "note",
            "checked_by",
            "checked_at",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class HandoverChecklistSerializer(serializers.ModelSerializer):
    items = HandoverChecklistItemSerializer(many=True, read_only=True)
    #: ``missing`` | ``empty`` | ``ready`` — ниг. ``services_handover``.
    #:
    #: 【ЧАРО МАЙДОНИ ҶУДО】«Шаблон набуд» ва «шаблон буд, вале холӣ» ҳарду
    #: ``items: []`` медиҳанд, вале ду камбудии ГУНОГУНанд ва ду амали
    #: гуногун мехоҳанд. Бе ин майдон UI маҷбур мешуд аз рӯи ``template_name``
    #: тахмин кунад — мантиқи сервер дар ду ҷой такрор мешуд.
    template_state = serializers.SerializerMethodField()

    class Meta:
        model = HandoverChecklist
        fields = [
            "id",
            "handover",
            "template",
            "template_name",
            "template_state",
            "completed_at",
            "items",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_template_state(self, obj: HandoverChecklist) -> str:
        from . import services_handover

        return services_handover.checklist_template_state(obj)


class HandoverChecklistMissingSerializer(serializers.Serializer):
    """Ҷавоби ``GET …/checklist/``, вақте рӯйхат ҳанӯз сохта НАШУДААСТ.

    Ин ҳолати ОДДИИ кор аст, на хато — бинобар ин 200, на 404. Вале ҷавоб
    бояд ба корманд ПЕШАКӢ гӯяд, ки пахши «Сохтан» чӣ медиҳад: рӯйхати воқеӣ
    ё боз ҳам холӣ. Маҳз набудани ин маълумот камбудии аслиро пинҳон мекард.
    """

    detail = serializers.CharField(allow_null=True, default=None)
    items: serializers.ListField = serializers.ListField(child=serializers.DictField())
    template_state = serializers.CharField()
    template = serializers.UUIDField(allow_null=True)
    template_name = serializers.CharField(allow_blank=True)


# --- идораи шаблон -----------------------------------------------------------
class HandoverChecklistTemplateItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = HandoverChecklistTemplateItem
        fields = [
            "id",
            "template",
            "key",
            "title",
            "sort_order",
            "requires_reading",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class HandoverChecklistTemplateSerializer(serializers.ModelSerializer):
    items = serializers.SerializerMethodField()
    items_count = serializers.SerializerMethodField()
    project_name = serializers.CharField(source="project.name", default="", read_only=True)

    class Meta:
        model = HandoverChecklistTemplate
        fields = [
            "id",
            "name",
            "code",
            "description",
            "project",
            "project_name",
            "is_default",
            "is_active",
            "items",
            "items_count",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_items(self, obj: HandoverChecklistTemplate) -> list[dict]:
        from . import services_handover

        serializer = HandoverChecklistTemplateItemSerializer(
            services_handover.template_items(obj), many=True
        )
        # `many=True` рӯйхат медиҳад; `.data` бо навъ `ReturnDict` эълон
        # шудааст ва stub-и DRF ин ҳолатро фарқ намекунад.
        return list(serializer.data)

    def get_items_count(self, obj: HandoverChecklistTemplate) -> int:
        from . import services_handover

        return services_handover.template_items(obj).count()


class HandoverChecklistTemplateCreateSerializer(serializers.Serializer):
    name = PlainTextField(max_length=255)
    code = serializers.RegexField(r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$", max_length=64)
    description = PlainTextField(required=False, allow_blank=True, default="", max_length=4000)
    #: ``null`` = доираи ШИРКАТ (шаблони умумӣ). ``ProjectScoped…``
    #: лоиҳаи берун аз ДОИРАИ корбарро — ва инчунин лоиҳаи ширкати бегонаро —
    #: ҳамчун «ёфт нашуд» рад мекунад.
    project = ProjectScopedPrimaryKeyRelatedField(
        Project, project_field="id", required=False, allow_null=True, default=None
    )
    is_default = serializers.BooleanField(required=False, default=False)
    is_active = serializers.BooleanField(required=False, default=True)


class HandoverChecklistTemplateUpdateSerializer(serializers.Serializer):
    """``PATCH`` — ҳар майдон ИХТИЁРӢ; ``expected_version`` ҷудо хонда мешавад."""

    name = PlainTextField(required=False, max_length=255)
    code = serializers.RegexField(
        r"^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$", required=False, max_length=64
    )
    description = PlainTextField(required=False, allow_blank=True, max_length=4000)
    project = ProjectScopedPrimaryKeyRelatedField(
        Project, project_field="id", required=False, allow_null=True
    )
    is_default = serializers.BooleanField(required=False)
    is_active = serializers.BooleanField(required=False)


class HandoverChecklistTemplateItemCreateSerializer(serializers.Serializer):
    template = TenantPrimaryKeyRelatedField(HandoverChecklistTemplate)
    key = serializers.RegexField(r"^[a-z0-9][a-z0-9_]{0,63}$", max_length=64)
    title = PlainTextField(max_length=255)
    #: Бе қимат банд ба ОХИР меафтад (ниг. ``add_template_item``).
    sort_order = serializers.IntegerField(
        required=False, allow_null=True, default=None, min_value=0, max_value=32767
    )
    requires_reading = serializers.BooleanField(required=False, default=False)


class HandoverChecklistTemplateItemUpdateSerializer(serializers.Serializer):
    key = serializers.RegexField(r"^[a-z0-9][a-z0-9_]{0,63}$", required=False, max_length=64)
    title = PlainTextField(required=False, max_length=255)
    sort_order = serializers.IntegerField(required=False, min_value=0, max_value=32767)
    requires_reading = serializers.BooleanField(required=False)


class HandoverChecklistTemplateReorderItemSerializer(serializers.Serializer):
    item = serializers.UUIDField()
    sort_order = serializers.IntegerField(min_value=0, max_value=32767)
    expected_version = serializers.IntegerField(min_value=0)


class HandoverChecklistTemplateReorderSerializer(serializers.Serializer):
    """Ҳамон қарордоди ``FloorReorderSerializer`` — ҳар сатр version-и ХУД дорад.

    Шаблон дар БАДАН нест: ин action-и ``detail=True`` аст ва шаблон аз URL
    гирифта мешавад. Маҳз ҳамин ҷои шаблонро дар сарҳади tenant дуруст
    мегузорад — шаблони ширкати бегона ба ``get_object`` намерасад ва 404
    мегирад, на 400 (``TenantPrimaryKeyRelatedField`` дар бадан 400 медод).
    """

    items = serializers.ListField(
        child=HandoverChecklistTemplateReorderItemSerializer(), min_length=1, max_length=200
    )


class HandoverDefectSerializer(serializers.ModelSerializer):
    class Meta:
        model = HandoverDefect
        fields = [
            "id",
            "handover",
            "checklist_item",
            "construction_defect",
            "title",
            "description",
            "reported_by_kind",
            "status_cache",
            "resolved_at",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class HandoverDocumentSerializer(serializers.ModelSerializer):
    file_name = serializers.CharField(source="file.original_filename", read_only=True, default="")

    class Meta:
        model = HandoverDocument
        fields = [
            "id",
            "handover",
            "file",
            "file_name",
            "document_type",
            "visibility",
            "title",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class HandoverAcceptanceSerializer(serializers.ModelSerializer):
    class Meta:
        model = HandoverAcceptance
        fields = [
            "id",
            "handover",
            "accepted_by_customer",
            "accepted_by_customer_at",
            "accepted_by_customer_user",
            "accepted_by_staff",
            "accepted_by_staff_at",
            "accepted_by_staff_user",
            "signed_document",
            "note",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class PropertyHandoverSerializer(serializers.ModelSerializer):
    customer_number = serializers.CharField(
        source="customer.customer_number", read_only=True, default=""
    )
    unit_number = serializers.CharField(source="property.unit.number", read_only=True, default="")

    class Meta:
        model = PropertyHandover
        fields = [
            "id",
            "customer",
            "customer_number",
            "property",
            "unit_number",
            "handover_number",
            "status",
            "readiness_checked_at",
            "blockers_snapshot",
            "accepted_at",
            "completed_at",
            "cancel_reason",
            "note",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class PropertyHandoverCreateSerializer(serializers.Serializer):
    property = TenantPrimaryKeyRelatedField(CustomerProperty)
    note = serializers.CharField(required=False, allow_blank=True, default="")


class PropertyHandoverUpdateSerializer(serializers.ModelSerializer):
    """Танҳо ``note`` таҳрир мешавад — ҳама чизи дигар аз сервис меояд."""

    class Meta:
        model = PropertyHandover
        fields = ["note"]


class HandoverTransitionSerializer(serializers.Serializer):
    to_status = serializers.ChoiceField(choices=HandoverStatus.choices)
    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="", max_length=255)


class HandoverScheduleSerializer(serializers.Serializer):
    scheduled_at = serializers.DateTimeField()
    expected_version = serializers.IntegerField(min_value=0)
    location = serializers.CharField(required=False, allow_blank=True, default="", max_length=255)
    staff = serializers.UUIDField(required=False, allow_null=True, default=None)
    note = serializers.CharField(required=False, allow_blank=True, default="", max_length=500)


class HandoverAcceptStaffSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    signed_document = TenantPrimaryKeyRelatedField(
        FileObject, required=False, allow_null=True, default=None
    )
    note = serializers.CharField(required=False, allow_blank=True, default="", max_length=500)


class HandoverChecklistCreateSerializer(serializers.Serializer):
    template = TenantPrimaryKeyRelatedField(
        HandoverChecklistTemplate, required=False, allow_null=True, default=None
    )


class HandoverChecklistItemUpdateSerializer(serializers.Serializer):
    item = TenantPrimaryKeyRelatedField(HandoverChecklistItem)
    result = serializers.ChoiceField(choices=HandoverChecklistItemResult.choices)
    reading_value = serializers.CharField(
        required=False, allow_blank=True, default="", max_length=64
    )
    note = serializers.CharField(required=False, allow_blank=True, default="", max_length=500)


class HandoverDefectCreateSerializer(serializers.Serializer):
    title = PlainTextField(max_length=255)
    description = PlainTextField(required=False, allow_blank=True, default="", max_length=4000)
    checklist_item = TenantPrimaryKeyRelatedField(
        HandoverChecklistItem, required=False, allow_null=True, default=None
    )
    reported_by_kind = serializers.ChoiceField(
        choices=HandoverDefectReporter.choices, default=HandoverDefectReporter.STAFF
    )
    severity = serializers.CharField(required=False, default="medium", max_length=16)


class HandoverDocumentCreateSerializer(serializers.Serializer):
    file = TenantPrimaryKeyRelatedField(FileObject)
    document_type = serializers.ChoiceField(
        choices=HandoverDocumentType.choices, default=HandoverDocumentType.OTHER
    )
    visibility = serializers.CharField(default="internal", max_length=20)
    title = serializers.CharField(required=False, allow_blank=True, default="", max_length=255)


class HandoverReadinessBlockerSerializer(serializers.Serializer):
    code = serializers.CharField()
    message = serializers.CharField()


class HandoverReadinessSerializer(serializers.Serializer):
    ready = serializers.BooleanField()
    blockers = HandoverReadinessBlockerSerializer(many=True)
    warnings = HandoverReadinessBlockerSerializer(many=True)


class PortalHandoverPolicySerializer(serializers.ModelSerializer):
    """Сиёсати супоридани ШИРКАТ — singleton-и хониш/навишт (``handover-policy/``).

    *** ЧАРО МАЙДОНҲО ОШКОРО ЭЪЛОН МЕШАВАНД ***

    То ин мавҷ ин serializer ҳеҷ view надошт ва ``ModelSerializer``-и холӣ
    кофӣ буд. Ҳоло ӯ ДАРВОЗАИ навишт аст, ва ҳудуди модел дар БАЗА мемонад:
    ``ck_portal_handover_policy_threshold`` (<=100) ва
    ``ck_portal_handover_policy_warranty_months`` (>=1). Бе эълони ошкор
    ``PositiveSmallIntegerField`` то 32767-ро мегузаронд, constraint-и
    PostgreSQL ``IntegrityError`` мепартофт ва корбар ба ҷои «фоиз аз 100
    зиёд шуда наметавонад» хатои 500 мегирифт.

    ``warranty_type`` дар модел ``choices`` НАДОРАД (сатри озод бо пешфарзи
    ``other``). Дар хониш ин мушкил набуд, вале дарвозаи навишт бе луғати
    баста ба ``create_period`` навъи бегона мефиристод — бинобар ин ин ҷо
    ``ChoiceField``-и ``WarrantyType`` меистад.
    """

    progress_threshold_percent = serializers.IntegerField(
        min_value=0,
        max_value=100,
        required=False,
        error_messages={
            "max_value": "Ҳадди омодагӣ фоиз аст — аз 100 зиёд буда наметавонад.",
            "min_value": "Ҳадди омодагӣ манфӣ буда наметавонад.",
        },
    )
    warranty_months = serializers.IntegerField(
        min_value=1,
        # 32767 — сақфи ХУДИ ``PositiveSmallIntegerField``, на маҳдудияти нав:
        # рақами калонтар ба ҷои хатои фаҳмо ``DataError`` медод.
        max_value=32767,
        required=False,
        error_messages={
            "min_value": (
                "Кафолати сифр-моҳа маънои надорад: онро бо "
                "«Оғози худкори кафолат»-и хомӯш ифода кунед."
            ),
        },
    )
    warranty_type = serializers.ChoiceField(choices=WarrantyType.choices, required=False)

    class Meta:
        model = PortalHandoverPolicy
        fields = [
            "id",
            "payment_policy",
            "progress_threshold_percent",
            "require_contract_documents",
            "block_on_open_defects",
            "auto_start_warranty",
            "warranty_months",
            "warranty_type",
            "warranty_terms",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", *_AUDIT_FIELDS]


# =============================================================================
# Кафолат
# =============================================================================
class WarrantyPeriodSerializer(serializers.ModelSerializer):
    class Meta:
        model = WarrantyPeriod
        fields = [
            "id",
            "property",
            "unit",
            "project",
            "warranty_type",
            "starts_at",
            "ends_at",
            "terms",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", *_AUDIT_FIELDS]


class WarrantyPeriodCreateSerializer(serializers.Serializer):
    warranty_type = serializers.ChoiceField(
        choices=WarrantyType.choices, default=WarrantyType.OTHER
    )
    starts_at = serializers.DateField()
    ends_at = serializers.DateField()
    terms = serializers.CharField(required=False, allow_blank=True, default="")
    property = TenantPrimaryKeyRelatedField(
        CustomerProperty, required=False, allow_null=True, default=None
    )
    unit = serializers.UUIDField(required=False, allow_null=True, default=None)
    project = serializers.UUIDField(required=False, allow_null=True, default=None)


class WarrantyStatusHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = WarrantyStatusHistory
        fields = ["id", "request", "from_status", "to_status", "reason", "actor", "created_at"]
        read_only_fields = fields


class WarrantyRequestSerializer(serializers.ModelSerializer):
    customer_number = serializers.CharField(
        source="customer.customer_number", read_only=True, default=""
    )
    unit_number = serializers.CharField(source="property.unit.number", read_only=True, default="")

    class Meta:
        model = WarrantyRequest
        fields = [
            "id",
            "customer",
            "customer_number",
            "property",
            "unit_number",
            "request_number",
            "category",
            "description",
            "location_note",
            "preferred_contact",
            "status",
            "reject_reason",
            "scheduled_at",
            "resolved_at",
            "construction_defect",
            "warranty_period",
            "accepted_after_expiry",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class WarrantyRequestCreateSerializer(serializers.Serializer):
    customer = TenantPrimaryKeyRelatedField(CustomerProfile)
    property = TenantPrimaryKeyRelatedField(CustomerProperty)
    category = serializers.ChoiceField(
        choices=WarrantyRequestCategory.choices, default=WarrantyRequestCategory.OTHER
    )
    description = PlainTextField(max_length=4000)
    location_note = PlainTextField(required=False, allow_blank=True, default="", max_length=255)
    preferred_contact = PlainTextField(required=False, allow_blank=True, default="", max_length=255)
    #: Қарори ОШКОРИ ширкат: даъворо баъди мӯҳлат ҳам қабул кунем.
    allow_expired = serializers.BooleanField(required=False, default=False)


class WarrantyTransitionSerializer(serializers.Serializer):
    to_status = serializers.ChoiceField(choices=WarrantyRequestStatus.choices)
    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="", max_length=500)
    scheduled_at = serializers.DateTimeField(required=False, allow_null=True, default=None)
    create_internal_defect = serializers.BooleanField(required=False, default=False)


class CustomerTimelineRowSerializer(serializers.Serializer):
    """Як сатри timeline-и корманд (§77)."""

    kind = serializers.CharField()
    at = serializers.DateTimeField()
    title = serializers.CharField(allow_blank=True)
    reference = serializers.CharField(allow_blank=True)
    status = serializers.CharField(allow_blank=True)
    entity_id = serializers.UUIDField()


__all__ = [
    "CustomerTimelineRowSerializer",
    "HandoverAcceptStaffSerializer",
    "HandoverAcceptanceSerializer",
    "HandoverAppointmentSerializer",
    "HandoverChecklistCreateSerializer",
    "HandoverChecklistItemSerializer",
    "HandoverChecklistItemUpdateSerializer",
    "HandoverChecklistSerializer",
    "HandoverDefectCreateSerializer",
    "HandoverDefectSerializer",
    "HandoverDocumentCreateSerializer",
    "HandoverDocumentSerializer",
    "HandoverReadinessSerializer",
    "HandoverScheduleSerializer",
    "HandoverTransitionSerializer",
    "PortalHandoverPolicySerializer",
    "PropertyHandoverCreateSerializer",
    "PropertyHandoverSerializer",
    "PropertyHandoverUpdateSerializer",
    "WarrantyPeriodCreateSerializer",
    "WarrantyPeriodSerializer",
    "WarrantyRequestCreateSerializer",
    "WarrantyRequestSerializer",
    "WarrantyStatusHistorySerializer",
    "WarrantyTransitionSerializer",
]
