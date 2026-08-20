"""Idempotency-Key behaviour on unsafe writes."""

from __future__ import annotations

import json

import pytest

from apps.memberships.models import Invitation

pytestmark = [pytest.mark.django_db, pytest.mark.api]

INVITE = "/api/v1/invitations/"
API_KEYS = "/api/v1/integrations/api-keys/"


def _enable_api_access(company) -> None:
    """``api_access``-ро мекушояд.

    ``make_company`` обунаи trial-и БЕ план месозад, ки ҳеҷ entitlement
    надорад — яъне дарвозаи имконият `POST /integrations/api-keys/`-ро 403
    мекунад. Ҳамон роҳи `tests/test_integrations_api_keys.py:78` истифода
    мешавад: override-и обуна, бе сохтани каталоги пурраи планҳо.
    """
    from apps.subscriptions.models import Subscription

    subscription = Subscription.objects.get(company=company)
    subscription.entitlements = {"api_access": True}
    subscription.save(update_fields=["entitlements", "updated_at"])


def test_same_key_same_body_replays(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    body = {"channel": "email", "email": "x@example.com", "roles": []}
    r1 = client.post(INVITE, body, format="json", HTTP_IDEMPOTENCY_KEY="k1")
    r2 = client.post(INVITE, body, format="json", HTTP_IDEMPOTENCY_KEY="k1")
    assert r1.status_code == 201 and r2.status_code == 201
    assert r1.json()["id"] == r2.json()["id"]
    assert Invitation.objects.filter(email="x@example.com").count() == 1


def test_same_key_different_body_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    client.post(
        INVITE,
        {"channel": "email", "email": "a@example.com"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="k2",
    )
    resp = client.post(
        INVITE,
        {"channel": "email", "email": "b@example.com"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="k2",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "idempotency_key_conflict"


def test_missing_key_rejected(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(INVITE, {"channel": "email", "email": "a@example.com"}, format="json")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "idempotency_key_missing"


def test_a_failed_request_does_not_poison_the_key(make_company, auth_client):
    """Хатои handler набояд калидро як шабонарӯз бандад.

    *** ЧАРО ИН МУҲИМ АСТ ***

    Сабт бо ҳолати `in_progress` ПЕШ аз даъвати handler сохта мешавад — маҳз
    ин ду дархости ҳамзамонро аз ҳам ҷудо мекунад. Вале агар handler хато
    партояд, сабт то `IDEMPOTENCY_TTL_SECONDS` (24 соат) дар ҳамон ҳолат
    мемонад ва ҳар такрори ҳамон калид `409 idempotency_in_progress` мегирад.

    Барои телефони саҳроии Phase 15 ин фалокат аст: навбати офлайн калидро
    нигоҳ медорад ва ҳамон амалро такрор мефиристад. Як хатои муваққатии
    валидатсия дастгоҳро як шабонарӯз мебаст, ва корбар сабабро намедид.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    bad = client.post(INVITE, {"channel": "email"}, format="json", HTTP_IDEMPOTENCY_KEY="k3")
    assert bad.status_code == 400, bad.json()

    # ҲАМОН калид, баданӣ дуруст — бояд гузарад, на `idempotency_in_progress`.
    good = client.post(
        INVITE,
        {"channel": "email", "email": "retry@example.com", "roles": []},
        format="json",
        HTTP_IDEMPOTENCY_KEY="k3",
    )
    assert good.status_code == 201, good.json()
    assert Invitation.objects.filter(email="retry@example.com").count() == 1


def test_replayed_body_survives_uuid_and_decimal(make_company, auth_client):
    """Ҷавоби нигоҳдошташуда бояд бо ҷавоби аслӣ АЙНАН як бошад.

    `response.data`-и DRF объектҳои хоми `UUID`/`Decimal`/`datetime` дорад ва
    `JSONField` онҳоро қабул намекунад. То ин ислоҳ ҳар view бояд худаш
    баданро тоза мекард — ва се фаза паиҳам ҳамин домро гирифтанд (Phase 13
    ҳуҷҷат, Phase 14 қарори тасдиқ, Phase 15 санҷиш). Ҳолат хеле нофаҳмо буд:
    амал муваффақ мешуд, вале ТАКРОР 500 медод.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    body = {"channel": "email", "email": "uuid@example.com", "roles": []}

    first = client.post(INVITE, body, format="json", HTTP_IDEMPOTENCY_KEY="k4")
    replay = client.post(INVITE, body, format="json", HTTP_IDEMPOTENCY_KEY="k4")

    assert first.status_code == 201, first.json()
    assert replay.status_code == 201, replay.json()
    # Айнан як — на танҳо `id`, балки тамоми бадан.
    assert replay.json() == first.json()


# --- W2-E: сирри якдафъаина набояд ба ҷадвали идемпотентӣ афтад ---
#
# Далели зинда, ки ин назариявӣ нест: дар пойгоҳи корӣ сатри ``saas_signup``
# бо JWT-и воқеии 484-аломата ва ``csrf_token``-и 43-аломата ёфт шуд, ва
# ``api_key_create``/``webhook_create`` ҳамон роҳро доранд. Ҳар се serializer
# маҳз барои он навишта шудаанд, ки сирр ЯК БОР нишон дода шавад.


def test_a_one_time_secret_never_reaches_the_idempotency_table(make_company, auth_client):
    from apps.common.models import IdempotencyRecord

    company, owner, _ = make_company("Acme", slug="acme")
    _enable_api_access(company)
    client = auth_client(owner, company)
    resp = client.post(
        API_KEYS,
        {"name": "audit", "scopes": ["projects.read"]},
        format="json",
        HTTP_IDEMPOTENCY_KEY="secret-k1",
    )
    assert resp.status_code == 201
    raw_key = resp.json()["key"]
    assert raw_key, "сарҳад бояд калиди хомро як бор баргардонад"

    record = IdempotencyRecord.objects.get(scope="api_key_create", key="secret-k1")
    stored = json.dumps(record.response_body, ensure_ascii=False)
    assert raw_key not in stored, "калиди хом дар ҷадвали идемпотентӣ нигоҳ дошта шуд"
    assert record.response_body["key"] == "__redacted_secret__"


def test_a_replay_of_a_secret_bearing_response_is_refused(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _enable_api_access(company)
    client = auth_client(owner, company)
    body = {"name": "audit", "scopes": ["projects.read"]}
    first = client.post(API_KEYS, body, format="json", HTTP_IDEMPOTENCY_KEY="secret-k2")
    assert first.status_code == 201

    second = client.post(API_KEYS, body, format="json", HTTP_IDEMPOTENCY_KEY="secret-k2")
    assert second.status_code == 409
    payload = second.json()
    assert payload["error"]["code"] == "idempotency_secret_not_replayable"
    # Такрор набояд калиди дуюм созад — амал ҳамон як бор иҷро шудааст.
    from apps.integrations.models_api_key import ApiKey

    assert ApiKey.objects.filter(company=company, name="audit").count() == 1


def test_a_structural_key_deep_in_a_domain_body_is_not_treated_as_a_secret():
    """``key``-и дохили бадани домен ШИНОСА аст, на эътимоднома.

    *** КАМБУДИИ ВОҚЕӢ, КИ ИН ТЕСТ МЕБАНДАД ***

    Сипари сирр аз рӯи НОМ ва дар ҳамаи сатҳҳо кор мекард. Дар натиҷа
    ``POST /construction/inspections/{id}/start/`` — сарҳаде, ки ҳеҷ сирре
    надорад — баданеро нигоҳ медошт, ки дар он ҳар коди банди рӯйхати санҷиш
    (``template_snapshot.items[].key``, ниг. ``build_snapshot``) ниқоб шуда
    буд, ва ҳар ТАКРОР ба ҷои ҷавоби кӯҳна 409
    ``idempotency_secret_not_replayable`` мегирифт. Барои мизоҷи офлайни
    саҳроӣ ин маҳз ҳамон ҳолатест, ки идемпотентӣ барои пешгирии он ҳаст.

    Дар айни замон сирри ВОҚЕИИ бо номи ``key`` (``ApiKeyCreatedSerializer``,
    решаи бадан) бояд ҳамоно ниқоб шавад — ҳарду тараф ин ҷо санҷида мешавад.
    """
    from apps.common.idempotency import _REDACTED, _redact, _redacted_fields

    domain_body = {
        "id": "d3ad",
        "status": "in_progress",
        "template_snapshot": {"items": [{"key": "SAFETY-01", "title": "Ҳалқаи бехатарӣ"}]},
    }
    safe = _redact(domain_body)
    assert safe["template_snapshot"]["items"][0]["key"] == "SAFETY-01"
    assert _redacted_fields(safe) == set(), "бадани бе сирр набояд такрорнашаванда шавад"

    secret_body = {"id": "cafe", "name": "audit", "key": "raw-api-key-value"}
    masked = _redact(secret_body)
    assert masked["key"] == _REDACTED
    assert _redacted_fields(masked) == {"key"}


def test_a_response_without_secrets_still_replays_normally(make_company, auth_client):
    """Муҳофиз аз ислоҳи аз ҳад васеъ: ниқоб набояд роҳи муқаррариро бишиканад."""
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    body = {"channel": "email", "email": "plain@example.com", "roles": []}
    r1 = client.post(INVITE, body, format="json", HTTP_IDEMPOTENCY_KEY="plain-k1")
    r2 = client.post(INVITE, body, format="json", HTTP_IDEMPOTENCY_KEY="plain-k1")
    assert r1.status_code == 201 and r2.status_code == 201
    assert r1.json()["id"] == r2.json()["id"]
