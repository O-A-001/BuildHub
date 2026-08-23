"use client";

// Бекор кардан ва барқарор кардани ОБУНА (P0-1).
//
// *** ЧАРО ИН ПАНЕЛ ЛОЗИМ ШУД ***
// Ҳарду сарҳад аз Phase 11.10 кор мекунанд, методҳои мизоҷ вуҷуд доранд
// (`api-client/src/saas/subscription.ts`), тарҷумаҳо вуҷуд доранд
// (`saas.subscription.cancel|resume`) — вале ҳеҷ компонент онҳоро даъват
// намекард. Саҳифаи обуна `cancel_at_period_end`-ро НИШОН медод ва онро
// тағйир дода наметавонист. SaaS-е, ки муштарӣ обунаи худро бекор карда
// наметавонад, дар бисёр ҳудудҳо масъалаи ҳуқуқӣ ва ҳама ҷо масъалаи эътимод
// аст.
//
// *** ЧАРО ДУ РОҲИ БЕКОРКУНӢ ЯК ТУГМА НЕСТ ***
// `services_subscription.cancel` ду роҳи КОМИЛАН ҷудо дорад:
//
//   * `at_period_end=true` (пешфарз) — обуна ҲОЗИР кор мекунад, танҳо парчам
//     гузошта мешавад ва `ends_at` ба охири давра меафтад;
//   * `at_period_end=false` — ҳолат фавран `cancelled` мешавад ва рӯзҳои
//     боқимондаи ПАРДОХТШУДА месӯзанд.
//
// Роҳи дуюм бебозгашт аст, бинобар ин он аз паси дарвозаи ОШКОР мегузарад —
// ҳамон нақшаи `downgrade-force`-и саҳифаи планҳо (§12): байрақи пинҳон не,
// сандуқи ошкор бо огоҳии худаш.
//
// *** ЧАРО «БАРҚАРОРСОЗӢ» ДАР ҲОЛАТИ `suspended` НЕСТ ***
// `reactivate` ду дарвоза дорад ва ҳарду дар backend АМИҚ асоснок шудаанд:
// ҳисобномаи пардохтнашуда ва ҳолати `suspended`. Ширкате, ки маҳз барои
// напардохтан хомӯш шудааст, набояд бо ЯК дархост худашро зинда кунад — роҳи
// ягона пардохт аст (`PAYMENT_ONLY_TRANSITIONS`). Тугмае, ки ҲАМЕША хато
// медиҳад, аз набудани тугма бадтар аст, бинобар ин он ҷо танҳо роҳи
// ҳисобномаҳо нишон дода мешавад.

import { useCallback, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { Subscription } from "@buildhub/types";
import { Button, Panel, bhFont } from "@buildhub/ui";
import { useLocale } from "../../locale";
import {
  SAAS_PERMISSIONS,
  SaasConfirmDialog,
  saasRoutes,
  useSaasError,
  useSaasMutation,
} from "./shared";

export interface SubscriptionActionsProps {
  subscription: Subscription;
  /** Ҷавоби сервер — саҳифа онро БЕ дархости дуюм ба экран мебарорад. */
  onChanged: (next: Subscription) => void;
}

/** Ҳолатҳое, ки дар онҳо обуна аллакай мурдааст ва зинда карда мешавад. */
const DEAD_STATUSES: ReadonlySet<string> = new Set(["cancelled", "expired"]);

export function SubscriptionActions({ subscription, onChanged }: SubscriptionActionsProps) {
  const { client, hasPermission } = useAuth();
  const { t } = useLocale();
  const errors = useSaasError();

  const canChange = hasPermission(SAAS_PERMISSIONS.changePlan);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [immediate, setImmediate] = useState(false);
  const [notice, setNotice] = useState<"cancelled" | "resumed" | null>(null);

  const cancel = useSaasMutation(
    (body: { at_period_end: boolean; reason: string }) =>
      client.saas.subscription.cancel(body),
    {
      onSuccess: (next: Subscription) => {
        setDialogOpen(false);
        setImmediate(false);
        setNotice("cancelled");
        onChanged(next);
      },
    }
  );

  const resume = useSaasMutation(() => client.saas.subscription.reactivate(), {
    onSuccess: (next: Subscription) => {
      setNotice("resumed");
      onChanged(next);
    },
  });

  const openDialog = useCallback(() => {
    setNotice(null);
    setImmediate(false);
    cancel.reset();
    setDialogOpen(true);
  }, [cancel]);

  const closeDialog = useCallback(() => {
    if (cancel.loading) return;
    setDialogOpen(false);
  }, [cancel.loading]);

  const onConfirm = useCallback(
    (reason: string) => {
      void cancel.mutate({ at_period_end: !immediate, reason });
    },
    [cancel, immediate]
  );

  const onResume = useCallback(() => {
    setNotice(null);
    void resume.mutate();
  }, [resume]);

  // Обуна ё бекор карда шудааст (парчам), ё аллакай мурдааст -> барқарорсозӣ.
  // `cancel_at_period_end` ва `status="cancelled"` ду чизи ГУНОГУНанд, вале
  // барои ИН қарор ҳарду ба ҳамон тугма мебаранд.
  const resumable = subscription.cancel_at_period_end || DEAD_STATUSES.has(subscription.status);
  const suspended = subscription.status === "suspended";

  return (
    <Panel as="section" style={{ display: "grid", gap: 10 }} data-testid="subscription-lifecycle">
      <h2 style={{ margin: 0, fontSize: bhFont.size.cardTitle, fontWeight: 600 }}>
        {t("saas.subscription.lifecycle")}
      </h2>

      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {resumable ? t("saas.subscription.resumeHint") : t("saas.subscription.cancelHint")}
      </p>

      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {resumable ? (
          <Button
            variant="secondary"
            data-testid="subscription-reactivate"
            onClick={onResume}
            disabled={!canChange || resume.loading}
          >
            {t("saas.subscription.resume")}
          </Button>
        ) : (
          <Button
            variant="secondary"
            data-testid="subscription-cancel"
            onClick={openDialog}
            disabled={!canChange}
          >
            {t("saas.subscription.cancel")}
          </Button>
        )}

        {/*
          Ҳолати `suspended` бо ЯК дархост зинда намешавад (ниг. сарлавҳаи
          файл) — ягона роҳи воқеӣ пардохти ҳисобнома аст.
        */}
        {suspended ? (
          <Link className="bh-btn" data-variant="primary" href={saasRoutes.invoices}>
            {t("saas.billing.invoices")}
          </Link>
        ) : null}
      </div>

      {canChange ? null : (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {`${t("saas.common.requiredPermission")}: ${SAAS_PERMISSIONS.changePlan}`}
        </p>
      )}

      {notice === null ? null : (
        <p role="status" style={{ margin: 0, fontWeight: 600 }}>
          {notice === "cancelled"
            ? t("saas.subscription.cancelScheduled")
            : t("saas.subscription.resumeDone")}
        </p>
      )}

      {/*
        Хатои барқарорсозӣ маҳз матни ХУДАШРО мегирад: «ҳисобномаи
        пардохтнашуда» ва «танҳо бо пардохт» ду ҚАРОРи гуногунро ба корбар
        мегӯянд, ва матни умумии «хатогӣ» маҳз ҳамон фарқро нобуд мекард.
      */}
      {resume.error === null ? null : (
        <div className="stack" style={{ gap: 4 }}>
          <p
            data-testid="subscription-reactivate-error"
            role="alert"
            className="error"
            style={{ margin: 0 }}
          >
            {errors.message(resume.error)}
          </p>
          {errors.isBusinessRule(resume.error) ? (
            <Link href={saasRoutes.invoices}>{t("saas.billing.invoices")}</Link>
          ) : null}
        </div>
      )}

      <SaasConfirmDialog
        open={dialogOpen}
        title={t("saas.subscription.cancelTitle")}
        message={
          immediate
            ? t("saas.subscription.cancelImmediateHint")
            : t("saas.subscription.cancelHint")
        }
        reasonLabel={t("saas.subscription.cancelReason")}
        reasonHint={t("saas.subscription.cancelReasonHint")}
        pending={cancel.loading}
        error={cancel.error === null ? null : errors.message(cancel.error)}
        onConfirm={onConfirm}
        onCancel={closeDialog}
      >
        <label className="row" style={{ gap: 8, alignItems: "flex-start" }}>
          <input
            type="checkbox"
            data-testid="subscription-cancel-immediate"
            checked={immediate}
            disabled={cancel.loading}
            onChange={(event) => setImmediate(event.target.checked)}
          />
          <span className="stack" style={{ gap: 2 }}>
            <span style={{ fontWeight: 600, fontSize: 13 }}>
              {t("saas.subscription.cancelImmediate")}
            </span>
            <span className="muted" style={{ fontSize: 12 }}>
              {t("saas.subscription.cancelImmediateHint")}
            </span>
          </span>
        </label>
      </SaasConfirmDialog>
    </Panel>
  );
}
