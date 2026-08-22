"""``User.preferred_language`` акнун ``en``-ро низ қабул мекунад.

**Чаро миграция бехатар аст.** Танҳо ``choices`` иваз мешавад — навъи сутун
(``varchar(2)``), ``NOT NULL`` ва ``default='tg'`` ҳамон мемонанд. ``choices``
дар Django метаданнаи сатҳи Python аст ва ба схемаи Postgres нақш намебандад
(ҳеҷ ``CHECK`` сохта намешавад), бинобар ин ин ``AlterField`` барои ҷадвали
``accounts_user`` ҳеҷ ``ALTER``-и воқеӣ намедиҳад.

Яъне: ҳеҷ сатр даст намерасад, ҳеҷ корбари ``tg``/``ru`` тағйир намеёбад,
пешфарз ҳамон ``tg`` мемонад ва бозгашт (``migrate accounts 0001``) низ
маълумотро вайрон намекунад. Тести муҳофизатӣ ин ваъдаро месанҷад.
"""

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0001_initial"),
    ]

    operations = [
        migrations.AlterField(
            model_name="user",
            name="preferred_language",
            field=models.CharField(
                choices=[("tg", "Тоҷикӣ"), ("ru", "Русский"), ("en", "English")],
                default="tg",
                max_length=2,
            ),
        ),
    ]
