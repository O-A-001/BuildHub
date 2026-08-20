# -*- coding: utf-8 -*-
"""`bootstrap_buildhub` — маълумоти асосии система барои насби ТОЗА.

【МАСЪАЛАИ ВОҚЕӢ, КИ ИН ФАЙЛ МЕБАНДАД】
Дар стеки production-монанди воқеӣ (20.08.2026) чен карда шуд: пас аз
``migrate``-и оддӣ пойгоҳ комилан холӣ мемонад —

    permissions: 0 · roles: 0 · plans: 0 · companies: 0

ва ``POST /api/v1/signup/`` ҷавоби ``422 signup_plan_invalid`` медиҳад. Ду
фармони лозимӣ вуҷуд доштанд (``seed_foundation``, ``seed_plans``), вале дар
ҳеҷ ҷои роҳи насб номбар нашуда буданд, ва дар истеҳсол ``SEED_ON_START = 0``.

Яъне насби нав хомӯшона ба ҳолати «ҳеҷ ширкат сабти ном шуда наметавонад»
меомад ва ҳеҷ чиз инро намегуфт.
"""

from __future__ import annotations

from io import StringIO

import pytest
from django.core.management import call_command

from apps.permissions.constants import ROLE_TEMPLATES
from apps.permissions.models import Permission, Role, RolePermission
from apps.subscriptions.models import Plan

pytestmark = pytest.mark.django_db


def _run(*args: str) -> str:
    out = StringIO()
    call_command("bootstrap_buildhub", *args, stdout=out, stderr=out)
    return out.getvalue()


def test_bootstrap_fills_an_empty_database():
    """Пойгоҳи холӣ → иҷозат, нақш ва каталоги план пайдо мешаванд."""
    assert Permission.objects.count() == 0
    assert Role.objects.filter(company__isnull=True).count() == 0
    assert Plan.objects.count() == 0

    _run()

    assert Permission.objects.count() > 0
    assert Role.objects.filter(company__isnull=True).count() == len(ROLE_TEMPLATES)
    assert Plan.objects.count() > 0


def test_running_it_twice_creates_no_duplicates():
    """Иҷрои дуюм ҳеҷ сатри нав намесозад — идемпотентӣ."""
    _run()
    snapshot = (
        Permission.objects.count(),
        Role.objects.filter(company__isnull=True).count(),
        Plan.objects.count(),
        RolePermission.objects.count(),
    )

    _run()

    assert (
        Permission.objects.count(),
        Role.objects.filter(company__isnull=True).count(),
        Plan.objects.count(),
        RolePermission.objects.count(),
    ) == snapshot


def test_it_repairs_permission_drift():
    """Иҷозати аз шаблон хориҷшуда бароварда мешавад, на танҳо илова.

    Дар пойгоҳи зинда маҳз ин drift чен шуд: `hr_manager` дар код 41 иҷозат
    дошт ва дар пойгоҳ 94, зеро seed танҳо илова мекард. Мудири кадр дар амал
    ҳисобномаи фурӯшанда ва лоиҳа месохт.
    """
    _run()
    role = Role.objects.get(company=None, code="hr_manager")
    template = set(ROLE_TEMPLATES["hr_manager"][1])
    intruder = Permission.objects.exclude(code__in=template).first()
    assert intruder is not None
    RolePermission.objects.create(role=role, permission=intruder)

    _run()

    live = set(
        RolePermission.objects.filter(role=role).values_list("permission__code", flat=True)
    )
    assert live == template


def test_it_never_creates_demo_data():
    """Bootstrap != demo seed. Ҳеҷ ширкат, ҳеҷ корбар."""
    from apps.companies.models import Company

    user_model = __import__("django.contrib.auth", fromlist=["get_user_model"]).get_user_model()

    _run()

    assert Company.objects.count() == 0
    assert user_model.objects.count() == 0


def test_an_existing_plan_catalogue_is_left_alone():
    """Нархи дастии истеҳсол бознависӣ НАМЕШАВАД.

    `seed_plans` қасдан аз `seed_foundation` ҷудост: каталоги план маълумоти
    ТИҶОРАТӢ аст ва `update_or_create` ҳар қимати дастиро ба қимати
    репозиторий бармегардонад. Барои ҳамин bootstrap каталогро танҳо ҳангоми
    ХОЛӢ будан пур мекунад.
    """
    _run()
    plan = Plan.objects.order_by("code").first()
    assert plan is not None
    plan.monthly_price = plan.monthly_price + 1
    plan.save(update_fields=["monthly_price"])
    edited = plan.monthly_price

    output = _run()

    plan.refresh_from_db()
    assert plan.monthly_price == edited, "нархи дастӣ бознависӣ шуд"
    assert "даст нахӯрд" in output


def test_force_plans_restores_the_repository_catalogue():
    """`--force-plans` қарори ОШКОР аст ва каталогро бармегардонад."""
    _run()
    plan = Plan.objects.order_by("code").first()
    original = plan.monthly_price
    plan.monthly_price = original + 1
    plan.save(update_fields=["monthly_price"])

    _run("--force-plans")

    plan.refresh_from_db()
    assert plan.monthly_price == original


def test_check_mode_reports_without_writing():
    """`--check` ҳеҷ чиз наменависад."""
    output = _run("--check")

    assert Permission.objects.count() == 0
    assert Plan.objects.count() == 0
    assert "лозим аст" in output


def test_signup_is_impossible_before_bootstrap_and_works_after(api):
    """Далели ЗАНҶИР: маҳз ҳамон чизе, ки дар стеки воқеӣ чен шуд.

    Ин тест дар як ҷо нишон медиҳад, ки чаро фармон вуҷуд дорад: бе он
    аввалин сабти ном `422` мегирад, ва пас аз он ҳамон дархост муваффақ
    мешавад.
    """
    body = {
        "account": {
            "first_name": "Аввалин",
            "last_name": "Соҳиб",
            "email": "first.owner@bootstrap.local",
            "password": "BootstrapPass!2026",
        },
        "company": {"name": "Ширкати аввал", "preferred_language": "tg"},
        "workspace": {"slug": "shirkati-avval"},
        "plan_code": "starter",
    }

    before = api.post(
        "/api/v1/signup/", body, format="json", HTTP_IDEMPOTENCY_KEY="boot-before"
    )
    assert before.status_code == 422, before.data
    assert before.json()["error"]["code"] == "signup_plan_invalid"

    _run()

    after = api.post(
        "/api/v1/signup/", body, format="json", HTTP_IDEMPOTENCY_KEY="boot-after"
    )
    assert after.status_code == 201, after.data
