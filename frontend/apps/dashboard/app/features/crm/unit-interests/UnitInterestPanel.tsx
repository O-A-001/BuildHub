"use client";

// Панели таваҷҷуҳҳои як lead: рӯйхат + тамоми давраи ҳаёти сатр.
//
// ЧАРО САҲИФАБАНДӢ ДАР URL НЕСТ. Саҳифаи matching аллакай `page`/`page_size`-и
// ХУДро дар URL дорад (натиҷаи мутобиқат). Агар ин панел ҳамон калидҳоро
// мегирифт, гузариши саҳифаи таваҷҷуҳҳо саҳифаи натиҷаро низ мекӯчонд — як
// калид, ду маънои гуногун. Барои ҳамин ҳолати ин рӯйхат МАҲАЛЛӢ аст. Ин
// истиснои огоҳона аз қоидаи «филтр дар URL» мебошад ва танҳо ба рӯйхати
// дуюмдараҷаи дохили саҳифа дахл дорад.
//
// ЧАРО ҲАР MUTATION `refreshToken`-ро ЗИЁД МЕКУНАД. Баъди ҳар амал ҳам
// `row_version` ва ҳам рӯйхати `allowed-actions` кӯҳна мешаванд. Бе хониши
// такрорӣ амали дуюм ҳатман 409 `stale_version` мегирифт.

import { useCallback, useMemo, useState } from "react";
import type { ApiClient } from "@buildhub/api-client";
import type {
  CrmUnitInterest,
  CrmUnitInterestListItem,
  DecimalString,
  Paginated,
  UUID,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmEmptyState,
  CrmErrorState,
  CrmLoadingState,
  CrmPagination,
  checkboxStyle,
  crmColors,
  panelStyle,
} from "../shared/components";
import { CrmVersionConflictDialog } from "../shared/stateful";
import { useCrmError } from "../shared/errors";
import { useCrmMutation, useCrmQuery } from "../shared/hooks";
import { labelled } from "../matching/reasons";
import { InterestActionDialog } from "./InterestActionDialog";
import { UnitInterestRow, type ActionRequest, type UnitInterestAction } from "./UnitInterestRow";
import "./loader";

/** Андозаи саҳифаи рӯйхати таваҷҷуҳ — панели дохилӣ, на ҷадвали асосӣ. */
const PAGE_SIZE = 10;

/** Нархи ҷории объект аз натиҷаи matching (барои муқоиса бо snapshot). */
export interface UnitPriceHint {
  price: DecimalString | null;
  currency: string;
}

export interface UnitInterestPanelProps {
  client: ApiClient;
  leadId: UUID;
  /** Ҳар афзоиш рӯйхатро аз нав мехонад (масалан баъди сохтани таваҷҷуҳи нав). */
  reloadToken: number;
  /** Нархи ҷории объектҳо аз натиҷаи matching; калид — `unit.id`. */
  priceHints: ReadonlyMap<string, UnitPriceHint>;
  /** Баъди ҳар тағйир: натиҷаи matching низ кӯҳна мешавад (`can_create_interest`). */
  onChanged: () => void;
}

interface PendingAction {
  action: UnitInterestAction;
  request: ActionRequest;
}

export function UnitInterestPanel({
  client,
  leadId,
  reloadToken,
  priceHints,
  onChanged,
}: UnitInterestPanelProps) {
  const { t } = useLocale();
  const { message, fieldErrors } = useCrmError();

  const [page, setPage] = useState(1);
  const [showInactive, setShowInactive] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [details, setDetails] = useState<Record<string, CrmUnitInterest>>({});
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);

  const query = useCrmQuery<Paginated<CrmUnitInterestListItem>>(
    () =>
      client.crm.unitInterests.list({
        lead: leadId,
        page,
        page_size: PAGE_SIZE,
        // `is_active` танҳо он гоҳ фиристода мешавад, ки корбар радшударо
        // ПИНҲОН кардан хоҳад: `is_active=false` маънои «танҳо радшуда»-ро
        // медошт, на «ҳама».
        ...(showInactive ? {} : { is_active: true }),
      }),
    { deps: [leadId, page, showInactive, reloadToken], keepPreviousData: true }
  );

  const { reload } = query;

  /** Пас аз ҳар mutation: рӯйхат, allowed-actions ва натиҷаи matching кӯҳнаанд. */
  const afterMutation = useCallback(
    (updated: CrmUnitInterest) => {
      setDetails((previous) => ({ ...previous, [updated.id]: updated }));
      setRefreshToken((token) => token + 1);
      setPending(null);
      reload();
      onChanged();
    },
    [onChanged, reload]
  );

  const mutation = useCrmMutation(
    async (action: UnitInterestAction, request: ActionRequest, reason: string) => {
      const { interestId, rowVersion } = request;
      if (rowVersion === null) {
        // `allowed-actions` ҳанӯз наомадааст — бе `expected_version` дархост
        // ҳатман 400 мегирифт, бинобар ин умуман фиристода намешавад.
        throw new Error("expected_version is not known yet");
      }
      const api = client.crm.unitInterests;
      if (action === "make_primary") {
        return api.makePrimary(interestId, { expected_version: rowVersion, reason });
      }
      if (action === "reject") {
        return api.reject(interestId, { expected_version: rowVersion, reason });
      }
      return api.restore(interestId, { expected_version: rowVersion, reason });
    },
    { onSuccess: afterMutation }
  );

  const loadDetail = useCallback(
    (id: UUID) => {
      if (details[id] !== undefined || detailLoadingId === id) return;
      setDetailLoadingId(id);
      client.crm.unitInterests.get(id).then(
        (loaded) => {
          setDetails((previous) => ({ ...previous, [id]: loaded }));
          setDetailLoadingId(null);
        },
        () => {
          // Хатои detail набояд тамоми панелро вайрон кунад: блоки нусха
          // «дастрас нест»-ро нишон медиҳад ва рӯйхат кор мекунад.
          setDetailLoadingId(null);
        }
      );
    },
    [client, detailLoadingId, details]
  );

  // Ҳамон сабаби `MatchingWorkspace`: `?? []` массиви нав месозад ва
  // memoization-и сатрҳоро несту нобуд мекунад.
  const items = useMemo(() => query.data?.results ?? [], [query.data]);
  const count = query.data?.count ?? 0;

  const conflictFields = fieldErrors(mutation.error);

  const rows = useMemo(
    () =>
      items.map((interest) => {
        const hint = priceHints.get(interest.unit);
        return (
          <UnitInterestRow
            key={interest.id}
            interest={interest}
            detail={details[interest.id] ?? null}
            currentPrice={hint?.price ?? null}
            currentCurrency={hint?.currency ?? interest.quoted_currency}
            refreshToken={refreshToken}
            onAction={(action, request) => setPending({ action, request })}
            onLoadDetail={loadDetail}
            detailLoading={detailLoadingId === interest.id}
            busy={mutation.loading}
          />
        );
      }),
    [details, detailLoadingId, items, loadDetail, mutation.loading, priceHints, refreshToken]
  );

  return (
    <section
      className="stack"
      aria-labelledby="crm-interests-title"
      style={{ ...panelStyle, gap: 12 }}
    >
      <div className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          <h2 id="crm-interests-title" style={{ margin: 0, fontSize: 16 }}>
            {t("crm.matching.interests.title")}
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("crm.matching.interests.hint")}
          </p>
        </div>
        <label className="row" style={{ gap: 6, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(event) => {
              setShowInactive(event.target.checked);
              setPage(1);
            }}
            style={checkboxStyle}
          />
          <span>{t("crm.matching.interests.showInactive")}</span>
        </label>
      </div>

      <p aria-live="polite" style={{ margin: 0, fontSize: 12, color: crmColors.textMuted }}>
        {query.loading
          ? t("crm.common.loading")
          : labelled(t("crm.matching.interests.countLabel"), count)}
      </p>

      {query.error !== null && items.length === 0 ? (
        <CrmErrorState
          compact
          title={t("crm.matching.interests.errorTitle")}
          message={message(query.error)}
          onRetry={reload}
        />
      ) : query.loading && items.length === 0 ? (
        <CrmLoadingState rows={3} />
      ) : items.length === 0 ? (
        <CrmEmptyState
          compact
          title={t("crm.matching.interests.empty")}
          hint={t("crm.matching.interests.emptyHint")}
        />
      ) : (
        <div className="stack" style={{ gap: 12 }}>
          {rows}
        </div>
      )}

      <CrmPagination
        page={page}
        pageSize={PAGE_SIZE}
        count={count}
        onPageChange={setPage}
        disabled={query.loading || mutation.loading}
        hideOnSinglePage
      />

      <InterestActionDialog
        open={pending !== null}
        action={pending?.action ?? "reject"}
        unitLabel={pending?.request.unitLabel ?? ""}
        requiresReason={pending?.request.requiresReason ?? false}
        pending={mutation.loading}
        error={mutation.error === null ? null : message(mutation.error)}
        reasonError={conflictFields.reason}
        onConfirm={(reason) => {
          if (pending === null) return;
          void mutation.mutate(pending.action, pending.request, reason);
        }}
        onCancel={() => {
          setPending(null);
          mutation.reset();
        }}
      />

      {/* 409 `stale_version` -> диалоги ихтилоф; хондани такрорӣ маълумоти
          тозаро меорад ва корбар амалро бо версияи дуруст такрор мекунад. */}
      <CrmVersionConflictDialog
        error={mutation.error}
        onReload={() => {
          setRefreshToken((token) => token + 1);
          setPending(null);
          mutation.reset();
          reload();
        }}
        onDismiss={() => {
          setPending(null);
          mutation.reset();
        }}
      />
    </section>
  );
}

export default UnitInterestPanel;
