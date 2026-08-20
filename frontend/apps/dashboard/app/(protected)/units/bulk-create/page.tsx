"use client";

// Устоди сохтани оммавӣ: ҷойгиршавӣ -> нақшаи рақамгузорӣ -> пешфарзҳо ->
// ПЕШНАМОИШ (`mode=preview`) -> тасдиқ (`mode=commit`) -> натиҷа.
//
// Пешнамоиш ҳамон санҷиши серверро иҷро мекунад, вале чизе намесозад; тугмаи
// тасдиқ танҳо вақте фаъол мешавад, ки ҳамаи сатрҳо дуруст бошанд.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { BulkCreateResult } from "@buildhub/types";
import { normalizeDecimalInput, normalizeIntegerInput } from "../../../components/unit/decimal";
import { useApiError } from "../../../components/unit/useApiError";
import { useHierarchy } from "../../../components/unit/useHierarchy";
import { useUnitLocale } from "../../../components/unit/unitI18n";
import { ErrorCell, LabeledField, Section } from "../../../components/unit/ui";

/** Навъи алиас (на interface) — то ба `Record<string, unknown>` мувофиқ шавад. */
type PlannedRow = {
  number: string;
  floor_number: number;
};

export default function BulkCreatePage() {
  const { client, hasPermission } = useAuth();
  const { t } = useUnitLocale();
  const { error, setError, fail } = useApiError();

  const [projectId, setProjectId] = useState("");
  const [buildingId, setBuildingId] = useState("");
  const [blockId, setBlockId] = useState("");
  const [entranceId, setEntranceId] = useState("");
  const [floorFrom, setFloorFrom] = useState("1");
  const [floorTo, setFloorTo] = useState("1");
  const [perFloor, setPerFloor] = useState("4");
  const [startIndex, setStartIndex] = useState("1");
  const [pattern, setPattern] = useState("{floor}{index}");
  const [unitTypeId, setUnitTypeId] = useState("");
  const [rooms, setRooms] = useState("");
  const [totalArea, setTotalArea] = useState("");
  const [currency, setCurrency] = useState("TJS");
  const [basePrice, setBasePrice] = useState("");
  const [preview, setPreview] = useState<BulkCreateResult | null>(null);
  const [committed, setCommitted] = useState<BulkCreateResult | null>(null);
  const [busy, setBusy] = useState(false);

  const hierarchy = useHierarchy(projectId, buildingId);
  const canCreate = hasPermission("unit.bulk_create");

  const rows = useMemo<PlannedRow[]>(() => {
    const from = normalizeIntegerInput(floorFrom);
    const to = normalizeIntegerInput(floorTo);
    const count = normalizeIntegerInput(perFloor);
    const start = normalizeIntegerInput(startIndex);
    if (
      from === null ||
      from === undefined ||
      to === null ||
      to === undefined ||
      count === null ||
      count === undefined ||
      start === null ||
      start === undefined ||
      to < from ||
      count <= 0
    ) {
      return [];
    }
    const planned: PlannedRow[] = [];
    let seq = start;
    for (let floor = from; floor <= to; floor += 1) {
      for (let index = 0; index < count; index += 1) {
        const position = start + index;
        const number = pattern
          .replace(/\{floor\}/g, String(floor))
          .replace(/\{index\}/g, String(position).padStart(2, "0"))
          .replace(/\{seq\}/g, String(seq));
        planned.push({ number, floor_number: floor });
        seq += 1;
      }
    }
    return planned;
  }, [floorFrom, floorTo, perFloor, startIndex, pattern]);

  const buildDefaults = (): Record<string, unknown> | string => {
    const defaults: Record<string, unknown> = {};
    if (blockId) defaults.block = blockId;
    if (entranceId) defaults.entrance = entranceId;
    if (unitTypeId) defaults.unit_type = unitTypeId;
    if (currency.trim()) defaults.currency = currency.trim().toUpperCase();

    const parsedRooms = normalizeIntegerInput(rooms);
    if (parsedRooms === undefined) return t("field.rooms");
    if (parsedRooms !== null) defaults.rooms = parsedRooms;

    const parsedArea = normalizeDecimalInput(totalArea);
    if (parsedArea === undefined) return t("field.totalArea");
    if (parsedArea !== null) defaults.total_area = parsedArea;

    const parsedPrice = normalizeDecimalInput(basePrice);
    if (parsedPrice === undefined) return t("field.basePrice");
    if (parsedPrice !== null) defaults.base_price = parsedPrice;

    return defaults;
  };

  const run = async (mode: "preview" | "commit") => {
    if (busy) return;
    if (!buildingId) {
      setError(t("units.bulkCreate.needBuilding"));
      return;
    }
    if (rows.length === 0) {
      setError(t("error.validation_error"));
      return;
    }
    const defaults = buildDefaults();
    if (typeof defaults === "string") {
      setError(`${t("error.validation_error")} — ${defaults}`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await client.bulkCreateUnits({
        mode,
        building: buildingId,
        defaults,
        items: rows.map((row) => ({ ...row })),
      });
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

  if (!canCreate) return <div className="error">{t("error.permission_denied")}</div>;

  const invalidItems = (preview?.items ?? []).filter((item) => !item.valid);
  const validCount = (preview?.items ?? []).filter((item) => item.valid).length;

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>{t("dialog.bulkCreateTitle")}</h1>
        <Link href="/units">{t("units.common.backToList")}</Link>
      </div>

      {error && <div role="alert" className="error">{error}</div>}

      <Section title={t("units.bulkCreate.scope")}>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <LabeledField label={`${t("field.project")} *`} htmlFor="bh-bc-project">
            <select
              id="bh-bc-project"
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                setBuildingId("");
                setBlockId("");
                setEntranceId("");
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
          <LabeledField label={`${t("field.building")} *`} htmlFor="bh-bc-building">
            <select
              id="bh-bc-building"
              value={buildingId}
              disabled={!projectId}
              onChange={(e) => {
                setBuildingId(e.target.value);
                setBlockId("");
                setEntranceId("");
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
          <LabeledField label={t("field.block")} htmlFor="bh-bc-block">
            <select
              id="bh-bc-block"
              value={blockId}
              disabled={!buildingId}
              onChange={(e) => setBlockId(e.target.value)}
            >
              <option value="">{t("common.none")}</option>
              {hierarchy.blocks.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </LabeledField>
          <LabeledField label={t("field.entrance")} htmlFor="bh-bc-entrance">
            <select
              id="bh-bc-entrance"
              value={entranceId}
              disabled={!buildingId}
              onChange={(e) => setEntranceId(e.target.value)}
            >
              <option value="">{t("common.none")}</option>
              {hierarchy.entrances.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </LabeledField>
        </div>
      </Section>

      <Section title={t("units.bulkCreate.plan")}>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <LabeledField label={t("units.bulkCreate.floorFrom")} htmlFor="bh-bc-from">
            <input
              id="bh-bc-from"
              value={floorFrom}
              inputMode="numeric"
              onChange={(e) => setFloorFrom(e.target.value)}
            />
          </LabeledField>
          <LabeledField label={t("units.bulkCreate.floorTo")} htmlFor="bh-bc-to">
            <input
              id="bh-bc-to"
              value={floorTo}
              inputMode="numeric"
              onChange={(e) => setFloorTo(e.target.value)}
            />
          </LabeledField>
          <LabeledField label={t("units.bulkCreate.perFloor")} htmlFor="bh-bc-per">
            <input
              id="bh-bc-per"
              value={perFloor}
              inputMode="numeric"
              onChange={(e) => setPerFloor(e.target.value)}
            />
          </LabeledField>
          <LabeledField label={t("units.bulkCreate.startNumber")} htmlFor="bh-bc-start">
            <input
              id="bh-bc-start"
              value={startIndex}
              inputMode="numeric"
              onChange={(e) => setStartIndex(e.target.value)}
            />
          </LabeledField>
          <LabeledField
            label={t("units.bulkCreate.pattern")}
            htmlFor="bh-bc-pattern"
            hint={t("units.bulkCreate.patternHint")}
          >
            <input
              id="bh-bc-pattern"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
            />
          </LabeledField>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          {t("units.bulkCreate.rows")}: {rows.length}
          {rows[0] ? ` · ${rows[0].number} … ${rows[rows.length - 1]?.number ?? ""}` : ""}
        </p>
      </Section>

      <Section title={t("units.bulkCreate.defaults")}>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <LabeledField label={t("field.unitType")} htmlFor="bh-bc-type">
            <select
              id="bh-bc-type"
              value={unitTypeId}
              onChange={(e) => setUnitTypeId(e.target.value)}
            >
              <option value="">{t("common.none")}</option>
              {hierarchy.unitTypes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </LabeledField>
          <LabeledField label={t("field.rooms")} htmlFor="bh-bc-rooms">
            <input
              id="bh-bc-rooms"
              value={rooms}
              inputMode="numeric"
              onChange={(e) => setRooms(e.target.value)}
            />
          </LabeledField>
          <LabeledField label={t("field.totalArea")} htmlFor="bh-bc-area">
            <input
              id="bh-bc-area"
              value={totalArea}
              inputMode="decimal"
              onChange={(e) => setTotalArea(e.target.value)}
            />
          </LabeledField>
          <LabeledField label={t("field.currency")} htmlFor="bh-bc-currency">
            <input
              id="bh-bc-currency"
              value={currency}
              maxLength={3}
              onChange={(e) => setCurrency(e.target.value)}
            />
          </LabeledField>
          <LabeledField label={t("field.basePrice")} htmlFor="bh-bc-price">
            <input
              id="bh-bc-price"
              value={basePrice}
              inputMode="decimal"
              onChange={(e) => setBasePrice(e.target.value)}
            />
          </LabeledField>
        </div>
      </Section>

      <div className="row">
        <button type="button" onClick={() => void run("preview")} disabled={busy}>
          {t("units.bulkCreate.generate")}
        </button>
        <button
          type="button"
          onClick={() => void run("commit")}
          disabled={busy || !preview || !preview.valid}
        >
          {t("units.bulkCreate.commit")}
        </button>
      </div>

      {preview && (
        <Section title={t("common.preview")}>
          <div className="cards">
            <div className="card">
              <div className="k">{t("units.bulkCreate.rows")}</div>
              <div className="v">{preview.count}</div>
            </div>
            <div className="card">
              <div className="k">{t("units.bulkCreate.valid")}</div>
              <div className="v">{validCount}</div>
            </div>
            <div className="card">
              <div className="k">{t("units.bulkCreate.invalid")}</div>
              <div className="v">{invalidItems.length}</div>
            </div>
          </div>
          {invalidItems.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t("units.common.index")}</th>
                    <th>{t("field.number")}</th>
                    <th>{t("units.common.errors")}</th>
                  </tr>
                </thead>
                <tbody>
                  {invalidItems.slice(0, 100).map((item) => (
                    <tr key={item.index}>
                      <td>{item.index}</td>
                      <td>{item.number ?? t("units.common.notSet")}</td>
                      <td>
                        <ErrorCell errors={item.errors} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      )}

      {committed && (
        <Section title={t("units.bulkCreate.result")}>
          <div className="cards">
            <div className="card">
              <div className="k">{t("units.bulkCreate.created")}</div>
              <div className="v">{committed.created_count}</div>
            </div>
          </div>
          <p>{t("success.bulkCreated")}</p>
          <Link href="/units">{t("units.common.backToList")}</Link>
        </Section>
      )}
    </div>
  );
}
