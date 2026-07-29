"""Serializer-ҳои timeline-и CRM.

Ду хусусияти ин файл, ки онро аз serializer-ҳои дигари CRM фарқ мекунанд:

1. **Ҳеҷ ``ModelSerializer`` нест.** Сатри лента модел надорад — он
   ``timeline.TimelineEvent``-и ҳосилшуда аз ЧАНД ҷадвал аст. Барои ҳамин
   ``serializers.Serializer``-и тоза истифода мешавад ва ҳамаи майдонҳо
   read-only мебошанд: timeline интерфейси ТАНҲО ХОНИШ аст ва ҳеҷ гоҳ
   ``save()`` намекунад.
2. **``actor`` аз контекст меояд, на аз объект.** Дар ``TimelineEvent`` танҳо
   ``actor_id``-и хом ҳаст; номҳои намоишӣ ЯК бор барои тамоми саҳифа ҳал
   мешаванд ва тавассути ``context["actors"]`` дода мешаванд. Агар serializer
   худаш корбарро мехонд, ҳар сатр як дархости иловагӣ медод (N+1).
"""

from __future__ import annotations

from typing import Any

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from . import timeline


class TimelineActorSerializer(serializers.Serializer):
    """Иҷрокунандаи рӯйдод — ё объект, ё ``null`` (рӯйдоди системавӣ)."""

    id = serializers.CharField(read_only=True)
    display_name = serializers.CharField(read_only=True)


class TimelineSubjectSerializer(serializers.Serializer):
    """Объекти рӯйдод: навъ + ID.

    ``type`` қарордоди УСТУВОР аст (``contact``, ``lead``, ``opportunity``,
    ``unit_interest``, ``activity``, ``note``, ``showing``, ``reservation``) —
    frontend аз рӯи он истиноди дурустро месозад.
    """

    type = serializers.CharField(read_only=True)
    id = serializers.CharField(read_only=True)


class TimelineEventSerializer(serializers.Serializer):
    """Як сатри лента — шакли ЯГОНА барои ҳамаи сарчашмаҳо.

    ``event_type`` калиди мошинист ва ҳеҷ гоҳ тарҷума намешавад; ``summary``
    матни ТАЙЁРи тоҷикист. Ҳарду ҳатманд: бе ``event_type`` frontend матнро
    тарҷума карда наметавонад, бе ``summary`` ҳар клиенти нав (mobile, экспорт,
    огоҳинома) маҷбур мешуд луғати худро созад ва онҳо аз ҳам мемонданд.
    """

    event_type = serializers.CharField(read_only=True)
    occurred_at = serializers.DateTimeField(read_only=True)
    actor = serializers.SerializerMethodField()
    subject = serializers.SerializerMethodField()
    summary = serializers.CharField(read_only=True)
    metadata = serializers.DictField(read_only=True)

    @extend_schema_field(TimelineActorSerializer(allow_null=True))
    def get_actor(self, event: timeline.TimelineEvent) -> dict[str, str] | None:
        """Номи намоишии иҷрокунанда аз харитаи ЯКБОРАИ саҳифа.

        Агар корбар нест шуда бошад (``on_delete=SET_NULL``) ё рӯйдод системавӣ
        бошад, ``null`` бармегардад — ин ҳолати муқаррарист, на хато.
        """
        if event.actor_id is None:
            return None
        actors: dict[str, dict[str, str]] = self.context.get("actors") or {}
        return actors.get(str(event.actor_id))

    @extend_schema_field(TimelineSubjectSerializer)
    def get_subject(self, event: timeline.TimelineEvent) -> dict[str, str]:
        return {"type": event.subject_type, "id": event.subject_id}


class TimelineQuerySerializer(serializers.Serializer):
    """Филтрҳои query-string-и ``GET /api/v1/crm/timeline/``.

    Serializer маҳз барои ин ҷо лозим аст: параметрҳо аз URL ҳамеша САТРанд ва
    бе тафтиш ``contact=abc`` ба хатои норавшани база мерасид. Ин ҷо он 400-и
    фаҳмо медиҳад ва ҳамзамон схемаи OpenAPI-и endpoint-ро месозад.

    Ҳамаи майдонҳо ихтиёрианд: timeline-и бе филтр — лентаи тамоми ширкат аст
    (ба ҳар ҳол дар доираи tenant ва қоидаи рӯйдоди хусусӣ).
    """

    contact = serializers.UUIDField(required=False)
    lead = serializers.UUIDField(required=False)
    opportunity = serializers.UUIDField(required=False)
    reservation = serializers.UUIDField(required=False)
    unit = serializers.UUIDField(required=False)
    #: Коди устувори рӯйдод (масалан ``showing.completed``).
    event_type = serializers.CharField(required=False, allow_blank=True, max_length=64)
    actor = serializers.UUIDField(required=False)
    date_from = serializers.DateTimeField(required=False)
    date_to = serializers.DateTimeField(required=False)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        """Доираи сана бояд ба пеш равад, на ба қафо.

        Бе ин санҷиш ``date_from > date_to`` натиҷаи ХОЛӢ медод ва корбар
        фикр мекард, ки маълумот нест — ҳол он ки худи дархост нодуруст буд.
        """
        date_from = attrs.get("date_from")
        date_to = attrs.get("date_to")
        if date_from is not None and date_to is not None and date_from > date_to:
            raise serializers.ValidationError(
                {"date_from": "Санаи оғоз аз санаи анҷом дертар буда наметавонад."}
            )
        return attrs
