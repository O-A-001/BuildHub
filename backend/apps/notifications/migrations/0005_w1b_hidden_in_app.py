"""Phase 16 §W1-B — ``Notification.hidden_in_app``.

*** ЧАРО ИН МИГРАЦИЯ ВАЙРОНКУНАНДА НЕСТ ***

Сутуни нав булии ``NOT NULL`` бо ``default=False`` аст. Django онро ҳамчун
``ADD COLUMN … DEFAULT false`` мебарорад, ки дар PostgreSQL 11+ бознависии
ҷадвалро талаб НАМЕКУНАД (сутуни доимии пешфарз дар метамаълумот нигоҳ дошта
мешавад) — яъне қулф кӯтоҳ аст ҳатто дар зудрӯяндатарин ҷадвали домен.

``backfill`` лозим НЕСТ ва ин муҳимтарин хосияти интихоби ``False``-и пешфарз
аст: ҳар сатри МАВҶУДА ``hidden_in_app=False`` мегирад, яъне намоён мемонад ва
рафтори имрӯзаи рӯйхати in-app АЙНАН нигоҳ дошта мешавад. Агар пешфарз ``True``
мебуд, як миграция ҳамаи огоҳиномаҳои таърихии ҳамаи tenant-ҳоро аз кабинет
пинҳон мекард.

Индекси ҷудо гузошта НАШУД: ҳамаи пурсишҳои рӯйхат аллакай аз
``(company, recipient, status)`` мегузаранд ва ``hidden_in_app`` танҳо
филтри иловагии селективияти паст аст (қариб ҳамаи сатрҳо ``False``-анд) —
индекси нав ҷойро мехӯрд ва ҳеҷ план иваз намекард.
"""

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("notifications", "0004_w1a_deferred_delivery"),
    ]

    operations = [
        migrations.AddField(
            model_name="notification",
            name="hidden_in_app",
            field=models.BooleanField(default=False),
        ),
    ]
