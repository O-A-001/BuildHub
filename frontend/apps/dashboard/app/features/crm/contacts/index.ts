// Barrel-и домени contacts.
//
// Танҳо содирот — ҳеҷ мантиқ ва ТАНҲО чизи худи домен. Кирпичҳои умумии форма
// (`CrmField`, `CrmSelect`, `CrmReferencePicker` ва ғ.) ин ҷо НЕСТанд: онҳо дар
// `../shared` зиндагӣ мекунанд, зеро ба ҳамаи домен-ҳо тааллуқ доранд. Такрори
// онҳо дар ин ҷо ду роҳи воридот месохт ва домени бегонаро ба `contacts`
// вобаста мекард.

export {
  CONTACT_FILTER_DEFAULTS,
  CONTACT_PERMISSIONS,
  contactRoutes,
  isoDayEnd,
  isoDayStart,
  textParam,
  toContactFilters,
  triState,
  type ContactFilterValue,
  type ContactFilterValues,
} from "./constants";

export {
  useContact,
  useContactDuplicates,
  useContactList,
  useContactTimeline,
} from "./hooks";

export {
  DUPLICATE_CONTACT_CODE,
  duplicateCandidates,
  duplicateForcePermission,
  isDuplicateContactError,
} from "./duplicates";

export { ContactForm, type ContactFormProps } from "./ContactForm";
export { ContactMergeDialog, type ContactMergeDialogProps } from "./ContactMergeDialog";
