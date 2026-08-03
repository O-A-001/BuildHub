"""Serializer-ҳои сарҳади оммавии дархостҳо (Phase 4.9).

Ду масъулияти ҷудогона:

* **Вуруд** — allowlist-и қатъии майдонҳо. ``ModelSerializer`` қасдан
  ИСТИФОДА НАМЕШАВАД: он майдонҳои моделро худ ба худ ба сарҳад мебарорад ва
  ҳар майдони наве, ки ба модел илова мешавад (масалан ``ip_hash`` ё
  ``status``), хомӯшона қобили навиштан мегардад. Ин ҷо ҳар майдон дастӣ
  эълон шудааст ва ``unknown`` рад намешавад, балки ХОМӮШОНА партофта мешавад
  (``utm_*``, майдони дом ва ғ. алоҳида коркард мешаванд).

* **Баромад** — ТАНҲО он чи ба меҳмон тааллуқ дорад: рақами истинод, ҳолати
  умумӣ ва калидҳои i18n. Ҳеҷ ID, ҳеҷ ҳолати квартира, ҳеҷ маълумоти CRM.

**Чаро backend матни тайёр намедиҳад.** Ҳамон қоидаи каталог (§4.5): ҷавоб
калиди i18n мефиристад ва frontend онро тарҷума мекунад. Дар акси ҳол забони
ҷавоб ба забони дархост баста мешуд ва cache/SSR матни забони нодурустро
нишон медод.
"""

from __future__ import annotations

from typing import Any

from rest_framework import serializers

from apps.public_site.antispam import HONEYPOT_FIELD, MAX_MESSAGE_LENGTH, MAX_NAME_LENGTH
from apps.public_site.models_inquiry import PublicInquiry, PublicReservationRequest

#: Калиди i18n-и паёми муваффақият — ягона матни «домении» ҷавоб.
SUCCESS_MESSAGE_KEY = "public.inquiry.success.message"

#: Қадамҳои баъдӣ. Рӯйхати САБИТ аст ва ҳеҷ маълумоти ҳассос надорад: он ба
#: меҳмон мегӯяд, ки чӣ мешавад, вале дар бораи ҳолати квартира, шумораи
#: дархостҳо ё банди мавҷуда чизе намегӯяд.
NEXT_STEPS_KEYS: tuple[str, ...] = (
    "public.inquiry.success.step.review",
    "public.inquiry.success.step.call",
    "public.inquiry.success.step.keepReference",
)

#: Ҳолати ба меҳмон намоён. Ҳолати дохилии ``reviewed``/``converted``/
#: ``rejected`` ба сарҳади оммавӣ намебарояд: он ҷараёни дохилии фурӯш аст ва
#: «рад шуд»-ро ба меҳмон гуфтани API маънои надорад.
PUBLIC_STATUS = "received"


class _BaseSubmissionSerializer(serializers.Serializer):
    """Майдонҳои муштараки ҳарду форма.

    ``trim_whitespace`` ва ``allow_blank`` ин ҷо қасдан фарох гузошта шудаанд:
    тозакунӣ ва қоидаҳои воқеӣ дар ``antispam.py``-и ЯГОНА ҳастанд. Агар
    қоидаҳо дар ду ҷо мебуданд (serializer ва service), ду роҳи вуруд ду
    рафтори гуногун медоданд.
    """

    full_name = serializers.CharField(max_length=MAX_NAME_LENGTH * 2)
    phone = serializers.CharField(max_length=64)
    email = serializers.CharField(max_length=254, required=False, allow_blank=True, default="")
    preferred_language = serializers.CharField(max_length=8, required=False, allow_blank=True)
    message = serializers.CharField(
        max_length=MAX_MESSAGE_LENGTH * 2, required=False, allow_blank=True, default=""
    )
    consent = serializers.BooleanField()
    marketing_consent = serializers.BooleanField(required=False, default=False)
    source_page = serializers.CharField(max_length=1024, required=False, allow_blank=True)
    campaign = serializers.CharField(max_length=256, required=False, allow_blank=True)
    idempotency_key = serializers.CharField(max_length=128, required=False, allow_blank=True)
    #: Майдони дом. Дар схема ҳаст, то клиенти ҳалол онро дуруст фиристад;
    #: қимати ғайрихолӣ дар service ба партофтани хомӯшона мебарад.
    company_website = serializers.CharField(
        max_length=256, required=False, allow_blank=True, default=""
    )

    def to_internal_value(self, data: Any) -> dict[str, Any]:
        values = super().to_internal_value(data)
        # Майдони дом бо номи худаш ба service дода мешавад — service ҳамон
        # константаро истифода мебарад ва ном дар як ҷо муайян аст.
        values[HONEYPOT_FIELD] = values.get(HONEYPOT_FIELD, "")
        return values


class PublicInquiryCreateSerializer(_BaseSubmissionSerializer):
    """Вуруди ``POST /api/public/v1/inquiries/``."""

    topic = serializers.ChoiceField(
        choices=PublicInquiry.Topic.choices, required=False, allow_blank=True
    )
    #: ТАНҲО ``public_slug``. ID-и хом қабул намешавад — бо он меҳмон
    #: метавонист ба объекти ширкати дигар истинод созад.
    apartment = serializers.CharField(max_length=140, required=False, allow_blank=True)
    project = serializers.CharField(max_length=140, required=False, allow_blank=True)


class PublicReservationRequestCreateSerializer(_BaseSubmissionSerializer):
    """Вуруди ``POST /api/public/v1/reservation-requests/``."""

    apartment = serializers.CharField(max_length=140)
    financing_type = serializers.ChoiceField(
        choices=PublicReservationRequest.FinancingType.choices, required=False, allow_blank=True
    )
    preferred_contact_time = serializers.ChoiceField(
        choices=PublicReservationRequest.ContactTime.choices, required=False, allow_blank=True
    )


class PublicSubmissionResponseSerializer(serializers.Serializer):
    """Ҷавоби ягонаи ҳарду форма.

    ``reference`` метавонад ``null`` бошад — маҳз ҳамин ҳолат вақте рӯй
    медиҳад, ки дархост ҳамчун боти эҳтимолӣ хомӯшона партофта шуд. Рақами
    СОХТА ҳеҷ гоҳ бармегардад: он ба корбари воқеӣ дурӯғ мегуфт, ки паёмаш
    расид, ва ҳеҷ ҷустуҷӯи баъдӣ онро намеёфт.
    """

    reference = serializers.CharField(allow_null=True)
    status = serializers.CharField()
    message_key = serializers.CharField()
    next_steps = serializers.ListField(child=serializers.CharField())


def submission_payload(result: Any) -> dict[str, Any]:
    """Натиҷаи хидматро ба payload-и оммавӣ табдил медиҳад."""
    return {
        "reference": result.reference,
        "status": PUBLIC_STATUS,
        "message_key": SUCCESS_MESSAGE_KEY,
        "next_steps": list(NEXT_STEPS_KEYS),
    }
