"""``Company.default_language`` акнун ``choices``-и забонҳои маҳсулотро дорад.

То ин ҷо майдон ``CharField(max_length=2)``-и озод буд ва
``CompanyUpdateSerializer`` онро НАВИШТАШАВАНДА мекунад — яъне ``"zz"`` дар
база нигоҳ дошта мешуд ва ҳар хонанда маҷбур мешуд худаш ҳимоя созад.

**Чаро миграция бехатар аст.** Айнан ҳамон далели
``accounts/0002``: танҳо ``choices`` илова мешавад, навъи сутун ва ``NOT NULL``
даст намерасанд, ``CHECK`` сохта намешавад ва барои ``companies_company`` ҳеҷ
``ALTER``-и воқеӣ намеравад. Валидатсия аз ин пас дар сарҳади НАВИШТ кор
мекунад; сатри мавҷудаи эҳтимолан нодуруст (агар вуҷуд дошта бошад) ҳамон ҷо
мемонад ва ``resolve_locale`` онро мисли пештар ба зинаи навбатӣ мегузаронад —
яъне ҳеҷ ширкат баъди migrate «мешикастааст» намешавад.
"""

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("companies", "0004_companyonboarding"),
    ]

    operations = [
        migrations.AlterField(
            model_name="company",
            name="default_language",
            field=models.CharField(
                choices=[("tg", "tg"), ("ru", "ru"), ("en", "en")],
                default="tg",
                max_length=2,
            ),
        ),
    ]
