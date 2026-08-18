"""Phase 17.4 — натиҷаи санҷиши DNS/TLS дар сатри домен.

Ҳамаи майдонҳо қимати пешфарзи бехатар доранд, бинобар ин migration барои
сатрҳои мавҷуда бехатар аст: домени аллакай ``active`` ҳамон тавр мемонад,
танҳо «ҳанӯз насанҷидем»-и ростқавлона мегирад.
"""

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("public_site", "0005_public_inquiry"),
    ]

    operations = [
        migrations.AddField(
            model_name="companydomain",
            name="failure_reason",
            field=models.CharField(blank=True, default="", max_length=32),
        ),
        migrations.AddField(
            model_name="companydomain",
            name="last_checked_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="companydomain",
            name="check_attempts",
            field=models.PositiveIntegerField(default=0),
        ),
        migrations.AddField(
            model_name="companydomain",
            name="tls_status",
            field=models.CharField(blank=True, default="unknown", max_length=16),
        ),
        migrations.AddField(
            model_name="companydomain",
            name="tls_checked_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddIndex(
            model_name="companydomain",
            index=models.Index(
                fields=["status", "last_checked_at"], name="ix_domain_recheck"
            ),
        ),
    ]
