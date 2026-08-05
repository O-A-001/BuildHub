"""Табдили детерминистии воҳидҳо (Phase 6.3).

*** ЧАРО ТАНҲО ЯК ҚАДАМ (МУСТАҚИМ Ё БАРЪАКС), БЕ РОҲИ ТРАНЗИТИВӢ ***

Агар `convert` роҳи A→B→C-ро меҷуст, натиҷа ба МАВҶУДИЯТИ сатрҳои мобайнӣ
вобаста мешуд: илова кардани ҷуфти нав метавонист қимати табдили кӯҳнаро
тағйир диҳад. Барои анбор ин қобили қабул нест — ҳамон ҳуҷҷат бояд ҳамеша
ҳамон миқдорро диҳад. Бинобар ин: ҷуфти мустақим → зарб; ҷуфти баръакс →
тақсим; дигар ҳолат → `UnitConversionInvalid` (422).

*** ЧАРО QUANTIZE БА 3 ХОНА (ROUND_HALF_UP) ***

3 хона бо аниқии майдонҳои миқдор (`Decimal(14,3)` дар stock-и W2) мувофиқ
аст. `ROUND_HALF_UP` қасдан аст, на banker's rounding-и пешфарзи Python:
анбордор 0.0005 → 0.001-ро интизор аст, на 0.000.
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal

from apps.common import exceptions as err

from .models_catalog import UnitConversion, UnitOfMeasure

#: Аниқии натиҷаи табдил — ниг. docstring-и модул.
QUANTITY_QUANTUM = Decimal("0.001")

#: Таҳаммули санҷиши мутақобилият: ҷуфти баръакси ошкоро сабтшуда бояд
#: `factor_direct × factor_reverse ≈ 1` диҳад. Фарқи то 1e-6 иҷозат аст —
#: худи майдон 6 хона дорад, аниқтар талаб кардан ҳар ҷуфти воқеиро мешиканад.
_RECIPROCAL_TOLERANCE = Decimal("0.000001")


def _pair(company_id, from_unit: UnitOfMeasure, to_unit: UnitOfMeasure) -> UnitConversion | None:
    return (
        UnitConversion.objects.filter(company_id=company_id, from_unit=from_unit, to_unit=to_unit)
        .order_by()
        .first()
    )


def convert(quantity: Decimal, from_unit: UnitOfMeasure, to_unit: UnitOfMeasure) -> Decimal:
    """Миқдорро аз `from_unit` ба `to_unit` табдил медиҳад.

    Ҳамон воҳид → худи қимат (бе quantize — ҳеҷ ҳисоб нашудааст, пас ҳеҷ
    хатои ҷамъшаванда нест). Роҳи мустақим → зарб, баръакс → тақсим; ҳарду
    натиҷа ба 3 хона (ROUND_HALF_UP) quantize мешаванд.
    """
    if from_unit.pk == to_unit.pk:
        return quantity

    if from_unit.company_id != to_unit.company_id:
        # Воҳидҳои ду ширкат ҳеҷ гоҳ якҷоя табдил намешаванд — ин нишонаи
        # хатои барномавист, вале ҷавоб ҳамон 422-и доменист, бе ифшои tenant.
        raise err.UnitConversionInvalid(details={"reason": "company_mismatch"})

    if from_unit.category != to_unit.category:
        raise err.UnitConversionInvalid(
            details={
                "reason": "category_mismatch",
                "from_category": from_unit.category,
                "to_category": to_unit.category,
            }
        )

    direct = _pair(from_unit.company_id, from_unit, to_unit)
    if direct is not None:
        return (quantity * direct.factor).quantize(QUANTITY_QUANTUM, rounding=ROUND_HALF_UP)

    reverse = _pair(from_unit.company_id, to_unit, from_unit)
    if reverse is not None:
        return (quantity / reverse.factor).quantize(QUANTITY_QUANTUM, rounding=ROUND_HALF_UP)

    raise err.UnitConversionInvalid(
        details={
            "reason": "no_conversion_path",
            "from_unit": str(from_unit.pk),
            "to_unit": str(to_unit.pk),
        }
    )


def validate_conversion(
    *,
    company,
    from_unit: UnitOfMeasure,
    to_unit: UnitOfMeasure,
    factor: Decimal,
    instance: UnitConversion | None = None,
) -> None:
    """Қоидаҳои домении сохтан/таҳрири ҷуфти табдил.

    Аз serializer даъват мешавад (ҳарду воҳид аллакай ба ширкати ҷорӣ
    тааллуқ доранд — инро serializer санҷидааст):

    - худтабдил манъ;
    - ҳарду воҳид ҳамон category;
    - factor > 0;
    - дубликати ҳамон самт → 409 (`Conflict`);
    - самти баръакс аллакай мавҷуд → танҳо бо factor-и мутақобил иҷозат аст,
      вагарна ду роҳи ҳисоб ду натиҷа медод.
    """
    if from_unit.pk == to_unit.pk:
        raise err.UnitConversionInvalid(details={"reason": "self_conversion"})

    if from_unit.category != to_unit.category:
        raise err.UnitConversionInvalid(
            details={
                "reason": "category_mismatch",
                "from_category": from_unit.category,
                "to_category": to_unit.category,
            }
        )

    if factor <= 0:
        raise err.UnitConversionInvalid(details={"reason": "factor_not_positive"})

    duplicates = UnitConversion.objects.filter(
        company=company, from_unit=from_unit, to_unit=to_unit
    )
    if instance is not None:
        duplicates = duplicates.exclude(pk=instance.pk)
    if duplicates.exists():
        raise err.Conflict(
            "Табдили ин ҷуфт аллакай сабт шудааст.",
            details={"from_unit": str(from_unit.pk), "to_unit": str(to_unit.pk)},
        )

    reverse = UnitConversion.objects.filter(company=company, from_unit=to_unit, to_unit=from_unit)
    if instance is not None:
        reverse = reverse.exclude(pk=instance.pk)
    reverse_row = reverse.order_by().first()
    if reverse_row is not None:
        product = factor * reverse_row.factor
        if abs(product - Decimal(1)) > _RECIPROCAL_TOLERANCE:
            raise err.UnitConversionInvalid(
                details={
                    "reason": "not_reciprocal",
                    "reverse_factor": str(reverse_row.factor),
                    "factor": str(factor),
                }
            )
