"""Membership (user↔company↔roles) and Invitation."""

from __future__ import annotations

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.common.models import TenantOwnedModel


class MemberType(models.TextChoices):
    """Навъи узвият: корманди дохилӣ ё муштарии портал (Phase 9).

    *** ЧАРО ЯК ҶАДВАЛ, НА СИСТЕМАИ ДУЮМИ AUTH ***

    Муштарӣ ҳамон ``accounts.User`` + ``Membership`` аст. Сохтани модели
    ҷудогонаи «CustomerUser» ду системаи аутентификатсия, ду ҷои қулфшавӣ ва
    ду ҷои сессия медод — ва ҳар як санҷиши амниятӣ бояд ду бор навишта
    мешуд. Ба ҷои он ЯК майдони таснифотӣ гузошта мешавад ва дарвозаи ягона
    дар ``apps/common/permissions_drf.py::HasActiveCompany`` онро месанҷад:
    узвияти ``customer`` ба endpoint-и дохилӣ РОҲ НАДОРАД, магар ин ки худи
    view ошкоро ``allow_customer_membership = True`` эълон кунад.
    """

    STAFF = "staff", "Корманд"
    CUSTOMER = "customer", "Муштарӣ"


class Membership(TenantOwnedModel):
    class Status(models.TextChoices):
        INVITED = "invited", "Invited"
        ACTIVE = "active", "Active"
        SUSPENDED = "suspended", "Suspended"
        LEFT = "left", "Left"
        REVOKED = "revoked", "Revoked"

    #: Таснифоти узвият. Сатрҳои мавҷуда ҳама ``staff`` мемонанд (default) —
    #: мигратсия ҳеҷ маънои ҷориро тағйир намедиҳад.
    MemberType = MemberType

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="memberships"
    )
    branch = models.ForeignKey(
        "companies.Branch",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="memberships",
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)
    #: ``db_index`` ҳатмист: ҳар дархости API-и дохилӣ ин майдонро мехонад
    #: (дарвозаи ``HasActiveCompany``) ва рӯйхати кормандон/муштариён ҳамеша
    #: аз рӯи он филтр мешавад.
    member_type = models.CharField(
        max_length=16, choices=MemberType.choices, default=MemberType.STAFF, db_index=True
    )
    job_title = models.CharField(max_length=150, blank=True, default="")
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    joined_at = models.DateTimeField(null=True, blank=True)
    suspended_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "memberships_membership"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["company", "user"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_membership_company_user",
            )
        ]

    @property
    def is_active(self) -> bool:
        return self.status == self.Status.ACTIVE and not self.is_deleted

    @property
    def is_customer(self) -> bool:
        """Оё ин узвият ба муштарии портал тааллуқ дорад (Phase 9)."""
        return self.member_type == MemberType.CUSTOMER

    def __str__(self) -> str:
        return f"{self.user_id}@{self.company_id}:{self.status}"


class Invitation(TenantOwnedModel):
    class Channel(models.TextChoices):
        EMAIL = "email", "Email"
        PHONE = "phone", "Phone"

    channel = models.CharField(max_length=10, choices=Channel.choices, default=Channel.EMAIL)
    email = models.EmailField(blank=True, default="")
    phone = models.CharField(max_length=32, blank=True, default="")
    target_normalized = models.CharField(max_length=255, db_index=True)
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    token_hash = models.CharField(max_length=64, db_index=True)  # sha256 hex; raw never stored
    intended_roles = models.JSONField(default=list, blank=True)  # ["sales_manager"]
    intended_scopes = models.JSONField(default=list, blank=True)
    attempt_count = models.PositiveSmallIntegerField(default=0)
    max_attempts = models.PositiveSmallIntegerField(default=5)
    expires_at = models.DateTimeField()
    accepted_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "memberships_invitation"
        constraints = [
            models.UniqueConstraint(
                fields=["company", "target_normalized"],
                condition=models.Q(
                    accepted_at__isnull=True, revoked_at__isnull=True, deleted_at__isnull=True
                ),
                name="uq_active_invitation_company_target",
            )
        ]

    @property
    def is_pending(self) -> bool:
        return (
            self.accepted_at is None
            and self.revoked_at is None
            and self.expires_at > timezone.now()
        )

    @property
    def status(self) -> str:
        if self.accepted_at is not None:
            return "accepted"
        if self.revoked_at is not None:
            return "revoked"
        if self.expires_at <= timezone.now():
            return "expired"
        return "pending"

    def __str__(self) -> str:
        return f"invite:{self.target_normalized}@{self.company_id}:{self.status}"
