"""Serializer-ҳои ИДОРАИ дархостҳои оммавӣ (P0-4).

*** ЧАРО ФАЙЛИ ҶУДОГОНА АЗ ``serializers_inquiry.py`` ***

``serializers_inquiry`` сарҳади МЕҲМОНи беном аст: он танҳо вуруд мегирад ва
дар ҷавоб ``reference``-ро бармегардонад — ҳеҷ майдони дохилӣ, ҳеҷ ID.
Ин файл бошад мизи кории КОРМАНД аст ва маҳз он чизеро мебарорад, ки меҳмон
ҳаргиз набояд бинад: ``internal_note``, ``ip_hash``, пайвандҳои CRM ва
``processed_by``. Ду сарҳад дар як файл маънои онро дошт, ки як хатои
``fields`` фавран маълумоти дохилиро ба форма мебарорад.

*** ЧАРО ``ip_hash`` ҲАТТО ИН ҶО НЕСТ ***

Он HMAC-и суроға аст ва ҳеҷ савол ба корманд ҷавоб намедиҳад: суроғаро
барнамегардонад ва муқоисаро танҳо худи сервер (``antispam``) мекунад.
Гузоштани он ба ҷадвал маънои содироти ғайримустақими маълумоти техникиро
дошт, бе ҳеҷ фоидаи корӣ.
"""

from __future__ import annotations

from rest_framework import serializers

from .models_inquiry import PublicInquiry, PublicReservationRequest

#: Майдонҳои муштараки ҳар ду навъи дархост.
_SHARED_FIELDS = [
    "id",
    "reference",
    "status",
    "full_name",
    "phone",
    "phone_display",
    "email",
    "preferred_language",
    "message",
    "source_page",
    "source_locale",
    "campaign_reference",
    "consent_given",
    "consent_at",
    "marketing_consent",
    "contact",
    "lead",
    "unit_interest",
    "activity",
    "processed_at",
    "processed_by",
    "internal_note",
    "rejection_reason",
    "row_version",
    "created_at",
    "updated_at",
]


#: ``status`` enum-и пурра мемонад — номи устувори он дар ``ENUM_NAME_OVERRIDES``
#: (``config/settings/base.py``) бо калиди ``PublicRequestStatusEnum`` муайян
#: шудааст. Бе он сатр ``drf-spectacular`` ҳалро ба ХЭШ мебурд
#: (``StatusEf7Enum``) ва номи компоненти ОММАВӢ ба тартиби бор шудани модулҳо
#: баста мешуд — ҳамон дарси ``RoleEnum``.


class PublicInquiryManageSerializer(serializers.ModelSerializer):
    """Муроҷиати оммавӣ барои корманд."""

    project_name = serializers.CharField(source="project.name", read_only=True, default="")
    unit_number = serializers.CharField(source="unit.number", read_only=True, default="")

    class Meta:
        model = PublicInquiry
        fields = [*_SHARED_FIELDS, "topic", "project", "project_name", "unit", "unit_number"]
        read_only_fields = fields


class PublicReservationRequestManageSerializer(serializers.ModelSerializer):
    """Дархости банди оммавӣ барои корманд."""

    unit_number = serializers.CharField(source="unit.number", read_only=True, default="")
    project_name = serializers.CharField(source="unit.project.name", read_only=True, default="")
    #: ``row_version``-и ҷории объект — маҳз он ба ``convert`` дода мешавад.
    #:
    #: 【ЧАРО ДАР ҶАВОБ】``convert_reservation_request`` ``expected_unit_version``
    #: талаб мекунад (қулфи оптимистии ``Unit``). Бе ин майдон интерфейс маҷбур
    #: мешуд, ки барои ҳар сатр ``/units/{id}/`` -ро алоҳида пурсад — N+1-и
    #: пурра дар саҳифаи рӯйхат.
    unit_row_version = serializers.IntegerField(source="unit.row_version", read_only=True)

    class Meta:
        model = PublicReservationRequest
        fields = [
            *_SHARED_FIELDS,
            "unit",
            "unit_number",
            "project_name",
            "unit_row_version",
            "financing_type",
            "preferred_contact_time",
            "opportunity",
            "reservation_id",
        ]
        read_only_fields = fields


class RequestReviewSerializer(serializers.Serializer):
    """«Дидам ва кор карда истодаам» — ёддошти дохилӣ ихтиёрӣ."""

    internal_note = serializers.CharField(
        max_length=512, required=False, allow_blank=True, default=""
    )


class RequestRejectSerializer(serializers.Serializer):
    """Рад — сабаб ҲАТМИСТ (ҳамон қоидаи ``reject_request``)."""

    reason = serializers.CharField(max_length=255, allow_blank=False)


class ReservationRequestConvertSerializer(serializers.Serializer):
    """Табдил ба банди ВОҚЕИИ дохилӣ.

    ``expected_unit_version`` ҳатмист ва ин қасдан аст: байни кушодани саҳифа
    ва пахши тугма квартира метавонад фурӯхта, нархаш иваз ё бо банди дигар
    гирифта шавад. Бе ин рақам менеҷер бехабар объекти каси дигарро мебанд.
    """

    expected_unit_version = serializers.IntegerField(min_value=0)
    duration_hours = serializers.IntegerField(required=False, allow_null=True, default=None)


__all__ = [
    "PublicInquiryManageSerializer",
    "PublicReservationRequestManageSerializer",
    "RequestRejectSerializer",
    "RequestReviewSerializer",
    "ReservationRequestConvertSerializer",
]
