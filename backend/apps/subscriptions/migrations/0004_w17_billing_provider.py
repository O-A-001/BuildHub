"""Phase 17.1/17.2 — provider-и ВОҚЕИИ пардохт ва изи баргардонидани пул.

Панҷ майдони нав, ҳар кадом бо сабаби ХУДАШ (тафсилот дар docstring-и модели
мувофиқ):

* ``subscription.provider`` / ``provider_subscription_id`` — кадом provider
  роҳи пули ҲАМИН обунаро идора мекунад. Танзимоти глобалӣ ин ҷо кор намекард:
  гузоштани калид ҳамаи обунаҳои мавҷударо якбора ба provider-и нав мебурд, аз
  ҷумла онҳоеро, ки дар он ҷо УМУМАН вуҷуд надоранд;
* ``plan.provider_price_ids`` — нархи план дар тарафи provider. Бе он ивази
  план дар provider-и воқеӣ иҷрошаванда нест;
* ``billing_payment.refunded_at``/``refund_reason`` — «кай ва чаро». ``amount``
  қасдан даст намехӯрад: он маблағи ВОҚЕАН ҳаракаткарда аст ва бо дафтари бонк
  муқоиса мешавад.

Ҳама пешфарз доранд ва ҳеҷ сатри мавҷуда рафтори худро иваз намекунад: обунаи
кӯҳна ``provider="manual"`` мегирад — маҳз ҳамон роҳе, ки то ҳол дошт.
"""

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("subscriptions", "0003_billing_and_lifecycle"),
    ]

    operations = [
        migrations.AddField(
            model_name="plan",
            name="provider_price_ids",
            field=models.JSONField(blank=True, default=dict),
        ),
        migrations.AddField(
            model_name="subscription",
            name="provider",
            field=models.CharField(default="manual", max_length=20),
        ),
        migrations.AddField(
            model_name="subscription",
            name="provider_subscription_id",
            field=models.CharField(blank=True, default="", max_length=128),
        ),
        migrations.AddField(
            model_name="billingpayment",
            name="refunded_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="billingpayment",
            name="refund_reason",
            field=models.CharField(blank=True, default="", max_length=255),
        ),
        migrations.AlterField(
            model_name="billingpayment",
            name="provider",
            field=models.CharField(
                choices=[
                    ("manual", "Дастӣ"),
                    ("demo", "Намоишӣ"),
                    ("stripe", "Stripe"),
                ],
                default="manual",
                max_length=20,
            ),
        ),
    ]
