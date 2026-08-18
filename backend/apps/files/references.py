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


# =============================================================================
# Пайвандҳои ``SET_NULL``-и мазмуни ЗИНДА (W2-B)
# =============================================================================
#
# *** ЧАРО ИН САНҶИШ АЗ ``referenced_file_ids`` ҶУДОСТ ***
#
# ``referenced_file_ids`` ба саволи «оё ҳазфи ҶИСМОНӢ бехатар аст?» ҷавоб
# медиҳад ва барои ҳамин ҳар пайвандро — ҳам ``PROTECT``, ҳам сатри
# soft-delete-шуда — ба ҳисоб мегирад. Барои ``purge_deleted_files`` ҳамон
# ҷавоб НОДУРУСТ мебуд: ``CRMExportJob.result_file`` ва
# ``DataExportJob.result_file`` ``PROTECT``-анд ва пас аз ``expired`` шудани
# job АБАДӢ ба файл ишора мекунанд. Ин пайванди овезон ҚАРОРДОДИ ТАРҲРЕЗИШУДА
# аст (сатри job таърих аст, байт не), пас санҷиши содда retention-ро барои
# ҳамаи job-ҳои мӯҳлатгузашта абадӣ мебаст ва байтҳо ҳеҷ гоҳ намерафтанд —
# яъне ислоҳ худи ҳамон мушкилро месохт, ки бояд ҳал мекард.
#
# Хатари ВОҚЕӢ танҳо як шакл дорад: майдони ``SET_NULL`` дар сатри ЗИНДА
# (``UnitPublicProfile.cover_image``, ``BuildingPublicProfile.hero_image` …).
# Он на ҳимоя мекунад ва на хато медиҳад — UI ба FK-и мурда ишора мекунад.
# Маҳз ҳамин шакл ин ҷо ҷудо карда мешавад.


def _has_soft_delete(model: type[models.Model]) -> bool:
    """Оё модел сутуни ``deleted_at`` дорад (яъне ``SoftDeleteModel`` аст)?"""
    return any(field.name == "deleted_at" for field in model._meta.fields)


def live_nullable_references(file_ids) -> dict[Any, tuple[str, ...]]:
    """ID-и файл -> ярлиқи пайвандҳои ``SET_NULL``-и сатри ЗИНДА.

    Танҳо ID-ҳое бармегарданд, ки чунин пайванд доранд. Сатри soft-delete-шуда
    ба ҳисоб НАМЕРАВАД: он аллакай аз UI рафтааст ва майдони расми он ба ҳеҷ
    кас нишон дода намешавад.
    """
    remaining = list(dict.fromkeys(file_ids))
    if not remaining:
        return {}

    found: dict[Any, list[str]] = {}
    for ref in incoming_file_relations():
        if ref.on_delete != "SET_NULL":
            continue
        # ``_base_manager`` — ҳамон сабаби ``referenced_file_ids``: manager-и
        # пешфарзи домен сатри soft-delete-шударо пинҳон мекунад, вале ин ҷо
        # филтри «зинда» бояд ОШКОР бошад, на тасодуфӣ.
        queryset = ref.model._base_manager.filter(**{f"{ref.field_name}__in": remaining})
        if _has_soft_delete(ref.model):
            queryset = queryset.filter(deleted_at__isnull=True)
        for value in queryset.values_list(ref.value_expr, flat=True).distinct():
            if value is not None:
                found.setdefault(value, []).append(ref.label)
    return {key: tuple(sorted(labels)) for key, labels in found.items()}


def clear_live_nullable_references(file_id) -> tuple[str, ...]:
    """Ҳар майдони ``SET_NULL``-и сатри ЗИНДАРО, ки ба ин файл ишора мекунад, ``NULL`` мекунад.

    *** ЧАРО ИН ҶО, НА ДАР ``SoftDeleteModel.soft_delete`` ***

    ``soft_delete`` ба 100+ модели лоиҳа тааллуқ дорад ва ҳеҷ чиз дар бораи
    файлҳо намедонад. Илова кардани ин мантиқ ба он ҳар ҳазфи нармро ба
    сканкунии реестри пайвандҳо табдил медод. Ин ҷо бошад доира дақиқ як
    модел аст — ``FileObject``.

    Бармегардонад: ярлиқи майдонҳои тозашуда (барои audit/лог).
    """
    cleared: list[str] = []
    for ref in incoming_file_relations():
        if ref.on_delete != "SET_NULL":
            continue
        queryset = ref.model._base_manager.filter(**{ref.field_name: file_id})
        if _has_soft_delete(ref.model):
            queryset = queryset.filter(deleted_at__isnull=True)
        # ``update`` — на ``save()``: ``save`` сигнал/версия/``updated_at``-и
        # домениро ба ҳаракат меовард ва ҳазфи файл ба таърихи объекти бегона
        # менавишт.
        if queryset.update(**{ref.field_name: None}):
            cleared.append(ref.label)
    return tuple(sorted(cleared))
