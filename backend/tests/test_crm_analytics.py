"""Phase 3 — муҳаррики analytics-и CRM: ҳашт ҳисоб + permission scope.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад: воронка маҳз аз ҷадвалҳои
ТАЪРИХ ҳисоб мешавад (lead-и converted дар ҲАР қадами гузаштааш ҳисоб мешавад,
reopen-и такрорӣ ЯК бор), weighted_value бо Decimal дақиқ аст, stale аз рӯи
ҳарду шарт кор мекунад, lead-и бе манбаъ гум намешавад, snapshot-и бандҳо аз
метрикаи давра ҷудо мемонад ва се зинаи permission scope доираи маълумотро
воқеан танг мекунанд.

**Дар бораи URL.** Endpoint-ҳои analytics ҳанӯз ба ``apps/crm/urls.py`` васл
нашудаанд (васлкунӣ қадами ҷудогона аст), бинобар ин тестҳо қабати SERVICE
(``apps.crm.analytics_crm``)-ро мустақим месанҷанд — маҳз ҳамон функсияҳое, ки
view-ҳо даъват мекунанд. Ин қасдан аст: маҷмӯа router-и худро ҳамроҳ
НАМЕКУНАД, то набудани васл дар URLconf-и воқеӣ ноаён намонад.

**Дар бораи таърих.** Сатрҳои таърих append-only мебошанд (``save``-и такрорӣ
манъ аст), бинобар ин ``created_at``-и назоратшаванда бо ``queryset.update``
гузошта мешавад — ин роҳи расмии тест аст, на убури ҳимоя.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.core.management import call_command
from django.utils import timezone

from apps.common import exceptions as err
from apps.crm import analytics_crm as analytics
from apps.crm.models import (
    ActivityType,
    CRMActivity,
    CRMContact,
    CRMHistorySource,
    DealStage,
    Lead,
    LeadSource,
    LeadStatusHistory,
    Opportunity,
    OpportunityStageHistory,
    PropertyShowing,
    SalesTeam,
    ShowingStatusHistory,
)
from apps.crm.serializers_analytics import AnalyticsQuerySerializer
from apps.crm.services_opportunities import ensure_system_deal_stages
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, authz, create_default_scope
from apps.reservations.models import Reservation, ReservationStatusHistory

pytestmark = pytest.mark.django_db

#: Рақамҳои ягона барои constraint-ҳои unique (телефон, объект, рақами банд).
_SEQ = {"phone": 0, "unit": 0, "res": 0}


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role, *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _contact(company, **extra) -> CRMContact:
    _SEQ["phone"] += 1
    return CRMContact.objects.create(
        company=company,
        display_name=extra.pop("display_name", f"Контакт {_SEQ['phone']}"),
        primary_phone=f"99290011{_SEQ['phone']:04d}",
        **extra,
    )


def _lead(company, contact=None, **extra) -> Lead:
    return Lead.objects.create(company=company, contact=contact or _contact(company), **extra)


def _stage(company, code) -> DealStage:
    ensure_system_deal_stages(company)
    return DealStage.objects.get(company=company, code=code)


def _opportunity(company, *, lead=None, stage_code=DealStage.Code.NEW, **extra) -> Opportunity:
    lead = lead or _lead(company)
    return Opportunity.objects.create(
        company=company,
        lead=lead,
        contact=lead.contact,
        stage=_stage(company, stage_code),
        **extra,
    )


def _unit(company):
    from apps.projects.models import Project
    from apps.properties.models import Building, Unit

    _SEQ["unit"] += 1
    tag = f"AU{_SEQ['unit']}"
    project = Project.objects.create(company=company, name=tag, code=tag)
    building = Building.objects.create(company=company, project=project, name=tag, code=tag)
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=tag,
        status=Unit.Status.AVAILABLE,
        base_price=Decimal("100000.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


def _activity_type(company) -> ActivityType:
    row = ActivityType.objects.filter(company=company, code=ActivityType.Code.CALL).first()
    return row or ActivityType.objects.create(
        company=company, code=ActivityType.Code.CALL, name="Занг"
    )


def _activity(company, *, lead=None, **extra) -> CRMActivity:
    return CRMActivity.objects.create(
        company=company,
        activity_type=_activity_type(company),
        lead=lead or _lead(company),
        **extra,
    )


def _showing(company, *, unit=None, contact=None, start=None, **extra) -> PropertyShowing:
    start = start or timezone.now()
    return PropertyShowing.objects.create(
        company=company,
        contact=contact or _contact(company),
        unit=unit or _unit(company),
        scheduled_start=start,
        scheduled_end=start + timedelta(hours=1),
        **extra,
    )


def _reservation(company, *, contact=None, unit=None, status, **extra) -> Reservation:
    _SEQ["res"] += 1
    return Reservation.objects.create(
        company=company,
        contact=contact or _contact(company),
        unit=unit or _unit(company),
        reservation_number=f"T-{_SEQ['res']:05d}",
        status=status,
        **extra,
    )


def _set_created(model, row, at) -> None:
    """``created_at``-и назоратшаванда — сатри append-only бо update-и queryset."""
    model.objects.filter(pk=row.pk).update(created_at=at)


def _lead_history(lead, *, to_status, from_status="", at=None, by=None) -> LeadStatusHistory:
    row = LeadStatusHistory.objects.create(
        company=lead.company,
        lead=lead,
        from_status=from_status,
        to_status=to_status,
        source=CRMHistorySource.MANUAL,
        changed_by=by,
    )
    if at is not None:
        _set_created(LeadStatusHistory, row, at)
    return row


def _opp_history(
    opportunity, *, to_status="", from_status="", from_stage=None, to_stage=None, at=None
) -> OpportunityStageHistory:
    row = OpportunityStageHistory.objects.create(
        company=opportunity.company,
        opportunity=opportunity,
        from_stage=from_stage,
        to_stage=to_stage,
        from_status=from_status,
        to_status=to_status,
        source=CRMHistorySource.MANUAL,
    )
    if at is not None:
        _set_created(OpportunityStageHistory, row, at)
    return row


def _showing_history(showing, *, to_status, from_status="", at=None) -> ShowingStatusHistory:
    row = ShowingStatusHistory.objects.create(
        company=showing.company,
        showing=showing,
        from_status=from_status,
        to_status=to_status,
        source=CRMHistorySource.MANUAL,
    )
    if at is not None:
        _set_created(ShowingStatusHistory, row, at)
    return row


def _res_history(reservation, *, to_status, from_status="", at=None) -> ReservationStatusHistory:
    row = ReservationStatusHistory.objects.create(
        company=reservation.company,
        reservation=reservation,
        from_status=from_status,
        to_status=to_status,
        source=CRMHistorySource.MANUAL,
    )
    if at is not None:
        _set_created(ReservationStatusHistory, row, at)
    return row


def _query(company, **overrides) -> analytics.AnalyticsQuery:
    overrides.setdefault("scope", analytics.SCOPE_COMPANY)
    overrides.setdefault("user_ids", None)
    return analytics.build_query(company, **overrides)


def _steps(result) -> dict[str, dict]:
    return {step["step"]: step for step in result["steps"]}


def _full_funnel_chain(company, *, actor=None):
    """Занҷири пурраи таърих: lead -> contacted -> qualified -> deal ->
    showing -> reservation -> ready_for_contract -> won (ҳар қадам +1 рӯз)."""
    now = timezone.now()
    t0 = now - timedelta(days=20)
    lead = _lead(company, assigned_to=actor, status=Lead.Status.CONVERTED)
    _lead_history(lead, to_status=Lead.Status.NEW, at=t0)
    _lead_history(
        lead, from_status="new", to_status=Lead.Status.CONTACTED, at=t0 + timedelta(days=1)
    )
    _lead_history(
        lead, from_status="contacted", to_status=Lead.Status.QUALIFIED, at=t0 + timedelta(days=2)
    )
    opportunity = _opportunity(company, lead=lead, stage_code=DealStage.Code.WON, assigned_to=actor)
    _opp_history(
        opportunity,
        to_status=Opportunity.Status.OPEN,
        to_stage=_stage(company, DealStage.Code.NEW),
        at=t0 + timedelta(days=3),
    )
    showing = _showing(company, contact=lead.contact, start=t0 + timedelta(days=4))
    showing.opportunity = opportunity
    showing.save(update_fields=["opportunity"])
    _showing_history(showing, to_status=PropertyShowing.Status.SCHEDULED, at=t0 + timedelta(days=4))
    reservation = _reservation(
        company, contact=lead.contact, status=Reservation.Status.ACTIVE, opportunity=opportunity
    )
    _res_history(reservation, to_status=Reservation.Status.ACTIVE, at=t0 + timedelta(days=5))
    _opp_history(
        opportunity,
        from_status="open",
        to_status=Opportunity.Status.OPEN,
        to_stage=_stage(company, DealStage.Code.READY_FOR_CONTRACT),
        at=t0 + timedelta(days=6),
    )
    _opp_history(
        opportunity,
        from_status="open",
        to_status=Opportunity.Status.WON,
        to_stage=_stage(company, DealStage.Code.WON),
        at=t0 + timedelta(days=7),
    )
    return lead, opportunity


# =============================================================================
# A) resolve_scope — се зинаи permission
# =============================================================================
def test_resolve_scope_company_permission_wins(make_company, make_user):
    """``view_company`` -> scope=company, доираи корбарон маҳдуд нест."""
    company, owner, _ = make_company("Acme", slug="acme")
    scope, user_ids = analytics.resolve_scope(company, owner, has_permission=lambda code: True)
    assert scope == analytics.SCOPE_COMPANY
    assert user_ids is None


def test_resolve_scope_team_collects_members_and_manager(make_company, make_user):
    """Scope-и team ҳамаи аъзоён + manager-и дастаҳои actor-ро мегирад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    manager = make_user("manager@example.com")
    first = make_user("first@example.com")
    second = make_user("second@example.com")
    team = SalesTeam.objects.create(company=company, name="Alpha", code="alpha", manager=manager)
    team.members.set([first, second])

    scope, user_ids = analytics.resolve_scope(
        company, manager, has_permission=lambda code: code == analytics.TEAM_PERMISSION
    )
    assert scope == analytics.SCOPE_TEAM
    assert set(user_ids) == {manager.pk, first.pk, second.pk}


def test_resolve_scope_team_via_membership_not_only_manager(make_company, make_user):
    """Узви оддии даста низ ҳамдастаҳояшро мебинад (на танҳо manager)."""
    company, _owner, _ = make_company("Acme", slug="acme")
    manager = make_user("manager@example.com")
    agent = make_user("agent@example.com")
    peer = make_user("peer@example.com")
    team = SalesTeam.objects.create(company=company, name="Alpha", code="alpha", manager=manager)
    team.members.set([agent, peer])

    _scope, user_ids = analytics.resolve_scope(
        company, agent, has_permission=lambda code: code == analytics.TEAM_PERMISSION
    )
    assert set(user_ids) == {manager.pk, agent.pk, peer.pk}


def test_resolve_scope_team_ignores_other_company_teams(make_company, make_user):
    """Дастаи ширкати ДИГАР ба доираи team намеафтад — изолятсияи tenant."""
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    actor = make_user("actor@example.com")
    outsider = make_user("outsider@example.com")
    foreign = SalesTeam.objects.create(company=company_b, name="B", code="b-team")
    foreign.members.set([actor, outsider])

    _scope, user_ids = analytics.resolve_scope(
        company_a, actor, has_permission=lambda code: code == analytics.TEAM_PERMISSION
    )
    assert set(user_ids) == {actor.pk}


def test_resolve_scope_own_returns_only_actor(make_company, make_user):
    """Танҳо ``view`` -> scope=own, доира фақат худи actor."""
    company, _owner, _ = make_company("Acme", slug="acme")
    actor = make_user("actor@example.com")
    scope, user_ids = analytics.resolve_scope(
        company, actor, has_permission=lambda code: code == analytics.VIEW_PERMISSION
    )
    assert scope == analytics.SCOPE_OWN
    assert user_ids == (actor.pk,)


def test_resolve_scope_without_any_permission_is_denied(make_company, make_user):
    """Ҳеҷ яке аз се иҷозат нест -> ``PermissionDenied`` бо рӯйхати вариантҳо."""
    company, _owner, _ = make_company("Acme", slug="acme")
    actor = make_user("actor@example.com")
    with pytest.raises(err.PermissionDenied) as exc:
        analytics.resolve_scope(company, actor, has_permission=lambda code: False)
    assert exc.value.details["required_permission"] == analytics.VIEW_PERMISSION
    assert set(exc.value.details["required_any_of"]) == set(analytics.SCOPE_PERMISSIONS)


def test_resolve_scope_from_real_roles(make_company, make_user):
    """Нақшҳои воқеӣ: owner -> company, sales_manager -> team, sales_agent -> own."""
    company, owner, owner_membership = make_company("Acme", slug="acme")
    manager = make_user("manager@example.com")
    agent = make_user("agent@example.com")
    manager_membership = _member(company, manager, "sales_manager")
    agent_membership = _member(company, agent, "sales_agent")

    def check(membership):
        return lambda code: authz.has_permission(membership, code)

    assert analytics.resolve_scope(company, owner, has_permission=check(owner_membership))[0] == (
        analytics.SCOPE_COMPANY
    )
    assert (
        analytics.resolve_scope(company, manager, has_permission=check(manager_membership))[0]
        == analytics.SCOPE_TEAM
    )
    assert analytics.resolve_scope(company, agent, has_permission=check(agent_membership))[0] == (
        analytics.SCOPE_OWN
    )


# =============================================================================
# B) build_query ва serializer-и параметрҳо
# =============================================================================
def test_build_query_defaults_to_last_90_days(make_company):
    """Давраи пешфарз — маҳз 90 рӯзи охир то ``now``."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    query = _query(company, now=now)
    assert query.date_to == now
    assert query.date_from == now - timedelta(days=90)


def test_build_query_keeps_explicit_range(make_company):
    """Давраи ошкоро додашуда бе тағйир мемонад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    date_from, date_to = now - timedelta(days=7), now - timedelta(days=1)
    query = _query(company, date_from=date_from, date_to=date_to, now=now)
    assert (query.date_from, query.date_to) == (date_from, date_to)


def test_query_serializer_rejects_inverted_range():
    """``date_from > date_to`` -> хатои фаҳмо, на ҷавоби холӣ."""
    now = timezone.now()
    serializer = AnalyticsQuerySerializer(
        data={"date_from": now.isoformat(), "date_to": (now - timedelta(days=1)).isoformat()}
    )
    assert not serializer.is_valid()
    assert "date_from" in serializer.errors


def test_query_serializer_accepts_empty_params():
    """Ҳамаи филтрҳо ихтиёрианд — дархости холӣ эътибор дорад."""
    serializer = AnalyticsQuerySerializer(data={})
    assert serializer.is_valid(), serializer.errors


def test_envelope_exposes_scope_and_effective_range(make_company):
    """Ҳар ҷавоб scope ва давраи амалкунандаро ошкор мекунад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    query = _query(company)
    result = analytics.summary(query)
    assert result["scope"] == analytics.SCOPE_COMPANY
    assert result["date_from"] == query.date_from.isoformat()
    assert result["date_to"] == query.date_to.isoformat()


# =============================================================================
# C) FUNNEL — аз таърих, на аз ҳолати ҷорӣ
# =============================================================================
def test_funnel_counts_converted_lead_in_every_passed_step(make_company):
    """Lead-и ҳоло converted дар ҲАР қадами аз таърих гузаштааш ҳисоб мешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _full_funnel_chain(company)
    steps = _steps(analytics.funnel(_query(company)))
    for name in analytics.FUNNEL_STEPS:
        assert steps[name]["count"] == 1, name


def test_funnel_step_order_is_stable(make_company):
    """Тартиби қадамҳо қарордоди устувор аст."""
    company, _owner, _ = make_company("Acme", slug="acme")
    result = analytics.funnel(_query(company))
    assert [step["step"] for step in result["steps"]] == list(analytics.FUNNEL_STEPS)


def test_funnel_counts_reopened_lead_once_per_step(make_company):
    """Гузашти такрорӣ аз як ҳолат (reopen) ЯК бор ҳисоб мешавад — DISTINCT."""
    company, _owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company)
    now = timezone.now()
    _lead_history(lead, to_status=Lead.Status.NEW, at=now - timedelta(days=9))
    _lead_history(
        lead, from_status="new", to_status=Lead.Status.CONTACTED, at=now - timedelta(days=8)
    )
    _lead_history(
        lead, from_status="lost", to_status=Lead.Status.CONTACTED, at=now - timedelta(days=2)
    )
    steps = _steps(analytics.funnel(_query(company)))
    assert steps["contacted"]["count"] == 1


def test_funnel_avg_transition_days_uses_first_arrivals(make_company):
    """Вақти гузариш аз АВВАЛИН расидан ҳисоб мешавад, на аз такрорӣ."""
    company, _owner, _ = make_company("Acme", slug="acme")
    lead = _lead(company)
    now = timezone.now()
    t0 = now - timedelta(days=10)
    _lead_history(lead, to_status=Lead.Status.NEW, at=t0)
    _lead_history(
        lead, from_status="new", to_status=Lead.Status.CONTACTED, at=t0 + timedelta(days=2)
    )
    # Такрори дертар — набояд миёнаро ҷунбонад (аввалин расидан меистад).
    _lead_history(
        lead, from_status="lost", to_status=Lead.Status.CONTACTED, at=t0 + timedelta(days=6)
    )
    steps = _steps(analytics.funnel(_query(company)))
    assert steps["contacted"]["avg_transition_days"] == "2.00"


def test_funnel_avg_transition_bridges_lead_to_opportunity(make_company):
    """Гузариши qualified -> deal тавассути lead-и deal ҷуфт мешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _full_funnel_chain(company)
    steps = _steps(analytics.funnel(_query(company)))
    assert steps["opportunity_created"]["avg_transition_days"] == "1.00"
    assert steps["showing"]["avg_transition_days"] == "1.00"
    assert steps["won"]["avg_transition_days"] == "1.00"


def test_funnel_conversion_rates(make_company):
    """4 lead, 2 contacted -> conversion_from_previous = 0.5000."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    for index in range(4):
        lead = _lead(company)
        _lead_history(lead, to_status=Lead.Status.NEW, at=now - timedelta(days=5))
        if index < 2:
            _lead_history(
                lead,
                from_status="new",
                to_status=Lead.Status.CONTACTED,
                at=now - timedelta(days=4),
            )
    steps = _steps(analytics.funnel(_query(company)))
    assert steps["lead_created"]["count"] == 4
    assert steps["contacted"]["conversion_from_previous"] == "0.5000"
    assert steps["contacted"]["conversion_from_start"] == "0.5000"
    assert steps["contacted"]["drop_off"] == 2


def test_funnel_empty_dataset_is_all_zero_without_errors(make_company):
    """Dataset-и холӣ: ҳама 0/"0.0000"/None — ҳеҷ тақсим ба сифр."""
    company, _owner, _ = make_company("Acme", slug="acme")
    steps = _steps(analytics.funnel(_query(company)))
    for name in analytics.FUNNEL_STEPS:
        assert steps[name]["count"] == 0
        assert steps[name]["conversion_from_start"] == "0.0000"
        assert steps[name]["avg_transition_days"] is None


def test_funnel_date_boundaries_are_inclusive(make_company):
    """Сабти маҳз дар марзи date_from ва date_to ҳисоб мешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    date_from, date_to = now - timedelta(days=10), now - timedelta(days=5)
    on_from = _lead(company)
    _lead_history(on_from, to_status=Lead.Status.NEW, at=date_from)
    on_to = _lead(company)
    _lead_history(on_to, to_status=Lead.Status.NEW, at=date_to)
    steps = _steps(analytics.funnel(_query(company, date_from=date_from, date_to=date_to)))
    assert steps["lead_created"]["count"] == 2


def test_funnel_rows_outside_window_are_excluded(make_company):
    """Сабти як сония берун аз давра ҳисоб намешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    date_from, date_to = now - timedelta(days=10), now - timedelta(days=5)
    before = _lead(company)
    _lead_history(before, to_status=Lead.Status.NEW, at=date_from - timedelta(seconds=1))
    after = _lead(company)
    _lead_history(after, to_status=Lead.Status.NEW, at=date_to + timedelta(seconds=1))
    steps = _steps(analytics.funnel(_query(company, date_from=date_from, date_to=date_to)))
    assert steps["lead_created"]["count"] == 0


def test_funnel_is_tenant_isolated(make_company):
    """Таърихи ширкати дигар ба воронка намеафтад."""
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    _full_funnel_chain(company_b)
    steps = _steps(analytics.funnel(_query(company_a)))
    assert steps["lead_created"]["count"] == 0
    assert steps["won"]["count"] == 0


def test_funnel_showing_step_is_distinct_per_opportunity(make_company):
    """Ду намоиши як deal дар қадами showing ЯК бор ҳисоб мешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    now = timezone.now()
    for offset in (4, 3):
        showing = _showing(company, contact=opportunity.contact)
        showing.opportunity = opportunity
        showing.save(update_fields=["opportunity"])
        _showing_history(
            showing,
            to_status=PropertyShowing.Status.SCHEDULED,
            at=now - timedelta(days=offset),
        )
    steps = _steps(analytics.funnel(_query(company)))
    assert steps["showing"]["count"] == 1


def test_funnel_reservation_step_needs_holding_status(make_company):
    """Гузариш ба ``draft`` банд ҲИСОБ намешавад — танҳо pending/active/confirmed."""
    company, _owner, _ = make_company("Acme", slug="acme")
    opportunity = _opportunity(company)
    draft = _reservation(
        company,
        contact=opportunity.contact,
        status=Reservation.Status.DRAFT,
        opportunity=opportunity,
    )
    _res_history(draft, to_status=Reservation.Status.DRAFT)
    steps = _steps(analytics.funnel(_query(company)))
    assert steps["reservation"]["count"] == 0

    _res_history(draft, from_status="draft", to_status=Reservation.Status.PENDING)
    steps = _steps(analytics.funnel(_query(company)))
    assert steps["reservation"]["count"] == 1


def test_funnel_own_scope_sees_only_own_leads(make_company, make_user):
    """Scope-и own: воронка танҳо lead-ҳои ба худи actor таъиншударо мебинад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    actor = make_user("actor@example.com")
    other = make_user("other@example.com")
    mine = _lead(company, assigned_to=actor)
    _lead_history(mine, to_status=Lead.Status.NEW)
    foreign = _lead(company, assigned_to=other)
    _lead_history(foreign, to_status=Lead.Status.NEW)

    own = _steps(analytics.funnel(_query(company, scope=analytics.SCOPE_OWN, user_ids=(actor.pk,))))
    company_wide = _steps(analytics.funnel(_query(company)))
    assert own["lead_created"]["count"] == 1
    assert company_wide["lead_created"]["count"] == 2


def test_funnel_team_scope_sees_team_members_only(make_company, make_user):
    """Scope-и team: lead-ҳои аъзоёни даста ҳисоб мешаванд, бегона — не."""
    company, _owner, _ = make_company("Acme", slug="acme")
    first = make_user("first@example.com")
    second = make_user("second@example.com")
    outsider = make_user("outsider@example.com")
    for user in (first, second, outsider):
        row = _lead(company, assigned_to=user)
        _lead_history(row, to_status=Lead.Status.NEW)
    steps = _steps(
        analytics.funnel(
            _query(company, scope=analytics.SCOPE_TEAM, user_ids=(first.pk, second.pk))
        )
    )
    assert steps["lead_created"]["count"] == 2


def test_funnel_ignores_archived_leads(make_company):
    """Lead-и архивӣ (archived_at) ба воронка намеафтад — сиёсати модул."""
    company, _owner, _ = make_company("Acme", slug="acme")
    archived = _lead(company, archived_at=timezone.now())
    _lead_history(archived, to_status=Lead.Status.NEW)
    steps = _steps(analytics.funnel(_query(company)))
    assert steps["lead_created"]["count"] == 0


# =============================================================================
# D) PIPELINE
# =============================================================================
def test_pipeline_lists_every_active_open_stage(make_company):
    """Ҳар марҳилаи фаъоли КУШОДА сатр дорад; хотимавӣ (won/lost/cancelled) — не."""
    company, _owner, _ = make_company("Acme", slug="acme")
    ensure_system_deal_stages(company)
    result = analytics.pipeline(_query(company))
    codes = [row["stage"]["code"] for row in result["stages"]]
    assert DealStage.Code.NEW in codes
    assert DealStage.Code.NEGOTIATION in codes
    for closed in (DealStage.Code.WON, DealStage.Code.LOST, DealStage.Code.CANCELLED):
        assert closed not in codes


def test_pipeline_weighted_value_is_decimal_exact(make_company):
    """3 deal бо қиматҳои касрӣ: ``sum(estimated * percent / 100)`` дақиқ аст."""
    company, _owner, _ = make_company("Acme", slug="acme")
    plan = [
        (Decimal("100000.50"), 44),
        (Decimal("200000.50"), 66),
        (Decimal("300000.50"), 88),
    ]
    for value, percent in plan:
        _opportunity(
            company,
            stage_code=DealStage.Code.NEGOTIATION,
            estimated_value=value,
            probability_percent=percent,
        )
    result = analytics.pipeline(_query(company))
    row = next(r for r in result["stages"] if r["stage"]["code"] == DealStage.Code.NEGOTIATION)
    expected = sum(
        (value * percent / Decimal("100") for value, percent in plan), Decimal("0")
    ).quantize(Decimal("0.01"))
    assert row["deal_count"] == 3
    assert Decimal(row["weighted_value"]) == expected == Decimal("440000.99")
    assert Decimal(row["total_value"]) == Decimal("600001.50")


def test_pipeline_stale_by_overdue_next_action(make_company):
    """Шарти 1-и stale: ``next_action_at < now``."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    _opportunity(
        company,
        stage_code=DealStage.Code.NEW,
        next_action_at=now - timedelta(hours=1),
    )
    result = analytics.pipeline(_query(company, now=now))
    row = next(r for r in result["stages"] if r["stage"]["code"] == DealStage.Code.NEW)
    assert row["stale_count"] == 1


def test_pipeline_stale_by_null_action_and_old_updated_at(make_company):
    """Шарти 2-и stale: ``next_action_at IS NULL`` ва updated_at кӯҳна."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    deal = _opportunity(company, stage_code=DealStage.Code.NEW)
    Opportunity.objects.filter(pk=deal.pk).update(
        next_action_at=None, updated_at=now - timedelta(days=20)
    )
    result = analytics.pipeline(_query(company, now=now))
    row = next(r for r in result["stages"] if r["stage"]["code"] == DealStage.Code.NEW)
    assert row["stale_count"] == 1


def test_pipeline_fresh_deal_is_not_stale(make_company):
    """Deal бо амали ояндадор ё навсозии нав stale ҲИСОБ намешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    _opportunity(company, stage_code=DealStage.Code.NEW, next_action_at=now + timedelta(days=1))
    _opportunity(company, stage_code=DealStage.Code.NEW)  # updated_at ҳозира, action NULL
    result = analytics.pipeline(_query(company, now=now))
    row = next(r for r in result["stages"] if r["stage"]["code"] == DealStage.Code.NEW)
    assert row["deal_count"] == 2
    assert row["stale_count"] == 0


def test_pipeline_stale_days_come_from_settings(make_company, settings):
    """``CRM_STALE_DEAL_DAYS`` аз env/settings амал мекунад."""
    settings.CRM_STALE_DEAL_DAYS = 3
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    deal = _opportunity(company, stage_code=DealStage.Code.NEW)
    Opportunity.objects.filter(pk=deal.pk).update(
        next_action_at=None, updated_at=now - timedelta(days=5)
    )
    result = analytics.pipeline(_query(company, now=now))
    row = next(r for r in result["stages"] if r["stage"]["code"] == DealStage.Code.NEW)
    assert result["stale_days"] == 3
    assert "3 рӯз" in result["stale_definition"]
    assert row["stale_count"] == 1


def test_pipeline_average_age_days_from_stage_entered_at(make_company):
    """Синну соли марҳила аз ``stage_entered_at`` ҳисоб мешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    _opportunity(
        company,
        stage_code=DealStage.Code.SHOWING,
        stage_entered_at=now - timedelta(days=10),
        next_action_at=now + timedelta(days=1),
    )
    result = analytics.pipeline(_query(company, now=now))
    row = next(r for r in result["stages"] if r["stage"]["code"] == DealStage.Code.SHOWING)
    assert row["average_age_days"] == "10.00"


def test_pipeline_expected_close_value_respects_window(make_company):
    """``expected_close_value`` танҳо deal-ҳои бо санаи хотима ДАР давра."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    _opportunity(
        company,
        stage_code=DealStage.Code.NEGOTIATION,
        estimated_value=Decimal("50000.00"),
        expected_close_date=(now - timedelta(days=5)).date(),
        next_action_at=now + timedelta(days=1),
    )
    _opportunity(
        company,
        stage_code=DealStage.Code.NEGOTIATION,
        estimated_value=Decimal("70000.00"),
        expected_close_date=(now + timedelta(days=30)).date(),
        next_action_at=now + timedelta(days=1),
    )
    result = analytics.pipeline(_query(company, now=now))
    row = next(r for r in result["stages"] if r["stage"]["code"] == DealStage.Code.NEGOTIATION)
    assert Decimal(row["expected_close_value"]) == Decimal("50000.00")


def test_pipeline_excludes_closed_and_archived_deals(make_company):
    """Deal-и WON ва deal-и архивӣ ба қубур намеафтанд."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _opportunity(company, stage_code=DealStage.Code.NEW, status=Opportunity.Status.WON)
    _opportunity(company, stage_code=DealStage.Code.NEW, archived_at=timezone.now())
    result = analytics.pipeline(_query(company))
    row = next(r for r in result["stages"] if r["stage"]["code"] == DealStage.Code.NEW)
    assert row["deal_count"] == 0


def test_pipeline_is_tenant_isolated(make_company):
    """Deal-и ширкати дигар ба қубур намеафтад."""
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    ensure_system_deal_stages(company_a)
    _opportunity(company_b, stage_code=DealStage.Code.NEW)
    result = analytics.pipeline(_query(company_a))
    assert all(row["deal_count"] == 0 for row in result["stages"])


def test_pipeline_deal_stage_filter_restricts_deals(make_company):
    """Филтри ``deal_stage`` танҳо deal-ҳои ҳамон марҳиларо мешуморад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _opportunity(company, stage_code=DealStage.Code.NEW)
    _opportunity(company, stage_code=DealStage.Code.NEGOTIATION)
    stage = _stage(company, DealStage.Code.NEGOTIATION)
    result = analytics.pipeline(_query(company, deal_stage=stage))
    by_code = {row["stage"]["code"]: row["deal_count"] for row in result["stages"]}
    assert by_code[DealStage.Code.NEGOTIATION] == 1
    assert by_code[DealStage.Code.NEW] == 0


def test_pipeline_own_scope_restricts_deals(make_company, make_user):
    """Scope-и own қубурро ба deal-ҳои худи actor маҳдуд мекунад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    actor = make_user("actor@example.com")
    other = make_user("other@example.com")
    _opportunity(company, stage_code=DealStage.Code.NEW, assigned_to=actor)
    _opportunity(company, stage_code=DealStage.Code.NEW, assigned_to=other)
    result = analytics.pipeline(_query(company, scope=analytics.SCOPE_OWN, user_ids=(actor.pk,)))
    row = next(r for r in result["stages"] if r["stage"]["code"] == DealStage.Code.NEW)
    assert row["deal_count"] == 1


# =============================================================================
# E) SOURCES
# =============================================================================
def test_sources_unknown_row_collects_leads_without_source(make_company):
    """Lead-и БЕ манбаъ гум намешавад — сатри ``code="unknown"``."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _lead(company)
    _lead(company)
    result = analytics.sources(_query(company))
    unknown = next(row for row in result["sources"] if row["code"] == "unknown")
    assert unknown["source"] is None
    assert unknown["lead_count"] == 2


def test_sources_counts_per_source(make_company):
    """lead_count ва qualified_count аз рӯи манбаъ ҷудо мешаванд."""
    company, _owner, _ = make_company("Acme", slug="acme")
    website = LeadSource.objects.create(company=company, code="website", name="Сайт")
    referral = LeadSource.objects.create(company=company, code="referral", name="Тавсия")
    _lead(company, source=website, qualified_at=timezone.now())
    _lead(company, source=website)
    _lead(company, source=referral)
    result = analytics.sources(_query(company))
    rows = {row["code"]: row for row in result["sources"]}
    assert rows["website"]["lead_count"] == 2
    assert rows["website"]["qualified_count"] == 1
    assert rows["referral"]["lead_count"] == 1
    assert rows["referral"]["qualified_count"] == 0


def test_sources_won_and_conversion_rate(make_company):
    """conversion_rate = won/lead; deal тавассути lead ба манбаъ пайваст аст."""
    company, _owner, _ = make_company("Acme", slug="acme")
    website = LeadSource.objects.create(company=company, code="website", name="Сайт")
    first = _lead(company, source=website)
    _lead(company, source=website)
    _opportunity(company, lead=first, status=Opportunity.Status.WON)
    result = analytics.sources(_query(company))
    row = next(r for r in result["sources"] if r["code"] == "website")
    assert row["opportunity_count"] == 1
    assert row["won_count"] == 1
    assert row["conversion_rate"] == "0.5000"


def test_sources_zero_leads_has_zero_rate_without_error(make_company):
    """Манбаи бе lead: ҳама 0 ва "0.0000" — БЕ тақсим ба сифр."""
    company, _owner, _ = make_company("Acme", slug="acme")
    LeadSource.objects.create(company=company, code="empty", name="Холӣ")
    result = analytics.sources(_query(company))
    row = next(r for r in result["sources"] if r["code"] == "empty")
    assert row["lead_count"] == 0
    assert row["conversion_rate"] == "0.0000"
    assert row["pipeline_value"] == "0.00"


def test_sources_pipeline_value_sums_open_deals_only(make_company):
    """pipeline_value танҳо deal-ҳои OPEN; Decimal ҳамчун сатр."""
    company, _owner, _ = make_company("Acme", slug="acme")
    website = LeadSource.objects.create(company=company, code="website", name="Сайт")
    lead = _lead(company, source=website)
    _opportunity(company, lead=lead, estimated_value=Decimal("120000.50"))
    lost_lead = _lead(company, source=website)
    _opportunity(
        company,
        lead=lost_lead,
        estimated_value=Decimal("999999.99"),
        status=Opportunity.Status.LOST,
    )
    result = analytics.sources(_query(company))
    row = next(r for r in result["sources"] if r["code"] == "website")
    assert row["pipeline_value"] == "120000.50"


def test_sources_reservation_count_via_lead(make_company):
    """Банд тавассути lead-и худ ба манбаъ ҳисоб мешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    website = LeadSource.objects.create(company=company, code="website", name="Сайт")
    lead = _lead(company, source=website)
    _reservation(company, contact=lead.contact, status=Reservation.Status.ACTIVE, lead=lead)
    result = analytics.sources(_query(company))
    row = next(r for r in result["sources"] if r["code"] == "website")
    assert row["reservation_count"] == 1


def test_sources_own_scope_counts_only_own_leads(make_company, make_user):
    """Scope-и own когортаро ба lead-ҳои худи actor маҳдуд мекунад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    actor = make_user("actor@example.com")
    other = make_user("other@example.com")
    website = LeadSource.objects.create(company=company, code="website", name="Сайт")
    _lead(company, source=website, assigned_to=actor)
    _lead(company, source=website, assigned_to=other)
    result = analytics.sources(_query(company, scope=analytics.SCOPE_OWN, user_ids=(actor.pk,)))
    row = next(r for r in result["sources"] if r["code"] == "website")
    assert row["lead_count"] == 1


def test_sources_cohort_is_created_in_period(make_company):
    """Когорта — lead-ҳои ДАР ДАВРА сохташуда; кӯҳна ба ҳисоб намеояд."""
    company, _owner, _ = make_company("Acme", slug="acme")
    old = _lead(company)
    Lead.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=200))
    result = analytics.sources(_query(company))
    unknown = next(row for row in result["sources"] if row["code"] == "unknown")
    assert unknown["lead_count"] == 0


# =============================================================================
# F) AGENTS
# =============================================================================
def test_agents_lead_counts_per_agent(make_company, make_user):
    """assigned/new/qualified аз рӯи agent ҷудо мешаванд."""
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    _lead(company, assigned_to=agent)  # status=new
    _lead(company, assigned_to=agent, status=Lead.Status.CONTACTED)
    _lead(
        company,
        assigned_to=agent,
        status=Lead.Status.QUALIFIED,
        qualified_at=timezone.now(),
    )
    result = analytics.agents(_query(company))
    row = next(r for r in result["agents"] if r["agent"]["id"] == str(agent.pk))
    assert row["assigned_leads"] == 3
    assert row["new_leads"] == 1
    assert row["qualified_leads"] == 1


def test_agents_avg_first_response_hours(make_company, make_user):
    """Вақти аввалин ҷавоб аз ``first_contact_at - created_at`` меояд."""
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    now = timezone.now()
    lead = _lead(company, assigned_to=agent, first_contact_at=now)
    Lead.objects.filter(pk=lead.pk).update(created_at=now - timedelta(hours=6))
    result = analytics.agents(_query(company))
    row = next(r for r in result["agents"] if r["agent"]["id"] == str(agent.pk))
    assert row["avg_first_response_hours"] == "6.00"


def test_agents_first_response_is_null_without_data(make_company, make_user):
    """Набудани first_contact_at -> ``None``, на 0."""
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    _lead(company, assigned_to=agent)
    result = analytics.agents(_query(company))
    row = next(r for r in result["agents"] if r["agent"]["id"] == str(agent.pk))
    assert row["avg_first_response_hours"] is None


def test_agents_deal_and_pipeline_metrics(make_company, make_user):
    """active_deals/pipeline_value/weighted_value — snapshot-и deal-ҳои OPEN."""
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    _opportunity(
        company,
        stage_code=DealStage.Code.NEGOTIATION,
        assigned_to=agent,
        estimated_value=Decimal("100000.00"),
        probability_percent=50,
    )
    result = analytics.agents(_query(company))
    row = next(r for r in result["agents"] if r["agent"]["id"] == str(agent.pk))
    assert row["active_deals"] == 1
    assert Decimal(row["pipeline_value"]) == Decimal("100000.00")
    assert Decimal(row["weighted_value"]) == Decimal("50000.00")


def test_agents_activity_and_overdue_counts(make_company, make_user):
    """activities_completed дар давра; overdue — snapshot-и вақти гузашта."""
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    now = timezone.now()
    _activity(
        company,
        assigned_to=agent,
        status=CRMActivity.Status.COMPLETED,
        completed_at=now - timedelta(days=1),
    )
    _activity(
        company,
        assigned_to=agent,
        status=CRMActivity.Status.PLANNED,
        scheduled_start=now - timedelta(days=2),
    )
    result = analytics.agents(_query(company, now=now))
    row = next(r for r in result["agents"] if r["agent"]["id"] == str(agent.pk))
    assert row["activities_completed"] == 1
    assert row["overdue_activities"] == 1


def test_agents_showing_and_reservation_metrics(make_company, make_user):
    """showings_completed ва reservations_created/confirmed аз рӯи agent."""
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    now = timezone.now()
    _showing(
        company,
        start=now - timedelta(days=1),
        assigned_agent=agent,
        status=PropertyShowing.Status.COMPLETED,
    )
    _reservation(company, status=Reservation.Status.ACTIVE, assigned_to=agent)
    _reservation(
        company,
        status=Reservation.Status.CONFIRMED,
        assigned_to=agent,
        confirmed_at=now - timedelta(hours=3),
    )
    # ``now`` дода намешавад: сатрҳо ҳозир сохта шуданд ва бояд дар давра монанд.
    result = analytics.agents(_query(company))
    row = next(r for r in result["agents"] if r["agent"]["id"] == str(agent.pk))
    assert row["showings_completed"] == 1
    assert row["reservations_created"] == 2
    assert row["reservations_confirmed"] == 1


def test_agents_conversion_rate_is_zero_safe(make_company, make_user):
    """Agent-и бе lead: conversion_rate "0.0000" — БЕ тақсим ба сифр."""
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    result = analytics.agents(_query(company))
    row = next(r for r in result["agents"] if r["agent"]["id"] == str(agent.pk))
    assert row["conversion_rate"] == "0.0000"
    assert row["assigned_leads"] == 0


def test_agents_own_scope_lists_only_actor(make_company, make_user):
    """Scope-и own: рӯйхат маҳз як сатр — худи actor (ҳатто бо сифрҳо)."""
    company, _owner, _ = make_company("Acme", slug="acme")
    actor = make_user("actor@example.com")
    other = make_user("other@example.com")
    _lead(company, assigned_to=other)
    result = analytics.agents(_query(company, scope=analytics.SCOPE_OWN, user_ids=(actor.pk,)))
    assert [row["agent"]["id"] for row in result["agents"]] == [str(actor.pk)]


def test_agents_team_scope_lists_team_members(make_company, make_user):
    """Scope-и team: ҳамаи корбарони доира, маълумоти бегона ҳисоб намешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    first = make_user("first@example.com")
    second = make_user("second@example.com")
    outsider = make_user("outsider@example.com")
    _lead(company, assigned_to=first)
    _lead(company, assigned_to=outsider)
    result = analytics.agents(
        _query(company, scope=analytics.SCOPE_TEAM, user_ids=(first.pk, second.pk))
    )
    ids = {row["agent"]["id"] for row in result["agents"]}
    assert ids == {str(first.pk), str(second.pk)}
    first_row = next(r for r in result["agents"] if r["agent"]["id"] == str(first.pk))
    assert first_row["assigned_leads"] == 1


def test_agents_company_scope_includes_active_members(make_company, make_user):
    """Scope-и company ҳамаи аъзоёни фаъолро дар бар мегирад (ҳатто бе маълумот)."""
    company, owner, _ = make_company("Acme", slug="acme")
    idle = make_user("idle@example.com")
    _member(company, idle, "sales_agent")
    result = analytics.agents(_query(company))
    ids = {row["agent"]["id"] for row in result["agents"]}
    assert {str(owner.pk), str(idle.pk)} <= ids


# =============================================================================
# G) ACTIVITIES
# =============================================================================
def test_activities_by_status_counts_created_in_period(make_company):
    """``by_status`` фаъолиятҳои дар давра сохташударо мешуморад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _activity(company, status=CRMActivity.Status.PLANNED)
    _activity(company, status=CRMActivity.Status.COMPLETED, completed_at=timezone.now())
    result = analytics.activities(_query(company))
    assert result["by_status"]["planned"] == 1
    assert result["by_status"]["completed"] == 1
    assert set(result["by_status"]) == set(CRMActivity.Status.values)


def test_activities_completed_in_period_uses_completed_at(make_company):
    """Фаъолияти берун аз давра сохташуда, вале дар давра анҷомшуда ҳисоб мешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    row = _activity(
        company, status=CRMActivity.Status.COMPLETED, completed_at=now - timedelta(days=1)
    )
    CRMActivity.objects.filter(pk=row.pk).update(created_at=now - timedelta(days=200))
    result = analytics.activities(_query(company, now=now))
    assert result["completed_in_period"] == 1
    assert result["by_status"]["completed"] == 0  # аз давра берун сохта шудааст


def test_activities_overdue_now_is_snapshot(make_company):
    """``overdue_now``: planned/in_progress бо вақти гузашта; ояндадор — не."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    _activity(
        company,
        status=CRMActivity.Status.PLANNED,
        scheduled_start=now - timedelta(hours=2),
    )
    _activity(
        company,
        status=CRMActivity.Status.PLANNED,
        scheduled_start=now + timedelta(hours=2),
    )
    result = analytics.activities(_query(company, now=now))
    assert result["overdue_now"] == 1


def test_activities_avg_completion_hours(make_company):
    """Миёнаи ``completed_at - created_at`` бо соат."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    row = _activity(company, status=CRMActivity.Status.COMPLETED, completed_at=now)
    CRMActivity.objects.filter(pk=row.pk).update(created_at=now - timedelta(hours=4))
    result = analytics.activities(_query(company, now=now))
    assert result["avg_completion_hours"] == "4.00"


def test_activities_empty_dataset_is_zero_and_null(make_company):
    """Dataset-и холӣ: ҳама 0, миёна ``None`` — бе хато."""
    company, _owner, _ = make_company("Acme", slug="acme")
    result = analytics.activities(_query(company))
    assert result["completed_in_period"] == 0
    assert result["overdue_now"] == 0
    assert result["avg_completion_hours"] is None
    assert all(count == 0 for count in result["by_status"].values())


# =============================================================================
# H) SHOWINGS
# =============================================================================
def test_showings_by_status_and_no_show_rate(make_company):
    """Тақсимот аз рӯи ҳолат ва no_show_rate = no_show / ҳамаи давра."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    for status in (
        PropertyShowing.Status.COMPLETED,
        PropertyShowing.Status.COMPLETED,
        PropertyShowing.Status.CONFIRMED,
        PropertyShowing.Status.NO_SHOW,
    ):
        _showing(company, start=now - timedelta(days=1), status=status)
    result = analytics.showings(_query(company, now=now))
    assert result["by_status"]["completed"] == 2
    assert result["by_status"]["no_show"] == 1
    assert result["total_in_period"] == 4
    assert result["no_show_rate"] == "0.2500"


def test_showings_no_show_rate_is_zero_safe(make_company):
    """Давраи холӣ: no_show_rate "0.0000" — БЕ тақсим ба сифр."""
    company, _owner, _ = make_company("Acme", slug="acme")
    result = analytics.showings(_query(company))
    assert result["no_show_rate"] == "0.0000"
    assert set(result["by_status"]) == set(PropertyShowing.Status.values)


def test_showings_completed_in_period_from_history(make_company):
    """``completed_in_period`` аз ТАЪРИХ меояд, на аз санаи таъиншуда."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    showing = _showing(
        company,
        start=now - timedelta(days=200),
        status=PropertyShowing.Status.COMPLETED,
    )
    _showing_history(
        showing,
        from_status="scheduled",
        to_status=PropertyShowing.Status.COMPLETED,
        at=now - timedelta(days=1),
    )
    result = analytics.showings(_query(company, now=now))
    assert result["completed_in_period"] == 1
    assert result["by_status"]["completed"] == 0  # берун аз давраи таъиншуда


def test_showings_upcoming_7_days_snapshot(make_company):
    """``upcoming_7_days``: танҳо намоишҳои дар пеш истода дар 7 рӯз."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    _showing(company, start=now + timedelta(days=2))  # scheduled
    _showing(company, start=now + timedelta(days=10))  # берун аз 7 рӯз
    _showing(company, start=now + timedelta(days=3), status=PropertyShowing.Status.CANCELLED)
    result = analytics.showings(_query(company, now=now))
    assert result["upcoming_7_days"] == 1


def test_showings_scope_via_assigned_agent(make_company, make_user):
    """Scope-и own намоишҳоро аз рӯи ``assigned_agent`` маҳдуд мекунад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    actor = make_user("actor@example.com")
    other = make_user("other@example.com")
    now = timezone.now()
    _showing(company, start=now - timedelta(days=1), assigned_agent=actor)
    _showing(company, start=now - timedelta(days=1), assigned_agent=other)
    result = analytics.showings(
        _query(company, scope=analytics.SCOPE_OWN, user_ids=(actor.pk,), now=now)
    )
    assert result["total_in_period"] == 1


# =============================================================================
# I) RESERVATIONS — current/period ҷудо
# =============================================================================
def test_reservations_response_separates_current_and_period(make_company):
    """Snapshot ва метрикаи давра дар ду гурӯҳи ҶУДО бармегарданд."""
    company, _owner, _ = make_company("Acme", slug="acme")
    result = analytics.reservations(_query(company))
    assert set(result["current"]) == {
        "active_holds",
        "expiring_soon",
        "reserved_inventory_value",
    }
    assert set(result["period"]) == {
        "confirmed",
        "expired",
        "cancelled",
        "released",
        "avg_hold_duration_hours",
        "confirmation_rate",
        "expiry_rate",
    }


def test_reservations_current_ignores_date_filter(make_company):
    """Банди фаъоли КӮҲНА (берун аз давра) дар snapshot ҳамоно ҳисоб мешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    row = _reservation(company, status=Reservation.Status.ACTIVE)
    Reservation.objects.filter(pk=row.pk).update(created_at=timezone.now() - timedelta(days=300))
    result = analytics.reservations(_query(company))
    assert result["current"]["active_holds"] == 1


def test_reservations_active_holds_and_expiring_soon(make_company):
    """``expiring_soon`` — мӯҳлат дар 24 соати оянда; дертар — не."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    _reservation(
        company, status=Reservation.Status.ACTIVE, hold_expires_at=now + timedelta(hours=2)
    )
    _reservation(
        company, status=Reservation.Status.PENDING, hold_expires_at=now + timedelta(hours=48)
    )
    _reservation(company, status=Reservation.Status.CANCELLED)
    result = analytics.reservations(_query(company, now=now))
    assert result["current"]["active_holds"] == 2
    assert result["current"]["expiring_soon"] == 1


def test_reservations_inventory_value_sums_active_snapshots(make_company):
    """``reserved_inventory_value`` — ҷамъи ``final_price_snapshot``-и фаъолҳо."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _reservation(
        company,
        status=Reservation.Status.ACTIVE,
        final_price_snapshot=Decimal("150000.25"),
    )
    _reservation(
        company,
        status=Reservation.Status.CONFIRMED,
        final_price_snapshot=Decimal("100000.25"),
    )
    _reservation(
        company,
        status=Reservation.Status.EXPIRED,
        final_price_snapshot=Decimal("999999.99"),
    )
    result = analytics.reservations(_query(company))
    assert Decimal(result["current"]["reserved_inventory_value"]) == Decimal("250000.50")


def test_reservations_period_counts_by_lifecycle_timestamps(make_company):
    """confirmed/expired/cancelled/released — аз рӯи timestamp дар давра."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    _reservation(
        company,
        status=Reservation.Status.CONFIRMED,
        confirmed_at=now - timedelta(days=1),
    )
    _reservation(company, status=Reservation.Status.EXPIRED, expired_at=now - timedelta(days=2))
    _reservation(company, status=Reservation.Status.CANCELLED, cancelled_at=now - timedelta(days=3))
    _reservation(company, status=Reservation.Status.RELEASED, released_at=now - timedelta(days=4))
    # Берун аз давра — ҳисоб намешавад.
    _reservation(
        company,
        status=Reservation.Status.CONFIRMED,
        confirmed_at=now - timedelta(days=200),
    )
    result = analytics.reservations(_query(company, now=now))
    period = result["period"]
    assert (period["confirmed"], period["expired"], period["cancelled"], period["released"]) == (
        1,
        1,
        1,
        1,
    )
    assert period["confirmation_rate"] == "0.2500"
    assert period["expiry_rate"] == "0.2500"


def test_reservations_avg_hold_duration_hours(make_company):
    """Миёнаи (хотима - hold_started_at) бо соат."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    _reservation(
        company,
        status=Reservation.Status.CONFIRMED,
        hold_started_at=now - timedelta(hours=30),
        confirmed_at=now - timedelta(hours=6),
    )
    result = analytics.reservations(_query(company, now=now))
    assert result["period"]["avg_hold_duration_hours"] == "24.00"


def test_reservations_rates_are_zero_safe_on_empty_period(make_company):
    """Давраи бе хотима: ставкаҳо "0.0000", миёна ``None`` — бе хато."""
    company, _owner, _ = make_company("Acme", slug="acme")
    result = analytics.reservations(_query(company))
    assert result["period"]["confirmation_rate"] == "0.0000"
    assert result["period"]["expiry_rate"] == "0.0000"
    assert result["period"]["avg_hold_duration_hours"] is None


def test_reservations_is_tenant_isolated(make_company):
    """Банди ширкати дигар на дар current, на дар period ҳисоб мешавад."""
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    _reservation(company_b, status=Reservation.Status.ACTIVE)
    result = analytics.reservations(_query(company_a))
    assert result["current"]["active_holds"] == 0


# =============================================================================
# J) SUMMARY
# =============================================================================
def test_summary_dashboard_numbers(make_company, make_user):
    """Рақамҳои асосии dashboard дар як ҷавоб."""
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    anchor = timezone.now()
    _lead(company, assigned_to=agent)
    _lead(company)  # unassigned, open
    _lead(company, temperature=Lead.Temperature.HOT, assigned_to=agent)
    _lead(
        company,
        assigned_to=agent,
        next_follow_up_at=anchor - timedelta(hours=1),
    )
    # Lead-ҳои deal БЕРУН аз давра сохта шудаанд, то new_leads-и 4-гона тоза монад.
    open_lead = _lead(company, assigned_to=agent, status=Lead.Status.CONVERTED)
    won_lead = _lead(company, assigned_to=agent, status=Lead.Status.CONVERTED)
    Lead.objects.filter(pk__in=[open_lead.pk, won_lead.pk]).update(
        created_at=anchor - timedelta(days=200)
    )
    _opportunity(
        company,
        lead=open_lead,
        stage_code=DealStage.Code.NEGOTIATION,
        estimated_value=Decimal("200000.00"),
        probability_percent=50,
        assigned_to=agent,
    )
    _opportunity(
        company,
        lead=won_lead,
        stage_code=DealStage.Code.WON,
        status=Opportunity.Status.WON,
        won_at=anchor - timedelta(days=1),
        assigned_to=agent,
    )
    _reservation(
        company,
        status=Reservation.Status.ACTIVE,
        hold_expires_at=anchor + timedelta(hours=3),
    )
    # ``now`` дода намешавад: сатрҳо ҳозир сохта шуданд ва бояд дар давра монанд.
    result = analytics.summary(_query(company))
    assert result["new_leads"] == 4
    assert result["unassigned_leads"] == 1
    assert result["hot_leads"] == 1
    assert result["overdue_followups"] == 1
    assert Decimal(result["pipeline_value"]) == Decimal("200000.00")
    assert Decimal(result["weighted_pipeline_value"]) == Decimal("100000.00")
    assert result["won_this_period"] == 1
    assert result["active_holds"] == 1
    assert result["expiring_holds"] == 1
    assert result["conversion_rate"] == "0.2500"


def test_summary_today_counts(make_company):
    """``today_*`` — оғоз маҳз дар рӯзи ҷории минтақаи вақти лоиҳа."""
    company, _owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    today = timezone.localtime(now).replace(hour=12, minute=0, second=0, microsecond=0)
    _activity(company, scheduled_start=today)
    _activity(company, scheduled_start=today - timedelta(days=1))
    _showing(company, start=today)
    _showing(company, start=today + timedelta(days=1))
    result = analytics.summary(_query(company, now=now))
    assert result["today_activities"] == 1
    assert result["today_showings"] == 1


def test_summary_empty_dataset_is_all_zero(make_company):
    """Dataset-и холӣ: ҳама 0/"0" — бе хато ва бе тақсим ба сифр."""
    company, _owner, _ = make_company("Acme", slug="acme")
    result = analytics.summary(_query(company))
    assert result["new_leads"] == 0
    assert result["unassigned_leads"] == 0
    assert result["hot_leads"] == 0
    assert result["overdue_followups"] == 0
    assert result["today_activities"] == 0
    assert result["today_showings"] == 0
    assert result["active_holds"] == 0
    assert result["expiring_holds"] == 0
    assert result["pipeline_value"] == "0.00"
    assert result["weighted_pipeline_value"] == "0.00"
    assert result["won_this_period"] == 0
    assert result["conversion_rate"] == "0.0000"


def test_summary_own_scope_restricts_all_numbers(make_company, make_user):
    """Scope-и own ҲАМАИ рақамҳои summary-ро танг мекунад (эндпоинти 2-юм)."""
    company, _owner, _ = make_company("Acme", slug="acme")
    actor = make_user("actor@example.com")
    other = make_user("other@example.com")
    _lead(company, assigned_to=actor)
    other_lead = _lead(company, assigned_to=other)
    _opportunity(
        company,
        lead=other_lead,
        stage_code=DealStage.Code.NEW,
        assigned_to=other,
        estimated_value=Decimal("500000.00"),
    )
    own = analytics.summary(_query(company, scope=analytics.SCOPE_OWN, user_ids=(actor.pk,)))
    assert own["scope"] == analytics.SCOPE_OWN
    assert own["new_leads"] == 1
    assert own["pipeline_value"] == "0.00"
    company_wide = analytics.summary(_query(company))
    assert company_wide["new_leads"] == 2
    assert Decimal(company_wide["pipeline_value"]) == Decimal("500000.00")


def test_summary_team_scope_restricts_numbers(make_company, make_user):
    """Scope-и team: маълумоти аъзоён ҷамъ мешавад, бегона — не (эндпоинти 3-юм)."""
    company, _owner, _ = make_company("Acme", slug="acme")
    first = make_user("first@example.com")
    outsider = make_user("outsider@example.com")
    _lead(company, assigned_to=first)
    _lead(company, assigned_to=outsider)
    result = analytics.summary(_query(company, scope=analytics.SCOPE_TEAM, user_ids=(first.pk,)))
    assert result["new_leads"] == 1


def test_summary_unassigned_leads_only_open_statuses(make_company):
    """Lead-и хотимаёфтаи бе масъул «тақсимнашуда» ҳисоб намешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _lead(company, status=Lead.Status.LOST)
    _lead(company)  # open, unassigned
    result = analytics.summary(_query(company))
    assert result["unassigned_leads"] == 1


def test_summary_is_tenant_isolated(make_company):
    """Маълумоти ширкати дигар ба summary намеафтад."""
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    _lead(company_b)
    result = analytics.summary(_query(company_a))
    assert result["new_leads"] == 0


# =============================================================================
# K) Танзимот ва ҳудуди query
# =============================================================================
def test_stale_days_setting_has_default(settings):
    """``CRM_STALE_DEAL_DAYS`` дар settings ҳаст ва пешфарзаш 14 аст."""
    assert settings.CRM_STALE_DEAL_DAYS == 14


#: (функсияи ҳисоб, ҳадди query) — ҳудуд аз андозаи маълумот НОвобаста аст.
_QUERY_BOUNDS = [
    (analytics.summary, 8),
    (analytics.funnel, 10),
    (analytics.pipeline, 4),
    (analytics.sources, 6),
    (analytics.agents, 10),
    (analytics.activities, 4),
    (analytics.showings, 5),
    (analytics.reservations, 4),
]


@pytest.mark.parametrize(
    ("compute", "bound"), _QUERY_BOUNDS, ids=[f.__name__ for f, _ in _QUERY_BOUNDS]
)
def test_endpoint_query_count_is_bounded(
    compute, bound, make_company, make_user, django_assert_max_num_queries
):
    """Шумораи query-и ҳар ҳисоб маҳдуд аст — N+1 нест."""
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    for _index in range(3):
        _full_funnel_chain(company, actor=agent)
    query = _query(company)
    with django_assert_max_num_queries(bound):
        compute(query)


@pytest.mark.slow
def test_endpoint_query_counts_on_demo_seed(make_company, django_assert_max_num_queries):
    """Ҳамон ҳудудҳо дар seed-и ПУРРАи demo низ эътибор доранд.

    Endpoint-ҳои API то васли URL 404 медиҳанд, бинобар ин service мустақим
    санҷида мешавад — маҳз ҳамон функсияҳое, ки view-ҳо даъват мекунанд.
    """
    company, _owner, _membership = make_company("Demo Construction", slug="demo")
    call_command("seed_sales_crm", "--demo", "--company-slug", "demo")
    query = _query(company)
    for compute, bound in _QUERY_BOUNDS:
        with django_assert_max_num_queries(bound):
            compute(query)


def test_query_count_does_not_grow_with_data(make_company, django_assert_max_num_queries):
    """Ҳудуди funnel бо ду баробар маълумот ҳамон мемонад — аз ҳаҷм новобаста."""
    company, _owner, _ = make_company("Acme", slug="acme")
    for _index in range(6):
        _full_funnel_chain(company)
    with django_assert_max_num_queries(10):
        analytics.funnel(_query(company))
