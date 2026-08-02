// Харитаи калидҳои i18n-и саҳифаҳои тамос/офисҳо/дар бораи мо (Phase 4.13).
//
// ЧАРО ХАРИТА, НА КАЛИДИ МУСТАҚИМ ДАР КОМПОНЕНТ: ҳамон сабаби `../map/messages.ts`
// — номи калиди луғат бо тахмини компонент мувофиқ намеояд ва ин ҷо ЯГОНА
// ҷои мутобиқат аст.
//
// ЧАРО `resolveTranslate` вуҷуд дорад. Namespace-ҳои `public.contact.*` ва
// `public.about.*` дар `packages/i18n/src/public/index.ts` ҳанӯз БАҚАЙД
// ГИРИФТА НАШУДААНД: он файли МУШТАРАКИ чанд агент аст ва сатри бақайдгирӣ
// дар `needs_from_orchestrator` дархост шудааст. То он вақт `translate()`
// худи калидро бармегардонад ва корбар токени техникиро медид. `resolveTranslate`
// аввал `translate()`-ро месанҷад ва танҳо ҳангоми набудани калид ба луғати
// МУСТАҚИМАН воридшуда мефарояд. Пас аз бақайдгирӣ ҳеҷ чиз тағйир намеёбад —
// `hasTranslation` рост мешавад ва роҳи асосӣ кор мекунад.

import { hasTranslation, translate, type Locale } from "@buildhub/i18n";
import { about, contact } from "@buildhub/i18n/src/public/contact";

export const CONTACT = {
  // --- саҳифаи тамос ---
  pageTitle: "public.contact.page.title",
  pageSubtitle: "public.contact.page.subtitle",
  pageMetaDescription: "public.contact.page.metaDescription",
  channelsTitle: "public.contact.page.channelsTitle",
  socialTitle: "public.contact.page.socialTitle",
  officesTitle: "public.contact.page.officesTitle",
  officesLink: "public.contact.page.officesLink",
  formTitle: "public.contact.page.formTitle",
  formSubtitle: "public.contact.page.formSubtitle",
  pageEmpty: "public.contact.page.empty",

  // --- рӯйхати офисҳо ---
  officesPageTitle: "public.contact.offices.title",
  officesSubtitle: "public.contact.offices.subtitle",
  officesMetaDescription: "public.contact.offices.metaDescription",
  officesBreadcrumb: "public.contact.offices.breadcrumb",
  officesLoading: "public.contact.offices.loading",
  officesCount: "public.contact.offices.count",
  primaryBadge: "public.contact.offices.primaryBadge",
  emptyTitle: "public.contact.offices.empty.title",
  emptyText: "public.contact.offices.empty.text",
  errorTitle: "public.contact.offices.error.title",
  errorText: "public.contact.offices.error.text",
  errorRetry: "public.contact.offices.error.retry",

  // --- корти офис ---
  officeAddress: "public.contact.office.address",
  officePhones: "public.contact.office.phones",
  officeEmails: "public.contact.office.emails",
  officeHours: "public.contact.office.hours",
  officeDirections: "public.contact.office.directions",
  officeShowOnMap: "public.contact.office.showOnMap",
  officeNavigate: "public.contact.office.navigate",
  officeExternalHint: "public.contact.office.externalHint",
  officeA11yCard: "public.contact.office.a11yCard",

  hoursClosed: "public.contact.hours.closed",
  hoursUnknown: "public.contact.hours.unknown",

  // --- форма ---
  fieldName: "public.contact.field.name",
  fieldNamePlaceholder: "public.contact.field.namePlaceholder",
  fieldPhone: "public.contact.field.phone",
  fieldPhonePlaceholder: "public.contact.field.phonePlaceholder",
  fieldEmail: "public.contact.field.email",
  fieldEmailPlaceholder: "public.contact.field.emailPlaceholder",
  fieldEmailHint: "public.contact.field.emailHint",
  fieldTopic: "public.contact.field.topic",
  fieldMessage: "public.contact.field.message",
  fieldMessagePlaceholder: "public.contact.field.messagePlaceholder",
  fieldRequired: "public.contact.field.required",
  fieldOptional: "public.contact.field.optional",

  consentLabel: "public.contact.consent.label",
  consentMarketing: "public.contact.consent.marketing",
  consentRequired: "public.contact.consent.required",

  submit: "public.contact.form.submit",
  submitting: "public.contact.form.submitting",
  a11yForm: "public.contact.form.a11yForm",
  honeypotLabel: "public.contact.form.honeypotLabel",

  successTitle: "public.contact.success.title",
  successText: "public.contact.success.text",
  successReference: "public.contact.success.reference",
  successAgain: "public.contact.success.again",

  formErrorTitle: "public.contact.error.title",
  formErrorValidation: "public.contact.error.validation",
  formErrorRateLimited: "public.contact.error.rateLimited",
  formErrorUnavailable: "public.contact.error.unavailable",
  formErrorNetwork: "public.contact.error.network",
  formErrorRetry: "public.contact.error.retry",
} as const;

export const ABOUT = {
  title: "public.about.title",
  subtitle: "public.about.subtitle",
  metaDescription: "public.about.metaDescription",
  storyTitle: "public.about.storyTitle",
  statsTitle: "public.about.statsTitle",
  valuesTitle: "public.about.valuesTitle",
  licensesTitle: "public.about.licensesTitle",
  licensesEmpty: "public.about.licensesEmpty",
  licenseOpen: "public.about.licenseOpen",
  officesTitle: "public.about.officesTitle",
  contactTitle: "public.about.contactTitle",
  contactCta: "public.about.contactCta",
  empty: "public.about.empty",
} as const;

/** Арзишҳои саҳифаи «Дар бораи мо» — калидҳо, на матн. */
export const ABOUT_VALUES = ["quality", "transparency", "deadline"] as const;

/** Тарҷумони калид — ҳамон имзои `translate(locale, key)`-и баста. */
export type Translate = (key: string) => string;

/** Калиди навъи офис → калиди i18n. */
export function officeTypeKey(officeType: string): string {
  return `public.contact.officeType.${officeType}`;
}

/** Калиди мавзӯи муроҷиат → калиди i18n. */
export function topicKey(topic: string): string {
  return `public.contact.topic.${topic}`;
}

/** Калиди рӯзи ҳафта (0..6) → калиди i18n. */
export function weekdayKey(day: number): string {
  return `public.contact.weekday.${day}`;
}

/** Луғати мустақим — фолбэк то бақайдгирии namespace (ниг. эзоҳи боло). */
const LOCAL_DICTS = [contact, about] as const;

export function resolveTranslate(locale: Locale): Translate {
  return (key: string) => {
    if (hasTranslation(locale, key)) return translate(locale, key);
    for (const dict of LOCAL_DICTS) {
      const value = dict[locale]?.[key];
      if (value) return value;
    }
    return key;
  };
}
