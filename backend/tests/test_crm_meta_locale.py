"""``/crm/meta/*`` — барчаспҳо бояд ба ЗАБОНИ корбар бошанд.

**Камбудие, ки ин файл мебандад.** ``apps.crm.meta.LABELS`` ҷадвали тарҷумаи
ТАНҲО тоҷикӣ буд, бе ҳеҷ ченаки забон. Корбари русӣ ё англисӣ дар ТАМОМИ
модули CRM «Нав / Таъиншуда / Тамос гирифта шуд» мебинад — дар филтр, дар
ҷадвал, дар форма ва дар timeline. Frontend инро ислоҳ карда наметавонад:
қоидаи эълоншудаи ``types/src/crm/common.ts`` мегӯяд, ки enum-ҳои CRM маҳз аз
``/crm/meta/*`` меоянд ва дар клиент hardcode намешаванд (барои ҳамин CRM
``contract.test.ts`` надорад). Яъне ягона ҷои ислоҳ ҳамин endpoint аст.

**Ҷони ин маҷмӯа** тести ``..._are_different_per_locale`` аст: ҳамаи тестҳои
дигар метавонанд бо ҷадвали ТАКРОРшуда (се нусхаи тоҷикӣ) сабз шаванд, ин як
не.

**Чаро тестҳо ҳам ``value`` ва ҳам ``label``-ро мебинанд.** Локал бояд ТАНҲО ба
матн таъсир кунад. Агар рӯзе тарҷума ба ``value`` ё ба ТАРТИБи он даст расонад,
филтри захирашудаи корбар ва ``<select>``-и форма пас аз иваз кардани забон
мешикастанд — ва ин камбудӣ на дар ин ҷо, балки дар production дида мешуд.
"""

from __future__ import annotations

import pytest

from apps.common import locale as common_locale
from apps.crm import meta as crm_meta

pytestmark = pytest.mark.django_db

ENUMS_URL = "/api/v1/crm/meta/enums/"
STATUSES_URL = "/api/v1/crm/meta/statuses/"

#: Забонҳое, ки қарордод ваъда медиҳад. Рӯйхат дар тест ДУБОРА навишта шудааст
#: (аз ``crm_meta.LABEL_LOCALES`` хонда НАМЕШАВАД) — вагарна тест «худашро бо
#: худаш» муқоиса мекард ва хомӯшона гум кардани ``en`` онро намеафтонд.
LOCALES = ("tg", "ru", "en")

#: Ҷуфти enum + қимат, ки матни он дар ҳар се забон бешубҳа ФАРҚ мекунад.
#: Инҳо намунаанд, на рӯйхати пурра: паритети пурраро
#: ``test_every_value_has_a_label_in_every_locale`` месанҷад.
SPOT_CHECKS = [
    ("LeadStatus", "new", {"tg": "Нав", "ru": "Новый", "en": "New"}),
    (
        "LeadStatus",
        "contacted",
        {"tg": "Тамос гирифта шуд", "ru": "Установлен контакт", "en": "Contacted"},
    ),
    ("LeadTemperature", "hot", {"tg": "Тафсон", "ru": "Горячий", "en": "Hot"}),
    ("ShowingStatus", "no_show", {"tg": "Мизоҷ наомад", "ru": "Клиент не пришёл", "en": "No-show"}),
    (
        "ReservationStatus",
        "converted_to_contract",
        {
            "tg": "Ба шартнома табдил ёфт",
            "ru": "Переведена в договор",
            "en": "Converted to contract",
        },
    ),
    ("ContactType", "person", {"tg": "Шахси воқеӣ", "ru": "Физическое лицо", "en": "Individual"}),
]


def _labels(payload: dict, name: str) -> dict[str, str]:
    """``{value: label}`` аз ҷавоби ``/meta/enums/`` ё ``/meta/statuses/``."""
    return {item["value"]: item["label"] for item in payload[name]}


def _get_enums(client, locale: str | None = None) -> dict:
    """``{enum: [...]}`` аз ``/meta/enums/``; ``locale`` -> ``?locale=``.

    Ёвар қасдан ТАНҲО ҳамин як роҳро медонад: пеш аз ин ҷо он ``**extra``-и
    озод мегирифт ва даъваткунандагон ``HTTP_ACCEPT_LANGUAGE`` медоданд.
    """
    url = f"{ENUMS_URL}?locale={locale}" if locale else ENUMS_URL
    response = client.get(url)
    assert response.status_code == 200, response.content
    return response.json()["enums"]


# =============================================================================
# A) Ҷадвали тарҷума — функсияҳои тоза, бе HTTP
# =============================================================================
def test_every_value_has_a_label_in_every_locale():
    """Паритети ПУРРА: ҳар қимати ҳар enum дар ҳар се забон матн дорад.

    Бе ин тест забони сеюм метавонад «қариб пурра» бошад ва як қимати
    фаромӯшшуда танҳо ҳангоми дидани ҳамон сатр дар UI ошкор мешуд.
    """
    missing: list[tuple[str, str, str]] = []
    for name, enum in crm_meta.ENUMS.items():
        by_locale = crm_meta.LABELS.get(name, {})
        for locale in LOCALES:
            table = by_locale.get(locale, {})
            missing += [
                (name, locale, str(value))
                for value, _ in enum.choices
                if not str(table.get(str(value), "")).strip()
            ]
    assert missing == []


def test_labels_have_no_stale_keys():
    """Ҷадвал калиди «ятим» надорад — қимате, ки дар модел нест.

    Ҳамон кафолати пешинаи ``test_meta_labels_have_no_stale_keys``, вале ҳоло
    дар ҳар се забон: калиди кӯҳна пас аз ҳазфи қимати модел дар ЯК забон
    мемонд ва ҳеҷ кас онро намедид.
    """
    stale: list[tuple[str, str, str]] = []
    for name, by_locale in crm_meta.LABELS.items():
        values = {str(value) for value, _ in crm_meta.ENUMS[name].choices}
        for locale, table in by_locale.items():
            stale += [(name, locale, key) for key in table if key not in values]
    assert stale == []


def test_label_tables_exist_for_every_promised_locale():
    """Ҳар enum маҳз ҳамон се забонро дорад — на камтар ва на бештар."""
    wrong = {
        name: sorted(by_locale)
        for name, by_locale in crm_meta.LABELS.items()
        if sorted(by_locale) != sorted(LOCALES)
    }
    assert wrong == {}


@pytest.mark.parametrize(("name", "value", "expected"), SPOT_CHECKS)
def test_labels_are_different_per_locale(name, value, expected):
    """ҶОНИ ислоҳ: ``ru`` ва ``en`` матни ХУДРО мегиранд, на нусхаи тоҷикиро.

    Муқоиса бо матни ВОҚЕӢ мешавад, на танҳо «фарқ мекунад»: транслитератсия ё
    матни автоматӣ низ «фарқ» мекард, вале касбӣ намебуд.
    """
    actual = {locale: dict(_pairs(name, locale))[value] for locale in LOCALES}
    assert actual == expected


def _pairs(name: str, locale: str) -> list[tuple[str, str]]:
    return [(item["value"], item["label"]) for item in crm_meta.enum_items(name, locale)]


@pytest.mark.parametrize("name", sorted(crm_meta.ENUMS))
def test_locale_never_changes_values_or_order(name):
    """Локал ба ``value`` ва ба ТАРТИБи он даст намерасонад — танҳо ба матн."""
    expected = [str(value) for value, _ in crm_meta.ENUMS[name].choices]
    for locale in LOCALES:
        assert [value for value, _ in _pairs(name, locale)] == expected, locale


def test_missing_translation_falls_back_to_the_model_label():
    """Калиди камбуд ба рафтори МАВҶУДА бармегардад — label-и англисии модел.

    Ин ваъдаи docstring-и ``meta`` аст ва онро шикастан мумкин нест: қимати
    НАВи тарҷуманашуда бояд ба frontend бирасад, вагарна он ҳамчун сатри холӣ
    ноаён гум мешавад.
    """
    name = "LeadStatus"
    original = crm_meta.LABELS[name]
    stripped = {locale: dict(table) for locale, table in original.items()}
    for table in stripped.values():
        table.pop("new", None)
    crm_meta.LABELS[name] = stripped
    try:
        model_label = dict(crm_meta.ENUMS[name].choices)["new"]
        for locale in LOCALES:
            assert dict(_pairs(name, locale))["new"] == str(model_label), locale
    finally:
        crm_meta.LABELS[name] = original


def test_missing_locale_table_falls_back_to_tajik():
    """Забони бе ҷадвал ба ``tg`` бармегардад, на ба сатри холӣ."""
    assert dict(_pairs("LeadStatus", "de"))["new"] == "Нав"


# =============================================================================
# B) Ҳалли локали дархост — ДЕЛЕГАТСИЯ, на нусхаи дуюм
# =============================================================================
#
# То ин мавҷ ин ҷо ~60 сатр тести занҷир буд (``Accept-Language``, ``q``,
# сарлавҳаи вайрон, ҳар зинаи тартиб). Он тестҳо ду камбудӣ доштанд:
#
# 1. Онҳо занҷири ХУДИ ``crm.meta``-ро месанҷиданд, дар ҳоле ки занҷир аслан
#    хосияти ЯГОНАИ тамоми сарҳади дохилист. Домени дуюме, ки ҳамон корро
#    мекард, ин тестҳоро мерос намегирифт ва хомӯшона аз меъёр дур мешуд.
# 2. Онҳо ``Accept-Language``-ро ҳамчун рафтори ДУРУСТ мустаҳкам мекарданд —
#    ҳамон зинае, ки дар стенди зинда камбудӣ дод (браузери ``en-US``
#    интихоби ``preferred_language="tg"``-и корбарро бекор мекард).
#
# Занҷир ҳоло дар ``apps.common.locale`` зиндагӣ мекунад ва
# ``tests/test_locale_resolution.py`` онро пурра мепӯшонад. Ин ҷо танҳо як
# савол мемонад, ки маҳз ба CRM тааллуқ дорад: **оё ин ду endpoint ҳамон
# қоидаро истифода мебаранд?**


def test_crm_meta_uses_the_central_resolver():
    """``crm.meta`` занҷири ХУДРО насозад — айнан ҳамон объекти марказӣ.

    Айнияти объект санҷида мешавад, на баробарии рафтор: ду функсияи ҳамном,
    ки якеаш нав мешавад ва дигараш не, маҳз ҳамон камбудиест, ки марказонидан
    мебандад.
    """
    assert crm_meta.resolve_locale is common_locale.resolve_locale
    assert crm_meta.LABEL_LOCALES == common_locale.LOCALES
    assert crm_meta.LABEL_FALLBACK_LOCALE == common_locale.DEFAULT_LOCALE


def test_the_browser_header_does_not_change_the_answer():
    """``Accept-Language`` дигар ба ``/crm/meta/*`` таъсир НАМЕКУНАД.

    Ин тести муҳофизатист, на такрори ``test_locale_resolution``: ``crm.meta``
    ягона ҷоест, ки сарлавҳаро ҳамеша мехонд, ва баргардонидани он ҳамин ҷо
    дида мешавад.
    """

    class _Request:
        query_params: dict[str, str] = {}
        META = {"HTTP_ACCEPT_LANGUAGE": "en-US,en;q=0.9"}
        user = None
        company = None

    assert crm_meta.resolve_locale(_Request()) == "tg"


# =============================================================================
# C) API — ҳамон кафолатҳо дар қабати ТРАНСПОРТ
# =============================================================================
def test_api_enums_are_localized_by_the_locale_parameter(make_company, auth_client):
    """Се дархост бо се забон — се ҷавоби ГУНОГУН.

    Ин ҳамон санҷиши зиндаест, ки камбудиро ошкор кард; танҳо механизми
    интихоб аз сарлавҳа ба ``?locale=`` кӯчид — маҳз он чизе, ки dashboard
    воқеан мефиристад (``useCrmDictionaries`` -> ``api.meta.enums(locale)``).
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    seen = {
        locale: _labels(_get_enums(client, locale=locale), "LeadStatus")["new"]
        for locale in LOCALES
    }
    assert seen == {"tg": "Нав", "ru": "Новый", "en": "New"}


def test_api_repeated_requests_do_not_poison_each_other(make_company, auth_client):
    """Кэши эҳтимолӣ забони корбари ЯКУМро ба ҳама намедиҳад.

    ``/crm/meta/*`` ҳоло ҳеҷ кэш надорад, вале ин тест сарҳадро нигоҳ медорад:
    агар рӯзе касе ``cache_page`` ё кэши сатҳи модул илова кунад ва локалро ба
    калид надиҳад, маҳз ин тест меафтад — на корбар.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    first = _labels(_get_enums(client, locale="ru"), "LeadStatus")["new"]
    second = _labels(_get_enums(client, locale="en"), "LeadStatus")["new"]
    third = _labels(_get_enums(client, locale="ru"), "LeadStatus")["new"]

    assert (first, second, third) == ("Новый", "New", "Новый")


def test_api_enums_keep_identical_values_across_locales(make_company, auth_client):
    """Ҳар се забон ҲАМОН маҷмӯи ``value``-ҳоро медиҳанд — танҳо матн фарқ."""
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    payloads = {locale: _get_enums(client, locale=locale) for locale in LOCALES}
    reference = {name: [item["value"] for item in items] for name, items in payloads["tg"].items()}
    for locale in ("ru", "en"):
        actual = {
            name: [item["value"] for item in items] for name, items in payloads[locale].items()
        }
        assert actual == reference, locale


def test_api_statuses_are_localized_too(make_company, auth_client):
    """``/meta/statuses/`` ҳамон роҳро мегузарад — на танҳо ``/meta/enums/``.

    Ду endpoint ду view-и ҷудо доранд; тарҷумаро дар яке васл карда, дар дигаре
    фаромӯш кардан осон аст ва натиҷа «ҷадвал русӣ, филтр тоҷикӣ» мешуд.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    seen = {}
    for locale in LOCALES:
        response = client.get(f"{STATUSES_URL}?locale={locale}")
        assert response.status_code == 200, response.content
        seen[locale] = _labels(response.json()["statuses"], "reservation")["expired"]
    assert seen == {"tg": "Мӯҳлаташ гузашт", "ru": "Срок истёк", "en": "Expired"}


def test_api_unknown_language_returns_the_fallback_not_an_error(make_company, auth_client):
    """Забони номаълум — 200 бо матни захира, на 400 ва на 500.

    Ин сиёсати сарҳади ДОХИЛӢ аст ва аз ``public_site.select_locale``
    (400 ``locale_not_supported``) қасдан фарқ мекунад — ниг. docstring-и
    ``apps.common.locale``.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    for bad in ("klingon", "zz"):
        response = client.get(f"{ENUMS_URL}?locale={bad}")
        assert response.status_code == 200, response.content
        assert _labels(response.json()["enums"], "LeadStatus")["new"] == "Нав"


def test_api_locale_query_parameter_beats_the_user_profile(make_company, auth_client):
    """``?locale=`` — роҳи ошкоре, ки dashboard-и бо ``localStorage`` лозим дорад.

    Профили корбар қасдан ``ru`` аст: тест бояд нишон диҳад, ки маҳз параметр
    ғолиб омад, на ин ки ҳарду ба як натиҷа расиданд.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    owner.preferred_language = "ru"
    owner.save(update_fields=["preferred_language"])

    response = auth_client(owner, company).get(f"{ENUMS_URL}?locale=en")
    assert response.status_code == 200, response.content
    assert _labels(response.json()["enums"], "LeadStatus")["new"] == "New"


def test_api_uses_the_user_language_when_the_client_says_nothing(make_company, auth_client):
    """Бе ҳеҷ ишораи клиент — забони профили корбар.

    Ин ягона зинаест, ки БЕ тағйири frontend кор мекунад: корбари ``ru``
    фавран CRM-и русиро мебинад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    owner.preferred_language = "ru"
    owner.save(update_fields=["preferred_language"])

    payload = _get_enums(auth_client(owner, company))
    assert _labels(payload, "LeadStatus")["new"] == "Новый"
