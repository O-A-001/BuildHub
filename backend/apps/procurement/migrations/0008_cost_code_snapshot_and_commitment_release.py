"""Коди хароҷот дар сатри фармоиши харид.

Манбаи ҲАҚИҚАТи коди хароҷот акнун ``PurchaseOrderLine.cost_code`` аст; ҳангоми
сохтани ӯҳдадорӣ он ҳамчун SNAPSHOT ба ``finance.Commitment.cost_code`` мекӯчад
ва GRN accrual-и худро аз ҳамон snapshot месозад.

``null=True`` қасдан: ҳазорон PO аллакай навишта шудаанд ва кӯчонидани онҳо ба
коди «тахминӣ» хароҷотро ба гурӯҳи нодуруст мебурд — беҳтар аст фармоиши кӯҳна
ошкоро бе код монад ва роҳи ``goods_receipt.accrual_skipped`` барои ӯ фаъол
бимонад.

``PROTECT``: коди хароҷоте, ки ба он фармоиш часпидааст, ҳазф намешавад —
``archive`` роҳи дурусти он аст (ниг. ``services_costcodes``).
"""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("finance", "0008_cost_code_snapshot_and_commitment_release"),
        ("procurement", "0007_ext_sync_updated_at_index"),
    ]

    operations = [
        migrations.AddField(
            model_name="purchaseorderline",
            name="cost_code",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.PROTECT,
                related_name="purchase_order_lines",
                to="finance.costcode",
            ),
        ),
    ]
