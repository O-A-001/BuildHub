"""Реестри enum-ҳои CRM — манбаи ЯГОНАИ рӯйхатҳо барои frontend.

**Чаро ин файл вуҷуд дорад.** Бе он ҳар клиент (веб, mobile, интеграция)
рӯйхати ҳолатҳоро дар коди худ hardcode мекард. Он нусхаҳо аз модел ҷудо
мешуданд: ҳолати НАВ дар backend пайдо мешуд, вале дар филтри UI намебаромад ва
сатр ҳамчун «номаълум» намоиш дода мешуд — камбудие, ки танҳо баъди шикояти
корбар маълум мегардад.

**Қоидаи асосии модул: қиматҳо ҲЕҶ ГОҲ бо даст такрор намешаванд.** Манбаъ
худи ``TextChoices``-и модел аст (``ENUMS``), ва ин ҷо танҳо ду чиз илова
мешавад:

1. номи УСТУВОРи enum барои қарордоди API (``LeadStatus``, ``ShowingStatus``,
   ...) — номи синфи Python метавонад тағйир ёбад, вале калиди API набояд;
2. матни тоҷикии намоиш (``LABELS``) — ``TextChoices``-и модел барқасд
   англисӣ аст, зеро он дар log, тестҳо ва export низ дида мешавад.

Агар барои қимате матни тоҷикӣ набошад, label-и худи модел бармегардад — яъне
қимати НАВ ҳатто фаромӯшшуда ҳам ба frontend мерасад ва ноаён гум намешавад.
Тест ин мувофиқатро бо ``Model.Status.choices`` мустақиман месанҷад.
"""

from __future__ import annotations

from typing import Any

from apps.properties.models import DiscountType
from apps.reservations.models import Reservation

from .attachment_models import CRMAttachmentType
from .models import (
    CRMActivity,
    CRMContact,
    CRMHistorySource,
    CRMPriority,
    Lead,
    LeadSource,
    Opportunity,
    PropertyShowing,
    UnitInterest,
)

#: Номи устувори API -> синфи ``TextChoices``-и МОДЕЛ.
#:
#: Танҳо ишора нигоҳ дошта мешавад, на нусхаи қиматҳо: ҳар қимати нави модел худ
#: аз худ дар API пайдо мешавад ва рӯйхат ҳеҷ гоҳ «кӯҳна» намешавад.
ENUMS: dict[str, Any] = {
    "LeadStatus": Lead.Status,
    "LeadPriority": CRMPriority,
    "LeadTemperature": Lead.Temperature,
    "PurchaseTimeline": Lead.PurchaseTimeline,
    "FinancingType": Lead.FinancingType,
    "OpportunityStatus": Opportunity.Status,
    "DiscountType": DiscountType,
    "InterestLevel": UnitInterest.InterestLevel,
    "ActivityStatus": CRMActivity.Status,
    "ShowingStatus": PropertyShowing.Status,
    "ReservationStatus": Reservation.Status,
    "ReservationType": Reservation.ReservationType,
    "DepositStatus": Reservation.DepositStatus,
    "ContactType": CRMContact.ContactType,
    "Gender": CRMContact.Gender,
    "PreferredLanguage": CRMContact.Language,
    "CRMHistorySource": CRMHistorySource,
    "LeadSourceType": LeadSource.SourceType,
    # ``serializers_attachments`` инро ҳамчун ``ChoiceField`` истифода мебарад,
    # вале дар реестр набуд: frontend матни навъҳоро аз API гирифта наметавонист
    # ва маҷбур мешуд онҳоро hardcode кунад — маҳз ҳамон камбудие, ки ин модул
    # мебандад.
    "CRMAttachmentType": CRMAttachmentType,
}

#: Матни намоиши тоҷикӣ: номи enum -> {қимат: матн}.
#:
#: Ин ҶАДВАЛИ ТАРҶУМА аст, на рӯйхати қиматҳо. Калиди зиёдатӣ ба ҷавоб намеояд
#: (танҳо қиматҳои воқеии модел render мешаванд), калиди камбуд бошад ба label-и
#: англисии модел бармегардад.
LABELS: dict[str, dict[str, str]] = {
    "LeadStatus": {
        "new": "Нав",
        "assigned": "Таъиншуда",
        "contacted": "Тамос гирифта шуд",
        "qualified": "Тасдиқшуда",
        "unqualified": "Тасдиқнашуда",
        "converted": "Ба deal табдил ёфт",
        "lost": "Гумшуда",
        "archived": "Бойгонишуда",
    },
    "LeadPriority": {
        "low": "Паст",
        "normal": "Муқаррарӣ",
        "high": "Баланд",
        "urgent": "Таъҷилӣ",
    },
    "LeadTemperature": {
        "cold": "Сард",
        "warm": "Гарм",
        "hot": "Тафсон",
    },
    "PurchaseTimeline": {
        "immediate": "Фавран",
        "1_3_months": "1–3 моҳ",
        "3_6_months": "3–6 моҳ",
        "6_12_months": "6–12 моҳ",
        "over_year": "Зиёда аз як сол",
        "unknown": "Номаълум",
    },
    "FinancingType": {
        "cash": "Пули нақд",
        "installment": "Пардохти қисм-қисм",
        "mortgage": "Ипотека",
        "unknown": "Номаълум",
    },
    "OpportunityStatus": {
        "open": "Кушода",
        "won": "Бурд",
        "lost": "Бохт",
        "cancelled": "Бекоршуда",
        "archived": "Бойгонишуда",
    },
    "DiscountType": {
        "none": "Бе тахфиф",
        "percent": "Фоизӣ",
        "fixed": "Маблағи собит",
    },
    "InterestLevel": {
        "viewed": "Дида баромад",
        "interested": "Таваҷҷуҳ дорад",
        "shortlisted": "Дар рӯйхати кӯтоҳ",
        "preferred": "Интихоби афзалиятнок",
        "rejected": "Радшуда",
    },
    "ActivityStatus": {
        "planned": "Ба нақша гирифташуда",
        "in_progress": "Дар ҷараён",
        "completed": "Анҷомёфта",
        "cancelled": "Бекоршуда",
        "missed": "Аз даст рафта",
    },
    "ShowingStatus": {
        "scheduled": "Таъиншуда",
        "confirmed": "Тасдиқшуда",
        "completed": "Анҷомёфта",
        "cancelled": "Бекоршуда",
        "no_show": "Мизоҷ наомад",
        "rescheduled": "Вақташ кӯчонида шуд",
    },
    "ReservationStatus": {
        "draft": "Лоиҳа",
        "pending": "Дар интизори тасдиқ",
        "active": "Фаъол",
        "confirmed": "Тасдиқшуда",
        "expired": "Мӯҳлаташ гузашт",
        "cancelled": "Бекоршуда",
        "released": "Озод карда шуд",
        "converted_to_contract": "Ба шартнома табдил ёфт",
    },
    "ReservationType": {
        "soft_hold": "Банди муваққатӣ",
        "confirmed_reservation": "Банди тасдиқшуда",
    },
    "DepositStatus": {
        "not_required": "Талаб намешавад",
        "pending": "Дар интизори пардохт",
        "externally_confirmed": "Дар системаи берунӣ тасдиқ шуд",
        "waived": "Бахшида шуд",
    },
    "ContactType": {
        "person": "Шахси воқеӣ",
        "company": "Ташкилот",
    },
    "Gender": {
        "male": "Мард",
        "female": "Зан",
        "unspecified": "Нишон дода нашудааст",
    },
    "PreferredLanguage": {
        "tg": "Тоҷикӣ",
        "ru": "Русӣ",
        "en": "Англисӣ",
    },
    "CRMHistorySource": {
        "manual": "Дастӣ",
        "api": "API",
        "import": "Воридот",
        "automation": "Автоматизатсия",
        "bulk_update": "Навсозии оммавӣ",
        "conversion": "Конверсия",
        "showing": "Намоиши объект",
        "system": "Система",
    },
    "LeadSourceType": {
        "website": "Сомона",
        "phone": "Занги телефонӣ",
        "walk_in": "Ташрифи бевосита",
        "referral": "Тавсия",
        "social_media": "Шабакаҳои иҷтимоӣ",
        "advertising": "Реклама",
        "partner": "Шарик",
        "event": "Чорабинӣ",
        "import": "Воридот",
        "manual": "Дастӣ",
        "other": "Дигар",
    },
    "CRMAttachmentType": {
        "identity_reference": "Истиноди ҳуҷҷати шахсият",
        "customer_document": "Ҳуҷҷати муштарӣ",
        "application": "Ариза",
        "proposal": "Пешниҳод",
        "price_offer": "Пешниҳоди нарх",
        "reservation_form": "Варақаи банд",
        "photo": "Акс",
        "call_recording_reference": "Истиноди сабти занг",
        "other": "Дигар",
    },
}

#: Домени CRM -> номи enum-и ҲОЛАТи он.
#:
#: ``/meta/statuses/`` маҳз ҳамин харитаро render мекунад. Он аз ``/meta/enums/``
#: ҷудост, зеро UI-и ҷадвал ва filter-и ҳолат бояд бидонад, ки КАДОМ enum ба
#: кадом объект тааллуқ дорад — «ҳамаи enum-ҳо» ба ин савол ҷавоб намедиҳад.
STATUS_SETS: dict[str, str] = {
    "lead": "LeadStatus",
    "opportunity": "OpportunityStatus",
    "activity": "ActivityStatus",
    "showing": "ShowingStatus",
    "reservation": "ReservationStatus",
    "unit_interest": "InterestLevel",
}


def enum_items(name: str) -> list[dict[str, str]]:
    """Унсурҳои як enum дар шакли ``[{"value": ..., "label": ...}]``.

    Тартиб ҳамон тартиби эълони ``TextChoices`` аст (на алифбоӣ): маҳз он тартиби
    МАЪНОДОР аст — «нав -> тамос -> тасдиқ -> табдил» дар UI ҳамон гуна дида
    мешавад, ки дар қубури фурӯш.
    """
    choices = ENUMS[name].choices
    labels = LABELS.get(name, {})
    return [
        {"value": str(value), "label": labels.get(str(value)) or str(fallback)}
        for value, fallback in choices
    ]


def all_enums() -> dict[str, list[dict[str, str]]]:
    """Ҳамаи enum-ҳои реестр — ҷавоби ``/meta/enums/``."""
    return {name: enum_items(name) for name in ENUMS}


def status_sets() -> dict[str, list[dict[str, str]]]:
    """Ҳолатҳо аз рӯи домен — ҷавоби ``/meta/statuses/``."""
    return {domain: enum_items(name) for domain, name in STATUS_SETS.items()}
