"""Тозакунандаи ҚАТЪИИ HTML барои матни бойи CMS-и оммавӣ (Phase 4.12).

ЧАРО ПАРСЕРИ ХУДӢ, НА ``bleach``/``nh3``
----------------------------------------
Дар ``requirements/base.txt`` ҳеҷ кутубхонаи sanitize вуҷуд надорад ва
қарордоди фаза илова кардани dependency-и навро МАНЪ мекунад. Бинобар ин ин
модул танҳо аз ``html.parser``-и стандартии Python истифода мебарад.

МОДЕЛИ БЕХАТАРӢ
---------------
Сиёсат **allowlist**-и пурра аст: ҳар чизе, ки ошкоро иҷозат дода нашудааст,
партофта мешавад. Ҳеҷ ҷо «рӯйхати сиёҳ» нест — рӯйхати сиёҳ ҳамеша аз як
вариант ақиб мемонад (``<SCRIPT >``, ``<scr<script>ipt>``, entity-encoding).

Се синфи тег:

1. **Иҷозатдодашуда** (``ALLOWED_TAGS``) — бо атрибутҳои маҳдуд гузаронида
   мешаванд;
2. **Хатарнок** (``DROP_WITH_CONTENT``) — ҳам худи тег, ҳам ТАМОМИ мазмуни
   дохилаш партофта мешаванд (``script``, ``style``, ``svg``, ``iframe``…);
   агар танҳо тег партофта мешуд, мазмуни ``<style>``/``<script>`` ҳамчун
   матни намоён ба саҳифа мебаромад;
3. **Ҳамаи боқимонда** (``div``, ``span``, ``table``…) — тег партофта мешавад,
   вале матни дохилӣ (пас аз escape) нигоҳ дошта мешавад, то мазмуни воқеии
   муаллиф гум нашавад.

Қоидаҳои URL (``a[href]``, ``img[src]``):

* схема ТАНҲО ``http``, ``https``, ``mailto``, ``tel`` (барои ``img`` танҳо
  ``http``/``https``);
* ``data:``, ``javascript:``, ``vbscript:``, ``file:`` ва ҳар схемаи дигар рад;
* URL-и НИСБӢ низ рад мешавад — қарордод рӯйхати схемаҳоро ошкоро маҳдуд
  мекунад, ва «нисбӣ» дар контексти сайти оммавии tenant маънои устувор надорад
  (мазмун дар се локал ва зери префикси гуногун render мешавад);
* пеш аз санҷиш ҳамаи аломатҳои идоракунӣ/фосила аз ДОХИЛИ сатр бароварда
  мешаванд: ``java\\tscript:`` ва ``java&#09;script:`` ҳарду бояд рад шаванд.

``HTMLParser`` бо ``convert_charrefs=True`` кор мекунад, бинобар ин ҳам матн ва
ҳам қимати атрибут аллакай **decode**-и entity шудаанд, вақте ки мо онҳоро
мебинем — ``&#106;avascript:`` ба ``javascript:`` табдил ёфтааст ва ба
санҷиши схема меафтад. Баромад дубора escape мешавад.

Ин модул ҲЕҶ ГОҲ exception намепартояд барои вуруди вайрон: натиҷаи он ҳамеша
сатри бехатар аст. Хатои ``ValidationError`` танҳо барои вуруди аз ҳад дароз ё
чуқур мебарояд — он ҳамла ба худи парсер аст, на мазмун.
"""

from __future__ import annotations

import re
from html import escape
from html.parser import HTMLParser

from django.core.exceptions import ValidationError as DjangoValidationError

# --- Allowlist-и тегҳо --------------------------------------------------------
#: Тегҳои дорои мазмун, ки иҷозат дода мешаванд.
ALLOWED_TAGS: frozenset[str] = frozenset(
    {
        "p",
        "br",
        "strong",
        "em",
        "ul",
        "ol",
        "li",
        "h2",
        "h3",
        "h4",
        "a",
        "img",
        "blockquote",
    }
)

#: Тегҳои холӣ (void) — ҳеҷ гоҳ тегҳои пӯшиш надоранд.
VOID_TAGS: frozenset[str] = frozenset({"br", "img"})

#: Тегҳое, ки ҳамроҳи ТАМОМИ мазмунашон партофта мешаванд.
DROP_WITH_CONTENT: frozenset[str] = frozenset(
    {
        "script",
        "style",
        "iframe",
        "frame",
        "frameset",
        "object",
        "embed",
        "applet",
        "svg",
        "math",
        "template",
        "noscript",
        "form",
        "input",
        "select",
        "option",
        "textarea",
        "button",
        "link",
        "meta",
        "base",
        "title",
        "head",
        "canvas",
        "audio",
        "video",
        "source",
        "track",
        "portal",
        "xmp",
        "plaintext",
        "listing",
    }
)

#: Атрибутҳои иҷозатдодашуда барои ҳар тег. Ҳар тег калиди худро дорад —
#: рӯйхати «умумӣ» вуҷуд надорад, то ``style``/``class``/``id`` тасодуфан ба
#: ягон тег нарасанд (``style`` вектори CSS-injection аст).
ALLOWED_ATTRS: dict[str, frozenset[str]] = {
    "a": frozenset({"href", "title", "target"}),
    "img": frozenset({"src", "alt", "title", "width", "height"}),
}

#: Схемаҳои иҷозатдодашуда барои ``a[href]``.
ALLOWED_LINK_SCHEMES: frozenset[str] = frozenset({"http", "https", "mailto", "tel"})

#: Схемаҳои иҷозатдодашуда барои ``img[src]`` — ``mailto``/``tel`` барои расм
#: маъно надоранд ва танҳо сатҳи ҳамларо васеъ мекарданд.
ALLOWED_IMAGE_SCHEMES: frozenset[str] = frozenset({"http", "https"})

#: Ҳадди дарозии вуруд ва умқи лона — ҳимоя аз ҳамла ба худи парсер
#: (миллион ``<ul>``-и лонашуда хотираро мехӯрад).
MAX_INPUT_LENGTH = 200_000
MAX_NESTING_DEPTH = 32

#: Ҳамаи аломатҳои фосила ва идоракунӣ (аз ҷумла ``\0``), ки дар дохили схема
#: ҷойгир карда мешаванд, то санҷишро гумроҳ кунанд.
_URL_NOISE_RE = re.compile(
    "[\u0000-\u0020\u007f\u00a0\u1680\u180e"
    "\u2000-\u200f\u2028\u2029\u202f\u205f"
    "\u2060\u3000\ufeff]"
)


#: Схема дар аввали URL: ``scheme:`` (RFC 3986 — ҳарф, сипас ҳарф/рақам/+-.).
_SCHEME_RE = re.compile(r"^([A-Za-z][A-Za-z0-9+.-]*):")

#: Қимати рақамии атрибутҳои ``width``/``height``.
_DIMENSION_RE = re.compile(r"^[0-9]{1,4}$")


def _clean_url(raw: str | None, *, schemes: frozenset[str]) -> str | None:
    """URL-и бехатар ё ``None``.

    Қадамҳо: буридани фосила → бартарафи ҳамаи аломатҳои идоракунии ДОХИЛӢ →
    ҷудо кардани схема → муқоиса бо allowlist. URL-и бе схема (нисбӣ,
    protocol-relative ``//host``, ``#anchor``) рад мешавад.
    """
    if raw is None:
        return None
    candidate = _URL_NOISE_RE.sub("", str(raw))
    if not candidate:
        return None
    match = _SCHEME_RE.match(candidate)
    if match is None:
        # Бе схема: ``//evil.example`` дар браузер ба ``https://evil.example``
        # табдил меёбад, ``/path`` бошад дар қарордод иҷозат нест.
        return None
    if match.group(1).lower() not in schemes:
        return None
    return candidate


class _Sanitizer(HTMLParser):
    """Парсери як-гузаришаи allowlist. Натиҷа дар ``self.parts`` ҷамъ мешавад."""

    def __init__(self) -> None:
        # ``convert_charrefs=True`` (пешфарз) — entity-ҳо ПЕШ аз санҷиши мо
        # decode мешаванд, бинобар ин ``&#106;avascript:`` пинҳон намемонад.
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        #: Стеки тегҳои КУШОДАи иҷозатдодашуда — барои пӯшидани дурусти охир.
        self.open_tags: list[str] = []
        #: Умқи тегҳои «хатарнок»: то он ки > 0 бошад, ҳеҷ чиз навишта намешавад.
        self.suppress_depth = 0
        #: Номи тегҳои хатарноки кушода (барои муқоисаи ``endtag``).
        self.suppress_stack: list[str] = []

    # --- ёрирасонҳо -----------------------------------------------------------
    def _emit(self, value: str) -> None:
        if self.suppress_depth == 0:
            self.parts.append(value)

    def _attrs_for(self, tag: str, attrs: list[tuple[str, str | None]]) -> str:
        allowed = ALLOWED_ATTRS.get(tag, frozenset())
        if not allowed:
            return ""
        rendered: list[str] = []
        seen: set[str] = set()
        target_blank = False
        for raw_name, raw_value in attrs:
            name = (raw_name or "").strip().lower()
            # ``on*`` ҳеҷ гоҳ дар allowlist нест, вале санҷиши ошкоро
            # ҳуҷҷатнок аст ва аз хатои оянда дар ``ALLOWED_ATTRS`` ҳимоя мекунад.
            if not name or name.startswith("on") or name in seen:
                continue
            if name not in allowed:
                continue
            seen.add(name)
            value = raw_value if raw_value is not None else ""
            if name == "href":
                safe = _clean_url(value, schemes=ALLOWED_LINK_SCHEMES)
                if safe is None:
                    # Пайванди хатарнок: атрибут партофта мешавад, матн мемонад.
                    continue
                value = safe
            elif name == "src":
                safe = _clean_url(value, schemes=ALLOWED_IMAGE_SCHEMES)
                if safe is None:
                    continue
                value = safe
            elif name == "target":
                if value.strip().lower() != "_blank":
                    continue
                value = "_blank"
                target_blank = True
            elif name in ("width", "height"):
                if not _DIMENSION_RE.match(value.strip()):
                    continue
                value = value.strip()
            else:
                value = value.strip()
            rendered.append(f'{name}="{escape(value, quote=True)}"')
        if tag == "a":
            if not any(item.startswith('href="') for item in rendered):
                # ``<a>``-и бе href маънои интерактивӣ надорад — вале тегро нигоҳ
                # медорем, то матн гум нашавад; ``rel`` бе ҳадаф лозим нест.
                return " " + " ".join(rendered) if rendered else ""
            if target_blank:
                rendered.append('rel="noopener noreferrer nofollow"')
            else:
                rendered.append('rel="nofollow"')
        return " " + " ".join(rendered) if rendered else ""

    # --- callback-ҳои HTMLParser ---------------------------------------------
    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        name = (tag or "").lower()
        if name in DROP_WITH_CONTENT:
            self.suppress_depth += 1
            self.suppress_stack.append(name)
            return
        if self.suppress_depth:
            return
        if name not in ALLOWED_TAGS:
            return
        if name in VOID_TAGS:
            if name == "img":
                attr_text = self._attrs_for(name, attrs)
                if 'src="' not in attr_text:
                    # Расми бе манбаи бехатар — тамоман нанависед.
                    return
                self._emit(f"<img{attr_text} />")
            else:
                self._emit("<br />")
            return
        if len(self.open_tags) >= MAX_NESTING_DEPTH:
            return
        self.open_tags.append(name)
        self._emit(f"<{name}{self._attrs_for(name, attrs)}>")

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        name = (tag or "").lower()
        if name in DROP_WITH_CONTENT:
            # ``<script/>`` мазмун надорад — ҳеҷ чиз хомӯш карда намешавад.
            return
        if self.suppress_depth:
            return
        if name in VOID_TAGS:
            self.handle_starttag(name, attrs)
        # Тег-и худпӯшандаи ғайри-void (``<p/>``) сохтор эҷод намекунад — партофта.

    def handle_endtag(self, tag: str) -> None:
        name = (tag or "").lower()
        if name in DROP_WITH_CONTENT:
            if self.suppress_stack and name in self.suppress_stack:
                # Ҳамаи хатарнокҳои дохилиро то ҳамин тег мепӯшем.
                while self.suppress_stack:
                    closed = self.suppress_stack.pop()
                    self.suppress_depth = max(0, self.suppress_depth - 1)
                    if closed == name:
                        break
            return
        if self.suppress_depth:
            return
        if name not in ALLOWED_TAGS or name in VOID_TAGS:
            return
        if name not in self.open_tags:
            # Тег-и пӯшиши беҳамто (``</p>`` бе ``<p>``) — партофта мешавад,
            # вагарна баромад HTML-и вайрон мегирифт.
            return
        while self.open_tags:
            current = self.open_tags.pop()
            self._emit(f"</{current}>")
            if current == name:
                break

    def handle_data(self, data: str) -> None:
        if data:
            self._emit(escape(data, quote=False))

    def handle_entityref(self, name: str) -> None:  # pragma: no cover - convert_charrefs
        self._emit(escape(f"&{name};", quote=False))

    def handle_charref(self, name: str) -> None:  # pragma: no cover - convert_charrefs
        self._emit(escape(f"&#{name};", quote=False))

    def handle_comment(self, data: str) -> None:
        # Шарҳҳо тамоман партофта мешаванд: ``<!--[if IE]><script>…`` ҳамлаи
        # маълуми conditional comment аст.
        return

    def handle_decl(self, decl: str) -> None:
        return

    def handle_pi(self, data: str) -> None:
        return

    def unknown_decl(self, data: str) -> None:
        # ``<![CDATA[...]]>`` — дар HTML мазмуни он матн аст, вале нигоҳ доштани
        # он хатари ошкоршавии код медиҳад; партофта мешавад.
        return

    def close(self) -> None:
        super().close()
        while self.open_tags:
            self.parts.append(f"</{self.open_tags.pop()}>")


def sanitize_html(value: str | None) -> str:
    """Матни бойро ба HTML-и бехатари allowlist табдил медиҳад.

    Натиҷа ҳамеша сатр аст (``""`` барои вуруди холӣ). Функсия идемпотент аст:
    ``sanitize_html(sanitize_html(x)) == sanitize_html(x)`` — тест инро месанҷад.
    """
    if not value:
        return ""
    text = str(value)
    if len(text) > MAX_INPUT_LENGTH:
        raise DjangoValidationError(
            "Матн аз ҳадди иҷозатдодашуда дарозтар аст.", code="content_too_long"
        )
    parser = _Sanitizer()
    parser.feed(text)
    parser.close()
    return "".join(parser.parts).strip()


#: Тегҳо ҳангоми гирифтани матни тоза ба фосила иваз мешаванд, то калимаҳои ду
#: параграф ба ҳам начаспанд (``<p>a</p><p>b</p>`` → ``a b``, на ``ab``).
_TAG_RE = re.compile(r"<[^>]*>")
_WS_RE = re.compile(r"\s+")


class _TextExtractor(HTMLParser):
    """Матни намоёни HTML-и аллакай тозашуда (барои summary/SEO/ҷустуҷӯ)."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.chunks: list[str] = []

    def handle_data(self, data: str) -> None:
        if data:
            self.chunks.append(data)

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.chunks.append(" ")

    def handle_endtag(self, tag: str) -> None:
        self.chunks.append(" ")


def html_to_text(value: str | None) -> str:
    """Матни тозаи HTML — фосилаҳо ба як норма меоянд."""
    if not value:
        return ""
    parser = _TextExtractor()
    parser.feed(str(value))
    parser.close()
    return _WS_RE.sub(" ", "".join(parser.chunks)).strip()


def excerpt(value: str | None, *, limit: int = 200) -> str:
    """Порчаи кӯтоҳи матнӣ барои корт/SEO — бе буридани калима дар мобайн."""
    text = html_to_text(value)
    if len(text) <= limit:
        return text
    cut = text[:limit].rstrip()
    space = cut.rfind(" ")
    if space > limit // 2:
        cut = cut[:space]
    return cut.rstrip() + "…"


def sanitize_plain(value: str | None, *, maximum: int) -> str:
    """Матни ЯКСАТРА (сарлавҳа, summary, SEO): ҳеҷ теги HTML умуман нест.

    Фарқ аз ``sanitize_html``: ин ҷо ҳатто тегҳои иҷозатдодашуда партофта
    мешаванд — сарлавҳаи ``<h2>`` дар дохили ``<h1>``-и саҳифа маъно надорад ва
    танҳо роҳи ҷои нав барои injection мекушояд.

    Тартиб МУҲИМ аст: аввал ``sanitize_html`` (он мазмуни ``<script>``/
    ``<style>``-ро ҲАМРОҲИ тег мепартояд), баъд бартарафи тегҳо. Агар танҳо
    ``_TAG_RE`` истифода мешуд, ``<script>alert(1)</script>`` ба сарлавҳа
    ҳамчун матни намоёни ``alert(1)`` меафтод — на XSS, вале мазмуни бемаънӣ
    ва нишонаи возеҳи кӯшиши ҳамла дар корти оммавӣ.
    """
    if not value:
        return ""
    text = html_to_text(_TAG_RE.sub(" ", sanitize_html(value)))
    return text[:maximum]
