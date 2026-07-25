"""Ҳолати кӯҳнаи `unavailable`-ро ба `not_for_sale` мекӯчонад.

Backward-safe: маълумот гум намешавад, танҳо қимати сатрӣ иваз мешавад.
`reverse` қиматро ба ҳолати аввала бармегардонад, бинобар ин rollback низ
бехатар аст.
"""

from __future__ import annotations

from django.db import migrations

OLD = "unavailable"
NEW = "not_for_sale"


def forward(apps, schema_editor):
    """`unavailable` -> `not_for_sale` дар Unit ва таърихи ҳолат."""
    Unit = apps.get_model("properties", "Unit")
    UnitStatusHistory = apps.get_model("properties", "UnitStatusHistory")

    Unit.objects.filter(status=OLD).update(status=NEW)
    UnitStatusHistory.objects.filter(from_status=OLD).update(from_status=NEW)
    UnitStatusHistory.objects.filter(to_status=OLD).update(to_status=NEW)


def backward(apps, schema_editor):
    """Баргардонидан: `not_for_sale` -> `unavailable`."""
    Unit = apps.get_model("properties", "Unit")
    UnitStatusHistory = apps.get_model("properties", "UnitStatusHistory")

    Unit.objects.filter(status=NEW).update(status=OLD)
    UnitStatusHistory.objects.filter(from_status=NEW).update(from_status=OLD)
    UnitStatusHistory.objects.filter(to_status=NEW).update(to_status=OLD)


class Migration(migrations.Migration):
    dependencies = [
        ("properties", "0006_unitfeaturedefinition_unitfeaturevalue_and_more"),
    ]

    operations = [
        migrations.RunPython(forward, backward),
    ]
