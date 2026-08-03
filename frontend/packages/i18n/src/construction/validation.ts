// Матни хатоҳои САТҲИ МАЙДОН.
//
// Ин калидҳо аз `apps/dashboard/app/features/construction/shared/errors.ts`
// меоянд: он `code`-и DRF-ро (`required`, `max_length`, `invalid_choice` ...)
// ба калиди `construction.validation.*` мутобиқ мекунад ва ҳамаи кодҳои
// ношиносро ба `construction.validation.invalid` мегардонад.
//
// Рӯйхат бо ҳамон файл ҳамоҳанг аст — калиди камбуд маънои онро дорад, ки зери
// майдон калиди ХОМ чоп мешавад.
//
// Матнҳо БЕ рақам навишта шудаанд: пакет интерполятсия надорад, бинобар ин
// «на бештар аз 255 аломат» ғайриимкон аст. Ҳудуди дақиқро худи компонент дар
// паҳлӯи матн мегузорад.

import type { ConstructionNamespace } from "./types";

export const validation: ConstructionNamespace = {
  tg: {
    "construction.validation.required": "Ин майдон ҳатмист.",
    "construction.validation.emptyNotAllowed": "Ин майдон холӣ буда наметавонад.",
    "construction.validation.invalid": "Қимат нодуруст аст.",
    "construction.validation.selectValue": "Аз рӯйхат як вариантро интихоб кунед.",
    "construction.validation.duplicateValue": "Чунин қимат аллакай мавҷуд аст.",
    "construction.validation.tooLong": "Матн аз ҳад дароз аст.",
    "construction.validation.tooShort": "Матн аз ҳад кӯтоҳ аст.",
    "construction.validation.tooLarge": "Қимат аз ҳадди боло зиёд аст.",
    "construction.validation.tooSmall": "Қимат аз ҳадди поён кам аст.",
    "construction.validation.tooManyDecimals": "Рақамҳои баъди вергул аз ҳад зиёданд.",
    "construction.validation.notANumber": "Ин ҷо бояд рақам бошад.",
    "construction.validation.negativeNotAllowed": "Қимати манфӣ иҷозат дода намешавад.",
    "construction.validation.invalidDate": "Сана нодуруст аст.",
    "construction.validation.invalidTime": "Вақт нодуруст аст.",
    "construction.validation.fileRequired": "Файлро интихоб кунед.",
    "construction.validation.reasonRequired": "Барои ин амал сабаб ҳатмист.",
  },

  ru: {
    "construction.validation.required": "Поле обязательно.",
    "construction.validation.emptyNotAllowed": "Поле не может быть пустым.",
    "construction.validation.invalid": "Некорректное значение.",
    "construction.validation.selectValue": "Выберите вариант из списка.",
    "construction.validation.duplicateValue": "Такое значение уже существует.",
    "construction.validation.tooLong": "Текст слишком длинный.",
    "construction.validation.tooShort": "Текст слишком короткий.",
    "construction.validation.tooLarge": "Значение больше допустимого.",
    "construction.validation.tooSmall": "Значение меньше допустимого.",
    "construction.validation.tooManyDecimals": "Слишком много знаков после запятой.",
    "construction.validation.notANumber": "Здесь должно быть число.",
    "construction.validation.negativeNotAllowed": "Отрицательное значение не допускается.",
    "construction.validation.invalidDate": "Некорректная дата.",
    "construction.validation.invalidTime": "Некорректное время.",
    "construction.validation.fileRequired": "Выберите файл.",
    "construction.validation.reasonRequired": "Для этого действия требуется причина.",
  },

  en: {
    "construction.validation.required": "This field is required.",
    "construction.validation.emptyNotAllowed": "This field cannot be empty.",
    "construction.validation.invalid": "The value is invalid.",
    "construction.validation.selectValue": "Pick an option from the list.",
    "construction.validation.duplicateValue": "This value already exists.",
    "construction.validation.tooLong": "The text is too long.",
    "construction.validation.tooShort": "The text is too short.",
    "construction.validation.tooLarge": "The value is above the allowed maximum.",
    "construction.validation.tooSmall": "The value is below the allowed minimum.",
    "construction.validation.tooManyDecimals": "Too many decimal places.",
    "construction.validation.notANumber": "This must be a number.",
    "construction.validation.negativeNotAllowed": "A negative value is not allowed.",
    "construction.validation.invalidDate": "The date is invalid.",
    "construction.validation.invalidTime": "The time is invalid.",
    "construction.validation.fileRequired": "Choose a file.",
    "construction.validation.reasonRequired": "This action requires a reason.",
  },
};
