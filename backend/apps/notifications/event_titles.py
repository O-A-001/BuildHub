"""Сарлавҳаи РӮЙДОД бо СЕ забон — барои сарҳади ПОЧТА.

*** ЧАРО ИН МОДУЛ ПАЙДО ШУД ***

``Notification.title`` матни ТАЙЁР аст: домен онро дар лаҳзаи ``notify()`` ба
сатр табдил дода, ба база менависад. Ҳар ду реестри манбаъ
``Mapping[str, str]``-и оддӣ мебошанд ва ченаки забон НАДОРАНД:

* ``apps.subscriptions.notifications.EVENT_TITLES`` — 10 рӯйдоди ``saas.*``;
* ``apps.finance.notifications.EVENT_LABELS`` — 14 рӯйдоди ``finance.*``.

``services_delivery._email_payload`` маҳз ҳамон ``title``-ро ҳамчун **Subject**
-и мактуб мегирад. Дар стенди зинда ин чунин рафтор дод (Mailpit, ҳамон сония
17:05:44, ҲАМОН гиранда бо ``preferred_language = "ru"``):

    қабати ҚОЛАБ (``templates.py``, се забон дорад)
      -> Subject: «BuildHub — счёт BINV-2026-000028»   (русӣ, ДУРУСТ)
    қабати EVENT_TITLES (сатри тайёр аз база)
      -> Subject: «Ҳисобномаи нав бароварда шуд»       (тоҷикӣ, НОДУРУСТ)

Яъне як шахс дар як лаҳза ду забон мегирифт. Барои муштарии русзабон
сарлавҳаи тоҷикӣ дар қуттии почта на нофаҳмии хурд, балки паёми умуман
нахондашаванда аст.

*** ЧАРО ТАРҶУМА АЗ РӮИ КОД АСТ, НА АЗ РӮИ МАТН ***

Docstring-и ``_email_payload`` роҳи дурустро аллакай номбар карда буд: «ҳар
домен бояд калиди рӯйдодро фиристад, на матни тайёрро». ``Notification.type``
маҳз ҳамон калид аст — он ҳеҷ гоҳ тарҷума нашудааст, канонӣ аст ва дар индекси
база меистад. Пас ин ҷо ҳеҷ сатри тайёр «тарҷума» намешавад (он матни вайрон
медод); балки аз рӯи КОД матни дурусти забони гиранда интихоб мегардад.

Ин ҳамон қароре мебошад, ки ду ҷои дигар аллакай қабул кардаанд:
``customer-portal``-и портал (``portalValue.ts::notificationTitle``) ва
кабинети корманд (``packages/i18n/src/notifications/events.ts``). Ҳар се як
рӯйхати рӯйдодро мебинанд ва матнашон АЙНАН як аст.

*** ЧАРО РЕЕСТРҲОИ МАНБАЪ ДАСТ НАХӮРДАНД ***

``EVENT_TITLES``/``EVENT_LABELS`` танҳо барои почта кор намекунанд — онҳо
``title``-и сабтшавандаро ҳам месозанд, ки API-и in-app бармегардонад ва
frontend аллакай аз рӯи ``type`` тарҷума мекунад. Иваз кардани сатри САБТШАВАНДА
маънои муҳоҷирати ҳамаи сатрҳои мавҷударо дошт ва ҳеҷ чизро беҳтар намекард.
Ин ҷо танҳо сарҳади ПОЧТА ислоҳ мешавад — ягона ҷое, ки матни тайёр ба одам
мерасад ва frontend дар байн нест.

*** РӮЙДОДИ БЕ ТАРҶУМА ***

``title_for`` ``None`` мегардонад ва даъваткунанда ``notification.title``-и
кӯҳнаро мегузорад. Ин ҚАСДАН аст: рӯйдодҳои доменӣ маълумоти сатрро ба сарлавҳа
медӯзанд («Ҳуҷҷат тасдиқ шуд: QA-DOC-1787220697 — Нақшаи ошёнаи 1») ва матни
статикӣ маҳз ҳамон номи ҳуҷҷатро ГУМ мекард. Сарлавҳаи тоҷикӣ бо номи ҳуҷҷат
аз сарлавҳаи англисии бе ном фоиданоктар аст.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Final

from apps.common.locale import DEFAULT_LOCALE, normalize_locale

__all__ = ["EVENT_TITLES_BY_LOCALE", "subject_for", "title_for"]


#: ``рамзи рӯйдод -> {локал -> сарлавҳа}``.
#:
#: Матни ``tg`` АЙНАН ҳамон сатрест, ки реестрҳои манбаъ доранд — вагарна ду
#: сарлавҳаи гуногун барои як рӯйдод пайдо мешуд (яке дар кабинет, дигаре дар
#: почта). Рӯзи илова шудани рӯйдоди нав ин ҷадвал бояд ҳамроҳаш калон шавад;
#: тест ``tests/test_notifications_event_titles.py`` фаромӯширо мегирад.
EVENT_TITLES_BY_LOCALE: Final[Mapping[str, Mapping[str, str]]] = {
    # --- Обуна ва биллинг (``subscriptions.notifications.EVENT_TITLES``) ---
    "saas.trial_ending": {
        "tg": "Мӯҳлати санҷишӣ ба охир мерасад",
        "ru": "Пробный период заканчивается",
        "en": "Your trial is ending",
    },
    "saas.trial_expired": {
        "tg": "Мӯҳлати санҷишӣ ба охир расид",
        "ru": "Пробный период завершён",
        "en": "Your trial has ended",
    },
    "saas.payment_due": {
        "tg": "Мӯҳлати пардохти обуна наздик аст",
        "ru": "Приближается срок оплаты подписки",
        "en": "Subscription payment is due soon",
    },
    "saas.payment_failed": {
        "tg": "Пардохти обуна анҷом наёфт",
        "ru": "Платёж по подписке не прошёл",
        "en": "Subscription payment failed",
    },
    "saas.plan_changed": {
        "tg": "Плани обуна иваз шуд",
        "ru": "Тарифный план изменён",
        "en": "Subscription plan changed",
    },
    "saas.limit_80": {
        "tg": "Ҳадди план ба 80% расид",
        "ru": "Достигнуто 80% лимита тарифа",
        "en": "Plan limit reached 80%",
    },
    "saas.limit_100": {
        "tg": "Ҳадди план пур шуд",
        "ru": "Лимит тарифа исчерпан",
        "en": "Plan limit reached",
    },
    "saas.company_suspended": {
        "tg": "Дастрасии ширкат боздошта шуд",
        "ru": "Доступ компании приостановлен",
        "en": "Company access suspended",
    },
    "saas.company_reactivated": {
        "tg": "Дастрасии ширкат барқарор шуд",
        "ru": "Доступ компании восстановлен",
        "en": "Company access restored",
    },
    "saas.invoice_issued": {
        "tg": "Ҳисобномаи нав бароварда шуд",
        "ru": "Выставлен новый счёт",
        "en": "A new invoice was issued",
    },
    # --- Молия (``finance.notifications.EVENT_LABELS``) ---
    "finance.budget.approval_required": {
        "tg": "Буҷет тасдиқ мехоҳад",
        "ru": "Бюджет требует согласования",
        "en": "Budget needs approval",
    },
    "finance.budget.approved": {
        "tg": "Буҷет тасдиқ шуд",
        "ru": "Бюджет согласован",
        "en": "Budget approved",
    },
    "finance.budget.rejected": {
        "tg": "Буҷет рад шуд",
        "ru": "Бюджет отклонён",
        "en": "Budget rejected",
    },
    "finance.budget.threshold_exceeded": {
        "tg": "Ҳадди буҷет гузашт",
        "ru": "Превышен порог бюджета",
        "en": "Budget threshold exceeded",
    },
    "finance.contract.approval_required": {
        "tg": "Шартнома тасдиқ мехоҳад",
        "ru": "Договор требует согласования",
        "en": "Contract needs approval",
    },
    "finance.contract.approved": {
        "tg": "Шартнома тасдиқ шуд",
        "ru": "Договор согласован",
        "en": "Contract approved",
    },
    "finance.invoice.approval_required": {
        "tg": "Ҳисобнома тасдиқ мехоҳад",
        "ru": "Счёт требует согласования",
        "en": "Invoice needs approval",
    },
    "finance.invoice.approved": {
        "tg": "Ҳисобнома тасдиқ шуд",
        "ru": "Счёт согласован",
        "en": "Invoice approved",
    },
    "finance.invoice.rejected": {
        "tg": "Ҳисобнома рад шуд",
        "ru": "Счёт отклонён",
        "en": "Invoice rejected",
    },
    "finance.invoice.overdue": {
        "tg": "Мӯҳлати пардохти ҳисобнома гузашт",
        "ru": "Просрочена оплата счёта",
        "en": "Invoice payment is overdue",
    },
    "finance.payment.recorded": {
        "tg": "Пардохт сабт шуд",
        "ru": "Платёж зарегистрирован",
        "en": "Payment recorded",
    },
    "finance.forecast.overrun": {
        "tg": "Пешбинии аз буҷет гузаштан",
        "ru": "Прогноз превышения бюджета",
        "en": "Forecast shows a budget overrun",
    },
    "finance.change_order.approval_required": {
        "tg": "Фармоиши тағйирот тасдиқ мехоҳад",
        "ru": "Изменение требует согласования",
        "en": "Change order needs approval",
    },
    "finance.change_order.approved": {
        "tg": "Фармоиши тағйирот тасдиқ шуд",
        "ru": "Изменение согласовано",
        "en": "Change order approved",
    },
    # --- Портали МУШТАРӢ (``portal.notifications.EVENT_TITLES``) -------------
    #
    # *** ЧАРО МАТНИ ``tg`` ИН ҶО АЗ ПОРТАЛ ФАРҚ МЕКУНАД ***
    # Луғати портал (``customerPortal.notifications.event.portal.*``) барои
    # панҷ рӯйдод матни МЕҲРУБОНТАРи харидорро интихоб кардааст («квартира» ба
    # ҷои «объект», «қабул» ба ҷои «супоридан»). Ин ҷо бошад матни АЙНАН ҳамон
    # реестри backend меистад, зеро ``subject_for`` маҳз бо ҳамин сатр шакли
    # сарлавҳаи сабтшударо мешиносад. Иваз кардани он ҷустуҷӯро мешикаст ва
    # ҳеҷ фоида намедод: забони ``tg`` аллакай дуруст аст.
    #
    # Фарқияти матни тоҷикӣ дар байни кабинет ва почта ҚАРЗи ошкор аст ва дар
    # ҳисоботи §14 сабт шудааст — ислоҳи он ду реестрро як кардан мехоҳад.
    "portal.contract.available": {
        "tg": "Шартнома дастрас шуд",
        "ru": "Договор стал доступен",
        "en": "A contract became available",
    },
    "portal.document.available": {
        "tg": "Ҳуҷҷати нав дастрас шуд",
        "ru": "Появился новый документ",
        "en": "A new document is available",
    },
    "portal.installment.due_soon": {
        "tg": "Муҳлати қист наздик аст",
        "ru": "Скоро срок платежа",
        "en": "An instalment is due soon",
    },
    "portal.installment.overdue": {
        "tg": "Муҳлати қист гузашт",
        "ru": "Срок платежа прошёл",
        "en": "An instalment is overdue",
    },
    "portal.payment.confirmed": {
        "tg": "Пардохт тасдиқ шуд",
        "ru": "Платёж подтверждён",
        "en": "Your payment was confirmed",
    },
    "portal.payment.rejected": {
        "tg": "Пардохт рад шуд",
        "ru": "Платёж отклонён",
        "en": "Your payment was rejected",
    },
    "portal.progress.updated": {
        "tg": "Пешрафти сохтмон нав шуд",
        "ru": "Обновился ход строительства",
        "en": "Construction progress was updated",
    },
    "portal.request.replied": {
        "tg": "Ба дархости шумо ҷавоб омад",
        "ru": "На ваше обращение ответили",
        "en": "Your request got a reply",
    },
    "portal.request.resolved": {
        "tg": "Дархости шумо ҳал шуд",
        "ru": "Ваше обращение решено",
        "en": "Your request was resolved",
    },
    "portal.handover.ready": {
        "tg": "Объект ба супоридан омода шуд",
        "ru": "Квартира готова к приёмке",
        "en": "The apartment is ready for handover",
    },
    "portal.handover.scheduled": {
        "tg": "Санаи супоридани объект таъин шуд",
        "ru": "Назначена дата приёмки квартиры",
        "en": "The apartment handover date is set",
    },
    "portal.warranty.updated": {
        "tg": "Ҳолати даъвои кафолатӣ нав шуд",
        "ru": "Ваше гарантийное обращение обновлено",
        "en": "Your warranty claim was updated",
    },
}


def title_for(event_type: str, locale: str) -> str | None:
    """Сарлавҳаи рӯйдод бо забони додашуда ё ``None``.

    ``None`` маънои «ин рӯйдод тарҷума надорад» дорад — даъваткунанда бояд
    ``notification.title``-и сабтшударо гузорад. Рамзи ношиноси забон ба
    ``DEFAULT_LOCALE`` меафтад (ҳамон қарордоди ``normalize_locale``): мактуб бо
    забони нодуруст аз мактуби НАФИРИСТОДА беҳтар аст.
    """
    texts = EVENT_TITLES_BY_LOCALE.get(event_type)
    if texts is None:
        return None
    code = normalize_locale(locale) or DEFAULT_LOCALE
    return texts.get(code) or texts.get(DEFAULT_LOCALE)


#: Ҷудокунандаи «нишона: тафсилот» дар ``finance.notifications._title``.
_DETAIL_SEPARATOR: Final[str] = ": "


def subject_for(event_type: str, stored_title: str, locale: str) -> str:
    """Сарлавҳаи мактуб: нишона ТАРҶУМА мешавад, тафсилот НИГОҲ дошта мешавад.

    *** ЧАРО ҶУСТУҶӮИ СОДДА КИФОЯ НЕСТ ***

    ``finance.notifications._title`` сарлавҳаро ҳамчун ``f"{label}: {subject}"``
    месозад:

        «Ҳисобнома тасдиқ мехоҳад: INV-2026-000123»

    Ҷустуҷӯи содда аз рӯи ``type`` ин сатрро ба «Invoice needs approval» иваз
    мекард ва РАҚАМИ ҳисобномаро ГУМ мекард — яъне тарҷума маълумоти кориро
    мекушт. Барои тасдиқкунандае, ки дар як рӯз даҳҳо чунин мактуб мегирад,
    сарлавҳаи бе рақам аз сарлавҳаи тоҷикӣ БАДТАР аст.

    Аз ин рӯ ин ҷо танҳо ПЕШОЯНДи шинос иваз мешавад:

        «Ҳисобнома тасдиқ мехоҳад: INV-2026-000123»
        -> «Счёт требует согласования: INV-2026-000123»

    ``subscriptions`` ва ``portal`` тафсилот намедӯзанд
    (``EVENT_TITLES.get(event, event)``), бинобар ин барои онҳо ин функсия
    ҳамон роҳи соддаро мегирад.

    Сатре, ки ба ҳеҷ шакли шинос рост намеояд, ДАСТ НАХӮРДА бармегардад: беҳтар
    аст сарлавҳаи тоҷикии пурра фиристода шавад, назар ба он ки матни бегона
    бурида шавад.
    """
    texts = EVENT_TITLES_BY_LOCALE.get(event_type)
    if texts is None:
        return stored_title
    code = normalize_locale(locale) or DEFAULT_LOCALE
    translated = texts.get(code) or texts.get(DEFAULT_LOCALE) or ""
    if not translated:
        return stored_title

    stored = stored_title or ""
    canonical = texts.get(DEFAULT_LOCALE) or ""

    # Шакли 1: сарлавҳа маҳз ҳамон нишона аст (``saas.*``, ``portal.*``).
    if stored == canonical or stored == "":
        return translated

    # Шакли 2: «нишона: тафсилот» (``finance.*``) — танҳо нишона иваз мешавад.
    prefix = canonical + _DETAIL_SEPARATOR
    if canonical and stored.startswith(prefix):
        return translated + _DETAIL_SEPARATOR + stored[len(prefix) :]

    # Шакли НОШИНОС: сатри домен даст нахӯрда мемонад.
    return stored
