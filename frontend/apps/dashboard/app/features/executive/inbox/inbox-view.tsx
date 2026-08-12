"use client";

// `/executive/inbox` — Management Inbox (Phase 10.6, §66, §67, §68, §132).
//
// *** ЯК ДАРХОСТ, ШАШ БАХШ ***
// Backend ҳамаи шаш бахшро дар ЯК ҷавоб медиҳад (`?section=` барои ҳолати
// «танҳо як бахш» аст). Табҳо ҳолати НАМОИШанд ва дархости нав намесозанд:
// иваз кардани таб набояд рӯйхатро аз нав бор кунад ва рақами `counts`-ро
// лаппонад.
//
// *** БАХШ ҲЕҶ ГОҲ НОПАДИД НАМЕШАВАД ***
// `INBOX_SECTIONS` тартиби собит дорад ва ҳар шаш таб ҳамеша дар DOM аст —
// холӣ мешавад, вале мемонад. Бахши «нопадидшаванда» роҳбарро водор мекард
// фикр кунад, ки маълумот гум шудааст.
//
// *** §132 — ҲЕҶ БАНДИ «МУРДА» ***
// Ҳар банд `source_link.url`-и ТАЙЁРи backend-ро дорад
// (`SOURCE_URL_TEMPLATES`). Навъи ношинос `url=""` мегирад — дар он ҳолат
// тугмаи ҒАЙРИФАЪОЛ бо шарҳ меояд, на истиноди вайрон.
//
// *** §68 — «ТАСДИҚҲОИ МАН» РАҚАМ ВА МАБЛАҒ ДОРАД ***
// Роҳбар пеш аз имзо ду чизро мебинад: кадом ҳуҷҷат (рақам) ва чанд пул
// (маблағ бо асъори ҲАМОН ҳуҷҷат). Маблағ ҳамчун САТР меояд ва ҳеҷ гоҳ ҷамъ
// намешавад — ҳуҷҷатҳо метавонанд асъори гуногун дошта бошанд.

import Link from "next/link";
import { useMemo } from "react";
import { useAuth } from "@buildhub/auth";
import type { ExecutiveInbox, ExecutiveInboxEntry, ExecutiveInboxSection } from "@buildhub/types";
import { INBOX_SECTIONS } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { useQueryState } from "../../../components/unit/useQueryState";
import {
  ALERT_SEVERITY_TONES,
  EMPTY_TEXT,
  EXECUTIVE_NAMESPACES,
  ExecutivePageHeader,
  ExecutiveSectionState,
  ExecutiveStatusBadge,
  ExecutiveTable,
  ExecutiveTabs,
  LastUpdatedBadge,
  RISK_TONES,
  countText,
  dateText,
  executiveRoutes,
  moneyText,
  panelStyle,
  useExecutiveError,
  useExecutiveQuery,
  withSignal,
  type ExecutiveColumn,
} from "../shared";
import { ExecutiveSubnav } from "../overview";
import { inboxTitle, severityNamespace } from "./format";

const DEFAULTS = { section: INBOX_SECTIONS[0] as string };

export function ExecutiveInboxView() {
  const { t, locale } = useLocale();
  const { client } = useAuth();
  const errors = useExecutiveError();

  const [state, setState] = useQueryState(DEFAULTS);
  const active = (INBOX_SECTIONS as readonly string[]).includes(state.section)
    ? (state.section as ExecutiveInboxSection)
    : INBOX_SECTIONS[0];

  const inbox = useExecutiveQuery<ExecutiveInbox>(
    (signal) => withSignal(signal, () => client.executive.inbox.get()),
    { deps: [], keepPreviousData: true }
  );

  const counts = inbox.data?.counts ?? {};
  const items: ExecutiveInboxEntry[] = useMemo(
    () => inbox.data?.sections?.[active] ?? [],
    [active, inbox.data]
  );

  const tabs = INBOX_SECTIONS.map((section) => ({
    id: section,
    label: `${t(`${EXECUTIVE_NAMESPACES.inboxSection}.${section}`)} (${countText(
      locale,
      counts[section] ?? 0
    )})`,
  }));

  const columns: ExecutiveColumn<ExecutiveInboxEntry>[] = [
    {
      key: "kind",
      header: t("executive.inbox.kind"),
      render: (item) => t(`${EXECUTIVE_NAMESPACES.inboxKind}.${item.kind}`),
    },
    {
      key: "title",
      header: t("executive.inbox.title"),
      render: (item) => (
        <span className="stack" style={{ gap: 2 }}>
          <span>{inboxTitle(t, item)}</span>
          {item.number === undefined ? null : (
            <span className="muted" style={{ fontSize: 12 }}>
              {`${t("executive.inbox.number")}: ${item.number}`}
            </span>
          )}
        </span>
      ),
    },
    {
      key: "severity",
      header: t("executive.inbox.severity"),
      render: (item) => (
        <ExecutiveStatusBadge
          code={item.severity}
          namespace={severityNamespace(item.kind)}
          toneMap={item.kind === "risk" ? RISK_TONES : ALERT_SEVERITY_TONES}
        />
      ),
    },
    {
      key: "amount",
      header: t("executive.inbox.amount"),
      numeric: true,
      hideOnMobile: true,
      render: (item) =>
        item.amount === undefined
          ? EMPTY_TEXT
          : moneyText(locale, item.amount, item.currency ?? ""),
    },
    {
      key: "due",
      header: t("executive.inbox.dueDate"),
      hideOnMobile: true,
      render: (item) => dateText(locale, item.due_date),
    },
    {
      key: "source",
      header: t("executive.inbox.source"),
      render: (item) => {
        const url = item.source_link?.url ?? "";
        // §132: банди бе роҳ тугмаи ҒАЙРИФАЪОЛ мегирад, на истиноди вайрон.
        if (url === "") {
          return (
            <button
              type="button"
              disabled
              className="bhx-focusable"
              title={t("executive.inbox.sourceMissing")}
            >
              {t("executive.inbox.sourceMissing")}
            </button>
          );
        }
        return (
          <Link href={url} className="bhx-focusable">
            {t("executive.inbox.open")}
          </Link>
        );
      },
    },
  ];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutivePageHeader
        title={t("executive.inbox.title")}
        subtitle={t("executive.inbox.subtitle")}
        breadcrumbs={[
          { label: t("executive.common.moduleName"), href: executiveRoutes.overview },
          { label: t("executive.inbox.title") },
        ]}
        meta={<LastUpdatedBadge at={inbox.data?.generated_at} />}
      />

      <ExecutiveSubnav />

      <ExecutiveTabs
        tabs={tabs}
        active={active}
        label={t("executive.inbox.sectionsLabel")}
        onSelect={(id) => setState({ section: id })}
      />

      <div className="stack" style={{ ...panelStyle, gap: 12 }}>
        <ExecutiveSectionState
          loading={inbox.loading}
          error={inbox.error}
          errorMessage={errors.message(inbox.error)}
          requestId={errors.requestId(inbox.error)}
          requiredPermission={errors.requiredPermission(inbox.error)}
          forbidden={errors.isForbidden(inbox.error)}
          onRetry={inbox.reload}
          empty={!inbox.loading && items.length === 0}
          emptyTitle={t("executive.inbox.empty")}
        >
          <ExecutiveTable
            caption={`${t("executive.inbox.title")} — ${t(
              `${EXECUTIVE_NAMESPACES.inboxSection}.${active}`
            )}`}
            columns={columns}
            rows={items}
            rowKey={(item) => `${item.kind}-${item.id}`}
            loading={inbox.loading}
          />
        </ExecutiveSectionState>
      </div>
    </div>
  );
}
