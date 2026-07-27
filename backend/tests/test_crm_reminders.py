"""Phase 3 — task-ҳои даврии CRM: ёддиҳонӣ ва тамғаи «мӯҳлат гузашт».

Ҳар тест ЯК кафолатро мустаҳкам мекунад, то он бе огоҳӣ гум нашавад:

1. ёддиҳонӣ як бор меравад ва маркер мегузорад; иҷрои ДУЮМ огоҳиномаи нав
   намесозад (маҳз ин ҷо спами ёддиҳонӣ таваллуд мешавад);
2. кори анҷомёфта/бекоршуда ва кори бе масъул ёддиҳонӣ намегирад;
3. тамғаи «мӯҳлат гузашт» ҳолати фаъолиятро ТАҒЙИР НАМЕДИҲАД — ``missed``
   қарори инсон аст;
4. ҷадвали beat на танҳо дар settings навишта шудааст, балки дар худи app-и
   Celery ЗИНДА аст ва номи task-и он ВОҚЕАН сабт шудааст (камбудии пешинаи
   «ҷадвал ҳаст, вале кор намекунад» маҳз ҳамин ҷо баста мешавад);
5. изолятсияи tenant: огоҳиномаи ширкати A ба ширкати B намеравад.

Ҳисоби вақт: ҳамаи task-ҳо аргументи ``now``-и ошкоро мегиранд, бинобар ин
тестҳо ба соати воқеӣ вобаста нестанд ва «дар марзи дақиқа» намешикананд.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.db.models.signals import post_save
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.crm import tasks as crm_tasks
from apps.crm.models import ActivityType, CRMActivity, CRMContact, PropertyShowing
from apps.notifications.models import Notification
from apps.projects.models import Project
from apps.properties.models import Building, Unit

pytestmark = [pytest.mark.django_db]

#: Ҳисобкунакҳо: ``uq_crm_contact_company_phone`` ва ``uq_unit_building_number``
#: такрорро манъ мекунанд, бинобар ин ҳар объекти тест рақами худро мегирад.
_SEQ = {"phone": 0, "unit": 0}


# --- ёридиҳандаҳо -------------------------------------------------------------
def _contact(company, **extra):
    _SEQ["phone"] += 1
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Тест",
        last_name="Муштарӣ",
        display_name="Тест Муштарӣ",
        primary_phone=f"99294000{_SEQ['phone']:04d}",
        **extra,
    )


def _unit(company):
    _SEQ["unit"] += 1
    tag = f"R{_SEQ['unit']}"
    project = Project.objects.create(company=company, name=tag, code=tag)
    building = Building.objects.create(company=company, project=project, name=tag, code=tag)
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=tag,
        status=Unit.Status.AVAILABLE,
        currency="TJS",
        base_price=Decimal("100000.00"),
        discount_amount=Decimal("0.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


def _activity_type(company, code=ActivityType.Code.CALL):
    return ActivityType.objects.get_or_create(
        company=company, code=code, defaults={"name": "Занг"}
    )[0]


def _activity(
    company,
    *,
    assigned_to,
    start,
    end=None,
    status=CRMActivity.Status.PLANNED,
    contact=None,
    **extra,
):
    """Фаъолиятро мустақим тавассути ORM месозад (task-ҳо service надоранд)."""
    if end is None and start is not None:
        end = start + timedelta(minutes=30)
    return CRMActivity.objects.create(
        company=company,
        contact=contact or _contact(company),
        activity_type=_activity_type(company),
        subject="Занги назоратӣ",
        status=status,
        assigned_to=assigned_to,
        scheduled_start=start,
        scheduled_end=end,
        **extra,
    )


def _showing(company, *, agent, start, status=PropertyShowing.Status.SCHEDULED, **extra):
    return PropertyShowing.objects.create(
        company=company,
        contact=_contact(company),
        unit=_unit(company),
        scheduled_start=start,
        scheduled_end=start + timedelta(hours=1),
        assigned_agent=agent,
        status=status,
        **extra,
    )


def _notifications(*, event, recipient=None):
    queryset = Notification.objects.filter(type=event)
    if recipient is not None:
        queryset = queryset.filter(recipient=recipient)
    return queryset


@pytest.fixture
def now():
    """Лаҳзаи собити тест — ҳамаи фосилаҳо аз ҳамин ҳисоб мешаванд."""
    return timezone.now()


@pytest.fixture
def env(make_company, make_user):
    """Ширкат, соҳиб ва агенти масъул."""
    company, owner, membership = make_company("Acme", slug="acme")
    agent = make_user("agent-reminders@example.com")
    return {"company": company, "owner": owner, "membership": membership, "agent": agent}


# --- 1. Ёддиҳонии фаъолият ----------------------------------------------------
def test_activity_reminder_is_sent_and_marker_is_set(env, now):
    activity = _activity(
        env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=30)
    )

    result = crm_tasks.send_activity_reminders(now=now)
    activity.refresh_from_db()

    assert result["scanned"] == 1
    assert result["sent"] == 1
    assert result["failed"] == 0
    assert activity.reminder_sent_at == now
    assert _notifications(event="crm_activity.reminder", recipient=env["agent"]).count() == 1


def test_activity_reminder_payload_points_back_to_the_activity(env, now):
    """Огоҳинома бояд ID-и фаъолиятро дошта бошад — вагарна фронт роҳ намеёбад."""
    activity = _activity(
        env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=10)
    )

    crm_tasks.send_activity_reminders(now=now)
    notification = _notifications(event="crm_activity.reminder").get()

    assert notification.data["activity_id"] == str(activity.id)
    assert notification.data["status"] == CRMActivity.Status.PLANNED
    assert notification.company_id == env["company"].id


def test_activity_reminder_is_idempotent(env, now):
    """*** Иҷрои ДУЮМ огоҳиномаи нав намесозад. ***"""
    _activity(env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=20))

    first = crm_tasks.send_activity_reminders(now=now)
    second = crm_tasks.send_activity_reminders(now=now)

    assert first["sent"] == 1
    assert second["scanned"] == 0
    assert second["sent"] == 0
    assert _notifications(event="crm_activity.reminder").count() == 1


def test_activity_reminder_marker_is_not_rewritten(env, now):
    """Маркери аллакай гузошта аз иҷрои дуюм тағйир намеёбад."""
    activity = _activity(
        env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=20)
    )
    crm_tasks.send_activity_reminders(now=now)
    activity.refresh_from_db()
    first_marker = activity.reminder_sent_at

    crm_tasks.send_activity_reminders(now=now + timedelta(minutes=1))
    activity.refresh_from_db()

    assert activity.reminder_sent_at == first_marker


@pytest.mark.parametrize(
    "status",
    [CRMActivity.Status.COMPLETED, CRMActivity.Status.CANCELLED, CRMActivity.Status.MISSED],
)
def test_closed_activity_gets_no_reminder(env, now, status):
    """Кори анҷомёфта/бекоршуда ёддиҳонӣ намехоҳад — вагарна танҳо садо мешавад."""
    activity = _activity(
        env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=15), status=status
    )

    result = crm_tasks.send_activity_reminders(now=now)
    activity.refresh_from_db()

    assert result["sent"] == 0
    assert activity.reminder_sent_at is None
    assert _notifications(event="crm_activity.reminder").count() == 0


def test_in_progress_activity_also_gets_a_reminder(env, now):
    _activity(
        env["company"],
        assigned_to=env["agent"],
        start=now + timedelta(minutes=15),
        status=CRMActivity.Status.IN_PROGRESS,
    )
    assert crm_tasks.send_activity_reminders(now=now)["sent"] == 1


def test_activity_without_assignee_gets_no_reminder(env, now):
    """Ба «ҳеҷ кас» фиристодан мумкин нест — сатр умуман номзад намешавад."""
    activity = _activity(env["company"], assigned_to=None, start=now + timedelta(minutes=15))

    result = crm_tasks.send_activity_reminders(now=now)
    activity.refresh_from_db()

    assert result["scanned"] == 0
    assert activity.reminder_sent_at is None
    assert Notification.objects.count() == 0


def test_activity_beyond_the_window_gets_no_reminder(env, now, settings):
    """Фаъолияти дуртар аз ``CRM_REMINDER_LEAD_MINUTES`` ҳанӯз ёддиҳонӣ намегирад."""
    settings.CRM_REMINDER_LEAD_MINUTES = 60
    activity = _activity(env["company"], assigned_to=env["agent"], start=now + timedelta(hours=3))

    result = crm_tasks.send_activity_reminders(now=now)
    activity.refresh_from_db()

    assert result["scanned"] == 0
    assert activity.reminder_sent_at is None


def test_activity_in_the_past_gets_no_reminder(env, now):
    """Барои вохӯрии аллакай гузашта ёддиҳонӣ маъно надорад — он кори overdue аст."""
    _activity(env["company"], assigned_to=env["agent"], start=now - timedelta(minutes=30))
    assert crm_tasks.send_activity_reminders(now=now)["scanned"] == 0


def test_activity_without_a_schedule_gets_no_reminder(env, now):
    """Фаъолияти бе вақти нақшавӣ ҳеҷ гоҳ ба фосила намеафтад."""
    _activity(env["company"], assigned_to=env["agent"], start=None, end=None)
    assert crm_tasks.send_activity_reminders(now=now)["scanned"] == 0


def test_reminder_window_follows_the_setting(env, now, settings):
    """Фосила аз танзимот меояд, на аз константаи код."""
    settings.CRM_REMINDER_LEAD_MINUTES = 15
    _activity(env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=45))
    assert crm_tasks.send_activity_reminders(now=now)["scanned"] == 0

    settings.CRM_REMINDER_LEAD_MINUTES = 120
    assert crm_tasks.send_activity_reminders(now=now)["sent"] == 1


def test_activity_reminder_respects_the_batch_size(env, now):
    """Як иҷро танҳо ``batch_size`` сатрро мегирад; боқӣ ба иҷрои навбатӣ мемонад."""
    for index in range(4):
        _activity(
            env["company"],
            assigned_to=env["agent"],
            start=now + timedelta(minutes=5 + index),
        )

    first = crm_tasks.send_activity_reminders(now=now, batch_size=2)
    assert first["scanned"] == 2
    assert first["sent"] == 2

    second = crm_tasks.send_activity_reminders(now=now, batch_size=2)
    assert second["sent"] == 2
    assert _notifications(event="crm_activity.reminder").count() == 4


def test_default_batch_size_comes_from_settings(env, now, settings):
    settings.CRM_REMINDER_BATCH_SIZE = 1
    for index in range(3):
        _activity(
            env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=5 + index)
        )
    assert crm_tasks.send_activity_reminders(now=now)["scanned"] == 1


def test_activity_reminder_does_not_bump_row_version(env, now):
    """Кори фонӣ набояд ба корбар ``stale_version``-и бемаъно диҳад."""
    activity = _activity(
        env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=20)
    )
    before = activity.row_version

    crm_tasks.send_activity_reminders(now=now)
    activity.refresh_from_db()

    assert activity.row_version == before


def test_activity_reminder_accepts_an_iso_string_moment(env, now):
    """Даъвати дастӣ аз shell/flower ``datetime`` фиристода наметавонад."""
    _activity(env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=20))
    assert crm_tasks.send_activity_reminders(now=now.isoformat())["sent"] == 1


def test_activity_reminder_task_runs_through_celery(env, now):
    _activity(env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=20))
    result = crm_tasks.send_activity_reminders.apply(kwargs={"now": now}).get()
    assert result["sent"] == 1


# --- 2. Ёддиҳонии намоиши объект ---------------------------------------------
def test_showing_reminder_is_sent_and_marker_is_set(env, now):
    showing = _showing(env["company"], agent=env["agent"], start=now + timedelta(minutes=30))

    result = crm_tasks.send_showing_reminders(now=now)
    showing.refresh_from_db()

    assert result["sent"] == 1
    assert showing.reminder_sent_at == now
    notification = _notifications(event="crm_showing.reminder", recipient=env["agent"]).get()
    assert notification.data["showing_id"] == str(showing.id)
    assert notification.data["unit_id"] == str(showing.unit_id)


def test_showing_reminder_is_idempotent(env, now):
    _showing(env["company"], agent=env["agent"], start=now + timedelta(minutes=30))

    first = crm_tasks.send_showing_reminders(now=now)
    second = crm_tasks.send_showing_reminders(now=now)

    assert first["sent"] == 1
    assert second["sent"] == 0
    assert _notifications(event="crm_showing.reminder").count() == 1


def test_confirmed_showing_also_gets_a_reminder(env, now):
    _showing(
        env["company"],
        agent=env["agent"],
        start=now + timedelta(minutes=30),
        status=PropertyShowing.Status.CONFIRMED,
    )
    assert crm_tasks.send_showing_reminders(now=now)["sent"] == 1


@pytest.mark.parametrize(
    "status",
    [
        PropertyShowing.Status.CANCELLED,
        PropertyShowing.Status.COMPLETED,
        PropertyShowing.Status.NO_SHOW,
        PropertyShowing.Status.RESCHEDULED,
    ],
)
def test_closed_showing_gets_no_reminder(env, now, status):
    showing = _showing(
        env["company"], agent=env["agent"], start=now + timedelta(minutes=30), status=status
    )

    result = crm_tasks.send_showing_reminders(now=now)
    showing.refresh_from_db()

    assert result["sent"] == 0
    assert showing.reminder_sent_at is None


def test_showing_without_an_agent_gets_no_reminder(env, now):
    showing = _showing(env["company"], agent=None, start=now + timedelta(minutes=30))

    result = crm_tasks.send_showing_reminders(now=now)
    showing.refresh_from_db()

    assert result["scanned"] == 0
    assert showing.reminder_sent_at is None


def test_showing_beyond_the_window_gets_no_reminder(env, now, settings):
    settings.CRM_REMINDER_LEAD_MINUTES = 30
    _showing(env["company"], agent=env["agent"], start=now + timedelta(hours=5))
    assert crm_tasks.send_showing_reminders(now=now)["scanned"] == 0


def test_showing_reminder_respects_the_batch_size(env, now):
    for index in range(3):
        _showing(env["company"], agent=env["agent"], start=now + timedelta(minutes=5 + index))

    result = crm_tasks.send_showing_reminders(now=now, batch_size=1)
    assert result["scanned"] == 1
    assert result["sent"] == 1
    assert _notifications(event="crm_showing.reminder").count() == 1


def test_showing_reminders_do_not_touch_activities(env, now):
    """Ду task ду навбати номзад доранд ва ба ҳам намечаспанд."""
    activity = _activity(
        env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=20)
    )
    showing = _showing(env["company"], agent=env["agent"], start=now + timedelta(minutes=20))

    crm_tasks.send_showing_reminders(now=now)
    activity.refresh_from_db()
    showing.refresh_from_db()

    assert showing.reminder_sent_at is not None
    assert activity.reminder_sent_at is None


# --- 3. Тамғаи «мӯҳлат гузашт» ------------------------------------------------
def test_overdue_marks_without_changing_the_status(env, now):
    """*** Маркер мегузорад, вале ``status`` даст намехӯрад. ***"""
    activity = _activity(
        env["company"],
        assigned_to=env["agent"],
        start=now - timedelta(hours=2),
        end=now - timedelta(hours=1),
    )

    result = crm_tasks.mark_overdue_activities(now=now)
    activity.refresh_from_db()

    assert result["marked"] == 1
    assert result["notified"] == 1
    assert activity.overdue_marked_at == now
    # `missed` қарори корбар аст — job онро худсарона намегузорад.
    assert activity.status == CRMActivity.Status.PLANNED
    assert _notifications(event="crm_activity.overdue", recipient=env["agent"]).count() == 1


def test_overdue_is_idempotent(env, now):
    """Иҷрои такрорӣ огоҳиномаи дуюм намесозад."""
    _activity(
        env["company"],
        assigned_to=env["agent"],
        start=now - timedelta(hours=2),
        end=now - timedelta(hours=1),
    )

    first = crm_tasks.mark_overdue_activities(now=now)
    second = crm_tasks.mark_overdue_activities(now=now + timedelta(minutes=5))

    assert first["marked"] == 1
    assert second["scanned"] == 0
    assert second["marked"] == 0
    assert _notifications(event="crm_activity.overdue").count() == 1
    assert AuditEvent.objects.filter(action="crm_activity.overdue").count() == 1


def test_overdue_writes_a_system_sourced_audit_event(env, now):
    activity = _activity(
        env["company"],
        assigned_to=env["agent"],
        start=now - timedelta(hours=3),
        end=now - timedelta(hours=2),
    )

    crm_tasks.mark_overdue_activities(now=now)
    event = AuditEvent.objects.filter(action="crm_activity.overdue").get()

    assert event.source == "system"
    assert event.actor_id is None
    assert event.entity_type == "crm_activity"
    assert event.entity_id == str(activity.id)
    assert event.new_values["status"] == CRMActivity.Status.PLANNED


@pytest.mark.parametrize(
    "status",
    [CRMActivity.Status.COMPLETED, CRMActivity.Status.CANCELLED, CRMActivity.Status.MISSED],
)
def test_overdue_ignores_closed_activities(env, now, status):
    activity = _activity(
        env["company"],
        assigned_to=env["agent"],
        start=now - timedelta(hours=2),
        end=now - timedelta(hours=1),
        status=status,
    )

    result = crm_tasks.mark_overdue_activities(now=now)
    activity.refresh_from_db()

    assert result["marked"] == 0
    assert activity.overdue_marked_at is None


def test_overdue_ignores_activities_that_are_still_ahead(env, now):
    activity = _activity(env["company"], assigned_to=env["agent"], start=now + timedelta(hours=1))

    result = crm_tasks.mark_overdue_activities(now=now)
    activity.refresh_from_db()

    assert result["scanned"] == 0
    assert activity.overdue_marked_at is None


def test_overdue_without_assignee_is_marked_but_not_notified(env, now):
    """Факти гузаштани мӯҳлат сабт мешавад, вале гирандаи огоҳинома нест."""
    activity = _activity(
        env["company"],
        assigned_to=None,
        start=now - timedelta(hours=2),
        end=now - timedelta(hours=1),
    )

    result = crm_tasks.mark_overdue_activities(now=now)
    activity.refresh_from_db()

    assert result["marked"] == 1
    assert result["notified"] == 0
    assert activity.overdue_marked_at == now
    assert Notification.objects.count() == 0
    assert AuditEvent.objects.filter(action="crm_activity.overdue").count() == 1


def test_overdue_respects_the_batch_size(env, now):
    for index in range(3):
        _activity(
            env["company"],
            assigned_to=env["agent"],
            start=now - timedelta(hours=3, minutes=index),
            end=now - timedelta(hours=2, minutes=index),
        )

    result = crm_tasks.mark_overdue_activities(now=now, batch_size=2)
    assert result["scanned"] == 2
    assert result["marked"] == 2
    assert CRMActivity.objects.filter(overdue_marked_at__isnull=True).count() == 1


def test_overdue_default_batch_size_comes_from_settings(env, now, settings):
    settings.CRM_OVERDUE_BATCH_SIZE = 1
    for index in range(2):
        _activity(
            env["company"],
            assigned_to=env["agent"],
            start=now - timedelta(hours=3, minutes=index),
            end=now - timedelta(hours=2, minutes=index),
        )
    assert crm_tasks.mark_overdue_activities(now=now)["scanned"] == 1


def test_overdue_does_not_bump_row_version(env, now):
    activity = _activity(
        env["company"],
        assigned_to=env["agent"],
        start=now - timedelta(hours=2),
        end=now - timedelta(hours=1),
    )
    before = activity.row_version

    crm_tasks.mark_overdue_activities(now=now)
    activity.refresh_from_db()

    assert activity.row_version == before


def test_overdue_task_runs_through_celery(env, now):
    _activity(
        env["company"],
        assigned_to=env["agent"],
        start=now - timedelta(hours=2),
        end=now - timedelta(hours=1),
    )
    result = crm_tasks.mark_overdue_activities.apply(kwargs={"now": now}).get()
    assert result["marked"] == 1


def test_reminder_and_overdue_are_independent_markers(env, now):
    """Ду маркер ду мафҳуми гуногунанд ва ҳамдигарро хомӯш намекунанд."""
    activity = _activity(
        env["company"],
        assigned_to=env["agent"],
        start=now - timedelta(hours=2),
        end=now - timedelta(hours=1),
    )

    crm_tasks.mark_overdue_activities(now=now)
    activity.refresh_from_db()

    assert activity.overdue_marked_at is not None
    assert activity.reminder_sent_at is None


def test_overdue_marker_rolls_back_when_the_audit_write_fails(env, now, monkeypatch):
    """Бе сабти audit тамға низ намемонад — вагарна факт бе изи ҳуҷҷатӣ мешуд."""
    activity = _activity(
        env["company"],
        assigned_to=env["agent"],
        start=now - timedelta(hours=2),
        end=now - timedelta(hours=1),
    )

    from apps.audit import services as audit

    def _broken(*args, **kwargs):
        raise RuntimeError("журнали audit дастнорас аст")

    monkeypatch.setattr(audit, "record", _broken)
    result = crm_tasks.mark_overdue_activities(now=now)
    activity.refresh_from_db()

    assert result["failed"] == 1
    assert result["marked"] == 0
    assert activity.overdue_marked_at is None
    # Огоҳиномаи дохили ҳамон transaction низ баргардонида шуд.
    assert Notification.objects.count() == 0


# --- 3a. Санҷиши ТАКРОРӢ дар дохили қулф --------------------------------------
def test_reminder_skips_a_row_that_changed_between_scan_and_lock(env, now):
    """Сатре, ки дар байни сканкунӣ ва қулф тағйир ёфт, ХОМӮШОНА гузаронида мешавад.

    Сенария: task рӯйхати номзадҳоро гирифт; ҳангоми коркарди сатри аввал
    корбар фаъолияти дуюмро бекор кард. Бе санҷиши такрорӣ ба фаъолияти
    бекоршуда ёддиҳонӣ мерафт.
    """
    company, agent = env["company"], env["agent"]
    first = _activity(company, assigned_to=agent, start=now + timedelta(minutes=5))
    second = _activity(company, assigned_to=agent, start=now + timedelta(minutes=6))

    state = {"done": False}

    def _cancel_the_other(sender, instance, **kwargs):
        # Танҳо як бор — дар лаҳзаи гузоштани маркери сатри аввал.
        if state["done"] or instance.reminder_sent_at is None:
            return
        state["done"] = True
        target = second if instance.pk == first.pk else first
        CRMActivity.objects.filter(pk=target.pk).update(status=CRMActivity.Status.CANCELLED)

    post_save.connect(_cancel_the_other, sender=CRMActivity)
    try:
        result = crm_tasks.send_activity_reminders(now=now)
    finally:
        post_save.disconnect(_cancel_the_other, sender=CRMActivity)

    second.refresh_from_db()
    assert result["scanned"] == 2
    assert result["sent"] == 1
    assert result["skipped"] == 1
    assert second.reminder_sent_at is None
    assert _notifications(event="crm_activity.reminder").count() == 1


def test_overdue_skips_a_row_that_changed_between_scan_and_lock(env, now):
    """Ҳамон санҷиши такрорӣ барои тамғаи «мӯҳлат гузашт»."""
    company, agent = env["company"], env["agent"]
    first = _activity(
        company,
        assigned_to=agent,
        start=now - timedelta(hours=4),
        end=now - timedelta(hours=3),
    )
    second = _activity(
        company,
        assigned_to=agent,
        start=now - timedelta(hours=3),
        end=now - timedelta(hours=2),
    )

    state = {"done": False}

    def _complete_the_other(sender, instance, **kwargs):
        if state["done"] or instance.overdue_marked_at is None:
            return
        state["done"] = True
        target = second if instance.pk == first.pk else first
        CRMActivity.objects.filter(pk=target.pk).update(status=CRMActivity.Status.COMPLETED)

    post_save.connect(_complete_the_other, sender=CRMActivity)
    try:
        result = crm_tasks.mark_overdue_activities(now=now)
    finally:
        post_save.disconnect(_complete_the_other, sender=CRMActivity)

    second.refresh_from_db()
    assert result["scanned"] == 2
    assert result["marked"] == 1
    assert result["skipped"] == 1
    assert second.overdue_marked_at is None


def test_tasks_fall_back_to_the_current_time(env):
    """Бе аргумент task-ҳо аз соати ҳозира кор мекунанд — маҳз чунин beat онҳоро мехонад."""
    real_now = timezone.now()
    _activity(env["company"], assigned_to=env["agent"], start=real_now + timedelta(minutes=10))
    _activity(
        env["company"],
        assigned_to=env["agent"],
        start=real_now - timedelta(hours=2),
        end=real_now - timedelta(hours=1),
    )

    assert crm_tasks.send_activity_reminders()["sent"] == 1
    assert crm_tasks.send_showing_reminders()["scanned"] == 0
    assert crm_tasks.mark_overdue_activities()["marked"] == 1


# --- 4. Ҷадвали beat дар RUNTIME ---------------------------------------------
CRM_BEAT_ENTRIES = {
    "crm-activity-reminders": ("apps.crm.tasks.send_activity_reminders", "notifications", 5),
    "crm-showing-reminders": ("apps.crm.tasks.send_showing_reminders", "notifications", 5),
    "crm-activities-overdue": ("apps.crm.tasks.mark_overdue_activities", "maintenance", 15),
}


def test_beat_schedule_contains_the_three_crm_jobs():
    """Ҷадвал бояд дар худи app бошад, на танҳо дар settings.

    ``config/celery.py`` ``beat_schedule``-ро аз settings мехонад. Ин тест
    маҳз ҳамон занҷирро месанҷад — вагарна сабти нав дар settings пайдо мешуду
    beat онро ҳеҷ гоҳ намедид.
    """
    from config.celery import app

    schedule = app.conf.beat_schedule
    for name, (task_name, _queue, _minutes) in CRM_BEAT_ENTRIES.items():
        assert name in schedule, f"дар ҷадвали beat сабти {name} нест"
        assert schedule[name]["task"] == task_name


def test_beat_scheduled_crm_tasks_are_really_registered():
    """*** Номи task-и ҷадвал бояд ВОҚЕАН дар реестри Celery бошад. ***

    Камбудии қаблӣ маҳз ҳамин буд: ҷадвал ба назар танзимшуда менамуд, вале
    номи task бо ҳеҷ функсия мувофиқ намеомад ва beat ҳар дафъа
    ``NotRegistered`` мегирифт. Ин тест ҳамон холигиро мебандад.
    """
    from config.celery import app

    registered = app.tasks
    for name, (task_name, _queue, _minutes) in CRM_BEAT_ENTRIES.items():
        assert task_name in registered, f"task-и {name} ({task_name}) сабт нашудааст"


def test_beat_schedule_queues_and_intervals():
    from celery.schedules import crontab

    from config.celery import app

    schedule = app.conf.beat_schedule
    for name, (_task_name, queue, minutes) in CRM_BEAT_ENTRIES.items():
        entry = schedule[name]
        assert entry["options"]["queue"] == queue
        assert entry["schedule"] == crontab(minute=f"*/{minutes}")


def test_existing_maintenance_jobs_are_still_scheduled():
    """Иловаи task-ҳои CRM набояд ҷадвали мавҷударо пахш кунад."""
    from config.celery import app

    schedule = app.conf.beat_schedule
    assert schedule["reservations-expire-holds"]["task"] == (
        "apps.reservations.tasks.expire_reservations"
    )
    assert "cleanup-expired-otp" in schedule


def test_scheduled_task_queues_match_the_task_definitions():
    """Навбати ҷадвал ва навбати худи task бояд як хел бошанд."""
    from config.celery import app

    for name, (task_name, queue, _minutes) in CRM_BEAT_ENTRIES.items():
        task = app.tasks[task_name]
        assert task.queue == queue, f"навбати {name} бо таърифи task мувофиқ нест"


# --- 5. Изолятсияи tenant -----------------------------------------------------
def test_reminders_do_not_leak_across_companies(env, now, make_company, make_user):
    """Ширкати A ҳеҷ гоҳ огоҳиномаи ширкати B-ро намегирад."""
    other_company, _other_owner, _ = make_company("Beta", slug="beta")
    other_agent = make_user("beta-agent@example.com")

    _activity(env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=20))
    _activity(other_company, assigned_to=other_agent, start=now + timedelta(minutes=20))

    result = crm_tasks.send_activity_reminders(now=now)
    assert result["sent"] == 2

    mine = _notifications(event="crm_activity.reminder", recipient=env["agent"]).get()
    theirs = _notifications(event="crm_activity.reminder", recipient=other_agent).get()
    assert mine.company_id == env["company"].id
    assert theirs.company_id == other_company.id
    assert Notification.objects.filter(company=env["company"], recipient=other_agent).count() == 0


def test_overdue_notifications_are_scoped_to_their_company(env, now, make_company, make_user):
    other_company, _other_owner, _ = make_company("Beta", slug="beta")
    other_agent = make_user("beta-overdue@example.com")

    _activity(
        env["company"],
        assigned_to=env["agent"],
        start=now - timedelta(hours=2),
        end=now - timedelta(hours=1),
    )
    _activity(
        other_company,
        assigned_to=other_agent,
        start=now - timedelta(hours=2),
        end=now - timedelta(hours=1),
    )

    result = crm_tasks.mark_overdue_activities(now=now)
    assert result["marked"] == 2

    assert (
        AuditEvent.objects.filter(action="crm_activity.overdue", company=env["company"]).count()
        == 1
    )
    assert (
        AuditEvent.objects.filter(action="crm_activity.overdue", company=other_company).count() == 1
    )
    assert (
        _notifications(event="crm_activity.overdue", recipient=env["agent"])
        .filter(company=other_company)
        .count()
        == 0
    )


def test_showing_reminders_do_not_leak_across_companies(env, now, make_company, make_user):
    other_company, _other_owner, _ = make_company("Beta", slug="beta")
    other_agent = make_user("beta-showing@example.com")

    _showing(env["company"], agent=env["agent"], start=now + timedelta(minutes=20))
    _showing(other_company, agent=other_agent, start=now + timedelta(minutes=20))

    assert crm_tasks.send_showing_reminders(now=now)["sent"] == 2
    mine = _notifications(event="crm_showing.reminder", recipient=env["agent"]).get()
    assert mine.company_id == env["company"].id


# --- 6. Устувории батч --------------------------------------------------------
def test_one_broken_row_does_not_stop_the_batch(env, now, monkeypatch):
    """Хатои як сатр набояд ёддиҳонии сатрҳои боқимондаро нест кунад."""
    first = _activity(env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=5))
    _activity(env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=6))

    from apps.notifications import services as notifications

    original = notifications.notify

    def _flaky(*args, **kwargs):
        if kwargs.get("data", {}).get("activity_id") == str(first.id):
            raise RuntimeError("қабати огоҳинома шикаст")
        return original(*args, **kwargs)

    monkeypatch.setattr(notifications, "notify", _flaky)
    result = crm_tasks.send_activity_reminders(now=now)
    first.refresh_from_db()

    assert result["failed"] == 1
    assert result["sent"] == 1
    # Сатри шикаста маркер НАГИРИФТ — иҷрои навбатӣ онро аз нав мегирад.
    assert first.reminder_sent_at is None


def test_a_failed_row_is_retried_on_the_next_run(env, now, monkeypatch):
    activity = _activity(env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=5))

    from apps.notifications import services as notifications

    original = notifications.notify

    def _broken(*args, **kwargs):
        raise RuntimeError("қабати огоҳинома шикаст")

    monkeypatch.setattr(notifications, "notify", _broken)
    assert crm_tasks.send_activity_reminders(now=now)["failed"] == 1

    monkeypatch.setattr(notifications, "notify", original)
    assert crm_tasks.send_activity_reminders(now=now)["sent"] == 1
    activity.refresh_from_db()
    assert activity.reminder_sent_at is not None


def test_invalid_moment_string_is_rejected(env):
    """Санаи нодуруст бояд ошкоро хато диҳад, на хомӯшона «ҳозира» шавад."""
    with pytest.raises(ValueError):
        crm_tasks.send_activity_reminders(now="дирӯз")


def test_naive_moment_is_made_timezone_aware(env, now):
    """Муқоисаи naive ва aware дар Django хато мепартояд — task онро мебандад."""
    from datetime import datetime as _datetime

    naive = timezone.localtime(now).replace(tzinfo=None)
    _activity(env["company"], assigned_to=env["agent"], start=now + timedelta(minutes=20))

    assert isinstance(naive, _datetime)
    assert crm_tasks.send_activity_reminders(now=naive)["sent"] == 1
