"""W2-A — давраи ҳаёти файл.

``purged_at`` калиди ИДЕМПОТЕНТИИ ``purge_deleted_files`` аст: бе он task ҳар
шаб ҳамон сатрҳои кӯҳнатаринро аз нав сканкунӣ мекард ва ҳеҷ гоҳ пеш
намерафт. Сутуни nullable дар PostgreSQL амалиёти танҳо-метаданна аст —
ҷадвали калон бознавис намешавад (бар хилофи сутуни NOT NULL бо default,
масалан ``row_version``).

Ду индекс маҳз шакли пурсиши task-ҳоро мепӯшонанд: ``(status, created_at)``
барои номзадҳои ``pending`` ва ``(purged_at, deleted_at)`` барои номзадҳои
retention.
"""

from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("companies", "0004_companyonboarding"),
        ("files", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="fileobject",
            name="purged_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddIndex(
            model_name="fileobject",
            index=models.Index(
                fields=["status", "created_at"], name="ix_file_status_created"
            ),
        ),
        migrations.AddIndex(
            model_name="fileobject",
            index=models.Index(
                fields=["purged_at", "deleted_at"], name="ix_file_purge_pending"
            ),
        ),
    ]
