// Матни ДЕЛЕГАТСИЯи тасдиқ — `documents.delegations.*` ва
// `documents.delegationReason.*` (Phase 13).
//
// *** ЧАРО ҲАР САБАБИ 422 МАТНИ ХУДРО ДОРАД ***
// `approval_delegation_invalid` панҷ сабаби воқеӣ дорад
// (`self`/`dates`/`duration`/`scope`/`inactive`) ва ҳар яке ҚАДАМИ ДИГАРи
// ислоҳ талаб мекунад: якум — делегати дигар интихоб кун, дуюм — тартиби
// санаҳоро иваз кун, сеюм — тирезаро кӯтоҳ кун, чорум — навъро аз рӯйхат
// интихоб кун, панҷум — корбари фаъол интихоб кун. Паёми умумӣ корбарро дар
// доира мегардонд.
//
// *** ЧАРО «ЗАНҶИР ҲАЛ НАМЕШАВАД» МАТНИ ОШКОР ДОРАД ***
// Делегатсия ЯК қадам аст ва ҳеҷ гоҳ transitive намешавад (A→B, B→C ба C
// ҳуқуқи A-ро НАМЕДИҲАД). Ин қарори меъмории backend аст, ва бе матни ошкор
// корбар онро ҳамчун камбудӣ мефаҳмид.

import type { DocumentsNamespace } from "./types";

export const delegations: DocumentsNamespace = {
  tg: {
    "documents.delegations.title": "Делегатсияи тасдиқ",
    "documents.delegations.subtitle":
      "Супоридани супоришҳои тасдиқ ба корманди дигар барои давраи муайян.",
    "documents.delegations.tableCaption": "Рӯйхати делегатсияҳои тасдиқ",
    "documents.delegations.column.delegator": "Кӣ месупорад",
    "documents.delegations.column.delegate": "Кӣ мегирад",
    "documents.delegations.column.window": "Тиреза",
    "documents.delegations.column.scope": "Доира",
    "documents.delegations.column.state": "Ҳолат",
    "documents.delegations.column.reason": "Сабаб",
    "documents.delegations.column.action": "Амал",
    "documents.delegations.field.delegator": "Делегатор",
    "documents.delegations.field.delegate": "Делегат",
    "documents.delegations.field.startsAt": "Оғоз",
    "documents.delegations.field.endsAt": "Анҷом",
    "documents.delegations.field.documentTypes": "Навъҳои супориш",
    "documents.delegations.field.reason": "Сабаб",
    "documents.delegations.scopeAll": "Ҳамаи навъҳо",
    "documents.delegations.scopeHint":
      "Навъро интихоб накунед — делегатсия ба ҲАМАИ супоришҳои тасдиқ паҳн мешавад.",
    "documents.delegations.state.live": "Ҳозир кор мекунад",
    "documents.delegations.state.scheduled": "Фаъол, вале ҳанӯз оғоз нашуд",
    "documents.delegations.state.expired": "Мӯҳлат гузашт",
    "documents.delegations.state.revoked": "Бекор карда шуд",
    "documents.delegations.stateHint":
      "Делегатсияи фаъоли оянда ҳанӯз ҳеҷ супоришро намекӯчонад.",
    "documents.delegations.filter.activeOnly": "Танҳо фаъол",
    "documents.delegations.create": "Делегатсияи нав",
    "documents.delegations.createTitle": "Делегатсияи нави тасдиқ",
    "documents.delegations.edit": "Таҳрир",
    "documents.delegations.editTitle": "Таҳрири тиреза ва доира",
    "documents.delegations.editHint":
      "Делегатор ва делегат тағйир дода намешаванд — барои ҷуфти дигар делегатсияи нав созед.",
    "documents.delegations.revoke": "Бекор кардан",
    "documents.delegations.revokeTitle": "Делегатсия бекор карда шавад?",
    "documents.delegations.revokeHint":
      "Сатр дар система мемонад: маҳз он мефаҳмонад, чаро қарори гузашта аз номи каси дигар гирифта шудааст.",
    "documents.delegations.selfOnly": "Танҳо барои худам",
    "documents.delegations.selfOnlyHint":
      "Делегатсия аз номи корбари дигар иҷозати алоҳида талаб мекунад, ки шумо надоред.",
    "documents.delegations.chainNotice":
      "Делегатсия ЯК қадам аст: агар делегати шумо ҳуқуқи худро ба каси сеюм диҳад, он ба супоришҳои шумо намерасад.",
    "documents.delegations.permissionNotice":
      "Делегатсия иҷозат намедиҳад, балки супориш медиҳад: делегат бояд иҷозати домении худро дошта бошад.",
    "documents.delegations.maxDays": "Ҳадди давомнокӣ (рӯз)",
    "documents.delegations.scopeSelected": "Навъҳои интихобшуда",
    "documents.delegations.scopeUnavailable": "Делегатсия дастрас нест",
    "documents.delegations.scopeUnavailableHint":
      "Ин навъ дар сабад ҳаст, вале супориши он шахсӣ нест — делегатсия онро намекӯчонад.",
    "documents.delegations.scopeCatalogError":
      "Каталоги навъҳо бор нашуд — доира холӣ мемонад, яъне ҳамаи навъҳо.",
    "documents.delegations.saved": "Делегатсия нигоҳ дошта шуд.",
    "documents.delegations.revoked": "Делегатсия бекор карда шуд.",
    "documents.delegations.empty": "Ягон делегатсия нест",
    "documents.delegations.emptyHint":
      "Пеш аз рухсатӣ супоришҳои тасдиқи худро ба ҳамкор супоред.",

    "documents.delegationReason.self": "Корбар ба худаш делегатсия карда наметавонад.",
    "documents.delegationReason.dates": "Санаи анҷом бояд аз санаи оғоз дертар бошад.",
    "documents.delegationReason.duration":
      "Тиреза аз ҳадди иҷозатдодашуда дарозтар аст — онро кӯтоҳ кунед.",
    "documents.delegationReason.scope":
      "Дар доира коди навъи ношинос ҳаст — навъҳоро аз рӯйхат интихоб кунед.",
    "documents.delegationReason.inactive":
      "Яке аз тарафҳо узви фаъоли ширкат нест ва тасдиқкунанда шуда наметавонад.",
    "documents.delegationReason.not_delegatable":
      "Барои ин навъҳо делегатсия кор намекунад — онҳо занҷири супориши шахсӣ надоранд.",
    "documents.delegationReason.unknown": "Делегатсия қабул нашуд.",
  },

  ru: {
    "documents.delegations.title": "Делегирование согласования",
    "documents.delegations.subtitle":
      "Передача задач согласования другому сотруднику на определённый период.",
    "documents.delegations.tableCaption": "Список делегирований согласования",
    "documents.delegations.column.delegator": "Кто передаёт",
    "documents.delegations.column.delegate": "Кто принимает",
    "documents.delegations.column.window": "Период",
    "documents.delegations.column.scope": "Область",
    "documents.delegations.column.state": "Состояние",
    "documents.delegations.column.reason": "Причина",
    "documents.delegations.column.action": "Действие",
    "documents.delegations.field.delegator": "Делегирующий",
    "documents.delegations.field.delegate": "Делегат",
    "documents.delegations.field.startsAt": "Начало",
    "documents.delegations.field.endsAt": "Окончание",
    "documents.delegations.field.documentTypes": "Типы задач",
    "documents.delegations.field.reason": "Причина",
    "documents.delegations.scopeAll": "Все типы",
    "documents.delegations.scopeHint":
      "Не выбирайте тип — делегирование распространится на ВСЕ задачи согласования.",
    "documents.delegations.state.live": "Действует сейчас",
    "documents.delegations.state.scheduled": "Активно, но ещё не началось",
    "documents.delegations.state.expired": "Срок истёк",
    "documents.delegations.state.revoked": "Отозвано",
    "documents.delegations.stateHint":
      "Будущее активное делегирование ещё не переносит задачи.",
    "documents.delegations.filter.activeOnly": "Только активные",
    "documents.delegations.create": "Новое делегирование",
    "documents.delegations.createTitle": "Новое делегирование согласования",
    "documents.delegations.edit": "Изменить",
    "documents.delegations.editTitle": "Изменение периода и области",
    "documents.delegations.editHint":
      "Делегирующего и делегата изменить нельзя — для другой пары создайте новое делегирование.",
    "documents.delegations.revoke": "Отозвать",
    "documents.delegations.revokeTitle": "Отозвать делегирование?",
    "documents.delegations.revokeHint":
      "Запись останется в системе: именно она объясняет, почему прошлое решение принято от чужого имени.",
    "documents.delegations.selfOnly": "Только от своего имени",
    "documents.delegations.selfOnlyHint":
      "Делегирование от имени другого пользователя требует отдельного разрешения, которого у вас нет.",
    "documents.delegations.chainNotice":
      "Делегирование — это ОДИН шаг: если ваш делегат передаст право третьему лицу, до ваших задач это не дойдёт.",
    "documents.delegations.permissionNotice":
      "Делегирование не выдаёт прав, а передаёт задачи: у делегата должно быть собственное доменное разрешение.",
    "documents.delegations.maxDays": "Предел длительности (дней)",
    "documents.delegations.scopeSelected": "Выбранные типы",
    "documents.delegations.scopeUnavailable": "Делегирование недоступно",
    "documents.delegations.scopeUnavailableHint":
      "Этот тип есть в очереди, но его задача не персональная — делегирование её не переносит.",
    "documents.delegations.scopeCatalogError":
      "Каталог типов не загрузился — область останется пустой, то есть все типы.",
    "documents.delegations.saved": "Делегирование сохранено.",
    "documents.delegations.revoked": "Делегирование отозвано.",
    "documents.delegations.empty": "Делегирований нет",
    "documents.delegations.emptyHint":
      "Перед отпуском передайте свои задачи согласования коллеге.",

    "documents.delegationReason.self": "Нельзя делегировать самому себе.",
    "documents.delegationReason.dates": "Дата окончания должна быть позже даты начала.",
    "documents.delegationReason.duration":
      "Период длиннее допустимого предела — сократите его.",
    "documents.delegationReason.scope":
      "В области указан неизвестный код типа — выберите типы из списка.",
    "documents.delegationReason.inactive":
      "Одна из сторон не является активным участником компании и не может согласовывать.",
    "documents.delegationReason.not_delegatable":
      "Для этих типов делегирование не работает — у них нет персональной очереди задач.",
    "documents.delegationReason.unknown": "Делегирование не принято.",
  },

  en: {
    "documents.delegations.title": "Approval delegation",
    "documents.delegations.subtitle":
      "Hand your approval tasks to another employee for a defined period.",
    "documents.delegations.tableCaption": "List of approval delegations",
    "documents.delegations.column.delegator": "Delegated by",
    "documents.delegations.column.delegate": "Delegated to",
    "documents.delegations.column.window": "Window",
    "documents.delegations.column.scope": "Scope",
    "documents.delegations.column.state": "State",
    "documents.delegations.column.reason": "Reason",
    "documents.delegations.column.action": "Action",
    "documents.delegations.field.delegator": "Delegator",
    "documents.delegations.field.delegate": "Delegate",
    "documents.delegations.field.startsAt": "Starts",
    "documents.delegations.field.endsAt": "Ends",
    "documents.delegations.field.documentTypes": "Task types",
    "documents.delegations.field.reason": "Reason",
    "documents.delegations.scopeAll": "All types",
    "documents.delegations.scopeHint":
      "Leave the types empty and the delegation covers EVERY approval task.",
    "documents.delegations.state.live": "Active right now",
    "documents.delegations.state.scheduled": "Enabled, but not started yet",
    "documents.delegations.state.expired": "Expired",
    "documents.delegations.state.revoked": "Revoked",
    "documents.delegations.stateHint":
      "A future delegation does not move any task yet.",
    "documents.delegations.filter.activeOnly": "Active only",
    "documents.delegations.create": "New delegation",
    "documents.delegations.createTitle": "New approval delegation",
    "documents.delegations.edit": "Edit",
    "documents.delegations.editTitle": "Edit window and scope",
    "documents.delegations.editHint":
      "Delegator and delegate cannot be changed — create a new delegation for a different pair.",
    "documents.delegations.revoke": "Revoke",
    "documents.delegations.revokeTitle": "Revoke this delegation?",
    "documents.delegations.revokeHint":
      "The record stays in the system: it is what explains why a past decision was taken on someone else's behalf.",
    "documents.delegations.selfOnly": "For myself only",
    "documents.delegations.selfOnlyHint":
      "Delegating on behalf of another user needs a separate permission that you do not have.",
    "documents.delegations.chainNotice":
      "A delegation is ONE hop: if your delegate passes their right to a third person, it does not reach your tasks.",
    "documents.delegations.permissionNotice":
      "A delegation grants no permission, it moves tasks: the delegate still needs their own domain permission.",
    "documents.delegations.maxDays": "Maximum length (days)",
    "documents.delegations.scopeSelected": "Selected types",
    "documents.delegations.scopeUnavailable": "Delegation unavailable",
    "documents.delegations.scopeUnavailableHint":
      "This type is in the inbox, but its task is not personal — a delegation does not move it.",
    "documents.delegations.scopeCatalogError":
      "The type catalogue failed to load — the scope stays empty, meaning all types.",
    "documents.delegations.saved": "Delegation saved.",
    "documents.delegations.revoked": "Delegation revoked.",
    "documents.delegations.empty": "No delegations",
    "documents.delegations.emptyHint":
      "Before going on leave, hand your approval tasks to a colleague.",

    "documents.delegationReason.self": "A user cannot delegate to themselves.",
    "documents.delegationReason.dates": "The end date must be later than the start date.",
    "documents.delegationReason.duration":
      "The window is longer than the allowed limit — shorten it.",
    "documents.delegationReason.scope":
      "The scope contains an unknown type code — pick the types from the list.",
    "documents.delegationReason.inactive":
      "One of the parties is not an active company member and cannot approve.",
    "documents.delegationReason.not_delegatable":
      "Delegation does not work for these types — they have no personal task queue.",
    "documents.delegationReason.unknown": "The delegation was not accepted.",
  },
};
