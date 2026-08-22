"""Serializer-ҳои вазифаҳои сохтмон (Phase 5.3).

Се қоидаи ҳатмии ин файл:

1. **``status`` дар serializer-и НАВИШТ УМУМАН НЕСТ.** Ҳолат танҳо аз
   ``POST .../transition/`` мегузарад. Агар он дар serializer-и навишт мебуд,
   як ``PATCH``-и «таҳрири сарлавҳа» метавонист вазифаро бе матритса, бе
   сабаб, бе таърих ва бе санҷиши рӯйхат хотима диҳад — яъне тамоми қабати
   гузариш бемаъно мешуд.
2. **FK-ҳои домен бо tenant МАҲДУДанд** (``TenantPrimaryKeyRelatedField``):
   ID-и ширкати дигар умуман дар queryset нест, бинобар ин он ҳамон хатои
   «вуҷуд надорад»-ро мегирад, ки ID-и қалбакӣ — ҳеҷ маълумот берун
   намеравад. Барои ``User`` баръакс: он tenant-owned нест, бинобар ин
   санҷиши узвият дар қабати service аст ва коди ошкорои
   ``cross_tenant_reference`` медиҳад.
3. **``expected_version`` дар ин ҷо ТАНҲО барои схема эълон мешавад.** Қимати
   воқеӣ бо ``parse_expected_version`` пеш аз serializer хонда мешавад, то
   набудани он коди устувори ``expected_version_required`` диҳад, на хатои
   умумии майдон.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from rest_framework import serializers

from apps.accounts.models import User
from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
    UserNameField,
)
from apps.files.models import FileObject
from apps.projects.models import Project

from . import services_task
from .models import ConstructionLocation, ConstructionStatusHistory, WorkBreakdownNode
from .models_task import (
    MAX_COMMENT_LENGTH,
    ConstructionTask,
    ConstructionTaskAssignee,
    ConstructionTaskAttachment,
    ConstructionTaskChecklistItem,
    ConstructionTaskComment,
    TaskFollower,
)

#: DRF огоҳӣ медиҳад, агар ҳудуди ``DecimalField`` ``int`` бошад — муқоисаи
#: ``Decimal`` бо ``float``-и ҳосилшуда метавонад дар канор нодуруст шавад.
ZERO = Decimal("0")
HUNDRED = Decimal("100")


# =============================================================================
# Хониш
# =============================================================================
class TaskChecklistItemSerializer(serializers.ModelSerializer):
    completed_by_name = UserNameField(source="completed_by")

    class Meta:
        model = ConstructionTaskChecklistItem
        fields = [
            "id",
            "position",
            "text",
            "is_required",
            "is_completed",
            "completed_by",
            "completed_by_name",
            "completed_at",
            "evidence",
            "note",
            "created_at",
        ]
        read_only_fields = fields


class TaskAssigneeSerializer(serializers.ModelSerializer):
    user_name = UserNameField(source="user")

    class Meta:
        model = ConstructionTaskAssignee
        fields = ["id", "user", "user_name", "assigned_by", "assigned_at", "note"]
        read_only_fields = fields


class TaskFollowerSerializer(serializers.ModelSerializer):
    user_name = UserNameField(source="user")

    class Meta:
        model = TaskFollower
        fields = ["id", "user", "user_name", "added_by", "created_at"]
        read_only_fields = fields


class TaskCommentSerializer(serializers.ModelSerializer):
    author_name = UserNameField(source="author")

    class Meta:
        model = ConstructionTaskComment
        fields = [
            "id",
            "task",
            "author",
            "author_name",
            "body",
            "is_edited",
            "edited_at",
            "created_at",
        ]
        read_only_fields = fields


class TaskAttachmentSerializer(serializers.ModelSerializer):
    """Замима бо метаданныеи файл — БЕ ``object_key``.

    Калиди объект роҳи дохилии storage аст ва берун додани он ба клиент чизе
    намедиҳад, ҷуз харитаи сохтори bucket. Боркашӣ танҳо тавассути URL-и
    имзошудаи кӯтоҳумр меравад.
    """

    filename = serializers.CharField(source="file.original_filename", read_only=True, default="")
    content_type = serializers.CharField(source="file.content_type", read_only=True, default="")
    size = serializers.IntegerField(source="file.size", read_only=True, default=0)
    file_status = serializers.CharField(source="file.status", read_only=True, default="")
    uploaded_by_name = UserNameField(source="uploaded_by")

    class Meta:
        model = ConstructionTaskAttachment
        fields = [
            "id",
            "task",
            "file",
            "filename",
            "content_type",
            "size",
            "file_status",
            "kind",
            "caption",
            "uploaded_by",
            "uploaded_by_name",
            "created_at",
        ]
        read_only_fields = fields


class TaskHistorySerializer(serializers.ModelSerializer):
    changed_by_name = UserNameField(source="changed_by")

    class Meta:
        model = ConstructionStatusHistory
        fields = [
            "id",
            "entity_type",
            "entity_id",
            "from_status",
            "to_status",
            "reason",
            "changed_by",
            "changed_by_name",
            "occurred_at",
            "metadata",
        ]
        read_only_fields = fields


class TaskAllowedTransitionSerializer(serializers.Serializer):
    """Як гузариши имконпазир бо талаботи он — барои UI."""

    to_status = serializers.CharField()
    requires_reason = serializers.BooleanField()
    required_permission = serializers.CharField(allow_blank=True)
    is_reopen = serializers.BooleanField()


_TASK_READ_FIELDS = [
    "id",
    "project",
    "wbs_node",
    "location",
    "title",
    "description",
    "status",
    "priority",
    "planned_start_date",
    "planned_end_date",
    "actual_start_date",
    "actual_end_date",
    "progress_percent",
    "responsible_user",
    "estimated_hours",
    "blocked_reason",
    "cancel_reason",
    "started_at",
    "completed_at",
    "completed_by",
    "verified_at",
    "verified_by",
    "archived_at",
    "created_at",
    "updated_at",
    "row_version",
]


class ConstructionTaskListSerializer(serializers.ModelSerializer):
    """Сатри ҷадвал — сабук, вале бо матни намоиши барои ҷадвал зарурӣ.

    ``*_name``/``*_title`` аз сатрҳои аллакай ``select_related``-шуда меоянд,
    бинобар ин ҳеҷ дархости иловагӣ намеорад; бе онҳо frontend барои ҳар сатр
    UUID нишон медод ё дархости алоҳида мефиристод (N+1).
    """

    project_name = serializers.CharField(source="project.name", read_only=True, default="")
    wbs_node_code = serializers.CharField(source="wbs_node.code", read_only=True, default="")
    location_label = serializers.CharField(source="location.label", read_only=True, default="")
    responsible_user_name = UserNameField(source="responsible_user")

    class Meta:
        model = ConstructionTask
        fields = [
            "id",
            "project",
            "project_name",
            "wbs_node",
            "wbs_node_code",
            "location",
            "location_label",
            "title",
            "status",
            "priority",
            "planned_start_date",
            "planned_end_date",
            "progress_percent",
            "responsible_user",
            "responsible_user_name",
            "archived_at",
            "created_at",
            "row_version",
        ]
        read_only_fields = fields


class ConstructionTaskSerializer(serializers.ModelSerializer):
    """Намоиши пурра. Ҳама чиз read-only — навиштан танҳо аз service меравад."""

    responsible_user_name = UserNameField(source="responsible_user")
    checklist_items = TaskChecklistItemSerializer(many=True, read_only=True)
    task_assignees = TaskAssigneeSerializer(many=True, read_only=True)
    predecessor_ids = serializers.SerializerMethodField()
    allowed_transitions = serializers.SerializerMethodField()

    class Meta:
        model = ConstructionTask
        fields = [
            *_TASK_READ_FIELDS,
            "responsible_user_name",
            "checklist_items",
            "task_assignees",
            "predecessor_ids",
            "allowed_transitions",
        ]
        read_only_fields = fields

    def get_predecessor_ids(self, obj: ConstructionTask) -> list[str]:
        return [str(pk) for pk in obj.predecessors.values_list("id", flat=True)]

    def get_allowed_transitions(self, obj: ConstructionTask) -> list[dict[str, Any]]:
        return services_task.allowed_transitions_detail(obj.status)


# =============================================================================
# Навишт
# =============================================================================
class ConstructionTaskCreateSerializer(serializers.Serializer):
    """Сохтани вазифа. ``status`` НЕСТ — вазифаи нав ҳамеша ``draft`` аст."""

    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    wbs_node = ProjectScopedPrimaryKeyRelatedField(
        WorkBreakdownNode, project_field="project_id", required=False, allow_null=True
    )
    location = ProjectScopedPrimaryKeyRelatedField(
        ConstructionLocation, project_field="project_id", required=False, allow_null=True
    )
    title = serializers.CharField(max_length=255)
    description = serializers.CharField(
        max_length=MAX_COMMENT_LENGTH, required=False, allow_blank=True
    )
    priority = serializers.ChoiceField(
        choices=ConstructionTask.Priority.choices,
        required=False,
        default=ConstructionTask.Priority.NORMAL,
    )
    planned_start_date = serializers.DateField(required=False, allow_null=True)
    planned_end_date = serializers.DateField(required=False, allow_null=True)
    #: Соат ҳамеша ``Decimal`` — ҳисоби меҳнат бо ``float`` такроршаванда нест.
    estimated_hours = serializers.DecimalField(
        max_digits=8, decimal_places=2, min_value=ZERO, required=False, allow_null=True
    )
    responsible_user = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), required=False, allow_null=True
    )
    #: Қоидаи №2-и docstring: вазифаи ширкати дигар умуман дар queryset нест,
    #: бинобар ин ҳамон хатои «вуҷуд надорад»-ро мегирад, ки UUID-и қалбакӣ.
    #: Бе ин маҳдудият коди хато фарқ мекард (404 ``construction_wrong_tenant``
    #: дар муқобили 400 ``validation_error``) ва ҳамин фарқ оракули мавҷудият
    #: месохт — «ин ID дар система ҳаст, вале аз они шумо нест».
    predecessors = ProjectScopedPrimaryKeyRelatedField(
        ConstructionTask, project_field="project_id", many=True, required=False
    )


class ConstructionTaskUpdateSerializer(serializers.Serializer):
    """``PATCH``-и майдонҳои маълумотӣ.

    ``PUT`` қасдан вуҷуд надорад: навсозии пурра маънои «ҳамаи майдонҳоро
    фиристед»-ро медод ва майдонҳои танҳо аз action тағйирёбандаро
    (``status``, ``responsible_user``) ба payload-и клиент мекашид.
    """

    expected_version = serializers.IntegerField(min_value=0, required=False)
    title = serializers.CharField(max_length=255, required=False)
    description = serializers.CharField(
        max_length=MAX_COMMENT_LENGTH, required=False, allow_blank=True
    )
    priority = serializers.ChoiceField(choices=ConstructionTask.Priority.choices, required=False)
    planned_start_date = serializers.DateField(required=False, allow_null=True)
    planned_end_date = serializers.DateField(required=False, allow_null=True)
    actual_start_date = serializers.DateField(required=False, allow_null=True)
    actual_end_date = serializers.DateField(required=False, allow_null=True)
    progress_percent = serializers.DecimalField(
        max_digits=5, decimal_places=2, min_value=ZERO, max_value=HUNDRED, required=False
    )
    estimated_hours = serializers.DecimalField(
        max_digits=8, decimal_places=2, min_value=ZERO, required=False, allow_null=True
    )
    wbs_node = ProjectScopedPrimaryKeyRelatedField(
        WorkBreakdownNode, project_field="project_id", required=False, allow_null=True
    )
    location = ProjectScopedPrimaryKeyRelatedField(
        ConstructionLocation, project_field="project_id", required=False, allow_null=True
    )
    #: Ҳамон сабаби ``ConstructionTaskCreateSerializer.predecessors``.
    predecessors = ProjectScopedPrimaryKeyRelatedField(
        ConstructionTask, project_field="project_id", many=True, required=False
    )


class TaskTransitionSerializer(serializers.Serializer):
    """Гузариши ҳолат. Матритса дар service аст — ин ҷо танҳо шакли payload."""

    expected_version = serializers.IntegerField(min_value=0, required=False)
    to_status = serializers.ChoiceField(choices=ConstructionTask.Status.choices)
    reason = serializers.CharField(max_length=MAX_COMMENT_LENGTH, required=False, allow_blank=True)
    progress_percent = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        min_value=ZERO,
        max_value=HUNDRED,
        required=False,
        allow_null=True,
    )


class TaskAssignSerializer(serializers.Serializer):
    """Таъини масъул ва бригада. Ҳарду рӯйхат ошкоро ИВАЗ мешаванд."""

    expected_version = serializers.IntegerField(min_value=0, required=False)
    responsible_user = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), required=False, allow_null=True
    )
    assignees = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), many=True, required=False
    )
    note = serializers.CharField(max_length=255, required=False, allow_blank=True)


class ChecklistItemCreateSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0, required=False)
    text = serializers.CharField(max_length=500)
    is_required = serializers.BooleanField(required=False, default=False)
    position = serializers.IntegerField(min_value=0, required=False, allow_null=True)


class ChecklistItemCompleteSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0, required=False)
    evidence = TenantPrimaryKeyRelatedField(FileObject, required=False, allow_null=True)
    note = serializers.CharField(max_length=500, required=False, allow_blank=True)


class TaskCommentCreateSerializer(serializers.Serializer):
    """Шарҳ БЕ ``expected_version`` — сабаб дар ``services_task.add_comment``."""

    body = serializers.CharField(max_length=MAX_COMMENT_LENGTH)


class TaskFollowSerializer(serializers.Serializer):
    user = serializers.PrimaryKeyRelatedField(queryset=User.objects.all())


class TaskAttachmentCreateSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=ConstructionTaskAttachment.Kind.choices)
    filename = serializers.CharField(max_length=255)
    content_type = serializers.CharField(max_length=120)
    size = serializers.IntegerField(min_value=1)
    caption = serializers.CharField(max_length=300, required=False, allow_blank=True)


class TaskAttachmentCompleteSerializer(serializers.Serializer):
    checksum = serializers.CharField(max_length=128, required=False, allow_blank=True)


class TaskAttachmentUploadSerializer(serializers.Serializer):
    """Ҷавоби оғози боркунӣ: сатри замима + маълумоти presigned PUT."""

    attachment = TaskAttachmentSerializer()
    upload = serializers.DictField()


class TaskDownloadUrlSerializer(serializers.Serializer):
    url = serializers.CharField()
    expires_in = serializers.IntegerField()


class TaskArchiveSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0, required=False)
    reason = serializers.CharField(max_length=MAX_COMMENT_LENGTH, required=False, allow_blank=True)
