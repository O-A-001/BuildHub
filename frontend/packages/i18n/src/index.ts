// Minimal i18n for tg-TJ (default) and ru-RU. Error messages are keyed by the
// backend error `code` (error.<code>) so backend text changes don't break the UI.

export type Locale = "tg" | "ru";
export const LOCALES: Locale[] = ["tg", "ru"];
export const DEFAULT_LOCALE: Locale = "tg";

type Dict = Record<string, string>;

const tg: Dict = {
  "app.title": "BuildHub",
  "nav.dashboard": "Асосӣ",
  "nav.members": "Аъзоён",
  "nav.branches": "Филиалҳо",
  "nav.roles": "Нақшҳо",
  "nav.audit": "Аудит",
  "nav.notifications": "Огоҳиномаҳо",
  "nav.settings": "Танзимот",
  "nav.security": "Амният",
  "nav.projects": "Лоиҳаҳо",
  "nav.inventory": "Объектҳо",
  "auth.login": "Ворид шудан",
  "auth.email": "Почтаи электронӣ",
  "auth.password": "Парол",
  "auth.selectCompany": "Ширкатро интихоб кунед",
  "auth.logout": "Баромад",
  "common.loading": "Боркунӣ...",
  "common.save": "Нигоҳ доштан",
  "error.invalid_credentials": "Почта ё парол нодуруст аст.",
  "error.authentication_required": "Аутентификатсия лозим аст.",
  "error.permission_denied": "Иҷозат дода нашуд.",
  "error.company_required": "Ширкатро интихоб кунед.",
  "error.rate_limited": "Хеле зиёд дархост; лутфан интизор шавед.",
  "error.validation_error": "Маълумот нодуруст аст.",
  "error.internal_error": "Хатои дохилӣ.",
  "error.conflict": "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
  "error.invalid_status_transition": "Ин тағйири ҳолат иҷозат дода намешавад.",
  "error.duplicate_unit": "Объект бо ин рақам аллакай вуҷуд дорад.",
  "error.hierarchy_mismatch": "Иерархия мувофиқ нест.",
  "error.invalid_price": "Нарх нодуруст аст.",
  "error.discount_out_of_range": "Тахфиф аз ҳудуди иҷозатдодашуда берун аст.",
  "error.bulk_limit_exceeded": "Ҳадди амалиёти оммавӣ гузашт.",
  "error.import_not_ready": "Воридот барои тасдиқ омода нест.",
  "error.import_invalid_file": "Файли воридот нодуруст аст.",
  "error.not_found": "Ёфт нашуд.",
};

const ru: Dict = {
  "app.title": "BuildHub",
  "nav.dashboard": "Главная",
  "nav.members": "Сотрудники",
  "nav.branches": "Филиалы",
  "nav.roles": "Роли",
  "nav.audit": "Аудит",
  "nav.notifications": "Уведомления",
  "nav.settings": "Настройки",
  "nav.security": "Безопасность",
  "nav.projects": "Проекты",
  "nav.inventory": "Объекты",
  "auth.login": "Войти",
  "auth.email": "Эл. почта",
  "auth.password": "Пароль",
  "auth.selectCompany": "Выберите компанию",
  "auth.logout": "Выход",
  "common.loading": "Загрузка...",
  "common.save": "Сохранить",
  "error.invalid_credentials": "Неверная почта или пароль.",
  "error.authentication_required": "Требуется аутентификация.",
  "error.permission_denied": "Доступ запрещён.",
  "error.company_required": "Выберите компанию.",
  "error.rate_limited": "Слишком много запросов; подождите.",
  "error.validation_error": "Неверные данные.",
  "error.internal_error": "Внутренняя ошибка.",
  "error.conflict": "Запись изменена другим пользователем. Обновите страницу.",
  "error.invalid_status_transition": "Такой переход статуса запрещён.",
  "error.duplicate_unit": "Объект с таким номером уже существует.",
  "error.hierarchy_mismatch": "Несоответствие иерархии.",
  "error.invalid_price": "Некорректная цена.",
  "error.discount_out_of_range": "Скидка вне допустимого диапазона.",
  "error.bulk_limit_exceeded": "Превышен лимит массовой операции.",
  "error.import_not_ready": "Импорт не готов к подтверждению.",
  "error.import_invalid_file": "Некорректный файл импорта.",
  "error.not_found": "Не найдено.",
};

const DICTS: Record<Locale, Dict> = { tg, ru };

export function translate(locale: Locale, key: string): string {
  return DICTS[locale][key] ?? DICTS[DEFAULT_LOCALE][key] ?? key;
}

export function errorMessage(locale: Locale, code: string, fallback?: string): string {
  return (
    DICTS[locale][`error.${code}`] ??
    fallback ??
    DICTS[locale]["error.internal_error"] ??
    "Internal error."
  );
}
