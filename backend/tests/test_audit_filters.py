"""Сарҳади журнали аудит: филтрҳо, диапазони сана ва номи иҷрокунанда.

Се кафолати ҷудо, ки ҳар яке нуқси ТАСДИҚШУДАи саҳифаи `/audit`-ро мебандад:

1. **«КӢ ин корро кард?» ҷавоб надошт.** ``AuditEventSerializer`` танҳо
   ``actor``-и UUID медод. Оператор бояд ҳар идентификаторро дастӣ мекофт, ва
   барои корбари хориҷшуда (``on_delete=SET_NULL``) ҳеҷ гоҳ намеёфт.
2. **Диапазони сана УМУМАН набуд.** Дар журнали 46 000+ сатрӣ саволи «дар рӯзи
   ҳодиса чӣ шуд?» бе давра тавассути UI ҷавоб намегирифт.
3. **README-и архиви DSAR** (``compliance/registry_export.py``) ба корбар
   ваъда медод, ки журналро «бо филтри давра» гирифтан мумкин аст — матни
   расмие, ки API онро иҷро карда наметавонист.
"""

from __future__ import annotations

import datetime as dt

import pytest
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.compliance import registry_export

pytestmark = [pytest.mark.django_db]

AUDIT = "/api/v1/audit-events/"


def event(company, *, action="unit.updated", when=None, actor=None, **extra) -> AuditEvent:
    """Сатри аудит бо ``occurred_at``-и ДАҚИҚ.

    ``AuditEvent.save`` танҳо ``adding``-ро иҷозат медиҳад, бинобар ин вақт
    ҳангоми сохтан гузошта мешавад — ислоҳи баъдӣ ``AuditImmutableError``
    медиҳад ва маҳз ҳамин дуруст аст.
    """
    return AuditEvent.objects.create(
        company=company,
        action=action,
        actor=actor,
        occurred_at=when or timezone.now(),
        **extra,
    )


# =============================================================================
# 1. Иҷрокунанда дар ҷавоб
# =============================================================================
def test_the_row_carries_a_readable_actor_name(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    owner.first_name, owner.last_name = "Карим", "Раҳимов"
    owner.save(update_fields=["first_name", "last_name"])
    event(company, actor=owner)

    rows = auth_client(owner, company).get(AUDIT).json()["results"]
    row = next(item for item in rows if item["action"] == "unit.updated")
    assert row["actor_name"] == "Карим Раҳимов"
    # UUID дар ҷавоб МЕМОНАД: он калиди филтри `?actor=` аст.
    assert row["actor"] == str(owner.pk)


def test_a_system_event_without_an_actor_gives_an_empty_name_not_an_error(
    make_company, auth_client
):
    company, owner, _ = make_company("Acme", slug="acme")
    event(company, action="retention.purged", actor=None)

    rows = auth_client(owner, company).get(AUDIT).json()["results"]
    row = next(item for item in rows if item["action"] == "retention.purged")
    assert row["actor"] is None
    assert row["actor_name"] == ""


# =============================================================================
# 2. Диапазони сана
# =============================================================================
def test_occurred_after_drops_everything_older(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    event(company, action="old.event", when=now - dt.timedelta(days=10))
    event(company, action="new.event", when=now - dt.timedelta(days=1))

    cutoff = (now - dt.timedelta(days=5)).isoformat()
    actions = {
        row["action"]
        for row in auth_client(owner, company).get(AUDIT, {"occurred_after": cutoff}).json()[
            "results"
        ]
    }
    assert "new.event" in actions
    assert "old.event" not in actions


def test_occurred_before_drops_everything_newer(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    event(company, action="old.event", when=now - dt.timedelta(days=10))
    event(company, action="new.event", when=now - dt.timedelta(days=1))

    cutoff = (now - dt.timedelta(days=5)).isoformat()
    actions = {
        row["action"]
        for row in auth_client(owner, company).get(AUDIT, {"occurred_before": cutoff}).json()[
            "results"
        ]
    }
    assert "old.event" in actions
    assert "new.event" not in actions


def test_both_bounds_together_give_exactly_the_window(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    event(company, action="before.window", when=now - dt.timedelta(days=10))
    event(company, action="inside.window", when=now - dt.timedelta(days=5))
    event(company, action="after.window", when=now - dt.timedelta(hours=1))

    response = auth_client(owner, company).get(
        AUDIT,
        {
            "occurred_after": (now - dt.timedelta(days=7)).isoformat(),
            "occurred_before": (now - dt.timedelta(days=2)).isoformat(),
        },
    )
    actions = {row["action"] for row in response.json()["results"]}
    # Худи `audit.viewed`-и ҳамин дархост «ҳозир» рух медиҳад ва бояд берун монад.
    assert actions == {"inside.window"}


def test_an_invalid_date_is_a_400_not_a_silently_ignored_filter(make_company, auth_client):
    """Филтри вайрон набояд ХОМӮШОНА ҳамаи сатрҳоро баргардонад.

    Дар журнали аудит ин фарқи ҳалкунанда дорад: «давра холӣ аст» ва «филтри
    шумо кор накард, ин ҳама чиз аст» ду ҷавоби тамоман гуногунанд.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    response = auth_client(owner, company).get(AUDIT, {"occurred_after": "нест"})
    assert response.status_code == 400


# =============================================================================
# 3. Филтрҳои мавҷуда ва бисёрфилтрӣ
# =============================================================================
def test_actor_filter_answers_who_did_this(make_company, make_user, auth_client):
    from apps.memberships.models import Membership
    from apps.permissions.services import assign_role, create_default_scope

    company, owner, _ = make_company("Acme", slug="acme")
    other = make_user("other@example.com")
    membership = Membership.objects.create(
        company=company, user=other, status=Membership.Status.ACTIVE
    )
    assign_role(membership, "employee")
    create_default_scope(membership, "company")

    event(company, action="unit.deleted", actor=other)
    event(company, action="unit.deleted", actor=owner)

    response = auth_client(owner, company).get(AUDIT, {"actor": str(other.pk)})
    rows = response.json()["results"]
    assert rows, "филтри actor набояд рӯйхати холӣ диҳад"
    assert {row["actor"] for row in rows} == {str(other.pk)}


def test_severity_and_the_date_window_compose(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    now = timezone.now()
    event(company, action="a.warn", severity="warning", when=now - dt.timedelta(days=3))
    event(company, action="b.info", severity="info", when=now - dt.timedelta(days=3))
    event(company, action="c.warn", severity="warning", when=now - dt.timedelta(days=30))

    response = auth_client(owner, company).get(
        AUDIT,
        {"severity": "warning", "occurred_after": (now - dt.timedelta(days=7)).isoformat()},
    )
    assert {row["action"] for row in response.json()["results"]} == {"a.warn"}


def test_the_view_itself_records_which_filters_were_used(make_company, auth_client):
    """«Кӣ журналро дид» бе «чиро ҷуст» ба назорати мутобиқат кам чиз мегӯяд."""
    company, owner, _ = make_company("Acme", slug="acme")
    auth_client(owner, company).get(AUDIT, {"severity": "critical"})

    viewed = AuditEvent.objects.filter(company=company, action="audit.viewed").latest("occurred_at")
    assert viewed.metadata == {"filters": {"severity": "critical"}}


# =============================================================================
# 4. Ваъдаи README-и DSAR бояд иҷрошаванда бошад
# =============================================================================
def test_the_dsar_readme_points_at_the_real_path_and_the_real_filters():
    """Матн айнан ба ``README.txt``-и архиви GDPR меравад — он бояд рост бошад."""
    note = registry_export.EXCLUDED_NOTES["audit_log"]
    assert "/api/v1/audit-events/" in note
    assert "occurred_after" in note and "occurred_before" in note
    # Роҳи набудаи `/audit/` дигар набояд ваъда дода шавад.
    assert "API-и /audit/" not in note


def test_every_filter_the_dsar_readme_names_actually_exists():
    """Ҳуҷҷат ва код набояд аз ҳам ҷудо шаванд."""
    from apps.audit.filters import AuditEventFilter

    note = registry_export.EXCLUDED_NOTES["audit_log"]
    declared = set(AuditEventFilter.get_filters())
    for name in ("occurred_after", "occurred_before"):
        assert name in note
        assert name in declared
