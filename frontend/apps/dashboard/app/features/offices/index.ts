// Сарҳади бахши «Офисҳо»-и dashboard (Phase 4.13).
//
// Роҳ ТАНҲО аз ҳамин файл ворид мекунад — ҳамон намунаи
// `../website-settings/index.ts` ва `../unit-public/index.ts`.

export { OfficeSettingsPage } from "./OfficeSettingsPage";
export {
  OFFICE_LOCALES,
  WEEKDAYS,
  coordinateValue,
  emptyForm,
  fullWeek,
  hoursToPayload,
  isStaleError,
  linesToList,
  listToLines,
  movedOrder,
  officeErrorText,
  toForm,
  toWriteBody,
  type OfficeFormState,
} from "./helpers";
export { blockerKey, officeTypeKey, resolveT, statusKey, weekdayKey, type Translate } from "./messages";
