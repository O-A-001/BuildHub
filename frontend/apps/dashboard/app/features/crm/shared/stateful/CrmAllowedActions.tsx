"use client";

// Тугмаҳои амал, ки СЕРВЕР иҷозат додааст.
//
// ҚОИДАИ ҚАТЪӢ: гузаришҳои ҳолат ҳеҷ гоҳ дар frontend ҳисоб намешаванд. Ин ҷо
// ягон шарти намуди «агар ҳолат `new` бошад, тугмаи `qualify`-ро нишон деҳ»
// НЕСТ ва набояд пайдо шавад. Ягона манбаъ — ҷавоби
// `GET .../{id}/allowed-actions/` (`useAllowedActions`).
//
// ЧАРО ҲАНГОМИ БОРКУНӢ ТУГМАҲО НАМОЁН, ВАЛЕ ҒАЙРИФАЪОЛАНД. Ду роҳи дигар
// бадтаранд: (1) ҷои холӣ — панели амалҳо баъди ҷавоб «мепарад» ва корбар ба
// тугмаи дигар мезанад; (2) тугмаҳои ФАЪОЛ — корбар амалеро мефиристад, ки
// сервер онро рад мекунад. Тугмаи ғайрифаъол ҷойро нигоҳ медорад ва ҳеҷ
// дархости нодуруст намефиристад. Баъди ҷавоб танҳо амалҳои воқеан
// иҷозатдодашуда мемонанд.
//
// `requires_reason` ва `required_permission` низ аз ҳамон ҷавоб мегиранд ва ба
// `onSelect` дода мешаванд: домен мефаҳмад, ки пеш аз иҷро диалоги сабабро
// кушояд ё не, ва кадом иҷозатро дар паёми рад номбар кунад.

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import type { UUID } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import { CrmErrorState } from "../components";
import { useCrmSharedStyles } from "../components/styles";
import { useCrmError } from "../errors";
import {
  useAllowedActions,
  type CrmAllowedActionsKind,
  type CrmAllowedActionsLoader,
} from "../hooks";

/** Он чизе, ки сервер дар бораи як амал гуфтааст. */
export interface CrmAllowedActionContext {
  action: string;
  /** Пеш аз иҷро диалоги сабаб лозим аст. */
  requiresReason: boolean;
  /** Коди иҷозате, ки сервер санҷид; `null` агар домен онро надиҳад. */
  requiredPermission: string | null;
  /** `row_version`-и тоза барои `expected_version`-и дархости навбатӣ. */
  rowVersion: number | null;
}

export interface CrmAllowedActionItem {
  /** Коди амали backend (`cancel`, `mark-won`, `convert` ...). */
  action: string;
  /** Матни ТАЙЁРИ тарҷумашуда — ин компонент луғати домениро намедонад. */
  label: string;
  onSelect: (context: CrmAllowedActionContext) => void;
  /** Амали бебозгашт — тугма сурх мешавад. */
  danger?: boolean;
  /**
   * Тугмаро новобаста аз ҷавоби сервер мебандад.
   *
   * Барои ҳолати «mutation дар ҳоли иҷро» лозим аст: сервер амалро иҷозат
   * медиҳад, вале ҳозир пахши дуюм зиёдатист.
   */
  disabled?: boolean;
  /** `title`-и тугма (тавзеҳи кӯтоҳ). */
  hint?: string;
}

export interface CrmAllowedActionsProps {
  kind: CrmAllowedActionsKind;
  /** `null` = объект ҳанӯз интихоб нашудааст; ҳеҷ дархост намеравад. */
  id: UUID | null;
  /** Ҳамаи амалҳои ЭҲТИМОЛӢ; аз онҳо танҳо иҷозатдодашуда render мешаванд. */
  items: readonly CrmAllowedActionItem[];
  /** Loader-и ошкоро, агар домен онро ба реестр набаста бошад. */
  load?: CrmAllowedActionsLoader;
  enabled?: boolean;
  /**
   * Ҳар тағйири ин рақам хонишро такрор мекунад.
   *
   * Баъди ҳар mutation `row_version` ва рӯйхати амалҳо кӯҳна мешаванд —
   * волид рақамро зиёд мекунад ва панел маълумоти тозаро мегирад. Рақам
   * (на объект) қасдан аст: вобастагии `useEffect` бояд ибтидоӣ бошад,
   * вагарна ҳар render хонишро аз нав оғоз мекард.
   */
  refreshToken?: number;
  /** Волидро аз `row_version`-и тоза огоҳ мекунад (барои `expected_version`). */
  onRowVersion?: (rowVersion: number | null) => void;
  /** Матн, агар сервер ҳеҷ яке аз амалҳои маълумро иҷозат надиҳад. */
  emptyLabel?: string;
  compact?: boolean;
  style?: CSSProperties;
}

export function CrmAllowedActions({
  kind,
  id,
  items,
  load,
  enabled = true,
  refreshToken,
  onRowVersion,
  emptyLabel,
  compact = false,
  style,
}: CrmAllowedActionsProps) {
  const { t } = useLocale();
  const { message } = useCrmError();
  useCrmSharedStyles();
  const state = useAllowedActions(kind, id, { load, enabled });
  const { reload, rowVersion } = state;

  // --- хониши такрорӣ баъди mutation ---
  const seenToken = useRef(refreshToken);
  useEffect(() => {
    if (refreshToken === undefined) return;
    if (seenToken.current === refreshToken) return;
    seenToken.current = refreshToken;
    reload();
  }, [refreshToken, reload]);

  // --- огоҳии волид дар бораи версияи тоза ---
  const notifyRef = useRef(onRowVersion);
  useEffect(() => {
    notifyRef.current = onRowVersion;
  });
  useEffect(() => {
    notifyRef.current?.(rowVersion);
  }, [rowVersion]);

  if (id === null || !enabled) return null;

  if (state.error !== null && state.error !== undefined) {
    return (
      <CrmErrorState
        compact
        message={message(state.error)}
        onRetry={reload}
        retryLabel={t("crm.common.retry")}
        style={style}
      />
    );
  }

  // Ҳангоми боркунӣ ҳанӯз намедонем, ки сервер чиро иҷозат медиҳад — ҳамаи
  // номзадҳо ғайрифаъол нишон дода мешаванд.
  const loading = state.loading;
  const visible = loading ? items : items.filter((item) => state.can(item.action));

  if (!loading && visible.length === 0) {
    return (
      <p className="muted" style={{ margin: 0, fontSize: 13, ...style }}>
        {emptyLabel ?? t("crm.permissions.actionUnavailable")}
      </p>
    );
  }

  return (
    <div
      className="row"
      role="group"
      aria-label={t("crm.common.actions")}
      aria-busy={loading}
      style={{ gap: 8, ...style }}
    >
      {visible.map((item) => (
        <button
          key={item.action}
          type="button"
          className="bh-btn crm-focusable"
          // Амали хатарнок (бойгонӣ, бекоркунӣ) аз дигарон бо ранг ВА матни
          // худ фарқ мекунад; боқимонда тугмаҳои дуюмдараҷаанд — амали асосии
          // саҳифа дар сарлавҳа аст, на ин ҷо.
          data-variant={item.danger === true ? "danger" : "secondary"}
          data-size={compact ? "sm" : "md"}
          // Локатори устувори амал: `crm-action-<коди backend>`. Матни намоёни
          // тугма ҳам динамикӣ (аз домен) ва ҳам тарҷумашаванда аст, бинобар ин
          // ҳар локатори матнӣ ба забон вобаста мешуд. Код ҳамонест, ки
          // `GET .../allowed-actions/` бармегардонад.
          data-testid={`crm-action-${item.action}`}
          disabled={loading || item.disabled === true}
          title={item.hint}
          onClick={() =>
            item.onSelect({
              action: item.action,
              requiresReason: state.requiresReason(item.action),
              requiredPermission: state.requiredPermission(item.action),
              rowVersion,
            })
          }
        >
          {item.label}
        </button>
      ))}
      {loading ? (
        <span className="muted" role="status" aria-live="polite" style={{ fontSize: 12 }}>
          {t("crm.common.loading")}
        </span>
      ) : null}
    </div>
  );
}

export default CrmAllowedActions;
