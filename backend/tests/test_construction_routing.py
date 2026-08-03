"""Гейти routing-и модули сохтмон — санҷиши URLconf-и ВОҚЕИИ production.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***

Ҳангоми сохтани Phase 5 ҳашт файли тест бо ``pytest.mark.urls`` URLconf-и
ХУСУСИ худро эълон мекарданд ва роҳҳоро худашон сабт менамуданд. Натиҷа: 725
тест сабз буд, вале endpoint-и ВОҚЕИИ
``GET /api/v1/construction/projects/<uuid>/wbs/`` дар production
``AttributeError: 'ConstructionProjectWbsViewSet' object has no attribute
'list'`` медод — зеро дар ``urls.py``-и воқеӣ action-и дигар васл шуда буд.

Ин АЙНАН ҳамон синфи камбудист, ки дар Phase 4.5 каталогро то браузер бурда
буд: ҳар тараф fixture/конфигуратсияи ШАКЛИ ХУДРО истифода мебурд ва қарордоди
байни онҳоро ҳеҷ кас намесанҷид.

Ин файл ҳеҷ гоҳ ``pytest.mark.urls`` истифода намебарад. Он маҳз ``ROOT_URLCONF``
-и барномаро мегирад ва барои ҲАР роҳи ``construction`` месанҷад, ки:

1. роҳ ҳал мешавад (``resolve``);
2. ҳар action-и дар ``as_view({...})`` эълоншуда дар худи view ВУҶУД дорад;
3. ҳар action-и навишт иҷозати ошкоро дорад (fail-open манъ аст).

Банди 2 маҳз он камбудиро мегирад, ки ``manage.py spectacular``-ро низ
меафтонд.
"""

from __future__ import annotations

import re

import pytest
from django.urls import URLPattern, URLResolver, get_resolver

pytestmark = [pytest.mark.api]

#: Метод-ҳое, ки маълумотро тағйир медиҳанд — барои онҳо иҷозати ошкоро ҳатмист.
WRITE_METHODS = {"post", "put", "patch", "delete"}


def _construction_patterns() -> list[tuple[str, URLPattern]]:
    """Ҳар ``URLPattern``-и зери ``/api/v1/construction/`` бо роҳи пурраи он."""
    found: list[tuple[str, URLPattern]] = []

    def walk(resolver: URLResolver, prefix: str) -> None:
        for entry in resolver.url_patterns:
            path = prefix + str(entry.pattern)
            if isinstance(entry, URLResolver):
                walk(entry, path)
            else:
                found.append((path, entry))

    walk(get_resolver(), "")
    return [(path, entry) for path, entry in found if "construction/" in path]


def test_construction_routes_are_registered() -> None:
    """Модул бояд дар URLconf-и ВОҚЕӢ роҳҳо дошта бошад.

    Бе ин санҷиш ҳамаи тестҳои поён метавонанд «сабз» бошанд танҳо аз он сабаб,
    ки роҳе барои санҷидан нест.
    """
    patterns = _construction_patterns()
    assert len(patterns) >= 100, f"роҳҳои сохтмон хеле каманд: {len(patterns)}"


def test_every_wired_action_exists_on_the_view() -> None:
    """Ҳар action-и дар ``as_view({...})`` эълоншуда бояд дар view ВУҶУД дошта бошад.

    Ин маҳз он камбудиро мегирад, ки endpoint-и WBS-ро 500 мекард ва
    ``manage.py spectacular``-ро бо ``AttributeError`` меафтонд.
    """
    missing: list[str] = []
    for path, entry in _construction_patterns():
        callback = entry.callback
        actions = getattr(callback, "actions", None)
        cls = getattr(callback, "cls", None)
        if not actions or cls is None:
            continue
        for method, action in actions.items():
            if not hasattr(cls, action):
                missing.append(f"{path} [{method}] -> {cls.__name__}.{action}")
    assert missing == [], "action-и васлшуда дар view вуҷуд надорад:\n" + "\n".join(missing)


def test_every_write_action_declares_a_permission() -> None:
    """Ҳар метод-и НАВИШТ бояд иҷозати ошкоро дошта бошад.

    Fail-open дар ин ҷо маънои онро дорад, ки ҳар узви ширкат метавонад нақшаи
    сохтмонро иваз кунад. Дар домени WBS маҳз ҳамин ҳолат зинда буд: роҳ
    action-ҳои ``list``/``create``/``reorder``-ро васл мекард, вале харитаи
    иҷозат номи ДИГАРРО медонист, бинобар ин ҳеҷ кадоме пӯшонида нашуда буд.
    """
    unguarded: list[str] = []
    for path, entry in _construction_patterns():
        callback = entry.callback
        actions = getattr(callback, "actions", None)
        cls = getattr(callback, "cls", None)
        if not actions or cls is None:
            continue
        declared = getattr(cls, "required_permissions", None) or {}
        fallback = getattr(cls, "required_permission", None)
        # `http_method_names` метод-ро дар сатҳи dispatch манъ мекунад (405),
        # бинобар ин action-и он ба корбар ДАСТРАС нест ва иҷозат намехоҳад.
        # Router харитаи `put -> update`-ро ҳамеша месозад, ҳатто вақте ки
        # viewset PUT-ро қабул намекунад.
        allowed_methods = {m.lower() for m in getattr(cls, "http_method_names", [])}
        for method, action in actions.items():
            if method.lower() not in WRITE_METHODS:
                continue
            if allowed_methods and method.lower() not in allowed_methods:
                continue
            if action in declared or "default" in declared or fallback:
                continue
            # `get_required_permission` метавонад қарорро дар вақти иҷро гирад.
            if hasattr(cls, "get_required_permission"):
                continue
            unguarded.append(f"{path} [{method}] -> {cls.__name__}.{action}")
    assert unguarded == [], "амали навишт бе иҷозати ошкоро:\n" + "\n".join(unguarded)


def test_no_construction_test_file_overrides_the_urlconf() -> None:
    """Ҳеҷ тести сохтмон набояд URLconf-и ХУСУСИ худро эълон кунад.

    ``pytest.mark.urls`` роҳҳои воқеиро иваз мекунад ва маҳз ҳамин боис шуд, ки
    725 тест сабз буданд, дар ҳоле ки endpoint дар production 500 медод. Агар
    касе бори дигар онро ҷорӣ кунад, ин тест фавран сурх мешавад ва сабабро
    мефаҳмонад.
    """
    from pathlib import Path

    tests_dir = Path(__file__).resolve().parent
    offenders: list[str] = []
    for path in sorted(tests_dir.glob("test_construction_*.py")):
        if path.name == Path(__file__).name:
            continue
        text = path.read_text(encoding="utf-8")
        # Ҷустуҷӯи сатри оддӣ кофӣ НЕСТ: файле, ки дар docstring-и худ шарҳ
        # медиҳад, ЧАРО `pytest.mark.urls` истифода НАМЕБАРАД, ҳамчун
        # вайронкунанда ҳисоб мешуд. Ин ҷо танҳо ИСТИФОДАИ воқеӣ санҷида
        # мешавад: декоратор ё даъват.
        used = re.search(r"^\s*@pytest\.mark\.urls", text, re.MULTILINE) or re.search(
            r"pytest\.mark\.urls\s*\(", text
        )
        if used:
            offenders.append(path.name)
    assert offenders == [], (
        "ин файлҳо URLconf-и воқеиро иваз мекунанд ва бинобар ин routing-и "
        "production-ро НАМЕСАНҶАНД:\n" + "\n".join(offenders)
    )
