"""Ҳисобнома чӣ қадари ӯҳдадориро мисраф кард — рақами САБТШУДА.

Озодкунӣ бо ҳадди ӯҳдадории КУШОДАи он лаҳза буриш мешавад, бинобар ин «чӣ
қадар озод шуд» на ҳамеша ба ҷамъи ҳисобнома баробар аст. Бе ин сутун сторнои
ҳисобнома ҷамъи ПУРРАро бармегардонд ва ӯҳдадорӣ пули аз ҳеҷ пайдошуда
мегирифт. Ҳамин сутун идемпотентии озодкуниро низ таъмин мекунад.

``default=0.00`` барои маълумоти мавҷуда: ҳисобномаҳои то ин ислоҳ тасдиқшуда
ҳеҷ ӯҳдадориро мисраф накарда буданд ва сифр маҳз ҳақиқати онҳост.
"""

from decimal import Decimal

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("finance", "0007_ext_sync_updated_at_index"),
    ]

    operations = [
        migrations.AddField(
            model_name="vendorinvoice",
            name="commitment_released_amount",
            field=models.DecimalField(decimal_places=2, default=Decimal("0.00"), max_digits=16),
        ),
    ]
