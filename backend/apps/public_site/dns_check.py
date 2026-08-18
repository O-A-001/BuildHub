"""Санҷиши ВОҚЕИИ DNS ва TLS барои домени фармоишӣ (Phase 17.4).

【ЧАРО ин модул вуҷуд дорад】Тарҳи аслӣ як «тасдиқи дастӣ» дошт: корбар
токенро дар бадани дархост мефиристод ва сервер онро бо токени сабтшуда
муқоиса мекард. Ин ду камбудӣ дошт. Якум — техникӣ: токен дар ҳеҷ serializer
намебаромад, пас корбар онро аз ҷое гирифта наметавонист ва тугмаи «Тасдиқ»
ҳамеша 400 медод. Дуюм — маъноӣ: ҳатто агар токен нишон дода мешуд, корбар
онро ба худаш бармегардонд ва ин ҲЕҶ ЧИЗРО исбот намекард — на моликияти
домен, на дастрасӣ ба DNS.

Тасдиқи домен танҳо як маънои дуруст дорад: соҳиби домен бояд чизеро дар
ЗОНАИ DNS-и худ гузорад, ки танҳо ӯ навишта метавонад, ва СЕРВЕР онро аз
берун бихонад. Маҳз ҳаминро ин модул мекунад.

【Сарҳадҳои амниятӣ】Санҷиш ба номи ДОДАИ КОРБАР меравад — ин сатҳи ҳамлаи
SSRF аст. Бинобар ин:

* ҳар пурсиш timeout-и қатъӣ дорад ва бучети умумӣ (``lifetime``) дар сатҳи
  resolver маҳдуд аст — як nameserver-и қасдан суст воркерро банд карда
  наметавонад;
* занҷири CNAME-ро худамон ТАЪҚИБ намекунем — resolver онро дар доираи
  ҳамон бучет ҳал мекунад ва мо танҳо ҷавоби TXT-ро мехонем;
* пеш аз ягон пайвасти TCP (санҷиши TLS) IP ҳатман тафтиш мешавад: ҳар
  суроғаи хусусӣ/loopback/link-local рад мешавад, вагарна ширкат метавонист
  домени худро ба ``127.0.0.1`` равона кунад ва воркерро ба хидматҳои
  дохилии платформа пайваст кунад;
* дар санҷиши TLS ҳеҷ байт ФИРИСТОДА намешавад — танҳо handshake ва хондани
  сертификат, бинобар ин ҳатто ҳангоми гузаштан аз ҳимоя ин «дархост» нест.

【Абстраксия】``DnsResolverPort``/``TlsProbePort`` seam-и танбал ҳастанд: тест
resolver-и қалбакӣ мегузорад ва ҳеҷ шабака ламс намешавад. Ҳамин seam ҷои
табиии provider-и оянда (Cloudflare API, Route53, ACME) аст — вале имрӯз
ҲЕҶ provider-и чунин НЕСТ ва ин модул ваъдаи онро намедиҳад.
"""

from __future__ import annotations

import ipaddress
import logging
import socket
import ssl
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, Protocol

from django.conf import settings as django_settings

if TYPE_CHECKING:  # pragma: no cover - танҳо барои mypy
    from .models import CompanyDomain

log = logging.getLogger("buildhub.public_site")

# --- Танзимоти сахт --------------------------------------------------------------
#: Timeout-и ЯК пурсиши DNS (сония). Кӯтоҳ қасдан: тасдиқ метавонад аз дархости
#: web иҷро шавад ва ҳеҷ nameserver-и бегона ҳақ надорад воркерро нигоҳ дорад.
DNS_QUERY_TIMEOUT = 2.0

#: Бучети УМУМИИ як санҷиши DNS (сония) — маҳдудияти ``lifetime``-и resolver.
#: Ин рақам таъқиби беохири CNAME/referral-ро низ мебандад: ҳатто агар зона
#: занҷири бепоён диҳад, resolver пас аз ин вақт даст мекашад.
DNS_TOTAL_BUDGET = 4.0

#: Timeout-и handshake-и TLS (сония).
TLS_TIMEOUT = 2.0

#: Шумораи такрори ХУДКОРИ санҷиш. Пас аз ин ҳад task-и даврӣ сатрро сарфи
#: назар мекунад — домене, ки корбар DNS-ро танзим накардааст, набояд абадӣ
#: пурсиш тавлид кунад. Тугмаи ДАСТИИ «Тасдиқ» ҳамеша кор мекунад ва
#: ҳисобакро сифр мекунад.
AUTO_RECHECK_MAX_ATTEMPTS = 20

#: Ҳадди сатрҳо дар ЯК иҷрои task-и даврӣ — кори як run маҳдуд мемонад.
AUTO_RECHECK_BATCH = 50

# --- Шакли сабти TXT --------------------------------------------------------------
#: Префикси номи сабти TXT. Зери-домени алоҳида (на худи apex) қасдан аст: он
#: бо ҳеҷ сабти SPF/DMARC-и мавҷуда бархӯрд намекунад ва хондани он ба сабтҳои
#: почтаи ширкат ҳеҷ иртибот надорад.
TXT_RECORD_PREFIX = "_buildhub-verify"

#: Префикси қимат — то зонае, ки даҳҳо сабти TXT дорад, санҷиш «аз они мо»-ро
#: аз бегона фарқ кунад.
TXT_VALUE_PREFIX = "buildhub-site-verification="


# --- Натиҷаҳо ---------------------------------------------------------------------
class FailureReason:
    """Сабабҳои нокомии санҷиш — қиматҳои устувори API (на матни тарҷумашаванда).

    Frontend аз рӯи маҳз ҳамин калидҳо матни тавзеҳиро интихоб мекунад,
    бинобар ин иловаи қимати нав тағйири қарордод аст.
    """

    NONE = ""
    TXT_MISSING = "txt_missing"
    TXT_MISMATCH = "txt_mismatch"
    DOMAIN_NOT_FOUND = "domain_not_found"
    DNS_TIMEOUT = "dns_timeout"
    DNS_ERROR = "dns_error"
    RESOLVER_UNAVAILABLE = "resolver_unavailable"
    NOT_APPLICABLE = "not_applicable"

    CHOICES = (
        (NONE, "—"),
        (TXT_MISSING, "TXT record missing"),
        (TXT_MISMATCH, "TXT record mismatch"),
        (DOMAIN_NOT_FOUND, "Domain not found"),
        (DNS_TIMEOUT, "DNS timeout"),
        (DNS_ERROR, "DNS error"),
        (RESOLVER_UNAVAILABLE, "Resolver unavailable"),
        (NOT_APPLICABLE, "DNS not applicable"),
    )


class TlsStatus:
    """Ҳолати ВОҚЕИИ TLS-и домен — натиҷаи handshake, на ният.

    ``UNKNOWN`` маънои «ҳанӯз насанҷидем»-ро дорад ва ин ҳолати пешфарз аст.
    Платформа сертификат СОХТА НАМЕТАВОНАД (ҳеҷ ACME/certbot вуҷуд надорад),
    бинобар ин ``OK`` танҳо вақте гузошта мешавад, ки касе аз берун TLS-ро
    воқеан танзим карда бошад ва мо онро бо handshake-и ПУРРА (санҷиши
    занҷир + номи host) тасдиқ карда бошем.
    """

    UNKNOWN = "unknown"
    OK = "ok"
    INVALID = "invalid"
    UNREACHABLE = "unreachable"

    CHOICES = (
        (UNKNOWN, "Unknown"),
        (OK, "Valid certificate"),
        (INVALID, "Invalid certificate"),
        (UNREACHABLE, "Unreachable"),
    )


@dataclass(frozen=True)
class CheckOutcome:
    """Натиҷаи як санҷиши пурра: DNS + (ихтиёран) TLS."""

    ok: bool
    reason: str = FailureReason.NONE
    tls_status: str = TlsStatus.UNKNOWN
    #: Қиматҳои TXT-и ёфтшуда — танҳо барои log/debug, ба API намераванд.
    observed: tuple[str, ...] = ()


# --- Seam-и resolver ---------------------------------------------------------------
class DnsResolverPort(Protocol):
    """Ҳадди ақали қобилият, ки санҷиш талаб мекунад.

    Танҳо ду амал: хондани TXT ва гирифтани суроғаҳо. Ҳар чизи бештар (зона,
    сабти NS, интиқол) ба ин ҷо роҳ надорад — сатҳи ҳамла хурд мемонад.
    """

    def txt(self, name: str) -> list[str]:
        """Қиматҳои TXT-и ``name``; ``DnsLookupError`` ҳангоми нокомӣ."""
        ...

    def addresses(self, name: str) -> list[str]:
        """Суроғаҳои A/AAAA-и ``name``; рӯйхати холӣ агар набошанд."""
        ...


class DnsLookupError(Exception):
    """Нокомии lookup бо сабаби мошинхонии ``FailureReason``."""

    def __init__(self, reason: str) -> None:
        self.reason = reason
        super().__init__(reason)


class DnspythonResolver:
    """Татбиқи воқеӣ дар асоси ``dnspython``.

    ``dnspython`` ЯГОНА роҳи хондани сабти TXT аз Python аст: stdlib
    (``socket``) танҳо A/AAAA медиҳад ва ба сабти TXT ҳеҷ дастрасӣ надорад.
    Import ТАНБАЛ аст, то набудани пакет ``manage.py check``-ро нашиканад ва
    ба ҷои ``ImportError``-и хом хатои маънодор диҳад.
    """

    def _resolver(self) -> Any:
        try:
            import dns.resolver
        except ImportError as exc:  # pragma: no cover - вобаста ба муҳит
            raise DnsLookupError(FailureReason.RESOLVER_UNAVAILABLE) from exc
        resolver = dns.resolver.Resolver()
        # Ҳарду ҳатмист: ``timeout`` як пурсишро мебандад, ``lifetime`` тамоми
        # кӯшишро (аз ҷумла занҷири CNAME ва nameserver-и эҳтиётӣ).
        resolver.timeout = DNS_QUERY_TIMEOUT
        resolver.lifetime = DNS_TOTAL_BUDGET
        return resolver

    def _query(self, name: str, rdtype: str) -> list[Any]:
        try:
            import dns.exception
            import dns.resolver
        except ImportError as exc:  # pragma: no cover
            raise DnsLookupError(FailureReason.RESOLVER_UNAVAILABLE) from exc
        try:
            answer = self._resolver().resolve(name, rdtype, raise_on_no_answer=False)
        except dns.resolver.NXDOMAIN as exc:
            raise DnsLookupError(FailureReason.DOMAIN_NOT_FOUND) from exc
        except dns.resolver.NoAnswer:
            return []
        except dns.exception.Timeout as exc:
            raise DnsLookupError(FailureReason.DNS_TIMEOUT) from exc
        except dns.exception.DNSException as exc:
            raise DnsLookupError(FailureReason.DNS_ERROR) from exc
        if answer.rrset is None:
            return []
        return list(answer.rrset)

    def txt(self, name: str) -> list[str]:
        values = []
        for rdata in self._query(name, "TXT"):
            # TXT метавонад ба порчаҳои ≤255 байт тақсим шавад — DNS онҳоро
            # ҷудо нигоҳ медорад, вале қимати мантиқӣ пайвасти онҳост.
            chunks = getattr(rdata, "strings", ())
            values.append(b"".join(chunks).decode("utf-8", "replace"))
        return values

    def addresses(self, name: str) -> list[str]:
        found: list[str] = []
        for rdtype in ("A", "AAAA"):
            try:
                found.extend(str(rdata) for rdata in self._query(name, rdtype))
            except DnsLookupError:
                # Набудани як оила сабаби нокомӣ нест: домени танҳо-IPv4
                # (ё танҳо-IPv6) комилан дуруст аст.
                continue
        return found


_resolver: DnsResolverPort | None = None


def get_resolver() -> DnsResolverPort:
    """Resolver-и ҷорӣ — пешфарз ``dnspython``."""
    return _resolver if _resolver is not None else DnspythonResolver()


def set_resolver(resolver: DnsResolverPort | None) -> None:
    """Resolver-ро иваз мекунад (тест resolver-и қалбакӣ мегузорад).

    Ин ЯГОНА роҳи ба тест даровардани DNS аст: ҳеҷ тест ба шабакаи воқеӣ
    намебарояд, вагарна натиҷа аз зонаи бегона вобаста мешуд.
    """
    global _resolver
    _resolver = resolver


# --- Дастури DNS ------------------------------------------------------------------
def _target_host() -> str:
    """Ҳадафи CNAME/A барои домени фармоишӣ.

    ``PUBLIC_SITE_DOMAIN_TARGET`` ҳанӯз дар ``config/settings`` НЕСТ (илова
    кардани он кори интегратор аст). То он вақт ``PUBLIC_BASE_DOMAINS[0]``
    гирифта мешавад — ҳамон номе, ки платформа аллакай барои subdomain-ҳо
    истифода мебарад.
    """
    explicit = str(getattr(django_settings, "PUBLIC_SITE_DOMAIN_TARGET", "") or "").strip()
    if explicit:
        return explicit.lower()
    bases = list(getattr(django_settings, "PUBLIC_BASE_DOMAINS", []) or [])
    return str(bases[0]).strip().lower() if bases else ""


def expected_txt_name(domain: str) -> str:
    """Номи пурраи сабти TXT, ки корбар бояд созад."""
    return f"{TXT_RECORD_PREFIX}.{domain}"


def expected_txt_value(token: str) -> str:
    """Қимати пурраи сабти TXT — токен бо префикси платформа."""
    return f"{TXT_VALUE_PREFIX}{token}"


def build_instructions(row: CompanyDomain) -> dict[str, Any] | None:
    """Дастури DNS барои корбар — ЯГОНА манбаи ҳақиқати ин матн.

    Барои навъи ``path`` ``None`` бармегардонад: роҳи дохилии сайт ҳеҷ DNS
    надорад ва додани «дастури DNS» барои он корбарро гумроҳ мекард.

    Токен ин ҷо ОШКОРО бармегардад ва ин дуруст аст: маҳз онро корбар бояд
    дар зонаи худ гузорад. Пинҳон кардани он тасдиқро НОМУМКИН мекард (маҳз
    ҳамон камбудии тарҳи аслӣ). Дастрасӣ бо ``public_site.manage_domain`` ва
    доираи tenant маҳдуд аст.
    """
    if row.domain_type == "path":
        return None
    target = _target_host()
    return {
        "txt_record_type": "TXT",
        "txt_record_name": expected_txt_name(row.domain),
        "txt_record_value": expected_txt_value(row.verification_token),
        # Сабти худи трафик: subdomain ҳамеша CNAME мегирад; домени фармоишӣ
        # низ CNAME, вале дар apex (``example.com`` бе зер-домен) CNAME аз рӯи
        # RFC иҷозат нест — он ҷо A/ALIAS лозим аст ва IP-и онро оператор
        # медиҳад, на ин ҷадвал.
        "target_record_type": "CNAME",
        "target_record_name": row.domain,
        "target_record_value": target,
        "apex_requires_a_record": row.domain.count(".") <= 1,
    }


# --- Санҷиши TLS -------------------------------------------------------------------
def _is_public_ip(value: str) -> bool:
    """Танҳо суроғаи ҷаҳонии routable иҷозат аст.

    Бе ин филтр ширкат метавонист домени худро ба ``127.0.0.1`` ё ба шабакаи
    дохилии кластер равона кунад ва воркерро маҷбур созад бо хидмати дохилӣ
    пайваст шавад — SSRF-и классикӣ.
    """
    try:
        ip = ipaddress.ip_address(value)
    except ValueError:
        return False
    return not (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def probe_tls(host: str, addresses: list[str]) -> str:
    """Handshake-и TLS бо ``host`` — ҳолати ВОҚЕИИ сертификатро бармегардонад.

    ``ssl.create_default_context`` занҷир ВА мутобиқати номро месанҷад,
    бинобар ин ``OK`` маънои «браузер ин сайтро бе огоҳӣ мекушояд»-ро дорад.
    Ҳеҷ байти замима фиристода намешавад: ин пайваст дархост нест, танҳо
    handshake аст.
    """
    usable = [addr for addr in addresses if _is_public_ip(addr)]
    if not usable:
        return TlsStatus.UNREACHABLE
    context = ssl.create_default_context()
    for addr in usable[:2]:  # ду кӯшиш кофист — бучети вақтро маҳдуд нигоҳ медорем
        try:
            with (
                socket.create_connection((addr, 443), timeout=TLS_TIMEOUT) as raw,
                context.wrap_socket(raw, server_hostname=host) as tls,
            ):
                if tls.getpeercert():
                    return TlsStatus.OK
        except ssl.SSLError:
            # ``SSLCertVerificationError`` низ ҳамин ҷо меафтад (зерсинфи он).
            # Пайваст барқарор шуд, вале сертификат қабулшаванда нест — ин
            # ҷавоби ДАҚИҚ аст ва бо суроғаи дигар такрор кардан маъно надорад.
            return TlsStatus.INVALID
        except OSError:
            # Порт баста ё шабака дастнорас — суроғаи навбатиро месанҷем.
            # ``SSLError`` зерсинфи ``OSError`` аст, бинобар ин тартиб муҳим.
            continue
    return TlsStatus.UNREACHABLE


# --- Санҷиши пурра -----------------------------------------------------------------
def run_check(row: CompanyDomain, *, with_tls: bool = True) -> CheckOutcome:
    """Санҷиши пурраи домен: TXT-и тасдиқ, сипас (ихтиёран) TLS.

    TLS ТАНҲО пас аз муваффақияти DNS санҷида мешавад — то он даме, ки
    моликияти домен исбот нашудааст, ҳеҷ пайвасти TCP ба он номи бегона
    кушода намешавад.
    """
    if row.domain_type == "path":
        # Роҳи дохилӣ (``/site/<slug>``) ҳеҷ DNS надорад — санҷидан маъно
        # надорад ва «ноком» гуфтан низ дурӯғ мебуд.
        return CheckOutcome(ok=False, reason=FailureReason.NOT_APPLICABLE)

    resolver = get_resolver()
    name = expected_txt_name(row.domain)
    expected = expected_txt_value(row.verification_token)
    try:
        values = resolver.txt(name)
    except DnsLookupError as exc:
        return CheckOutcome(ok=False, reason=exc.reason)
    except Exception:  # resolver-и бегона набояд task-ро кушад
        log.warning("domain_dns_check_failed", extra={"domain": row.domain}, exc_info=True)
        return CheckOutcome(ok=False, reason=FailureReason.DNS_ERROR)

    cleaned = tuple(value.strip().strip('"') for value in values)
    if not cleaned:
        return CheckOutcome(ok=False, reason=FailureReason.TXT_MISSING)
    if expected not in cleaned:
        # Сабти мо ҳаст, вале токен дигар аст (масалан аз кӯшиши қаблӣ монда)
        # — ин аз «умуман сабт нест» фарқ мекунад ва корбар бояд фарқро бинад.
        ours = [value for value in cleaned if value.startswith(TXT_VALUE_PREFIX)]
        reason = FailureReason.TXT_MISMATCH if ours else FailureReason.TXT_MISSING
        return CheckOutcome(ok=False, reason=reason, observed=cleaned)

    tls_status = TlsStatus.UNKNOWN
    if with_tls:
        try:
            tls_status = probe_tls(row.domain, resolver.addresses(row.domain))
        except Exception:  # нокомии TLS натиҷаи DNS-ро бекор намекунад
            log.warning("domain_tls_probe_failed", extra={"domain": row.domain}, exc_info=True)
            tls_status = TlsStatus.UNKNOWN
    return CheckOutcome(ok=True, tls_status=tls_status, observed=cleaned)
