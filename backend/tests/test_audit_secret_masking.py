"""Журнали audit набояд сирри ХОМ нигоҳ дорад.

``audit.record`` ҳар payload-ро аз ``safe_json`` мегузаронад
(``apps/audit/services.py``), яъне ``SENSITIVE_KEYS``-и
``apps/common/utils/masking.py`` ягона садди байни сирр ва ҷадвали append-only
аст. Журнал бо тарҳ ҳазф намешавад — калиде, ки як бор хом навишта шуд, дигар
бароварда намешавад.

Регрессия: ``signature``, ``api_key``, ``apikey`` ва ``authorization`` дар
рӯйхат НАБУДАНД. Далели нопурра будан ин буд, ки
``apps/subscriptions/services_billing.py`` маҷбур шуд маҷмӯи ХУДРО эълон кунад.
"""

from __future__ import annotations

import json

import pytest

from apps.audit import services as audit
from apps.audit.models import AuditEvent

pytestmark = [pytest.mark.django_db]

#: Сатрҳое, ки набояд дар ҳеҷ ҷои сатри журнал пайдо шаванд.
_SECRET_VALUES = {
    "signature": "sha256=6f1c0ddeadbeefc0ffee",
    "api_key": "bh_live_SECRETKEY111",
    "apikey": "bh_live_SECRETKEY222",
    "authorization": "Bearer SECRETBEARER333",
    "client_secret": "cs_SECRET444",
    "secret_key": "sk_SECRET555",
    "private_key": "-----BEGIN KEY----- SECRET666",
    "webhook_secret": "whsec_SECRET777",
}


def test_audit_record_masks_keys_and_signatures(make_company):
    company, owner, membership = make_company()

    event = audit.record(
        "integration.webhook.received",
        company=company,
        actor=owner,
        membership=membership,
        entity_type="Webhook",
        entity_id="00000000-0000-0000-0000-000000000001",
        new_values={**_SECRET_VALUES, "prefix": "bh_live", "nested": [dict(_SECRET_VALUES)]},
    )

    row = AuditEvent.objects.get(pk=event.pk)
    for key in _SECRET_VALUES:
        assert row.new_values[key] == "***", key
        assert row.new_values["nested"][0][key] == "***", key
    # Маълумоти ОШКОРИ ташхисӣ мемонад.
    assert row.new_values["prefix"] == "bh_live"

    # Ва ҳеҷ сатри сирр дар ҳеҷ ҷои сатр (``old_values``, ``metadata``…) нест.
    dumped = json.dumps(
        AuditEvent.objects.filter(pk=event.pk).values(
            "old_values", "new_values", "metadata", "reason", "entity_label"
        )[0],
        default=str,
        ensure_ascii=False,
    )
    for value in _SECRET_VALUES.values():
        assert value not in dumped, value


def test_audit_record_masks_secrets_in_old_values_too(make_company):
    company, owner, membership = make_company()

    event = audit.record(
        "integration.api_key.rotate",
        company=company,
        actor=owner,
        membership=membership,
        old_values={"api_key": "bh_live_OLDSECRET", "prefix": "bh_old"},
        new_values={"api_key": "bh_live_NEWSECRET", "prefix": "bh_new"},
    )

    row = AuditEvent.objects.get(pk=event.pk)
    assert row.old_values == {"api_key": "***", "prefix": "bh_old"}
    assert row.new_values == {"api_key": "***", "prefix": "bh_new"}
