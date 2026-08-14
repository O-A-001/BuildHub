"""Кашфи ХУДКОРи пайвандҳои воридотӣ ба ``FileObject``.

*** МАСЪАЛАЕ, КИ ИН МОДУЛ ҲАЛ МЕКУНАД ***

``cleanup_pending_uploads`` сатрҳои ``pending``-и кӯҳнаро ҶИСМОНӢ нест
мекунад. Пеш аз ҳазф ба як савол ҷавоби ДАҚИҚ лозим аст: «оё ягон объекти
домен ба ин файл ишора мекунад?». Агар ҷавоб нодуруст бошад, ду фалокати
гуногун рух медиҳад:

* файли ишорашуда ҳазф шавад → сатри домен ё ``ProtectedError`` мегирад
  (``PROTECT``), ё — бадтараш — майдонаш ХОМӮШОНА ``NULL`` мешавад
  (``SET_NULL``: ``Project.cover_image``, ``WorkerProfile.photo``,
  ``PublicSiteSettings.logo`` ва ғ.). Дар ҳолати дуюм ҳеҷ хатое намебарояд ва
  маълумот бесадо гум мешавад;
* файли ятим ҳазф нашавад → байтҳо абадӣ дар анбор мемонанд.

*** ЧАРО РӮЙХАТИ ДАСТӢ МАНЪ АСТ ***

Ҳоло 62 пайванди воридотӣ аз 14 app вуҷуд дорад. Рӯйхати дастӣ дар рӯзи
навиштанаш дуруст мебуд ва бо ПАЙДО ШУДАНИ моделҳои нави файлдор хомӯшона
кӯҳна мешуд — маҳз ҳамон намуди нуқс, ки танҳо пас аз гум шудани маълумоти
мизоҷ ошкор мегардад. Бинобар ин рӯйхат аз худи ``_meta`` гирифта мешавад.

*** ДОМ: ``_meta.related_objects`` ИН ҶО ХОЛӢ АСТ ***

Ҳар як FK ба ``FileObject`` бо ``related_name="+"`` эълон шудааст (ҳеҷ як
домен reverse accessor намехоҳад). Дар Django чунин пайванд ``hidden`` аст ва
``Options.related_objects`` онро БЕРУН мемонад:

    >>> FileObject._meta.related_objects
    ()

Яъне усули «оддӣ»-и кашф дар ин ҷадвал 0 пайванд медид ва ҳамаи 62 модели
файлдорро НАДИДА мегузашт — санҷиш ҳамеша «ятим» мегуфт ва тозакунӣ тамоми
файлҳои ``pending``-ро мебурд. Барои ҳамин ин ҷо
``get_fields(include_hidden=True)`` истифода мешавад ва
``test_files_lifecycle`` ин қарордодро мустақилона (аз рӯи реестри ҳамаи
моделҳо) дубора ҳисоб карда, муқоиса мекунад.
"""

from __future__ import annotations

from typing import Any, NamedTuple

from django.db import models
from django.db.models.fields.reverse_related import ForeignObjectRel


class FileReference(NamedTuple):
    """Як пайванди воридотӣ: кадом модел бо кадом майдон ба файл ишора мекунад."""

    model: type[models.Model]
    #: Номи майдон (барои lookup: ``file__in``).
    field_name: str
    #: Ифодае, ки ID-и файлро бармегардонад: ``file_id`` (FK) ё ``files__id`` (M2M).
    value_expr: str
    #: Номи стратегияи ``on_delete`` — танҳо барои ташхис ва лог.
    on_delete: str

    @property
    def label(self) -> str:
        return f"{self.model._meta.label}.{self.field_name}"


_CACHE: tuple[FileReference, ...] | None = None


def incoming_file_relations(*, refresh: bool = False) -> tuple[FileReference, ...]:
    """Ҳамаи пайвандҳои воридотӣ ба ``FileObject`` — аз реестри Django.

    Натиҷа кэш мешавад: реестри моделҳо пас аз оғози раванд дигар тағйир
    намеёбад, вале ``refresh=True`` барои тестҳо кэшро аз нав месозад.
    """
    global _CACHE
    if _CACHE is not None and not refresh:
        return _CACHE

    from .models import FileObject

    found: list[FileReference] = []
    # ``include_hidden=True`` ҲАТМИСТ — ниг. docstring-и модул.
    for rel in FileObject._meta.get_fields(include_hidden=True):
        # ``ForeignObjectRel`` = ҳар пайванди ВОРИДОТӢ (ManyToOneRel,
        # OneToOneRel, ManyToManyRel). Майдонҳои худи ``FileObject``
        # (``company``, ``uploaded_by`` …) ба ин синф дохил намешаванд.
        if not isinstance(rel, ForeignObjectRel):
            continue
        field = rel.field
        model = rel.related_model
        if not isinstance(model, type) or not issubclass(model, models.Model):
            continue  # ``"self"``-и ҳалнашуда — дар ин ҷадвал вуҷуд надорад
        if model._meta.proxy or model._meta.abstract:
            continue  # proxy ҳамон ҷадвалро такрор мекунад — ду бор пурсидан лозим нест
        # FK/O2O қимати ID-ро дар сутуни ХУДИ ҷадвал доранд (``file_id``) —
        # арзонтарин роҳ. M2M чунин сутун надорад ва тавассути join меравад.
        value_expr = f"{field.name}__id" if rel.many_to_many else field.attname
        found.append(
            FileReference(
                model=model,
                field_name=field.name,
                value_expr=value_expr,
                on_delete=getattr(field.remote_field.on_delete, "__name__", "m2m"),
            )
        )

    _CACHE = tuple(sorted(found, key=lambda ref: ref.label))
    return _CACHE


def referenced_file_ids(file_ids) -> set[Any]:
    """Аз рӯйхати ID-ҳо танҳо онҳоеро бармегардонад, ки ягон объект ба онҳо ишора дорад.

    **``_base_manager``, на ``objects``.** Manager-и пешфарзи аксари моделҳои
    домен сатрҳои soft-delete-шударо ПИНҲОН мекунад. Вале сатри soft-delete-шуда
    то ҳол сатри воқеии база аст ва FK-и он то ҳол ба файл ишора мекунад:
    ``PROTECT`` ҳазфи файлро манъ мекунад ва ``SET_NULL`` пайвандро мекушад.
    Бо ``objects`` санҷиш чунин сатрҳоро НАМЕДИД ва тозакунӣ файли то ҳол
    ишорашударо мебурд.

    Як пурсиш ба ҳар пайванд, вале танҳо барои ID-ҳои то ҳол «тоза»: ҳамин ки
    ҳамаи номзадҳо ишорашуда баромаданд, гардиш қатъ мешавад.
    """
    remaining = list(dict.fromkeys(file_ids))  # тартибро нигоҳ медорад, такрорро мебарад
    if not remaining:
        return set()

    referenced: set[Any] = set()
    for ref in incoming_file_relations():
        if not remaining:
            break
        hits = (
            ref.model._base_manager.filter(**{f"{ref.field_name}__in": remaining})
            .values_list(ref.value_expr, flat=True)
            .distinct()
        )
        found = {value for value in hits if value is not None}
        if found:
            referenced |= found
            remaining = [value for value in remaining if value not in referenced]
    return referenced


def is_referenced(file_id) -> bool:
    """Ихтисори ``referenced_file_ids`` барои як файл."""
    return bool(referenced_file_ids([file_id]))
