// Barrel-и УМУМИИ қабати муштараки CRM.
//
// Саҳифаҳои домен як роҳи ворид доранд:
//
//   import { CrmDataTable, useCrmList, CrmPermissionGuard } from "@/app/features/crm/shared";
//
// Дарун чор модул ҷамъ мешаванд:
//   * `./components` — компонентҳои ПРЕЗЕНТАТСИОНӢ (маълумот аз prop);
//   * `./stateful`   — компонентҳои ҲОЛАТДОР (иҷозат, allowed-actions, боркунӣ);
//   * `./hooks`      — хониш, навиштан, рӯйхат, луғатҳо, realtime;
//   * `./errors` ва `./format` — ёрдамчиёни соф.
//
// *** ЧАРО `intlLocale` ҶУДО СОДИР МЕШАВАД ***
// Ҳамин ном ҳам дар `./format` ва ҳам дар `./components/CrmDateTime` вуҷуд
// дорад. Бо ду `export *` он ном МУБҲАМ мешавад ва TypeScript хатои TS2308
// медиҳад. Роҳи расмии ҳалли ин — содироти ОШКОРО, ки авлавиятро муайян
// мекунад. Сарчашмаи асосӣ `./format` интихоб шудааст: он модули форматкунӣ
// аст ва `CrmDateTime` онро танҳо барои эҳтиёҷи худ такрор мекунад.

export * from "./components";
export * from "./stateful";
export * from "./hooks";
export * from "./errors";
export * from "./format";

export { intlLocale } from "./format";
