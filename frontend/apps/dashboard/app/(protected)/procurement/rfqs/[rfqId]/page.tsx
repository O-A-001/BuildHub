"use client";

// Тафсилоти RFQ: сатрҳо, таъминкунандагони даъватшуда, нархномаҳо ва амалҳо
// (issue / record-response). Award дар саҳифаи муқоиса иҷро мешавад — он ҷо
// формулаи балл шаффоф нишон дода мешавад.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { Rfq, RfqLine, RfqSupplier } from "@buildhub/types/src/procurement";
import { useLocale } from "../../../../locale";
import {
  PROCUREMENT_NAMESPACES,
  ProcurementDialog,
  ProcurementEmptyState,
  ProcurementErrorState,
  ProcurementField,
  ProcurementGuard,
  ProcurementLoadingState,
  ProcurementPageHeader,
  ProcurementStatusBadge,
  ProcurementTable,
  ProcurementVersionConflictDialog,
  controlStyle,
  dateText,
  isForbiddenError,
  isNotFoundError,
  panelStyle,
  procurementColors,
  materialLabel,
  nameResolver,
  procurementRoutes,
  rfqActionsFor,
  shortId,
  supplierLabel,
  useProcurementError,
  useProcurementMaterialOptions,
  useProcurementMutation,
  useRfq,
  useRfqQuotations,
  useSupplierOptions,
} from "../../../../features/procurement";

/** Амалҳои RFQ: issue бе бадан; record-response бо интихоби таъминкунанда. */
function RfqActions({
  rfq,
  onUpdated,
  onReload,
}: {
  rfq: Rfq;
  onUpdated: (next: Rfq) => void;
  onReload: () => void;
}) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useProcurementError();
  const quotations = useRfqQuotations(rfq.id);
  const suppliers = useSupplierOptions();

  // Дар `<select>` номи таъминкунанда, на порчаи UUID.
  const supplierName = nameResolver(suppliers.data?.results ?? [], supplierLabel);

  const [responseOpen, setResponseOpen] = useState(false);
  const [supplier, setSupplier] = useState("");
  const [quotation, setQuotation] = useState("");

  const issue = useProcurementMutation(
    () => client.procurement.rfqs.issue(rfq.id, rfq.row_version),
    { onSuccess: (next) => onUpdated(next) }
  );

  const record = useProcurementMutation(
    () =>
      client.procurement.rfqs.recordResponse(
        rfq.id,
        { supplier, quotation: quotation === "" ? null : quotation },
        rfq.row_version
      ),
    {
      onSuccess: (next) => {
        onUpdated(next);
        setResponseOpen(false);
        setSupplier("");
        setQuotation("");
      },
    }
  );

  const actions = rfqActionsFor(rfq.status, hasPermission);
  if (actions.length === 0) return null;

  const staleError = errors.isStale(issue.error)
    ? issue.error
    : errors.isStale(record.error)
      ? record.error
      : null;

  return (
    <>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        {actions.map((spec) => {
          if (spec.action === "issue") {
            return (
              <button
                key={spec.action}
                type="button"
                className="bhp-focusable"
                disabled={issue.loading}
                onClick={() => void issue.mutate()}
                style={{
                  background: procurementColors.accent,
                  borderColor: procurementColors.accent,
                  color: "#fff",
                  fontWeight: 600,
                }}
              >
                {issue.loading ? t("procurement.common.saving") : t(spec.labelKey)}
              </button>
            );
          }
          if (spec.action === "recordResponse") {
            return (
              <button
                key={spec.action}
                type="button"
                className="bhp-focusable"
                onClick={() => {
                  record.reset();
                  setResponseOpen(true);
                }}
              >
                {t(spec.labelKey)}
              </button>
            );
          }
          // Award — интихоби дастӣ дар саҳифаи муқоиса.
          return (
            <Link
              key={spec.action}
              href={procurementRoutes.comparison(rfq.id)}
              className="bhp-focusable"
              style={{ fontWeight: 600 }}
            >
              {t(spec.labelKey)}
            </Link>
          );
        })}
      </div>

      {issue.error !== null && !errors.isStale(issue.error) ? (
        <ProcurementErrorState
          compact
          variant={errors.isBusinessRule(issue.error) ? "businessRule" : "error"}
          message={errors.message(issue.error)}
          requestId={errors.requestId(issue.error)}
          requiredPermission={errors.requiredPermission(issue.error)}
        />
      ) : null}

      <ProcurementDialog
        open={responseOpen && !errors.isStale(record.error)}
        title={t("procurement.rfq.action.recordResponse")}
        pending={record.loading}
        error={
          record.error === null || errors.isStale(record.error)
            ? null
            : errors.message(record.error)
        }
        confirmDisabled={supplier === ""}
        onConfirm={() => void record.mutate()}
        onCancel={() => {
          setResponseOpen(false);
          record.reset();
        }}
      >
        <ProcurementField
          label={t("procurement.quotations.field.supplier")}
          htmlFor="rfq-response-supplier"
          required
        >
          {({ describedBy, invalid }) => (
            <select
              id="rfq-response-supplier"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={supplier}
              onChange={(event) => setSupplier(event.target.value)}
            >
              <option value="">{t("procurement.common.none")}</option>
              {rfq.suppliers.map((invited) => (
                <option key={invited.id} value={invited.supplier}>
                  {supplierName(invited.supplier)}
                </option>
              ))}
            </select>
          )}
        </ProcurementField>

        <ProcurementField
          label={t("procurement.quotations.field.number")}
          htmlFor="rfq-response-quotation"
        >
          {({ describedBy, invalid }) => (
            <select
              id="rfq-response-quotation"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              value={quotation}
              onChange={(event) => setQuotation(event.target.value)}
            >
              <option value="">{t("procurement.common.none")}</option>
              {(quotations.data?.results ?? [])
                .filter((quote) => supplier === "" || quote.supplier === supplier)
                .map((quote) => (
                  <option key={quote.id} value={quote.id}>
                    {quote.quotation_number}
                  </option>
                ))}
            </select>
          )}
        </ProcurementField>
      </ProcurementDialog>

      <ProcurementVersionConflictDialog
        error={staleError}
        onReload={() => {
          issue.reset();
          record.reset();
          setResponseOpen(false);
          onReload();
        }}
        onDismiss={() => {
          issue.reset();
          record.reset();
        }}
      />
    </>
  );
}

function RfqDetailContent({ rfqId }: { rfqId: string }) {
  const { t } = useLocale();
  const errors = useProcurementError();
  const detail = useRfq(rfqId);
  const quotations = useRfqQuotations(rfqId);
  const supplierOptions = useSupplierOptions();
  const materialOptions = useProcurementMaterialOptions();

  const detailSupplierName = nameResolver(supplierOptions.data?.results ?? [], supplierLabel);
  const detailMaterialName = nameResolver(materialOptions.data?.results ?? [], materialLabel);

  const rfq = detail.data;

  if (detail.loading && rfq === null) return <ProcurementLoadingState rows={6} />;

  if (rfq === null) {
    const notFound = isNotFoundError(detail.error);
    const forbidden = isForbiddenError(detail.error);
    return (
      <ProcurementErrorState
        variant={notFound ? "notFound" : forbidden ? "forbidden" : "error"}
        message={errors.message(detail.error)}
        requestId={errors.requestId(detail.error)}
        requiredPermission={errors.requiredPermission(detail.error)}
        onRetry={notFound || forbidden ? undefined : detail.reload}
      />
    );
  }

  const lineColumns = [
    {
      key: "material",
      header: t("procurement.requests.line.material"),
      render: (row: RfqLine) => detailMaterialName(row.material),
    },
    {
      key: "quantity",
      header: t("procurement.requests.line.quantity"),
      numeric: true,
      render: (row: RfqLine) => row.quantity,
    },
    {
      key: "awarded_quantity",
      header: t("procurement.rfq.field.awardedQuantity"),
      numeric: true,
      render: (row: RfqLine) => row.awarded_quantity,
    },
  ];

  const supplierColumns = [
    {
      key: "supplier",
      header: t("procurement.quotations.field.supplier"),
      render: (row: RfqSupplier) => detailSupplierName(row.supplier),
    },
    {
      key: "invited_at",
      header: t("procurement.rfq.field.issueDate"),
      hideOnMobile: true,
      render: (row: RfqSupplier) => dateText(row.invited_at),
    },
    {
      key: "responded",
      header: t("procurement.rfq.field.responded"),
      render: (row: RfqSupplier) =>
        row.responded ? t("procurement.common.yes") : t("procurement.common.no"),
    },
  ];

  const title = rfq.number === "" ? shortId(rfq.id) : rfq.number;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={title}
        subtitle={t("procurement.rfq.subtitle")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.rfq.title"), href: procurementRoutes.rfqs },
          { label: title },
        ]}
        backHref={procurementRoutes.rfqs}
        badges={
          <ProcurementStatusBadge code={rfq.status} namespace={PROCUREMENT_NAMESPACES.rfqStatus} />
        }
        meta={
          <>
            <span>
              {`${t("procurement.rfq.field.issueDate")}: ${dateText(
                rfq.issue_date,
                t("procurement.common.notSet")
              )}`}
            </span>
            <span>
              {`${t("procurement.rfq.field.responseDeadline")}: ${dateText(
                rfq.response_deadline,
                t("procurement.common.notSet")
              )}`}
            </span>
            <span>{`${t("procurement.common.currency")}: ${rfq.currency}`}</span>
          </>
        }
        actions={
          <RfqActions
            rfq={rfq}
            onUpdated={(next) => detail.setData(next)}
            onReload={detail.reload}
          />
        }
      />

      <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
        <Link href={procurementRoutes.comparison(rfq.id)} className="bhp-focusable">
          {t("procurement.rfq.action.comparison")}
        </Link>
      </div>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("procurement.common.lines")}</h2>
        <ProcurementTable
          caption={t("procurement.common.lines")}
          columns={lineColumns}
          rows={rfq.lines}
          rowKey={(row) => row.id}
        />
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("procurement.rfq.field.suppliers")}</h2>
        {rfq.suppliers.length === 0 ? (
          <ProcurementEmptyState compact title={t("procurement.common.emptyTitle")} hint="" />
        ) : (
          <ProcurementTable
            caption={t("procurement.rfq.field.suppliers")}
            columns={supplierColumns}
            rows={rfq.suppliers}
            rowKey={(row) => row.id}
          />
        )}
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("procurement.quotations.title")}</h2>
        {quotations.loading ? <ProcurementLoadingState variant="inline" /> : null}
        {(quotations.data?.results ?? []).length === 0 && !quotations.loading ? (
          <ProcurementEmptyState
            compact
            title={t("procurement.quotations.emptyTitle")}
            hint={t("procurement.quotations.emptyHint")}
          />
        ) : (
          <ul className="stack" style={{ margin: 0, padding: 0, listStyle: "none", gap: 8 }}>
            {(quotations.data?.results ?? []).map((quote) => (
              <li key={quote.id} className="row" style={{ gap: 12, flexWrap: "wrap" }}>
                <Link
                  href={procurementRoutes.quotation(quote.id)}
                  className="bhp-focusable"
                  style={{ fontWeight: 600 }}
                >
                  {quote.quotation_number}
                </Link>
                <ProcurementStatusBadge
                  code={quote.status}
                  namespace={PROCUREMENT_NAMESPACES.quotationStatus}
                />
                <span className="muted" style={{ fontSize: 13 }}>
                  {`${t("procurement.quotations.field.total")}: ${quote.total} ${quote.currency}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function ProcurementRfqDetailPage() {
  const params = useParams();
  const raw = params.rfqId;
  const rfqId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <ProcurementGuard>
      <RfqDetailContent rfqId={rfqId} />
    </ProcurementGuard>
  );
}
