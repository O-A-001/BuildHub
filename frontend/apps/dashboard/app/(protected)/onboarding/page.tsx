"use client";

// Оғози кор (Phase 11.3) — ҳашт қадами `GET /api/v1/onboarding/`.
//
// *** ҚАДАМҲО АЗ СЕРВЕР МЕОЯНД, НА АЗ РӮЙХАТИ МАҲАЛЛӢ ***
// Реестри қадамҳо дар `apps/companies/onboarding_steps.py` мезияд ва ҳар
// қадам шарти ВОҚЕИИ худро дорад. Такрори он дар frontend маънои ду
// ҳақиқат дошт: сервер мегуфт «шарт иҷро нашуд», UI мегуфт «тайёр».
//
// *** ЧАРО ТУГМАИ «ИҶРО ШУД» БА `satisfied` ТАКЯ МЕКУНАД, НА БА `status` ***
// Ҷавоб ДУ майдон дорад: `status` қарори САБТШУДАИ корбар аст, `satisfied` —
// ҳолати ЗИНДАИ домен. Тугмаи ҳамеша фаъол корбарро ба 422-и такрорӣ мебурд;
// тугмаи ба `status` вобаста бошад қадами «тасдиқшуда, вале акнун вайрон»-ро
// (лоиҳа нест карда шуд) ҳамчун тайёр нишон медод. Танҳо `satisfied` ба ҳарду
// савол ҷавоби дуруст медиҳад.
//
// *** ЧАРО КАЛИДИ ЛУҒАТ АЗ КОД СОХТА МЕШАВАД, НА АЗ `title_key`-и СЕРВЕР ***
// Backend `title_key = "onboarding.steps.<code>.title"` мефиристад, вале
// луғати `@buildhub/i18n` калиди `saas.onboardingStep.<code>`-ро дорад — ду
// қарордоди ҷудо, ки дар як мавҷ ба ҳам оварда нашудаанд. Истифодаи
// `title_key`-и сервер ҳамаи ҳашт сарлавҳаро ба калиди ХОМ табдил медод
// (§127). Ҳамон рамз дар ҳарду тараф ҳаст, бинобар ин калид аз РАМЗ сохта
// мешавад ва тести қарордод рамзҳоро бо Python мебандад.

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import type { OnboardingState, OnboardingStep } from "@buildhub/types";
import { useLocale } from "../../locale";
import {
  SAAS_NAMESPACES,
  SAAS_PERMISSIONS,
  SaasErrorState,
  SaasGuard,
  SaasLoadingState,
  SaasPageHeader,
  SaasStatusBadge,
  countText,
  dateText,
  saasRoutes,
  useSaasError,
  useSaasMutation,
  useSaasQuery,
} from "../../features/saas/shared";
import { ONBOARDING_STATUS_TONES } from "../../features/saas/shared/styles";

export default function OnboardingPage() {
  // Backend `company.manage`-ро талаб мекунад (ниг. `views_onboarding.py`) —
  // гейти UI ҳамон рамзро мегирад, на `subscription.view`-и пешфарз.
  return (
    <SaasGuard code={SAAS_PERMISSIONS.companyManage}>
      <OnboardingBody />
    </SaasGuard>
  );
}

function OnboardingBody() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  const router = useRouter();
  const errors = useSaasError();

  const query = useSaasQuery<OnboardingState>(() => client.saas.onboarding.state(), {
    keepPreviousData: true,
  });
  const { data, setData } = query;

  // Хатои охирини АМАЛ (на хатои хониш) — он дар паҳлӯи ҳамон қадам нишон
  // дода мешавад, вагарна корбар намедонист, кадом тугма ноком шуд.
  const [actionError, setActionError] = useState<{ step: string; error: unknown } | null>(null);

  const onDone = useCallback(
    (state: OnboardingState) => {
      setActionError(null);
      setData(state);
    },
    [setData]
  );

  const complete = useSaasMutation(
    (code: string) => client.saas.onboarding.completeStep(code),
    { onSuccess: onDone }
  );
  const skip = useSaasMutation((code: string) => client.saas.onboarding.skipStep(code), {
    onSuccess: onDone,
  });
  const finish = useSaasMutation(() => client.saas.onboarding.finish(), {
    onSuccess: (state: OnboardingState) => {
      onDone(state);
      router.replace("/dashboard");
    },
  });

  const runStep = useCallback(
    async (code: string, action: "complete" | "skip") => {
      setActionError(null);
      const outcome =
        action === "complete" ? await complete.mutate(code) : await skip.mutate(code);
      if (outcome.status === "error") setActionError({ step: code, error: outcome.error });
    },
    [complete, skip]
  );

  const runFinish = useCallback(async () => {
    setActionError(null);
    const outcome = await finish.mutate();
    if (outcome.status === "error") setActionError({ step: "finish", error: outcome.error });
  }, [finish]);

  // --- тугмаи «Анҷом» -------------------------------------------------------
  // Он ТАНҲО вақте фаъол мешавад, ки ҳамаи қадамҳои ҲАТМИИ ДИГАР шарти
  // воқеии худро қонеъ кунанд — маҳз ҳамон шарти `_finish_ready`-и backend.
  // Рӯйхат аз ҶАВОБ гирифта мешавад, на аз собити маҳаллӣ: реестри сервер
  // манбаи ягона аст.
  const pendingRequired = useMemo(
    () =>
      (data?.steps ?? []).filter(
        (step) => step.required && step.code !== "finish" && !step.satisfied
      ),
    [data]
  );
  const canFinish = data !== null && pendingRequired.length === 0;

  const busy = complete.loading || skip.loading || finish.loading;

  if (query.loading && data === null) {
    return <SaasLoadingState variant="panel" rows={8} label={t("saas.common.loading")} />;
  }

  if (query.error !== null && data === null) {
    return (
      <SaasErrorState
        variant={errors.isForbidden(query.error) ? "forbidden" : "error"}
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error) || null}
        onRetry={query.reload}
      />
    );
  }

  if (data === null) return null;

  const completed = data.status === "completed";

  return (
    <div className="stack" style={{ gap: 16 }}>
      <SaasPageHeader
        title={t("saas.onboarding.title")}
        subtitle={t("saas.onboarding.subtitle")}
        badges={
          <SaasStatusBadge
            code={data.status}
            namespace={SAAS_NAMESPACES.onboardingStatus}
            toneMap={ONBOARDING_STATUS_TONES}
            withDot
          />
        }
        actions={<Link href={saasRoutes.settings}>{t("saas.company.settingsTitle")}</Link>}
        meta={
          // «2 / 8» — матни ТАРКИБӢ аз ҷузъҳо, бе шаблон (қоидаи луғати модул).
          <span className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <span data-testid="onboarding-progress">
              {t("saas.onboarding.progress")}: {countText(locale, data.completed_count)}{" "}
              {t("saas.onboarding.of")} {countText(locale, data.total)}
            </span>
            <span className="muted">{countText(locale, data.progress_percent)}%</span>
            {data.completed_at === null ? null : (
              <span className="muted">
                {t("saas.onboarding.completed")}: {dateText(locale, data.completed_at)}
              </span>
            )}
          </span>
        }
      />

      {/* Навори пешрафт: `aria-valuemax` ҳудуди ВОҚЕӢ аст (8), на 100 — барои
          экранхон «2 аз 8» аз «25%» хеле фаҳмотар аст. */}
      <div
        role="progressbar"
        aria-label={t("saas.onboarding.progress")}
        aria-valuenow={data.completed_count}
        aria-valuemin={0}
        aria-valuemax={data.total}
        aria-valuetext={`${data.completed_count} ${t("saas.onboarding.of")} ${data.total}`}
        style={{ height: 8, borderRadius: 999, background: "#e5e7eb", overflow: "hidden" }}
      >
        <span
          aria-hidden="true"
          data-testid="onboarding-fill"
          style={{
            display: "block",
            height: "100%",
            width: `${Math.min(100, Math.max(0, data.progress_percent))}%`,
            background: "#2563eb",
          }}
        />
      </div>

      <ol className="stack" style={{ listStyle: "none", margin: 0, padding: 0, gap: 12 }}>
        {data.steps.map((step) => (
          <StepRow
            key={step.code}
            step={step}
            busy={busy}
            disabled={completed}
            error={actionError?.step === step.code ? actionError.error : null}
            onComplete={() => void runStep(step.code, "complete")}
            onSkip={() => void runStep(step.code, "skip")}
          />
        ))}
      </ol>

      <section className="stack" style={{ gap: 8 }}>
        {!canFinish ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("saas.onboarding.finishBlocked")} {t("saas.onboarding.pendingSteps")}:{" "}
            {pendingRequired.map((step) => stepTitle(t, step.code)).join(", ")}
          </p>
        ) : null}

        {actionError?.step === "finish" ? (
          <OnboardingActionError error={actionError.error} />
        ) : null}

        <div className="row">
          <button
            type="button"
            data-testid="onboarding-finish"
            // Ҳамон шарти `_finish_ready`-и backend; бе он тугма ҳамеша 422
            // мегирифт ва корбар сабабро намедид.
            disabled={!canFinish || busy || completed}
            onClick={() => void runFinish()}
          >
            {finish.loading ? t("saas.common.saving") : t("saas.onboarding.finish")}
          </button>
        </div>

        {completed ? (
          <p className="muted" style={{ margin: 0 }}>
            {t("saas.onboarding.completedHint")}
          </p>
        ) : null}
      </section>
    </div>
  );
}

// =============================================================================
// Як қадам
// =============================================================================

interface StepRowProps {
  step: OnboardingStep;
  busy: boolean;
  disabled: boolean;
  error: unknown;
  onComplete: () => void;
  onSkip: () => void;
}

function StepRow({ step, busy, disabled, error, onComplete, onSkip }: StepRowProps) {
  const { t } = useLocale();

  return (
    <li
      className="stack"
      data-step={step.code}
      data-status={step.status}
      data-satisfied={step.satisfied ? "true" : "false"}
      style={{ gap: 6, border: "1px solid #e5e7eb", borderRadius: 10, padding: 12 }}
    >
      <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <strong>{stepTitle(t, step.code)}</strong>
        <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          <span className="muted" style={{ fontSize: 12 }}>
            {step.required ? t("saas.onboarding.required") : t("saas.onboarding.optional")}
          </span>
          <SaasStatusBadge
            code={step.status}
            namespace={SAAS_NAMESPACES.onboardingStatus}
            toneMap={ONBOARDING_STATUS_TONES}
            withDot
          />
        </span>
      </div>

      <p className="muted" style={{ margin: 0 }}>
        {stepHint(t, step.code)}
      </p>

      {/* Шарти ЗИНДА ҳамеша дар DOM аст — корбар мебинад, ки чаро тугма баста. */}
      {!step.satisfied ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("saas.onboarding.notSatisfied")}
        </p>
      ) : null}

      {error !== null ? <OnboardingActionError error={error} /> : null}

      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          data-testid={`onboarding-complete-${step.code}`}
          // `satisfied` дарвозаи ягона: бе он ҳар клик 422 мегирифт.
          disabled={disabled || busy || !step.satisfied || step.status === "completed"}
          onClick={onComplete}
        >
          {t("saas.onboarding.markDone")}
        </button>

        {/* «Гузаштан» ТАНҲО барои қадами ғайриҳатмӣ вуҷуд дорад — сервер
            қадами ҳатмиро 422 `step_is_required` мекунад ва тугмаи ҳамеша
            ноком роҳи бадтарин мебуд. */}
        {step.required ? null : (
          <button
            type="button"
            data-testid={`onboarding-skip-${step.code}`}
            disabled={disabled || busy || step.status === "skipped"}
            onClick={onSkip}
          >
            {t("saas.onboarding.skip")}
          </button>
        )}
      </div>
    </li>
  );
}

/**
 * Хатои амали қадам бо САБАБИ ВОҚЕӢ.
 *
 * `onboarding_step_invalid` (422) ҳамеша `details.reason`-и МОШИНӢ дорад —
 * маҳз он ба корбар мегӯяд, ки «аввал лоиҳа созед», на паёми умумии
 * «дархост қабул нашуд».
 */
function OnboardingActionError({ error }: { error: unknown }) {
  const { t } = useLocale();
  const errors = useSaasError();

  const reason = invalidReason(error);
  const reasonKey = reason === "" ? "" : `saas.onboarding.reason.${reason}`;
  const reasonText = reasonKey === "" ? "" : t(reasonKey);

  return (
    <SaasErrorState
      variant={errors.isBusinessRule(error) ? "businessRule" : "error"}
      message={reasonText !== "" && reasonText !== reasonKey ? reasonText : errors.message(error)}
      requestId={errors.requestId(error)}
      compact
    />
  );
}

/** `details.reason`-и 422 `onboarding_step_invalid`; сатри холӣ агар набошад. */
function invalidReason(error: unknown): string {
  if (!(error instanceof ApiClientError)) return "";
  if (error.code !== "onboarding_step_invalid") return "";
  const details = error.details;
  if (details === null || typeof details !== "object" || Array.isArray(details)) return "";
  const reason = (details as { reason?: unknown }).reason;
  return typeof reason === "string" ? reason : "";
}

/** Сарлавҳаи қадам аз РАМЗ (ниг. сарлавҳаи файл), на аз `title_key`. */
function stepTitle(t: (key: string) => string, code: string): string {
  const key = `${SAAS_NAMESPACES.onboardingStep}.${code}`;
  const label = t(key);
  return label === key ? code : label;
}

function stepHint(t: (key: string) => string, code: string): string {
  const key = `saas.onboarding.hint.${code}`;
  const label = t(key);
  return label === key ? "" : label;
}
