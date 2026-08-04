"""Гейти seed демо — ҷудоии вазифаи модули сохтмон корбари ДУЮМ мехоҳад.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***

E2E ва smoke-и Phase 5 занҷири «муаллиф тасдиқ намекунад» -ро месанҷанд, ва
барои он корбари ДУЮМи фаъол бо иҷозати ``construction.approve`` дар ширкати
демо лозим аст. Агенте, ки E2E-ро месохт, ин корбарро дастӣ дар DB-и корӣ
сохт — ва тестҳо маҳаллӣ сабз буданд, вале дар CI-и ТОЗА меафтоданд, зеро
``seed_foundation --demo`` танҳо owner-ро месохт.

Ин тест маҳз ҳаминро мебандад: пас аз ``seed_foundation --demo`` дар базаи
ТОЗА, ``approver@demo.buildhub.local`` бояд узви ФАЪОЛи ширкати демо бо
иҷозати ``construction.approve`` бошад ва аз owner ФАРҚ кунад.
"""

from __future__ import annotations

from io import StringIO

import pytest
from django.core.management import call_command

pytestmark = [pytest.mark.django_db]

APPROVER_EMAIL = "approver@demo.buildhub.local"
OWNER_EMAIL = "owner@demo.buildhub.local"


def _seed() -> None:
    call_command("seed_foundation", "--demo", stdout=StringIO(), stderr=StringIO())


def test_demo_seed_creates_a_second_approver_member() -> None:
    from apps.accounts.models import User
    from apps.memberships.models import Membership

    _seed()

    approver = User.objects.filter(email=APPROVER_EMAIL).first()
    assert approver is not None, "seed_foundation --demo бояд корбари approver созад"
    assert approver.is_active

    membership = Membership.objects.filter(user=approver, status=Membership.Status.ACTIVE).first()
    assert membership is not None, "approver бояд узви ФАЪОЛи ширкати демо бошад"

    owner = User.objects.filter(email=OWNER_EMAIL).first()
    assert owner is not None
    assert approver.pk != owner.pk, "approver бояд аз owner ФАРҚ кунад (ҷудоии вазифа)"


def test_demo_approver_can_approve_construction() -> None:
    """Корбари approver бояд иҷозати ``construction.approve``-ро дошта бошад.

    Бе он ``verify defect``/``approve daily report``-и корбари дуюм 403
    мегирифт ва занҷир нопурра мемонд.
    """
    from apps.accounts.models import User
    from apps.memberships.models import Membership
    from apps.permissions.services import authz

    _seed()

    approver = User.objects.get(email=APPROVER_EMAIL)
    membership = Membership.objects.get(user=approver, status=Membership.Status.ACTIVE)
    assert authz.has_permission(membership, "construction.approve")


def test_demo_seed_is_idempotent_for_the_approver() -> None:
    """Ду бор давондани seed набояд корбари дубора ё узвияти такрорӣ созад."""
    from apps.accounts.models import User
    from apps.memberships.models import Membership

    _seed()
    _seed()

    assert User.objects.filter(email=APPROVER_EMAIL).count() == 1
    assert Membership.all_objects.filter(user__email=APPROVER_EMAIL).count() == 1
