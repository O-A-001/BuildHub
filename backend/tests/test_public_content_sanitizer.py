"""Phase 4.12 — тозакунандаи HTML: XSS, схемаҳо, allowlist, идемпотентӣ.

Ин файл ҲЕҶ базаро дахл намекунад: он қоидаи софи функсионалиро мебандад.
Ҳар вектори ҳамла бо `parametrize` номбар шудааст, то нокомӣ ҳамон векторро
номбар кунад, на «як assert аз бист».
"""

from __future__ import annotations

import re

import pytest
from django.core.exceptions import ValidationError as DjangoValidationError

from apps.public_site.sanitizer import (
    ALLOWED_TAGS,
    MAX_INPUT_LENGTH,
    excerpt,
    html_to_text,
    sanitize_html,
    sanitize_plain,
)

pytestmark = [pytest.mark.security]


# --- Векторҳои иҷрои код ------------------------------------------------------
XSS_VECTORS = [
    "<script>alert(1)</script>",
    "<SCRIPT>alert(1)</SCRIPT>",
    "<scr<script>ipt>alert(1)</script>",
    "<img src=x onerror=alert(1)>",
    '<p onclick="alert(1)">x</p>',
    "<p ONMOUSEOVER='alert(1)'>x</p>",
    '<a href="javascript:alert(1)">x</a>',
    '<a href="JaVaScRiPt:alert(1)">x</a>',
    '<a href="&#106;avascript:alert(1)">x</a>',
    '<a href="&#x6A;avascript:alert(1)">x</a>',
    '<a href="java\tscript:alert(1)">x</a>',
    '<a href="java\nscript:alert(1)">x</a>',
    '<a href="  javascript:alert(1)">x</a>',
    '<a href="vbscript:msgbox(1)">x</a>',
    '<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">x</a>',
    '<img src="data:image/svg+xml;base64,PHN2Zz48c2NyaXB0PmFsZXJ0KDEpPC9zY3JpcHQ+PC9zdmc+">',
    "<svg><script>alert(1)</script></svg>",
    "<svg onload=alert(1)></svg>",
    "<svg><animate onbegin=alert(1) attributeName=x dur=1s></animate></svg>",
    "<math><mtext><script>alert(1)</script></mtext></math>",
    '<iframe src="javascript:alert(1)"></iframe>',
    '<object data="javascript:alert(1)"></object>',
    '<embed src="javascript:alert(1)">',
    "<style>@import 'http://evil.tj/x.css';</style>",
    '<link rel=stylesheet href="http://evil.tj/x.css">',
    '<meta http-equiv=refresh content="0;url=javascript:alert(1)">',
    '<base href="http://evil.tj/">',
    '<form action="http://evil.tj"><input name=a></form>',
    "<!--[if IE]><script>alert(1)</script><![endif]-->",
    "<body onload=alert(1)>",
    '<a href="#" onfocus="alert(1)" autofocus>x</a>',
    '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
    "<template><script>alert(1)</script></template>",
    "<xmp><script>alert(1)</script></xmp>",
    "<a href='//evil.tj'>protocol relative</a>",
]

#: Матнҳое, ки набояд дар ягон баромад пайдо шаванд.
FORBIDDEN_FRAGMENTS = (
    "<script",
    "</script",
    "<svg",
    "<iframe",
    "<style",
    "<object",
    "<embed",
    "<form",
    "<meta",
    "<link",
    "<base",
    "javascript:",
    "vbscript:",
    "data:text/html",
    "onerror",
    "onload",
    "onclick",
    "onmouseover",
    "onfocus",
    "onbegin",
)


@pytest.mark.parametrize("payload", XSS_VECTORS)
def test_xss_vector_is_neutralised(payload):
    result = sanitize_html(payload).lower()
    for fragment in FORBIDDEN_FRAGMENTS:
        assert fragment not in result, f"{fragment!r} дар баромад монд: {result!r}"


@pytest.mark.parametrize("payload", XSS_VECTORS)
def test_sanitize_is_idempotent(payload):
    once = sanitize_html(payload)
    assert sanitize_html(once) == once


@pytest.mark.parametrize("payload", XSS_VECTORS)
def test_plain_text_variant_is_also_safe(payload):
    """Матни яксатра набояд ягон СОХТОРИ теги дубора барқароршаванда дошта бошад.

    Аломати танҳои ``>`` иҷозат аст ва ҳатмист: «5 > 3» матни қонунист ва
    ҳангоми render ҳарду қабат (Django template ва React) онро escape мекунанд.
    Хатар ``<`` + ном аст — маҳз ҳамин ҷуфт метавонад дубора тег шавад.
    """
    result = sanitize_plain(payload, maximum=500).lower()
    assert not re.search(r"<\s*/?[a-z!]", result), result
    for fragment in FORBIDDEN_FRAGMENTS:
        assert fragment not in result, f"{fragment!r} дар матни тоза монд: {result!r}"


# --- Allowlist-и тегҳо --------------------------------------------------------
@pytest.mark.parametrize("tag", sorted(ALLOWED_TAGS - {"br", "img", "a"}))
def test_allowed_tag_survives(tag):
    assert f"<{tag}>" in sanitize_html(f"<{tag}>matn</{tag}>")


@pytest.mark.parametrize(
    "tag", ["div", "span", "table", "tr", "td", "h1", "h5", "section", "article", "font"]
)
def test_unknown_tag_is_unwrapped_but_text_survives(tag):
    result = sanitize_html(f"<{tag}>matn</{tag}>")
    assert f"<{tag}" not in result
    assert "matn" in result


def test_dangerous_tag_drops_its_content_too():
    # Агар танҳо тег партофта мешуд, коди CSS/JS ҳамчун матни намоён мебаромад.
    assert "body{color:red}" not in sanitize_html("<style>body{color:red}</style>")
    assert "alert(1)" not in sanitize_html("<script>alert(1)</script>")


def test_text_is_escaped_not_dropped():
    assert sanitize_html("<p>5 < 6 & 7 > 2</p>") == "<p>5 &lt; 6 &amp; 7 &gt; 2</p>"


def test_unclosed_tag_is_closed():
    assert sanitize_html("<p>matn") == "<p>matn</p>"


def test_stray_close_tag_is_dropped():
    assert sanitize_html("</p>matn") == "matn"


def test_nesting_is_preserved():
    assert sanitize_html("<ul><li>a</li><li>b</li></ul>") == "<ul><li>a</li><li>b</li></ul>"


# --- Атрибутҳо ----------------------------------------------------------------
def test_safe_link_keeps_href_and_gains_rel():
    result = sanitize_html('<a href="https://buildhub.tj">x</a>')
    assert 'href="https://buildhub.tj"' in result
    assert 'rel="nofollow"' in result


def test_target_blank_gets_noopener():
    result = sanitize_html('<a href="https://buildhub.tj" target="_blank">x</a>')
    assert 'target="_blank"' in result
    assert "noopener" in result and "noreferrer" in result


def test_target_other_than_blank_is_dropped():
    result = sanitize_html('<a href="https://buildhub.tj" target="_top">x</a>')
    assert "target=" not in result


@pytest.mark.parametrize("scheme", ["http://a.tj", "https://a.tj", "mailto:a@b.tj", "tel:+992900"])
def test_allowed_link_scheme(scheme):
    assert f'href="{scheme}"' in sanitize_html(f'<a href="{scheme}">x</a>')


@pytest.mark.parametrize(
    "value", ["/relative", "relative", "#anchor", "//evil.tj", "ftp://a.tj", "file:///etc/passwd"]
)
def test_rejected_link_target_drops_attribute_but_keeps_text(value):
    result = sanitize_html(f'<a href="{value}">matn</a>')
    assert "href=" not in result
    assert "matn" in result


def test_image_without_safe_src_is_removed_completely():
    assert sanitize_html('<img src="data:image/png;base64,AAAA" alt="x">') == ""
    assert sanitize_html('<img alt="x">') == ""


def test_image_with_https_src_survives_with_allowed_attributes_only():
    result = sanitize_html(
        '<img src="https://cdn.tj/a.png" alt="A" title="T" width="12" height="8" '
        'onerror="alert(1)" class="x" style="a:b">'
    )
    assert 'src="https://cdn.tj/a.png"' in result
    assert 'alt="A"' in result and 'width="12"' in result and 'height="8"' in result
    assert "onerror" not in result and "class=" not in result and "style=" not in result


def test_non_numeric_dimension_is_dropped():
    result = sanitize_html('<img src="https://cdn.tj/a.png" width="100%" height="8">')
    assert "width=" not in result
    assert 'height="8"' in result


def test_attribute_values_cannot_break_out_of_their_quotes():
    """Нохунаки дохили қимат бояд ба ``&quot;`` табдил ёбад.

    Бе ин, ``href="…"onmouseover=…"`` атрибути НАВ месохт — гурехтан аз
    нохунак классикитарин роҳи injection дар атрибут аст.
    """
    result = sanitize_html("<a href='https://a.tj/?q=\"onmouseover=alert(1)'>x</a>")
    match = re.search(r'href="([^"]*)"', result)
    assert match is not None, result
    assert "&quot;" in match.group(1)
    assert "onmouseover" not in result.replace("&quot;onmouseover", "")


# --- Ҳадҳо -------------------------------------------------------------------
def test_input_longer_than_limit_is_rejected_loudly():
    with pytest.raises(DjangoValidationError):
        sanitize_html("a" * (MAX_INPUT_LENGTH + 1))


def test_deep_nesting_does_not_explode():
    payload = "<ul><li>" * 200 + "matn" + "</li></ul>" * 200
    result = sanitize_html(payload)
    assert "matn" in result
    assert result.count("<ul>") <= 32


# --- Ёрирасонҳо ---------------------------------------------------------------
def test_html_to_text_separates_blocks():
    assert html_to_text("<p>a</p><p>b</p>") == "a b"


def test_excerpt_does_not_split_a_word():
    text = excerpt("<p>" + "salom " * 40 + "</p>", limit=20)
    assert len(text) <= 21
    assert text.endswith("…")


def test_excerpt_of_short_text_has_no_ellipsis():
    assert excerpt("<p>salom</p>", limit=50) == "salom"


def test_sanitize_plain_strips_even_allowed_tags():
    assert sanitize_plain("<p>Salom <strong>dunyo</strong></p>", maximum=100) == "Salom dunyo"


def test_sanitize_plain_drops_script_content_entirely():
    # Матни ``<script>`` набояд ба сарлавҳа ҳамчун матни намоён афтад.
    assert "alert" not in sanitize_plain("Salom<script>alert(1)</script>", maximum=100)


def test_sanitize_plain_respects_maximum():
    assert len(sanitize_plain("a" * 500, maximum=40)) == 40


def test_empty_values_are_stable():
    assert sanitize_html(None) == ""
    assert sanitize_html("") == ""
    assert sanitize_plain(None, maximum=10) == ""
    assert html_to_text(None) == ""
    assert excerpt(None) == ""
