"use client";

// Қабати муштараки ҳамаи саҳифаҳои ЯК контакт.
//
// ЧАРО ЛОЗИМ АСТ. Ҳамаи саҳифаҳои контакт (умумӣ, таҳрир, хронология, файлҳо)
// ҳамон сарлавҳа, ҳамон роҳи ноншикаста, ҳамон tab-ҳо ва ҳамон ҳолатҳои
// «боркунӣ / ёфт нашуд / дастрасӣ нест»-ро мехоҳанд. Такрори онҳо дар чор ҷо
// маънои чор нусхаи ҷудошаванда мебуд.
//
// Ҳолати «ёфт нашуд» (404) ҶУДО коркард мешавад: он хатои системавӣ нест,
// балки ҷавоби муқаррарии сервер аст, ва корбар бояд роҳи бозгаштро бубинад.
//
// *** ҲАФТ TAB ВА ДУ НАВЪИ ОНҲО ***
// Панҷ tab дар ҲАМИН саҳифа зиндагӣ мекунанд ва ҳолати худро дар URL
// (`?tab=...`) нигоҳ медоранд: гузариши байни онҳо саҳифаро аз нав бор
// намекунад, пайванд фиристодашаванда мемонад ва тугмаи «бозгашт» кор мекунад.
// «Файлҳо» ва «Хронология» маршрути ҶУДОГОНА доранд, зеро онҳо маълумоти зиёд
// мекашанд ва набояд ҳамроҳи саҳифаи асосӣ бор шаванд.
//
// *** ЧАРО TAB-и БЕ ИҶОЗАТ УМУМАН НИШОН ДОДА НАМЕШАВАД ***
// Ҳар tab маълумоти домени ДИГАРро мехонад ва ҳар домен иҷозати худро дорад.
// Агар корбар онро надошта бошад, tab пахш кардан ҳамеша 403 медод — яъне
// тугмаи «ҳатман шикаста». Бинобар ин пайванди он аз навигатсия бардошта
// мешавад. Ин ҲИМОЯ НЕСТ (ҳимоя дар сервер аст): агар корбар суроғаи
// `?tab=opportunities`-ро аз ҷои дигар кушояд, худи саҳифа ҳолати возеҳи
// «дастрасӣ нест»-ро нишон медиҳад ва ягон дархост намефиристад.

import type { ReactNode } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { ContactDetail } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  CrmErrorState,
  CrmLoadingState,
  CrmPageHeader,
  CrmPermissionGuard,
  CrmStatusBadge,
  crmColors,
  isNotFoundError,
  useCrmError,
} from "../../../../features/crm/shared";
import { CONTACT_PERMISSIONS, contactRoutes } from "../../../../features/crm/contacts/constants";
import { LEAD_PERMISSIONS } from "../../../../features/crm/leads/constants";
import { OPPORTUNITY_PERMISSIONS } from "../../../../features/crm/opportunities/constants";
import { RESERVATION_VIEW } from "../../../../features/crm/reservations/constants";

/** Кадом tab фаъол аст — маршрут ё зербахши дохилӣ. */
export type ContactTabKey =
  | "overview"
  | "leads"
  | "opportunities"
  | "activities"
  | "reservations"
  | "files"
  | "timeline"
  | "edit";

/**
 * Tab-ҳое, ки дар ҳамон саҳифа бо `?tab=` зиндагӣ мекунанд.
 *
 * Тартиб маънои корӣ дорад ва ҳамон тартиби намоиш аст: аввал маълумоти худи
 * контакт, баъд қубури фурӯш (lead -> deal), баъд коре, ки бо ӯ иҷро шуд.
 */
export const CONTACT_INLINE_TABS = [
  "overview",
  "leads",
  "opportunities",
  "activities",
  "reservations",
] as const;

export type ContactInlineTab = (typeof CONTACT_INLINE_TABS)[number];

export function isContactInlineTab(value: string): value is ContactInlineTab {
  return (CONTACT_INLINE_TABS as readonly string[]).includes(value);
}

/** Қимати `?tab=` -> tab-и воқеӣ; ҳар чизи ношинос ба «Умумӣ» меафтад. */
export function contactInlineTab(raw: string): ContactInlineTab {
  return isContactInlineTab(raw) ? raw : "overview";
}

/**
 * Ду коде, ки домени онҳо дар frontend ҳанӯз константаи худро надорад.
 *
 * Онҳо мисли `features/crm/navigation.ts` ошкоро навишта шудаанд ва аз backend
 * гирифта шудаанд, на ин ҷо ихтироъ:
 *   * `crm_activity.view` -> `CRMActivityViewSet.required_permissions`;
 *   * `crm_attachment.view` -> `services_attachments`-и домени замимаҳо (ҳамон
 *     коде, ки `CRM_ATTACHMENT_PERMISSIONS.view` низ дорад).
 *
 * Онҳо СОДИР мешаванд, то саҳифаҳо ҳамон сатрро аз даст нанависанд.
 */
export const CONTACT_ACTIVITY_VIEW = "crm_activity.view";
export const CONTACT_ATTACHMENT_VIEW = "crm_attachment.view";

/**
 * Иҷозати доменӣ, ки tab талаб мекунад; `null` = ба ғайр аз `crm_contact.view`
 * чизи дигар лозим нест.
 */
export const CONTACT_TAB_PERMISSION: Readonly<Record<ContactTabKey, string | null>> = {
  overview: null,
  leads: LEAD_PERMISSIONS.view,
  opportunities: OPPORTUNITY_PERMISSIONS.view,
  activities: CONTACT_ACTIVITY_VIEW,
  reservations: RESERVATION_VIEW,
  files: CONTACT_ATTACHMENT_VIEW,
  // Лента ҳамон маълумоти контактро ҷамъбаст мекунад ва сервер онро бо ҳамон
  // `crm_contact.view` мекушояд — коди алоҳида надорад.
  timeline: null,
  edit: null,
};

/** Оё корбар ин tab-ро дида метавонад? */
export function canSeeContactTab(
  key: ContactTabKey,
  hasPermission: (code: string) => boolean
): boolean {
  const code = CONTACT_TAB_PERMISSION[key];
  return code === null || hasPermission(code);
}

export interface ContactShellProps {
  contactId: string;
  contact: ContactDetail | null;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  active: ContactTabKey;
  /** Тугмаҳои амал дар сарлавҳа. */
  actions?: ReactNode;
  /** Сарлавҳаи дигар (масалан «Таҳрири контакт»). */
  title?: string;
  children: ReactNode;
}

export function ContactShell({
  contactId,
  contact,
  loading,
  error,
  onRetry,
  active,
  actions,
  title,
  children,
}: ContactShellProps) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const errors = useCrmError();

  const displayName = contact === null ? "" : contact.display_name;
  const heading = title ?? (displayName === "" ? t("crm.contacts.title") : displayName);

  const inlineHref = (tab: ContactInlineTab): string =>
    tab === "overview"
      ? contactRoutes.detail(contactId)
      : `${contactRoutes.detail(contactId)}?tab=${tab}`;

  const allTabs: ReadonlyArray<{ key: ContactTabKey; label: string; href: string }> = [
    { key: "overview", label: t("crm.contacts.tab.overview"), href: inlineHref("overview") },
    { key: "leads", label: t("crm.contacts.tab.leads"), href: inlineHref("leads") },
    {
      key: "opportunities",
      label: t("crm.contacts.tab.opportunities"),
      href: inlineHref("opportunities"),
    },
    { key: "activities", label: t("crm.contacts.tab.activities"), href: inlineHref("activities") },
    {
      key: "reservations",
      label: t("crm.contacts.tab.reservations"),
      href: inlineHref("reservations"),
    },
    { key: "files", label: t("crm.contacts.tab.files"), href: contactRoutes.files(contactId) },
    {
      key: "timeline",
      label: t("crm.contacts.tab.timeline"),
      href: contactRoutes.timeline(contactId),
    },
  ];

  // Tab-и ФАЪОЛ ҳамеша намоён мемонад, ҳатто агар иҷозат набошад: вагарна
  // корбар дар саҳифае меистод, ки навигатсияи он ҳеҷ ҷои ҷориро нишон
  // намедиҳад ва ҳолати «дастрасӣ нест» бе контекст мемонад.
  const tabs = allTabs.filter(
    (tab) => tab.key === active || canSeeContactTab(tab.key, hasPermission)
  );

  return (
    <CrmPermissionGuard permission={CONTACT_PERMISSIONS.view}>
      <div className="stack" style={{ gap: 16 }}>
        <CrmPageHeader
          title={heading}
          backHref={contactRoutes.list}
          backLabel={t("crm.contacts.backToList")}
          breadcrumbs={[
            { key: "list", label: t("crm.contacts.title"), href: contactRoutes.list },
            { key: "detail", label: heading },
          ]}
          badges={
            contact === null ? null : (
              <span className="row" style={{ gap: 4, flexWrap: "wrap" }}>
                {contact.is_vip ? (
                  <CrmStatusBadge tone="accent" label={t("crm.contacts.flag.vip")} />
                ) : null}
                {contact.is_blacklisted ? (
                  <CrmStatusBadge
                    tone="danger"
                    label={t("crm.contacts.flag.blacklisted")}
                    title={contact.blacklist_reason}
                  />
                ) : null}
                {contact.archived_at !== null ? (
                  <CrmStatusBadge tone="muted" label={t("crm.contacts.state.archived")} />
                ) : null}
                {contact.sensitive_masked ? (
                  <CrmStatusBadge tone="warning" label={t("crm.contacts.sensitive.hidden")} />
                ) : null}
              </span>
            )
          }
          actions={actions}
        />

        <nav aria-label={t("crm.contacts.tabsLabel")}>
          <ul style={{ display: "flex", gap: 8, listStyle: "none", margin: 0, padding: 0, flexWrap: "wrap" }}>
            {tabs.map((tab) => (
              <li key={tab.key}>
                <Link
                  href={tab.href}
                  className="crm-focusable"
                  aria-current={tab.key === active ? "page" : undefined}
                  style={{
                    display: "inline-block",
                    padding: "4px 10px",
                    borderRadius: 999,
                    border: `1px solid ${tab.key === active ? crmColors.accent : crmColors.border}`,
                    color: tab.key === active ? crmColors.accent : crmColors.text,
                    fontWeight: tab.key === active ? 600 : 400,
                  }}
                >
                  {tab.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        {loading && contact === null ? <CrmLoadingState variant="panel" /> : null}

        {error !== null && isNotFoundError(error) ? (
          <CrmErrorState
            variant="notFound"
            title={t("crm.contacts.notFound")}
            action={
              <Link href={contactRoutes.list} className="crm-focusable">
                {t("crm.contacts.backToList")}
              </Link>
            }
          />
        ) : error !== null ? (
          <CrmErrorState
            message={errors.message(error)}
            requestId={errors.requestId(error)}
            onRetry={onRetry}
          />
        ) : null}

        {contact !== null ? children : null}
      </div>
    </CrmPermissionGuard>
  );
}

export default ContactShell;
