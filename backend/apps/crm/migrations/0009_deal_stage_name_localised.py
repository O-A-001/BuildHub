"""Номи АНГЛИСИИ марҳилаҳои системавии қубурро аз пойгоҳ мебарорад.

*** МАСЪАЛАИ ВОҚЕӢ ***

``ensure_system_deal_stages`` номи 12 марҳиларо чунин месохт::

    "name": code.replace("_", " ").title()

яъне матни АНГЛИСӢ дар сатри пойгоҳ яхбаста мешуд. Дар стеки зинда чен шуд
(20.08.2026): ``?locale=tg``, ``?locale=ru`` ва ``?locale=en`` ҳар сеяш ҳамон
рӯйхатро медоданд —

    New · Contacted · Qualified · Needs Analysis · Unit Selection · Showing ·
    Negotiation · Reservation · Ready For Contract · Won · Lost · Cancelled

— ва ширкати тоҷикӣ қубури фурӯши худро бо забони бегона мебинад.

Ҳоло матн дар вақти НАМОИШ аз ``crm.meta.LABELS["DealStageCode"]`` ҳал мешавад,
ва сатри холӣ маънои «ном надодаанд»-ро дорад.

*** ЧАРО ФАҚАТ МУВОФИҚАТИ ДАҚИҚ ***

Номи ширкат ба худаш тааллуқ дорад ва ҳеҷ гоҳ бознависӣ намешавад. Барои
ҳамин танҳо сатре холӣ мешавад, ки номаш АЙНАН ҳамон матни худкорсохта аст.
Агар ширкат марҳиларо аз нав номгузорӣ карда бошад — ҳатто ба «New » бо як
фосила — сатр даст намехӯрад.

Бозгашт (``reverse``) ҳамон матни худкорро барқарор мекунад, то миграция дар
ҳарду тараф пурра бошад.
"""

from __future__ import annotations

from django.db import migrations


def _generated_name(code: str) -> str:
    """Айнан ҳамон формулае, ки то ин ҷо истифода мешуд."""
    return code.replace("_", " ").title()


def blank_generated_names(apps, schema_editor):
    DealStage = apps.get_model("crm", "DealStage")
    for stage in DealStage.objects.filter(is_system=True).exclude(name=""):
        if stage.name == _generated_name(stage.code):
            DealStage.objects.filter(pk=stage.pk).update(name="")


def restore_generated_names(apps, schema_editor):
    DealStage = apps.get_model("crm", "DealStage")
    for stage in DealStage.objects.filter(is_system=True, name=""):
        DealStage.objects.filter(pk=stage.pk).update(name=_generated_name(stage.code))


class Migration(migrations.Migration):
    dependencies = [("crm", "0008_w0a_gate_consent")]

    operations = [
        migrations.RunPython(blank_generated_names, restore_generated_names),
    ]
