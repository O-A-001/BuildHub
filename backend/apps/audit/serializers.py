from __future__ import annotations

from rest_framework import serializers

from apps.common.serializers import UserNameField

from .models import AuditEvent


class AuditEventSerializer(serializers.ModelSerializer):
    """Сатри журнал БО номи иҷрокунанда.

    *** ЧАРО ``actor_name`` ИЛОВА ШУД ***

    Журнали аудит танҳо ``actor``-и UUID медод. Саволи асосии ҳар тафтишот —
    «КӢ ин корро кард?» — аз рӯи UUID ҷавоб намегирад: оператор бояд ҳар
    идентификаторро дастӣ дар ҷадвали аъзоён меҷуст, ва барои корбари аллакай
    хориҷшуда (``on_delete=SET_NULL``) ҳеҷ гоҳ намеёфт.

    ``UserNameField``-и ``apps.common.serializers`` истифода мешавад, на
    ``CharField(source="actor.email")``: он ЯГОНА таърифи номи намоишӣ дар
    лоиҳа аст («Ном Насаб» → вагарна ``email`` → вагарна сатри холӣ) ва барои
    FK-и ``NULL`` (амали система) сатри холӣ медиҳад, на хато. Query-и иловагӣ
    намеорад — ``AuditEventListView`` ``select_related("actor")`` мекунад.

    Худи ``actor`` (UUID) дар ҷавоб МЕМОНАД: он калиди филтри ``?actor=`` аст ва
    ҳазфи он қарордоди мавҷударо мешикаст.
    """

    actor_name = UserNameField(source="actor")

    class Meta:
        model = AuditEvent
        fields = [
            "id",
            "action",
            "category",
            "actor",
            "actor_name",
            "actor_role",
            "entity_type",
            "entity_id",
            "entity_label",
            "old_values",
            "new_values",
            "reason",
            "request_id",
            "ip",
            "severity",
            "source",
            "occurred_at",
        ]
        read_only_fields = fields


class AuditActionSerializer(serializers.Serializer):
    """Як банди интихобкунандаи филтр — ``GET /audit-events/actions/``.

    *** ЧАРО ``code`` ВА ``label_key`` ҶУДОАНД ***

    Филтри ``?action=`` мутобиқати ДАҚИҚ мекунад. Агар сарҳад матни тарҷумашуда
    медод, UI маҷбур мешуд онро ба код баргардонад — ва ҳар нофаҳмии тарҷума ба
    филтри «холӣ» меовард. Аз ин рӯ ``code`` қимати КАНОНИКӢ мемонад ва танҳо
    ``label_key`` тарҷума мешавад (``<option value={code}>{label}</option>``).

    *** ЧАРО ``count`` ҲАСТ ***

    Рӯйхат то 442 сатр дорад. Бе шумора оператор намедонад, ки кадом амал дар
    ин ширкат воқеан рух додааст ва кадом сатр ҳамеша холӣ мебарояд.

    *** ЧАРО ``known`` ҲАСТ ***

    Коди берун аз реестр ҲАМОНО бармегардад. Реестре, ки сатри ВОҚЕИИ пойгоҳро
    аз интихобкунанда мепартояд, оператори тафтишотро ба хулосаи «чунин рӯйдод
    набуд» мебарад — ҳамон камбудии саҳифаи 50-сатраи консоли платформа.
    """

    code = serializers.CharField()
    label_key = serializers.CharField()
    object_key = serializers.CharField()
    verb_key = serializers.CharField(allow_blank=True)
    module = serializers.CharField()
    module_label_key = serializers.CharField()
    known = serializers.BooleanField()
    count = serializers.IntegerField()
