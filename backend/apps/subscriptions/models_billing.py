"""Биллинги ПЛАТФОРМА: BuildHub → ширкат (Phase 11.8).

*** §10: ИН ҶАДВАЛҲО БО ``apps/finance`` ВА ``apps/portal`` ҲЕҶ АЛОҚА НАДОРАНД ***

Дар система СЕ ҷараёни пули комилан ҷудо вуҷуд дорад:

1. ``apps/finance`` — пудратчӣ ↔ таъминотчӣ/фармоишгар (шартнома, смета,
   ҳисобномаи таъминотчӣ). Пули ШИРКАТИ муштарӣ.
2. ``apps/portal`` — ширкат ↔ харидори квартира (қист, расид). Боз ҳам пули
   ШИРКАТИ муштарӣ.
3. **ин модул** — BuildHub ↔ ширкат (обунаи SaaS). Пули МО.

Васваса «ҳамаашон ҳисобномаанд, як модел бас» дар як лаҳза чор чизро вайрон
мекунад: (а) ҳисобномаи мо ба tenant-и муштарӣ дохил мешуд ва дар ҳисоботи
молиявии ӯ ҳамчун хароҷот/даромади ӯ пайдо мешуд; (б) рақамгузорӣ tenant-scoped
буд, яъне ду ширкат ҳамон ``INV-2026-000001``-ро мегирифтанд ва ҳисоби МО
дуҷониба мешуд; (в) ҳар қоидаи нави муҳосибии муштарӣ (валютаи лоиҳа, андози
ҳудудӣ, тасдиқи бисёрзина) ба ҳисобномаи обунаи мо низ мерасид; (г) ҳазфи
tenant ҳуҷҷати даромади МО-ро мебурд. Аз ин рӯ ҳеҷ модели он ду апп ин ҷо
reuse НАМЕШАВАД — танҳо ``to_money`` ва пойгоҳи ``TenantOwnedModel``.

*** ЧАРО ``BillingInvoice`` ҲАМОН TENANT-OWNED АСТ, АГАР ПУЛ АЗ ОНИ МО БОШАД ***

Ҳуҷҷат ба МО тааллуқ дорад, вале хонандаи он ШИРКАТ аст: соҳиби ширкат бояд
ҳисобномаҳои ХУДРО дар мизи кории худ бинад ва ҳеҷ гоҳ ҳисобномаи ҳамсояро.
``company`` ин ҷо «соҳиби сатр» нест — «ГИРАНДАИ ҳисобнома» аст, ва маҳз он
роҳи ягонаи изолятсияи хонишро медиҳад (``for_company``). Ҳазфи воқеии tenant
дар система вуҷуд надорад (soft delete), бинобар ин ҳуҷҷат гум намешавад.

*** РАҚАМИ ҲИСОБНОМА ГЛОБАЛӢ АСТ — ҚАРОРИ ОШКОР ***

``apps/procurement/services_sequences.allocate_number`` tenant-scoped аст:
ҳисобкунаки он калиди ``(company, document_type, year)`` дорад. Барои ҳуҷҷати
ДОХИЛИИ ширкат ин дуруст аст — ҳар ширкат рақамгузории худро дорад.

Барои ҳисобномаи ПЛАТФОРМА ин ғалат мебуд: он ҳуҷҷати муҳосибии МО аст ва дар
дафтари МО бояд рақами ЯГОНА дошта бошад. Бо ҳисобкунаки tenant-scoped ду
ширкат ҳамон ``BINV-2026-000001``-ро мегирифтанд ва ҳар содирот ба муҳосибот
ду сатри ҳамномро медод. Аз ин рӯ ин ҷо ҳисобкунаки ХУДӢ (``BillingSequence``)
сохта шуд:

* он ГЛОБАЛӢ аст (``company`` надорад) ва бо ``select_for_update`` қулф мешавад;
* он дар ``apps/subscriptions`` зиндагӣ мекунад, на дар ``procurement`` —
  гузоштани сатри бе ``company`` ба ҷадвали tenant-scoped-и он апп ҳам
  constraint-и онро мешикаст, ҳам маънои «ҳуҷҷати таъминот»-ро;
* ``BillingInvoice.number`` ``unique=True``-и ГЛОБАЛӢ дорад — сатҳи база
  ҳамон кафолатро такрор мекунад, то ҳатто роҳи иловагӣ рақами такрорӣ насозад.

*** ЧАРО ``amount_due`` МАЙДОН НЕСТ ***

``total - amount_paid`` қимати ҲОСИЛАВӢ аст. Ҳамчун сутун он ҳатман рӯзе бо
``amount_paid`` носозгор мешуд (як роҳи навсозии фаромӯшшуда кофист) ва
ҳисобномаи «пардохтшуда, вале қарздор» месохт. Property ҳеҷ гоҳ ноҳамоҳанг
шуда наметавонад.

Ҳамин мантиқ ``amount_paid``-ро низ идора мекунад: он ҲЕҶ ГОҲ бо ``+=``
навишта намешавад, балки ҳамеша аз ``Sum``-и пардохтҳои ``succeeded`` аз нав
ҳисоб мешавад (ниг. ``services_billing.recalculate_invoice_paid``). ``+=``
ҳангоми retry-и webhook ду маротиба иҷро мешуд ва ҳисобномаро ба «зиёд
пардохтшуда» мебурд — ва маҳз webhook ҷои асосии такрор аст.
"""

from __future__ import annotations

from decimal import Decimal

from django.db import models

from apps.common.models import TenantOwnedModel, TimeStampedModel, UUIDModel, VersionedModel

__all__ = [
    "BillingInvoice",
    "BillingInvoiceLine",
    "BillingPayment",
    "BillingProfile",
    "BillingSequence",
    "BillingWebhookEvent",
    "InvoiceStatus",
    "PaymentStatus",
]


class InvoiceStatus(models.TextChoices):
    """Шаш ҳолати ҳисобнома.

    ``past_due`` аз ``open`` ҶУДОСТ ва ин қасдан: ҳарду «пул наомад»-ро
    мегӯянд, вале ``open`` ҳанӯз дар мӯҳлат аст ва ҳеҷ огоҳиномаи хатар
    намехоҳад. Омехтани онҳо ё ҳар ҳисобномаи навро ба «қарздор» табдил
    медод, ё ҳисоботи қарзро бемаъно мекард.

    ``void`` аз ``refunded`` ҶУДОСТ: якум маънои «ҳуҷҷат хато буд ва бекор
    шуд» (пул умуман наомада буд), дуюм «пул омад ва баргардонида шуд». Дар
    ҳисоботи даромад ин ду ҳолат тамоман дигар хонда мешаванд.
    """

    DRAFT = "draft", "Лоиҳа"
    OPEN = "open", "Кушода"
    PAID = "paid", "Пардохтшуда"
    PAST_DUE = "past_due", "Мӯҳлатгузашта"
    VOID = "void", "Бекоршуда"
    REFUNDED = "refunded", "Баргардонидашуда"


class PaymentStatus(models.TextChoices):
    PENDING = "pending", "Дар интизор"
    SUCCEEDED = "succeeded", "Муваффақ"
    FAILED = "failed", "Ноком"
    REFUNDED = "refunded", "Баргардонидашуда"


class BillingSequence(TimeStampedModel):
    """Ҳисобкунаки ГЛОБАЛИИ рақами ҳуҷҷати платформа — ниг. docstring-и модул.

    Модели хурд ва қасдан ``TenantOwnedModel`` НЕСТ: сатри он ба ҳеҷ ширкат
    тааллуқ надорад. ``prefix`` + ``year`` калиди ягона аст, то соли нав
    ҳисобкунакро аз нав сар кунад (``BINV-2027-000001``) ва рақами кӯҳна
    такрор нашавад.
    """

    #: ``BINV`` — BuildHub INVoice. Собит аст, вале майдон мемонад: рӯзе
    #: ҳуҷҷати дуюми платформа (credit note) ҳамон ҷадвалро мегирад.
    prefix = models.CharField(max_length=8, default="BINV")
    year = models.PositiveIntegerField()
    last_number = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "subscriptions_billing_sequence"
        constraints = [
            models.UniqueConstraint(fields=["prefix", "year"], name="uq_billing_sequence_year")
        ]

    def __str__(self) -> str:
        return f"{self.prefix}-{self.year}:{self.last_number}"


class BillingProfile(TenantOwnedModel, VersionedModel):
    """Реквизитҳои ҳисобу китоби ширкат — ЯК сатр ба ҳар ширкат.

    Ин маълумот ҚАСДАН аз ``Company`` ҷудост, гарчанде як қисми он (номи
    ҳуқуқӣ, ИНН) он ҷо низ ҳаст. Сабаб: ``Company.legal_name`` профили
    НАМОИШИИ ширкат аст ва корбар онро озодона тағйир медиҳад, дар ҳоле ки
    реквизити ҳисобнома ҳуҷҷати молиявист — суроғаи ҳисобнома метавонад аз
    суроғаи офис фарқ кунад, ва ширкат метавонад ҳисобномаро ба почтаи
    муҳосиб, на ба почтаи соҳиб хоҳад.

    *** ЧАРО `VersionedModel` ***

    Ин ҳуҷҷати МОЛИЯВИСТ: ҳар майдони он ба ҳар ҳисобномаи баромада дохил
    мешавад. То ин ҷо `PUT /billing/profile/` ҳеҷ дарвозаи версия надошт, дар
    ҳоле ки `change-plan` дар ҳамон модул онро дорад ва қоидаи §32 ошкоро
    мегӯяд, ки ҳуҷҷати молиявӣ бе `expected_version` навишта намешавад.

    Оқибати амалӣ: ду маъмури ширкат, ки ҳамзамон реквизитро таҳрир мекунанд,
    хомӯшона аз болои ҳам менависанд — дуюмаш кори аввалро мебарад ва ҳеҷ кас
    инро намебинад, то даме ки ҳисобномаи бо суроғаи нодуруст ба муштарӣ
    равад.
    """

    legal_name = models.CharField(max_length=255, blank=True, default="")
    billing_email = models.EmailField(blank=True, default="")
    address = models.CharField(max_length=255, blank=True, default="")
    city = models.CharField(max_length=100, blank=True, default="")
    country = models.CharField(max_length=100, blank=True, default="")
    tax_id = models.CharField(max_length=64, blank=True, default="")
    #: Валютаи ҳисобномаҳои ин ширкат. ``SUPPORTED_CURRENCIES`` дар қабати
    #: сервис санҷида мешавад — ``choices`` ин ҷо мигратсияи нолозим месохт.
    currency = models.CharField(max_length=3, default="TJS")
    notes = models.CharField(max_length=500, blank=True, default="")

    class Meta:
        db_table = "subscriptions_billing_profile"
        constraints = [
            models.UniqueConstraint(
                fields=["company"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_billing_profile_one_per_company",
            )
        ]

    def __str__(self) -> str:
        return f"billing-profile:{self.company_id}"


class BillingInvoice(TenantOwnedModel):
    """Ҳисобномаи обунаи платформа.

    ИНВАРИАНТҲО (дар ``services_billing`` иҷро мешаванд, на дар ``save()``):

    * ``Σ(lines.amount) == subtotal``;
    * ``total == subtotal - discount + tax``;
    * ``amount_paid == Σ(payments[succeeded].amount)`` — ҳамеша аз нав ҳисоб;
    * ҳисобномаи ``paid`` ТАҒЙИРНОПАЗИР аст;
    * ``void`` сабабро ТАЛАБ мекунад.

    Чаро на дар ``save()``: ҳисобнома дар чанд қадам сохта мешавад (сатр →
    сатр → ҷамъбаст), ва санҷиши сатҳи модел ҳар қадами мобайниро рад мекард.
    Ягона роҳи сохтан сервис аст ва санҷиш маҳз он ҷо як маротиба ҳаст.
    """

    #: ГЛОБАЛӢ ягона (``BINV-2026-000001``) — ниг. docstring-и модул.
    number = models.CharField(max_length=32, unique=True)
    #: ``SET_NULL``: обуна метавонад иваз шавад ё дар мигратсия гум шавад,
    #: вале ҳуҷҷати молиявӣ бояд бимонад. ``plan_code`` нусхаи МУНҶАМИД аст —
    #: ҳисобнома бояд ҳамон планеро нишон диҳад, ки дар лаҳзаи баровардан буд.
    subscription = models.ForeignKey(
        "subscriptions.Subscription",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="invoices",
    )
    plan_code = models.SlugField(max_length=50, blank=True, default="")
    period_start = models.DateTimeField()
    period_end = models.DateTimeField()

    subtotal = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    discount = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    tax = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    total = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    #: ҲЕҶ ГОҲ ``+=`` — ниг. docstring-и модул.
    amount_paid = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    currency = models.CharField(max_length=3, default="TJS")

    status = models.CharField(
        max_length=20, choices=InvoiceStatus.choices, default=InvoiceStatus.DRAFT
    )
    issued_at = models.DateTimeField(null=True, blank=True)
    due_date = models.DateField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    void_reason = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "subscriptions_billing_invoice"
        ordering = ["-issued_at", "-created_at"]
        constraints = [
            # §32: task-и даврӣ метавонад ду бор иҷро шавад (retry, ду worker,
            # beat-и дукарата). Бе ин маҳдудият ҳар иҷро ҳисобномаи НАВи ҳамон
            # давраро месохт ва муштарӣ ду бор ҳисоб мегирифт. Партсиалӣ аст,
            # то сатри soft-delete шуда сохтани ҳисобномаи дурустро набандад.
            models.UniqueConstraint(
                fields=["company", "subscription", "period_start"],
                condition=models.Q(deleted_at__isnull=True),
                name="uq_billing_invoice_period",
            )
        ]
        indexes = [
            models.Index(fields=["company", "-created_at"], name="ix_billing_invoice_scope"),
            models.Index(fields=["status", "due_date"], name="ix_billing_invoice_due"),
        ]

    @property
    def amount_due(self) -> Decimal:
        """Боқимонда — ҲАМЕША ҳисобшаванда, ҳеҷ гоҳ сутун (ниг. docstring)."""
        return (self.total or Decimal("0.00")) - (self.amount_paid or Decimal("0.00"))

    @property
    def is_paid(self) -> bool:
        return self.status == InvoiceStatus.PAID

    @property
    def is_payable(self) -> bool:
        """Оё пардохт ба ин ҳисобнома умуман маъно дорад.

        ``draft`` ҳанӯз ба муштарӣ бароварда нашудааст, ``void`` бекор шуд,
        ``refunded`` баста аст. ``paid`` ҷудо коди худро мегирад
        (``BILLING_INVOICE_ALREADY_PAID``), то UI ду ҳолатро фарқ кунад.
        """
        return self.status in (InvoiceStatus.OPEN, InvoiceStatus.PAST_DUE)

    def __str__(self) -> str:
        return f"{self.number} ({self.status})"


class BillingInvoiceLine(TenantOwnedModel):
    """Сатри ҳисобнома.

    ``company`` ин ҷо такрори ``invoice.company`` менамояд, вале ҳатмист:
    ҳамон қоидаи ``data-isolation.md`` — ҳар ҷадвали tenant-owned бояд
    мустақилона филтр шавад, вагарна ҳар пурсиши сатрҳо ба JOIN-и ҳатмӣ
    вобаста мешуд ва як фаромӯшӣ роҳи ихроҷи маълумот мекушод.
    """

    invoice = models.ForeignKey(BillingInvoice, on_delete=models.CASCADE, related_name="lines")
    description = models.CharField(max_length=255)
    quantity = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("1.00"))
    unit_price = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    amount = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "subscriptions_billing_invoice_line"
        ordering = ["sort_order", "created_at"]
        indexes = [
            models.Index(fields=["invoice", "sort_order"], name="ix_billing_line_invoice"),
        ]

    def __str__(self) -> str:
        return f"{self.invoice_id}:{self.description}"


class BillingPayment(TenantOwnedModel):
    """Пардохти ширкат ба платформа.

    ``invoice`` метавонад ``NULL`` бошад — ПЕШПАРДОХТ (муштарӣ пул фиристод,
    вале ҳисобнома ҳанӯз бароварда нашудааст). Бе ин иҷозат чунин пул ҷои
    сабт намедошт ва ё гум мешуд, ё ба ҳисобномаи бегона мечаспид.

    ``external_id`` ҳамроҳи ``provider`` ЯГОНА аст — ин ҳастаи replay
    protection аст: webhook-и такрорӣ ба ``IntegrityError`` мебарояд ва
    ``services_billing`` онро ҳамчун «аллакай коркард шуд» мехонад.
    """

    class Provider(models.TextChoices):
        #: Пардохти ДАСТӢ — оператор пули боҷи бонкиро дастӣ тасдиқ мекунад.
        MANUAL = "manual", "Дастӣ"
        #: Provider-и НАМОИШӢ барои dev/demo. Ҳеҷ гоҳ пули воқеӣ намегирад.
        DEMO = "demo", "Намоишӣ"
        #: Provider-и ВОҚЕӢ (Phase 17.1). Дар реестр танҳо бо калиди
        #: танзимшуда пайдо мешавад — ниг. ``billing_providers``.
        STRIPE = "stripe", "Stripe"

    invoice = models.ForeignKey(
        BillingInvoice,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="payments",
    )
    provider = models.CharField(max_length=20, choices=Provider.choices, default=Provider.MANUAL)
    #: Идентификатори тарафи provider. Барои пардохти дастӣ онро сервис
    #: месозад (``manual:<uuid>``), то маҳдудияти ягонагӣ ҳамеша кор кунад.
    external_id = models.CharField(max_length=128)
    amount = models.DecimalField(max_digits=16, decimal_places=2, default=Decimal("0.00"))
    currency = models.CharField(max_length=3, default="TJS")
    status = models.CharField(
        max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.PENDING
    )
    received_at = models.DateTimeField(null=True, blank=True)
    reference = models.CharField(max_length=255, blank=True, default="")
    failure_reason = models.CharField(max_length=255, blank=True, default="")

    # --- Phase 17.1: изи баргардонидани пул ----------------------------------
    #: 【ЧАРО ``amount`` ҲАНГОМИ RETURN ДАСТ НАМЕХӮРАД】``amount`` маблағи
    #: ВОҚЕАН ҳаракаткарда аст ва бо дафтари бонк муқоиса мешавад. Кам кардани
    #: он ҳангоми баргардонидан ин муқоисаро абадӣ вайрон мекард: дар дафтар ду
    #: сатр (омад ва рафт) мемонд, дар мо — як сатри тағйирёфта. Аз ин рӯ
    #: баргардонидан ``status``-ро ба ``refunded`` мебарад ва ду майдони зерин
    #: «кай ва чаро»-ро сабт мекунанд.
    refunded_at = models.DateTimeField(null=True, blank=True)
    refund_reason = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "subscriptions_billing_payment"
        ordering = ["-received_at", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["provider", "external_id"],
                name="uq_billing_payment_external",
            )
        ]
        indexes = [
            models.Index(fields=["company", "-created_at"], name="ix_billing_payment_scope"),
            models.Index(fields=["invoice", "status"], name="ix_billing_payment_invoice"),
        ]

    def __str__(self) -> str:
        return f"{self.provider}:{self.external_id}:{self.status}"


class BillingWebhookEvent(UUIDModel, TimeStampedModel):
    """Журнали webhook-и provider — replay protection дар САТҲИ БАЗА (§11).

    *** ЧАРО ИН МОДЕЛ TENANT-OWNED НЕСТ ***

    Webhook ба сарҳади ОММАВӢ мерасад (``authentication_classes = []``) ва дар
    лаҳзаи қабул ҳанӯз маълум нест, ки он ба кадом ширкат тааллуқ дорад — ин
    аз payload пас аз тасдиқи имзо ҳал мешавад. Агар модел ``company``-и
    ҳатмӣ медошт, ҳодисаи ба ҳеҷ ширкат нарасида (payload-и бегона, ҳамлаи
    replay, хатои маршрут) умуман ҷои сабт намедошт — маҳз ҳамон ҳодисаҳое,
    ки бояд сабт шаванд.

    *** ЧАРО ҲОДИСА ПЕШ АЗ КОРКАРД САБТ МЕШАВАД ***

    ``external_id`` бо ``provider`` ЯГОНА аст. Сабти сатр АВВАЛ мешавад: агар
    ``IntegrityError` барояд, ин маънои такрор аст ва ҷавоби 200-и идемпотентӣ
    бе ҳеҷ таъсири дуюм дода мешавад. Тартиби баръакс (коркард → сабт) дар
    ҳолати афтидани process байни ду қадам пардохти дукаратаро иҷозат медод.

    ``payload`` ҳамчун ҳаст нигоҳ дошта мешавад, вале ``services_billing``
    майдонҳои эҳтимолан махфиро (``signature``, ``secret``, ``token``) пеш аз
    сабт мебарорад — журнал набояд ба анбори секрет табдил ёбад.
    """

    provider = models.CharField(max_length=20)
    external_id = models.CharField(max_length=128)
    event_type = models.CharField(max_length=64, blank=True, default="")
    payload = models.JSONField(default=dict, blank=True)
    #: ``False`` низ САБТ мешавад: кӯшиши имзои нодуруст худаш сигнали амниятӣ
    #: аст ва набояд бе из бимонад.
    signature_verified = models.BooleanField(default=False)
    processed_at = models.DateTimeField(null=True, blank=True)
    result = models.CharField(max_length=64, blank=True, default="")

    class Meta:
        db_table = "subscriptions_billing_webhook_event"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["provider", "external_id"],
                name="uq_billing_webhook_external",
            )
        ]

    def __str__(self) -> str:
        return f"{self.provider}:{self.external_id}"
