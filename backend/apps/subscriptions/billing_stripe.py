"""Provider-и ВОҚЕИИ пардохт: Stripe hosted checkout (Phase 17.1).

*** ЧАРО МАҲЗ HOSTED CHECKOUT, НА ``Elements``/iframe ***

Ин қарори МЕЪМОРӢ аст, на завқ. ``infrastructure/nginx/nginx.conf`` барои
тамоми фронт ``script-src 'self'`` ва ``connect-src 'self'`` мегузорад ва дар
``Permissions-Policy`` ``payment=()`` дорад. ``Elements`` скрипти Stripe-ро дар
саҳифаи МО иҷро мекунад ва аз браузери корбар мустақим ба ``api.stripe.com``
муроҷиат мекунад — яъне ҳарду директива бояд суст карда шаванд. Ин файл таҳти
соҳибии ин фаза НЕСТ ва суст кардани CSP барои қулайии як тугма мубодилаи
ғалат аст.

Redirect ба саҳифаи мизбонии Stripe бошад аз ҷониби CSP УМУМАН маҳдуд
намешавад: навигатсияи сатҳи боло (``document.location = …``) ба ҳеҷ директива
тобеъ нест. Яъне роҳи hosted ба ҳеҷ тағйири nginx ЭҲТИЁҶ НАДОРАД ва ҳамон
вазифаро иҷро мекунад. Илова бар ин маълумоти корт умуман ба соҳаи мо
намерасад ва доираи PCI-и мо дар ҳадди ``SAQ A`` мемонад.

*** ЧАРО SDK-и STRIPE НАСБ НАШУД ***

Вобастагии нав дар ``requirements/base.txt`` барои чор даъвати ``POST``-и
form-encoded асоснок нест: SDK версияи API-ро худаш интихоб мекунад (яъне
навсозии он метавонад рафтори биллингро бе тағйири коди мо иваз кунад), як
қабати retry-и худро дорад ва объектҳои худро ба тамоми код паҳн мекунад.
``httpx`` аллакай дар лоиҳа ҳаст (Phase 12) ва timeout-и ҲАТМӢ дар сатҳи API
дорад — маҳз он чи ин ҷо муҳим аст, зеро даъват дар дохили транзаксия меравад
(ниг. ``_call``).

*** ЧАРО ИМЗО АЗ ``apps.integrations.signing`` ГИРИФТА МЕШАВАД ***

Схемаи ``Stripe-Signature`` айнан ҳамон схемаест, ки Phase 12 барои таҳвили
webhook-и МО сохт: объекти имзошаванда ``f"{t}.{body}"`` ва элементи
``v1=<hex>``. Нусхаи дуюми ин 10 сатр ду рафтори гуногун месохт (яке
``compare_digest``-ро фаромӯш мекард, дигаре тирезаи вақтро) — ва маҳз ҳамон
файл дар docstring-и худ мегӯяд, ки ин қарордоди ЯГОНАИ маҳсулот аст.

*** ЧАРО ХАТОИ PROVIDER БА ДУ КОДИ ГУНОГУН МЕАФТАД ***

``ServiceUnavailable`` (503) — шабака, timeout, ``5xx``. Ин ҳолати ГУЗАРАНДА
аст ва такрори дархост маъно дорад.

``Conflict`` (409) — ҷавоби ``4xx``-и Stripe: обунаи ношинос, нархи нест,
корти рад шуда. Такрор ҳеҷ гоҳ ёрӣ намедиҳад ва 503 мизоҷро ба ҳалқаи абадии
retry мебурд.

Ҳарду коди МАВҶУДАанд. Кодҳои дақиқтар (``billing_provider_unavailable``/
``billing_provider_rejected``) дар ``apps/common`` лозиманд, вале он файл
таҳти соҳибии ин фаза нест — эҳтиёҷ дар ҳисоботи фаза номбар шудааст.

*** СИРР ***

``STRIPE_SECRET_KEY`` танҳо дар сарлавҳаи ``Authorization`` меравад. Матни
хатои Stripe пеш аз партофтан ба ``code``/``type``-и кӯтоҳ бурида мешавад:
ҷавоби пурраи ``4xx`` метавонад параметрҳои дархости моро такрор кунад ва
онҳо ба ``details``-и API-и мизоҷ мерафтанд.
"""

from __future__ import annotations

import logging
from decimal import Decimal
from typing import Any, Final

from django.conf import settings

from apps.common import exceptions as err
from apps.common.utils.money import to_money

from .billing_providers import header_value

log = logging.getLogger("buildhub.subscriptions")

__all__ = ["StripeProvider"]

#: Сарлавҳаи имзои Stripe. Ном аз ҳуҷҷати расмии ӯ меояд ва собит аст.
STRIPE_SIGNATURE_HEADER: Final = "Stripe-Signature"

#: Валютаҳои маҳсулот, ки Stripe воқеан қабул мекунад.
#:
#: 【ЧАРО РӮЙХАТ ЛОЗИМ АСТ】``SUPPORTED_CURRENCIES``-и маҳсулот ``TJS`` ва
#: ``USD`` аст. Stripe ``TJS``-ро УМУМАН намедонад. Бе ин дарвоза ҳисобномаи
#: сомонӣ ба Stripe бо коди валютаи ношинос мерафт ва он ҷо ё рад мешуд, ё
#: бадтар — дар валютаи дигар қабул мешуд. Хато бояд дар тарафи МО ва бо
#: сабаби фаҳмо барояд.
_DEFAULT_CURRENCIES: Final = ("USD",)

#: Ҳодисаҳое, ки ба пардохт мерасонанд. Ҳар чизи дигар ``ignored`` мешавад —
#: Stripe даҳҳо навъи ҳодиса мефиристад ва «нофаҳмо → хато» журнали моро бо
#: ҳодисаҳои комилан муқаррарӣ пур мекард.
_PAID_EVENTS: Final = ("checkout.session.completed", "payment_intent.succeeded")
_REFUND_EVENTS: Final = ("charge.refunded",)
_FAILED_EVENTS: Final = ("payment_intent.payment_failed",)


class StripeProvider:
    """Stripe Checkout (hosted). Дар реестр ТАНҲО бо калиди танзимшуда.

    ``is_demo = False`` — ин provider-и ҲАҚИҚӢ аст ва ҳар пардохти он пули
    воқеист. Маҳз аз ин рӯ вай бе калид умуман вуҷуд надорад: «demo mode»-и
    хомӯши provider-и воқеӣ ҳамон домест, ки docstring-и ``billing_providers``
    тавсиф мекунад.
    """

    code = "stripe"
    is_demo = False
    display_name = "Stripe (саҳифаи пардохти мизбонӣ)"

    def __init__(self, *, secret_key: str) -> None:
        self._secret_key = secret_key

    # -------------------------------------------------------------------------
    # Сохтан аз танзимот
    # -------------------------------------------------------------------------
    @classmethod
    def from_settings(cls) -> StripeProvider | None:
        """``None``, агар ``STRIPE_SECRET_KEY`` танзим нашуда бошад.

        ``None`` ба ҷои объекти «хомӯш» қасдан аст: реестр бояд ростқавлона
        бошад ва ``GET /billing/payments/providers/`` набояд provider-еро
        нишон диҳад, ки ҳеҷ дархостро иҷро карда наметавонад.
        """
        key = str(getattr(settings, "STRIPE_SECRET_KEY", "") or "").strip()
        if not key:
            return None
        return cls(secret_key=key)

    # -------------------------------------------------------------------------
    # 1. Checkout
    # -------------------------------------------------------------------------
    def create_checkout(self, invoice, *, return_url: str | None = None) -> dict[str, Any]:
        """Сессияи Checkout месозад ва URL-и мизбониро бармегардонад.

        ``client_reference_id`` рақами ҳисобномаи МОСТ. Маҳз он ҳодисаи
        баргаштаро ба ҳуҷҷат мебандад — такя ба тартиби вақт ё ба маблағ дар
        системаи бисёр-tenant ҳатман рӯзе пулро ба ҳисобномаи бегона мебаст.

        ``Idempotency-Key`` детерминистӣ аст (ҳисобнома + боқимонда): зеркунии
        дукаратаи тугма ҳамон сессияро бармегардонад, на дуюмро. Бе он
        муштарӣ ду саҳифаи кушода мегирифт ва метавонист ду бор пардохт кунад.
        """
        currency = str(invoice.currency or "").upper()
        allowed = tuple(getattr(settings, "STRIPE_CURRENCIES", _DEFAULT_CURRENCIES))
        if currency not in allowed:
            raise err.BillingInvoiceNotPayable(
                "Provider-и интихобшуда ин валютаро қабул намекунад.",
                details={
                    "invoice": invoice.number,
                    "currency": currency,
                    "provider": self.code,
                    "allowed_currencies": list(allowed),
                },
            )

        amount_minor = _to_minor_units(invoice.amount_due)
        if amount_minor <= 0:
            raise err.BillingInvoiceNotPayable(
                details={"invoice": invoice.number, "reason": "nothing_due"}
            )

        success_url, cancel_url = _checkout_return_urls(return_url)
        payload = {
            "mode": "payment",
            "client_reference_id": invoice.number,
            "success_url": success_url,
            "cancel_url": cancel_url,
            "line_items[0][quantity]": "1",
            "line_items[0][price_data][currency]": currency.lower(),
            "line_items[0][price_data][unit_amount]": str(amount_minor),
            "line_items[0][price_data][product_data][name]": f"BuildHub {invoice.number}",
            "metadata[invoice_number]": invoice.number,
            # Ҳамон рақам дар ``payment_intent`` низ менишинад: ҳодисаи
            # ``payment_intent.succeeded`` бе он ҳисобномаро намеёфт.
            "payment_intent_data[metadata][invoice_number]": invoice.number,
        }
        session = self._call(
            "POST",
            "/checkout/sessions",
            data=payload,
            idempotency_key=f"checkout:{invoice.pk}:{invoice.amount_due}",
        )
        return {
            "provider": self.code,
            "is_demo": self.is_demo,
            "checkout_url": session.get("url") or None,
            "instructions": "",
            "reference": invoice.number,
            "amount": str(invoice.amount_due),
            "currency": currency,
            "return_url": return_url,
        }

    # -------------------------------------------------------------------------
    # 2. Webhook
    # -------------------------------------------------------------------------
    def verify_signature(self, raw_body: bytes, headers: dict) -> bool:
        """Схемаи имзои Stripe; fail-CLOSED бе ``STRIPE_WEBHOOK_SECRET``.

        Ҷузъҳои сарлавҳа ``t=<unix>,v1=<hex>`` мебошанд ва Stripe метавонад
        якчанд ``v1`` фиристад (гардиши секрет). Ҳар яке санҷида мешавад ва
        ЯКЕ кофист — вагарна ҳар гардиши секрет тамоми webhook-ро мекушт.
        """
        from apps.integrations.signing import verify_signature as verify_hmac

        secret = str(getattr(settings, "STRIPE_WEBHOOK_SECRET", "") or "").strip()
        if not secret:
            return False
        raw_header = header_value(headers, STRIPE_SIGNATURE_HEADER)
        timestamp, signatures = _parse_stripe_signature(raw_header)
        if not timestamp or not signatures:
            return False

        tolerance = int(getattr(settings, "STRIPE_WEBHOOK_TOLERANCE_SECONDS", 300))
        return any(
            verify_hmac(
                secret,
                raw_body=raw_body or b"",
                timestamp=timestamp,
                signature=f"v1={candidate}",
                tolerance_seconds=tolerance,
            )
            for candidate in signatures
        )

    def verify_payment(self, payload: dict) -> dict[str, Any]:
        """Ҳодисаи Stripe → шакли ЯГОНАИ ``billing_providers``.

        ``external_id`` идентификатори ҲОДИСА (``evt_…``) аст — калиди replay.
        ``payment_id`` идентификатори ``PaymentIntent`` (``pi_…``) аст ва дар
        ҳамаи ҳодисаҳои марбут ба ҳамон пардохт ЯКХЕЛА мемонад; маҳз ӯ
        баргардонидани пулро ба пардохти аслӣ мебандад.
        """
        event = payload or {}
        event_type = str(event.get("type") or "")
        obj = ((event.get("data") or {}).get("object")) or {}
        external_id = str(event.get("id") or "")

        base = {
            "provider": self.code,
            "kind": "ignored",
            "external_id": external_id,
            "payment_id": "",
            "event_type": event_type[:64],
            "invoice_number": "",
            "amount": None,
            "currency": "",
            "reference": str(obj.get("id") or "")[:255],
            "refund_of": "",
        }

        if event_type in _PAID_EVENTS:
            return {
                **base,
                "kind": "payment",
                "payment_id": _payment_intent_id(obj),
                "invoice_number": _invoice_number(obj),
                "amount": _from_minor_units(
                    obj.get("amount_total") if "amount_total" in obj else obj.get("amount_received")
                ),
                "currency": str(obj.get("currency") or "").upper(),
            }
        if event_type in _REFUND_EVENTS:
            return {
                **base,
                "kind": "refund",
                "payment_id": _payment_intent_id(obj),
                "refund_of": _payment_intent_id(obj),
                "invoice_number": _invoice_number(obj),
                "amount": _from_minor_units(obj.get("amount_refunded")),
                "currency": str(obj.get("currency") or "").upper(),
            }
        if event_type in _FAILED_EVENTS:
            return {
                **base,
                "kind": "failed",
                "payment_id": _payment_intent_id(obj),
                "invoice_number": _invoice_number(obj),
                "amount": _from_minor_units(obj.get("amount")),
                "currency": str(obj.get("currency") or "").upper(),
            }
        return base

    # -------------------------------------------------------------------------
    # 3. Давраи ҳаёти обуна
    # -------------------------------------------------------------------------
    def cancel_subscription(self, subscription, *, at_period_end: bool = True) -> None:
        """Бекоркунӣ дар тарафи Stripe.

        Бе ``provider_subscription_id`` ҳеҷ кор карда намешавад ва ин ХАТО
        нест: обуна метавонад аз давраи роҳи дастӣ монда бошад (миграция ба
        provider-и воқеӣ) ва дар Stripe умуман вуҷуд надошта бошад. Партофтани
        хато дар ин ҳолат бекоркунии комилан қонуниро дар тарафи МО мебаст.
        """
        reference = _subscription_reference(subscription)
        if not reference:
            return None
        if at_period_end:
            self._call(
                "POST",
                f"/subscriptions/{reference}",
                data={"cancel_at_period_end": "true"},
                idempotency_key=f"cancel-at-period-end:{subscription.pk}",
            )
        else:
            self._call("DELETE", f"/subscriptions/{reference}")
        return None

    def resume_subscription(self, subscription) -> None:
        """Бекоркунии банақшагирифтаро бармегардонад (``cancel_at_period_end=false``)."""
        reference = _subscription_reference(subscription)
        if not reference:
            return None
        self._call(
            "POST",
            f"/subscriptions/{reference}",
            data={"cancel_at_period_end": "false"},
            idempotency_key=f"resume:{subscription.pk}:{subscription.row_version}",
        )
        return None

    def change_plan(self, subscription, plan) -> None:
        """Ивази нархи обуна дар тарафи Stripe.

        Нархи Stripe дар ``Plan.provider_price_ids`` зиндагӣ мекунад. Набудани
        он ХАТОИ КОНФИГУРАТСИЯ аст ва ошкоро партофта мешавад: хомӯш гузаштан
        маънои онро дошт, ки муштарӣ плани навро мегирад ва мо ӯро то абад бо
        нархи КӮҲНА ҳисоб мекунем — камбудие, ки танҳо дар муқоисаи дастии
        дафтар ошкор мешавад.
        """
        reference = _subscription_reference(subscription)
        if not reference:
            return None
        price_id = str((getattr(plan, "provider_price_ids", None) or {}).get(self.code) or "")
        if not price_id:
            raise err.Conflict(
                "Плани интихобшуда дар provider-и пардохт нарх надорад.",
                details={"provider": self.code, "plan_code": plan.code, "reason": "price_missing"},
            )
        self._call(
            "POST",
            f"/subscriptions/{reference}",
            data={
                "items[0][price]": price_id,
                # Пропоратсия дар ин мавҷ НЕСТ (ниг. ``services_subscription``):
                # ҳамон қарор ба тарафи provider низ ошкоро гузаронида мешавад,
                # вагарна Stripe credit note-и худро месохт ва ду ҳақиқати
                # молиявии рақиб пайдо мешуд.
                "proration_behavior": "none",
            },
            idempotency_key=f"change-plan:{subscription.pk}:{subscription.row_version}",
        )
        return None

    # -------------------------------------------------------------------------
    # 4. Баргардонидани пул
    # -------------------------------------------------------------------------
    def refund(self, payment, *, reason: str = "") -> None:
        """Баргардонидани ПУРРАИ пардохт (``POST /refunds``).

        Маблағ фиристода НАМЕШАВАД: Stripe бе ``amount`` пурра бармегардонад ва
        ҳамин ягона гранулярияест, ки модели мо дорад (ниг.
        ``services_billing.refund_payment``). Фиристодани маблағи қисман
        ``BillingPayment.amount``-ро аз пули ВОҚЕАН ҳаракаткарда ҷудо мекард.
        """
        reference = str(payment.external_id or "").strip()
        if not reference:  # pragma: no cover — сатр бе идентификатор сохта намешавад
            raise err.Conflict(
                "Пардохт идентификатори provider надорад.",
                details={"provider": self.code, "reason": "external_id_missing"},
            )
        self._call(
            "POST",
            "/refunds",
            data={"payment_intent": reference},
            idempotency_key=f"refund:{payment.pk}",
        )
        return None

    # -------------------------------------------------------------------------
    # HTTP
    # -------------------------------------------------------------------------
    def _call(
        self,
        method: str,
        path: str,
        *,
        data: dict[str, str] | None = None,
        idempotency_key: str = "",
    ) -> dict[str, Any]:
        """Як дархост ба Stripe. Timeout ҲАТМӢ, ҳеҷ retry, ҳеҷ сирр берун.

        *** ЧАРО ҲЕҶ RETRY ДАР ИН ҶО НЕСТ ***

        Даъват аз дохили транзаксия меравад (ниг. ``services_subscription``) ва
        ҳар retry вақти нигоҳдории қулфи сатрро зарб мекард. Такрор қарори
        ДАЪВАТКУНАНДА аст: ӯ 503-и ошкор мегирад ва мизоҷ дархостро такрор
        мекунад — ин дафъа бе қулфи кушода.
        """
        import httpx

        base = str(getattr(settings, "STRIPE_API_BASE", "https://api.stripe.com/v1")).rstrip("/")
        timeout = float(getattr(settings, "STRIPE_TIMEOUT_SECONDS", 15.0))
        headers = {
            "Authorization": f"Bearer {self._secret_key}",
            "Stripe-Version": str(getattr(settings, "STRIPE_API_VERSION", "2024-06-20")),
        }
        if idempotency_key:
            headers["Idempotency-Key"] = idempotency_key

        try:
            with httpx.Client(timeout=timeout, follow_redirects=False) as client:
                response = client.request(
                    method.upper(), f"{base}{path}", data=data or {}, headers=headers
                )
        except Exception as exc:
            # Матни истисно метавонад URL-ро дар бар гирад, вале сирр танҳо дар
            # сарлавҳа аст ва ``httpx`` сарлавҳаро ба матни хато намегузорад.
            log.warning(
                "billing_provider_transport_error",
                extra={"provider": self.code, "error": type(exc).__name__},
            )
            raise err.ServiceUnavailable(
                "Provider-и пардохт дастрас нест — дархостро такрор кунед.",
                details={"provider": self.code, "reason": "transport"},
            ) from exc

        status = int(response.status_code)
        if status >= 500:
            log.warning(
                "billing_provider_upstream_error",
                extra={"provider": self.code, "status": status},
            )
            raise err.ServiceUnavailable(
                "Provider-и пардохт дастрас нест — дархостро такрор кунед.",
                details={"provider": self.code, "reason": "upstream"},
            )
        if status >= 400:
            raise err.Conflict(
                "Provider-и пардохт дархостро рад кард.",
                details={"provider": self.code, **_safe_error(response)},
            )
        try:
            body = response.json()
        except ValueError as exc:  # pragma: no cover — ҷавоби вайрони provider
            raise err.ServiceUnavailable(
                details={"provider": self.code, "reason": "malformed_response"}
            ) from exc
        return body if isinstance(body, dict) else {}


# =============================================================================
# Ёрирасонҳои соф (бе ҳолат) — тестшаванда ҷудо аз шабака
# =============================================================================
def _to_minor_units(amount: Any) -> int:
    """``Decimal("12.34")`` → ``1234``.

    Ҳамаи валютаҳои дастгиришавандаи маҳсулот (``TJS``, ``USD``) ду рақами
    касрӣ доранд ва модели пул ``Decimal(16, 2)`` аст, бинобар ин зарби собити
    100 дуруст аст. Валютаи сифр-касрӣ (JPY) дар ``SUPPORTED_CURRENCIES`` нест
    ва ҳангоми илова шудани он ин ҷо дарвозаи ошкор лозим мешавад.
    """
    return int((to_money(amount) * 100).to_integral_value())


def _from_minor_units(value: Any) -> Decimal | None:
    """``1234`` → ``Decimal("12.34")``; ``None`` бетағйир мемонад.

    ``None`` НАБОЯД ба сифр табдил ёбад: ``services_billing`` набудани маблағро
    ҳамчун «маблағи ҳисобномаро бигир» мехонад, дар ҳоле ки сифр пардохти
    сифрии воқеӣ мебуд.
    """
    if value is None:
        return None
    try:
        return to_money(Decimal(int(value)) / Decimal("100"))
    except (TypeError, ValueError, ArithmeticError):  # pragma: no cover
        return None


def _invoice_number(obj: dict) -> str:
    """Рақами ҳисобномаи МО аз объекти Stripe.

    Ду ҷой санҷида мешавад: ``client_reference_id`` (сессияи checkout) ва
    ``metadata.invoice_number`` (``PaymentIntent``/``Charge``). Ҳарду аз ҷониби
    МО пур мешаванд ва ду ҷой лозим аст, зеро ҳодисаҳо аз объектҳои гуногун
    меоянд.
    """
    direct = str(obj.get("client_reference_id") or "").strip()
    if direct:
        return direct
    metadata = obj.get("metadata") or {}
    return str(metadata.get("invoice_number") or "").strip()


def _payment_intent_id(obj: dict) -> str:
    """``pi_…`` аз объекти сессия, intent ё charge."""
    intent = obj.get("payment_intent")
    if isinstance(intent, dict):
        return str(intent.get("id") or "")
    if intent:
        return str(intent)
    object_type = str(obj.get("object") or "")
    return str(obj.get("id") or "") if object_type == "payment_intent" else ""


def _subscription_reference(subscription) -> str:
    return str(getattr(subscription, "provider_subscription_id", "") or "").strip()


def _parse_stripe_signature(raw: str) -> tuple[str, list[str]]:
    """``"t=1,v1=a,v1=b"`` → ``("1", ["a", "b"])``.

    Элементҳои номаълум (``v0=`` — схемаи ``test mode``-и Stripe) нодида
    гирифта мешаванд, на хато: сарлавҳа метавонад версияҳои ояндаро низ барад
    ва рад кардани тамоми сарлавҳа аз сабаби як элементи ношинос webhook-ро
    ҳангоми ҳар навсозии Stripe мекушт.
    """
    timestamp = ""
    signatures: list[str] = []
    for chunk in str(raw or "").split(","):
        name, _, value = chunk.strip().partition("=")
        if name == "t":
            timestamp = value.strip()
        elif name == "v1" and value.strip():
            signatures.append(value.strip())
    return timestamp, signatures


def _safe_error(response) -> dict[str, str]:
    """Танҳо ``code``/``type``-и хатои Stripe — ҳеҷ матни пурра.

    Ҷавоби ``4xx`` параметрҳои фиристодаи моро такрор мекунад (``param``,
    ``message`` бо қиматҳо) ва он мустақим ба ``details``-и API-и мизоҷ мерафт.
    Ду калиди кӯтоҳ барои ташхис кофист ва журнал ҳамеша ҷои пурраи он аст.
    """
    try:
        payload = response.json()
    except ValueError:
        return {"reason": "unreadable"}
    error = (payload or {}).get("error") or {}
    return {
        "reason": str(error.get("code") or error.get("type") or "rejected")[:64],
    }


def _checkout_return_urls(return_url: str | None) -> tuple[str, str]:
    """Ду URL-и бозгашт барои сессия.

    ``return_url`` аз мизоҷ АЛЛАКАЙ дар ``services_billing.create_checkout``
    ба роҳи дохилӣ маҳдуд шудааст (ниг. он ҷо, бахши open redirect). Ин ҷо
    танҳо шакли Stripe сохта мешавад: ``{CHECKOUT_SESSION_ID}`` плейсхолдери
    ХУДИ Stripe аст ва саҳифаи муваффақият метавонад бо он ҳолати сессияро
    санҷад — бе он фронт маҷбур мешуд ба «пардохт шуд» бовар кунад, дар ҳоле
    ки ҳақиқат танҳо аз webhook меояд.
    """
    base = str(
        return_url or getattr(settings, "BILLING_CHECKOUT_RETURN_URL_BASE", "") or ""
    ).rstrip("/")
    separator = "&" if "?" in base else "?"
    return (
        f"{base}{separator}checkout=success&session_id={{CHECKOUT_SESSION_ID}}",
        f"{base}{separator}checkout=cancelled",
    )
