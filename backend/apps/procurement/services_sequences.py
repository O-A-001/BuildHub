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


def allocate_number(company, document_type: str, *, year: int | None = None) -> str:
    """Рақами навбатии ҳуҷҷатро мебахшад ва онро форматшуда бармегардонад.

    Рақами бахшидашуда ҲЕҶ ГОҲ паст намешавад ва такрор намешавад — ҳатто
    агар transaction-и даъваткунанда баъдан rollback шавад, сӯрохи рақамӣ
    мемонад (ин қасдан аст: сӯрох безарар аст, такрор — не).
    """
    if document_type not in DocumentType.values:
        raise err.ValidationError(
            "Навъи ҳуҷҷат барои рақамгузорӣ номаълум аст.",
            details={"document_type": document_type, "allowed": list(DocumentType.values)},
        )
    if year is None:
        year = timezone.now().year

    with transaction.atomic():
        sequence = _locked_sequence(company, document_type, year)
        sequence.last_number += 1
        # ``save()`` row_version-ро худаш зиёд намекунад (қарордоди
        # ``VersionedModel``) — ошкоро bump мекунем, то таърихи сатр дар
        # PostgreSQL-и воқеӣ ҳам пайгирӣшаванда бошад.
        sequence.bump_version()
        sequence.save(update_fields=["last_number", "row_version", "prefix", "updated_at"])
        return f"{sequence.prefix}-{sequence.year}-{sequence.last_number:0{NUMBER_WIDTH}d}"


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
