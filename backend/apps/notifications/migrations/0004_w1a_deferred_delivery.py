"""Phase 14 §W1-A — таъхири соатҳои хомӯшӣ ба ҳолати ДИДАШАВАНДА табдил меёбад.

*** ЧАРО ИН МИГРАТСИЯ ЛОЗИМ ШУД ***

``services_gate.decide_channels`` аз §W0-A боз ``defer_until``-ро ҳисоб мекард
ва он ҷо ошкоро навишта шуда буд: «``defer_until`` ба қабати навбат мегӯяд, ки
ҳамон паёмро дар охири тиреза фиристад». Вале ҳеҷ қабат онро иҷро намекард:
``send_notification`` қарори «иҷозат нест»-ро мегирифт, сатри ``failed``
менавишт ва паём ҲЕҶ ГОҲ намерафт. Яъне ваъдаи «таъхир, на партофтан» дар
амал ба «партофтан» баробар буд.

Ду тағйири ҷадвал ҳамин қарзро мебанданд:

* ``scheduled_for`` — КАЙ ин кӯшиш бояд аз нав ба навбат равад. Ҳақиқат маҳз
  ин ҷо мемонад, на дар ``eta``-и Celery: ``eta`` дар брокер зиндагӣ мекунад ва
  бо restart-и Redis гум мешавад (ҳамон далели ``WebhookDelivery.next_attempt_at``
  дар Phase 12).
* ``status`` ду қимати нав мегирад:
  - ``deferred`` — интизори охири тирезаи хомӯшӣ;
  - ``skipped_demo`` — канал дар ин насб НАМОИШӢ аст ва ҳеҷ паёми воқеӣ
    нарафт. То ин мавҷ чунин ҳолат ё ``sent``-и дурӯғ мешуд, ё
    ``failed``-и гумроҳкунанда.

``max_length`` аз 10 ба 16 меравад — ``skipped_demo`` 12 аломат аст ва бо
маҳдудияти кӯҳна дар PostgreSQL ``value too long`` медод (дар SQLite бошад
хомӯшона мегузашт — яъне камбудӣ танҳо дар истеҳсол пайдо мешуд).

*** ЧАРО ИНДЕКСИ НАВ ***

``flush_deferred_deliveries`` ҳар 10 дақиқа маҳз бо
``status='deferred' AND scheduled_for <= now`` мепурсад. Бе индекси ҷуфт он
тамоми ``notifications_delivery_attempt``-ро скан мекард — ҷадвале, ки махсус
барои ҳаҷм сохта шудааст.

*** ҲЕҶ МАЪЛУМОТИ МАВҶУДА ТАҒЙИР НАМЕЁБАД ***

``scheduled_for`` nullable аст ва сатрҳои таърихӣ ``NULL`` мегиранд; қиматҳои
кӯҳнаи ``status`` (``pending``/``sent``/``failed``) даст намехӯранд. Мигратсия
пурра иловагӣ аст ва бозгашти он маълумот гум намекунад.
"""

from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("notifications", "0003_w0b_delivery_attempt_constraints"),
    ]

    operations = [
        migrations.AddField(
            model_name="deliveryattempt",
            name="scheduled_for",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AlterField(
            model_name="deliveryattempt",
            name="status",
            field=models.CharField(
                choices=[
                    ("pending", "Pending"),
                    ("deferred", "Deferred (quiet hours)"),
                    ("sent", "Sent"),
                    ("failed", "Failed"),
                    ("skipped_demo", "Skipped (demo channel)"),
                ],
                default="pending",
                max_length=16,
            ),
        ),
        migrations.AddIndex(
            model_name="deliveryattempt",
            index=models.Index(fields=["status", "scheduled_for"], name="ix_delivery_deferred_due"),
        ),
    ]
