"use client";

// Тафсилоти воҳид. Панели амалҳо ПУРРА аз `GET /units/{id}/allowed-actions/`
// сохта мешавад — ягон рӯйхати ҳолат дар ин ҷо сабт нашудааст.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { formatDate, formatDateTime, formatDecimal, formatMoney, statusLabel } from "@buildhub/i18n";
import type {
  AllowedActions,
  Unit,
  UnitDocument,
  UnitFeatureValue,
  UnitMedia,
  UnitPriceHistory,
  UnitStatusHistory,
} from "@buildhub/types";
import {
  IconBack,
  IconDocuments,
  IconClock,
  IconPhoto,
  IconWallet,
  IconWebsite,
} from "@buildhub/ui";
import { ActionsPanel } from "../../../components/unit/ActionsPanel";
import { useCoreSharedStyles, useInventoryStyles } from "../../../components/coreStyles";
import { PageHeader } from "../../projects/_shared/state";
import { useApiError } from "../../../components/unit/useApiError";
import { useHierarchy } from "../../../components/unit/useHierarchy";
import { useRouteId } from "../../../components/unit/useRouteId";
import { useUnitLocale } from "../../../components/unit/unitI18n";
import { DefinitionGrid, ErrorBanner, LoadingBlock, Section, StatusBadge } from "../../../components/unit/ui";

export default function UnitDetailPage() {
  const unitId = useRouteId("unitId");
  const { client } = useAuth();
  const { t, locale } = useUnitLocale();
  const { error, fail, setError } = useApiError();
  useCoreSharedStyles();
  useInventoryStyles();

  const [unit, setUnit] = useState<Unit | null>(null);
  const [allowed, setAllowed] = useState<AllowedActions | null>(null);
  const [features, setFeatures] = useState<UnitFeatureValue[]>([]);
  const [media, setMedia] = useState<UnitMedia[]>([]);
  const [documents, setDocuments] = useState<UnitDocument[]>([]);
  const [statusHistory, setStatusHistory] = useState<UnitStatusHistory[]>([]);
  const [priceHistory, setPriceHistory] = useState<UnitPriceHistory[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    if (!unitId) return;
    setLoading(true);
    setError(null);
    Promise.all([client.unit(unitId), client.allowedActions(unitId)])
      .then(([detail, actions]) => {
        setUnit(detail);
        setAllowed(actions);
      })
      .catch(fail)
      .finally(() => setLoading(false));
    client
      .unitFeatures(unitId)
      .then(setFeatures)
      .catch(() => undefined);
    client
      .unitMedia({ unit: unitId, page_size: 12 })
      .then((page) => setMedia(page.results))
      .catch(() => undefined);
    client
      .unitDocuments({ unit: unitId, page_size: 12 })
      .then((page) => setDocuments(page.results))
      .catch(() => undefined);
    // Танҳо чанд сабти охирин — таърихи пурра дар саҳифаи алоҳида аст.
    client
      .unitStatusHistory(unitId, { page_size: 5 })
      .then((page) => setStatusHistory(page.results))
      .catch(() => undefined);
    client
      .unitPriceHistory(unitId, { page_size: 5 })
      .then((page) => setPriceHistory(page.results))
      .catch(() => undefined);
  }, [client, unitId, fail, setError]);

  useEffect(() => {
    load();
  }, [load]);

  const hierarchy = useHierarchy(unit?.project ?? "", unit?.building ?? "");

  if (loading && !unit) return <LoadingBlock rows={6} />;
  if (!unit) return <ErrorBanner message={error ?? t("error.not_found")} />;

  const dash = t("units.common.notSet");
  const projectName = hierarchy.projects.find((item) => item.id === unit.project)?.name ?? dash;
  const buildingName = hierarchy.buildings.find((item) => item.id === unit.building)?.name ?? dash;
  const blockName = hierarchy.blocks.find((item) => item.id === unit.block)?.name ?? dash;
  const entranceName = hierarchy.entrances.find((item) => item.id === unit.entrance)?.name ?? dash;
  const floorItem = hierarchy.floors.find((item) => item.id === unit.floor);
  const floorName = floorItem ? floorItem.label || String(floorItem.number) : dash;
  const typeName = hierarchy.unitTypes.find((item) => item.id === unit.unit_type)?.name ?? dash;

  const money = (value: string | null | undefined) =>
    value ? formatMoney(locale, value, unit.currency) : dash;
  const area = (value: string | null | undefined) =>
    value ? formatDecimal(locale, value, 2) : dash;
  const flag = (value: boolean | undefined) => (value ? t("common.yes") : t("common.no"));
  const enumLabel = (prefix: string, value: string | undefined) =>
    value ? t(`${prefix}.${value}`) : dash;
  const featureText = (value: UnitFeatureValue["value"]) => {
    if (value === null || value === "") return dash;
    if (typeof value === "boolean") return value ? t("common.yes") : t("common.no");
    return String(value);
  };
  const reservationExpired =
    unit.reservation_expires_at !== null &&
    new Date(unit.reservation_expires_at).getTime() < Date.now();

  return (
    <div className="stack">
      <PageHeader
        title={`${unit.number}${unit.label ? ` · ${unit.label}` : ""}`}
        breadcrumbs={[{ href: "/units", label: t("nav.units") }]}
        badges={<StatusBadge status={unit.status} />}
        meta={
          <span>
            {projectName} / {buildingName}
            {unit.block ? ` / ${blockName}` : ""}
            {unit.entrance ? ` / ${entranceName}` : ""}
            {unit.floor ? ` / ${floorName}` : ""}
          </span>
        }
      >
        <Link href="/units" className="bh-btn" data-variant="ghost">
          <IconBack size={16} />
          {t("units.common.backToList")}
        </Link>
      </PageHeader>

      <ErrorBanner message={error} />

      <nav className="bhinv-quicklinks" aria-label={t("units.detail.sections")}>
        <Link href={`/units/${unit.id}/history`}>
          <IconClock size={16} />
          {t("units.detail.openHistory")}
        </Link>
        <Link href={`/units/${unit.id}/media`}>
          <IconPhoto size={16} />
          {t("units.detail.openMedia")}
        </Link>
        <Link href={`/units/${unit.id}/documents`}>
          <IconDocuments size={16} />
          {t("units.detail.openDocuments")}
        </Link>
        <Link href={`/units/${unit.id}/pricing`}>
          <IconWallet size={16} />
          {t("units.detail.openPricing")}
        </Link>
        {/*
          Муҳаррири профили оммавии Phase 4.5. Бе ин истинод саҳифаи
          `/units/{id}/public` вуҷуд дошт, вале аз интерфейс ба он ҳеҷ роҳ
          набуд — ҳамон намунаи лоиҳа ва бино («Public page» дар саҳифаи
          тафсилот) ин ҷо ғоиб буд.
        */}
        <Link href={`/units/${unit.id}/public`}>
          <IconWebsite size={16} />
          {t("unitPublic.title")}
        </Link>
      </nav>

      {allowed && <ActionsPanel unit={unit} allowed={allowed} onRefetch={load} />}

      <Section title={t("units.detail.identity")}>
        <DefinitionGrid
          rows={[
            [t("field.number"), unit.number],
            [t("field.code"), unit.code || dash],
            [t("field.label"), unit.label || dash],
            [t("field.internalCode"), unit.internal_code || dash],
            [t("field.cadastralNumber"), unit.cadastral_number || dash],
            [t("field.externalReference"), unit.external_reference || dash],
            [t("field.unitType"), typeName],
          ]}
        />
      </Section>

      <Section title={t("units.detail.hierarchy")}>
        <DefinitionGrid
          rows={[
            [t("field.project"), projectName],
            [t("field.building"), buildingName],
            [t("field.block"), unit.block ? blockName : dash],
            [t("field.entrance"), unit.entrance ? entranceName : dash],
            [t("field.floor"), unit.floor ? floorName : dash],
            [t("field.floorNumber"), unit.floor_number === null ? dash : String(unit.floor_number)],
            [t("field.position"), String(unit.position)],
            [t("field.sortOrder"), String(unit.sort_order)],
          ]}
        />
      </Section>

      <Section title={t("units.detail.areas")}>
        <DefinitionGrid
          rows={[
            [t("field.totalArea"), area(unit.total_area)],
            [t("field.livingArea"), area(unit.living_area)],
            [t("field.kitchenArea"), area(unit.kitchen_area)],
            [t("field.balconyArea"), area(unit.balcony_area)],
            [t("field.terraceArea"), area(unit.terrace_area)],
            [t("field.commercialArea"), area(unit.commercial_area)],
            [t("field.weightedArea"), area(unit.weighted_area)],
            [t("field.landArea"), area(unit.land_area)],
            [t("field.ceilingHeight"), area(unit.ceiling_height)],
          ]}
        />
      </Section>

      <Section title={t("units.detail.attributes")}>
        <DefinitionGrid
          rows={[
            [t("field.rooms"), String(unit.rooms)],
            [t("field.bedrooms"), unit.bedrooms === undefined ? dash : String(unit.bedrooms)],
            [t("field.bathrooms"), unit.bathrooms === undefined ? dash : String(unit.bathrooms)],
            [
              t("field.balconies"),
              unit.balconies_count === undefined ? dash : String(unit.balconies_count),
            ],
            [t("field.finishingType"), enumLabel("finishing", unit.finishing_type || undefined)],
            [t("field.condition"), enumLabel("condition", unit.condition || undefined)],
            [t("field.viewType"), enumLabel("viewType", unit.view_type || undefined)],
            [t("field.orientation"), unit.orientation || dash],
            [t("field.view"), unit.view || dash],
            [t("field.isFurnished"), flag(unit.is_furnished)],
            [t("field.isCorner"), flag(unit.is_corner)],
            [t("field.isDuplex"), flag(unit.is_duplex)],
            [t("field.isAccessible"), flag(unit.is_accessible)],
            [t("field.isFeatured"), flag(unit.is_featured)],
            [t("field.isPublic"), flag(unit.is_public)],
            [t("field.isActive"), flag(unit.is_active)],
          ]}
        />
      </Section>

      <Section title={t("units.detail.features")}>
        {features.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("units.detail.noFeatures")}
          </p>
        ) : (
          <DefinitionGrid
            rows={features.map((item): [string, string] => [
              item.feature_name || item.feature_code,
              featureText(item.value),
            ])}
          />
        )}
      </Section>

      <Section title={t("units.detail.pricing")}>
        <DefinitionGrid
          rows={[
            [t("field.currency"), unit.currency],
            [t("field.pricePerM2"), money(unit.price_per_m2)],
            [t("field.basePrice"), money(unit.base_price)],
            [t("field.discountType"), enumLabel("discount", unit.discount_type)],
            [
              t("field.discountValue"),
              unit.discount_value ? formatDecimal(locale, unit.discount_value, 2) : dash,
            ],
            [t("field.discountAmount"), money(unit.discount_amount)],
            [t("field.finalPrice"), money(unit.final_price)],
            [t("field.currentPrice"), money(unit.current_price)],
            [t("field.pricingAreaType"), enumLabel("pricingArea", unit.pricing_area_type)],
            [
              t("field.priceLockedUntil"),
              unit.price_locked_until ? formatDateTime(locale, unit.price_locked_until) : dash,
            ],
            [t("field.priceNote"), unit.price_note || dash],
          ]}
        />
      </Section>

      <Section title={t("units.detail.sales")}>
        <DefinitionGrid
          rows={[
            [t("field.status"), statusLabel(locale, unit.status)],
            [t("field.salesNote"), unit.sales_note || dash],
            [t("field.blockedReason"), unit.blocked_reason || dash],
          ]}
        />
      </Section>

      <Section title={t("units.detail.availability")}>
        <DefinitionGrid
          rows={[
            [
              t("field.availabilityDate"),
              unit.availability_date ? formatDate(locale, unit.availability_date) : dash,
            ],
            [
              t("field.reservationExpiresAt"),
              unit.reservation_expires_at
                ? formatDateTime(locale, unit.reservation_expires_at)
                : dash,
            ],
          ]}
        />
        {reservationExpired && (
          <p className="error" style={{ margin: 0, fontWeight: 600 }}>
            {t("units.detail.reservationExpired")}
          </p>
        )}
      </Section>

      <Section title={t("units.detail.openMedia")}>
        {media.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("common.empty")}
          </p>
        ) : (
          <ul className="bhinv-list">
            {media.map((item) => (
              <li key={item.id}>
                {t(`mediaKind.${item.kind}`)} · {item.title || item.original_filename}
                {item.is_cover ? ` · ${t("units.media.cover")}` : ""}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={t("units.detail.openDocuments")}>
        {documents.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("common.empty")}
          </p>
        ) : (
          <ul className="bhinv-list">
            {documents.map((item) => (
              <li key={item.id}>
                {t(`docType.${item.doc_type}`)} · {item.title || item.original_filename}
                {item.is_confidential ? ` · ${t("units.documents.confidential")}` : ""}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={t("units.detail.recentStatusHistory")}>
        {statusHistory.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("common.empty")}
          </p>
        ) : (
          <ul className="bhinv-list">
            {statusHistory.map((item) => (
              <li key={item.id}>
                {formatDateTime(locale, item.created_at)} ·{" "}
                {item.from_status ? statusLabel(locale, item.from_status) : dash} →{" "}
                {statusLabel(locale, item.to_status)} · {t(`source.${item.source}`)}
                {item.reason ? ` · ${item.reason}` : ""}
              </li>
            ))}
          </ul>
        )}
        <Link href={`/units/${unit.id}/history?tab=status`}>
          {t("units.detail.showAllHistory")}
        </Link>
      </Section>

      <Section title={t("units.detail.recentPriceHistory")}>
        {priceHistory.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("common.empty")}
          </p>
        ) : (
          <ul className="bhinv-list">
            {priceHistory.map((item) => (
              <li key={item.id}>
                {formatDateTime(locale, item.created_at)} · {money(item.old_final_price)} →{" "}
                {money(item.new_final_price)} · {t(`source.${item.source}`)}
                {item.reason ? ` · ${item.reason}` : ""}
              </li>
            ))}
          </ul>
        )}
        <Link href={`/units/${unit.id}/history?tab=price`}>{t("units.detail.showAllHistory")}</Link>
      </Section>

      <Section title={t("units.detail.system")}>
        <DefinitionGrid
          rows={[
            [t("field.createdAt"), unit.created_at ? formatDateTime(locale, unit.created_at) : dash],
            [t("field.updatedAt"), unit.updated_at ? formatDateTime(locale, unit.updated_at) : dash],
            [
              t("field.archivedAt"),
              unit.archived_at ? formatDateTime(locale, unit.archived_at) : dash,
            ],
            [t("units.detail.rowVersion"), String(unit.row_version)],
          ]}
        />
      </Section>
    </div>
  );
}
