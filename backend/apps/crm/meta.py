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
2. матни намоиш дар ҳар ЛОКАЛ (``LABELS``) — ``TextChoices``-и модел барқасд
   англисӣ аст, зеро он дар log, тестҳо ва export низ дида мешавад.

**Чаро ``LABELS`` локал дорад.** То ин ҷадвал ТАНҲО тоҷикӣ буд ва ҳеҷ ченаки
забон надошт: корбари русӣ ё англисӣ дар ТАМОМИ модули CRM «Нав / Таъиншуда /
Тамос гирифта шуд» мебинад. Frontend инро ислоҳ карда наметавонист — қоидаи
эълоншудаи `types/src/crm/common.ts` мегӯяд, ки enum-ҳои CRM маҳз аз
``/crm/meta/*`` меоянд ва дар клиент hardcode намешаванд. Яъне ягона ҷои ислоҳ
ҳамин ҷост.

**Шакли ҷадвал** ``{enum: {locale: {қимат: матн}}}`` аст — ҳамон СЕ қабати
``PUBLIC_FINISHING_LABELS``-и ``apps.properties.public_catalog`` (он ҷо номи
enum дар номи КОНСТАНТА аст, ин ҷо — дар калиди луғат, зеро реестр як ҷадвали
умумӣ дорад, на бисту як константа). Локали захира низ ҳамон ``tg``. Ҷамъ
кардани се забони ЯК enum дар як ҷой қасдан аст: ҳангоми илова кардани қимати
нав ҳар се тарҷума дар як экран дида мешаванд ва фаромӯш кардани яке душвор
мешавад.

Агар барои қимате матни локал набошад, тарҷумаи локали захира санҷида мешавад,
ва баъд label-и худи модел бармегардад — яъне қимати НАВ ҳатто фаромӯшшуда ҳам
ба frontend мерасад ва ноаён гум намешавад. Тест ин мувофиқатро бо
``Model.Status.choices`` мустақиман месанҷад.
"""

from __future__ import annotations

from typing import Any

from apps.common.locale import DEFAULT_LOCALE, LOCALES, normalize_locale, resolve_locale
from apps.properties.models import DiscountType
from apps.reservations.models import Reservation

from .attachment_models import CRMAttachmentType
from .models import (
    CRMActivity,
    CRMContact,
    CRMHistorySource,
    CRMPriority,
    DealStage,
    Lead,
    LeadSource,
    Opportunity,
    PropertyShowing,
    UnitInterest,
)

#: Забонҳое, ки ``LABELS`` тарҷума дорад — ҳамон забонҳои МАҲСУЛОТ.
#:
#: То ин мавҷ ин рӯйхат ин ҷо бо даст навишта мешуд ва эзоҳ мегуфт, ки онро аз
#: ``public_site.validators.ALLOWED_LOCALES`` ворид кардан хатост. Он далел
#: ДУРУСТ буд, вале хулосааш нодуруст: ``ALLOWED_LOCALES`` мегӯяд «сайти
#: маркетингӣ чиро пешниҳод мекунад» ва воқеан ба ҷадвали дохилии CRM рабте
#: надорад. Ҳалли дуруст на нусхаи сеюм, балки манбаи БОЛОӢ аст —
#: ``apps.common.locale.LOCALES`` («BuildHub бо кадом забонҳо гап мезанад»).
#: Ҷадвали барчаспи CRM бояд МАҲЗ ҳамон маҷмӯъро пӯшонад: забони нави маҳсулот
#: бе тарҷумаи CRM маънои надорад, ва ҳоло тест инро фавран мегирад.
LABEL_LOCALES: tuple[str, ...] = LOCALES

#: Локали захиравии барчасп — забони пешфарзи маҳсулот.
LABEL_FALLBACK_LOCALE = DEFAULT_LOCALE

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
    # *** ЧАРО МАРҲИЛАИ ҚУБУР ДАР РЕЕСТР АСТ ***
    #
    # ``DealStage`` луғати ПОЙГОҲ аст ва ширкат метавонад сатрҳои худро илова
    # кунад — вале 12 марҳилаи СИСТЕМАВӢ аз ``DealStage.Code`` меоянд ва
    # ``ensure_system_deal_stages`` номи онҳоро месохт:
    #
    #     "name": code.replace("_", " ").title()
    #
    # Яъне ҳар ширкат — тоҷикӣ, русӣ, фарқ надорад — қубури худро чунин
    # мебинад:
    #
    #     New · Contacted · Qualified · Needs Analysis · Unit Selection ·
    #     Showing · Negotiation · Reservation · Ready For Contract ·
    #     Won · Lost · Cancelled
    #
    # Дар стеки зинда чен шуд: `?locale=tg`, `?locale=ru` ва `?locale=en` ҳар
    # сеяш ҲАМОН рӯйхати англисиро медоданд, зеро матн дар сатри пойгоҳ
    # яхбаста буд.
    #
    # Ҳоло номи марҳилаи системавӣ дар пойгоҳ ХОЛӢ мемонад ва аз ҳамин ҷадвал
    # ҳал мешавад; сатре, ки ширкат ХУДАШ номашро иваз кардааст, ҳамон номро
    # нигоҳ медорад (ниг. ``DealStageSerializer.get_name``).
    "DealStageCode": DealStage.Code,
}

#: Матни намоиш: номи enum -> локал -> {қимат: матн}.
#:
#: Ин ҶАДВАЛИ ТАРҶУМА аст, на рӯйхати қиматҳо. Калиди зиёдатӣ ба ҷавоб намеояд
#: (танҳо қиматҳои воқеии модел render мешаванд), калиди камбуд бошад аввал ба
#: локали захира ва баъд ба label-и англисии модел бармегардад.
LABELS: dict[str, dict[str, dict[str, str]]] = {
    "LeadStatus": {
        "tg": {
            "new": "Нав",
            "assigned": "Таъиншуда",
            "contacted": "Тамос гирифта шуд",
            "qualified": "Тасдиқшуда",
            "unqualified": "Тасдиқнашуда",
            "converted": "Ба deal табдил ёфт",
            "lost": "Гумшуда",
            "archived": "Бойгонишуда",
        },
        "ru": {
            "new": "Новый",
            "assigned": "Назначен",
            "contacted": "Установлен контакт",
            "qualified": "Квалифицирован",
            "unqualified": "Не квалифицирован",
            "converted": "Конвертирован в сделку",
            "lost": "Потерян",
            "archived": "В архиве",
        },
        "en": {
            "new": "New",
            "assigned": "Assigned",
            "contacted": "Contacted",
            "qualified": "Qualified",
            "unqualified": "Unqualified",
            "converted": "Converted to deal",
            "lost": "Lost",
            "archived": "Archived",
        },
    },
    "LeadPriority": {
        "tg": {
            "low": "Паст",
            "normal": "Муқаррарӣ",
            "high": "Баланд",
            "urgent": "Таъҷилӣ",
        },
        "ru": {
            "low": "Низкий",
            "normal": "Обычный",
            "high": "Высокий",
            "urgent": "Срочный",
        },
        "en": {
            "low": "Low",
            "normal": "Normal",
            "high": "High",
            "urgent": "Urgent",
        },
    },
    "LeadTemperature": {
        "tg": {
            "cold": "Сард",
            "warm": "Гарм",
            "hot": "Тафсон",
        },
        "ru": {
            "cold": "Холодный",
            "warm": "Тёплый",
            "hot": "Горячий",
        },
        "en": {
            "cold": "Cold",
            "warm": "Warm",
            "hot": "Hot",
        },
    },
    "PurchaseTimeline": {
        "tg": {
            "immediate": "Фавран",
            "1_3_months": "1–3 моҳ",
            "3_6_months": "3–6 моҳ",
            "6_12_months": "6–12 моҳ",
            "over_year": "Зиёда аз як сол",
            "unknown": "Номаълум",
        },
        "ru": {
            "immediate": "Немедленно",
            "1_3_months": "1–3 месяца",
            "3_6_months": "3–6 месяцев",
            "6_12_months": "6–12 месяцев",
            "over_year": "Более года",
            "unknown": "Не определён",
        },
        "en": {
            "immediate": "Immediately",
            "1_3_months": "1–3 months",
            "3_6_months": "3–6 months",
            "6_12_months": "6–12 months",
            "over_year": "Over a year",
            "unknown": "Unknown",
        },
    },
    "FinancingType": {
        "tg": {
            "cash": "Пули нақд",
            "installment": "Пардохти қисм-қисм",
            "mortgage": "Ипотека",
            "unknown": "Номаълум",
        },
        "ru": {
            "cash": "Наличный расчёт",
            "installment": "Рассрочка",
            "mortgage": "Ипотека",
            "unknown": "Не определён",
        },
        "en": {
            "cash": "Cash",
            "installment": "Installment plan",
            "mortgage": "Mortgage",
            "unknown": "Unknown",
        },
    },
    "OpportunityStatus": {
        "tg": {
            "open": "Кушода",
            "won": "Бурд",
            "lost": "Бохт",
            "cancelled": "Бекоршуда",
            "archived": "Бойгонишуда",
        },
        "ru": {
            "open": "Открыта",
            "won": "Выиграна",
            "lost": "Проиграна",
            "cancelled": "Отменена",
            "archived": "В архиве",
        },
        "en": {
            "open": "Open",
            "won": "Won",
            "lost": "Lost",
            "cancelled": "Cancelled",
            "archived": "Archived",
        },
    },
    "DiscountType": {
        "tg": {
            "none": "Бе тахфиф",
            "percent": "Фоизӣ",
            "fixed": "Маблағи собит",
        },
        "ru": {
            "none": "Без скидки",
            "percent": "Процентная",
            "fixed": "Фиксированная сумма",
        },
        "en": {
            "none": "No discount",
            "percent": "Percentage",
            "fixed": "Fixed amount",
        },
    },
    "InterestLevel": {
        "tg": {
            "viewed": "Дида баромад",
            "interested": "Таваҷҷуҳ дорад",
            "shortlisted": "Дар рӯйхати кӯтоҳ",
            "preferred": "Интихоби афзалиятнок",
            "rejected": "Радшуда",
        },
        "ru": {
            "viewed": "Просмотрено",
            "interested": "Заинтересован",
            "shortlisted": "В коротком списке",
            "preferred": "Приоритетный выбор",
            "rejected": "Отклонено",
        },
        "en": {
            "viewed": "Viewed",
            "interested": "Interested",
            "shortlisted": "Shortlisted",
            "preferred": "Preferred choice",
            "rejected": "Rejected",
        },
    },
    "ActivityStatus": {
        "tg": {
            "planned": "Ба нақша гирифташуда",
            "in_progress": "Дар ҷараён",
            "completed": "Анҷомёфта",
            "cancelled": "Бекоршуда",
            "missed": "Аз даст рафта",
        },
        "ru": {
            "planned": "Запланировано",
            "in_progress": "В работе",
            "completed": "Завершено",
            "cancelled": "Отменено",
            "missed": "Пропущено",
        },
        "en": {
            "planned": "Planned",
            "in_progress": "In progress",
            "completed": "Completed",
            "cancelled": "Cancelled",
            "missed": "Missed",
        },
    },
    "ShowingStatus": {
        "tg": {
            "scheduled": "Таъиншуда",
            "confirmed": "Тасдиқшуда",
            "completed": "Анҷомёфта",
            "cancelled": "Бекоршуда",
            "no_show": "Мизоҷ наомад",
            "rescheduled": "Вақташ кӯчонида шуд",
        },
        "ru": {
            "scheduled": "Запланирован",
            "confirmed": "Подтверждён",
            "completed": "Проведён",
            "cancelled": "Отменён",
            "no_show": "Клиент не пришёл",
            "rescheduled": "Перенесён",
        },
        "en": {
            "scheduled": "Scheduled",
            "confirmed": "Confirmed",
            "completed": "Completed",
            "cancelled": "Cancelled",
            "no_show": "No-show",
            "rescheduled": "Rescheduled",
        },
    },
    "ReservationStatus": {
        "tg": {
            "draft": "Лоиҳа",
            "pending": "Дар интизори тасдиқ",
            "active": "Фаъол",
            "confirmed": "Тасдиқшуда",
            "expired": "Мӯҳлаташ гузашт",
            "cancelled": "Бекоршуда",
            "released": "Озод карда шуд",
            "converted_to_contract": "Ба шартнома табдил ёфт",
        },
        "ru": {
            "draft": "Черновик",
            "pending": "Ожидает подтверждения",
            "active": "Активна",
            "confirmed": "Подтверждена",
            "expired": "Срок истёк",
            "cancelled": "Отменена",
            "released": "Снята",
            "converted_to_contract": "Переведена в договор",
        },
        "en": {
            "draft": "Draft",
            "pending": "Pending confirmation",
            "active": "Active",
            "confirmed": "Confirmed",
            "expired": "Expired",
            "cancelled": "Cancelled",
            "released": "Released",
            "converted_to_contract": "Converted to contract",
        },
    },
    "ReservationType": {
        "tg": {
            "soft_hold": "Банди муваққатӣ",
            "confirmed_reservation": "Банди тасдиқшуда",
        },
        "ru": {
            "soft_hold": "Временная бронь",
            "confirmed_reservation": "Подтверждённая бронь",
        },
        "en": {
            "soft_hold": "Soft hold",
            "confirmed_reservation": "Confirmed reservation",
        },
    },
    "DepositStatus": {
        "tg": {
            "not_required": "Талаб намешавад",
            "pending": "Дар интизори пардохт",
            "externally_confirmed": "Дар системаи берунӣ тасдиқ шуд",
            "waived": "Бахшида шуд",
        },
        "ru": {
            "not_required": "Не требуется",
            "pending": "Ожидает оплаты",
            "externally_confirmed": "Подтверждён во внешней системе",
            "waived": "Отменён",
        },
        "en": {
            "not_required": "Not required",
            "pending": "Awaiting payment",
            "externally_confirmed": "Confirmed externally",
            "waived": "Waived",
        },
    },
    "ContactType": {
        "tg": {
            "person": "Шахси воқеӣ",
            "company": "Ташкилот",
        },
        "ru": {
            "person": "Физическое лицо",
            "company": "Организация",
        },
        "en": {
            "person": "Individual",
            "company": "Organization",
        },
    },
    "Gender": {
        "tg": {
            "male": "Мард",
            "female": "Зан",
            "unspecified": "Нишон дода нашудааст",
        },
        "ru": {
            "male": "Мужской",
            "female": "Женский",
            "unspecified": "Не указан",
        },
        "en": {
            "male": "Male",
            "female": "Female",
            "unspecified": "Not specified",
        },
    },
    "PreferredLanguage": {
        "tg": {
            "tg": "Тоҷикӣ",
            "ru": "Русӣ",
            "en": "Англисӣ",
        },
        "ru": {
            "tg": "Таджикский",
            "ru": "Русский",
            "en": "Английский",
        },
        "en": {
            "tg": "Tajik",
            "ru": "Russian",
            "en": "English",
        },
    },
    "CRMHistorySource": {
        "tg": {
            "manual": "Дастӣ",
            "api": "API",
            "import": "Воридот",
            "automation": "Автоматизатсия",
            "bulk_update": "Навсозии оммавӣ",
            "conversion": "Конверсия",
            "showing": "Намоиши объект",
            "system": "Система",
        },
        "ru": {
            "manual": "Вручную",
            "api": "API",
            "import": "Импорт",
            "automation": "Автоматизация",
            "bulk_update": "Массовое обновление",
            "conversion": "Конвертация",
            "showing": "Показ объекта",
            "system": "Система",
        },
        "en": {
            "manual": "Manual",
            "api": "API",
            "import": "Import",
            "automation": "Automation",
            "bulk_update": "Bulk update",
            "conversion": "Conversion",
            "showing": "Property showing",
            "system": "System",
        },
    },
    "LeadSourceType": {
        "tg": {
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
        "ru": {
            "website": "Сайт",
            "phone": "Телефонный звонок",
            "walk_in": "Визит в офис",
            "referral": "Рекомендация",
            "social_media": "Социальные сети",
            "advertising": "Реклама",
            "partner": "Партнёр",
            "event": "Мероприятие",
            "import": "Импорт",
            "manual": "Вручную",
            "other": "Другое",
        },
        "en": {
            "website": "Website",
            "phone": "Phone call",
            "walk_in": "Walk-in",
            "referral": "Referral",
            "social_media": "Social media",
            "advertising": "Advertising",
            "partner": "Partner",
            "event": "Event",
            "import": "Import",
            "manual": "Manual",
            "other": "Other",
        },
    },
    "CRMAttachmentType": {
        "tg": {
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
        "ru": {
            "identity_reference": "Ссылка на документ, удостоверяющий личность",
            "customer_document": "Документ клиента",
            "application": "Заявление",
            "proposal": "Коммерческое предложение",
            "price_offer": "Ценовое предложение",
            "reservation_form": "Бланк брони",
            "photo": "Фотография",
            "call_recording_reference": "Ссылка на запись звонка",
            "other": "Другое",
        },
        "en": {
            "identity_reference": "Identity document reference",
            "customer_document": "Customer document",
            "application": "Application",
            "proposal": "Proposal",
            "price_offer": "Price offer",
            "reservation_form": "Reservation form",
            "photo": "Photo",
            "call_recording_reference": "Call recording reference",
            "other": "Other",
        },
    },
    "DealStageCode": {
        "tg": {
            "new": "Нав",
            "contacted": "Тамос гирифта шуд",
            "qualified": "Тасдиқшуда",
            "needs_analysis": "Таҳлили эҳтиёҷ",
            "unit_selection": "Интихоби воҳид",
            "showing": "Намоиши объект",
            "negotiation": "Гуфтушунид",
            "reservation": "Банд кардан",
            "ready_for_contract": "Барои шартнома омода",
            "won": "Бурд",
            "lost": "Гумшуда",
            "cancelled": "Бекоршуда",
        },
        "ru": {
            "new": "Новая",
            "contacted": "Контакт установлен",
            "qualified": "Квалифицирована",
            "needs_analysis": "Анализ потребности",
            "unit_selection": "Подбор помещения",
            "showing": "Показ объекта",
            "negotiation": "Переговоры",
            "reservation": "Бронирование",
            "ready_for_contract": "Готова к договору",
            "won": "Выиграна",
            "lost": "Проиграна",
            "cancelled": "Отменена",
        },
        "en": {
            "new": "New",
            "contacted": "Contacted",
            "qualified": "Qualified",
            "needs_analysis": "Needs analysis",
            "unit_selection": "Unit selection",
            "showing": "Showing",
            "negotiation": "Negotiation",
            "reservation": "Reservation",
            "ready_for_contract": "Ready for contract",
            "won": "Won",
            "lost": "Lost",
            "cancelled": "Cancelled",
        },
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


# ``normalize_locale`` ва ``resolve_locale`` ин ҷо ТАЪРИФ намешаванд — онҳо аз
# ``apps.common.locale`` ворид ва аз нав содир мешаванд.
#
# Пеш аз ин мавҷ ҳарду нусхаи ХУДИ ин файл буданд ва занҷири онҳо як зинаи
# зиёдатӣ дошт: ``Accept-Language`` БОЛОТАР аз ``user.preferred_language``.
# Дар стенди зинда ин чунин рафтор дод — корбари ``preferred_language="tg"`` бо
# браузери ``en-US`` барчаспи ``"New"`` мегирифт, яъне танзимоти браузер
# интихоби ошкори худи корбарро бекор мекард. Сабаби пурраи бардоштани он дар
# docstring-и ``apps.common.locale`` навишта шудааст.
#
# Аз нав содир кардан (на танҳо ворид) қасдан аст: ``crm_meta.resolve_locale``
# аллакай дар ``views_dictionaries`` ва дар тестҳо ном бурда мешавад, ва ин ҷо
# ҳамон ном ҳамон маъноро дорад — танҳо ҷои таърифаш боло рафт.
__all__ = [
    "DEFAULT_LOCALE",
    "ENUMS",
    "LABELS",
    "LABEL_FALLBACK_LOCALE",
    "LABEL_LOCALES",
    "LOCALES",
    "STATUS_SETS",
    "all_enums",
    "enum_items",
    "deal_stage_name",
    "enum_label",
    "normalize_locale",
    "resolve_locale",
    "status_sets",
]


def enum_items(name: str, locale: str = LABEL_FALLBACK_LOCALE) -> list[dict[str, str]]:
    """Унсурҳои як enum дар шакли ``[{"value": ..., "label": ...}]``.

    Тартиб ҳамон тартиби эълони ``TextChoices`` аст (на алифбоӣ): маҳз он тартиби
    МАЪНОДОР аст — «нав -> тамос -> тасдиқ -> табдил» дар UI ҳамон гуна дида
    мешавад, ки дар қубури фурӯш. Локал ба ТАРТИБ ва ба маҷмӯи ``value``-ҳо
    ҳеҷ таъсир надорад — танҳо ``label`` иваз мешавад.

    Се зинаи матн (ҳамон қоидаи ``public_catalog._enum_label``): тарҷумаи
    локали дархостшуда -> тарҷумаи локали захира -> label-и англисии модел.
    Зинаи охирин кафолат медиҳад, ки қимати нави тарҷуманашуда ба ҷои сатри
    холӣ ҳадди ақал матни хондашаванда медиҳад.
    """
    choices = ENUMS[name].choices
    by_locale = LABELS.get(name, {})
    table = by_locale.get(locale, {})
    fallback = by_locale.get(LABEL_FALLBACK_LOCALE, {})
    return [
        {
            "value": str(value),
            "label": table.get(str(value)) or fallback.get(str(value)) or str(model_label),
        }
        for value, model_label in choices
    ]



def enum_label(name: str, value: str, locale: str = LABEL_FALLBACK_LOCALE) -> str:
    """Матни ЯК қимат — ҳамон се зинаи ``enum_items``, вале барои як унсур.

    Ба ``DealStageSerializer`` лозим аст: он барои як сатр матн мехоҳад ва
    сохтани тамоми рӯйхат барои гирифтани як элемент кори беҳуда мебуд.
    """
    by_locale = LABELS.get(name, {})
    label = by_locale.get(locale, {}).get(value) or by_locale.get(
        LABEL_FALLBACK_LOCALE, {}
    ).get(value)
    if label:
        return label
    for choice_value, model_label in ENUMS[name].choices:
        if str(choice_value) == value:
            return str(model_label)
    return value


def deal_stage_name(stage, locale: str = LABEL_FALLBACK_LOCALE) -> str:
    """Номи НАМОИШИИ як марҳилаи қубур — ЯГОНА ҷои ин қоида.

    Тартиб: номи ХУДИ ширкат -> ҷадвали барчасп барои локали дархост ->
    локали захира -> label-и англисии модел.

    *** ЧАРО ЯК ЁВАР, НА ЧОР НУСХА ***
    Номи марҳила аз чор ҷо ба корбар мерасад: луғати марҳилаҳо, сатри ҷадвали
    deal (``stage_name``), analytics-и қубур ва рӯйхати ``allowed-actions``.
    Марҳилаи системавӣ дар пойгоҳ номи ХОЛӢ дорад (ниг.
    ``ensure_system_deal_stages``), бинобар ин ҳар ҷои фаромӯшшуда на матни
    англисӣ, балки САТРИ ХОЛӢ медиҳад — камбудии аз аввалааш бадтар.
    """
    return stage.name or enum_label("DealStageCode", stage.code, locale)

def all_enums(locale: str = LABEL_FALLBACK_LOCALE) -> dict[str, list[dict[str, str]]]:
    """Ҳамаи enum-ҳои реестр — ҷавоби ``/meta/enums/``."""
    return {name: enum_items(name, locale) for name in ENUMS}


def status_sets(locale: str = LABEL_FALLBACK_LOCALE) -> dict[str, list[dict[str, str]]]:
    """Ҳолатҳо аз рӯи домен — ҷавоби ``/meta/statuses/``."""
    return {domain: enum_items(name, locale) for domain, name in STATUS_SETS.items()}
