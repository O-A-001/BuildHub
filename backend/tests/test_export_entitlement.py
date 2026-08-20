# -*- coding: utf-8 -*-
"""Содирот имконияти ФУРӮХТАШАВАНДА аст — ва то ин ҷо ройгон буд.

【МАСЪАЛАИ ВОҚЕӢ, КИ ИН ФАЙЛ МЕБАНДАД】

Нархнома ду планро маҳз бо ҳамин ҷудо мекунад:

    starter       490 сомонӣ  — «Барои дастаи хурд: фурӯш, сохтмон ва анбор.»
    professional 1490 сомонӣ  — «Ҳамаи модулҳо, содирот ва таҳлили амиқ.»

Дар код бошад ``Feature.EXPORTS`` ЯК истифода дошт, ва он дар DOCSTRING-и
намунаи ``require_feature_gate`` буд — на дарвозаи воқеӣ. Яъне ҳар ширкати
``starter`` ҳамаи ҳисоботро содир карда метавонист, ва 1000 сомонии иловагӣ
барои чизе талаб мешуд, ки аллакай кор мекард.

Ин файл ҲАМАИ дарвозаҳои содиротро дар ЯК ҷо нигоҳ медорад: сарҳади нави
содирот бе сатр дар ин ҷо намемонад.
"""

from __future__ import annotations

import pytest
from django.core.management import call_command

from apps.subscriptions.models import Plan, Subscription

pytestmark = [pytest.mark.django_db]


@pytest.fixture
def seeded_plans(db):
    call_command("seed_plans")


def _attach_plan(company, code: str) -> Subscription:
    plan = Plan.objects.get(code=code)
    subscription = Subscription.objects.get(company=company)
    subscription.plan = plan
    subscription.plan_code = plan.code
    subscription.status = Subscription.Status.ACTIVE
    subscription.save()
    return subscription


#: Сарҳадҳое, ки ФАЙЛ мебароранд ва бояд `exports`-ро талаб кунанд.
#:
#: `finance`/`executive` модули худро низ талаб мекунанд, бинобар ин барои
#: `starter` (ки `finance` ва `executive` надорад) ду дарвоза ҳаст ва аввалин
#: кор мекунад. Барои ҳамин `professional` ва `starter` бо `crm` муқоиса
#: мешаванд: `crm` дар ҲАРДУ план ҳаст, пас ягона фарқ маҳз `exports` аст.
EXPORT_PATHS = (
    # Slug-ҳо аз реестри ВОҚЕӢ гирифта шудаанд
    # (`finance/services_reports.py::REPORTS`, `executive/services_reports.py::REPORTS`).
    # Slug-и ихтироъшуда `404` медиҳад ва он гоҳ тест дарвозаро НАМЕСАНҶАД —
    # маҳз ин доми контроли манфӣ ошкор кард.
    "/api/v1/finance/reports/budget_vs_actual/",
    "/api/v1/executive/reports/portfolio-review/",
    # Маркази ҳуҷҷат МОДУЛИ ҷудогона надорад ва дар ҲАМАИ планҳо кушода
    # мемонад (ниг. docstring-и `apps/documents/views.py`), бинобар ин ин
    # сатр ЯГОНА дарвозаи он аст. Бе он ширкати `starter` тамоми реестри 27
    # навъи ҳуҷҷатро як CSV карда мебаровард — аз ҳисоботи молия ҳам васеътар.
    #
    # ХОНИШ (`GET /documents/`) дарвоза НАМЕГИРАД; инро
    # `tests/test_documents_project_scope.py::test_starter_still_reads_and_searches_the_registry`
    # ошкоро месанҷад.
    "/api/v1/documents/export/",
)


def test_the_crm_export_is_refused_on_starter_and_allowed_on_professional(
    seeded_plans, make_company, auth_client
):
    """ЯГОНА фарқ `exports` аст — `crm` дар ҳарду план ҳаст.

    Ин муқоисаи МУҲИМ аст: агар сарҳад бо коди модул рад мешуд, тест дар ҳарду
    план 403 медид ва дарвозаи содирот исбот намешуд.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    body = {"target": "contacts", "format": "csv"}

    _attach_plan(company, "starter")
    refused = client.post(
        "/api/v1/crm/exports/", body, format="json", HTTP_IDEMPOTENCY_KEY="exp-starter"
    )
    assert refused.status_code == 403, refused.data
    assert refused.json()["error"]["code"] == "feature_not_available"

    _attach_plan(company, "professional")
    allowed = client.post(
        "/api/v1/crm/exports/", body, format="json", HTTP_IDEMPOTENCY_KEY="exp-pro"
    )
    assert allowed.status_code != 403, allowed.data


def test_starter_cannot_download_a_report_even_where_it_has_the_module(
    seeded_plans, make_company, auth_client
):
    """`professional` ҳамаи модулҳоро дорад — пас 403 маҳз аз `exports` меояд.

    Бо `starter` ин сарҳадҳо ба ҳар ҳол бо коди модул рад мешуданд, бинобар
    ин план БА ДАСТ гирифта мешавад: ба `professional` ҳамаи модул ҳаст, ва
    баъд танҳо `exports` бардошта мешавад.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    subscription = _attach_plan(company, "professional")

    for path in EXPORT_PATHS:
        ok = client.get(path)
        # `200`-и ошкор, на `!= 403`: slug-и нодуруст `404` медиҳад ва
        # `!= 403` онро хомӯшона мегузаронд — тест ҳеҷ чизро исбот намекард.
        assert ok.status_code == 200, f"{path}: {ok.status_code}"

    # `exports`-ро аз ҲАМОН обуна мебарорем — ҳама чизи дигар бетағйир.
    entitlements = dict(subscription.entitlements or {})
    entitlements["exports"] = False
    subscription.entitlements = entitlements
    subscription.save(update_fields=["entitlements"])

    for path in EXPORT_PATHS:
        refused = client.get(path)
        assert refused.status_code == 403, f"{path}: {refused.status_code}"
        assert refused.json()["error"]["code"] == "feature_not_available"


def test_reading_an_existing_export_job_is_not_blocked(seeded_plans, make_company, auth_client):
    """Ширкате, ки планашро паст кардааст, кори ҚАБЛИИ худро мебинад.

    Дарвоза дар `create` аст, на дар `list`: маълумоти аллакай сохташуда ба
    худи ширкат тааллуқ дорад ва пинҳон кардани он ҷазо мебуд, на маҳдудияти
    план.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    _attach_plan(company, "starter")

    listed = client.get("/api/v1/crm/exports/")
    assert listed.status_code == 200, listed.data
