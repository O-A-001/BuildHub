"""Рақамгузории ҳуҷҷатҳои таъминот — concurrency-safe (Phase 6.1).

*** ЧАРО ҚУЛФИ САТР, НА ``F() + 1`` -И ОДДӢ ***

Рақами ҳуҷҷат бояд ҳам ЯГОНА бошад, ҳам ба даъваткунанда ФАВРАН баргардад
(ҳуҷҷат маҳз бо ҳамин рақам сохта мешавад). ``UPDATE ... SET last_number =
last_number + 1`` ягонагиро медиҳад, вале қимати навро бе хониши дуюм
намедиҳад, ва байни UPDATE ва SELECT ҳарифи дигар боз инкремент карда
метавонад. ``SELECT ... FOR UPDATE`` ҳарду масъаларо якҷоя ҳал мекунад:
то анҷоми transaction ҳеҷ кас ҳамин ҳисобкунакро намехонад.

Дар SQLite ``select_for_update`` no-op аст (тестҳои маҳаллӣ), дар PostgreSQL
қулфи воқеӣ. Сохтани ҳамзамони ХУДИ ҳисобкунак бо constraint-и ягонаи
``uq_number_sequence_company_doc_year`` + retry-и ``IntegrityError`` пӯшида
мешавад — ҳамон намунаи ``apps/common/idempotency.py``.
"""

from __future__ import annotations

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.common import exceptions as err

from .models_foundation import DocumentType, NumberSequence

#: Пахнои қисми рақамӣ: ``PR-2026-000001``.
NUMBER_WIDTH = 6

#: Навъҳое, ки рақами БЕ СОЛ мегиранд: ``CUS-000001`` (Phase 9).
#:
#: 【ЧАРО ИСТИСНО】Рақами ҳуҷҷат ҳамеша дар доираи як соли молиявӣ ҳисоб
#: мешавад — ``PR-2026-000001`` соли оянда аз нав аз 1 сар мекунад ва ин
#: дуруст аст. Вале рақами МУШТАРӢ ҳуҷҷат нест: он идентификатори доимии
#: шахс аст, ки дар шартнома, расид ва мукотиба сабт мешавад. Сол дар он
#: маъное надорад ва бадтараш — соли нав ҳисобкунакро аз нав сар мекард ва
#: ду муштарии гуногун ҳамон ``CUS-...-000001``-ро мегирифтанд.
YEARLESS_DOCUMENT_TYPES: frozenset[str] = frozenset({DocumentType.CUSTOMER})

#: Сатри ҳисобкунаки навъҳои БЕ СОЛ дар кадом «сол» нигоҳ дошта мешавад.
#:
#: 【ЧАРО 2000, НА 0】``NumberSequence`` constraint-и
#: ``ck_number_sequence_year_sane`` (``2000 <= year <= 2200``) дорад ва он ба
#: ҲАМАИ сатрҳо тааллуқ дорад. Сифр онро вайрон мекард, тағйири constraint
#: бошад мигратсияи бебозгашт ба ҷадвали ҳисобкунакҳои ЗИНДА мебуд. Аз ин рӯ
#: як «сатили» собити берун аз ҳудуди воқеӣ гирифта мешавад: ҳеҷ ҳуҷҷате бо
#: соли 2000 вуҷуд надорад ва навъҳои бе сол ҳеҷ гоҳ бо навъҳои солдор
#: ҳамон як сатрро намегиранд (калид ``document_type``-ро низ дар бар мегирад).
YEARLESS_SEQUENCE_YEAR = 2000


def allocate_number(
    company, document_type: str, *, year: int | None = None, include_year: bool = True
) -> str:
    """Рақами навбатии ҳуҷҷатро мебахшад ва онро форматшуда бармегардонад.

    Формати пешфарз ``PREFIX-YYYY-NNNNNN`` аст. Барои навъҳои
    ``YEARLESS_DOCUMENT_TYPES`` формат ``PREFIX-NNNNNN`` мешавад.

    ``include_year`` калиди ЯКТАРАФА аст: он метавонад солро ХОМӮШ кунад,
    вале навъи бе солро маҷбуран солдор карда НАМЕТАВОНАД — реестри
    ``YEARLESS_DOCUMENT_TYPES`` манбаи ҳақиқат аст, то як даъвати
    фаромӯшшуда ду формати гуногунро барои як навъ насозад.

    Рақами бахшидашуда ҲЕҶ ГОҲ паст намешавад ва такрор намешавад — ҳатто
    агар transaction-и даъваткунанда баъдан rollback шавад, сӯрохи рақамӣ
    мемонад (ин қасдан аст: сӯрох безарар аст, такрор — не).
    """
    if document_type not in DocumentType.values:
        raise err.ValidationError(
            "Навъи ҳуҷҷат барои рақамгузорӣ номаълум аст.",
            details={"document_type": document_type, "allowed": list(DocumentType.values)},
        )
    if document_type in YEARLESS_DOCUMENT_TYPES:
        include_year = False

    if not include_year:
        # Сол ба рақам намедарояд — пас сатри ҳисобкунак низ набояд ба сол
        # вобаста бошад, вагарна 1 январ ҳисобкунак аз нав сар мекард.
        year = YEARLESS_SEQUENCE_YEAR
    elif year is None:
        year = timezone.now().year

    with transaction.atomic():
        sequence = _locked_sequence(company, document_type, year)
        sequence.last_number += 1
        # ``save()`` row_version-ро худаш зиёд намекунад (қарордоди
        # ``VersionedModel``) — ошкоро bump мекунем, то таърихи сатр дар
        # PostgreSQL-и воқеӣ ҳам пайгирӣшаванда бошад.
        sequence.bump_version()
        sequence.save(update_fields=["last_number", "row_version", "prefix", "updated_at"])
        tail = f"{sequence.last_number:0{NUMBER_WIDTH}d}"
        if not include_year:
            return f"{sequence.prefix}-{tail}"
        return f"{sequence.prefix}-{sequence.year}-{tail}"


def _locked_sequence(company, document_type: str, year: int) -> NumberSequence:
    """Сатри ҳисобкунакро меёбад ё месозад ва ҲАТМАН қулфшуда бармегардонад.

    ``order_by()``-и холӣ дарси Phase 5 аст: ``Meta.ordering`` зери
    ``FOR UPDATE`` метавонад JOIN-и нолозим орад (ниг.
    ``apps/common/versioning.py::lock_and_check``).
    """
    locked = (
        NumberSequence.objects.for_company(company)
        .order_by()
        .select_for_update()
        .filter(document_type=document_type, year=year)
    )
    sequence = locked.first()
    if sequence is not None:
        return sequence

    # Ҳисобкунак ҳанӯз нест. Ду transaction-и ҳамзамон ҳарду ба ин ҷо
    # мерасанд; яке месозад, дигаре ба ``IntegrityError`` бархӯрда, сатри
    # ғолибро бо қулф аз нав мехонад. Savepoint-и дарунӣ ҳатмист — бе он
    # IntegrityError тамоми transaction-и беруниро месӯзонад.
    try:
        with transaction.atomic():
            NumberSequence.objects.create(
                company=company,
                document_type=document_type,
                prefix=document_type,
                year=year,
            )
    except IntegrityError:
        pass

    sequence = locked.first()
    if sequence is None:  # pragma: no cover — танҳо дар race-и аз даст рафта
        raise err.Conflict("Ҳисобкунаки рақам дастрас нест — дархостро такрор кунед.")
    return sequence
