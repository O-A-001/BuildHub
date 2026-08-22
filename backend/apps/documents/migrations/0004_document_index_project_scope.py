"""Доираи ЛОИҲА дар индекси маркази ҳуҷҷат.

*** ЧАРО СУТУН ВА НА ``JOIN`` ***

Индекс ҷадвали ҲОСИЛАВИИ 27 модели гуногун аст (ниг. ``models_index``). Роҳи
лоиҳа дар ҳар навъ дигар аст (``project``, ``unit.building.project``,
``downtime.equipment.current_project``), ва се навъ умуман роҳ надорад.
Ҳисоби доира ҳангоми ПУРСИШ маънои 27 ``JOIN``-и шартиро дошт — маҳз ҳамон
``UNION``, ки ин ҷадвал барои гурехтан аз он сохта шуда буд. Аз ин рӯ
``project_id`` ҳангоми ИНДЕКСАТСИЯ як бор ҳисоб мешавад.

*** ЧАРО BACKFILL ДАР ИН МИГРАТСИЯ НЕСТ ***

Сатрҳои МАВҶУДА пас аз ин мигратсия ``project_id IS NULL`` мемонанд, то даме
ки ``rebuild_document_index`` (task-и шабона ё фармони дастӣ) онҳоро аз нав
созад. Ин ҲОЛАТИ БЕХАТАР аст ва ҚАСДАН чунин интихоб шудааст:

* барои навъҳои ба лоиҳа баста (``project_nullable=False``) сатри бе лоиҳа
  ПИНҲОН мемонад — «fail closed», яъне сатри аз нав насохташуда фош намешавад;
* backfill дар худи мигратсия бояд 27 модели ДОМЕНро import мекард ва
  ``resolve_path``-и вақти иҷроро истифода мебурд. Мигратсия бо моделҳои
  ТАЪРИХӢ кор мекунад ва чунин import қоидаи асосии мигратсияҳоро мешиканад;
  илова бар ин, як мигратсия ба reindex-и тамоми ҷадвали даҳҳо ҳазорсатрӣ
  дар вақти деплой табдил меёфт.

Роҳи барқарорсозӣ ЯГОНА ва аллакай мавҷуд аст:
``python manage.py rebuild_document_index``.

*** ЧАРО ``AddIndexConcurrently`` ВА ``atomic = False`` ***

``migrations.AddIndex`` ба ҷадвали МАВҶУД ``CREATE INDEX``-и оддӣ мебарорад ва
онро бо қулфи ``SHARE`` мебандад: то охири сохтани индекс ҳар
``INSERT``/``UPDATE``/``DELETE`` интизор мешавад. Ҷадвали индекси ҳуҷҷат аз
ҳамаи 27 модел сатр мегирад ва дар ширкати корӣ даҳҳо ҳазор сатр дорад — яъне
дар базаи пурбор ин деплойро ба садама табдил медиҳад.

Гейти `tests/test_deployment.py::test_new_index_migrations_must_be_concurrent`
маҳз ҳаминро мебандад ва ҳангоми аввалин иҷрои маҷмӯи ПУРРА ин файлро гирифт.
Мигратсияҳои кӯҳнатари `*_ext_sync_updated_at_index` дар он рӯйхати истисно
ҳастанд — вале ҳар мигратсияи НАВ бояд `CONCURRENTLY` бошад.

``CREATE INDEX CONCURRENTLY`` дар транзаксия иҷро намешавад, бинобар ин
``atomic = False`` ҲАТМӢ аст.
"""

from django.conf import settings
from django.contrib.postgres.operations import AddIndexConcurrently
from django.db import migrations, models


class Migration(migrations.Migration):
    atomic = False

    dependencies = [
        ("companies", "0005_alter_company_default_language"),
        ("documents", "0003_approval_delegation"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="documentindexentry",
            name="project_id",
            field=models.UUIDField(blank=True, null=True),
        ),
        AddIndexConcurrently(
            model_name="documentindexentry",
            index=models.Index(
                fields=["company", "project_id"], name="ix_docindex_company_project"
            ),
        ),
    ]
