from __future__ import annotations

from rest_framework import serializers

from .models import Notification, NotificationPreference


class NotificationSerializer(serializers.ModelSerializer):
    is_read = serializers.BooleanField(read_only=True)

    class Meta:
        model = Notification
        fields = [
            "id",
            "type",
            "title",
            "body",
            "data",
            "status",
            "is_read",
            "read_at",
            "created_at",
        ]
        read_only_fields = fields


class NotificationUnreadCountSerializer(serializers.Serializer):
    """Ҷавоби ``GET /notifications/unread-count/`` — ЯК рақам.

    Қарордод айнан ҳамон ``PortalNotificationViewSet.unread_count`` аст
    (калиди ``count``): кабинети корманд ва кабинети муштарӣ ҳамон зангӯларо
    доранд ва ду шакли ҷавоб маънои ду коди мизоҷ мебуд.
    """

    count = serializers.IntegerField(read_only=True)


class NotificationReadAllSerializer(serializers.Serializer):
    """Ҷавоби ``POST /notifications/read-all/`` — чанд сатр воқеан иваз шуд.

    Рақам барои ИДЕМПОТЕНТӢ муҳим аст: даъвати такрорӣ ``0`` медиҳад ва
    мизоҷ мефаҳмад, ки коре нашуд — вале ХАТО низ намегирад.
    """

    updated = serializers.IntegerField(read_only=True)


class NotificationChannelSerializer(serializers.Serializer):
    """Як сатри ``GET /notifications/channels/`` — ҳолати ВОҚЕИИ канал.

    *** ЧАРО ``provider_hint`` ИН ҶО НЕСТ ***

    ``channels.channel_catalog_payload()`` майдони панҷум низ дорад — номи
    техникии роҳи таҳвил (``django.core.mail.backends.smtp.EmailBackend``,
    ``apps.notifications.sms.ConsoleSmsAdapter``). Он сирр нест, вале ин
    сарҳад бо иҷозати ``notification.view`` кушода мешавад — коди хатари
    ПАСТ, ки дар ҳар шаблони нақш, аз ҷумла ``contractor``, ҳаст. Яъне
    пудратчии берунӣ мефаҳмид, ки насби мо кадом backend-и почта ва кадом
    шлюзи SMS дорад. Барои вазифаи ин endpoint («канали намоиширо ғайрифаъол
    нишон деҳ») ``is_available``/``is_demo`` пурра кифоя аст, бинобар ин
    ``provider_hint`` ба UI-и маъмур мемонад.

    Serializer майдонҳои эълоннашударо худ ба худ намебарорад, бинобар ин
    иловаи майдони нав ба реестр ин ҷавобро ХОМӮШОНА васеъ намекунад.
    """

    code = serializers.CharField(read_only=True)
    #: Калиди тарҷума, на матн — ҳамон қарордоди ``ProviderDefinitionSerializer``.
    name_key = serializers.CharField(read_only=True)
    #: Оё канал дар ИН насб воқеан кор мекунад.
    is_available = serializers.BooleanField(read_only=True)
    #: Оё канал танҳо ба log/хотира менависад.
    is_demo = serializers.BooleanField(read_only=True)


class NotificationPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationPreference
        fields = [
            "id",
            "event_type",
            "in_app_enabled",
            "email_enabled",
            "sms_enabled",
            # 【ЧАРО ИНҲО ТО PHASE 14 НАБУДАНД】Ду майдон аз Phase 1 дар модел
            # ва дар база буданд, вале дар ҳеҷ serializer намеомаданд — яъне
            # корбар онҳоро на гузошта метавонист, на дида. Акнун дарвоза
            # (``services_gate``) онҳоро воқеан мехонад, бинобар ин онҳо
            # қисми қарордоди API мешаванд.
            "quiet_hours_start",
            "quiet_hours_end",
        ]
        read_only_fields = ["id"]


class PreferenceUpsertSerializer(serializers.Serializer):
    event_type = serializers.CharField(max_length=80)
    in_app_enabled = serializers.BooleanField(required=False, default=True)
    email_enabled = serializers.BooleanField(required=False, default=True)
    sms_enabled = serializers.BooleanField(required=False, default=False)
    # ``allow_null`` ҲАТМИСТ: «соатҳои хомӯширо тамоман хомӯш кун» маҳз бо
    # ``null`` ифода мешавад ва бе он корбар тирезаро гузошта, дигар ҳеҷ гоҳ
    # бекор карда наметавонист.
    quiet_hours_start = serializers.TimeField(required=False, allow_null=True)
    quiet_hours_end = serializers.TimeField(required=False, allow_null=True)

    def validate(self, attrs: dict) -> dict:
        """Тиреза ё ПУРРА гузошта мешавад, ё пурра бекор.

        Танҳо як канори тиреза маънои муайян надорад: «аз 22:00 то кай?».
        Сатри нимпур хомӯшона ҳамчун «тиреза нест» кор мекард (ниг.
        ``in_quiet_window``) ва корбар фикр мекард, ки шаб хомӯш аст.
        """
        has_start = "quiet_hours_start" in attrs
        has_end = "quiet_hours_end" in attrs
        if not has_start and not has_end:
            return attrs
        start = attrs.get("quiet_hours_start")
        end = attrs.get("quiet_hours_end")
        if (start is None) != (end is None):
            raise serializers.ValidationError(
                {"quiet_hours_end": "Оғоз ва анҷоми соатҳои хомӯшӣ якҷоя гузошта мешаванд."}
            )
        if start is not None and start == end:
            raise serializers.ValidationError(
                {"quiet_hours_end": "Тирезаи шабонарӯзӣ манъ аст: оғоз ва анҷом баробаранд."}
            )
        return attrs


class UnsubscribeRequestSerializer(serializers.Serializer):
    """Бадани ``POST /notifications/unsubscribe/`` — танҳо токен."""

    token = serializers.CharField(max_length=255, trim_whitespace=True)


class UnsubscribeStatusSerializer(serializers.Serializer):
    """Ҷавоби ``GET``/``POST`` — ду байрақ ва ҲЕҶ маълумоти шахсӣ.

    Ниг. ``services_consent.confirm_unsubscribe_token``: endpoint бе auth
    кушода мешавад ва набояд ба оракули «ин токен ба кӣ тааллуқ дорад»
    табдил ёбад.
    """

    valid = serializers.BooleanField(read_only=True)
    unsubscribed = serializers.BooleanField(read_only=True)


class WsTicketSerializer(serializers.Serializer):
    """Ҷавоби ``POST /notifications/ws-ticket/`` — ticket-и якдафъаинаи WS."""

    ticket = serializers.CharField(read_only=True)
    expires_in = serializers.IntegerField(read_only=True)


# =============================================================================
# Фиристодани ОММАВӢ (Phase 16) — ниг. ``views_bulk.py``
# =============================================================================
class MessageBulkPlanRequestSerializer(serializers.Serializer):
    """Бадани ``POST /messages/bulk/plan/`` — қолаб + ДОИРА.

    *** ЧАРО ҲАР СЕ МАЙДОНИ ДОИРА ИХТИЁРӢ, ВАЛЕ ЯКЕ ҲАТМИСТ ***

    Доира се дараҷа дорад (лоиҳа → бино → объект) ва даъваткунанда метавонад
    онҳоро якҷоя гузорад («бинои B дар лоиҳаи A»). Вале дархости БЕ ҳеҷ доира
    маънои «ба ҳамаи харидорони ширкат» дошт — маҳз ҳамон хатои «филтрро
    фаромӯш кардам», ки ``services_bulk`` онро хатари бебозгашти рақами як
    меномад. ``validate`` онро дар сарҳади HTTP мебандад ва
    ``customer_recipients`` ҳамон санҷишро барои даъваткунандаи ғайри-HTTP
    такрор мекунад.

    *** ЧАРО ``roles``/``link_statuses`` ИН ҶО ``ChoiceField`` НЕСТАНД ***

    ``ChoiceField(choices=PropertyRole.choices)`` схемаро зеботар мекард, вале
    он ``apps.portal.models_property``-ро дар вақти БОР ШУДАНИ модул талаб
    мекунад. ``apps.notifications`` қабати ИРТИБОТ аст ва ҳамаи 12 домен онро
    даъват мекунанд — вобастагии сахт ба портал ҳамон камбудӣ мебуд, ки
    ``templates.py`` дар docstring-и худ (вобастагӣ ба биллинг) манъ мекунад.
    Ҷои ягонаи валидатсия ``services_bulk._validated_choice_list`` аст ва он
    рӯйхати иҷозатдодашударо дар ``details``-и хато мебарорад.
    """

    template_code = serializers.CharField(max_length=80, trim_whitespace=True)
    project = serializers.UUIDField(required=False, allow_null=True)
    building = serializers.UUIDField(required=False, allow_null=True)
    unit = serializers.UUIDField(required=False, allow_null=True)
    roles = serializers.ListField(
        child=serializers.CharField(max_length=32), required=False, allow_empty=True
    )
    link_statuses = serializers.ListField(
        child=serializers.CharField(max_length=32), required=False, allow_empty=True
    )

    def validate(self, attrs: dict) -> dict:
        if not any(attrs.get(key) for key in ("project", "building", "unit")):
            raise serializers.ValidationError(
                {"project": "Лоиҳа, бино ё объектро нишон диҳед: эълони бе доира манъ аст."}
            )
        return attrs


class MessageBulkDecisionSerializer(serializers.Serializer):
    """Як сатри намунаи пешнамоиш — БЕ ҳеҷ PII.

    ``recipient_id`` идентификатор аст, на суроға: ҳамон қарордоди
    ``RecipientDecision.as_payload``. Мактуб ва телефон ба ҷавоби API
    намераванд — пешнамоиш ба саволи «чанд нафар ва чаро» ҷавоб медиҳад, на ба
    саволи «рӯйхатро ба ман деҳ».
    """

    recipient_id = serializers.CharField(read_only=True)
    outcome = serializers.CharField(read_only=True)
    reason = serializers.CharField(read_only=True, allow_blank=True)


class MessageBulkPlanSerializer(serializers.Serializer):
    """Ҷавоби ``/plan/`` — маҳз ҳамон рақамҳое, ки UI пеш аз тугма нишон медиҳад.

    ``targets``-и ``BulkPlan.as_payload()`` ин ҷо ҚАСДАН нест: он e-mail ва
    телефони ҳар гирандаро дар бар мегирад ва ҳеҷ сабабе нест, ки рӯйхати
    пурраи PII аз ин сарҳад барояд. Serializer майдони эълоннашударо худ ба худ
    намебарорад — яъне майдони нави план ин ҷавобро ХОМӮШОНА васеъ намекунад.
    """

    plan_id = serializers.CharField(read_only=True)
    template_code = serializers.CharField(read_only=True)
    notification_type = serializers.CharField(read_only=True)
    total = serializers.IntegerField(read_only=True)
    allowed = serializers.IntegerField(read_only=True)
    blocked_by_consent = serializers.IntegerField(read_only=True)
    blocked_by_preference = serializers.IntegerField(read_only=True)
    deferred = serializers.IntegerField(read_only=True)
    #: ``allowed + deferred`` — ниг. ``BulkPlan.will_send``.
    will_send = serializers.IntegerField(read_only=True)
    expires_in = serializers.IntegerField(read_only=True)
    sample = MessageBulkDecisionSerializer(many=True, read_only=True)


class MessageBulkExecuteRequestSerializer(serializers.Serializer):
    """Бадани ``POST /messages/bulk/execute/`` — ТАНҲО ``plan_id``.

    Ҳеҷ рӯйхати гиранда ва ҳеҷ коди қолаб қабул намешавад: фиристодан бе
    пешнамоиш имконнопазир мемонад — ҳамон таваққуфе, ки хатои кликро мегирад.
    """

    plan_id = serializers.CharField(max_length=64, trim_whitespace=True)


class MessageBulkResultSerializer(serializers.Serializer):
    """Ҷавоби ``/execute/`` — рақами ВОҚЕӢ, на пешгӯии план.

    ``already_executed`` барои мизоҷ муҳим аст: такрори ҳамон план хато
    НАМЕДИҲАД (ин идемпотентӣ аст), вале UI бояд «аллакай фиристода шуд»
    гӯяд, на «боз 1 240 нафар гирифтанд».
    """

    plan_id = serializers.CharField(read_only=True)
    created = serializers.IntegerField(read_only=True)
    blocked_by_consent = serializers.IntegerField(read_only=True)
    blocked_by_preference = serializers.IntegerField(read_only=True)
    not_eligible = serializers.IntegerField(read_only=True)
    duplicates = serializers.IntegerField(read_only=True)
    already_executed = serializers.BooleanField(read_only=True)
