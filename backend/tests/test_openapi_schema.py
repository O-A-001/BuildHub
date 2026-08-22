"""Санҷиши схемаи OpenAPI: ҳама APIView-ҳо бояд serializer-и ошкоро дошта бошанд.

Ин тестҳо регрессияро пешгирӣ мекунанд: агар касе endpoint-и нав бе
``@extend_schema(request=..., responses=...)`` илова кунад, drf-spectacular боз
хатои "unable to guess serializer" медиҳад ва тест меафтад.
"""

from __future__ import annotations

import contextlib
import io
import re

import pytest
from django.core.management import call_command

pytestmark = [pytest.mark.django_db, pytest.mark.api]

LOGIN = "/api/v1/auth/login/"
ME = "/api/v1/auth/me/"
COMPANIES = "/api/v1/auth/companies/"

# Ҳамаи endpoint-ҳои authentication, ки қаблан аз схема партофта мешуданд.
AUTH_PATHS = [
    "/api/v1/auth/login/",
    "/api/v1/auth/refresh/",
    "/api/v1/auth/logout/",
    "/api/v1/auth/logout-all/",
    "/api/v1/auth/me/",
    "/api/v1/auth/companies/",
    "/api/v1/auth/select-company/",
    "/api/v1/auth/password/change/",
    "/api/v1/auth/2fa/setup/",
    "/api/v1/auth/2fa/confirm/",
    "/api/v1/auth/2fa/disable/",
    "/api/v1/auth/otp/request/",
    "/api/v1/auth/otp/verify/",
]


def _generate_schema() -> tuple[dict, str]:
    """Схемаро тавассути management command месозад ва stderr-ро бармегардонад."""
    import yaml

    stdout, stderr = io.StringIO(), io.StringIO()
    # drf-spectacular огоҳиҳоро мустақиман ба sys.stderr менависад.
    with contextlib.redirect_stderr(stderr):
        call_command("spectacular", "--validate", "--format", "openapi", stdout=stdout)
    return yaml.safe_load(stdout.getvalue()), stderr.getvalue()


@pytest.fixture(scope="module")
def schema_and_stderr():
    return _generate_schema()


def _resolve(schema: dict, node: dict) -> dict:
    """`$ref`-ро то компоненти воқеӣ пайгирӣ мекунад."""
    while "$ref" in node:
        name = node["$ref"].rsplit("/", 1)[-1]
        node = schema["components"]["schemas"][name]
    return node


def _response_schema(schema: dict, path: str, method: str, code: str) -> dict:
    content = schema["paths"][path][method]["responses"][code]["content"]
    return _resolve(schema, content["application/json"]["schema"])


def test_no_unable_to_guess_serializer_errors(schema_and_stderr):
    """Ҳеҷ як view набояд хатои "unable to guess serializer" диҳад."""
    _schema, stderr = schema_and_stderr
    offending = [line for line in stderr.splitlines() if "unable to guess" in line]
    assert offending == [], "\n".join(offending)
    # drf-spectacular ҳар хаторо ҳамчун сатри алоҳида чоп мекунад ва хулосаро
    # ТАНҲО ҳангоми мавҷуд будани ҳадди ақал як огоҳӣ/хато мебарорад. Ҳоло
    # схема тоза тавлид мешавад, бинобар ин stderr метавонад холӣ бошад —
    # санҷиш ба сатрҳои хато такя мекунад, на ба мавҷудияти хулоса.
    errors = [line for line in stderr.splitlines() if ": Error " in line]
    assert errors == [], "\n".join(errors)
    if "Schema generation summary" in stderr:
        assert "Errors:   0" in stderr, stderr


def test_schema_generates_without_any_warning(schema_and_stderr):
    """Схема бояд БЕ ягон огоҳӣ тавлид шавад.

    drf-spectacular ҳангоми мавҷуд будани ҳадди ақал як огоҳӣ хулосаи
    "Schema generation summary" мебарорад. Набудани он = 0 огоҳӣ. Ин тест
    регрессияро мегирад: ҳар модели наве, ки маҷмӯи choice-и нав меорад, ё ҳар
    ``SerializerMethodField``-и бе type hint дарҳол дида мешавад.
    """
    _schema, stderr = schema_and_stderr
    offending = [line for line in stderr.splitlines() if "Warning" in line]
    assert offending == [], "\n".join(offending)
    assert "Warnings:" not in stderr, stderr


def test_enum_components_have_meaningful_names(schema_and_stderr):
    """Ҳеҷ компоненти enum набояд номи хэшдори тавлидшуда дошта бошад.

    Ҳангоми бархӯрд drf-spectacular номи ``Status154Enum``-барин месозад — се
    аломати hex пеш аз суффикси ``Enum``. Чунин ном барои client-и тавлидшуда
    бемаъно ва ноустувор аст, бинобар ин мамнӯъ мешуморем.
    """
    schema, _stderr = schema_and_stderr
    # ``prop_hash[:3].capitalize()`` -> як hex-и калон ва ду hex-и хурд.
    hashed = re.compile(r"[0-9A-F][0-9a-f]{2}Enum$")
    components = schema["components"]["schemas"]
    offending = sorted(
        name
        for name, body in components.items()
        if isinstance(body, dict) and "enum" in body and hashed.search(name)
    )
    assert offending == [], f"номҳои хэшдори enum: {offending}"


def test_allowed_action_item_component_is_shared(schema_and_stderr):
    """``AllowedActionItem`` бояд ЯГОНА компонент бошад ва ҳама ба он ишора кунанд.

    Пештар чор синфи ҳамноми ҷудогона мавҷуд буд ва drf-spectacular огоҳии
    "components with identical names" медод.
    """
    schema, _stderr = schema_and_stderr
    components = schema["components"]["schemas"]
    assert "AllowedActionItem" in components
    duplicates = [
        n for n in components if n.startswith("AllowedActionItem") and n != "AllowedActionItem"
    ]
    assert duplicates == [], duplicates
    assert set(components["AllowedActionItem"]["properties"]) == {
        "action",
        "requires_reason",
        "required_permission",
    }


# Сарҳадҳои SINGLETON: GET дар URL-и КОЛЛЕКСИЯ як объекти ҲАМВОР медиҳад,
# зеро клиент ID-и сатри ягонаро пешакӣ намедонад.
#
# 【ХАТОИ ВОҚЕӢ, КИ ИН РӮЙХАТ МЕБАНДАД】Схема барои ҳамаи онҳо
# `PaginatedXList` + параметрҳои `page`/`page_size` эълон мекард, дар ҳоле ки
# ҷавоби зинда объекти ҳамвор буд. Ҳар мизоҷи аз схема ТАВЛИДШУДА маҳз дар ин
# ҷо мешикаст. Сабаб: `AutoSchema._is_list_view()` қарорро аз рӯи НОМИ амал
# мегирад, ва router GET-и коллексияро ҳамеша ба `list` мебандад — бинобар ин
# `@extend_schema(responses=…)` ин корро ислоҳ карда наметавонист.
#
# Сарҳади нави singleton ба ин ҷо илова карда мешавад.
SINGLETON_PATHS = (
    "/api/v1/customers/handover-policy/",
    "/api/v1/procurement/settings/",
    "/api/v1/finance/settings/",
)


def test_singleton_endpoints_are_not_documented_as_paginated_lists(schema_and_stderr):
    schema, _stderr = schema_and_stderr
    for path in SINGLETON_PATHS:
        operation = schema["paths"][path]["get"]
        declared = operation["responses"]["200"]["content"]["application/json"]["schema"]
        name = declared.get("$ref", "").rsplit("/", 1)[-1]

        assert declared.get("type") != "array", f"GET {path} ҳамчун массив эълон шуд"
        assert not name.startswith("Paginated"), f"GET {path} конверти саҳифабандӣ эълон кард"

        body = _resolve(schema, declared)
        assert body.get("properties"), f"GET {path} схемаи объект надорад"
        assert "results" not in body["properties"], f"GET {path} калиди `results` эълон кард"

        params = {q["name"] for q in operation.get("parameters", [])}
        assert not params & {"page", "page_size"}, f"GET {path} параметрҳои саҳифабандӣ дорад"


def test_all_auth_endpoints_are_present_in_schema(schema_and_stderr):
    """Ҳамаи 13 endpoint-и authentication бояд дар схема ҳуҷҷатгузорӣ шаванд."""
    schema, _stderr = schema_and_stderr
    missing = [p for p in AUTH_PATHS if p not in schema["paths"]]
    assert missing == [], f"endpoint-ҳои ҳуҷҷатнашуда: {missing}"


def test_auth_endpoints_declare_concrete_response_bodies(schema_and_stderr):
    """Ҳар як ҷавоби 200 бояд схемаи мушаххас (на объекти холӣ) дошта бошад."""
    schema, _stderr = schema_and_stderr
    for path in AUTH_PATHS:
        for method, operation in schema["paths"][path].items():
            responses = operation["responses"]
            if "204" in responses:  # logout -> бе бадана
                assert "content" not in responses["204"]
                continue
            body = _resolve(schema, responses["200"]["content"]["application/json"]["schema"])
            assert body.get("properties"), f"{method.upper()} {path} схемаи ҷавоб надорад"


def test_login_response_schema_matches_runtime_payload(schema_and_stderr, api, make_user, password):
    """Калидҳои воқеии ҷавоби login бояд бо ҳуҷҷат мувофиқ бошанд."""
    schema, _stderr = schema_and_stderr
    make_user("schema-owner@example.com")
    resp = api.post(
        LOGIN, {"identifier": "schema-owner@example.com", "password": password}, format="json"
    )
    assert resp.status_code == 200

    documented = set(_response_schema(schema, LOGIN, "post", "200")["properties"])
    assert set(resp.json()) == documented


def test_me_and_companies_response_schema_match_runtime_payload(
    schema_and_stderr, make_company, auth_client
):
    """Ҷавобҳои /me/ ва /companies/ бояд бо схемаи эълоншуда мувофиқ бошанд."""
    schema, _stderr = schema_and_stderr
    company, owner, _membership = make_company()
    client = auth_client(owner, company)

    me = client.get(ME)
    assert me.status_code == 200
    assert set(me.json()) == set(_response_schema(schema, ME, "get", "200")["properties"])

    companies = client.get(COMPANIES)
    assert companies.status_code == 200
    assert set(companies.json()) == set(
        _response_schema(schema, COMPANIES, "get", "200")["properties"]
    )

    # Шакли элементи ширкат низ бояд дақиқ бошад.
    item_schema = _resolve(
        schema, _response_schema(schema, COMPANIES, "get", "200")["properties"]["results"]["items"]
    )
    assert set(companies.json()["results"][0]) == set(item_schema["properties"])
