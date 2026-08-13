"""Phase 11.3 — роҳбалади онбординг.

Қоидаи марказӣ, ки ин файл онро мебандад (§5): **ҳеҷ қадам completion-и
қалбакӣ намегирад**. ``POST …/complete/`` шарти ВОҚЕИИ доменро иҷро мекунад
ва ҳангоми нокомӣ 422 бо сабаби мошинӣ медиҳад. Бе ин қоида роҳбалад ба
рӯйхати checkbox-и ороишӣ табдил меёфт: корбар «ҳама тайёр» мегирифт ва ба
мизи кории ХОЛӢ меафтод.

Ҳамчунин санҷида мешавад, ки ``finish`` рӯйхати сабтшударо БОВАР намекунад ва
шартҳоро аз нав аз домен мехонад.
"""

from __future__ import annotations

import pytest
from django.core.management import call_command

from apps.common.api.errors import ErrorCode
from apps.companies.models_onboarding import CompanyOnboarding
from apps.companies.onboarding_steps import (
    ONBOARDING_STEP_CODES,
    ONBOARDING_STEPS,
    REQUIRED_STEP_CODES,
)

pytestmark = [pytest.mark.django_db, pytest.mark.api]

STATE_URL = "/api/v1/onboarding/"
FINISH_URL = "/api/v1/onboarding/finish/"


def complete_url(code: str) -> str:
    return f"/api/v1/onboarding/steps/{code}/complete/"


def skip_url(code: str) -> str:
    return f"/api/v1/onboarding/steps/{code}/skip/"


@pytest.fixture
def owner_client(auth_client, make_company):
    company, owner, _membership = make_company()
    return auth_client(owner, company), company, owner


def make_project(company, code: str = "P-001"):
    from apps.projects.models import Project

    return Project.objects.create(
        company=company, name="Лоиҳаи аввал", code=code, status=Project.Status.ACTIVE
    )


def satisfy_required(company):
    """Ҳамаи шартҳои ҲАТМИРО воқеан иҷро мекунад (бе ҳеҷ байрақи қалбакӣ)."""
    from datetime import timedelta

    from django.utils import timezone

    from apps.memberships.models import Invitation

    company.legal_name = "ҶДММ «Алфа»"
    company.save(update_fields=["legal_name", "updated_at"])

    from apps.files.models import FileObject

    logo = FileObject.objects.create(
        company=company,
        original_filename="logo.png",
        object_key=f"logo-{company.pk}.png",
        bucket="test",
        content_type="image/png",
        size=10,
        status=FileObject.Status.READY,
    )
    company.logo = logo
    company.save(update_fields=["logo", "updated_at"])

    Invitation.objects.create(
        company=company,
        channel=Invitation.Channel.EMAIL,
        email="hamkor@example.com",
        target_normalized="hamkor@example.com",
        token_hash="x" * 64,
        expires_at=timezone.now() + timedelta(days=1),
    )
    make_project(company)
    call_command("seed_plans")
    from apps.subscriptions.models import Plan, Subscription

    subscription = Subscription.objects.for_company(company).get()
    subscription.plan = Plan.objects.get(code="starter")
    subscription.plan_code = "starter"
    subscription.save(update_fields=["plan", "plan_code", "updated_at"])


# =============================================================================
# 1. Реестри қадамҳо
# =============================================================================
def test_registry_shape():
    assert len(ONBOARDING_STEPS) == 8
    assert ONBOARDING_STEP_CODES == (
        "company_profile",
        "branding",
        "regional",
        "invite_team",
        "first_project",
        "modules",
        "website",
        "finish",
    )
    assert [step.order for step in ONBOARDING_STEPS] == list(range(1, 9))
    # `website` ягона қадами ғайриҳатмист.
    assert [step.code for step in ONBOARDING_STEPS if not step.required] == ["website"]
    # `finish` худро талаб намекунад — вагарна шарт даврӣ мешуд.
    assert "finish" not in REQUIRED_STEP_CODES


# =============================================================================
# 2. Ҳолат
# =============================================================================
def test_state_is_created_lazily(owner_client):
    client, company, _owner = owner_client
    response = client.get(STATE_URL)
    assert response.status_code == 200, response.data

    body = response.data
    assert body["total"] == 8
    assert body["completed_count"] == 0
    assert body["progress_percent"] == 0
    assert body["current_step"] == "company_profile"
    assert {step["status"] for step in body["steps"]} == {"pending"}
    assert CompanyOnboarding.objects.for_company(company).exists()


def test_state_reports_live_satisfaction(owner_client):
    """`satisfied` аз ДОМЕН меояд, на аз рӯйхати сабтшуда."""
    client, company, _owner = owner_client
    before = {s["code"]: s["satisfied"] for s in client.get(STATE_URL).data["steps"]}
    assert before["first_project"] is False

    make_project(company)
    after = {s["code"]: s["satisfied"] for s in client.get(STATE_URL).data["steps"]}
    assert after["first_project"] is True
    # ҳанӯз тасдиқ нашудааст — `status` бетағйир аст.
    assert client.get(STATE_URL).data["completed_count"] == 0


# =============================================================================
# 3. Complete — бе шарти воқеӣ 422
# =============================================================================
def test_complete_without_real_condition_is_rejected(owner_client):
    client, _company, _owner = owner_client
    response = client.post(complete_url("first_project"))
    assert response.status_code == 422
    assert response.data["error"]["code"] == ErrorCode.ONBOARDING_STEP_INVALID
    assert response.data["error"]["details"]["step"] == "first_project"
    assert response.data["error"]["details"]["reason"] == "completion_check_failed"


def test_complete_after_real_action(owner_client):
    client, company, _owner = owner_client
    make_project(company)
    response = client.post(complete_url("first_project"))
    assert response.status_code == 200, response.data
    steps = {step["code"]: step["status"] for step in response.data["steps"]}
    assert steps["first_project"] == "completed"
    assert response.data["completed_count"] == 1
    assert response.data["status"] == CompanyOnboarding.Status.IN_PROGRESS


def test_complete_unknown_step_is_404(owner_client):
    client, _company, _owner = owner_client
    assert client.post(complete_url("no-such-step")).status_code == 404


# =============================================================================
# 4. Skip — танҳо қадами ғайриҳатмӣ
# =============================================================================
def test_skip_optional_step(owner_client):
    client, _company, _owner = owner_client
    response = client.post(skip_url("website"))
    assert response.status_code == 200, response.data
    steps = {step["code"]: step["status"] for step in response.data["steps"]}
    assert steps["website"] == "skipped"


def test_skip_required_step_is_rejected(owner_client):
    client, _company, _owner = owner_client
    response = client.post(skip_url("first_project"))
    assert response.status_code == 422
    assert response.data["error"]["code"] == ErrorCode.ONBOARDING_STEP_INVALID
    assert response.data["error"]["details"]["reason"] == "step_is_required"


# =============================================================================
# 5. Finish
# =============================================================================
def test_finish_without_required_steps_is_rejected(owner_client):
    client, _company, _owner = owner_client
    response = client.post(FINISH_URL)
    assert response.status_code == 422
    assert response.data["error"]["code"] == ErrorCode.ONBOARDING_STEP_INVALID
    assert response.data["error"]["details"]["pending"]


def test_finish_and_repeat_is_conflict(owner_client):
    client, company, _owner = owner_client
    satisfy_required(company)

    response = client.post(FINISH_URL)
    assert response.status_code == 200, response.data
    assert response.data["status"] == CompanyOnboarding.Status.COMPLETED
    assert response.data["completed_at"] is not None
    assert response.data["progress_percent"] >= 87  # 7/8 — `website` партофта нашуд

    repeat = client.post(FINISH_URL)
    assert repeat.status_code == 409
    assert repeat.data["error"]["code"] == ErrorCode.ONBOARDING_ALREADY_COMPLETED


def test_steps_are_locked_after_finish(owner_client):
    client, company, _owner = owner_client
    satisfy_required(company)
    client.post(FINISH_URL)
    response = client.post(skip_url("website"))
    assert response.status_code == 409
    assert response.data["error"]["code"] == ErrorCode.ONBOARDING_ALREADY_COMPLETED


def test_finish_ignores_recorded_steps_and_rechecks_domain(owner_client):
    """Тасдиқи сабтшуда далел нест: лоиҳа нест шуд → ҷамъбаст рад мешавад."""
    client, company, _owner = owner_client
    satisfy_required(company)
    client.post(complete_url("first_project"))

    from apps.projects.models import Project

    Project.objects.for_company(company).delete()

    response = client.post(FINISH_URL)
    assert response.status_code == 422
    assert "first_project" in response.data["error"]["details"]["pending"]


# =============================================================================
# 6. Изолятсияи tenant
# =============================================================================
def test_other_tenant_cannot_reach_onboarding(auth_client, make_company):
    """Онбординг ID-и дархостӣ НАДОРАД — ширкат ҳамеша аз ``request.company``.

    Аз ин рӯ роҳи «онбординги ширкати бегона»-ро сохтан ғайриимкон аст: бе
    узвият дархост то мантиқи онбординг НАМЕРАСАД ва бо коди устувори
    ``membership_required`` рад мешавад (404-и «объекти бегона» ин ҷо маъно
    надорад — объект дар URL нест).
    """
    company_a, _owner_a, _m = make_company(name="Alpha", slug="alpha-co")
    _company_b, owner_b, _m2 = make_company(name="Beta", slug="beta-co")

    # Токен БЕ даъвои ширкат — то сарлавҳаи `X-Company-ID` умуман кор кунад
    # (токени дорои `company_id` онро ғолиб мешиканад, ки худ як қабати
    # ҳимоя аст ва дар тести дигар санҷида мешавад).
    client = auth_client(owner_b)
    client.defaults["HTTP_X_COMPANY_ID"] = str(company_a.id)
    response = client.get(STATE_URL)
    assert response.status_code in (403, 404)
    assert response.data["error"]["code"] == "membership_required"
    assert not CompanyOnboarding.objects.for_company(company_a).exists()


def test_company_claim_in_token_wins_over_header(auth_client, make_company):
    """Сарлавҳаи ҷаълӣ токени ҳалшударо намешиканад — қабати дуюми ҳимоя."""
    company_a, _owner_a, _m = make_company(name="Alpha", slug="alpha-co")
    company_b, owner_b, _m2 = make_company(name="Beta", slug="beta-co")

    client = auth_client(owner_b, company_b)
    client.defaults["HTTP_X_COMPANY_ID"] = str(company_a.id)
    assert client.get(STATE_URL).status_code == 200
    assert CompanyOnboarding.objects.for_company(company_b).exists()
    assert not CompanyOnboarding.objects.for_company(company_a).exists()


def test_state_is_scoped_to_current_company(auth_client, make_company):
    company_a, owner_a, _m = make_company(name="Alpha", slug="alpha-co")
    company_b, _owner_b, _m2 = make_company(name="Beta", slug="beta-co")
    make_project(company_b)

    client = auth_client(owner_a, company_a)
    steps = {s["code"]: s["satisfied"] for s in client.get(STATE_URL).data["steps"]}
    # Лоиҳаи ширкати B ба шарти ширкати A ҳеҷ таъсир надорад.
    assert steps["first_project"] is False


# =============================================================================
# 7. Иҷозат
# =============================================================================
def test_onboarding_requires_authentication(api):
    assert api.get(STATE_URL).status_code == 401
