"use client";

// Лентаи фаъолиятҳо/ёддоштҳо/намоишҳо.
//
// Фарқи он аз `CrmTimeline`: timeline рӯйдодҳои ГУЗАШТАи ғайритағйирпазирро
// нишон медиҳад (`TimelineEvent`-и сервер), вале ин ҷо сатрҳои ЗИНДА мебошанд —
// онҳо ҳолат, мӯҳлат ва амалҳои худро доранд («анҷом додан», «бекор кардан»).
//
// Компонент ба ягон типи домен вобаста НЕСТ: домен маълумоти худро ба шакли
// `CrmActivityFeedItem` меорад. Ин қасдан аст — типҳои `Activity`/`Showing`/
// `Note` ба agent-ҳои домен тааллуқ доранд ва ҳанӯз тайёр нестанд, ва ленти
// муштарак набояд аз онҳо вобаста бошад.
//
// Матни ҳолат ҳамчун `statusLabel` (аз `/crm/meta/statuses/`) меояд — ин ҷо
// ҳеҷ enum нест.

import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { useLocale } from "../../../../locale";
import { CrmActionMenu, type CrmActionMenuItem } from "./CrmActionMenu";
import { CrmDateTime } from "./CrmDateTime";
import { CrmEmptyState } from "./CrmEmptyState";
import { CrmErrorState } from "./CrmErrorState";
import { CrmLoadingState } from "./CrmLoadingState";
import { CrmStatusBadge } from "./CrmStatusBadge";
import { BADGE_TONES, crmColors, useCrmSharedStyles, type BadgeTone } from "./styles";

export interface CrmActivityFeedMeta {
  key: string;
  /** Матни тарҷумашуда. */
  label: string;
  value: ReactNode;
}

export interface CrmActivityFeedItem {
  id: string;
  /** Сарлавҳаи сатр — мавзӯи фаъолият ё сатри аввали ёддошт. */
  title: string;
  /** Навъ аз луғати `activity-types` (матни тайёр). */
  typeLabel?: string;
  /** Матни ҳолат (аз `/crm/meta/statuses/`). */
  statusLabel?: string;
  /** Коди ҳолат — танҳо барои оҳанги пешфарзи нишона. */
  statusCode?: string;
  statusTone?: BadgeTone;
  actor?: string | null;
  /** Кай рӯй дод / ба нақша гирифта шудааст. */
  occurredAt?: string | null;
  /** Мӯҳлат. */
  dueAt?: string | null;
  /** Мӯҳлат гузашт — сервер ҳисоб мекунад, на клиент. */
  overdue?: boolean;
  /** Матни пурра (ёддошт, натиҷа). */
  body?: string | null;
  href?: string | null;
  actions?: readonly CrmActionMenuItem[];
  meta?: readonly CrmActivityFeedMeta[];
}

export interface CrmActivityFeedProps {
  items: readonly CrmActivityFeedItem[];
  loading?: boolean;
  /** Паёми хатои АЛЛАКАЙ маҳаллисозишуда. */
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyHint?: string;
  /** Тугмаи амал дар ҳолати холӣ. */
  emptyAction?: ReactNode;
  hasMore?: boolean;
  onLoadMore?: () => void;
  loadingMore?: boolean;
  /** Номи дастраси рӯйхат; пешфарз — `crm.navigation.activities`. */
  ariaLabel?: string;
  /** Вақти «ҳозира» — барои тести детерминистӣ. */
  now?: Date | number;
  style?: CSSProperties;
}

export function CrmActivityFeed({
  items,
  loading = false,
  error = null,
  onRetry,
  emptyTitle,
  emptyHint,
  emptyAction,
  hasMore = false,
  onLoadMore,
  loadingMore = false,
  ariaLabel,
  now,
  style,
}: CrmActivityFeedProps) {
  const { t } = useLocale();
  useCrmSharedStyles();

  if (error !== null) return <CrmErrorState message={error} onRetry={onRetry} />;
  if (loading && items.length === 0) return <CrmLoadingState rows={3} />;
  if (items.length === 0) {
    return <CrmEmptyState title={emptyTitle} hint={emptyHint} action={emptyAction} />;
  }

  return (
    <div className="stack" style={{ gap: 10, ...style }}>
      <ul
        aria-label={ariaLabel ?? t("crm.navigation.activities")}
        aria-busy={loading ? true : undefined}
        style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}
      >
        {items.map((item) => (
          <li
            key={item.id}
            data-overdue={item.overdue ? "true" : undefined}
            style={{
              border: `1px solid ${item.overdue ? BADGE_TONES.danger.border : crmColors.border}`,
              borderLeft: `3px solid ${item.overdue ? crmColors.danger : crmColors.border}`,
              borderRadius: 8,
              background: crmColors.surface,
              padding: "12px 14px",
              display: "grid",
              gap: 6,
            }}
          >
            <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
              <div className="row" style={{ gap: 8, minWidth: 0 }}>
                <span style={{ fontWeight: 600 }}>
                  {item.href ? (
                    <Link href={item.href} className="crm-focusable">
                      {item.title}
                    </Link>
                  ) : (
                    item.title
                  )}
                </span>
                {item.statusLabel ? (
                  <CrmStatusBadge
                    label={item.statusLabel}
                    code={item.statusCode ?? null}
                    tone={item.statusTone}
                  />
                ) : null}
                {item.overdue ? (
                  <CrmStatusBadge label={t("crm.common.overdue")} tone="danger" />
                ) : null}
              </div>

              {item.actions && item.actions.length > 0 ? (
                <CrmActionMenu items={item.actions} />
              ) : null}
            </div>

            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {item.typeLabel ? <span>{item.typeLabel}</span> : null}
              {item.typeLabel && item.actor ? " · " : null}
              {item.actor ? <span>{item.actor}</span> : null}
              {(item.typeLabel || item.actor) && item.occurredAt ? " · " : null}
              {item.occurredAt ? (
                <CrmDateTime value={item.occurredAt} mode="relative" now={now} />
              ) : null}
              {item.dueAt ? (
                <>
                  {" · "}
                  <span>{t("crm.common.dateTo")}: </span>
                  <CrmDateTime
                    value={item.dueAt}
                    mode="auto"
                    tone={item.overdue ? "danger" : "default"}
                    now={now}
                  />
                </>
              ) : null}
            </p>

            {item.body ? (
              <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{item.body}</p>
            ) : null}

            {item.meta && item.meta.length > 0 ? (
              <dl
                style={{
                  margin: 0,
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
                  gap: 6,
                  fontSize: 12,
                }}
              >
                {item.meta.map((entry) => (
                  <div key={entry.key}>
                    <dt className="muted" style={{ margin: 0 }}>
                      {entry.label}
                    </dt>
                    <dd style={{ margin: 0 }}>{entry.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </li>
        ))}
      </ul>

      {hasMore && onLoadMore ? (
        <div className="row">
          <button
            type="button"
            className="bh-btn crm-focusable"
            data-variant="secondary"
            data-size="sm"
            onClick={onLoadMore}
            disabled={loadingMore}
            aria-busy={loadingMore || undefined}
          >
            {loadingMore ? t("crm.common.loadingMore") : t("crm.common.more")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default CrmActivityFeed;
