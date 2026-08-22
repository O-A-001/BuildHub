"""``BillingProfile`` акнун версия дорад — қоидаи §32 барои ҳуҷҷати молиявӣ.

*** МАСЪАЛАИ ВОҚЕӢ ***

``PUT /api/v1/billing/profile/`` ҳеҷ дарвозаи версия надошт, дар ҳоле ки
``change-plan`` дар ҳамон модул онро дорад. Ду маъмури ширкат, ки ҳамзамон
реквизити ҳисобномаро таҳрир мекунанд, хомӯшона аз болои ҳам менавиштанд:
дуюмаш кори аввалро мебурд ва ҳеҷ кас инро намедид, то даме ки ҳисобнома бо
суроғаи нодуруст ба муштарӣ равад.

Сатрҳои мавҷуда ``row_version = 1`` мегиранд (пешфарзи ``VersionedModel``), ва
барои ширкати БЕ профил қарордод ``expected_version = 0`` аст.
"""

from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("subscriptions", "0004_w17_billing_provider")]

    operations = [
        migrations.AddField(
            model_name="billingprofile",
            name="row_version",
            field=models.PositiveIntegerField(default=1),
        ),
    ]
