"""Custom User (staff identity).

Phase 1 users are staff, identified by a unique normalized email. Phone is
optional and unique-when-present. Customer accounts (phone+OTP portal) are
Phase 2+ and intentionally not modelled here (03-domains/accounts-memberships.md).
"""

from __future__ import annotations

import uuid
from typing import ClassVar

from django.contrib.auth.models import AbstractBaseUser, PermissionsMixin
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.common.utils import normalize_email, normalize_phone


class UserManager(models.Manager["User"]):
    use_in_migrations = True

    def _create(self, email: str, password: str | None, **extra):
        if not email:
            raise ValueError("Users must have an email address.")
        email = normalize_email(email)
        user = self.model(email=email, **extra)
        user.set_password(password)
        user.full_clean(exclude=["password"], validate_unique=False)
        user.save(using=self._db)
        return user

    def create_user(self, email: str, password: str | None = None, **extra):
        extra.setdefault("is_staff", False)
        extra.setdefault("is_superuser", False)
        return self._create(email, password, **extra)

    def create_superuser(self, email: str, password: str | None = None, **extra):
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        extra.setdefault("is_active", True)
        if extra["is_staff"] is not True or extra["is_superuser"] is not True:
            raise ValueError("Superuser must have is_staff=True and is_superuser=True.")
        return self._create(email, password, **extra)

    def get_by_natural_key(self, username: str):
        return self.get(email=normalize_email(username))


class User(AbstractBaseUser, PermissionsMixin):
    class Language(models.TextChoices):
        """Забони афзалиятноки корбар — манбаи ҲАҚИҚАТи зинаи 2-и ``resolve_locale``.

        ``en`` дар ин ҷо НАБУД, ва ин камбудии воқеӣ буд, на интихоби тарҳ:
        маҳсулот се забон дорад (``apps.common.locale.LOCALES``,
        ``packages/i18n``-и frontend, ``docs/ARCHITECTURE_TJ.md``), интихобкунаки
        забони dashboard ҳар серо нишон медиҳад, вале профили корбар англисиро
        нигоҳ дошта НАМЕТАВОНИСТ. Натиҷа: корбари англисӣ ҳар бор пас аз вуруд
        ба тоҷикӣ бармегашт, зеро зинаи «забони корбар» барои ӯ ҳеҷ гоҳ ``en``
        намедод.

        Рӯйхат бо ``LOCALES`` баробар нигоҳ дошта мешавад ва тест мувофиқатро
        месанҷад — вагарна забони чорум ин ҷо хомӯшона фаромӯш мешуд.
        """

        TAJIK = "tg", "Тоҷикӣ"
        RUSSIAN = "ru", "Русский"
        ENGLISH = "en", "English"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=32, blank=True, default="")
    phone_normalized = models.CharField(max_length=32, blank=True, default="", db_index=True)
    first_name = models.CharField(max_length=150, blank=True, default="")
    last_name = models.CharField(max_length=150, blank=True, default="")
    preferred_language = models.CharField(
        max_length=2, choices=Language.choices, default=Language.TAJIK
    )
    timezone = models.CharField(max_length=64, default="Asia/Dushanbe")

    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)

    email_verified_at = models.DateTimeField(null=True, blank=True)
    phone_verified_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: ClassVar[list[str]] = []

    class Meta:
        db_table = "accounts_user"
        constraints = [
            models.UniqueConstraint(
                fields=["phone_normalized"],
                condition=~Q(phone_normalized=""),
                name="uq_user_phone_normalized",
            ),
        ]

    def save(self, *args, **kwargs) -> None:
        self.email = normalize_email(self.email)
        self.phone_normalized = normalize_phone(self.phone) if self.phone else ""
        super().save(*args, **kwargs)

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()

    def get_full_name(self) -> str:
        return self.full_name

    def get_short_name(self) -> str:
        return self.first_name or self.email

    def mark_logged_in(self) -> None:
        self.last_login = timezone.now()
        self.save(update_fields=["last_login"])

    def __str__(self) -> str:
        return self.email
