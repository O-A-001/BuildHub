"""Индекси GIN рӯи ``search_vector`` — ТАНҲО дар PostgreSQL.

*** ЧАРО ИНДЕКС ДАР ``Meta.indexes`` НЕСТ ***

``GinIndex`` дар ``Meta.indexes`` ба ҲОЛАТИ мигратсия меафтад. Дар SQLite
(муҳити тестӣ) ``CREATE INDEX … USING gin`` синтаксиси нодуруст аст ва
``migrate`` меафтад; агар индекс аз рӯи vendor шартӣ эълон мешуд, худи ФАЙЛИ
мигратсия дар ду муҳит гуногун мешуд ва ``makemigrations --check`` дар CI
(SQLite) ва дар production (PostgreSQL) натиҷаи ЗИДДИ ҳам медод.

Ҳал: файл дар ҳарду муҳит ЯКХЕЛА аст, вале иҷрои он ``connection.vendor``-ро
месанҷад. Ҳолати мигратсия тағйир намеёбад (``RunPython`` бе state operation),
бинобар ин ``makemigrations --check`` ҳеҷ гоҳ ин индексро «гумшуда»
намешуморад.

Оқибати ошкор: дар SQLite ҷустуҷӯ ба ``icontains``-и fallback мегузарад —
ниг. ``apps/documents/services_index.py::search_index``.
"""

from __future__ import annotations

from django.db import migrations

#: Номи индекс — дар ҳарду тараф (сохтан/партофтан) ЯК сатр.
INDEX_NAME = "ix_docindex_search_vector_gin"

CREATE_SQL = (
    f"CREATE INDEX IF NOT EXISTS {INDEX_NAME} "
    "ON documents_index_entry USING gin (search_vector)"
)
DROP_SQL = f"DROP INDEX IF EXISTS {INDEX_NAME}"


def create_gin_index(apps, schema_editor) -> None:
    if schema_editor.connection.vendor != "postgresql":
        return
    schema_editor.execute(CREATE_SQL)


def drop_gin_index(apps, schema_editor) -> None:
    if schema_editor.connection.vendor != "postgresql":
        return
    schema_editor.execute(DROP_SQL)


class Migration(migrations.Migration):
    dependencies = [("documents", "0001_initial")]

    operations = [
        migrations.RunPython(create_gin_index, drop_gin_index),
    ]
