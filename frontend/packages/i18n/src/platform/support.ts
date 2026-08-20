// Сессияҳои дастгирӣ (§19).
//
// *** ЧАРО ИН ЛУҒАТ ТАНҲО «НОМИ МАЙДОН» НЕСТ ***
// Ҳар экрани ин бахш бояд ДУ чизро ошкоро гӯяд: сессия дар журнал сабт
// мешавад ва пешфарз танҳо-хониш аст. Ин на «матни ёрирасон», балки
// қисми модели амниятист: оператор бояд пеш аз зер кардани тугма бидонад,
// ки амали ӯ ном дорад ва мӯҳлат дорад.

import type { PlatformNamespace } from "./types";

export const support: PlatformNamespace = {
  tg: {
    "platform.support.title": "Сессияҳои дастгирӣ",
    "platform.support.subtitle":
      "Вуруд ба ҳисоби муштарӣ барои ҳалли масъала. Ҳар сессия сабт мешавад.",

    // --- огоҳии доимӣ ---
    "platform.support.notice":
      "Сессияи дастгирӣ калиди ҳисоби БЕГОНА аст. Кушодан, ҳар дархост ва бастани он дар журнали доимӣ сабт мешаванд.",
    "platform.support.readOnlyNotice":
      "Пешфарз «танҳо хондан» фаъол аст. Навиштан иҷозати алоҳида талаб мекунад.",

    // --- форма ---
    "platform.support.form.title": "Кушодани сессия",
    // Ҳарду майдон интихобгар шуданд — «(UUID)» аз ном бардошта шуд, зеро
    // оператор дигар рамзро дастӣ намедарорад.
    "platform.support.form.company": "Ширкат",
    "platform.support.form.targetUser": "Корбари ҳадаф",
    "platform.support.form.targetUserHint":
      "Аввал ширкатро интихоб кунед — рӯйхати корбарони он ҳамин ҷо пайдо мешавад.",
    "platform.support.form.targetUserEmpty": "Ин ширкат ягон корбар надорад.",
    // Placeholder-и ҶУДО: интихобгари корбар набояд «ширкатро интихоб кунед»
    // гӯяд — ин маҳз ҳамон матни нодурустест, ки смоки зинда ошкор кард.
    "platform.support.form.targetUserSelect": "— корбарро интихоб кунед —",
    "platform.support.form.reason": "Сабаб",
    "platform.support.form.reasonHint": "Рақами тикет ё тавсифи кӯтоҳи масъала.",
    "platform.support.form.consentRef": "Истиноди розигӣ",
    "platform.support.form.consentRefHint":
      "Ихтиёрӣ, вале тавсияшаванда: ягона далели «муштарӣ худаш хоҳиш кард».",
    "platform.support.form.readOnly": "Танҳо хондан",
    "platform.support.form.ttl": "Мӯҳлат (дақиқа)",
    "platform.support.form.ttlHint": "Аз 1 то 60. Пешфарз 30.",
    "platform.support.form.submit": "Кушодани сессия",
    "platform.support.form.submitting": "Кушода истодааст…",
    "platform.support.form.success": "Сессия кушода шуд ва дар журнал сабт гардид.",

    // --- рӯйхат ---
    "platform.support.column.company": "Ширкат",
    "platform.support.column.actor": "Оператор",
    "platform.support.column.targetUser": "Корбари ҳадаф",
    "platform.support.column.reason": "Сабаб",
    "platform.support.column.mode": "Реҷа",
    "platform.support.column.expiresAt": "Мӯҳлат то",
    "platform.support.column.state": "Ҳолат",
    "platform.support.column.createdAt": "Кушода шуд",

    "platform.support.mode.readOnly": "Танҳо хондан",
    "platform.support.mode.readWrite": "Хондан ва навиштан",
    "platform.support.state.live": "Фаъол",
    "platform.support.state.ended": "Баста шуд",
    "platform.support.state.expired": "Мӯҳлат гузашт",

    "platform.support.filter.liveOnly": "Танҳо фаъол",
    "platform.support.action.end": "Бастани сессия",
    "platform.support.action.endDenied":
      "Сессияро танҳо операторе мебандад, ки онро кушод — ё super admin.",
    "platform.support.action.ending": "Баста истодааст…",
    "platform.support.endSuccess": "Сессия баста шуд.",
  },

  ru: {
    "platform.support.title": "Сессии поддержки",
    "platform.support.subtitle":
      "Вход в аккаунт клиента для решения проблемы. Каждая сессия записывается.",

    "platform.support.notice":
      "Сессия поддержки — это ключ к ЧУЖОМУ аккаунту. Открытие, каждый запрос и закрытие записываются в постоянный журнал.",
    "platform.support.readOnlyNotice":
      "По умолчанию включён режим «только чтение». Запись требует отдельного права.",

    "platform.support.form.title": "Открыть сессию",
    "platform.support.form.company": "Компания",
    "platform.support.form.targetUser": "Целевой пользователь",
    "platform.support.form.targetUserHint":
      "Сначала выберите компанию — список её пользователей появится здесь.",
    "platform.support.form.targetUserEmpty": "У этой компании нет пользователей.",
    "platform.support.form.targetUserSelect": "— выберите пользователя —",
    "platform.support.form.reason": "Причина",
    "platform.support.form.reasonHint": "Номер тикета или краткое описание проблемы.",
    "platform.support.form.consentRef": "Ссылка на согласие",
    "platform.support.form.consentRefHint":
      "Необязательно, но желательно: единственное доказательство, что клиент сам попросил.",
    "platform.support.form.readOnly": "Только чтение",
    "platform.support.form.ttl": "Срок (минут)",
    "platform.support.form.ttlHint": "От 1 до 60. По умолчанию 30.",
    "platform.support.form.submit": "Открыть сессию",
    "platform.support.form.submitting": "Открывается…",
    "platform.support.form.success": "Сессия открыта и записана в журнал.",

    "platform.support.column.company": "Компания",
    "platform.support.column.actor": "Оператор",
    "platform.support.column.targetUser": "Целевой пользователь",
    "platform.support.column.reason": "Причина",
    "platform.support.column.mode": "Режим",
    "platform.support.column.expiresAt": "Действует до",
    "platform.support.column.state": "Состояние",
    "platform.support.column.createdAt": "Открыта",

    "platform.support.mode.readOnly": "Только чтение",
    "platform.support.mode.readWrite": "Чтение и запись",
    "platform.support.state.live": "Активна",
    "platform.support.state.ended": "Закрыта",
    "platform.support.state.expired": "Истекла",

    "platform.support.filter.liveOnly": "Только активные",
    "platform.support.action.end": "Закрыть сессию",
    "platform.support.action.endDenied":
      "Сессию закрывает только открывший её оператор — или super admin.",
    "platform.support.action.ending": "Закрывается…",
    "platform.support.endSuccess": "Сессия закрыта.",
  },

  en: {
    "platform.support.title": "Support sessions",
    "platform.support.subtitle":
      "Signing in as a customer to resolve an issue. Every session is recorded.",

    "platform.support.notice":
      "A support session is a key to SOMEONE ELSE's account. Opening it, every request and closing it are written to a permanent log.",
    "platform.support.readOnlyNotice":
      "Read-only is enabled by default. Writing requires a separate permission.",

    "platform.support.form.title": "Open a session",
    "platform.support.form.company": "Company",
    "platform.support.form.targetUser": "Target user",
    "platform.support.form.targetUserHint":
      "Pick the company first — its users appear here.",
    "platform.support.form.targetUserEmpty": "This company has no users.",
    "platform.support.form.targetUserSelect": "— select a user —",
    "platform.support.form.reason": "Reason",
    "platform.support.form.reasonHint": "Ticket number or a short description of the issue.",
    "platform.support.form.consentRef": "Consent reference",
    "platform.support.form.consentRefHint":
      "Optional but recommended: the only evidence that the customer asked for it.",
    "platform.support.form.readOnly": "Read-only",
    "platform.support.form.ttl": "Duration (minutes)",
    "platform.support.form.ttlHint": "From 1 to 60. Defaults to 30.",
    "platform.support.form.submit": "Open session",
    "platform.support.form.submitting": "Opening…",
    "platform.support.form.success": "The session was opened and written to the log.",

    "platform.support.column.company": "Company",
    "platform.support.column.actor": "Operator",
    "platform.support.column.targetUser": "Target user",
    "platform.support.column.reason": "Reason",
    "platform.support.column.mode": "Mode",
    "platform.support.column.expiresAt": "Valid until",
    "platform.support.column.state": "State",
    "platform.support.column.createdAt": "Opened",

    "platform.support.mode.readOnly": "Read-only",
    "platform.support.mode.readWrite": "Read and write",
    "platform.support.state.live": "Live",
    "platform.support.state.ended": "Ended",
    "platform.support.state.expired": "Expired",

    "platform.support.filter.liveOnly": "Live only",
    "platform.support.action.end": "End session",
    "platform.support.action.endDenied":
      "Only the operator who opened the session can end it — or a super admin.",
    "platform.support.action.ending": "Ending…",
    "platform.support.endSuccess": "The session was ended.",
  },
};
