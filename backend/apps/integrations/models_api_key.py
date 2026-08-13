"""Модели калиди API (Phase 12, §W0-A).

*** ФОРМАТИ КАЛИД ***

Калиди хом ҳамеша сохти ``bh_live_<prefix>.<secret>`` дорад (дар ``DEBUG`` —
``bh_test_``) ва аз ДУ қисми маъноӣ иборат аст:

* ``prefix`` — қисми ОШКОР. Вай дар база нигоҳ дошта мешавад, ГЛОБАЛӢ ягона
  аст ва индекс дорад. Маҳз ӯ имкон медиҳад, ки аутентификатсия бо ЯК
  ``SELECT`` иҷро шавад. Бе он сервер маҷбур мешуд ҳамаи калидҳоро хонда ба
  ҳар яке ``verify_token`` занад — яъне сарбории O(n) дар ҳар дархост.
* ``secret`` — қисми МАХФӢ. Он ҳеҷ гоҳ, дар ҳеҷ ҷо нигоҳ дошта намешавад:
  дар база танҳо ``sha256`` мемонад ва муқоиса бо ``hmac.compare_digest``
  (вақти доимӣ) меравад. Ҳамон қарордоди ``CustomerInvitation`` ва
  ``OTPChallenge`` — сирр як бор дар ҷавоби сохтан/ротатсия бармегардад ва
  дигар ҳеҷ гоҳ.

*** ЧАРО ``membership`` ҲАТМИСТ ***

Калид «корбари дуюм» намесозад. Вай ҳуқуқи узвияти СОЗАНДАРО мерос мегирад ва
аз он зиёд шуда НАМЕТАВОНАД: ``ApiKeyAuthentication`` маҳз
``key.membership.user``-ро бармегардонад ва ``resolve_request_tenant`` ҳамон
узвиятро аз нав ҳал мекунад. Аз ин бармеояд:

* узвияти боздошташуда → калид фавран кор намекунад (``membership_inactive``);
* ивази нақши корбар фавран ба калид низ таъсир мерасонад;
* ҳеҷ роҳи «калиди беэга»-и абадӣ вуҷуд надорад — маҳз ҳамон чизе, ки аудити
  дастрасӣ дар ҳар система аз ҳама душвор мешиканад.

``scopes`` бошад доираро танҳо ТАНГ мекунад, ҳеҷ гоҳ васеъ не.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.common.models import TenantOwnedModel

__all__ = ["ApiKey", "ApiKeyStatus"]


class ApiKeyStatus(models.TextChoices):
    """Се ҳолати калид — гузариш ҳамеша якҷониба аст.

    ``active → revoked`` (дастӣ ё ҳангоми ротатсия) ва ``active → expired``
    (бо вақт). Ҳеҷ гузариши баръакс вуҷуд надорад: калиди «эҳёшуда» маънои
    онро дошт, ки сирри аллакай ошкоршуда боз кор мекунад.
    """

    ACTIVE = "active", "Active"
    REVOKED = "revoked", "Revoked"
    EXPIRED = "expired", "Expired"


class ApiKey(TenantOwnedModel):
    name = models.CharField(max_length=120)

    #: Қисми ОШКОРИ калид — калиди ҷустуҷӯи ЯК-``SELECT``-а.
    #:
    #: ``unique=True`` ГЛОБАЛӢ аст (на дар доираи ширкат) ва ин қасдан аст:
    #: ҳангоми аутентификатсия ҳанӯз ҳеҷ tenant маълум НЕСТ — сарлавҳа танҳо
    #: калидро дорад. Ягонагии дар доираи ширкат маънои онро дошт, ки як
    #: префикс ба ду ширкат тааллуқ дорад ва ҷустуҷӯ номуайян мешавад.
    #: ``unique=True`` худаш индекс месозад — ``db_index`` иловагӣ такрор аст.
    prefix = models.CharField(max_length=16, unique=True)

    #: ``sha256`` -и қисми МАХФӢ (64 аломати hex). Калиди хом ҳеҷ гоҳ ин ҷо
    #: намеояд — ниг. docstring-и модул.
    secret_hash = models.CharField(max_length=64)

    #: Рӯйхати кодҳои ``apps.integrations.scope_registry.ApiScope``.
    #:
    #: JSON аст, на M2M: реестр СОБИТ дар код аст ва ҷадвали алоҳида танҳо як
    #: JOIN-и иловагӣ дар роҳи ҳар дархост медод, бе ҳеҷ фоидаи маълумотӣ.
    scopes = models.JSONField(default=list, blank=True)

    #: Узвияте, ки калид ҳуқуқи онро мерос мегирад — ниг. docstring-и модул.
    membership = models.ForeignKey(
        "memberships.Membership",
        on_delete=models.CASCADE,
        related_name="api_keys",
    )

    status = models.CharField(
        max_length=16, choices=ApiKeyStatus.choices, default=ApiKeyStatus.ACTIVE, db_index=True
    )
    expires_at = models.DateTimeField(null=True, blank=True, db_index=True)

    #: Телеметрияи истифода. Он бо як ``UPDATE``-и бе қулф ва НА дар ҳар
    #: дархост навсозӣ мешавад (ниг. ``ApiKeyAuthentication``): дар акси ҳол
    #: ҳар ``GET``-и танҳо-хониш ба як навиштани база табдил меёфт.
    last_used_at = models.DateTimeField(null=True, blank=True)
    last_used_ip = models.GenericIPAddressField(null=True, blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    revoke_reason = models.CharField(max_length=255, blank=True, default="")

    #: Калиди КӮҲНА, ки ҳамин калид ҷои онро гирифт.
    #:
    #: Занҷири ротатсия барои аудит муҳим аст: пас аз ҳодисаи бехатарӣ бояд
    #: маълум бошад, ки кадом калид ҷои кадомро гирифт ва кай.
    rotated_from = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="rotated_to",
    )

    class Meta:
        db_table = "integrations_api_key"
        ordering = ["-created_at"]
        indexes = [
            # Рӯйхати калидҳои як ширкат бо филтри ҳолат — саҳифаи «Интегратсия».
            models.Index(fields=["company", "status"], name="ix_api_key_company_status"),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.prefix})"

    @property
    def is_usable(self) -> bool:
        """Оё калид ҲОЗИР қабул мешавад.

        Мӯҳлат бо ВАҚТ санҷида мешавад, на танҳо бо ``status``: ҳеҷ задачаи
        даврӣ калидҳои мӯҳлатгузаштаро ба ``expired`` намегардонад ва набояд
        гардонад — вагарна дар байни ду иҷрои задача калиди мурда зинда
        мемонд. ``status``-и ``expired`` танҳо натиҷаи МАЪЛУМОТИИ ҳамин
        санҷиш аст (барои рӯйхат ва филтр).
        """
        if self.status != ApiKeyStatus.ACTIVE:
            return False
        return self.expires_at is None or self.expires_at > timezone.now()

    @property
    def is_expired(self) -> bool:
        return self.expires_at is not None and self.expires_at <= timezone.now()
