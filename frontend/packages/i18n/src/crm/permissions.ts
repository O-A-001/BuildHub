// Паёмҳои «иҷозат надоред» ва пинҳонкунии майдонҳои ҳассос.
//
// Иҷозатҳои воқеӣ дар backend ҳисоб мешаванд (`crm_*.{view,create,...}`) ва ба
// frontend тавассути `permissions` ва `allowed_actions` мерасанд. Ин ҷо ТАНҲО
// матни намоиш аст: гузаришҳо ва иҷозатҳо ҲЕҶ ГОҲ дар frontend ҳисоб намешаванд.
//
// Се навъи маълумоти маҳдуд аз ҳам фарқ мекунанд ва матни ҷудогона доранд:
//   * ҲАССОС (`crm_contact.view_sensitive`) — телефон/почтаи контакт;
//   * МАХФӢ (`crm_attachment.view_confidential`) — файли замима;
//   * ХУСУСӢ (`crm_activity.view_private`, `crm_note.view_private`) — сатрҳое,
//     ки backend умуман БАРНАМЕГАРДОНАД (филтр дар сатҳи SQL), пас матн бояд
//     «пинҳон» гӯяд, на «холӣ».

import type { CrmNamespace } from "./types";

export const permissions: CrmNamespace = {
  tg: {
    // --- умумӣ ---
    "crm.permissions.deniedTitle": "Иҷозат нест",
    "crm.permissions.denied": "Барои ин амал иҷозат надоред.",
    "crm.permissions.deniedHint": "Барои гирифтани дастрасӣ ба маъмури ширкат муроҷиат кунед.",
    "crm.permissions.contactAdmin": "Ба маъмури ширкат муроҷиат кунед.",
    "crm.permissions.requiresPermission": "Барои ин амал иҷозати алоҳида лозим аст.",
    "crm.permissions.readOnlyMode": "Реҷаи танҳо хондан",
    "crm.permissions.readOnlyHint": "Шумо ин бахшро дида метавонед, вале тағйир дода наметавонед.",
    "crm.permissions.actionUnavailable":
      "Ин амал ҳоло дастрас нест — ё иҷозат нест, ё ҳолати ҷорӣ онро иҷозат намедиҳад.",

    // --- амалҳои асосӣ ---
    "crm.permissions.cannotView": "Барои дидани ин маълумот иҷозат надоред.",
    "crm.permissions.cannotCreate": "Барои сохтани сатри нав иҷозат надоред.",
    "crm.permissions.cannotEdit": "Барои таҳрири ин сатр иҷозат надоред.",
    "crm.permissions.cannotDelete": "Барои ҳазфи ин сатр иҷозат надоред.",
    "crm.permissions.cannotArchive": "Барои ба бойгонӣ гузаронидан иҷозат надоред.",
    "crm.permissions.cannotRestore": "Барои барқарор кардан аз бойгонӣ иҷозат надоред.",
    "crm.permissions.cannotAssign": "Барои таъини иҷрокунанда иҷозат надоред.",

    // --- lead ва deal ---
    "crm.permissions.cannotChangeStatus": "Барои тағйири ҳолат иҷозат надоред.",
    "crm.permissions.cannotChangeStage": "Барои тағйири марҳилаи deal иҷозат надоред.",
    "crm.permissions.cannotConvert": "Барои табдили lead ба deal иҷозат надоред.",
    "crm.permissions.cannotMarkWon": "Барои қайди deal ҳамчун бурдашуда иҷозат надоред.",
    "crm.permissions.cannotMarkLost": "Барои қайди deal ҳамчун гумшуда иҷозат надоред.",
    "crm.permissions.cannotOverrideStageRequirements":
      "Барои гузаштан аз талаботи марҳила иҷозат надоред.",
    "crm.permissions.cannotManageInterests": "Барои идораи таваҷҷуҳ ба объектҳо иҷозат надоред.",

    // --- контактҳо ---
    "crm.permissions.cannotMerge": "Барои муттаҳидсозии контактҳо иҷозат надоред.",

    // --- фаъолият, ёддошт, намоиш ---
    "crm.permissions.cannotComplete": "Барои хотима додани фаъолият иҷозат надоред.",
    "crm.permissions.cannotCancel": "Барои бекор кардан иҷозат надоред.",
    "crm.permissions.cannotReopen": "Барои аз нав кушодан иҷозат надоред.",
    "crm.permissions.cannotRevise": "Барои сохтани ревизияи ёддошт иҷозат надоред.",
    "crm.permissions.cannotSchedule": "Барои таъини намоиш иҷозат надоред.",

    // --- банд ---
    "crm.permissions.cannotReserve": "Барои банд кардани объект иҷозат надоред.",
    "crm.permissions.cannotConfirmReservation": "Барои тасдиқи банд иҷозат надоред.",
    "crm.permissions.cannotReleaseReservation": "Барои озод кардани банд иҷозат надоред.",

    // --- файлҳо, воридот, содирот, таҳлил ---
    "crm.permissions.cannotUpload": "Барои боркунии файл иҷозат надоред.",
    "crm.permissions.cannotDownload": "Барои боргирии файл иҷозат надоред.",
    "crm.permissions.cannotImport": "Барои воридот иҷозат надоред.",
    "crm.permissions.cannotExport": "Барои содирот иҷозат надоред.",
    "crm.permissions.cannotViewAnalytics": "Барои дидани таҳлил иҷозат надоред.",
    "crm.permissions.cannotManageDictionaries": "Барои идораи луғатҳои CRM иҷозат надоред.",
    "crm.permissions.cannotManageTeams": "Барои идораи дастаҳои фурӯш иҷозат надоред.",

    // --- маълумоти маҳдуд ---
    "crm.permissions.maskedValue": "•••",
    "crm.permissions.sensitiveHidden": "Майдони ҳассос пинҳон аст",
    "crm.permissions.sensitiveHiddenHint":
      "Барои дидани телефон ва почтаи пурра иҷозати «маълумоти ҳассос» лозим аст.",
    "crm.permissions.confidentialHidden": "Файли махфӣ",
    "crm.permissions.confidentialHiddenHint":
      "Барои дидан ва боргирии файлҳои махфӣ иҷозати алоҳида лозим аст.",
    "crm.permissions.privateHidden": "Сатрҳои хусусӣ пинҳонанд",
    "crm.permissions.privateHiddenHint":
      "Ёддошт ва фаъолиятҳои хусусӣ танҳо ба созанда, иҷрокунанда ва соҳиби иҷозати махсус дида мешаванд.",
  },

  ru: {
    // --- общее ---
    "crm.permissions.deniedTitle": "Нет прав",
    "crm.permissions.denied": "У вас нет прав на это действие.",
    "crm.permissions.deniedHint": "Чтобы получить доступ, обратитесь к администратору компании.",
    "crm.permissions.contactAdmin": "Обратитесь к администратору компании.",
    "crm.permissions.requiresPermission": "Для этого действия нужно отдельное право.",
    "crm.permissions.readOnlyMode": "Режим только для чтения",
    "crm.permissions.readOnlyHint": "Вы можете просматривать этот раздел, но не изменять его.",
    "crm.permissions.actionUnavailable":
      "Действие сейчас недоступно — либо нет прав, либо текущее состояние его не допускает.",

    // --- основные действия ---
    "crm.permissions.cannotView": "У вас нет прав на просмотр этих данных.",
    "crm.permissions.cannotCreate": "У вас нет прав на создание записи.",
    "crm.permissions.cannotEdit": "У вас нет прав на редактирование этой записи.",
    "crm.permissions.cannotDelete": "У вас нет прав на удаление этой записи.",
    "crm.permissions.cannotArchive": "У вас нет прав на отправку в архив.",
    "crm.permissions.cannotRestore": "У вас нет прав на восстановление из архива.",
    "crm.permissions.cannotAssign": "У вас нет прав на назначение ответственного.",

    // --- лиды и сделки ---
    "crm.permissions.cannotChangeStatus": "У вас нет прав на изменение статуса.",
    "crm.permissions.cannotChangeStage": "У вас нет прав на изменение стадии сделки.",
    "crm.permissions.cannotConvert": "У вас нет прав на преобразование лида в сделку.",
    "crm.permissions.cannotMarkWon": "У вас нет прав отмечать сделку выигранной.",
    "crm.permissions.cannotMarkLost": "У вас нет прав отмечать сделку проигранной.",
    "crm.permissions.cannotOverrideStageRequirements":
      "У вас нет прав обходить требования стадии.",
    "crm.permissions.cannotManageInterests": "У вас нет прав управлять интересом к объектам.",

    // --- контакты ---
    "crm.permissions.cannotMerge": "У вас нет прав на объединение контактов.",

    // --- активности, заметки, показы ---
    "crm.permissions.cannotComplete": "У вас нет прав завершать активность.",
    "crm.permissions.cannotCancel": "У вас нет прав на отмену.",
    "crm.permissions.cannotReopen": "У вас нет прав открывать запись заново.",
    "crm.permissions.cannotRevise": "У вас нет прав создавать ревизию заметки.",
    "crm.permissions.cannotSchedule": "У вас нет прав назначать показ.",

    // --- бронь ---
    "crm.permissions.cannotReserve": "У вас нет прав бронировать объект.",
    "crm.permissions.cannotConfirmReservation": "У вас нет прав подтверждать бронь.",
    "crm.permissions.cannotReleaseReservation": "У вас нет прав освобождать бронь.",

    // --- файлы, импорт, экспорт, аналитика ---
    "crm.permissions.cannotUpload": "У вас нет прав загружать файлы.",
    "crm.permissions.cannotDownload": "У вас нет прав скачивать файлы.",
    "crm.permissions.cannotImport": "У вас нет прав на импорт.",
    "crm.permissions.cannotExport": "У вас нет прав на экспорт.",
    "crm.permissions.cannotViewAnalytics": "У вас нет прав на просмотр аналитики.",
    "crm.permissions.cannotManageDictionaries": "У вас нет прав управлять справочниками CRM.",
    "crm.permissions.cannotManageTeams": "У вас нет прав управлять командами продаж.",

    // --- ограниченные данные ---
    "crm.permissions.maskedValue": "•••",
    "crm.permissions.sensitiveHidden": "Чувствительное поле скрыто",
    "crm.permissions.sensitiveHiddenHint":
      "Чтобы видеть телефон и почту полностью, нужно право на чувствительные данные.",
    "crm.permissions.confidentialHidden": "Конфиденциальный файл",
    "crm.permissions.confidentialHiddenHint":
      "Для просмотра и скачивания конфиденциальных файлов нужно отдельное право.",
    "crm.permissions.privateHidden": "Приватные записи скрыты",
    "crm.permissions.privateHiddenHint":
      "Приватные заметки и активности видны только автору, ответственному и обладателю специального права.",
  },

  en: {
    // --- generic ---
    "crm.permissions.deniedTitle": "No permission",
    "crm.permissions.denied": "You do not have permission for this action.",
    "crm.permissions.deniedHint": "Contact your company administrator to get access.",
    "crm.permissions.contactAdmin": "Contact your company administrator.",
    "crm.permissions.requiresPermission": "This action requires a separate permission.",
    "crm.permissions.readOnlyMode": "Read-only mode",
    "crm.permissions.readOnlyHint": "You can view this section but not change it.",
    "crm.permissions.actionUnavailable":
      "The action is unavailable right now — either you lack the permission or the current state forbids it.",

    // --- core actions ---
    "crm.permissions.cannotView": "You do not have permission to view this data.",
    "crm.permissions.cannotCreate": "You do not have permission to create a record.",
    "crm.permissions.cannotEdit": "You do not have permission to edit this record.",
    "crm.permissions.cannotDelete": "You do not have permission to delete this record.",
    "crm.permissions.cannotArchive": "You do not have permission to archive.",
    "crm.permissions.cannotRestore": "You do not have permission to restore from the archive.",
    "crm.permissions.cannotAssign": "You do not have permission to assign an owner.",

    // --- leads and deals ---
    "crm.permissions.cannotChangeStatus": "You do not have permission to change the status.",
    "crm.permissions.cannotChangeStage": "You do not have permission to change the deal stage.",
    "crm.permissions.cannotConvert": "You do not have permission to convert a lead into a deal.",
    "crm.permissions.cannotMarkWon": "You do not have permission to mark a deal as won.",
    "crm.permissions.cannotMarkLost": "You do not have permission to mark a deal as lost.",
    "crm.permissions.cannotOverrideStageRequirements":
      "You do not have permission to override stage requirements.",
    "crm.permissions.cannotManageInterests": "You do not have permission to manage unit interest.",

    // --- contacts ---
    "crm.permissions.cannotMerge": "You do not have permission to merge contacts.",

    // --- activities, notes, showings ---
    "crm.permissions.cannotComplete": "You do not have permission to complete an activity.",
    "crm.permissions.cannotCancel": "You do not have permission to cancel.",
    "crm.permissions.cannotReopen": "You do not have permission to reopen a record.",
    "crm.permissions.cannotRevise": "You do not have permission to create a note revision.",
    "crm.permissions.cannotSchedule": "You do not have permission to schedule a showing.",

    // --- reservation ---
    "crm.permissions.cannotReserve": "You do not have permission to reserve a unit.",
    "crm.permissions.cannotConfirmReservation":
      "You do not have permission to confirm a reservation.",
    "crm.permissions.cannotReleaseReservation":
      "You do not have permission to release a reservation.",

    // --- files, import, export, analytics ---
    "crm.permissions.cannotUpload": "You do not have permission to upload files.",
    "crm.permissions.cannotDownload": "You do not have permission to download files.",
    "crm.permissions.cannotImport": "You do not have permission to import.",
    "crm.permissions.cannotExport": "You do not have permission to export.",
    "crm.permissions.cannotViewAnalytics": "You do not have permission to view analytics.",
    "crm.permissions.cannotManageDictionaries":
      "You do not have permission to manage CRM dictionaries.",
    "crm.permissions.cannotManageTeams": "You do not have permission to manage sales teams.",

    // --- restricted data ---
    "crm.permissions.maskedValue": "•••",
    "crm.permissions.sensitiveHidden": "Sensitive field hidden",
    "crm.permissions.sensitiveHiddenHint":
      "Seeing the full phone number and email requires the sensitive-data permission.",
    "crm.permissions.confidentialHidden": "Confidential file",
    "crm.permissions.confidentialHiddenHint":
      "Viewing and downloading confidential files requires a separate permission.",
    "crm.permissions.privateHidden": "Private records are hidden",
    "crm.permissions.privateHiddenHint":
      "Private notes and activities are visible only to their author, the assignee and holders of the special permission.",
  },
};
