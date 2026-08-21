"""Query string ҳеҷ гоҳ ба логи access-и ASGI намеравад.

【МАСЪАЛАИ ВОҚЕӢ】Логгери access-и uvicorn роҳро бо query-и ПУРРА чоп мекунад::

    WebSocket /ws/notifications/?token=eyJhbGciOi… [accepted]

Роҳи ``?token=`` дар WebSocket баста шуд ва пайвастшавӣ ``403`` мегирад — вале
худи ТОКЕН ба ҳар ҳол дар лог мемонад ва барои REST ҳанӯз кор мекунад. Дар
стеки зинда чен шуд: пас аз рад кардани пайвастшавӣ токени пурра дар
``docker logs`` буд ва бо он ``/auth/me/`` ``200`` дод.
"""

from __future__ import annotations

import logging

from apps.common.logging import QueryStringScrubber


def _record(*args: object) -> logging.LogRecord:
    return logging.LogRecord(
        name="uvicorn.access",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg='%s - "WebSocket %s" [accepted]',
        args=args,
        exc_info=None,
    )


def test_the_token_never_reaches_the_message():
    scrubber = QueryStringScrubber()
    record = _record(
        "172.23.0.8:38486", "/ws/notifications/?token=eyJhbGciOiJIUzI1NiJ9.payload.sig"
    )

    assert scrubber.filter(record) is True

    rendered = record.getMessage()
    assert "eyJhbGciOiJIUzI1NiJ9" not in rendered
    assert "token=" not in rendered
    # Роҳ бояд боқӣ монад — бе он лог барои ташхис бефоида мешавад.
    assert "/ws/notifications/" in rendered


def test_a_one_time_ticket_is_scrubbed_too():
    """Тикет якдафъаина аст, вале то истифода лог онро дошт."""
    scrubber = QueryStringScrubber()
    record = _record("10.0.0.1:5000", "/ws/notifications/?ticket=abc123def456")

    scrubber.filter(record)

    assert "abc123def456" not in record.getMessage()


def test_a_path_without_a_query_is_untouched():
    """КОНТРОЛИ МАНФӢ: филтр набояд сатрҳои муқаррариро тағйир диҳад."""
    scrubber = QueryStringScrubber()
    record = _record("10.0.0.1:5000", "/api/v1/health/live/")
    before = record.args

    scrubber.filter(record)

    assert record.args == before


def test_arguments_that_are_not_paths_are_untouched():
    """`?` дар матни оддӣ маънои query надорад — танҳо роҳ бурида мешавад."""
    scrubber = QueryStringScrubber()
    record = _record("кӣ ин ҷост?", "/api/v1/units/?page=2")

    scrubber.filter(record)

    assert record.args[0] == "кӣ ин ҷост?"
    assert record.args[1] == "/api/v1/units/"


def test_the_filter_survives_a_record_without_tuple_args():
    """Логгери бегона метавонад `dict` ё `None` диҳад — филтр набояд афтад."""
    scrubber = QueryStringScrubber()
    record = logging.LogRecord(
        name="uvicorn.access",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="сатри оддӣ",
        args=None,
        exc_info=None,
    )

    assert scrubber.filter(record) is True
    assert record.getMessage() == "сатри оддӣ"
