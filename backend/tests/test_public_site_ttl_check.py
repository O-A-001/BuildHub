"""Санҷиши сатҳи оғоз барои нобаробарии «кэш < имзо».

*** ЧАРО ТЕСТИ МАВҶУДА КИФОЯ НАБУД ***

`test_public_media_urls.py::test_a_cached_public_page_never_serves_a_dead_signature`
ҳамон нобаробариро месанҷад — вале бо танзимоти ТЕСТ, яъне бо пешфарзҳои
код. Дар стеки корӣ ҳарду қимат аз `.env` меомаданд ва ҳарду 300 буданд;
логотипи сайти оммавӣ 403 медод ва суити тест ҳамоно сабз буд.

Ин файл худи САНҶИШРО месанҷад: он бояд насби нодурустро БИЁБАД ва насби
дурустро ҶОРӢ КУНАД. Бе он санҷиши нав метавонист ҳамеша рӯйхати холӣ
баргардонад ва ҳеҷ кас инро намедид.
"""

from __future__ import annotations

from django.test import override_settings

from apps.common.checks_public_site import (
    ISR_WINDOW_SECONDS,
    check_public_site_cache_fits_in_signature,
)


def test_the_shipped_settings_satisfy_the_inequality():
    """Пешфарзи худи репозиторий бояд тоза бошад."""
    assert check_public_site_cache_fits_in_signature() == []


@override_settings(PUBLIC_SITE_CACHE_TTL=300, FILE_SIGNED_URL_TTL=300)
def test_the_exact_live_misconfiguration_is_caught():
    """Маҳз ҳамон ду 300, ки дар стеки корӣ чен шуданд."""
    errors = check_public_site_cache_fits_in_signature()
    assert len(errors) == 1
    assert errors[0].id == "common.E002"
    assert "403" in errors[0].msg


@override_settings(PUBLIC_SITE_CACHE_TTL=120, FILE_SIGNED_URL_TTL=900)
def test_the_code_defaults_pass():
    assert check_public_site_cache_fits_in_signature() == []


@override_settings(PUBLIC_SITE_CACHE_TTL=100, FILE_SIGNED_URL_TTL=100 + ISR_WINDOW_SECONDS)
def test_the_boundary_is_closed_not_open():
    """Баробарӣ ҲАМ хатост: имзо маҳз дар ҳамон сония мемирад."""
    assert len(check_public_site_cache_fits_in_signature()) == 1


@override_settings(PUBLIC_SITE_CACHE_TTL=100, FILE_SIGNED_URL_TTL=100 + ISR_WINDOW_SECONDS + 1)
def test_one_second_of_headroom_is_enough():
    assert check_public_site_cache_fits_in_signature() == []


def test_the_check_is_registered_and_not_dead_code():
    """Такрори дарси `check_throttle_scopes`: бе import дар `ready()` мурда буд."""
    from django.core.checks import registry

    names = {check.__name__ for check in registry.registry.get_checks()}
    assert "check_public_site_cache_fits_in_signature" in names
