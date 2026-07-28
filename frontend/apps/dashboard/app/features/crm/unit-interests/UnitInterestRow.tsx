"use client";

// Як таваҷҷуҳ: ҳолат, нусхаи лаҳза ва амалҳои имконпазир.
//
// АМАЛҲО ТАНҲО АЗ `allowed-actions` МЕОЯНД. Рӯйхати `make_primary`/`reject`/
// `restore` ба ҳолати сатр (фаъол/радшуда/асосӣ), мавҷудияти deal ва иҷозати
// корбар вобаста аст. Ҳамаи ин шартҳо дар `services_interests.allowed_actions`
// ҳастанд; такрори онҳо дар клиент ҳатман аз сервер ҷудо мешуд ва корбар
// тугмаеро мезад, ки сервер онро рад мекунад.
//
// `expected_version` ҳамеша аз ҲАМОН ҷавоби `allowed-actions` гирифта мешавад
// (`rowVersion`), на аз сатри рӯйхат: сатри рӯйхат метавонад чанд сония кӯҳна
// бошад, дар ҳоле ки `allowed-actions` маҳз пеш аз амал хонда шудааст.

import { useCallback, useId, useState, type CSSProperties } from "react";
import Link from "next/link";
import type {
  CrmUnitInterest,
  CrmUnitInterestListItem,
  DecimalString,
  UUID,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmCurrency,
  CrmDateTime,
  CrmStatusBadge,
  crmColors,
  panelStyle,
} from "../shared/components";
import { useCrmDictionaries } from "../shared/hooks";
import { CrmAllowedActions, type CrmAllowedActionContext } from "../shared/stateful";
import { InterestSnapshot } from "./InterestSnapshot";
import { useInterestLevels } from "./levels";

/**
 * Номи enum-и `source` дар `/crm/meta/enums/`.
 *
 * `UnitInterest.source` қимати `CRMHistorySource` аст («аз кадом ҷараён сатр
 * пайдо шуд»), на матни озод. Бе гузаштан аз луғат корбар коди хом
 * (`automation`) медид — ҳамон камбудӣ, ки дар ҷадвалҳои таърих ҳал шудааст.
 */
const SOURCE_ENUM = "CRMHistorySource";

/** Кодҳои амали backend (`services_interests.allowed_actions`). */
export type UnitInterestAction = "make_primary" | "reject" | "restore";

export interface UnitInterestRowProps {
  interest: CrmUnitInterestListItem;
  /**
   * Сатри ПУРРА, агар он аллакай хонда шуда бошад (масалан баъди mutation).
   *
   * Рӯйхат snapshot-ҳоро НАМЕДИҲАД (serializer-и рӯйхат сабук аст), бинобар ин
   * нусхаи лаҳза танҳо баъди хондани сатри пурра дастрас мешавад.
   */
  detail: CrmUnitInterest | null;
  /** Нархи ҶОРИИ объект, агар он дар натиҷаи matching бошад. */
  currentPrice: DecimalString | null;
  currentCurrency: string;
  /** Ҳар афзоиш `allowed-actions`-ро аз нав мехонад (баъди ҳар mutation). */
  refreshToken: number;
  onAction: (action: UnitInterestAction, context: ActionRequest) => void;
  /**
   * Сатри ПУРРАро мехоҳад (танҳо ҳангоми кушодани нусхаи лаҳза).
   *
   * Ҳамин тавр рӯйхати 25-сатра ҳангоми боркунӣ 25 дархости иловагӣ намезанад:
   * detail фақат барои сатре гирифта мешавад, ки корбар воқеан онро кушод.
   */
  onLoadDetail: (id: UUID) => void;
  detailLoading: boolean;
  /** Ҳангоми mutation ҳамаи тугмаҳо баста мешаванд. */
  busy: boolean;
  style?: CSSProperties;
}

/** Ҳама чизе, ки саҳифа барои иҷрои амал лозим дорад. */
export interface ActionRequest {
  interestId: UUID;
  /** `null` = `allowed-actions` ҳанӯз хонда нашуд; амал иҷро намешавад. */
  rowVersion: number | null;
  requiresReason: boolean;
  unitLabel: string;
}

const metaTermStyle: CSSProperties = {
  fontSize: 11,
  color: crmColors.textMuted,
  textTransform: "uppercase",
};

export function UnitInterestRow({
  interest,
  detail,
  currentPrice,
  currentCurrency,
  refreshToken,
  onAction,
  onLoadDetail,
  detailLoading,
  busy,
  style,
}: UnitInterestRowProps) {
  const { t } = useLocale();
  const { label: levelLabel } = useInterestLevels();
  const { label: dictionaryLabel } = useCrmDictionaries();
  const [rowVersion, setRowVersion] = useState<number | null>(interest.row_version);
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const snapshotId = useId();

  const unitLabel = interest.unit_number === "" ? interest.unit : interest.unit_number;

  const toggleSnapshot = useCallback(() => {
    setSnapshotOpen((previous) => {
      const next = !previous;
      // Detail танҳо ҳангоми КУШОДАНИ аввал гирифта мешавад; такрори он кори
      // волид аст (ӯ кэши худро дорад).
      if (next) onLoadDetail(interest.id);
      return next;
    });
  }, [interest.id, onLoadDetail]);

  const dispatch = useCallback(
    (action: UnitInterestAction) => (context: CrmAllowedActionContext) => {
      onAction(action, {
        interestId: interest.id,
        rowVersion: context.rowVersion ?? rowVersion,
        requiresReason: context.requiresReason,
        unitLabel,
      });
    },
    [interest.id, onAction, rowVersion, unitLabel]
  );

  return (
    <article
      data-testid={`crm-interest-${interest.id}`}
      data-interest-id={interest.id}
      data-level={interest.interest_level}
      aria-label={unitLabel}
      className="stack"
      style={{
        ...panelStyle,
        gap: 12,
        padding: 14,
        opacity: interest.is_active ? 1 : 0.72,
        ...style,
      }}
    >
      <header className="row" style={{ justifyContent: "space-between", gap: 12 }}>
        <div className="stack" style={{ gap: 6, minWidth: 0 }}>
          <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <Link href={`/units/${interest.unit}`} className="crm-focusable" style={{ fontWeight: 600 }}>
              {unitLabel}
            </Link>
            <CrmStatusBadge
              code={interest.interest_level}
              label={levelLabel(interest.interest_level)}
            />
            {interest.is_primary ? (
              <CrmStatusBadge tone="accent" label={t("crm.matching.interests.primary")} />
            ) : null}
            {interest.is_active ? null : (
              <CrmStatusBadge tone="danger" label={t("crm.matching.interests.rejectedBadge")} />
            )}
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {interest.project_name}
          </p>
        </div>

        <CrmAllowedActions
          kind="unit_interest"
          id={interest.id}
          refreshToken={refreshToken}
          onRowVersion={setRowVersion}
          items={[
            {
              action: "make_primary",
              label: t("crm.matching.dialog.primaryTitle"),
              onSelect: dispatch("make_primary"),
              disabled: busy,
            },
            {
              action: "reject",
              label: t("crm.matching.dialog.rejectTitle"),
              onSelect: dispatch("reject"),
              danger: true,
              disabled: busy,
            },
            {
              action: "restore",
              label: t("crm.matching.dialog.restoreTitle"),
              onSelect: dispatch("restore"),
              disabled: busy,
            },
          ]}
        />
      </header>

      <dl
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
          gap: 10,
          margin: 0,
        }}
      >
        <div className="stack" style={{ gap: 2 }}>
          <dt style={metaTermStyle}>{t("crm.matching.interests.quotedPrice")}</dt>
          <dd style={{ margin: 0, fontSize: 13 }}>
            <CrmCurrency value={interest.quoted_price} currency={interest.quoted_currency} />
          </dd>
        </div>
        <div className="stack" style={{ gap: 2 }}>
          <dt style={metaTermStyle}>{t("crm.matching.interests.source")}</dt>
          <dd style={{ margin: 0, fontSize: 13 }}>
            {dictionaryLabel(SOURCE_ENUM, interest.source)}
          </dd>
        </div>
        <div className="stack" style={{ gap: 2 }}>
          <dt style={metaTermStyle}>{t("crm.matching.interests.createdAt")}</dt>
          <dd style={{ margin: 0, fontSize: 13 }}>
            <CrmDateTime value={interest.created_at} />
          </dd>
        </div>
        {detail === null || detail.rejection_reason === "" ? null : (
          <div className="stack" style={{ gap: 2, gridColumn: "1 / -1" }}>
            <dt style={metaTermStyle}>{t("crm.matching.interests.rejectionReason")}</dt>
            <dd style={{ margin: 0, fontSize: 13 }}>{detail.rejection_reason}</dd>
          </div>
        )}
        {detail === null || detail.note === "" ? null : (
          <div className="stack" style={{ gap: 2, gridColumn: "1 / -1" }}>
            <dt style={metaTermStyle}>{t("crm.matching.interests.note")}</dt>
            <dd style={{ margin: 0, fontSize: 13 }}>{detail.note}</dd>
          </div>
        )}
      </dl>

      <div className="stack" style={{ gap: 8 }}>
        <button
          type="button"
          aria-expanded={snapshotOpen}
          aria-controls={snapshotId}
          onClick={toggleSnapshot}
          style={{
            alignSelf: "flex-start",
            padding: "4px 10px",
            borderRadius: 8,
            border: `1px solid ${crmColors.borderStrong}`,
            background: crmColors.surface,
            fontSize: 12,
            cursor: "pointer",
          }}
        >
          {snapshotOpen ? t("crm.matching.snapshot.hide") : t("crm.matching.snapshot.show")}
        </button>

        <div id={snapshotId} hidden={!snapshotOpen}>
          {detail === null ? (
            <p className="muted" role="status" style={{ margin: 0, fontSize: 12 }}>
              {detailLoading ? t("crm.common.loading") : t("crm.matching.snapshot.empty")}
            </p>
          ) : (
            <InterestSnapshot
              price={detail.price_snapshot}
              unit={detail.unit_snapshot}
              currentPrice={currentPrice}
              currentCurrency={currentCurrency}
            />
          )}
        </div>
      </div>
    </article>
  );
}

export default UnitInterestRow;
