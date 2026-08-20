"""Санҷиши ВОҚЕИИ `config/settings/production.py` (Phase 18.1).

*** ЧАРО ЗЕРПРОТСЕСС, НА `override_settings` ***

`production.py` бо `from .base import *` кор мекунад ва ҳамаи қиматҳоро дар
лаҳзаи ИМПОРТ аз муҳит мехонад. Дар дохили pytest модули `base` аллакай дар
`sys.modules` аст, пас `importlib.reload` онро аз нав ИҶРО намекунад ва
санҷишҳо қиматҳои муҳити ТЕСТро медиданд — яъне тест «сабз» мешуд, бе он ки
чизе санҷида шавад.

Ягона роҳи ростқавлона гузоштани муҳит ва оғози Python-и НАВ аст. Маҳз ҳамин
кор насби воқеиро такрор мекунад: контейнер бо `.env` бармехезад ва ё оғоз
мешавад, ё бо `RuntimeError` меафтад.

Тестҳо танҳо settings-ро бор мекунанд (`django.setup()` даъват намешавад), пас
на база ва на Redis лозим нест.
"""

from __future__ import annotations

import os
import subprocess
import sys

import pytest
from django.conf import settings
from django.test import override_settings
from django.urls import reverse

pytestmark = pytest.mark.security


#: Муҳити ПУРРАИ истеҳсолӣ, ки ҳамаи санҷишҳои `production.py`-ро мегузаронад.
#:
#: Ҳар тест аз ин нусха мебарояд ва ЯК калидро вайрон мекунад — бинобар ин
#: ҳар афтидан айнан ба ҳамон як калид тааллуқ дорад.
#:
#: Диққат: сирҳо набояд маркерҳои `_PLACEHOLDER_MARKERS`-и `production.py`-ро
#: дошта бошанд (`dev-`, `change-me`, `insecure`, `not-secret`, `example`) ва
#: бояд ≥32 аломат бошанд.
VALID_PRODUCTION_ENV: dict[str, str] = {
    "DJANGO_SETTINGS_MODULE": "config.settings.production",
    "DJANGO_DEBUG": "false",
    # --- сирҳо ва пойгоҳи маълумот ---
    "DJANGO_SECRET_KEY": "K7pQ2mZx9Lr4Tn8Wv3Yb6Hd1Fj5Gs0AcRt2Uw8Ep",
    "JWT_SIGNING_KEY": "Vn3Bq8Zt5Rw1Yk7Md4Pj0Xs6Lc2Hg9FdT5Nr7Ju",
    "DATABASE_URL": "postgres://u:p@db:5432/buildhub",
    "REDIS_URL": "redis://redis:6379/0",
    "CACHE_URL": "redis://redis:6379/0",
    "CELERY_BROKER_URL": "redis://redis:6379/1",
    "CELERY_RESULT_BACKEND": "redis://redis:6379/2",
    "DJANGO_ALLOWED_HOSTS": "app.buildhub.tj",
    "TOTP_ENCRYPTION_KEY": "Qm9nUzR2WHkwTjhLcDNNZjdSdDJWdzE=",
    "WEBHOOK_ENCRYPTION_KEY": "THg0UjduQm0yWXAwVnMzS3ExOFdmNWM=",
    # --- линкҳои ба ҳисоб фиристодашаванда ---
    #
    # 【ЧАРО СЕ КАЛИДИ ҶУДО】(Phase 19, коммити `bff0cbc`) То он ҷо
    # `PASSWORD_RESET_URL_BASE` ЯГОНА калид буд ва ба `/customer/reset-password`
    # ишора мекард — маҳз ҳамон қимате, ки ин фикстура пештар дошт. Акнун ҳар
    # шунаванда асоси ХУДРО дорад:
    #
    #   * `PASSWORD_RESET_URL_BASE`        → dashboard-и КОРМАНД (бе префикс);
    #   * `PORTAL_PASSWORD_RESET_URL_BASE` → кабинети МУШТАРӢ (`/customer`);
    #   * `INVITATION_URL_BASE`            → саҳифаи қабули даъвати КОРМАНД.
    #
    # `production.py` кӯчонидани хомӯшро ҳамчун хатои ОҒОЗ мебандад: калиди
    # кормандӣ бо `/customer` рад мешавад, ва набудани ду калиди нав низ. Пас
    # фикстураи «муҳити ДУРУСТ» бояд ҳамон шакли НАВРО дошта бошад — вагарна
    # `test_valid_production_env_boots` ва ҳамаи `_assert_blocked`-ҳо ба ҷои
    # калиди санҷидашаванда ба ҳамин дарвозаи кӯчонидан мезаданд.
    "PORTAL_ACTIVATION_URL_BASE": "https://portal.buildhub.tj/customer/activate",
    "PASSWORD_RESET_URL_BASE": "https://app.buildhub.tj/reset-password",
    "PORTAL_PASSWORD_RESET_URL_BASE": "https://portal.buildhub.tj/customer/reset-password",
    "INVITATION_URL_BASE": "https://app.buildhub.tj/accept-invitation",
    # --- каналҳои таҳвил ---
    "EMAIL_BACKEND": "django.core.mail.backends.smtp.EmailBackend",
    "EMAIL_HOST": "smtp.buildhub.tj",
    "EMAIL_HOST_USER": "no-reply@buildhub.tj",
    "EMAIL_HOST_PASSWORD": "smtp-secret",
    "SMS_ADAPTER": "apps.notifications.sms.ConsoleSmsAdapter",
    "ALLOW_CONSOLE_SMS": "true",
    # --- анбори объектӣ ---
    "FILE_STORAGE_BACKEND": "s3",
    "S3_ACCESS_KEY": "AKIAEXAMPLEKEYID",
    "S3_SECRET_KEY": "s3-secret-value",
    "S3_ENDPOINT_URL": "https://s3.buildhub.tj",
    "S3_PUBLIC_ENDPOINT_URL": "https://files.buildhub.tj",
    # --- марзи браузер ---
    "CORS_ALLOWED_ORIGINS": "https://app.buildhub.tj",
    "CSRF_TRUSTED_ORIGINS": "https://app.buildhub.tj",
    "TRUSTED_PROXY": "true",
    # --- парчамҳое, ки муҳити compose метавонад гузошта бошад ---
    "OTP_EXPOSE_CODE": "false",
    "STRIPE_SECRET_KEY": "",
    "ALLOW_DEMO_RESET": "false",
}


def _boot(
    overrides: dict[str, str] | None = None, *, show: str = ""
) -> subprocess.CompletedProcess:
    """Python-и НАВ бо муҳити истеҳсолӣ мебарорад ва settings-ро бор мекунад.

    `show` — номи як танзимот; ҳангоми муваффақият қимати он чоп мешавад, то
    тест на танҳо «наафтод», балки қимати ҲАҚИҚИИ ҳисобшударо санҷад.
    """
    env = os.environ.copy()
    env.update(VALID_PRODUCTION_ENV)
    env.update(overrides or {})
    # Дар зерпротсесс `.env`-и эҳтимолии реша набояд қиматро иваз кунад;
    # `read_env` қиматҳои мавҷудаи муҳитро НАМЕПУШАД, пас гузоштани онҳо дар
    # боло кифоя аст.
    code = (
        "from django.conf import settings\n"
        "settings.SECRET_KEY\n"
        f"print('SETTING=' + repr(getattr(settings, {show!r}, None)) if {show!r} else 'BOOT_OK')\n"
    )
    return subprocess.run(
        [sys.executable, "-c", code],
        cwd=str(settings.BASE_DIR),
        env=env,
        capture_output=True,
        text=True,
        timeout=120,
    )


def _assert_blocked(overrides: dict[str, str], *, mentions: str) -> str:
    """Насб бояд БАСТА шавад ва сабаб бояд калиди айбдорро НОМ БАРАД."""
    result = _boot(overrides)
    assert (
        result.returncode != 0
    ), f"Production booted with a broken config ({overrides}); stdout={result.stdout!r}"
    assert "RuntimeError" in result.stderr, result.stderr[-2000:]
    assert (
        mentions in result.stderr
    ), f"The failure did not name {mentions!r}:\n{result.stderr[-2000:]}"
    return result.stderr


# --- Асос: муҳити дуруст бояд ОҒОЗ шавад ------------------------------------
# Бе ин тест ҳамаи санҷишҳои поён бемаъноанд: «ҳамеша афтидан» ҳам ҳамаи
# онҳоро сабз мекард.


def test_valid_production_env_boots():
    result = _boot()
    assert result.returncode == 0, result.stderr[-3000:]
    assert "BOOT_OK" in result.stdout


# --- Масъалаи 1: каналҳои таҳвил ва анбор -----------------------------------


@pytest.mark.parametrize(
    "backend",
    [
        "django.core.mail.backends.console.EmailBackend",
        "django.core.mail.backends.locmem.EmailBackend",
        "django.core.mail.backends.dummy.EmailBackend",
        "django.core.mail.backends.filebased.EmailBackend",
    ],
)
def test_demo_email_backend_blocks_startup(backend):
    """Пешфарзи `base.py` маҳз `console` аст — ҳамаи мактубҳо ба `stdout`."""
    _assert_blocked({"EMAIL_BACKEND": backend}, mentions="EMAIL_BACKEND")


def test_smtp_without_credentials_blocks_startup():
    _assert_blocked({"EMAIL_HOST_USER": ""}, mentions="EMAIL_HOST_USER")


def test_console_sms_adapter_blocks_startup_by_default():
    """Бе эътирофи ОШКОР адаптери консолӣ насбро мебандад."""
    _assert_blocked({"ALLOW_CONSOLE_SMS": ""}, mentions="SMS_ADAPTER")


def test_empty_sms_adapter_blocks_startup():
    """`SMS_ADAPTER=` «хомӯш кардан» нест — он ҳамон ҳолати вайрон аст."""
    _assert_blocked({"SMS_ADAPTER": "", "ALLOW_CONSOLE_SMS": ""}, mentions="SMS_ADAPTER")


def test_console_sms_adapter_passes_with_explicit_acknowledgement():
    """Эътироф насбро мекушояд — вагарна лоиҳа умуман ба истеҳсол намерафт.

    Дар махзани код адаптери ВОҚЕИИ SMS вуҷуд надорад, пас манъи мутлақ
    иҷронашаванда мебуд. Ниг. шарҳи `ALLOW_CONSOLE_SMS` дар `production.py`.
    """
    result = _boot({"ALLOW_CONSOLE_SMS": "true"})
    assert result.returncode == 0, result.stderr[-3000:]


def test_real_sms_adapter_needs_no_acknowledgement():
    result = _boot(
        {"SMS_ADAPTER": "apps.notifications.sms.SmsAdapter", "ALLOW_CONSOLE_SMS": ""},
    )
    assert result.returncode == 0, result.stderr[-3000:]


def test_local_file_storage_blocks_startup():
    """`LocalFileStorage` URL-и қалбакӣ медиҳад ва `delete()`-и он no-op аст."""
    _assert_blocked({"FILE_STORAGE_BACKEND": "local"}, mentions="FILE_STORAGE_BACKEND")


@pytest.mark.parametrize("key", ["S3_ACCESS_KEY", "S3_SECRET_KEY"])
def test_s3_without_credentials_blocks_startup(key):
    _assert_blocked({key: ""}, mentions="S3_ACCESS_KEY")


@pytest.mark.parametrize("key", ["S3_ENDPOINT_URL", "S3_PUBLIC_ENDPOINT_URL"])
def test_plaintext_s3_endpoint_blocks_startup(key):
    """boto3 `use_ssl`-ро вақте endpoint схема дорад чашмпӯшӣ мекунад."""
    _assert_blocked({key: "http://s3.buildhub.tj"}, mentions=key)


# --- Масъалаи 2: марзи браузер ва Redis -------------------------------------


@pytest.mark.parametrize("key", ["CORS_ALLOWED_ORIGINS", "CSRF_TRUSTED_ORIGINS"])
def test_localhost_origin_blocks_startup(key):
    _assert_blocked({key: "http://localhost:3000"}, mentions=key)


def test_wildcard_allowed_hosts_blocks_startup():
    """`*` аз санҷиши ҲУЗУР озодона мегузашт — ва `manage.py check` хомӯш буд.

    `ALLOWED_HOSTS` ЯГОНА дарвозаи `Host` аст: nginx-и мо
    `listen 80 default_server; server_name _;` дорад ва ҳар Host-и номаълумро
    ба ҳамин app мефиристад. Бо `*` `apps/common/pagination.py` (DRF,
    `request.build_absolute_uri`) Host-и ҳамлагарро дар линкҳои
    `next`/`previous` инъикос мекунад.
    """
    _assert_blocked({"DJANGO_ALLOWED_HOSTS": "*"}, mentions="DJANGO_ALLOWED_HOSTS")


def test_wildcard_hidden_in_a_longer_host_list_blocks_startup():
    """`*` дар мобайни рӯйхат ҳамон қадар кушода аст — Django онро ҷудо мебинад."""
    _assert_blocked(
        {"DJANGO_ALLOWED_HOSTS": "app.buildhub.tj,*,api.buildhub.tj"},
        mentions="DJANGO_ALLOWED_HOSTS",
    )


@pytest.mark.parametrize("host", ["localhost", "127.0.0.1"])
def test_dev_allowed_hosts_block_startup(host):
    """Пешфарзи `base.py` маҳз ҳамин ҷуфт аст — дар истеҳсол он маънои
    «касе ин калидро нагузоштааст»-ро дорад (ҳамон мантиқи
    `CORS_ALLOWED_ORIGINS`-и боло)."""
    _assert_blocked(
        {"DJANGO_ALLOWED_HOSTS": f"app.buildhub.tj,{host}"},
        mentions="DJANGO_ALLOWED_HOSTS",
    )


def test_real_domain_list_boots_and_is_applied():
    """Рӯйхати ВОҚЕӢ бояд бе шикоят гузарад — вагарна муҳофиз хизматро мебаст.

    Wildcard-и зерсоҳа (`.buildhub.tj`) низ иҷозат дорад: он БАСТА аст ба як
    домен, бар хилофи `*`.
    """
    result = _boot(
        {"DJANGO_ALLOWED_HOSTS": "app.buildhub.tj,api.buildhub.tj,.buildhub.tj"},
        show="ALLOWED_HOSTS",
    )
    assert result.returncode == 0, result.stderr[-3000:]
    assert (
        "SETTING=['app.buildhub.tj', 'api.buildhub.tj', '.buildhub.tj']" in result.stdout
    ), result.stdout


@pytest.mark.parametrize("key", ["CORS_ALLOWED_ORIGINS", "CSRF_TRUSTED_ORIGINS"])
def test_empty_origin_list_blocks_startup(key):
    _assert_blocked({key: ""}, mentions=key)


def test_unset_trusted_proxy_blocks_startup():
    """Пешфарз `False` ҳамаи корбаронро ба ЯК сатили throttle меандозад."""
    _assert_blocked({"TRUSTED_PROXY": ""}, mentions="TRUSTED_PROXY")


@pytest.mark.parametrize("value", ["true", "false"])
def test_explicit_trusted_proxy_value_boots(value):
    """Ҳарду қимат дурустанд — талаб ИНТИХОБИ ошкор аст, на қимати муайян."""
    result = _boot({"TRUSTED_PROXY": value})
    assert result.returncode == 0, result.stderr[-3000:]


def test_shared_redis_database_blocks_startup():
    """`cache.clear()` `FLUSHDB` мезанад ва тамоми навбати Celery-ро мебарад."""
    _assert_blocked(
        {"CELERY_BROKER_URL": "redis://redis:6379/0", "CACHE_URL": "redis://redis:6379/0"},
        mentions="CELERY_BROKER_URL",
    )


# --- Масъалаи 2а: асосҳои линк (Phase 19) -----------------------------------
# *** ЧАРО ИН БАХШ ДЕР ПАЙДО ШУД ***
# Муҳофизони `PASSWORD_RESET_URL_BASE`/`PORTAL_ACTIVATION_URL_BASE` дар
# `production.py` буданд, вале дар ин файл ЯГОН тест надоштанд. Вақте Phase 19
# калидро ба ду тақсим кард, фикстураи боло дар шакли КӮҲНА монд ва хатогӣ на
# ҳамчун «як тести асоси линк афтод», балки ҳамчун 32 афтидани бемаъно дар
# ҳамаи тестҳои дигар зоҳир шуд. Ин бахш маҳз ҳамон холигиро мебандад.


def test_password_reset_base_pointing_at_the_customer_portal_blocks_startup():
    """Дарвозаи КӮЧОНИДАН: калиди бепрефикс акнун ба КОРМАНД тааллуқ дорад.

    Ҳар насби пеш аз Phase 19 маҳз `/customer/reset-password`-ро дар ин калид
    дорад. Бе ин муҳофиз кӯчонидан ХОМӮШ мешикаст: корманд линки кабинети
    муштариро мегирифт ва ҳеҷ хато сабт намешуд.
    """
    _assert_blocked(
        {"PASSWORD_RESET_URL_BASE": "https://portal.buildhub.tj/customer/reset-password"},
        mentions="PORTAL_PASSWORD_RESET_URL_BASE",
    )


@pytest.mark.parametrize(
    "key",
    [
        "PORTAL_ACTIVATION_URL_BASE",
        "PASSWORD_RESET_URL_BASE",
        "PORTAL_PASSWORD_RESET_URL_BASE",
        "INVITATION_URL_BASE",
    ],
)
def test_missing_link_base_blocks_startup(key):
    """Набудани ҳар асос = ҳазор мактуби мурда; пешфарзи `base.py` dev-ӣ аст."""
    _assert_blocked({key: ""}, mentions=key)


@pytest.mark.parametrize(
    "key",
    [
        "PORTAL_ACTIVATION_URL_BASE",
        "PASSWORD_RESET_URL_BASE",
        "PORTAL_PASSWORD_RESET_URL_BASE",
        "INVITATION_URL_BASE",
    ],
)
def test_localhost_link_base_blocks_startup(key):
    _assert_blocked({key: "http://localhost:8081/x"}, mentions=key)


def test_staff_and_portal_reset_bases_stay_separate_after_boot():
    """Ҳарду қимат бояд АЙНАН он чи гузошта шуд бимонанд — бе фолбэк.

    Фолбэки хомӯш аз портал ба асоси кормандӣ маҳз ҳамон камбудӣ буд, ки
    Phase 19 ислоҳ кард; ин ҷо натиҷаи ҲИСОБШУДА санҷида мешавад, на танҳо
    «наафтод».
    """
    staff = _boot(show="PASSWORD_RESET_URL_BASE")
    assert staff.returncode == 0, staff.stderr[-3000:]
    assert "SETTING='https://app.buildhub.tj/reset-password'" in staff.stdout, staff.stdout

    portal = _boot(show="PORTAL_PASSWORD_RESET_URL_BASE")
    assert portal.returncode == 0, portal.stderr[-3000:]
    assert (
        "SETTING='https://portal.buildhub.tj/customer/reset-password'" in portal.stdout
    ), portal.stdout


# --- Масъалаи 3: калидҳои нигоҳдорӣ бояд аз МУҲИТ дастрас бошанд ------------
# Ин тестҳо маҳз ҳамон камбудиро мебанданд, ки фичаро мурда карда буд:
# `AUDIT_RETENTION_ENABLED` дар ҳеҷ файли settings эълон нашуда буд, пас
# `getattr(settings, ..., False)` ҳамеша `False` мегардонд ва гузоштани он дар
# `.env` ҲЕҶ таъсир надошт.


@pytest.mark.parametrize(
    "key,value,expected",
    [
        ("AUDIT_RETENTION_ENABLED", "true", "True"),
        ("AUDIT_RETENTION_DRY_RUN", "true", "True"),
        ("AUDIT_RETENTION_DAYS", "730", "730"),
        ("AUDIT_RETENTION_BATCH_SIZE", "250", "250"),
        # Ҳамон санҷиш барои файлҳо — онҳо аллакай эълон шуда буданд ва ин ҷо
        # регрессия баста мешавад, на камбудӣ ислоҳ.
        ("FILE_RETENTION_ENABLED", "true", "True"),
        ("FILE_RETENTION_DAYS", "45", "45"),
    ],
)
def test_retention_keys_are_reachable_from_the_environment(key, value, expected):
    result = _boot({key: value}, show=key)
    assert result.returncode == 0, result.stderr[-3000:]
    assert f"SETTING={expected}" in result.stdout, result.stdout


def test_audit_retention_module_reads_the_declared_settings():
    """`retention.py` бо `getattr` мехонад — атрибут бояд ВОҚЕАН вуҷуд дошта бошад."""
    from apps.audit import retention

    for name in (
        "AUDIT_RETENTION_ENABLED",
        "AUDIT_RETENTION_DRY_RUN",
        "AUDIT_RETENTION_DAYS",
        "AUDIT_RETENTION_BATCH_SIZE",
        "AUDIT_PROTECTED_ACTIONS",
        "AUDIT_RETENTION_PROTECTED_SEVERITIES",
        "AUDIT_RETENTION_COMPANY_DAYS",
    ):
        assert hasattr(settings, name), f"{name} is not declared in any settings module"

    # Пешфарз ХОМӮШ мемонад: эълон кардан маънои фаъол кардан надорад.
    assert settings.AUDIT_RETENTION_ENABLED is False
    # Ва қиматҳои эълоншуда бо фолбэкҳои худи модул мувофиқанд, вагарна эълон
    # рафтори худсарона ворид мекард.
    assert retention.get_retention_days() == settings.AUDIT_RETENTION_DAYS
    assert retention.get_protected_actions() == retention.DEFAULT_PROTECTED_ACTIONS
    assert retention.get_protected_severities() == retention.DEFAULT_PROTECTED_SEVERITIES


# --- Масъалаи 4: схемаи OpenAPI дар истеҳсол баста аст ----------------------


def test_schema_permission_is_evaluated_at_request_time():
    """Рӯйхат бояд синфи ХУДИ мо бошад, на ҳосили `DEBUG`-и лаҳзаи импорт.

    Агар касе онро ба `["AllowAny"] if DEBUG else [...]` баргардонад, схема
    дар истеҳсоли дорои `DJANGO_DEBUG=true`-и тасодуфӣ кушода мемонд.
    """
    assert settings.SPECTACULAR_SETTINGS["SERVE_PERMISSIONS"] == [
        "config.schema_access.SchemaAccessPermission"
    ]


@pytest.mark.parametrize("path", ["/api/schema/", "/api/docs/", "/api/redoc/"])
@override_settings(DEBUG=False)
def test_anonymous_cannot_read_the_schema(api, path):
    """Схема харитаи пурраи сатҳи ҳамла аст — на ҳуҷҷати оммавӣ."""
    assert api.get(path).status_code in (401, 403)


@pytest.mark.parametrize("path", ["/api/schema/", "/api/docs/", "/api/redoc/"])
@override_settings(DEBUG=True)
def test_schema_stays_open_in_dev(api, path):
    """Ваъдаи «дар dev кушода мемонад» ҳам САНҶИДА мешавад, на танҳо гуфта."""
    assert api.get(path).status_code == 200


@pytest.mark.django_db
@override_settings(DEBUG=False)
def test_staff_can_still_read_the_schema(api, make_user):
    """Ҳимоя набояд ҳуҷҷатро барои МО ҳам бандад."""
    staff = make_user(email="ops@buildhub.tj", is_staff=True)
    api.force_authenticate(user=staff)
    assert api.get("/api/schema/").status_code == 200


@pytest.mark.django_db
@override_settings(DEBUG=False)
def test_ordinary_user_cannot_read_the_schema(api, make_user):
    """Корбари ширкати оддӣ набояд роҳҳои платформаро бинад."""
    api.force_authenticate(user=make_user(email="pm@buildhub.tj"))
    assert api.get("/api/schema/").status_code == 403


# --- Масъалаи 6: танзимоти хурд ---------------------------------------------


def test_persistent_connections_are_off_by_default():
    """Пешфарз бояд `CONN_MAX_AGE=0` бошад (қарори Phase 18, валидатсияи ниҳоӣ).

    Лоиҳа ASGI-ро иҷро мекунад ва дар ASGI Django пайвастро танҳо дар сарҳади
    дархост ва танҳо дар ҳамон thread мебандад. Бо `CONN_MAX_AGE=60` thread-и
    бекор пайвасти худро абадӣ нигоҳ медошт: дар ченкунии воқеӣ 62 пайвасти
    бекор ҳадди 100-и PostgreSQL-ро тамом кард ва login `too many clients`
    дод. Асос дар `config/settings/base.py` (шарҳи `CONN_MAX_AGE`) аст.

    Тавассути зерпротсесс санҷида мешавад, зеро `config/settings/test.py`
    `DATABASES`-ро ПУРРА иваз мекунад (SQLite ё `DATABASE_URL`-и тоза) ва
    қиматҳои `base.py` дар муҳити тест умуман намемонанд.
    """
    booted = _boot(show="DATABASES")
    assert booted.returncode == 0, booted.stderr[-3000:]
    assert "'CONN_MAX_AGE': 0" in booted.stdout, booted.stdout


def test_connection_health_checks_accompany_persistent_connections():
    """`CONN_MAX_AGE > 0` бе санҷиши саломатӣ пайвасти МУРДАро ба корбар медиҳад.

    Пайваст метавонад аз тарафи дигар мурда бошад (pgbouncer онро партофт,
    Postgres restart шуд). Бе `CONN_HEALTH_CHECKS` Django пайвасти мурдаро ба
    дархости навбатӣ медиҳад ва корбар 500 мегирад — маҳз пас аз restart-и
    база, яъне дар лаҳзае, ки система бояд худ ба худ барқарор мешуд.

    Инвариант санҷида мешавад, на рақами собит: насбе, ки pooling-ро фаъол
    мекунад (`DB_CONN_MAX_AGE`), бояд санҷиши саломатиро ҳамроҳ дошта бошад.
    """
    booted = _boot({"DB_CONN_MAX_AGE": "60"}, show="DATABASES")
    assert booted.returncode == 0, booted.stderr[-3000:]
    assert "'CONN_MAX_AGE': 60" in booted.stdout, booted.stdout
    assert "'CONN_HEALTH_CHECKS': True" in booted.stdout, booted.stdout


def test_cookie_samesite_is_declared_explicitly():
    assert settings.SESSION_COOKIE_SAMESITE == "Lax"
    assert settings.CSRF_COOKIE_SAMESITE == "Lax"


def test_request_body_limits_are_declared():
    assert settings.DATA_UPLOAD_MAX_MEMORY_SIZE == 5_242_880
    assert settings.DATA_UPLOAD_MAX_NUMBER_FIELDS == 1_000


def test_health_is_mounted_once_under_v1():
    """Роҳи такрории `api/health/` бардошта шуд — `reverse` бояд якмаъно бошад."""
    assert reverse("health-live") == "/api/v1/health/live/"
    assert reverse("health-ready") == "/api/v1/health/ready/"


# --- Регрессия: парчамҳои хатарнок аз МУҲИТ гирифта намешаванд --------------
# Ҳамон намунаи `tests/test_integrations_ssrf.py::test_production_settings_
# hardcode_the_flag`: санҷиши МАТНӢ, чун худи модул дар тест импорт намешавад.


def test_dangerous_flags_stay_hardcoded_in_production():
    from pathlib import Path

    import config.settings as _settings_package

    source = (Path(_settings_package.__file__).parent / "production.py").read_text(encoding="utf-8")
    for flag in (
        "TENANT_HEADER_TRUSTED",
        "WEBHOOK_ALLOW_LOCAL",
        "ALLOW_DEMO_RESET",
        "PORTAL_EXPOSE_INVITE_TOKEN",
    ):
        assert f"{flag} = False" in source, f"{flag} must stay hard-coded in production.py"
        assert f'env.bool("{flag}"' not in source, f"{flag} must never be read from the env"
