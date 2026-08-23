"use client";

// Таърихи ҳолат ва нарх — ҳарду саҳифабандии серверӣ доранд
// (`/units/{id}/status-history/` ва `/units/{id}/price-history/`).

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { IconBack } from "@buildhub/ui";
import { useCoreSharedStyles, useInventoryStyles } from "../../../../components/coreStyles";
import { PageHeader } from "../../../projects/_shared/state";
import { formatDateTime, formatMoney, statusLabel } from "@buildhub/i18n";
import type { UnitPriceHistory, UnitStatusHistory } from "@buildhub/types";
import Pagination from "../../../../components/Pagination";
import { useQueryState } from "../../../../components/unit/useQueryState";
import { useApiError } from "../../../../components/unit/useApiError";
import { useRouteId } from "../../../../components/unit/useRouteId";
import { useUnitLocale } from "../../../../components/unit/unitI18n";
import { ErrorBanner, LoadingBlock } from "../../../../components/unit/ui";

const DEFAULTS = { tab: "status", page: 1, page_size: 25 };

function HistoryInner() {
  const unitId = useRouteId("unitId");
  const { client } = useAuth();
  const { t, locale } = useUnitLocale();
  useCoreSharedStyles();
  useInventoryStyles();
  const { error, fail, setError } = useApiError();
  const [query, setQuery] = useQueryState<typeof DEFAULTS>(DEFAULTS);

  const [statusRows, setStatusRows] = useState<UnitStatusHistory[]>([]);
  const [priceRows, setPriceRows] = useState<UnitPriceHistory[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [currency, setCurrency] = useState("");

  const isStatus = query.tab !== "price";

  const load = useCallback(() => {
    if (!unitId) return;
    setLoading(true);
    setError(null);
    const params = { page: query.page, page_size: query.page_size };
    const request = isStatus
      ? client.unitStatusHistory(unitId, params).then((page) => {
          setStatusRows(page.results);
          setTotal(page.count);
        })
      : client.unitPriceHistory(unitId, params).then((page) => {
          setPriceRows(page.results);
          setTotal(page.count);
        });
    request.catch(fail).finally(() => setLoading(false));
  }, [client, unitId, isStatus, query.page, query.page_size, fail, setError]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!unitId) return;
    client
      .unit(unitId)
      .then((unit) => setCurrency(unit.currency))
      .catch(() => undefined);
  }, [client, unitId]);

  const dash = t("units.common.notSet");
  const money = (value: string | null) => (value ? formatMoney(locale, value, currency) : dash);

  return (
    <div className="stack">
      <PageHeader
        title={t("nav.history")}
        breadcrumbs={[
          { href: "/units", label: t("nav.units") },
          { href: `/units/${unitId}`, label: t("common.details") },
        ]}
      >
        <Link href={`/units/${unitId}`} className="bh-btn" data-variant="ghost">
          <IconBack size={16} />
          {t("common.back")}
        </Link>
      </PageHeader>

      <div className="bhinv-tabs" role="tablist">
        <button
          type="button"
          className="bhinv-tab" role="tab"
          aria-selected={isStatus}
          disabled={isStatus}
          onClick={() => setQuery({ tab: "status", page: 1 })}
        >
          {t("units.history.statusTab")}
        </button>
        <button
          type="button"
          className="bhinv-tab" role="tab"
          aria-selected={!isStatus}
          disabled={!isStatus}
          onClick={() => setQuery({ tab: "price", page: 1 })}
        >
          {t("units.history.priceTab")}
        </button>
      </div>

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingBlock />
      ) : isStatus ? (
        <div className="bhcore-table-wrap">
          <table className="bhcore-table">
            <thead>
              <tr>
                <th>{t("field.createdAt")}</th>
                <th>{t("units.history.from")}</th>
                <th>{t("units.history.to")}</th>
                <th>{t("field.reason")}</th>
                <th>{t("units.history.source")}</th>
                <th>{t("units.history.actor")}</th>
                <th>{t("units.history.versionBefore")}</th>
                <th>{t("units.history.versionAfter")}</th>
              </tr>
            </thead>
            <tbody>
              {statusRows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("field.createdAt")}
                    </span>
                    {formatDateTime(locale, row.created_at)}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("units.history.from")}
                    </span>
                    {row.from_status ? statusLabel(locale, row.from_status) : dash}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("units.history.to")}
                    </span>
                    {statusLabel(locale, row.to_status)}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("field.reason")}
                    </span>
                    {row.reason || dash}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("units.history.source")}
                    </span>
                    {t(`source.${row.source}`)}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("units.history.actor")}
                    </span>
                    {row.actor_role || row.changed_by || dash}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("units.history.versionBefore")}
                    </span>
                    {row.version_before ?? dash}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("units.history.versionAfter")}
                    </span>
                    {row.version_after ?? dash}</td>
                </tr>
              ))}
              {statusRows.length === 0 && (
                <tr>
                  <td colSpan={8} className="muted">
                    {t("common.empty")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bhcore-table-wrap">
          <table className="bhcore-table">
            <thead>
              <tr>
                <th>{t("field.createdAt")}</th>
                <th>{t("field.basePrice")}</th>
                <th>{t("field.discountType")}</th>
                <th>{t("field.discountAmount")}</th>
                <th>{t("field.finalPrice")}</th>
                <th>{t("field.reason")}</th>
                <th>{t("units.history.source")}</th>
                <th>{t("units.history.actor")}</th>
                <th>{t("units.history.versionBefore")}</th>
                <th>{t("units.history.versionAfter")}</th>
              </tr>
            </thead>
            <tbody>
              {priceRows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("field.createdAt")}
                    </span>
                    {formatDateTime(locale, row.created_at)}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("field.basePrice")}
                    </span>
                    
                    {money(row.old_base_price)} → {money(row.new_base_price)}
                  </td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("field.discountType")}
                    </span>
                    
                    {t(`discount.${row.old_discount_type || "none"}`)} →{" "}
                    {t(`discount.${row.new_discount_type || "none"}`)}
                  </td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("field.discountAmount")}
                    </span>
                    
                    {money(row.old_discount_amount)} → {money(row.new_discount_amount)}
                  </td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("field.finalPrice")}
                    </span>
                    
                    {money(row.old_final_price)} → {money(row.new_final_price)}
                  </td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("field.reason")}
                    </span>
                    {row.reason || dash}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("units.history.source")}
                    </span>
                    {t(`source.${row.source}`)}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("units.history.actor")}
                    </span>
                    {row.actor_role || row.changed_by || dash}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("units.history.versionBefore")}
                    </span>
                    {row.version_before ?? dash}</td>
                  <td>
                    <span className="bhcore-cell-label" aria-hidden="true">
                      {t("units.history.versionAfter")}
                    </span>
                    {row.version_after ?? dash}</td>
                </tr>
              ))}
              {priceRows.length === 0 && (
                <tr>
                  <td colSpan={10} className="muted">
                    {t("common.empty")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Pagination
        page={query.page}
        pageSize={query.page_size}
        count={total}
        onPageChange={(page) => setQuery({ page })}
        onPageSizeChange={(size) => setQuery({ page_size: size, page: 1 })}
      />
    </div>
  );
}

export default function UnitHistoryPage() {
  return (
    <Suspense fallback={<div />}>
      <HistoryInner />
    </Suspense>
  );
}
