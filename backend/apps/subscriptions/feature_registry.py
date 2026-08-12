"""Реестри имкониятҳо (features) — дар КОД, на дар база (Phase 11, §7).

*** ҚАРОРИ МЕЪМОРӢ: ЧАРО ҶАДВАЛИ ``Feature`` СОХТА НАШУД ***

Ҳамон далели ``executive.kpi_registry``, вале бо як хатари иловагӣ:

1. **Имконият КОД аст, на маълумот.** Ҳар feature дар ниҳоят ба як дарвозаи
   Python (``RequiresFeature``) ва ба як маҷмӯи view мебандад. Сатри база
   метавонад ба коде ишора кунад, ки ҳеҷ дарвоза онро намесанҷад — яъне
   «имконияти фурӯхташуда»-и амалан кушода. Реестри код чунин ҳолатро дар
   вақти import вайрон мекунад, на дар вақти пардохт.
2. **Реестр манбаи ҳақиқати ҳарду тараф аст.** ``seed_plans`` калидҳоро аз
   ҳамин ҷо мегирад ва тест мувофиқати «калиди план ⟷ реестр»-ро талаб
   мекунад. Бо ҷадвали база хатои имло дар JSON-и план хомӯшона
   ``has_feature() → False`` медод.
3. **Migration лозим нест.** Модули нав feature-и нав меорад — ин тағйири
   КОД аст ва ба review меафтад.

``name_key``/``description_key`` калиди ТАРҶУМАанд, на матни тайёр: тарҷума
дар frontend (i18n) зиндагӣ мекунад ва backend ҳеҷ гоҳ забони корбарро
тахмин намезанад.

``module`` — ба кадом app-и Django ин имконият мебандад. Он ҳам ҳуҷҷат аст,
ҳам харитаи васлкунӣ барои мавҷи оянда (васл кардани view-ҳои модулҳои
мавҷуда ба ``RequiresFeature`` дар ҳамин мавҷ ҚАСДАН иҷро НАМЕШАВАД).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Final

__all__ = [
    "FEATURE_CODES",
    "FEATURE_REGISTRY",
    "Feature",
    "FeatureDefinition",
    "feature_codes",
    "features_for_module",
    "get_feature",
    "is_valid_feature",
]


@dataclass(frozen=True)
class FeatureDefinition:
    """Таърифи як имконият. ``frozen`` — реестр дар runtime тағйир намеёбад."""

    code: str
    name_key: str
    module: str
    description_key: str


class Feature:
    """Кодҳои устувори имконият — барои пешгирӣ аз хатои имло дар view/тест."""

    CRM: Final = "crm"
    CONSTRUCTION: Final = "construction"
    PROCUREMENT: Final = "procurement"
    WAREHOUSE: Final = "warehouse"
    EQUIPMENT: Final = "equipment"
    FINANCE: Final = "finance"
    WORKFORCE: Final = "workforce"
    EXECUTIVE: Final = "executive"
    CUSTOMER_PORTAL: Final = "customer_portal"
    PUBLIC_WEBSITE: Final = "public_website"
    CUSTOM_DOMAIN: Final = "custom_domain"
    API_ACCESS: Final = "api_access"
    EXPORTS: Final = "exports"
    ADVANCED_ANALYTICS: Final = "advanced_analytics"


def _define(code: str, module: str) -> FeatureDefinition:
    """Калидҳои i18n аз рӯи қоида сохта мешаванд, на дастӣ.

    Такрори дастии ``"saas.features.crm.name"`` дар 14 ҷо маънои 14 имконияти
    хатои имло дошт ва frontend хатои калиди тарҷумаро танҳо дар браузер
    нишон медод. Қоида: ``saas.features.<code>.name`` / ``.description``.
    """
    return FeatureDefinition(
        code=code,
        name_key=f"saas.features.{code}.name",
        module=module,
        description_key=f"saas.features.{code}.description",
    )


#: ``code -> FeatureDefinition``. Тартиб маънои намоиш дорад (аз модулҳои
#: асосӣ ба имкониятҳои платформавӣ).
FEATURE_REGISTRY: Final[dict[str, FeatureDefinition]] = {
    definition.code: definition
    for definition in (
        _define(Feature.CRM, "crm"),
        _define(Feature.CONSTRUCTION, "construction"),
        _define(Feature.PROCUREMENT, "procurement"),
        _define(Feature.WAREHOUSE, "warehouse"),
        _define(Feature.EQUIPMENT, "equipment"),
        _define(Feature.FINANCE, "finance"),
        _define(Feature.WORKFORCE, "workforce"),
        _define(Feature.EXECUTIVE, "executive"),
        _define(Feature.CUSTOMER_PORTAL, "portal"),
        _define(Feature.PUBLIC_WEBSITE, "public_site"),
        # Се имконияти охирин ба як app намебанданд — онҳо сифати ПЛАТФОРМА
        # мебошанд (домени худӣ, дастрасии API, содирот, таҳлили амиқ).
        _define(Feature.CUSTOM_DOMAIN, "public_site"),
        _define(Feature.API_ACCESS, "common"),
        _define(Feature.EXPORTS, "common"),
        _define(Feature.ADVANCED_ANALYTICS, "executive"),
    )
}

#: Рӯйхати кодҳо бо тартиби реестр (қарордоди оммавӣ — тестҳо ба он такя мекунанд).
FEATURE_CODES: Final[tuple[str, ...]] = tuple(FEATURE_REGISTRY)


def feature_codes() -> tuple[str, ...]:
    return FEATURE_CODES


def is_valid_feature(code: str) -> bool:
    return code in FEATURE_REGISTRY


def get_feature(code: str) -> FeatureDefinition:
    """Таърифро медиҳад ё ``FeatureNotAvailable`` мепартояд.

    Коди НОШИНОС қасдан ҳамон хатои «дастрас нест»-ро мегирад, на 404-и
    ҷудогона: барои клиент фарқи «чунин имконият вуҷуд надорад» ва «ту онро
    надорӣ» маънои амалӣ надорад, вале коди дуюм рӯйхати имкониятҳои
    платформаро ошкор мекард.
    """
    from apps.common import exceptions as err

    definition = FEATURE_REGISTRY.get(code)
    if definition is None:
        raise err.FeatureNotAvailable(details={"feature": code, "upgrade_required": True})
    return definition


def features_for_module(module: str) -> tuple[FeatureDefinition, ...]:
    return tuple(item for item in FEATURE_REGISTRY.values() if item.module == module)
