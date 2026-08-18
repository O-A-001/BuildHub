"""Реестри нокомии вазифаҳои Celery (Phase 17.6).

Ҷадвал бе ``company`` аст ва бе FK ба ширкат — вазифаи фонӣ метавонад
умуман бе контексти ширкат кор кунад. Сабаби пурра дар docstring-и модели
``TaskFailure``.
"""

import uuid

import django.db.models.deletion
import django.utils.timezone
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("platform_admin", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="TaskFailure",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4, editable=False, primary_key=True, serialize=False
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("fingerprint", models.CharField(max_length=64, unique=True)),
                ("task_name", models.CharField(db_index=True, max_length=255)),
                ("exception_class", models.CharField(max_length=255)),
                ("exception_message", models.CharField(blank=True, default="", max_length=500)),
                ("last_task_id", models.CharField(blank=True, default="", max_length=255)),
                ("queue", models.CharField(blank=True, default="", max_length=64)),
                ("occurrences", models.PositiveIntegerField(default=1)),
                (
                    "first_seen_at",
                    models.DateTimeField(db_index=True, default=django.utils.timezone.now),
                ),
                (
                    "last_seen_at",
                    models.DateTimeField(db_index=True, default=django.utils.timezone.now),
                ),
                ("resolved_at", models.DateTimeField(blank=True, null=True)),
                ("resolve_note", models.CharField(blank=True, default="", max_length=500)),
                (
                    "resolved_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="+",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "db_table": "platform_task_failure",
                "ordering": ["-last_seen_at"],
                "indexes": [
                    models.Index(
                        fields=["resolved_at", "-last_seen_at"], name="ix_task_failure_open"
                    ),
                    models.Index(
                        fields=["task_name", "-last_seen_at"], name="ix_task_failure_task"
                    ),
                ],
            },
        ),
    ]
