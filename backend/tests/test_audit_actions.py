"""Реестри амалҳои аудит, сарҳади каталог ва мувофиқати он бо луғати i18n.

*** ЧОР КАФОЛАТИ ҶУДО ***

1. **Реестр сохтори ЯГОНА дорад.** Ҳар код ``<объект>.<феъл>`` аст ва порчаи
   ОХИРИН феъл; такрори код ҳангоми import мемирад, на дар браузер.
2. **Реестр аз худи КОД ақиб намемонад.** Тест сарчашмаи backend-ро мехонад,
   ҳамаи даъватҳои ``audit.record`` -ро мебарорад (собитҳои ``ENTITY`` ҳал
   мешаванд) ва ҳар кодеро, ки реестр надорад, ошкор мекунад. Бе ин гейт
   рӯйдоди нави домен хомӯшона ба гурӯҳи «номаълум» меафтод.
3. **Коди номаълум ОГОҲӢ аст, на хато.** 56 ҷои код феълро дар вақти ИҶРО аз
   ``status``/``decision`` месозад; реестре, ки чунин кодро мепартояд, аудити
   амали воқеиро вайрон мекард.
4. **Луғати i18n аз реестр ақиб намемонад.** Ҳар объект/феъл/модул бояд дар
   ҳар СЕ забон матн дошта бошад. Ин ҷои ЯГОНАест, ки ду тарафи сарҳадро
   муқоиса мекунад — файли TS ҳамчун МАТН хонда мешавад, бе Node.

Ҳар гурӯҳ КОНТРОЛИ МАНФӢ дорад: тасдиқе, ки нишон медиҳад гейт воқеан ҷудо
мекунад ва на ҳамеша сабз аст.
"""

from __future__ import annotations

import ast
import json
import re
from pathlib import Path

import pytest

from apps.audit import actions as registry
from apps.audit.models import AuditEvent
from apps.audit.services_actions import action_options

pytestmark = [pytest.mark.django_db]

ACTIONS_URL = "/api/v1/audit-events/actions/"
AUDIT_URL = "/api/v1/audit-events/"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
APPS_ROOT = BACKEND_ROOT / "apps"
I18N_ROOT = BACKEND_ROOT.parent / "frontend" / "packages" / "i18n" / "src" / "audit"


# =============================================================================
# Ёварон
# =============================================================================
def _module_string_constants(tree: ast.Module) -> dict[str, str]:
    """Собитҳои матнии САТҲИ МОДУЛ — ``ENTITY = "crm_contact"`` ва монанди он.

    Аксари даъватҳои ``audit.record`` кодро аз ҳамин собитҳо месозанд
    (``f"{ENTITY}.created"``). Бе ҳалли онҳо тест ҳамагӣ 149 коди литералиро
    медид, дар ҳоле ки сарчашма 300-ро эълон мекунад.
    """
    constants: dict[str, str] = {}
    for node in tree.body:
        targets = node.targets if isinstance(node, ast.Assign) else []
        if isinstance(node, ast.AnnAssign):
            targets = [node.target]
        value = getattr(node, "value", None)
        if isinstance(value, ast.Constant) and isinstance(value.value, str):
            for target in targets:
                if isinstance(target, ast.Name):
                    constants[target.id] = value.value
    return constants


def _resolve(node: ast.AST, constants: dict[str, str]) -> str | None:
    """Матни коди амал, агар онро СТАТИКӢ ҳисоб кардан мумкин бошад.

    ``None`` маънои «дар вақти иҷро сохта мешавад» дорад — ҳамон 56 ҷой, ки
    феълро аз ``status``/``decision`` мегиранд. Онҳо гейт НАМЕШАВАНД; маҳз
    барои онҳо fallback вуҷуд дорад.
    """
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return node.value
    if isinstance(node, ast.Name):
        return constants.get(node.id)
    if isinstance(node, ast.JoinedStr):
        parts: list[str] = []
        for value in node.values:
            if isinstance(value, ast.Constant):
                parts.append(str(value.value))
                continue
            if not isinstance(value, ast.FormattedValue):
                return None
            resolved = _resolve(value.value, constants)
            if resolved is None:
                return None
            parts.append(resolved)
        return "".join(parts)
    return None


def recorded_action_codes() -> set[str]:
    """Ҳамаи кодҳои ``audit.record``, ки статикӣ ҳисоб мешаванд."""
    found: set[str] = set()
    for path in APPS_ROOT.rglob("*.py"):
        if "migrations" in path.parts or "__pycache__" in path.parts:
            continue
        try:
            tree = ast.parse(path.read_text(encoding="utf-8"))
        except SyntaxError:  # pragma: no cover — файли вайрон дар CI намемонад
            continue
        constants = _module_string_constants(tree)
        for node in ast.walk(tree):
            if not isinstance(node, ast.Call):
                continue
            func = node.func
            name = func.attr if isinstance(func, ast.Attribute) else getattr(func, "id", None)
            if name != "record":
                continue
            keywords = {kw.arg: kw.value for kw in node.keywords}
            target = node.args[0] if node.args else keywords.get("action")
            if target is None:
                continue
            code = _resolve(target, constants)
            # Даъвати ``record`` -и домени дигар (масалан ``paginator.record``)
            # шакли коди аудитро надорад — нуқта ва фосила онро ҷудо мекунанд.
            if code and "." in code and " " not in code:
                found.add(code)
    return found


def i18n_keys(filename: str, prefix: str) -> dict[str, set[str]]:
    """Калидҳои як файли луғати TS — барои ҲАР забон алоҳида.

    Файл ҳамчун МАТН хонда мешавад, бе Node ва бе транспилятор: тест набояд ба
    занҷири сохти frontend вобаста бошад, вагарна он дар CI-и backend хомӯшона
    мепарид ва луғати нопурра мегузашт.
    """
    source = (I18N_ROOT / filename).read_text(encoding="utf-8")
    result: dict[str, set[str]] = {}
    for locale in ("tg", "ru", "en"):
        block = re.search(rf"^  {locale}: \{{$(.*?)^  \}},$", source, re.S | re.M)
        assert block is not None, f"{filename}: блоки забони «{locale}» ёфт нашуд"
        keys = set(re.findall(r'^\s*"([^"]+)":', block.group(1), re.M))
        assert keys, f"{filename}: забони «{locale}» холӣ аст"
        result[locale] = {key[len(prefix) :] for key in keys if key.startswith(prefix)}
    return result


def event(company, action: str, **extra) -> AuditEvent:
    return AuditEvent.objects.create(company=company, action=action, **extra)


# =============================================================================
# 1. Сохти реестр
# =============================================================================
def test_every_code_splits_into_object_and_verb():
    """Ягон код бе феъл намемонад ва ҳар ду ҷузъ дар реестр эълон шудаанд."""
    broken = [
        item.code
        for item in registry.AUDIT_ACTIONS
        if registry.split_action(item.code) != (item.object, item.verb) or item.verb == ""
    ]
    assert broken == []


def test_three_part_codes_keep_the_last_segment_as_the_verb():
    """``code.split(".")`` маҳз ин 15 кодро нодуруст тақсим мекард."""
    assert registry.split_action("integration.webhook.create") == ("integration.webhook", "create")
    assert registry.split_action("public_site.inquiry.created") == (
        "public_site.inquiry",
        "created",
    )
    # КОНТРОЛИ МАНФӢ: тақсими соддалавҳона объекти нодуруст медод.
    assert "integration.webhook.create".split(".")[0] != "integration.webhook"


def test_a_code_without_a_dot_has_no_verb_and_does_not_raise():
    assert registry.split_action("standalone") == ("standalone", "")


def test_label_keys_are_derived_from_the_code_never_typed_by_hand():
    """Ҳамон қарордоди ``documents/registry.py`` — калид аз рӯи ҚОИДА."""
    item = registry.ACTION_INDEX["crm_contact.created"]
    assert item.label_key == "audit.action.crm_contact.created"
    assert item.object_key == "audit.object.crm_contact"
    assert item.verb_key == "audit.verb.created"


def test_registry_size_is_anchored():
    """Ҳаҷм лангар аст: кӯтоҳшавии тасодуфӣ бояд ошкор бошад.

    533/207 → 534/208: ``stock_movement.transferred`` бо феъли нави
    ``transferred`` илова шуд (§9-F — интиқоли анбор ба анбор ҳеҷ сатри
    аудит намесохт).

    534/208 → 535/209: ``customer.invite_delivery_failed``. Мактуби даъват
    ПАС аз commit меравад, бинобар ин ҷавоби ``invite/`` ҳамеша ``200`` аст
    ва дар бораи таҳвил чизе гуфта наметавонад; нокомӣ танҳо дар журнали
    хидматӣ мемонд ва ба худи ширкат намерасид.

    535/159 → 538/160: объекти НАВи ``construction_role_assignment`` бо се
    феъли АЛЛАКАЙ мавҷуд (``created``/``removed``/``updated``) — барои ҳамин
    ``ACTION_VERBS`` ҳамон 209 мемонад. Ин сатрҳо то ҳол ҳеҷ гоҳ навишта
    намешуданд, зеро ``ConstructionRoleAssignment`` умуман API надошт:
    таъинот танҳо аз ``manage.py shell`` сохта мешуд ва журнал ҳеҷ пайраҳа
    надошт, гарчанде маҳз ҳамон ҷадвал доираи лоиҳаи ҳашт доменро муайян
    мекунад. Ҳамтои frontend — ``EXPECTED_SIZES.objects`` дар
    ``frontend/packages/i18n/src/audit/__tests__/parity.test.ts``; ин ду
    рақам бояд ҲАМЕША якҷоя ҳаракат кунанд.

    Лангар маҳз барои он вуҷуд дорад, ки чунин илова ҚАСДАН ва бо ҳуҷҷат
    бошад, на хомӯшона.
    """
    assert len(registry.AUDIT_ACTIONS) == 538
    assert len(registry.ACTION_OBJECTS) == 160
    assert len(registry.ACTION_VERBS) == 209
    assert len(registry.ACTION_MODULES) == 16
    # КОНТРОЛИ МАНФӢ: индекс ҳамон қадар банд дорад, яъне такрор нест.
    assert len(registry.ACTION_INDEX) == len(registry.AUDIT_ACTIONS)


def test_a_duplicate_code_kills_the_registry_at_import_time():
    """КОНТРОЛИ МАНФӢ барои ``_build``."""
    original = registry._REGISTRY
    try:
        registry._REGISTRY = (
            ("access", (("auth", ("login",)),)),
            ("crm", (("auth", ("login",)),)),
        )
        with pytest.raises(RuntimeError, match="auth.login"):
            registry._build()
    finally:
        registry._REGISTRY = original


def test_an_object_without_verbs_kills_the_registry_at_import_time():
    original = registry._REGISTRY
    try:
        registry._REGISTRY = (("access", (("auth", ()),)),)
        with pytest.raises(RuntimeError, match="auth"):
            registry._build()
    finally:
        registry._REGISTRY = original


# =============================================================================
# 2. Реестр аз худи КОД ақиб намемонад
# =============================================================================
def test_every_statically_resolvable_record_call_is_in_the_registry():
    """Гейти дрейф: коди нави домен бояд ба реестр илова шавад."""
    codes = recorded_action_codes()
    # Худи гейт бояд чизе бинад — вагарна тест ҳамеша сабз мешуд.
    assert len(codes) > 250
    assert registry.unknown_actions(codes) == ()


def test_the_drift_gate_actually_separates():
    """КОНТРОЛИ МАНФӢ: коди сохта бояд ҳамчун номаълум бароварда шавад."""
    assert registry.unknown_actions(["crm_contact.created", "zzz_widget.exploded"]) == (
        "zzz_widget.exploded",
    )


# =============================================================================
# 3. Коди номаълум — ОГОҲӢ, на хато
# =============================================================================
def test_an_unknown_code_is_described_not_rejected():
    described = registry.describe_action("zzz_widget.exploded")
    assert described.module == registry.UNKNOWN_MODULE
    assert described.object == "zzz_widget"
    assert described.verb == "exploded"
    assert described.label_key == "audit.action.zzz_widget.exploded"
    assert registry.is_known_action("zzz_widget.exploded") is False


def test_unknown_actions_is_stable_and_never_raises():
    assert registry.unknown_actions([]) == ()
    assert registry.unknown_actions(["b.x", "a.y", "b.x"]) == ("a.y", "b.x")


# =============================================================================
# 4. Луғати i18n аз реестр ақиб намемонад
# =============================================================================
def test_every_object_has_text_in_all_three_locales():
    keys = i18n_keys("objects.ts", "audit.object.")
    for locale, codes in keys.items():
        assert registry.ACTION_OBJECTS - codes == set(), f"{locale}: объекти бе матн"
        assert codes - registry.ACTION_OBJECTS == set(), f"{locale}: объекти зиёдатӣ"


def test_every_verb_has_text_in_all_three_locales():
    keys = i18n_keys("verbs.ts", "audit.verb.")
    for locale, codes in keys.items():
        assert registry.ACTION_VERBS - codes == set(), f"{locale}: феъли бе матн"
        assert codes - registry.ACTION_VERBS == set(), f"{locale}: феъли зиёдатӣ"


def test_every_module_has_text_including_the_unknown_group():
    keys = i18n_keys("modules.ts", "audit.module.")
    expected = set(registry.ACTION_MODULES) | {registry.UNKNOWN_MODULE}
    for locale, codes in keys.items():
        assert codes == expected, f"{locale}: рӯйхати модулҳо фарқ мекунад"


def test_the_full_phrase_layer_only_names_codes_that_exist():
    """Ибораи пурра барои коди мавҷуднабуда матни мурда мебуд."""
    keys = i18n_keys("actions.ts", "audit.action.")
    for locale, codes in keys.items():
        assert codes - registry.KNOWN_ACTION_CODES == set(), f"{locale}: коди номавҷуд"
        # Қабати 1 ҚАСДАН нопурра аст — вагарна fallback ҳеҷ гоҳ санҷида намешуд.
        assert len(codes) < len(registry.KNOWN_ACTION_CODES)


def test_the_i18n_gate_actually_separates():
    """КОНТРОЛИ МАНФӢ: файли нопурра бояд гейтро сӯзонад."""
    keys = i18n_keys("verbs.ts", "audit.verb.")
    shrunk = keys["ru"] - {"created"}
    assert registry.ACTION_VERBS - shrunk == {"created"}


# =============================================================================
# 5. Сарҳади каталог
# =============================================================================
def test_the_catalog_lists_only_the_codes_this_company_actually_has(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    other, _other_owner, _ = make_company("Beta", slug="beta")
    event(company, "crm_contact.created")
    event(company, "crm_contact.created")
    event(company, "unit.archived")
    event(other, "supplier.created")

    rows = auth_client(owner, company).get(ACTIONS_URL).json()
    by_code = {row["code"]: row for row in rows}

    assert by_code["crm_contact.created"]["count"] == 2
    assert by_code["unit.archived"]["count"] == 1
    # Сатри ширкати ДИГАР ин ҷо намеояд — ҳамон дарвозаи tenant.
    assert "supplier.created" not in by_code
    # `audit.viewed` -и худи ин дархост низ ин ҷо нест: каталог сабт намешавад.
    assert "audit.viewed" not in by_code


def test_the_catalog_carries_translation_keys_not_text(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    event(company, "crm_contact.created")

    row = next(
        item
        for item in auth_client(owner, company).get(ACTIONS_URL).json()
        if item["code"] == "crm_contact.created"
    )
    assert row == {
        "code": "crm_contact.created",
        "label_key": "audit.action.crm_contact.created",
        "object_key": "audit.object.crm_contact",
        "verb_key": "audit.verb.created",
        "module": "crm",
        "module_label_key": "audit.module.crm",
        "known": True,
        "count": 1,
    }


def test_a_code_outside_the_registry_is_still_listed(make_company, auth_client):
    """Пинҳон кардани он маънои пинҳон кардани рӯйдоди ВОҚЕИРО дошт."""
    company, owner, _ = make_company("Acme", slug="acme")
    event(company, "zzz_widget.exploded")

    rows = auth_client(owner, company).get(ACTIONS_URL).json()
    row = next(item for item in rows if item["code"] == "zzz_widget.exploded")
    assert row["known"] is False
    assert row["module"] == registry.UNKNOWN_MODULE
    assert row["module_label_key"] == "audit.module.unknown"


def test_unknown_codes_sort_after_every_known_module(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    event(company, "zzz_widget.exploded")
    event(company, "crm_contact.created")
    event(company, "auth.login")

    codes = [row["code"] for row in auth_client(owner, company).get(ACTIONS_URL).json()]
    assert codes.index("auth.login") < codes.index("crm_contact.created")
    assert codes[-1] == "zzz_widget.exploded"


def test_the_catalog_needs_the_same_permission_as_the_log(
    make_company, auth_client, make_user, api
):
    """Ҳамон дарвозаи ``audit.view`` ва ҳамон дарвозаи tenant."""
    company, _owner, _ = make_company("Acme", slug="acme")
    outsider = make_user()
    # Корбари бегона бо ҳамон ширкат — дарвозаи иҷозат.
    assert auth_client(outsider, company).get(ACTIONS_URL).status_code in (403, 404)
    # Умуман бе токен.
    assert api.get(ACTIONS_URL).status_code in (401, 403)


def test_the_catalog_value_is_the_canonical_code_the_filter_accepts(make_company, auth_client):
    """Ҳалқаи пурра: қимати каталог → филтр → сатрҳо.

    Маҳз ин чиз пеш аз ин нашикаст: филтр мутобиқати ДАҚИҚ мекунад ва майдони
    матни озод ба оператор имкони хатои имло медод.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    event(company, "crm_contact.created")
    event(company, "crm_contact.created")
    client = auth_client(owner, company)

    code = next(
        row["code"]
        for row in client.get(ACTIONS_URL).json()
        if row["code"] == "crm_contact.created"
    )
    assert client.get(AUDIT_URL, {"action": code}).json()["count"] == 2
    # КОНТРОЛИ МАНФӢ: маҳз ҳамон се шакли нодурусти ченшуда.
    assert client.get(AUDIT_URL, {"action": "crm_contact"}).json()["count"] == 0
    assert client.get(AUDIT_URL, {"action": "CRM_CONTACT.CREATED"}).json()["count"] == 0


def test_the_catalog_is_not_paginated(make_company, auth_client):
    """``<select>`` саҳифаи дуюм надорад — рӯйхати нопурра филтри нопурра аст."""
    company, owner, _ = make_company("Acme", slug="acme")
    for index in range(60):
        event(company, f"unit.bulk_{index}")

    payload = auth_client(owner, company).get(ACTIONS_URL).json()
    assert isinstance(payload, list)
    # `provision_company` худаш як сатр месозад, аз ин рӯ ҳамаи 60 код ҷудо
    # шумурда мешаванд: гейт «ҳеҷ сатр бурида нашуд» аст, на «маҳз 60».
    listed = {row["code"] for row in payload}
    assert {f"unit.bulk_{index}" for index in range(60)} <= listed


def test_action_options_ignores_a_blank_action(make_company):
    """Сатри холӣ ба филтр гузошта шавад, ҳамаи сатрҳоро мебурид."""
    company, _owner, _ = make_company("Acme", slug="acme")
    AuditEvent.objects.create(company=company, action="")
    event(company, "crm_contact.created")

    codes = [row["code"] for row in action_options(AuditEvent.objects.filter(company=company))]
    assert "" not in codes
    assert "crm_contact.created" in codes
    # КОНТРОЛИ МАНФӢ: сатри холӣ дар пойгоҳ ВОҚЕАН ҳаст — гейт онро мебурад.
    assert AuditEvent.objects.filter(company=company, action="").exists()


# =============================================================================
# 6. Каталоги сатҳи ПЛАТФОРМА
# =============================================================================
def test_the_platform_catalog_reads_the_same_rows_as_the_platform_log(make_user):
    """Ду таърифи queryset филтри «холӣ»-и бесабаб медод."""
    from tests import test_platform_admin as fx

    admin, _membership = fx.make_platform_user(make_user)
    client = fx.platform_client(admin)
    AuditEvent.objects.create(company=None, action="platform.login")

    rows = client.get("/api/v1/platform/audit/actions/").json()
    catalog = {row["code"] for row in rows}
    log = {row["action"] for row in client.get("/api/v1/platform/audit/").json()["results"]}
    assert log - catalog == set()
    assert "platform.login" in catalog


def test_the_platform_catalog_needs_the_platform_gate(api):
    assert api.get("/api/v1/platform/audit/actions/").status_code in (401, 403)


# =============================================================================
# 7. Сарҳад қимати каноникиро ТАҒЙИР НАМЕДИҲАД
# =============================================================================
def test_the_stored_action_is_never_rewritten(make_company, auth_client):
    """DB, API ва филтр бетағйир мемонанд — танҳо ТАМҒА тарҷума мешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    event(company, "crm_contact.created")

    stored = AuditEvent.objects.get(company=company, action="crm_contact.created")
    assert stored.action == "crm_contact.created"

    body = auth_client(owner, company).get(AUDIT_URL).json()
    row = next(item for item in body["results"] if item["action"] == "crm_contact.created")
    # Дар ҷавоб ҳеҷ майдони «тамға» нест: забон қарори frontend аст.
    assert "label" not in row
    assert "label_key" not in row
    assert json.dumps(row["action"]) == '"crm_contact.created"'
