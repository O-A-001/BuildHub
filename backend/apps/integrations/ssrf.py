"""Дарвозаи SSRF барои суроғаи webhook-и МИЗОҶ (Phase 12, §W1-B).

*** ЧАРО ИН ФАЙЛ УМУМАН ВУҶУД ДОРАД ***

Webhook ягона ҷойест, ки дар он **корбар суроғаи дархости серверро таъин
мекунад**. Ҳамаи дигар дархостҳои берунии мо ба хостҳои СОБИТ мераванд (S3,
provider-и пардохт), ва он ҷо ҳеҷ дарвоза лозим нест. Ин ҷо баръакс: сатре,
ки корбар дар форма менависад, ба ``httpx.post`` меравад — ва бе санҷиш вай
метавонад ба:

* ``http://169.254.169.254/latest/meta-data/`` — сервиси метадатаи cloud, ки
  эътимодномаи IAM-и худи серверро бармегардонад. Ин классикӣтарин роҳи
  «аз webhook то дастрасии пурраи инфрасохтор» аст;
* ``http://127.0.0.1:6379/`` — Redis-и мо, ки бе парол дар шабакаи дохилӣ
  меистад;
* ``http://10.0.0.x/`` — ҳар сервиси дохилии кластер.

Ҷавоби дархост ба мизоҷ дар ``response_snippet`` бармегардад — яъне ин на
танҳо «дархости кӯр» (blind SSRF), балки канали ХОНИШ мебуд.

*** СЕ ҚАБАТИ ҲИМОЯ ***

1. **Сатҳи URL** — схема, порт, ``userinfo``, дарозӣ. Аз ҳама арзон ва аз ҳама
   бештар ҳамла мебандад (``file://``, ``gopher://``, ``https://user:pass@…``).
2. **Сатҳи IP** — DNS ҲАЛ карда мешавад ва ҲАР суроғаи баргашта аз рӯи
   ``ipaddress`` санҷида мешавад. Маҳз «ҳар», на «якум»: домене, ки ду A-сабт
   дорад (як оммавӣ + як хусусӣ), бо санҷиши танҳо якум мегузашт ва баъд
   resolver-и худи ``httpx`` метавонист дуюмиро интихоб кунад.
3. **Сатҳи дархост** — ``follow_redirects=False``. Redirect роҳи КЛАССИКИИ
   гузаштан аз ҳар ду қабати боло аст: URL-и комилан қонунӣ ба ``302
   Location: http://169.254.169.254/`` ҷавоб медиҳад ва мизоҷи HTTP худаш ба
   он ҷо меравад — бе ҳеҷ санҷиши мо. Ниг. ``http_client.post_webhook``.

*** МАҲДУДИЯТИ ОШКОР: TOCTOU / DNS REBINDING ***

Байни лаҳзаи ҳал шудани DNS дар ин ҷо ва лаҳзаи пайвастшавии ``httpx`` як
тирезаи хурд ҳаст. Ҳамлакунанда метавонад доменеро идора кунад, ки TTL-и он
0 аст ва навбат ба навбат IP-и оммавӣ ва IP-и хусусиро медиҳад (DNS
rebinding). Ҳалли КОМИЛ пинкунӣ ба худи IP аст (пайвастшавӣ ба IP + сарлавҳаи
``Host`` + SNI-и дастӣ), вале он дар ``httpx`` без transport-и худсохт бо TLS
SNI бархӯрд мекунад.

*** ЧӢ ТАВР ИН ҚАРЗ ПӮШИДА ШУД — ПИНКУНИИ СУРОҒА ***

То ин мавҷ ``ValidatedTarget.addresses`` ҳисоб мешуд ва ПАРТОФТА мешуд:
``httpx`` номи хостро аз НАВ ҳал мекард ва ҳамон тиреза кушода мемонд. Ҳоло
``pin_target`` ҳадафи тасдиқшударо ба се ҷузъ мешиканад ва
``http_client.post_webhook`` маҳз онҳоро ба transport медиҳад:

* **URL бо IP** — пайвастшавӣ ба суроғаи ТАСДИҚШУДА меравад, на ба ном.
  Ҳалли дуюми DNS умуман намешавад, яъне тиреза ба СИФР мерасад;
* **сарлавҳаи ``Host``** — номи аслӣ нигоҳ дошта мешавад, вагарна ҳар
  сервери virtual hosting дархостро ба сайти нодуруст мебурд;
* **``sni_hostname``** — ``httpcore`` онро ба ``server_hostname``-и
  ``ssl_context`` медиҳад, яъне ҳам SNI ва ҳам ТАСДИҚИ сертификат бо номи
  АСЛӢ мераванд. Бе ин пинкунӣ ҳар webhook-и ҳақиқиро мешикаст: сертификати
  ``hook.example.com`` ба ``93.184.216.34`` мувофиқ намеояд.

Redirect ҳанӯз ``follow_redirects=False`` аст ва ин ҳатмӣ мемонад: пинкунӣ
танҳо ҳалли ЯКУМИ DNS-ро мебандад, вале ``302 Location: http://169.254.…``
дархости комилан НАВ месозад, ки аз ҳеҷ пини мо намегузарад.

*** ЧАРО ДАР РЕҶАИ МАҲАЛЛӢ ПИНКУНӢ НЕСТ ***

Бо ``WEBHOOK_ALLOW_LOCAL`` дарвоза УМУМАН хомӯш аст — суроғаҳо ҳатто санҷида
намешаванд, яъне пинкунӣ чизе ҳимоя намекунад. Ва зарар мерасонд:
``localhost`` ҳам ба ``::1`` ва ҳам ба ``127.0.0.1`` ҳал мешавад, ва пини
кӯр-кӯрона ба якуми онҳо стеки маҳаллии разработчикро мешикаст.

*** DEBUG ***

Дар муҳити маҳаллӣ мизоҷ бояд ба ``http://localhost:8000/hook`` фиристода
тавонад, вагарна интегратсияро умуман санҷида намешавад. Вале ин иҷозат ба
``settings.DEBUG` танҳо ВОБАСТА нест: парчами ОШКОРИ ``WEBHOOK_ALLOW_LOCAL``
(пешфарз — ``DEBUG``) лозим аст. Сабаб: ``DEBUG`` рӯзе метавонад дар
staging-и ба интернет кушода ``True`` шавад, ва он гоҳ дарвоза хомӯшона
меафтод. Дар ``config/settings/production.py`` парчам МУСТАҲКАМ ``False`` аст
ва аз муҳит гирифта НАМЕШАВАД.
"""

from __future__ import annotations

import ipaddress
import socket
from dataclasses import dataclass
from typing import Final
from urllib.parse import urlsplit, urlunsplit

from django.conf import settings

from apps.common import exceptions as err

__all__ = [
    "MAX_URL_LENGTH",
    "ForbidReason",
    "PinnedTarget",
    "ValidatedTarget",
    "local_targets_allowed",
    "pin_target",
    "validate_webhook_url",
]

#: Дарозии максималии URL. 2048 — ҳадди амалии ҳамаи браузерҳо ва проксиҳо.
#: Маҳдудият на танҳо косметикӣ аст: сатри дароз ба log, ба audit ва ба
#: ``details``-и хато меафтад ва бе ҳад як сатри 1 МБ метавонист ҷадвали
#: журналро варам кунад.
MAX_URL_LENGTH: Final = 2048

#: Схемаҳое, ки умуман баррасӣ мешаванд. Ҳар чизи дигар (``file``, ``gopher``,
#: ``ftp``, ``data``) дар қадами АВВАЛ рад мешавад — то ``urlsplit`` ва
#: resolver умуман ба он даст нарасонанд.
_HTTPS: Final = "https"
_HTTP: Final = "http"

#: Порти ягонаи иҷозатдодашуда берун аз реҷаи маҳаллӣ.
#:
#: 【ЧАРО ТАНҲО 443】Порти дилхоҳ ба webhook имкон медод, ки ба сканери портҳои
#: шабакаи дохилӣ табдил ёбад: ҳар «муваффақ/нокомӣ»-и таҳвил дар журнал як
#: бит маълумот дар бораи он мешуд, ки чӣ дар порти X зинда аст. Ҳадафи
#: воқеии мизоҷ ҳамеша ба 443 меафтад.
ALLOWED_PORT: Final = 443


class ForbidReason:
    """Луғати МАҲДУДИ сабабҳо — маҳз онҳо ба ``details.reason`` мераванд."""

    URL_EMPTY = "url_empty"
    URL_TOO_LONG = "url_too_long"
    URL_MALFORMED = "url_malformed"
    SCHEME = "scheme"
    USERINFO = "userinfo"
    HOST_MISSING = "host_missing"
    PORT = "port"
    DNS_FAILED = "dns_failed"
    LOOPBACK = "loopback"
    LINK_LOCAL = "link_local"
    PRIVATE_IP = "private_ip"
    UNSPECIFIED = "unspecified"
    MULTICAST = "multicast"
    RESERVED = "reserved"
    #: ``100.64.0.0/10`` (RFC 6598) — ниг. ``_SHARED_ADDRESS_SPACE``.
    SHARED_ADDRESS_SPACE = "shared_address_space"
    #: Ҳар суроғаи ғайри-глобалӣ, ки ба категорияи мушаххаси боло нафтод.
    NOT_GLOBAL = "not_global"
    #: Дархост redirect гирифт — ниг. ``http_client.post_webhook``.
    REDIRECT = "redirect"


@dataclass(frozen=True)
class ValidatedTarget:
    """Ҳадафи ТАСДИҚШУДА.

    ``addresses`` суроғаҳои ҲАМАИ ҳалшуда аст (на танҳо якум) — вай барои
    қабати ояндаи пинкунӣ нигоҳ дошта мешавад ва ба мизоҷ ҲЕҶ ГОҲ бармегардад:
    ошкор кардани IP-и ҳалшуда ба ҳамлакунанда харитаи DNS-и дохилиро медод.
    """

    url: str
    scheme: str
    host: str
    port: int
    addresses: tuple[str, ...]


@dataclass(frozen=True)
class PinnedTarget:
    """Ҳадафи тасдиқшуда, ки ба СУРОҒА пин шудааст — ниг. docstring-и модул.

    Се майдон маҳз он чизеанд, ки ба ``httpx`` дода мешаванд ва ҳар кадом
    бе дигараш нодуруст кор мекунад:

    * ``url`` — хости он IP аст, яъне ``httpx`` DNS-ро аз нав ҲАЛ НАМЕКУНАД;
    * ``host_header`` — ``Host``-и аслӣ барои virtual hosting;
    * ``sni_hostname`` — номи аслӣ барои SNI ва тасдиқи сертификат (барои
      ``http`` холӣ мемонад: он ҷо TLS нест).
    """

    url: str
    host_header: str
    sni_hostname: str


def local_targets_allowed() -> bool:
    """Оё ҳадафҳои маҳаллӣ/хусусӣ иҷозат доранд — ниг. docstring-и модул."""
    default = bool(getattr(settings, "DEBUG", False))
    return bool(getattr(settings, "WEBHOOK_ALLOW_LOCAL", default))


def _forbid(reason: str) -> err.WebhookUrlForbidden:
    """Ҳамеша ҳамон сохти ``details`` — фронт ба он такя мекунад."""
    return err.WebhookUrlForbidden(details={"field": "url", "reason": reason})


#: ``100.64.0.0/10`` — «Shared Address Space» (RFC 6598), фазои CGNAT.
#:
#: 【ЧАРО САТРИ ҶУДО ЛОЗИМ АСТ】``ipaddress`` инро на ``is_private`` мешуморад
#: ва на ``is_reserved`` — ҳарду ``False`` бармегардонанд (санҷида шуд дар
#: Python 3.11). Дар натиҷа дарвоза ``https://100.64.0.1/`` -ро ИҶОЗАТ медод.
#: Ин диапазон назариявӣ нест: маҳз он дар як қатор муҳити абрӣ ва Kubernetes
#: (CNI-и AWS VPC, шабакаи pod-ҳо, CGNAT-и провайдер) шабакаи ДОХИЛӢ аст,
#: яъне ҳамон синфи ҳадаф, ки ``10.x`` ва ``192.168.x``.
_SHARED_ADDRESS_SPACE: Final = ipaddress.ip_network("100.64.0.0/10")


def _check_address(raw: str) -> None:
    """Як суроғаи ҳалшударо месанҷад; аввалин вайронӣ — истисно.

    *** ЧАРО ТАРТИБИ САНҶИШ МУҲИМ АСТ ***

    Дар ``ipaddress`` категорияҳо ФАРОГИРАНД: ``127.0.0.1`` ҳам ``is_loopback``
    аст, ҳам ``is_private``; ``169.254.169.254`` ҳам ``is_link_local`` аст, ҳам
    ``is_private``. Агар ``is_private`` аввал санҷида мешуд, ҳар сабаб ба
    ``private_ip`` табдил меёфт ва журнали таҳқиқот маънои худро гум мекард —
    маҳз фарқи «metadata-и cloud» аз «шабакаи дафтар» он чизест, ки ҳангоми
    ҳодиса аҳамият дорад.

    ``::ffff:127.0.0.1`` ҳолати ҷудост: ин IPv6-и ба IPv4 хариташуда аст ва
    ``is_loopback``-и он ``False`` мебошад (худи суроға дар фазои
    ``::ffff:0:0/96`` аст). Бинобар ин ``ipv4_mapped`` ошкоро кушода мешавад —
    вагарна ин як сатр тамоми дарвозаро мегузаронд.
    """
    try:
        address = ipaddress.ip_address(raw)
    except ValueError as exc:  # pragma: no cover — getaddrinfo ҳамеша IP медиҳад
        raise _forbid(ForbidReason.DNS_FAILED) from exc

    mapped = getattr(address, "ipv4_mapped", None)
    if mapped is not None:
        _check_address(str(mapped))
        return
    sixtofour = getattr(address, "sixtofour", None)
    if sixtofour is not None:
        # ``2002::/16`` (6to4) низ IPv4-и дарунӣ дорад ва ҳамон доми
        # ``ipv4_mapped``-ро такрор мекунад.
        _check_address(str(sixtofour))

    if address.is_unspecified:
        # ``0.0.0.0`` / ``::`` — дар бисёр stack-и OS ин «худи ин мошин» аст.
        raise _forbid(ForbidReason.UNSPECIFIED)
    if address.is_loopback:
        raise _forbid(ForbidReason.LOOPBACK)
    if address.is_link_local:
        # Аз ҷумла ``169.254.169.254`` — metadata-и AWS/GCP/Azure.
        raise _forbid(ForbidReason.LINK_LOCAL)
    if address.is_multicast:
        raise _forbid(ForbidReason.MULTICAST)
    if address.is_private:
        raise _forbid(ForbidReason.PRIVATE_IP)
    if address.is_reserved:
        raise _forbid(ForbidReason.RESERVED)
    if address.version == 4 and address in _SHARED_ADDRESS_SPACE:
        raise _forbid(ForbidReason.SHARED_ADDRESS_SPACE)
    if not address.is_global:
        # Тӯрбанди ОХИРИН. Ҳар категорияи боло як диапазони НОМДОР аст, вале
        # рӯйхати IANA бо ҳамон номҳо маҳдуд намешавад ва ``ipaddress`` бо ҳар
        # версияи Python сабтҳои нав мегирад. Бе ин сатр ҳар диапазони наве,
        # ки ба ``is_private``/``is_reserved`` дохил намешавад, хомӯшона
        # мегузашт — маҳз ҳамон тавре ки ``100.64.0.0/10`` мегузашт.
        raise _forbid(ForbidReason.NOT_GLOBAL)


def _resolve(host: str, port: int) -> tuple[str, ...]:
    """DNS-ро ҳал мекунад ва ҲАМАИ суроғаҳоро бармегардонад."""
    try:
        infos = socket.getaddrinfo(host, port, proto=socket.IPPROTO_TCP)
    except (socket.gaierror, UnicodeError, OSError) as exc:
        # ``UnicodeError`` — хости IDNA-и нодуруст; ``OSError`` — хатои
        # resolver. Ҳарду барои мизоҷ як маъно доранд: «ин хост ҳал нашуд».
        raise _forbid(ForbidReason.DNS_FAILED) from exc
    addresses = tuple(dict.fromkeys(str(info[4][0]) for info in infos))
    if not addresses:  # pragma: no cover — getaddrinfo холӣ барнамегардад
        raise _forbid(ForbidReason.DNS_FAILED)
    return addresses


def validate_webhook_url(url: str) -> ValidatedTarget:
    """URL-и webhook-ро тасдиқ мекунад ё ``webhook_url_forbidden`` (422) мепартояд.

    Ҳамеша ``ValidatedTarget`` бармегардонад — ҳеҷ роҳи «тасдиқи хомӯшона»
    вуҷуд надорад ва натиҷа ба даъваткунанда суроғаҳои ҳалшударо низ медиҳад.

    ДИҚҚАТ: ин функсия дар ДУ ҷо даъват мешавад — ҳангоми сабти endpoint ва
    ФАВРАН пеш аз ҳар таҳвил. Даъвати дуюм ихтиёрӣ НЕСТ: ниг. бахши TOCTOU дар
    docstring-и модул.
    """
    raw = (url or "").strip()
    if not raw:
        raise _forbid(ForbidReason.URL_EMPTY)
    if len(raw) > MAX_URL_LENGTH:
        raise _forbid(ForbidReason.URL_TOO_LONG)

    try:
        parts = urlsplit(raw)
    except ValueError as exc:
        raise _forbid(ForbidReason.URL_MALFORMED) from exc

    allow_local = local_targets_allowed()

    scheme = (parts.scheme or "").lower()
    if scheme == _HTTP and not allow_local:
        raise _forbid(ForbidReason.SCHEME)
    if scheme not in (_HTTPS, _HTTP):
        raise _forbid(ForbidReason.SCHEME)

    # ``userinfo`` ҳатто пеш аз хондани хост рад мешавад. Он ду хатари ҷудо
    # дорад: (1) парол дар URL ба база, log ва audit меафтад; (2) сохти
    # ``https://трастӣ.com@зараровар.tld/`` барои чашми одам «трастӣ.com»
    # менамояд, дар ҳоле ки хости ВОҚЕӢ дигар аст — яъне тасдиқи дастии
    # маъмур бемаъно мешавад.
    if parts.username or parts.password or "@" in (parts.netloc or ""):
        raise _forbid(ForbidReason.USERINFO)

    try:
        host = parts.hostname
        port = parts.port
    except ValueError as exc:
        # Порти ғайрирақамӣ ё берун аз ҳудуд — ``urlsplit`` онро танҳо ҳангоми
        # хондан мепартояд, на ҳангоми парс.
        raise _forbid(ForbidReason.PORT) from exc

    if not host:
        raise _forbid(ForbidReason.HOST_MISSING)

    if port is None:
        port = ALLOWED_PORT if scheme == _HTTPS else 80
    if not allow_local and port != ALLOWED_PORT:
        raise _forbid(ForbidReason.PORT)

    addresses = _resolve(host, port)
    if not allow_local:
        for address in addresses:
            _check_address(address)

    return ValidatedTarget(
        url=raw,
        scheme=scheme,
        host=host,
        port=port,
        addresses=addresses,
    )


#: Портҳои ПЕШФАРЗИ схема — ``Host`` онҳоро набояд дар бар гирад (RFC 9110
#: §7.2). ``hook.example.com:443`` техникӣ дуруст аст, вале як қатор серверҳои
#: virtual hosting онро бо ``hook.example.com`` баробар намешуморанд ва 404
#: медиҳанд — яъне пинкунӣ ба нокомии таҳвил табдил меёфт.
_DEFAULT_PORTS: Final = {_HTTPS: 443, _HTTP: 80}


def _authority(host: str, port: int, *, scheme: str, omit_default_port: bool) -> str:
    """``host[:port]`` бо қавси ҳатмии IPv6.

    Бе қавс ``httpx.URL("https://::1:443/x")`` парс намешавад — ду нуқтаи
    суроға аз ду нуқтаи порт фарқ карда намешавад.
    """
    literal = host
    try:
        if ipaddress.ip_address(host).version == 6:
            literal = f"[{host}]"
    except ValueError:
        pass  # ном аст, на IP — қавс лозим нест
    if omit_default_port and port == _DEFAULT_PORTS.get(scheme):
        return literal
    return f"{literal}:{port}"


def pin_target(target: ValidatedTarget) -> PinnedTarget | None:
    """Ҳадафи тасдиқшударо ба суроғаи ҲАЛШУДА пин мекунад.

    ``None`` бармегардад, вақте ки реҷаи маҳаллӣ фаъол аст: он ҷо дарвоза
    умуман хомӯш аст ва пинкунӣ танҳо зарар меовард (ниг. docstring-и модул).

    Суроғаи ЯКУМ гирифта мешавад ва ин бехатар аст: ``validate_webhook_url``
    ҲАМАИ суроғаҳоро месанҷад, яъне ҳар кадоми онҳо гузашта метавонад. Роҳ,
    query ва fragment бетағйир мемонанд — пинкунӣ ҳадафро иваз намекунад,
    балки танҳо тарзи расиданро муайян мекунад.
    """
    if local_targets_allowed():
        return None
    if not target.addresses:  # pragma: no cover — ``_resolve`` холӣ намедиҳад
        return None

    parts = urlsplit(target.url)
    pinned_netloc = _authority(
        target.addresses[0], target.port, scheme=target.scheme, omit_default_port=False
    )
    return PinnedTarget(
        url=urlunsplit(parts._replace(netloc=pinned_netloc)),
        host_header=_authority(
            target.host, target.port, scheme=target.scheme, omit_default_port=True
        ),
        # Барои ``http`` SNI маъно надорад — TLS умуман нест.
        sni_hostname=target.host if target.scheme == _HTTPS else "",
    )
