"use client";

// Ҷадвали муқоисаи нархномаҳои RFQ.
//
// Балл ва формула ШАФФОФ аз сервер меоянд; ҳеҷ auto-award нест — интихоб
// ҳамеша аз они одам аст. Award маҳз ҳамин ҷо иҷро мешавад: интихоби сатрҳои
// нархнома + анбори фармоиш; сервер PO-ҳоро месозад ва ҷамъбасташонро
// бармегардонад.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import { numericStyle } from "@buildhub/ui";
import type {
  RfqAwardResult,
  RfqAwardSelection,
  RfqComparisonRow,
} from "@buildhub/types/src/procurement";
import { useLocale } from "../../../../locale";
import {
  PROCUREMENT_NAMESPACES,
  PROCUREMENT_PERMISSIONS,
  ProcurementEmptyState,
  ProcurementErrorState,
  ProcurementField,
  ProcurementGuard,
  ProcurementLoadingState,
  ProcurementPageHeader,
  ProcurementSection,
  ProcurementStatusBadge,
  ProcurementVersionConflictDialog,
  checkboxStyle,
  controlStyle,
  isForbiddenError,
  isNotFoundError,
  panelStyle,
  procurementRoutes,
  rfqActionsFor,
  shortId,
  useProcurementError,
  useProcurementMutation,
  useProcurementWarehouseOptions,
  useRfq,
  useRfqComparison,
  useRfqQuotations,
  warehouseLabel,
} from "../../../../features/procurement";

interface SelectionDraft {
  checked: boolean;
  quantity: string;
}

function ComparisonRowCard({
  row,
  awardEnabled,
  selections,
  onToggle,
  onQuantity,
}: {
  row: RfqComparisonRow;
  awardEnabled: boolean;
  selections: Record<string, SelectionDraft>;
  onToggle: (lineId: string, checked: boolean) => void;
  onQuantity: (lineId: string, quantity: string) => void;
}) {
  const { t } = useLocale();

  return (
    <section className="stack" style={{ ...panelStyle, gap: 10 }}>
      <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{row.supplier_name}</h3>
        <ProcurementStatusBadge
          code={row.status}
          namespace={PROCUREMENT_NAMESPACES.quotationStatus}
        />
        <span style={{ ...numericStyle, fontWeight: 700, marginLeft: "auto" }}>
          {`${t("procurement.quotations.field.total")}: ${row.total} ${row.currency}`}
        </span>
        <span className="muted" style={{ fontSize: 13 }}>
          {`${t("procurement.quotations.field.deliveryDays")}: ${
            row.delivery_days === null
              ? t("procurement.common.notSet")
              : String(row.delivery_days)
          }`}
        </span>
        <span className="muted" style={{ fontSize: 13 }}>
          {`${t("procurement.suppliers.field.rating")}: ${
            row.supplier_rating ?? t("procurement.common.notSet")
          }`}
        </span>
      </div>

      <p style={{ margin: 0, fontSize: 13 }}>
        {`${t("procurement.rfq.comparison.score")}: `}
        <strong>{row.score}</strong>
        {` (${t("procurement.quotations.field.total").toLowerCase()}: ${row.scores.price}, ` +
          `${t("procurement.suppliers.evaluations.delivery").toLowerCase()}: ${row.scores.delivery}, ` +
          `${t("procurement.suppliers.field.rating").toLowerCase()}: ${row.scores.rating})`}
      </p>

      <div className="bhp-table-wrap">
        <table className="bhp-table">
          <caption
            style={{
              position: "absolute",
              width: 1,
              height: 1,
              overflow: "hidden",
              clipPath: "inset(50%)",
            }}
          >
            {row.supplier_name}
          </caption>
          <thead>
            <tr>
              {awardEnabled ? <th scope="col">{t("procurement.rfq.action.award")}</th> : null}
              <th scope="col">{t("procurement.deliveries.line.orderLine")}</th>
              <th scope="col" data-numeric="1">
                {t("procurement.requests.line.quantity")}
              </th>
              <th scope="col" data-numeric="1">
                {t("procurement.quotations.line.unitPrice")}
              </th>
              <th scope="col" data-numeric="1">
                {t("procurement.quotations.line.discountPercent")}
              </th>
              <th scope="col" data-numeric="1">
                {t("procurement.quotations.line.lineTotal")}
              </th>
            </tr>
          </thead>
          <tbody>
            {row.lines.map((line, index) => {
              // ID-и сатри нархнома дар ҷавоби comparison нест — интихоб аз
              // рӯи `rfq_line` номумкин аст, бинобар ин сервер ID-и сатрро
              // маҳз дар `rfq_line` ҷуфт мекунад; калиди интихоб ID-и RFQ-line
              // + quotation аст.
              const selectionKey = `${row.quotation_id}:${line.rfq_line}`;
              const draft = selections[selectionKey];
              return (
                <tr key={`${line.rfq_line}-${index}`}>
                  {awardEnabled ? (
                    <td data-hide-mobile={undefined}>
                      <span className="bhp-cell-label" aria-hidden="true">
                        {t("procurement.rfq.action.award")}
                      </span>
                      <input
                        type="checkbox"
                        style={checkboxStyle}
                        aria-label={`${row.supplier_name} · ${shortId(line.rfq_line)}`}
                        checked={draft?.checked === true}
                        onChange={(event) => onToggle(selectionKey, event.target.checked)}
                      />
                    </td>
                  ) : null}
                  <td>
                    <span className="bhp-cell-label" aria-hidden="true">
                      {t("procurement.deliveries.line.orderLine")}
                    </span>
                    {shortId(line.rfq_line)}
                  </td>
                  <td data-numeric="1">
                    <span className="bhp-cell-label" aria-hidden="true">
                      {t("procurement.requests.line.quantity")}
                    </span>
                    {awardEnabled && draft?.checked === true ? (
                      <input
                        inputMode="decimal"
                        aria-label={t("procurement.rfq.field.awardedQuantity")}
                        style={{ ...controlStyle(false), maxWidth: 120 }}
                        value={draft.quantity}
                        placeholder={line.quantity}
                        onChange={(event) => onQuantity(selectionKey, event.target.value)}
                      />
                    ) : (
                      line.quantity
                    )}
                  </td>
                  <td data-numeric="1">
                    <span className="bhp-cell-label" aria-hidden="true">
                      {t("procurement.quotations.line.unitPrice")}
                    </span>
                    {line.unit_price}
                  </td>
                  <td data-numeric="1">
                    <span className="bhp-cell-label" aria-hidden="true">
                      {t("procurement.quotations.line.discountPercent")}
                    </span>
                    {line.discount_percent}
                  </td>
                  <td data-numeric="1">
                    <span className="bhp-cell-label" aria-hidden="true">
                      {t("procurement.quotations.line.lineTotal")}
                    </span>
                    {line.line_total}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ComparisonContent({ rfqId }: { rfqId: string }) {
  const { t } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useProcurementError();

  const rfq = useRfq(rfqId);
  const comparison = useRfqComparison(rfqId);
  // Анбори фармоиш picker аст, на UUID-и дастӣ — бе он award иҷронашаванда буд.
  const warehouseOptions = useProcurementWarehouseOptions();
  const quotations = useRfqQuotations(rfqId);

  const [selections, setSelections] = useState<Record<string, SelectionDraft>>({});
  const [warehouse, setWarehouse] = useState("");
  const [awardResult, setAwardResult] = useState<RfqAwardResult | null>(null);

  const award = useProcurementMutation(
    (payload: { warehouse: string; selections: RfqAwardSelection[] }) =>
      client.procurement.rfqs.award(rfqId, payload, rfq.data?.row_version ?? 0),
    {
      onSuccess: (result) => {
        setAwardResult(result);
        rfq.setData(result.rfq);
        comparison.reload();
        setSelections({});
      },
    }
  );

  const data = comparison.data;

  if (comparison.loading && data === null) return <ProcurementLoadingState rows={6} />;

  if (data === null) {
    const notFound = isNotFoundError(comparison.error);
    const forbidden = isForbiddenError(comparison.error);
    return (
      <ProcurementErrorState
        variant={notFound ? "notFound" : forbidden ? "forbidden" : "error"}
        message={errors.message(comparison.error)}
        requestId={errors.requestId(comparison.error)}
        requiredPermission={errors.requiredPermission(comparison.error)}
        onRetry={notFound || forbidden ? undefined : comparison.reload}
      />
    );
  }

  const awardAllowed =
    rfq.data !== null &&
    rfqActionsFor(rfq.data.status, hasPermission).some((spec) => spec.action === "award");

  // `quotation_line`-и award ID-и САТРИ НАРХНОМА мехоҳад; ҷадвали comparison
  // онро надорад (танҳо `rfq_line`). Харитаи «нархнома:rfq_line -> ID-и сатри
  // нархнома» аз рӯйхати нархномаҳои ҳамин RFQ сохта мешавад.
  const quotationLineIds = new Map<string, string>();
  for (const quote of quotations.data?.results ?? []) {
    for (const line of quote.lines) {
      quotationLineIds.set(`${quote.id}:${line.rfq_line}`, line.id);
    }
  }

  const chosen: RfqAwardSelection[] = Object.entries(selections)
    .filter(([, draft]) => draft.checked)
    .flatMap(([key, draft]) => {
      const quotationLine = quotationLineIds.get(key);
      if (quotationLine === undefined) return [];
      const selection: RfqAwardSelection = { quotation_line: quotationLine };
      if (draft.quantity !== "") selection.quantity = draft.quantity;
      return [selection];
    });

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ProcurementPageHeader
        title={`${t("procurement.rfq.comparison.title")} · ${data.rfq_number}`}
        subtitle={t("procurement.rfq.comparison.noAutoAward")}
        breadcrumbs={[
          { label: t("procurement.common.moduleTitle"), href: procurementRoutes.home },
          { label: t("procurement.rfq.title"), href: procurementRoutes.rfqs },
          { label: data.rfq_number, href: procurementRoutes.rfq(rfqId) },
          { label: t("procurement.rfq.comparison.title") },
        ]}
        backHref={procurementRoutes.rfq(rfqId)}
        badges={
          <ProcurementStatusBadge
            code={data.status}
            namespace={PROCUREMENT_NAMESPACES.rfqStatus}
          />
        }
        meta={
          <span>
            {`${t("procurement.rfq.comparison.formula")}: `}
            <code>{data.formula}</code>
          </span>
        }
      />

      {data.rows.length === 0 ? (
        <ProcurementEmptyState
          title={t("procurement.quotations.emptyTitle")}
          hint={t("procurement.quotations.emptyHint")}
        />
      ) : (
        data.rows.map((row) => (
          <ComparisonRowCard
            key={row.quotation_id}
            row={row}
            awardEnabled={awardAllowed}
            selections={selections}
            onToggle={(key, checked) =>
              setSelections((current) => ({
                ...current,
                [key]: { checked, quantity: current[key]?.quantity ?? "" },
              }))
            }
            onQuantity={(key, quantity) =>
              setSelections((current) => ({
                ...current,
                [key]: { checked: current[key]?.checked ?? false, quantity },
              }))
            }
          />
        ))
      )}

      {awardAllowed ? (
        <ProcurementSection title={t("procurement.rfq.action.award")}>
          <ProcurementField
            label={t("procurement.rfq.award.warehouse")}
            htmlFor="award-warehouse"
            required
          >
            {({ describedBy, invalid }) =>
              warehouseOptions.loading ? (
                <ProcurementLoadingState variant="inline" />
              ) : (
                <select
                  id="award-warehouse"
                  style={controlStyle(invalid)}
                  aria-describedby={describedBy}
                  value={warehouse}
                  onChange={(event) => setWarehouse(event.target.value)}
                >
                  <option value="">{t("procurement.common.none")}</option>
                  {(warehouseOptions.data?.results ?? []).map((row) => (
                    <option key={row.id} value={row.id}>
                      {warehouseLabel(row)}
                    </option>
                  ))}
                </select>
              )
            }
          </ProcurementField>

          {award.error !== null && !errors.isStale(award.error) ? (
            <ProcurementErrorState
              compact
              variant={errors.isBusinessRule(award.error) ? "businessRule" : "error"}
              message={errors.message(award.error)}
              requestId={errors.requestId(award.error)}
              requiredPermission={errors.requiredPermission(award.error)}
            />
          ) : null}

          <div className="row" style={{ gap: 8 }}>
            <button
              type="button"
              className="bh-btn bhp-focusable"
              disabled={award.loading || warehouse === "" || chosen.length === 0}
              onClick={() => void award.mutate({ warehouse, selections: chosen })}
              data-variant="primary"
            >
              {award.loading ? t("procurement.common.saving") : t("procurement.rfq.action.award")}
            </button>
          </div>
        </ProcurementSection>
      ) : null}

      {awardResult !== null ? (
        <ProcurementSection title={t("procurement.rfq.award.ordersCreated")} style={{ gap: 10 }}>
          <ul className="stack" style={{ margin: 0, padding: 0, listStyle: "none", gap: 6 }}>
            {awardResult.orders.map((order) => (
              <li key={order.id} className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                <Link
                  href={procurementRoutes.order(order.id)}
                  className="bhp-focusable"
                  style={{ fontWeight: 600 }}
                >
                  {order.number}
                </Link>
                <span className="muted" style={{ fontSize: 13 }}>
                  {`${t("procurement.orders.field.totalAmount")}: ${order.total_amount}`}
                </span>
              </li>
            ))}
          </ul>
        </ProcurementSection>
      ) : null}

      <ProcurementVersionConflictDialog
        error={award.error}
        onReload={() => {
          award.reset();
          rfq.reload();
          comparison.reload();
        }}
        onDismiss={award.reset}
      />
    </div>
  );
}

export default function ProcurementComparisonPage() {
  const params = useParams();
  const raw = params.rfqId;
  const rfqId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <ProcurementGuard>
      <ComparisonContent rfqId={rfqId} />
    </ProcurementGuard>
  );
}
