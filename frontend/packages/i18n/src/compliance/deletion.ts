// Матнҳои ДАРХОСТИ НЕСТКУНИИ ҲИСОБ.
//
// Префиксҳои СОҲИБӢ: `compliance.deletion.`, `compliance.deletionStatus.`,
// `compliance.deletionEffect.`.
//
// =============================================================================
// ҚОИДАИ ЯГОНАИ ИН ФАЙЛ: ҲЕҶ ЯК МАТН НАБОЯД ВАЪДА ДИҲАД, КИ НЕСТКУНӢ ИҶРО МЕШАВАД
// =============================================================================
//
// Ду ҳақиқати ҷудогона онро талаб мекунанд:
//
// 1. **Несткунӣ ҳазфи пурра НЕСТ.** Он анонимизатсия аст: PII меравад, сатри
//    молиявӣ ва журнали аудит МЕМОНАД (`registry_anonymize.RETAINED_NOTES`).
//    Матни «маълумоти шумо пурра нест шуд» дурӯғ мебуд.
// 2. **Санаи `execute_after` кафолат НЕСТ.** Иҷрокунанда task-и даврии
//    `apps/compliance/tasks.py` мебошад ва он пушти калиди
//    `COMPLIANCE_DELETION_ENABLED` меистад, ки дар `config/settings/base.py`
//    ПЕШФАРЗ ХОМӮШ аст. Яъне сатри `pending` бо санаи ГУЗАШТА комилан мумкин
//    аст ва ҳеҷ байт даст нахӯрдааст.
//
// Аз ин рӯ ҳар матни ҳолати `pending` ошкоро мегӯяд «ҳанӯз ҳеҷ чиз тағйир
// наёфтааст», ва ягона матни тасдиқи иҷро (`executionProven`) танҳо он вақт
// нишон дода мешавад, ки СЕРВЕР ҳолати `completed`-ро гузошта бошад — ниг.
// `deletionExecutionIsProven` дар `@buildhub/types`.
//
// МАТНИ ХУДИ ОШКОРНОМА (summary/retained) АЗ СЕРВЕР МЕОЯД, на аз ин файл:
// он аз ҳамон реестре сохта мешавад, ки амалро иҷро мекунад. Ин ҷо танҳо
// сарлавҳаҳо ва тугмаҳо ҳастанд.

import type { ComplianceNamespace } from "./types";

export const deletion: ComplianceNamespace = {
  tg: {
    "compliance.deletion.title": "Бастани ҳисоб",
    "compliance.deletion.description":
      "Дархости несткунии маълумоти шахсӣ. Дархост фавран иҷро намешавад — давраи интизорӣ вуҷуд дорад.",
    "compliance.deletion.request": "Дархости несткунӣ",
    "compliance.deletion.requesting": "Фиристода истодааст…",
    "compliance.deletion.empty": "Ҳеҷ дархости несткунӣ нест.",
    "compliance.deletion.emptyHint": "Ҳисоби шумо фаъол аст.",

    "compliance.deletion.confirmTitle": "Тасдиқи дархости несткунӣ",
    "compliance.deletion.confirmIntro": "Пеш аз идома ин матнро бихонед:",
    "compliance.deletion.retainedTitle": "Чӣ НИГОҲ дошта мешавад",
    "compliance.deletion.graceLabel": "Давраи интизорӣ (рӯз)",
    "compliance.deletion.effectLabel": "Оқибати воқеӣ",
    "compliance.deletion.acknowledge":
      "Ман фаҳмидам, ки ин ҳазфи пурра нест — маълумоти шахсӣ пок мешавад, сабтҳои молиявӣ ва журнали аудит мемонанд.",
    "compliance.deletion.acknowledgeRequired":
      "Барои идома тасдиқи фаҳмидани оқибати амал ҳатмист.",
    "compliance.deletion.reasonLabel": "Сабаб",
    "compliance.deletion.reasonOptional": "Ихтиёрӣ. Ба журнал навишта намешавад.",
    "compliance.deletion.submit": "Дархостро фиристодан",
    "compliance.deletion.abort": "Не, бекор",
    "compliance.deletion.disclosureUnavailable":
      "Матни ошкорнома аз сервер гирифта нашуд. То он даме ки он нарасад, дархост фиристода намешавад.",

    "compliance.deletion.cancelRequest": "Дархостро бекор кардан",
    "compliance.deletion.cancelling": "Бекор карда истодааст…",
    "compliance.deletion.notCancellable":
      "Иҷро оғоз шудааст — дархостро дигар бекор кардан мумкин нест.",

    // --- матнҳои ҲАҚИҚАТ (ниг. сарлавҳаи файл) ---
    "compliance.deletion.unavailable":
      "Несткунии худкори ҳисоб дар ин насб фаъол НЕСТ ва дархост қабул карда намешавад.",
    "compliance.deletion.unavailableHint":
      "Барои бастани ҳисоб ба маъмури система муроҷиат кунед.",
    "compliance.deletion.plannedLabel": "Санаи нақшавӣ",
    "compliance.deletion.plannedHint":
      "Ин сана НАҚША аст, на кафолат: иҷро аз танзимоти сервер вобаста аст.",
    "compliance.deletion.notExecutedYet":
      "Дархост қабул шуд. ҲОЛО ҲЕҶ маълумот тағйир НАЁФТААСТ ва ҳисоб корӣ мемонад.",
    "compliance.deletion.executionUnproven":
      "Сервер ҳанӯз иҷрои несткуниро тасдиқ накардааст. То он тасдиқ маълумоти шумо ҳамон тавр мемонад.",
    "compliance.deletion.executionProven":
      "Иҷро шуд — сервер онро тасдиқ кард. Маълумоти шахсӣ пок карда шуд.",
    "compliance.deletion.affectedRows": "Сатрҳои анонимшуда",
    "compliance.deletion.completedAt": "Иҷро шуд",
    "compliance.deletion.cancelledAt": "Бекор шуд",
    "compliance.deletion.errorNote": "Ёддошти хато",

    "compliance.deletion.column.created": "Дархост шуд",
    "compliance.deletion.column.scope": "Доира",
    "compliance.deletion.column.status": "Ҳолат",
    "compliance.deletion.column.planned": "Санаи нақшавӣ",
    "compliance.deletion.column.actions": "Амалҳо",

    "compliance.deletionStatus.pending": "Дар давраи интизорӣ",
    "compliance.deletionStatus.cancelled": "Бекор шуд",
    "compliance.deletionStatus.processing": "Дар иҷро",
    "compliance.deletionStatus.completed": "Иҷро шуд",
    "compliance.deletionStatus.failed": "Ноком",

    "compliance.deletionEffect.anonymize":
      "Маълумоти шахсӣ пок мешавад; сабтҳои молиявӣ ва аудит мемонанд.",
  },
  ru: {
    "compliance.deletion.title": "Закрытие учётной записи",
    "compliance.deletion.description":
      "Запрос на удаление персональных данных. Запрос не выполняется сразу — есть период ожидания.",
    "compliance.deletion.request": "Запросить удаление",
    "compliance.deletion.requesting": "Отправка…",
    "compliance.deletion.empty": "Запросов на удаление нет.",
    "compliance.deletion.emptyHint": "Ваша учётная запись активна.",

    "compliance.deletion.confirmTitle": "Подтверждение запроса на удаление",
    "compliance.deletion.confirmIntro": "Прочитайте этот текст перед продолжением:",
    "compliance.deletion.retainedTitle": "Что БУДЕТ сохранено",
    "compliance.deletion.graceLabel": "Период ожидания (дней)",
    "compliance.deletion.effectLabel": "Реальное последствие",
    "compliance.deletion.acknowledge":
      "Я понимаю, что это не полное удаление — персональные данные стираются, финансовые записи и журнал аудита остаются.",
    "compliance.deletion.acknowledgeRequired":
      "Для продолжения необходимо подтвердить понимание последствий.",
    "compliance.deletion.reasonLabel": "Причина",
    "compliance.deletion.reasonOptional": "Необязательно. В журнал не записывается.",
    "compliance.deletion.submit": "Отправить запрос",
    "compliance.deletion.abort": "Нет, отмена",
    "compliance.deletion.disclosureUnavailable":
      "Текст уведомления не получен с сервера. Пока он не получен, запрос не отправляется.",

    "compliance.deletion.cancelRequest": "Отменить запрос",
    "compliance.deletion.cancelling": "Отмена…",
    "compliance.deletion.notCancellable":
      "Выполнение началось — запрос больше нельзя отменить.",

    "compliance.deletion.unavailable":
      "Автоматическое удаление учётной записи в этой установке НЕ включено, и запрос не принимается.",
    "compliance.deletion.unavailableHint":
      "Для закрытия учётной записи обратитесь к администратору системы.",
    "compliance.deletion.plannedLabel": "Плановая дата",
    "compliance.deletion.plannedHint":
      "Эта дата — ПЛАН, а не гарантия: выполнение зависит от настроек сервера.",
    "compliance.deletion.notExecutedYet":
      "Запрос принят. СЕЙЧАС никакие данные НЕ ИЗМЕНЕНЫ, учётная запись продолжает работать.",
    "compliance.deletion.executionUnproven":
      "Сервер ещё не подтвердил выполнение удаления. До этого подтверждения ваши данные остаются без изменений.",
    "compliance.deletion.executionProven":
      "Выполнено — сервер подтвердил это. Персональные данные стёрты.",
    "compliance.deletion.affectedRows": "Анонимизированные строки",
    "compliance.deletion.completedAt": "Выполнено",
    "compliance.deletion.cancelledAt": "Отменено",
    "compliance.deletion.errorNote": "Примечание об ошибке",

    "compliance.deletion.column.created": "Запрошено",
    "compliance.deletion.column.scope": "Область",
    "compliance.deletion.column.status": "Статус",
    "compliance.deletion.column.planned": "Плановая дата",
    "compliance.deletion.column.actions": "Действия",

    "compliance.deletionStatus.pending": "Период ожидания",
    "compliance.deletionStatus.cancelled": "Отменён",
    "compliance.deletionStatus.processing": "Выполняется",
    "compliance.deletionStatus.completed": "Выполнен",
    "compliance.deletionStatus.failed": "Ошибка",

    "compliance.deletionEffect.anonymize":
      "Персональные данные стираются; финансовые записи и аудит сохраняются.",
  },
  en: {
    "compliance.deletion.title": "Account closure",
    "compliance.deletion.description":
      "A request to erase personal data. The request is not executed immediately — there is a grace period.",
    "compliance.deletion.request": "Request deletion",
    "compliance.deletion.requesting": "Submitting…",
    "compliance.deletion.empty": "There are no deletion requests.",
    "compliance.deletion.emptyHint": "Your account is active.",

    "compliance.deletion.confirmTitle": "Confirm the deletion request",
    "compliance.deletion.confirmIntro": "Read this text before continuing:",
    "compliance.deletion.retainedTitle": "What IS retained",
    "compliance.deletion.graceLabel": "Grace period (days)",
    "compliance.deletion.effectLabel": "Actual effect",
    "compliance.deletion.acknowledge":
      "I understand this is not a full deletion — personal data is erased, financial records and the audit log remain.",
    "compliance.deletion.acknowledgeRequired":
      "You must confirm that you understand the consequences before continuing.",
    "compliance.deletion.reasonLabel": "Reason",
    "compliance.deletion.reasonOptional": "Optional. It is never written to the log.",
    "compliance.deletion.submit": "Submit the request",
    "compliance.deletion.abort": "No, cancel",
    "compliance.deletion.disclosureUnavailable":
      "The disclosure text was not received from the server. Until it arrives, the request is not sent.",

    "compliance.deletion.cancelRequest": "Cancel the request",
    "compliance.deletion.cancelling": "Cancelling…",
    "compliance.deletion.notCancellable":
      "Execution has started — the request can no longer be cancelled.",

    "compliance.deletion.unavailable":
      "Automatic account deletion is NOT enabled in this installation, and the request is not accepted.",
    "compliance.deletion.unavailableHint":
      "To close the account, contact your system administrator.",
    "compliance.deletion.plannedLabel": "Planned date",
    "compliance.deletion.plannedHint":
      "This date is a PLAN, not a guarantee: execution depends on the server configuration.",
    "compliance.deletion.notExecutedYet":
      "The request was accepted. NOTHING has been changed yet and the account keeps working.",
    "compliance.deletion.executionUnproven":
      "The server has not confirmed the deletion yet. Until it does, your data remains unchanged.",
    "compliance.deletion.executionProven":
      "Executed — the server confirmed it. Personal data has been erased.",
    "compliance.deletion.affectedRows": "Anonymised rows",
    "compliance.deletion.completedAt": "Executed",
    "compliance.deletion.cancelledAt": "Cancelled",
    "compliance.deletion.errorNote": "Error note",

    "compliance.deletion.column.created": "Requested",
    "compliance.deletion.column.scope": "Scope",
    "compliance.deletion.column.status": "Status",
    "compliance.deletion.column.planned": "Planned date",
    "compliance.deletion.column.actions": "Actions",

    "compliance.deletionStatus.pending": "Grace period",
    "compliance.deletionStatus.cancelled": "Cancelled",
    "compliance.deletionStatus.processing": "Running",
    "compliance.deletionStatus.completed": "Completed",
    "compliance.deletionStatus.failed": "Failed",

    "compliance.deletionEffect.anonymize":
      "Personal data is erased; financial records and the audit log are retained.",
  },
};
