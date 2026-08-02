"""Қоидаҳои validation-и вебсайти оммавӣ (Phase 4.1, қарордоди §4).

Ин модул ЯГОНА манбаи ҳақиқат барои ҳамаи allowlist-ҳо ва қоидаҳои шаклии
`public_site` аст: рангҳо, фонтҳо, локалҳо, subdomain-ҳои банд (reserved),
роҳҳои иҷозатдодаи навигатсия ва схемаҳои URL-и беруна. Ҳам моделҳо, ҳам
қабати service ва ҳам serializer-ҳо маҳз ҳаминро истифода мебаранд — нусхаи
дуюм вуҷуд надорад.

Ҳамаи validator-ҳо функсияҳои сатҳи модул ҳастанд (на synif ва на lambda), то
Django онҳоро дар migration-ҳо серия карда тавонад.
"""

from __future__ import annotations

import re
from urllib.parse import urlsplit

from django.core.exceptions import ValidationError

# --- Локалҳо ------------------------------------------------------------------
#: Локалҳои дастгиришаванда — ҳамон се забони platform (packages/i18n).
ALLOWED_LOCALES: tuple[str, ...] = ("tg", "ru", "en")

# --- Рангҳо -------------------------------------------------------------------
#: Танҳо HEX-и пурраи 6-рақама — қарордоди §4: ``^#[0-9a-fA-F]{6}$``.
HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")

# --- Фонтҳо -------------------------------------------------------------------
#: Allowlist-и фонтҳо. Танҳо номҳое, ки frontend-и public воқеан бор карда
#: метавонад; қимати озод иҷозат нест, вагарна корбар CSS-и дилхоҳро ба
#: ``font-family``-и саҳифаи оммавӣ ворид мекард.
FONT_ALLOWLIST: tuple[str, ...] = (
    "Inter",
    "Manrope",
    "Montserrat",
    "Roboto",
    "Open Sans",
    "Lato",
    "Noto Sans",
    "PT Sans",
    "Source Sans 3",
)

# --- Subdomain ----------------------------------------------------------------
#: Subdomain-ҳои банд (қарордоди §4). Ҳар яки инҳо ё аллакай сервиси platform
#: аст, ё дар оянда мешавад — ширкат наметавонад онҳоро ишғол кунад.
RESERVED_SUBDOMAINS: frozenset[str] = frozenset(
    {
        "www",
        "api",
        "admin",
        "app",
        "mail",
        "smtp",
        "imap",
        "pop",
        "ftp",
        "static",
        "storage",
        "media",
        "cdn",
        "assets",
        "dashboard",
        "portal",
        "docs",
        "help",
        "support",
        "status",
        "dev",
        "staging",
        "test",
        "demo",
        "beta",
        "internal",
        "ws",
        "auth",
        "login",
        "billing",
        "public",
    }
)

#: Slug-и DNS-и дуруст: ҳарфҳои хурд/рақам, дефис дар мобайн, ≤63 аломат.
SUBDOMAIN_RE = re.compile(r"^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$")

# --- Навигатсия ---------------------------------------------------------------
#: Роҳҳои дохилии иҷозатдодаи сайти оммавӣ (қарордоди §4).
ROUTE_ALLOWLIST: tuple[str, ...] = (
    "home",
    "projects",
    "apartments",
    "about",
    "contact",
    # Phase 4.7/4.8/4.10/4.11 — ҳар яке feature-парчами худро дорад, бинобар ин
    # банди меню танҳо вақте намоён мешавад, ки feature фаъол бошад.
    "search",
    "map",
    "mortgage",
    "favorites",
    "compare",
)

#: Калидҳои feature-и сайти оммавӣ — айнан ҳамон шакли bootstrap (§5).
FEATURE_KEYS: tuple[str, ...] = (
    "projects",
    "apartments",
    "favorites",
    "compare",
    "reservations",
    "mortgage",
    "map",
    "blog",
    "promotions",
    "contact_form",
)

#: Услубҳои иҷозатдодаи header/footer — қимати озод нест, то frontend-и public
#: ҳамеша варианти маълумро render кунад.
HEADER_STYLES: tuple[str, ...] = ("default", "centered", "minimal", "transparent")
FOOTER_STYLES: tuple[str, ...] = ("default", "minimal", "expanded")

#: Калидҳои иҷозатдодаи блоки ``analytics`` — танҳо идентификаторҳои матнӣ.
ANALYTICS_KEYS: tuple[str, ...] = (
    "google_analytics_id",
    "google_tag_manager_id",
    "yandex_metrika_id",
    "facebook_pixel_id",
)

#: Аломатҳое, ки дар URL-и беруна ҳеҷ гоҳ иҷозат нестанд: whitespace ва
#: аломатҳои шикастани атрибути HTML. Ин ҳимояи қабати МАЪЛУМОТ аст (frontend
#: escape-и худро дорад), вале маҳз ҳамин қоида query-injection-и оддитаринро
#: ҳанӯз дар вақти навиштан қатъ мекунад.
_URL_FORBIDDEN_CHARS = set(" \t\r\n<>\"'`\\{}")


# --- Validator-ҳо -------------------------------------------------------------
def validate_hex_color(value: str) -> None:
    """Ранг бояд HEX-и пурраи 6-рақама бошад (масалан ``#1D4ED8``)."""
    if not HEX_COLOR_RE.match(value or ""):
        raise ValidationError(
            "Ранг бояд дар формати #RRGGBB бошад.",
            code="invalid_color",
            params={"value": value},
        )


def validate_font(value: str) -> None:
    """Фонт танҳо аз allowlist интихоб мешавад."""
    if value not in FONT_ALLOWLIST:
        raise ValidationError(
            "Ин фонт дар рӯйхати иҷозатдодашуда нест.",
            code="font_not_allowed",
            params={"value": value},
        )


def normalize_subdomain(value: str) -> str:
    """Subdomain-ро ба шакли каноникӣ меорад: lowercase, бе фосилаи атроф."""
    return (value or "").strip().lower()


def validate_subdomain(value: str) -> None:
    """Subdomain: slug-и DNS ≤63, на аз рӯйхати банд (reserved)."""
    if not SUBDOMAIN_RE.match(value or ""):
        raise ValidationError(
            "Subdomain бояд танҳо ҳарфҳои хурди лотинӣ, рақам ва дефис дошта бошад (≤63).",
            code="invalid_subdomain",
            params={"value": value},
        )
    if value in RESERVED_SUBDOMAINS:
        raise ValidationError(
            "Ин subdomain банд (reserved) аст.",
            code="reserved_subdomain",
            params={"value": value},
        )


def normalize_domain(value: str) -> str:
    """Домейнро каноникӣ мекунад: lowercase, бе порт, IDN → punycode.

    Барои IDN-и нодуруст ``ValidationError`` мепартояд, на UnicodeError — то
    қабати боло ҳамеша хатои шакли ягона гирад.
    """
    host = (value or "").strip().lower().rstrip(".")
    # Агар корбар URL-и пурра гузошта бошад — танҳо host-ро мегирем.
    if "//" in host:
        host = urlsplit(host).hostname or ""
    if ":" in host:
        host = host.split(":", 1)[0]
    if not host:
        raise ValidationError("Домейн холӣ аст.", code="invalid_domain")
    try:
        host = host.encode("idna").decode("ascii")
    except UnicodeError as exc:
        raise ValidationError(
            "Домейн ба punycode табдил намешавад.",
            code="invalid_domain",
            params={"value": value},
        ) from exc
    return host


def validate_domain_name(value: str) -> None:
    """Домейни каноникӣ: label-ҳои дурусти DNS ва ақаллан як нуқта."""
    if len(value) > 253 or "." not in value:
        raise ValidationError(
            "Домейн нодуруст аст.", code="invalid_domain", params={"value": value}
        )
    for label in value.split("."):
        if not SUBDOMAIN_RE.match(label):
            raise ValidationError(
                "Домейн нодуруст аст.", code="invalid_domain", params={"value": value}
            )


def validate_external_url(value: str) -> None:
    """URL-и беруна: танҳо http/https; ``javascript:``/``data:`` ва аломатҳои
    injection рад мешаванд."""
    raw = value or ""
    if any(ch in _URL_FORBIDDEN_CHARS for ch in raw):
        raise ValidationError(
            "URL аломатҳои иҷозатнашуда дорад.",
            code="unsafe_url",
            params={"value": raw},
        )
    parts = urlsplit(raw)
    if parts.scheme not in ("http", "https") or not parts.netloc:
        raise ValidationError(
            "Танҳо URL-и пурраи http:// ё https:// иҷозат аст.",
            code="invalid_url_scheme",
            params={"value": raw},
        )


def validate_anchor(value: str) -> None:
    """Validate a safe HTML fragment id used by landing-page sections."""
    from .landing_schemas import validate_anchor as validate_landing_anchor

    validate_landing_anchor(value)


def validate_supported_locales(value: object) -> None:
    """``supported_locales``: рӯйхати ғайрихолӣ ва ⊆ {tg, ru, en}, бе такрор."""
    if not isinstance(value, list) or not value:
        raise ValidationError(
            "supported_locales бояд рӯйхати ғайрихолӣ бошад.", code="invalid_locales"
        )
    if len(set(value)) != len(value):
        raise ValidationError("Локалҳо такрор шудаанд.", code="invalid_locales")
    unknown = [loc for loc in value if loc not in ALLOWED_LOCALES]
    if unknown:
        raise ValidationError(
            "Локалҳои дастгиринашаванда: %(unknown)s",
            code="invalid_locales",
            params={"unknown": ", ".join(map(str, unknown))},
        )


def validate_analytics(value: object) -> None:
    """Блоки ``analytics``: ё ``None``, ё dict бо калидҳои маълум ва қимати сатрӣ."""
    if value is None:
        return
    if not isinstance(value, dict):
        raise ValidationError("analytics бояд объект ё null бошад.", code="invalid_analytics")
    for key, item in value.items():
        if key not in ANALYTICS_KEYS:
            raise ValidationError(
                "Калиди analytics иҷозат нест: %(key)s",
                code="invalid_analytics",
                params={"key": key},
            )
        if not isinstance(item, str) or len(item) > 64:
            raise ValidationError(
                "Қимати analytics бояд сатри кӯтоҳ бошад.",
                code="invalid_analytics",
                params={"key": key},
            )
