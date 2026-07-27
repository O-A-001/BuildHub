// Замимаҳои CRM: боркунӣ, боргирӣ, бойгонӣ, файли махфӣ.
//
// Маҳдудиятҳо аз backend меоянд ва ҳеҷ гоҳ дар frontend такрор намешаванд:
// ҳаҷми ниҳоӣ `CRM_ATTACHMENT_MAX_MB` (пешфарз 25 МБ) ва рӯйхати навъҳои
// иҷозатдодашуда дар `services_attachments.ALLOWED_BY_ATTACHMENT_TYPE`.
// Барои ҳамин матнҳо БЕ рақами сахткодшуда навишта шудаанд — қимати воқеӣ дар
// назди матн аз ҷавоби сервер нишон дода мешавад.
//
// `crm.files.type.*` — номи навъи замима (`CRMAttachmentType` дар
// `attachment_models.py`). Ин калидҳо ин ҷоянд, зеро `CRMAttachmentType` ба
// реестри `/crm/meta/enums/` дохил НЕСТ ва label-и тарҷумашуда намедиҳад.

import type { CrmNamespace } from "./types";

export const files: CrmNamespace = {
  tg: {
    // --- рӯйхат ---
    "crm.files.title": "Файлҳо",
    "crm.files.empty": "Ҳанӯз файл нест",
    "crm.files.emptyHint": "Файлро бор кунед ё онро ба ин ҷо кашед.",
    "crm.files.count": "Шумораи файлҳо",
    "crm.files.includeArchived": "Бо файлҳои бойгонӣ",

    // --- боркунӣ ---
    "crm.files.upload": "Боркунии файл",
    "crm.files.uploadHint": "Файлро интихоб кунед ё ба майдон кашед.",
    "crm.files.chooseFile": "Файлро интихоб кунед",
    "crm.files.dropHere": "Файлро ба ин ҷо кашед",
    "crm.files.uploading": "Бор шуда истодааст...",
    "crm.files.uploadProgress": "Пешрафти боркунӣ",
    "crm.files.uploadSucceeded": "Файл бор карда шуд",
    "crm.files.uploadFailed": "Боркунӣ иҷро нашуд",
    "crm.files.cancelUpload": "Боркуниро бекор кардан",
    "crm.files.retryUpload": "Боркуниро такрор кардан",
    "crm.files.replace": "Иваз кардан",

    // --- боргирӣ ---
    "crm.files.download": "Боргирӣ",
    "crm.files.downloading": "Боргирӣ шуда истодааст...",
    "crm.files.downloadFailed": "Боргирӣ иҷро нашуд",
    "crm.files.linkExpired": "Мӯҳлати истинод гузашт",
    "crm.files.linkExpiredHint": "Истинодҳои боргирӣ муваққатианд. Истиноди навро гиред.",
    "crm.files.regenerateLink": "Истиноди нав гирифтан",
    "crm.files.previewUnavailable": "Пешнамоиш барои ин навъи файл дастрас нест",

    // --- бойгонӣ ва ҳазф ---
    "crm.files.archive": "Ба бойгонӣ",
    "crm.files.archived": "Дар бойгонӣ",
    "crm.files.restore": "Барқарор кардан",
    "crm.files.delete": "Ҳазф",
    "crm.files.confirmArchive": "Ин файл ба бойгонӣ гузаронида шавад?",
    "crm.files.confirmRestore": "Ин файл аз бойгонӣ баргардонида шавад?",
    "crm.files.confirmDelete": "Ин файл ҳазф карда шавад? Амал бебозгашт аст.",

    // --- майдонҳо ---
    "crm.files.name": "Номи файл",
    "crm.files.type": "Навъи замима",
    "crm.files.size": "Ҳаҷм",
    "crm.files.contentType": "Формат",
    "crm.files.uploadedBy": "Бор кардааст",
    "crm.files.uploadedAt": "Санаи боркунӣ",
    "crm.files.maxSize": "Ҳаҷми ниҳоӣ",
    "crm.files.allowedTypes": "Форматҳои иҷозатдодашуда",

    // --- махфият ---
    "crm.files.confidential": "Махфӣ",
    "crm.files.confidentialHint":
      "Файли махфӣ танҳо ба соҳиби иҷозати «дидани файлҳои махфӣ» дида мешавад.",
    "crm.files.markConfidential": "Ҳамчун махфӣ қайд кардан",
    "crm.files.unmarkConfidential": "Қайди махфиро бардоштан",

    // --- хатоҳои интихоби файл (пеш аз фиристодан) ---
    "crm.files.tooLarge": "Ҳаҷми файл аз ҳадди иҷозатдодашуда зиёд аст",
    "crm.files.typeNotAllowed": "Ин формати файл иҷозат дода намешавад",
    "crm.files.extensionMismatch": "Пасванди файл ба мазмуни он мувофиқ нест",
    "crm.files.emptyFile": "Файл холӣ аст",
    "crm.files.nameTooLong": "Номи файл хеле дароз аст",

    // --- навъҳои замима ---
    "crm.files.type.identity_reference": "Ҳуҷҷати шахсият",
    "crm.files.type.customer_document": "Ҳуҷҷати муштарӣ",
    "crm.files.type.application": "Ариза",
    "crm.files.type.proposal": "Пешниҳод",
    "crm.files.type.price_offer": "Пешниҳоди нарх",
    "crm.files.type.reservation_form": "Варақаи банд",
    "crm.files.type.photo": "Сурат",
    "crm.files.type.call_recording_reference": "Сабти сӯҳбат",
    "crm.files.type.other": "Дигар",
  },

  ru: {
    // --- список ---
    "crm.files.title": "Файлы",
    "crm.files.empty": "Файлов пока нет",
    "crm.files.emptyHint": "Загрузите файл или перетащите его сюда.",
    "crm.files.count": "Количество файлов",
    "crm.files.includeArchived": "С архивными файлами",

    // --- загрузка ---
    "crm.files.upload": "Загрузить файл",
    "crm.files.uploadHint": "Выберите файл или перетащите его в поле.",
    "crm.files.chooseFile": "Выберите файл",
    "crm.files.dropHere": "Перетащите файл сюда",
    "crm.files.uploading": "Загрузка...",
    "crm.files.uploadProgress": "Прогресс загрузки",
    "crm.files.uploadSucceeded": "Файл загружен",
    "crm.files.uploadFailed": "Загрузка не выполнена",
    "crm.files.cancelUpload": "Отменить загрузку",
    "crm.files.retryUpload": "Повторить загрузку",
    "crm.files.replace": "Заменить",

    // --- скачивание ---
    "crm.files.download": "Скачать",
    "crm.files.downloading": "Скачивание...",
    "crm.files.downloadFailed": "Скачивание не выполнено",
    "crm.files.linkExpired": "Срок ссылки истёк",
    "crm.files.linkExpiredHint": "Ссылки на скачивание временные. Получите новую ссылку.",
    "crm.files.regenerateLink": "Получить новую ссылку",
    "crm.files.previewUnavailable": "Предпросмотр для этого типа файла недоступен",

    // --- архив и удаление ---
    "crm.files.archive": "В архив",
    "crm.files.archived": "В архиве",
    "crm.files.restore": "Восстановить",
    "crm.files.delete": "Удалить",
    "crm.files.confirmArchive": "Отправить этот файл в архив?",
    "crm.files.confirmRestore": "Восстановить этот файл из архива?",
    "crm.files.confirmDelete": "Удалить этот файл? Действие необратимо.",

    // --- поля ---
    "crm.files.name": "Имя файла",
    "crm.files.type": "Тип вложения",
    "crm.files.size": "Размер",
    "crm.files.contentType": "Формат",
    "crm.files.uploadedBy": "Загрузил",
    "crm.files.uploadedAt": "Дата загрузки",
    "crm.files.maxSize": "Максимальный размер",
    "crm.files.allowedTypes": "Разрешённые форматы",

    // --- конфиденциальность ---
    "crm.files.confidential": "Конфиденциально",
    "crm.files.confidentialHint":
      "Конфиденциальный файл виден только обладателю права на просмотр конфиденциальных файлов.",
    "crm.files.markConfidential": "Пометить конфиденциальным",
    "crm.files.unmarkConfidential": "Снять пометку конфиденциальности",

    // --- ошибки выбора файла (до отправки) ---
    "crm.files.tooLarge": "Размер файла превышает допустимый",
    "crm.files.typeNotAllowed": "Этот формат файла не разрешён",
    "crm.files.extensionMismatch": "Расширение файла не соответствует его содержимому",
    "crm.files.emptyFile": "Файл пустой",
    "crm.files.nameTooLong": "Имя файла слишком длинное",

    // --- типы вложений ---
    "crm.files.type.identity_reference": "Документ, удостоверяющий личность",
    "crm.files.type.customer_document": "Документ клиента",
    "crm.files.type.application": "Заявление",
    "crm.files.type.proposal": "Предложение",
    "crm.files.type.price_offer": "Ценовое предложение",
    "crm.files.type.reservation_form": "Бланк брони",
    "crm.files.type.photo": "Фото",
    "crm.files.type.call_recording_reference": "Запись разговора",
    "crm.files.type.other": "Другое",
  },

  en: {
    // --- list ---
    "crm.files.title": "Files",
    "crm.files.empty": "No files yet",
    "crm.files.emptyHint": "Upload a file or drag it here.",
    "crm.files.count": "File count",
    "crm.files.includeArchived": "Include archived files",

    // --- upload ---
    "crm.files.upload": "Upload a file",
    "crm.files.uploadHint": "Pick a file or drag it into the area.",
    "crm.files.chooseFile": "Choose a file",
    "crm.files.dropHere": "Drop the file here",
    "crm.files.uploading": "Uploading...",
    "crm.files.uploadProgress": "Upload progress",
    "crm.files.uploadSucceeded": "File uploaded",
    "crm.files.uploadFailed": "The upload failed",
    "crm.files.cancelUpload": "Cancel the upload",
    "crm.files.retryUpload": "Retry the upload",
    "crm.files.replace": "Replace",

    // --- download ---
    "crm.files.download": "Download",
    "crm.files.downloading": "Downloading...",
    "crm.files.downloadFailed": "The download failed",
    "crm.files.linkExpired": "The link has expired",
    "crm.files.linkExpiredHint": "Download links are temporary. Request a fresh link.",
    "crm.files.regenerateLink": "Get a fresh link",
    "crm.files.previewUnavailable": "No preview is available for this file type",

    // --- archive and delete ---
    "crm.files.archive": "Archive",
    "crm.files.archived": "Archived",
    "crm.files.restore": "Restore",
    "crm.files.delete": "Delete",
    "crm.files.confirmArchive": "Move this file to the archive?",
    "crm.files.confirmRestore": "Restore this file from the archive?",
    "crm.files.confirmDelete": "Delete this file? This cannot be undone.",

    // --- fields ---
    "crm.files.name": "File name",
    "crm.files.type": "Attachment type",
    "crm.files.size": "Size",
    "crm.files.contentType": "Format",
    "crm.files.uploadedBy": "Uploaded by",
    "crm.files.uploadedAt": "Uploaded at",
    "crm.files.maxSize": "Maximum size",
    "crm.files.allowedTypes": "Allowed formats",

    // --- confidentiality ---
    "crm.files.confidential": "Confidential",
    "crm.files.confidentialHint":
      "A confidential file is visible only to holders of the confidential-files permission.",
    "crm.files.markConfidential": "Mark as confidential",
    "crm.files.unmarkConfidential": "Remove the confidential mark",

    // --- file selection errors (before upload) ---
    "crm.files.tooLarge": "The file is larger than allowed",
    "crm.files.typeNotAllowed": "This file format is not allowed",
    "crm.files.extensionMismatch": "The file extension does not match its content",
    "crm.files.emptyFile": "The file is empty",
    "crm.files.nameTooLong": "The file name is too long",

    // --- attachment types ---
    "crm.files.type.identity_reference": "Identity document",
    "crm.files.type.customer_document": "Customer document",
    "crm.files.type.application": "Application",
    "crm.files.type.proposal": "Proposal",
    "crm.files.type.price_offer": "Price offer",
    "crm.files.type.reservation_form": "Reservation form",
    "crm.files.type.photo": "Photo",
    "crm.files.type.call_recording_reference": "Call recording",
    "crm.files.type.other": "Other",
  },
};
