"use client";

// Тағйири оммавӣ: доира (интихоб ё филтрҳо) -> амал -> ПЕШНАМОИШ -> тасдиқ.
//
// Рӯйхати амалҳо ва филтрҳо айнан ба он чизе мувофиқ аст, ки backend дар
// `bulk.py` иҷозат медиҳад (`_ALLOWED_CHANGE_KEYS`, `_FILTER_MAP`) — фиристодани
// майдони дигар хатои валидатсия медиҳад.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { IconBack } from "@buildhub/ui";
import { useInventoryStyles } from "../../../components/coreStyles";
import { PageHeader } from "../../projects/_shared/state";
import { statusLabel } from "@buildhub/i18n";
import type { BulkUpdateBody, BulkUpdateResult } from "@buildhub/types";
import { UNIT_STATUSES } from "@buildhub/types";
import { normalizeDecimalInput, normalizeIntegerInput } from "../../../components/unit/decimal";
import { readSelection } from "../../../components/unit/selection";
import { useApiError } from "../../../components/unit/useApiError";
import { useHierarchy } from "../../../components/unit/useHierarchy";
import { useUnitLocale } from "../../../components/unit/unitI18n";
import { Card, ErrorBanner, LabeledField, Section } from "../../../components/unit/ui";

/** Амалҳои иҷозатдодаи backend (`_ALLOWED_CHANGE_KEYS` бе `reason`). */
const OPERATIONS = [
  { key: "status", label: "field.status", kind: "status" },
  { key: "base_price", label: "field.basePrice", kind: "decimal" },
  { key: "price_per_m2", label: "field.pricePerM2", kind: "decimal" },
  { key: "discount_percent", label: "field.discountValue", kind: "decimal" },
  { key: "is_active", label: "field.isActive", kind: "boolean" },
  { key: "sort_order", label: "field.sortOrder", kind: "integer" },
] as const;

type OperationKey = (typeof OPERATIONS)[number]["key"];

export default function BulkUpdatePage() {
  const { client, hasPermission } = useAuth();
  const { t, locale } = useUnitLocale();
  useInventoryStyles();
  const { error, setError, fail } = useApiError();

  const [selection, setSelection] = useState<string[]>([]);
  const [scope, setScope] = useState<"selection" | "filters">("filters");
  const [projectId, setProjectId] = useState("");
  const [buildingId, setBuildingId] = useState("");
  const [blockId, setBlockId] = useState("");
  const [entranceId, setEntranceId] = useState("");
  const [floorId, setFloorId] = useState("");
  const [status, setStatus] = useState("");
  const [rooms, setRooms] = useState("");
  const [operation, setOperation] = useState<OperationKey | "">("");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<BulkUpdateResult | null>(null);
  const [committed, setCommitted] = useState<BulkUpdateResult | null>(null);
  const [busy, setBusy] = useState(false);

  const hierarchy = useHierarchy(projectId, buildingId);

  useEffect(() => {
    const stored = readSelection();
    setSelection(stored);
    if (stored.length > 0) setScope("selection");
  }, []);

  const selectedOperation = useMemo(
    () => OPERATIONS.find((item) => item.key === operation) ?? null,
    [operation]
  );

  const buildBody = (mode: "preview" | "commit"): BulkUpdateBody | string => {
    if (!selectedOperation) return t("units.bulkUpdate.pickOperation");

    const changes: Record<string, unknown> = {};
    if (selectedOperation.kind === "status") {
      if (!value) return t("units.bulkUpdate.pickOperation");
      changes.status = value;
    } else if (selectedOperation.kind === "boolean") {
      changes[selectedOperation.key] = value === "1";
    } else if (selectedOperation.kind === "integer") {
      const parsed = normalizeIntegerInput(value);
      if (parsed === undefined || parsed === null) return t("error.validation_error");
      changes[selectedOperation.key] = parsed;
    } else {
      const parsed = normalizeDecimalInput(value);
      if (parsed === undefined || parsed === null) return t("error.invalid_price");
      changes[selectedOperation.key] = parsed;
    }
    if (reason.trim()) changes.reason = reason.trim();

    if (scope === "selection") {
      if (selection.length === 0) return t("units.bulkUpdate.selectionEmpty");
      return { mode, unit_ids: selection, changes };
    }

    const filters: Record<string, string | number | boolean> = {};
    if (buildingId) filters.building = buildingId;
    if (blockId) filters.block = blockId;
    if (entranceId) filters.entrance = entranceId;
    if (floorId) filters.floor = floorId;
    if (status) filters.status = status;
    const parsedRooms = normalizeIntegerInput(rooms);
    if (parsedRooms === undefined) return t("error.validation_error");
    if (parsedRooms !== null) filters.rooms = parsedRooms;
    if (Object.keys(filters).length === 0) return t("error.validation_error");
    return { mode, filters, changes };
  };

  const run = async (mode: "preview" | "commit") => {
    if (busy) return;
    const body = buildBody(mode);
    if (typeof body === "string") {
      setError(body);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await client.bulkUpdateUnits(body);
      if (mode === "commit") setCommitted(result);
      else {
        setPreview(result);
        setCommitted(null);
      }
    } catch (raised) {
      fail(raised);
    } finally {
      setBusy(false);
    }
  };

  if (!hasPermission("unit.bulk_update")) {
    return <ErrorBanner message={t("error.permission_denied")} />;
  }

  return (
    <div className="stack">
      <PageHeader
        title={t("dialog.bulkUpdateTitle")}
        breadcrumbs={[{ href: "/units", label: t("nav.units") }]}
      >
        <Link href="/units" className="bh-btn" data-variant="ghost">
          <IconBack size={16} />
          {t("units.common.backToList")}
        </Link>
      </PageHeader>

      <ErrorBanner message={error} />

      <Section title={t("units.bulkUpdate.scope")}>
        <div className="bhinv-tabs" role="tablist">
          <button
            type="button"
            className="bhinv-tab" role="tab"
            aria-selected={scope === "selection"}
            disabled={scope === "selection"}
            onClick={() => setScope("selection")}
          >
            {t("units.bulkUpdate.bySelection")}
          </button>
          <button type="button" className="bhinv-tab" role="tab" aria-selected={scope === "filters"} disabled={scope === "filters"} onClick={() => setScope("filters")}>
            {t("units.bulkUpdate.byFilters")}
          </button>
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("units.bulkUpdate.selectionCount")}: {selection.length}
        </p>

        {scope === "selection" && selection.length === 0 && (
          <p className="error">{t("units.bulkUpdate.selectionEmpty")}</p>
        )}

        {scope === "filters" && (
          <div className="bhinv-form-grid">
            <LabeledField label={t("field.project")} htmlFor="bh-bu-project">
              <select
                id="bh-bu-project"
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setBuildingId("");
                  setBlockId("");
                  setEntranceId("");
                  setFloorId("");
                }}
              >
                <option value="">{t("common.select")}</option>
                {hierarchy.projects.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </LabeledField>
            <LabeledField label={t("field.building")} htmlFor="bh-bu-building">
              <select
                id="bh-bu-building"
                value={buildingId}
                disabled={!projectId}
                onChange={(e) => {
                  setBuildingId(e.target.value);
                  setBlockId("");
                  setEntranceId("");
                  setFloorId("");
                }}
              >
                <option value="">{t("common.select")}</option>
                {hierarchy.buildings.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </LabeledField>
            <LabeledField label={t("field.block")} htmlFor="bh-bu-block">
              <select
                id="bh-bu-block"
                value={blockId}
                disabled={!buildingId}
                onChange={(e) => setBlockId(e.target.value)}
              >
                <option value="">{t("common.all")}</option>
                {hierarchy.blocks.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </LabeledField>
            <LabeledField label={t("field.entrance")} htmlFor="bh-bu-entrance">
              <select
                id="bh-bu-entrance"
                value={entranceId}
                disabled={!buildingId}
                onChange={(e) => setEntranceId(e.target.value)}
              >
                <option value="">{t("common.all")}</option>
                {hierarchy.entrances.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </LabeledField>
            <LabeledField label={t("field.floor")} htmlFor="bh-bu-floor">
              <select
                id="bh-bu-floor"
                value={floorId}
                disabled={!buildingId}
                onChange={(e) => setFloorId(e.target.value)}
              >
                <option value="">{t("common.all")}</option>
                {hierarchy.floors.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label || item.number}
                  </option>
                ))}
              </select>
            </LabeledField>
            <LabeledField label={t("field.status")} htmlFor="bh-bu-status">
              <select id="bh-bu-status" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">{t("common.all")}</option>
                {UNIT_STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {statusLabel(locale, item)}
                  </option>
                ))}
              </select>
            </LabeledField>
            <LabeledField label={t("field.rooms")} htmlFor="bh-bu-rooms">
              <input
                id="bh-bu-rooms"
                value={rooms}
                inputMode="numeric"
                onChange={(e) => setRooms(e.target.value)}
              />
            </LabeledField>
          </div>
        )}
      </Section>

      <Section title={t("units.bulkUpdate.operation")}>
        <div className="bhinv-form-grid">
          <LabeledField label={t("units.bulkUpdate.operation")} htmlFor="bh-bu-op">
            <select
              id="bh-bu-op"
              value={operation}
              onChange={(e) => {
                setOperation(e.target.value as OperationKey | "");
                setValue("");
              }}
            >
              <option value="">{t("units.bulkUpdate.pickOperation")}</option>
              {OPERATIONS.map((item) => (
                <option key={item.key} value={item.key}>
                  {t(item.label)}
                </option>
              ))}
            </select>
          </LabeledField>
          <LabeledField label={t("field.value")} htmlFor="bh-bu-value">
            {selectedOperation?.kind === "status" ? (
              <select id="bh-bu-value" value={value} onChange={(e) => setValue(e.target.value)}>
                <option value="">{t("common.select")}</option>
                {UNIT_STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {statusLabel(locale, item)}
                  </option>
                ))}
              </select>
            ) : selectedOperation?.kind === "boolean" ? (
              <select id="bh-bu-value" value={value} onChange={(e) => setValue(e.target.value)}>
                <option value="0">{t("common.no")}</option>
                <option value="1">{t("common.yes")}</option>
              </select>
            ) : (
              <input
                id="bh-bu-value"
                value={value}
                disabled={!selectedOperation}
                inputMode={selectedOperation?.kind === "integer" ? "numeric" : "decimal"}
                onChange={(e) => setValue(e.target.value)}
              />
            )}
          </LabeledField>
          <LabeledField label={t("dialog.reasonLabel")} htmlFor="bh-bu-reason">
            <input
              id="bh-bu-reason"
              value={reason}
              maxLength={255}
              onChange={(e) => setReason(e.target.value)}
            />
          </LabeledField>
        </div>
      </Section>

      <div className="row">
        <button type="button" className="bh-btn" data-variant="secondary" onClick={() => void run("preview")} disabled={busy}>
          {t("common.preview")}
        </button>
        <button
          type="button"
          className="bh-btn"
          data-variant="primary"
          onClick={() => void run("commit")}
          disabled={busy || !preview || !preview.valid}
        >
          {t("common.confirm")}
        </button>
      </div>

      {preview && (
        <Section title={t("common.preview")}>
          <div className="cards">
            <Card k={t("units.bulkUpdate.matched")} v={String(preview.matched)} />
            <Card k={t("units.bulkUpdate.invalidRows")} v={String(preview.errors.length)} />
          </div>
          {preview.errors.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t("field.number")}</th>
                    <th>{t("units.history.from")}</th>
                    <th>{t("units.history.to")}</th>
                    <th>{t("units.common.errors")}</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.errors.slice(0, 100).map((item) => (
                    <tr key={item.id}>
                      <td>
                        <Link href={`/units/${item.id}`}>{item.id.slice(0, 8)}</Link>
                      </td>
                      <td>{statusLabel(locale, item.from)}</td>
                      <td>{statusLabel(locale, item.to)}</td>
                      <td className="error">{t(`error.${item.error}`)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      )}

      {committed && (
        <Section title={t("units.bulkUpdate.updated")}>
          <div className="cards">
            <Card k={t("units.bulkUpdate.updated")} v={String(committed.updated)} />
          </div>
          <p>{t("success.bulkUpdated")}</p>
          <Link href="/units">{t("units.common.backToList")}</Link>
        </Section>
      )}
    </div>
  );
}
