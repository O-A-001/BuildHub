"""Абстраксияи provider-и пардохт (Phase 11.9, васеъшуда дар Phase 17.1).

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

* ``ManualProvider`` provider-и ПЕШФАРЗ аст;
* он ошкоро ``is_demo = True`` дорад ва ин парчам дар ҶАВОБИ API низ намоён
  аст (``providers`` дар ``GET /billing/payments/``, ``create_checkout``);
* ``create_checkout`` ҳеҷ саҳифаи пардохти сохта намедиҳад — он дастури
  боҷи бонкиро бармегардонад;
* ``verify_payment`` пулро ТАСДИҚ НАМЕКУНАД: он танҳо payload-ро ба шакли
  ягона меорад, ва қарори «пул омад» аз оператор (``billing.manage``) ё аз
  webhook-и имзошудаи provider-и ВОҚЕӢ меояд.

*** PROVIDER-И ВОҚЕӢ: ЧАРО ӮРО РЕЕСТР БЕ КАЛИД УМУМАН НАМЕБИНАД (17.1) ***

``StripeProvider`` (``billing_stripe``) ба реестр танҳо он вақт медарояд, ки
``STRIPE_SECRET_KEY`` танзим шуда бошад. Ин аз «demo mode»-и хомӯш ФАРҚ дорад
ва фарқ асосист: provider-и бе калид дар каталог намебуд, вале ``get_provider
("stripe")`` ба он мерасид ва ҳар даъват ба хатои норавшани шабака меафтод —
ё бадтар, ба шохаи «санҷиш»-и қалбакӣ. Набудани пурра дар реестр ягона ҷавоби
ростқавлона медиҳад: ``BILLING_PAYMENT_PROVIDER_UNKNOWN`` (422), ҳамон ҷавобе,
ки provider-и умуман вуҷуднадошта мегирад.

Ва баръакс: калид ҳаст → provider ``is_demo = False`` мегирад ва ҳамон парчам
дар ҷавоби API намоён мешавад. ҲЕҶ ҶО «пардохт шуд»-и сохта нест.

*** ЧАРО РЕЕСТР ҲОЗИР ФУНКСИЯ АСТ, НА ЛУҒАТИ СОБИТ ***

``PROVIDERS`` луғати сатҳи модул буд ва дар вақти import сохта мешуд. Барои
provider-и ба ТАНЗИМОТ вобаста ин ғалат аст: ``override_settings`` дар тест ва
ҳар навсозии конфигуратсия дар runtime реестри дар import мунҷамидшударо
намебинанд — яъне калиди гузошташуда то restart кор намекард ва тести
provider-и воқеӣ умуман навишта намешуд. ``available_providers()`` танзимотро
дар ҳар даъват мехонад; сохтани объект арзон аст ва ҳеҷ шабака намехоҳад.

*** ИМЗО ***

``verify_signature`` бо ``ManualProvider`` ҳамеша ``False`` медиҳад, агар
секрет танзим нашуда бошад. Ин fail-CLOSED аст ва қасдан: provider-и дастӣ
webhook надорад, бинобар ин ҳар дархост ба ``/webhooks/manual/`` ё хатои
маршрут аст, ё кӯшиши ҳамла. Муқоиса бо ``hmac.compare_digest`` меравад —
муқоисаи оддии сатр вақти иҷроро ошкор мекунад ва имзоро байт ба байт
интихобшаванда мекунад.

Ҳеҷ секрет ба ЛОГ ва ба ҶАВОБ намеравад. ``verify_signature`` танҳо ``bool``
бармегардонад ва ҳеҷ гоҳ намегӯяд, ки чаро имзо нодуруст аст.

*** ШАКЛИ ЯГОНАИ ``verify_payment`` ***

Ҳар provider payload-и худро ба ҳамин луғат меорад ва ``services_billing``
ғайр аз он чизе намебинад::

    {
      "provider":       коди provider,
      "kind":           "payment" | "refund" | "ignored",
      "external_id":    идентификатори ҲОДИСА — калиди replay protection,
      "payment_id":     идентификатори ОБЪЕКТИ пардохт дар тарафи provider,
      "event_type":     номи ҳодисаи provider (танҳо барои журнал),
      "invoice_number": рақами ҳисобномаи МО,
      "amount", "currency", "reference",
      "refund_of":      ``payment_id``-и пардохти аслӣ (танҳо барои ``refund``),
    }

*** ЧАРО ``external_id`` ВА ``payment_id`` ДУ МАЙДОНИ ҶУДОЯНД ***

То Phase 17 як майдон буд ва барои provider-и дастӣ ин кор мекард. Барои
provider-и воқеӣ ин дом аст: ``BillingWebhookEvent`` бо идентификатори
ҲОДИСА (``evt_…``) ягона мешавад, вале баргардонидани пул баъдтар бо ҳодисаи
ДИГАР меояд ва бояд пардохти АСЛИРО пайдо кунад. Пайдо кардани он аз рӯи
идентификатори ҳодиса ғайриимкон аст — ҳодисаи дигар, идентификатори дигар.
Аз ин рӯ ``BillingPayment.external_id`` идентификатори ОБЪЕКТ мегирад
(``pi_…``), ки дар ҳар ҳодисаи марбут ҳамон мемонад. Барои ``ManualProvider``
ҳарду майдон як қимат доранд ва ҳеҷ чиз тағйир намеёбад.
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
    "available_providers",
    "default_provider_code",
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

    *** ЧАРО ПРОТОКОЛ ДАР 17.1 СЕ МЕТОДИ НАВ ГИРИФТ ***

    ``resume_subscription`` ва ``refund`` на «пуррагӣ барои пуррагӣ»-анд.
    Бе ``resume_subscription`` муштарӣ, ки бекоркунии охири давраро бекор
    мекунад, дар тарафи МО фаъол мешуд ва дар тарафи provider ҳамоно хомӯш —
    яъне вай маҳз он чизеро гум мекард, ки барояш пул додааст. Бе ``refund``
    ҳолатҳои ``REFUNDED``-и модел қимати мурда мемонданд ва ҳар баргардонидани
    пул берун аз система, дар мукотиба, анҷом меёфт.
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

    def cancel_subscription(self, subscription, *, at_period_end: bool = True) -> None:
        """Бекоркунии обуна дар тарафи provider.

        ``at_period_end`` қасдан ба қарордод дохил шуд: дар тарафи МО ин ду
        амали КОМИЛАН гуногунанд (ниг. ``services_subscription.cancel``) ва
        provider-и воқеӣ низ онҳоро ҷудо мекунад. Бе ин параметр ягона роҳи
        имконпазир бекоркунии ФАВРӢ мебуд ва ҳар муштарии «то охири давра»
        рӯзҳои пардохтаашро гум мекард.
        """
        ...

    def resume_subscription(self, subscription) -> None:
        """Бекоркунии банақшагирифтаро дар тарафи provider бармегардонад."""
        ...

    def change_plan(self, subscription, plan) -> None:
        """Ивази план дар тарафи provider."""
        ...

    def refund(self, payment, *, reason: str = "") -> None:
        """Баргардонидани ПУРРАИ як пардохт дар тарафи provider."""
        ...


class ManualProvider:
    """Пардохти ДАСТӢ — provider-и пешфарз ва ошкоро НАМОИШӢ.

    Ҳар метод коре мекунад, ки барои роҳи дастӣ МАЪНО дорад, ва ҳеҷ коре, ки
    маъно надорад, тақлид намекунад:

    * ``create_checkout`` — дастури боҷ (рақами ҳисобнома ҳамчун таъинот);
    * ``verify_payment`` — нормализатсияи payload, БЕ ҳеҷ тасдиқи пул;
    * ``cancel_subscription``/``resume_subscription``/``change_plan``/
      ``refund`` — ``no-op``: дар тарафи дастӣ ҳеҷ обуна ва ҳеҷ муомилоти
      берунӣ вуҷуд надорад ва «муваффақ» гуфтани сохта дурӯғ мебуд. Ҳолати
      ҲАҚИҚӢ дар ``services_subscription``/``services_billing`` иваз мешавад.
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

        ``payment_id`` ҳамон ``external_id`` аст ва ин барои роҳи дастӣ дуруст
        аст: дар ин ҷо ҳеҷ «объекти пардохти provider» вуҷуд надорад, ки аз
        ҳодиса ҷудо бошад.

        *** ``amount``/``currency`` ИН ҶО ХОМ МЕМОНАНД — ВА ИН ҚАСДАН АСТ ***

        Вазифаи ``verify_payment`` шакл аст, на ҳақиқат. Ҳар қиматро фиристанда
        навиштааст ва ҳеҷ кадоми онҳо то ҳол бо ҳуҷҷат муқоиса нашудааст. Маҳз
        аз ин рӯ ``_apply_webhook_payment`` (``services_billing``) ПЕШ аз
        ``record_payment`` се дарвоза дорад: рақами дуруст (``invalid_amount``),
        асъори баробар (``currency_mismatch``) ва маблағи баробари ``amount_due``
        (``amount_mismatch``). Гузоштани ин санҷишҳо дар ин ҷо ҳар provider-и
        навро маҷбур мекард онҳоро НУСХА кунад — ва аввалин нусхаи фаромӯшшуда
        роҳи бепул кушода мемонд.
        """
        data = payload or {}
        external_id = str(data.get("external_id") or f"{self.code}:{uuid.uuid4()}")
        return {
            "provider": self.code,
            "kind": "payment",
            "external_id": external_id,
            "payment_id": external_id,
            "event_type": str(data.get("event_type") or "payment.recorded"),
            "invoice_number": str(data.get("invoice_number") or ""),
            "amount": data.get("amount"),
            "currency": str(data.get("currency") or ""),
            "reference": str(data.get("reference") or "")[:255],
            "refund_of": "",
        }

    def verify_signature(self, raw_body: bytes, headers: dict) -> bool:
        """HMAC-SHA256 бо секрети ``BILLING_WEBHOOK_SECRET``; fail-closed.

        Секрет танзим нашуда → ``False``. Ин ягона рафтори дурусти provider-и
        дастист: вай webhook надорад ва ҳар дархост ба ин роҳ шубҳанок аст.
        """
        secret = getattr(settings, "BILLING_WEBHOOK_SECRET", "") or ""
        if not secret:
            return False
        provided = header_value(headers, SIGNATURE_HEADER)
        if not provided:
            return False
        expected = hmac.new(secret.encode("utf-8"), raw_body or b"", hashlib.sha256).hexdigest()
        # ``compare_digest`` — муқоисаи вақт-собит; ниг. docstring-и модул.
        return hmac.compare_digest(expected, provided.strip())

    def cancel_subscription(self, subscription, *, at_period_end: bool = True) -> None:
        """``no-op`` — ниг. docstring-и синф."""
        return None

    def resume_subscription(self, subscription) -> None:
        """``no-op`` — ниг. docstring-и синф."""
        return None

    def change_plan(self, subscription, plan) -> None:
        """``no-op`` — ниг. docstring-и синф."""
        return None

    def refund(self, payment, *, reason: str = "") -> None:
        """``no-op``: пулро оператор бо боҷи баръакс бармегардонад.

        Сабти ҳолат (``PaymentStatus.REFUNDED``) корест, ки ``services_billing``
        мекунад; ин ҷо ҳеҷ муомилоти беруна вуҷуд надорад, ки бекор шавад.
        """
        return None


#: Provider-ҳое, ки ҲАМЕША дастрасанд (ҳеҷ калид намехоҳанд).
PROVIDERS: dict[str, BillingProvider] = {ManualProvider.code: ManualProvider()}


def available_providers() -> dict[str, BillingProvider]:
    """Реестри ЗИНДА — аз танзимоти ҶОРӢ сохта мешавад (ниг. docstring-и модул).

    Provider-и воқеӣ бе калид ин ҷо УМУМАН пайдо намешавад. Import-и танбал
    аст, то ``billing_providers`` (қарордод) ба ``billing_stripe`` (татбиқ)
    дар вақти import вобаста набошад — вагарна ҳар хатои шабакавии татбиқ
    ҳатто хондани каталогро мекушт.
    """
    from .billing_stripe import StripeProvider

    registry: dict[str, BillingProvider] = dict(PROVIDERS)
    stripe = StripeProvider.from_settings()
    if stripe is not None:
        registry[stripe.code] = stripe
    return registry


def default_provider_code() -> str:
    """Коди provider-и пешфарз барои checkout, агар мизоҷ онро нагӯяд.

    Пешфарз аз танзимот меояд, вале ҳатман бо реестри ЗИНДА санҷида мешавад:
    ``BILLING_DEFAULT_PROVIDER=stripe`` бе калид ба ҳамон 422-и ошкор мебурд,
    дар ҳоле ки роҳи дастӣ ҳамеша кор мекунад. Бозгашт ба ``manual`` ин ҷо
    хомӯш кардани хато нест — он ҳамон роҳи ягонаи ҳақиқии пардохт аст.
    """
    configured = str(getattr(settings, "BILLING_DEFAULT_PROVIDER", "") or "").strip().lower()
    registry = available_providers()
    if configured in registry:
        return configured
    return ManualProvider.code


def get_provider(code: str) -> BillingProvider:
    """Provider ё ``BILLING_PAYMENT_PROVIDER_UNKNOWN`` (422).

    ``details`` рӯйхати кодҳои маълумро дар бар мегирад — ин маълумоти
    оммавист (он дар каталоги ``/billing/payments/`` ҳам ҳаст) ва ҳеҷ секрет
    нест.
    """
    registry = available_providers()
    provider = registry.get((code or "").strip().lower())
    if provider is None:
        raise err.BillingPaymentProviderUnknown(
            details={"provider": code, "known_providers": sorted(registry)}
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
        for provider in sorted(available_providers().values(), key=lambda item: item.code)
    ]


def header_value(headers: dict, name: str) -> str:
    """Сарлавҳа новобаста аз ҳарфи калон/хурд ва аз шакли ``HTTP_X_...``.

    Ошкор аст (на ``_header``), зеро ҳар provider-и нав ҳамон коркарди
    ``request.META``-ро мехоҳад ва нусхаи дуюми ин ҳалқа ҳатман рӯзе ду
    рафтори гуногун медод.
    """
    if not headers:
        return ""
    target = name.lower()
    meta_key = "http_" + name.lower().replace("-", "_")
    for key, value in headers.items():
        lowered = str(key).lower()
        if lowered in (target, meta_key):
            return str(value or "")
    return ""
