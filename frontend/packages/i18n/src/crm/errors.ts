// Матни хатоҳои CRM — бо `code`-и backend калид карда мешаванд.
//
// Манбаи рӯйхат: `backend/apps/common/api/errors.py` (синфи `ErrorCode`) ва
// кодҳои маҳаллии хидматҳои CRM (`services_exports.py`, `services_attachments.py`).
// Envelope-и backend: `{"error": {"code", "message", "details", "request_id"}}`.
//
// Чаро калид `code` аст, на матни backend: матни backend тоҷикист ва барои
// корбари ru/en тарҷума намешавад, ва тағйири он дар backend набояд UI-ро
// вайрон кунад.
//
// Ҳар матн бояд АМАЛКАРДАНӢ бошад: корбар пас аз хондан бифаҳмад, ки чӣ кор
// кунад (саҳифаро нав кунад, объекти дигар интихоб кунад, ба маъмур муроҷиат
// кунад). Танҳо «Хатогӣ рӯй дод» кофӣ нест.

import type { CrmNamespace } from "./types";

export const errors: CrmNamespace = {
  tg: {
    // --- матни интерфейси хато ---
    "crm.errors.title": "Амал иҷро нашуд",
    "crm.errors.unknown": "Хатои номаълум рӯй дод. Аз нав кӯшиш кунед.",
    "crm.errors.network": "Пайвасти шабака нест. Интернетро тафтиш карда, аз нав кӯшиш кунед.",
    "crm.errors.forbidden": "Барои ин амал иҷозат надоред.",
    "crm.errors.notFound": "Сатр ёфт нашуд — эҳтимол он ҳазф шудааст.",
    "crm.errors.customer_not_found":
      "Барои ин контакт ҳанӯз профили муштарӣ сохта нашудааст.",
    "crm.errors.requestId": "Рамзи дархост",
    "crm.errors.copyRequestId": "Нусхаи рамзи дархост",
    "crm.errors.requestIdCopied": "Рамзи дархост нусха гирифта шуд",
    "crm.errors.detailsTitle": "Тафсилоти хато",
    "crm.errors.fieldErrorsTitle": "Хатоҳо дар майдонҳо",
    "crm.errors.reload": "Саҳифаро нав кардан",
    "crm.errors.retry": "Аз нав кӯшиш кардан",
    "crm.errors.dismiss": "Пӯшидан",
    "crm.errors.reportHint": "Ҳангоми муроҷиат ба дастгирӣ рамзи дархостро нишон диҳед.",

    // --- optimistic locking ва низоъҳои умумӣ ---
    "crm.errors.stale_version":
      "Маълумот аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед ва аз нав кӯшиш кунед.",
    "crm.errors.expected_version_required":
      "Версияи интизорӣ фиристода нашуд. Саҳифаро нав кунед ва амалро такрор кунед.",
    "crm.errors.invalid_expected_version":
      "Версияи интизорӣ нодуруст аст. Саҳифаро нав кунед ва амалро такрор кунед.",
    "crm.errors.conflict":
      "Ҳолати ҷории сатр ин амалро қабул намекунад. Саҳифаро нав карда, аз нав кӯшиш кунед.",
    "crm.errors.validation_error":
      "Маълумот нодуруст аст. Майдонҳои нишондодашударо ислоҳ кунед.",
    "crm.errors.permission_denied":
      "Барои ин амал иҷозат надоред. Ба маъмури ширкат муроҷиат кунед.",
    "crm.errors.not_found": "Сатр ёфт нашуд — эҳтимол он ҳазф ё ба бойгонӣ гузаронида шудааст.",
    "crm.errors.authentication_required": "Сессия анҷом ёфт. Аз нав ворид шавед.",
    "crm.errors.tenant_mismatch": "Ин сатр ба ширкати дигар тааллуқ дорад.",
    "crm.errors.cross_tenant_reference":
      "Истинод ба сатри ширкати дигар иҷозат дода намешавад. Сатри ширкати худро интихоб кунед.",
    "crm.errors.business_rule_violation":
      "Қоидаи бизнес иҷозат намедиҳад. Шартҳои амалро тафтиш кунед.",
    "crm.errors.invalid_state_transition":
      "Ин тағйири ҳолат иҷозат дода намешавад. Рӯйхати амалҳои дастрасро нав кунед.",
    "crm.errors.invalid_status_transition":
      "Ин тағйири ҳолат иҷозат дода намешавад. Рӯйхати амалҳои дастрасро нав кунед.",
    "crm.errors.immutable_record": "Ин сатр тағйирнопазир аст ва таҳрир намешавад.",
    "crm.errors.bulk_limit_exceeded":
      "Шумораи сатрҳои интихобшуда аз ҳадди амалиёти оммавӣ зиёд аст. Камтар интихоб кунед.",
    "crm.errors.rate_limited": "Дархостҳо хеле зиёданд. Каме интизор шуда, аз нав кӯшиш кунед.",
    "crm.errors.rate_limit_exceeded":
      "Дархостҳо хеле зиёданд. Каме интизор шуда, аз нав кӯшиш кунед.",
    "crm.errors.service_unavailable":
      "Хизматрасонӣ муваққатан дастнорас аст. Пас аз чанд дақиқа аз нав кӯшиш кунед.",
    "crm.errors.internal_error":
      "Хатои дохилии сервер. Аз нав кӯшиш кунед; агар такрор шавад, рамзи дархостро ба дастгирӣ диҳед.",
    "crm.errors.idempotency_key_conflict":
      "Ҳамин калиди такрорнашавӣ бо маълумоти дигар истифода шудааст. Саҳифаро нав кунед.",
    "crm.errors.idempotency_in_progress":
      "Дархости қаблӣ ҳанӯз коркард мешавад. Каме интизор шавед.",

    // --- контактҳо ---
    "crm.errors.duplicate_contact":
      "Контакт бо ҳамин телефон ё почта аллакай вуҷуд дорад. Контакти мавҷударо кушоед ё сохтанро маҷбуран тасдиқ кунед.",
    "crm.errors.contact_merge_conflict":
      "Муттаҳидсозии контактҳо иҷро нашуд: маълумоти онҳо зид аст. Ҳарду контактро аз нав кушоед ва майдонҳои зидро дастӣ ҳал кунед.",

    // --- lead ва deal ---
    "crm.errors.invalid_lead_transition":
      "Ин тағйири ҳолати lead иҷозат дода намешавад. Рӯйхати амалҳои дастрасро нав кунед.",
    "crm.errors.lead_already_converted":
      "Lead аллакай ба deal табдил ёфтааст. Deal-и мавҷударо кушоед.",
    "crm.errors.invalid_deal_stage_transition":
      "Ин ҳаракати марҳилаи deal иҷозат дода намешавад — эҳтимол deal аллакай хотима ёфтааст.",
    "crm.errors.missing_stage_requirements":
      "Марҳилаи ҳадаф талаботи иҷронашуда дорад. Майдонҳои нишондодашударо пур карда, аз нав кӯшиш кунед.",
    "crm.errors.duplicate_unit_interest":
      "Ин объект дар deal аллакай таваҷҷуҳи фаъол дорад. Сатри мавҷударо кушоед ё аввал онро рад кунед.",

    // --- фаъолият ва ёддошт ---
    "crm.errors.invalid_activity_transition":
      "Ин тағйири ҳолати фаъолият иҷозат дода намешавад. Рӯйхати амалҳои дастрасро нав кунед.",
    "crm.errors.activity_schedule_conflict":
      "Вақти интихобшуда бо фаъолияти дигари ҳамон иҷрокунанда мепайвандад. Вақти дигарро интихоб кунед.",
    "crm.errors.note_not_current":
      "Ин ревизияи ёддошт дигар ҷорӣ нест. Ёддоштро аз нав кушоед ва аз сатри ҷорӣ таҳрир кунед.",

    // --- банди объект ---
    "crm.errors.unit_not_available":
      "Объект барои банд дастрас нест. Ҳолати объектро нав карда, объекти дигарро интихоб кунед.",
    "crm.errors.unit_already_reserved":
      "Объект аллакай банд шудааст. Банди фаъолро кушоед ё объекти дигарро интихоб кунед.",
    "crm.errors.reservation_expired": "Мӯҳлати банд гузаштааст. Барои идома банди нав созед.",
    "crm.errors.reservation_conflict":
      "Банд бо банди дигари ҳамон объект зид аст. Рӯйхатро нав карда, аз нав кӯшиш кунед.",
    "crm.errors.reservation_not_active":
      "Банд фаъол нест — ин амал танҳо барои банди фаъол дастрас аст.",
    "crm.errors.reservation_already_confirmed":
      "Банд аллакай тасдиқ шудааст. Барои тағйир аввал онро озод кунед.",
    "crm.errors.invalid_hold_duration":
      "Мӯҳлати банд нодуруст аст. Мӯҳлатро дар ҳудуди иҷозатдодашуда интихоб кунед.",

    // --- воридот ва содирот ---
    "crm.errors.import_invalid_file":
      "Файли воридот хонда нашуд. Файли CSV ё XLSX-и дурустро бор кунед.",
    "crm.errors.import_invalid_headers":
      "Сарлавҳаҳои файл ба шакли интизорӣ мувофиқ нестанд. Мутобиқати сутунҳоро ислоҳ кунед.",
    "crm.errors.import_not_ready":
      "Воридот барои тасдиқ омода нест. Анҷоми санҷишро интизор шавед.",
    "crm.errors.import_already_confirmed": "Ин воридот аллакай тасдиқ шудааст.",
    "crm.errors.export_not_ready":
      "Файли содирот ҳанӯз тайёр нест. Пас аз анҷоми коркард боргирӣ кунед.",
    "crm.errors.export_failed": "Содирот бо хато анҷом ёфт. Дархости содиротро аз нав созед.",
    "crm.errors.export_expired":
      "Мӯҳлати нигоҳдории файли содирот гузаштааст. Содироти навро оғоз кунед.",

    // --- файлҳо ---
    "crm.errors.file_not_found": "Файл ёфт нашуд — эҳтимол он ҳазф шудааст.",
    "crm.errors.file_access_denied": "Барои ин файл дастрасӣ надоред.",
    "crm.errors.file_too_large": "Ҳаҷми файл аз ҳадди иҷозатдодашуда зиёд аст.",
    "crm.errors.file_type_not_allowed": "Ин навъи файл иҷозат дода намешавад.",
    "crm.errors.file_extension_mismatch":
      "Пасванди файл ба мазмуни воқеии он мувофиқ нест. Файли дурустро интихоб кунед.",
  },

  ru: {
    // --- интерфейс ошибки ---
    "crm.errors.title": "Действие не выполнено",
    "crm.errors.unknown": "Произошла неизвестная ошибка. Повторите попытку.",
    "crm.errors.network": "Нет соединения с сетью. Проверьте интернет и повторите попытку.",
    "crm.errors.forbidden": "У вас нет прав на это действие.",
    "crm.errors.notFound": "Запись не найдена — вероятно, она удалена.",
    "crm.errors.customer_not_found": "Для этого контакта ещё не создан профиль клиента.",
    "crm.errors.requestId": "Идентификатор запроса",
    "crm.errors.copyRequestId": "Скопировать идентификатор запроса",
    "crm.errors.requestIdCopied": "Идентификатор запроса скопирован",
    "crm.errors.detailsTitle": "Детали ошибки",
    "crm.errors.fieldErrorsTitle": "Ошибки в полях",
    "crm.errors.reload": "Обновить страницу",
    "crm.errors.retry": "Повторить попытку",
    "crm.errors.dismiss": "Закрыть",
    "crm.errors.reportHint": "При обращении в поддержку укажите идентификатор запроса.",

    // --- оптимистическая блокировка и общие конфликты ---
    "crm.errors.stale_version":
      "Данные изменены другим пользователем. Обновите страницу и повторите попытку.",
    "crm.errors.expected_version_required":
      "Ожидаемая версия не отправлена. Обновите страницу и повторите действие.",
    "crm.errors.invalid_expected_version":
      "Ожидаемая версия некорректна. Обновите страницу и повторите действие.",
    "crm.errors.conflict":
      "Текущее состояние записи не допускает это действие. Обновите страницу и повторите попытку.",
    "crm.errors.validation_error": "Данные некорректны. Исправьте отмеченные поля.",
    "crm.errors.permission_denied":
      "У вас нет прав на это действие. Обратитесь к администратору компании.",
    "crm.errors.not_found": "Запись не найдена — вероятно, она удалена или отправлена в архив.",
    "crm.errors.authentication_required": "Сессия завершена. Войдите заново.",
    "crm.errors.tenant_mismatch": "Эта запись принадлежит другой компании.",
    "crm.errors.cross_tenant_reference":
      "Ссылка на запись другой компании недопустима. Выберите запись своей компании.",
    "crm.errors.business_rule_violation":
      "Бизнес-правило не допускает это действие. Проверьте условия операции.",
    "crm.errors.invalid_state_transition":
      "Такой переход состояния запрещён. Обновите список доступных действий.",
    "crm.errors.invalid_status_transition":
      "Такой переход статуса запрещён. Обновите список доступных действий.",
    "crm.errors.immutable_record": "Эта запись неизменяема и не подлежит редактированию.",
    "crm.errors.bulk_limit_exceeded":
      "Выбрано больше строк, чем допускает массовая операция. Выберите меньше строк.",
    "crm.errors.rate_limited": "Слишком много запросов. Подождите немного и повторите попытку.",
    "crm.errors.rate_limit_exceeded":
      "Слишком много запросов. Подождите немного и повторите попытку.",
    "crm.errors.service_unavailable":
      "Сервис временно недоступен. Повторите попытку через несколько минут.",
    "crm.errors.internal_error":
      "Внутренняя ошибка сервера. Повторите попытку; если повторится — передайте в поддержку идентификатор запроса.",
    "crm.errors.idempotency_key_conflict":
      "Тот же ключ идемпотентности уже использован с другими данными. Обновите страницу.",
    "crm.errors.idempotency_in_progress":
      "Предыдущий запрос ещё обрабатывается. Немного подождите.",

    // --- контакты ---
    "crm.errors.duplicate_contact":
      "Контакт с таким телефоном или почтой уже существует. Откройте существующий контакт или подтвердите создание принудительно.",
    "crm.errors.contact_merge_conflict":
      "Объединение контактов не выполнено: их данные конфликтуют. Откройте оба контакта заново и разрешите конфликтные поля вручную.",

    // --- лиды и сделки ---
    "crm.errors.invalid_lead_transition":
      "Такой переход статуса лида запрещён. Обновите список доступных действий.",
    "crm.errors.lead_already_converted":
      "Лид уже преобразован в сделку. Откройте существующую сделку.",
    "crm.errors.invalid_deal_stage_transition":
      "Такое перемещение стадии сделки запрещено — вероятно, сделка уже закрыта.",
    "crm.errors.missing_stage_requirements":
      "У целевой стадии есть невыполненные требования. Заполните отмеченные поля и повторите попытку.",
    "crm.errors.duplicate_unit_interest":
      "У этого объекта в сделке уже есть активный интерес. Откройте существующую запись или сначала отклоните её.",

    // --- активности и заметки ---
    "crm.errors.invalid_activity_transition":
      "Такой переход статуса активности запрещён. Обновите список доступных действий.",
    "crm.errors.activity_schedule_conflict":
      "Выбранное время пересекается с другой активностью того же исполнителя. Выберите другое время.",
    "crm.errors.note_not_current":
      "Эта ревизия заметки больше не текущая. Откройте заметку заново и правьте текущую версию.",

    // --- бронирование объекта ---
    "crm.errors.unit_not_available":
      "Объект недоступен для брони. Обновите статус объекта или выберите другой объект.",
    "crm.errors.unit_already_reserved":
      "Объект уже забронирован. Откройте активную бронь или выберите другой объект.",
    "crm.errors.reservation_expired": "Срок брони истёк. Для продолжения создайте новую бронь.",
    "crm.errors.reservation_conflict":
      "Бронь конфликтует с другой бронью этого объекта. Обновите список и повторите попытку.",
    "crm.errors.reservation_not_active":
      "Бронь не активна — это действие доступно только для активной брони.",
    "crm.errors.reservation_already_confirmed":
      "Бронь уже подтверждена. Чтобы изменить её, сначала освободите объект.",
    "crm.errors.invalid_hold_duration":
      "Срок брони некорректен. Выберите срок в пределах допустимого диапазона.",

    // --- импорт и экспорт ---
    "crm.errors.import_invalid_file":
      "Файл импорта не прочитан. Загрузите корректный файл CSV или XLSX.",
    "crm.errors.import_invalid_headers":
      "Заголовки файла не совпадают с ожидаемыми. Исправьте сопоставление колонок.",
    "crm.errors.import_not_ready": "Импорт не готов к подтверждению. Дождитесь окончания проверки.",
    "crm.errors.import_already_confirmed": "Этот импорт уже подтверждён.",
    "crm.errors.export_not_ready":
      "Файл экспорта ещё не готов. Скачайте его после завершения обработки.",
    "crm.errors.export_failed": "Экспорт завершился с ошибкой. Создайте запрос на экспорт заново.",
    "crm.errors.export_expired": "Срок хранения файла экспорта истёк. Запустите новый экспорт.",

    // --- файлы ---
    "crm.errors.file_not_found": "Файл не найден — вероятно, он удалён.",
    "crm.errors.file_access_denied": "У вас нет доступа к этому файлу.",
    "crm.errors.file_too_large": "Размер файла превышает допустимый.",
    "crm.errors.file_type_not_allowed": "Этот тип файла не разрешён.",
    "crm.errors.file_extension_mismatch":
      "Расширение файла не соответствует его реальному содержимому. Выберите корректный файл.",
  },

  en: {
    // --- error UI ---
    "crm.errors.title": "The action did not go through",
    "crm.errors.unknown": "An unknown error occurred. Please try again.",
    "crm.errors.network": "No network connection. Check your internet and try again.",
    "crm.errors.forbidden": "You do not have permission for this action.",
    "crm.errors.notFound": "The record was not found — it has probably been deleted.",
    "crm.errors.customer_not_found": "This contact has no customer profile yet.",
    "crm.errors.requestId": "Request ID",
    "crm.errors.copyRequestId": "Copy the request ID",
    "crm.errors.requestIdCopied": "Request ID copied",
    "crm.errors.detailsTitle": "Error details",
    "crm.errors.fieldErrorsTitle": "Field errors",
    "crm.errors.reload": "Reload the page",
    "crm.errors.retry": "Try again",
    "crm.errors.dismiss": "Dismiss",
    "crm.errors.reportHint": "Quote the request ID when you contact support.",

    // --- optimistic locking and generic conflicts ---
    "crm.errors.stale_version":
      "Another user changed this data. Reload the page and try again.",
    "crm.errors.expected_version_required":
      "The expected version was not sent. Reload the page and repeat the action.",
    "crm.errors.invalid_expected_version":
      "The expected version is not valid. Reload the page and repeat the action.",
    "crm.errors.conflict":
      "The current state of the record does not allow this action. Reload the page and try again.",
    "crm.errors.validation_error": "The data is not valid. Fix the highlighted fields.",
    "crm.errors.permission_denied":
      "You do not have permission for this action. Contact your company administrator.",
    "crm.errors.not_found":
      "The record was not found — it has probably been deleted or archived.",
    "crm.errors.authentication_required": "Your session has ended. Sign in again.",
    "crm.errors.tenant_mismatch": "This record belongs to another company.",
    "crm.errors.cross_tenant_reference":
      "Referencing a record of another company is not allowed. Pick a record of your own company.",
    "crm.errors.business_rule_violation":
      "A business rule blocks this action. Check the conditions of the operation.",
    "crm.errors.invalid_state_transition":
      "This state transition is not allowed. Refresh the list of available actions.",
    "crm.errors.invalid_status_transition":
      "This status transition is not allowed. Refresh the list of available actions.",
    "crm.errors.immutable_record": "This record is immutable and cannot be edited.",
    "crm.errors.bulk_limit_exceeded":
      "You selected more rows than the bulk operation allows. Select fewer rows.",
    "crm.errors.rate_limited": "Too many requests. Wait a moment and try again.",
    "crm.errors.rate_limit_exceeded": "Too many requests. Wait a moment and try again.",
    "crm.errors.service_unavailable":
      "The service is temporarily unavailable. Try again in a few minutes.",
    "crm.errors.internal_error":
      "Internal server error. Try again; if it keeps happening, give the request ID to support.",
    "crm.errors.idempotency_key_conflict":
      "The same idempotency key was already used with different data. Reload the page.",
    "crm.errors.idempotency_in_progress":
      "The previous request is still being processed. Please wait a moment.",

    // --- contacts ---
    "crm.errors.duplicate_contact":
      "A contact with this phone or email already exists. Open the existing contact or force the creation.",
    "crm.errors.contact_merge_conflict":
      "The contacts could not be merged: their data conflicts. Reopen both contacts and resolve the conflicting fields manually.",

    // --- leads and deals ---
    "crm.errors.invalid_lead_transition":
      "This lead status transition is not allowed. Refresh the list of available actions.",
    "crm.errors.lead_already_converted":
      "The lead has already been converted into a deal. Open the existing deal.",
    "crm.errors.invalid_deal_stage_transition":
      "This deal stage move is not allowed — the deal has probably already been closed.",
    "crm.errors.missing_stage_requirements":
      "The target stage has unmet requirements. Fill in the highlighted fields and try again.",
    "crm.errors.duplicate_unit_interest":
      "This unit already has an active interest in the deal. Open the existing record or reject it first.",

    // --- activities and notes ---
    "crm.errors.invalid_activity_transition":
      "This activity status transition is not allowed. Refresh the list of available actions.",
    "crm.errors.activity_schedule_conflict":
      "The chosen time overlaps another activity of the same assignee. Pick a different time.",
    "crm.errors.note_not_current":
      "This note revision is no longer the current one. Reopen the note and edit the current revision.",

    // --- unit reservation ---
    "crm.errors.unit_not_available":
      "The unit is not available for reservation. Refresh its status or pick another unit.",
    "crm.errors.unit_already_reserved":
      "The unit is already reserved. Open the active reservation or pick another unit.",
    "crm.errors.reservation_expired":
      "The reservation has expired. Create a new reservation to continue.",
    "crm.errors.reservation_conflict":
      "The reservation conflicts with another reservation of this unit. Refresh the list and try again.",
    "crm.errors.reservation_not_active":
      "The reservation is not active — this action is only available for an active reservation.",
    "crm.errors.reservation_already_confirmed":
      "The reservation is already confirmed. Release it first if you need to change it.",
    "crm.errors.invalid_hold_duration":
      "The hold duration is not valid. Pick a duration within the allowed range.",

    // --- import and export ---
    "crm.errors.import_invalid_file":
      "The import file could not be read. Upload a valid CSV or XLSX file.",
    "crm.errors.import_invalid_headers":
      "The file headers do not match the expected ones. Fix the column mapping.",
    "crm.errors.import_not_ready":
      "The import is not ready to be confirmed. Wait for the validation to finish.",
    "crm.errors.import_already_confirmed": "This import has already been confirmed.",
    "crm.errors.export_not_ready":
      "The export file is not ready yet. Download it once processing finishes.",
    "crm.errors.export_failed": "The export failed. Create the export request again.",
    "crm.errors.export_expired": "The export file has expired. Start a new export.",

    // --- files ---
    "crm.errors.file_not_found": "The file was not found — it has probably been deleted.",
    "crm.errors.file_access_denied": "You do not have access to this file.",
    "crm.errors.file_too_large": "The file is larger than allowed.",
    "crm.errors.file_type_not_allowed": "This file type is not allowed.",
    "crm.errors.file_extension_mismatch":
      "The file extension does not match its actual content. Pick a valid file.",
  },
};
