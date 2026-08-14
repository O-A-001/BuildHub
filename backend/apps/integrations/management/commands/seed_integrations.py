"""Сиди ДЕТЕРМИНИСТӢ ва ИДЕМПОТЕНТИИ Маркази интегратсия (Phase 12, §W2-E).

Истифода::

    set PYTHONIOENCODING=utf-8
    python manage.py seed_integrations --demo
    python manage.py seed_integrations --demo --company-slug saas-demo-a
    python manage.py seed_integrations --demo --reset
    python manage.py seed_integrations --demo --show-secrets   # ТАНҲО dev

*** КОНСОЛИ WINDOWS ***

Тамоми баромад тоҷикист (кириллӣ). Дар ``cmd.exe``/PowerShell саҳифаи рамзии
пешфарз ``cp866``/``cp1251`` аст ва чоп бо ``UnicodeEncodeError`` меафтад —
ПЕШ аз иҷро ``PYTHONIOENCODING=utf-8`` гузоред.

*** ЧӢ МЕСОЗАД ***

    3 калиди API      яке ФАЪОЛ, яке дар 10 рӯз мӯҳлаташ мегузарад
                      (``expiring_soon``), яке БЕКОРшуда
    3 endpoint        ``active`` / ``paused`` / ``disabled_by_failures``
    43 таҳвил         7 рӯзи охир: ``succeeded``/``failed``/``exhausted``/``pending``
    2 пайванд         ``generic_webhook`` ва ``rest_api_key``, ҳарду ``is_demo=True``

Ҳадаф — саҳифаи «Интегратсия» БО МАЪЛУМОТИ ВОҚЕӢ кор кунад: диаграммаи 7-рӯза
сутунҳои холӣ надошта бошад ва блоки ``attention`` ҳар се навъи мушкилиро
нишон диҳад.

*** ЧОР ҚОИДАИ ҚАТЪӢ ***

**1. Ҳеҷ сирри ХОМ дар ин файл нест.** Ҳар калид ва ҳар сирри webhook ҳангоми
ИҶРО бо ``generate_token``-и криптографӣ сохта мешавад. Дар база танҳо
``sha256`` (калид) ва Fernet (webhook) мемонад — айнан ҳамон роҳи мизоҷи
воқеӣ. Сатри хом ба stdout ТАНҲО бо парчами ошкори ``--show-secrets`` меравад
ва ҳамроҳи он огоҳии калон чоп мешавад.

**2. Ҳеҷ ``localhost``.** URL-ҳои демо ба ``https://example.com/hooks/…``
мераванд ва аз дарвозаи ВОҚЕИИ ``ssrf.validate_webhook_url`` мегузаранд.
Агар DNS дастрас набошад (CI-и офлайн), фармон бо огоҳӣ давом мекунад — вале
санҷиши СТАТИКӢ (схема, порт, хости маҳаллӣ) ҳамеша иҷро мешавад. Бе ин қоида
seed дар production хатои гумроҳкунандаи ``webhook_url_forbidden`` медод, ва
дар dev endpoint-и ба худи мошин ишоракунанда месохт.

**3. Ҳеҷ таҳвили ВОҚЕӢ.** Сатрҳои ``WebhookDelivery`` бо ҳолати НИҲОИИ тайёр
навишта мешаванд ва ``enqueue_event``/``apply_async`` ҳеҷ гоҳ даъват
намешавад. Сатрҳои ``pending`` ба endpoint-и ПАУЗАШУДА мебанданд ва
``next_attempt_at`` -и онҳо ``NULL`` аст — ``sweep_webhook_retries`` маҳз
``next_attempt_at__lte=now``-ро мегирад, яъне онҳо ҳеҷ гоҳ ба навбат
намеафтанд. Ду қулф, зеро як хатогӣ дар ин ҷо ба дархости шабакавии воқеӣ аз
сервери production ба суроғаи бегона табдил меёфт.

**4. ``is_demo=True``.** Ҳар ``CompanyIntegration``-и ин фармон тамға дорад ва
дар API дида мешавад; ҳар калид ва endpoint префикси ``DEMO-INT-`` доранд.
``--reset`` МАҲЗ ҳамин тамғаро мебинад ва ба ҳеҷ сатри воқеӣ даст намерасонад.

*** ЧАРО КАЛИДҲО АЗ СЕРВИС, ВАЛЕ ENDPOINT-ҳо АЗ ``objects.create`` ***

``create_api_key`` роҳи ЯГОНАИ сохтани калид аст (дарвозаи плани
``api_access`` + санҷиши имтиёзи созанда) ва фармон маҳз ӯро даъват мекунад.

``create_endpoint`` бошад ҳамеша endpoint-и ``active`` месозад ва ҳолатҳои
``paused``/``disabled_by_failures``-ро эълон карда НАМЕТАВОНАД: аввалӣ танҳо
аз ``PATCH``, дуюмӣ танҳо аз худи муҳаррики нокомӣ меояд (``_resolve_status_
change`` онро дастӣ манъ мекунад — ва дуруст мекунад). Аз ин рӯ сатрҳо ин ҷо
рост навишта мешаванд, вале ҲАМАИ қоидаҳои сервис ошкоро такрор мешаванд:
тасдиқи URL (``validate_url``), тасдиқи рӯйдодҳо (``validate_events``) ва
ҳамон рамзгузории сирр (``encrypt_secret``).

*** ЧАРО ФАРМОН ``api_access``-ро ФАЪОЛ МЕКУНАД ***

Плани ``professional``-и ширкати демо ``api_access`` надорад (он аз
``business`` сар мешавад), бинобар ин ``create_api_key`` ``feature_not_
available`` мепартояд. Фармон override-и обунаро ошкоро мегузорад ва дар
ҷамъбаст ин корро эълон мекунад — ҳамон коре, ки маъмури платформа аз панел
мекунад. Ҳеҷ дарвоза дур зада намешавад: дарвоза ҳамоно кор мекунад ва танҳо
вуруди он тағйир меёбад.
"""

from __future__ import annotations

import datetime as dt
from typing import Any
from urllib.parse import urlsplit

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.common import exceptions as err
from apps.companies.models import Company
from apps.integrations import services_api_key, services_overview, services_webhook
from apps.integrations.event_catalog import EVENT_CATALOG
from apps.integrations.models_api_key import ApiKey
from apps.integrations.models_provider import CompanyIntegration
from apps.integrations.models_webhook import (
    WebhookDelivery,
    WebhookDeliveryStatus,
    WebhookEndpoint,
    WebhookEndpointStatus,
)
from apps.integrations.scope_registry import ApiScope
from apps.integrations.ssrf import ForbidReason, validate_webhook_url
from apps.memberships.models import Membership
from apps.permissions.constants import OWNER_ROLE_CODE
from apps.permissions.models import MembershipRole
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.models import Subscription

# --- Маркерҳо ----------------------------------------------------------------
#: Ягона маркери «ин сатр аз ҳамин фармон аст». Ҳам барои идемпотентӣ, ҳам
#: барои ``--reset``: ҳар ду ба ҲАМИН префикс такя мекунанд ва ҳеҷ гоҳ ба
#: филтри «ҳамаи калидҳои ширкат» табдил намешаванд.
DEMO_PREFIX = "DEMO-INT-"

#: Ширкатҳое, ки фармон бе ``--company-slug`` меҷӯяд — бо ҳамин тартиб.
#: ``demo`` аз ``seed_foundation`` меояд, ``saas-demo-a`` аз ``seed_saas_demo``.
#: Фармон ҳеҷ гоҳ ширкати НАВ намесозад: маълумоти интегратсия бе контексти
#: лоиҳа/корбар маънои намоишӣ надорад.
DEFAULT_COMPANY_SLUGS: tuple[str, ...] = ("demo", "saas-demo-a")

#: Суроғаҳои демо. Домени ``example.com`` (RFC 2606) қасдан: он ҳеҷ гоҳ ба
#: касе тааллуқ надорад, ҳал мешавад ва IP-и ОММАВӢ медиҳад — яъне аз
#: дарвозаи SSRF мегузарад ва ҳамзамон ба ҳеҷ сервери ҳақиқӣ намерасад.
WEBHOOK_URLS: dict[str, str] = {
    "partner": "https://example.com/hooks/buildhub/partner",
    "analytics": "https://example.com/hooks/buildhub/analytics",
    "legacy": "https://example.com/hooks/buildhub/legacy",
}

#: Хостҳое, ки дар seed ҲЕҶ ГОҲ иҷозат надоранд — санҷиши СТАТИКӢ, бе DNS.
_LOCAL_HOSTS: frozenset[str] = frozenset(
    {"localhost", "127.0.0.1", "0.0.0.0", "::1", "[::1]", "host.docker.internal"}
)

#: Нақшаи таҳвилҳо: ``(чанд рӯз пеш, succeeded, failed, exhausted, pending)``.
#: Ҷадвали ОШКОР, на ``random``: сид бояд ҳар дафъа ҳамон диаграммаро диҳад,
#: вагарна скриншоти ҳуҷҷат ва тест бо ҳам мувофиқат намекарданд.
DELIVERY_PLAN: tuple[tuple[int, int, int, int, int], ...] = (
    (6, 6, 0, 0, 0),
    (5, 5, 1, 0, 0),
    (4, 6, 0, 0, 0),
    (3, 4, 2, 0, 0),
    (2, 5, 0, 1, 0),
    (1, 4, 1, 1, 0),
    # Имрӯз: ҳар се ҳолат ҳаст, то ``deliveries_24h`` ва ``attention`` дар
    # намоиш холӣ набошанд.
    (0, 3, 1, 1, 2),
)

#: Рӯйдодҳо аз каталоги ВОҚЕӢ гирифта мешаванд — рӯйхати дастӣ ҳангоми ивази
#: номи рӯйдод хомӯшона кӯҳна мешуд.
_DEMO_EVENTS: tuple[str, ...] = tuple(sorted(EVENT_CATALOG)[:4])


class Command(BaseCommand):
    help = "Маълумоти намоишии Маркази интегратсия (калид, webhook, таҳвил, пайванд)."

    # --- CLI -----------------------------------------------------------------
    def add_arguments(self, parser) -> None:
        parser.add_argument("--demo", action="store_true", help="Сохтани маълумоти намоишӣ")
        parser.add_argument(
            "--company-slug",
            default=None,
            help=f"Slug-и ширкат. Пешфарз: {' → '.join(DEFAULT_COMPANY_SLUGS)}",
        )
        parser.add_argument(
            "--reset",
            action="store_true",
            help=f"Танҳо сатрҳои маркердор ({DEMO_PREFIX}*) -ро ҳазф карда, аз нав месозад",
        )
        parser.add_argument(
            "--show-secrets",
            action="store_true",
            help="Сатри ХОМИ калидҳоро чоп мекунад — ТАНҲО барои dev-и маҳаллӣ",
        )

    # --- вуруд ---------------------------------------------------------------
    def handle(self, *args: Any, **options: Any) -> None:
        if not options["demo"]:
            self.stdout.write("Барои маълумоти намоишӣ --demo диҳед. Коре иҷро нашуд.")
            return

        company = self._resolve_company(options.get("company_slug"))
        membership = self._owner_membership(company)

        if options["reset"]:
            removed = self._reset(company)
            self.stdout.write(self.style.WARNING(f"--reset: {removed} сатри маркердор ҳазф шуд."))

        if self._already_seeded(company):
            self.stdout.write(
                self.style.WARNING(
                    "Маълумоти намоишии интегратсия аллакай ҳаст — ҳеҷ чиз навишта нашуд. "
                    "Барои аз нав сохтан --reset диҳед."
                )
            )
            self._print_state(company)
            return

        url_note = self._validate_demo_urls()
        # ЯК транзаксия — иҷрои қисман анҷомёфта вуҷуд надорад. Ҳамон қарори
        # ``seed_workforce``: сиди ним-сохта аз сиди набуда бадтар аст, зеро
        # он ҳам идемпотентиро мешиканад, ҳам рақами намоишро дурӯғ мекунад.
        with transaction.atomic():
            feature_note = self._ensure_api_access(company)
            keys = self._create_api_keys(company, membership)
            endpoints = self._create_endpoints(company)
            deliveries = self._create_deliveries(company, endpoints)
            connections = self._create_connections(company)

        self._report(
            company=company,
            keys=keys,
            endpoints=endpoints,
            deliveries=deliveries,
            connections=connections,
            feature_note=feature_note,
            url_note=url_note,
            show_secrets=bool(options["show_secrets"]),
        )

    # --- контекст ------------------------------------------------------------
    def _resolve_company(self, slug: str | None) -> Company:
        """Ширкати мавҷуд. Фармон ҳеҷ гоҳ ширкати НАВ намесозад.

        Slug-и ошкоро додашуда ҳатмист: агар он набошад, ин хатои даъваткунанда
        аст ва «худ аз худ ба ширкати дигар гузаштан» бадтарин рафтори сид
        мебуд — маълумоти намоишӣ ба tenant-и ғайричашмдошт меафтод.
        """
        if slug:
            company = Company.objects.filter(slug=slug).first()
            if company is None:
                raise CommandError(f"Ширкат бо slug '{slug}' ёфт нашуд.")
            return company
        # *** ЧАРО ОБУНА ДАР ИНТИХОБИ ХУДКОР САНҶИДА МЕШАВАД ***
        # Ширкати намоишӣ метавонад обунаи ГУЗАШТА дошта бошад (`demo` маҳз
        # чунин аст: trial-и он қасдан кӯҳна гузошта шудааст). Override-и
        # `api_access` ба чунин ширкат ҳеҷ кӯмак намекунад — `has_feature`
        # обунаи ғайрифаъолро бешарт рад мекунад, вагарна ширкати
        # пардохтнакарда ҳамаи модулҳоро нигоҳ медошт. Бе ин санҷиш фармон
        # ширкати аввалро мегирифт ва баъд бо traceback меафтод.
        fallback: Company | None = None
        for candidate in DEFAULT_COMPANY_SLUGS:
            company = Company.objects.filter(slug=candidate).first()
            if company is None:
                continue
            if fallback is None:
                fallback = company
            if self._subscription_is_active(company):
                return company
        if fallback is not None:
            # Ҳеҷ номзад обунаи фаъол надорад — хатои равшан беҳтар аз сиди
            # нимкора аст; `_ensure_api_access` паёми дақиқро медиҳад.
            return fallback
        raise CommandError(
            "Ширкати намоишӣ ёфт нашуд. Аввал давонед: "
            "python manage.py seed_foundation --demo (ё seed_saas_demo --demo), "
            "ё --company-slug диҳед."
        )

    def _owner_membership(self, company: Company) -> Membership:
        """Узвияти OWNER — калид ҳуқуқи маҳз ҳамин узвиятро мерос мегирад.

        Маҳз ``owner``, на «аввалин узви фаъол»: ``create_api_key`` доираҳоро
        бо иҷозати созанда месанҷад (``guard_scope_privileges``) ва узви
        тасодуфӣ метавонист ``422`` гирад. Нақш аз ҷадвали СИСТЕМАВӢ гирифта
        мешавад — ҳамон санҷиши ``authz._active_system_role_codes``, то нақши
        фармоишии ҳамномро касе иваз карда натавонад.
        """
        membership_id = (
            MembershipRole.objects.filter(
                membership__company=company,
                membership__status=Membership.Status.ACTIVE,
                role__code=OWNER_ROLE_CODE,
                role__is_system=True,
                role__is_active=True,
            )
            .values_list("membership_id", flat=True)
            .first()
        )
        if membership_id is None:
            raise CommandError(
                f"Дар ширкати '{company.slug}' узвияти фаъоли owner ёфт нашуд — "
                "калиди API бе он сохта намешавад."
            )
        return Membership.objects.get(pk=membership_id)

    @staticmethod
    def _subscription_is_active(company: Company) -> bool:
        """Оё обунаи ин ширкат дарвозаи имкониятро гузаронда метавонад."""
        subscription = Subscription.objects.filter(company=company).first()
        return subscription is not None and subscription.is_active

    def _ensure_api_access(self, company: Company) -> str:
        """Override-и ``api_access`` — ниг. docstring-и модул."""
        subscription = Subscription.objects.filter(company=company).first()
        if subscription is None:
            raise CommandError(
                f"Ширкати '{company.slug}' обуна надорад — дарвозаи api_access ҷавоб дода "
                "наметавонад."
            )
        # *** ЧАРО ОБУНАИ ҒАЙРИФАЪОЛ ИН ҶО ҚАТЪ МЕШАВАД ***
        # Override-и entitlement ба обунаи гузашта/боздошта ҳеҷ таъсир
        # надорад: `has_feature` аввал `is_active`-ро месанҷад. Бе ин санҷиш
        # фармон override-ро менавишт, баъд `create_api_key` бо
        # `FeatureNotAvailable`-и хом меафтод ва оператор сабабро аз traceback
        # мекофт. Обунаро ЗИНДА НАМЕКУНЕМ — ҳолати биллинги маълумоти намоишӣ
        # қасдан танзим шудааст (Phase 11) ва сиди интегратсия ҳақ надорад
        # онро хомӯшона иваз кунад.
        if not subscription.is_active:
            raise CommandError(
                f"Обунаи ширкати '{company.slug}' фаъол нест "
                f"(status={subscription.status}) — имконияти api_access ба он "
                "татбиқ намешавад. Ширкати обунаи фаъолдорро бо --company-slug "
                "нишон диҳед (масалан saas-demo-a)."
            )
        if subscription.has_feature(Feature.API_ACCESS):
            return "имконияти api_access аллакай дар план буд"
        subscription.entitlements = {
            **(subscription.entitlements or {}),
            Feature.API_ACCESS: True,
        }
        subscription.save(update_fields=["entitlements", "updated_at"])
        return "имконияти api_access ҳамчун override-и НАМОИШӢ фаъол шуд"

    # --- идемпотентӣ ва reset ------------------------------------------------
    def _already_seeded(self, company: Company) -> bool:
        """Мавҷудияти ҳар сатри маркердор далели иҷрои пешина аст."""
        return (
            ApiKey.all_objects.filter(company=company, name__startswith=DEMO_PREFIX).exists()
            or WebhookEndpoint.all_objects.filter(
                company=company, name__startswith=DEMO_PREFIX
            ).exists()
            or CompanyIntegration.all_objects.filter(company=company, is_demo=True).exists()
        )

    @transaction.atomic
    def _reset(self, company: Company) -> int:
        """ТАНҲО сатрҳои маркердорро мебарад.

        Ҳар филтр ҳам ``company``, ҳам маркер дорад. Бе маркер ``--reset``
        метавонист калидҳои ВОҚЕИИ ширкатро дар як лаҳза нобуд кунад — ва маҳз
        чунин фармон дар таърихи ҳар лоиҳа як бор дар production давонда
        мешавад.

        Ҳазф ФИЗИКӢ аст (на ``soft_delete``): ҳадафи ``--reset`` маҳз ҳолати
        «гӯё ҳеҷ гоҳ набуд» мебошад ва сатри soft-delete-шуда рақами
        ``all_objects``-ро дурӯғ нигоҳ медошт.
        """
        endpoint_ids = list(
            WebhookEndpoint.all_objects.filter(
                company=company, name__startswith=DEMO_PREFIX
            ).values_list("pk", flat=True)
        )
        removed = 0
        removed += WebhookDelivery.all_objects.filter(
            company=company, endpoint_id__in=endpoint_ids
        ).delete()[0]
        removed += WebhookEndpoint.all_objects.filter(pk__in=endpoint_ids).delete()[0]
        removed += ApiKey.all_objects.filter(
            company=company, name__startswith=DEMO_PREFIX
        ).delete()[0]
        removed += CompanyIntegration.all_objects.filter(company=company, is_demo=True).delete()[0]
        return removed

    # --- URL -----------------------------------------------------------------
    def _validate_demo_urls(self) -> str:
        """Санҷиши СТАТИКӢ ҳамеша + дарвозаи ВОҚЕИИ SSRF агар DNS ҳаст."""
        for url in WEBHOOK_URLS.values():
            self._static_url_check(url)

        skipped = False
        for url in WEBHOOK_URLS.values():
            try:
                validate_webhook_url(url)
            except err.WebhookUrlForbidden as exc:
                reason = (exc.details or {}).get("reason")
                if reason != ForbidReason.DNS_FAILED:
                    raise CommandError(
                        f"URL-и демо аз дарвозаи SSRF нагузашт: {url} ({reason})"
                    ) from exc
                # CI-и офлайн. Санҷиши статикӣ аллакай гузашт, бинобар ин
                # хатои ``dns_failed`` дар ин ҷо на камбудии маълумот, балки
                # набудани шабака аст.
                skipped = True
        return (
            "DNS дастрас набуд — танҳо санҷиши статикии URL иҷро шуд"
            if skipped
            else "URL-ҳо аз дарвозаи ВОҚЕИИ SSRF гузаштанд"
        )

    def _static_url_check(self, url: str) -> None:
        """Схема, порт ва хост — бе ҳеҷ дархости шабака.

        Ин санҷиш ҳатто дар CI-и комилан офлайн кор мекунад ва маҳз ӯ қоидаи
        «``localhost`` дар seed нест»-ро кафолат медиҳад.
        """
        parts = urlsplit(url)
        if parts.scheme != "https":
            raise CommandError(f"URL-и демо бояд https бошад: {url}")
        try:
            port = parts.port
        except ValueError as exc:
            raise CommandError(f"Порти нодуруст дар URL-и демо: {url}") from exc
        if port is not None:
            raise CommandError(f"URL-и демо набояд порт дошта бошад: {url}")
        host = (parts.hostname or "").lower()
        if not host or host in _LOCAL_HOSTS or host.endswith((".local", ".localhost")):
            raise CommandError(f"URL-и демо ба хости МАҲАЛЛӢ ишора мекунад: {url}")

    # --- калидҳо -------------------------------------------------------------
    def _create_api_keys(
        self, company: Company, membership: Membership
    ) -> list[tuple[ApiKey, str]]:
        """Се калид бо се ҲОЛАТИ гуногун — ҳама аз ``create_api_key``.

        Сатри хом дар хотира мемонад ва ба база НАМЕАФТАД: он танҳо ба
        ``--show-secrets`` дода мешавад.
        """
        now = timezone.now()
        created: list[tuple[ApiKey, str]] = []

        key, raw = services_api_key.create_api_key(
            company,
            membership,
            name=f"{DEMO_PREFIX}CRM",
            scopes=[ApiScope.CRM_READ, ApiScope.CRM_WRITE, ApiScope.CUSTOMERS_READ],
            expires_at=now + dt.timedelta(days=180),
        )
        created.append((key, raw))

        # Калиди «мӯҳлаташ наздик» — 10 рӯз < 14 рӯзи ``EXPIRING_SOON_DAYS``,
        # яъне ҳам дар рақами ``expiring_soon`` ва ҳам дар ``attention``
        # пайдо мешавад.
        key, raw = services_api_key.create_api_key(
            company,
            membership,
            name=f"{DEMO_PREFIX}Анбор",
            scopes=[ApiScope.WAREHOUSE_READ, ApiScope.PROJECTS_READ],
            expires_at=now + dt.timedelta(days=10),
        )
        created.append((key, raw))

        key, raw = services_api_key.create_api_key(
            company,
            membership,
            name=f"{DEMO_PREFIX}Кӯҳна",
            scopes=[ApiScope.PROJECTS_READ],
        )
        services_api_key.revoke_api_key(key, reason="намоиш: калиди аз кор монда")
        created.append((key, raw))
        return created

    # --- endpoint-ҳо ---------------------------------------------------------
    def _create_endpoints(self, company: Company) -> dict[str, WebhookEndpoint]:
        """Се endpoint бо се ҳолат — ниг. docstring-и модул.

        Сирр ҳангоми ИҶРО сохта ва бо ҳамон ``encrypt_secret``-и сервис
        рамзгузорӣ мешавад; сатри хом дар ҳеҷ ҷо нигоҳ дошта намешавад — ин
        endpoint-ҳои намоишӣ мебошанд ва ҳеҷ кас имзои онҳоро тасдиқ
        намекунад.
        """
        events = services_webhook.validate_events(_DEMO_EVENTS)
        now = timezone.now()
        result: dict[str, WebhookEndpoint] = {}

        result["active"] = self._endpoint(
            company,
            name=f"{DEMO_PREFIX}Партнёр",
            url=WEBHOOK_URLS["partner"],
            events=events,
            status=WebhookEndpointStatus.ACTIVE,
            description="Намоиш: канали фаъоли шарик.",
            last_success_at=now - dt.timedelta(hours=2),
        )
        result["paused"] = self._endpoint(
            company,
            name=f"{DEMO_PREFIX}Таҳлил",
            url=WEBHOOK_URLS["analytics"],
            events=events,
            status=WebhookEndpointStatus.PAUSED,
            description="Намоиш: соҳиб онро дастӣ хомӯш кард.",
        )
        result["disabled"] = self._endpoint(
            company,
            name=f"{DEMO_PREFIX}Мурда",
            url=WEBHOOK_URLS["legacy"],
            events=events,
            status=WebhookEndpointStatus.DISABLED_BY_FAILURES,
            description="Намоиш: система пас аз 20 нокомии пайдарпай хомӯш кард.",
            consecutive_failures=20,
            disabled_at=now - dt.timedelta(hours=6),
            last_failure_at=now - dt.timedelta(hours=6),
        )
        return result

    def _endpoint(
        self, company: Company, *, url: str, events: list[str], **fields
    ) -> WebhookEndpoint:
        secret = services_webhook.generate_secret()
        return WebhookEndpoint.objects.create(
            company=company,
            url=services_webhook.validate_url(url),
            events=events,
            secret_encrypted=services_webhook.encrypt_secret(secret),
            # Ҳамон буриши 4-аломата, ки ``create_endpoint`` мекунад.
            secret_prefix=secret[len(services_webhook.SECRET_LABEL) :][
                : services_webhook.SECRET_PREFIX_LENGTH
            ],
            **fields,
        )

    # --- таҳвилҳо ------------------------------------------------------------
    def _create_deliveries(self, company: Company, endpoints: dict[str, WebhookEndpoint]) -> int:
        """43 сатр дар 7 рӯз — ҳама бо ҳолати НИҲОИИ тайёр.

        ``created_at`` ``auto_now_add`` аст, бинобар ин пас аз сохтан бо
        ``UPDATE``-и ошкор ба гузашта кӯчонида мешавад: бе ин ҳамаи 43 сатр
        дар ЯК рӯз меафтоданд ва диаграммаи 7-рӯза шаш сутуни холӣ медод.
        """
        total = 0
        now = timezone.now()
        today = timezone.localdate(now)
        for days_ago, succeeded, failed, exhausted, pending in DELIVERY_PLAN:
            # Рӯзҳои гузашта ба соати 12:00-и МАҲАЛЛӢ баста мешаванд, на ба
            # «ҳозир минус N рӯз»: агар фармон соати 00:20 давонда мешуд,
            # тарҳи як соат сатрро ба рӯзи ПЕШТАР мепартофт ва диаграмма як
            # сутуни холӣ мегирифт. Имрӯз бошад аз ``now`` меравад — вагарна
            # соати 12:00 метавонист дар ОЯНДА бошад.
            moment = (
                now - dt.timedelta(minutes=5)
                if days_ago == 0
                else timezone.make_aware(
                    dt.datetime.combine(today - dt.timedelta(days=days_ago), dt.time(12, 0)),
                    timezone.get_current_timezone(),
                )
            )
            plan = (
                (WebhookDeliveryStatus.SUCCEEDED, succeeded, endpoints["active"]),
                (WebhookDeliveryStatus.FAILED, failed, endpoints["disabled"]),
                (WebhookDeliveryStatus.EXHAUSTED, exhausted, endpoints["disabled"]),
                # ``pending`` ба endpoint-и ПАУЗАШУДА меравад ва
                # ``next_attempt_at=None`` мемонад — ду қулф муқобили
                # таҳвили тасодуфӣ (ниг. docstring-и модул).
                (WebhookDeliveryStatus.PENDING, pending, endpoints["paused"]),
            )
            for status, count, endpoint in plan:
                for index in range(count):
                    total += 1
                    self._delivery(
                        company,
                        endpoint=endpoint,
                        status=status,
                        # Ҳамеша ба ГУЗАШТА — вагарна сатри имрӯза
                        # метавонист ба оянда афтад ва ``last_delivery_at``
                        # -ро дурӯғ мекард.
                        moment=moment - dt.timedelta(minutes=index * 7),
                        sequence=total,
                    )
        return total

    def _delivery(
        self,
        company: Company,
        *,
        endpoint: WebhookEndpoint,
        status: str,
        moment: dt.datetime,
        sequence: int,
    ) -> None:
        terminal = status != WebhookDeliveryStatus.PENDING
        delivery = WebhookDelivery.objects.create(
            company=company,
            endpoint=endpoint,
            event_code=_DEMO_EVENTS[sequence % len(_DEMO_EVENTS)],
            # Payload-и намоишӣ: ҳеҷ PII, танҳо ID-и синтетикӣ.
            payload={"demo": True, "sequence": sequence},
            status=status,
            attempt_count=_ATTEMPTS_BY_STATUS.get(status, 0),
            next_attempt_at=None,
            response_status=_RESPONSE_BY_STATUS.get(status),
            error_message=_ERROR_BY_STATUS.get(status, ""),
            duration_ms=120 + (sequence % 40) * 5,
            completed_at=moment if terminal else None,
        )
        WebhookDelivery.objects.filter(pk=delivery.pk).update(created_at=moment, updated_at=moment)

    # --- пайвандҳо -----------------------------------------------------------
    def _create_connections(self, company: Company) -> list[CompanyIntegration]:
        """Ду пайванд — маҳз ҳамон ду provider-и реестр.

        ``is_demo=True`` ҳатмист: ниг. қоидаи 4-и docstring-и модул. Ҳолати
        ВОҚЕИИ онҳо ҳисоб мешавад — пайванди ``rest_api_key`` ``connected``
        мемонад (калиди фаъол ҳаст), ва агар касе endpoint-и фаъолро пауза
        кунад, пайванди ``generic_webhook`` ҳамон лаҳза ``error`` мешавад.
        """
        return [
            services_overview.create_connection(
                company,
                provider_code="generic_webhook",
                settings={"channel": "partner", "note": "намоиш"},
                is_demo=True,
            ),
            services_overview.create_connection(
                company,
                provider_code="rest_api_key",
                settings={"channel": "erp", "note": "намоиш"},
                is_demo=True,
            ),
        ]

    # --- ҳисобот -------------------------------------------------------------
    def _print_state(self, company: Company) -> None:
        self.stdout.write(
            f"  калидҳо: {ApiKey.objects.for_company(company).count()}, "
            f"endpoint-ҳо: {WebhookEndpoint.objects.for_company(company).count()}, "
            f"таҳвилҳо: {WebhookDelivery.objects.for_company(company).count()}, "
            f"пайвандҳо: {CompanyIntegration.objects.for_company(company).count()}"
        )

    def _report(
        self,
        *,
        company: Company,
        keys: list[tuple[ApiKey, str]],
        endpoints: dict[str, WebhookEndpoint],
        deliveries: int,
        connections: list[CompanyIntegration],
        feature_note: str,
        url_note: str,
        show_secrets: bool,
    ) -> None:
        self.stdout.write(
            self.style.SUCCESS(f"Маълумоти намоишии интегратсия дар '{company.slug}' сохта шуд:")
        )
        self.stdout.write(f"  калидҳои API: {len(keys)}")
        self.stdout.write(f"  endpoint-ҳои webhook: {len(endpoints)}")
        self.stdout.write(f"  сатрҳои таҳвил: {deliveries}")
        self.stdout.write(f"  пайвандҳои provider: {len(connections)} (ҳама is_demo=True)")
        self.stdout.write(f"  обуна: {feature_note}")
        self.stdout.write(f"  URL: {url_note}")

        if not show_secrets:
            self.stdout.write("")
            self.stdout.write(
                "Сатри ХОМИ калидҳо чоп нашуд. Дар база танҳо sha256 ҳаст ва ягона роҳи "
                "гирифтани сирр ротатсия мебошад. Барои dev-и маҳаллӣ: --show-secrets"
            )
            return

        self.stdout.write("")
        self.stdout.write(
            self.style.ERROR(
                "ДИҚҚАТ: сатрҳои зерин ЭЪТИМОДНОМАИ ХОМанд ва ТАНҲО барои dev-и маҳаллӣ "
                "чоп мешаванд. Онҳоро ба log, тикет ё screenshot-и умумӣ нагузоред."
            )
        )
        for key, raw in keys:
            self.stdout.write(f"  {key.name} [{key.status}]: {raw}")


#: Ҷадвалҳои ёрирасон — берун аз синф, то дар як ҷо дида шаванд.
_ATTEMPTS_BY_STATUS: dict[str, int] = {
    WebhookDeliveryStatus.SUCCEEDED: 1,
    WebhookDeliveryStatus.FAILED: 1,
    #: ``exhausted`` маънои «ҳамаи кӯшишҳо сарф шуд» дорад.
    WebhookDeliveryStatus.EXHAUSTED: 5,
    WebhookDeliveryStatus.PENDING: 0,
}
_RESPONSE_BY_STATUS: dict[str, int] = {
    WebhookDeliveryStatus.SUCCEEDED: 200,
    #: ``4xx``-и доимӣ — маҳз он чиз, ки ``failed``-ро аз ``exhausted`` ҷудо
    #: мекунад (танзимот шикаста, на сервер хомӯш).
    WebhookDeliveryStatus.FAILED: 404,
    WebhookDeliveryStatus.EXHAUSTED: 503,
}
_ERROR_BY_STATUS: dict[str, str] = {
    WebhookDeliveryStatus.FAILED: "Намоиш: сервер 404 баргардонд.",
    WebhookDeliveryStatus.EXHAUSTED: "Намоиш: ҳамаи кӯшишҳо сарф шуданд.",
}
