"""Санҷиши сатҳи ОҒОЗ: имзои файл бояд аз кэши сайти оммавӣ дарозтар умр бинад.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД — ТЕСТ БУД ВА КАМБУДӢ БАРГАШТ ***

`tests/test_public_media_urls.py::test_a_cached_public_page_never_serves_a_dead_signature`
ҳамин нобаробариро аллакай месанҷад ва сабз аст. Вале он бо танзимоти ТЕСТ
кор мекунад, яъне бо ПЕШФАРЗҲОИ код (`FILE_SIGNED_URL_TTL = 900`,
`PUBLIC_SITE_CACHE_TTL = 120`). Ҳеҷ чиз худи НАСБРО намесанҷид.

QA-и браузерии зинда (§20) маҳз ҳаминро гирифт: дар стеки корӣ ҳарду қимат
аз `.env` меомаданд ва ҳарду **300** буданд —

    GET /storage/<company>/branding/<key>?X-Amz-… -> 403

логотипи сайти оммавӣ дар як кушодан аз 249 намерасид, ва
`e2e/manual/public/media.spec.ts` як бор аз ҳамин сабаб сурх шуд ва дар
иҷрои дуюм сабз — яъне флейки классикӣ, ки сабабаш танзимот аст.

`.env.example` низ ҳамон ду 300-ро дошт, пас ҲАР насби аз он сохташуда ин
камбудиро мерос мегирифт, дар ҳоле ки суити тест сабз мемонд.

Ҳал: ҳамон нобаробарӣ дар вақти ОҒОЗ санҷида мешавад, бо қимати ВОҚЕИИ
насб. `manage.py check`, `runserver`, `migrate` ва entrypoint-и контейнер
ҳама онро иҷро мекунанд, пас насби нодуруст хомӯш намемонад.
"""

from __future__ import annotations

from typing import Any

from django.conf import settings
from django.core.checks import Error, Tags, register

#: Тирезаи ISR-и Next дар `apps/public-site` — қабати ДУЮМИ кэш, ки берун аз
#: Django аст ва бинобар ин ин ҷо ҳамчун захираи собит ҳисоб мешавад.
ISR_WINDOW_SECONDS = 60


@register(Tags.compatibility)
def check_public_site_cache_fits_in_signature(
    app_configs: Any = None, **kwargs: Any
) -> list[Error]:
    """Кэши сайти оммавӣ + ISR бояд аз умри имзо КӮТОҲТАР бошад."""
    cache_ttl = int(getattr(settings, "PUBLIC_SITE_CACHE_TTL", 0))
    signed_ttl = int(getattr(settings, "FILE_SIGNED_URL_TTL", 0))
    if cache_ttl + ISR_WINDOW_SECONDS < signed_ttl:
        return []
    return [
        Error(
            "PUBLIC_SITE_CACHE_TTL + ISR аз FILE_SIGNED_URL_TTL кӯтоҳтар нест — "
            f"меҳмон ба ҷои логотип 403 мегирад (кэш {cache_ttl}с + ISR "
            f"{ISR_WINDOW_SECONDS}с >= имзо {signed_ttl}с).",
            hint=(
                "FILE_SIGNED_URL_TTL-ро зиёд кунед (пешфарзи код 900) ё "
                "PUBLIC_SITE_CACHE_TTL-ро кам кунед (пешфарзи код 120). "
                "Bootstrap-и сайти оммавӣ URL-и presigned-ро ҳамчун як ҷавоб "
                "кэш мекунад, пас ҳар ҷавоби додашуда бояд имзои ҳанӯз зинда "
                "дошта бошад."
            ),
            id="common.E002",
        )
    ]
