"""Реестри provider-ҳои интегратсия (Phase 12, §W2-E).

*** ЧАРО ДАР ИН ФАЗА МАҲЗ ДУ PROVIDER ***

Саҳифаи «Маркази интегратсия» табиатан мехоҳад каталоги ғафси логотипҳо нишон
диҳад: 1С, Telegram, дарвозаи SMS, барномаи бухгалтерӣ. Ин ҷо ҳеҷ яке аз онҳо
НЕСТ ва ин камбудӣ нест, балки қарори ошкор аст.

Provider-и дар каталог буда барои мизоҷ ЯК маъно дорад: «ин пайваст кор
мекунад». Дар Phase 12 ба 1С ҳеҷ адаптер, ҳеҷ харитаи майдон, ҳеҷ навбати
мувофиқсозӣ вуҷуд надорад. Сабти он дар реестр ду зарари воқеӣ медод:

1. **Дурӯғи ҳуҷҷат.** Мизоҷ онро дар UI мебинад, дар шартнома ҳисоб мекунад ва
   пас аз харид мефаҳмад, ки тугма ҳеҷ кор намекунад. Ҳамон доми
   «scope-и фурӯхташудаи холӣ», ки дар ``scope_registry`` бо ҳазфи
   ``documents.read`` пешгирӣ шуд.
2. **Ҳолати бардурӯғ.** ``CompanyIntegration``-и 1С ҳеҷ объекти пуштибон
   надорад, яъне ``connected``-и он ҳеҷ гоҳ санҷида намешавад ва ба матни
   статикӣ табдил меёбад — маҳз он чизе, ки §W2-E манъ мекунад.

Бинобар ин реестр танҳо ду сатр дорад ва ҳарду АСОСИ ВОҚЕИИ кориро доранд:

* ``generic_webhook`` → ``WebhookEndpoint`` (муҳаррики §W1-B, бо имзо, журнали
  таҳвил ва такрор);
* ``rest_api_key`` → ``ApiKey`` (сарҳади берунии ``/api/ext/v1/`` бо scope).

*** ОМОДАГӢ БА PHASE 13/14 ***

Сохти реестр қасдан васеъшаванда аст: сатри нав танҳо як ``ProviderDefinition``
мехоҳад. Вале сатри нав ТАНҲО ҳамроҳи адаптери воқеӣ илова шавад — ва он гоҳ
``services_overview.resolve_connection_state`` низ бояд донад, ки объекти
пуштибони он чист. Ду тағйир як ҷо мераванд; сатри «пешакӣ» дар ин файл ҳеҷ
гоҳ гузошта намешавад.

``is_demo`` дар ``ProviderDefinition`` маҳз барои ҳамин ҳаст: агар рӯзе
provider-и намоишӣ (бе адаптери воқеӣ) лозим шавад, вай бояд дар ХУДИ каталог
ошкоро тамға дошта бошад, на дар эзоҳи ҷои дигар. Ҳозир ҳар ду ``False``
доранд — тести ``test_no_demo_provider_in_registry`` ҳаминро нигоҳ медорад.

*** PHASE 14: ``OUTBOUND_MESSAGE`` — НАВЪ ҲАСТ, САТР НЕСТ ***

Маркази иртибот навъи сеюми provider-ро эълон мекунад, вале ҲЕҶ сатри нав
илова НАМЕКУНАД. Ин маҳз риояи ҳамон қоидаи боло аст: дарвозаи SMS-и воқеӣ
вуҷуд надорад (``ConsoleSmsAdapter`` ба log менависад ва ``True``
бармегардонад), бинобар ин ҳар сатри «SMS» ҳамон дурӯғи 1С мешуд. Ҳолати
ВОҚЕИИ каналҳо дар ``apps/notifications/channels.py`` зиндагӣ мекунад ва UI
онро аз он ҷо мегирад — бо ``is_available``/``is_demo``-и аз танзимот
ҳисобшуда. Тафсил дар эзоҳи худи ``ProviderKind.OUTBOUND_MESSAGE``.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Final

__all__ = [
    "PROVIDER_CODES",
    "PROVIDER_REGISTRY",
    "ProviderCapability",
    "ProviderDefinition",
    "ProviderKind",
    "get_provider",
    "is_known_provider",
    "provider_catalog_payload",
]


class ProviderKind:
    """Навъи provider — ҳамзамон ДИСКРИМИНАТОРИ объекти пуштибон.

    Майдони ҷудои «backing_model» қасдан вуҷуд надорад: он нусхаи дуюми ҳамин
    маълумот мешуд ва ду манбаи ҳақиқат метавонистанд аз ҳам ҷудо шаванд.
    ``resolve_connection_state`` маҳз аз рӯи ``kind`` мефаҳмад, ки кадом
    ҷадвалро санҷад.

    ``outbound`` ва ``inbound`` самти ҲАРАКАТИ МАЪЛУМОТро мегӯянд, на самти
    дархостро: webhook маълумотро аз мо БЕРУН мебарад, калиди API бошад ба
    мизоҷ имкон медиҳад, ки маълумотро ДАРУН аз мо гирад.
    """

    OUTBOUND_WEBHOOK: Final = "outbound_webhook"
    INBOUND_API_KEY: Final = "inbound_api_key"
    #: Паём ба ГИРАНДАИ ВОҚЕӢ мебарояд (SMS, email-и оммавӣ, мессенҷер) —
    #: Phase 14, §W0-B.
    #:
    #: 【ЧАРО НАВЪ ҲАСТ, ВАЛЕ ҲЕҶ САТРИ РЕЕСТР НЕСТ】Ин истиснои қоидаи
    #: docstring-и модул НЕСТ, балки маҳз риояи он. Дар ҳолати ҷорӣ ягона
    #: «адаптери» SMS ``ConsoleSmsAdapter`` аст (як сатри log ва ``True``), ва
    #: почта дар dev ба консол меравад. Сабти онҳо дар каталог ба мизоҷ
    #: мегуфт «ин пайваст кор мекунад» — маҳз ҳамон дурӯғи ҳуҷҷатӣ, ки барои
    #: 1С рад карда шуд. Provider-и ``is_demo=True`` низ сабт НАШУД: тамға
    #: онро дар UI намоён мекард, вале ҳамоно як сатри пайвасти воқеан
    #: имконнопазирро месохт.
    #:
    #: Навъ бо ду сабаби АМАЛӢ пеш аз сатр меояд:
    #:   1. ``services_overview.backing_state`` акнун онро МЕДОНАД ва ҳолати
    #:      воқеиро аз реестри канал мегирад. Бе он аввалин provider-и воқеӣ
    #:      рӯзи сабтшавии худ ``error``-и ҳамешагӣ мегирифт, зеро ҳеҷ ҷадвали
    #:      пуштибон ба ``kind``-и ношинос рост намеомад;
    #:   2. дар як ҷо ошкоро навишта мешавад, ки шарти сабт чист.
    OUTBOUND_MESSAGE: Final = "outbound_message"


class ProviderCapability:
    """Он чи provider ВОҚЕАН карда метавонад.

    Ҳар қобилият бояд ба коди мавҷуда рост ояд — рӯйхат барои UI аст ва
    «қобилияти ояндадор» дар он ҳамон дурӯғест, ки docstring-и модул рад
    мекунад.
    """

    #: Рӯйдоди домен ба суроғаи мизоҷ мебарояд (``enqueue_event``).
    EVENT_PUSH: Final = "event_push"
    #: HMAC-и ``signing.build_headers`` дар ҳар таҳвил.
    SIGNED_PAYLOAD: Final = "signed_payload"
    #: Журнали ``WebhookDelivery`` бо кӯшишҳо ва ҷавоби сервер.
    DELIVERY_LOG: Final = "delivery_log"
    #: ``POST /deliveries/{id}/replay/``.
    REPLAY: Final = "replay"
    #: Хониши маълумот аз ``/api/ext/v1/``.
    READ_API: Final = "read_api"
    #: Навиштани маълумот аз ``/api/ext/v1/`` (ҳозир танҳо ``crm.write``).
    WRITE_API: Final = "write_api"
    #: Маҳдудкунии доира бо ``scope_registry``.
    SCOPED_ACCESS: Final = "scoped_access"
    #: ``POST /api-keys/{id}/rotate/``.
    KEY_ROTATION: Final = "key_rotation"


@dataclass(frozen=True)
class ProviderDefinition:
    """Тавсифи як provider.

    ``frozen=True`` — реестр дар runtime тағйир намеёбад ва ҳеҷ даъваткунанда
    наметавонад тасодуфан ба нусхаи муштарак нависад.

    ``name_key``/``description_key`` калиди тарҷумаанд, на матн: ҳамон
    қарордоди ``scope_registry`` ва ``event_catalog`` — матни тоҷикӣ/русӣ дар
    frontend мемонад ва backend ба зерсистемаи i18n вобаста намешавад.
    """

    code: str
    name_key: str
    description_key: str
    kind: str
    capabilities: tuple[str, ...]
    #: Оё ин provider НАМОИШӢ аст (бе адаптери воқеӣ). Ниг. docstring-и модул —
    #: дар Phase 12 ҳар ду ``False`` доранд.
    is_demo: bool = False


PROVIDER_REGISTRY: Final[dict[str, ProviderDefinition]] = {
    "generic_webhook": ProviderDefinition(
        code="generic_webhook",
        name_key="integrations.provider.generic_webhook.name",
        description_key="integrations.provider.generic_webhook.description",
        kind=ProviderKind.OUTBOUND_WEBHOOK,
        capabilities=(
            ProviderCapability.EVENT_PUSH,
            ProviderCapability.SIGNED_PAYLOAD,
            ProviderCapability.DELIVERY_LOG,
            ProviderCapability.REPLAY,
        ),
        is_demo=False,
    ),
    "rest_api_key": ProviderDefinition(
        code="rest_api_key",
        name_key="integrations.provider.rest_api_key.name",
        description_key="integrations.provider.rest_api_key.description",
        kind=ProviderKind.INBOUND_API_KEY,
        capabilities=(
            ProviderCapability.READ_API,
            ProviderCapability.WRITE_API,
            ProviderCapability.SCOPED_ACCESS,
            ProviderCapability.KEY_ROTATION,
        ),
        is_demo=False,
    ),
}

#: Тартиби СОБИТ барои каталог ва тест.
PROVIDER_CODES: Final[tuple[str, ...]] = tuple(PROVIDER_REGISTRY)


def is_known_provider(code: str) -> bool:
    return str(code) in PROVIDER_REGISTRY


def get_provider(code: str) -> ProviderDefinition | None:
    return PROVIDER_REGISTRY.get(str(code))


def provider_catalog_payload() -> list[dict]:
    """Каталог ҳамчун рӯйхати dict (тартиби реестр, на алифбоӣ).

    Тартиби реестр маънодор аст: webhook аввал меистад, зеро вай роҳи
    сабтшавии аз ҳама зуд ба натиҷа расанда мебошад ва UI онро якум нишон
    медиҳад.
    """
    return [
        {
            "code": definition.code,
            "name_key": definition.name_key,
            "description_key": definition.description_key,
            "kind": definition.kind,
            "capabilities": list(definition.capabilities),
            "is_demo": definition.is_demo,
        }
        for definition in PROVIDER_REGISTRY.values()
    ]
