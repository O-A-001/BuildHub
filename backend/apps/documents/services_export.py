"""Содироти CSV-и реестри федератсияшуда (Phase 13, W3-A).

*** КАДОМ ХОЛИГОҲРО ИН МОДУЛ МЕБАНДАД ***

``document.export`` дар ``apps/permissions/constants.py`` ва scope-и throttle-и
``document_export`` дар ``config/settings/base.py`` аллакай ЭЪЛОН шуда буданд,
вале ҳеҷ view вуҷуд надошт: иҷозате, ки ҳеҷ дарро намекушояд, ва ҳадде, ки ҳеҷ
чизро маҳдуд намекунад. Ин ҳамон намунаи «имконияти фурӯхташудаи холӣ»-ест, ки
Phase 12 рад кард — ё бояд кор кунад, ё бояд бардошта шавад. Ин мавҷ роҳи
КОРКУНАНДАро месозад.

*** ҚОИДАИ ЯГОНАИ АМНИЯТӢ — СОДИРОТ ДАРИ ПАСИ ФЕҲРИСТ НЕСТ ***

Содирот АЙНАН ҳамон ``services_index.index_queryset``-ро истифода мебарад, ки
``GET /documents/`` мебарад. Ҳеҷ филтри худӣ, ҳеҷ «оптимизатсия»-и такрорӣ:

* ҳар сатр аз рӯи ``DocumentKind.view_permission``-и навъи ХУДАШ филтр мешавад;
* сатри махфӣ илова бар он ``confidential_permission``-ро талаб мекунад;
* сатри ширкати бегона умуман дар queryset нест.

Агар ин ҷо як филтри ҷудогона навишта мешуд, содирот дар як мавҷи оянда аз
феҳрист «ҷудо» мешуд ва як иҷозати сатҳи ``medium`` ба мазмуни шартномаҳо,
ҳисобномаҳо ва ҳуҷҷатҳои кадрӣ роҳ мекушод. Тести
``test_export_hides_rows_of_kinds_the_user_cannot_view`` маҳз ҳаминро месанҷад
бо ҲАМОН сенарияи тести феҳрист.

*** ЧАРО ҶАРАЁН (STREAMING), НА ЯК САТРИ БУЗУРГ ***

Феҳристи як ширкат метавонад даҳҳо ҳазор сатр дошта бошад. ``generate_csv``-и
``apps/crm/services_exports.py`` тамоми ҷадвалро дар хотира месозад — он ҷо ин
дуруст аст (файл ба S3 меравад ва ҳадди 100 000 сатр дорад), вале ин ҷо ҷавоб
МУСТАҚИМ ба мизоҷ меравад ва хотираи як воркер набояд ба ҳаҷми ширкат вобаста
бошад. Бинобар ин ``StreamingHttpResponse`` + генератор + ``iterator(chunk_size)``.

*** БУРИДАНИ ХОМӮШ МАНЪ АСТ ***

Ҳадди ``MAX_EXPORT_ROWS`` ҳаст, вале он ҲЕҶ ГОҲ хомӯш кор намекунад. Ҳангоми
буридан ДУ эълони ошкор меравад:

1. сарлавҳаҳои HTTP (``X-Export-Truncated``/``X-Export-Total``/…) — барои UI;
2. сатри ОХИРини худи CSV бо маркери ``__truncated__`` — барои одаме, ки файлро
   дар Excel мекушояд ва ҳеҷ гоҳ сарлавҳаи HTTP-ро намебинад.

Танҳо сарлавҳа кофӣ набуд: ҳангоми CORS сарлавҳаи хусусӣ бе
``Access-Control-Expose-Headers`` ба JS намерасад ва корбар файли «пурра»-и
буридашударо мегирад — маҳз ҳамон дурӯғи хомӯше, ки манъ аст.

*** ЧАРО САРЛАВҲАИ CSV КОДҲОИ УСТУВОР АСТ, НА МАТНИ ТАРҶУМАШУДА ***

Тамоми маркази ҳуҷҷат бо калидҳои i18n кор мекунад (``label_key``), на бо матни
тайёр — ҳамон қарори ``FeatureDefinition`` ва ``EventDefinition``. Сарлавҳаи
матнӣ ин қарордодро мешикаст:

* лоиҳа корбари ТОҶИКӢ ва РУСӢ дорад ва «забони серверӣ» вуҷуд надорад —
  ҳар интихоб барои нисфи корбарон нодуруст мебуд;
* файли содирот аксаран ба скрипт/1С/Excel-и мураттабшуда меравад, ва сарлавҳаи
  ба забон вобаста ҳар тарҷумаро ба вайроншавии интегратсия табдил медод;
* тестҳо ба матни тарҷума баста мешуданд.

Бинобар ин сарлавҳа кодҳои МОШИНХОНи устувор аст (``kind``, ``title``…) — ҳамон
номҳое, ки дар JSON-и ``GET /documents/`` ҳастанд. Frontend, ки ин файлро барои
одам месозад, ҳамон ``documents.export.columns.*``-ро тарҷума карда метавонад.

*** ЧАРО BOM (``utf-8-sig``) ***

Excel дар Windows CSV-и бе BOM-ро бо кодировкаи системавӣ (cp1251) мекушояд ва
матни кириллӣ/тоҷикӣ ба «крокозябра» табдил меёбад. Ин ҳамон қарори
``crm.services_exports.generate_csv`` аст ва ин ҷо ошкоро такрор мешавад, зеро
корбари асосии ин файл маҳз Excel аст. BOM танҳо ЯК бор — дар аввалин порчаи
ҷараён.
"""

from __future__ import annotations

import csv
import datetime as dt
import io
import re
import uuid
from collections.abc import Iterator
from dataclasses import dataclass
from typing import Any, Final

from django.conf import settings
from django.db.models import QuerySet

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.crm.services_exports import render_cell

from . import services_index
from .models_index import DocumentIndexEntry
from .registry import DOCUMENT_MODULES, require_kind
from .serializers import entry_url

__all__ = [
    "AUDIT_ACTION",
    "AUDIT_ENTITY_TYPE",
    "CSV_COLUMNS",
    "CSV_CONTENT_TYPE",
    "EXPORT_PERMISSION",
    "MAX_EXPORT_ROWS",
    "TRUNCATION_MARKER",
    "ExportFilters",
    "content_disposition",
    "export_filename",
    "export_queryset",
    "max_export_rows",
    "parse_filters",
    "record_export",
    "stream_csv",
]

#: Иҷозати ВОҚЕИИ содирот. Он ТАНҲО дари вурудро мекушояд — ниг. қоидаи
#: амниятии docstring-и модул.
EXPORT_PERMISSION: Final = "document.export"

#: Ҳадди ПЕШФАРЗи сатр. Панҷоҳ ҳазор сатр тақрибан 10–15 МБ CSV аст: ин ҳанӯз
#: файлест, ки Excel мекушояд ва почта мебарад. Аз он зиёд «содирот» нест —
#: он нусхабардории базаи маълумот аст ва бояд роҳи худро дошта бошад.
MAX_EXPORT_ROWS: Final = 50_000

#: Андозаи порчаи ``iterator()``. Ҳамон тартиби ``services_index.reindex_kind``.
CHUNK_SIZE: Final = 1_000

CSV_CONTENT_TYPE: Final = "text/csv; charset=utf-8"

#: Сарлавҳаи CSV — кодҳои МОШИНХОН (ниг. сабаб дар docstring-и модул).
#: Тартиб ҚАРОРДОДИ ОММАВӢ аст: сутуни нав ҳамеша ба ОХИР илова мешавад,
#: вагарна ҳар скрипти мизоҷ дар як шаб вайрон мешавад.
CSV_COLUMNS: Final[tuple[str, ...]] = (
    "kind",
    "title",
    "number",
    "module",
    "owner",
    "document_date",
    "is_confidential",
    "status",
    "url",
)

#: Маркери сатри охирини бурида. Бо ``_`` сар мешавад — ҳеҷ коди навъ чунин
#: нест, бинобар ин parser-и мизоҷ онро бо сатри воқеӣ омехта карда наметавонад.
TRUNCATION_MARKER: Final = "__truncated__"

#: Аудит — ҳамон қарордоди ``executive_report``.
AUDIT_ACTION: Final = "document.exported"
AUDIT_ENTITY_TYPE: Final = "document_export"

#: Ҳарфҳои РАВО дар номи файл. Ҳар чизи дигар ба ``-`` иваз мешавад: номи
#: ширкат метавонад нохунак, дарзи нав ё ``/`` дошта бошад ва он мустақим ба
#: сарлавҳаи ``Content-Disposition`` мерафт (тазриқи сарлавҳа).
_UNSAFE_FILENAME = re.compile(r"[^A-Za-z0-9._-]+")


def max_export_rows() -> int:
    """Ҳадди сатр; бо ``DOCUMENT_EXPORT_MAX_ROWS`` иваз мешавад.

    Ҳамон намунаи ``services_delegation.max_delegation_days``: калиди набуда
    маънои «пешфарзи сахтгирона»-ро дорад, на садама ҳангоми оғоз.
    """
    value = getattr(settings, "DOCUMENT_EXPORT_MAX_ROWS", MAX_EXPORT_ROWS)
    try:
        rows = int(value)
    except (TypeError, ValueError):  # pragma: no cover — танзимоти вайрон
        return MAX_EXPORT_ROWS
    return rows if rows > 0 else MAX_EXPORT_ROWS


# =============================================================================
# Филтрҳо
# =============================================================================
@dataclass(frozen=True)
class ExportFilters:
    """Филтрҳои содирот — ҲАМОН маҷмӯи ``GET /documents/``.

    ``frozen`` аст, зеро он ба ду ҷои гуногун меравад (queryset ва аудит) ва
    тағйири тасодуфӣ дар байни онҳо маънои «дар сабт як чиз, дар файл чизи
    дигар»-ро медошт.
    """

    kinds: tuple[str, ...] = ()
    modules: tuple[str, ...] = ()
    owner_id: str = ""
    date_from: dt.date | None = None
    date_to: dt.date | None = None
    is_confidential: bool | None = None
    query: str = ""

    def as_audit_payload(self) -> dict[str, Any]:
        """Филтрҳо барои сабти аудит.

        ``query`` матни ОЗОДи корбар аст ва метавонад ном/рақами шартнома
        дошта бошад, бинобар ин ба сабт танҳо ДАРОЗИИ он меравад — ҳамон
        қарори ``documents.events.scrub_payload``, ки матни озодро намебарад.
        """
        return {
            "kinds": list(self.kinds),
            "modules": list(self.modules),
            "owner_id": self.owner_id,
            "date_from": self.date_from.isoformat() if self.date_from else None,
            "date_to": self.date_to.isoformat() if self.date_to else None,
            "is_confidential": self.is_confidential,
            "has_query": bool(self.query),
        }


#: ``date_from``/``date_to`` номҳои ИН сарҳаданд, вале UI филтри худро аз
#: ``GET /documents/`` (``DjangoFilterBackend``) мегирад — он ҷо ҳамон филтр
#: ``document_date__gte``/``__lte`` ном дорад. Ҳарду навишт қабул мешавад, то
#: «ҳамон филтрҳо» ваъдаи ВОҚЕӢ бошад: мизоҷ метавонад айнан ҳамон сатри
#: query-и рӯйхатро ба содирот гузаронад ва ҳамон сатрҳоро гирад.
_DATE_ALIASES: Final[dict[str, tuple[str, ...]]] = {
    "date_from": ("date_from", "document_date__gte"),
    "date_to": ("date_to", "document_date__lte"),
}

_TRUE_VALUES: Final = frozenset({"1", "true", "yes", "on"})
_FALSE_VALUES: Final = frozenset({"0", "false", "no", "off"})


def _multi(params: Any, name: str) -> tuple[str, ...]:
    """``?kind=a&kind=b`` ва ``?kind=a,b`` — ҳарду навишт.

    ``getlist`` танҳо шакли якумро медиҳад; шакли дуюм дар URL-и «нусхабардорӣ
    аз рӯйхат» маъмул аст (``kind__in`` -и ``DjangoFilterBackend`` маҳз бо
    вергул кор мекунад).
    """
    values: list[str] = []
    getlist = getattr(params, "getlist", None)
    raw = getlist(name) if callable(getlist) else [params.get(name)]
    for chunk in raw:
        if not chunk:
            continue
        values.extend(part.strip() for part in str(chunk).split(",") if part.strip())
    return tuple(dict.fromkeys(values))


def _date(params: Any, key: str) -> dt.date | None:
    for name in _DATE_ALIASES[key]:
        raw = (params.get(name) or "").strip()
        if not raw:
            continue
        try:
            return dt.date.fromisoformat(raw)
        except ValueError as exc:
            raise err.ValidationError(
                "Сана бояд дар шакли YYYY-MM-DD бошад.",
                details={"field": name, "value": raw},
            ) from exc
    return None


def _bool(params: Any, name: str) -> bool | None:
    raw = params.get(name)
    if raw is None or str(raw).strip() == "":
        return None
    value = str(raw).strip().lower()
    if value in _TRUE_VALUES:
        return True
    if value in _FALSE_VALUES:
        return False
    raise err.ValidationError(
        "Қимати мантиқӣ интизор мешавад (true/false).",
        details={"field": name, "value": str(raw)},
    )


def parse_filters(params: Any) -> ExportFilters:
    """``query_params`` → ``ExportFilters`` бо ҳамаи дарвозаҳои эътибор.

    *** ЧАРО ``kind``-и НОШИНОС 422 МЕГИРАД, ВАЛЕ ``module`` НЕ ***

    Барои навъ реестри расмӣ ва коди устувори хатои
    ``DOCUMENT_KIND_UNKNOWN`` вуҷуд дорад (``registry.require_kind``), ва
    хатои имло дар коди навъ ҳамеша хатои мизоҷ аст. Барои модул чунин коди
    хато нест ва сохтани коди НАВ дар ин мавҷ манъ аст, бинобар ин модули
    ношинос ``VALIDATION_ERROR``-и умумиро мегирад — вале боз ҳам ХАТО
    мегирад, на файли холии хомӯш. Содироти холии бесабаб бадтарин ҷавоб аст:
    корбар онро ҳамчун «ҳуҷҷат нест» мехонад.
    """
    kinds = _multi(params, "kind")
    for code in kinds:
        require_kind(code)  # коди ношинос → DOCUMENT_KIND_UNKNOWN (422)
    modules = _multi(params, "module")
    unknown_modules = [name for name in modules if name not in DOCUMENT_MODULES]
    if unknown_modules:
        raise err.ValidationError(
            "Модули ношинос.",
            details={
                "field": "module",
                "unknown": unknown_modules,
                "known": list(DOCUMENT_MODULES),
            },
        )
    owner_raw = (params.get("owner_id") or "").strip()
    if owner_raw:
        try:
            uuid.UUID(owner_raw)
        except (ValueError, AttributeError, TypeError) as exc:
            raise err.ValidationError(
                "``owner_id`` бояд UUID бошад.",
                details={"field": "owner_id", "value": owner_raw},
            ) from exc
    return ExportFilters(
        kinds=kinds,
        modules=modules,
        owner_id=owner_raw,
        date_from=_date(params, "date_from"),
        date_to=_date(params, "date_to"),
        is_confidential=_bool(params, "is_confidential"),
        query=(params.get("q") or "").strip(),
    )


# =============================================================================
# Queryset
# =============================================================================
def export_queryset(
    company: Any,
    allowed_kinds: dict[str, bool],
    filters: ExportFilters,
    project_scope: tuple[Any, ...] | None = None,
) -> QuerySet[DocumentIndexEntry]:
    """Сатрҳои содирот — ҳамон ҳастаи амниятии феҳрист + филтрҳо.

    Тартиб ошкоро бо ``pk`` пурра мешавад: ``document_date`` метавонад дар
    даҳҳо сатр якхела бошад ва бе калиди ягона тартиби ҷараён аз порча ба
    порча ноустувор мешуд — файли содирот бояд ҳамеша ҳамон тартибро диҳад.
    Ҳангоми ``q`` дар PostgreSQL тартиби ``SearchRank`` даст НАМЕХӮРАД (ниг.
    ``services_index.search_index``), вагарна натиҷаи ҷустуҷӯ маънои худро
    гум мекард.

    ``project_scope`` рост ба ``index_queryset`` мегузарад ва ин ҷо ҲЕҶ
    такрор намешавад — маҳз ҳамин кафолат медиҳад, ки файли CSV ҳамон
    маҷмӯаро дорад, ки экран. Ҳар филтри доираи «худсохта» дар ин функсия
    рӯзе аз феҳрист ҷудо мешуд ва содирот ба роҳи ором табдил меёфт.
    """
    queryset = services_index.index_queryset(company, allowed_kinds, project_scope)
    if filters.kinds:
        queryset = queryset.filter(kind__in=list(filters.kinds))
    if filters.modules:
        queryset = queryset.filter(module__in=list(filters.modules))
    if filters.owner_id:
        queryset = queryset.filter(owner_id=filters.owner_id)
    if filters.date_from is not None:
        queryset = queryset.filter(document_date__gte=filters.date_from)
    if filters.date_to is not None:
        queryset = queryset.filter(document_date__lte=filters.date_to)
    if filters.is_confidential is not None:
        queryset = queryset.filter(is_confidential=filters.is_confidential)
    if filters.query:
        return services_index.search_index(queryset, filters.query)
    return queryset.order_by("-document_date", "-created_at", "pk")


# =============================================================================
# CSV
# =============================================================================
class _Echo:
    """«Файл»-е, ки чизе нигоҳ намедорад ва сатри навишташударо бармегардонад.

    Ҳамин ҳилла ба ``csv.writer`` иҷозат медиҳад дар ҷараён кор кунад: бе он
    тамоми ҷадвал дар ``io.StringIO`` ҷамъ мешуд — маҳз ҳамон чизе, ки
    ``StreamingHttpResponse`` бояд пешгирӣ кунад.
    """

    def write(self, value: str) -> str:
        return value


def _row(entry: DocumentIndexEntry) -> list[str]:
    """Як сатри CSV аз як сатри индекс — ЯГОНА ҷои тартиби сутунҳо.

    Ҳар қимат аз ``render_cell``-и ``apps/crm/services_exports`` мегузарад:
    он матни озодро аз formula injection (``=``/``+``/``-``/``@``) безарар
    мекунад. Такрори он ин ҷо манъ аст — ду амали безараргардонӣ дер ё зуд аз
    ҳам фарқ мекарданд.
    """
    return [
        render_cell(entry.kind),
        render_cell(entry.title),
        render_cell(entry.number),
        render_cell(entry.module),
        render_cell(entry.owner_label),
        render_cell(entry.document_date),
        render_cell(entry.is_confidential),
        render_cell(entry.status),
        render_cell(entry_url(entry)),
    ]


def _truncation_row(*, rows: int, total: int) -> list[str]:
    """Сатри ОХИРин ҳангоми буридан — ниг. «буридани хомӯш манъ аст»."""
    line = [""] * len(CSV_COLUMNS)
    line[0] = TRUNCATION_MARKER
    line[1] = f"Содирот бурида шуд: {rows} сатр аз {total}."
    line[2] = f"{rows}/{total}"
    return line


def stream_csv(
    queryset: QuerySet[DocumentIndexEntry],
    *,
    total: int,
    limit: int,
    chunk_size: int = CHUNK_SIZE,
) -> Iterator[bytes]:
    """Генератори порчаҳои CSV. ЯГОН рӯйхати пурра дар хотира сохта намешавад.

    ``queryset[:limit]`` ҳадро ба худи SQL мебарад (``LIMIT``), бинобар ин
    сатрҳои зиёдатӣ ҳатто аз база кашида намешаванд.
    """
    writer = csv.writer(_Echo(), quoting=csv.QUOTE_ALL, lineterminator="\r\n")
    # BOM танҳо дар аввалин порча — ниг. сабаб дар docstring-и модул.
    yield writer.writerow(CSV_COLUMNS).encode("utf-8-sig")
    emitted = 0
    for entry in queryset[:limit].iterator(chunk_size=chunk_size):
        yield writer.writerow(_row(entry)).encode("utf-8")
        emitted += 1
    if total > limit:
        yield writer.writerow(_truncation_row(rows=emitted, total=total)).encode("utf-8")


def build_csv_bytes(
    queryset: QuerySet[DocumentIndexEntry], *, total: int, limit: int
) -> bytes:  # pragma: no cover — ёридиҳандаи тест ва фармонҳои идорӣ
    """Ҳамон мазмун, вале дар як ``bytes``. ТАНҲО барои тест/скрипт.

    Сарҳади HTTP ҳеҷ гоҳ инро даъват намекунад: он ҷо ҷараён қоида аст.
    """
    buffer = io.BytesIO()
    for chunk in stream_csv(queryset, total=total, limit=limit):
        buffer.write(chunk)
    return buffer.getvalue()


# =============================================================================
# Номи файл ва аудит
# =============================================================================
def export_filename(company: Any, *, now: dt.datetime) -> str:
    """Номи файли БЕХАТАР: ``documents-<ширкат>-<вақт>.csv``.

    Ном аз маълумоти корбар сохта мешавад, бинобар ин ҳар ҳарфи берун аз
    ``[A-Za-z0-9._-]`` бурида мешавад: ``"``/``;``/дарзи нав дар
    ``Content-Disposition`` маънои тазриқи сарлавҳаро дорад.
    """
    raw = str(getattr(company, "slug", "") or getattr(company, "pk", "") or "company")
    slug = _UNSAFE_FILENAME.sub("-", raw).strip("-")[:40] or "company"
    return f"documents-{slug}-{now:%Y%m%d-%H%M%S}.csv"


def content_disposition(filename: str) -> str:
    return f'attachment; filename="{filename}"'


def record_export(
    *,
    company: Any,
    actor: Any,
    membership: Any,
    filters: ExportFilters,
    rows: int,
    total: int,
    filename: str,
    request: Any = None,
) -> None:
    """Сабти аудити содирот — ``document.exported``.

    *** ЧАРО САБТ ПЕШ АЗ ҶАРАЁН МЕРАВАД ***

    Сабт кардани он ПАС аз анҷоми генератор «дурусттар» менамуд (шумораи
    ВОҚЕАН фиристодашуда), вале маҳз он пайраҳаро нест мекард: мизоҷе, ки
    пайвастро дар сатри аввал мебурад, ҳамон вақт ҳам маълумотро мегирад ва
    ҳам ҳеҷ сатри аудит намемонад. Содироти оммавии маълумот бояд пайраҳа
    дошта бошад ҳатто ҳангоми канда шудани пайваст, бинобар ин сабт ҳамчун
    НИЯТи тасдиқшуда меравад: ``rows`` шумораи сатрҳоест, ки содирот МЕДИҲАД
    (``min(total, limit)``), ва ``total`` шумораи пурраи сатрҳои раво.

    Мазмуни сатрҳо ба сабт НАМЕРАВАД — танҳо рақамҳо ва филтрҳо (ҳамон
    қарордоди ``executive.views_reports``).
    """
    audit.record(
        AUDIT_ACTION,
        company=company,
        actor=actor,
        membership=membership,
        entity_type=AUDIT_ENTITY_TYPE,
        entity_label=filename,
        new_values={
            "rows": rows,
            "total": total,
            "truncated": total > rows,
            "row_limit": max_export_rows(),
            "format": "csv",
            "columns": list(CSV_COLUMNS),
            "filters": filters.as_audit_payload(),
        },
        # ``notice``, на ``info``: маълумот аз сарҳади система БЕРУН меравад —
        # ҳамон дараҷаи ``file.downloaded``.
        severity="notice",
        request=request,
    )
