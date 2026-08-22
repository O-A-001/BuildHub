"""Ягона ҷои дархости БЕРУНИИ webhook (Phase 12, §W1-B).

Ҳамаи қоидаҳои шабака дар ЯК функсия ҷамъ шудаанд, то ҳеҷ роҳи дуюми
фиристодан вуҷуд надошта бошад:

* ``validate_webhook_url`` ФАВРАН пеш аз дархост, ва баъд ``pin_target`` —
  дархост ба худи СУРОҒАИ тасдиқшуда меравад, на ба ном. Тирезаи DNS
  rebinding ба СИФР мерасад, зеро ҳалли дуюми DNS умуман намешавад (ниг.
  ``ssrf`` docstring, бахши TOCTOU);
* ``follow_redirects=False`` — redirect роҳи классикии гузаштан аз дарвоза
  аст; ``3xx`` ҳамчун НОКОМИИ ҷудо бо сабаби ``redirect`` баргардонида
  мешавад;
* ``timeout=WEBHOOK_DELIVERY_TIMEOUT`` — endpoint-и сустҷавоб набояд
  worker-и навбати ``webhooks``-ро дақиқаҳо банд кунад;
* ҷавоб то ``SNIPPET_MAX_BYTES`` бурида ва аз сирр филтр карда мешавад.

*** ЧАРО ҶАВОБ ФИЛТР МЕШАВАД ***

``response_snippet`` дар UI ба соҳиби интегратсия нишон дода мешавад ва ба
audit намеравад, вале ба БАЗА меафтад. Сервери мизоҷ метавонад дар матни хатои
худ сарлавҳаҳои дархостро баргардонад (framework-ҳои debug маҳз ҳаминро
мекунанд) — ва он ҷо имзои МО менишинад. Имзо худ аз худ сирр нест, вале сатри
``whsec_…`` метавонад дар ҳамон echo бошад. Филтр ин синфи хаторо мебандад.
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Any, Final

from django.conf import settings

from .ssrf import ForbidReason, pin_target, validate_webhook_url

__all__ = ["SNIPPET_MAX_BYTES", "WebhookResponse", "post_webhook", "sanitize_snippet"]

#: Ҳадди ``response_snippet`` — 1 КБ (§W1-B). Сервери носоз метавонад саҳифаи
#: HTML-и 2 МБ баргардонад ва бе ҳад журнали таҳвил дар як ҳафта базаро пур
#: мекард.
SNIPPET_MAX_BYTES: Final = 1024

#: Сарлавҳаҳое, ки ``httpx`` мефиристад ва мо намехоҳем дар echo бинем.
_SECRET_MARKERS: Final = ("whsec_",)


@dataclass(frozen=True)
class WebhookResponse:
    """Натиҷаи ЯК кӯшиши таҳвил — ҳеҷ объекти ``httpx`` берун намеравад."""

    status_code: int | None
    snippet: str
    duration_ms: int
    error: str = ""
    #: ``Retry-After`` (сония) агар сервер онро дода бошад.
    retry_after: int | None = None

    @property
    def ok(self) -> bool:
        return self.status_code is not None and 200 <= self.status_code < 300


def sanitize_snippet(text: str, secret: str = "") -> str:
    """Порчаи ҷавобро мебурад ва сиррро аз он мекашад."""
    value = (text or "")[: SNIPPET_MAX_BYTES * 2]
    if secret:
        value = value.replace(secret, "***")
    for marker in _SECRET_MARKERS:
        if marker in value:
            # Ҳар токени шакли ``whsec_…`` пурра ниқоб мешавад, ҳатто агар он
            # сирри endpoint-и ДИГАР бошад.
            value = " ".join(
                "***" if marker in part else part for part in value.replace("\n", " \n ").split(" ")
            )
    encoded = value.encode("utf-8", errors="replace")[:SNIPPET_MAX_BYTES]
    return encoded.decode("utf-8", errors="ignore")


def _parse_retry_after(raw: Any) -> int | None:
    """``Retry-After``-и рақамӣ (сония). Формати санавӣ нодида гирифта мешавад.

    RFC ду формат медиҳад (сония ё санаи HTTP). Санаро парс кардан маънои
    эътимод ба соати сервери БЕГОНА дошт — соати каҷ метавонист таъхири
    моҳонаро таъин кунад. Формати сонияро ҳамаи серверҳои воқеӣ медиҳанд.
    """
    if raw is None:
        return None
    try:
        seconds = int(str(raw).strip())
    except (TypeError, ValueError):
        return None
    return seconds if seconds > 0 else None


def post_webhook(
    url: str, *, body: bytes, headers: dict[str, str], secret: str = ""
) -> WebhookResponse:
    """Як кӯшиши таҳвил. ҲЕҶ ГОҲ истисно намепартояд ба ҷуз SSRF.

    SSRF қасдан истисно мемонад: он «нокомии шабака» нест, балки рад кардани
    ҲАДАФ аст ва даъваткунанда бояд онро ҳамчун хатои НОТАКРОРШАВАНДА коркард
    кунад (такрор ҳеҷ гоҳ ёрӣ намедиҳад — ниг. ``tasks_webhook``).
    """
    import httpx  # import-и танбал: web-и синхронӣ ба httpx эҳтиёҷ надорад

    target = validate_webhook_url(url)
    pinned = pin_target(target)
    timeout = float(getattr(settings, "WEBHOOK_DELIVERY_TIMEOUT", 10))
    started = time.monotonic()

    # *** ЧАРО САРЛАВҲАҲО НУСХА МЕШАВАНД ***
    # Даъваткунанда ҳамон луғатро барои кӯшишҳои ТАКРОРӢ нигоҳ медорад
    # (``tasks_webhook``). Илова кардани ``Host`` ба худи он луғати мизоҷро
    # хомӯшона тағйир медод ва кӯшиши дуюм ба ҳадафи КӮҲНА мерафт.
    request_headers = dict(headers)
    request_url = target.url
    extensions: dict[str, str] = {}
    if pinned is not None:
        request_url = pinned.url
        request_headers["Host"] = pinned.host_header
        if pinned.sni_hostname:
            extensions["sni_hostname"] = pinned.sni_hostname

    try:
        with httpx.Client(timeout=timeout, follow_redirects=False) as client:
            response = client.post(
                request_url, content=body, headers=request_headers, extensions=extensions
            )
    except Exception as exc:  # ҳар нокомии шабака барои мизоҷ як маъно дорад
        duration = int((time.monotonic() - started) * 1000)
        # Матни истисно метавонад URL-ро дар бар гирад, вале ҳеҷ гоҳ сиррро:
        # сирр танҳо дар сарлавҳа аст ва ``httpx`` сарлавҳаро ба матни хато
        # намегузорад. Ҳамоно аз ҳамон филтр мегузарем.
        return WebhookResponse(
            status_code=None,
            snippet="",
            duration_ms=duration,
            error=sanitize_snippet(f"{type(exc).__name__}: {exc}", secret)[:500],
        )

    duration = int((time.monotonic() - started) * 1000)
    status = int(response.status_code)

    if 300 <= status < 400:
        # Redirect НАПАЙРАВӢ мешавад ва ҳамчун нокомии ҶУДО сабт мегардад:
        # маҳз ин роҳи гузаштан аз дарвозаи SSRF аст.
        return WebhookResponse(
            status_code=status,
            snippet="",
            duration_ms=duration,
            error=ForbidReason.REDIRECT,
        )

    try:
        text = response.text
    except Exception:  # pragma: no cover — decode-и ҷавоби вайрон
        text = ""

    return WebhookResponse(
        status_code=status,
        snippet=sanitize_snippet(text, secret),
        duration_ms=duration,
        retry_after=_parse_retry_after(response.headers.get("Retry-After")),
    )
