"""Плану обуна — пойдевори платформаи SaaS (Phase 11 W0).

*** ЧАРО ``Plan`` ГЛОБАЛӢ АСТ, НА TENANT-OWNED ***

План маҳсули ХУДИ платформа аст, на маълумоти ширкат. Агар он
``TenantOwnedModel`` мебуд, ҳар tenant нусхаи худро мегирифт ва саволи
«кадом нархнома дуруст аст?» ҳеҷ ҷавоби ягона намедошт. Он чи ба tenant
тааллуқ дорад — ОБУНА (``Subscription``) ва override-ҳои он.

*** ЧАРО HARD DELETE МАНЪ АСТ ***

``Plan.archived_at`` ҳаст ва ``Plan`` худ ``SoftDeleteModel`` НЕСТ (он
глобалист ва ``company`` надорад). Плани истифодашаванда ҳеҷ гоҳ физикӣ
нест карда намешавад: ``Subscription.plan`` ``SET_NULL`` аст, яъне ҳазфи
физикӣ обунаи ҷориро ба «бе план» табдил медод ва ҳамаи entitlement-ҳои он
хомӯшона гум мешуданд. Ба ҷои он план АРХИВ мешавад: аз каталог мебарояд,
вале обунаҳои мавҷуда бетағйир кор мекунанд.

*** МАНБАИ ҲАҚИҚАТИ ENTITLEMENT ***

Ин модул танҳо маълумотро НИГОҲ МЕДОРАД. Ҳар савол дар бораи «оё ин ширкат
ин имкониятро дорад?» аз ``services_entitlements`` мегузарад — ниг. §7
(«ҳеҷ ҷо ``if plan_code == 'professional'``»). Методҳои ``has_feature`` ва
``limit_for``-и ин ҷо примитиви merge-и (план + override) ҳастанд ва аз худи
он сервис даъват мешаванд.
"""

from __future__ import annotations

from django.db import models
from django.utils import timezone

from apps.common.models import (
    TenantOwnedModel,
    TimeStampedModel,
    UUIDModel,
    VersionedModel,
)


class BillingPeriod(models.TextChoices):
    """Давраи ҳисоб — ҳамон ду вариант, ки нархномаи маҳсулот дорад."""

    MONTHLY = "monthly", "Моҳона"
    ANNUAL = "annual", "Солона"


class Plan(UUIDModel, TimeStampedModel):
    """Шаблони номдори план. Entitlement/limit ҳоло ҳам JSON-и оддианд.

    ``entitlements``/``limits`` қасдан JSON мемонанд, вале КАЛИДҲОИ онҳо аз
    реестри КОД меоянд (``feature_registry``/``limit_registry``) — ``seed_plans``
    ва тестҳо ҳамин мувофиқатро талаб мекунанд. Ҷадвали алоҳидаи
    ``PlanFeature`` сохта НАШУД: он ҳар хондани entitlement-ро ба JOIN табдил
    медод, дар ҳоле ки ин маълумот дар як дархост даҳҳо бор хонда мешавад.
    """

    code = models.SlugField(max_length=50, unique=True)
    name = models.CharField(max_length=100)
    description = models.CharField(max_length=255, blank=True, default="")
    entitlements = models.JSONField(default=dict, blank=True)  # {"feature": true}
    limits = models.JSONField(default=dict, blank=True)  # {"users": 50, "projects": 10}
    is_active = models.BooleanField(default=True)

    # --- Phase 11: нарх, давра ва ҷойгиршавӣ дар каталог ---------------------
    billing_period = models.CharField(
        max_length=10, choices=BillingPeriod.choices, default=BillingPeriod.MONTHLY
    )
    #: Пул ҲАМЕША ``Decimal(16, 2)`` аст — ҳеҷ ҷо float
    #: (``apps/common/utils/money.py``). Ҳарду нарх нигоҳ дошта мешаванд, то
    #: клиент тахфифи солонаро БЕ дархости дуюм ҳисоб кунад.
    monthly_price = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    annual_price = models.DecimalField(max_digits=16, decimal_places=2, default=0)
    currency = models.CharField(max_length=3, default="TJS")
    trial_days = models.PositiveIntegerField(default=14)
    #: Оё план дар каталоги ОММАВӢ (`GET /plans/`) дида мешавад. Плани
    #: `enterprise`-и шартномавӣ ё плани мероси кӯҳна `False` мегирад.
    is_public = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)
    #: Архив ба ҷои ҳазф — ниг. docstring-и модул.
    archived_at = models.DateTimeField(null=True, blank=True, db_index=True)

    # --- Phase 17.1: нархи ҳамин план дар provider-и ВОҚЕИИ пардохт ----------
    #: ``{"stripe": "price_1AbC…"}`` — коди provider → идентификатори нархи ӯ.
    #:
    #: 【ЧАРО ЛУҒАТ, НА ЯК САТР】Ду provider метавонанд ҳамзамон фаъол бошанд
    #: (гузариши тадриҷӣ аз эквайринги маҳаллӣ ба ҷаҳонӣ) ва ҳар яке нархи
    #: ХУДРО дорад. Як сатри `provider_price_id` гузаришро ба «ҳама якбора»
    #: табдил медод.
    #:
    #: 【ЧАРО ИН ҶО, НА ДАР ТАНЗИМОТ】Нарх маълумоти МАҲСУЛОТ аст ва бо
    #: каталоги план якҷо тағйир меёбад. Дар `settings` он аз плане, ки тавсиф
    #: мекунад, ҷудо меафтод ва плани нав ҳатман бе нарх ба production мерафт —
    #: камбудие, ки танҳо ҳангоми аввалин ивази план ошкор мешавад.
    #:
    #: ``seed_plans`` ин майдонро ДАСТ НАМЕРАСОНАД (он дар ``defaults`` нест),
    #: то нархи дар prod дастӣ гузошташуда бо ҳар seed нест нашавад.
    provider_price_ids = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "subscriptions_plan"
        ordering = ["sort_order", "code"]

    def __str__(self) -> str:
        return f"{self.name} ({self.code})"

    @property
    def is_archived(self) -> bool:
        return self.archived_at is not None

    def archive(self, *, save: bool = True) -> None:
        """Планро аз каталог мебарорад — обунаҳои мавҷуда бетағйир мемонанд."""
        if self.archived_at is not None:
            return
        self.archived_at = timezone.now()
        self.is_active = False
        if save:
            self.save(update_fields=["archived_at", "is_active", "updated_at"])

    def delete(self, *args, **kwargs):  # pragma: no cover — роҳи муҳофизатшуда
        """Ҳазфи физикӣ МАНЪ — ниг. docstring-и модул."""
        from django.core.exceptions import ValidationError as DjangoValidationError

        raise DjangoValidationError("План ҳазф намешавад — ба ҷои он `archive()` истифода баред.")


class Subscription(TenantOwnedModel, VersionedModel):
    """Обунаи ЯГОНАИ фаъоли ширкат.

    ``entitlements``/``limits`` ин ҷо override-и сатҳи ШИРКАТанд: онҳо ба
    болои қиматҳои план мераванд (``{**plan, **override}``). Ин роҳи ягонаи
    «ба ин муштарӣ як имконияти иловагӣ бидиҳем» бе сохтани плани нусхавӣ аст.

    *** ЧАРО ``VersionedModel`` ДАР МАВҶИ 11.7–11.10 ИЛОВА ШУД ***

    То ин мавҷ обуна танҳо ХОНДА мешуд ва қулфи оптимистӣ маъно надошт. Акнун
    ``change_plan`` mutation-и молиявист: ду дархости ҳамзамон (дукарата
    зеркунии тугма, retry-и мизоҷ) метавонистанд ҳарду гузаранд ва ду сатри
    ``SubscriptionEvent``-и «план иваз шуд» созанд, дар ҳоле ки план як бор
    иваз шуда буд. Коди ``saas_stale_version`` аз W0 маҳз барои ҳамин ҷо
    эълон шуда буд ва то ҳол истифодабаранда надошт.
    """

    class Status(models.TextChoices):
        TRIAL = "trial", "Trial"
        ACTIVE = "active", "Active"
        PAST_DUE = "past_due", "Past due"
        # 【ЧАРО ДУ ҲОЛАТИ НАВ】`past_due` танҳо мегӯяд «пул наомад». Байни он ва
        # `suspended` як зинаи МУҲИМ лозим аст: `grace_period` — дастрасӣ ҳанӯз
        # кор мекунад, вале мӯҳлат (``grace_until``) шумурда мешавад. Бе он
        # ягона роҳ фавран хомӯш кардани ширкат буд. `expired` бошад аз
        # `cancelled` фарқ мекунад: `cancelled` қарори КОРБАР аст, `expired`
        # натиҷаи гузаштани вақт — ҳисоботи churn ҳарду-ро ҷудо мехонад.
        GRACE_PERIOD = "grace_period", "Grace period"
        SUSPENDED = "suspended", "Suspended"
        CANCELLED = "cancelled", "Cancelled"
        EXPIRED = "expired", "Expired"

    #: Ҳолатҳое, ки дастрасии кориро нигоҳ медоранд.
    LIVE_STATUSES = (Status.TRIAL, Status.ACTIVE, Status.GRACE_PERIOD)

    plan = models.ForeignKey(
        Plan, null=True, blank=True, on_delete=models.SET_NULL, related_name="subscriptions"
    )
    plan_code = models.SlugField(max_length=50, default="trial")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.TRIAL)
    starts_at = models.DateTimeField(default=timezone.now)
    ends_at = models.DateTimeField(null=True, blank=True)
    trial_ends_at = models.DateTimeField(null=True, blank=True)
    entitlements = models.JSONField(default=dict, blank=True)
    limits = models.JSONField(default=dict, blank=True)

    # --- Phase 11: давраи ҳисоб, бекоркунӣ ва таърихи план -------------------
    #: Давраи ҶОРИИ ҳисоб. Аз ``starts_at``/``ends_at`` ҶУДОСТ: онҳо тамоми
    #: умри обунаро нишон медиҳанд, ин ҷуфт — танҳо давраи пардохти ҷориро.
    current_period_start = models.DateTimeField(null=True, blank=True)
    current_period_end = models.DateTimeField(null=True, blank=True)
    #: «Дар охири давра бекор кун» — обуна ҳоло КОР МЕКУНАД. Ин майдон ва
    #: ``status=cancelled`` ду чизи гуногунанд ва набояд омехта шаванд.
    cancel_at_period_end = models.BooleanField(default=False)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    #: То кай `grace_period` давом мекунад. ``NULL`` = давраи имтиёзӣ нест.
    grace_until = models.DateTimeField(null=True, blank=True)
    #: Плани ПЕШИНА — барои rollback ва ҳисоботи upgrade/downgrade.
    previous_plan_code = models.SlugField(max_length=50, blank=True, default="")
    changed_at = models.DateTimeField(null=True, blank=True)

    # --- Phase 11.10: пасткунии МАҶБУРӢ (``?force=true``) --------------------
    #: 【ЧАРО ИН ДУ МАЙДОН ЛОЗИМАНД ВА ЧАРО ОНҲО ЧИЗЕРО МАНЪ НАМЕКУНАНД】
    #: Пасткунии бо ``force`` ҳолати «истифода аз ҳадди план зиёд аст»-ро
    #: месозад. Маълумот ҲЕҶ ГОҶ нест намешавад (§12) — ҳамаи лоиҳа, объект ва
    #: корбари мавҷуда мемонанд. Худи манъи сохтани объекти НАВ ҳеҷ коди нав
    #: намехоҳад: ``services_entitlements.require_capacity``/``consume_slot``
    #: аллакай ``current + 1 > limit``-ро мебинанд ва 409 медиҳанд. Ин ду
    #: майдон танҳо ҲОЛАТРО сабт мекунанд, то UI баннери «шумо аз ҳад
    #: болотаред» нишон диҳад ва ҳисоботи платформа чунин ширкатҳоро ёбад.
    #: Гузоштани мантиқи манъ ба ин ҷо ду ҳақиқати рақиб месохт.
    over_limit_since = models.DateTimeField(null=True, blank=True, db_index=True)
    over_limit_resources = models.JSONField(default=list, blank=True)

    # --- Phase 17.1: кадом provider роҳи ПУЛИ ин обунаро идора мекунад -------
    #: 【ЧАРО PROVIDER ДАР САТРИ ОБУНА, НА ДАР ТАНЗИМОТИ ГЛОБАЛӢ】
    #: Танзимоти глобалӣ («ҳозир provider-и мо Stripe аст») дар лаҳзаи гузоштани
    #: калид ҲАМАИ обунаҳои мавҷударо якбора ба provider-и нав мебурд — аз ҷумла
    #: онҳоеро, ки бо боҷи дастӣ пардохт мешаванд ва дар Stripe УМУМАН вуҷуд
    #: надоранд. Аввалин бекоркунӣ ба «обуна ёфт нашуд»-и provider меафтод ва
    #: муштарӣ бекор карда наметавонист. Provider хосияти ҲАМИН обуна аст ва
    #: танҳо ҳангоми гузариши ошкори он иваз мешавад.
    provider = models.CharField(max_length=20, default="manual")
    #: Идентификатори обуна дар тарафи provider (``sub_…``). Холӣ = дар он ҷо
    #: ҳеҷ обуна вуҷуд надорад ва ҳар даъвати lifecycle ``no-op`` мешавад.
    provider_subscription_id = models.CharField(max_length=128, blank=True, default="")

    class Meta:
        db_table = "subscriptions_subscription"
        constraints = [
            models.UniqueConstraint(
                fields=["company"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_subscription_one_per_company",
            )
        ]

    @property
    def is_active(self) -> bool:
        """Оё обуна ҲОЗИР дастрасии кориро медиҳад.

        ``grace_period`` қасдан ``True`` медиҳад: маънои ҳамин ҳолат маҳз он
        аст, ки корбар ҳанӯз кор мекунад. Хотимаи он бо ``grace_until``
        санҷида мешавад.
        """
        if self.status not in self.LIVE_STATUSES:
            return False
        now = timezone.now()
        if self.status == self.Status.GRACE_PERIOD and self.grace_until and self.grace_until < now:
            return False
        if self.ends_at and self.ends_at < now:
            return False
        return True

    @property
    def is_trial(self) -> bool:
        return self.status == self.Status.TRIAL

    @property
    def trial_days_left(self) -> int | None:
        """Шумораи рӯзҳои боқимондаи trial (``None`` — trial нест)."""
        if self.status != self.Status.TRIAL or self.trial_ends_at is None:
            return None
        delta = self.trial_ends_at - timezone.now()
        return max(0, delta.days)

    def merged_entitlements(self) -> dict:
        """Entitlement-ҳои план + override-и обуна (override ғолиб аст)."""
        return {**(self.plan.entitlements if self.plan else {}), **(self.entitlements or {})}

    def merged_limits(self) -> dict:
        """Ҳудудҳои план + override-и обуна (override ғолиб аст)."""
        return {**(self.plan.limits if self.plan else {}), **(self.limits or {})}

    def has_feature(self, code: str) -> bool:
        return bool(self.merged_entitlements().get(code, False))

    def limit_for(self, key: str, default=None):
        return self.merged_limits().get(key, default)

    def __str__(self) -> str:
        return f"{self.company_id}:{self.plan_code}:{self.status}"


class SubscriptionEvent(TenantOwnedModel):
    """Журнали APPEND-ONLY-и давраи ҳаёти обуна.

    *** ЧАРО ҶАДВАЛИ ҶУДОГОНА, НА ``audit`` ***

    Журнали аудит амали КОРБАРро сабт мекунад ва бо сиёсати нигоҳдорӣ пок
    мешавад (``audit_retention``). Ҳодисаи обуна бошад қисми ҳисоби МОЛИЯВӢ
    аст: «кай trial сар шуд», «кай ба `past_due` афтод», «кай план иваз шуд»
    — ин занҷир бояд то охири умри ширкат боқӣ монад ва аз рӯи он ҳисоботи
    MRR/churn сохта шавад. Илова бар ин қисми ҳодисаҳоро ОДАМ намесозад
    (задачаи фонӣ), яъне онҳо `actor` надоранд ва ба модели аудит рост
    намеоянд.

    Сатр пас аз сохтан ҲЕҶ ГОҲ тағйир намеёбад — ниг. ``save()``.
    """

    class EventType(models.TextChoices):
        CREATED = "created", "Created"
        TRIAL_STARTED = "trial_started", "Trial started"
        TRIAL_ENDED = "trial_ended", "Trial ended"
        ACTIVATED = "activated", "Activated"
        PLAN_CHANGED = "plan_changed", "Plan changed"
        PAST_DUE = "past_due", "Past due"
        GRACE_STARTED = "grace_started", "Grace started"
        SUSPENDED = "suspended", "Suspended"
        REACTIVATED = "reactivated", "Reactivated"
        CANCELLED = "cancelled", "Cancelled"
        EXPIRED = "expired", "Expired"

    subscription = models.ForeignKey(Subscription, on_delete=models.CASCADE, related_name="events")
    event_type = models.CharField(max_length=20, choices=EventType.choices)
    from_status = models.CharField(max_length=20, blank=True, default="")
    to_status = models.CharField(max_length=20, blank=True, default="")
    from_plan_code = models.SlugField(max_length=50, blank=True, default="")
    to_plan_code = models.SlugField(max_length=50, blank=True, default="")
    reason = models.CharField(max_length=255, blank=True, default="")
    actor = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "subscriptions_subscription_event"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "-created_at"], name="ix_sub_event_company_time"),
            models.Index(fields=["subscription", "event_type"], name="ix_sub_event_type"),
        ]

    def save(self, *args, **kwargs) -> None:
        if not self._state.adding:
            from django.core.exceptions import ValidationError as DjangoValidationError

            raise DjangoValidationError("Ҳодисаи обуна append-only аст ва тағйир намеёбад.")
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.subscription_id}:{self.event_type}"
