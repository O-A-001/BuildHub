"""Ҳимояи формаҳои оммавӣ аз суиистифода (Phase 4.9).

Форма дар сарҳади БЕ auth аст: ҳар бот метавонад онро дар як сония сад бор
пур кунад. Ин модул ЯГОНА ҷоест, ки қоидаҳои муҳофизат ҷамъ шудаанд, то
``inquiries`` ва ``reservation-requests`` дақиқан як хел ҳимоя шаванд.

Панҷ қабат, ҳар кадом як ҳамлаи дигарро мебандад:

1. **Honeypot** — майдони ноаён (``company_website``). Браузери воқеӣ онро
   холӣ мемонад, боти оддӣ ҳар майдонро пур мекунад. Ҷавоб ҲАМОН ҷавоби
   муваффақият аст (``silent``) — агар 400 медодем, бот фавран мефаҳмид, ки
   кадом майдон дом аст ва онро мегузашт.
2. **Маҳдудияти суръат аз рӯи IP** — як манбаъ дар як соат чанд форма.
3. **Маҳдудияти суръат аз рӯи ТЕЛЕФОН** — ҳимоя аз ботнет: даҳ IP-и гуногун
   бо як рақам ҳамон қадар шубҳанок аст, ки даҳ форма аз як IP.
4. **Идемпотентӣ** — ҳамон форма аз ҳамон корбар дар тирезаи кӯтоҳ ҲАМОН
   сатрро бармегардонад. Ин на танҳо зидди бот аст: пахши дукаратаи тугма ва
   такрори дархост дар шабакаи суст ҳамон таъсирро доранд.
5. **Валидатсияи шакл** — телефон, дарозии матн, аломатҳои идорашаванда.

ҚОИДАИ ҚАТЪӢ: ҳеҷ PII дар log. Ҳамаи сабтҳо танҳо ``ip_hash``, ``phone_hash``
ва рақами истинодро дар бар мегиранд — на худи рақам, на email, на матн.

**Чаро CAPTCHA нест.** Provider-и воқеӣ (hCaptcha/Turnstile) калид ва
дархости шабакаи берунӣ мехоҳад; provider-и сохта (ҳамеша «дуруст») ҳимоя
намедиҳад, вале дар ҳисобот ҳамчун ҳимоя менамояд — ин бадтар аз набудани он
аст. Honeypot + ду маҳдудияти суръат + идемпотентӣ дар ин марҳила ҳимояи
воқеӣ медиҳанд. Ҷои васлкунӣ: ``verify_captcha`` дар ҳамин модул.
"""

from __future__ import annotations

import hashlib
import hmac
import logging
import re
import unicodedata
from typing import Any

from django.conf import settings
from django.core.cache import cache

from apps.common import exceptions as err
from apps.common.utils.net import client_ip as shared_client_ip
from apps.crm.normalizers import normalize_email, normalize_phone

log = logging.getLogger("buildhub.public_inquiry")

#: Номи майдони дом. Ба номи «боварибахш» монанд аст, вагарна боти каме
#: боақлтар онро аз рӯи ном мешинохт.
HONEYPOT_FIELD = "company_website"

#: Ҳадди дарозии матни паём — ҳам зидди spam-и калон, ҳам зидди сарбории база.
MAX_MESSAGE_LENGTH = 2000
#: Ҳадди дарозии ном.
MAX_NAME_LENGTH = 150
#: Ҳадди дарозии роҳи саҳифаи сарчашма.
MAX_SOURCE_PAGE_LENGTH = 512

#: Ҳадди рақамҳои телефон пас аз нормализатсия (Тоҷикистон 12, хориҷӣ то 15).
MIN_PHONE_DIGITS = 9
MAX_PHONE_DIGITS = 15

#: Пешфарзи маҳдудиятҳо. Тавассути settings иваз мешаванд, вале ҳеҷ гоҳ ХОМӮШ
#: карда намешаванд: қимати ``0`` маънои «маҳдудият нест»-ро НАДОРАД, балки
#: ҳамчун набудани танзимот хонда мешавад ва пешфарз бармегардад.
DEFAULT_IP_LIMIT = 10
DEFAULT_PHONE_LIMIT = 5
DEFAULT_WINDOW_SECONDS = 3600
#: Тирезаи идемпотентӣ: такрори ҳамон форма дар ин муддат сатри нав намесозад.
DEFAULT_DEDUPE_SECONDS = 900

#: Аломатҳои идорашаванда ва форматкунандаи ноаён. ``NUL`` дар PostgreSQL
#: тамоми дархостро вайрон мекунад, боқимонда барои ниқоб кардани матн
#: (масалан RTL-override дар ном) истифода мешаванд.
#: Диапазонҳо ошкоро бо escape навишта шудаанд, на бо худи аломат: аломати
#: ноаён дар коди сарчашма нонамоён аст ва ҳангоми таҳрир хомӯшона гум мешавад.
_CONTROL_RE = re.compile(
    "["
    "\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f"  # C0/C1-и идорашаванда
    "\u200b-\u200f"  # zero-width ва нишонаҳои самт
    "\u2028\u2029"  # ҷудокунандаи сатр ва параграф
    "\u202a-\u202e"  # bidi-override (ниқоб кардани матн)
    "\u2066-\u2069"  # bidi-isolate
    "\ufeff"  # BOM дар мобайни матн
    "]"
)
#: Ҳар фосилаи Unicode ба фосилаи оддӣ; сатри нав ин ҷо даст нахӯрда мемонад.
_WHITESPACE_RE = re.compile(r"[^\S\r\n]+")
_NEWLINES_RE = re.compile(r"(?:\r\n|\r|\n){3,}")

#: Роҳи саҳифаи сарчашма: танҳо роҳи дохилии оддӣ. Host, схема ва query рад
#: мешаванд — query метавонад токен ё маълумоти шахсӣ дошта бошад ва он ба
#: база наафтад.
_SOURCE_PAGE_RE = re.compile(r"^/[A-Za-z0-9\-._~/]*$")


def _limit(name: str, default: int) -> int:
    """Қимати маҳдудият аз settings ё пешфарз (қимати нодуруст — пешфарз)."""
    value = getattr(settings, name, None)
    try:
        number = int(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return default
    return number if number > 0 else default


def ip_limit() -> int:
    return _limit("PUBLIC_INQUIRY_IP_LIMIT", DEFAULT_IP_LIMIT)


def phone_limit() -> int:
    return _limit("PUBLIC_INQUIRY_PHONE_LIMIT", DEFAULT_PHONE_LIMIT)


def window_seconds() -> int:
    return _limit("PUBLIC_INQUIRY_WINDOW_SECONDS", DEFAULT_WINDOW_SECONDS)


def dedupe_seconds() -> int:
    return _limit("PUBLIC_INQUIRY_DEDUPE_SECONDS", DEFAULT_DEDUPE_SECONDS)


# --- Hash-ҳо -----------------------------------------------------------------
def _secret() -> bytes:
    """Калиди HMAC. ``SECRET_KEY`` танҳо дар сервер аст, бинобар ин hash-ро
    аз рӯйхати маҳдуди IP-ҳо бо brute force барқарор кардан мумкин нест."""
    return str(settings.SECRET_KEY).encode("utf-8")


def hash_value(value: str, *, salt: str) -> str:
    """HMAC-SHA256-и қимат — барои нигоҳдорӣ ва калиди cache.

    Салт ду доираро ҷудо мекунад: hash-и ҳамон IP дар доираи «ip» ва «phone»
    гуногун аст, бинобар ин аз як калиди cache дигараш барқарор намешавад.
    """
    if not value:
        return ""
    digest = hmac.new(_secret(), f"{salt}:{value}".encode(), hashlib.sha256)
    return digest.hexdigest()


def client_ip(request: Any) -> str:
    """IP-и клиент — мантиқи ЯГОНАи ``apps.common.utils.net``.

    Ин ҷо ҳеҷ нусхаи дуюми мантиқ нест: ҳадди суръат, антиспам ва audit бояд
    ҲАМОН IP-ро бинанд, вагарна як ҷо ислоҳ шуда, дигараш осебпазир мемонад.
    """
    return shared_client_ip(request)


def user_agent(request: Any) -> str:
    if request is None:
        return ""
    return str(request.META.get("HTTP_USER_AGENT") or "")[:400]


# --- Тозакунии матн ----------------------------------------------------------
def clean_text(value: Any, *, limit: int) -> str:
    """Матни вурудиро ба шакли бехатар ва каноникӣ меорад.

    Тартиб: ``NFKC`` → партофтани аломатҳои идорашаванда/ноаён → як кардани
    фосилаҳо → маҳдуд кардани сатрҳои холии пайдарпай → бурида ба ҳад.

    ``NFKC`` муҳим аст: бе он ду шакли Unicode-и ҳамон матн ду ``fingerprint``-и
    гуногун медоданд ва идемпотентӣ вайрон мешуд.
    """
    if value is None:
        return ""
    text = unicodedata.normalize("NFKC", str(value))
    text = _CONTROL_RE.sub("", text)
    text = _WHITESPACE_RE.sub(" ", text)
    text = _NEWLINES_RE.sub("\n\n", text)
    text = "\n".join(line.strip() for line in text.split("\n")).strip()
    return text[:limit]


def clean_source_page(value: Any) -> str:
    """Роҳи саҳифаи сарчашма — танҳо роҳи дохилии оддӣ, бе query ва host.

    Қимати номувофиқ ХОМӮШОНА партофта мешавад: сарчашма маълумоти
    ёридиҳанда аст ва набояд формаи корбарро рад кунад.
    """
    text = clean_text(value, limit=MAX_SOURCE_PAGE_LENGTH)
    if not text:
        return ""
    # Query ва fragment ҳатто дар шакли дурусти роҳ бурида мешаванд.
    text = text.split("?", 1)[0].split("#", 1)[0]
    # ``//evil.example/tg`` роҳи дохилӣ НЕСТ: браузер онро ҳамчун URL-и
    # protocol-relative мехонад ва он ба домени бегона мебарад. Регекс инро
    # намегирад (``/`` иҷозат аст), бинобар ин санҷиши алоҳида лозим аст.
    if text.startswith("//"):
        return ""
    if not _SOURCE_PAGE_RE.fullmatch(text):
        return ""
    return text


# --- Валидатсия ---------------------------------------------------------------
def validate_consent(value: Any) -> bool:
    """Ризоият ҲАТМИСТ ва танҳо ``True`` қабул мешавад."""
    if value is not True:
        raise err.ValidationError(
            "Барои фиристодани форма ризоияти коркарди маълумот ҳатмист.",
            details={"field": "consent", "reason": "consent_required"},
        )
    return True


def validate_phone(raw: Any) -> tuple[str, str]:
    """Телефонро месанҷад ва ҷуфти ``(нормализатсияшуда, намоишӣ)`` медиҳад.

    Нормализатсия аз ``crm.normalizers`` меояд — ҳамон функсияе, ки CRM барои
    ошкор кардани дубликат истифода мебарад. Ҳар манбаи дигар маънои онро
    дошт, ки муроҷиати сайт контакти такрорӣ месозад.
    """
    display = clean_text(raw, limit=64)
    normalized = normalize_phone(display)
    if not normalized or not (MIN_PHONE_DIGITS <= len(normalized) <= MAX_PHONE_DIGITS):
        raise err.ValidationError(
            "Рақами телефон нодуруст аст.",
            details={"field": "phone", "reason": "invalid_phone"},
        )
    return normalized, display


def validate_email(raw: Any) -> str:
    """Email ихтиёрист; агар дода шавад — шакли оддии дуруст талаб мешавад."""
    value = normalize_email(clean_text(raw, limit=254))
    if not value:
        return ""
    local, sep, domain = value.partition("@")
    if not sep or not local or "." not in domain or domain.startswith(".") or " " in value:
        raise err.ValidationError(
            "Суроғаи email нодуруст аст.",
            details={"field": "email", "reason": "invalid_email"},
        )
    return value


def validate_name(raw: Any) -> str:
    name = clean_text(raw, limit=MAX_NAME_LENGTH)
    if len(name) < 2:
        raise err.ValidationError(
            "Ном хеле кӯтоҳ аст.",
            details={"field": "full_name", "reason": "invalid_name"},
        )
    return name


def validate_message(raw: Any) -> str:
    """Паём ихтиёрист, вале дарозии он ҳатман маҳдуд аст.

    Матни аз ҳад дароз ОШКОРО рад мешавад, на хомӯшона бурида: корбаре, ки ду
    саҳифа навиштааст, бояд бидонад, ки нисфи он нарасид.
    """
    text = clean_text(raw, limit=MAX_MESSAGE_LENGTH + 1)
    if len(text) > MAX_MESSAGE_LENGTH:
        raise err.ValidationError(
            "Матни паём аз ҳад дароз аст.",
            details={
                "field": "message",
                "reason": "message_too_long",
                "max_length": MAX_MESSAGE_LENGTH,
            },
        )
    return text


def is_honeypot_filled(payload: Any) -> bool:
    """Дом пур шудааст? (``True`` = дархост боти эҳтимолист).

    Ҳар қимати ғайрихолӣ — ҳатто фосила — ҳамчун пур ҳисоб мешавад: браузери
    воқеӣ майдони ноаёнро тамоман даст намезанад.
    """
    if not isinstance(payload, dict):
        return False
    value = payload.get(HONEYPOT_FIELD)
    return bool(value is not None and str(value).strip())


# --- Маҳдудияти суръат --------------------------------------------------------
def _bucket_key(company_id: Any, scope: str, token: str) -> str:
    return f"public-inquiry:{scope}:{company_id}:{token}"


def _hit(key: str, limit: int, ttl: int) -> bool:
    """Ҳисобкунакро зиёд мекунад; ``False`` = ҳад гузашт.

    ``cache.add`` + ``cache.incr`` истифода мешавад, на ``get``+``set``: ду
    дархости ҳамзамон дар варианти дуюм ҳамон қиматро мехонанд ва ҳисобкунак
    як воҳид ақиб мемонад. ``incr`` дар backend-и Redis атомист.
    """
    cache.add(key, 0, ttl)
    try:
        current = cache.incr(key)
    except ValueError:
        # Калид маҳз байни ``add`` ва ``incr`` мӯҳлаташ гузашт — аз нав.
        cache.set(key, 1, ttl)
        current = 1
    return current <= limit


def enforce_rate_limits(*, company, ip: str, phone: str) -> None:
    """Ду маҳдудияти мустақил: аз рӯи IP ва аз рӯи телефон.

    Ҳарду ҳатмист. Танҳо IP ботнетро намебандад (ҳар узви он як дархост
    мефиристад), танҳо телефон бошад — ботеро, ки ҳар бор рақами тасодуфӣ
    менависад. Ҳангоми расидан ба ҳад ``429``-и ягонаи ``rate_limited``
    бармегардад ва дар ``details`` ҲЕҶ маълумоти шахсӣ нест.
    """
    company_id = getattr(company, "pk", company)
    ttl = window_seconds()

    if ip:
        token = hash_value(ip, salt="ip")
        if not _hit(_bucket_key(company_id, "ip", token), ip_limit(), ttl):
            log.warning(
                "public_inquiry_rate_limited",
                extra={"event": "public_inquiry_rate_limited", "scope": "ip", "ip_hash": token},
            )
            raise err.RateLimited(
                "Дархостҳо аз ҳад зиёданд. Лутфан баъдтар такрор кунед.",
                details={"scope": "ip", "retry_after": ttl},
            )

    if phone:
        token = hash_value(phone, salt="phone")
        if not _hit(_bucket_key(company_id, "phone", token), phone_limit(), ttl):
            log.warning(
                "public_inquiry_rate_limited",
                extra={
                    "event": "public_inquiry_rate_limited",
                    "scope": "phone",
                    "phone_hash": token,
                },
            )
            raise err.RateLimited(
                "Дархостҳо аз ҳад зиёданд. Лутфан баъдтар такрор кунед.",
                details={"scope": "phone", "retry_after": ttl},
            )


# --- Идемпотентӣ --------------------------------------------------------------
def fingerprint(*, company, kind: str, phone: str, email: str, message: str, target: str) -> str:
    """Нақши мазмуни форма — асоси ошкор кардани такрор.

    ID-и объект (``target``) дар нақш ҳаст: ҳамон шахс метавонад дар як соат
    ба ду квартираи гуногун дархост фиристад ва ҳарду бояд қабул шаванд.
    """
    parts = [
        str(getattr(company, "pk", company)),
        kind,
        phone,
        email,
        target,
        # Матн низ ба нақш меафтад: «савол дар бораи нарх» ва «савол дар бораи
        # ипотека» ду муроҷиати гуногунанд, ҳатто аз як рақам ва як квартира.
        hashlib.sha256(message.encode("utf-8")).hexdigest(),
    ]
    return hashlib.sha256("|".join(parts).encode("utf-8")).hexdigest()


def normalize_idempotency_key(raw: Any) -> str:
    """Калиди клиент: то 64 аломат, танҳо аломатҳои бехатар.

    Қимати номувофиқ ХОМӮШОНА партофта мешавад — калиди идемпотентӣ ёварест,
    на қисми қарордоди корбар, ва набояд формаро рад кунад.

    Калиди аз ҳад дароз БУРИДА НАМЕШАВАД, балки тамоман партофта мешавад: ду
    калиди гуногун бо ҳамон 64 аломати аввал пас аз буридан як мешуданд ва ду
    дархости ГУНОГУН ҳамчун такрор шинохта мешуданд.
    """
    text = clean_text(raw, limit=128)
    if not text or not re.fullmatch(r"[A-Za-z0-9._:-]{8,64}", text):
        return ""
    return text


def verify_captcha(token: Any) -> None:
    """Ҷои васлкунии provider-и воқеии CAPTCHA.

    Ҳоло ҳеҷ кор намекунад ва ҲЕҶ ГОҲ «муваффақ» намегӯяд: provider-и сохта
    ҳимояи бардурӯғ месохт. Ҳангоми пайдо шудани provider-и воқеӣ маҳз ҳамин
    функсия иваз мешавад ва ҳарду view бетағйир мемонанд.
    """
    return None
