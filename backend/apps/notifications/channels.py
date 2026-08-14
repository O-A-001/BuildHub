"""Реестри каналҳои таҳвил (Phase 14, §W0-B).

*** ЧАРО РЕЕСТР УМУМАН ЛОЗИМ АСТ ***

То ин мавҷ «канал» дар се ҷои система се маънои гуногун дошт:

* ``NotificationPreference`` се майдони булӣ дорад
  (``in_app_enabled``/``email_enabled``/``sms_enabled``);
* ``DeliveryAttempt.Channel`` се сатр дорад;
* ``tasks.send_notification`` сатри ``channel``-и озод қабул мекунад.

Се рӯйхати мустақил бе ҳеҷ пайванд. Канали чорум (Telegram, push) маънои
таҳрири се ҷои ҷудо мешуд ва фаромӯш кардани яке аз онҳо ҳеҷ хатогӣ намедод —
танҳо паём бесадо намерафт. Ин файл ЯГОНА манбаи ҳақиқати «кадом каналҳо
вуҷуд доранд» мешавад.

*** ҚОИДАИ ҚАТЪӢ: ``is_available`` АЗ ҲОЛАТИ ВОҚЕИИ НАСБ ҲИСОБ МЕШАВАД ***

Ҳамон қоидаи ``apps/integrations/providers.py``: сатри реестр ба мизоҷ ЯК чиз
мегӯяд — «ин кор мекунад». ``is_available``-и СОБИТ (``True`` дар код) маҳз
ҳамон дурӯғи ҳуҷҷатӣ мебуд, ки §W2-E-и Phase 12 манъ мекунад: UI тугмаи «бо
SMS фирист»-ро нишон медод, корбар онро мезад, ``ConsoleSmsAdapter`` як сатр
ба log менавишт ва ``True`` бармегардонд — ва муштарӣ ҳеҷ гоҳ SMS намегирифт.

Аз ин рӯ ҳолат ҲАР БОР аз танзимоти ҶОРӢ ҳисоб мешавад:

* ``in_app``  — ҳамеша дастрас (база + WebSocket, ҳеҷ provider-и берунӣ);
* ``email``   — дастрас агар ``EMAIL_BACKEND`` консол/locmem/dummy НАБОШАД
  **ё** ``DEBUG`` бошад (дар dev Mailpit дар ``localhost:1025`` меистад ва
  мактуб воқеан дидан мумкин аст); ``is_demo`` — агар backend танҳо ба
  консол/хотира нависад;
* ``sms``     — дастрас ТАНҲО агар ``SMS_ADAPTER`` ``ConsoleSmsAdapter``
  набошад; вагарна ``is_demo=True`` ва ``is_available=False``.

*** ЧАРО РЕЕСТР ЗИНДА АСТ, НА ЛУҒАТИ ВАҚТИ IMPORT ***

``CHANNEL_REGISTRY`` объекти ``Mapping`` аст, ки ҳар хониш ҳолатро АЗ НАВ
ҳисоб мекунад. Луғати вақти import ба ``override_settings`` (ва ба ивази
``EMAIL_BACKEND`` дар вақти иҷро) вокуниш намедод ва ҳамон ҳолати сохтаро
абадӣ нигоҳ медошт — яъне маҳз ҳамон дурӯғи собит, танҳо аз дари дигар.
Реестр се банд дорад ва ҳисоб амалан ройгон аст.
"""

from __future__ import annotations

from collections.abc import Iterator, Mapping
from dataclasses import dataclass
from typing import Final

from django.conf import settings

__all__ = [
    "CHANNEL_CODES",
    "CHANNEL_REGISTRY",
    "ChannelCode",
    "ChannelDefinition",
    "available_channels",
    "channel_catalog_payload",
    "channel_registry",
    "get_channel",
    "is_known_channel",
]


class ChannelCode:
    """Кодҳои устувори канал — ҳамон сатрҳои ``DeliveryAttempt.Channel``.

    Ин ҷо қасдан ``TextChoices`` НЕСТ: реестр набояд ба қабати ORM вобаста
    бошад (``channels.py`` аз ``models.py`` ҳеҷ чиз import намекунад), вагарна
    ҳар даъваткунандаи содда — аз ҷумла ``apps/integrations`` — маҷбур мешуд
    аппи огоҳиномаро пурра бор кунад.
    """

    IN_APP: Final = "in_app"
    EMAIL: Final = "email"
    SMS: Final = "sms"


@dataclass(frozen=True)
class ChannelDefinition:
    """Тавсифи як канал дар ҲОЛАТИ ҶОРИИ насб.

    ``frozen=True`` — снапшот аст, на танзимот: ҳеҷ даъваткунанда
    ``is_available``-ро «ислоҳ» карда наметавонад.

    ``name_key`` калиди тарҷума аст, на матн — ҳамон қарордоди
    ``scope_registry``/``event_catalog``/``providers``: матни тоҷикӣ/русӣ дар
    frontend мемонад ва backend ба зерсистемаи i18n вобаста намешавад.

    ``provider_hint`` номи ТЕХНИКИИ роҳи таҳвил аст (``django.core.mail``,
    ``ConsoleSmsAdapter``) — он ба UI-и маъмур ҷавоб медиҳад, ки «чаро ин
    канал намоишӣ аст». Он ҳеҷ гоҳ сирр ё эътимоднома надорад.
    """

    code: str
    name_key: str
    #: Оё канал дар ИН насб воқеан кор мекунад.
    is_available: bool
    #: Оё канал танҳо ба log/хотира менависад (паёми воқеӣ намеравад).
    is_demo: bool
    provider_hint: str


#: Тартиби СОБИТи каналҳо — UI ҳамин тартибро нишон медиҳад ва тестҳо ба он
#: такя мекунанд. Тартиб маънодор аст: аз арзонтарин ва боэътимодтарин
#: (``in_app``) ба гаронтарин ва камэътимодтарин (``sms``).
CHANNEL_CODES: Final[tuple[str, ...]] = (ChannelCode.IN_APP, ChannelCode.EMAIL, ChannelCode.SMS)

#: Backend-ҳои почта, ки ҳеҷ мактуби ВОҚЕӢ намефиристанд.
_DEMO_EMAIL_BACKENDS: Final[frozenset[str]] = frozenset(
    {
        "django.core.mail.backends.console.EmailBackend",
        "django.core.mail.backends.locmem.EmailBackend",
        "django.core.mail.backends.dummy.EmailBackend",
        "django.core.mail.backends.filebased.EmailBackend",
    }
)

#: Адаптери SMS, ки ҳеҷ паёми ВОҚЕӢ намефиристад.
_DEMO_SMS_ADAPTER: Final = "apps.notifications.sms.ConsoleSmsAdapter"


def _email_definition() -> ChannelDefinition:
    """Ҳолати канали почта аз ``EMAIL_BACKEND``-и ҶОРӢ.

    ДУ ҳолати ҷудо, ки онҳоро омехта кардан мумкин НЕСТ:

    * ``is_demo`` — «мактуб ба ҷои SMTP ба консол/хотира меравад»;
    * ``is_available`` — «дар ин муҳит корбар мактубро воқеан дида
      метавонад».

    Дар ``DEBUG`` ҳарду ``True`` мешаванд ва ин ЗИДДИЯТ НЕСТ: dev-и мо Mailpit
    дорад (``EMAIL_PORT=1025``) ва разработчик мактубро дар браузер мебинад,
    гарчанде backend-и пешфарз консол аст. Дар истеҳсол ``DEBUG`` ``False``
    аст ва backend-и консол канали почтаро ошкоро ХОМӮШ эълон мекунад — маҳз
    он чизе, ки UI бояд гӯяд.
    """
    backend = str(getattr(settings, "EMAIL_BACKEND", "") or "")
    is_demo = backend in _DEMO_EMAIL_BACKENDS
    is_available = (not is_demo) or bool(getattr(settings, "DEBUG", False))
    return ChannelDefinition(
        code=ChannelCode.EMAIL,
        name_key="notifications.channel.email.name",
        is_available=is_available,
        is_demo=is_demo,
        provider_hint=backend or "django.core.mail",
    )


def _sms_definition() -> ChannelDefinition:
    """Ҳолати канали SMS аз ``SMS_ADAPTER``-и ҶОРӢ.

    Ин ҷо ``DEBUG`` ҳеҷ чизро иваз НАМЕКУНАД — ва ин фарқи қасдан аз почта
    аст. Mailpit мактуби воқеиро НИГОҲ МЕДОРАД ва разработчик онро мехонад;
    ``ConsoleSmsAdapter`` бошад ҳеҷ ҷо ҳеҷ чиз нигоҳ намедорад — вай як сатри
    log менависад ва ``True`` бармегардонад. Эълон кардани он ҳамчун
    «дастрас» ҳатто дар dev маънои сохтани UI-и ба ҳеҷ ваҷҳ носанҷидашаванда
    мебуд.
    """
    adapter = str(getattr(settings, "SMS_ADAPTER", "") or "")
    is_demo = (not adapter) or adapter == _DEMO_SMS_ADAPTER
    return ChannelDefinition(
        code=ChannelCode.SMS,
        name_key="notifications.channel.sms.name",
        is_available=not is_demo,
        is_demo=is_demo,
        provider_hint=adapter or _DEMO_SMS_ADAPTER,
    )


def _in_app_definition() -> ChannelDefinition:
    """Канали дохилӣ ҲАМЕША дастрас аст ва ҳеҷ гоҳ намоишӣ нест.

    Вай ба ҳеҷ provider-и берунӣ вобаста нест: сатри ``Notification`` дар
    ҳамон базае навишта мешавад, ки дархостро хизмат мекунад. Афтидани қабати
    каналҳо (Redis) танҳо пахши ЗИНДАРО гум мекунад — худи огоҳинома дар
    ҷадвал мемонад ва корбар онро ҳангоми навсозии саҳифа мебинад.
    """
    return ChannelDefinition(
        code=ChannelCode.IN_APP,
        name_key="notifications.channel.in_app.name",
        is_available=True,
        is_demo=False,
        provider_hint="database+websocket",
    )


def channel_registry() -> dict[str, ChannelDefinition]:
    """Снапшоти ҲОЗИРАИ реестр — ҳар даъват аз нав ҳисоб мешавад."""
    return {
        ChannelCode.IN_APP: _in_app_definition(),
        ChannelCode.EMAIL: _email_definition(),
        ChannelCode.SMS: _sms_definition(),
    }


class _LiveChannelRegistry(Mapping[str, ChannelDefinition]):
    """``Mapping``-и зинда рӯи ``channel_registry()``.

    Ном ``CHANNEL_REGISTRY`` қарордоди оммавист ва ҳамчун луғат истифода
    мешавад (``CHANNEL_REGISTRY["sms"].is_demo``). Луғати ВАҚТИ IMPORT ин
    қарордодро нигоҳ медошт, вале ҳолати сохтаро мефишурд — ниг. docstring-и
    модул. Ин синф ҳарду талабро якҷоя иҷро мекунад.
    """

    __slots__ = ()

    def __getitem__(self, key: str) -> ChannelDefinition:
        return channel_registry()[key]

    def __iter__(self) -> Iterator[str]:
        return iter(channel_registry())

    def __len__(self) -> int:
        return len(CHANNEL_CODES)

    def __repr__(self) -> str:  # pragma: no cover — танҳо барои ислоҳи хато
        return f"CHANNEL_REGISTRY({dict(channel_registry())!r})"


CHANNEL_REGISTRY: Final[Mapping[str, ChannelDefinition]] = _LiveChannelRegistry()


def is_known_channel(code: str) -> bool:
    """Оё чунин канал умуман вуҷуд дорад (новобаста аз дастрасӣ)."""
    return str(code) in CHANNEL_CODES


def get_channel(code: str) -> ChannelDefinition | None:
    """Тавсифи канал ё ``None`` — ҳамон қарордоди ``providers.get_provider``."""
    return channel_registry().get(str(code))


def available_channels() -> tuple[str, ...]:
    """Кодҳои каналҳое, ки дар ИН насб воқеан кор мекунанд.

    Тартиб ҳамон ``CHANNEL_CODES`` аст — на алифбоӣ ва на аз рӯи луғат: UI ва
    тестҳо ба тартиби собит такя мекунанд.
    """
    resolved = channel_registry()
    return tuple(code for code in CHANNEL_CODES if resolved[code].is_available)


def channel_catalog_payload() -> list[dict]:
    """Каталог ҳамчун рӯйхати dict — ҳамон шакли ``provider_catalog_payload``.

    UI маҳз аз ҳамин ҷавоб мефаҳмад, ки кадом канал хомӯш аст ва ЧАРО, ва ба
    ҷои ваъдаи дурӯғ ҳақиқатро менависад.
    """
    resolved = channel_registry()
    return [
        {
            "code": definition.code,
            "name_key": definition.name_key,
            "is_available": definition.is_available,
            "is_demo": definition.is_demo,
            "provider_hint": definition.provider_hint,
        }
        for definition in (resolved[code] for code in CHANNEL_CODES)
    ]
