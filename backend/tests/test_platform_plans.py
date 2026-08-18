"""Phase 11.18 — идораи каталоги планҳо аз панели платформа.

Ин файл се чизро месанҷад:

* **сарҳадро** — кӣ каталогро тағйир дода метавонад ва кӣ не;
* **қоидаи ягонаи ҳазф** — hard delete умуман вуҷуд надорад, танҳо архив;
* **қарори ошкори архив** — плани архившуда аз каталоги ОММАВӢ мебарояд, вале
  обунаи МАВҶУДА бетағйир кор мекунад (маҳз ин ду ҷумла қарори меъмории
  ``services_plans`` мебошанд ва тест онҳоро дар як ҷо исбот мекунад).
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError as DjangoValidationError

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.common.api.errors import DEFAULT_HTTP_STATUS, ErrorCode
from apps.platform_admin.constants import PlatformRole
from apps.subscriptions import services_entitlements as entitlements
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.limit_registry import Limit
from apps.subscriptions.models import BillingPeriod, Plan, Subscription
from tests.test_platform_admin import error_code, make_platform_user, platform_client

PLANS_URL = "/api/v1/platform/plans/"
REORDER_URL = "/api/v1/platform/plans/reorder/"
PUBLIC_CATALOG_URL = "/api/v1/plans/"


def make_plan(code: str, **kwargs) -> Plan:
    defaults = {
        "name": code.title(),
        "billing_period": BillingPeriod.MONTHLY,
        "monthly_price": Decimal("100.00"),
        "annual_price": Decimal("1000.00"),
    }
    defaults.update(kwargs)
    return Plan.objects.create(code=code, **defaults)


# =============================================================================
# 1. Реестри хатоҳои НАВ — се ҷой (код, статус, синф)
# =============================================================================
NEW_ERROR_CODES: dict[str, int] = {
    "plan_feature_unknown": 422,
    "usage_window_invalid": 422,
}


def test_new_error_codes_are_registered_in_three_places():
    """Ҳар коди нав дар ``ErrorCode`` + ``DEFAULT_HTTP_STATUS`` + синфи ``AppError``.

    Бе яке аз ин се handler статуси пешфарзи 500-ро мегирад ва мизоҷ ҳеҷ гоҳ
    коди устувор намебинад — маҳз ҳамин доми блокҳои пешин.
    """
    for code, status in NEW_ERROR_CODES.items():
        attribute = code.upper()
        assert hasattr(ErrorCode, attribute), f"ErrorCode.{attribute} нест"
        assert getattr(ErrorCode, attribute) == code
        assert DEFAULT_HTTP_STATUS[code] == status, code

        classes = [
            obj
            for obj in vars(err).values()
            if isinstance(obj, type) and issubclass(obj, err.AppError) and obj.code == code
        ]
        assert len(classes) == 1, f"барои {code} дақиқан як синф лозим аст"
        assert classes[0]().http_status == status, code


# =============================================================================
# 2. Сохтан + валидатсия аз реестри КОД
# =============================================================================
@pytest.mark.django_db
def test_create_plan_and_audit(make_user):
    user, _membership = make_platform_user(make_user)
    response = platform_client(user).post(
        PLANS_URL,
        {
            "code": "growth",
            "name": "Growth",
            "billing_period": BillingPeriod.ANNUAL,
            "annual_price": "12000.00",
            "trial_days": 21,
            "entitlements": {Feature.CRM: True, Feature.FINANCE: False},
            "limits": {Limit.USERS: 50, Limit.PROJECTS: None},
        },
        format="json",
    )
    assert response.status_code == 201, response.json()
    body = response.json()
    assert body["code"] == "growth"
    assert body["entitlements"][Feature.CRM] is True
    # ``None`` ҚАСДАН нигоҳ дошта мешавад — он БЕМАҲДУДИЯТ аст, на ``0``.
    assert body["limits"][Limit.PROJECTS] is None
    assert body["is_archived"] is False
    assert body["active_subscriptions"] == 0

    event = AuditEvent.objects.filter(action="platform.plan_created").first()
    assert event is not None
    assert event.severity == AuditEvent.Severity.CRITICAL
    assert event.source == "platform"
    assert event.metadata["plan_code"] == "growth"


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("field", "payload"),
    [
        ("entitlements", {"crm_pro": True}),
        ("limits", {"seats": 10}),
    ],
)
def test_unknown_registry_key_is_422(make_user, field, payload):
    """Калиди берун аз реестри КОД → ``plan_feature_unknown`` (422).

    Ин ҷо маҳз 422 интизор меравад, на 400: JSON шаклан дуруст аст ва хато
    дар МАЗМУН аст. ``details`` рӯйхати пурраи калидҳои эътирофшударо дорад,
    то панел онро бе дархости дуюм нишон диҳад.
    """
    user, _membership = make_platform_user(make_user)
    response = platform_client(user).post(
        PLANS_URL,
        {"code": "broken", "name": "Broken", field: payload},
        format="json",
    )
    assert response.status_code == 422, response.json()
    assert error_code(response) == "plan_feature_unknown"
    details = response.json()["error"]["details"]
    assert details["field"] == field
    assert details["unknown"] == sorted(payload)
    assert details["known"]
    assert not Plan.objects.filter(code="broken").exists()


@pytest.mark.django_db
def test_duplicate_code_is_rejected(make_user):
    user, _membership = make_platform_user(make_user)
    make_plan("starter")
    response = platform_client(user).post(
        PLANS_URL, {"code": "starter", "name": "Дубл"}, format="json"
    )
    assert response.status_code == 400
    assert error_code(response) == "validation_error"


@pytest.mark.django_db
def test_plan_code_is_immutable(make_user):
    """``Subscription.plan_code``/``BillingInvoice.plan_code`` нусхаи мунҷамиданд."""
    user, _membership = make_platform_user(make_user)
    plan = make_plan("starter")
    response = platform_client(user).patch(
        f"{PLANS_URL}{plan.pk}/", {"code": "starter-v2"}, format="json"
    )
    assert response.status_code == 400
    assert error_code(response) == "validation_error"


@pytest.mark.django_db
def test_patch_updates_fields_and_audits(make_user):
    user, _membership = make_platform_user(make_user)
    plan = make_plan("starter", monthly_price=Decimal("100.00"))
    response = platform_client(user).patch(
        f"{PLANS_URL}{plan.pk}/",
        {"name": "Starter Plus", "monthly_price": "150.00", "is_public": False},
        format="json",
    )
    assert response.status_code == 200, response.json()
    assert response.json()["name"] == "Starter Plus"
    assert response.json()["monthly_price"] == "150.00"
    assert response.json()["is_public"] is False
    assert AuditEvent.objects.filter(action="platform.plan_updated").exists()


# =============================================================================
# 3. Архив — ягона роҳи хориҷкунӣ; hard delete умуман нест
# =============================================================================
@pytest.mark.django_db
def test_hard_delete_is_forbidden(make_user):
    """Ду қулф: ``DELETE`` дар router нест ВА ``Plan.delete()`` худаш мепартояд."""
    user, _membership = make_platform_user(make_user)
    plan = make_plan("legacy")

    response = platform_client(user).delete(f"{PLANS_URL}{plan.pk}/")
    assert response.status_code == 405

    with pytest.raises(DjangoValidationError):
        plan.delete()
    assert Plan.objects.filter(pk=plan.pk).exists()


@pytest.mark.django_db
def test_archive_plan_with_live_subscription_is_allowed(make_user, make_company):
    """ҚАРОРИ ОШКОР: план бо обунаи фаъол архив мешавад.

    Архив ду чизи ҷудо мекунад — план аз каталоги ОММАВӢ мебарояд, вале
    обунаи мавҷуда бетағйир кор мекунад. Ҳарду дар ҳамин як тест исбот
    мешаванд, то ҳеҷ кас яке аз онҳоро бе дигаре тағйир надиҳад.
    """
    user, _membership = make_platform_user(make_user)
    company, _owner, _m = make_company(name="Live LLC", slug="live-llc")
    plan = make_plan("pro", entitlements={Feature.CRM: True}, limits={Limit.USERS: 10})
    Subscription.objects.filter(company=company).update(
        plan=plan, plan_code=plan.code, status=Subscription.Status.ACTIVE
    )

    # То архив план дар каталоги оммавӣ ҳаст.
    assert "pro" in {row["code"] for row in _public_catalog()}

    response = platform_client(user).post(f"{PLANS_URL}{plan.pk}/archive/", {}, format="json")
    assert response.status_code == 200, response.json()
    body = response.json()
    assert body["is_archived"] is True
    assert body["archived_at"] is not None
    # Рақами обунаҳои зинда ба ҷавоб меравад — қарорро огоҳона мекунад.
    assert body["active_subscriptions"] == 1

    # 1) Аз каталоги ОММАВӢ баромад.
    assert "pro" not in {row["code"] for row in _public_catalog()}

    # 2) Обунаи мавҷуда БЕТАҒЙИР кор мекунад.
    company.refresh_from_db()
    assert entitlements.has_feature(company, Feature.CRM) is True
    assert entitlements.get_limit(company, Limit.USERS) == 10

    assert AuditEvent.objects.filter(action="platform.plan_archived").exists()


@pytest.mark.django_db
def test_archive_is_idempotent(make_user):
    user, _membership = make_platform_user(make_user)
    plan = make_plan("legacy")
    client = platform_client(user)
    assert client.post(f"{PLANS_URL}{plan.pk}/archive/", {}, format="json").status_code == 200
    assert client.post(f"{PLANS_URL}{plan.pk}/archive/", {}, format="json").status_code == 200
    # Такрор сатри дуюми аудит НАМЕСОЗАД — журнал бо ҳодисаи бемаъно пур нашавад.
    assert AuditEvent.objects.filter(action="platform.plan_archived").count() == 1


# =============================================================================
# 4. Тартиби каталог
# =============================================================================
@pytest.mark.django_db
def test_reorder_changes_catalog_order(make_user):
    user, _membership = make_platform_user(make_user)
    first = make_plan("aaa", sort_order=1)
    second = make_plan("bbb", sort_order=2)
    third = make_plan("ccc", sort_order=3)

    response = platform_client(user).post(
        REORDER_URL,
        {
            "items": [
                {"id": str(third.pk), "sort_order": 1},
                {"id": str(second.pk), "sort_order": 2},
                {"id": str(first.pk), "sort_order": 3},
            ]
        },
        format="json",
    )
    assert response.status_code == 200, response.json()
    assert [row["code"] for row in response.json()] == ["ccc", "bbb", "aaa"]
    # Каталоги ОММАВӢ ҳамон тартибро мебинад.
    assert [row["code"] for row in _public_catalog()] == ["ccc", "bbb", "aaa"]
    assert AuditEvent.objects.filter(action="platform.plans_reordered").exists()


@pytest.mark.django_db
def test_reorder_of_a_large_catalog_does_not_blow_up_on_the_audit_label(make_user):
    """Каталоги калон набояд `plans/reorder/`-ро бо 500 кушад.

    Регрессия аз маҷмӯаи manual-и Phase 18: `reorder_plans` ҳамаи кодҳоро бо
    вергул мепайваст ва `AuditEvent.entity_label` (`max_length=255`) дар
    каталоги 19-планӣ 284 аломат мегирифт → `DataError: value too long` →
    ТАМОМИ транзаксия меафтод ва оператор ба ҷои тартиби нав 500 медид.

    Ин ҷо 30 плани дарозкод (30×~30 аломат ≈ 900) фиристода мешавад: агар
    буриш набошад, дархост 500 медиҳад. Рӯйхати ПУРРА бояд дар `new_values`
    боқӣ монад — буриш набояд маълумотро гум кунад.
    """
    user, _membership = make_platform_user(make_user)
    codes = [f"plan-with-a-deliberately-long-code-{index:02d}" for index in range(30)]
    plans = [make_plan(code, sort_order=index) for index, code in enumerate(codes)]

    # `+ 1000` кафолат медиҳад, ки ҲАР сатр воқеан навишта шавад: `reorder_plans`
    # планеро, ки `sort_order`-и он аллакай рост аст, мепарад — ва он гоҳ тест
    # аз рӯи рақами тасодуфан камшуда ҳисоб мекард.
    response = platform_client(user).post(
        REORDER_URL,
        {
            "items": [
                {"id": str(plan.pk), "sort_order": 1000 + len(plans) - index}
                for index, plan in enumerate(plans)
            ]
        },
        format="json",
    )

    assert response.status_code == 200, response.json()
    assert [row["code"] for row in response.json()] == list(reversed(codes))

    event = AuditEvent.objects.get(action="platform.plans_reordered")
    label_limit = AuditEvent._meta.get_field("entity_label").max_length
    assert len(event.entity_label) <= label_limit
    assert event.entity_label.endswith(f"…ва боз {len(codes) - 5}")
    # Тамға бурида шуд, вале ҳеҷ маълумот гум нашуд.
    assert set(event.new_values) == set(codes)
    assert event.metadata["count"] == len(codes)


@pytest.mark.django_db
def test_audit_record_truncates_every_bounded_text_field(make_user):
    """`audit.record` набояд ҳеҷ гоҳ сабаби нокомии амали корбар шавад.

    Дарозии тамға аз МАЪЛУМОТ меояд, пас ҳеҷ даъваткунанда онро кафолат дода
    наметавонад. Ҳадҳо аз ХУДИ модел гирифта мешаванд, то тест ҳангоми
    тағйири миграция кӯҳна нашавад.
    """
    from apps.audit import services as audit

    bounded = ("action", "category", "entity_type", "entity_id", "entity_label")
    limits = {name: AuditEvent._meta.get_field(name).max_length for name in bounded}

    event = audit.record(
        "x" * (limits["action"] + 50),
        entity_type="y" * (limits["entity_type"] + 50),
        entity_id="z" * (limits["entity_id"] + 50),
        entity_label="w" * (limits["entity_label"] + 50),
        category="c" * (limits["category"] + 50),
    )

    event.refresh_from_db()
    for name, limit in limits.items():
        value = getattr(event, name)
        assert len(value) == limit, name
        assert value.endswith("…"), name


@pytest.mark.django_db
def test_reorder_with_unknown_id_changes_nothing(make_user):
    """ID-и ношинос ТАМОМИ амалро рад мекунад — ҷавоби қисман иҷрошуда нест."""
    user, _membership = make_platform_user(make_user)
    plan = make_plan("aaa", sort_order=1)
    response = platform_client(user).post(
        REORDER_URL,
        {
            "items": [
                {"id": str(plan.pk), "sort_order": 9},
                {"id": "00000000-0000-0000-0000-000000000000", "sort_order": 1},
            ]
        },
        format="json",
    )
    assert response.status_code == 404
    assert error_code(response) == "plan_not_found"
    plan.refresh_from_db()
    assert plan.sort_order == 1


# =============================================================================
# 5. Рӯйхат, филтрҳо ва дарвоза
# =============================================================================
@pytest.mark.django_db
def test_list_shows_archived_and_filters(make_user):
    user, _membership = make_platform_user(make_user)
    make_plan("alpha")
    archived = make_plan("omega")
    archived.archive()
    client = platform_client(user)

    codes = {row["code"] for row in client.get(PLANS_URL).json()["results"]}
    assert {"alpha", "omega"} <= codes  # панел ҲАМАРО мебинад

    only_archived = client.get(PLANS_URL, {"archived": "true"}).json()["results"]
    assert [row["code"] for row in only_archived] == ["omega"]

    only_live = client.get(PLANS_URL, {"archived": "false"}).json()["results"]
    assert [row["code"] for row in only_live] == ["alpha"]

    found = client.get(PLANS_URL, {"q": "alph"}).json()["results"]
    assert [row["code"] for row in found] == ["alpha"]


@pytest.mark.security
@pytest.mark.django_db
def test_ordinary_user_gets_404(make_company):
    """Мавҷудияти сарҳади платформа ба корбари оддӣ ошкор намешавад."""
    _company, owner, _membership = make_company()
    assert platform_client(owner).get(PLANS_URL).status_code == 404


@pytest.mark.security
@pytest.mark.django_db
def test_support_role_can_read_but_not_write(make_user):
    """``support`` ``plan_manage`` надорад, вале каталогро ХОНДА метавонад.

    Истиснои ЯГОНАИ апп ва он ошкоро дар
    ``views_plans._PlanBaseView.get_required_platform_permission`` сохта
    шудааст: оператори дастгирӣ бояд плани муштариро бифаҳмад, вале нархро
    иваз карда наметавонад.
    """
    user, _membership = make_platform_user(make_user, role=PlatformRole.SUPPORT)
    make_plan("alpha")
    client = platform_client(user)

    assert client.get(PLANS_URL).status_code == 200
    denied = client.post(PLANS_URL, {"code": "x", "name": "X"}, format="json")
    assert denied.status_code == 403
    assert error_code(denied) == "platform_access_denied"
    assert denied.json()["error"]["details"]["required_permission"] == "platform.plan_manage"


@pytest.mark.django_db
def test_billing_role_can_manage_plans(make_user):
    """``billing`` ``plan_manage`` дорад — нархнома кори тими ҳамин нақш аст."""
    user, _membership = make_platform_user(make_user, role=PlatformRole.BILLING)
    response = platform_client(user).post(
        PLANS_URL, {"code": "team", "name": "Team"}, format="json"
    )
    assert response.status_code == 201, response.json()


def _public_catalog() -> list[dict]:
    """Каталоги ОММАВӢ (``GET /api/v1/plans/``) — бе ҳеҷ auth."""
    from rest_framework.test import APIClient

    response = APIClient().get(PUBLIC_CATALOG_URL)
    assert response.status_code == 200
    return response.json()
