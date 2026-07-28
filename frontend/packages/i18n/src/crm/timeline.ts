// Лентаи ягонаи рӯйдодҳои CRM (timeline).
//
// Рӯйхати `event_type` ВОҚЕӢ аст ва аз `backend/apps/crm/timeline.py` гирифта
// шудааст. Ду шакли ном вуҷуд дорад:
//   * коди устувори гузариш — `f"lead.{to_status}"`, `f"showing.{status}"` ва ғ.
//     (қиматҳо аз `TextChoices`-и моделҳо);
//   * коди захиравӣ — `<subject>.status_changed`, ки backing вақте медиҳад, ки
//     сатри таърих `to_status`-и холӣ дорад.
// Ҳарду шакл ин ҷо калид доранд, вагарна ленти корбар «lead.qualified»-и хом
// нишон медод.
//
// `summary`-и backend матни тоҷикии тайёр аст, вале он ТАНҲО фолбэк аст: барои
// ru/en маҳз ҳамин калидҳо истифода мешаванд.

import type { CrmNamespace } from "./types";

export const timeline: CrmNamespace = {
  tg: {
    // --- интерфейси лента ---
    "crm.timeline.title": "Таърихи муошират",
    "crm.timeline.empty": "Ҳанӯз ҳеҷ рӯйдод нест",
    "crm.timeline.emptyHint": "Рӯйдодҳо ҳангоми кор бо контакт худкор пайдо мешаванд.",
    "crm.timeline.loadMore": "Рӯйдодҳои қаблӣ",
    "crm.timeline.filterByType": "Навъи рӯйдод",
    "crm.timeline.filterByActor": "Иҷрокунанда",
    "crm.timeline.filterByPeriod": "Давра",
    "crm.timeline.allTypes": "Ҳама навъҳо",
    "crm.timeline.allActors": "Ҳама корбарон",
    "crm.timeline.actorSystem": "Система",
    "crm.timeline.actorUnknown": "Корбари номаълум",
    "crm.timeline.privateBadge": "Хусусӣ",
    "crm.timeline.unknownEvent": "Рӯйдоди номаълум",

    // --- объекти рӯйдод ---
    "crm.timeline.subject.contact": "Тамос",
    "crm.timeline.subject.lead": "Lead",
    "crm.timeline.subject.opportunity": "Deal",
    "crm.timeline.subject.unit_interest": "Таваҷҷуҳ ба объект",
    "crm.timeline.subject.activity": "Фаъолият",
    "crm.timeline.subject.note": "Ёддошт",
    "crm.timeline.subject.showing": "Намоиш",
    "crm.timeline.subject.reservation": "Банд",

    // --- контакт ---
    "crm.timeline.event.contact.created": "Тамос сохта шуд",
    "crm.timeline.event.contact.updated": "Тамос тағйир ёфт",

    // --- lead ---
    "crm.timeline.event.lead.created": "Lead сохта шуд",
    "crm.timeline.event.lead.status_changed": "Ҳолати lead тағйир ёфт",
    "crm.timeline.event.lead.new": "Lead ҳамчун нав қайд шуд",
    "crm.timeline.event.lead.assigned": "Lead ба иҷрокунанда таъин шуд",
    "crm.timeline.event.lead.contacted": "Бо lead тамос гирифта шуд",
    "crm.timeline.event.lead.qualified": "Lead тасдиқ шуд",
    "crm.timeline.event.lead.unqualified": "Lead номувофиқ эътироф шуд",
    "crm.timeline.event.lead.converted": "Lead ба deal табдил ёфт",
    "crm.timeline.event.lead.lost": "Lead гум шуд",
    "crm.timeline.event.lead.archived": "Lead ба бойгонӣ гузашт",

    // --- deal ---
    "crm.timeline.event.opportunity.created": "Deal сохта шуд",
    "crm.timeline.event.opportunity.stage_changed": "Марҳилаи deal тағйир ёфт",
    "crm.timeline.event.opportunity.open": "Deal аз нав кушода шуд",
    "crm.timeline.event.opportunity.won": "Deal бурда шуд",
    "crm.timeline.event.opportunity.lost": "Deal гум шуд",
    "crm.timeline.event.opportunity.cancelled": "Deal бекор шуд",
    "crm.timeline.event.opportunity.archived": "Deal ба бойгонӣ гузашт",

    // --- таваҷҷуҳ ба объект ---
    "crm.timeline.event.unit_interest.created": "Таваҷҷуҳ ба объект сабт шуд",
    "crm.timeline.event.unit_interest.changed": "Таваҷҷуҳ ба объект тағйир ёфт",
    "crm.timeline.event.unit_interest.made_primary": "Объект асосии deal шуд",
    "crm.timeline.event.unit_interest.unset_primary": "Объект дигар асосии deal нест",
    "crm.timeline.event.unit_interest.viewed": "Объект дида шуд",
    "crm.timeline.event.unit_interest.interested": "Ба объект таваҷҷуҳ пайдо шуд",
    "crm.timeline.event.unit_interest.shortlisted": "Объект ба рӯйхати кӯтоҳ дохил шуд",
    "crm.timeline.event.unit_interest.preferred": "Объект афзалиятнок шуд",
    "crm.timeline.event.unit_interest.rejected": "Объект рад карда шуд",

    // --- фаъолият ---
    "crm.timeline.event.activity.created": "Фаъолият сохта шуд",
    "crm.timeline.event.activity.status_changed": "Ҳолати фаъолият тағйир ёфт",
    "crm.timeline.event.activity.planned": "Фаъолият ба нақша гирифта шуд",
    "crm.timeline.event.activity.in_progress": "Фаъолият оғоз ёфт",
    "crm.timeline.event.activity.completed": "Фаъолият хотима ёфт",
    "crm.timeline.event.activity.cancelled": "Фаъолият бекор шуд",
    "crm.timeline.event.activity.missed": "Фаъолият аз даст рафт",

    // --- ёддошт ---
    "crm.timeline.event.note.created": "Ёддошт сохта шуд",
    "crm.timeline.event.note.revised": "Ёддошт таҳрир шуд",

    // --- намоиш ---
    "crm.timeline.event.showing.created": "Намоиш сохта шуд",
    "crm.timeline.event.showing.status_changed": "Ҳолати намоиш тағйир ёфт",
    "crm.timeline.event.showing.scheduled": "Намоиш таъин шуд",
    "crm.timeline.event.showing.confirmed": "Намоиш тасдиқ шуд",
    "crm.timeline.event.showing.completed": "Намоиш гузашт",
    "crm.timeline.event.showing.cancelled": "Намоиш бекор шуд",
    "crm.timeline.event.showing.no_show": "Муштарӣ ба намоиш наомад",
    "crm.timeline.event.showing.rescheduled": "Намоиш аз нав таъин шуд",

    // --- банд ---
    "crm.timeline.event.reservation.created": "Банд сохта шуд",
    "crm.timeline.event.reservation.status_changed": "Ҳолати банд тағйир ёфт",
    "crm.timeline.event.reservation.draft": "Банд ба лоиҳа баргардонида шуд",
    "crm.timeline.event.reservation.pending": "Банд интизори тасдиқ аст",
    "crm.timeline.event.reservation.active": "Банд фаъол шуд",
    "crm.timeline.event.reservation.confirmed": "Банд тасдиқ шуд",
    "crm.timeline.event.reservation.expired": "Мӯҳлати банд гузашт",
    "crm.timeline.event.reservation.cancelled": "Банд бекор шуд",
    "crm.timeline.event.reservation.released": "Банд озод карда шуд",
    "crm.timeline.event.reservation.converted_to_contract": "Банд ба шартнома табдил ёфт",
  },

  ru: {
    // --- интерфейс ленты ---
    "crm.timeline.title": "История взаимодействий",
    "crm.timeline.empty": "Событий пока нет",
    "crm.timeline.emptyHint": "События появляются автоматически по мере работы с контактом.",
    "crm.timeline.loadMore": "Более ранние события",
    "crm.timeline.filterByType": "Тип события",
    "crm.timeline.filterByActor": "Исполнитель",
    "crm.timeline.filterByPeriod": "Период",
    "crm.timeline.allTypes": "Все типы",
    "crm.timeline.allActors": "Все пользователи",
    "crm.timeline.actorSystem": "Система",
    "crm.timeline.actorUnknown": "Неизвестный пользователь",
    "crm.timeline.privateBadge": "Приватно",
    "crm.timeline.unknownEvent": "Неизвестное событие",

    // --- объект события ---
    "crm.timeline.subject.contact": "Контакт",
    "crm.timeline.subject.lead": "Лид",
    "crm.timeline.subject.opportunity": "Сделка",
    "crm.timeline.subject.unit_interest": "Интерес к объекту",
    "crm.timeline.subject.activity": "Активность",
    "crm.timeline.subject.note": "Заметка",
    "crm.timeline.subject.showing": "Показ",
    "crm.timeline.subject.reservation": "Бронь",

    // --- контакт ---
    "crm.timeline.event.contact.created": "Контакт создан",
    "crm.timeline.event.contact.updated": "Контакт изменён",

    // --- лид ---
    "crm.timeline.event.lead.created": "Лид создан",
    "crm.timeline.event.lead.status_changed": "Статус лида изменён",
    "crm.timeline.event.lead.new": "Лид отмечен как новый",
    "crm.timeline.event.lead.assigned": "Лид назначен исполнителю",
    "crm.timeline.event.lead.contacted": "С лидом связались",
    "crm.timeline.event.lead.qualified": "Лид квалифицирован",
    "crm.timeline.event.lead.unqualified": "Лид признан неподходящим",
    "crm.timeline.event.lead.converted": "Лид преобразован в сделку",
    "crm.timeline.event.lead.lost": "Лид потерян",
    "crm.timeline.event.lead.archived": "Лид отправлен в архив",

    // --- сделка ---
    "crm.timeline.event.opportunity.created": "Сделка создана",
    "crm.timeline.event.opportunity.stage_changed": "Стадия сделки изменена",
    "crm.timeline.event.opportunity.open": "Сделка открыта заново",
    "crm.timeline.event.opportunity.won": "Сделка выиграна",
    "crm.timeline.event.opportunity.lost": "Сделка проиграна",
    "crm.timeline.event.opportunity.cancelled": "Сделка отменена",
    "crm.timeline.event.opportunity.archived": "Сделка отправлена в архив",

    // --- интерес к объекту ---
    "crm.timeline.event.unit_interest.created": "Интерес к объекту зафиксирован",
    "crm.timeline.event.unit_interest.changed": "Интерес к объекту изменён",
    "crm.timeline.event.unit_interest.made_primary": "Объект стал основным в сделке",
    "crm.timeline.event.unit_interest.unset_primary": "Объект больше не основной в сделке",
    "crm.timeline.event.unit_interest.viewed": "Объект просмотрен",
    "crm.timeline.event.unit_interest.interested": "Появился интерес к объекту",
    "crm.timeline.event.unit_interest.shortlisted": "Объект добавлен в короткий список",
    "crm.timeline.event.unit_interest.preferred": "Объект стал предпочтительным",
    "crm.timeline.event.unit_interest.rejected": "Объект отклонён",

    // --- активность ---
    "crm.timeline.event.activity.created": "Активность создана",
    "crm.timeline.event.activity.status_changed": "Статус активности изменён",
    "crm.timeline.event.activity.planned": "Активность запланирована",
    "crm.timeline.event.activity.in_progress": "Активность начата",
    "crm.timeline.event.activity.completed": "Активность завершена",
    "crm.timeline.event.activity.cancelled": "Активность отменена",
    "crm.timeline.event.activity.missed": "Активность пропущена",

    // --- заметка ---
    "crm.timeline.event.note.created": "Заметка создана",
    "crm.timeline.event.note.revised": "Заметка отредактирована",

    // --- показ ---
    "crm.timeline.event.showing.created": "Показ создан",
    "crm.timeline.event.showing.status_changed": "Статус показа изменён",
    "crm.timeline.event.showing.scheduled": "Показ назначен",
    "crm.timeline.event.showing.confirmed": "Показ подтверждён",
    "crm.timeline.event.showing.completed": "Показ состоялся",
    "crm.timeline.event.showing.cancelled": "Показ отменён",
    "crm.timeline.event.showing.no_show": "Клиент не пришёл на показ",
    "crm.timeline.event.showing.rescheduled": "Показ перенесён",

    // --- бронь ---
    "crm.timeline.event.reservation.created": "Бронь создана",
    "crm.timeline.event.reservation.status_changed": "Статус брони изменён",
    "crm.timeline.event.reservation.draft": "Бронь возвращена в черновик",
    "crm.timeline.event.reservation.pending": "Бронь ожидает подтверждения",
    "crm.timeline.event.reservation.active": "Бронь активирована",
    "crm.timeline.event.reservation.confirmed": "Бронь подтверждена",
    "crm.timeline.event.reservation.expired": "Срок брони истёк",
    "crm.timeline.event.reservation.cancelled": "Бронь отменена",
    "crm.timeline.event.reservation.released": "Бронь освобождена",
    "crm.timeline.event.reservation.converted_to_contract": "Бронь преобразована в договор",
  },

  en: {
    // --- timeline UI ---
    "crm.timeline.title": "Interaction history",
    "crm.timeline.empty": "No events yet",
    "crm.timeline.emptyHint": "Events appear automatically as you work with the contact.",
    "crm.timeline.loadMore": "Earlier events",
    "crm.timeline.filterByType": "Event type",
    "crm.timeline.filterByActor": "Actor",
    "crm.timeline.filterByPeriod": "Period",
    "crm.timeline.allTypes": "All types",
    "crm.timeline.allActors": "All users",
    "crm.timeline.actorSystem": "System",
    "crm.timeline.actorUnknown": "Unknown user",
    "crm.timeline.privateBadge": "Private",
    "crm.timeline.unknownEvent": "Unknown event",

    // --- event subject ---
    "crm.timeline.subject.contact": "Contact",
    "crm.timeline.subject.lead": "Lead",
    "crm.timeline.subject.opportunity": "Deal",
    "crm.timeline.subject.unit_interest": "Unit interest",
    "crm.timeline.subject.activity": "Activity",
    "crm.timeline.subject.note": "Note",
    "crm.timeline.subject.showing": "Showing",
    "crm.timeline.subject.reservation": "Reservation",

    // --- contact ---
    "crm.timeline.event.contact.created": "Contact created",
    "crm.timeline.event.contact.updated": "Contact updated",

    // --- lead ---
    "crm.timeline.event.lead.created": "Lead created",
    "crm.timeline.event.lead.status_changed": "Lead status changed",
    "crm.timeline.event.lead.new": "Lead marked as new",
    "crm.timeline.event.lead.assigned": "Lead assigned to an owner",
    "crm.timeline.event.lead.contacted": "Lead was contacted",
    "crm.timeline.event.lead.qualified": "Lead qualified",
    "crm.timeline.event.lead.unqualified": "Lead marked unqualified",
    "crm.timeline.event.lead.converted": "Lead converted into a deal",
    "crm.timeline.event.lead.lost": "Lead lost",
    "crm.timeline.event.lead.archived": "Lead archived",

    // --- deal ---
    "crm.timeline.event.opportunity.created": "Deal created",
    "crm.timeline.event.opportunity.stage_changed": "Deal stage changed",
    "crm.timeline.event.opportunity.open": "Deal reopened",
    "crm.timeline.event.opportunity.won": "Deal won",
    "crm.timeline.event.opportunity.lost": "Deal lost",
    "crm.timeline.event.opportunity.cancelled": "Deal cancelled",
    "crm.timeline.event.opportunity.archived": "Deal archived",

    // --- unit interest ---
    "crm.timeline.event.unit_interest.created": "Unit interest recorded",
    "crm.timeline.event.unit_interest.changed": "Unit interest changed",
    "crm.timeline.event.unit_interest.made_primary": "Unit became the primary one of the deal",
    "crm.timeline.event.unit_interest.unset_primary":
      "Unit is no longer the primary one of the deal",
    "crm.timeline.event.unit_interest.viewed": "Unit viewed",
    "crm.timeline.event.unit_interest.interested": "Interest in the unit appeared",
    "crm.timeline.event.unit_interest.shortlisted": "Unit added to the shortlist",
    "crm.timeline.event.unit_interest.preferred": "Unit became preferred",
    "crm.timeline.event.unit_interest.rejected": "Unit rejected",

    // --- activity ---
    "crm.timeline.event.activity.created": "Activity created",
    "crm.timeline.event.activity.status_changed": "Activity status changed",
    "crm.timeline.event.activity.planned": "Activity planned",
    "crm.timeline.event.activity.in_progress": "Activity started",
    "crm.timeline.event.activity.completed": "Activity completed",
    "crm.timeline.event.activity.cancelled": "Activity cancelled",
    "crm.timeline.event.activity.missed": "Activity missed",

    // --- note ---
    "crm.timeline.event.note.created": "Note created",
    "crm.timeline.event.note.revised": "Note revised",

    // --- showing ---
    "crm.timeline.event.showing.created": "Showing created",
    "crm.timeline.event.showing.status_changed": "Showing status changed",
    "crm.timeline.event.showing.scheduled": "Showing scheduled",
    "crm.timeline.event.showing.confirmed": "Showing confirmed",
    "crm.timeline.event.showing.completed": "Showing completed",
    "crm.timeline.event.showing.cancelled": "Showing cancelled",
    "crm.timeline.event.showing.no_show": "The client did not show up",
    "crm.timeline.event.showing.rescheduled": "Showing rescheduled",

    // --- reservation ---
    "crm.timeline.event.reservation.created": "Reservation created",
    "crm.timeline.event.reservation.status_changed": "Reservation status changed",
    "crm.timeline.event.reservation.draft": "Reservation returned to draft",
    "crm.timeline.event.reservation.pending": "Reservation awaits confirmation",
    "crm.timeline.event.reservation.active": "Reservation activated",
    "crm.timeline.event.reservation.confirmed": "Reservation confirmed",
    "crm.timeline.event.reservation.expired": "Reservation expired",
    "crm.timeline.event.reservation.cancelled": "Reservation cancelled",
    "crm.timeline.event.reservation.released": "Reservation released",
    "crm.timeline.event.reservation.converted_to_contract": "Reservation converted into a contract",
  },
};
