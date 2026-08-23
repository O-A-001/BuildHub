"use client";

// Саҳифаи САБАДи ягонаи тасдиқ — `/documents/approvals` (Phase 13).
//
// *** §132: БАНДИ «МУРДА» МАНЪ АСТ ***
// Ҳар банди сабад ду майдони ҷуфт дорад: `can_decide` ва `decision_endpoint`.
// Агар корбар иҷозати ҚАРОР надошта бошад, `available_decisions` ХОЛӢ ва
// `decision_endpoint` `null` мешавад — ва он гоҳ UI ТАНҲО истинод ба саҳифаи
// домен медиҳад, бо матни ошкори «Қарор дар ин ҷо гирифта намешавад». Тугмаи
// қалбакии «Тасдиқ», ки ҳамеша 403 медиҳад, дар ин саҳифа вуҷуд НАДОРАД.
//
// Ҳамон қоида ба РАД низ дахл дорад: `project_contract` дар домени молия
// функсияи `reject` НАДОРАД (рад кардани шартнома дар он ҷо гузариши ҳолат
// аст), бинобар ин `available_decisions` барои он танҳо `["approved"]`
// мебошад. Тугмаи «Рад» дар чунин сатр НЕСТ ва ҷои он матни возеҳ мемонад.
//
// *** ЧАРО «АЗ НОМИ КӢ» СУТУНИ ҶУДО ДОРАД ***
// `on_behalf_of` муҳимтарин фарқи сабад аст: он мегӯяд, ки корбар ҳозир ба
// ҷои каси дигар имзо мегузорад. Дар backend он ТАНҲО дар манбаи муҳаррики
// марказӣ пур мешавад — барои ҳуҷҷати сохтмон ва шартномаи муштарӣ делегатсия
// ҳал НАМЕШАВАД (қарзи ошкори W1-B). Ин ҷо ҳеҷ чиз тахмин намешавад: сутун
// маҳз ҳамон чизеро нишон медиҳад, ки сервер гуфт.
//
// *** ЧАРО `expected_version` ТАНҲО ДАР ЯК НАВЪ ***
// `needs_expected_version` аз реестри сабад меояд ва ҳозир танҳо
// `construction_document` онро дорад (сервиси он `lock_and_check` дорад).
// Фиристодани version барои навъҳои дигар маҷбурӣ рақами бардурӯғ месохт.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { ApprovalInbox, ApprovalInboxItem, ApprovalKind } from "@buildhub/types";
import { Button, IconCheck, IconClose, IconForward, IconUser, bhColors } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { documentNavTrail } from "../navigation";
import {
  DocumentBadge,
  DocumentBanner,
  DocumentBarList,
  DocumentDialog,
  DocumentEmptyState,
  DocumentErrorState,
  DocumentField,
  DocumentFilters,
  DocumentLoadingState,
  DocumentPageHeader,
  DocumentSection,
  DocumentTable,
  EMPTY_TEXT,
  amountText,
  approvalKindKey,
  checkboxStyle,
  dateTimeText,
  documentControlStyle,
  documentModuleKey,
  monoStyle,
  newIdempotencyKey,
  useDocumentError,
  useDocumentMutation,
  useDocumentQuery,
  type DocumentColumn,
} from "../shared";
import { DocumentSectionTabs, useDocumentTrail } from "./_chrome";

interface PendingDecision {
  item: ApprovalInboxItem;
  decision: "approved" | "rejected";
}

export function DocumentApprovalsView() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  const errors = useDocumentError();
  const trail = useDocumentTrail(documentNavTrail);

  const [module, setModule] = useState("");
  const [kind, setKind] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);

  const inbox = useDocumentQuery<ApprovalInbox>(
    () =>
      client.documents.approvals.inbox({
        ...(module === "" ? {} : { module }),
        ...(kind === "" ? {} : { kind }),
        ...(overdueOnly ? { overdue: true } : {}),
      }),
    { deps: [module, kind, overdueOnly], keepPreviousData: true }
  );

  // `?? []` дар ҳар render массиви НАВ месозад — ниг. ҳамон эзоҳ дар
  // `registry-view.tsx`.
  const items = useMemo(() => inbox.data?.items ?? [], [inbox.data]);

  const [pending, setPending] = useState<PendingDecision | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const decide = useDocumentMutation(
    async (target: PendingDecision, comment: string) =>
      client.documents.approvals.decide(
        target.item.kind,
        target.item.document_id,
        {
          decision: target.decision,
          reason: comment,
          // Version ТАНҲО он ҷо меравад, ки сервиси домен онро талаб мекунад.
          ...(target.item.needs_expected_version
            ? { expected_version: target.item.row_version }
            : {}),
        },
        newIdempotencyKey()
      ),
    {
      onSuccess: () => {
        setPending(null);
        setReason("");
        setNotice(t("documents.approvals.decided"));
        inbox.reload();
      },
    }
  );

  /**
   * Филтри навъ аз РЕЕСТРи расмӣ пур мешавад — `GET /documents/approval-kinds/`.
   *
   * *** ЧАРО НА АЗ БАНДҲОИ ҶАВОБ ***
   * То мавҷи W3-A рӯйхат аз худи `items` сохта мешуд ва он ду камбудӣ дошт:
   * навъе, ки ҲОЗИР як банд ҳам надорад, дар филтр умуман набуд (корбар
   * наметавонист «танҳо ҳисобномаҳо»-ро интихоб кунад ва бубинад, ки холист),
   * ва пас аз татбиқи филтр рӯйхат ба ЯК банд танг мешуд — яъне филтр худашро
   * мехӯрд ва бозгашт ғайриимкон мешуд.
   *
   * Каталог `can_view`-и ошкор дорад: навъе, ки корбар онро дар сабад
   * НАМЕБИНАД, ба филтр намеафтад — вагарна интихоби он ҳамеша рӯйхати холӣ
   * медод ва корбар инро камбудӣ мешумурд.
   */
  const kindsQuery = useDocumentQuery<ApprovalKind[]>(() => client.documents.approvals.kinds());

  const kindOptions = useMemo(
    () =>
      (kindsQuery.data ?? [])
        .filter((row) => row.can_view)
        .map((row) => [row.code, row.label_key === "" ? approvalKindKey(row.code) : row.label_key] as const),
    [kindsQuery.data]
  );

  const moduleOptions = useMemo(
    () => Object.keys(inbox.data?.counts_by_module ?? {}),
    [inbox.data]
  );

  const counts = useMemo(
    () =>
      Object.entries(inbox.data?.counts_by_module ?? {}).map(([code, value]) => {
        const key = documentModuleKey(code);
        const label = t(key);
        return { key: code, label: label === key ? code : label, value };
      }),
    [inbox.data, t]
  );

  const activeFilterCount = [module !== "", kind !== "", overdueOnly].filter(Boolean).length;

  const columns: DocumentColumn<ApprovalInboxItem>[] = [
    {
      key: "kind",
      header: t("documents.approvals.column.kind"),
      render: (row) => {
        const key = row.label_key === "" ? approvalKindKey(row.kind) : row.label_key;
        const label = t(key);
        return <span className="bhd-type-plate">{label === key ? row.kind : label}</span>;
      },
    },
    {
      key: "title",
      header: t("documents.approvals.column.title"),
      render: (row) => (
        <span className="stack" style={{ gap: 4 }}>
          <span style={{ fontWeight: 500, color: bhColors.text }}>
            {row.title === "" ? EMPTY_TEXT : row.title}
          </span>
          <span className="row" style={{ gap: 6 }}>
            {row.number === "" ? null : <span style={monoStyle}>{row.number}</span>}
            {row.overdue ? (
              /* §28: «дермонда» МАТН аст, на танҳо ранг. */
              <DocumentBadge
                label={t("documents.approvals.overdue")}
                tone="warning"
                title={t("documents.approvals.overdueHint")}
              />
            ) : null}
          </span>
        </span>
      ),
    },
    {
      key: "requestedBy",
      header: t("documents.approvals.column.requestedBy"),
      hideOnMobile: true,
      render: (row) => (
        <span>
          {row.requested_by.display_name === "" ? EMPTY_TEXT : row.requested_by.display_name}
        </span>
      ),
    },
    {
      key: "requestedAt",
      header: t("documents.approvals.column.requestedAt"),
      hideOnMobile: true,
      render: (row) => <span>{dateTimeText(locale, row.requested_at)}</span>,
    },
    {
      key: "amount",
      header: t("documents.approvals.column.amount"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => <span>{amountText(row.amount, row.currency)}</span>,
    },
    {
      key: "onBehalfOf",
      header: t("documents.approvals.column.onBehalfOf"),
      // Банди делегатӣ ҲАМЕША ном мегирад; банди худӣ матни ошкори «худи шумо».
      render: (row) =>
        row.on_behalf_of === null ? (
          <span
            className="muted"
            data-delegated="0"
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <IconUser size={14} />
            {t("documents.approvals.own")}
          </span>
        ) : (
          // Занҷири делегатсия — тир танҳо такрори визуалист; матн маъноро мебарад.
          <span
            data-delegated="1"
            title={t("documents.approvals.onBehalfOfHint")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: bhColors.accentText,
              fontWeight: 600,
            }}
          >
            <IconForward size={14} />
            {`${t("documents.approvals.onBehalfOf")}: ${row.on_behalf_of.display_name}`}
          </span>
        ),
    },
    {
      key: "action",
      header: t("documents.approvals.column.action"),
      render: (row) => <ApprovalRowActions row={row} onDecide={(next) => setPending(next)} />,
    },
  ];

  return (
    <div className="stack" style={{ gap: 16 }}>
      <DocumentPageHeader
        title={t("documents.approvals.title")}
        subtitle={t("documents.approvals.subtitle")}
        breadcrumbs={trail}
        meta={
          inbox.data === null ? undefined : (
            <>
              <span>{`${t("documents.approvals.generatedAt")}: ${dateTimeText(
                locale,
                inbox.data.generated_at
              )}`}</span>
              <span>{`${t("documents.approvals.title")}: ${inbox.data.count}`}</span>
            </>
          )
        }
      />

      <DocumentSectionTabs />

      {notice ? (
        <DocumentBanner tone="success" title={notice} testId="documents-approvals-notice" />
      ) : null}

      {inbox.data !== null && inbox.data.count >= 100 ? (
        <DocumentBanner
          tone="warning"
          role="alert"
          title={t("documents.approvals.limitNotice")}
          testId="documents-approvals-limit"
        />
      ) : null}

      <DocumentFilters
        activeCount={activeFilterCount}
        onClear={() => {
          setModule("");
          setKind("");
          setOverdueOnly(false);
        }}
      >
        <DocumentField
          label={t("documents.approvals.filter.module")}
          htmlFor="documents-approvals-module"
        >
          {({ describedBy }) => (
            <select
              id="documents-approvals-module"
              value={module}
              aria-describedby={describedBy}
              onChange={(event) => setModule(event.target.value)}
              style={documentControlStyle(false)}
            >
              <option value="">{t("documents.common.all")}</option>
              {moduleOptions.map((code) => {
                const key = documentModuleKey(code);
                const label = t(key);
                return (
                  <option key={code} value={code}>
                    {label === key ? code : label}
                  </option>
                );
              })}
            </select>
          )}
        </DocumentField>

        <DocumentField
          label={t("documents.approvals.filter.kind")}
          htmlFor="documents-approvals-kind"
        >
          {({ describedBy }) => (
            <select
              id="documents-approvals-kind"
              value={kind}
              aria-describedby={describedBy}
              onChange={(event) => setKind(event.target.value)}
              style={documentControlStyle(false)}
            >
              <option value="">{t("documents.common.all")}</option>
              {kindOptions.map(([code, labelKey]) => {
                const label = t(labelKey);
                return (
                  <option key={code} value={code}>
                    {label === labelKey ? code : label}
                  </option>
                );
              })}
            </select>
          )}
        </DocumentField>

        <DocumentField
          label={t("documents.approvals.filter.overdueOnly")}
          htmlFor="documents-approvals-overdue"
          hint={t("documents.approvals.overdueHint")}
        >
          {({ describedBy }) => (
            <input
              id="documents-approvals-overdue"
              type="checkbox"
              checked={overdueOnly}
              aria-describedby={describedBy}
              onChange={(event) => setOverdueOnly(event.target.checked)}
              style={checkboxStyle}
            />
          )}
        </DocumentField>
      </DocumentFilters>

      {inbox.error ? (
        <DocumentErrorState
          variant={errors.isForbidden(inbox.error) ? "forbidden" : "error"}
          message={errors.message(inbox.error)}
          requestId={errors.requestId(inbox.error)}
          requiredPermission={errors.requiredPermission(inbox.error) || null}
          onRetry={inbox.reload}
        />
      ) : inbox.loading && inbox.data === null ? (
        <DocumentLoadingState rows={4} />
      ) : items.length === 0 ? (
        <DocumentEmptyState
          title={t("documents.approvals.empty")}
          hint={t("documents.approvals.emptyHint")}
        />
      ) : (
        <>
          {counts.length > 0 ? (
            <DocumentSection title={t("documents.approvals.countsByModule")}>
              <DocumentBarList
                items={counts}
                caption={t("documents.approvals.countsByModule")}
                labelHeader={t("documents.approvals.filter.module")}
                valueHeader={t("documents.approvals.title")}
              />
            </DocumentSection>
          ) : null}

          <DocumentTable
            columns={columns}
            rows={items}
            rowKey={(row) => `${row.kind}:${row.document_id}`}
            caption={t("documents.approvals.tableCaption")}
            loading={inbox.loading}
          />
        </>
      )}

      <DocumentDialog
        open={pending !== null}
        title={
          pending?.decision === "rejected"
            ? t("documents.approvals.rejectConfirm")
            : t("documents.approvals.approveConfirm")
        }
        message={pending?.item.title}
        danger={pending?.decision === "rejected"}
        pending={decide.loading}
        error={decide.error === null ? null : errors.message(decide.error)}
        // Рад БЕ сабаб қабул намешавад: домен онро талаб мекунад ва тугмаи
        // кушода танҳо ба хатои сервер мебурд.
        confirmDisabled={pending?.decision === "rejected" && reason.trim() === ""}
        confirmLabel={
          pending?.decision === "rejected"
            ? t("documents.approvals.reject")
            : t("documents.approvals.approve")
        }
        onConfirm={() => {
          if (pending === null) return;
          void decide.mutate(pending, reason.trim());
        }}
        onCancel={() => {
          setPending(null);
          setReason("");
          decide.reset();
        }}
      >
        <DocumentField
          label={t("documents.approvals.decideReason")}
          htmlFor="documents-decide-reason"
          required={pending?.decision === "rejected"}
          error={
            pending?.decision === "rejected" && reason.trim() === ""
              ? t("documents.approvals.decideReasonRequired")
              : undefined
          }
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="documents-decide-reason"
              rows={3}
              value={reason}
              disabled={decide.loading}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => setReason(event.target.value)}
              style={documentControlStyle(invalid)}
            />
          )}
        </DocumentField>
      </DocumentDialog>
    </div>
  );
}

/**
 * Амалҳои як банд.
 *
 * Се ҳолати ошкор:
 *   1. `can_decide === false` — ТАНҲО истинод ба саҳифаи домен + матни возеҳ;
 *   2. `available_decisions` рад НАДОРАД — тугмаи «Рад» умуман render намешавад
 *      ва ҷои он матни сабаб мемонад;
 *   3. ҳарду мавҷуданд — ду тугма ва ҳамеша истинод ба домен дар паҳлӯи онҳо.
 *
 * Истинод ба домен ҲАМЕША ҳаст: ҳатто вақте ки қарор аз сабад мумкин аст,
 * корбар аксаран мехоҳад ҳуҷҷатро ПЕШ аз имзо бубинад.
 */
function ApprovalRowActions({
  row,
  onDecide,
}: {
  row: ApprovalInboxItem;
  onDecide: (pending: PendingDecision) => void;
}) {
  const { t } = useLocale();

  const canApprove = row.can_decide && row.available_decisions.includes("approved");
  const canReject = row.can_decide && row.available_decisions.includes("rejected");

  const link =
    row.url === "" ? (
      <span className="muted" title={t("documents.registry.noLinkHint")}>
        {t("documents.registry.noLink")}
      </span>
    ) : (
      <Link className="bhd-focusable" href={row.url} data-testid="documents-approval-link">
        {t("documents.approvals.openInModule")}
      </Link>
    );

  if (!row.can_decide) {
    return (
      <span className="stack" style={{ gap: 4 }} data-can-decide="0">
        {link}
        <span className="muted" style={{ fontSize: 12 }} title={t("documents.approvals.noActionHint")}>
          {t("documents.approvals.noAction")}
        </span>
      </span>
    );
  }

  return (
    <span className="row" style={{ gap: 6, flexWrap: "wrap" }} data-can-decide="1">
      {canApprove ? (
        <Button
          variant="secondary"
          size="sm"
          className="bhd-focusable"
          icon={<IconCheck size={14} />}
          onClick={() => onDecide({ item: row, decision: "approved" })}
        >
          {t("documents.approvals.approve")}
        </Button>
      ) : null}
      {canReject ? (
        <Button
          variant="ghost"
          size="sm"
          className="bhd-focusable"
          icon={<IconClose size={14} />}
          onClick={() => onDecide({ item: row, decision: "rejected" })}
        >
          {t("documents.approvals.reject")}
        </Button>
      ) : (
        <span className="muted" style={{ fontSize: 12 }}>
          {t("documents.approvals.rejectUnavailable")}
        </span>
      )}
      {link}
    </span>
  );
}
