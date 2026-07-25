"use client";

// Рӯйхати воҳидҳо — саҳифабандии СЕРВЕРӢ (`page`/`page_size`), филтрҳо ва
// тартиб дар URL нигоҳ дошта мешаванд.
//
// ДИҚҚАТ: backend барои воҳидҳо танҳо филтрҳои дақиқро дастгирӣ мекунад
// (project/building/block/entrance/floor/unit_type/status/rooms/is_active).
// Масоҳат, нарх ва хусусиятҳо дар API филтр намешаванд, бинобар ин онҳо
// ҳамчун филтрҳои МАҲАЛЛӢ дар саҳифаи боршуда татбиқ мешаванд ва корбар дар
// бораи ин огоҳ карда мешавад — ҳеҷ параметри бемаънӣ ба сервер намеравад.

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { QueryParams } from "@buildhub/api-client";
import { formatDecimal, formatMoney, statusLabel } from "@buildhub/i18n";
import type { UnitFeatureDefinition, UnitFeatureValue, UnitListItem } from "@buildhub/types";
import { UNIT_STATUSES } from "@buildhub/types";
import Pagination from "../../components/Pagination";
import { useQueryState } from "../../components/unit/useQueryState";
import { compareDecimal, normalizeDecimalInput } from "../../components/unit/decimal";
import { useApiError } from "../../components/unit/useApiError";
import { useHierarchy } from "../../components/unit/useHierarchy";
import { useUnitLocale } from "../../components/unit/unitI18n";
import { LabeledField, StatusBadge } from "../../components/unit/ui";
import { saveSelection } from "../../components/unit/selection";

/** `ordering_fields` -и backend, ки дар ҷадвал сутун доранд. */
const SORTABLE = ["number", "floor_number", "position", "base_price"] as const;

const DEFAULTS = {
  page: 1,
  page_size: 25,
  search: "",
  ordering: "",
  project: "",
  building: "",
  block: "",
  entrance: "",
  floor: "",
  unit_type: "",
  status: "",
  rooms: "",
  is_active: "",
  include_archived: "",
  min_area: "",
  max_area: "",
  min_price: "",
  max_price: "",
  feature: "",
  feature_value: "",
};

type UnitsQuery = typeof DEFAULTS;

/** Филтрҳое, ки backend дар ҳақиқат дастгирӣ мекунад. */
function serverParams(query: UnitsQuery): QueryParams {
  return {
    page: query.page,
    page_size: query.page_size,
    search: query.search || undefined,
    ordering: query.ordering || undefined,
    project: query.project || undefined,
    building: query.building || undefined,
    block: query.block || undefined,
    entrance: query.entrance || undefined,
    floor: query.floor || undefined,
    unit_type: query.unit_type || undefined,
    status: query.status || undefined,
    rooms: query.rooms || undefined,
    is_active: query.is_active || undefined,
    include_archived: query.include_archived || undefined,
  };
}

function hasLocalFilters(query: UnitsQuery): boolean {
  return Boolean(
    query.min_area || query.max_area || query.min_price || query.max_price || query.feature
  );
}

function UnitsInner() {
  const { client, hasPermission } = useAuth();
  const { t, locale } = useUnitLocale();
  const { error, fail, setError } = useApiError();
  const [query, setQuery] = useQueryState<UnitsQuery>(DEFAULTS);

  const [rows, setRows] = useState<UnitListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [features, setFeatures] = useState<UnitFeatureDefinition[]>([]);
  const [featureValues, setFeatureValues] = useState<UnitFeatureValue[]>([]);
  const [featuresLoaded, setFeaturesLoaded] = useState(false);

  const hierarchy = useHierarchy(query.project, query.building);
  const canCreate = hasPermission("unit.create");
  const canBulkCreate = hasPermission("unit.bulk_create");
  const canBulkUpdate = hasPermission("unit.bulk_update");
  const canImport = hasPermission("unit_import.create");

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    client
      .units(serverParams(query))
      .then((page) => {
        setRows(page.results);
        setTotal(page.count);
      })
      .catch(fail)
      .finally(() => setLoading(false));
    // `query` объекти нав дар ҳар render аст — вобастагӣ ба майдонҳои он.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, JSON.stringify(serverParams(query))]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    client
      .unitFeatureDefinitions({ is_filterable: true, is_active: true, page_size: 200 })
      .then((page) => setFeatures(page.results))
      .catch(() => undefined);
  }, [client]);

  // Қиматҳои хусусият танҳо ҳангоми интихоби хусусият гирифта мешаванд.
  // Филтр то анҷоми боркунӣ татбиқ намешавад, вагарна ҷадвал лаҳзае холӣ мешуд.
  useEffect(() => {
    let alive = true;
    setFeaturesLoaded(false);
    if (!query.feature) {
      setFeatureValues([]);
      return () => {
        alive = false;
      };
    }
    const collect = async () => {
      const collected: UnitFeatureValue[] = [];
      for (let page = 1; page <= 5; page += 1) {
        const chunk = await client.unitFeatureValues({
          feature: query.feature,
          page,
          page_size: 200,
        });
        collected.push(...chunk.results);
        if (!chunk.next) break;
      }
      if (alive) {
        setFeatureValues(collected);
        setFeaturesLoaded(true);
      }
    };
    collect().catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [client, query.feature]);

  const featureByUnit = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of featureValues) {
      map.set(item.unit, item.value === null ? "" : String(item.value));
    }
    return map;
  }, [featureValues]);

  const visible = useMemo(() => {
    const minArea = normalizeDecimalInput(query.min_area);
    const maxArea = normalizeDecimalInput(query.max_area);
    const minPrice = normalizeDecimalInput(query.min_price);
    const maxPrice = normalizeDecimalInput(query.max_price);
    const wanted = query.feature_value.trim().toLowerCase();

    return rows.filter((row) => {
      if (minArea && (compareDecimal(row.total_area, minArea) ?? -1) < 0) return false;
      if (maxArea && (compareDecimal(row.total_area, maxArea) ?? 1) > 0) return false;
      const price = row.current_price ?? row.base_price;
      if (minPrice && (compareDecimal(price, minPrice) ?? -1) < 0) return false;
      if (maxPrice && (compareDecimal(price, maxPrice) ?? 1) > 0) return false;
      if (query.feature && featuresLoaded) {
        const value = featureByUnit.get(row.id);
        if (value === undefined) return false;
        if (wanted && value.toLowerCase() !== wanted) return false;
      }
      return true;
    });
  }, [rows, query, featureByUnit, featuresLoaded]);

  const hidden = rows.length - visible.length;
  const allChecked = visible.length > 0 && visible.every((row) => selected.includes(row.id));

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));

  const toggleAll = () =>
    setSelected((prev) => {
      const ids = visible.map((row) => row.id);
      if (ids.every((id) => prev.includes(id))) return prev.filter((id) => !ids.includes(id));
      return [...prev, ...ids.filter((id) => !prev.includes(id))];
    });

  const goBulkUpdate = () => saveSelection(selected);

  const sort = (field: string) => {
    const next = query.ordering === field ? `-${field}` : field;
    setQuery({ ordering: next, page: 1 });
  };

  const clearFilters = () => setQuery({ ...DEFAULTS });

  const importHref = query.building
    ? `/units/import?project=${query.project}&building=${query.building}`
    : "/units/import";

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>{t("nav.units")}</h1>
        <div className="row">
          <Link href="/units/chessboard">{t("units.list.chessboard")}</Link>
          {canImport && <Link href={importHref}>{t("units.list.import")}</Link>}
          {canBulkCreate && <Link href="/units/bulk-create">{t("units.list.bulkCreate")}</Link>}
          {canBulkUpdate && (
            <Link href="/units/bulk-update" onClick={goBulkUpdate}>
              {t("units.list.bulkUpdate")}
            </Link>
          )}
          {canCreate && (
            <Link href="/units/new">
              <button type="button">{t("units.list.newUnit")}</button>
            </Link>
          )}
        </div>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="row" style={{ alignItems: "flex-start" }}>
        <LabeledField label={t("common.search")} htmlFor="bh-search">
          <input
            id="bh-search"
            value={query.search}
            onChange={(e) => setQuery({ search: e.target.value, page: 1 })}
          />
        </LabeledField>
        <LabeledField label={t("field.project")} htmlFor="bh-project">
          <select
            id="bh-project"
            value={query.project}
            onChange={(e) =>
              setQuery({
                project: e.target.value,
                building: "",
                block: "",
                entrance: "",
                floor: "",
                page: 1,
              })
            }
          >
            <option value="">{t("common.all")}</option>
            {hierarchy.projects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </LabeledField>
        <LabeledField label={t("field.building")} htmlFor="bh-building">
          <select
            id="bh-building"
            value={query.building}
            disabled={!query.project}
            onChange={(e) =>
              setQuery({
                building: e.target.value,
                block: "",
                entrance: "",
                floor: "",
                page: 1,
              })
            }
          >
            <option value="">{t("common.all")}</option>
            {hierarchy.buildings.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </LabeledField>
        <LabeledField label={t("field.block")} htmlFor="bh-block">
          <select
            id="bh-block"
            value={query.block}
            disabled={!query.building}
            onChange={(e) => setQuery({ block: e.target.value, page: 1 })}
          >
            <option value="">{t("common.all")}</option>
            {hierarchy.blocks.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </LabeledField>
        <LabeledField label={t("field.entrance")} htmlFor="bh-entrance">
          <select
            id="bh-entrance"
            value={query.entrance}
            disabled={!query.building}
            onChange={(e) => setQuery({ entrance: e.target.value, page: 1 })}
          >
            <option value="">{t("common.all")}</option>
            {hierarchy.entrances.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </LabeledField>
        <LabeledField label={t("field.floor")} htmlFor="bh-floor">
          <select
            id="bh-floor"
            value={query.floor}
            disabled={!query.building}
            onChange={(e) => setQuery({ floor: e.target.value, page: 1 })}
          >
            <option value="">{t("common.all")}</option>
            {hierarchy.floors.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label || item.number}
              </option>
            ))}
          </select>
        </LabeledField>
        <LabeledField label={t("field.unitType")} htmlFor="bh-unit-type-filter">
          <select
            id="bh-unit-type-filter"
            value={query.unit_type}
            onChange={(e) => setQuery({ unit_type: e.target.value, page: 1 })}
          >
            <option value="">{t("common.all")}</option>
            {hierarchy.unitTypes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </LabeledField>
        <LabeledField label={t("field.status")} htmlFor="bh-status">
          <select
            id="bh-status"
            value={query.status}
            onChange={(e) => setQuery({ status: e.target.value, page: 1 })}
          >
            <option value="">{t("common.all")}</option>
            {UNIT_STATUSES.map((item) => (
              <option key={item} value={item}>
                {statusLabel(locale, item)}
              </option>
            ))}
          </select>
        </LabeledField>
        <LabeledField label={t("field.rooms")} htmlFor="bh-rooms">
          <input
            id="bh-rooms"
            value={query.rooms}
            inputMode="numeric"
            onChange={(e) => setQuery({ rooms: e.target.value, page: 1 })}
          />
        </LabeledField>
        <LabeledField label={t("field.isActive")} htmlFor="bh-active">
          <select
            id="bh-active"
            value={query.is_active}
            onChange={(e) => setQuery({ is_active: e.target.value, page: 1 })}
          >
            <option value="">{t("common.all")}</option>
            <option value="true">{t("common.yes")}</option>
            <option value="false">{t("common.no")}</option>
          </select>
        </LabeledField>
        <LabeledField label={t("units.list.includeArchived")} htmlFor="bh-archived">
          <select
            id="bh-archived"
            value={query.include_archived}
            onChange={(e) => setQuery({ include_archived: e.target.value, page: 1 })}
          >
            <option value="">{t("common.no")}</option>
            <option value="true">{t("common.yes")}</option>
          </select>
        </LabeledField>
      </div>

      <details>
        <summary className="muted">{t("units.list.localFilters")}</summary>
        <p className="muted" style={{ fontSize: 12 }}>
          {t("units.list.localFiltersHint")}
        </p>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <LabeledField label={t("units.list.minArea")} htmlFor="bh-min-area">
            <input
              id="bh-min-area"
              value={query.min_area}
              inputMode="decimal"
              onChange={(e) => setQuery({ min_area: e.target.value })}
            />
          </LabeledField>
          <LabeledField label={t("units.list.maxArea")} htmlFor="bh-max-area">
            <input
              id="bh-max-area"
              value={query.max_area}
              inputMode="decimal"
              onChange={(e) => setQuery({ max_area: e.target.value })}
            />
          </LabeledField>
          <LabeledField label={t("units.list.minPrice")} htmlFor="bh-min-price">
            <input
              id="bh-min-price"
              value={query.min_price}
              inputMode="decimal"
              onChange={(e) => setQuery({ min_price: e.target.value })}
            />
          </LabeledField>
          <LabeledField label={t("units.list.maxPrice")} htmlFor="bh-max-price">
            <input
              id="bh-max-price"
              value={query.max_price}
              inputMode="decimal"
              onChange={(e) => setQuery({ max_price: e.target.value })}
            />
          </LabeledField>
          <LabeledField label={t("units.list.feature")} htmlFor="bh-feature">
            <select
              id="bh-feature"
              value={query.feature}
              onChange={(e) => setQuery({ feature: e.target.value, feature_value: "" })}
            >
              <option value="">{t("common.all")}</option>
              {features.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </LabeledField>
          <LabeledField
            label={t("units.list.featureValue")}
            htmlFor="bh-feature-value"
            hint={t("units.list.anyValue")}
          >
            <input
              id="bh-feature-value"
              value={query.feature_value}
              disabled={!query.feature}
              onChange={(e) => setQuery({ feature_value: e.target.value })}
            />
          </LabeledField>
        </div>
      </details>

      <div className="row">
        <button type="button" onClick={clearFilters}>
          {t("common.clear")}
        </button>
        <button type="button" onClick={load} disabled={loading}>
          {t("common.refresh")}
        </button>
        <span className="muted">{t("units.list.sortHint")}</span>
        {selected.length > 0 && (
          <>
            <span className="muted">
              {t("units.list.selected")}: {selected.length}
            </span>
            <button type="button" onClick={() => setSelected([])}>
              {t("units.list.clearSelection")}
            </button>
          </>
        )}
        {hasLocalFilters(query) && hidden > 0 && (
          <span className="muted">
            {t("units.list.hiddenLocally")}: {hidden}
          </span>
        )}
      </div>

      {loading ? (
        <div>{t("common.loading")}</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th style={{ width: 32 }}>
                <input
                  type="checkbox"
                  aria-label={t("units.list.selectAll")}
                  checked={allChecked}
                  onChange={toggleAll}
                  style={{ width: 16 }}
                />
              </th>
              <SortHeader field="number" label={t("field.number")} ordering={query.ordering} onSort={sort} />
              <th>{t("field.label")}</th>
              <SortHeader
                field="floor_number"
                label={t("field.floorNumber")}
                ordering={query.ordering}
                onSort={sort}
              />
              <SortHeader
                field="position"
                label={t("field.position")}
                ordering={query.ordering}
                onSort={sort}
              />
              <th>{t("field.status")}</th>
              <th>{t("field.rooms")}</th>
              <th>{t("field.totalArea")}</th>
              <SortHeader
                field="base_price"
                label={t("field.basePrice")}
                ordering={query.ordering}
                onSort={sort}
              />
              <th>{t("field.currentPrice")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.id}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={row.number}
                    checked={selected.includes(row.id)}
                    onChange={() => toggle(row.id)}
                    style={{ width: 16 }}
                  />
                </td>
                <td>
                  <Link href={`/units/${row.id}`}>{row.number}</Link>
                </td>
                <td>{row.label || t("units.common.notSet")}</td>
                <td>{row.floor_number ?? t("units.common.notSet")}</td>
                <td>{row.position}</td>
                <td>
                  <StatusBadge status={row.status} />
                </td>
                <td>{row.rooms}</td>
                <td>{formatDecimal(locale, row.total_area, 2)}</td>
                <td>{formatMoney(locale, row.base_price, row.currency)}</td>
                <td>{formatMoney(locale, row.current_price, row.currency)}</td>
                <td>
                  <Link href={`/units/${row.id}`}>{t("common.view")}</Link>
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={11} className="muted">
                  {t("common.noResults")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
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

interface SortHeaderProps {
  field: (typeof SORTABLE)[number];
  label: string;
  ordering: string;
  onSort: (field: string) => void;
}

function SortHeader({ field, label, ordering, onSort }: SortHeaderProps) {
  const marker = ordering === field ? " ↑" : ordering === `-${field}` ? " ↓" : "";
  return (
    <th>
      <button
        type="button"
        onClick={() => onSort(field)}
        style={{ border: "none", background: "none", padding: 0, cursor: "pointer" }}
      >
        {label}
        {marker}
      </button>
    </th>
  );
}

export default function UnitsPage() {
  return (
    <Suspense fallback={<div />}>
      <UnitsInner />
    </Suspense>
  );
}
