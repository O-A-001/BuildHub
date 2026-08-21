"""Пур кардан ва пурсидани индекси ҳуҷҷат (Phase 13).

*** СЕ АМАЛИ ЯГОНА ***

* ``reindex_document(kind, obj)`` — як объекти домен → як сатри индекс;
* ``remove_from_index(kind, object_id, company)`` — сатрро ПУРРА нест мекунад;
* ``reindex_kind(company, kind)`` — тамоми як навъро аз нав месозад.

Ҳар се ИДЕМПОТЕНТанд: иҷрои такрорӣ ҳамон натиҷаро медиҳад ва сатри дубора
намесозад (``update_or_create`` рӯи маҳдудияти ``(company, kind, object_id)``).

*** КӢ ИН СЕ АМАЛРО ДАЪВАТ МЕКУНАД (W1-B) ***

Аз мавҷи W1-B индекс дигар қарзи «то як шабонарӯз кӯҳна» НАДОРАД. Се
даъваткунанда ҳаст ва ҳар се ҲАМОН се амалро истифода мебаранд:

* ``apps/documents/signals.py`` — ``post_save``/``post_delete`` рӯи ҳамаи
  моделҳои реестр, дар ``transaction.on_commit``. Роҳи АСОСӢ (сабаби интихоб
  дар docstring-и ҳамон модул);
* даъвати ОШКОРи ``schedule_reindex_many`` дар ду ҷои ``bulk_create``, ки
  сигнал онҳоро намебинад;
* ``rebuild_document_index`` — task-и шабона ва фармони backfill, ки ҳамчун
  тӯри бехатарӣ мемонад (``queryset.update()``, мигратсияи маълумот,
  барқарорсозии базаи эҳтиётӣ).

Майдони ``indexed_at`` дар ҷавоби ``GET /documents/`` ҳамоно мемонад: он ҳоло
синну соли сатрро на ҳамчун огоҳӣ, балки ҳамчун далели тозагӣ нишон медиҳад.

*** ``project_id`` ДЕНОРМАЛИЗАТСИЯ АСТ — КӢ ОНРО ҲАМОҲАНГ НИГОҲ МЕДОРАД ***

Доираи лоиҳа наметавонад ҳангоми пурсиш ҳисоб шавад: он гоҳ як ``GET
/documents/`` ба 27 ``JOIN``-и шартӣ (аз ``project`` то
``downtime.equipment.current_project``) табдил меёфт — маҳз ҳамон ``UNION``-и
27 ҷадвал, ки ин индекс барои гурехтан аз он сохта шудааст. Бинобар ин лоиҳа
ЯК бор ҳангоми индексатсия ҳисоб мешавад ва дар сутуни ``project_id``
менишинад.

Нархи ҳар денормализатсия ҳамоҳангист, ва он ин ҷо маҳз ДУ ҷой дорад — ҳеҷ
ҷои сеюм нест ва набояд бошад:

1. ``build_entry_fields`` — ЯГОНА ҷои ҳисоби ``project_id``. Ҳар се роҳи
   навиштани индекс (сигнали ``post_save``, ``schedule_reindex_many``-и
   ошкор ва ``reindex_kind``) маҳз аз он мегузаранд, бинобар ин сатри навро
   бе лоиҳа сохтан ғайриимкон аст;
2. ``rebuild_document_index`` (фармон + task-и шабона) — тӯри бехатарӣ, ки
   ҳамон ``build_entry_fields``-ро барои ҳар сатр аз нав медавонад. Аз ин рӯ
   ҳар иҷрои он ``project_id``-ро ТАЗА мекунад, на тоза.

``backfill_project_ids`` роҳи сеюм НЕСТ: он ҳамон ``registry.project_field``
ва ҳамон ``resolve_path``-ро истифода мебарад ва танҳо барои мигратсияи
деплой вуҷуд дорад (сатрҳои то ин мавҷ индексшуда).

*** ҶУСТУҶӮ: ДУ РОҲ ***

PostgreSQL — ``SearchVector``/``SearchQuery`` бо конфигуратсияи ``simple``
(сабаби интихоб дар ``models_index``). SQLite — ``icontains`` рӯи чор майдони
ҳамон вазн. Ҳарду роҳ ЯК қарордод доранд: ҳамон филтрҳо, ҳамон тартиб, ҳамон
шакли сатр — то тесте, ки дар SQLite сабз аст, дар PostgreSQL ваъдаи бардурӯғ
надиҳад.
"""

from __future__ import annotations

import datetime as dt
import logging
import re
from typing import Any, Final

from django.db import connection, transaction
from django.db.models import Q, QuerySet
from django.utils import timezone

from .models_index import DocumentIndexEntry
from .registry import DOCUMENT_KINDS, DocumentKind, resolve_path

log = logging.getLogger("buildhub.documents")

__all__ = [
    "SEARCH_CONFIG",
    "backfill_project_ids",
    "index_queryset",
    "load_model",
    "reindex_company",
    "reindex_document",
    "reindex_kind",
    "remove_from_index",
    "search_index",
    "supports_full_text_search",
]

#: Конфигуратсияи луғати PostgreSQL — сабаби интихоб дар ``models_index``.
SEARCH_CONFIG: Final = "simple"

#: Токени ҷустуҷӯ: ҳарф ё рақам, бе ҳеҷ оператори `tsquery`.
#:
#: `\w` дар Python пешфарз Unicode аст, пас кириллӣ ва лотинӣ ҳарду
#: мегузаранд. Зери хат (`_`) низ ба `\w` дохил мешавад ва барои `tsquery`
#: безарар аст.
_SEARCH_TOKEN_RE: Final = re.compile(r"\w+", re.UNICODE)

#: Вазнҳои FTS — ``title``/``number`` муҳимтарин, ``owner_label`` контекст.
_SEARCH_WEIGHTS: Final[tuple[tuple[str, str], ...]] = (
    ("title", "A"),
    ("number", "A"),
    ("filename", "B"),
    ("owner_label", "C"),
)

#: Ҳадди дарозии матн — сутунҳо маҳдуданд ва бурида шудани хомӯш дар база
#: (PostgreSQL хато медиҳад, SQLite хомӯш мебурад) роҳ дода намешавад.
_MAX_LENGTHS: Final[dict[str, int]] = {
    "title": 500,
    "number": 128,
    "filename": 255,
    "owner_label": 255,
    "status": 32,
}


def supports_full_text_search() -> bool:
    """Оё база FTS дорад. Ягона ҷои қарори vendor дар тамоми модул."""
    return connection.vendor == "postgresql"


def _text(value: Any, field: str) -> str:
    if value is None:
        return ""
    text = str(value).strip()
    limit = _MAX_LENGTHS.get(field)
    return text[:limit] if limit else text


def _as_date(value: Any) -> dt.date | None:
    if value is None:
        return None
    if isinstance(value, dt.datetime):
        return timezone.localtime(value).date() if timezone.is_aware(value) else value.date()
    if isinstance(value, dt.date):
        return value
    return None


def build_entry_fields(kind: DocumentKind, obj: Any) -> dict[str, Any]:
    """Объекти доменро ба майдонҳои сатри индекс табдил медиҳад.

    Функсияи ТОЗА (pure) — базаро намезанад, бинобар ин дар тест мустақим
    санҷида мешавад ва ҳар навъи нави реестр бе фикстура тафтиш мегардад.
    """
    file_obj = resolve_path(obj, kind.file_field)
    owner = resolve_path(obj, kind.owner_field) if kind.owner_field else None
    # Роҳ дар реестр эълон ва ҳангоми import тафтиш шудааст
    # (``registry._check_project_path``), бинобар ин ин ҷо ҳеҷ ҳолати
    # «майдони ношинос» нест — танҳо ҳалқаи ``None``-и қонунӣ.
    project = resolve_path(obj, kind.project_field) if kind.project_field else None
    document_date = _as_date(resolve_path(obj, kind.date_field)) if kind.date_field else None
    if document_date is None:
        document_date = _as_date(getattr(obj, "created_at", None))
    return {
        "title": _text(resolve_path(obj, kind.title_field), "title"),
        "number": _text(resolve_path(obj, kind.number_field), "number"),
        "filename": _text(getattr(file_obj, "original_filename", None), "filename"),
        "owner_label": _text(owner, "owner_label"),
        "owner_id": getattr(owner, "pk", None),
        "module": kind.module,
        "is_confidential": kind.is_confidential(obj),
        "project_id": getattr(project, "pk", None),
        "status": _text(resolve_path(obj, kind.status_field), "status"),
        "document_date": document_date,
        "file_id": getattr(file_obj, "pk", None),
    }


def _apply_search_vector(entry_ids: list[Any]) -> None:
    """``search_vector``-ро барои сатрҳои додашуда аз нав ҳисоб мекунад.

    Дар SQLite ҳеҷ коре намекунад (``tsvector`` нест). Ҳисоб бо ЯК ``UPDATE``
    меравад, на бо ҳалқа: reindex-и як ширкат метавонад даҳҳо ҳазор сатр дошта
    бошад ва ҳалқа онро ба даҳҳо ҳазор дархост табдил медод.
    """
    if not entry_ids or not supports_full_text_search():
        return
    from django.contrib.postgres.search import SearchVector

    vector = None
    for field, weight in _SEARCH_WEIGHTS:
        piece = SearchVector(field, weight=weight, config=SEARCH_CONFIG)
        vector = piece if vector is None else vector + piece
    DocumentIndexEntry.all_objects.filter(pk__in=entry_ids).update(search_vector=vector)


@transaction.atomic
def reindex_document(kind_code: str, obj: Any) -> DocumentIndexEntry:
    """Як ҳуҷҷати доменро дар индекс менависад (ё навсозӣ мекунад)."""
    kind = DOCUMENT_KINDS[kind_code]
    company_id = getattr(obj, "company_id", None)
    if company_id is None:
        # Ҳар навъи реестр ``TenantOwnedModel`` аст; ин ҳолат маънои хатои
        # барномасозиро дорад ва хомӯш гузошта намешавад.
        raise ValueError(f"documents: объекти навъи «{kind_code}» ``company_id`` надорад")
    entry, _created = DocumentIndexEntry.all_objects.update_or_create(
        company_id=company_id,
        kind=kind.code,
        object_id=obj.pk,
        defaults=build_entry_fields(kind, obj),
    )
    _apply_search_vector([entry.pk])
    return entry


def remove_from_index(kind_code: str, object_id: Any, company: Any = None) -> int:
    """Сатрро ПУРРА нест мекунад (soft-delete нест — ниг. ``models_index``)."""
    queryset = DocumentIndexEntry.all_objects.filter(kind=kind_code, object_id=object_id)
    if company is not None:
        queryset = queryset.filter(company=company)
    deleted, _detail = queryset.delete()
    return deleted


def load_model(kind: DocumentKind) -> Any:
    """Модели доменро аз ``model_path``-и реестр мегирад.

    ЯГОНА ҷои табдили «сатр → синфи модел» дар модул. ``signals.connect()`` низ
    маҳз ҳаминро истифода мебарад, то реестр ва васли сигнал ҳеҷ гоҳ ду роҳи
    гуногуни ҳалли ҳамон роҳ надошта бошанд.
    """
    from importlib import import_module

    module_path, _, class_name = kind.model_path.rpartition(".")
    return getattr(import_module(module_path), class_name)


def source_queryset(kind: DocumentKind, company: Any) -> QuerySet[Any]:
    """Сатрҳои ЗИНДАи домен барои як навъ ва як ширкат.

    ``all_objects`` истифода НАМЕШАВАД: ҳуҷҷати soft-delete-шуда набояд дар
    маркази ҳуҷҷат пайдо шавад. Ҳуҷҷати БОЙГОНӢ (``archived_at``) баръакс
    мемонад — ``model.objects`` онро намепӯшонад ва маркази ҳуҷҷат бояд
    ҳуҷҷати бойгониро ёбад (ниг. ``apps/common/domain.py``). Ҳамин фарқро
    ``signals.py`` низ такрор мекунад.
    """
    model = load_model(kind)
    queryset = model.objects.filter(company=company)
    # ``project_field`` низ ба ``select_related`` меафтад: бе он ҳар сатри
    # reindex барои ҳар ҳалқаи роҳ як ``SELECT``-и иловагӣ мекард ва
    # ``reindex_kind``-и ширкати калон ба N+1-и чандқабата табдил меёфт.
    select = [part for part in (kind.owner_field, kind.file_field, kind.project_field) if part]
    if select:
        queryset = queryset.select_related(*[path.replace(".", "__") for path in select])
    return queryset


def reindex_kind(company: Any, kind_code: str, *, batch_size: int = 500) -> int:
    """Тамоми як навъро барои як ширкат аз нав месозад; шумораи сатрҳо.

    *** ТОЗАКУНИИ САТРҲОИ ЯТИМ ***

    Сатри ятим он аст, ки объекти манбаи он дигар нест (нест шуд, soft-delete
    гирифт ё ба ширкати дигар нарасид). Бе тозакунӣ индекс оҳиста-оҳиста бо
    сатрҳои мурда пур мешуд ва ҳуҷҷати нестшуда абадан дар ҷустуҷӯ мемонд.

    Муқоиса дар ПАЙТОН меравад, на бо ``exclude(object_id__in=[...])``. Сабаб:
    рӯйхати ``IN`` бо ҳамаи ID-ҳои навъ мерафт ва ширкати дорои даҳҳо ҳазор
    ҳуҷҷат ба ҳудуди параметрҳои драйвер мезад (SQLite — ``too many SQL
    variables``; PostgreSQL — плани даҳшатнок). Ҳоло сатрҳои индекс ҷараёнӣ
    хонда мешаванд ва танҳо ID-ҳои ЯТИМ ба ҳазфи БАСТА(batch) мераванд, яъне
    шумораи параметрҳо ҳеҷ гоҳ аз ``batch_size`` зиёд намешавад.

    Аломати вақт (``indexed_at``) ҳамчун меъёр ИСТИФОДА НАМЕШАВАД: дақиқии
    соати система дар Windows ба чанд миллисония мерасад ва сатри навакак
    навишташуда метавонад ҳамон мӯҳри вақтро бо оғози гузариш дошта бошад —
    он гоҳ тозакунӣ сатри ЗИНДАро мебурд. Хатои чунин навъ хомӯш ва
    таҷдидшаванда нест — маҳз он чизе, ки дар индекс набояд бошад.
    """
    kind = DOCUMENT_KINDS[kind_code]
    seen: set[Any] = set()
    for obj in source_queryset(kind, company).iterator(chunk_size=batch_size):
        reindex_document(kind.code, obj)
        seen.add(obj.pk)

    entries = DocumentIndexEntry.all_objects.filter(company=company, kind=kind.code)
    orphan_pks = [
        entry_pk
        for entry_pk, object_id in entries.values_list("pk", "object_id").iterator(
            chunk_size=batch_size
        )
        if object_id not in seen
    ]
    removed = 0
    for start in range(0, len(orphan_pks), batch_size):
        deleted, _detail = DocumentIndexEntry.all_objects.filter(
            pk__in=orphan_pks[start : start + batch_size]
        ).delete()
        removed += deleted
    if removed:
        log.info(
            "documents_index_pruned",
            extra={"document_kind": kind.code, "removed": removed},
        )
    return len(seen)


def backfill_project_ids(*, batch_size: int = 500) -> int:
    """Сутуни ``project_id``-и сатрҳои МАВҶУДАи индексро пур мекунад.

    *** ЧАРО ИН ФУНКСИЯ ҶУДО АЗ ``reindex_kind`` АСТ ***

    ``reindex_kind`` сатрро ПУРРА аз нав менависад (ном, рақам, ҳолат, сана,
    вектори ҷустуҷӯ) ва барои мигратсияи деплой хеле вазнин аст: он ҳар
    сатрро як ``UPDATE``-и алоҳида ва як ҳисоби ``tsvector`` медиҳад. Ин ҷо
    ТАНҲО як сутуни нав лозим аст, бинобар ин сатрҳо бо ``bulk_update``-и
    баста навсозӣ мешаванд ва ``search_vector`` умуман даст намехӯрад.

    Функсия ИДЕМПОТЕНТ аст: иҷрои такрорӣ ҳамон қиматҳоро мегузорад.
    Сатре, ки объекти манбаи он дигар нест (ятим), ``project_id=None``
    мегирад ва ҳамон тавре коркард мешавад, ки реестр мегӯяд — тозакунии
    ятимҳо кори ``reindex_kind`` мемонад, на кори ин ҷо.

    Бармегардонад: шумораи сатрҳои ТАҒЙИРЁФТА.
    """
    updated = 0
    for code, kind in DOCUMENT_KINDS.items():
        if not kind.project_field:
            # Навъи ба лоиҳа набаста — ``project_id`` ҳамеша ``NULL`` мемонад.
            continue
        entries = list(
            DocumentIndexEntry.all_objects.filter(kind=code).only("pk", "object_id", "project_id")
        )
        if not entries:
            continue
        model = load_model(kind)
        # objects (на all_objects) — ҳамон қарори source_queryset:
        # сатре, ки ба ҳуҷҷати soft-delete-шуда ишора мекунад, ятим аст ва
        # project_id=None мегирад; тозакунии он кори reindex_kind аст.
        by_pk = {
            obj.pk: obj
            for obj in model.objects.filter(
                pk__in=[entry.object_id for entry in entries]
            ).select_related(kind.project_field.replace(".", "__"))
        }
        dirty = []
        for entry in entries:
            project = resolve_path(by_pk.get(entry.object_id), kind.project_field)
            value = getattr(project, "pk", None)
            if entry.project_id != value:
                entry.project_id = value
                dirty.append(entry)
        for start in range(0, len(dirty), batch_size):
            DocumentIndexEntry.all_objects.bulk_update(
                dirty[start : start + batch_size], ["project_id"]
            )
        updated += len(dirty)
    if updated:
        log.info("documents_index_project_backfilled", extra={"rows": updated})
    return updated


def reindex_company(company: Any) -> dict[str, int]:
    """Ҳамаи навъҳоро барои як ширкат аз нав месозад: ``код -> шумора``."""
    return {code: reindex_kind(company, code) for code in DOCUMENT_KINDS}


# =============================================================================
# Пурсиш
# =============================================================================
def _project_scope_condition(code: str, project_scope: tuple[Any, ...] | None) -> Q:
    """Шарти доираи лоиҳа барои ЯК навъ — ЯГОНА ҷои ин қарор дар модул.

    ``project_scope``:
    ``None`` = бе маҳдудият; ``tuple`` = маҳз ҳамин лоиҳаҳо; ``()`` = ҲЕҶ
    лоиҳа (ҳамон қарордоди ``authz.project_scope_ids`` — ``None`` ва ``()``
    ҲЕҶ ГОҲ якхела коркард намешаванд).

    Се роҳ, ки аз реестр меоянд (сабаби ҳар яке дар ``registry``):

    * навъи бе ``project_field`` → ``Q()``: доира ба он умуман зада намешавад;
    * ``project_nullable=True`` → ``IN (…) OR IS NULL``;
    * вагарна → ``IN (…)`` ва бас, яъне сатри бе лоиҳа ПИНҲОН мемонад.
    """
    if project_scope is None:
        return Q()
    kind = DOCUMENT_KINDS[code]
    if not kind.project_field:
        return Q()
    condition = Q(project_id__in=list(project_scope))
    if kind.project_nullable:
        condition |= Q(project_id__isnull=True)
    return condition


def index_queryset(
    company: Any,
    allowed_kinds: dict[str, bool],
    project_scope: tuple[Any, ...] | None = None,
) -> QuerySet[DocumentIndexEntry]:
    """Сатрҳои РАВОи як корбар — ҳастаи амниятии тамоми модул.

    ``allowed_kinds`` аз ``registry.kinds_for_permissions`` меояд:
    ``код -> оё сатрҳои МАХФИИ он низ равоянд``. Навъе, ки дар луғат нест,
    умуман филтр мешавад — на 403, балки НАБУДАН. Ин қасдан аст: рӯйхати
    федератсияшуда набояд ба воситаи «мавҷудияти ҳуҷҷат»-ро фош кардан табдил
    ёбад (ҳамон қарори ``TenantScopedViewSetMixin``, ки объекти ширкати бегонаро
    404 медиҳад, на 403).

    Луғати ХОЛӢ ``none()`` медиҳад — на «ҳама», ки хатои классикии филтр аст.

    *** ДОИРАИ ЛОИҲА — ҚАБАТИ СЕЮМ ***

    Се филтр дар ЯК шарт ҷамъ мешаванд ва ҳар се ҲАТМианд: ширкат → навъ +
    махфият → лоиҳа. Доира ба ҳар навъ ҶУДО зада мешавад, зеро роҳи лоиҳа ва
    маънои ``NULL`` дар ҳар навъ дигар аст (ниг. ``_project_scope_condition``).

    Ин ЯГОНА ҷоест, ки ҳар се сарҳади маркази ҳуҷҷат аз он мегузаранд —
    феҳрист (``GET /documents/``), ҷустуҷӯ (``/documents/search/``) ва
    СОДИРОТ (``/documents/export/``). Бинобар ин содирот наметавонад доираи
    аз экран ФАРҚКУНАНДА дошта бошад: ҳарду як функсияро даъват мекунанд.
    """
    queryset = DocumentIndexEntry.objects.filter(company=company)
    if not allowed_kinds:
        return queryset.none()
    condition = Q(pk__in=[])
    for code, with_confidential in allowed_kinds.items():
        kind_filter = Q(kind=code)
        if not with_confidential:
            kind_filter &= Q(is_confidential=False)
        kind_filter &= _project_scope_condition(code, project_scope)
        condition |= kind_filter
    return queryset.filter(condition)


def search_index(
    queryset: QuerySet[DocumentIndexEntry], query: str
) -> QuerySet[DocumentIndexEntry]:
    """Ҷустуҷӯи матнӣ — FTS дар PostgreSQL, ``icontains`` дар SQLite.

    Ҳарду роҳ ЯК қарордод доранд (ниг. docstring-и модул). Дар PostgreSQL
    натиҷа бо ``rank`` тартиб дода мешавад; дар SQLite тартиби пешфарзи модел
    мемонад, зеро вазн бе ``tsvector`` маъно надорад — ва ин фарқ ошкоро
    ҳуҷҷат шудааст, то касе аз тести SQLite ба рейтинги production бовар
    накунад.
    """
    term = (query or "").strip()
    if not term:
        return queryset
    if supports_full_text_search():
        from django.contrib.postgres.search import SearchQuery, SearchRank

        # *** ЧАРО ПАҲЛӮИ `websearch` ПУРСИШИ ПЕШВАНДӢ ҲАСТ ***
        #
        # `SEARCH_CONFIG` = `"simple"` — ҳеҷ стемминг. Дар тоҷикӣ пасванд
        # ҳатмист (`-и`, `-ро`, `-ҳо`), бинобар ин корбар қариб ҳеҷ гоҳ ба
        # лексемаи дақиқ намезанад. Дар стеки зинда чунин чен шуд:
        #
        #     ?q=Шартномаи  -> count 2
        #     ?q=шартнома   -> count 0     ← ҳамон ҳуҷҷатҳо
        #     ?q=Семент     -> count 1
        #     ?q=семен      -> count 0
        #
        # Яъне ҷустуҷӯ танҳо ҳангоми АЙНАН навиштани шакли пурра кор мекард.
        #
        # `to_tsquery('simple', 'шартнома:*')` пешвандро мегирад. Он бо
        # `websearch` ИВАЗ намешавад, балки бо `|` ҳамроҳ мешавад: `websearch`
        # ибораи дар нохунак ва оператори `or`-и корбарро мефаҳмад, ва он
        # рафтор набояд гум шавад.
        #
        # *** ЧАРО ИН SQL-ИНЪЕКСИЯ НЕСТ ***
        #
        # `search_type="raw"` матнро ҳамчун синтаксиси `tsquery` мегирад, пас
        # `&`, `|`, `!`, `(` -и корбар маъно пайдо мекунанд. Барои ҳамин
        # токенҳо ТОЗА карда мешаванд: ҳар чизе, ки ҳарф ё рақам нест,
        # партофта мешавад. Пас аз он дар сатр ҷуз `:*` ва `&` ҳеҷ оператор
        # намемонад.
        tokens = [t for t in _SEARCH_TOKEN_RE.findall(term) if t]
        search_query = SearchQuery(term, config=SEARCH_CONFIG, search_type="websearch")
        if tokens:
            prefix = " & ".join(f"{token}:*" for token in tokens)
            search_query = search_query | SearchQuery(
                prefix, config=SEARCH_CONFIG, search_type="raw"
            )
        return (
            queryset.filter(search_vector=search_query)
            .annotate(rank=SearchRank("search_vector", search_query))
            .order_by("-rank", "-document_date", "-created_at")
        )
    return queryset.filter(
        Q(title__icontains=term)
        | Q(number__icontains=term)
        | Q(filename__icontains=term)
        | Q(owner_label__icontains=term)
    )
