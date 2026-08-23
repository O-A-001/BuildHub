"use client";

// Панели амали оммавии каталог дар рӯйхати объектҳо (Phase 4.5, §43).
//
// ҚОИДАҲО:
// * панел ҳеҷ дархост НАМЕФИРИСТАД, то корбар худаш тугмаро назанад — ҳатто
//   боркунии рӯйхат ба он вобаста нест;
// * ҳеҷ қоидаи бизнес такрор намешавад: кадом объект нашр шуда метавонад,
//   танҳо backend медонад — хатои ҲАР САТР аз `errors`-и ҷавоб нишон дода
//   мешавад;
// * `mode: "preview"` шумораро мегирад ва ҳеҷ чиз наменависад;
// * ҳадди 500 объект (`UNIT_PUBLIC_BULK_MAX`) пеш аз фиристодан санҷида
//   мешавад, то дархости ошкоро нодуруст ба сервер наравад.

import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  UNIT_PUBLIC_BULK_MAX,
  UNIT_PUBLIC_VISIBILITY_FIELDS,
  type UnitPublicBulkAction,
  type UnitPublicBulkMode,
  type UnitPublicBulkResult,
  type UnitPublicVisibility,
  type UnitPublicVisibilityField,
} from "@buildhub/api-client";

import { useLocale } from "../../locale";
import { cmsPanel, usePublicSiteStyles } from "../website-settings/styles";
import { apiErrorText } from "./helpers";

const panel: React.CSSProperties = cmsPanel;
const grid: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
  gap: 12,
};

/** «—» = парчам тағйир намеёбад. */
type Tri = "" | "on" | "off";

export interface UnitPublicBulkPanelProps {
  /** ID-ҳои объектҳои интихобшуда дар рӯйхат. */
  unitIds: string[];
  /** Пас аз `commit`-и муваффақ (барои навсозии рӯйхат). */
  onCompleted?: () => void;
}

export function UnitPublicBulkPanel({
  unitIds,
  onCompleted,
}: UnitPublicBulkPanelProps) {
  usePublicSiteStyles();
  const { client, hasPermission } = useAuth();
  const { locale, t } = useLocale();

  const canView = hasPermission("units.public_view_config");
  const canBulk = hasPermission("units.public_bulk_manage");
  const canPublish = hasPermission("units.public_publish");

  const actions = useMemo<UnitPublicBulkAction[]>(() => {
    const allowed: UnitPublicBulkAction[] = [];
    if (canPublish) allowed.push("publish", "unpublish");
    allowed.push("set_visibility", "set_features", "clear_featured");
    return allowed;
  }, [canPublish]);

  const [action, setAction] = useState<UnitPublicBulkAction>("set_visibility");
  const [flags, setFlags] = useState<Record<UnitPublicVisibilityField, Tri>>(
    () =>
      Object.fromEntries(
        UNIT_PUBLIC_VISIBILITY_FIELDS.map((name) => [name, "" as Tri]),
      ) as Record<UnitPublicVisibilityField, Tri>,
  );
  const [featuresValue, setFeaturesValue] = useState<Tri>("on");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UnitPublicBulkResult | null>(null);

  // Панел бе интихоб ё бе иҷозат ҲЕҶ чиз render намекунад — рӯйхати объектҳо
  // бояд бе ин панел ҳамон тавре бошад, ки буд.
  if (!canView || !canBulk || unitIds.length === 0) return null;

  const overLimit = unitIds.length > UNIT_PUBLIC_BULK_MAX;

  const values = (): Partial<UnitPublicVisibility> | undefined => {
    if (action === "set_visibility") {
      const picked: Partial<UnitPublicVisibility> = {};
      for (const name of UNIT_PUBLIC_VISIBILITY_FIELDS) {
        if (flags[name] !== "") picked[name] = flags[name] === "on";
      }
      return picked;
    }
    if (action === "set_features") {
      return { show_features: featuresValue === "on" };
    }
    return undefined;
  };

  const incomplete =
    action === "set_visibility" && Object.keys(values() ?? {}).length === 0;

  const run = async (mode: UnitPublicBulkMode) => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const payload = await client.unitPublic.bulk({
        action,
        unit_ids: unitIds,
        mode,
        values: values(),
      });
      setResult(payload);
      if (mode === "commit") onCompleted?.();
    } catch (raised) {
      setError(apiErrorText(locale, raised, t("common.unknownError")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      style={panel}
      className="stack"
      aria-label={t("unitPublic.bulk.title")}
    >
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2 className="bhcms-section-title">
          {t("unitPublic.bulk.title")}
        </h2>
        <span className="muted">
          {t("unitPublic.bulk.selected")}: {unitIds.length}
        </span>
      </div>

      {overLimit ? (
        <p className="error bhcms-note" role="alert" data-kind="danger">
          {t("unitPublic.bulk.limitExceeded")}
        </p>
      ) : null}

      <label className="bhcms-field" style={{ maxWidth: 320 }}>
        {t("unitPublic.bulk.action")}
        <select
          value={action}
          onChange={(event) => {
            setAction(event.target.value as UnitPublicBulkAction);
            setResult(null);
            setError(null);
          }}
        >
          {actions.map((code) => (
            <option key={code} value={code}>
              {t(`unitPublic.bulk.action.${code}`)}
            </option>
          ))}
        </select>
      </label>

      {action === "set_visibility" ? (
        <div className="stack">
          <p className="muted">{t("unitPublic.bulk.visibilityHint")}</p>
          <div style={grid}>
            {UNIT_PUBLIC_VISIBILITY_FIELDS.map((name) => (
              <label key={name} className="bhcms-field">
                {t(`unitPublic.show.${name}`)}
                <select
                  value={flags[name]}
                  onChange={(event) =>
                    setFlags((current) => ({
                      ...current,
                      [name]: event.target.value as Tri,
                    }))
                  }
                >
                  <option value="">{t("unitPublic.bulk.pickField")}</option>
                  <option value="on">{t("unitPublic.bulk.valueOn")}</option>
                  <option value="off">{t("unitPublic.bulk.valueOff")}</option>
                </select>
              </label>
            ))}
          </div>
        </div>
      ) : null}

      {action === "set_features" ? (
        <label className="bhcms-field" style={{ maxWidth: 320 }}>
          {t("unitPublic.bulk.featuresValue")}
          <select
            value={featuresValue}
            onChange={(event) => setFeaturesValue(event.target.value as Tri)}
          >
            <option value="on">{t("unitPublic.bulk.valueOn")}</option>
            <option value="off">{t("unitPublic.bulk.valueOff")}</option>
          </select>
        </label>
      ) : null}

      <div className="row">
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          disabled={busy || overLimit || incomplete}
          onClick={() => void run("preview")}
        >
          {t("unitPublic.bulk.previewCount")}
        </button>
        <button
          type="button"
          className="bh-btn"
          data-variant="primary"
          disabled={busy || overLimit || incomplete}
          onClick={() => void run("commit")}
        >
          {t("unitPublic.bulk.apply")}
        </button>
      </div>

      {error ? (
        <p className="error bhcms-note" role="alert" data-kind="danger">
          {error}
        </p>
      ) : null}

      {result ? (
        <div className="stack" role="status">
          <p>
            {t("unitPublic.bulk.requested")}: {result.requested} ·{" "}
            {t("unitPublic.bulk.matched")}: {result.matched} ·{" "}
            {t("unitPublic.bulk.changed")}: {result.changed}
          </p>
          <p className="muted">
            {result.mode === "preview"
              ? t("unitPublic.bulk.previewNote")
              : t("unitPublic.bulk.done")}
          </p>
          <h3 className="bhcms-subtitle">
            {t("unitPublic.bulk.errors")}
          </h3>
          {result.errors.length === 0 ? (
            <p className="muted">{t("unitPublic.bulk.noErrors")}</p>
          ) : (
            <ul>
              {result.errors.map((row) => (
                <li key={row.unit}>
                  {row.unit}: {t(`error.${row.code}`)}
                  {row.missing?.length
                    ? ` — ${row.missing
                        .map((code) => t(`unitPublic.blocker.${code}`))
                        .join(" ")}`
                    : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}
