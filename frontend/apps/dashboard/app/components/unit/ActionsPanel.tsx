"use client";

// Панели амалҳо — ЯГОНА манбаи ҳақиқат `GET /units/{id}/allowed-actions/` аст.
// Ҳеҷ як рӯйхати ҳолат ё амал дар ин ҷо сахткод карда намешавад: тугмаҳо аз
// `actions` ва `allowed_status_transitions`-и ҷавоби backend сохта мешаванд.

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { statusLabel } from "@buildhub/i18n";
import type { AllowedActions, AllowedStatusTransition, Unit, UnitStatus } from "@buildhub/types";
import { useApiError } from "./useApiError";
import { useUnitLocale } from "./unitI18n";
import { useInventoryStyles } from "../coreStyles";
import { LabeledField, Modal, Section } from "./ui";

/** Амалҳое, ки танҳо гузаришанд ва тугмаи алоҳидаи худро надоранд. */
const LINK_ACTIONS = new Set(["view", "update", "change_price"]);

interface PanelProps {
  unit: Unit;
  allowed: AllowedActions;
  /** Баъди ҳар амали муваффақ ё ҳангоми 409 — маълумотро аз нав мегирад. */
  onRefetch: () => void;
}

export function ActionsPanel({ unit, allowed, onRefetch }: PanelProps) {
  const { t } = useUnitLocale();
  useInventoryStyles();
  const [statusTarget, setStatusTarget] = useState<UnitStatus | null>(null);
  const [statusOpen, setStatusOpen] = useState(false);
  const [reverseOpen, setReverseOpen] = useState(false);
  const [simpleAction, setSimpleAction] = useState<"archive" | "restore" | null>(null);

  const transitions = allowed.allowed_status_transitions;
  const shortcuts = allowed.actions.filter(
    (action) => !LINK_ACTIONS.has(action) && action !== "archive" && action !== "restore" && action !== "reverse_sale"
  );

  const openStatus = (target: UnitStatus | null) => {
    setStatusTarget(target);
    setStatusOpen(true);
  };

  const shortcutTarget = (action: string): UnitStatus | null => {
    // Тугмаҳои кӯтоҳро backend аз худи гузаришҳо месозад (reserve -> reserved).
    // Мақсад аз рӯи асоси калима ёфта мешавад — ҳеҷ ҳолат дар frontend сабт
    // намешавад; агар мувофиқат набошад, диалог бе интихоби пешакӣ мекушояд.
    const stem = action.endsWith("e") ? action.slice(0, -1) : action;
    return transitions.find((item) => item.to_status.startsWith(stem))?.to_status ?? null;
  };

  const hasAnything =
    transitions.length > 0 ||
    allowed.actions.some((action) => action !== "view");

  return (
    <Section title={t("units.actions.title")}>
      <div className="row" style={{ gap: 8 }}>
        {allowed.actions.includes("update") && (
          <Link href={`/units/${unit.id}/edit`}>
            <button type="button" className="bh-btn" data-variant="secondary">{t("action.update")}</button>
          </Link>
        )}
        {allowed.actions.includes("change_price") && (
          <Link href={`/units/${unit.id}/pricing`}>
            <button type="button" className="bh-btn" data-variant="secondary">{t("action.change_price")}</button>
          </Link>
        )}
        {transitions.length > 0 && (
          <button type="button" className="bh-btn" data-variant="primary" onClick={() => openStatus(null)}>
            {t("units.actions.changeStatus")}
          </button>
        )}
        {shortcuts.map((action) => (
          <button key={action} type="button" className="bh-btn" data-variant="secondary" onClick={() => openStatus(shortcutTarget(action))}>
            {t(`action.${action}`)}
          </button>
        ))}
        {allowed.actions.includes("archive") && (
          <button type="button" className="bh-btn" data-variant="secondary" onClick={() => setSimpleAction("archive")}>
            {t("action.archive")}
          </button>
        )}
        {allowed.actions.includes("restore") && (
          <button type="button" className="bh-btn" data-variant="secondary" onClick={() => setSimpleAction("restore")}>
            {t("action.restore")}
          </button>
        )}
        {allowed.actions.includes("reverse_sale") && (
          <button type="button" className="bh-btn" data-variant="secondary" onClick={() => setReverseOpen(true)}>
            {t("action.reverse_sale")}
          </button>
        )}
        {!hasAnything && <span className="muted">{t("units.actions.none")}</span>}
      </div>
      <p className="muted" style={{ fontSize: 12, margin: 0 }}>
        {t("units.actions.source")}
        {allowed.price_locked ? ` · ${t("units.detail.priceLocked")}` : ""}
      </p>

      {statusOpen && (
        <StatusChangeDialog
          unit={unit}
          transitions={transitions}
          initialTarget={statusTarget}
          onClose={() => setStatusOpen(false)}
          onDone={() => {
            setStatusOpen(false);
            onRefetch();
          }}
          onConflict={onRefetch}
        />
      )}
      {reverseOpen && (
        <ReverseSaleDialog
          unit={unit}
          onClose={() => setReverseOpen(false)}
          onDone={() => {
            setReverseOpen(false);
            onRefetch();
          }}
          onConflict={onRefetch}
        />
      )}
      {simpleAction && (
        <ArchiveRestoreDialog
          unit={unit}
          mode={simpleAction}
          onClose={() => setSimpleAction(null)}
          onDone={() => {
            setSimpleAction(null);
            onRefetch();
          }}
          onConflict={onRefetch}
        />
      )}
    </Section>
  );
}

interface DialogBase {
  unit: Unit;
  onClose: () => void;
  onDone: () => void;
  onConflict: () => void;
}

interface StatusDialogProps extends DialogBase {
  transitions: AllowedStatusTransition[];
  initialTarget: UnitStatus | null;
}

export function StatusChangeDialog({
  unit,
  transitions,
  initialTarget,
  onClose,
  onDone,
  onConflict,
}: StatusDialogProps) {
  const { client } = useAuth();
  const { t, locale } = useUnitLocale();
  const { error, setError, fail } = useApiError();
  const first = transitions[0];
  // `""` = ҳанӯз чизе интихоб нашуд; арзиши воқеӣ ҳамеша аз `transitions` меояд,
  // бинобар ин cast бехатар аст ва `changeUnitStatus` `UnitStatus`-и typed мегирад.
  const [target, setTarget] = useState<UnitStatus | "">(initialTarget ?? first?.to_status ?? "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const selected = transitions.find((item) => item.to_status === target) ?? null;
  const reasonRequired = selected?.requires_reason ?? false;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return; // муҳофизат аз ду маротиба зер кардан
    if (!target) return;
    if (reasonRequired && reason.trim() === "") {
      setError(t("dialog.reasonRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await client.changeUnitStatus(unit.id, target, unit.row_version, reason.trim());
      onDone();
    } catch (raised) {
      if (fail(raised)) onConflict();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t("dialog.changeStatusTitle")} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        {error && <div role="alert" className="error">{error}</div>}
        <LabeledField label={t("dialog.newStatusLabel")} htmlFor="bh-status-target">
          <select
            id="bh-status-target"
            value={target}
            onChange={(e) => setTarget(e.target.value as UnitStatus)}
            required
          >
            {transitions.map((item) => (
              <option key={item.to_status} value={item.to_status}>
                {statusLabel(locale, item.to_status)}
              </option>
            ))}
          </select>
        </LabeledField>
        <LabeledField
          label={`${t("dialog.reasonLabel")}${reasonRequired ? " *" : ""}`}
          htmlFor="bh-status-reason"
          hint={reasonRequired ? t("dialog.reasonRequired") : undefined}
        >
          <input
            id="bh-status-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required={reasonRequired}
            maxLength={255}
          />
        </LabeledField>
        <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
          <button type="submit" className="bh-btn" data-variant="primary" disabled={busy || transitions.length === 0}>
            {busy ? t("common.saving") : t("common.confirm")}
          </button>
          <button type="button" className="bh-btn" data-variant="secondary" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Бекор кардани фурӯш — амали ҶУДОГОНА (`POST /units/{id}/reverse-sale/`).
 * Ҳеҷ гоҳ ҳамчун гузариши оддии ҳолат пешниҳод намешавад ва сабаб ҳатмист.
 */
export function ReverseSaleDialog({ unit, onClose, onDone, onConflict }: DialogBase) {
  const { client } = useAuth();
  const { t } = useUnitLocale();
  const { error, setError, fail } = useApiError();
  const [reason, setReason] = useState("");
  const [contractId, setContractId] = useState("");
  const [reference, setReference] = useState("");
  const [approvedBy, setApprovedBy] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (reason.trim() === "") {
      setError(t("dialog.reasonRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await client.reverseUnitSale(
        unit.id,
        {
          reason: reason.trim(),
          contract_id: contractId.trim() || undefined,
          cancellation_reference: reference.trim() || undefined,
          approved_by: approvedBy.trim() || undefined,
        },
        unit.row_version
      );
      onDone();
    } catch (raised) {
      if (fail(raised)) onConflict();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t("dialog.reverseSaleTitle")} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        {error && <div role="alert" className="error">{error}</div>}
        <LabeledField label={`${t("dialog.reasonLabel")} *`} htmlFor="bh-reverse-reason">
          <input
            id="bh-reverse-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            maxLength={255}
          />
        </LabeledField>
        <div className="bhinv-form-grid">
          <LabeledField label={t("field.code")} htmlFor="bh-reverse-contract">
            <input
              id="bh-reverse-contract"
              value={contractId}
              onChange={(e) => setContractId(e.target.value)}
            />
          </LabeledField>
          <LabeledField label={t("field.externalReference")} htmlFor="bh-reverse-ref">
            <input
              id="bh-reverse-ref"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </LabeledField>
          <LabeledField label={t("units.history.actor")} htmlFor="bh-reverse-approved">
            <input
              id="bh-reverse-approved"
              value={approvedBy}
              onChange={(e) => setApprovedBy(e.target.value)}
            />
          </LabeledField>
        </div>
        <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
          <button type="submit" className="bh-btn" data-variant="primary" disabled={busy}>
            {busy ? t("common.saving") : t("common.confirm")}
          </button>
          <button type="button" className="bh-btn" data-variant="secondary" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface ArchiveDialogProps extends DialogBase {
  mode: "archive" | "restore";
}

export function ArchiveRestoreDialog({
  unit,
  mode,
  onClose,
  onDone,
  onConflict,
}: ArchiveDialogProps) {
  const { client } = useAuth();
  const { t } = useUnitLocale();
  const { error, setError, fail } = useApiError();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === "archive") await client.archiveUnit(unit.id, unit.row_version, reason.trim());
      else await client.restoreUnit(unit.id, unit.row_version, reason.trim());
      onDone();
    } catch (raised) {
      if (fail(raised)) onConflict();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={mode === "archive" ? t("common.archive") : t("common.restore")}
      onClose={onClose}
    >
      <form className="stack" onSubmit={submit}>
        {error && <div role="alert" className="error">{error}</div>}
        <p className="muted" style={{ margin: 0 }}>
          {mode === "archive" ? t("dialog.confirmArchive") : t("dialog.confirmRestore")}
        </p>
        <LabeledField label={t("dialog.reasonLabel")} htmlFor="bh-archive-reason">
          <input
            id="bh-archive-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={255}
          />
        </LabeledField>
        <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
          <button type="submit" className="bh-btn" data-variant="primary" disabled={busy}>
            {busy ? t("common.saving") : t("common.confirm")}
          </button>
          <button type="button" className="bh-btn" data-variant="secondary" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
