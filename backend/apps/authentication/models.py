"""Session/token family, OTP challenges and TOTP devices."""

from __future__ import annotations

import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.common.models import TimeStampedModel, UUIDModel


class UserSession(UUIDModel, TimeStampedModel):
    """A refresh-token family. Rotation updates ``current_jti``; presenting an
    old (already-rotated) refresh token is reuse and revokes the whole family."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="sessions"
    )
    family_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    current_jti = models.CharField(max_length=64, db_index=True)
    selected_company = models.ForeignKey(
        "companies.Company", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    device_name = models.CharField(max_length=120, blank=True, default="")
    user_agent_hash = models.CharField(max_length=64, blank=True, default="")
    ip = models.GenericIPAddressField(null=True, blank=True)
    last_used_at = models.DateTimeField(default=timezone.now)
    expires_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoke_reason = models.CharField(max_length=100, blank=True, default="")
    compromised_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "auth_user_session"
        indexes = [models.Index(fields=["user", "revoked_at"])]

    @property
    def is_active(self) -> bool:
        return self.revoked_at is None and self.expires_at > timezone.now()

    def revoke(self, reason: str = "", *, compromised: bool = False) -> None:
        now = timezone.now()
        self.revoked_at = self.revoked_at or now
        self.revoke_reason = reason or self.revoke_reason
        if compromised:
            self.compromised_at = now
        self.save(update_fields=["revoked_at", "revoke_reason", "compromised_at", "updated_at"])


class OTPChallenge(UUIDModel, TimeStampedModel):
    class Purpose(models.TextChoices):
        LOGIN = "login", "Login"
        PHONE_VERIFICATION = "phone_verification", "Phone verification"
        #: Тасдиқи EMAIL пас аз бақайдгирии ширкат (Phase 11.2).
        #:
        #: 【ЧАРО ҲАМИН МОДЕЛ, НА ҶАДВАЛИ НАВ】``OTPChallenge`` аллакай ҳамаи
        #: чизи лозимро дорад: hash-и рамз (матни хом ҳеҷ гоҳ нигоҳ дошта
        #: намешавад), мӯҳлат, ҳисоби кӯшишҳо, cooldown-и такрорфиристӣ ва
        #: канали email. Ҷадвали алоҳидаи «токени тасдиқ» ҳамон мантиқро
        #: такрор мекард ва bruteforce-и он аз нав навишта мешуд.
        EMAIL_VERIFICATION = "email_verification", "Email verification"
        PASSWORD_RESET = "password_reset", "Password reset"
        INVITATION = "invitation", "Invitation"

    class Channel(models.TextChoices):
        SMS = "sms", "SMS"
        EMAIL = "email", "Email"

    purpose = models.CharField(max_length=30, choices=Purpose.choices)
    channel = models.CharField(max_length=10, choices=Channel.choices, default=Channel.SMS)
    target_normalized = models.CharField(max_length=255, db_index=True)
    code_hash = models.CharField(max_length=64)  # sha256; raw code never stored
    expires_at = models.DateTimeField()
    attempt_count = models.PositiveSmallIntegerField(default=0)
    max_attempts = models.PositiveSmallIntegerField(default=5)
    consumed_at = models.DateTimeField(null=True, blank=True)
    resend_after = models.DateTimeField(null=True, blank=True)
    ip = models.GenericIPAddressField(null=True, blank=True)

    class Meta:
        db_table = "auth_otp_challenge"
        indexes = [models.Index(fields=["target_normalized", "purpose", "created_at"])]

    @property
    def is_consumed(self) -> bool:
        return self.consumed_at is not None

    @property
    def is_expired(self) -> bool:
        return self.expires_at <= timezone.now()

    @property
    def is_blocked(self) -> bool:
        return self.attempt_count >= self.max_attempts


class TOTPDevice(UUIDModel, TimeStampedModel):
    """Дастгоҳи TOTP-и корбар — ЯК сатр барои ҳар корбар (``OneToOne``).

    *** ЧАРО ДУ МАЙДОНИ СИРР ***

    ``secret_encrypted`` сирри ФАЪОЛ аст: маҳз он ҳангоми вуруд санҷида
    мешавад. ``pending_secret_encrypted`` сирри ҲАНӮЗ ТАСДИҚНАШУДА мебошад —
    он аз ``setup`` то ``confirm`` зиндагӣ мекунад ва ба вуруд ҳеҷ таъсир
    надорад.

    Пештар як майдон буд ва ``setup_totp`` онро ҶОЙ БА ҶОЙ менавишт. Оқибат:
    як ``POST /auth/2fa/setup/`` (танҳо бо access-токен, БЕ парол) дастгоҳи
    ТАСДИҚШУДАРО ба ``confirmed=False`` бармегардонд ва рамзҳои
    барқарорсозиро нест мекард — яъне 2FA бо ЯК дархост хомӯш мешуд ва вуруди
    навбатӣ дигар ``mfa_required`` намедод. Ҳатто бе ният: корбаре, ки setup-ро
    оғоз кард ва саҳифаро баст, 2FA-и худро гум мекард.

    Бо ҷудокунӣ сатри ФАЪОЛ ҳеҷ гоҳ дар мобайни ҷараён тағйир намеёбад:
    ``confirm_totp`` танҳо пас аз санҷиши МУВАФФАҚИ рамз сирри pending-ро ба
    ҷои фаъол мегузорад. Роҳи «майдони pending» на «сатри дуюм» интихоб шуд,
    зеро ``user`` ин ҷо ``OneToOneField`` аст ва сатри дуюм тағйири навъи
    алоқа + ислоҳи ҳамаи ``user.totp_device``-ҳоро талаб мекард.
    """

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="totp_device"
    )
    secret_encrypted = models.TextField(blank=True)  # Fernet ciphertext; plaintext never stored
    #: Сирри тасдиқнашуда (Fernet). Холӣ = ҳеҷ setup-и нотамом нест.
    pending_secret_encrypted = models.TextField(blank=True, default="")
    confirmed = models.BooleanField(default=False)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    recovery_code_hashes = models.JSONField(default=list, blank=True)
    last_used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "auth_totp_device"

    @property
    def is_active(self) -> bool:
        return self.confirmed

    @property
    def has_pending_secret(self) -> bool:
        return bool(self.pending_secret_encrypted)
