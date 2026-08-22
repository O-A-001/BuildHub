"""Ҳолати алоқаи объект бояд ҲАМРОҲИ шартнома пеш равад.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***

Матритсаи алоқа занҷири шаш-ҳалқа дорад:

    reserved → contract_pending → contracted → active → handover_pending
             → handed_over

Ҳалқаи ЯКУМро ``convert_reservation_to_contract`` мебандад, ду ҳалқаи
ОХИРро ``services_handover._sync_property_status``. Байни онҳо ҳеҷ ронанда
набуд, ва ``_sync_property_status`` танҳо аз ``active`` оғоз мекунад — яъне
он дар ин ҳолат ХОМӮШОНА ҳеҷ кор намекард.

Оқибат дар ширкати ВОҚЕИИ санҷишӣ: супоридан ``completed`` шуд, давраи
кафолат сохта шуд ва муштарӣ онро дид — вале даъво кардан ғайриимкон буд:

    POST /portal/warranty/ → 422
      {"property_status": "contract_pending", "reason": "property_not_handed_over"}
"""

from __future__ import annotations

import pytest

from apps.portal.models_property import CustomerProperty

from .portal_handover_fixtures import (
    activate,
    build_tree,
    link_property,
    make_customer,
    next_seq,
    sign_contract,
)

pytestmark = [pytest.mark.django_db, pytest.mark.api]


@pytest.fixture
def portal_contract_env(api, make_company):
    """Алоқа дар ``contract_pending`` + шартномаи ``draft``.

    ``ready_environment`` ин ҷо БА КОР НАМЕОЯД: он ``activate_link``-ро
    даъват мекунад, ки занҷири алоқаро ДАСТӢ то ``active`` мебарад — маҳз
    ҳамон коре, ки маҳсулот бояд худаш кунад. Фикстура холигиро мепӯшонд ва
    барои ҳамин ҳеҷ тест онро надид.
    """
    from apps.portal import services_property
    from apps.portal.models_property import PropertyLinkStatus

    seq = next_seq()
    company, owner, _m = make_company(f"Link {seq}", slug=f"link-{seq}")
    _project, _building, unit = build_tree(company)
    customer = activate(api, company, make_customer(company, owner), owner)
    link = link_property(company, customer, unit, owner)
    link = services_property.transition_property(
        link=link,
        to_status=PropertyLinkStatus.CONTRACT_PENDING,
        expected_version=link.row_version,
        actor=owner,
    )
    return {"company": company, "actor": owner, "link": link, "customer": customer}


def _advance(contract, to_status, actor):
    from apps.portal import services_contract

    contract.refresh_from_db()
    return services_contract.transition_contract(
        contract=contract,
        to_status=to_status,
        expected_version=contract.row_version,
        actor=actor,
    )


def test_signing_a_contract_moves_the_link_to_contracted(portal_contract_env):
    env = portal_contract_env
    link, actor = env["link"], env["actor"]
    assert link.status == CustomerProperty.Status.CONTRACT_PENDING

    sign_contract(env["company"], env["customer"], link, actor)

    link.refresh_from_db()
    assert link.status == CustomerProperty.Status.CONTRACTED


def test_activating_a_contract_moves_the_link_to_active(portal_contract_env):
    env = portal_contract_env
    link, actor = env["link"], env["actor"]

    contract = sign_contract(env["company"], env["customer"], link, actor)
    _advance(contract, "active", actor)

    link.refresh_from_db()
    # Маҳз ин ҳолатест, ки `_sync_property_status`-и супоридан интизор аст.
    assert link.status == CustomerProperty.Status.ACTIVE


def test_a_link_in_an_unexpected_state_is_left_alone(portal_contract_env):
    """Муҳофиз аз ислоҳи аз ҳад васеъ: гузариши маҷбурӣ сохта намешавад."""
    env = portal_contract_env
    link, actor = env["link"], env["actor"]
    link.status = CustomerProperty.Status.CANCELLED
    link.save(update_fields=["status"])

    sign_contract(env["company"], env["customer"], link, actor)

    link.refresh_from_db()
    assert link.status == CustomerProperty.Status.CANCELLED
