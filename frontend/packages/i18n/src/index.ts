// i18n барои се забон: tg (пешфарз), ru, en.
//
// Хатоҳо бо `code`-и backend калид мешаванд (`error.<code>`), то тағйири матни
// backend UI-ро вайрон накунад. ҲАМАИ матнҳои корбар бояд аз ин ҷо гиранд —
// дар компонентҳо матни сахткодшуда мамнӯъ аст.
//
// Ҳар се луғат бояд АЙНАН ҳамон маҷмӯи калидҳоро дошта бошанд; тест
// (`i18n.test.ts`) инро месанҷад.

// Луғати CRM (Phase 3) дар `./crm/` зиндагӣ мекунад: он аз даҳҳо namespace-и
// ҷудогона ҷамъ мешавад, то якчанд agent дар як файл бархӯрд накунанд. Ин ҷо он
// ТАНҲО ба се луғати мавҷуда васл карда мешавад — ниг. `DICTS` дар поён.
import { crmMessages } from "./crm";
// Луғати сайти оммавӣ (Phase 4.1) дар `./public/` зиндагӣ мекунад — ҳамон
// намунаи CRM. Ҳамаи калидҳояш префикси `public.` доранд, пас ҳеҷ калиди
// мавҷударо намепӯшонанд; parity-и он тести худӣ дорад
// (`public/__tests__/parity.test.ts`).
import { publicMessages } from "./public";
// Луғати саҳифаи танзимоти сомонаи оммавӣ (Phase 4.1) — ҳамон нақшаи васл.
import { websiteSettingsMessages } from "./websiteSettings";
import { landingPageMessages } from "./landingPage";
// Луғати профили оммавии объект (Phase 4.5) — ҳамон нақшаи васл.
import { unitPublicMessages } from "./unitPublic";
// Луғати CMS-и мазмун (Phase 4.12) ва танзимоти офисҳо (Phase 4.13).
import { publicContentMessages } from "./publicContent";
import { officeSettingsMessages } from "./officeSettings";
// Луғати домени сохтмон (Phase 5) — дар папкаи худ, ҳамон намунаи `./crm`.
import { constructionMessages } from "./construction";
import { procurementMessages } from "./procurement";
import { warehouseMessages } from "./warehouse";
import { equipmentMessages } from "./equipment";
// Луғати молияи лоиҳа (Phase 7) — ҳамон нақшаи васл; ҳамаи калидҳояш
// префикси `finance.` доранд ва parity-и худӣ доранд
// (`finance/__tests__/parity.test.ts`).
import { financeMessages } from "./finance";
// Луғати қувваи корӣ (Phase 8) — ҳамон нақшаи васл; ҳамаи калидҳояш
// префикси `workforce.` доранд ва parity-и худӣ доранд
// (`workforce/__tests__/parity.test.ts`).
import { workforceMessages } from "./workforce";
// Луғати портали муштарӣ (Phase 9) — ҳамон нақшаи васл. Калидҳояш префикси
// `customerPortal.` доранд ва parity-и худӣ доранд
// (`customerPortal/__tests__/parity.test.ts`).
import { customerPortalMessages } from "./customerPortal";
// Луғати Маркази идораи роҳбарӣ (Phase 10) — ҳамон нақшаи васл. Калидҳояш
// префикси `executive.` доранд ва parity-и худӣ доранд
// (`executive/__tests__/parity.test.ts`).
import { executiveMessages } from "./executive";
// Луғати платформаи SaaS (Phase 11) — ҳамон нақшаи васл. Калидҳояш префикси
// `saas.` доранд ва parity-и худӣ доранд (`saas/__tests__/parity.test.ts`).
import { saasMessages } from "./saas";
// Луғати КОНСОЛИ ПЛАТФОРМА (Phase 11, `apps/super-admin`) — ҳамон нақшаи васл.
// Калидҳояш префикси `platform.` доранд ва parity-и худӣ доранд
// (`platform/__tests__/parity.test.ts`). Аз `saas.` ҶУДОСТ: он сарҳади
// муштарӣ дар доираи як ширкат аст, ин — сарҳади соҳиби платформа аз болои
// ҳамаи ширкатҳо.
import { platformMessages } from "./platform";
// Луғати МАРКАЗИ ИНТЕГРАТСИЯ (Phase 12) — калидҳояш префикси `integrations.`
// доранд ва parity-и худӣ доранд (`integrations/__tests__/parity.test.ts`).
// Дар он 136 номи рӯйдод ва 12 номи доира ҳастанд, ки калидҳояшонро худи
// backend месозад (`event_catalog.py`, `scope_registry.py`) — калиди набуда
// коди хомро ба экран мебаровард.
import { integrationsMessages } from "./integrations";
// Луғати МАРКАЗИ ҲУҶҶАТ (Phase 13) — калидҳояш префикси `documents.` доранд
// ва parity-и худӣ доранд (`documents/__tests__/parity.test.ts`). Дар он номи
// 25 навъи ҳуҷҷат ҳаст, ки калидҳояшонро худи backend месозад
// (`apps/documents/registry.py`) — калиди набуда коди хомро ба экран
// мебаровард. Ҳеҷ калиди `construction.documents.*` ин ҷо такрор намешавад:
// маркази нав саҳифаи домениро иваз намекунад, балки ҳамаи 25 навъро
// федератсия мекунад.
import { documentsMessages } from "./documents";
// Луғати МАРКАЗИ ОГОҲИНОМА (Phase 14) — `notifications.*`. Он ду қарордоди
// backend-ро мебандад: `channels.py::name_key`
// (`notifications.channel.<code>.name`) ва блоки хатоҳои Phase 14-и
// `errors.py`. Ҳеҷ калиди `customerPortal.notifications.*` ин ҷо такрор
// намешавад — портал ба муштарии БЕРУНӢ гап мезанад, ин домен ба корманди
// ДОХИЛӢ, ва як матн барои ду шунаванда ҳеҷ гоҳ дуруст намешуд.
import { notificationsMessages } from "./notifications";
// Луғати BUILDHUB FIELD (Phase 15) — `field.*`. Ин домен сарҳади нави backend
// НАДОРАД: `/field` ҳамон API-и мавҷударо аз телефон даъват мекунад. Аз ин рӯ
// ин ҷо ҳеҷ реестри backend такрор намешавад — танҳо матни ХУДИ барномаи
// мобилӣ (навигатсияи поёнӣ, ҳолати офлайн, навсозии PWA, шаш экран). Ҳеҷ
// калиди `construction.*`, `workforce.*` ё `notifications.*` такрор намешавад:
// экрани майдонӣ номи ҳолатро аз луғати ҲАМОН домен мегирад, вагарна ду матн
// барои як чиз пайдо мешуд ва рӯзе аз ҳам ҷудо мешуданд.
import { fieldMessages } from "./field";
// Луғати МАРКАЗИ РИОЯИ ҚОНУН (Phase 17) — `compliance.*`. Он ҳафт коди хатои
// `apps/compliance/*.py`-ро мебандад ва ду реестри ҳолати моделро
// (`DataExportJob.Status`, `AccountDeletionRequest.Status`). Ҳеҷ калиди
// `documents.*` ин ҷо такрор намешавад: маркази ҳуҷҷат файли КОРИИ ширкатро
// идора мекунад, ин домен бошад нусхаи ПУРРАИ маълумот ва бастани ҳисобро —
// ду мавзӯи тамоман ҷудо.
//
// *** МАТНИ ОШКОРНОМАИ НЕСТКУНӢ ИН ҶО НЕСТ ***
// `disclosure.summary` ва `disclosure.retained` аз СЕРВЕР меоянд, зеро онҳо
// аз ҳамон реестре сохта мешаванд, ки амалро иҷро мекунад
// (`registry_anonymize`). Нусхаи тарҷумашудаи он дар ин ҷо рӯзи тағйири
// реестр ба ваъдаи дурӯғ табдил меёфт.
import { complianceMessages } from "./compliance";
// Луғати ЖУРНАЛИ АУДИТ — `audit.*`. Он реестри `apps/audit/actions.py`-ро
// мебандад: 533 коди маълум, ки худи backend барояшон `label_key` эълон
// мекунад ва ҳеҷ матн надорад (ҳамон қарордоди `event_catalog.py` ва
// `documents/registry.py`).
//
// *** ЧАРО ИН ҶО `translate()` КИФОЯ НЕСТ ***
// Рӯйхати кодҳо КУШОДА аст — 56 ҷои backend феълро дар вақти иҷро месозад.
// `translate()` калиди набударо худаш бармегардонад, яъне коди нав ба ҷои
// `zzz_widget.exploded` матни БАДТАРи `audit.action.zzz_widget.exploded`
// мегирифт. Аз ин рӯ домен ёвари ХУДРО дорад (`auditActionLabel`) бо
// fallback-и сеқабата.
import { auditMessages } from "./audit";

export type Locale = "tg" | "ru" | "en";
export const LOCALES: Locale[] = ["tg", "ru", "en"];
export const DEFAULT_LOCALE: Locale = "tg";

export { crmErrorMessage, crmMessages, crmTimelineEventLabel } from "./crm";
export { websiteSettingsMessages } from "./websiteSettings";
export { landingPageMessages } from "./landingPage";
export { unitPublicMessages } from "./unitPublic";
// Ёварони КОНСОЛИ ПЛАТФОРМА — ҳамон нақшаи `crmErrorMessage`: онҳо аз реша
// содир мешаванд, зеро `@buildhub/i18n` `exports`-и зерроҳ надорад ва
// `apps/super-admin` наметавонад `@buildhub/i18n/platform`-ро ворид кунад.
export {
  platformErrorMessage,
  platformMessages,
  platformRoleLabel,
  platformStatusLabel,
} from "./platform";
// Ёварони МАРКАЗИ ИНТЕГРАТСИЯ — ҳамон сабаб: `apps/dashboard` наметавонад
// `@buildhub/i18n/integrations`-ро ворид кунад.
export {
  integrationEventName,
  integrationScopeName,
  integrationsErrorMessage,
  integrationsMessages,
  webhookUrlReasonMessage,
} from "./integrations";
// Ёварони МАРКАЗИ ҲУҶҶАТ — ҳамон сабаб: `apps/dashboard` наметавонад
// `@buildhub/i18n/documents`-ро ворид кунад.
export {
  approvalKindName,
  delegationReasonMessage,
  documentKindName,
  documentModuleName,
  documentsErrorMessage,
  documentsMessages,
} from "./documents";
// Ёварони МАРКАЗИ ОГОҲИНОМА — ҳамон сабаб: `apps/dashboard` ва
// `apps/customer-portal` наметавонанд `@buildhub/i18n/notifications`-ро ворид
// кунанд.
export {
  notificationChannelHint,
  notificationChannelName,
  notificationEventTitle,
  notificationsErrorMessage,
  notificationsMessages,
} from "./notifications";
// Ёварони BUILDHUB FIELD — ҳамон сабаб: `apps/dashboard` наметавонад
// `@buildhub/i18n/field`-ро ворид кунад (пакет `exports`-и зерроҳ надорад).
export { fieldErrorMessage, fieldMessages } from "./field";
// Ёварони МАРКАЗИ РИОЯИ ҚОНУН — ҳамон сабаб: `apps/dashboard` наметавонад
// `@buildhub/i18n/compliance`-ро ворид кунад (пакет `exports`-и зерроҳ
// надорад).
export {
  complianceErrorMessage,
  complianceMessages,
  complianceScopeLabel,
  deletionEffectLabel,
  deletionStatusLabel,
  exportStatusLabel,
} from "./compliance";
// Ёварони ЖУРНАЛИ АУДИТ — ҳамон сабаб: `apps/dashboard` ва `apps/super-admin`
// наметавонанд `@buildhub/i18n/audit`-ро ворид кунанд (пакет `exports`-и
// зерроҳ надорад).
export {
  auditActionLabel,
  auditMessages,
  auditModuleName,
  splitAuditAction,
} from "./audit";

type Dict = Record<string, string>;

/**
 * Ҳолатҳои кӯҳнаи backend -> ҳолати нав.
 * (Модел `LEGACY_STATUS_ALIASES` дорад: `unavailable` -> `not_for_sale`.)
 */
const LEGACY_STATUS_ALIASES: Record<string, string> = { unavailable: "not_for_sale" };

/**
 * Тег барои `Intl`. Барои `tg` конвенсияи `ru-RU` истифода мешавад: ICU дар
 * ҳама муҳитҳо маълумоти `tg-TJ` надорад, ва дар Тоҷикистон ҷудокунандаи
 * ҳазорҳо фосила ва ҷудокунандаи касрӣ вергул аст — ҳамон тавре ки дар ru.
 */
const INTL_LOCALE: Record<Locale, string> = { tg: "ru-RU", ru: "ru-RU", en: "en-US" };

const tg: Dict = {
  "app.title": "BuildHub",

  // --- навигатсия ---
  "nav.dashboard": "Асосӣ",
  "nav.members": "Аъзоён",
  "nav.branches": "Филиалҳо",
  "nav.roles": "Нақшҳо",
  "nav.audit": "Аудит",
  "nav.notifications": "Огоҳиномаҳо",
  "nav.settings": "Танзимот",
  "nav.security": "Амният",
  "nav.projects": "Лоиҳаҳо",
  "nav.buildings": "Биноҳо",
  "nav.inventory": "Объектҳо",
  "nav.units": "Воҳидҳо",
  "nav.chessboard": "Ҷадвали шоҳмотӣ",
  "nav.imports": "Воридот",
  "nav.features": "Хусусиятҳо",
  "nav.media": "Медиа",
  "nav.documents": "Ҳуҷҷатҳо",
  "nav.reports": "Ҳисоботҳо",
  "nav.history": "Таърих",

  // --- аутентификатсия ---
  "auth.login": "Ворид шудан",
  "auth.email": "Почтаи электронӣ",
  "auth.password": "Парол",
  "auth.selectCompany": "Ширкатро интихоб кунед",
  "auth.logout": "Баромад",
  "auth.profile": "Профил",
  "auth.permissionsCount": "Иҷозатҳо",
  "auth.noCompanies": "Шумо дар ягон ширкат узвият надоред.",
  "auth.noCompaniesHint": "Ин ҳисоб ба ягон ширкат баста нест. Агар шуморо даъват карда бошанд, аз пайванди мактуб дароед; агар корманди платформа бошед, консол дар /platform аст; вагарна бо ҳисоби дигар ворид шавед.",
  "auth.chooseCompany": "Интихоб",
  // --- Барқарорсозии парол (Phase 19) ---
  //
  // *** ЧАРО ИН КАЛИДҲО ДАР ЛУҒАТИ БАЗАВӢ-АНД ***
  // Онҳоро СЕ барномаи гуногун мехонанд: `apps/dashboard` (вуруд + саҳифаи
  // барқарорсозӣ), гурӯҳи `(field)`-и ҳамон барнома (вуруди PWA) ва
  // `apps/super-admin` (вуруди консол). Ҳар се `translate()`-и умумиро
  // истифода мебаранд, вале ҳеҷ кадоме домени дигареро намебинад: `field.*`
  // ва `platform.*` луғати ХУДИ барномаанд. Нусхаи калид дар се домен дер ё
  // зуд ба се матни гуногун барои ҳамон як тугма меовард.
  "auth.forgotPassword": "Пароламро фаромӯш кардам",
  "auth.reset.backToLogin": "Бозгашт ба вуруд",
  "auth.reset.request.title": "Барқарорсозии парол",
  "auth.reset.request.subtitle":
    "Почтаи кории худро нависед — мо истиноди барқарорсозӣ мефиристем.",
  "auth.reset.request.email": "Почтаи электронӣ",
  "auth.reset.request.emailHint": "Ҳамон почтае, ки бо он ворид мешавед.",
  "auth.reset.request.submit": "Фиристодани истинод",
  "auth.reset.request.submitting": "Фиристода истодааст…",
  // Матн ҚАСДАН бо «Агар…» оғоз мешавад: сервер барои почтаи мавҷуда ва
  // мавҷуднабуда ЯК ҷавоб медиҳад, ва UI набояд он чиро ошкор кунад, ки
  // сервер қасдан пинҳон мекунад.
  "auth.reset.request.sent":
    "Агар чунин ҳисоб вуҷуд дошта бошад, истиноди барқарорсозӣ фиристода шуд. Қуттии почтаро санҷед.",
  "auth.reset.request.error.required": "Почтаи электрониро нависед.",
  "auth.reset.request.error.rateLimited": "Хеле зиёд кӯшиш; чанд дақиқа интизор шавед.",
  "auth.reset.request.error.failed": "Дархост нашуд. Каме дертар аз нав кӯшиш кунед.",
  "auth.reset.confirm.title": "Пароли нав",
  "auth.reset.confirm.subtitle": "Пароли навро ду маротиба нависед.",
  "auth.reset.confirm.password": "Пароли нав",
  "auth.reset.confirm.passwordConfirm": "Такрори пароли нав",
  "auth.reset.confirm.submit": "Гузоштани парол",
  "auth.reset.confirm.submitting": "Нигоҳ дошта истодааст…",
  "auth.reset.confirm.success":
    "Парол иваз шуд ва ҳамаи сессияҳо баста шуданд. Акнун бо пароли нав ворид шавед.",
  "auth.reset.confirm.error.required": "Ҳарду майдонро пур кунед.",
  "auth.reset.confirm.error.mismatch": "Паролҳо мувофиқ нестанд.",
  "auth.reset.confirm.error.missingLink":
    "Истинод нопурра аст. Онро аз мактуб пурра нусхабардорӣ кунед ё аз нав дархост кунед.",
  "auth.reset.confirm.error.linkInvalid":
    "Истинод эътибор надорад ё аллакай истифода шуд. Истиноди нав дархост кунед.",
  "auth.reset.confirm.error.linkExpired":
    "Мӯҳлати истинод гузашт. Истиноди нав дархост кунед.",
  "auth.reset.confirm.error.linkBlocked":
    "Кӯшишҳо аз ҳад зиёд шуданд ва истинод баста шуд. Истиноди нав дархост кунед.",
  "auth.reset.confirm.error.weakPassword":
    "Парол талаботро қонеъ намекунад. Пароли дарозтар ва мураккабтар интихоб кунед.",
  "auth.reset.confirm.error.rateLimited": "Хеле зиёд кӯшиш; чанд дақиқа интизор шавед.",
  "auth.reset.confirm.error.failed": "Парол иваз нашуд. Каме дертар аз нав кӯшиш кунед.",

  // --- забонҳо ---
  // Кодҳои кӯтоҳ дар ҳар се луғат ЯКХЕЛАанд: тугмаи забон бояд ҳамеша ҳамон
  // ҷойро гирад ва корбар онро дар забони НОФАҲМО ҳам шинохта тавонад.
  "nav.language": "Забон",
  "nav.main": "Менюи асосӣ",
  "nav.sidebar": "Панели паҳлӯ",
  "nav.openMenu": "Кушодани меню",
  "nav.closeMenu": "Пӯшидани меню",
  "nav.collapseSidebar": "Танг кардани панел",
  "nav.expandSidebar": "Васеъ кардани панел",
  "nav.group.overview": "Шарҳи умумӣ",
  "nav.group.sales": "Фурӯш",
  "nav.group.operations": "Амалиёт",
  "nav.group.finance": "Молия",
  "nav.group.documents": "Ҳуҷҷатҳо",
  "nav.group.admin": "Идоракунӣ",
  "home.subtitle": "Ҳолати кӯтоҳи ширкат барои имрӯз",
  "home.kpi.tasksOverdue": "Вазифаҳои мӯҳлатгузашта",
  "home.kpi.defectsOpen": "Нуқсҳои кушода",
  "home.kpi.unread": "Огоҳиномаҳои хонданашуда",
  "home.unavailable": "Маълумот ҳоло дастрас нест",
  "home.quickLinks": "Гузариши зуд",
  "landing.badge": "Платформаи SaaS барои ширкатҳои сохтмонӣ",
  "landing.hero.title": "Тамоми ширкати сохтмонӣ — дар як система",
  "landing.hero.subtitle": "BuildHub фурӯш, сохтмон, таъминот, молия ва муштариёнро дар як ҷо ҷамъ мекунад: аз аввалин занги харидор то супоридани калид ва хизмати кафолатӣ.",
  "landing.cta.login": "Ворид шудан",
  "landing.cta.signup": "Бақайдгирии ширкат",
  "landing.cta.forgot": "Паролро фаромӯш кардам",
  "landing.cta.start": "Ройгон оғоз кунед",
  "landing.cta.haveAccount": "Аллакай ҳисоб доред?",
  "landing.modules.title": "Ҳамаи модулҳо — як платформа",
  "landing.modules.subtitle": "Ҳар бахши кори ширкат модули худро дорад; ҳамааш бо як маълумот кор мекунад.",
  "landing.module.inventory.title": "Объектҳо ва фурӯш",
  "landing.module.inventory.desc": "Лоиҳа, бино, ошёна, квартира — бо ҷадвали шоҳмотӣ, нархгузорӣ ва ҳолати ҳар воҳид.",
  "landing.module.crm.title": "CRM",
  "landing.module.crm.desc": "Lead, муомилот, қубури фурӯш, мувофиқсозии харидор бо квартира, бронкунӣ.",
  "landing.module.construction.title": "Сохтмон",
  "landing.module.construction.desc": "Нақшаи корҳо (WBS), вазифаҳо, ҳисоботи рӯзона, пешрафт, санҷишҳо ва нуқсҳо.",
  "landing.module.procurement.title": "Таъминот",
  "landing.module.procurement.desc": "Аз талабот то дархост, муқоисаи нархҳо, фармоиш ва таҳвил.",
  "landing.module.warehouse.title": "Анбор ва таҷҳизот",
  "landing.module.warehouse.desc": "Қабул, додан ба объект, бақия, барӯйхатгирӣ; парки техника ва хизматрасонии он.",
  "landing.module.finance.title": "Молияи лоиҳа",
  "landing.module.finance.desc": "Буҷа, смета, шартномаҳо, ҳисобномаҳо, пардохтҳо ва ҷараёни пул — ҳама дақиқ.",
  "landing.module.workforce.title": "Қувваи корӣ",
  "landing.module.workforce.desc": "Коргарон, ҳозирӣ, табел, рухсатӣ, сертификатҳо ва бехатарӣ.",
  "landing.module.customers.title": "Муштариён ва супоридан",
  "landing.module.customers.desc": "Шартнома, қистҳо, пардохтҳо, супоридани калид ва хизмати кафолатӣ.",
  "landing.module.documents.title": "Ҳуҷҷатгардонӣ",
  "landing.module.documents.desc": "Феҳристи ягонаи ҳуҷҷатҳо, версияҳо ва занҷири тасдиқ.",
  "landing.module.executive.title": "Маркази идораи роҳбар",
  "landing.module.executive.desc": "Саломатии портфел, хавфҳо, огоҳиномаҳо ва таҳлил барои қарорҳои роҳбарият.",
  "landing.apps.title": "Барои ҳар иштирокчӣ — интерфейси худ",
  "landing.apps.office.title": "Идора",
  "landing.apps.office.desc": "Барномаи пурраи корӣ барои менеҷер, муҳосиб ва роҳбар.",
  "landing.apps.field.title": "Объект",
  "landing.apps.field.desc": "Барномаи телефонии прораб — ҳатто бе интернет кор мекунад.",
  "landing.apps.customer.title": "Харидор",
  "landing.apps.customer.desc": "Кабинети шахсӣ: шартнома, пардохтҳо, рафти сохтмон ва қабули квартира.",
  "landing.apps.site.title": "Сайти оммавӣ",
  "landing.apps.site.desc": "Сайти тайёри ширкат бо каталоги квартираҳо — бо ранг ва логотипи худи шумо.",
  "landing.how.title": "Чӣ тавр оғоз мекунед",
  "landing.how.step1.title": "Ширкатро сабт кунед",
  "landing.how.step1.desc": "Якчанд дақиқа: ном, соҳа ва плани муносиб — давраи озмоишӣ ройгон.",
  "landing.how.step2.title": "Дастаро даъват кунед",
  "landing.how.step2.desc": "Ҳар корманд нақши худро мегирад ва танҳо он чиро мебинад, ки ҳақ дорад.",
  "landing.how.step3.title": "Кор кунед",
  "landing.how.step3.desc": "Лоиҳаро созед, квартираҳоро ворид кунед — ва тамоми ҷараён дар як система.",
  "landing.trust.title": "Бехатар ва боэътимод",
  "landing.trust.isolation": "Маълумоти ҳар ширкат пурра ҷудо аст — ширкати дигар онро ҳеҷ гоҳ намебинад.",
  "landing.trust.languages": "Се забон: тоҷикӣ, русӣ, англисӣ — дар тамоми платформа.",
  "landing.trust.roles": "Нақшу иҷозатҳои дақиқ: ҳар кас танҳо кори худро мебинад.",
  "landing.trust.offline": "Барномаи объект дар реҷаи офлайн кор мекунад ва баъд худаш ҳамоҳанг мешавад.",
  "landing.footer.tagline": "Системаи идораи ширкати сохтмонӣ",
  "landing.footer.docs": "Ҳуҷҷатҳои API",
  "locale.tg": "TJ",
  "locale.ru": "RU",
  "locale.en": "EN",
  // Огоҳии ҳолате, ки забон дар браузер иваз шуд, вале ба профил НАРАСИД:
  // сервер ҳамоно забони кӯҳнаро медонад, яъне мактуб ва огоҳиномаи баъдӣ
  // бо забони кӯҳна меояд. Хомӯш мондан ин фарқро пинҳон мекард.
  "locale.saveFailed":
    "Забон дар ин браузер иваз шуд, вале дар профили шумо сабт нашуд.",

  // --- амалҳои умумӣ ---
  "common.save": "Нигоҳ доштан",
  "common.cancel": "Бекор кардан",
  "common.create": "Сохтан",
  "common.edit": "Таҳрир",
  "common.delete": "Ҳазф",
  "common.archive": "Ба бойгонӣ",
  "common.restore": "Барқарор кардан",
  "common.confirm": "Тасдиқ",
  "common.back": "Бозгашт",
  "common.search": "Ҷустуҷӯ",
  "common.filter": "Филтр",
  "common.clear": "Тоза кардан",
  "common.loading": "Боркунӣ...",
  "common.empty": "Маълумот нест",
  "common.next": "Баъдӣ",
  "common.previous": "Қаблӣ",
  "common.page": "Саҳифа",
  "common.of": "аз",
  "common.showing": "Нишон дода шуд",
  "common.yes": "Ҳа",
  "common.no": "Не",
  "common.all": "Ҳама",
  "common.none": "Ҳеҷ",
  "common.actions": "Амалҳо",
  "common.close": "Пӯшидан",
  "common.refresh": "Навсозӣ",
  "common.reset": "Аз нав",
  "common.apply": "Татбиқ",
  "common.download": "Боргирӣ",
  "common.upload": "Боркунӣ",
  "common.select": "Интихоб кунед",
  "common.required": "Ҳатмӣ",
  "common.optional": "Ихтиёрӣ",
  "common.total": "Ҳамагӣ",
  "common.details": "Тафсилот",
  "common.add": "Илова",
  "common.remove": "Хориҷ кардан",
  "common.view": "Дидан",
  "common.export": "Содирот",
  "common.preview": "Пешнамоиш",
  "common.retry": "Такрор",
  "common.saving": "Нигоҳ дошта истодааст...",
  "common.deleting": "Ҳазф шуда истодааст...",
  "common.noResults": "Натиҷа ёфт нашуд",
  "common.unknownError": "Хатои номаълум",

  // --- ҳолати объект ---
  "status.draft": "Лоиҳа",
  "status.available": "Дастрас",
  "status.reserved": "Захира",
  "status.booked": "Брон",
  "status.sold": "Фурӯхта шуд",
  "status.blocked": "Баста",
  "status.not_for_sale": "Барои фурӯш нест",
  "status.cancelled": "Бекоршуда",
  "status.archived": "Дар бойгонӣ",

  // --- ҳолати лоиҳа ---
  "projectStatus.draft": "Лоиҳа",
  "projectStatus.planned": "Ба нақша гирифташуда",
  "projectStatus.active": "Фаъол",
  "projectStatus.paused": "Таваққуф",
  "projectStatus.completed": "Анҷомёфта",
  "projectStatus.archived": "Дар бойгонӣ",
  "projectStatus.cancelled": "Бекоршуда",

  // --- навъи лоиҳа ---
  "projectType.residential": "Истиқоматӣ",
  "projectType.commercial": "Тиҷоратӣ",
  "projectType.mixed_use": "Омехта",
  "projectType.industrial": "Саноатӣ",
  "projectType.renovation": "Таъмир",
  "projectType.other": "Дигар",

  // --- ҳолати бино ---
  "buildingStatus.draft": "Лоиҳа",
  "buildingStatus.planned": "Ба нақша гирифташуда",
  "buildingStatus.under_construction": "Дар сохтмон",
  "buildingStatus.completed": "Сохта шуд",
  "buildingStatus.commissioned": "Ба истифода дода шуд",
  "buildingStatus.paused": "Таваққуф",
  "buildingStatus.archived": "Дар бойгонӣ",
  "buildingStatus.cancelled": "Бекоршуда",

  // --- навъи сохтмон ---
  "constructionType.monolithic": "Монолитӣ",
  "constructionType.brick": "Хиштӣ",
  "constructionType.panel": "Панелӣ",
  "constructionType.frame": "Каркасӣ",
  "constructionType.mixed": "Омехта",
  "constructionType.other": "Дигар",

  // --- навъи ошёна ---
  "floorType.basement": "Таҳхона",
  "floorType.parking": "Таваққуфгоҳ",
  "floorType.technical": "Техникӣ",
  "floorType.ground": "Ошёнаи замин",
  "floorType.residential": "Истиқоматӣ",
  "floorType.commercial": "Тиҷоратӣ",
  "floorType.penthouse": "Пентхаус",
  "floorType.roof": "Бом",
  "floorType.other": "Дигар",

  // --- категорияи навъи объект ---
  "unitCategory.residential": "Истиқоматӣ",
  "unitCategory.commercial": "Тиҷоратӣ",
  "unitCategory.parking": "Таваққуфгоҳ",
  "unitCategory.storage": "Анбор",
  "unitCategory.technical": "Техникӣ",
  "unitCategory.land": "Замин",
  "unitCategory.other": "Дигар",

  // --- ороиш (отделка) ---
  "finishing.none": "Бе ороиш",
  "finishing.rough": "Ороиши дағал",
  "finishing.pre_finished": "Пеш аз ороиш",
  "finishing.finished": "Ороишшуда",
  "finishing.turnkey": "Калид ба даст",
  "finishing.designer": "Ороиши дизайнерӣ",

  // --- ҳолати техникӣ ---
  "condition.under_construction": "Дар сохтмон",
  "condition.new": "Нав",
  "condition.good": "Хуб",
  "condition.needs_repair": "Таъмир лозим",

  // --- манзара ---
  "viewType.street": "Ба кӯча",
  "viewType.courtyard": "Ба ҳавлӣ",
  "viewType.park": "Ба боғ",
  "viewType.mountain": "Ба кӯҳ",
  "viewType.river": "Ба дарё",
  "viewType.city": "Ба шаҳр",
  "viewType.mixed": "Омехта",

  // --- навъи тахфиф ---
  "discount.none": "Бе тахфиф",
  "discount.percent": "Фоизӣ",
  "discount.fixed": "Маблағи собит",

  // --- масоҳати нархгузорӣ ---
  "pricingArea.total": "Масоҳати умумӣ",
  "pricingArea.living": "Масоҳати зист",
  "pricingArea.weighted": "Масоҳати вазндор",

  // --- навъи медиаи объект ---
  "mediaKind.photo": "Сурат",
  "mediaKind.render": "Рендер",
  "mediaKind.floorplan": "Нақшаи ошёна",
  "mediaKind.panorama": "Панорама",
  "mediaKind.video": "Видео",
  "mediaKind.other": "Дигар",

  // --- навъи медиаи лоиҳа/бино ---
  "attachmentKind.cover": "Сурати асосӣ",
  "attachmentKind.gallery": "Галерея",
  "attachmentKind.rendering": "Рендер",
  "attachmentKind.floor_plan": "Нақшаи ошёна",
  "attachmentKind.master_plan": "Мастер-план",
  "attachmentKind.construction_photo": "Сурати сохтмон",
  "attachmentKind.video": "Видео",
  "attachmentKind.panorama": "Панорама",
  "attachmentKind.other": "Дигар",

  // --- навъи ҳуҷҷати объект ---
  "docType.contract": "Шартнома",
  "docType.plan": "Нақша",
  "docType.passport": "Паспорт",
  "docType.certificate": "Сертификат",
  "docType.legal": "Ҳуқуқӣ",
  "docType.other": "Дигар",

  // --- навъи ҳуҷҷати лоиҳа/бино ---
  "attachmentDocType.project_plan": "Нақшаи лоиҳа",
  "attachmentDocType.building_permit": "Иҷозати сохтмон",
  "attachmentDocType.cadastral": "Ҳуҷҷати кадастрӣ",
  "attachmentDocType.technical_passport": "Паспорти техникӣ",
  "attachmentDocType.floor_plan": "Нақшаи ошёна",
  "attachmentDocType.contract_template": "Шаблони шартнома",
  "attachmentDocType.sales_brochure": "Буклети фурӯш",
  "attachmentDocType.certificate": "Сертификат",
  "attachmentDocType.legal": "Ҳуқуқӣ",
  "attachmentDocType.other": "Дигар",

  // --- манбаи тағйирот дар таърих ---
  "source.manual": "Дастӣ",
  "source.bulk_update": "Тағйири оммавӣ",
  "source.import": "Воридот",
  "source.campaign": "Кампания",
  "source.market_adjustment": "Танзими бозор",
  "source.correction": "Ислоҳ",
  "source.system": "Система",
  "source.reverse_sale": "Бекор кардани фурӯш",

  // --- навъи қимати хусусият ---
  "valueType.boolean": "Ҳа/Не",
  "valueType.text": "Матн",
  "valueType.integer": "Адади бутун",
  "valueType.decimal": "Адади касрӣ",
  "valueType.choice": "Интихоб",

  // --- ҳолати воридот ---
  "importStatus.pending": "Дар навбат",
  "importStatus.validated": "Тафтишшуда",
  "importStatus.importing": "Дар ҷараён",
  "importStatus.completed": "Анҷомёфта",
  "importStatus.failed": "Хато",
  "importStatus.cancelled": "Бекоршуда",

  // --- амалҳо аз allowed-actions ---
  "action.view": "Дидан",
  "action.update": "Таҳрир",
  "action.change_status": "Тағйири ҳолат",
  "action.change_price": "Тағйири нарх",
  "action.archive": "Ба бойгонӣ",
  "action.restore": "Барқарор кардан",
  "action.reverse_sale": "Бекор кардани фурӯш",
  "action.reserve": "Захира кардан",
  "action.book": "Брон кардан",
  "action.block": "Бастан",

  // --- номи майдонҳо ---
  "field.name": "Ном",
  "field.code": "Код",
  "field.number": "Рақам",
  "field.label": "Нишона",
  "field.status": "Ҳолат",
  "field.project": "Лоиҳа",
  "field.building": "Бино",
  "field.block": "Блок",
  "field.entrance": "Даромадгоҳ",
  "field.floor": "Ошёна",
  "field.unitType": "Навъи объект",
  "field.rooms": "Ҳуҷраҳо",
  "field.bedrooms": "Хобгоҳҳо",
  "field.bathrooms": "Ҳаммомҳо",
  "field.balconies": "Балконҳо",
  "field.floorNumber": "Рақами ошёна",
  "field.totalArea": "Масоҳати умумӣ (м²)",
  "field.livingArea": "Масоҳати зист (м²)",
  "field.kitchenArea": "Масоҳати ошхона (м²)",
  "field.balconyArea": "Масоҳати балкон (м²)",
  "field.terraceArea": "Масоҳати террас (м²)",
  "field.commercialArea": "Масоҳати тиҷоратӣ (м²)",
  "field.weightedArea": "Масоҳати вазндор (м²)",
  "field.landArea": "Масоҳати замин (м²)",
  "field.ceilingHeight": "Баландии шифт (м)",
  "field.orientation": "Самт",
  "field.view": "Манзара",
  "field.currency": "Асъор",
  "field.pricePerM2": "Нарх барои 1 м²",
  "field.basePrice": "Нархи асосӣ",
  "field.discountType": "Навъи тахфиф",
  "field.discountValue": "Қимати тахфиф",
  "field.discountAmount": "Маблағи тахфиф",
  "field.finalPrice": "Нархи ниҳоӣ",
  "field.currentPrice": "Нархи ҷорӣ",
  "field.pricingAreaType": "Масоҳати нархгузорӣ",
  "field.finishingType": "Ороиш",
  "field.condition": "Ҳолати техникӣ",
  "field.viewType": "Навъи манзара",
  "field.isFurnished": "Бо мебел",
  "field.isCorner": "Кунҷӣ",
  "field.isDuplex": "Дуошёна",
  "field.isAccessible": "Дастрас барои маъюбон",
  "field.isFeatured": "Тавсияшуда",
  "field.isPublic": "Дар каталоги оммавӣ",
  "field.availabilityDate": "Санаи дастрасӣ",
  "field.reservationExpiresAt": "Мӯҳлати захира",
  "field.salesNote": "Эзоҳи фурӯш",
  "field.blockedReason": "Сабаби бастан",
  "field.priceLockedUntil": "Нарх қулф то",
  "field.priceNote": "Эзоҳи нарх",
  "field.internalCode": "Коди дохилӣ",
  "field.cadastralNumber": "Рақами кадастрӣ",
  "field.externalReference": "Истиноди берунӣ",
  "field.city": "Шаҳр",
  "field.address": "Суроға",
  "field.description": "Тавсиф",
  "field.reason": "Сабаб",
  "field.createdAt": "Санаи сохтан",
  "field.updatedAt": "Санаи навсозӣ",
  "field.archivedAt": "Санаи бойгонӣ",
  "field.sortOrder": "Тартиб",
  "field.position": "Мавқеъ",
  "field.isActive": "Фаъол",
  "field.type": "Навъ",
  "field.category": "Категория",
  "field.title": "Сарлавҳа",
  "field.file": "Файл",
  "field.value": "Қимат",
  "field.feature": "Хусусият",

  // --- саҳифаҳои маъмурӣ (аудит, филиалҳо, аъзоён) ---
  "field.occurredAt": "Вақт",
  "field.action": "Амал",
  "field.entity": "Объект",
  "field.severity": "Дараҷа",
  "field.actor": "Иҷрокунанда",
  "field.dateFrom": "Аз сана",
  "field.dateTo": "То сана",
  "field.headOffice": "Бош офис",
  "field.user": "Корбар",
  "field.roles": "Нақшҳо",

  // --- ҳолати филиал (`companies.Branch.Status`) ---
  "branchStatus.active": "Фаъол",
  "branchStatus.inactive": "Ғайрифаъол",

  // --- ҳолати узвият (`memberships.Membership.Status`) ---
  "membershipStatus.invited": "Даъватшуда",
  "membershipStatus.active": "Фаъол",
  "membershipStatus.suspended": "Боздошта",
  "membershipStatus.left": "Баромада",
  "membershipStatus.revoked": "Бекоршуда",

  // --- дараҷаи рӯйдоди аудит (`audit.AuditEvent.Severity`) ---
  "auditSeverity.info": "Иттилоот",
  "auditSeverity.notice": "Огоҳӣ",
  "auditSeverity.warning": "Ҳушдор",
  "auditSeverity.critical": "Бӯҳронӣ",

  // --- диалогҳо ---
  "dialog.confirmTitle": "Тасдиқи амал",
  "dialog.confirmDelete": "Дар ҳақиқат ҳазф кунем?",
  "dialog.confirmArchive": "Дар ҳақиқат ба бойгонӣ барем?",
  "dialog.confirmRestore": "Аз бойгонӣ барқарор кунем?",
  "dialog.changeStatusTitle": "Тағйири ҳолат",
  "dialog.changePriceTitle": "Тағйири нарх",
  "dialog.reverseSaleTitle": "Бекор кардани фурӯш",
  "dialog.createUnitTitle": "Объекти нав",
  "dialog.editUnitTitle": "Таҳрири объект",
  "dialog.createProjectTitle": "Лоиҳаи нав",
  "dialog.editProjectTitle": "Таҳрири лоиҳа",
  "dialog.createBuildingTitle": "Бинои нав",
  "dialog.editBuildingTitle": "Таҳрири бино",
  "dialog.importTitle": "Воридоти CSV/Excel",
  "dialog.bulkCreateTitle": "Сохтани оммавӣ",
  "dialog.bulkUpdateTitle": "Тағйири оммавӣ",
  "dialog.featureTitle": "Хусусияти объект",
  "dialog.uploadMediaTitle": "Боркунии медиа",
  "dialog.uploadDocumentTitle": "Боркунии ҳуҷҷат",
  "dialog.reasonLabel": "Сабаб",
  "dialog.reasonRequired": "Барои ин амал сабаб ҳатмист.",
  "dialog.newStatusLabel": "Ҳолати нав",
  "dialog.newPriceLabel": "Нархи нав",
  "dialog.discountLabel": "Тахфиф",
  "dialog.unsavedChanges": "Тағйироти нигоҳ дошта нашуда мавҷуд аст.",

  // --- паёмҳои муваффақият ---
  "success.saved": "Нигоҳ дошта шуд.",
  "success.created": "Сохта шуд.",
  "success.updated": "Навсозӣ шуд.",
  "success.deleted": "Ҳазф шуд.",
  "success.archived": "Ба бойгонӣ бурда шуд.",
  "success.restored": "Барқарор карда шуд.",
  "success.statusChanged": "Ҳолат тағйир ёфт.",
  "success.priceChanged": "Нарх тағйир ёфт.",
  "success.saleReversed": "Фурӯш бекор карда шуд.",
  "success.imported": "Воридот анҷом ёфт.",
  "success.uploaded": "Файл бор карда шуд.",
  "success.bulkCreated": "Объектҳо сохта шуданд.",
  "success.bulkUpdated": "Объектҳо навсозӣ шуданд.",
  "success.featureSaved": "Хусусият нигоҳ дошта шуд.",

  // --- омори объектҳо ---
  "inventory.units": "Объектҳо",
  "inventory.available": "Дастрас",
  "inventory.reserved": "Захира",
  "inventory.sold": "Фурӯхта шуд",
  "inventory.totalValue": "Арзиши умумӣ",
  "inventory.totalArea": "Масоҳати умумӣ (м²)",
  "inventory.sellThrough": "Фурӯш (%)",
  "inventory.avgPricePerM2": "Нархи миёна барои 1 м²",

  // --- воридот ---
  "import.upload": "Файлро бор кунед",
  "import.confirm": "Тасдиқи воридот",
  "import.cancel": "Бекор кардани воридот",
  "import.file": "Файл (CSV/XLSX)",
  "import.status": "Ҳолати воридот",
  "import.totalRows": "Ҳамагӣ сатрҳо",
  "import.validRows": "Сатрҳои дуруст",
  "import.errorRows": "Сатрҳои хатогӣ",
  "import.createdRows": "Сохта шуд",
  "import.headerErrors": "Хатоҳои сарлавҳа",

  // --- хатоҳо (бо `code`-и backend) ---
  "error.validation_error": "Маълумот нодуруст аст.",
  "error.parse_error": "Дархост хонда нашуд.",
  "error.authentication_required": "Аутентификатсия лозим аст.",
  "error.invalid_credentials": "Почта ё парол нодуруст аст.",
  "error.account_inactive": "Ҳисоб фаъол нест.",
  "error.permission_denied": "Иҷозат дода нашуд.",
  "error.scope_denied": "Доираи дастрасӣ иҷозат намедиҳад.",
  "error.company_required": "Ширкатро интихоб кунед.",
  "error.company_inactive": "Ширкат фаъол нест.",
  // Ин ду код аз ҳар модул мебароянд (сохтани лоиҳа, кушодани молия), на танҳо
  // аз саҳифаҳои SaaS — бинобар ин онҳо дар луғати АСОСӢ низ лозиманд. Бе онҳо
  // `errorMessage` ба сатри ХОМИ сервер бармегашт ва корбари русзабон матни
  // тоҷикиро медид.
  "error.plan_limit_reached":
    "Ҳадди плани ҷорӣ пур шуд. Барои идома план такмил дода шавад.",
  "error.feature_not_available": "Ин имконият дар плани ҷории ширкат фаъол нест.",
  "error.membership_required": "Узвият дар ин ширкат лозим аст.",
  "error.membership_inactive": "Узвият фаъол нест.",
  "error.tenant_mismatch": "Ресурс ба ширкати дигар тааллуқ дорад.",
  "error.not_found": "Ёфт нашуд.",
  "error.method_not_allowed": "Ин амал дастгирӣ намешавад.",
  "error.not_acceptable": "Формати ҷавоби дархостшуда дастгирӣ намешавад.",
  "error.conflict": "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
  "error.stale_version": "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
  "error.expected_version_required": "Версияи интизорӣ фиристода нашуд. Саҳифаро нав кунед.",
  "error.invalid_expected_version": "Версияи интизорӣ нодуруст аст.",
  "error.immutable_record": "Сабт тағйирнопазир аст.",
  "error.business_rule_violation": "Қоидаи бизнес вайрон шуд.",
  "error.invalid_state_transition": "Ин тағйири ҳолат иҷозат дода намешавад.",
  "error.invalid_status_transition": "Ин тағйири ҳолат иҷозат дода намешавад.",
  "error.duplicate_unit": "Объект бо ин рақам аллакай вуҷуд дорад.",
  "error.hierarchy_mismatch": "Иерархия мувофиқ нест.",
  "error.cross_tenant_reference": "Истинод ба ширкати дигар иҷозат нест.",
  "error.project_not_found": "Лоиҳа ёфт нашуд.",
  "error.building_not_found": "Бино ёфт нашуд.",
  "error.invalid_price": "Нарх нодуруст аст.",
  "error.discount_out_of_range": "Тахфиф аз ҳудуди иҷозатдодашуда берун аст.",
  "error.bulk_limit_exceeded": "Ҳадди амалиёти оммавӣ гузашт.",
  "error.import_invalid_file": "Файли воридот нодуруст аст.",
  "error.import_invalid_headers": "Сарлавҳаҳои файл нодурустанд.",
  "error.import_not_ready": "Воридот барои тасдиқ омода нест.",
  "error.import_already_confirmed": "Воридот аллакай тасдиқ шудааст.",
  "error.media_upload_invalid": "Боркунии файл нодуруст аст.",
  "error.file_not_found": "Файл ёфт нашуд.",
  "error.file_access_denied": "Дастрасӣ ба файл манъ аст.",
  "error.file_too_large": "Ҳаҷми файл аз ҳад зиёд аст.",
  "error.file_type_not_allowed": "Ин навъи файл иҷозат дода намешавад.",
  // 409 аз `DELETE /files/{id}/`. Ин ҳолати МУҚАРРАРӢ ва барқароршаванда аст:
  // файл ҳанӯз аз ҷониби объекти домен (расми муқова, замима) истифода
  // мешавад. Бе ин сатр корбар «Хатои дохилӣ» мехонд ва намедонист, ки роҳи
  // ҳал ЯГОНА аст — аввал пайванди доменӣ бардошта шавад, баъд файл.
  "error.file_in_use":
    "Файл ҳанӯз истифода мешавад. Аввал онро аз ҷойҳое, ки ба он ишора мекунанд (расми муқова, замима), бардоред — баъд нест кунед.",
  "error.unsupported_media_type": "Формати дархост дастгирӣ намешавад.",
  "error.rate_limited": "Хеле зиёд дархост; лутфан интизор шавед.",
  "error.mfa_required": "Тасдиқи дуқадама лозим аст.",
  "error.otp_invalid": "Рамзи яквақта нодуруст аст.",
  "error.otp_expired": "Мӯҳлати рамз гузашт.",
  "error.otp_blocked": "Рамз баста шуд; баъдтар кӯшиш кунед.",
  "error.otp_rate_limited": "Хеле зиёд кӯшиш; баъдтар такрор кунед.",
  "error.token_refresh_reuse": "Сессия бекор шуд. Аз нав ворид шавед.",
  "error.invitation_invalid": "Даъватнома нодуруст аст.",
  "error.invitation_expired": "Мӯҳлати даъватнома гузашт.",
  "error.service_unavailable": "Хизматрасонӣ дастнорас аст.",
  "error.network_error": "Пайвасти шабака нест.",
  "error.internal_error": "Хатои дохилӣ.",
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
  "nav.buildings": "Здания",
  "nav.inventory": "Объекты",
  "nav.units": "Помещения",
  "nav.chessboard": "Шахматка",
  "nav.imports": "Импорт",
  "nav.features": "Характеристики",
  "nav.media": "Медиа",
  "nav.documents": "Документы",
  "nav.reports": "Отчёты",
  "nav.history": "История",

  "auth.login": "Войти",
  "auth.email": "Эл. почта",
  "auth.password": "Пароль",
  "auth.selectCompany": "Выберите компанию",
  "auth.logout": "Выход",
  "auth.profile": "Профиль",
  "auth.permissionsCount": "Права доступа",
  "auth.noCompanies": "Вы не состоите ни в одной компании.",
  "auth.noCompaniesHint": "Этот аккаунт не привязан ни к одной компании. Если вас пригласили — войдите по ссылке из письма; если вы сотрудник платформы — консоль на /platform; иначе войдите под другим аккаунтом.",
  "auth.chooseCompany": "Выбрать",
  // --- Восстановление пароля (Phase 19) ---
  // Эти ключи читают три приложения (dashboard, field-PWA, консоль платформы)
  // — см. комментарий в блоке `tg`.
  "auth.forgotPassword": "Забыли пароль?",
  "auth.reset.backToLogin": "Вернуться ко входу",
  "auth.reset.request.title": "Восстановление пароля",
  "auth.reset.request.subtitle":
    "Укажите рабочую почту — мы отправим ссылку для восстановления.",
  "auth.reset.request.email": "Эл. почта",
  "auth.reset.request.emailHint": "Та же почта, с которой вы входите.",
  "auth.reset.request.submit": "Отправить ссылку",
  "auth.reset.request.submitting": "Отправляем…",
  "auth.reset.request.sent":
    "Если такая учётная запись существует, ссылка для восстановления отправлена. Проверьте почту.",
  "auth.reset.request.error.required": "Укажите электронную почту.",
  "auth.reset.request.error.rateLimited": "Слишком много попыток; подождите несколько минут.",
  "auth.reset.request.error.failed": "Запрос не выполнен. Повторите чуть позже.",
  "auth.reset.confirm.title": "Новый пароль",
  "auth.reset.confirm.subtitle": "Введите новый пароль дважды.",
  "auth.reset.confirm.password": "Новый пароль",
  "auth.reset.confirm.passwordConfirm": "Повторите новый пароль",
  "auth.reset.confirm.submit": "Сохранить пароль",
  "auth.reset.confirm.submitting": "Сохраняем…",
  "auth.reset.confirm.success":
    "Пароль изменён, все сессии закрыты. Войдите с новым паролем.",
  "auth.reset.confirm.error.required": "Заполните оба поля.",
  "auth.reset.confirm.error.mismatch": "Пароли не совпадают.",
  "auth.reset.confirm.error.missingLink":
    "Ссылка неполная. Скопируйте её из письма целиком или запросите новую.",
  "auth.reset.confirm.error.linkInvalid":
    "Ссылка недействительна или уже использована. Запросите новую.",
  "auth.reset.confirm.error.linkExpired": "Срок действия ссылки истёк. Запросите новую.",
  "auth.reset.confirm.error.linkBlocked":
    "Слишком много попыток, ссылка заблокирована. Запросите новую.",
  "auth.reset.confirm.error.weakPassword":
    "Пароль не отвечает требованиям. Выберите более длинный и сложный.",
  "auth.reset.confirm.error.rateLimited": "Слишком много попыток; подождите несколько минут.",
  "auth.reset.confirm.error.failed": "Пароль не изменён. Повторите чуть позже.",

  // --- языки ---
  "nav.language": "Язык",
  "nav.main": "Главное меню",
  "nav.sidebar": "Боковая панель",
  "nav.openMenu": "Открыть меню",
  "nav.closeMenu": "Закрыть меню",
  "nav.collapseSidebar": "Свернуть панель",
  "nav.expandSidebar": "Развернуть панель",
  "nav.group.overview": "Обзор",
  "nav.group.sales": "Продажи",
  "nav.group.operations": "Операции",
  "nav.group.finance": "Финансы",
  "nav.group.documents": "Документы",
  "nav.group.admin": "Администрирование",
  "home.subtitle": "Краткое состояние компании на сегодня",
  "home.kpi.tasksOverdue": "Просроченные задачи",
  "home.kpi.defectsOpen": "Открытые дефекты",
  "home.kpi.unread": "Непрочитанные уведомления",
  "home.unavailable": "Данные пока недоступны",
  "home.quickLinks": "Быстрый переход",
  "landing.badge": "SaaS-платформа для строительных компаний",
  "landing.hero.title": "Вся строительная компания — в одной системе",
  "landing.hero.subtitle": "BuildHub объединяет продажи, стройку, снабжение, финансы и клиентов: от первого звонка покупателя до передачи ключей и гарантийного обслуживания.",
  "landing.cta.login": "Войти",
  "landing.cta.signup": "Регистрация компании",
  "landing.cta.forgot": "Забыли пароль?",
  "landing.cta.start": "Начать бесплатно",
  "landing.cta.haveAccount": "Уже есть аккаунт?",
  "landing.modules.title": "Все модули — одна платформа",
  "landing.modules.subtitle": "У каждой части работы компании свой модуль; всё работает с одними данными.",
  "landing.module.inventory.title": "Объекты и продажи",
  "landing.module.inventory.desc": "Проект, здание, этаж, квартира — с шахматкой, ценообразованием и статусом каждой единицы.",
  "landing.module.crm.title": "CRM",
  "landing.module.crm.desc": "Лиды, сделки, воронка продаж, подбор квартиры под покупателя, бронирование.",
  "landing.module.construction.title": "Стройка",
  "landing.module.construction.desc": "План работ (WBS), задачи, ежедневные отчёты, прогресс, инспекции и дефекты.",
  "landing.module.procurement.title": "Снабжение",
  "landing.module.procurement.desc": "От потребности до заявки, сравнения цен, заказа и поставки.",
  "landing.module.warehouse.title": "Склад и техника",
  "landing.module.warehouse.desc": "Приёмка, выдача на объект, остатки, инвентаризация; парк техники и её обслуживание.",
  "landing.module.finance.title": "Финансы проекта",
  "landing.module.finance.desc": "Бюджет, сметы, договоры, счета, платежи и денежный поток — всё точно.",
  "landing.module.workforce.title": "Персонал",
  "landing.module.workforce.desc": "Рабочие, посещаемость, табель, отпуска, сертификаты и охрана труда.",
  "landing.module.customers.title": "Клиенты и передача",
  "landing.module.customers.desc": "Договор, рассрочка, платежи, передача ключей и гарантийное обслуживание.",
  "landing.module.documents.title": "Документооборот",
  "landing.module.documents.desc": "Единый реестр документов, версии и цепочки согласования.",
  "landing.module.executive.title": "Центр управления руководителя",
  "landing.module.executive.desc": "Здоровье портфеля, риски, оповещения и аналитика для решений руководства.",
  "landing.apps.title": "Каждому участнику — свой интерфейс",
  "landing.apps.office.title": "Офис",
  "landing.apps.office.desc": "Полное рабочее приложение для менеджера, бухгалтера и руководителя.",
  "landing.apps.field.title": "Объект",
  "landing.apps.field.desc": "Мобильное приложение прораба — работает даже без интернета.",
  "landing.apps.customer.title": "Покупатель",
  "landing.apps.customer.desc": "Личный кабинет: договор, платежи, ход стройки и приёмка квартиры.",
  "landing.apps.site.title": "Публичный сайт",
  "landing.apps.site.desc": "Готовый сайт компании с каталогом квартир — в ваших цветах и с вашим логотипом.",
  "landing.how.title": "Как начать",
  "landing.how.step1.title": "Зарегистрируйте компанию",
  "landing.how.step1.desc": "Несколько минут: название, профиль и подходящий план — пробный период бесплатно.",
  "landing.how.step2.title": "Пригласите команду",
  "landing.how.step2.desc": "Каждый сотрудник получает свою роль и видит только то, на что есть право.",
  "landing.how.step3.title": "Работайте",
  "landing.how.step3.desc": "Создайте проект, загрузите квартиры — и весь процесс в одной системе.",
  "landing.trust.title": "Безопасно и надёжно",
  "landing.trust.isolation": "Данные каждой компании полностью изолированы — другая компания их никогда не увидит.",
  "landing.trust.languages": "Три языка: таджикский, русский, английский — во всей платформе.",
  "landing.trust.roles": "Точные роли и права: каждый видит только свою работу.",
  "landing.trust.offline": "Приложение объекта работает офлайн и синхронизируется само.",
  "landing.footer.tagline": "Система управления строительной компанией",
  "landing.footer.docs": "Документация API",
  "locale.tg": "TJ",
  "locale.ru": "RU",
  "locale.en": "EN",
  // Огоҳии ҳолате, ки забон дар браузер иваз шуд, вале ба профил НАРАСИД:
  // сервер ҳамоно забони кӯҳнаро медонад, яъне мактуб ва огоҳиномаи баъдӣ
  // бо забони кӯҳна меояд. Хомӯш мондан ин фарқро пинҳон мекард.
  "locale.saveFailed":
    "Язык изменён в этом браузере, но не сохранён в вашем профиле.",

  "common.save": "Сохранить",
  "common.cancel": "Отмена",
  "common.create": "Создать",
  "common.edit": "Изменить",
  "common.delete": "Удалить",
  "common.archive": "В архив",
  "common.restore": "Восстановить",
  "common.confirm": "Подтвердить",
  "common.back": "Назад",
  "common.search": "Поиск",
  "common.filter": "Фильтр",
  "common.clear": "Очистить",
  "common.loading": "Загрузка...",
  "common.empty": "Нет данных",
  "common.next": "Вперёд",
  "common.previous": "Назад",
  "common.page": "Страница",
  "common.of": "из",
  "common.showing": "Показано",
  "common.yes": "Да",
  "common.no": "Нет",
  "common.all": "Все",
  "common.none": "Нет",
  "common.actions": "Действия",
  "common.close": "Закрыть",
  "common.refresh": "Обновить",
  "common.reset": "Сбросить",
  "common.apply": "Применить",
  "common.download": "Скачать",
  "common.upload": "Загрузить",
  "common.select": "Выберите",
  "common.required": "Обязательно",
  "common.optional": "Необязательно",
  "common.total": "Всего",
  "common.details": "Подробности",
  "common.add": "Добавить",
  "common.remove": "Убрать",
  "common.view": "Просмотр",
  "common.export": "Экспорт",
  "common.preview": "Предпросмотр",
  "common.retry": "Повторить",
  "common.saving": "Сохранение...",
  "common.deleting": "Удаление...",
  "common.noResults": "Ничего не найдено",
  "common.unknownError": "Неизвестная ошибка",

  "status.draft": "Черновик",
  "status.available": "Свободен",
  "status.reserved": "Резерв",
  "status.booked": "Бронь",
  "status.sold": "Продан",
  "status.blocked": "Заблокирован",
  "status.not_for_sale": "Не для продажи",
  "status.cancelled": "Отменён",
  "status.archived": "В архиве",

  "projectStatus.draft": "Черновик",
  "projectStatus.planned": "Запланирован",
  "projectStatus.active": "Активный",
  "projectStatus.paused": "Приостановлен",
  "projectStatus.completed": "Завершён",
  "projectStatus.archived": "В архиве",
  "projectStatus.cancelled": "Отменён",

  "projectType.residential": "Жилой",
  "projectType.commercial": "Коммерческий",
  "projectType.mixed_use": "Смешанный",
  "projectType.industrial": "Промышленный",
  "projectType.renovation": "Реновация",
  "projectType.other": "Другое",

  "buildingStatus.draft": "Черновик",
  "buildingStatus.planned": "Запланировано",
  "buildingStatus.under_construction": "Строится",
  "buildingStatus.completed": "Построено",
  "buildingStatus.commissioned": "Сдано в эксплуатацию",
  "buildingStatus.paused": "Приостановлено",
  "buildingStatus.archived": "В архиве",
  "buildingStatus.cancelled": "Отменено",

  "constructionType.monolithic": "Монолит",
  "constructionType.brick": "Кирпич",
  "constructionType.panel": "Панель",
  "constructionType.frame": "Каркас",
  "constructionType.mixed": "Смешанный",
  "constructionType.other": "Другое",

  "floorType.basement": "Подвал",
  "floorType.parking": "Паркинг",
  "floorType.technical": "Технический",
  "floorType.ground": "Первый этаж",
  "floorType.residential": "Жилой",
  "floorType.commercial": "Коммерческий",
  "floorType.penthouse": "Пентхаус",
  "floorType.roof": "Кровля",
  "floorType.other": "Другое",

  "unitCategory.residential": "Жилое",
  "unitCategory.commercial": "Коммерческое",
  "unitCategory.parking": "Паркинг",
  "unitCategory.storage": "Кладовая",
  "unitCategory.technical": "Техническое",
  "unitCategory.land": "Земля",
  "unitCategory.other": "Другое",

  "finishing.none": "Без отделки",
  "finishing.rough": "Черновая отделка",
  "finishing.pre_finished": "Предчистовая",
  "finishing.finished": "С отделкой",
  "finishing.turnkey": "Под ключ",
  "finishing.designer": "Дизайнерская",

  "condition.under_construction": "Строится",
  "condition.new": "Новое",
  "condition.good": "Хорошее",
  "condition.needs_repair": "Требует ремонта",

  "viewType.street": "На улицу",
  "viewType.courtyard": "Во двор",
  "viewType.park": "На парк",
  "viewType.mountain": "На горы",
  "viewType.river": "На реку",
  "viewType.city": "На город",
  "viewType.mixed": "Смешанный",

  "discount.none": "Без скидки",
  "discount.percent": "Процент",
  "discount.fixed": "Фиксированная сумма",

  "pricingArea.total": "Общая площадь",
  "pricingArea.living": "Жилая площадь",
  "pricingArea.weighted": "Взвешенная площадь",

  "mediaKind.photo": "Фото",
  "mediaKind.render": "Рендер",
  "mediaKind.floorplan": "Планировка",
  "mediaKind.panorama": "Панорама",
  "mediaKind.video": "Видео",
  "mediaKind.other": "Другое",

  "attachmentKind.cover": "Обложка",
  "attachmentKind.gallery": "Галерея",
  "attachmentKind.rendering": "Рендер",
  "attachmentKind.floor_plan": "Планировка",
  "attachmentKind.master_plan": "Мастер-план",
  "attachmentKind.construction_photo": "Фото стройки",
  "attachmentKind.video": "Видео",
  "attachmentKind.panorama": "Панорама",
  "attachmentKind.other": "Другое",

  "docType.contract": "Договор",
  "docType.plan": "План",
  "docType.passport": "Паспорт",
  "docType.certificate": "Сертификат",
  "docType.legal": "Юридический",
  "docType.other": "Другое",

  "attachmentDocType.project_plan": "План проекта",
  "attachmentDocType.building_permit": "Разрешение на строительство",
  "attachmentDocType.cadastral": "Кадастровый документ",
  "attachmentDocType.technical_passport": "Технический паспорт",
  "attachmentDocType.floor_plan": "Поэтажный план",
  "attachmentDocType.contract_template": "Шаблон договора",
  "attachmentDocType.sales_brochure": "Буклет продаж",
  "attachmentDocType.certificate": "Сертификат",
  "attachmentDocType.legal": "Юридический",
  "attachmentDocType.other": "Другое",

  "source.manual": "Вручную",
  "source.bulk_update": "Массовое изменение",
  "source.import": "Импорт",
  "source.campaign": "Кампания",
  "source.market_adjustment": "Корректировка рынка",
  "source.correction": "Исправление",
  "source.system": "Система",
  "source.reverse_sale": "Отмена продажи",

  "valueType.boolean": "Да/Нет",
  "valueType.text": "Текст",
  "valueType.integer": "Целое число",
  "valueType.decimal": "Дробное число",
  "valueType.choice": "Выбор",

  "importStatus.pending": "В очереди",
  "importStatus.validated": "Проверен",
  "importStatus.importing": "Импортируется",
  "importStatus.completed": "Завершён",
  "importStatus.failed": "Ошибка",
  "importStatus.cancelled": "Отменён",

  "action.view": "Просмотр",
  "action.update": "Изменить",
  "action.change_status": "Изменить статус",
  "action.change_price": "Изменить цену",
  "action.archive": "В архив",
  "action.restore": "Восстановить",
  "action.reverse_sale": "Отменить продажу",
  "action.reserve": "Зарезервировать",
  "action.book": "Забронировать",
  "action.block": "Заблокировать",

  "field.name": "Название",
  "field.code": "Код",
  "field.number": "Номер",
  "field.label": "Метка",
  "field.status": "Статус",
  "field.project": "Проект",
  "field.building": "Здание",
  "field.block": "Блок",
  "field.entrance": "Подъезд",
  "field.floor": "Этаж",
  "field.unitType": "Тип объекта",
  "field.rooms": "Комнаты",
  "field.bedrooms": "Спальни",
  "field.bathrooms": "Санузлы",
  "field.balconies": "Балконы",
  "field.floorNumber": "Номер этажа",
  "field.totalArea": "Общая площадь (м²)",
  "field.livingArea": "Жилая площадь (м²)",
  "field.kitchenArea": "Площадь кухни (м²)",
  "field.balconyArea": "Площадь балкона (м²)",
  "field.terraceArea": "Площадь террасы (м²)",
  "field.commercialArea": "Коммерческая площадь (м²)",
  "field.weightedArea": "Взвешенная площадь (м²)",
  "field.landArea": "Площадь участка (м²)",
  "field.ceilingHeight": "Высота потолка (м)",
  "field.orientation": "Ориентация",
  "field.view": "Вид",
  "field.currency": "Валюта",
  "field.pricePerM2": "Цена за 1 м²",
  "field.basePrice": "Базовая цена",
  "field.discountType": "Тип скидки",
  "field.discountValue": "Значение скидки",
  "field.discountAmount": "Сумма скидки",
  "field.finalPrice": "Итоговая цена",
  "field.currentPrice": "Текущая цена",
  "field.pricingAreaType": "Площадь для расчёта",
  "field.finishingType": "Отделка",
  "field.condition": "Состояние",
  "field.viewType": "Тип вида",
  "field.isFurnished": "С мебелью",
  "field.isCorner": "Угловая",
  "field.isDuplex": "Двухуровневая",
  "field.isAccessible": "Доступная среда",
  "field.isFeatured": "Рекомендуемая",
  "field.isPublic": "В публичном каталоге",
  "field.availabilityDate": "Дата доступности",
  "field.reservationExpiresAt": "Резерв действует до",
  "field.salesNote": "Заметка продаж",
  "field.blockedReason": "Причина блокировки",
  "field.priceLockedUntil": "Цена зафиксирована до",
  "field.priceNote": "Заметка к цене",
  "field.internalCode": "Внутренний код",
  "field.cadastralNumber": "Кадастровый номер",
  "field.externalReference": "Внешняя ссылка",
  "field.city": "Город",
  "field.address": "Адрес",
  "field.description": "Описание",
  "field.reason": "Причина",
  "field.createdAt": "Создано",
  "field.updatedAt": "Обновлено",
  "field.archivedAt": "Архивировано",
  "field.sortOrder": "Порядок",
  "field.position": "Позиция",
  "field.isActive": "Активно",
  "field.type": "Тип",
  "field.category": "Категория",
  "field.title": "Заголовок",
  "field.file": "Файл",
  "field.value": "Значение",
  "field.feature": "Характеристика",

  // --- административные страницы (аудит, филиалы, участники) ---
  "field.occurredAt": "Время",
  "field.action": "Действие",
  "field.entity": "Объект",
  "field.severity": "Уровень",
  "field.actor": "Исполнитель",
  "field.dateFrom": "С даты",
  "field.dateTo": "По дату",
  "field.headOffice": "Головной офис",
  "field.user": "Пользователь",
  "field.roles": "Роли",

  // --- статус филиала (`companies.Branch.Status`) ---
  "branchStatus.active": "Активен",
  "branchStatus.inactive": "Неактивен",

  // --- статус участия (`memberships.Membership.Status`) ---
  "membershipStatus.invited": "Приглашён",
  "membershipStatus.active": "Активен",
  "membershipStatus.suspended": "Приостановлен",
  "membershipStatus.left": "Покинул",
  "membershipStatus.revoked": "Отозван",

  // --- уровень события аудита (`audit.AuditEvent.Severity`) ---
  "auditSeverity.info": "Информация",
  "auditSeverity.notice": "Уведомление",
  "auditSeverity.warning": "Предупреждение",
  "auditSeverity.critical": "Критично",

  "dialog.confirmTitle": "Подтверждение",
  "dialog.confirmDelete": "Действительно удалить?",
  "dialog.confirmArchive": "Действительно отправить в архив?",
  "dialog.confirmRestore": "Восстановить из архива?",
  "dialog.changeStatusTitle": "Изменение статуса",
  "dialog.changePriceTitle": "Изменение цены",
  "dialog.reverseSaleTitle": "Отмена продажи",
  "dialog.createUnitTitle": "Новый объект",
  "dialog.editUnitTitle": "Редактирование объекта",
  "dialog.createProjectTitle": "Новый проект",
  "dialog.editProjectTitle": "Редактирование проекта",
  "dialog.createBuildingTitle": "Новое здание",
  "dialog.editBuildingTitle": "Редактирование здания",
  "dialog.importTitle": "Импорт CSV/Excel",
  "dialog.bulkCreateTitle": "Массовое создание",
  "dialog.bulkUpdateTitle": "Массовое изменение",
  "dialog.featureTitle": "Характеристика объекта",
  "dialog.uploadMediaTitle": "Загрузка медиа",
  "dialog.uploadDocumentTitle": "Загрузка документа",
  "dialog.reasonLabel": "Причина",
  "dialog.reasonRequired": "Для этого действия требуется причина.",
  "dialog.newStatusLabel": "Новый статус",
  "dialog.newPriceLabel": "Новая цена",
  "dialog.discountLabel": "Скидка",
  "dialog.unsavedChanges": "Есть несохранённые изменения.",

  "success.saved": "Сохранено.",
  "success.created": "Создано.",
  "success.updated": "Обновлено.",
  "success.deleted": "Удалено.",
  "success.archived": "Отправлено в архив.",
  "success.restored": "Восстановлено.",
  "success.statusChanged": "Статус изменён.",
  "success.priceChanged": "Цена изменена.",
  "success.saleReversed": "Продажа отменена.",
  "success.imported": "Импорт завершён.",
  "success.uploaded": "Файл загружен.",
  "success.bulkCreated": "Объекты созданы.",
  "success.bulkUpdated": "Объекты обновлены.",
  "success.featureSaved": "Характеристика сохранена.",

  "inventory.units": "Объекты",
  "inventory.available": "Свободно",
  "inventory.reserved": "Резерв",
  "inventory.sold": "Продано",
  "inventory.totalValue": "Общая стоимость",
  "inventory.totalArea": "Общая площадь (м²)",
  "inventory.sellThrough": "Продажи (%)",
  "inventory.avgPricePerM2": "Средняя цена за 1 м²",

  "import.upload": "Загрузите файл",
  "import.confirm": "Подтвердить импорт",
  "import.cancel": "Отменить импорт",
  "import.file": "Файл (CSV/XLSX)",
  "import.status": "Статус импорта",
  "import.totalRows": "Всего строк",
  "import.validRows": "Корректных строк",
  "import.errorRows": "Строк с ошибками",
  "import.createdRows": "Создано",
  "import.headerErrors": "Ошибки заголовков",

  "error.validation_error": "Неверные данные.",
  "error.parse_error": "Не удалось прочитать запрос.",
  "error.authentication_required": "Требуется аутентификация.",
  "error.invalid_credentials": "Неверная почта или пароль.",
  "error.account_inactive": "Учётная запись неактивна.",
  "error.permission_denied": "Доступ запрещён.",
  "error.scope_denied": "Область доступа не позволяет.",
  "error.company_required": "Выберите компанию.",
  "error.company_inactive": "Компания неактивна.",
  "error.plan_limit_reached":
    "Лимит текущего плана исчерпан. Чтобы продолжить, перейдите на старший план.",
  "error.feature_not_available": "Эта возможность не включена в текущий план компании.",
  "error.membership_required": "Требуется членство в компании.",
  "error.membership_inactive": "Членство неактивно.",
  "error.tenant_mismatch": "Ресурс принадлежит другой компании.",
  "error.not_found": "Не найдено.",
  "error.method_not_allowed": "Действие не поддерживается.",
  "error.not_acceptable": "Запрошенный формат ответа не поддерживается.",
  "error.conflict": "Запись изменена другим пользователем. Обновите страницу.",
  "error.stale_version": "Запись изменена другим пользователем. Обновите страницу.",
  "error.expected_version_required": "Не передана ожидаемая версия. Обновите страницу.",
  "error.invalid_expected_version": "Некорректная ожидаемая версия.",
  "error.immutable_record": "Запись неизменяема.",
  "error.business_rule_violation": "Нарушено бизнес-правило.",
  "error.invalid_state_transition": "Такой переход статуса запрещён.",
  "error.invalid_status_transition": "Такой переход статуса запрещён.",
  "error.duplicate_unit": "Объект с таким номером уже существует.",
  "error.hierarchy_mismatch": "Несоответствие иерархии.",
  "error.cross_tenant_reference": "Ссылка на другую компанию запрещена.",
  "error.project_not_found": "Проект не найден.",
  "error.building_not_found": "Здание не найдено.",
  "error.invalid_price": "Некорректная цена.",
  "error.discount_out_of_range": "Скидка вне допустимого диапазона.",
  "error.bulk_limit_exceeded": "Превышен лимит массовой операции.",
  "error.import_invalid_file": "Некорректный файл импорта.",
  "error.import_invalid_headers": "Некорректные заголовки файла.",
  "error.import_not_ready": "Импорт не готов к подтверждению.",
  "error.import_already_confirmed": "Импорт уже подтверждён.",
  "error.media_upload_invalid": "Некорректная загрузка файла.",
  "error.file_not_found": "Файл не найден.",
  "error.file_access_denied": "Доступ к файлу запрещён.",
  "error.file_too_large": "Файл слишком большой.",
  "error.file_type_not_allowed": "Такой тип файла запрещён.",
  "error.file_in_use":
    "Файл ещё используется. Сначала уберите ссылки на него (обложка, вложение), затем удаляйте.",
  "error.unsupported_media_type": "Формат запроса не поддерживается.",
  "error.rate_limited": "Слишком много запросов; подождите.",
  "error.mfa_required": "Требуется двухфакторное подтверждение.",
  "error.otp_invalid": "Неверный одноразовый код.",
  "error.otp_expired": "Срок действия кода истёк.",
  "error.otp_blocked": "Код заблокирован; попробуйте позже.",
  "error.otp_rate_limited": "Слишком много попыток; повторите позже.",
  "error.token_refresh_reuse": "Сессия аннулирована. Войдите заново.",
  "error.invitation_invalid": "Приглашение недействительно.",
  "error.invitation_expired": "Срок приглашения истёк.",
  "error.service_unavailable": "Сервис недоступен.",
  "error.network_error": "Нет соединения с сетью.",
  "error.internal_error": "Внутренняя ошибка.",
};

const en: Dict = {
  "app.title": "BuildHub",

  "nav.dashboard": "Dashboard",
  "nav.members": "Members",
  "nav.branches": "Branches",
  "nav.roles": "Roles",
  "nav.audit": "Audit",
  "nav.notifications": "Notifications",
  "nav.settings": "Settings",
  "nav.security": "Security",
  "nav.projects": "Projects",
  "nav.buildings": "Buildings",
  "nav.inventory": "Inventory",
  "nav.units": "Units",
  "nav.chessboard": "Chessboard",
  "nav.imports": "Imports",
  "nav.features": "Features",
  "nav.media": "Media",
  "nav.documents": "Documents",
  "nav.reports": "Reports",
  "nav.history": "History",

  "auth.login": "Sign in",
  "auth.email": "Email",
  "auth.password": "Password",
  "auth.selectCompany": "Select a company",
  "auth.logout": "Sign out",
  "auth.profile": "Profile",
  "auth.permissionsCount": "Permissions",
  "auth.noCompanies": "You are not a member of any company.",
  "auth.noCompaniesHint": "This account is not linked to any company. If you were invited, use the link from the e-mail; platform staff use the console at /platform; otherwise sign in with a different account.",
  "auth.chooseCompany": "Choose",
  // --- Password reset (Phase 19) ---
  // Read by three apps (dashboard, the field PWA and the platform console) —
  // see the comment in the `tg` block.
  "auth.forgotPassword": "Forgot your password?",
  "auth.reset.backToLogin": "Back to sign in",
  "auth.reset.request.title": "Password reset",
  "auth.reset.request.subtitle": "Enter your work email and we will send a reset link.",
  "auth.reset.request.email": "Email",
  "auth.reset.request.emailHint": "The same email you sign in with.",
  "auth.reset.request.submit": "Send the link",
  "auth.reset.request.submitting": "Sending…",
  "auth.reset.request.sent":
    "If such an account exists, a reset link has been sent. Check your inbox.",
  "auth.reset.request.error.required": "Enter your email address.",
  "auth.reset.request.error.rateLimited": "Too many attempts; wait a few minutes.",
  "auth.reset.request.error.failed": "The request failed. Try again shortly.",
  "auth.reset.confirm.title": "New password",
  "auth.reset.confirm.subtitle": "Type the new password twice.",
  "auth.reset.confirm.password": "New password",
  "auth.reset.confirm.passwordConfirm": "Repeat the new password",
  "auth.reset.confirm.submit": "Save the password",
  "auth.reset.confirm.submitting": "Saving…",
  "auth.reset.confirm.success":
    "The password was changed and every session was closed. Sign in with the new password.",
  "auth.reset.confirm.error.required": "Fill in both fields.",
  "auth.reset.confirm.error.mismatch": "The passwords do not match.",
  "auth.reset.confirm.error.missingLink":
    "The link is incomplete. Copy it from the email in full or request a new one.",
  "auth.reset.confirm.error.linkInvalid":
    "The link is invalid or has already been used. Request a new one.",
  "auth.reset.confirm.error.linkExpired": "The link has expired. Request a new one.",
  "auth.reset.confirm.error.linkBlocked":
    "Too many attempts, so the link is blocked. Request a new one.",
  "auth.reset.confirm.error.weakPassword":
    "The password does not meet the requirements. Pick a longer, more complex one.",
  "auth.reset.confirm.error.rateLimited": "Too many attempts; wait a few minutes.",
  "auth.reset.confirm.error.failed": "The password was not changed. Try again shortly.",

  // --- languages ---
  "nav.language": "Language",
  "nav.main": "Main menu",
  "nav.sidebar": "Sidebar",
  "nav.openMenu": "Open menu",
  "nav.closeMenu": "Close menu",
  "nav.collapseSidebar": "Collapse sidebar",
  "nav.expandSidebar": "Expand sidebar",
  "nav.group.overview": "Overview",
  "nav.group.sales": "Sales",
  "nav.group.operations": "Operations",
  "nav.group.finance": "Finance",
  "nav.group.documents": "Documents",
  "nav.group.admin": "Administration",
  "home.subtitle": "Today's snapshot of the company",
  "home.kpi.tasksOverdue": "Overdue tasks",
  "home.kpi.defectsOpen": "Open defects",
  "home.kpi.unread": "Unread notifications",
  "home.unavailable": "Data is not available yet",
  "home.quickLinks": "Quick access",
  "landing.badge": "A SaaS platform for construction companies",
  "landing.hero.title": "Your whole construction company in one system",
  "landing.hero.subtitle": "BuildHub brings sales, construction, procurement, finance and customers together: from the first buyer call to key handover and warranty service.",
  "landing.cta.login": "Sign in",
  "landing.cta.signup": "Register a company",
  "landing.cta.forgot": "Forgot password?",
  "landing.cta.start": "Start for free",
  "landing.cta.haveAccount": "Already have an account?",
  "landing.modules.title": "Every module, one platform",
  "landing.modules.subtitle": "Each part of the business has its module; everything works on the same data.",
  "landing.module.inventory.title": "Inventory & sales",
  "landing.module.inventory.desc": "Project, building, floor, unit — with a chessboard view, pricing and each unit's status.",
  "landing.module.crm.title": "CRM",
  "landing.module.crm.desc": "Leads, deals, the sales pipeline, matching buyers to units, reservations.",
  "landing.module.construction.title": "Construction",
  "landing.module.construction.desc": "Work breakdown, tasks, daily reports, progress, inspections and defects.",
  "landing.module.procurement.title": "Procurement",
  "landing.module.procurement.desc": "From requirement to request, quote comparison, purchase order and delivery.",
  "landing.module.warehouse.title": "Warehouse & equipment",
  "landing.module.warehouse.desc": "Receiving, issue to site, stock, counts; the equipment fleet and its maintenance.",
  "landing.module.finance.title": "Project finance",
  "landing.module.finance.desc": "Budget, estimates, contracts, invoices, payments and cash flow — all precise.",
  "landing.module.workforce.title": "Workforce",
  "landing.module.workforce.desc": "Workers, attendance, timesheets, leave, certifications and safety.",
  "landing.module.customers.title": "Customers & handover",
  "landing.module.customers.desc": "Contract, instalments, payments, key handover and warranty service.",
  "landing.module.documents.title": "Document control",
  "landing.module.documents.desc": "One register of documents, revisions and approval chains.",
  "landing.module.executive.title": "Executive control center",
  "landing.module.executive.desc": "Portfolio health, risks, alerts and analytics for leadership decisions.",
  "landing.apps.title": "An interface for every participant",
  "landing.apps.office.title": "Office",
  "landing.apps.office.desc": "The full working application for managers, accountants and executives.",
  "landing.apps.field.title": "Site",
  "landing.apps.field.desc": "The foreman's mobile app — works even without internet.",
  "landing.apps.customer.title": "Buyer",
  "landing.apps.customer.desc": "A personal portal: contract, payments, construction progress and unit acceptance.",
  "landing.apps.site.title": "Public website",
  "landing.apps.site.desc": "A ready company website with a unit catalog — in your colors, with your logo.",
  "landing.how.title": "How you start",
  "landing.how.step1.title": "Register the company",
  "landing.how.step1.desc": "A few minutes: name, profile and a suitable plan — the trial period is free.",
  "landing.how.step2.title": "Invite the team",
  "landing.how.step2.desc": "Every employee gets a role and sees only what they are allowed to.",
  "landing.how.step3.title": "Get to work",
  "landing.how.step3.desc": "Create a project, load the units — and the whole process lives in one system.",
  "landing.trust.title": "Safe and dependable",
  "landing.trust.isolation": "Each company's data is fully isolated — another company can never see it.",
  "landing.trust.languages": "Three languages — Tajik, Russian, English — across the whole platform.",
  "landing.trust.roles": "Precise roles and permissions: everyone sees only their own work.",
  "landing.trust.offline": "The site app works offline and syncs by itself.",
  "landing.footer.tagline": "The construction company management system",
  "landing.footer.docs": "API documentation",
  "locale.tg": "TJ",
  "locale.ru": "RU",
  "locale.en": "EN",
  // Огоҳии ҳолате, ки забон дар браузер иваз шуд, вале ба профил НАРАСИД:
  // сервер ҳамоно забони кӯҳнаро медонад, яъне мактуб ва огоҳиномаи баъдӣ
  // бо забони кӯҳна меояд. Хомӯш мондан ин фарқро пинҳон мекард.
  "locale.saveFailed":
    "The language changed in this browser but was not saved to your profile.",

  "common.save": "Save",
  "common.cancel": "Cancel",
  "common.create": "Create",
  "common.edit": "Edit",
  "common.delete": "Delete",
  "common.archive": "Archive",
  "common.restore": "Restore",
  "common.confirm": "Confirm",
  "common.back": "Back",
  "common.search": "Search",
  "common.filter": "Filter",
  "common.clear": "Clear",
  "common.loading": "Loading...",
  "common.empty": "No data",
  "common.next": "Next",
  "common.previous": "Previous",
  "common.page": "Page",
  "common.of": "of",
  "common.showing": "Showing",
  "common.yes": "Yes",
  "common.no": "No",
  "common.all": "All",
  "common.none": "None",
  "common.actions": "Actions",
  "common.close": "Close",
  "common.refresh": "Refresh",
  "common.reset": "Reset",
  "common.apply": "Apply",
  "common.download": "Download",
  "common.upload": "Upload",
  "common.select": "Select",
  "common.required": "Required",
  "common.optional": "Optional",
  "common.total": "Total",
  "common.details": "Details",
  "common.add": "Add",
  "common.remove": "Remove",
  "common.view": "View",
  "common.export": "Export",
  "common.preview": "Preview",
  "common.retry": "Retry",
  "common.saving": "Saving...",
  "common.deleting": "Deleting...",
  "common.noResults": "No results found",
  "common.unknownError": "Unknown error",

  "status.draft": "Draft",
  "status.available": "Available",
  "status.reserved": "Reserved",
  "status.booked": "Booked",
  "status.sold": "Sold",
  "status.blocked": "Blocked",
  "status.not_for_sale": "Not for sale",
  "status.cancelled": "Cancelled",
  "status.archived": "Archived",

  "projectStatus.draft": "Draft",
  "projectStatus.planned": "Planned",
  "projectStatus.active": "Active",
  "projectStatus.paused": "Paused",
  "projectStatus.completed": "Completed",
  "projectStatus.archived": "Archived",
  "projectStatus.cancelled": "Cancelled",

  "projectType.residential": "Residential",
  "projectType.commercial": "Commercial",
  "projectType.mixed_use": "Mixed use",
  "projectType.industrial": "Industrial",
  "projectType.renovation": "Renovation",
  "projectType.other": "Other",

  "buildingStatus.draft": "Draft",
  "buildingStatus.planned": "Planned",
  "buildingStatus.under_construction": "Under construction",
  "buildingStatus.completed": "Completed",
  "buildingStatus.commissioned": "Commissioned",
  "buildingStatus.paused": "Paused",
  "buildingStatus.archived": "Archived",
  "buildingStatus.cancelled": "Cancelled",

  "constructionType.monolithic": "Monolithic",
  "constructionType.brick": "Brick",
  "constructionType.panel": "Panel",
  "constructionType.frame": "Frame",
  "constructionType.mixed": "Mixed",
  "constructionType.other": "Other",

  "floorType.basement": "Basement",
  "floorType.parking": "Parking",
  "floorType.technical": "Technical",
  "floorType.ground": "Ground floor",
  "floorType.residential": "Residential",
  "floorType.commercial": "Commercial",
  "floorType.penthouse": "Penthouse",
  "floorType.roof": "Roof",
  "floorType.other": "Other",

  "unitCategory.residential": "Residential",
  "unitCategory.commercial": "Commercial",
  "unitCategory.parking": "Parking",
  "unitCategory.storage": "Storage",
  "unitCategory.technical": "Technical",
  "unitCategory.land": "Land",
  "unitCategory.other": "Other",

  "finishing.none": "No finishing",
  "finishing.rough": "Rough finishing",
  "finishing.pre_finished": "Pre-finished",
  "finishing.finished": "Finished",
  "finishing.turnkey": "Turnkey",
  "finishing.designer": "Designer",

  "condition.under_construction": "Under construction",
  "condition.new": "New",
  "condition.good": "Good",
  "condition.needs_repair": "Needs repair",

  "viewType.street": "Street view",
  "viewType.courtyard": "Courtyard view",
  "viewType.park": "Park view",
  "viewType.mountain": "Mountain view",
  "viewType.river": "River view",
  "viewType.city": "City view",
  "viewType.mixed": "Mixed view",

  "discount.none": "No discount",
  "discount.percent": "Percent",
  "discount.fixed": "Fixed amount",

  "pricingArea.total": "Total area",
  "pricingArea.living": "Living area",
  "pricingArea.weighted": "Weighted area",

  "mediaKind.photo": "Photo",
  "mediaKind.render": "Render",
  "mediaKind.floorplan": "Floor plan",
  "mediaKind.panorama": "Panorama",
  "mediaKind.video": "Video",
  "mediaKind.other": "Other",

  "attachmentKind.cover": "Cover",
  "attachmentKind.gallery": "Gallery",
  "attachmentKind.rendering": "Rendering",
  "attachmentKind.floor_plan": "Floor plan",
  "attachmentKind.master_plan": "Master plan",
  "attachmentKind.construction_photo": "Construction photo",
  "attachmentKind.video": "Video",
  "attachmentKind.panorama": "Panorama",
  "attachmentKind.other": "Other",

  "docType.contract": "Contract",
  "docType.plan": "Plan",
  "docType.passport": "Passport",
  "docType.certificate": "Certificate",
  "docType.legal": "Legal",
  "docType.other": "Other",

  "attachmentDocType.project_plan": "Project plan",
  "attachmentDocType.building_permit": "Building permit",
  "attachmentDocType.cadastral": "Cadastral document",
  "attachmentDocType.technical_passport": "Technical passport",
  "attachmentDocType.floor_plan": "Floor plan",
  "attachmentDocType.contract_template": "Contract template",
  "attachmentDocType.sales_brochure": "Sales brochure",
  "attachmentDocType.certificate": "Certificate",
  "attachmentDocType.legal": "Legal",
  "attachmentDocType.other": "Other",

  "source.manual": "Manual",
  "source.bulk_update": "Bulk update",
  "source.import": "Import",
  "source.campaign": "Campaign",
  "source.market_adjustment": "Market adjustment",
  "source.correction": "Correction",
  "source.system": "System",
  "source.reverse_sale": "Reverse sale",

  "valueType.boolean": "Yes/No",
  "valueType.text": "Text",
  "valueType.integer": "Integer",
  "valueType.decimal": "Decimal",
  "valueType.choice": "Choice",

  "importStatus.pending": "Pending",
  "importStatus.validated": "Validated",
  "importStatus.importing": "Importing",
  "importStatus.completed": "Completed",
  "importStatus.failed": "Failed",
  "importStatus.cancelled": "Cancelled",

  "action.view": "View",
  "action.update": "Edit",
  "action.change_status": "Change status",
  "action.change_price": "Change price",
  "action.archive": "Archive",
  "action.restore": "Restore",
  "action.reverse_sale": "Reverse sale",
  "action.reserve": "Reserve",
  "action.book": "Book",
  "action.block": "Block",

  "field.name": "Name",
  "field.code": "Code",
  "field.number": "Number",
  "field.label": "Label",
  "field.status": "Status",
  "field.project": "Project",
  "field.building": "Building",
  "field.block": "Block",
  "field.entrance": "Entrance",
  "field.floor": "Floor",
  "field.unitType": "Unit type",
  "field.rooms": "Rooms",
  "field.bedrooms": "Bedrooms",
  "field.bathrooms": "Bathrooms",
  "field.balconies": "Balconies",
  "field.floorNumber": "Floor number",
  "field.totalArea": "Total area (m²)",
  "field.livingArea": "Living area (m²)",
  "field.kitchenArea": "Kitchen area (m²)",
  "field.balconyArea": "Balcony area (m²)",
  "field.terraceArea": "Terrace area (m²)",
  "field.commercialArea": "Commercial area (m²)",
  "field.weightedArea": "Weighted area (m²)",
  "field.landArea": "Land area (m²)",
  "field.ceilingHeight": "Ceiling height (m)",
  "field.orientation": "Orientation",
  "field.view": "View",
  "field.currency": "Currency",
  "field.pricePerM2": "Price per m²",
  "field.basePrice": "Base price",
  "field.discountType": "Discount type",
  "field.discountValue": "Discount value",
  "field.discountAmount": "Discount amount",
  "field.finalPrice": "Final price",
  "field.currentPrice": "Current price",
  "field.pricingAreaType": "Pricing area",
  "field.finishingType": "Finishing",
  "field.condition": "Condition",
  "field.viewType": "View type",
  "field.isFurnished": "Furnished",
  "field.isCorner": "Corner",
  "field.isDuplex": "Duplex",
  "field.isAccessible": "Accessible",
  "field.isFeatured": "Featured",
  "field.isPublic": "In public catalog",
  "field.availabilityDate": "Availability date",
  "field.reservationExpiresAt": "Reservation expires",
  "field.salesNote": "Sales note",
  "field.blockedReason": "Blocking reason",
  "field.priceLockedUntil": "Price locked until",
  "field.priceNote": "Price note",
  "field.internalCode": "Internal code",
  "field.cadastralNumber": "Cadastral number",
  "field.externalReference": "External reference",
  "field.city": "City",
  "field.address": "Address",
  "field.description": "Description",
  "field.reason": "Reason",
  "field.createdAt": "Created at",
  "field.updatedAt": "Updated at",
  "field.archivedAt": "Archived at",
  "field.sortOrder": "Sort order",
  "field.position": "Position",
  "field.isActive": "Active",
  "field.type": "Type",
  "field.category": "Category",
  "field.title": "Title",
  "field.file": "File",
  "field.value": "Value",
  "field.feature": "Feature",

  // --- admin pages (audit, branches, members) ---
  "field.occurredAt": "Time",
  "field.action": "Action",
  "field.entity": "Entity",
  "field.severity": "Severity",
  "field.actor": "Actor",
  "field.dateFrom": "From date",
  "field.dateTo": "To date",
  "field.headOffice": "Head office",
  "field.user": "User",
  "field.roles": "Roles",

  // --- branch status (`companies.Branch.Status`) ---
  "branchStatus.active": "Active",
  "branchStatus.inactive": "Inactive",

  // --- membership status (`memberships.Membership.Status`) ---
  "membershipStatus.invited": "Invited",
  "membershipStatus.active": "Active",
  "membershipStatus.suspended": "Suspended",
  "membershipStatus.left": "Left",
  "membershipStatus.revoked": "Revoked",

  // --- audit event severity (`audit.AuditEvent.Severity`) ---
  "auditSeverity.info": "Info",
  "auditSeverity.notice": "Notice",
  "auditSeverity.warning": "Warning",
  "auditSeverity.critical": "Critical",

  "dialog.confirmTitle": "Confirm action",
  "dialog.confirmDelete": "Really delete this?",
  "dialog.confirmArchive": "Really move to archive?",
  "dialog.confirmRestore": "Restore from archive?",
  "dialog.changeStatusTitle": "Change status",
  "dialog.changePriceTitle": "Change price",
  "dialog.reverseSaleTitle": "Reverse sale",
  "dialog.createUnitTitle": "New unit",
  "dialog.editUnitTitle": "Edit unit",
  "dialog.createProjectTitle": "New project",
  "dialog.editProjectTitle": "Edit project",
  "dialog.createBuildingTitle": "New building",
  "dialog.editBuildingTitle": "Edit building",
  "dialog.importTitle": "CSV/Excel import",
  "dialog.bulkCreateTitle": "Bulk create",
  "dialog.bulkUpdateTitle": "Bulk update",
  "dialog.featureTitle": "Unit feature",
  "dialog.uploadMediaTitle": "Upload media",
  "dialog.uploadDocumentTitle": "Upload document",
  "dialog.reasonLabel": "Reason",
  "dialog.reasonRequired": "This action requires a reason.",
  "dialog.newStatusLabel": "New status",
  "dialog.newPriceLabel": "New price",
  "dialog.discountLabel": "Discount",
  "dialog.unsavedChanges": "You have unsaved changes.",

  "success.saved": "Saved.",
  "success.created": "Created.",
  "success.updated": "Updated.",
  "success.deleted": "Deleted.",
  "success.archived": "Moved to archive.",
  "success.restored": "Restored.",
  "success.statusChanged": "Status changed.",
  "success.priceChanged": "Price changed.",
  "success.saleReversed": "Sale reversed.",
  "success.imported": "Import completed.",
  "success.uploaded": "File uploaded.",
  "success.bulkCreated": "Units created.",
  "success.bulkUpdated": "Units updated.",
  "success.featureSaved": "Feature saved.",

  "inventory.units": "Units",
  "inventory.available": "Available",
  "inventory.reserved": "Reserved",
  "inventory.sold": "Sold",
  "inventory.totalValue": "Total value",
  "inventory.totalArea": "Total area (m²)",
  "inventory.sellThrough": "Sell-through (%)",
  "inventory.avgPricePerM2": "Average price per m²",

  "import.upload": "Upload a file",
  "import.confirm": "Confirm import",
  "import.cancel": "Cancel import",
  "import.file": "File (CSV/XLSX)",
  "import.status": "Import status",
  "import.totalRows": "Total rows",
  "import.validRows": "Valid rows",
  "import.errorRows": "Rows with errors",
  "import.createdRows": "Created",
  "import.headerErrors": "Header errors",

  "error.validation_error": "Invalid data.",
  "error.parse_error": "The request could not be read.",
  "error.authentication_required": "Authentication required.",
  "error.invalid_credentials": "Invalid email or password.",
  "error.account_inactive": "The account is inactive.",
  "error.permission_denied": "Permission denied.",
  "error.scope_denied": "Your access scope does not allow this.",
  "error.company_required": "Select a company.",
  "error.company_inactive": "The company is inactive.",
  "error.plan_limit_reached": "The current plan limit is reached. Upgrade the plan to continue.",
  "error.feature_not_available": "This feature is not enabled on the company plan.",
  "error.membership_required": "Membership in this company is required.",
  "error.membership_inactive": "The membership is inactive.",
  "error.tenant_mismatch": "The resource belongs to another company.",
  "error.not_found": "Not found.",
  "error.method_not_allowed": "This action is not supported.",
  "error.not_acceptable": "The requested response format is not supported.",
  "error.conflict": "The record was changed by another user. Refresh the page.",
  "error.stale_version": "The record was changed by another user. Refresh the page.",
  "error.expected_version_required": "The expected version was not sent. Refresh the page.",
  "error.invalid_expected_version": "The expected version is invalid.",
  "error.immutable_record": "The record is immutable.",
  "error.business_rule_violation": "A business rule was violated.",
  "error.invalid_state_transition": "This status transition is not allowed.",
  "error.invalid_status_transition": "This status transition is not allowed.",
  "error.duplicate_unit": "A unit with this number already exists.",
  "error.hierarchy_mismatch": "The hierarchy does not match.",
  "error.cross_tenant_reference": "References to another company are not allowed.",
  "error.project_not_found": "Project not found.",
  "error.building_not_found": "Building not found.",
  "error.invalid_price": "Invalid price.",
  "error.discount_out_of_range": "The discount is out of the allowed range.",
  "error.bulk_limit_exceeded": "The bulk operation limit was exceeded.",
  "error.import_invalid_file": "Invalid import file.",
  "error.import_invalid_headers": "Invalid file headers.",
  "error.import_not_ready": "The import is not ready to be confirmed.",
  "error.import_already_confirmed": "The import was already confirmed.",
  "error.media_upload_invalid": "Invalid file upload.",
  "error.file_not_found": "File not found.",
  "error.file_access_denied": "Access to the file is denied.",
  "error.file_too_large": "The file is too large.",
  "error.file_type_not_allowed": "This file type is not allowed.",
  "error.file_in_use":
    "The file is still in use. Remove the references to it first (cover image, attachment), then delete it.",
  "error.unsupported_media_type": "The request format is not supported.",
  "error.rate_limited": "Too many requests; please wait.",
  "error.mfa_required": "Two-factor confirmation is required.",
  "error.otp_invalid": "Invalid one-time code.",
  "error.otp_expired": "The code has expired.",
  "error.otp_blocked": "The code is blocked; try again later.",
  "error.otp_rate_limited": "Too many attempts; try again later.",
  "error.token_refresh_reuse": "The session was revoked. Sign in again.",
  "error.invitation_invalid": "The invitation is invalid.",
  "error.invitation_expired": "The invitation has expired.",
  "error.service_unavailable": "The service is unavailable.",
  "error.network_error": "No network connection.",
  "error.internal_error": "Internal error.",
};

// Калидҳои домен ба луғатҳои асосӣ ҳамроҳ карда мешаванд. Ҳар домен префикси
// худро дорад (`crm.`, `public.`, `publicContent.`, `officeSettings.` ва
// ғайра), бинобар ин ҳеҷ калиди Phase 1-2 пӯшонида намешавад; parity-и ҳар
// домен тести худро дорад.
//
// *** ЧАРО РӮЙХАТИ НОМДОР, НА СЕ САТРИ SPREAD ***
//
// Пештар ин ҷо се сатри дастии `{ ...tg, ...crmMessages.tg, ... }` меистод.
// Файли нави луғат сохта мешуд, ба ҳар се сатр илова НАМЕШУД ва ҳеҷ гейт
// инро намедид — модул дар диск буд, вале ҳеҷ калидаш ба `translate()`
// намерасид. Маҳз ҳамин рӯй дод: `publicContent` (Phase 4.12) ва
// `officeSettings` (Phase 4.13) пурра навишта шуда буданд, вале саҳифаи
// `/content`-и dashboard ба ҷои матн `publicContent.title`-ро чоп мекард.
//
// Акнун реестр ЯГОНА аст ва тести `i18n.test.ts` онро бо файлҳои диск
// муқоиса мекунад — фаромӯш кардани домен дигар хомӯшона намегузарад.
export const DOMAIN_DICTIONARIES: readonly (readonly [string, Record<Locale, Dict>])[] = [
  ["crm", crmMessages],
  ["websiteSettings", websiteSettingsMessages],
  ["landingPage", landingPageMessages],
  ["public", publicMessages],
  ["unitPublic", unitPublicMessages],
  ["publicContent", publicContentMessages],
  ["officeSettings", officeSettingsMessages],
  ["construction", constructionMessages],
  ["procurement", procurementMessages],
  ["warehouse", warehouseMessages],
  ["equipment", equipmentMessages],
  ["finance", financeMessages],
  ["workforce", workforceMessages],
  ["customerPortal", customerPortalMessages],
  ["executive", executiveMessages],
  ["saas", saasMessages],
  ["platform", platformMessages],
  ["integrations", integrationsMessages],
  // Phase 13 — ОХИРИН: маркази ҳуҷҷат сояи ҳамаи доменҳои болост ва
  // калидҳои он ҳеҷ гоҳ калиди домени мавҷударо намепӯшонанд.
  ["documents", documentsMessages],
  // Phase 14 — ОХИРИН: маркази огоҳинома префикси `notifications.`-и худро
  // дорад ва бо ҳеҷ домени боло бархӯрд намекунад (портал `customerPortal.`
  // дорад). Тартиб ҳамоно муҳим аст: `mergeDomains` луғати охиринро болои
  // қаблӣ мегузорад ва домени нав ҳеҷ гоҳ калиди домени кӯҳнаро напӯшонад.
  ["notifications", notificationsMessages],
  // Phase 15 — ОХИРИН: BuildHub Field префикси `field.`-и худро дорад ва бо
  // ҳеҷ домени боло бархӯрд намекунад. Тартиб ҳамоно муҳим аст: `mergeDomains`
  // луғати охиринро болои қаблӣ мегузорад ва домени нав ҳеҷ гоҳ калиди домени
  // кӯҳнаро напӯшонад.
  ["field", fieldMessages],
  // Phase 17 — ОХИРИН: маркази риояи қонун префикси `compliance.`-и худро
  // дорад ва бо ҳеҷ домени боло бархӯрд намекунад. Тартиб ҳамоно муҳим аст:
  // `mergeDomains` луғати охиринро болои қаблӣ мегузорад ва домени нав ҳеҷ
  // гоҳ калиди домени кӯҳнаро напӯшонад.
  ["compliance", complianceMessages],
  // Phase 19 — ОХИРИН: домени аудит префикси `audit.`-и худро дорад
  // (`audit.action.`, `audit.object.`, `audit.verb.`, `audit.module.`) ва бо
  // ҳеҷ домени боло бархӯрд намекунад. Он ба `DICTS` дохил мешавад, то
  // `hasTranslation`/`localeKeys` ва тестҳои умумии parity онро БИБИНАНД —
  // вале худи UI тамғаро аз `auditActionLabel` мегирад, на аз `translate()`:
  // танҳо ёвар fallback дорад.
  ["audit", auditMessages],
];

const mergeDomains = (locale: Locale, base: Dict): Dict => {
  const merged: Dict = { ...base };
  for (const [, dictionary] of DOMAIN_DICTIONARIES) {
    Object.assign(merged, dictionary[locale]);
  }
  return merged;
};

const DICTS: Record<Locale, Dict> = {
  tg: mergeDomains("tg", tg),
  ru: mergeDomains("ru", ru),
  en: mergeDomains("en", en),
};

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

/** Ҳамаи калидҳои як забон (барои тест ва абзорҳо). */
export function localeKeys(locale: Locale): string[] {
  return Object.keys(DICTS[locale]);
}

/** Оё калид дар ин забон тарҷума дорад? */
export function hasTranslation(locale: Locale, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(DICTS[locale], key);
}

/**
 * Номи ҳолати объект. Ҳолати кӯҳнаи `unavailable` ба `not_for_sale` мутобиқ
 * карда мешавад. Агар ҳолат номаълум бошад, худи рамз бармегардад.
 */
export function statusLabel(locale: Locale, status: string): string {
  const normalized = LEGACY_STATUS_ALIASES[status] ?? status;
  const key = `status.${normalized}`;
  const label = translate(locale, key);
  return label === key ? normalized : label;
}

/**
 * Матни коди enum аз рӯи namespace-и i18n.
 *
 * ЧАРО БА ХУДИ КОД БАРМЕГАРДАД: рӯйхати ҳолатҳо дар backend аст ва метавонад
 * қимати НАВ гирад. Агар ин ҷо сатри холӣ ё калиди хом (`branchStatus.foo`)
 * бармегашт, корбар ҷадвали бемаъно медид. Худи код камаш ҳақиқат аст —
 * ҳамон қоидаи `statusLabel`.
 */
export function enumLabel(locale: Locale, namespace: string, code: string): string {
  if (code === "") return "";
  const key = `${namespace}.${code}`;
  const label = translate(locale, key);
  return label === key ? code : label;
}

interface ParsedDecimal {
  negative: boolean;
  int: bigint;
  frac: string;
}

/**
 * Сатри Decimal-ро бе `parseFloat` таҳлил мекунад ва то `digits` рақами касрӣ
 * (нимҳо ба боло) мудаввар мекунад. `null` = сатр рақам нест.
 *
 * BigInt истифода мешавад, то дақиқии маблағҳои калон гум нашавад.
 */
const DECIMAL_PATTERN = /^\s*([+-])?(\d+)(?:[.,](\d+))?\s*$/;

/** Оё сатр умуман рақами Decimal аст? (бе табдил ба `number`). */
export function isDecimalString(value: string | null | undefined): boolean {
  return typeof value === "string" && DECIMAL_PATTERN.test(value);
}

function parseDecimalString(raw: string, digits: number): ParsedDecimal | null {
  const match = DECIMAL_PATTERN.exec(raw);
  if (!match) return null;

  const negative = match[1] === "-";
  const intPart = match[2] ?? "0";
  const fracPart = match[3] ?? "";

  let int = BigInt(intPart);
  let frac: string;

  if (fracPart.length <= digits) {
    frac = fracPart.padEnd(digits, "0");
  } else {
    const kept = fracPart.slice(0, digits);
    const nextDigit = Number(fracPart.charAt(digits));
    let value = kept === "" ? 0n : BigInt(kept);
    if (nextDigit >= 5) value += 1n;
    const limit = 10n ** BigInt(digits);
    if (value >= limit) {
      value -= limit;
      int += 1n;
    }
    frac = digits === 0 ? "" : value.toString().padStart(digits, "0");
  }
  return { negative, int, frac };
}

/** Ҷудокунандаи касрии забон (аз ICU, на сахткодшуда). */
function decimalSeparator(locale: Locale): string {
  const parts = new Intl.NumberFormat(INTL_LOCALE[locale]).formatToParts(1.1);
  return parts.find((part) => part.type === "decimal")?.value ?? ".";
}

/**
 * Формати рақами Decimal-и сатрӣ БАРОИ НАМОИШ.
 *
 * Қимат ҳеҷ гоҳ ба `number` табдил намеёбад — гурӯҳбандии ҳазорҳо тавассути
 * `Intl` танҳо ба қисми бутун (BigInt) татбиқ мешавад, қисми касрӣ ҳамчун сатр
 * мемонад. Ҳамин тавр дақиқӣ гум намешавад.
 */
export function formatDecimal(
  locale: Locale,
  value: string | null | undefined,
  digits = 2
): string {
  if (value === null || value === undefined || value === "") return "";
  const parsed = parseDecimalString(value, digits);
  if (parsed === null) return value;

  const grouped = new Intl.NumberFormat(INTL_LOCALE[locale], {
    useGrouping: true,
    maximumFractionDigits: 0,
  }).format(parsed.int);

  const zero = parsed.int === 0n && !/[1-9]/.test(parsed.frac);
  const sign = parsed.negative && !zero ? "-" : "";
  const fraction = digits > 0 ? `${decimalSeparator(locale)}${parsed.frac}` : "";
  return `${sign}${grouped}${fraction}`;
}

/**
 * Формати пул: қимат ҳамеша Decimal-и СТРИНГ аст ва ҳамеша бо 2 рақами касрӣ
 * нишон дода мешавад. Асъор ҳамчун рамз баъди рақам меояд (TJS/USD/EUR ...).
 *
 * Агар қимат рақам набошад, худи сатр бе асъор бармегардад — то маълумоти
 * вайрон ҳамчун маблағи қонунӣ нишон дода нашавад.
 */
export function formatMoney(
  locale: Locale,
  value: string | null | undefined,
  currency: string
): string {
  if (value === null || value === undefined || value === "") return "";
  if (!isDecimalString(value)) return value;
  const amount = formatDecimal(locale, value, 2);
  return currency ? `${amount} ${currency}` : amount;
}

/** Сана барои намоиш (бе вақт). Қимати нодуруст ҳамон тавр бармегардад. */
export function formatDate(locale: Locale, iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Сана ва вақт барои намоиш (масалан дар ҷадвали таърих). */
export function formatDateTime(locale: Locale, iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
