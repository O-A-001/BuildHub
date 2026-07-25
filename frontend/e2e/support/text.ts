// Матнҳои намоён, ки тестҳо ҷустуҷӯ мекунанд.
//
// Забони пешфарзи барнома тоҷикӣ (`tg`) аст ва интихоби забон дар
// `localStorage["bh.locale"]` нигоҳ дошта мешавад — контексти тоза ҳамеша `tg`
// мебошад. Матнҳо дар як ҷо ҷамъ карда шудаанд, то ҳангоми тағйири тарҷума
// танҳо ҳамин файл навсозӣ шавад.

/** Тоҷикӣ — забони пешфарз. */
export const TG = {
  loginTitle: "Ворид шудан",
  email: "Почтаи электронӣ",
  password: "Парол",
  selectCompany: "Ширкатро интихоб кунед",
  choose: "Интихоб",
  logout: "Баромад",

  navDashboard: "Асосӣ",
  navProjects: "Лоиҳаҳо",
  navInventory: "Объектҳо",
  unitsTitle: "Воҳидҳо",

  createProject: "Лоиҳаи нав",
  fieldName: "Ном *",
  fieldCode: "Код *",
  create: "Сохтан",
  search: "Ҷустуҷӯ",
  apply: "Татбиқ",

  previous: "Қаблӣ",
  next: "Баъдӣ",
  page: "Саҳифа",
  showing: "Нишон дода шуд",
  perPage: "Дар саҳифа",

  actionsTitle: "Амалҳои дастрас",
  changeStatus: "Тағйири ҳолат",
  changeStatusDialog: "Тағйири ҳолат",
  newStatusLabel: "Ҳолати нав",
  reasonLabel: "Сабаб",
  confirm: "Тасдиқ",

  changePriceTitle: "Тағйири нарх",
  pricingSection: "Нархгузорӣ",
  currentValues: "Қиматҳои ҷорӣ",
  newValues: "Қиматҳои нав",
  basePrice: "Нархи асосӣ",
  save: "Нигоҳ доштан",

  staleVersion: "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
  rateLimited: "Хеле зиёд дархост",
} as const;

/** Русӣ — барои санҷиши ивазкунии забон. */
export const RU = {
  loginTitle: "Войти",
  navProjects: "Проекты",
  navDashboard: "Главная",
  logout: "Выход",
} as const;

/** Ному ҳолати воҳид дар забони тоҷикӣ (`status.<code>`). */
export const TG_UNIT_STATUS: Readonly<Record<string, string>> = {
  draft: "Лоиҳа",
  available: "Дастрас",
  reserved: "Захира",
  booked: "Брон",
  sold: "Фурӯхта шуд",
  blocked: "Баста",
  not_for_sale: "Барои фурӯш нест",
  cancelled: "Бекоршуда",
  archived: "Дар бойгонӣ",
};
