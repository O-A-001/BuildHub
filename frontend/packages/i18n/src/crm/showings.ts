// Матнҳои домени "showings" — НАМОИШИ ОБЪЕКТ ба муштарӣ.
//
// Ҳамаи калидҳо префикси `crm.showings.` доранд (талаботи
// `__tests__/parity.test.ts`). Ҳолатҳо (`scheduled`, `confirmed`, ...) аз
// `/crm/meta/enums/` меоянд — дар ин файл ягон enum нест.
//
// *** ЧАРО ҶАДВАЛИ СЕСУТУНА ***
// Ҳамон сабабе, ки дар `./activities`: `tg`/`ru`/`en` бояд АЙНАН ҳамон маҷмӯи
// калидҳоро дошта бошанд, ва дар се объекти дастнавис як калиди фаромӯшшуда
// танҳо ҳангоми иҷрои тест маълум мешавад. Ин ҷо ҳар калид як бор навишта
// мешавад ва parity аз рӯи сохтор кафолат дода мешавад.
//
// ОГОҲИҲО (`warnings[]`) матни ТАЙЁРи серверро доранд, вале он ҳамеша тоҷикист.
// Барои корбари ru/en матн аз рӯи `code` аз ҳамин ҷо гирифта мешавад
// (`crm.showings.warning.<code>`), ва танҳо агар код номаълум бошад, матни
// сервер нишон дода мешавад.

import type { CrmNamespace } from "./types";

/** Як калид дар се забон: тоҷикӣ, русӣ, англисӣ. */
type CrmText = readonly [tg: string, ru: string, en: string];

/** Ҷадвалро ба се луғати ҳамвор мебарорад (parity аз рӯи сохтор). */
function fromTable(table: Readonly<Record<string, CrmText>>): CrmNamespace {
  const tg: Record<string, string> = {};
  const ru: Record<string, string> = {};
  const en: Record<string, string> = {};
  for (const [key, value] of Object.entries(table)) {
    const [inTajik, inRussian, inEnglish] = value;
    tg[key] = inTajik;
    ru[key] = inRussian;
    en[key] = inEnglish;
  }
  return { tg, ru, en };
}

export const showings: CrmNamespace = fromTable({
  // --- сарлавҳаҳо ------------------------------------------------------------
  "crm.showings.title": ["Намоишҳо", "Показы", "Showings"],
  "crm.showings.subtitle": [
    "Намоиши объектҳо ба муштариён",
    "Показы объектов клиентам",
    "Property showings for customers",
  ],
  "crm.showings.detailTitle": ["Намоиши объект", "Показ объекта", "Property showing"],
  "crm.showings.createTitle": ["Намоиши нав", "Новый показ", "New showing"],
  "crm.showings.createSubtitle": [
    "Намоиши нав ҳамеша дар ҳолати «таъиншуда» сохта мешавад",
    "Новый показ всегда создаётся в статусе «запланирован»",
    "A new showing is always created in the scheduled status",
  ],
  "crm.showings.listCaption": ["Рӯйхати намоишҳо", "Список показов", "List of showings"],
  "crm.showings.untitled": ["Бе объект", "Без объекта", "No unit"],

  // --- майдонҳо --------------------------------------------------------------
  "crm.showings.field.contact": ["Тамос", "Контакт", "Contact"],
  "crm.showings.field.unit": ["Объект", "Объект", "Unit"],
  "crm.showings.field.project": ["Лоиҳа", "Проект", "Project"],
  "crm.showings.field.lead": ["Lead", "Лид", "Lead"],
  "crm.showings.field.opportunity": ["Deal", "Сделка", "Deal"],
  "crm.showings.field.agent": ["Агент", "Агент", "Agent"],
  "crm.showings.field.scheduledStart": ["Оғоз", "Начало", "Start"],
  "crm.showings.field.scheduledEnd": ["Анҷом", "Окончание", "End"],
  "crm.showings.field.location": ["Ҷои вохӯрӣ", "Место встречи", "Meeting place"],
  "crm.showings.field.customerComment": [
    "Шарҳи муштарӣ",
    "Комментарий клиента",
    "Customer comment",
  ],
  "crm.showings.field.agentComment": ["Шарҳи агент", "Комментарий агента", "Agent comment"],
  "crm.showings.field.outcome": ["Натиҷа", "Результат", "Outcome"],
  "crm.showings.field.nextStep": ["Қадами навбатӣ", "Следующий шаг", "Next step"],
  "crm.showings.field.status": ["Ҳолат", "Статус", "Status"],
  "crm.showings.field.createdAt": ["Санаи сохт", "Дата создания", "Created"],
  "crm.showings.field.createdBy": ["Сохт", "Создал", "Created by"],
  "crm.showings.field.updatedAt": ["Санаи навсозӣ", "Дата обновления", "Updated"],
  "crm.showings.field.reminderSentAt": [
    "Огоҳинома фиристода шуд",
    "Напоминание отправлено",
    "Reminder sent",
  ],
  "crm.showings.field.schedule": ["Вақт", "Время", "Schedule"],
  "crm.showings.field.reason": ["Сабаб", "Причина", "Reason"],

  // --- матни ёрирасон --------------------------------------------------------
  "crm.showings.help.contact": [
    "Муштарӣ ҳатмист — намоиши бе муштарӣ маъно надорад",
    "Клиент обязателен — показ без клиента не имеет смысла",
    "The customer is required — a showing without one is meaningless",
  ],
  "crm.showings.help.unit": [
    "Объекти нишондодашуда; объекти бойгонӣшуда ҳеҷ гоҳ иҷозат намешавад",
    "Показываемый объект; архивный объект не разрешён никогда",
    "The unit being shown; an archived unit is never allowed",
  ],
  "crm.showings.help.agent": [
    "Агар холӣ монад, намоиш бе агенти масъул мемонад",
    "Если оставить пустым, показ останется без ответственного агента",
    "Leave empty to create the showing without a responsible agent",
  ],
  "crm.showings.help.schedule": [
    "Вақти анҷом бояд аз вақти оғоз дертар бошад",
    "Время окончания должно быть позже времени начала",
    "The end time must be later than the start time",
  ],
  "crm.showings.help.location": [
    "Ҷои воқеии вохӯрӣ бо муштарӣ — метавонад аз суроғаи объект фарқ кунад",
    "Реальное место встречи с клиентом — может отличаться от адреса объекта",
    "The actual meeting place, which may differ from the unit address",
  ],
  "crm.showings.help.customerComment": [
    "Он чизе, ки худи муштарӣ гуфт",
    "То, что сказал сам клиент",
    "What the customer said",
  ],
  "crm.showings.help.agentComment": [
    "Мушоҳидаи агент — барои даста, на барои муштарӣ",
    "Наблюдение агента — для команды, а не для клиента",
    "The agent observation, meant for the team and not the customer",
  ],
  "crm.showings.help.outcome": [
    "Натиҷа ҳатмист — талаботи марҳилаи deal маҳз ба он такя мекунад",
    "Результат обязателен — на него опирается требование этапа сделки",
    "The outcome is required — the deal stage requirement relies on it",
  ],
  "crm.showings.help.nextStep": [
    "Қадами навбатӣ бо ҳамин муштарӣ",
    "Следующий шаг с этим клиентом",
    "The next step with this customer",
  ],
  "crm.showings.help.reason": [
    "Сабаб дар таърихи намоиш сабт мешавад",
    "Причина сохраняется в истории показа",
    "The reason is stored in the showing history",
  ],

  // --- амалҳо ----------------------------------------------------------------
  "crm.showings.action.create": ["Намоиши нав", "Новый показ", "New showing"],
  "crm.showings.action.update": ["Таҳрир", "Изменить", "Edit"],
  "crm.showings.action.confirm": ["Тасдиқ кардан", "Подтвердить", "Confirm"],
  "crm.showings.action.complete": ["Анҷом додан", "Завершить", "Complete"],
  "crm.showings.action.cancel": ["Бекор кардан", "Отменить", "Cancel"],
  "crm.showings.action.reschedule": ["Вақти нав", "Перенести", "Reschedule"],
  "crm.showings.action.markNoShow": ["Мизоҷ наомад", "Клиент не пришёл", "Mark no-show"],
  "crm.showings.action.view": ["Кушодан", "Открыть", "Open"],

  // --- диалогҳо --------------------------------------------------------------
  "crm.showings.dialog.confirmTitle": [
    "Тасдиқи намоиш",
    "Подтверждение показа",
    "Confirm the showing",
  ],
  "crm.showings.dialog.confirmHint": [
    "Муштарӣ омаданашро тасдиқ кард; сабаб ихтиёрӣ аст",
    "Клиент подтвердил визит; причина необязательна",
    "The customer confirmed the visit; the reason is optional",
  ],
  "crm.showings.dialog.completeTitle": [
    "Анҷоми намоиш",
    "Завершение показа",
    "Complete the showing",
  ],
  "crm.showings.dialog.completeHint": [
    "Натиҷаро нависед — бе он сервер дархостро қабул намекунад",
    "Укажите результат — без него сервер не примет запрос",
    "Enter the outcome — the server rejects the request without it",
  ],
  "crm.showings.dialog.cancelTitle": ["Бекоркунии намоиш", "Отмена показа", "Cancel the showing"],
  "crm.showings.dialog.cancelHint": [
    "Сабаб ҳатмист ва дар таърих мемонад",
    "Причина обязательна и останется в истории",
    "The reason is required and stays in the history",
  ],
  // Ҳамон сабаби `crm.activities.dialog.cancelConfirm`: матни тугмаи тасдиқ
  // набояд бо матни тугмаи «пӯшидан» якхела бошад.
  "crm.showings.dialog.cancelConfirm": [
    "Намоишро бекор кардан",
    "Отменить показ",
    "Cancel the showing",
  ],
  "crm.showings.dialog.rescheduleTitle": ["Таъини вақти нав", "Перенос времени", "Reschedule"],
  "crm.showings.dialog.rescheduleHint": [
    "Намоиши «мизоҷ наомад» низ бо ҳамин амал вақти нав мегирад",
    "Показ со статусом «клиент не пришёл» тоже получает новое время этим действием",
    "A no-show can also get a new time with this action",
  ],
  "crm.showings.dialog.noShowTitle": [
    "Мизоҷ наомад",
    "Клиент не пришёл",
    "Customer did not show up",
  ],
  "crm.showings.dialog.noShowHint": [
    "Сабаб ҳатмист — маҳз он ба ҳисоботи интизомии даста меафтад",
    "Причина обязательна — именно она попадает в дисциплинарную отчётность",
    "The reason is required — it is what the team discipline report relies on",
  ],

  // --- огоҳиҳо ---------------------------------------------------------------
  "crm.showings.warning.title": [
    "Амал иҷро шуд, вале бо огоҳӣ",
    "Действие выполнено, но с предупреждением",
    "The action succeeded with a warning",
  ],
  "crm.showings.warning.unit_closed": [
    "Объект аз бозор баромадааст — намоиш ҳамчун намуна сабт шуд.",
    "Объект снят с продажи — показ записан как демонстрационный.",
    "The unit is off the market — the showing was recorded as a sample viewing.",
  ],
  "crm.showings.warning.agent_schedule_overlap": [
    "Ҷадвали агент дар ин фосила бо намоиши дигар мепӯшад.",
    "Расписание агента в этом промежутке пересекается с другим показом.",
    "The agent schedule overlaps another showing in this time range.",
  ],
  "crm.showings.warning.unit_interest_not_created": [
    "Сатри таваҷҷуҳи объект сохта нашуд — худи намоиш нигоҳ дошта шуд.",
    "Запись об интересе к объекту не создана — сам показ сохранён.",
    "The unit interest row was not created; the showing itself was saved.",
  ],
  "crm.showings.warning.unknown": [
    "Огоҳии номаълум аз сервер",
    "Неизвестное предупреждение от сервера",
    "Unknown warning from the server",
  ],

  // --- парчамҳои дархост -----------------------------------------------------
  "crm.showings.strict": [
    "Бархӯрди ҷадвалро манъ кардан",
    "Запретить пересечение в расписании",
    "Reject schedule overlaps",
  ],
  "crm.showings.strictHelp": [
    "Пешфарз бархӯрд ОГОҲӢ аст: агенти саҳроӣ вохӯриҳои пайиҳам таъин мекунад. Ин қуттӣ онро ба хатои сахт табдил медиҳад.",
    "По умолчанию пересечение — предупреждение: агент в полях назначает встречи подряд. Этот флажок превращает его в жёсткую ошибку.",
    "By default an overlap is only a warning, because field agents book back-to-back visits. This checkbox turns it into a hard error.",
  ],
  "crm.showings.force": [
    "Объекти аз бозор баромадаро нишон додан",
    "Показать объект, снятый с продажи",
    "Show a unit that is off the market",
  ],
  "crm.showings.forceHelp": [
    "Объекти фурӯхта ё бекоршуда ҳамчун НАМУНА нишон дода мешавад. Объекти бойгонӣ ҳеҷ гоҳ иҷозат намешавад.",
    "Проданный или отменённый объект показывается как ОБРАЗЕЦ. Архивный объект не разрешён никогда.",
    "A sold or cancelled unit is shown as a SAMPLE. An archived unit is never allowed.",
  ],

  // --- нишонаҳо ва ҳолати холӣ ----------------------------------------------
  "crm.showings.badge.upcoming": ["Пешистода", "Предстоит", "Upcoming"],
  "crm.showings.empty.title": ["Ҳанӯз намоиш нест", "Показов пока нет", "No showings yet"],
  "crm.showings.empty.hint": [
    "Намоиши аввалро таъин кунед — тамос, объект ва вақтро интихоб кунед.",
    "Назначьте первый показ — выберите контакт, объект и время.",
    "Schedule the first showing — pick a contact, a unit and a time.",
  ],
  "crm.showings.empty.filteredTitle": [
    "Бо ин филтрҳо чизе ёфт нашуд",
    "По этим фильтрам ничего не найдено",
    "Nothing matches these filters",
  ],
  "crm.showings.empty.filteredHint": [
    "Филтрҳоро суст кунед ё давраи дигарро интихоб кунед.",
    "Ослабьте фильтры или выберите другой период.",
    "Relax the filters or pick another period.",
  ],

  // --- филтрҳо ---------------------------------------------------------------
  "crm.showings.filter.status": ["Ҳолат", "Статус", "Status"],
  "crm.showings.filter.agent": ["Агент", "Агент", "Agent"],
  "crm.showings.filter.project": ["Лоиҳа", "Проект", "Project"],
  "crm.showings.filter.unit": ["Объект", "Объект", "Unit"],
  "crm.showings.filter.contact": ["Тамос", "Контакт", "Contact"],
  "crm.showings.filter.lead": ["Lead", "Лид", "Lead"],
  "crm.showings.filter.opportunity": ["Deal", "Сделка", "Deal"],
  "crm.showings.filter.upcoming": ["Танҳо пешистода", "Только предстоящие", "Upcoming only"],
  "crm.showings.filter.dateFrom": ["Аз сана", "С даты", "From date"],
  "crm.showings.filter.dateTo": ["То сана", "По дату", "To date"],

  // --- натиҷаи амал ----------------------------------------------------------
  "crm.showings.result.created": ["Намоиш таъин шуд", "Показ назначен", "Showing scheduled"],
  "crm.showings.result.updated": ["Намоиш навсозӣ шуд", "Показ обновлён", "Showing updated"],
  "crm.showings.result.confirmed": ["Намоиш тасдиқ шуд", "Показ подтверждён", "Showing confirmed"],
  "crm.showings.result.completed": ["Намоиш анҷом ёфт", "Показ завершён", "Showing completed"],
  "crm.showings.result.cancelled": ["Намоиш бекор шуд", "Показ отменён", "Showing cancelled"],
  "crm.showings.result.rescheduled": [
    "Вақти нав таъин шуд",
    "Время перенесено",
    "Showing rescheduled",
  ],
  "crm.showings.result.noShow": [
    "Қайд шуд: мизоҷ наомад",
    "Отмечено: клиент не пришёл",
    "Recorded as a no-show",
  ],

  // --- хатоҳои маҳаллии форма ------------------------------------------------
  "crm.showings.error.contactRequired": [
    "Тамосро интихоб кунед",
    "Выберите контакт",
    "Choose a contact",
  ],
  "crm.showings.error.unitRequired": ["Объектро интихоб кунед", "Выберите объект", "Choose a unit"],
  "crm.showings.error.scheduleRequired": [
    "Ҳарду вақт — оғоз ва анҷом — лозиманд",
    "Нужны оба времени — начало и окончание",
    "Both the start and the end time are required",
  ],
  "crm.showings.error.endBeforeStart": [
    "Вақти анҷом бояд аз вақти оғоз дертар бошад",
    "Время окончания должно быть позже начала",
    "The end time must be later than the start",
  ],
  "crm.showings.error.outcomeRequired": [
    "Натиҷаро нависед",
    "Укажите результат",
    "Enter the outcome",
  ],
  "crm.showings.error.reasonRequired": ["Сабабро нависед", "Укажите причину", "Enter the reason"],

  // --- таърих ----------------------------------------------------------------
  "crm.showings.history.title": ["Таърихи ҳолат", "История статусов", "Status history"],
  "crm.showings.history.empty": [
    "Ҳанӯз гузариши ҳолат нест",
    "Переходов статуса пока нет",
    "No status transitions yet",
  ],
  "crm.showings.history.emptyHint": [
    "Ҳар тасдиқ, анҷом ё бекоркунӣ дар ин ҷо сабт мешавад.",
    "Каждое подтверждение, завершение или отмена попадёт сюда.",
    "Every confirmation, completion or cancellation is recorded here.",
  ],
  "crm.showings.history.from": ["Аз ҳолат", "Из статуса", "From status"],
  "crm.showings.history.to": ["Ба ҳолат", "В статус", "To status"],
  "crm.showings.history.source": ["Манбаъ", "Источник", "Source"],
  "crm.showings.history.actor": ["Иҷрокунанда", "Кто изменил", "Changed by"],

  // --- таваҷҷуҳ ба объект ----------------------------------------------------
  "crm.showings.interest.notice": [
    "Ҳангоми пайвасти намоиш ба deal сатри таваҷҷуҳ ба объект ХУДКОР сохта мешавад.",
    "При привязке показа к сделке запись об интересе к объекту создаётся АВТОМАТИЧЕСКИ.",
    "Linking a showing to a deal creates the unit interest row AUTOMATICALLY.",
  ],
});
