"""In-app notifications, per-user preferences and delivery attempts."""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.common.models import TenantOwnedModel, TimeStampedModel, UUIDModel


class Notification(TenantOwnedModel):
    class Status(models.TextChoices):
        UNREAD = "unread", "Unread"
        READ = "read", "Read"

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications"
    )
    type = models.CharField(max_length=80, db_index=True)  # event type, e.g. "membership.invited"
    title = models.CharField(max_length=255)
    body = models.TextField(blank=True, default="")
    data = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.UNREAD)
    read_at = models.DateTimeField(null=True, blank=True)
    #: Сатр вуҷуд дорад, вале дар рӯйхати in-app НИШОН ДОДА НАМЕШАВАД.
    #:
    #: 【МАСЪАЛАЕ, КИ ИН МАЙДОН ҲАЛ МЕКУНАД — Phase 16】
    #: ``DeliveryAttempt`` ба ``Notification`` ``ForeignKey`` дорад, яъне ягона
    #: лангари ҳар таҳвили берунӣ (почта, SMS) маҳз сатри огоҳинома аст. Вале
    #: ҳамон сатр дар айни замон бандаки рӯйхати in-app-и портал буд
    #: (``PortalNotificationViewSet`` рост аз он мехонад). Аз ин ду вазифаи ба
    #: як сутун баста як натиҷаи ғалат мебаромад: муштарие, ки in-app-ро хомӯш
    #: ва почтаро фаъол мегузошт, ҲЕҶ ЧИЗ намегирифт — ``notify_customer`` пеш
    #: аз сохтани сатр бармегашт ва мактуб низ ҳамроҳи он мемурд. Чекбокси
    #: «ба почтаи электронӣ» ваъдаи иҷронашуда буд.
    #:
    #: 【ЧАРО МАЙДОН, НА ҶАДВАЛИ НАВ】Варианти «``DeliveryAttempt`` бе
    #: ``Notification``» ҳамаи пурсишҳои мавҷудаи таҳвилро (``notification__company``,
    #: ``ix_delivery_notif_channel``, ``flush_deferred_deliveries``) мешикаст ва
    #: сарҳади tenant-и ҷадвали фарзандро — ки ошкоро ба ``Notification`` вогузор
    #: шудааст, ниг. эзоҳи поёни ин файл — бе ҷавоб мемонд. Як булии
    #: ``default=False`` ҳамон ду вазифаро аз ҳам ҷудо мекунад ва ҳеҷ сатри
    #: мавҷударо тағйир намедиҳад: сатри кӯҳна ``False`` мегирад, яъне НАМОЁН
    #: мемонад — маҳз ҳамон рафтори имрӯза.
    hidden_in_app = models.BooleanField(default=False)

    class Meta:
        db_table = "notifications_notification"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "recipient", "status"]),
            # 【ЧАРО ИНДЕКСИ ДУЮМ — Phase 14 §W0-B】
            # ``apps/construction/tasks_maintenance.py::_notified_since`` маҳз
            # бо ҳамин се майдон филтр мекунад
            # (``company_id`` + ``type`` + ``created_at__gte``) ва он ҳастаи
            # МУШТАРАКИ дедупликатсияи ҳамаи вазифаҳои даврии шаш апп аст.
            # Индекси мавҷуда бо ``recipient`` дар ҷои дуюм ба ин пурсиш рост
            # намеояд ва PostgreSQL тамоми ҷадвалро скан мекард — ҷадвале, ки
            # аз ҳама зудтар мерӯяд.
            models.Index(
                fields=["company", "type", "created_at"], name="ix_notif_company_type_created"
            ),
        ]

    @property
    def is_read(self) -> bool:
        return self.status == self.Status.READ


class NotificationPreference(UUIDModel, TimeStampedModel):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notification_preferences"
    )
    company = models.ForeignKey("companies.Company", on_delete=models.CASCADE, related_name="+")
    event_type = models.CharField(max_length=80)
    in_app_enabled = models.BooleanField(default=True)
    email_enabled = models.BooleanField(default=True)
    sms_enabled = models.BooleanField(default=False)  # future (Q-003)
    quiet_hours_start = models.TimeField(null=True, blank=True)  # future-safe
    quiet_hours_end = models.TimeField(null=True, blank=True)

    class Meta:
        db_table = "notifications_preference"
        constraints = [
            models.UniqueConstraint(
                fields=["user", "company", "event_type"], name="uq_notification_pref"
            )
        ]


class MarketingOptOut(UUIDModel, TimeStampedModel):
    """Бекоркунии обунаи маркетингӣ — аз рӯи НУҚТАИ ТАМОС, на аз рӯи контакт.

    *** ЧАРО МОДЕЛИ ҶУДОГОНА, НА МАЙДОН ДАР ``CRMContact`` ***

    Варианти «майдони ``unsubscribed_at`` дар ``CRMContact``» осонтар менамуд ва
    ҚАСДАН рад карда шуд. Чор сабаби ҷудогона:

    1. **Як e-mail = чанд сатри контакт.** ``CRMContact`` ягонагии ``email``-ро
       танҳо дар байни сатрҳои ЗИНДА кафолат медиҳад
       (``uq_crm_contact_company_email`` бо ``deleted_at__isnull=True``). Сатри
       нарм-нестшуда, сатри бо email-и ХОЛӢ, ки баъдтар пур мешавад, ва сатри
       нави аз форма омада — ҳамааш метавонад ҳамон одамро дар бар гирад.
       Бекоркунӣ дар ЯК сатр ба одам мегуфт «шумо обуна бекор шуд», вале
       фиристодани навбатӣ аз сатри ДИГАР мерафт. Ин на камбудии UX, балки
       вайронкунии қонун аст.
    2. **Бекоркунӣ бояд аз худи контакт ДАРОЗТАР умр бинад.** Контактро
       метавон нест кард ё бо ``merge`` ба контакти дигар кӯчонид; пас аз он
       ҳамон e-mail аз воридоти нав дубора пайдо мешавад — бе ягон нишони
       бекоркунӣ. Сатри мустақил ҳамин «хотира»-ро нигоҳ медорад.
    3. **Гиранда ҳамеша контакт нест.** Муштарии портал, корманд ва гирандаи
       ҳисоботи худкор ``CRMContact`` надоранд. Дарвозаи бекоркунӣ бояд ҳамаро
       бо ЯК қоида пӯшонад.
    4. **Токен ҷои нигоҳдорӣ мехоҳад.** ``token_hash`` дар ``CRMContact`` ба
       ҷадвали марказии CRM, ки ҳар агент онро мехонад, сирри таҳвилро илова
       мекард.

    *** ЧАРО САТР МЕТАВОНАД ``unsubscribed_at IS NULL`` ДОШТА БОШАД ***

    Сатр ду вазифа дорад: (а) нигоҳдории ТОКЕНи устувори «бекор кардан» барои
    ҳамин нуқтаи тамос ва (б) сабти ФАКТи бекоркунӣ. Токен ҳангоми фиристодани
    аввалин паёми маркетингӣ сохта мешавад ва сатр ҳамон вақт бо
    ``unsubscribed_at=NULL`` пайдо мешавад — яъне «ҳанӯз обуна». Танҳо
    ``unsubscribed_at IS NOT NULL`` маънои бекоркуниро дорад.

    Токен УСТУВОР аст ва ҳангоми ҳар фиристодан аз нав сохта НАМЕШАВАД: ҳамаи
    паёмҳои кӯҳна бояд бо ҳамон истиноди худ кор кунанд. Вай 32 байт тасодуфист
    ва ҳеҷ ID-и мизоҷро дар бар намегирад — аз токен на ширкат, на контакт ва на
    e-mail барқарор карда намешавад.

    *** ЧАРО ``company`` ДАР КАЛИД АСТ ***

    Бекоркунии обунаи ширкати A набояд паёмҳои ширкати B-ро хомӯш кунад: ин ду
    муносибати ҷудогона бо ҳамон одам аст ва ҳар кадоми онҳо розигии ХУДРО
    доранд. Ҳамон изолятсияи tenant, ки дар тамоми система амал мекунад.
    """

    company = models.ForeignKey("companies.Company", on_delete=models.CASCADE, related_name="+")
    #: Шакли НОРМАЛИЗАТСИЯШУДА (``normalize_email``) — вагарна «A@x.tj» ва
    #: «a@x.tj» ду сатри ҷудо мешуданд ва бекоркунӣ нисфи паёмҳоро мегузаронд.
    email = models.EmailField(max_length=254, blank=True, default="")
    #: Шакли НОРМАЛИЗАТСИЯШУДА (``normalize_phone``, ``+992…``).
    phone = models.CharField(max_length=32, blank=True, default="")
    unsubscribed_at = models.DateTimeField(null=True, blank=True, db_index=True)
    #: Аз куҷо омад: ``email_link``, ``sms_reply``, ``manual``, ``import``.
    #: Пас аз шикояти «ман обуна нашуда будам» маҳз ҳамин майдон ҷавоб медиҳад.
    source = models.CharField(max_length=64, blank=True, default="")
    #: SHA-256-и токени хом (``apps.common.utils.security.hash_token``). Токени
    #: хом ҲЕҶ ГОҲ нигоҳ дошта намешавад — ҳамон қарордоди даъватнома ва OTP.
    token_hash = models.CharField(max_length=64, unique=True)

    class Meta:
        db_table = "notifications_marketing_opt_out"
        ordering = ["-created_at"]
        constraints = [
            # Як нуқтаи тамос = ЯК сатр дар як ширкат. Бе ин ду маҳдудият
            # мусобиқаи ду фиристодани ҳамзамон ду токени ҷудо месохт ва
            # бекоркунӣ бо яке аз онҳо дигареро зинда мемонд.
            models.UniqueConstraint(
                fields=["company", "email"],
                condition=~models.Q(email=""),
                name="uq_marketing_opt_out_email",
            ),
            models.UniqueConstraint(
                fields=["company", "phone"],
                condition=~models.Q(phone=""),
                name="uq_marketing_opt_out_phone",
            ),
            # Сатри бе ҳеҷ нуқтаи тамос ба ҳеҷ кас рост намеояд ва танҳо
            # ҷадвалро ифлос мекунад.
            models.CheckConstraint(
                condition=~(models.Q(email="") & models.Q(phone="")),
                name="ck_marketing_opt_out_target_required",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "email"], name="ix_opt_out_company_email"),
            models.Index(fields=["company", "phone"], name="ix_opt_out_company_phone"),
        ]

    def __str__(self) -> str:
        # БЕ PII: ин сатр ба admin ва ба log меравад.
        return f"opt_out:{self.pk}"

    @property
    def is_unsubscribed(self) -> bool:
        return self.unsubscribed_at is not None


class DeliveryAttempt(UUIDModel, TimeStampedModel):
    class Channel(models.TextChoices):
        IN_APP = "in_app", "In-app"
        EMAIL = "email", "Email"
        SMS = "sms", "SMS"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        # 【ЧАРО ``deferred`` ҲОЛАТИ ҶУДОСТ — Phase 14 §W1-A】
        # Дарвоза (``services_gate``) лаҳзаи ``defer_until``-ро аз §W0-A боз
        # ҳисоб мекард, вале ҳеҷ кас онро ИҶРО намекард: паём дар соати хомӯшӣ
        # хомӯшона мемонд ва ҳеҷ гоҳ намерафт. Сатри ``deferred`` маҳз ҳамон
        # ваъдаро ба ҲОЛАТИ ДИДАШАВАНДА табдил медиҳад: «ин паём рад нашуд,
        # балки соати {scheduled_for} меравад». Бе ҳолати ҷудо ягона интихоб
        # ``pending`` мебуд — ва он аз таҳвили дар ҷараён фарқ намекард, яъне
        # ҳеҷ пурсише «кадом паёмҳо интизоранд?» ҷавоб намедод.
        DEFERRED = "deferred", "Deferred (quiet hours)"
        SENT = "sent", "Sent"
        FAILED = "failed", "Failed"
        # 【ЧАРО ``skipped_demo`` НЕ ``sent`` ВА НЕ ``failed``】
        # Канали намоишӣ (``ConsoleSmsAdapter``, почтаи консолӣ/locmem) ба
        # даъваткунанда ``True`` бармегардонад ва ҳеҷ паёми ВОҚЕӢ намефиристад.
        # Сабти он ҳамчун ``sent`` дурӯғи ҳуҷҷатӣ мебуд — маъмур мепурсид
        # «чаро муштарӣ нагирифт?» ва журнал «фиристода шуд» мегуфт.
        # ``failed`` низ нодуруст аст: ҳеҷ чиз вайрон нашудааст ва такрор
        # ҳеҷ чизро иваз намекунад. Ин ҳолати СЕЮМ аст ва маҳз он ҳақиқатро
        # мегӯяд: «канал дар ин насб намоишӣ аст, паём ҳеҷ ҷо нарафт».
        SKIPPED_DEMO = "skipped_demo", "Skipped (demo channel)"

    notification = models.ForeignKey(
        Notification, on_delete=models.CASCADE, related_name="delivery_attempts"
    )
    channel = models.CharField(max_length=10, choices=Channel.choices)
    provider = models.CharField(max_length=50, blank=True, default="")
    # ``max_length`` аз 10 ба 16 бардошта шуд: ``skipped_demo`` 12 аломат аст.
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    attempt = models.PositiveSmallIntegerField(default=1)
    error_code = models.CharField(max_length=80, blank=True, default="")
    sent_at = models.DateTimeField(null=True, blank=True)
    failed_at = models.DateTimeField(null=True, blank=True)
    #: Кай ин кӯшиш бояд аз нав ба навбат равад (танҳо барои ``deferred``).
    #:
    #: 【ЧАРО ҲАҚИҚАТ ДАР БАЗА АСТ, НА ДАР БРОКЕР】``eta``-и Celery дар
    #: БРОКЕР зиндагӣ мекунад ва restart-и Redis (ё ``acks_late`` + куштани
    #: worker) онро гум мекунад — паёми ба таъхир афтода АБАДӢ дар навбат
    #: мемонд, бе ягон аломати намоён. Ҳамон қарори ``sweep_webhook_retries``-и
    #: Phase 12: ``eta`` роҳи АСОСӢ аст, ин сутун бошад — манбаи ҳақиқат, ки
    #: ``flush_deferred_deliveries`` ҳар 10 дақиқа аз он мехонад.
    scheduled_for = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "notifications_delivery_attempt"
        constraints = [
            # 【ЧАРО ИН МАҲДУДИЯТ ҲАЁТАН ЛОЗИМ АСТ — Phase 14 §W0-B】
            # ``tasks.send_notification`` идемпотентиро бо
            # ``filter().exists()`` + ``create()`` месанҷид. Байни ин ду сатр
            # ҳеҷ қулф нест: ду worker (ё як worker бо ``acks_late`` пас аз
            # барқароршавии брокер) ҳарду аз санҷиш мегузаштанд ва муштарӣ ду
            # нусхаи ҳамон мактубро мегирифт. Ягона ҷои дурусти ҳалли ин
            # мусобиқа — худи БАЗА.
            models.UniqueConstraint(
                fields=["notification", "channel", "attempt"], name="uq_delivery_attempt"
            )
        ]
        indexes = [
            # «Ин огоҳинома аз кадом каналҳо рафт?» — саволи саҳифаи таҳвил ва
            # роҳи кӯтоҳи худи ``send_notification``.
            models.Index(fields=["notification", "channel"], name="ix_delivery_notif_channel"),
            # «Кадом таҳвилҳо имрӯз ноком шуданд?» — саволи маъмур ва асоси
            # ҳар ҳисоботи саломатии канал. Бе ин индекс он тамоми ҷадвалро
            # скан мекард.
            models.Index(fields=["status", "created_at"], name="ix_delivery_status_created"),
            # Пурсиши ЯГОНАИ ``flush_deferred_deliveries``:
            # ``status='deferred' AND scheduled_for <= now``. Он ҳар 10 дақиқа
            # иҷро мешавад ва бе индекс тамоми ҷадвали таҳвилро — яъне
            # зудрӯяндатарин ҷадвали домен — скан мекард.
            models.Index(fields=["status", "scheduled_for"], name="ix_delivery_deferred_due"),
        ]

    # 【ЧАРО ``company`` ИН ҶО НЕСТ — қарори ошкори §W0-B】
    # Саволи «ҳамаи нокомиҳои ин ширкат» бо як ``JOIN`` ҷавоб мегирад:
    # ``DeliveryAttempt.objects.filter(notification__company=…, status=failed)``.
    # ``notification`` калиди берунии индексдор аст ва ``Notification.company``
    # низ индекс дорад, бинобар ин пурсиш арзон аст.
    #
    # Илова кардани ``company`` се хароҷоти воқеӣ медод ва ҳеҷ пурсиши нави
    # имконнопазирро намекушод:
    #   1. **Манбаи дуюми ҳақиқат.** ``DeliveryAttempt`` ҳеҷ гоҳ мустақим аз
    #      API сохта намешавад — вай ҳамеша фарзанди як ``Notification`` аст.
    #      Ду ҷои нигоҳдории tenant маънои имкони ихтилоф дорад, ҳатто агар
    #      он имрӯз рух надиҳад.
    #   2. **Backfill-и ҷадвали калон.** Майдони ҳатмӣ мигратсияи маълумотро
    #      талаб мекунад — рӯи ҷадвале, ки маҳз барои ҳаҷм сохта шудааст.
    #   3. **Қарордоди нимкора.** ``company``-и оддӣ модели моро
    #      ``TenantOwnedModel`` НАМЕКУНАД: ҳеҷ ``for_company``, ҳеҷ санҷиши
    #      tenant-и ``save()``. Он майдони ороишӣ мешуд, ки коди нав ба он
    #      ҳамчун ба сарҳади воқеӣ такя мекард — маҳз ҳамон доми хатарнок.
    # Агар рӯзе профили пурсиш ин ҷойро нишон диҳад, роҳи дуруст индекси
    # пӯшонанда рӯи ``Notification`` аст, на нусхаи tenant дар ҷадвали фарзанд.
