"use client";

// Рӯйхати воҳидҳо — саҳифабандии СЕРВЕРӢ (`page`/`page_size`), филтрҳо ва
// тартиб дар URL нигоҳ дошта мешаванд.
//
// Ҳамаи филтрҳои `UnitFilter`-и backend аз ин ҷо мераванд: масоҳат, нарх,
// ороиш, манзара, нишонаҳо, санаи дастрасӣ ва мӯҳлати гузаштаи захира. Танҳо
// хусусиятҳои иловагӣ (`unit-feature-values`) филтри API надоранд — онҳо
// ҳамчун филтри МАҲАЛЛӢ дар саҳифаи боршуда татбиқ мешаванд ва корбар дар
// бораи ин огоҳ карда мешавад.

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  formatDate,
  formatDateTime,
  formatDecimal,
  formatMoney,
  statusLabel,
} from "@buildhub/i18n";
import type {
  Building,
  FinishingType,
  UnitCondition,
  UnitFeatureDefinition,
  UnitFeatureValue,
  UnitListFilters,
  UnitListItem,
  UnitOrdering,
  ViewType,
} from "@buildhub/types";
import {
  FINISHING_TYPES,
  UNIT_CONDITIONS,
  UNIT_STATUSES,
  VIEW_TYPES,
} from "@buildhub/types";
import {
  Button,
  IconAdd,
  IconDown,
  IconFilter,
  IconGrid,
  IconRefresh,
  IconUp,
  IconUpload,
  bhColors,
  bhRadius,
} from "@buildhub/ui";
import Pagination from "../../components/Pagination";
import { useCoreSharedStyles, useInventoryStyles } from "../../components/coreStyles";
import { PageHeader } from "../projects/_shared/state";
import { useQueryState } from "../../components/unit/useQueryState";
import { useApiError } from "../../components/unit/useApiError";
import { useHierarchy } from "../../components/unit/useHierarchy";
import { useUnitLocale } from "../../components/unit/unitI18n";
import { ErrorBanner, LabeledField, LoadingBlock, StatusBadge } from "../../components/unit/ui";
import { saveSelection } from "../../components/unit/selection";
// Панели амали оммавии каталог (Phase 4.5). Бе интихоб ё бе иҷозат `null`
// render мекунад, бинобар ин рӯйхат бе он ҳамон тавре мемонад, ки буд.
import { UnitPublicBulkPanel } from "../../features/unit-public";

/** `ordering_fields` -и backend, ки дар ҷадвал сутун доранд. */
const SORTABLE = ["number", "floor_number", "total_area", "final_price"] as const;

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
  bedrooms: "",
  internal_code: "",
  finishing_type: "",
  condition: "",
  view_type: "",
  is_featured: "",
  is_public: "",
  is_active: "",
  include_archived: "",
  min_area: "",
  max_area: "",
  min_price: "",
  max_price: "",
  availability_date_after: "",
  availability_date_before: "",
  reservation_expired: "",
  feature: "",
  feature_value: "",
};

type UnitsQuery = typeof DEFAULTS;

/** `"true"`/`"false"` -> boolean; ҳар чизи дигар = филтр гузошта нашуд. */
function boolFilter(raw: string): boolean | undefined {
  if (raw === "true") return true;
  if (raw === "false") return false;
  return undefined;
}

/** Адади бутуни мусбат ё `undefined` (сатри нодуруст ба сервер намеравад). */
function intFilter(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === "" || !/^\d+$/.test(trimmed)) return undefined;
  return Number(trimmed);
}

/** Сатри Decimal ё `undefined` — қимати нодуруст ба сервер намеравад. */
function decimalFilter(raw: string): string | undefined {
  const trimmed = raw.trim().replace(",", ".");
  if (trimmed === "" || !/^\d+(\.\d+)?$/.test(trimmed)) return undefined;
  return trimmed;
}

/**
 * Филтрҳои ТИПНОК барои `GET /units/`.
 *
 * Ҳар калид маҳз ҳамонест, ки `UnitFilter` дар backend қабул мекунад —
 * калиди бегона ҳанӯз дар вақти компилятсия хато медиҳад.
 */
function serverFilters(query: UnitsQuery): UnitListFilters {
  const filters: UnitListFilters = { page: query.page, page_size: query.page_size };

  if (query.search) filters.search = query.search;
  if (query.ordering) filters.ordering = query.ordering as UnitOrdering;
  if (query.project) filters.project = query.project;
  if (query.building) filters.building = query.building;
  if (query.block) filters.block = query.block;
  if (query.entrance) filters.entrance = query.entrance;
  if (query.floor) filters.floor = query.floor;
  if (query.unit_type) filters.unit_type = query.unit_type;
  if (query.status) filters.status = query.status as UnitListFilters["status"];
  if (query.internal_code) filters.internal_code = query.internal_code;
  if (query.finishing_type) filters.finishing_type = query.finishing_type as FinishingType;
  if (query.condition) filters.condition = query.condition as UnitCondition;
  if (query.view_type) filters.view_type = query.view_type as ViewType;

  const rooms = intFilter(query.rooms);
  if (rooms !== undefined) filters.rooms = rooms;
  const bedrooms = intFilter(query.bedrooms);
  if (bedrooms !== undefined) filters.bedrooms = bedrooms;

  const minArea = decimalFilter(query.min_area);
  if (minArea !== undefined) filters.min_area = minArea;
  const maxArea = decimalFilter(query.max_area);
  if (maxArea !== undefined) filters.max_area = maxArea;
  const minPrice = decimalFilter(query.min_price);
  if (minPrice !== undefined) filters.min_price = minPrice;
  const maxPrice = decimalFilter(query.max_price);
  if (maxPrice !== undefined) filters.max_price = maxPrice;

  if (query.availability_date_after) filters.availability_date_after = query.availability_date_after;
  if (query.availability_date_before) {
    filters.availability_date_before = query.availability_date_before;
  }

  const featured = boolFilter(query.is_featured);
  if (featured !== undefined) filters.is_featured = featured;
  const isPublic = boolFilter(query.is_public);
  if (isPublic !== undefined) filters.is_public = isPublic;
  const active = boolFilter(query.is_active);
  if (active !== undefined) filters.is_active = active;
  const expired = boolFilter(query.reservation_expired);
  if (expired !== undefined) filters.reservation_expired = expired;
  const archived = boolFilter(query.include_archived);
  if (archived !== undefined) filters.include_archived = archived;

  return filters;
}

function UnitsInner() {
  const { client, hasPermission } = useAuth();
  const { t, locale } = useUnitLocale();
  const { error, fail, setError } = useApiError();
  const [query, setQuery] = useQueryState<UnitsQuery>(DEFAULTS);
  useCoreSharedStyles();
  useInventoryStyles();

  const [rows, setRows] = useState<UnitListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [features, setFeatures] = useState<UnitFeatureDefinition[]>([]);
  const [featureValues, setFeatureValues] = useState<UnitFeatureValue[]>([]);
  const [featuresLoaded, setFeaturesLoaded] = useState(false);
  const [allBuildings, setAllBuildings] = useState<Building[]>([]);

  // Панели «Филтрҳои иловагӣ» дар `<details>` аст ва бе JS кушода мешавад,
  // бинобар ин майдонҳои он пеш аз hydration ҳам намоён ва пуршавандаанд —
  // вале `onChange` ҳанӯз пайваст нашудааст ва воридкарда бе таъсир мемонад.
  // Ин аломат ба автоматика имкон медиҳад лаҳзаи омодагиро дақиқ интизор шавад.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const hierarchy = useHierarchy(query.project, query.building);
  const canCreate = hasPermission("unit.create");
  const canBulkCreate = hasPermission("unit.bulk_create");
  const canBulkUpdate = hasPermission("unit.bulk_update");
  const canImport = hasPermission("unit_import.create");

  // Рақами дархости охирин. Ҷавобҳо метавонанд БЕТАРТИБ баргарданд: агар
  // корбар филтрро зуд иваз кунад, дархости кӯҳнаи вазнин метавонад дертар аз
  // дархости нав ҷавоб диҳад ва натиҷаи дурустро бишӯяд — ҷадвал маълумоти ба
  // филтр номувофиқ нишон медод. Танҳо ҷавоби дархости ОХИРИН қабул мешавад.
  const requestSeq = useRef(0);

  const load = useCallback(() => {
    const seq = requestSeq.current + 1;
    requestSeq.current = seq;
    setLoading(true);
    setError(null);
    client
      .listUnits(serverFilters(query))
      .then((page) => {
        if (requestSeq.current !== seq) return;
        setRows(page.results);
        setTotal(page.count);
      })
      .catch((raised) => {
        if (requestSeq.current !== seq) return;
        fail(raised);
      })
      .finally(() => {
        if (requestSeq.current !== seq) return;
        setLoading(false);
      });
    // `query` объекти нав дар ҳар render аст — вобастагӣ ба майдонҳои он.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, JSON.stringify(serverFilters(query))]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    client
      .unitFeatureDefinitions({ is_filterable: true, is_active: true, page_size: 200 })
      .then((page) => setFeatures(page.results))
      .catch(() => undefined);
    // Барои сутуни «Ҷойгиршавӣ» ҳамаи биноҳо лозиманд, на танҳо биноҳои
    // лоиҳаи филтршуда.
    client
      .buildings({ page_size: 200 })
      .then((page) => setAllBuildings(page.results))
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

  const projectNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of hierarchy.projects) map.set(item.id, item.name);
    return map;
  }, [hierarchy.projects]);

  const buildingNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of allBuildings) map.set(item.id, item.name);
    for (const item of hierarchy.buildings) map.set(item.id, item.name);
    return map;
  }, [allBuildings, hierarchy.buildings]);

  // Танҳо хусусиятҳо филтри API надоранд — ҳамааш дигар аз сервер меояд.
  const visible = useMemo(() => {
    const wanted = query.feature_value.trim().toLowerCase();
    if (!query.feature) return rows;
    return rows.filter((row) => {
      if (!featuresLoaded) return true;
      const value = featureByUnit.get(row.id);
      if (value === undefined) return false;
      if (wanted && value.toLowerCase() !== wanted) return false;
      return true;
    });
  }, [rows, query.feature, query.feature_value, featureByUnit, featuresLoaded]);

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

  const dash = t("units.common.notSet");
  const expired = (value: string | null): boolean =>
    value !== null && new Date(value).getTime() < Date.now();

  return (
    <div className="stack">
      <PageHeader title={t("nav.units")}>
        <Link href="/units/chessboard" className="bh-btn" data-variant="ghost">
          <IconGrid size={16} />
          {t("units.list.chessboard")}
        </Link>
        {canImport && (
          <Link href={importHref} className="bh-btn" data-variant="secondary">
            <IconUpload size={16} />
            {t("units.list.import")}
          </Link>
        )}
        {canBulkCreate && (
          <Link href="/units/bulk-create" className="bh-btn" data-variant="secondary">
            {t("units.list.bulkCreate")}
          </Link>
        )}
        {canBulkUpdate && (
          <Link
            href="/units/bulk-update"
            onClick={goBulkUpdate}
            className="bh-btn"
            data-variant="secondary"
          >
            {t("units.list.bulkUpdate")}
          </Link>
        )}
        {canCreate && (
          <Link href="/units/new">
            <button type="button" className="bh-btn" data-variant="primary">
              <IconAdd size={16} />
              {t("units.list.newUnit")}
            </button>
          </Link>
        )}
      </PageHeader>

      <ErrorBanner message={error} />

      <div className="bhinv-filter-grid" style={FILTER_PANEL}>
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

      <details data-hydrated={hydrated ? "true" : "false"} style={DETAILS}>
        <summary style={SUMMARY}>
          <IconFilter size={16} />
          {t("units.list.moreFilters")}
        </summary>
        <p className="muted" style={{ fontSize: 12, margin: "10px 0" }}>
          {t("units.list.moreFiltersHint")}
        </p>
        <div className="bhinv-filter-grid">
          <LabeledField label={t("field.bedrooms")} htmlFor="bh-bedrooms">
            <input
              id="bh-bedrooms"
              value={query.bedrooms}
              inputMode="numeric"
              onChange={(e) => setQuery({ bedrooms: e.target.value, page: 1 })}
            />
          </LabeledField>
          <LabeledField label={t("field.internalCode")} htmlFor="bh-internal-code">
            <input
              id="bh-internal-code"
              value={query.internal_code}
              onChange={(e) => setQuery({ internal_code: e.target.value, page: 1 })}
            />
          </LabeledField>
          <LabeledField label={t("field.finishingType")} htmlFor="bh-finishing">
            <select
              id="bh-finishing"
              value={query.finishing_type}
              onChange={(e) => setQuery({ finishing_type: e.target.value, page: 1 })}
            >
              <option value="">{t("common.all")}</option>
              {FINISHING_TYPES.map((item) => (
                <option key={item} value={item}>
                  {t(`finishing.${item}`)}
                </option>
              ))}
            </select>
          </LabeledField>
          <LabeledField label={t("field.condition")} htmlFor="bh-condition">
            <select
              id="bh-condition"
              value={query.condition}
              onChange={(e) => setQuery({ condition: e.target.value, page: 1 })}
            >
              <option value="">{t("common.all")}</option>
              {UNIT_CONDITIONS.map((item) => (
                <option key={item} value={item}>
                  {t(`condition.${item}`)}
                </option>
              ))}
            </select>
          </LabeledField>
          <LabeledField label={t("field.viewType")} htmlFor="bh-view-type">
            <select
              id="bh-view-type"
              value={query.view_type}
              onChange={(e) => setQuery({ view_type: e.target.value, page: 1 })}
            >
              <option value="">{t("common.all")}</option>
              {VIEW_TYPES.map((item) => (
                <option key={item} value={item}>
                  {t(`viewType.${item}`)}
                </option>
              ))}
            </select>
          </LabeledField>
          <LabeledField label={t("field.isFeatured")} htmlFor="bh-featured">
            <select
              id="bh-featured"
              value={query.is_featured}
              onChange={(e) => setQuery({ is_featured: e.target.value, page: 1 })}
            >
              <option value="">{t("common.all")}</option>
              <option value="true">{t("common.yes")}</option>
              <option value="false">{t("common.no")}</option>
            </select>
          </LabeledField>
          <LabeledField label={t("field.isPublic")} htmlFor="bh-public">
            <select
              id="bh-public"
              value={query.is_public}
              onChange={(e) => setQuery({ is_public: e.target.value, page: 1 })}
            >
              <option value="">{t("common.all")}</option>
              <option value="true">{t("common.yes")}</option>
              <option value="false">{t("common.no")}</option>
            </select>
          </LabeledField>
          <LabeledField label={t("units.list.minArea")} htmlFor="bh-min-area">
            <input
              id="bh-min-area"
              value={query.min_area}
              inputMode="decimal"
              onChange={(e) => setQuery({ min_area: e.target.value, page: 1 })}
            />
          </LabeledField>
          <LabeledField label={t("units.list.maxArea")} htmlFor="bh-max-area">
            <input
              id="bh-max-area"
              value={query.max_area}
              inputMode="decimal"
              onChange={(e) => setQuery({ max_area: e.target.value, page: 1 })}
            />
          </LabeledField>
          <LabeledField label={t("units.list.minPrice")} htmlFor="bh-min-price">
            <input
              id="bh-min-price"
              value={query.min_price}
              inputMode="decimal"
              onChange={(e) => setQuery({ min_price: e.target.value, page: 1 })}
            />
          </LabeledField>
          <LabeledField label={t("units.list.maxPrice")} htmlFor="bh-max-price">
            <input
              id="bh-max-price"
              value={query.max_price}
              inputMode="decimal"
              onChange={(e) => setQuery({ max_price: e.target.value, page: 1 })}
            />
          </LabeledField>
          <LabeledField label={t("units.list.availabilityFrom")} htmlFor="bh-availability-after">
            <input
              id="bh-availability-after"
              type="date"
              value={query.availability_date_after}
              onChange={(e) => setQuery({ availability_date_after: e.target.value, page: 1 })}
            />
          </LabeledField>
          <LabeledField label={t("units.list.availabilityTo")} htmlFor="bh-availability-before">
            <input
              id="bh-availability-before"
              type="date"
              value={query.availability_date_before}
              onChange={(e) => setQuery({ availability_date_before: e.target.value, page: 1 })}
            />
          </LabeledField>
          <LabeledField label={t("units.list.reservationExpired")} htmlFor="bh-reservation-expired">
            <select
              id="bh-reservation-expired"
              value={query.reservation_expired}
              onChange={(e) => setQuery({ reservation_expired: e.target.value, page: 1 })}
            >
              <option value="">{t("common.all")}</option>
              <option value="true">{t("common.yes")}</option>
              <option value="false">{t("common.no")}</option>
            </select>
          </LabeledField>
        </div>
      </details>

      <details style={DETAILS}>
        <summary style={SUMMARY}>
          <IconFilter size={16} />
          {t("units.list.localFilters")}
        </summary>
        <p className="muted" style={{ fontSize: 12, margin: "10px 0" }}>
          {t("units.list.localFiltersHint")}
        </p>
        <div className="bhinv-filter-grid">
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

      <div className="row" style={{ gap: 8 }}>
        <Button variant="secondary" onClick={clearFilters}>
          {t("common.clear")}
        </Button>
        <Button variant="ghost" icon={<IconRefresh size={16} />} onClick={load} disabled={loading}>
          {t("common.refresh")}
        </Button>
        <span className="muted" style={{ fontSize: 12 }}>{t("units.list.sortHint")}</span>
        {selected.length > 0 && (
          <>
            <span className="muted">
              {t("units.list.selected")}: {selected.length}
            </span>
            <Button variant="ghost" size="sm" onClick={() => setSelected([])}>
              {t("units.list.clearSelection")}
            </Button>
          </>
        )}
        {query.feature && hidden > 0 && (
          <span className="muted">
            {t("units.list.hiddenLocally")}: {hidden}
          </span>
        )}
      </div>

      <UnitPublicBulkPanel unitIds={selected} onCompleted={load} />

      {loading ? (
        <LoadingBlock rows={5} />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th style={{ width: 32 }}>
                  <input
                    type="checkbox"
                    aria-label={t("units.list.selectAll")}
                    checked={allChecked}
                    onChange={toggleAll}
                  />
                </th>
                <SortHeader
                  field="number"
                  label={t("field.number")}
                  ordering={query.ordering}
                  onSort={sort}
                />
                <th>{t("field.internalCode")}</th>
                <th>{t("units.list.location")}</th>
                <SortHeader
                  field="floor_number"
                  label={t("field.floorNumber")}
                  ordering={query.ordering}
                  onSort={sort}
                />
                <th>{t("field.rooms")}</th>
                <SortHeader
                  field="total_area"
                  label={t("field.totalArea")}
                  ordering={query.ordering}
                  onSort={sort}
                />
                <th>{t("field.finishingType")}</th>
                <SortHeader
                  field="final_price"
                  label={t("field.finalPrice")}
                  ordering={query.ordering}
                  onSort={sort}
                />
                <th>{t("field.status")}</th>
                <th>{t("units.list.flags")}</th>
                <th>{t("field.reservationExpiresAt")}</th>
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
                    />
                  </td>
                  <td>
                    <Link href={`/units/${row.id}`}>{row.number}</Link>
                  </td>
                  <td>{row.internal_code || dash}</td>
                  <td>
                    {projectNames.get(row.project) ?? dash}
                    {" / "}
                    {buildingNames.get(row.building) ?? dash}
                  </td>
                  <td>{row.floor_number ?? dash}</td>
                  <td>{row.rooms}</td>
                  <td>{row.total_area ? formatDecimal(locale, row.total_area, 2) : dash}</td>
                  <td>{row.finishing_type ? t(`finishing.${row.finishing_type}`) : dash}</td>
                  <td>{row.final_price ? formatMoney(locale, row.final_price, row.currency) : dash}</td>
                  <td>
                    <StatusBadge status={row.status} />
                  </td>
                  <td>
                    {row.is_featured ? t("units.flag.featured") : ""}
                    {row.is_featured && row.is_public ? " · " : ""}
                    {row.is_public ? t("units.flag.public") : ""}
                    {!row.is_featured && !row.is_public ? dash : ""}
                  </td>
                  <td className={expired(row.reservation_expires_at) ? "error" : undefined}>
                    {row.reservation_expires_at
                      ? formatDateTime(locale, row.reservation_expires_at)
                      : row.availability_date
                        ? formatDate(locale, row.availability_date)
                        : dash}
                  </td>
                  <td>
                    <Link href={`/units/${row.id}`}>{t("common.view")}</Link>
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr>
                  <td
                    colSpan={13}
                    className="muted"
                    style={{ textAlign: "center", padding: "28px 12px" }}
                  >
                    {t("common.noResults")}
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

interface SortHeaderProps {
  field: (typeof SORTABLE)[number];
  label: string;
  ordering: string;
  onSort: (field: string) => void;
}

function SortHeader({ field, label, ordering, onSort }: SortHeaderProps) {
  const direction =
    ordering === field ? "ascending" : ordering === `-${field}` ? "descending" : null;
  return (
    <th aria-sort={direction ?? undefined}>
      <button
        type="button"
        onClick={() => onSort(field)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          border: "none",
          background: "none",
          padding: 0,
          cursor: "pointer",
          font: "inherit",
          color: direction ? bhColors.text : "inherit",
          textTransform: "inherit",
          letterSpacing: "inherit",
        }}
      >
        {label}
        {direction === "ascending" ? <IconUp size={12} /> : null}
        {direction === "descending" ? <IconDown size={12} /> : null}
      </button>
    </th>
  );
}

/** Панели филтрҳо — замина хира, ҳошияи 1px. */
const FILTER_PANEL: React.CSSProperties = {
  padding: 14,
  border: `1px solid ${bhColors.border}`,
  borderRadius: bhRadius.lg,
  background: bhColors.surfaceMuted,
};

const DETAILS: React.CSSProperties = {
  padding: "0 14px 14px",
  border: `1px solid ${bhColors.border}`,
  borderRadius: bhRadius.lg,
  background: bhColors.surface,
};

const SUMMARY: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  minHeight: 44,
  margin: "0 -14px",
  padding: "0 14px",
  fontSize: 13,
  fontWeight: 600,
  color: bhColors.textStrong,
};

export default function UnitsPage() {
  return (
    <Suspense fallback={<div />}>
      <UnitsInner />
    </Suspense>
  );
}
