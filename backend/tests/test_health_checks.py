"""Phase 17.6 — ченкунии ВОҚЕИИ вобастагиҳо.

Мушкили аслӣ: ``ReadinessView`` танҳо база ва кэшро медид. Redis-и broker
метавонист мурда бошад ва сарҳад ҳамон вақт ``ready`` мегуфт — яъне ҳар
дархости навишт, ки вазифа ба навбат мемонад, хомӯшона мешикаст ва
Kubernetes pod-ро аз ротация намебаровард.

Ин файл ду чизро месанҷад:

1. ҳар ченкунӣ ВОҚЕАН иҷро мешавад ва нокомии он ба ``ready`` таъсир мекунад
   (танҳо барои онҳое, ки дар ``GATING_CHECKS``-анд);
2. ҳеҷ ченкунӣ ваъдаи дурӯғ намедиҳад — ``storage`` дар backend-и маҳаллӣ
   ошкоро мегӯяд, ки ҳеҷ дархости шабакавӣ иҷро НАШУД.
"""

from __future__ import annotations

import pytest

from apps.health import checks

pytestmark = [pytest.mark.django_db]

READY_URL = "/api/v1/health/ready/"
LIVE_URL = "/api/v1/health/live/"


def test_readiness_gates_on_three_dependencies():
    """Рӯйхати гейт ОШКОР аст — «дар ҷое пинҳон» будани он доми аслӣ буд."""
    assert checks.GATING_CHECKS == ("database", "cache", "broker")


def test_readiness_reports_every_check():
    payload = checks.readiness()

    assert set(payload["checks"]) == {"database", "cache", "broker"}
    assert set(payload["advisory"]) == {"storage"}
    assert payload["required"] == ["database", "cache", "broker"]
    # Шакли ``{ном: bool}`` қарордоди устувор аст (probe-ҳо ба он такя мекунанд).
    assert all(isinstance(value, bool) for value in payload["checks"].values())


def test_every_check_reports_latency_and_meaning():
    payload = checks.readiness()

    for name, detail in payload["details"].items():
        assert set(detail) == {"ok", "detail", "latency_ms"}, name
        assert detail["detail"], name  # маънои ченкунӣ ҳеҷ гоҳ холӣ намемонад
        assert detail["latency_ms"] >= 0, name


def test_local_storage_backend_says_it_measured_nothing(settings):
    """``ok=True`` бе эзоҳ ваъдаи дурӯғ мебуд: MinIO умуман санҷида нашуд."""
    settings.FILE_STORAGE_BACKEND = "local"

    result = checks.check_storage()

    assert result["ok"] is True
    assert "backend=local" in result["detail"]
    assert "ченкунии шабакавӣ иҷро нашуд" in result["detail"]


def test_storage_failure_is_reported_but_does_not_gate(monkeypatch):
    """Афтидани анбор набояд ҳамаи pod-ҳои web-ро аз ротация барорад."""
    monkeypatch.setattr(
        checks,
        "check_storage",
        lambda: {"ok": False, "detail": "EndpointConnectionError", "latency_ms": 1.0},
    )

    payload = checks.readiness()

    assert payload["advisory"]["storage"] is False
    assert payload["status"] == "ready"


def test_broker_failure_makes_the_pod_not_ready(monkeypatch):
    """Маҳз ин ҳолат буд, ки то Phase 17.6 хомӯшона мегузашт."""
    monkeypatch.setattr(
        checks,
        "check_broker",
        lambda: {"ok": False, "detail": "ConnectionRefusedError", "latency_ms": 2.0},
    )

    payload = checks.readiness()

    assert payload["status"] == "degraded"
    assert payload["checks"]["broker"] is False


@pytest.mark.api
def test_ready_endpoint_returns_503_when_a_gating_check_fails(api, monkeypatch):
    monkeypatch.setattr(
        checks,
        "check_database",
        lambda: {"ok": False, "detail": "OperationalError", "latency_ms": 1.0},
    )

    response = api.get(READY_URL)

    assert response.status_code == 503
    assert response.json()["status"] == "degraded"


@pytest.mark.api
def test_ready_endpoint_keeps_the_old_contract(api):
    """``checks.database`` ҳанӯз ``bool`` аст — probe-ҳои мавҷуда нашикастанд."""
    response = api.get(READY_URL)

    assert response.status_code == 200
    body = response.json()
    assert body["checks"]["database"] is True
    assert body["status"] == "ready"


@pytest.mark.api
def test_liveness_touches_no_dependency(api, monkeypatch):
    """Афтидани Redis набояд ба РЕСТАРТИ давомдори pod оварад."""

    def _boom():
        raise AssertionError("liveness набояд вобастагиро ламс кунад")

    monkeypatch.setattr(checks, "check_database", _boom)
    monkeypatch.setattr(checks, "check_cache", _boom)
    monkeypatch.setattr(checks, "check_broker", _boom)

    response = api.get(LIVE_URL)
    assert response.status_code == 200
    assert response.json()["status"] == "alive"


def test_worker_ping_reports_zero_without_claiming_celery_is_dead(monkeypatch):
    """«Ҳеҷ кас ҷавоб надод» ва «Celery хомӯш аст» ду чизи гуногунанд."""

    class _Control:
        @staticmethod
        def ping(timeout=1.0):
            return []

    monkeypatch.setattr(
        "config.celery.app", type("FakeApp", (), {"control": _Control})(), raising=False
    )

    result = checks.ping_workers(timeout=0.01)

    assert result["worker_count"] == 0
    assert result["ok"] is False
    assert "worker" in result["detail"]


def test_deep_status_covers_more_than_readiness(monkeypatch):
    monkeypatch.setattr(
        checks,
        "ping_workers",
        lambda timeout=1.0: {
            "ok": True,
            "detail": "1 worker ҷавоб дод",
            "latency_ms": 1.0,
            "worker_count": 1,
            "workers": ["celery@t"],
            "timeout_seconds": timeout,
        },
    )

    payload = checks.deep_status()

    assert set(payload["checks"]) == {"database", "cache", "broker", "storage", "celery_workers"}
    assert isinstance(payload["degraded"], list)
