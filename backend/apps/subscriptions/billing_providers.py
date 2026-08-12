"""Абстраксияи provider-и пардохт (Phase 11.9).

*** ЧАРО УМУМАН АБСТРАКСИЯ, АГАР ЯГОНА ТАТБИҚ ҲАСТ ***

Ҳоло дар система як роҳи воқеии пардохт вуҷуд дорад: боҷи бонкӣ, ки
оператор ДАСТӢ тасдиқ мекунад. Ба provider-и берунӣ (Stripe, Paddle, эквайринги
маҳаллӣ) пас аз шартнома мегузарем. Агар мантиқи пардохт ҳозир мустақим дар
``services_billing`` навишта мешуд, гузариш ба provider маънои азнавнависии
ҳар роҳи пардохт мебуд — ҳамроҳ бо ҳар қоидаи ҳисоб, ки дар ҳамон ҷо ҷамъ
шудааст. Протокол сарҳадро ҲОЗИР мебандад ва арзиши он як файл аст.

*** ЧАРО PROVIDER-И ҚАЛБАКИИ «ИСТЕҲСОЛӢ» СОХТА НАМЕШАВАД ***

Ин талаби ошкори фазаст ва сабаби он таҷрибавист. «Provider»-и қалбакӣ, ки
худро ҳақиқӣ нишон медиҳад, дар demo ҳамон API-ро медиҳад — ва рӯзе касе онро
ба production мебарорад. Аз он лаҳза система ҳисобномаҳоро «пардохтшуда»
эълон мекунад, дар ҳоле ки ҳеҷ пул наомадааст, ва ин ҳолат бе муқоисаи дастии
дафтари бонк ошкор намешавад.

Аз ин рӯ:

* ``ManualProvider`` ягона татбиқи ҷорист;
* он ошкоро ``is_demo = True`` дорад ва ин парчам дар ҶАВОБИ API низ намоён
  аст (``providers`` дар ``GET /billing/payments/``, ``create_checkout``);
* ``create_checkout`` ҳеҷ саҳифаи пардохти сохта намедиҳад — он дастури
  боҷи бонкиро бармегардонад;
* ``verify_payment`` пулро ТАСДИҚ НАМЕКУНАД: он танҳо payload-ро ба шакли
  ягона меорад, ва қарори «пул омад» аз оператор (``billing.manage``) ё аз
  webhook-и имзошудаи provider-и ВОҚЕӢ меояд.

*** ИМЗО ***

``verify_signature`` бо ``ManualProvider`` ҳамеша ``False`` медиҳад, агар
секрет танзим нашуда бошад. Ин fail-CLOSED аст ва қасдан: provider-и дастӣ
webhook надорад, бинобар ин ҳар дархост ба ``/webhooks/manual/`` ё хатои
маршрут аст, ё кӯшиши ҳамла. Муқоиса бо ``hmac.compare_digest`` меравад —
муқоисаи оддии сатр вақти иҷроро ошкор мекунад ва имзоро байт ба байт
интихобшаванда мекунад.

Ҳеҷ секрет ба ЛОГ ва ба ҶАВОБ намеравад. ``verify_signature`` танҳо ``bool``
бармегардонад ва ҳеҷ гоҳ намегӯяд, ки чаро имзо нодуруст аст.
"""

from __future__ import annotations

import hashlib
import hmac
import uuid
from typing import Any, Protocol, runtime_checkable

from django.conf import settings

from apps.common import exceptions as err

__all__ = [
    "PROVIDERS",
    "BillingProvider",
    "ManualProvider",
    "get_provider",
    "provider_catalog",
]

#: Сарлавҳае, ки имзоро мебарад. Ном собит аст, то view ва provider якхела
#: хонанд; қимати он ҳеҷ гоҳ log намешавад.
SIGNATURE_HEADER = "X-BuildHub-Signature"


@runtime_checkable
class BillingProvider(Protocol):
    """Қарордоди ҳар provider-и пардохт.

    ``Protocol`` (на синфи асосии абстрактӣ) қасдан аст: татбиқи ояндаи
    Stripe/Paddle SDK-и худро мебарад ва набояд маҷбур шавад, ки аз синфи МО
    мерос гирад. Санҷиши мутобиқат дар вақти type-check ва дар тест меравад.
    """

    code: str
    is_demo: bool

    def create_checkout(self, invoice, *, return_url: str | None = None) -> dict[str, Any]:
        """Дастур/истинод барои пардохти ин ҳисобнома."""
        ...

    def verify_payment(self, payload: dict) -> dict[str, Any]:
        """Payload-и хомро ба шакли ЯГОНАИ пардохт меорад."""
        ...

    def verify_signature(self, raw_body: bytes, headers: dict) -> bool:
        """Оё ин дархост воқеан аз provider омадааст."""
        ...

    def cancel_subscription(self, subscription) -> None:
        """Бекоркунии обуна дар тарафи provider."""
        ...

    def change_plan(self, subscription, plan) -> None:
        """Ивази план дар тарафи provider."""
        ...


class ManualProvider:
    """Пардохти ДАСТӢ — ягона татбиқи ҷорӣ ва ошкоро НАМОИШӢ.

    Ҳар метод коре мекунад, ки барои роҳи дастӣ МАЪНО дорад, ва ҳеҷ коре, ки
    маъно надорад, тақлид намекунад:

    * ``create_checkout`` — дастури боҷ (рақами ҳисобнома ҳамчун таъинот);
    * ``verify_payment`` — нормализатсияи payload, БЕ ҳеҷ тасдиқи пул;
    * ``cancel_subscription``/``change_plan`` — ``no-op``: дар тарафи дастӣ
      ҳеҷ обунаи берунӣ вуҷуд надорад ва «муваффақ» гуфтани сохта дурӯғ мебуд.
      Ҳолати ҲАҚИҚИИ обуна дар ``services_subscription`` иваз мешавад.
    """

    code = "manual"
    #: Ин парчам дар ҷавоби API низ мебарояд — муштарӣ ва оператор бояд
    #: БИДОНАНД, ки ҳеҷ эквайринги худкор дар кор нест.
    is_demo = True

    #: Матни ошкор, то дар UI ҳеҷ шубҳа намонад.
    display_name = "Пардохти дастӣ (боҷи бонкӣ)"

    def create_checkout(self, invoice, *, return_url: str | None = None) -> dict[str, Any]:
        """Дастури пардохт. ``checkout_url`` ҚАСДАН ``None`` аст.

        Баргардонидани ягон URL-и сохта (``/pay/demo/...``) фронтро ба сохтани
        тугмаи «Пардохт кунед» мебурд, ки ба ҳеҷ ҷо намебарад. ``None`` ба UI
        мегӯяд: саҳифаи пардохт вуҷуд НАДОРАД, дастурро нишон деҳ.
        """
        return {
            "provider": self.code,
            "is_demo": self.is_demo,
            "checkout_url": None,
            "instructions": "Маблағро бо боҷи бонкӣ фиристед ва рақами ҳисобномаро "
            "дар таъиноти пардохт нишон диҳед.",
            "reference": invoice.number,
            "amount": str(invoice.amount_due),
            "currency": invoice.currency,
            "return_url": return_url,
        }

    def verify_payment(self, payload: dict) -> dict[str, Any]:
        """Payload → шакли ягона. ҲЕҶ ТАСДИҚИ ПУЛ ин ҷо нест.

        ``external_id`` набуда бо UUID пур мешавад: маҳдудияти ягонагӣ дар
        база ба ``external_id`` такя мекунад ва сатри холӣ ҳамаи пардохтҳои
        бе идентификаторро ба як «такрор» табдил медод.
        """
        data = payload or {}
        return {
            "provider": self.code,
            "external_id": str(data.get("external_id") or f"{self.code}:{uuid.uuid4()}"),
            "event_type": str(data.get("event_type") or "payment.recorded"),
            "invoice_number": str(data.get("invoice_number") or ""),
            "amount": data.get("amount"),
            "currency": str(data.get("currency") or ""),
            "reference": str(data.get("reference") or "")[:255],
        }

    def verify_signature(self, raw_body: bytes, headers: dict) -> bool:
        """HMAC-SHA256 бо секрети ``BILLING_WEBHOOK_SECRET``; fail-closed.

        Секрет танзим нашуда → ``False``. Ин ягона рафтори дурусти provider-и
        дастист: вай webhook надорад ва ҳар дархост ба ин роҳ шубҳанок аст.
        """
        secret = getattr(settings, "BILLING_WEBHOOK_SECRET", "") or ""
        if not secret:
            return False
        provided = _header(headers, SIGNATURE_HEADER)
        if not provided:
            return False
        expected = hmac.new(secret.encode("utf-8"), raw_body or b"", hashlib.sha256).hexdigest()
        # ``compare_digest`` — муқоисаи вақт-собит; ниг. docstring-и модул.
        return hmac.compare_digest(expected, provided.strip())

    def cancel_subscription(self, subscription) -> None:
        """``no-op`` — ниг. docstring-и синф."""
        return None

    def change_plan(self, subscription, plan) -> None:
        """``no-op`` — ниг. docstring-и синф."""
        return None


#: Реестри provider-ҳо. Луғат, на ``if/elif``: коди provider аз дархост
#: (``/webhooks/{provider}/``) меояд ва ҷустуҷӯи луғат ягона роҳи бе шохаи
#: фаромӯшшуда аст.
PROVIDERS: dict[str, BillingProvider] = {ManualProvider.code: ManualProvider()}


def get_provider(code: str) -> BillingProvider:
    """Provider ё ``BILLING_PAYMENT_PROVIDER_UNKNOWN`` (422).

    ``details`` рӯйхати кодҳои маълумро дар бар мегирад — ин маълумоти
    оммавист (он дар каталоги ``/billing/payments/`` ҳам ҳаст) ва ҳеҷ секрет
    нест.
    """
    provider = PROVIDERS.get((code or "").strip().lower())
    if provider is None:
        raise err.BillingPaymentProviderUnknown(
            details={"provider": code, "known_providers": sorted(PROVIDERS)}
        )
    return provider


def provider_catalog() -> list[dict[str, Any]]:
    """Каталоги provider-ҳо барои UI — ``is_demo`` ҳамеша НАМОЁН аст."""
    return [
        {
            "code": provider.code,
            "is_demo": bool(provider.is_demo),
            "display_name": getattr(provider, "display_name", provider.code),
        }
        for provider in sorted(PROVIDERS.values(), key=lambda item: item.code)
    ]


def _header(headers: dict, name: str) -> str:
    """Сарлавҳа новобаста аз ҳарфи калон/хурд ва аз шакли ``HTTP_X_...``."""
    if not headers:
        return ""
    target = name.lower()
    meta_key = "http_" + name.lower().replace("-", "_")
    for key, value in headers.items():
        lowered = str(key).lower()
        if lowered in (target, meta_key):
            return str(value or "")
    return ""
