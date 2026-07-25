from __future__ import annotations

from rest_framework import serializers

from .models import AuditEvent


class AuditEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditEvent
        fields = [
            "id",
            "action",
            "category",
            "actor",
            "actor_role",
            "entity_type",
            "entity_id",
            "entity_label",
            "old_values",
            "new_values",
            "reason",
            "request_id",
            "ip",
            "severity",
            "source",
            "occurred_at",
        ]
        read_only_fields = fields
