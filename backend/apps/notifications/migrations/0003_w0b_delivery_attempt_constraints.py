"""Phase 14 §W0-B — ``DeliveryAttempt`` идемпотент ва пурсишпазир мешавад.

Мигратсия ҚАСДАН танҳо се амал дорад ва ҳамаашон ба ЯК ҷадвал тааллуқ доранд:

* ``uq_delivery_attempt`` — маҳдудияти ЯГОНАГӢ рӯи
  ``(notification, channel, attempt)``. То ин ҷо ``DeliveryAttempt`` ҳеҷ
  маҳдудият надошт ва идемпотентии таҳвил дар Python бо
  ``filter().exists()`` + ``create()`` санҷида мешуд — намунаи классикии
  мусобиқа: ду worker ҳарду аз санҷиш мегузаштанд ва мактуб ду бор мерафт.
* ``ix_delivery_notif_channel`` — «ин огоҳинома аз кадом каналҳо рафт?».
* ``ix_delivery_status_created`` — «кадом таҳвилҳо имрӯз ноком шуданд?».

*** ТАҚСИМ БО ``0002_w0a_gate_consent`` ***

Индекси ``ix_notif_company_type_created``-и ``Notification`` (§W0-B, банди 5)
дар ``0002`` ҷой гирифт: ``makemigrations``-и мавҷи W0-A онро ҳамзамон дид ва
он ҷо навишт. Такрори он ин ҷо хатои «index already exists» медод. Баръакс, се
амали ``DeliveryAttempt`` аз ``0002`` гирифта шуданд ва пурра ба ҳамин файл
гузаштанд — ду мавҷ як ҷадвалро ду бор тағйир намедиҳанд.
"""

from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("notifications", "0002_w0a_gate_consent"),
    ]

    operations = [
        migrations.AddIndex(
            model_name="deliveryattempt",
            index=models.Index(
                fields=["notification", "channel"], name="ix_delivery_notif_channel"
            ),
        ),
        migrations.AddIndex(
            model_name="deliveryattempt",
            index=models.Index(fields=["status", "created_at"], name="ix_delivery_status_created"),
        ),
        migrations.AddConstraint(
            model_name="deliveryattempt",
            constraint=models.UniqueConstraint(
                fields=("notification", "channel", "attempt"), name="uq_delivery_attempt"
            ),
        ),
    ]
