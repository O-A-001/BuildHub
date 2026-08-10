"use client";

// Панели гузаришҳои ҳолат — ЯК ҷои тугмаҳои `submit`/`approve`/`reject`/… .
//
// Компонент худаш ҳеҷ дархост намефиристад: он танҳо тугмаҳоро аз рӯи
// матритсаи `constants.ts` месозад, диалоги тасдиқ мекушояд ва сабабро ҷамъ
// мекунад. Дархостро саҳифа мефиристад — маҳз он `expected_version`-и тозаро
// дар даст дорад.

import { useCallback, useState } from "react";
import type { ReactNode } from "react";
import { useLocale } from "../../../locale";
import { FinanceDialog, FinanceField, controlStyle, financeColors } from "../shared";
import type { FinanceActionSpec } from "../constants";

export interface FinanceActionBarProps<TAction extends string> {
  /** Аз `budgetActionsFor`/`estimateActionsFor`/`periodActionsFor`. */
  actions: readonly FinanceActionSpec<TAction>[];
  /**
   * Амалро иҷро мекунад. `true` = муваффақ (диалог пӯшида мешавад);
   * `false` = хато (диалог кушода мемонад ва паёмро нишон медиҳад).
   */
  onRun: (action: TAction, reason: string) => Promise<boolean>;
  pending?: boolean;
  /** Паёми хатои АЛЛАКАЙ маҳаллисозишуда аз mutation-и саҳифа. */
  error?: string | null;
  /** `request_id`-и хатои охирин — дар диалог низ дида мешавад. */
  requestId?: string | null;
  /** Огоҳии иловагӣ дар диалог (масалан «snapshot сохта мешавад»). */
  hintFor?: (action: TAction) => string | undefined;
  disabled?: boolean;
  extra?: ReactNode;
}

export function FinanceActionBar<TAction extends string>({
  actions,
  onRun,
  pending = false,
  error = null,
  requestId = null,
  hintFor,
  disabled = false,
  extra,
}: FinanceActionBarProps<TAction>) {
  const { t } = useLocale();
  const [active, setActive] = useState<FinanceActionSpec<TAction> | null>(null);
  const [reason, setReason] = useState("");

  const close = useCallback(() => {
    setActive(null);
    setReason("");
  }, []);

  const confirm = useCallback(() => {
    if (active === null) return;
    void onRun(active.action, reason.trim()).then((ok) => {
      if (ok) close();
    });
  }, [active, close, onRun, reason]);

  if (actions.length === 0 && extra === undefined) return null;

  const needsReason = active?.requiresReason === true;
  const hint = active === null ? undefined : hintFor?.(active.action);

  return (
    <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
      {actions.map((spec) => (
        <button
          key={spec.action}
          type="button"
          className="bhf-focusable"
          disabled={disabled || pending}
          onClick={() => {
            setReason("");
            setActive(spec);
          }}
          style={
            spec.danger === true
              ? { borderColor: financeColors.danger, color: financeColors.danger }
              : undefined
          }
        >
          {t(spec.labelKey)}
        </button>
      ))}
      {extra}

      {active === null ? null : (
        <FinanceDialog
          open
          title={t(active.labelKey)}
          message={t("finance.common.confirmTitle")}
          danger={active.danger === true}
          pending={pending}
          error={error}
          confirmLabel={t(active.labelKey)}
          confirmDisabled={needsReason && reason.trim() === ""}
          onConfirm={confirm}
          onCancel={close}
        >
          {hint ? (
            <p className="muted" style={{ margin: 0 }}>
              {hint}
            </p>
          ) : null}

          <FinanceField
            label={t("finance.common.field.reason")}
            htmlFor="finance-action-reason"
            required={needsReason}
            hint={needsReason ? t("finance.common.reasonRequired") : undefined}
          >
            {({ describedBy, invalid }) => (
              <textarea
                id="finance-action-reason"
                rows={3}
                value={reason}
                aria-describedby={describedBy}
                onChange={(event) => setReason(event.target.value)}
                style={controlStyle(invalid)}
              />
            )}
          </FinanceField>

          {requestId ? (
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("finance.common.requestId")}: <code>{requestId}</code>
            </p>
          ) : null}
        </FinanceDialog>
      )}
    </div>
  );
}
