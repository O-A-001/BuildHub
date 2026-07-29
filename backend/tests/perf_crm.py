"""Фабрикаи dataset-и КАЛОНи CRM барои тестҳои performance — НЕ тест.

Ин модул як функсияи оммавӣ дорад: :func:`build_large_crm`. Вай барои ЯК ширкат
занҷири пурраи маълумоти CRM-ро месозад (агентҳо, инвентар, контактҳо, lead-ҳо,
deal-ҳо, фаъолиятҳо, намоишҳо, бандҳо + ҷадвалҳои ТАЪРИХ), то тестҳои
performance тавонанд шумораи query ва вақти ҷавоби муҳаррики analytics-ро дар
ҳаҷми воқеӣ санҷанд.

Қоидаҳои фабрика:

* **Танҳо ``bulk_create``.** Ҳеҷ ``save()``-и як-сатра дар ҳалқа нест — ҳадаф
  сохтани dataset-и 1000-lead дар зери 60 сония аст (ҳатто дар SQLite).
* **Детерминизм.** Ҳамаи интихобҳо аз ``random.Random(seed)``-и СОБИТ меоянд;
  ду даъват бо ҳамон параметрҳо айнан ҳамон тақсимотро медиҳанд, бинобар ин
  тестҳои дурустии рақамҳо метавонанд ба ҳисобкунакҳои баргардондаи фабрика
  такя кунанд.
* **Як transaction.** Тамоми сохтмон дар як ``transaction.atomic()`` меравад —
  ё ҳама, ё ҳеҷ чиз.
* **Инварианти банд вайрон намешавад.** Ҳар reservation объекти (Unit) ҶУДОГОНА
  мегирад, бинобар ин ``uq_reservation_active_unit`` («як объект — як банди
  фаъол») ҳатто бо садҳо банди фаъол қонеъ мемонад. Блок/лоиҳа/биноро худи
  фабрика месозад.
* **Таърих бо ``queryset.update``.** Сатрҳои таърих append-only мебошанд
  (``save``-и такрорӣ манъ аст), бинобар ин ``created_at``-и назоратшаванда
  баъди ``bulk_create`` бо update-и ГУРӮҲИИ queryset гузошта мешавад — маҳз
  ҳамон роҳи расмии тестҳои analytics. Update-ҳо аз рӯи «зина»-и воронка
  дастабандӣ шудаанд (сохтан -> contacted -> qualified -> deal -> намоиш ->
  банд -> ready_for_contract -> won, ҳар зина +2 рӯз), то funnel маънидор
  бошад ва шумораи query-и фабрика аз ҳаҷми маълумот вобаста намонад.
* **Пул ҳамеша Decimal; вақт ҳамеша timezone-aware.** Ҳеҷ ҷо float барои пул ва
  ҳеҷ ҷо ``datetime.now()``-и бидуни минтақа нест.
"""

from __future__ import annotations

import random
from datetime import timedelta
from decimal import Decimal
from typing import Any

from django.contrib.auth import get_user_model
from django.db import connection, transaction
from django.utils import timezone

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
    ShowingStatusHistory,
)
from apps.crm.services_opportunities import ensure_system_deal_stages
from apps.memberships.models import Membership
from apps.projects.models import Project
from apps.properties.models import Building, Unit
from apps.reservations.models import Reservation, ReservationStatusHistory

#: Seed-и пешфарзи генератор — тағйири он ТАМОМИ тақсимотро дигар мекунад.
DEFAULT_SEED = 20260727

#: Марҳилаҳои КУШОДА (deal-и OPEN танҳо дар ҳаминҳо гузошта мешавад, то
#: инварианти «ҷамъи deal_count-и pipeline = шумораи deal-ҳои кушод» нигоҳ
#: дошта шавад — марҳилаҳои is_closed ба рӯйхати pipeline намеоянд).
_OPEN_STAGE_CODES: tuple[str, ...] = tuple(
    code
    for code in DealStage.SYSTEM_CODES
    if code not in (DealStage.Code.WON, DealStage.Code.LOST, DealStage.Code.CANCELLED)
)

#: Ҳолатҳои банднигоҳдоранда — нусхаи маҳаллӣ, то ҳисобкунак хоно бошад.
_HOLDING_STATUSES: tuple[str, ...] = (
    Reservation.Status.PENDING,
    Reservation.Status.ACTIVE,
    Reservation.Status.CONFIRMED,
)


def _dec(rng: random.Random, lo: int, hi: int) -> Decimal:
    """Пули тасодуфӣ дар [lo, hi) сомонӣ — ҳамеша Decimal бо 2 рақам."""
    return Decimal(rng.randrange(lo * 100, hi * 100)) / Decimal(100)


def _pick(rng: random.Random, table: list[tuple[Any, float]]) -> Any:
    """Интихоби вазндор аз (қимат, вазн) — детерминистӣ бо ҳамон rng."""
    values = [value for value, _weight in table]
    weights = [weight for _value, weight in table]
    return rng.choices(values, weights=weights, k=1)[0]


def build_large_crm(
    company,
    *,
    leads: int = 1000,
    opportunities: int = 500,
    activities: int = 5000,
    reservations: int = 500,
    seed: int = DEFAULT_SEED,
    agent_count: int = 8,
) -> dict[str, Any]:
    """Dataset-и калони CRM-ро барои ``company`` месозад ва ҳисоботашро медиҳад.

    Бармегардонад ``dict`` бо объектҳои калидӣ (агентҳо, лоиҳа, объектҳо,
    манбаъҳо) ва ``counts`` — рақамҳои ДАҚИҚе, ки аз худи сохтмон ҳисоб карда
    шудаанд (на аз база). Тестҳои дурустӣ маҳз ба ҳамин рақамҳо муқоиса
    мекунанд, то тест такрори формулаи муҳаррик набошад.

    Сохти воронка (ҳар зина +2 рӯз аз ``t0 = now - 40 рӯз``):

    ==================  ==========================================
    Зина                Кадом сатрҳо
    ==================  ==========================================
    lead_created        ҲАМАИ lead-ҳо (сатри аввали таърих)
    contacted           lead-ҳои contacted/qualified/converted
    qualified           lead-ҳои qualified/converted
    opportunity_created ҲАМАИ deal-ҳо (сатри аввали таърих)
    showing             намоишҳои дорои deal (сатри scheduled)
    reservation         бандҳои банднигоҳдоранда (pending/active/confirmed)
    ready_for_contract  deal-ҳои won + deal-ҳои дар марҳилаи RFC
    won                 deal-ҳои won
    ==================  ==========================================
    """
    rng = random.Random(seed)
    now = timezone.now()
    t0 = now - timedelta(days=40)
    opportunities = min(opportunities, leads)
    #: Барчаспи кӯтоҳи ширкат — email/code-ро байни ду ширкати perf ягона мекунад.
    tag = str(company.pk)[:8]
    user_model = get_user_model()

    with transaction.atomic():
        # --- агентҳо ва узвияти фаъол (барои endpoint-и agents) ---------------
        agents = user_model.objects.bulk_create(
            user_model(
                email=f"perf-{tag}-agent{index:02d}@example.test",
                password="!",  # воридшавӣ лозим нест — танҳо сатри маълумот
                first_name="Perf",
                last_name=f"Agent{index:02d}",
            )
            for index in range(agent_count)
        )
        Membership.objects.bulk_create(
            Membership(company=company, user=agent, status=Membership.Status.ACTIVE)
            for agent in agents
        )
        agent_pool: list[Any] = [None, *agents]  # ~1/(n+1) сатри бе масъул

        # --- инвентар: лоиҳа, бино ва объектҳо --------------------------------
        # Ҳар reservation объекти ҶУДОГОНА мегирад (инварианти банди фаъол);
        # чанд объекти иловагӣ барои намоишҳо.
        project = Project.objects.create(
            company=company,
            name=f"Perf Project {tag}",
            code=f"PERF-{tag}",
            status=Project.Status.ACTIVE,
        )
        buildings = Building.objects.bulk_create(
            Building(
                company=company, project=project, name=f"Perf Building {index}", code=f"PB{index}"
            )
            for index in range(2)
        )
        unit_rows: list[Unit] = []
        for index in range(reservations + 40):
            price = _dec(rng, 200_000, 900_000)
            unit_rows.append(
                Unit(
                    company=company,
                    project=project,
                    building=buildings[index % len(buildings)],
                    number=f"P{index:05d}",
                    status=Unit.Status.AVAILABLE,
                    rooms=rng.randint(1, 4),
                    base_price=price,
                    final_price=price,
                    current_price=price,
                )
            )
        units = Unit.objects.bulk_create(unit_rows)

        # --- луғатҳо ----------------------------------------------------------
        ensure_system_deal_stages(company)
        stages = {stage.code: stage for stage in DealStage.objects.filter(company=company)}
        sources = LeadSource.objects.bulk_create(
            LeadSource(
                company=company,
                code=f"perf-src-{index}",
                name=f"Perf Source {index}",
                source_type=LeadSource.SourceType.OTHER,
            )
            for index in range(6)
        )
        source_pool: list[Any] = [None, None, *sources]  # ~25% lead-и бе манбаъ
        call_type, _created = ActivityType.objects.get_or_create(
            company=company, code=ActivityType.Code.CALL, defaults={"name": "Занг"}
        )

        # --- контактҳо (як контакт ба ҳар lead) -------------------------------
        contacts = CRMContact.objects.bulk_create(
            CRMContact(
                company=company,
                display_name=f"Perf Contact {index:05d}",
                primary_phone=f"992{index:09d}",
            )
            for index in range(leads)
        )

        # --- lead-ҳо ----------------------------------------------------------
        # ``opportunities`` lead-и аввал -> converted (соҳиби deal); боқӣ бо
        # тақсимоти вазндор. Думчаи рӯйхат (~2%) архив мешавад, то тестҳо
        # истиснои сатрҳои архивиро низ фаро гиранд.
        archived_from = leads - max(1, leads // 50)
        lead_rows: list[Lead] = []
        lead_statuses: list[str] = []
        n_alive = 0
        n_alive_assigned = 0
        n_contacted_alive = 0
        n_qualified_alive = 0
        for index in range(leads):
            if index < opportunities:
                status = Lead.Status.CONVERTED
            else:
                status = _pick(
                    rng,
                    [
                        (Lead.Status.NEW, 0.20),
                        (Lead.Status.ASSIGNED, 0.10),
                        (Lead.Status.CONTACTED, 0.30),
                        (Lead.Status.QUALIFIED, 0.25),
                        (Lead.Status.LOST, 0.10),
                        (Lead.Status.UNQUALIFIED, 0.05),
                    ],
                )
            assigned = rng.choice(agent_pool)
            archived = index >= archived_from
            contacted = status in (
                Lead.Status.CONTACTED,
                Lead.Status.QUALIFIED,
                Lead.Status.CONVERTED,
            )
            qualified = status in (Lead.Status.QUALIFIED, Lead.Status.CONVERTED)
            follow_roll = rng.random()
            budget_min = _dec(rng, 150_000, 400_000)
            lead_rows.append(
                Lead(
                    company=company,
                    contact=contacts[index],
                    title=f"Perf Lead {index:05d}",
                    status=status,
                    source=rng.choice(source_pool),
                    assigned_to=assigned,
                    temperature=_pick(
                        rng,
                        [
                            (Lead.Temperature.HOT, 0.15),
                            (Lead.Temperature.WARM, 0.60),
                            (Lead.Temperature.COLD, 0.25),
                        ],
                    ),
                    estimated_budget_min=budget_min,
                    estimated_budget_max=budget_min + _dec(rng, 0, 100_000),
                    first_contact_at=(
                        t0 + timedelta(hours=rng.randint(1, 48)) if contacted else None
                    ),
                    qualified_at=(t0 + timedelta(days=4) if qualified else None),
                    converted_at=(
                        t0 + timedelta(days=6) if status == Lead.Status.CONVERTED else None
                    ),
                    next_follow_up_at=(
                        now - timedelta(hours=rng.randint(1, 72))
                        if follow_roll < 0.20
                        else (
                            now + timedelta(days=rng.randint(1, 5)) if follow_roll < 0.50 else None
                        )
                    ),
                    archived_at=(now if archived else None),
                )
            )
            lead_statuses.append(status)
            if not archived:
                n_alive += 1
                if assigned is not None:
                    n_alive_assigned += 1
                if contacted:
                    n_contacted_alive += 1
                if qualified:
                    n_qualified_alive += 1
        lead_objs = Lead.objects.bulk_create(lead_rows)

        # --- таърихи lead: сохтан + contacted + qualified ---------------------
        creation_history = [
            LeadStatusHistory(
                company=company,
                lead=lead,
                from_status="",
                to_status=Lead.Status.NEW,
                source=CRMHistorySource.SYSTEM,
            )
            for lead in lead_objs
        ]
        contacted_history = [
            LeadStatusHistory(
                company=company,
                lead=lead,
                from_status=Lead.Status.NEW,
                to_status=Lead.Status.CONTACTED,
                source=CRMHistorySource.MANUAL,
            )
            for lead, status in zip(lead_objs, lead_statuses)
            if status in (Lead.Status.CONTACTED, Lead.Status.QUALIFIED, Lead.Status.CONVERTED)
        ]
        qualified_history = [
            LeadStatusHistory(
                company=company,
                lead=lead,
                from_status=Lead.Status.CONTACTED,
                to_status=Lead.Status.QUALIFIED,
                source=CRMHistorySource.MANUAL,
            )
            for lead, status in zip(lead_objs, lead_statuses)
            if status in (Lead.Status.QUALIFIED, Lead.Status.CONVERTED)
        ]
        LeadStatusHistory.objects.bulk_create(
            [*creation_history, *contacted_history, *qualified_history]
        )

        # --- deal-ҳо ----------------------------------------------------------
        opportunity_rows: list[Opportunity] = []
        n_open_alive = 0
        n_won = 0
        n_lost = 0
        n_opp_archived = 0
        open_alive_value = Decimal("0")
        for index in range(opportunities):
            lead = lead_objs[index]
            status = _pick(
                rng,
                [
                    (Opportunity.Status.OPEN, 0.70),
                    (Opportunity.Status.WON, 0.20),
                    (Opportunity.Status.LOST, 0.10),
                ],
            )
            if status == Opportunity.Status.OPEN:
                stage = stages[rng.choice(_OPEN_STAGE_CODES)]
            elif status == Opportunity.Status.WON:
                stage = stages[DealStage.Code.WON]
            else:
                stage = stages[DealStage.Code.LOST]
            archived = status == Opportunity.Status.OPEN and rng.random() < 0.01
            action_roll = rng.random()
            estimated = _dec(rng, 100_000, 900_000)
            opportunity_rows.append(
                Opportunity(
                    company=company,
                    lead=lead,
                    contact=lead.contact,
                    title=f"Perf Deal {index:05d}",
                    stage=stage,
                    status=status,
                    assigned_to=lead.assigned_to or rng.choice(agents),
                    estimated_value=estimated,
                    probability_percent=rng.randint(5, 95),
                    currency="TJS",
                    primary_project=project,
                    stage_entered_at=now - timedelta(days=rng.randint(1, 20)),
                    next_action_at=(
                        now - timedelta(hours=rng.randint(1, 96))
                        if action_roll < 0.30
                        else (
                            now + timedelta(days=rng.randint(1, 10)) if action_roll < 0.70 else None
                        )
                    ),
                    expected_close_date=(
                        (now + timedelta(days=rng.randint(-20, 60))).date()
                        if rng.random() < 0.50
                        else None
                    ),
                    won_at=(
                        now - timedelta(days=rng.randint(1, 30))
                        if status == Opportunity.Status.WON
                        else None
                    ),
                    lost_at=(
                        now - timedelta(days=rng.randint(1, 30))
                        if status == Opportunity.Status.LOST
                        else None
                    ),
                    archived_at=(now if archived else None),
                )
            )
            if archived:
                n_opp_archived += 1
            elif status == Opportunity.Status.OPEN:
                n_open_alive += 1
                open_alive_value += estimated
            if status == Opportunity.Status.WON:
                n_won += 1
            elif status == Opportunity.Status.LOST:
                n_lost += 1
        opp_objs = Opportunity.objects.bulk_create(opportunity_rows)

        # --- таърихи deal: сохтан + ready_for_contract + won ------------------
        opp_creation = [
            OpportunityStageHistory(
                company=company,
                opportunity=opp,
                from_status="",
                to_status=Opportunity.Status.OPEN,
                from_stage=None,
                to_stage=stages[DealStage.Code.NEW],
                source=CRMHistorySource.CONVERSION,
            )
            for opp in opp_objs
        ]
        rfc_stage = stages[DealStage.Code.READY_FOR_CONTRACT]
        opp_rfc = [
            OpportunityStageHistory(
                company=company,
                opportunity=opp,
                from_status=Opportunity.Status.OPEN,
                to_status=Opportunity.Status.OPEN,
                from_stage=stages[DealStage.Code.NEGOTIATION],
                to_stage=rfc_stage,
                source=CRMHistorySource.MANUAL,
            )
            for opp in opp_objs
            if opp.status == Opportunity.Status.WON or opp.stage_id == rfc_stage.pk
        ]
        opp_won = [
            OpportunityStageHistory(
                company=company,
                opportunity=opp,
                from_status=Opportunity.Status.OPEN,
                to_status=Opportunity.Status.WON,
                from_stage=rfc_stage,
                to_stage=stages[DealStage.Code.WON],
                source=CRMHistorySource.MANUAL,
            )
            for opp in opp_objs
            if opp.status == Opportunity.Status.WON
        ]
        OpportunityStageHistory.objects.bulk_create([*opp_creation, *opp_rfc, *opp_won])

        # --- фаъолиятҳо -------------------------------------------------------
        t_act = now - timedelta(days=30)
        activity_rows: list[CRMActivity] = []
        for _index in range(activities):
            status = _pick(
                rng,
                [
                    (CRMActivity.Status.PLANNED, 0.35),
                    (CRMActivity.Status.COMPLETED, 0.40),
                    (CRMActivity.Status.IN_PROGRESS, 0.05),
                    (CRMActivity.Status.CANCELLED, 0.12),
                    (CRMActivity.Status.MISSED, 0.08),
                ],
            )
            start = now + timedelta(days=rng.randint(-15, 10), hours=rng.randint(0, 12))
            activity_rows.append(
                CRMActivity(
                    company=company,
                    activity_type=call_type,
                    lead=rng.choice(lead_objs),
                    opportunity=(
                        rng.choice(opp_objs) if opp_objs and rng.random() < 0.30 else None
                    ),
                    status=status,
                    assigned_to=(rng.choice(agents) if rng.random() < 0.90 else None),
                    scheduled_start=start,
                    scheduled_end=start + timedelta(hours=1),
                    completed_at=(
                        t_act + timedelta(hours=rng.randint(1, 240))
                        if status == CRMActivity.Status.COMPLETED
                        else None
                    ),
                )
            )
        CRMActivity.objects.bulk_create(activity_rows)

        # --- намоишҳо ---------------------------------------------------------
        n_show = max(1, leads // 4)
        showing_rows: list[PropertyShowing] = []
        for _index in range(n_show):
            status = _pick(
                rng,
                [
                    (PropertyShowing.Status.COMPLETED, 0.40),
                    (PropertyShowing.Status.SCHEDULED, 0.20),
                    (PropertyShowing.Status.CONFIRMED, 0.10),
                    (PropertyShowing.Status.RESCHEDULED, 0.05),
                    (PropertyShowing.Status.CANCELLED, 0.10),
                    (PropertyShowing.Status.NO_SHOW, 0.15),
                ],
            )
            upcoming = status in (
                PropertyShowing.Status.SCHEDULED,
                PropertyShowing.Status.CONFIRMED,
                PropertyShowing.Status.RESCHEDULED,
            )
            start = (
                now + timedelta(days=rng.randint(0, 9), hours=rng.randint(1, 12))
                if upcoming
                else now - timedelta(days=rng.randint(1, 30))
            )
            lead = rng.choice(lead_objs)
            showing_rows.append(
                PropertyShowing(
                    company=company,
                    contact=lead.contact,
                    lead=lead,
                    opportunity=(
                        rng.choice(opp_objs) if opp_objs and rng.random() < 0.50 else None
                    ),
                    unit=rng.choice(units),
                    scheduled_start=start,
                    scheduled_end=start + timedelta(hours=1),
                    status=status,
                    assigned_agent=(rng.choice(agents) if rng.random() < 0.90 else None),
                )
            )
        showing_objs = PropertyShowing.objects.bulk_create(showing_rows)

        showing_history = [
            ShowingStatusHistory(
                company=company,
                showing=showing,
                from_status="",
                to_status=PropertyShowing.Status.SCHEDULED,
                source=CRMHistorySource.SYSTEM,
            )
            for showing in showing_objs
        ]
        showing_history += [
            ShowingStatusHistory(
                company=company,
                showing=showing,
                from_status=PropertyShowing.Status.SCHEDULED,
                to_status=PropertyShowing.Status.COMPLETED,
                source=CRMHistorySource.MANUAL,
            )
            for showing in showing_objs
            if showing.status == PropertyShowing.Status.COMPLETED
        ]
        ShowingStatusHistory.objects.bulk_create(showing_history)

        # --- бандҳо (ҳар кадом дар объекти ҶУДОГОНА) --------------------------
        reservation_rows: list[Reservation] = []
        n_holding = 0
        holding_value = Decimal("0")
        for index in range(reservations):
            status = _pick(
                rng,
                [
                    (Reservation.Status.PENDING, 0.10),
                    (Reservation.Status.ACTIVE, 0.20),
                    (Reservation.Status.CONFIRMED, 0.15),
                    (Reservation.Status.EXPIRED, 0.25),
                    (Reservation.Status.CANCELLED, 0.15),
                    (Reservation.Status.RELEASED, 0.05),
                    (Reservation.Status.CONVERTED_TO_CONTRACT, 0.05),
                    (Reservation.Status.DRAFT, 0.05),
                ],
            )
            holding = status in _HOLDING_STATUSES
            lead = rng.choice(lead_objs) if rng.random() < 0.70 else None
            contact = lead.contact if lead is not None else rng.choice(contacts)
            hold_started = now - timedelta(days=rng.randint(2, 40))
            if holding:
                hold_expires = (
                    now + timedelta(hours=rng.randint(1, 20))
                    if rng.random() < 0.30
                    else now + timedelta(days=rng.randint(1, 10))
                )
            else:
                hold_expires = hold_started + timedelta(days=rng.randint(1, 5))
            price = _dec(rng, 200_000, 900_000)
            ended_at = now - timedelta(days=rng.randint(1, 25))
            reservation_rows.append(
                Reservation(
                    company=company,
                    reservation_number=f"PERF-{tag}-{index:06d}",
                    contact=contact,
                    lead=lead,
                    opportunity=(
                        rng.choice(opp_objs) if opp_objs and rng.random() < 0.50 else None
                    ),
                    unit=units[index],
                    status=status,
                    hold_started_at=hold_started,
                    hold_expires_at=hold_expires,
                    confirmed_at=(ended_at if status == Reservation.Status.CONFIRMED else None),
                    expired_at=(ended_at if status == Reservation.Status.EXPIRED else None),
                    cancelled_at=(ended_at if status == Reservation.Status.CANCELLED else None),
                    released_at=(ended_at if status == Reservation.Status.RELEASED else None),
                    currency="TJS",
                    base_price_snapshot=price,
                    final_price_snapshot=price,
                    assigned_to=(rng.choice(agents) if rng.random() < 0.90 else None),
                )
            )
            if holding:
                n_holding += 1
                holding_value += price
        reservation_objs = Reservation.objects.bulk_create(reservation_rows)

        ReservationStatusHistory.objects.bulk_create(
            ReservationStatusHistory(
                company=company,
                reservation=reservation,
                from_status=Reservation.Status.DRAFT,
                to_status=reservation.status,
                source=CRMHistorySource.SYSTEM,
            )
            for reservation in reservation_objs
            if reservation.status in _HOLDING_STATUSES
        )

        # --- «зинапояи» вақт: update-ҳои гурӯҳӣ (append-only -> queryset) -----
        # Шумораи update-ҳо СОБИТ аст ва аз ҳаҷми dataset вобаста нест.
        Lead.objects.filter(company=company).update(created_at=t0)
        CRMActivity.objects.filter(company=company).update(created_at=t_act)
        LeadStatusHistory.objects.filter(company=company, from_status="").update(created_at=t0)
        LeadStatusHistory.objects.filter(company=company, to_status=Lead.Status.CONTACTED).update(
            created_at=t0 + timedelta(days=2)
        )
        LeadStatusHistory.objects.filter(company=company, to_status=Lead.Status.QUALIFIED).update(
            created_at=t0 + timedelta(days=4)
        )
        OpportunityStageHistory.objects.filter(
            company=company, from_status="", from_stage__isnull=True
        ).update(created_at=t0 + timedelta(days=6))
        ShowingStatusHistory.objects.filter(
            company=company, to_status=PropertyShowing.Status.SCHEDULED
        ).update(created_at=t0 + timedelta(days=8))
        ShowingStatusHistory.objects.filter(
            company=company, to_status=PropertyShowing.Status.COMPLETED
        ).update(created_at=t0 + timedelta(days=9))
        ReservationStatusHistory.objects.filter(company=company).update(
            created_at=t0 + timedelta(days=10)
        )
        OpportunityStageHistory.objects.filter(company=company, to_stage=rfc_stage).update(
            created_at=t0 + timedelta(days=12)
        )
        OpportunityStageHistory.objects.filter(
            company=company, to_status=Opportunity.Status.WON
        ).update(created_at=t0 + timedelta(days=14))

    # *** ЧАРО ANALYZE ***
    # Тамоми dataset дар дохили transaction-и тест сохта мешавад ва бо rollback
    # нест мегардад — autovacuum-и PostgreSQL онро ҲЕҶ ГОҲ намебинад ва омори
    # planner дар «ҷадвали холӣ» мемонад. Пас аз чанд тести пайдарпайи ҳамин
    # модул ҷадвалҳои таърих садҳо ҳазор сатри мурда ҷамъ мекунанд, planner бо
    # омори «0 сатр» nested-loop-и фалокатбор интихоб мекунад ва тести latency
    # на сустии МАҲСУЛОТ, балки сустии ҳамин нақшаи нодурустро чен мекард
    # (funnel: 0.08s бо омори дуруст, >11s бе он). ANALYZE дар дохили
    # transaction иҷозат дорад ва оморро барои ҳамин transaction нав мекунад —
    # маҳз ҳамон шароите, ки дар production autovacuum таъмин мекунад.
    # Дар SQLite ANALYZE низ ҷоиз аст ва бе таъсир мегузарад.
    with connection.cursor() as cursor:
        cursor.execute("ANALYZE")

    return {
        "seed": seed,
        "now": now,
        "t0": t0,
        "agents": agents,
        "project": project,
        "buildings": buildings,
        "units": units,
        "sources": sources,
        "counts": {
            "leads_total": leads,
            "leads_alive": n_alive,
            "leads_archived": leads - n_alive,
            "leads_alive_assigned": n_alive_assigned,
            "funnel_contacted_alive": n_contacted_alive,
            "funnel_qualified_alive": n_qualified_alive,
            "opportunities_total": opportunities,
            "opportunities_open_alive": n_open_alive,
            "opportunities_won": n_won,
            "opportunities_lost": n_lost,
            "opportunities_archived": n_opp_archived,
            "open_alive_pipeline_value": open_alive_value,
            "activities": activities,
            "showings": n_show,
            "reservations_total": reservations,
            "reservations_holding": n_holding,
            "reserved_inventory_value": holding_value,
        },
    }
