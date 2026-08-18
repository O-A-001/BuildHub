"""Моделҳои платформа: узвият, сессияи дастгирӣ ва таърихи боздоштан.

*** ЧАРО ҲЕҶ ЯК АЗ ОНҲО ``TenantOwnedModel`` НЕСТ ***

``TenantOwnedModel`` майдони ҳатмии ``company`` дорад ва маънои он «ин сатр
ба ҳамин ширкат тааллуқ дорад» мебошад. Узвияти платформа маҳз БАРЪАКСИ ин
аст: он аз болои ҳамаи ширкатҳо меистад. Агар ``PlatformMembership``
``company`` медошт, ду хатои ҷиддӣ ногузир мешуданд — super admin бояд дар
ҳар ширкат сатри худро медошт (яъне узвияти платформа ба узвияти оддӣ табдил
меёфт) ва ҳар ``for_company``-и фаромӯшшуда сарҳадро мекушод.

``SupportSession`` ва ``CompanySuspension`` ``company``-и ошкор доранд, вале
он ҷо ширкат ОБЪЕКТИ амал аст, на соҳиби сатр — бинобар ин ҳамон
``UUIDModel + TimeStampedModel``-и содда истифода мешавад ва ҳеҷ manager-и
tenant-ӣ ба он васл намешавад.
"""

from __future__ import annotations

from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import models
from django.utils import timezone

from apps.common.models import TimeStampedModel, UUIDModel

from .constants import PlatformRole


class PlatformMembership(UUIDModel, TimeStampedModel):
    """Ҳақи корбар дар сатҳи ПЛАТФОРМА — бе ҳеҷ иртибот бо ширкат.

    Сатр ҳеҷ гоҳ ҳазф намешавад: ``revoke()`` онро мебандад ва сабабро нигоҳ
    медорад. Таърихи «кӣ кай ҳақи super admin дошт» аз худи ҳақ камтар муҳим
    нест — ҳангоми таҳқиқи ҳодиса маҳз ҳамин занҷир хонда мешавад.
    """

    class Role(models.TextChoices):
        SUPER_ADMIN = PlatformRole.SUPER_ADMIN, "Super admin"
        SUPPORT = PlatformRole.SUPPORT, "Support"
        BILLING = PlatformRole.BILLING, "Billing"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="platform_memberships"
    )
    role = models.CharField(max_length=20, choices=Role.choices)
    is_active = models.BooleanField(default=True)
    granted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    granted_at = models.DateTimeField(default=timezone.now)
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoke_reason = models.CharField(max_length=255, blank=True, default="")
    note = models.CharField(max_length=500, blank=True, default="")

    class Meta:
        db_table = "platform_membership"
        ordering = ["-granted_at"]
        constraints = [
            # Як корбар — як узвияти ЗИНДА. Шарти қисман (partial index) маҳз
            # барои ҳамин лозим аст: сатрҳои бекоршуда бояд бимонанд, вале ду
            # нақши ҳамзамон (масалан `support` + `super_admin`) набояд имкон
            # дошта бошад — вагарна саволи «нақши ин корбар кадом аст?» ду
            # ҷавоб мегирифт ва дарвоза ҷавоби мусоидтарро мегирифт.
            models.UniqueConstraint(
                fields=["user"],
                condition=models.Q(revoked_at__isnull=True, is_active=True),
                name="uq_platform_membership_live_user",
            ),
        ]
        indexes = [models.Index(fields=["role", "is_active"], name="ix_platform_member_role")]

    def __str__(self) -> str:
        return f"{self.user_id}:{self.role}"

    @property
    def is_live(self) -> bool:
        return self.is_active and self.revoked_at is None

    def revoke(self, reason: str = "", *, save: bool = True) -> None:
        if self.revoked_at is not None:
            return
        self.revoked_at = timezone.now()
        self.is_active = False
        self.revoke_reason = reason
        if save:
            self.save(update_fields=["revoked_at", "is_active", "revoke_reason", "updated_at"])


class SupportSession(UUIDModel, TimeStampedModel):
    """Сессияи дастгирӣ (impersonation) — §19.

    ``actor`` ҳамеша super admin-и ВОҚЕӢ аст ва ``target_user`` корбарест, ки
    аз номи ӯ дархостҳо мераванд. Ин ҷудоӣ асоси тамоми модел аст: токен
    ``user_id``-и ҳадафро мебарад (то ҳар queryset-и ``request.user`` бе
    тағйир кор кунад), вале ҷавобгарӣ бо ``act_sub`` ба actor мемонад.

    ``on_delete=PROTECT`` барои ду FK-и корбар қасдан аст: агар ҳисоби super
    admin ҳазф шавад, занҷири «кӣ ба ҳисоби муштарӣ даромад» набояд хомӯшона
    гум шавад. Ҳисобҳо дар BuildHub ғайрифаъол мешаванд, на ҳазф — бинобар ин
    ин маҳдудият дар кори ҳаррӯза ҳис намешавад.
    """

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="support_sessions_started",
    )
    target_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="support_sessions_received",
    )
    company = models.ForeignKey(
        "companies.Company", on_delete=models.CASCADE, related_name="support_sessions"
    )
    #: Сабаб ҲАТМӢ — CheckConstraint дар поён онро дар қабати БАЗА мебандад.
    reason = models.CharField(max_length=500)
    #: Истиноди розигии муштарӣ (рақами тикет, ID-и мукотиба). Ихтиёрӣ, вале
    #: тавсияшаванда: он ягона далели «муштарӣ худаш хоҳиш кард» мебошад.
    consent_ref = models.CharField(max_length=255, blank=True, default="")
    #: Пешфарз ``True`` — сессияи навиштанӣ бояд ОШКОРО талаб карда шавад.
    read_only = models.BooleanField(default=True)
    user_session = models.ForeignKey(
        "authentication.UserSession",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    expires_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)
    ended_reason = models.CharField(max_length=100, blank=True, default="")

    class Meta:
        db_table = "platform_support_session"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(reason=""),
                name="ck_support_session_reason_required",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "-created_at"], name="ix_support_sess_company"),
            models.Index(fields=["actor", "-created_at"], name="ix_support_sess_actor"),
            models.Index(fields=["target_user", "revoked_at"], name="ix_support_sess_target"),
        ]

    def __str__(self) -> str:
        return f"{self.actor_id}->{self.target_user_id}@{self.company_id}"

    @property
    def is_live(self) -> bool:
        """Сессия ҲОЗИР эътибор дорад."""
        return self.revoked_at is None and self.expires_at > timezone.now()

    def end(self, reason: str = "manual", *, save: bool = True) -> None:
        """Сессияро мебандад. Такрор бехатар аст (идемпотент)."""
        if self.revoked_at is not None:
            return
        self.revoked_at = timezone.now()
        self.ended_reason = reason
        if save:
            self.save(update_fields=["revoked_at", "ended_reason", "updated_at"])


class CompanySuspension(UUIDModel, TimeStampedModel):
    """Таърихи APPEND-ONLY-и боздоштан/барқарор кардани ширкат (§18).

    *** ЧАРО ҶАДВАЛИ ТАЪРИХ, НА ЯК МАЙДОНИ ``suspended_at`` ***

    Майдон танҳо ҳолати ОХИРИНро нигоҳ медорад. Саволи воқеӣ бошад «чанд бор
    ва барои чӣ ин муштарӣ хомӯш карда шуд?» аст — ҳам барои баҳс бо муштарӣ,
    ҳам барои таҳлили churn. Сатр пас аз сохтан ҲЕҶ ГОҲ тағйир намеёбад: ниг.
    ``save()``. Ин ҳамон қарори ``SubscriptionEvent`` аст.
    """

    class Action(models.TextChoices):
        SUSPENDED = "suspended", "Suspended"
        REACTIVATED = "reactivated", "Reactivated"

    company = models.ForeignKey(
        "companies.Company", on_delete=models.CASCADE, related_name="suspension_history"
    )
    action = models.CharField(max_length=20, choices=Action.choices)
    reason = models.CharField(max_length=500)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "platform_company_suspension"
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(reason=""),
                name="ck_company_suspension_reason_required",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "-created_at"], name="ix_suspension_company_time"),
        ]

    def save(self, *args, **kwargs) -> None:
        if not self._state.adding:
            raise DjangoValidationError("Таърихи боздоштан append-only аст ва тағйир намеёбад.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):  # pragma: no cover — роҳи муҳофизатшуда
        raise DjangoValidationError("Таърихи боздоштан ҳазф намешавад.")

    def __str__(self) -> str:
        return f"{self.company_id}:{self.action}"


class TaskFailure(UUIDModel, TimeStampedModel):
    """Реестри нокомии вазифаҳои Celery — ҶАМЪбаст, на журнали хом.

    *** ЧАРО САТРИ ҶАМЪБАСТӢ, НА ЯК САТР БА ҲАР НОКОМӢ ***

    Вазифаи шикаста дар як шаб даҳҳо ҳазор бор меафтад (beat ҳар дақиқа
    +retry). Журнали хом ҷадвалро дар як ҳафта ба садҳо миллион сатр мебурд
    ва оператор дар он ҳеҷ чиз намедид: сад саҳифаи ҲАМОН хато. Аз ин рӯ
    калид ``fingerprint`` = ``task_name`` + синфи истиснo, ва такрор танҳо
    ``occurrences``/``last_seen_at``-ро мебардорад. Саволи оператор «кадом
    вазифа шикаста аст ва кай бори охир афтод?» маҳз бо ҳамин ҷавоб мегирад.

    *** ЧАРО ``args`` ВА TRACEBACK НИГОҲ ДОШТА НАМЕШАВАНД ***

    Аргументҳои вазифа маҳз он ҷоеанд, ки маълумоти муштарӣ мехобад (ID,
    почта, матни паём). Ин ҷадвал cross-tenant аст ва аз ҳар се нақши
    платформа дида мешавад — гузоштани ``args`` он ҷо мазмуни муштариро ба
    оператор мекушод. Traceback ҳамон хатарро дорад ва ҷои дурусташ логи
    сервер аст. Бинобар ин танҳо СИНФ ва матни истиснои ТОЗАКАРДАШУДА
    (``signals_celery.scrub``) нигоҳ дошта мешавад.

    Оқибати ошкор: аз ин ҷадвал вазифаро ТАКРОР ба навбат мондан МУМКИН НЕСТ
    — барои он ``args`` лозим буд. Ин қарзи қасдан қабулшуда аст.

    *** ЧАРО ``company`` НЕСТ ***

    Ҳамон сабаби боқимондаи файл: сатр ба ҳеҷ ширкат тааллуқ надорад. Вазифа
    метавонад умуман бе контексти ширкат кор кунад (нигоҳдорӣ, индекс), ва
    ``task_failure``-и Celery ҳеҷ ширкатро намедонад.
    """

    #: ``sha256(task_name + "|" + exception_class)`` — ЯГОНА калиди ҷамъбаст.
    fingerprint = models.CharField(max_length=64, unique=True)
    #: Номи пурраи вазифа, ҳамон тавре ки дар реестри worker сабт шудааст.
    task_name = models.CharField(max_length=255, db_index=True)
    #: Номи синфи истисно (``ConnectionError``, ``ValidationError`` ва ғ.).
    exception_class = models.CharField(max_length=255)
    #: Матни истиснои ОХИРИН, тозакардашуда ва бурида.
    exception_message = models.CharField(max_length=500, blank=True, default="")
    #: ``task_id``-и охирин — барои ҷустуҷӯи ҳамон иҷро дар логи сервер.
    last_task_id = models.CharField(max_length=255, blank=True, default="")
    #: Навбат, агар аз вазифа маълум шавад.
    queue = models.CharField(max_length=64, blank=True, default="")
    occurrences = models.PositiveIntegerField(default=1)
    first_seen_at = models.DateTimeField(default=timezone.now, db_index=True)
    last_seen_at = models.DateTimeField(default=timezone.now, db_index=True)
    #: «Дидам ва ҳал кардам» — сатр ҳазф намешавад, танҳо аз рӯйхати фаъол
    #: мебарояд. Такрори НАВи ҳамон хато онро дубора мекушояд
    #: (``signals_celery.record_failure``), вагарна мушкили баргашта
    #: хомӯшона гум мешуд.
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    resolve_note = models.CharField(max_length=500, blank=True, default="")

    class Meta:
        db_table = "platform_task_failure"
        ordering = ["-last_seen_at"]
        indexes = [
            models.Index(fields=["resolved_at", "-last_seen_at"], name="ix_task_failure_open"),
            models.Index(fields=["task_name", "-last_seen_at"], name="ix_task_failure_task"),
        ]

    def __str__(self) -> str:
        return f"{self.task_name}:{self.exception_class}"
