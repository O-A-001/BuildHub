"""Реестри ҳудудҳо (limits) ва ҳисобкунакҳои истифода — дар КОД (Phase 11, §7).

*** ЧАРО РЕЕСТРИ ҶУДО АЗ ``feature_registry`` ***

Feature саволи ДУӢ аст («ҳаст/нест»), limit саволи РАҚАМӢ («чанд то боқӣ
мондааст»). Фарқи асосӣ дар он аст, ки ҳар limit ``resolver`` дорад —
функсияе, ки истифодаи ҶОРИРО аз ҷадвалҳои домен мешуморад. Ин ду навъи
объектро дар як луғат гузоштан маънои `Optional[resolver]`-и доимӣ дошт ва
ҳар истифодабаранда бояд шакли онро тахмин мезад.

*** ЧАРО RESOLVER ВА НА COUNTER ***

Counter (``CompanyUsage``) метавонад аз ҳақиқат дур шавад: сатр берун аз
сервис ҳазф мешавад, migration маълумот меорад, задача меафтад. Барои
ҳимояи ҲАД (``require_capacity``) ин қобили қабул нест — як counter-и
пастшуда маънои фурӯхтани ҷои нестро дорад. Аз ин рӯ ҳар санҷиши ҳад
resolver-ро ИҶРО мекунад ва counter танҳо барои намоиш нав карда мешавад.

Метрикаи ``api_requests_month`` истиснои ошкор аст: ҳақиқати он дар ҳеҷ
ҷадвали домен нест (он ҳодисаи HTTP аст), бинобар ин resolver-и он маҳз аз
counter мехонад. Ин дар ``LimitDefinition.counter_backed`` ОШКОР эълон
мешавад, то ҳеҷ кас онро бо метрикаи ҳақиқӣ омехта накунад.

*** IMPORT-и ТАНБАЛ ***

Ҳар resolver модели худро ДАРУНИ функсия import мекунад. Ин ҷо реестри
сатҳи модул аст ва import-и болоӣ даври `apps.subscriptions → apps.projects →
…` месохт ва ба ``AppRegistryNotReady`` мебурд.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Final

__all__ = [
    "LIMIT_CODES",
    "LIMIT_REGISTRY",
    "Limit",
    "LimitDefinition",
    "get_limit_definition",
    "is_valid_limit",
    "limit_codes",
]


@dataclass(frozen=True)
class LimitDefinition:
    """Таърифи як ҳудуд + ҳисобкунаки истифодаи ҷории он."""

    code: str
    name_key: str
    unit: str
    resolver: Callable[[object], int]
    #: ``True`` — ҳақиқат дар ``CompanyUsage`` аст, на дар ҷадвали домен
    #: (ниг. docstring-и модул). Чунин метрика бо ``recompute_usage`` НАВ
    #: НАМЕШАВАД: он бо ҳодиса зиёд мешавад.
    counter_backed: bool = False


class Limit:
    """Калидҳои устувори ҳудуд."""

    USERS: Final = "users"
    PROJECTS: Final = "projects"
    UNITS: Final = "units"
    STORAGE_BYTES: Final = "storage_bytes"
    API_REQUESTS_MONTH: Final = "api_requests_month"
    CUSTOM_DOMAINS: Final = "custom_domains"


# =============================================================================
# Resolver-ҳо
# =============================================================================
def _resolve_users(company) -> int:
    """Аъзои ФАЪОЛИ КОРМАНД.

    ``member_type=STAFF`` ҳатмист: аз Phase 9 муштариёни портал ҳамон
    ``Membership`` доранд. Бе ин филтр ширкате, ки 500 муштарии портал дорад,
    ҳадди 20 корбари плани худро дар рӯзи аввал пур мекард — яъне ҳисоби
    нодуруст мустақиман ба даромад мезад.
    """
    from apps.memberships.models import Membership, MemberType

    return Membership.objects.filter(
        company=company,
        status=Membership.Status.ACTIVE,
        member_type=MemberType.STAFF,
    ).count()


def _resolve_projects(company) -> int:
    """Лоиҳаҳои ғайриархивӣ."""
    from apps.projects.models import Project

    return Project.objects.for_company(company).exclude(status=Project.Status.ARCHIVED).count()


def _resolve_units(company) -> int:
    """Объектҳои ғайриархивӣ."""
    from apps.properties.models import Unit

    return Unit.objects.for_company(company).exclude(status=Unit.Status.ARCHIVED).count()


def _resolve_storage_bytes(company) -> int:
    """Ҳаҷми файлҳои ВОҚЕАН мавҷуд дар анбор.

    ``pending`` дохил намешавад: он сатри presign аст ва ҳанӯз ягон байт
    навишта нашудааст. ``quarantined``/``failed``/``deleted`` низ не.
    """
    from django.db.models import Sum

    from apps.files.models import FileObject

    total = (
        FileObject.objects.for_company(company)
        .filter(status__in=(FileObject.Status.READY, FileObject.Status.UPLOADED))
        .aggregate(total=Sum("size"))
        .get("total")
    )
    return int(total or 0)


def _resolve_custom_domains(company) -> int:
    """Домейнҳои ХУДИИ ширкат (subdomain-и платформа ҳисоб намешавад)."""
    from apps.public_site.models import CompanyDomain

    return (
        CompanyDomain.objects.for_company(company)
        .filter(domain_type=CompanyDomain.DomainType.CUSTOM)
        .exclude(status=CompanyDomain.Status.DISABLED)
        .count()
    )


def _resolve_from_counter(metric: str) -> Callable[[object], int]:
    """Resolver барои метрикаи counter-ӣ (ниг. docstring-и модул)."""

    def _resolver(company) -> int:
        from .models_usage import CompanyUsage

        row = CompanyUsage.objects.for_company(company).filter(metric=metric).first()
        return int(row.value) if row else 0

    return _resolver


LIMIT_REGISTRY: Final[dict[str, LimitDefinition]] = {
    definition.code: definition
    for definition in (
        LimitDefinition(
            code=Limit.USERS,
            name_key="saas.limits.users.name",
            unit="count",
            resolver=_resolve_users,
        ),
        LimitDefinition(
            code=Limit.PROJECTS,
            name_key="saas.limits.projects.name",
            unit="count",
            resolver=_resolve_projects,
        ),
        LimitDefinition(
            code=Limit.UNITS,
            name_key="saas.limits.units.name",
            unit="count",
            resolver=_resolve_units,
        ),
        LimitDefinition(
            code=Limit.STORAGE_BYTES,
            name_key="saas.limits.storage_bytes.name",
            unit="bytes",
            resolver=_resolve_storage_bytes,
        ),
        LimitDefinition(
            code=Limit.API_REQUESTS_MONTH,
            name_key="saas.limits.api_requests_month.name",
            unit="count",
            resolver=_resolve_from_counter(Limit.API_REQUESTS_MONTH),
            counter_backed=True,
        ),
        LimitDefinition(
            code=Limit.CUSTOM_DOMAINS,
            name_key="saas.limits.custom_domains.name",
            unit="count",
            resolver=_resolve_custom_domains,
        ),
    )
}

#: Рӯйхати калидҳо бо тартиби реестр (қарордоди оммавӣ).
LIMIT_CODES: Final[tuple[str, ...]] = tuple(LIMIT_REGISTRY)


def limit_codes() -> tuple[str, ...]:
    return LIMIT_CODES


def is_valid_limit(key: str) -> bool:
    return key in LIMIT_REGISTRY


def get_limit_definition(key: str) -> LimitDefinition:
    """Таърифро медиҳад ё ``UsageMetricUnknown`` (422) мепартояд."""
    from apps.common import exceptions as err

    definition = LIMIT_REGISTRY.get(key)
    if definition is None:
        raise err.UsageMetricUnknown(
            details={"metric": key, "known_metrics": list(LIMIT_CODES)},
        )
    return definition
