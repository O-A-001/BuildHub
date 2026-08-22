"""Ҳалли МАРКАЗИИ локал — ``apps.common.locale``.

**Ду камбудие, ки ин файл мебандад.**

1. ``User.Language`` ``en`` НАДОШТ. Маҳсулот се забон дорад
   (``packages/i18n``, ``public_site.validators.ALLOWED_LOCALES``,
   ``docs/ARCHITECTURE_TJ.md``) ва интихобкунаки dashboard ҳар серо нишон
   медиҳад, вале профили корбар англисиро нигоҳ дошта наметавонист.
2. Тартиби ҳалли локал дар ҳар домен ҶУДО буд ва дар ``crm.meta`` як зинаи
   зиёдатӣ дошт — ``Accept-Language`` болотар аз худи корбар.

**Ҷони ин маҷмӯа** ду тест аст:
``test_the_browser_header_never_overrides_the_user`` (камбудии зиндаи
тасдиқшуда) ва ``test_migration_keeps_every_existing_user_language``
(кафолати он ки миграцияи ``en`` маълумоти мавҷударо даст нарасонд). Ҳамаи
тестҳои дигар метавонанд бо занҷири нодуруст ҳам сабз шаванд, ин ду не.

Ҳар зинаи тартиб ҷудогона санҷида мешавад: занҷир маҳз он ҷо мешиканад, ки як
зина хомӯшона зинаи болоиро мепӯшонад, ва тести «умумӣ» инро намебинад.
"""

from __future__ import annotations

import pytest
from django.db import connection

from apps.accounts.models import User
from apps.common import locale as common_locale
from apps.common.locale import DEFAULT_LOCALE, LOCALES, normalize_locale, resolve_locale

pytestmark = pytest.mark.django_db

ENUMS_URL = "/api/v1/crm/meta/enums/"


class _Request:
    """Дархости сохта — ҳамон се атрибуте, ки ``resolve_locale`` мебинад.

    Дархости воқеии DRF ин ҷо лозим нест ва зараровар мебуд: он аутентификатсия,
    tenant ва throttle меовард ва тест ба ҷои ТАРТИБи локал ҳамон қабатҳоро
    месанҷид. Қабати транспорт дар қисми C алоҳида санҷида мешавад.
    """

    def __init__(self, *, query=None, user=None, company=None, header=None):
        self.query_params = query or {}
        self.user = user
        self.company = company
        self.META = {"HTTP_ACCEPT_LANGUAGE": header} if header else {}


class _User:
    def __init__(self, language):
        self.preferred_language = language


class _Company:
    def __init__(self, language):
        self.default_language = language


# =============================================================================
# A) Англисӣ воқеан забони маҳсулот аст
# =============================================================================
def test_the_product_speaks_exactly_three_languages():
    """``LOCALES`` маҳз ҳамон серо дорад, ки ``packages/i18n`` ваъда медиҳад.

    Рӯйхат ин ҷо ДУБОРА навишта шудааст ва аз ``common.locale`` хонда намешавад
    — вагарна тест «худашро бо худаш» муқоиса мекард ва хомӯшона гум кардани
    ``en`` онро намеафтонд.
    """
    assert LOCALES == ("tg", "ru", "en")
    assert DEFAULT_LOCALE == "tg"


def test_the_user_profile_can_hold_every_product_language():
    """ХОЛИГИИ 1: ``User.Language`` бояд аз ``LOCALES`` қафо намонад.

    Бе ин баробарӣ забони нави маҳсулот дар интерфейс пайдо мешавад, вале
    корбар онро дар профили худ нигоҳ дошта наметавонад — ва зинаи 2-и занҷир
    барои ӯ ҳеҷ гоҳ кор намекунад.
    """
    assert tuple(User.Language.values) == LOCALES


def test_an_english_user_can_actually_be_saved(make_user):
    """Санҷиши ВОҚЕӢ: ``en`` аз ``full_clean`` мегузарад ва дар база мемонад.

    ``Language.values`` танҳо эълон аст; ``create_user`` дар ``UserManager``
    ``full_clean`` мекунад, бинобар ин то миграция маҳз ин ҷо ``ValidationError``
    мебаромад.
    """
    user = make_user("english.user@example.com", preferred_language="en")
    user.refresh_from_db()
    assert user.preferred_language == "en"


# =============================================================================
# B) Тартиби ҳал — ҳар зина ҶУДОГОНА
# =============================================================================
def test_step_1_explicit_query_parameter():
    """Зинаи 1: ``?locale=`` — интихоби ошкори клиент."""
    request = _Request(
        query={"locale": "en"},
        user=_User("tg"),
        company=_Company("ru"),
    )
    assert resolve_locale(request) == "en"


def test_step_2_the_authenticated_user_language():
    """Зинаи 2: бе параметр — забони ЭЪЛОНШУДАи корбар."""
    request = _Request(user=_User("ru"), company=_Company("tg"))
    assert resolve_locale(request) == "ru"


def test_step_3_the_company_language():
    """Зинаи 3: агар забони корбар холӣ/вайрон бошад — забони ШИРКАТ.

    ``preferred_language`` ``NOT NULL`` бо пешфарз аст, бинобар ин дар амал ин
    зина ба маълумоти муҳоҷират ва ба клиенти беном дахл дорад — вале маҳз он
    ҷо набудани захира ба ҷавоби нодуруст мебарад.
    """
    assert resolve_locale(_Request(user=_User(""), company=_Company("en"))) == "en"
    assert resolve_locale(_Request(user=None, company=_Company("ru"))) == "ru"


def test_step_4_the_default():
    """Зинаи 4: ҳеҷ сигнал нест — ``tg``."""
    assert resolve_locale(_Request()) == DEFAULT_LOCALE


def test_the_query_parameter_overrides_every_lower_step():
    """``?locale=`` ҳар се зинаи поёнро убур мекунад — на танҳо якеро."""
    assert resolve_locale(_Request(query={"locale": "ru"}, user=_User("en"))) == "ru"
    assert resolve_locale(_Request(query={"locale": "ru"}, company=_Company("en"))) == "ru"
    assert (
        resolve_locale(_Request(query={"locale": "ru"}, user=_User("en"), company=_Company("en")))
        == "ru"
    )


def test_each_step_only_yields_when_the_step_above_is_silent():
    """Зинаи поёнӣ зинаи болоиро НАМЕПӮШОНАД.

    Ин баръакси тести пешин аст: он ҷо боло ғолиб буд, ин ҷо тасдиқ мешавад, ки
    поён маҳз ҳангоми ХОМӮШии боло садо медиҳад — вагарна занҷир на «тартиб»,
    балки «охирин ғолиб» мебуд.
    """
    assert resolve_locale(_Request(user=_User("en"), company=_Company("ru"))) == "en"
    assert resolve_locale(_Request(query={"locale": ""}, user=_User("en"))) == "en"


# =============================================================================
# C) ``Accept-Language`` — қарори ошкори тарҳ
# =============================================================================
def test_the_browser_header_never_overrides_the_user():
    """ҶОНИ ислоҳ: танзимоти БРАУЗЕР интихоби корбарро бекор намекунад.

    Камбудии зинда (пеш аз ин мавҷ, дар стенди ҳақиқӣ тасдиқ шуд)::

        корбар: preferred_language = "tg"
        GET /crm/meta/enums/  бо  Accept-Language: en-US,en;q=0.9
        -> "new": "New"

    Дар Тоҷикистон Windows ва Chrome аксаран бо ``en-US`` меоянд, бинобар ин ин
    ҳолати нодир набуд — корбари тоҷик CRM-и англисӣ мегирифт ва сабабашро ёфта
    наметавонист.
    """
    request = _Request(user=_User("tg"), header="en-US,en;q=0.9")
    assert resolve_locale(request) == "tg"


def test_the_browser_header_is_ignored_even_when_nothing_else_speaks():
    """Сарлавҳа ҳатто ҳамчун захираи охирин ҳам гирифта намешавад.

    Гузоштани он ба ПОЁНи ``preferred_language`` ҳал НЕСТ: он ҷо сарлавҳа мурда
    мебуд (``preferred_language`` ҳамеша қимат дорад), пас «ним-дастгирӣ»
    маънои надорад. Тартиб бояд як маъно дошта бошад ва онро ҳамин ҷо мебандем.
    """
    assert resolve_locale(_Request(header="ru")) == DEFAULT_LOCALE


# =============================================================================
# D) Локали нодуруст — сиёсати ЯГОНАи сарҳади дохилӣ
# =============================================================================
@pytest.mark.parametrize("value", ["klingon", "zz", "de", "*", "", "  ", None, 42])
def test_an_unknown_locale_falls_back_and_never_raises(value):
    """Рамзи бад -> зинаи навбатӣ. На 400, на 500.

    Ин сиёсати сарҳади ДОХИЛӢ аст ва аз ``public_site.select_locale`` (ки 400
    мепартояд) қасдан фарқ мекунад — ниг. docstring-и ``apps.common.locale``.
    """
    assert resolve_locale(_Request(query={"locale": value})) == DEFAULT_LOCALE


def test_a_bad_query_parameter_still_lets_the_user_win():
    """Рамзи бад зинаи корбарро НАМЕБАНДАД — вагарна ``?locale=zz`` ҳама чизро ба ``tg`` мепартофт."""
    assert resolve_locale(_Request(query={"locale": "zz"}, user=_User("ru"))) == "ru"


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("ru", "ru"),
        ("RU", "ru"),
        ("ru-RU", "ru"),
        ("  en-US  ", "en"),
        ("tg-TJ", "tg"),
        ("de-DE", None),
        ("", None),
        (None, None),
    ],
)
def test_normalize_locale_is_canonical_and_total(raw, expected):
    """``ru-RU`` -> ``ru``, ``RU`` -> ``ru``, ношинос -> ``None``."""
    assert normalize_locale(raw) == expected


# =============================================================================
# E) Миграция маълумоти мавҷударо нигоҳ медорад
# =============================================================================
def test_migration_keeps_every_existing_user_language(make_user):
    """Кафолати муҳофизатӣ: илова кардани ``en`` ба корбарони ``tg``/``ru`` даст нарасонд.

    Далел на аз рӯи модел, балки аз рӯи худи СУТУН гирифта мешавад: миграция
    танҳо ``choices``-ро иваз мекунад, бинобар ин навъ ``varchar(2)``,
    ``NOT NULL`` ва ``default='tg'`` бояд бетағйир монанд. Агар рӯзе касе ба ҷои
    ин ``CHECK``-и сахт ё навъи нав илова кунад, маҳз ин тест меафтад — на
    ``migrate``-и production.
    """
    tajik = make_user("keep.tg@example.com", preferred_language="tg")
    russian = make_user("keep.ru@example.com", preferred_language="ru")

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT data_type, character_maximum_length, is_nullable, column_default
            FROM information_schema.columns
            WHERE table_name = 'accounts_user' AND column_name = 'preferred_language'
            """
        )
        data_type, max_length, is_nullable, _default = cursor.fetchone()

    assert (data_type, max_length, is_nullable) == ("character varying", 2, "NO")

    tajik.refresh_from_db()
    russian.refresh_from_db()
    assert (tajik.preferred_language, russian.preferred_language) == ("tg", "ru")

    # Пешфарз ҳамон ``tg`` мемонад: корбари нав бе нишондоди ошкор ``tg`` мегирад.
    assert make_user("keep.default@example.com").preferred_language == "tg"


# =============================================================================
# F) Қабати транспорт — ҳамон тартиб дар HTTP-и ВОҚЕӢ
# =============================================================================
def test_api_uses_the_user_language_over_the_browser_header(make_company, auth_client):
    """Ҳамон камбудӣ, вале аз ``/crm/meta/enums/`` — маҳз ин ҷо зинда дида шуд."""
    company, owner, _ = make_company("Acme", slug="acme")
    assert owner.preferred_language == "tg"

    response = auth_client(owner, company).get(ENUMS_URL, HTTP_ACCEPT_LANGUAGE="en-US,en;q=0.9")
    assert response.status_code == 200, response.content
    labels = {item["value"]: item["label"] for item in response.json()["enums"]["LeadStatus"]}
    assert labels["new"] == "Нав"


def test_api_serves_an_english_user_in_english(make_company, auth_client):
    """ХОЛИГИИ 1 дар қабати транспорт: корбари ``en`` забони ХУДРО мегирад.

    То миграция ин тест ҳатто ба ``assert`` намерасид — ``owner.save()`` бо
    ``preferred_language="en"`` худаш меафтод.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    owner.preferred_language = "en"
    owner.full_clean(exclude=["password"], validate_unique=False)
    owner.save(update_fields=["preferred_language"])

    response = auth_client(owner, company).get(ENUMS_URL)
    assert response.status_code == 200, response.content
    labels = {item["value"]: item["label"] for item in response.json()["enums"]["LeadStatus"]}
    assert labels["new"] == "New"


def test_api_company_language_is_used_when_the_user_is_silent(make_company, auth_client):
    """Зинаи 3 дар HTTP: корбари бе забон -> забони ширкат."""
    company, owner, _ = make_company("Acme", slug="acme")
    company.default_language = "ru"
    company.save(update_fields=["default_language"])
    User.objects.filter(pk=owner.pk).update(preferred_language="")

    response = auth_client(owner, company).get(ENUMS_URL)
    assert response.status_code == 200, response.content
    labels = {item["value"]: item["label"] for item in response.json()["enums"]["LeadStatus"]}
    assert labels["new"] == "Новый"


def test_crm_meta_reexports_the_central_resolver():
    """``crm.meta`` нусхаи ДУЮМи занҷир насозад.

    Ду функсияи ҳамном, ки якеаш нав мешавад ва дигараш не, маҳз ҳамон
    камбудиест, ки ин мавҷ мебандад — бинобар ин ин ҷо айнияти ОБЪЕКТ санҷида
    мешавад, на баробарии рафтор.
    """
    from apps.crm import meta as crm_meta

    assert crm_meta.resolve_locale is common_locale.resolve_locale
    assert crm_meta.normalize_locale is common_locale.normalize_locale
    assert crm_meta.LABEL_LOCALES == LOCALES
    assert crm_meta.LABEL_FALLBACK_LOCALE == DEFAULT_LOCALE
