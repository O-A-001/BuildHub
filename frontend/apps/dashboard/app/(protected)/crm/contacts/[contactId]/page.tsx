"use client";

// Саҳифаи тафсилоти контакт: маълумоти умумӣ + чор рӯйхати марбут + амалҳо.
//
// *** ЧАРО ПАНҶ TAB ДАР ҲАМИН САҲИФА ***
// «Умумӣ», «Lead-ҳо», «Deal-ҳо», «Фаъолиятҳо» ва «Бандҳо» ҳама ба ҳамон як
// контакт тааллуқ доранд ва гузариши байни онҳо набояд саҳифаро аз нав бор
// кунад. Ҳолати tab дар URL мемонад (`?tab=leads`), бинобар ин пайванд
// фиристодашаванда аст ва тугмаи «бозгашт» кор мекунад. «Файлҳо» ва
// «Хронология» маршрути ҶУДОГОНА доранд, зеро онҳо маълумоти зиёд бор мекунанд
// ва набояд ҳамроҳи саҳифаи асосӣ кашида шаванд.
//
// *** ДАРХОСТ ТАНҲО БАРОИ TAB-и ФАЪОЛ ***
// Ҳар чор hook дар ҳар render даъват мешаванд (қоидаи React), вале ба ҳар яке
// `contactId` танҳо он гоҳ дода мешавад, ки tab-и он ФАЪОЛ бошад ВА корбар
// иҷозати доменро дошта бошад. Дар ҳолати дигар `null` меравад ва `useCrmQuery`
// умуман ба шабака намебарояд. Ҳамин тартиб кушодани як контактро аз чор
// дархости бефоида нигоҳ медорад ва tab-и бе иҷозат 403-и кафолатнокро
// намефиристад.
//
// *** ҲАР СУТУН АЗ МАЙДОНИ НАМОИШИИ ҲАМОН РӮЙХАТ ***
// `contact_name`, `stage_name`, `unit_number`, `activity_type_name` ва монанди
// онҳо аллакай дар ҷавоби рӯйхат ҳастанд. Ҳеҷ сатр дархости иловагӣ намезанад —
// вагарна ҷадвали 10-сатра даҳҳо дархости иловагӣ мезад.
//
// Бойгонӣ/барқарорсозӣ ҳатман `expected_version` доранд; 409 -> диалоги ихтилоф.
// Муттаҳидсозӣ ҷараёни пурраи худро дар `ContactMergeDialog` дорад.

import { useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import {
  RESERVATION_STATUS_ENUM,
  type ContactDetail,
  type CrmActivityListItem,
  type LeadListItem,
  type OpportunityListItem,
  type Paginated,
  type ReservationListItem,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  CrmConfirmDialog,
  CrmCurrency,
  CrmDataTable,
  CrmDateTime,
  CrmField,
  CrmPagination,
  CrmPermissionGuard,
  CrmStatusBadge,
  CrmVersionConflictDialog,
  controlStyle,
  crmColors,
  useCompanyUserNames,
  useCrmDictionaries,
  useCrmError,
  useCrmMutation,
  useFieldIds,
  type CrmColumn,
  type CrmQueryState,
} from "../../../../features/crm/shared";
import { useQueryState } from "../../../../components/unit/useQueryState";
import { CONTACT_PERMISSIONS, contactRoutes } from "../../../../features/crm/contacts/constants";
import {
  useContact,
  useContactActivities,
  useContactOpportunities,
  useContactReservations,
} from "../../../../features/crm/contacts/hooks";
import { ContactMergeDialog } from "../../../../features/crm/contacts/ContactMergeDialog";
import { LEAD_PERMISSIONS, leadRoutes } from "../../../../features/crm/leads/constants";
import { useContactLeads } from "../../../../features/crm/leads/hooks";
import {
  OPPORTUNITY_ENUMS,
  OPPORTUNITY_PERMISSIONS,
  opportunityHref,
  opportunityNewHref,
} from "../../../../features/crm/opportunities/constants";
import {
  RESERVATION_CREATE_HOLD,
  RESERVATION_VIEW,
  newHoldHref,
  reservationHref,
  unitHref,
} from "../../../../features/crm/reservations/constants";
import {
  CONTACT_ACTIVITY_VIEW,
  CONTACT_TAB_PERMISSION,
  ContactShell,
  contactInlineTab,
  type ContactInlineTab,
} from "./ContactShell";

/**
 * Ҳолати саҳифа дар query string.
 *
 * Ҳар tab ҳисобкунаки САҲИФАИ ХУДРО дорад. Бо як калиди умумӣ гузариш аз
 * саҳифаи 3-и lead-ҳо ба tab-и deal-ҳо фавран саҳифаи 3-и рӯйхати ХОЛӢ-ро
 * мепурсид ва корбар ҷадвали холии беасосро медид.
 */
const PAGE_STATE = {
  tab: "overview",
  leadPage: 1,
  opportunityPage: 1,
  activityPage: 1,
  reservationPage: 1,
};

/** Рӯйхати дохили саҳифа кӯтоҳ мемонад — ҳар домен ҷадвали пурраи худро дорад. */
const TAB_PAGE_SIZE = 10;

/** Рақами саҳифа аз URL; ҳар қимати нодуруст ба 1 бармегардад. */
function safePage(value: number): number {
  return Number.isFinite(value) && value >= 1 ? value : 1;
}

/** Як сатри «калид -> қимат» дар блоки маълумот. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(140px, 220px) 1fr", gap: 8 }}>
      <dt style={{ color: crmColors.textMuted, fontSize: 12 }}>{label}</dt>
      <dd style={{ margin: 0, fontSize: 13 }}>{children}</dd>
    </div>
  );
}

/** Қарордоди ягонаи ҳар чор панели рӯйхат. */
interface TabPanelProps<T> {
  page: number;
  onPageChange: (page: number) => void;
  query: CrmQueryState<Paginated<T>>;
}

/** Панеле, ки тугмаи «сохтан»-и ба контакт бастаро дорад. */
interface LinkedTabPanelProps<T> extends TabPanelProps<T> {
  contactId: string;
}

/**
 * Печонаи муштараки ҳар панели рӯйхат.
 *
 * Ҷадвал, саҳифабандӣ ва ҳолатҳои «боркунӣ / холӣ / хато» дар ҳар чор панел як
 * хеланд — маҳз ҳамин ҷо як бор ҷамъ карда шудаанд, то чор нусхаи ҷудошаванда
 * пайдо нашавад.
 */
function TabTable<T>({
  label,
  columns,
  query,
  page,
  onPageChange,
  rowKey,
  emptyTitle,
  emptyHint,
  action,
}: {
  label: string;
  columns: ReadonlyArray<CrmColumn<T>>;
  query: CrmQueryState<Paginated<T>>;
  page: number;
  onPageChange: (page: number) => void;
  rowKey: (row: T) => string;
  emptyTitle: string;
  emptyHint: string;
  action?: ReactNode;
}) {
  const errors = useCrmError();

  return (
    <section className="stack" style={{ gap: 12 }} aria-label={label}>
      {action === undefined ? null : <div>{action}</div>}

      <CrmDataTable<T>
        columns={columns}
        rows={query.data?.results ?? []}
        rowKey={rowKey}
        caption={label}
        loading={query.loading}
        error={query.error === null ? null : errors.message(query.error)}
        onRetry={query.reload}
        emptyTitle={emptyTitle}
        emptyHint={emptyHint}
      />

      <CrmPagination
        page={page}
        pageSize={TAB_PAGE_SIZE}
        count={query.data?.count ?? 0}
        onPageChange={onPageChange}
        disabled={query.loading}
        hideOnSinglePage
      />
    </section>
  );
}

// --- Панели «Lead-ҳо» ---------------------------------------------------------

function LeadsPanel({ contactId, page, onPageChange, query }: LinkedTabPanelProps<LeadListItem>) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const dictionaries = useCrmDictionaries();

  const columns: ReadonlyArray<CrmColumn<LeadListItem>> = [
    {
      key: "title",
      header: t("crm.leads.column.title"),
      render: (row) => (
        <Link href={leadRoutes.detail(row.id)} className="crm-focusable">
          {row.title === "" ? t("crm.leads.untitled") : row.title}
        </Link>
      ),
    },
    {
      key: "status",
      header: t("crm.leads.column.status"),
      render: (row) => (
        <CrmStatusBadge code={row.status} label={dictionaries.label("LeadStatus", row.status)} />
      ),
    },
    {
      key: "assigned_to_name",
      header: t("crm.leads.column.assignedTo"),
      hideOnMobile: true,
      render: (row) => (row.assigned_to_name === "" ? t("crm.common.none") : row.assigned_to_name),
    },
    {
      key: "estimated_budget_max",
      header: t("crm.leads.column.budget"),
      align: "end",
      render: (row) => <CrmCurrency value={row.estimated_budget_max} currency={row.currency} />,
    },
    {
      key: "created_at",
      header: t("crm.leads.column.created"),
      hideOnMobile: true,
      render: (row) => <CrmDateTime value={row.created_at} />,
    },
  ];

  return (
    <TabTable<LeadListItem>
      label={t("crm.contacts.tab.leads")}
      columns={columns}
      query={query}
      page={page}
      onPageChange={onPageChange}
      rowKey={(row) => row.id}
      emptyTitle={t("crm.contacts.leads.empty")}
      emptyHint={t("crm.contacts.leads.emptyHint")}
      action={
        hasPermission(LEAD_PERMISSIONS.create) ? (
          <Link href={`${leadRoutes.create}?contact=${contactId}`} className="crm-focusable">
            {t("crm.contacts.leads.new")}
          </Link>
        ) : undefined
      }
    />
  );
}

// --- Панели «Deal-ҳо» ---------------------------------------------------------

function OpportunitiesPanel({
  contactId,
  page,
  onPageChange,
  query,
}: LinkedTabPanelProps<OpportunityListItem>) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const dictionaries = useCrmDictionaries();

  const columns: ReadonlyArray<CrmColumn<OpportunityListItem>> = [
    {
      key: "title",
      header: t("crm.opportunities.columnTitle"),
      render: (row) => (
        <Link href={opportunityHref(row.id)} className="crm-focusable">
          {row.title === "" ? t("crm.opportunities.untitled") : row.title}
        </Link>
      ),
    },
    {
      key: "stage",
      header: t("crm.opportunities.columnStage"),
      // Номи марҳила аллакай дар ҷавоби рӯйхат аст; луғат танҳо он гоҳ ба кор
      // меояд, ки сервер номи холӣ диҳад (сатри аз миграция омада).
      render: (row) =>
        row.stage_name === "" ? dictionaries.label("dealStage", row.stage_code) : row.stage_name,
    },
    {
      key: "status",
      header: t("crm.opportunities.columnStatus"),
      render: (row) => (
        <CrmStatusBadge
          code={row.status}
          label={dictionaries.label(OPPORTUNITY_ENUMS.status, row.status)}
        />
      ),
    },
    {
      key: "assigned_to_name",
      header: t("crm.opportunities.columnAssignee"),
      hideOnMobile: true,
      render: (row) => (row.assigned_to_name === "" ? t("crm.common.none") : row.assigned_to_name),
    },
    {
      key: "estimated_value",
      header: t("crm.opportunities.columnValue"),
      align: "end",
      render: (row) => <CrmCurrency value={row.estimated_value} currency={row.currency} />,
    },
    {
      key: "expected_close_date",
      header: t("crm.opportunities.columnCloseDate"),
      hideOnMobile: true,
      render: (row) => <CrmDateTime value={row.expected_close_date} mode="date" />,
    },
  ];

  return (
    <TabTable<OpportunityListItem>
      label={t("crm.contacts.tab.opportunities")}
      columns={columns}
      query={query}
      page={page}
      onPageChange={onPageChange}
      rowKey={(row) => row.id}
      emptyTitle={t("crm.contacts.opportunities.empty")}
      emptyHint={t("crm.contacts.opportunities.emptyHint")}
      action={
        hasPermission(OPPORTUNITY_PERMISSIONS.create) ? (
          <Link href={`${opportunityNewHref()}?contact=${contactId}`} className="crm-focusable">
            {t("crm.contacts.opportunities.new")}
          </Link>
        ) : undefined
      }
    />
  );
}

// --- Панели «Фаъолиятҳо» ------------------------------------------------------

/**
 * Тугмаи «фаъолияти нав» ин ҷо ҚАСДАН нест: домени фаъолият маршрути `new`
 * надорад — сохтан диалоги саҳифаи рӯйхат аст (`ActivityCreateDialog`), ва
 * пайванди сохта корбарро ба 404 мебурд.
 */
function ActivitiesPanel({ page, onPageChange, query }: TabPanelProps<CrmActivityListItem>) {
  const { t } = useLocale();
  const dictionaries = useCrmDictionaries();

  const columns: ReadonlyArray<CrmColumn<CrmActivityListItem>> = [
    {
      key: "subject",
      header: t("crm.activities.field.subject"),
      render: (row) => (
        <span className="stack" style={{ gap: 2 }}>
          <Link href={`/crm/activities/${row.id}`} className="crm-focusable">
            {row.subject === "" ? t("crm.activities.untitled") : row.subject}
          </Link>
          <span className="muted" style={{ fontSize: 12 }}>
            {row.activity_type_name === ""
              ? dictionaries.label("activityType", row.activity_type_code)
              : row.activity_type_name}
          </span>
        </span>
      ),
    },
    {
      key: "status",
      header: t("crm.activities.field.status"),
      render: (row) => (
        <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          <CrmStatusBadge code={row.status} label={dictionaries.label("activity", row.status)} />
          {row.is_overdue ? (
            <CrmStatusBadge label={t("crm.activities.badge.overdue")} tone="danger" />
          ) : null}
          {row.is_private ? (
            <CrmStatusBadge label={t("crm.activities.badge.private")} tone="warning" />
          ) : null}
        </span>
      ),
    },
    {
      key: "scheduled_start",
      header: t("crm.activities.field.scheduledStart"),
      // `ZonedDateTime` минтақаи вақти ШИРКАТро мехоҳад ва он дархости иловагии
      // `/companies/current/` дорад. Дар панели дохили саҳифаи контакт чунин
      // дархост арзиш надорад, бинобар ин намоиши муқаррарии CRM истифода
      // мешавад — саҳифаи пурраи фаъолиятҳо ҳамон минтақаро дорад.
      render: (row) => (
        <CrmDateTime value={row.scheduled_start} tone={row.is_overdue ? "danger" : "default"} />
      ),
    },
    {
      key: "assigned_to_name",
      header: t("crm.activities.field.assignedTo"),
      hideOnMobile: true,
      render: (row) => (row.assigned_to_name === "" ? t("crm.common.none") : row.assigned_to_name),
    },
  ];

  return (
    <TabTable<CrmActivityListItem>
      label={t("crm.contacts.tab.activities")}
      columns={columns}
      query={query}
      page={page}
      onPageChange={onPageChange}
      rowKey={(row) => row.id}
      emptyTitle={t("crm.contacts.activities.empty")}
      emptyHint={t("crm.contacts.activities.emptyHint")}
    />
  );
}

// --- Панели «Бандҳо» ----------------------------------------------------------

function ReservationsPanel({
  contactId,
  page,
  onPageChange,
  query,
}: LinkedTabPanelProps<ReservationListItem>) {
  const { t } = useLocale();
  const { hasPermission } = useAuth();
  const dictionaries = useCrmDictionaries();

  const columns: ReadonlyArray<CrmColumn<ReservationListItem>> = [
    {
      key: "reservation_number",
      header: t("crm.reservations.column.number"),
      render: (row) => (
        <Link href={reservationHref(row.id)} className="crm-focusable">
          {row.reservation_number}
        </Link>
      ),
    },
    {
      key: "status",
      header: t("crm.reservations.column.status"),
      render: (row) => (
        <CrmStatusBadge
          code={row.status}
          label={dictionaries.label(RESERVATION_STATUS_ENUM, row.status)}
        />
      ),
    },
    {
      key: "unit",
      header: t("crm.reservations.column.unit"),
      render: (row) => (
        <span className="stack" style={{ gap: 2 }}>
          <Link href={unitHref(row.unit)} className="crm-focusable">
            {row.unit_number === "" ? t("crm.common.notSet") : row.unit_number}
          </Link>
          {row.project_name === "" ? null : (
            <span className="muted" style={{ fontSize: 12 }}>
              {row.project_name}
            </span>
          )}
        </span>
      ),
    },
    {
      key: "hold_expires_at",
      header: t("crm.reservations.column.expiresAt"),
      hideOnMobile: true,
      render: (row) => <CrmDateTime value={row.hold_expires_at} />,
    },
    {
      key: "final_price_snapshot",
      header: t("crm.reservations.column.price"),
      align: "end",
      hideOnMobile: true,
      render: (row) => <CrmCurrency value={row.final_price_snapshot} currency={row.currency} />,
    },
  ];

  return (
    <TabTable<ReservationListItem>
      label={t("crm.contacts.tab.reservations")}
      columns={columns}
      query={query}
      page={page}
      onPageChange={onPageChange}
      rowKey={(row) => row.id}
      emptyTitle={t("crm.contacts.reservations.empty")}
      emptyHint={t("crm.contacts.reservations.emptyHint")}
      action={
        hasPermission(RESERVATION_CREATE_HOLD) ? (
          <Link href={newHoldHref({ contact: contactId })} className="crm-focusable">
            {t("crm.contacts.reservations.new")}
          </Link>
        ) : undefined
      }
    />
  );
}

// --- Панели «Умумӣ» -----------------------------------------------------------

function OverviewPanel({ contact }: { contact: ContactDetail }) {
  const { t } = useLocale();
  const dictionaries = useCrmDictionaries();
  const users = useCompanyUserNames(t("crm.common.none"));

  return (
    <section className="stack" style={{ gap: 16 }} aria-label={t("crm.contacts.tab.overview")}>
      <dl className="stack" style={{ gap: 6, margin: 0 }}>
        <Row label={t("crm.contacts.field.contactType")}>
          {dictionaries.label("ContactType", contact.contact_type)}
        </Row>
        <Row label={t("crm.contacts.field.primaryPhone")}>
          {contact.primary_phone === "" ? t("crm.common.notSet") : contact.primary_phone}
        </Row>
        <Row label={t("crm.contacts.field.secondaryPhone")}>
          {contact.secondary_phone === "" ? t("crm.common.notSet") : contact.secondary_phone}
        </Row>
        <Row label={t("crm.contacts.field.email")}>
          {contact.email === "" ? t("crm.common.notSet") : contact.email}
        </Row>
        <Row label={t("crm.contacts.field.preferredLanguage")}>
          {dictionaries.label("PreferredLanguage", contact.preferred_language)}
        </Row>
        <Row label={t("crm.contacts.field.address")}>
          {[contact.country, contact.region, contact.city, contact.district, contact.address]
            .filter((part) => part !== "")
            .join(", ") || t("crm.common.notSet")}
        </Row>
        <Row label={t("crm.contacts.field.birthDate")}>
          <CrmDateTime value={contact.birth_date} mode="date" />
        </Row>
        <Row label={t("crm.contacts.field.gender")}>
          {contact.gender === ""
            ? t("crm.common.notSet")
            : dictionaries.label("Gender", contact.gender)}
        </Row>
        <Row label={t("crm.contacts.field.documentReference")}>
          {contact.document_reference === "" ? t("crm.common.notSet") : contact.document_reference}
        </Row>
        {/* Serializer танҳо UUID медиҳад — бе луғати корбарон ин ҷо сатри
            `83d1ed0d-…` чоп мешуд. Ниг. `useCompanyUserNames`. */}
        <Row label={t("crm.contacts.field.assignedTo")}>{users.label(contact.assigned_to)}</Row>
        <Row label={t("crm.contacts.field.marketingConsent")}>
          {contact.marketing_consent ? t("crm.common.yes") : t("crm.common.no")}
        </Row>
        <Row label={t("crm.contacts.field.personalDataConsent")}>
          {contact.personal_data_consent ? t("crm.common.yes") : t("crm.common.no")}
        </Row>
        <Row label={t("crm.contacts.field.consentAt")}>
          <CrmDateTime value={contact.consent_at} />
        </Row>
        <Row label={t("crm.contacts.field.notes")}>
          {contact.notes === "" ? t("crm.common.notSet") : contact.notes}
        </Row>
        <Row label={t("crm.common.createdAt")}>
          <CrmDateTime value={contact.created_at} />
        </Row>
        <Row label={t("crm.common.updatedAt")}>
          <CrmDateTime value={contact.updated_at} />
        </Row>
      </dl>

      {contact.sensitive_masked ? (
        <p style={{ margin: 0, fontSize: 12, color: crmColors.textMuted }}>
          {t("crm.permissions.sensitiveHiddenHint")}
        </p>
      ) : null}
    </section>
  );
}

// --- Саҳифа -------------------------------------------------------------------

export default function CrmContactDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { client, hasPermission } = useAuth();
  const { t } = useLocale();
  const errors = useCrmError();
  const fieldId = useFieldIds();

  const rawId = params.contactId;
  const contactId = typeof rawId === "string" ? rawId : (rawId?.[0] ?? "");

  const [state, setState] = useQueryState(PAGE_STATE);
  const contactQuery = useContact(contactId);
  const contact = contactQuery.data;

  const tab: ContactInlineTab = contactInlineTab(state.tab);

  /**
   * ID барои рӯйхати як tab — ё `null`.
   *
   * `null` ду ҳолати гуногунро ЯК ХЕЛ мебандад: «tab фаъол нест» ва «иҷозат
   * нест». Натиҷа дар ҳарду якест — дархост НАМЕРАВАД.
   */
  const listId = (key: ContactInlineTab): string | null => {
    if (tab !== key) return null;
    const code = CONTACT_TAB_PERMISSION[key];
    if (code !== null && !hasPermission(code)) return null;
    return contactId;
  };

  const leadsPage = safePage(state.leadPage);
  const opportunitiesPage = safePage(state.opportunityPage);
  const activitiesPage = safePage(state.activityPage);
  const reservationsPage = safePage(state.reservationPage);

  const leads = useContactLeads(listId("leads"), leadsPage, TAB_PAGE_SIZE);
  const opportunities = useContactOpportunities(
    listId("opportunities"),
    opportunitiesPage,
    TAB_PAGE_SIZE
  );
  const activities = useContactActivities(listId("activities"), activitiesPage, TAB_PAGE_SIZE);
  const reservations = useContactReservations(
    listId("reservations"),
    reservationsPage,
    TAB_PAGE_SIZE
  );

  const [dialog, setDialog] = useState<"archive" | "restore" | "merge" | null>(null);
  const [reason, setReason] = useState("");
  const [showConflict, setShowConflict] = useState(false);

  const version = contact?.row_version ?? 0;

  const archive = useCrmMutation<[], ContactDetail>(
    () => client.crm.contacts.archive(contactId, { reason: reason.trim(), expected_version: version }),
    {
      onSuccess: (next) => {
        setDialog(null);
        setReason("");
        contactQuery.setData(next);
      },
      onStale: () => setShowConflict(true),
    }
  );

  const restore = useCrmMutation<[], ContactDetail>(
    () => client.crm.contacts.restore(contactId, { reason: reason.trim(), expected_version: version }),
    {
      onSuccess: (next) => {
        setDialog(null);
        setReason("");
        contactQuery.setData(next);
      },
      onStale: () => setShowConflict(true),
    }
  );

  const actions =
    contact === null ? null : (
      // `role="group"` бо номи «Амалҳо» — ҳамон қарордоди `CrmAllowedActions`;
      // локатори ҳар тугма коди амали backend аст, на матни тарҷумашаванда.
      <span
        className="row"
        role="group"
        aria-label={t("crm.common.actions")}
        style={{ gap: 8, flexWrap: "wrap" }}
      >
        {hasPermission(CONTACT_PERMISSIONS.update) ? (
          <Link
            href={contactRoutes.edit(contactId)}
            className="crm-focusable"
            data-testid="crm-action-update"
          >
            {t("crm.common.edit")}
          </Link>
        ) : null}
        {hasPermission(CONTACT_PERMISSIONS.merge) ? (
          <button
            type="button"
            className="crm-focusable"
            data-testid="crm-action-merge"
            onClick={() => setDialog("merge")}
          >
            {t("crm.contacts.merge.start")}
          </button>
        ) : null}
        {contact.archived_at === null && hasPermission(CONTACT_PERMISSIONS.archive) ? (
          <button
            type="button"
            className="crm-focusable"
            data-testid="crm-action-archive"
            onClick={() => setDialog("archive")}
          >
            {t("crm.common.archive")}
          </button>
        ) : null}
        {contact.archived_at !== null && hasPermission(CONTACT_PERMISSIONS.restore) ? (
          <button
            type="button"
            className="crm-focusable"
            data-testid="crm-action-restore"
            onClick={() => setDialog("restore")}
          >
            {t("crm.common.restore")}
          </button>
        ) : null}
      </span>
    );

  return (
    <ContactShell
      contactId={contactId}
      contact={contact}
      loading={contactQuery.loading}
      error={contactQuery.error}
      onRetry={contactQuery.reload}
      active={tab}
      actions={actions}
    >
      {contact === null ? null : tab === "leads" ? (
        <CrmPermissionGuard permission={LEAD_PERMISSIONS.view} compact>
          <LeadsPanel
            contactId={contact.id}
            page={leadsPage}
            onPageChange={(next) => setState({ leadPage: next })}
            query={leads}
          />
        </CrmPermissionGuard>
      ) : tab === "opportunities" ? (
        <CrmPermissionGuard permission={OPPORTUNITY_PERMISSIONS.view} compact>
          <OpportunitiesPanel
            contactId={contact.id}
            page={opportunitiesPage}
            onPageChange={(next) => setState({ opportunityPage: next })}
            query={opportunities}
          />
        </CrmPermissionGuard>
      ) : tab === "activities" ? (
        <CrmPermissionGuard permission={CONTACT_ACTIVITY_VIEW} compact>
          <ActivitiesPanel
            page={activitiesPage}
            onPageChange={(next) => setState({ activityPage: next })}
            query={activities}
          />
        </CrmPermissionGuard>
      ) : tab === "reservations" ? (
        <CrmPermissionGuard permission={RESERVATION_VIEW} compact>
          <ReservationsPanel
            contactId={contact.id}
            page={reservationsPage}
            onPageChange={(next) => setState({ reservationPage: next })}
            query={reservations}
          />
        </CrmPermissionGuard>
      ) : (
        <OverviewPanel contact={contact} />
      )}

      <CrmConfirmDialog
        open={dialog === "archive"}
        title={t("crm.contacts.archive.title")}
        message={t("crm.contacts.archive.message")}
        danger
        pending={archive.loading}
        error={archive.error === null ? null : errors.message(archive.error)}
        confirmLabel={t("crm.common.archive")}
        onCancel={() => setDialog(null)}
        onConfirm={() => void archive.mutate()}
      >
        <CrmField label={t("crm.common.reason")} htmlFor={fieldId("archive_reason")}>
          {({ describedBy, invalid }) => (
            <input
              id={fieldId("archive_reason")}
              data-testid="crm-contact-reason"
              type="text"
              className="crm-focusable"
              value={reason}
              disabled={archive.loading}
              aria-describedby={describedBy}
              onChange={(event) => setReason(event.target.value)}
              style={controlStyle(invalid)}
            />
          )}
        </CrmField>
      </CrmConfirmDialog>

      <CrmConfirmDialog
        open={dialog === "restore"}
        title={t("crm.contacts.restore.title")}
        message={t("crm.contacts.restore.message")}
        pending={restore.loading}
        error={restore.error === null ? null : errors.message(restore.error)}
        confirmLabel={t("crm.common.restore")}
        onCancel={() => setDialog(null)}
        onConfirm={() => void restore.mutate()}
      >
        <CrmField label={t("crm.common.reason")} htmlFor={fieldId("restore_reason")}>
          {({ describedBy, invalid }) => (
            <input
              id={fieldId("restore_reason")}
              data-testid="crm-contact-reason"
              type="text"
              className="crm-focusable"
              value={reason}
              disabled={restore.loading}
              aria-describedby={describedBy}
              onChange={(event) => setReason(event.target.value)}
              style={controlStyle(invalid)}
            />
          )}
        </CrmField>
      </CrmConfirmDialog>

      {dialog === "merge" && contact !== null ? (
        <ContactMergeDialog
          target={contact}
          onClose={() => setDialog(null)}
          onMerged={(merged) => {
            setDialog(null);
            contactQuery.setData(merged);
            router.replace(contactRoutes.detail(merged.id));
          }}
        />
      ) : null}

      {showConflict ? (
        <CrmVersionConflictDialog
          error={archive.error ?? restore.error}
          onReload={() => {
            setShowConflict(false);
            setDialog(null);
            contactQuery.reload();
          }}
          onDismiss={() => setShowConflict(false)}
        />
      ) : null}
    </ContactShell>
  );
}
