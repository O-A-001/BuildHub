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
