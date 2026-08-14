"""Васли индекси ҳуҷҷат ба сервисҳои ВОҚЕИИ домен (Phase 13 — W1-B).

*** МАСЪАЛА, ки ин модул мебандад ***

Дар мавҷи W0-A реестр, ҷадвали индекс ва се амали ``services_index`` тайёр
шуданд, вале ҲЕҶ сигнал васл нашуда буд: индекс танҳо аз task-и шабона
``rebuild_document_index`` пур мешуд. Яъне корманд файлеро бор мекард ва то
шаби ҳамон рӯз онро дар маркази ҳуҷҷат НАМЕДИД. Маркази ҳуҷҷате, ки ҳуҷҷати
имрӯзаро намебинад, ҳамчун абзори корӣ бефоида аст — корбар ба ҷустуҷӯи он
бовар намекунад ва ба саҳифаи домен бармегардад.

*** ЧАРО СИГНАЛ, НА ДАЪВАТИ ОШКОР ДАР 25 СЕРВИС ***

Ду роҳ буд:

(A) ``post_save``/``post_delete`` рӯи 25 модели реестр — васли МАРКАЗӢ;
(B) ``reindex_document(...)`` дар ҳар сервиси домен — 25 ҷои даъват.

Интихоб — (A) ҳамчун АСОС, бо се сабаби ҳалкунанда:

1. **Пӯшиши кафолатнок.** Ҳуҷҷат на танҳо аз сервиси «худӣ» иваз мешавад:
   ``services_document.issue``, endpoint-и админ, shell-и маъмур, ``restore``-и
   soft-delete, cascade аз объекти волид. Роҳи (B) бояд ҲАР яке аз онҳоро дастӣ
   меёфт; ҳар ҷои фаромӯшшуда сатри хомӯшона кӯҳна медод — маҳз ҳамон навъи
   хато, ки ҳеҷ гоҳ хато намедиҳад ва танҳо шикояти корбар онро ошкор мекунад.
2. **Реестр ягона манбаи ҳақиқат мемонад.** Ҳалқаи васл аз худи
   ``DOCUMENT_KINDS`` меравад: навъи НАВ дар реестр ХУДКОР васл мешавад ва касе
   набояд «файли 26-умро» ба ёд орад.
3. **Ҳеҷ сервиси домен даст намерасад.** 25 файли кории соҳиби дигар бе тағйир
   мемонанд — яъне хатари регрессия дар роҳи save-и домен сифр аст.

Заифии (A) НАДИДАНИ амалҳои оммавӣ аст (``bulk_create``, ``queryset.update()``).
Он ҷо даъвати ОШКОР илова мешавад — ниг. ``schedule_reindex_many`` ва ду ҷои
даъват дар ``projects/public_services.py`` ва ``properties/public_services.py``.
Яъне (A) асос аст ва (B) илова, на баръакс.

*** ЧАРО ``transaction.on_commit`` ВА ЧАРО СИНХРОНӢ ***

``on_commit`` — зеро сатри индекс набояд то тасдиқи транзаксия навишта шавад:
save-и бекоршуда (rollback) ҳуҷҷати мавҷуднабударо дар ҷустуҷӯ мегузошт.

СИНХРОНӢ (на task-и Celery) — зеро нархи навиштани сатри индекс ЯК
``update_or_create`` аст (SELECT + INSERT/UPDATE). Task-и алоҳида барои ҳар
save тӯфони task медод: ҳазорҳо паём дар навбат, ҳар яке гаронтар аз худи
навиштани сатр (сериализатсия, брокер, воридоти worker). Ин қарор бо тести
БУҶЕТИ ДАРХОСТ мустаҳкам шудааст:
``tests/test_documents_index_wiring.py::test_indexing_costs_at_most_two_extra_queries``
— сохтани як ҳуҷҷат набояд зиёда аз ду дархости иловагӣ диҳад. Агар касе
``build_entry_fields``-ро гаронтар кунад (масалан ``JOIN``-и нав), тест сурх
мешавад ва қарор аз нав баррасӣ мегардад.

*** ЧАРО ҲАР НОКОМӢ ФУРӮ БУРДА МЕШАВАД ***

Индексатсия амали ҲОСИЛАВӢ аст. Агар навиштани сатри индекс биафтад (майдони
номиваз, база банд, хатои маълумот), амали ДОМЕН — ки аллакай тасдиқ шудааст —
набояд шиканад. Бинобар ин ҳар нокомӣ ба ``log.warning`` меравад ва пеш
намеравад, ва task-и шабона ҳамон сатрро дар reindex-и худ барқарор мекунад.
Ин маҳз ҳамон қарори ``construction/notifications.py`` аст: асари ҷонибӣ ҳеҷ гоҳ
роҳи кориро намекушад.

*** SOFT-DELETE ВА АРХИВ: ДУ РАФТОРИ ГУНОГУН ***

``apps/common/models.py`` ва ``apps/common/domain.py`` ду ҳолати «нест» доранд:

* ``deleted_at`` — нестшавии ТЕХНИКӢ; сатр аз ``Model.objects`` пинҳон аст;
* ``archived_at`` — бойгонии КОРӢ; сатр дар ``Model.objects`` МЕМОНАД.

Индекс маҳз ҳамин фарқро такрор мекунад: ``deleted_at`` сатри индексро НЕСТ
мекунад, ``archived_at`` онро мегузорад. Сабаб на завқ, балки МУВОФИҚАТ бо
``services_index.source_queryset``, ки ``model.objects`` (яъне «зинда, ҳатто
бойгонӣ») мехонад. Агар сигнал ва reindex-и шабона рафтори ГУНОГУН медоштанд,
индекс ҳар шаб «меларзид»: рӯз сатр нест мешуд, шаб бармегашт. Ҳуҷҷати
бойгонӣ ҳамоно бояд ёфт шавад — маҳз барои ҳамин бойгонӣ soft-delete нест.

*** ЧАРО КОРБАР МЕТАВОНАД ВАСЛРО ХОМӮШ КУНАД ***

``settings.DOCUMENTS_INDEX_SIGNALS_ENABLED`` (пешфарз ``True``) — калиди
хомӯшкунӣ барои воридоти оммавии маълумот ва барои ЧЕНАКИ пояи тести буҷети
дархост. Он дар ``config/settings`` эълон намешавад: ``getattr``-и пешфарздор
маънои «набудани танзим = васл кор мекунад»-ро дорад.
"""

from __future__ import annotations

import logging
from typing import Any

from django.conf import settings
from django.db import transaction
from django.db.models.signals import post_delete, post_save

from .registry import DOCUMENT_KINDS
from .services_index import load_model, reindex_document, remove_from_index

log = logging.getLogger("buildhub.documents")

__all__ = [
    "connect",
    "kinds_for_model",
    "schedule_reindex",
    "schedule_reindex_many",
    "schedule_removal",
    "signals_enabled",
]

#: ``label-и модел -> кодҳои навъ``. Як модел метавонад чанд навъ диҳад
#: (ҳоло не, вале реестр инро манъ намекунад), бинобар ин рӯйхат аст.
_MODEL_TO_KINDS: dict[str, tuple[str, ...]] = {}

#: ``dispatch_uid``-и устувор — ``ready()`` дар тест чанд бор даъват шуданаш
#: мумкин аст ва бе ин калид ҳар сатр ду бор индексатсия мешуд.
_SAVE_UID = "documents_index_post_save"
_DELETE_UID = "documents_index_post_delete"


def signals_enabled() -> bool:
    """Калиди хомӯшкунӣ — ниг. docstring-и модул."""
    return bool(getattr(settings, "DOCUMENTS_INDEX_SIGNALS_ENABLED", True))


def kinds_for_model(model: Any) -> tuple[str, ...]:
    """Кодҳои навъи реестр барои як модел (холӣ — модел ҳуҷҷат нест)."""
    return _MODEL_TO_KINDS.get(model._meta.label, ())


# =============================================================================
# Ба навбат гузоштани кор — ЯГОНА ҷои ``on_commit`` ва фурӯ бурдани хато
# =============================================================================
def _safely(action: str, kind_code: str, object_id: Any, work: Any) -> None:
    try:
        work()
    except Exception:
        # Ниг. «ЧАРО ҲАР НОКОМӢ ФУРӮ БУРДА МЕШАВАД» дар docstring-и модул.
        log.warning(
            "documents_index_write_failed",
            exc_info=True,
            extra={"action": action, "document_kind": kind_code, "object_id": str(object_id)},
        )


def schedule_reindex(kind_code: str, obj: Any) -> None:
    """Пас аз commit сатри индекси ЯК ҳуҷҷатро менависад."""
    if not signals_enabled():
        return
    object_id = obj.pk
    transaction.on_commit(
        lambda: _safely("reindex", kind_code, object_id, lambda: reindex_document(kind_code, obj))
    )


def schedule_reindex_many(kind_code: str, objects: Any) -> None:
    """Ҳамон кор барои амали ОММАВӢ (``bulk_create``), ки сигнал намебинад.

    Объектҳо ҲОЛО ба рӯйхат табдил дода мешаванд, на дар ``on_commit``: агар
    даъваткунанда generator диҳад, он то commit «холӣ» мешуд ва ҳеҷ чиз
    индексатсия намешуд — доми хомӯш.
    """
    for obj in list(objects):
        schedule_reindex(kind_code, obj)


def schedule_removal(kind_code: str, object_id: Any, company_id: Any) -> None:
    """Пас аз commit сатри индексро ПУРРА мебарорад."""
    if not signals_enabled():
        return
    transaction.on_commit(
        lambda: _safely(
            "remove",
            kind_code,
            object_id,
            lambda: remove_from_index(kind_code, object_id, company_id),
        )
    )


# =============================================================================
# Худи қабулкунандагон
# =============================================================================
def _on_saved(sender: Any, instance: Any, raw: bool = False, **kwargs: Any) -> None:
    """``post_save`` — ҳам сохтан, ҳам навсозӣ, ҳам soft-delete/restore.

    ``raw=True`` (``loaddata``) сарфи назар мешавад: он вақт объектҳои алоқаманд
    ҳанӯз вуҷуд надоранд ва ҳар ``resolve_path`` ба хато меафтод.
    """
    if raw:
        return
    for kind_code in kinds_for_model(sender):
        if getattr(instance, "deleted_at", None) is not None:
            # Soft-delete — сатр бароварда мешавад (ниг. docstring-и модул).
            schedule_removal(kind_code, instance.pk, getattr(instance, "company_id", None))
        else:
            schedule_reindex(kind_code, instance)


def _on_deleted(sender: Any, instance: Any, **kwargs: Any) -> None:
    """``post_delete`` — нестшавии ҶИСМОНӢ ва cascade аз объекти волид."""
    for kind_code in kinds_for_model(sender):
        schedule_removal(kind_code, instance.pk, getattr(instance, "company_id", None))


# =============================================================================
# Васл
# =============================================================================
def connect() -> None:
    """Ҳалқа аз РЕЕСТР меравад — навъи нав худкор васл мешавад.

    ``dispatch_uid`` барои ҳар модел ЯГОНА аст, бинобар ин даъвати такрории
    ``connect()`` (``ready()`` дар тест) сигналро дучанд намекунад.
    """
    _MODEL_TO_KINDS.clear()
    for code, kind in DOCUMENT_KINDS.items():
        model = load_model(kind)
        label = model._meta.label
        _MODEL_TO_KINDS[label] = (*_MODEL_TO_KINDS.get(label, ()), code)
        post_save.connect(_on_saved, sender=model, dispatch_uid=f"{_SAVE_UID}:{label}")
        post_delete.connect(_on_deleted, sender=model, dispatch_uid=f"{_DELETE_UID}:{label}")
