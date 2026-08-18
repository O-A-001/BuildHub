"""Номи `/portal` — alias-и доимӣ ба портали воқеӣ дар `/customer` (Phase 16).

*** МАСЪАЛАЕ, КИ ИН ФАЙЛ ОНРО МЕБАНДАД ***

Спеки Phase 16 ва ҳуҷҷатҳои берунӣ роҳҳои ``/portal/**``-ро номбар мекунанд,
вале портали воқеӣ аз рӯзи Phase 9 дар ``/customer/**`` зиндагӣ мекунад. Ду
ҳалли имконпазир буд:

* тағйири ``basePath`` дар ``frontend/apps/customer-portal/next.config.js`` —
  он ҲАМЗАМОН healthcheck-и ``docker-compose.yml`` (ба ``/customer/login``
  баста), ҳамаи асетҳои ``/customer/_next/...`` ва ҳар истиноди аллакай
  фиристодашударо мешиканад;
* redirect-и ``308`` дар nginx — ҳеҷ чизро намешиканад.

Роҳи дуюм интихоб шуд.

*** ЧАРО ИН ФАЙЛ ДУ ҚАБАТ ДОРАД (ва чаро қабати матнӣ КОФӢ НЕСТ) ***

Нусхаи аввали ин файл ТАНҲО матни ``nginx.conf``-ро бо regex месанҷид. Чунин
тест «конфигуратсия ҳамин сатрро дорад»-ро исбот мекунад ва на бештар:

* он ҳатто исбот намекунад, ки файл ПАРС мешавад — як қавси кушода ҳамаи шаш
  тестро сабз мемонд ва nginx-и воқеӣ умуман боло намеомад;
* ва — камбудии асосӣ — он рафтори ВОҚЕИИ redirect-ро намедид. Маҳз ҳамин
  кӯрӣ иҷозат дод, ки қоидаи ``location ~ ^/portal/(?<portal_path>.*)$``
  моҳҳо зинда монад: он гурӯҳро аз ``$uri``-и ДЕКОДИРОНИДАШУДА мегирифт ва
  ``/portal/a%3Fb=1`` ба ``Location: /customer/a?b=1`` табдил меёфт — сегменти
  роҳ ба query. Ҳар шаш тести матнӣ он вақт сабз буданд.

Аз ин рӯ қабати дуюм — дархости ВОҚЕИИ HTTP ба худи nginx-и кор истода.

*** ЧАРО ``nginx -t`` ДАР ХУДИ ТЕСТ ИҶРО НАМЕШАВАД — ОШКОРО ***

Тест дар контейнери ``backend`` медавад. Он ҷо на худи ``nginx`` ҳаст, на
socket-и Docker, яъне на ``nginx -t`` ва на ``docker compose exec nginx …``
имконпазир аст. Дархости зинда аз ин ҳам МУСТАҲКАМТАР аст: ҷавоб гирифтан
маънои онро дорад, ки конфигуратсия ҳам парс шуд, ҳам бор шуд, ҳам маҳз ҳамин
рафторро дод. ``nginx -t`` дар гейти дастӣ/CI ба таври ҷудо иҷро мешавад.

Агар nginx дастнорас бошад (пайтест берун аз ``docker compose``), қабати зинда
ОШКОРО ``skip`` мешавад — он вақт танҳо қабати матнӣ мемонад ва хонанда бояд
донад, ки он қабат камтар ваъда медиҳад.

Ва баръакс: дар дохили контейнери ``backend`` худи ``nginx.conf``,
``docker-compose.yml`` ва ``next.config.js`` НЕСТАНД — образ танҳо аз папкаи
``backend/`` сохта мешавад. Он ҷо қабати МАТНӢ ОШКОРО ``skip`` мешавад ва
қабати зинда кор мекунад. Яъне ду қабат ду муҳити гуногунро мепӯшонанд ва ҳеҷ
кадоме дигареро иваз намекунад — маҳз барои ҳамин ҳарду ин ҷо ҳастанд.

*** ЧАРО НАЗОРАТИ ``basePath`` НИЗ ИН ҶОСТ ***

Дурустии redirect ба як фарзия такя мекунад: портал ҲАНӮЗ дар ``/customer``
аст. Агар касе рӯзе ``basePath``-ро ба ``/portal`` иваз кунад, ин redirect ба
доми акс табдил меёбад — ``/portal/login`` ба ``/customer/login`` мебарад, ки
дигар вуҷуд надорад, ва портал бо 404-и хомӯш меафтад. Фарзия бояд назорат
шавад, вагарна он фарзия не, балки умед аст.
"""

from __future__ import annotations

import os
import re
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import pytest
import yaml
from django.conf import settings

#: Роҳи воқеии портал. Ҳар се файли зер маҳз ба ҳамин қимат баста мебошанд.
REAL_PREFIX = "/customer"

#: Номе, ки спек талаб мекунад ва мо онро танҳо ҳамчун alias зинда мекунем.
SPEC_PREFIX = "/portal"

#: Origin-и nginx дар шабакаи ``docker compose``. Тағйирдиҳанда барои муҳите,
#: ки номи хидматро дигар мегузорад.
NGINX_ORIGIN = os.environ.get("NGINX_TEST_ORIGIN", "http://nginx")


def _find_repo_root() -> Path | None:
    """Решаи анбор, агар вай дар ин муҳит умуман ҳозир бошад.

    *** ЧАРО ``None`` ИМКОНПАЗИР АСТ ***

    Образи ``backend`` танҳо папкаи ``backend/``-ро мебардорад (``context:
    ./backend`` дар ҳар ду compose-и лоиҳа). Яъне дар дохили контейнер
    ``docker-compose.yml``, ``infrastructure/nginx/nginx.conf`` ва
    ``frontend/**`` УМУМАН вуҷуд надоранд. Тестҳои матнии поён ҳамин файлҳоро
    мехонанд, бинобар ин онҳо танҳо дар checkout-и ПУРРА маъно доранд ва дар
    гейти контейнерӣ ОШКОРО ``skip`` мешаванд — беҳтар аз он ки бо
    ``FileNotFoundError`` сурх шаванд ё бадтар — хомӯшона «сабз» карда шаванд.
    Қабати ЗИНДА ба ҳеҷ файл ниёз надорад ва ҳарду ҷо кор мекунад.
    """
    base = Path(settings.BASE_DIR).resolve()
    for candidate in (base, *base.parents):
        if (candidate / "docker-compose.yml").exists() and (
            candidate / "infrastructure" / "nginx" / "nginx.conf"
        ).exists():
            return candidate
    return None


@pytest.fixture(scope="module")
def repo_root() -> Path:
    found = _find_repo_root()
    if found is None:
        pytest.skip(
            "checkout-и пурраи анбор дастрас нест (образи `backend` танҳо "
            "`backend/`-ро дар бар мегирад) — қабати МАТНИИ конфигуратсия "
            "гузаронда шуд; қабати ЗИНДА ҳамоно давид"
        )
    return found


@pytest.fixture(scope="module")
def nginx_conf(repo_root: Path) -> str:
    path = repo_root / "infrastructure" / "nginx" / "nginx.conf"
    assert path.exists(), f"конфигуратсияи nginx ёфт нашуд: {path}"
    return path.read_text(encoding="utf-8")


def _server_blocks(text: str) -> list[str]:
    """Матни ҳар ``server { … }``-и файл — тақсими содда, вале кофӣ.

    Файл ду блоки ``server`` дорад ва ҳарду дар сатҳи болоии файл сар
    мешаванд (``server {`` бе фосилаи пешин). Тақсим маҳз аз рӯи ҳамин
    аломат меравад: parser-и пурраи nginx барои ду блок арзиш надорад, вале
    саволи «алиас дар КАДОМ блок аст» бе тақсим ҷавоб намеёбад.
    """
    parts = re.split(r"(?m)^server\s*\{", text)
    return parts[1:]


def _location_body(text: str, header: str) -> str:
    """Бадани МАҲЗ ҳамон ``location``-и номбаршуда.

    Ҷустуҷӯи «сатр дар ягон ҷои файл» қасдан истифода намешавад: чунин санҷиш
    ҳатто ба ЭЗОҲи файл сабз мешуд. Ин ҷо аввал сарлавҳаи ``location`` ёфта
    мешавад ва баъд танҳо бадани он хонда мешавад.
    """
    match = re.search(re.escape(header) + r"\s*\{(?P<body>[^}]*)\}", text)
    assert match is not None, f"блоки `{header}` дар nginx.conf нест"
    return match.group("body")


# =============================================================================
# 1. Қабати ЗИНДА: nginx-и кор истода воқеан чӣ ҷавоб медиҳад
# =============================================================================
def _redirect_of(path: str) -> tuple[int, str]:
    """Як дархост БЕ пайгирии redirect — код ва сарлавҳаи ``Location``.

    ``path`` ҲАМЧУНОН КИ ҲАСТ фиристода мешавад: маҳз кодиронии он мавзӯи
    санҷиш аст, бинобар ин ҳеҷ normalize-и мизоҷ иҷозат дода намешавад.
    """

    class _NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args, **kwargs):  # type: ignore[no-untyped-def]
            return None

    opener = urllib.request.build_opener(_NoRedirect)
    try:
        response = opener.open(urllib.request.Request(NGINX_ORIGIN + path), timeout=5)
    except urllib.error.HTTPError as exc:
        return exc.code, exc.headers.get("Location") or ""
    except OSError as exc:  # DNS/refused — nginx дар ин муҳит нест
        pytest.skip(
            f"nginx дар `{NGINX_ORIGIN}` дастнорас аст ({exc}) — қабати ЗИНДА "
            "гузаронда шуд; танҳо санҷиши матнии конфигуратсия боқӣ монд"
        )
    return response.status, response.headers.get("Location") or ""


@pytest.fixture(scope="module")
def live_nginx() -> None:
    """Як дархости назоратӣ: агар nginx набошад, тамоми қабат skip мешавад."""
    _redirect_of("/healthz")


@pytest.mark.parametrize(
    ("requested", "expected_suffix"),
    [
        # Роҳи оддӣ — ҳамон чизе, ки истиноди спек ваъда медиҳад.
        ("/portal/dashboard", "/customer/dashboard"),
        # Query ЯК бор мечаспад, на ду бор.
        ("/portal/dashboard?tab=invoices", "/customer/dashboard?tab=invoices"),
        # *** МАҒЗИ ИН ФАЙЛ ***
        # `%3F` бояд `%3F` монад. Пештара он ба `?` кушода мешуд ва сегменти
        # РОҲ ба query табдил меёфт — маънои суроға иваз мешуд.
        ("/portal/a%3Fb=1", "/customer/a%3Fb=1"),
        ("/portal/a%3Fb=1?c=2", "/customer/a%3Fb=1?c=2"),
        # `%2F` як сегментро ба ду тақсим мекард.
        ("/portal/a%2Fb", "/customer/a%2Fb"),
        # Фосила ва аломати контролӣ — ҳарду кодиронидашуда мемонанд.
        ("/portal/x%20y", "/customer/x%20y"),
        ("/portal/x%0d", "/customer/x%0d"),
        # UTF-8: пештара байти хом ба сарлавҳа мерафт.
        ("/portal/%E2%9C%93", "/customer/%E2%9C%93"),
        # Роҳи бе боқимонда.
        ("/portal", "/customer/"),
        ("/portal/", "/customer/"),
        ("/portal?tab=invoices", "/customer/?tab=invoices"),
    ],
)
def test_the_live_alias_redirects_with_308_and_keeps_the_encoded_path(
    live_nginx: None, requested: str, expected_suffix: str
) -> None:
    """Дархости ВОҚЕӢ: 308 + роҳи КОДИРОНИДАШУДАИ бетағйир.

    Redirect-и «ҳамаро ба саҳифаи аввал» истинодро мекушт, ва redirect-и
    декодиронанда маънои роҳро иваз мекард. Ин ҷо ҳарду якбора баста мешаванд —
    аз рӯи ҷавоби худи nginx, на аз рӯи матни конфигуратсия.

    301/302 ин ҷо низ рад мешаванд: онҳо ба мизоҷ иҷозат медиҳанд, ки ``POST``
    -ро ба ``GET`` табдил диҳад ва маълумоти воридкардаи корбар хомӯшона
    мепарад. Портал форма дорад (вуруд, дархост, боркунӣ).
    """
    status, location = _redirect_of(requested)

    assert status == 308, (requested, status, location)
    assert location.endswith(expected_suffix), (requested, location)


def test_the_live_alias_never_puts_a_raw_control_character_in_the_header(
    live_nginx: None,
) -> None:
    """Ҳеҷ аломати хом дар ``Location`` — ҳатто агар вуруд онро талаб кунад.

    Ин ягона ҷои файл аст, ки вуруди КОРБАР ба сарлавҳаи ҷавоб мебарояд.
    Пештара `%0d` ба `\\r`-и хом кушода мешуд ва фосилаи кодиронидашуда ба
    фосилаи ҳақиқӣ.
    """
    for probe in ("/portal/x%0d", "/portal/x%0a", "/portal/x%20y", "/portal/a%3Fb"):
        _status, location = _redirect_of(probe)
        for raw in ("\r", "\n", " ", "\t"):
            assert raw not in location, (probe, repr(location))


def test_the_live_portal_ui_is_still_reachable_under_its_real_prefix(
    live_nginx: None,
) -> None:
    """Ҳадафи redirect воқеан вуҷуд дорад — вагарна alias ваъдаи вайрон аст.

    Бе ин санҷиш ҳамаи тестҳои болоӣ метавонистанд ба роҳи МАВҶУДНАБУДА
    ишора кунанд ва ҳамоно сабз бошанд.
    """
    status, _location = _redirect_of(f"{REAL_PREFIX}/login")
    assert status not in (404, 502, 503), status


def _follow(path: str, *, limit: int = 6) -> tuple[int, int, str]:
    """Занҷири redirect-ро ДАСТӢ пай мекунад: ``(код, шумораи hop, роҳи охир)``.

    `urllib`-и оддӣ redirect-ро худаш пай мекунад ва ҳалқаро танҳо пас аз
    ҳадди дохилии худ ҳамчун истиснои норавшан медиҳад. Ин ҷо ҳар қадам
    ошкоро шумурда мешавад, то тест бигӯяд «ҳалқа», на «хатои шабака».
    """
    current = path
    for hop in range(limit):
        status, location = _redirect_of(current)
        if status not in (301, 302, 307, 308):
            return status, hop, current
        current = location if location.startswith("/") else urllib.parse.urlparse(location).path
    return -1, limit, current


@pytest.mark.parametrize("base_path", ["/customer", "/platform"])
def test_the_app_root_of_a_basepath_app_is_not_a_redirect_loop(
    live_nginx: None, base_path: str
) -> None:
    """Саҳифаи РЕШАГИИ барномаи `basePath`-дор бояд кушода шавад.

    *** НУҚСИ ВОҚЕӢ, КИ ИН ТЕСТ ОНРО МЕБАНДАД (Phase 18, аудити ниҳоӣ) ***

    Дар nginx `location = /customer` ва `location = /platform` пештар
    `return 308 /customer/` (мувофиқан `/platform/`) буданд — то дархост ба
    `location /` наафтад ва dashboard-и кормандӣ кушода нашавад.

    Вале Next.js бо `basePath: "/customer"` роҳи КАНОНИРО БЕ слэши охир
    мешуморад ва `/customer/`-ро бо 308 ба `/customer` бармегардонад. Ду
    тараф ба ҳам зид буданд:

        nginx:  /customer  → 308 → /customer/
        Next:   /customer/ → 308 → /customer

    Натиҷа — ҳалқаи БЕОХИР. Ченкунӣ: `curl -L` 10 hop мезад ва боз 308
    мегирифт; браузер `ERR_TOO_MANY_REDIRECTS` медод.

    Камбудӣ моҳҳо ноаён монд, зеро роҳҳои АМИҚ (`/customer/login`) бенуқс
    кор мекарданд — мешикаст маҳз ҳамон URL-и решагӣ, ки ба корбар дода
    мешавад. Ҳалли ҳозира: роҳи дақиқ ПРОКСӢ мешавад, на redirect.

    Ҳарду шакл — бо слэш ва бе слэш — бояд ба ҳолати ниҳоӣ бирасанд.
    """
    for probe in (base_path, base_path + "/"):
        status, hops, final = _follow(probe)
        assert status != -1, (
            f"`{probe}` пас аз {hops} hop ҳанӯз redirect медиҳад (роҳи охир: {final}) — "
            "ҳалқаи redirect баргашт"
        )
        assert status == 200, (probe, status, final)


# =============================================================================
# 2. Қабати МАТНӢ: ҳамон қарорҳо дар худи конфигуратсия
# =============================================================================
@pytest.mark.parametrize("base_path", ["/customer", "/platform"])
def test_the_basepath_app_root_is_proxied_and_never_redirected(
    nginx_conf: str, base_path: str
) -> None:
    """`location = /customer` ва `location = /platform` бояд ПРОКСӢ кунанд.

    Қабати матнӣ маҳз он тағйиротро мебандад, ки қабати зинда онро танҳо
    ҳангоми боло будани стек мебинад: `return 308 <base_path>/` дар ин ду
    блок ҳалқаи беохирро БАРМЕГАРДОНАД (сабаб дар тести зинда шарҳ дода
    шудааст). `proxy_pass` ҳарду талабро иҷро мекунад — ба `location /`
    намеафтад ВА бо normalize-и слэши Next намеҷангад.
    """
    body = _location_body(nginx_conf, f"location = {base_path}")
    assert (
        "proxy_pass" in body
    ), f"`location = {base_path}` бояд proxy_pass дошта бошад, шуд: {body.strip()}"
    assert "return 308" not in body, (
        f"`location = {base_path}` боз ба redirect баргашт — ин ҳалқаи беохир месозад: "
        f"{body.strip()}"
    )


def test_the_bare_portal_path_redirects_with_308(nginx_conf: str) -> None:
    """``/portal`` (бе слэши охир) → ``/customer/``.

    Бе ин сатр ``http://host/portal`` ба ``location /`` меафтод ва dashboard-и
    КОРМАНДӢ кушода мешуд — маҳз ҳамон омехташавӣ, ки барои ``/customer`` ва
    ``/platform`` аллакай ҳал шудааст.
    """
    body = _location_body(nginx_conf, "location = /portal")
    assert "return 308" in body, f"`location = /portal` бояд 308 диҳад, шуд: {body.strip()}"
    assert "/customer/" in body, "`location = /portal` бояд ба /customer/ равона кунад"


def test_the_portal_prefix_builds_its_target_from_the_raw_request_uri(
    nginx_conf: str,
) -> None:
    """Боқимондаи роҳ аз ``$request_uri`` меояд, на аз ``$uri``.

    *** ЧАРО МАҲЗ ҲАМИН ФАРҚ ***
    ``$uri`` роҳи ДЕКОДИРОНИДАШУДА аст ва ``return`` қиматро аз нав кодирон
    намекунад. Ҳар кӯшиши баргаштан ба гурӯҳи ``location ~`` ҳамон нуқси
    `%3F` → `?`-ро зинда мекунад — ва он нуқс дар қабати матнӣ ноаён буд.
    """
    body = _location_body(nginx_conf, "location /portal/")
    assert "return 308" in body, f"қоидаи `/portal/` бояд 308 диҳад, шуд: {body.strip()}"
    assert "$portal_alias_target" in body, "ҳадаф бояд аз `map` гирифта шавад"

    # `map` маҳз аз матни ХОМ месозад.
    mapping = re.search(
        r"map\s+\$request_uri\s+\$portal_alias_target\s*\{(?P<body>[^}]*)\}", nginx_conf
    )
    assert mapping is not None, (
        "`map $request_uri $portal_alias_target { … }` дар nginx.conf нест — "
        "ҳадафи redirect бояд аз сатри ХОМи дархост сохта шавад"
    )
    assert "/customer/" in mapping.group("body")

    # Ҳадаф ҳеҷ гоҳ аз `$uri`/`$document_uri`-и декодиронидашуда сохта нашавад.
    assert not re.search(r"map\s+\$(document_)?uri\s+\$portal_alias_target", nginx_conf)


def test_no_portal_rule_captures_the_decoded_uri_again(nginx_conf: str) -> None:
    """Regression: ``location ~ ^/portal`` дигар набояд баргардад.

    Маҳз ҳамон шакл гурӯҳро аз ``$uri``-и декодиронидашуда мегирифт. Ҳар
    барқарорсозии он бе ин тест хомӯш мемонд, зеро тестҳои зиндаи болоӣ дар
    муҳити бе nginx skip мешаванд.
    """
    assert not re.search(r"location\s*~\*?\s*\^?/portal", nginx_conf), (
        "қоидаи regex-и `/portal` баргашт — он боқимондаи роҳро аз `$uri`-и "
        "ДЕКОДИРОНИДАШУДА мегирад ва маънои роҳро иваз мекунад"
    )


def test_no_portal_rule_uses_301_or_302(nginx_conf: str) -> None:
    """301/302 манъ: онҳо ``POST``-ро ба ``GET`` табдил дода метавонанд.

    Портал форма дорад (вуруд, дархост, боркунӣ). Мизоҷе, ки ``POST
    /portal/…``-ро бо 302 мегирад, метавонад онро ҳамчун ``GET`` такрор кунад —
    ва маълумоти воридкардаи корбар хомӯшона мепарад. 308 маҳз ҳаминро манъ
    мекунад.
    """
    portal_rules = re.findall(r"location[^\n{]*?/portal[^\n{]*\{(?P<body>[^}]*)\}", nginx_conf)
    assert portal_rules, "ҳеҷ қоидаи `/portal` ёфт нашуд"
    for body in portal_rules:
        assert "return 301" not in body, f"301 барои /portal манъ аст: {body.strip()}"
        assert "return 302" not in body, f"302 барои /portal манъ аст: {body.strip()}"
        assert "permanent" not in body, "`rewrite … permanent` 301 медиҳад, на 308"


# =============================================================================
# 3. Алиас маҳз дар ҳамон server-е, ки порталро мебардорад
# =============================================================================
def test_the_alias_lives_in_the_server_that_actually_serves_the_portal(
    nginx_conf: str,
) -> None:
    """Алиас бояд дар блоки ``server``-и ``/customer/`` бошад — на дар дигаре.

    Файл ду блоки ``server`` дорад: асосӣ (``default_server``, ки порталро
    proxy мекунад) ва блоки ЗЕРСОҲАҲО, ки танҳо сайти оммавиро медиҳад ва
    ``location /customer/`` УМУМАН надорад. Гузоштани alias дар блоки дуюм
    корбарро ба 404-и сайти оммавӣ мебурд — яъне номи нав ба ваъдаи вайрон
    табдил меёфт.
    """
    blocks = _server_blocks(nginx_conf)
    assert len(blocks) >= 2, "интизор ҳадди ақал ду блоки `server` буд"

    with_portal_ui = [block for block in blocks if "location /customer/" in block]
    with_alias = [block for block in blocks if "location = /portal" in block]

    assert len(with_portal_ui) == 1, "маҳз як блоки `server` порталро proxy мекунад"
    assert with_alias == with_portal_ui, (
        "alias-и `/portal` бояд маҳз дар ҳамон блоке бошад, ки `/customer/`-ро " "proxy мекунад"
    )


# =============================================================================
# 4. Фарзияи асосӣ: портал ҳанӯз дар `/customer` аст
# =============================================================================
def test_the_portal_app_still_lives_under_customer(repo_root: Path) -> None:
    """``basePath`` бетағйир мондааст — вагарна redirect ба акс кор мекунад."""
    config = repo_root / "frontend" / "apps" / "customer-portal" / "next.config.js"
    assert config.exists(), f"next.config.js-и портал ёфт нашуд: {config}"

    text = config.read_text(encoding="utf-8")
    assert f'basePath: "{REAL_PREFIX}"' in text, (
        f"портал дигар зери `{REAL_PREFIX}` нест — alias-и `{SPEC_PREFIX}` "
        "акнун ба роҳи мавҷуднабуда мебарад"
    )


def test_the_container_healthcheck_still_targets_the_real_prefix(repo_root: Path) -> None:
    """Healthcheck-и ХУДИ ``frontend-customer`` ба ``/customer/login`` баста аст.

    Маҳз ин сатр сабаби асосии «``basePath``-ро даст нарасон» аст: тағйири
    префикс бе ҳамзамон тағйири healthcheck контейнерро абадӣ ``unhealthy``
    мегузорад ва тамоми стек боло намеояд.

    *** ЧАРО YAML, НА ҶУСТУҶӮИ САТР ***
    Нусхаи пештараи ин тест ``"/customer/login" in <тамоми файл>``-ро месанҷид.
    Чунин санҷиш ҳатто он вақт сабз мемонд, ки healthcheck тамоман нест карда
    шавад ва ҳамон сатр танҳо дар ЭЗОҲ бимонад — яъне вай ҳеҷ чизро нигоҳ
    намедошт. Ин ҷо худи майдони ``healthcheck.test``-и хидмат хонда мешавад.
    """
    compose = yaml.safe_load((repo_root / "docker-compose.yml").read_text(encoding="utf-8"))
    service = compose["services"]["frontend-customer"]

    probe = service["healthcheck"]["test"]
    probe_text = " ".join(probe) if isinstance(probe, list) else str(probe)
    assert f"{REAL_PREFIX}/login" in probe_text, (
        "healthcheck-и `frontend-customer` дигар ба `/customer/login` ишора "
        f"намекунад — ҳамоҳангии redirect ва контейнер шикаст: {probe_text}"
    )
