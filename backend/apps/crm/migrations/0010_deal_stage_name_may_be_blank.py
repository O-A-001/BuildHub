"""``DealStage.name`` метавонад холӣ бошад — ниг. ``0009``.

Сатри холӣ маънои «ширкат ном надодааст»-ро дорад ва матн аз ҷадвали
тарҷумаи ``crm.meta`` меояд. Танҳо ``DealStage`` — се луғати дигари CRM
(``LeadSource``, ``LostReason``, ``ActivityType``) ҷадвали тарҷума надоранд ва
номи холӣ дар онҳо танҳо сатри холӣ мебуд.
"""

from __future__ import annotations

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("crm", "0009_deal_stage_name_localised")]

    operations = [
        migrations.AlterField(
            model_name="dealstage",
            name="name",
            field=models.CharField(blank=True, default="", max_length=120),
        ),
    ]
