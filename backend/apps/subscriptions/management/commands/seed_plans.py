"""Seed-и идемпотентии каталоги планҳо (Phase 11 W0).

    python manage.py seed_plans

*** ҚАРОР: ЧАРО ФАРМОНИ МУСТАҚИЛ, НА ҚИСМИ ``seed_foundation`` ***

``seed_foundation`` ду чизро месозад: реестри ИҶОЗАТҳо ва (ихтиёрӣ) ширкати
демо. Ҳарду ба tenant дахл доранд. Каталоги план бошад маълумоти
КОММЕРСИАЛИИ платформа аст: нарх, тахфифи солона, кадом модул ба кадом план.
Он бо ритми дигар тағйир меёбад (маркетинг, на код) ва дар муҳити истеҳсолӣ
метавонад бо қиматҳои дигар аз репозиторий кор кунад.

Агар он ба ``seed_foundation`` дохил мешуд, ҳар ``seed_foundation``-и
муқаррарӣ нархномаро ба қимати репозиторий БАРМЕГАРДОНД — яъне тағйири
дастии нарх дар prod бе ҳеҷ огоҳӣ гум мешуд. Аз ин рӯ фармон ҶУДОСТ ва
``seed_foundation`` онро даъват НАМЕКУНАД. Барои муҳити холӣ ҳарду фармон
паси ҳам иҷро мешаванд (ниг. README-и deploy).

*** ИДЕМПОТЕНТӢ ***

``update_or_create`` аз рӯи ``code``. Такрори фармон каталогро ба ҳолати
эъломшуда меорад ва ҳеҷ сатри навро дубора намесозад. Плане, ки дар ин
рӯйхат НЕСТ, ДАСТ НАМЕХӮРАД: он метавонад плани мероси муштарии кӯҳна
бошад ва хомӯшона архив кардани он обунаи кориро мешикаст.
"""

from __future__ import annotations

from typing import Any

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.subscriptions.feature_registry import FEATURE_CODES, Feature
from apps.subscriptions.limit_registry import LIMIT_CODES
from apps.subscriptions.models import BillingPeriod, Plan

#: Ҳамаи модулҳои корӣ (бе имкониятҳои платформавӣ).
_ALL_MODULES = (
    Feature.CRM,
    Feature.CONSTRUCTION,
    Feature.PROCUREMENT,
    Feature.WAREHOUSE,
    Feature.EQUIPMENT,
    Feature.FINANCE,
    Feature.WORKFORCE,
    Feature.EXECUTIVE,
    Feature.CUSTOMER_PORTAL,
    Feature.PUBLIC_WEBSITE,
)

#: Модулҳои плани поёнӣ: фурӯш + сохтмон + анбор, БЕ пул ва БЕ роҳбарият.
_STARTER_MODULES = (
    Feature.CRM,
    Feature.CONSTRUCTION,
    Feature.WAREHOUSE,
    Feature.PUBLIC_WEBSITE,
)


def _features(*codes: str) -> dict[str, bool]:
    """Луғати ПУРРА месозад: ҳар коди реестр ошкоро ``True``/``False``.

    Калиди НАБУДА ва ``False`` дар ``has_feature`` як хел кор мекунанд, вале
    луғати пурра як фоидаи муҳим дорад: ҳангоми илова шудани feature-и нав ба
    реестр, тести мувофиқати «план ⟷ реестр» фавран нишон медиҳад, ки ҳар
    план бояд қарори ошкор гирад — на он ки феҳристи нав хомӯшона ба ҳама
    баста монад.
    """
    selected = set(codes)
    return {code: code in selected for code in FEATURE_CODES}


def _limits(**values: int | None) -> dict[str, int | None]:
    """Луғати ПУРРАИ ҳудудҳо. ``None`` = бемаҳдудият (ниг. ``get_limit``)."""
    return {code: values.get(code, 0) for code in LIMIT_CODES}


_GB = 1024**3

#: Таърифи каталог. Тартиб = ``sort_order``.
PLAN_DEFINITIONS: tuple[dict[str, Any], ...] = (
    {
        "code": "trial",
        "name": "Санҷишӣ",
        "description": "14 рӯзи ройгон бо ҳамаи модулҳои асосӣ.",
        "monthly_price": 0,
        "annual_price": 0,
        "trial_days": 14,
        # Trial дар каталоги оммавӣ НЕСТ: он плани интихобшаванда нест, балки
        # ҳолати ХУДКОРИ ширкати нав (``provision_company``). Нишон додани он
        # дар саҳифаи нархнома «плани 0 сомонӣ»-и доимӣ месохт.
        "is_public": False,
        "entitlements": _features(*_ALL_MODULES, Feature.EXPORTS),
        "limits": _limits(
            users=5,
            projects=2,
            units=100,
            storage_bytes=2 * _GB,
            api_requests_month=10_000,
            custom_domains=0,
        ),
    },
    {
        "code": "starter",
        "name": "Оғоз",
        "description": "Барои дастаи хурд: фурӯш, сохтмон ва анбор.",
        "monthly_price": 490,
        "annual_price": 4900,
        "trial_days": 14,
        "is_public": True,
        # БЕ `finance` ва БЕ `executive` — ҳамон марзи маҳсулот.
        "entitlements": _features(*_STARTER_MODULES),
        "limits": _limits(
            users=10,
            projects=3,
            units=300,
            storage_bytes=10 * _GB,
            api_requests_month=50_000,
            custom_domains=0,
        ),
    },
    {
        "code": "professional",
        "name": "Касбӣ",
        "description": "Ҳамаи модулҳо, содирот ва таҳлили амиқ.",
        "monthly_price": 1490,
        "annual_price": 14900,
        "trial_days": 14,
        "is_public": True,
        # Ҳама ба ҷуз `custom_domain` ва `api_access` — ин ду сифати
        # платформавианд ва аз плани `business` сар мешаванд.
        "entitlements": _features(*_ALL_MODULES, Feature.EXPORTS, Feature.ADVANCED_ANALYTICS),
        "limits": _limits(
            users=50,
            projects=15,
            units=2_000,
            storage_bytes=100 * _GB,
            api_requests_month=250_000,
            custom_domains=0,
        ),
    },
    {
        "code": "business",
        "name": "Бизнес",
        "description": "Домени худӣ, дастрасии API ва ҳудудҳои васеъ.",
        "monthly_price": 2990,
        "annual_price": 29900,
        "trial_days": 14,
        "is_public": True,
        "entitlements": _features(*FEATURE_CODES),
        "limits": _limits(
            users=200,
            projects=50,
            units=10_000,
            storage_bytes=500 * _GB,
            api_requests_month=1_000_000,
            custom_domains=3,
        ),
    },
    {
        "code": "enterprise",
        "name": "Корпоративӣ",
        "description": "Бе маҳдудият, бо шартномаи алоҳида.",
        "monthly_price": 0,
        "annual_price": 0,
        "trial_days": 30,
        # Нарх шартномавист — плани оммавӣ нест, вале архив ҳам нест: он
        # обунаҳои воқеӣ дорад ва дар API-и дохилӣ дида мешавад.
        "is_public": False,
        "entitlements": _features(*FEATURE_CODES),
        # ``None`` дар ҲАМАИ ҳудудҳо = бемаҳдудият.
        "limits": {code: None for code in LIMIT_CODES},
    },
)


class Command(BaseCommand):
    help = "Seed the SaaS plan catalog (idempotent)."

    @transaction.atomic
    def handle(self, *args: Any, **options: Any) -> None:
        created = updated = 0
        for order, definition in enumerate(PLAN_DEFINITIONS):
            payload = dict(definition)
            code = payload.pop("code")
            _plan, was_created = Plan.objects.update_or_create(
                code=code,
                defaults={
                    **payload,
                    "billing_period": BillingPeriod.MONTHLY,
                    "currency": "TJS",
                    "is_active": True,
                    "sort_order": order,
                    # Такрори seed плани дастӣ архившударо БАРМЕГАРДОНАД — ин
                    # қасдан аст: рӯйхати ин файл манбаи ҳақиқати каталог аст.
                    "archived_at": None,
                },
            )
            created += int(was_created)
            updated += int(not was_created)
        self.stdout.write(
            self.style.SUCCESS(f"Планҳо: сохта шуд {created}, нав карда шуд {updated}.")
        )
        # Санҷиши охирин — ҳар план бояд ҳамаи калидҳои реестрро дошта бошад.
        for plan in Plan.objects.filter(code__in=[d["code"] for d in PLAN_DEFINITIONS]):
            missing_features = set(FEATURE_CODES) - set(plan.entitlements)
            missing_limits = set(LIMIT_CODES) - set(plan.limits)
            if missing_features or missing_limits:  # pragma: no cover — ҳимоя
                self.stderr.write(
                    self.style.ERROR(
                        f"План {plan.code}: калидҳои гумшуда "
                        f"features={sorted(missing_features)} limits={sorted(missing_limits)}"
                    )
                )
