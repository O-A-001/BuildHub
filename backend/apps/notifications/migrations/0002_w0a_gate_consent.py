"""Phase 14 §W0-A — модели ``MarketingOptOut`` (бекоркунии обунаи маркетингӣ).

*** ЧАРО ИНДЕКСИ ``ix_notif_company_type_created`` ИН ҶОСТ ***

Ин индекс ба мавҷи §W0-B тааллуқ дорад (пурсиши «паёмҳои ин навъ дар ин
ширкат»), вале ``makemigrations`` ҳамзамон бо ин мигратсия онро дид ва ҳамин
ҷо навишт. Такрор кардани он дар ``0003`` хатои «index already exists» медиҳад,
бинобар ин он маҳз ҳамин ҷо мемонад — ``0003_w0b_delivery_attempt_constraints``
дар docstring-и худ ҳамин тақсимро сабт кардааст. Се амали ``DeliveryAttempt``
баръакс аз ин ҷо ГИРИФТА шуданд ва пурра ба ``0003`` гузаштанд.

Ҷадвали нав ``notifications_marketing_opt_out`` — сабабҳои интихоби модел
(чаро аз рӯи НУҚТАИ ТАМОС, на аз рӯи ``CRMContact``) дар docstring-и худи
модел навишта шудаанд.
"""

import uuid

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("companies", "0004_companyonboarding"),
        ("notifications", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="MarketingOptOut",
            fields=[
                (
                    "id",
                    models.UUIDField(
                        default=uuid.uuid4,
                        editable=False,
                        primary_key=True,
                        serialize=False,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("email", models.EmailField(blank=True, default="", max_length=254)),
                ("phone", models.CharField(blank=True, default="", max_length=32)),
                (
                    "unsubscribed_at",
                    models.DateTimeField(blank=True, db_index=True, null=True),
                ),
                ("source", models.CharField(blank=True, default="", max_length=64)),
                ("token_hash", models.CharField(max_length=64, unique=True)),
            ],
            options={
                "db_table": "notifications_marketing_opt_out",
                "ordering": ["-created_at"],
            },
        ),
        migrations.AddIndex(
            model_name="notification",
            index=models.Index(
                fields=["company", "type", "created_at"],
                name="ix_notif_company_type_created",
            ),
        ),
        migrations.AddField(
            model_name="marketingoptout",
            name="company",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name="+",
                to="companies.company",
            ),
        ),
        migrations.AddIndex(
            model_name="marketingoptout",
            index=models.Index(fields=["company", "email"], name="ix_opt_out_company_email"),
        ),
        migrations.AddIndex(
            model_name="marketingoptout",
            index=models.Index(fields=["company", "phone"], name="ix_opt_out_company_phone"),
        ),
        migrations.AddConstraint(
            model_name="marketingoptout",
            constraint=models.UniqueConstraint(
                condition=models.Q(("email", ""), _negated=True),
                fields=("company", "email"),
                name="uq_marketing_opt_out_email",
            ),
        ),
        migrations.AddConstraint(
            model_name="marketingoptout",
            constraint=models.UniqueConstraint(
                condition=models.Q(("phone", ""), _negated=True),
                fields=("company", "phone"),
                name="uq_marketing_opt_out_phone",
            ),
        ),
        migrations.AddConstraint(
            model_name="marketingoptout",
            constraint=models.CheckConstraint(
                condition=models.Q(("email", ""), ("phone", ""), _negated=True),
                name="ck_marketing_opt_out_target_required",
            ),
        ),
    ]
