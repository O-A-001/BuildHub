"""Serializer-ҳои ПОРТАЛ барои супоридан, кафолат ва сарлавҳа (9.8–9.9).

Ҳамон қарордоди ``serializers_portal_request``: ин ҷо ``ModelSerializer``
ИСТИФОДА НАМЕШАВАД. Ҳар майдон дастӣ навишта мешавад ва сатрро функсияи
``build_*`` месозад — то майдони нави модел ХУДКОР ба сарҳади муштарӣ
наафтад (§75). Маҳз ``ModelSerializer``-и «қулай» роҳи маъмултарини ихроҷи
ёддошти дохилист.
"""

from __future__ import annotations

from typing import Any

from rest_framework import serializers

from .serializers_portal_request import PlainTextField

__all__ = [
    "PortalDashboardSerializer",
    "PortalHandoverAcceptSerializer",
    "PortalHandoverDetailSerializer",
    "PortalHandoverDocumentSerializer",
    "PortalHandoverListSerializer",
    "PortalWarrantyEvidenceCreateSerializer",
    "PortalWarrantyPeriodSerializer",
    "PortalWarrantyRequestCreateSerializer",
    "PortalWarrantyRequestSerializer",
    "build_handover_detail",
    "build_handover_document_row",
    "build_handover_row",
    "build_warranty_period_row",
]


# =============================================================================
# Супоридан
# =============================================================================
class PortalHandoverAppointmentSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    scheduled_at = serializers.DateTimeField()
    location = serializers.CharField(allow_blank=True)
    status = serializers.CharField()


class PortalHandoverDefectSerializer(serializers.Serializer):
    """Проексияи БЕХАТАРи нуқс.

    ``construction_defect``, масъул, ёддошти дохилӣ ва шарҳи ``is_internal``
    ин ҷо НЕСТАНД — ниг. ``models_handover``.
    """

    id = serializers.UUIDField()
    title = serializers.CharField()
    description = serializers.CharField(allow_blank=True)
    reported_by_kind = serializers.CharField()
    status = serializers.CharField()
    is_open = serializers.BooleanField()
    created_at = serializers.DateTimeField()
    resolved_at = serializers.DateTimeField(allow_null=True)


class PortalHandoverChecklistItemSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField()
    result = serializers.CharField()
    reading_value = serializers.CharField(allow_blank=True)
    sort_order = serializers.IntegerField()


class PortalHandoverDocumentSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField(allow_blank=True)
    document_type = serializers.CharField()
    created_at = serializers.DateTimeField()


class PortalHandoverListSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    handover_number = serializers.CharField()
    status = serializers.CharField()
    readiness = serializers.BooleanField()
    blockers_count = serializers.IntegerField()
    property_id = serializers.UUIDField(allow_null=True)
    unit_number = serializers.CharField(allow_blank=True)
    project_name = serializers.CharField(allow_blank=True)
    appointment = PortalHandoverAppointmentSerializer(allow_null=True)
    accepted_at = serializers.DateTimeField(allow_null=True)
    completed_at = serializers.DateTimeField(allow_null=True)
    created_at = serializers.DateTimeField()
    row_version = serializers.IntegerField()


class PortalHandoverDetailSerializer(PortalHandoverListSerializer):
    checklist = PortalHandoverChecklistItemSerializer(many=True)
    defects = PortalHandoverDefectSerializer(many=True)
    documents = PortalHandoverDocumentSerializer(many=True)
    accepted_by_customer = serializers.BooleanField()
    accepted_by_staff = serializers.BooleanField()


class PortalHandoverAcceptSerializer(serializers.Serializer):
    """Қабули муштарӣ.

    ``expected_version`` ҲАТМИСТ: ду клики паиҳам набояд ду қабул созанд —
    дархости дуюм ``stale_version`` мегирад (ниг. ``services_handover``).
    """

    expected_version = serializers.IntegerField(min_value=0)
    note = PlainTextField(required=False, allow_blank=True, default="", max_length=500)


def build_handover_document_row(row) -> dict[str, Any]:
    return {
        "id": row.id,
        "title": row.title,
        "document_type": row.document_type,
        "created_at": row.created_at,
    }


def build_handover_row(handover, *, summary: dict[str, Any]) -> dict[str, Any]:
    link = handover.property
    return {
        "id": handover.id,
        "handover_number": handover.handover_number,
        "status": handover.status,
        "readiness": summary["readiness"],
        "blockers_count": summary["blockers_count"],
        "property_id": handover.property_id,
        "unit_number": getattr(getattr(link, "unit", None), "number", "") or "",
        "project_name": getattr(getattr(link, "project", None), "name", "") or "",
        "appointment": summary["appointment"],
        "accepted_at": handover.accepted_at,
        "completed_at": handover.completed_at,
        "created_at": handover.created_at,
        "row_version": handover.row_version,
    }


def build_handover_detail(
    handover,
    *,
    summary: dict[str, Any],
    checklist_items: list,
    defects: list,
    documents: list,
    acceptance,
) -> dict[str, Any]:
    row = build_handover_row(handover, summary=summary)
    row["checklist"] = [
        {
            "id": item.id,
            "title": item.title,
            "result": item.result,
            "reading_value": item.reading_value,
            "sort_order": item.sort_order,
        }
        for item in checklist_items
    ]
    row["defects"] = [
        {
            "id": item.id,
            "title": item.title,
            "description": item.description,
            "reported_by_kind": item.reported_by_kind,
            # Номи майдон ``status`` аст, на ``status_cache``: муштарӣ набояд
            # донад, ки ин кэши сатри дигар аст.
            "status": item.status_cache,
            "is_open": item.is_open,
            "created_at": item.created_at,
            "resolved_at": item.resolved_at,
        }
        for item in defects
    ]
    row["documents"] = [build_handover_document_row(item) for item in documents]
    row["accepted_by_customer"] = bool(acceptance is not None and acceptance.accepted_by_customer)
    row["accepted_by_staff"] = bool(acceptance is not None and acceptance.accepted_by_staff)
    return row


# =============================================================================
# Кафолат
# =============================================================================
class PortalWarrantyPeriodSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    warranty_type = serializers.CharField()
    starts_at = serializers.DateField()
    ends_at = serializers.DateField()
    terms = serializers.CharField(allow_blank=True)
    is_active = serializers.BooleanField()


def build_warranty_period_row(row, *, is_active: bool) -> dict[str, Any]:
    return {
        "id": row.id,
        "warranty_type": row.warranty_type,
        "starts_at": row.starts_at,
        "ends_at": row.ends_at,
        "terms": row.terms,
        "is_active": is_active,
    }


class PortalWarrantyRequestSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    request_number = serializers.CharField()
    category = serializers.CharField()
    description = serializers.CharField(allow_blank=True)
    location_note = serializers.CharField(allow_blank=True)
    status = serializers.CharField()
    reject_reason = serializers.CharField(allow_blank=True)
    scheduled_at = serializers.DateTimeField(allow_null=True)
    resolved_at = serializers.DateTimeField(allow_null=True)
    created_at = serializers.DateTimeField()
    property_id = serializers.UUIDField(allow_null=True)
    is_open = serializers.BooleanField()


class PortalWarrantyRequestCreateSerializer(serializers.Serializer):
    """Сохтани даъво.

    ``status`` ва ``request_number`` ин ҷо НЕСТАНД — ҳарду аз сервис меоянд.
    """

    property = serializers.UUIDField()
    category = serializers.CharField(max_length=20)
    description = PlainTextField(max_length=4000)
    location_note = PlainTextField(required=False, allow_blank=True, default="", max_length=255)
    preferred_contact = PlainTextField(required=False, allow_blank=True, default="", max_length=255)


class PortalWarrantyEvidenceCreateSerializer(serializers.Serializer):
    file_ids = serializers.ListField(
        child=serializers.UUIDField(), allow_empty=False, max_length=10
    )
    caption = PlainTextField(required=False, allow_blank=True, default="", max_length=255)


# =============================================================================
# Сарлавҳа (9.9)
# =============================================================================
class PortalDashboardPropertyRowSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    project_name = serializers.CharField(allow_blank=True)
    unit_number = serializers.CharField(allow_blank=True)
    status = serializers.CharField()
    role = serializers.CharField()


class PortalDashboardPropertySerializer(serializers.Serializer):
    primary = PortalDashboardPropertyRowSerializer(allow_null=True)
    items = PortalDashboardPropertyRowSerializer(many=True)
    count = serializers.IntegerField()


class PortalDashboardFinanceSerializer(serializers.Serializer):
    currency = serializers.CharField()
    contract_value = serializers.DecimalField(max_digits=16, decimal_places=2)
    paid = serializers.DecimalField(max_digits=16, decimal_places=2)
    outstanding = serializers.DecimalField(max_digits=16, decimal_places=2)
    overdue = serializers.DecimalField(max_digits=16, decimal_places=2)
    next_due_date = serializers.DateField(allow_null=True)
    next_due_amount = serializers.DecimalField(max_digits=16, decimal_places=2, allow_null=True)


class PortalDashboardProgressUpdateSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField()
    as_of_date = serializers.DateField()


class PortalDashboardProgressSerializer(serializers.Serializer):
    overall_percent = serializers.CharField(allow_null=True)
    latest_update = PortalDashboardProgressUpdateSerializer(allow_null=True)


class PortalDashboardDocumentRowSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    title = serializers.CharField(allow_blank=True)
    document_type = serializers.CharField()
    issued_at = serializers.DateField(allow_null=True)
    created_at = serializers.DateTimeField()


class PortalDashboardDocumentsSerializer(serializers.Serializer):
    recent = PortalDashboardDocumentRowSerializer(many=True)
    requires_action_count = serializers.IntegerField()


class PortalDashboardRequestsSerializer(serializers.Serializer):
    open_count = serializers.IntegerField()
    unread_count = serializers.IntegerField()


class PortalDashboardHandoverSerializer(serializers.Serializer):
    id = serializers.UUIDField(required=False, allow_null=True)
    status = serializers.CharField(allow_null=True)
    readiness = serializers.BooleanField()
    appointment = PortalHandoverAppointmentSerializer(allow_null=True)
    blockers_count = serializers.IntegerField()


class PortalDashboardNotificationsSerializer(serializers.Serializer):
    unread_count = serializers.IntegerField()


class PortalDashboardSerializer(serializers.Serializer):
    """Сарлавҳаи кабинет — §74.

    Ҳар блок serializer-и ХУДРО дорад ва ҳеҷ ``DictField``-и озод нест:
    маҳз ``DictField`` роҳи ҳамвори ихроҷи майдони тасодуфӣ мешуд.
    """

    property = PortalDashboardPropertySerializer()
    finance = PortalDashboardFinanceSerializer()
    progress = PortalDashboardProgressSerializer()
    documents = PortalDashboardDocumentsSerializer()
    requests = PortalDashboardRequestsSerializer()
    handover = PortalDashboardHandoverSerializer()
    notifications = PortalDashboardNotificationsSerializer()
