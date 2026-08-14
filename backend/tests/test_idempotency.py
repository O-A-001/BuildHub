"""Idempotency-Key behaviour on unsafe writes."""

from __future__ import annotations

import pytest

from apps.memberships.models import Invitation

pytestmark = [pytest.mark.django_db, pytest.mark.api]

INVITE = "/api/v1/invitations/"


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
