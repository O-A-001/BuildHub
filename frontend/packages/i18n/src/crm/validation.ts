// Матни санҷиши форма (валидатсияи тарафи клиент).
//
// Матнҳо БЕ placeholder (`{min}`, `{max}`) навишта шудаанд: пакет функсияи
// интерполятсия надорад ва сатри ҳалнашуда ба корбар мерасид. Ҳудуди воқеӣ дар
// худи майдон нишон дода мешавад (`min`/`max`/`maxLength` ва матни ёридиҳанда),
// бинобар ин паём метавонад умумӣ бошад ва ҳамон қадар фаҳмо мемонад.
//
// Хатоҳои сервер (`validation_error` + `details`) ба `crm.errors.*` тааллуқ
// доранд — ин ҷо ТАНҲО санҷиши пеш аз фиристодан аст.

import type { CrmNamespace } from "./types";

export const validation: CrmNamespace = {
  tg: {
    // --- умумӣ ---
    "crm.validation.required": "Ин майдон ҳатмист.",
    "crm.validation.invalid": "Қимат нодуруст аст.",
    "crm.validation.emptyNotAllowed": "Қимати холӣ иҷозат дода намешавад.",
    "crm.validation.whitespaceOnly": "Матн танҳо аз фосила иборат буда наметавонад.",
    "crm.validation.duplicateValue": "Ин қимат аллакай истифода шудааст.",
    "crm.validation.selectValue": "Қиматро аз рӯйхат интихоб кунед.",
    "crm.validation.selectAtLeastOne": "Ҳадди ақал як сатрро интихоб кунед.",
    "crm.validation.reasonRequired": "Сабабро нишон диҳед.",
    "crm.validation.requiredForAction": "Барои ин амал ин майдон ҳатмист.",

    // --- дарозӣ ---
    "crm.validation.tooShort": "Қимат аз ҳадди ақали дарозӣ кӯтоҳтар аст.",
    "crm.validation.tooLong": "Қимат аз ҳадди аксари дарозӣ дарозтар аст.",

    // --- рақамҳо ---
    "crm.validation.notANumber": "Танҳо рақам ворид кунед.",
    "crm.validation.tooSmall": "Қимат аз ҳадди ақали иҷозатдодашуда хурдтар аст.",
    "crm.validation.tooLarge": "Қимат аз ҳадди аксари иҷозатдодашуда калонтар аст.",
    "crm.validation.negativeNotAllowed": "Рақами манфӣ иҷозат дода намешавад.",
    "crm.validation.mustBePositive": "Қимат бояд аз сифр калон бошад.",
    "crm.validation.invalidDecimal": "Формати рақами касрӣ нодуруст аст.",
    "crm.validation.tooManyDecimals": "Рақамҳои баъди вергул аз ҳад зиёданд.",
    "crm.validation.invalidPercent": "Фоиз бояд дар байни 0 ва 100 бошад.",
    "crm.validation.invalidRange": "Диапазон нодуруст аст: қимати аввал аз қимати дуюм калонтар аст.",

    // --- сана ва вақт ---
    "crm.validation.invalidDate": "Сана нодуруст аст.",
    "crm.validation.invalidTime": "Вақт нодуруст аст.",
    "crm.validation.dateMustBeFuture": "Сана бояд дар оянда бошад.",
    "crm.validation.dateMustBePast": "Сана бояд дар гузашта бошад.",
    "crm.validation.endBeforeStart": "Санаи анҷом пеш аз санаи оғоз буда наметавонад.",
    "crm.validation.invalidTimeRange": "Фосилаи вақт нодуруст аст: анҷом пеш аз оғоз аст.",

    // --- форматҳо ---
    "crm.validation.invalidPhone": "Рақами телефон нодуруст аст.",
    "crm.validation.invalidEmail": "Суроғаи почтаи электронӣ нодуруст аст.",
    "crm.validation.invalidUrl": "Суроғаи интернетӣ (URL) нодуруст аст.",
    "crm.validation.invalidCode": "Код танҳо ҳарфи лотинӣ, рақам ва дефис дошта метавонад.",
    "crm.validation.fileRequired": "Файлро интихоб кунед.",

    // --- сатҳи форма ---
    "crm.validation.formHasErrors": "Форма хато дорад. Майдонҳои нишондодашударо ислоҳ кунед.",
    "crm.validation.fixBeforeSave": "Пеш аз нигоҳ доштан хатоҳоро ислоҳ кунед.",
    "crm.validation.serverRejected":
      "Сервер маълумотро қабул накард. Тавзеҳро дар назди майдонҳо бинед.",
  },

  ru: {
    // --- общие ---
    "crm.validation.required": "Это поле обязательно.",
    "crm.validation.invalid": "Значение некорректно.",
    "crm.validation.emptyNotAllowed": "Пустое значение недопустимо.",
    "crm.validation.whitespaceOnly": "Текст не может состоять только из пробелов.",
    "crm.validation.duplicateValue": "Это значение уже используется.",
    "crm.validation.selectValue": "Выберите значение из списка.",
    "crm.validation.selectAtLeastOne": "Выберите хотя бы одну запись.",
    "crm.validation.reasonRequired": "Укажите причину.",
    "crm.validation.requiredForAction": "Для этого действия поле обязательно.",

    // --- длина ---
    "crm.validation.tooShort": "Значение короче минимально допустимого.",
    "crm.validation.tooLong": "Значение длиннее максимально допустимого.",

    // --- числа ---
    "crm.validation.notANumber": "Введите только число.",
    "crm.validation.tooSmall": "Значение меньше минимально допустимого.",
    "crm.validation.tooLarge": "Значение больше максимально допустимого.",
    "crm.validation.negativeNotAllowed": "Отрицательное число недопустимо.",
    "crm.validation.mustBePositive": "Значение должно быть больше нуля.",
    "crm.validation.invalidDecimal": "Некорректный формат дробного числа.",
    "crm.validation.tooManyDecimals": "Слишком много знаков после запятой.",
    "crm.validation.invalidPercent": "Процент должен быть в диапазоне от 0 до 100.",
    "crm.validation.invalidRange":
      "Некорректный диапазон: первое значение больше второго.",

    // --- дата и время ---
    "crm.validation.invalidDate": "Некорректная дата.",
    "crm.validation.invalidTime": "Некорректное время.",
    "crm.validation.dateMustBeFuture": "Дата должна быть в будущем.",
    "crm.validation.dateMustBePast": "Дата должна быть в прошлом.",
    "crm.validation.endBeforeStart": "Дата окончания не может быть раньше даты начала.",
    "crm.validation.invalidTimeRange": "Некорректный интервал: окончание раньше начала.",

    // --- форматы ---
    "crm.validation.invalidPhone": "Некорректный номер телефона.",
    "crm.validation.invalidEmail": "Некорректный адрес электронной почты.",
    "crm.validation.invalidUrl": "Некорректный интернет-адрес (URL).",
    "crm.validation.invalidCode": "Код может содержать только латинские буквы, цифры и дефис.",
    "crm.validation.fileRequired": "Выберите файл.",

    // --- уровень формы ---
    "crm.validation.formHasErrors": "В форме есть ошибки. Исправьте отмеченные поля.",
    "crm.validation.fixBeforeSave": "Исправьте ошибки перед сохранением.",
    "crm.validation.serverRejected":
      "Сервер не принял данные. Смотрите пояснения рядом с полями.",
  },

  en: {
    // --- generic ---
    "crm.validation.required": "This field is required.",
    "crm.validation.invalid": "The value is not valid.",
    "crm.validation.emptyNotAllowed": "An empty value is not allowed.",
    "crm.validation.whitespaceOnly": "The text cannot consist of spaces only.",
    "crm.validation.duplicateValue": "This value is already in use.",
    "crm.validation.selectValue": "Pick a value from the list.",
    "crm.validation.selectAtLeastOne": "Select at least one record.",
    "crm.validation.reasonRequired": "Provide a reason.",
    "crm.validation.requiredForAction": "This field is required for the action.",

    // --- length ---
    "crm.validation.tooShort": "The value is shorter than the minimum length.",
    "crm.validation.tooLong": "The value is longer than the maximum length.",

    // --- numbers ---
    "crm.validation.notANumber": "Enter digits only.",
    "crm.validation.tooSmall": "The value is below the allowed minimum.",
    "crm.validation.tooLarge": "The value is above the allowed maximum.",
    "crm.validation.negativeNotAllowed": "A negative number is not allowed.",
    "crm.validation.mustBePositive": "The value must be greater than zero.",
    "crm.validation.invalidDecimal": "The decimal format is not valid.",
    "crm.validation.tooManyDecimals": "Too many digits after the decimal separator.",
    "crm.validation.invalidPercent": "The percentage must be between 0 and 100.",
    "crm.validation.invalidRange": "Invalid range: the first value is greater than the second.",

    // --- date and time ---
    "crm.validation.invalidDate": "The date is not valid.",
    "crm.validation.invalidTime": "The time is not valid.",
    "crm.validation.dateMustBeFuture": "The date must be in the future.",
    "crm.validation.dateMustBePast": "The date must be in the past.",
    "crm.validation.endBeforeStart": "The end date cannot be earlier than the start date.",
    "crm.validation.invalidTimeRange": "Invalid interval: the end is before the start.",

    // --- formats ---
    "crm.validation.invalidPhone": "The phone number is not valid.",
    "crm.validation.invalidEmail": "The email address is not valid.",
    "crm.validation.invalidUrl": "The web address (URL) is not valid.",
    "crm.validation.invalidCode": "The code may contain only Latin letters, digits and hyphens.",
    "crm.validation.fileRequired": "Choose a file.",

    // --- form level ---
    "crm.validation.formHasErrors": "The form has errors. Fix the highlighted fields.",
    "crm.validation.fixBeforeSave": "Fix the errors before saving.",
    "crm.validation.serverRejected":
      "The server rejected the data. See the notes next to the fields.",
  },
};
