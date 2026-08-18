"""Мушоҳида (Phase 18.5): логи сохторӣ, сатри дастрасӣ ва тозакунии Sentry.

Ҳар тест ба ЯК ваъдаи мушаххас нигаронида шудааст — «PII ба ин ҷо намебарояд»
ё «идентификатори корреляция гум намешавад». Ваъдаи бе тест дар ин фаза ваъдаи
дурӯғ ҳисоб мешавад.
"""

from __future__ import annotations

import logging

import pytest

from apps.common import observability as obs
from apps.common.logging import _SAFE_EXTRA_KEYS, JsonLogFormatter, RequestContextFilter
from apps.common.middleware import RequestIDMiddleware

pytestmark = [pytest.mark.security]


def _record(**extra) -> logging.LogRecord:
    record = logging.LogRecord(
        name="buildhub.test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg=extra.pop("msg", "hello"),
        args=(),
        exc_info=None,
    )
    for key, value in extra.items():
        setattr(record, key, value)
    return record


# ---------------------------------------------------------------------------
# JsonLogFormatter — рӯйхати сафеди `extra`
# ---------------------------------------------------------------------------


def test_formatter_drops_unknown_extra_keys():
    """Калиди номаълум набояд ҳатто НИҚОБШУДА барояд — он умуман нест мешавад."""
    payload = JsonLogFormatter().format(
        _record(email="victim@example.com", api_key="sk_live_abc", event="x")
    )
    assert "victim@example.com" not in payload
    assert "sk_live_abc" not in payload
    assert "email" not in payload
    assert "api_key" not in payload
    assert '"event": "x"' in payload


@pytest.mark.parametrize("key", ["method", "route", "status_code", "duration_ms"])
def test_formatter_keeps_access_log_keys(key):
    """Майдонҳои сатри дастрасӣ бояд аз рӯйхати сафед гузаранд."""
    assert key in _SAFE_EXTRA_KEYS
    assert key in JsonLogFormatter().format(_record(**{key: 7}))


def test_context_filter_does_not_overwrite_explicit_request_id():
    """`request_id`-и ошкоро аз контексти холӣ қавитар аст.

    Маҳз ба ҳамин такя мекунад сатри дастрасӣ: то он лаҳза `TenantMiddleware`
    контекстро аллакай пок кардааст.
    """
    record = _record(request_id="fixed-id")
    RequestContextFilter().filter(record)
    assert record.request_id == "fixed-id"


# ---------------------------------------------------------------------------
# RequestIDMiddleware — корреляция + сатри дастрасӣ
# ---------------------------------------------------------------------------


class _FakeResponse(dict):
    status_code = 201


def _run_middleware(request, caplog, response=None, boom=None):
    """Middleware-ро медавонад ва сатри логро мегирад.

    Handler-и `caplog` РОСТ ба логгер часпонида мешавад: `buildhub` дар
    `LOGGING` бо `propagate=False` эълон шудааст, бинобар ин сабти пешфарзи
    pytest (ки ба логгери РЕША васл мешавад) ҳеҷ чиз намебинад.
    """

    def get_response(_req):
        if boom is not None:
            raise boom
        return response if response is not None else _FakeResponse()

    logger = logging.getLogger("buildhub.access")
    logger.addHandler(caplog.handler)
    caplog.set_level(logging.INFO, logger="buildhub.access")
    try:
        return RequestIDMiddleware(get_response)(request)
    finally:
        logger.removeHandler(caplog.handler)


def test_access_log_carries_request_id_and_shape(rf, caplog):
    request = rf.get("/api/v1/health/live/")
    response = _run_middleware(request, caplog)

    record = next(r for r in caplog.records if r.name == "buildhub.access")
    assert record.request_id == response["X-Request-ID"]
    assert record.method == "GET"
    assert record.status_code == 201
    assert record.duration_ms >= 0
    # URL бе resolver → қимати СОБИТ, на роҳи хом (кардиналият + PII).
    assert record.route == "<unresolved>"


def test_access_log_never_contains_raw_path_or_query(rf, caplog):
    """Роҳи хом бо токен набояд ба сатри лог афтад."""
    request = rf.get("/api/v1/units/9f1/?token=SECRET123")
    _run_middleware(request, caplog)
    payload = JsonLogFormatter().format(
        next(r for r in caplog.records if r.name == "buildhub.access")
    )
    assert "SECRET123" not in payload
    assert "9f1" not in payload


def test_access_log_written_even_when_view_raises(rf, caplog):
    with pytest.raises(RuntimeError):
        _run_middleware(rf.get("/boom/"), caplog, boom=RuntimeError("kaboom"))
    record = next(r for r in caplog.records if r.name == "buildhub.access")
    assert record.status_code == 500


def test_incoming_valid_uuid_is_reused(rf, caplog):
    incoming = "11111111-2222-4333-8444-555555555555"
    request = rf.get("/", HTTP_X_REQUEST_ID=incoming)
    assert _run_middleware(request, caplog)["X-Request-ID"] == incoming


def test_incoming_garbage_id_is_replaced(rf, caplog):
    request = rf.get("/", HTTP_X_REQUEST_ID='not-a-uuid","injected":"x')
    assert _run_middleware(request, caplog)["X-Request-ID"] != 'not-a-uuid","injected":"x'


# ---------------------------------------------------------------------------
# Sentry — хомӯшӣ бе конфигуратсия
# ---------------------------------------------------------------------------


def test_sentry_is_off_without_dsn(monkeypatch):
    """Ҳолати МУҚАРРАРИИ dev/тест: ҳеҷ DSN → ҳеҷ оғоз, ҳеҷ истисно."""
    monkeypatch.delenv("SENTRY_DSN", raising=False)
    assert obs.init_sentry() is False


def test_sentry_options_default_to_zero_tracing(monkeypatch):
    monkeypatch.delenv("SENTRY_TRACES_SAMPLE_RATE", raising=False)
    assert obs.sentry_options()["traces_sample_rate"] == 0.0


@pytest.mark.parametrize(
    ("raw", "expected"),
    [("0.05", 0.05), ("2", 1.0), ("-1", 0.0), ("nonsense", 0.0), ("", 0.0)],
)
def test_sample_rate_never_raises(settings, raw, expected):
    """Хатои чопӣ дар `.env` набояд оғози процессро бишиканад.

    *** ЧАРО `settings`, НА `monkeypatch.setenv` ***

    `_config` қасдан аввал `settings`-ро мехонад ва танҳо баъд ба муҳит
    мегузарад. То он даме, ки калид дар `config/settings` эълон нашуда буд,
    гузоштани тағйирёбандаи муҳит ягона роҳ буд ва тест ҳамон тавр навишта шуд.

    Ҳоло калид эълон шудааст ва `django-environ` худаш онро аз `.env` мехонад —
    яъне роҳи ВОҚЕИИ маҳсулот маҳз `settings` аст. Гузоштани муҳит акнун ҳеҷ
    таъсир надорад ва тест на рафтори кодро, балки тартиби кӯҳнаро месанҷид.
    """
    settings.SENTRY_TRACES_SAMPLE_RATE = raw
    assert obs.sentry_options()["traces_sample_rate"] == expected


def test_sample_rate_falls_back_to_the_environment(monkeypatch, settings):
    """Агар `settings` калидро надошта бошад, муҳит ҳамоно кор мекунад.

    Ин роҳи дуюмро зинда нигоҳ медорад: модул набояд ба тартиби илова шудани
    калидҳо ба `config/settings` вобаста бошад.
    """
    # Сатри холӣ дар `_config` айнан ҳамчун «дар settings нест» коркард мешавад
    # — маҳз ҳамин ҳолат вақте рух медиҳад, ки калид эълон шудааст, вале
    # оператор онро дар `.env` холӣ гузоштааст.
    settings.SENTRY_TRACES_SAMPLE_RATE = ""
    monkeypatch.setenv("SENTRY_TRACES_SAMPLE_RATE", "0.25")
    assert obs.sentry_options()["traces_sample_rate"] == 0.25


def test_environment_falls_back_to_settings_module(monkeypatch):
    """Бе `SENTRY_ENVIRONMENT` муҳит аз `DJANGO_SETTINGS_MODULE` меояд.

    Тасдиқ аз ХУДИ тағйирёбандаи муҳит ҳисоб мешавад, на аз сатри «test»:
    санҷиш метавонад бо модули дигари танзимот давонда шавад (масалан базаи
    ҷудогонаи тест) ва сахт часпондани ном тестро ба муҳити давондан вобаста
    мекард — на ба рафтори кодe, ки санҷида мешавад.
    """
    import os

    monkeypatch.delenv("SENTRY_ENVIRONMENT", raising=False)
    expected = os.environ["DJANGO_SETTINGS_MODULE"].rsplit(".", 1)[-1]
    assert obs.sentry_options()["environment"] == expected


def test_environment_prefers_explicit_setting(monkeypatch):
    monkeypatch.setenv("SENTRY_ENVIRONMENT", "staging")
    assert obs.sentry_options()["environment"] == "staging"


# ---------------------------------------------------------------------------
# Sentry — тозакунии ҳодиса
# ---------------------------------------------------------------------------


def test_scrub_event_drops_body_cookies_and_query():
    event = obs.scrub_event(
        {
            "request": {
                "url": "https://app.example.com/api/v1/auth/login/?token=SECRET123",
                "method": "POST",
                "query_string": "token=SECRET123",
                "data": {"password": "hunter2", "email": "victim@example.com"},
                "cookies": {"sessionid": "abc"},
                "headers": {
                    "Authorization": "Bearer eyJhbGciOi",
                    "Cookie": "sessionid=abc",
                    "Content-Type": "application/json",
                    "X-Request-ID": "11111111-2222-4333-8444-555555555555",
                },
            }
        }
    )
    request = event["request"]
    assert request["url"] == "https://app.example.com/api/v1/auth/login/"
    assert "query_string" not in request
    assert "data" not in request
    assert "cookies" not in request
    assert set(request["headers"]) == {"Content-Type", "X-Request-ID"}
    assert "SECRET123" not in str(event)
    assert "hunter2" not in str(event)


def test_scrub_event_masks_sensitive_keys_and_text():
    event = obs.scrub_event(
        {
            "extra": {
                "password": "hunter2",
                "totp_secret": "JBSWY3DPEHPK3PXP",
                "note": "login failed for victim@example.com",
                "count": 3,
            }
        }
    )
    extra = event["extra"]
    assert extra["password"] == "***"
    assert extra["totp_secret"] == "***"
    assert "victim@example.com" not in extra["note"]
    assert "[email]" in extra["note"]
    # Қимати ғайрисатрӣ бетағйир мемонад — вагарна ҳодиса хондашаванда набуд.
    assert extra["count"] == 3


def test_scrub_event_cleans_exception_text_and_drops_locals():
    event = obs.scrub_event(
        {
            "exception": {
                "values": [
                    {
                        "type": "ValueError",
                        "value": "bad login for victim@example.com password=hunter2",
                        "stacktrace": {
                            "frames": [
                                {
                                    "filename": "views.py",
                                    "vars": {"password": "hunter2", "email": "v@e.com"},
                                }
                            ]
                        },
                    }
                ]
            }
        }
    )
    frame = event["exception"]["values"][0]["stacktrace"]["frames"][0]
    assert "vars" not in frame
    assert frame["filename"] == "views.py"
    value = event["exception"]["values"][0]["value"]
    assert "victim@example.com" not in value
    assert "hunter2" not in value


def test_scrub_event_keeps_user_id_only():
    event = obs.scrub_event(
        {"user": {"id": 42, "email": "victim@example.com", "username": "victim"}}
    )
    assert event["user"] == {"id": "42"}


def test_scrub_event_attaches_correlation_tags_unredacted():
    """Тег бояд ПАС аз тозакунӣ часпонида шавад.

    Тозакунандаи матн ҳар сатри 24+ аломатро токен мешуморад — ва UUID маҳз
    чунин сатр аст. Агар тартиб иваз шавад, `request_id` `[redacted]` мешавад
    ва пайванди Sentry ↔ лог ҳамон лаҳза мемирад.
    """
    from apps.common.context import TenantContext, clear_current_context, set_current_context

    request_id = "11111111-2222-4333-8444-555555555555"
    set_current_context(TenantContext(request_id=request_id, source="request"))
    try:
        event = obs.scrub_event({"extra": {}})
    finally:
        clear_current_context()
    assert event["tags"]["request_id"] == request_id


def test_scrub_event_is_fail_closed_on_garbage():
    assert obs.scrub_event(None) is None
    assert obs.scrub_event("not-an-event") is None


def test_scrub_breadcrumb_cleans_message_and_data():
    crumb = obs.scrub_breadcrumb(
        {"message": "sent to victim@example.com", "data": {"token": "abc", "ok": True}}
    )
    assert "victim@example.com" not in crumb["message"]
    assert crumb["data"]["token"] == "***"
    assert crumb["data"]["ok"] is True


def test_unknown_request_headers_are_dropped_by_default():
    """Рӯйхати САФЕД: сарлавҳаи НАВи номаълум бояд худкор партофта шавад."""
    event = obs.scrub_event(
        {"request": {"headers": {"X-Api-Key": "sk_live_x", "X-Portal-Token": "t"}}}
    )
    assert event["request"]["headers"] == {}
