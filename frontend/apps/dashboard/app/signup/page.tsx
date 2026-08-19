"use client";

// Бақайдгирии ширкати нав (Phase 11.2) — `POST /api/v1/signup/`.
//
// *** ЧАРО ИН САҲИФА БЕРУН АЗ `(protected)` АСТ ***
// Онро корбари ҲАНӮЗ НОМАЪЛУМ мекушояд: на сессия ҳаст, на ширкат, на
// иҷозат. `app/(protected)/layout.tsx` бе `me`/`companyId` ба `/login`
// redirect мекунад — яъне саҳифаи бақайдгирӣ дар он дарахт умуман кушода
// намешуд. Ҷои он маҳз дар паҳлӯи `app/login/page.tsx` аст.
//
// *** ҚАДАМ ДАР URL, НА ДАР `useState` ***
// Панҷ қадам дар `?step=` нигоҳ дошта мешаванд (`useQueryState`). Ин ороиш
// нест: корбар дар қадами «План» саҳифаро нав мекунад (ё браузер онро худаш
// бор мекунад) ва бо ҳолати дарунӣ ҳамаи маълумоти пуркарда ба қадами аввал
// бармегашт. Ҳоло навсозӣ ҳамон қадамро нигоҳ медорад, ва тугмаи «бозгашт»-и
// браузер аз қадам ба қадам мегузарад.
//
// ЭЗОҲ: маҳз ҚАДАМ дар URL мемонад, на маълумоти форма. Парол ҳеҷ гоҳ ба
// сатри суроға намеафтад — он дар ҳолати компонент мемонад.
//
// *** `Idempotency-Key`: ЯК КАЛИД БА ЯК ПАЙКАРАИ ДАРХОСТ ***
// `SignupView` бо `@idempotent("saas_signup")` пӯшида шудааст ва калид
// ҲАТМИСТ. Ду дом ин ҷо ба ҳам мерасанд ва ҳарду сабти воқеии
// `apps/common/idempotency.py` мебошанд:
//
//   1. КАЛИДИ НАВ ДАР ҲАР КӮШИШ. Клики дукарата ё такрори шабакавӣ ДУ
//      tenant-и пурра месохт — гаронтарин такрори система. Аз ин рӯ калид
//      барои ҳамон дархост ТАҒЙИР НАМЕЁБАД.
//   2. КАЛИДИ ЯККАРАТА БАРОИ ТАМОМИ УМРИ САҲИФА. Ин ҳам ғалат аст:
//      `_hash_request` баданро hash мекунад ва «ҳамон калид + бадани дигар»
//      409 `idempotency_key_conflict` мегирад. Яъне пас аз хатои
//      `signup_email_taken` корбар email-ро ислоҳ мекард ва ба ҷои ҷавоби
//      фаҳмо хатои техникии идемпотентӣ мегирифт — ва аз он ҳеҷ роҳи
//      баромад намебуд.
//
// Ҳалли дуруст: калид ба ПАЙКАРАИ бадан баста мешавад. Ҳамон маълумот —
// ҳамон калид (такрор бехатар аст); маълумоти тағйирёфта — калиди нав
// (қоидаи hash-и сервер нигоҳ дошта мешавад). Ҷуфт дар `useRef` мезияд: он
// render-и навро талаб намекунад.

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import { LOCALES } from "@buildhub/i18n";
import type { Plan, SignupBody } from "@buildhub/types";
import { useLocale } from "../locale";
import { useQueryState } from "../components/unit/useQueryState";
import { EmailVerificationPanel } from "../features/saas/emailVerification";
import {
  EMPTY_TEXT,
  PlanCard,
  SaasErrorState,
  SaasField,
  SaasLoadingState,
  SaasPageHeader,
  countText,
  limitNameKey,
  moneyText,
  newIdempotencyKey,
  saasControlStyle,
  useSaasError,
  useSaasSharedStyles,
} from "../features/saas/shared";

// =============================================================================
// Қадамҳо
// =============================================================================

// *** ЧАРО ҚАДАМИ ШАШУМ (Phase 19) ***
//
// `apps/memberships/views.InvitationCreateView` бо `require_verified_email`
// оғоз мешавад: то тасдиқи почта ширкати НАВ ҳеҷ касро даъват карда
// наметавонад. Роҳбали бақайдгирӣ бошад пас аз `confirm` фавран ба
// `/onboarding` мегузашт ва рамзи фиристодашударо ҲЕҶ ГОҲ намепурсид — на дар
// ин саҳифа, на дар ягон саҳифаи дигар. Яъне ҳар ширкати аз signup омада дар
// қадами «дастаро ҷамъ кун» меистод ва ҳеҷ роҳи баромад надошт.
//
// 【ЧАРО ҚАДАМ, НА REDIRECT БА `/verify-email`】Корбар маҳз ҳозир почтаи худро
// навишт ва он дар ҳолати форма ҳаст. Гузариш ба саҳифаи ҷудо ҳамон почтаро
// аз нав мепурсид — ду маротиба, дар як дақиқа. Саҳифаи оммавӣ ҳамоно вуҷуд
// дорад ва барои ҳолати «табро бастам» лозим аст.
//
// 【ЧАРО ҚАДАМ ГУЗАРОНДАШАВАНДА АСТ】Дарвоза МУЛОИМ аст (мизи корӣ кушода
// мемонад), бинобар ин экрани маҷбурӣ конверсияро мекушт, бе он ки амнияте
// илова кунад.
const STEPS = ["account", "company", "workspace", "plan", "confirm", "verify"] as const;
type Step = (typeof STEPS)[number];

const FIRST_STEP: Step = "account";

function isStep(value: string): value is Step {
  return (STEPS as readonly string[]).includes(value);
}

/**
 * Кадом қадам кадом хатои серверро нишон медиҳад.
 *
 * Backend хатои валидатсияро бо роҳи ПУРРАИ майдон бармегардонад
 * (`account.email`) ва се коди ҷудо дорад. Ҳамин харита ягона ҷоест, ки
 * «код -> қадам»-ро медонад: бе он корбар дар қадами «Тасдиқ» хатои email-ро
 * мехонд ва намедонист, кадом майдонро ислоҳ кунад.
 */
const ERROR_STEP: Readonly<Record<string, Step>> = {
  signup_email_taken: "account",
  signup_slug_taken: "workspace",
  signup_plan_invalid: "plan",
};

/** Префикси майдони хатои сервер -> қадам (`account.email` -> `account`). */
const FIELD_STEP: Readonly<Record<string, Step>> = {
  account: "account",
  company: "company",
  workspace: "workspace",
  plan_code: "plan",
};


// =============================================================================
// Ҳолати форма
// =============================================================================

interface FormState {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  company_name: string;
  legal_name: string;
  country: string;
  city: string;
  timezone: string;
  preferred_language: "tg" | "ru";
  currency: string;
  slug: string;
  plan_code: string;
}

const EMPTY_FORM: FormState = {
  first_name: "",
  last_name: "",
  email: "",
  password: "",
  company_name: "",
  legal_name: "",
  country: "",
  city: "",
  // Пешфарзҳо АЙНАН ҳамонанд, ки `SignupCompanySerializer` эълон мекунад —
  // корбар набояд онҳоро пур кунад, вале бояд онҳоро БУБИНАД.
  timezone: "Asia/Dushanbe",
  preferred_language: "tg",
  currency: "TJS",
  slug: "",
  plan_code: "",
};

/**
 * *** ЧАРО `Suspense` ***
 * Ин ягона саҳифаи модул аст, ки Next онро ПЕШАКӢ render мекунад: вай берун
 * аз `(protected)` мезияд ва ҳеҷ layout-и муҳофизаткунанда надорад, ки
 * рендерро то боркунии сессия боздорад. `useQueryState` -> `useSearchParams`
 * дар prerender сарҳади `Suspense`-ро ТАЛАБ мекунад, вагарна `next build`
 * бо `missing-suspense-with-csr-bailout` меафтад — маҳз ҳамин ҳолат дар
 * гейти build рух дод.
 *
 * `page.tsx` танҳо ЯК export дорад (қоидаи модул), бинобар ин компоненти
 * дарунӣ ҳамин ҷо мемонад ва содир НАМЕШАВАД.
 */
export default function SignupPage() {
  const { t } = useLocale();
  return (
    <Suspense fallback={<div className="center">{t("saas.common.loading")}</div>}>
      <SignupWizard />
    </Suspense>
  );
}

function SignupWizard() {
  const { client, selectCompany } = useAuth();
  const { t, locale, setLocale } = useLocale();
  const router = useRouter();
  const errors = useSaasError();
  useSaasSharedStyles();

  const [query, setQuery] = useQueryState<{ step: string }>({ step: FIRST_STEP });
  const step: Step = isStep(query.step) ? query.step : FIRST_STEP;

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [plansError, setPlansError] = useState<unknown>(null);
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Ниг. сарлавҳа: калид ба ПАЙКАРАИ бадан баста аст.
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null);
  // Қулфи ФАВРӢ — бе `await` пеш аз он, вагарна ду клики паиҳам мегузашт.
  const inFlightRef = useRef(false);

  const setField = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setLocalError(null);
  }, []);

  const goTo = useCallback(
    (next: Step) => {
      setQuery({ step: next });
    },
    [setQuery]
  );

  // --- каталоги планҳо ------------------------------------------------------
  // Планҳо ФАҚАТ аз сервер меоянд. Рӯйхати сахткодшуда маънои онро дошт, ки
  // плани нави маъмур дар саҳифаи бақайдгирӣ пайдо намешавад ва плани
  // архившуда ҳамоно фурӯхта мешавад.
  const loadPlans = useCallback(() => {
    setPlansError(null);
    client.saas.plans
      .list()
      .then((result) => {
        setPlans(result);
        // Пешфарз: аввалин плани каталог (тартиб `sort_order`) — вале танҳо
        // агар корбар ҳанӯз чизе интихоб накарда бошад.
        setForm((previous) =>
          previous.plan_code === "" && result.length > 0
            ? { ...previous, plan_code: result[0]?.code ?? "" }
            : previous
        );
      })
      .catch((raised: unknown) => setPlansError(raised));
  }, [client]);

  // Каталог ЯК маротиба бор мешавад — он ба ҳеҷ филтр вобаста нест.
  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const selectedPlan = useMemo(
    () => (plans ?? []).find((plan) => plan.code === form.plan_code) ?? null,
    [plans, form.plan_code]
  );

  // --- эътибори қадами ҷорӣ -------------------------------------------------
  // Санҷиши МУЛОИМ: он танҳо аз хатои беҳудаи серверӣ нигоҳ медорад. Қоидаи
  // ҲАҚИҚӢ (мазмуни парол, банд будани slug, мавҷудияти план) дар backend
  // мемонад ва ин ҷо ҳеҷ гоҳ такрор намешавад.
  const stepReady = useMemo(() => {
    switch (step) {
      case "account":
        return form.first_name.trim() !== "" && form.email.trim() !== "" && form.password !== "";
      case "company":
        return form.company_name.trim() !== "";
      case "workspace":
        return form.slug.trim() !== "";
      case "plan":
        return form.plan_code !== "";
      case "confirm":
        return true;
      // Қадами тасдиқ формаи ХУДРО дорад (`EmailVerificationPanel`) ва тугмаи
      // «Оянда»-и роҳбалад ба он дахл надорад.
      case "verify":
        return true;
      default:
        return false;
    }
  }, [step, form]);

  const onNext = useCallback(() => {
    if (!stepReady) {
      setLocalError(t("saas.common.required"));
      return;
    }
    const index = STEPS.indexOf(step);
    const next = STEPS[index + 1];
    if (next !== undefined) goTo(next);
  }, [goTo, step, stepReady, t]);

  const onBack = useCallback(() => {
    const index = STEPS.indexOf(step);
    const previous = STEPS[index - 1];
    if (previous !== undefined) goTo(previous);
  }, [goTo, step]);

  // --- фиристодан -----------------------------------------------------------
  const onSubmit = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    setSubmitError(null);

    const body: SignupBody = {
      account: {
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim(),
        password: form.password,
      },
      company: {
        name: form.company_name.trim(),
        legal_name: form.legal_name.trim(),
        country: form.country.trim(),
        city: form.city.trim(),
        timezone: form.timezone.trim(),
        preferred_language: form.preferred_language,
        currency: form.currency.trim().toUpperCase(),
      },
      workspace: { slug: form.slug.trim() },
      plan_code: form.plan_code,
    };

    // Ҳамон бадан -> ҳамон калид (такрор бехатар); бадани дигар -> калиди нав
    // (вагарна сервер 409 `idempotency_key_conflict` медод).
    const signature = JSON.stringify(body);
    if (idempotencyRef.current === null || idempotencyRef.current.signature !== signature) {
      idempotencyRef.current = { signature, key: newIdempotencyKey() };
    }

    try {
      const result = await client.saas.signup.signup(body, idempotencyRef.current.key);
      // Сессия дар cookie-и HttpOnly-и refresh аст. `selectCompany` дархости
      // худро бе токен мефиристад, 401 мегирад, `tryRefresh` токенро аз
      // ҳамон cookie мегирад ва дархостро такрор мекунад — яъне ҳеҷ роҳи
      // ҷудои «токенро ба контекст гузор» лозим нест.
      await selectCompany(result.company.id);
      // Ба ҷои `/onboarding` — қадами тасдиқ. Мизи корӣ як клик дуртар мемонад
      // (тугмаи «Баъдтар»), вале рамзи фиристодашуда акнун ҶОИ пурсида шудан
      // дорад.
      goTo("verify");
    } catch (raised: unknown) {
      setSubmitError(raised);
      // Корбарро ба қадами ДУРУСТ мебарем — вагарна ӯ дар «Тасдиқ» хатои
      // майдони қадами аввалро мехонд ва намедонист, чиро ислоҳ кунад.
      const target = errorTargetStep(raised);
      if (target !== null) goTo(target);
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }, [client, form, goTo, selectCompany]);

  // =============================================================================
  // Намоиш
  // =============================================================================

  const stepIndex = STEPS.indexOf(step);
  const fieldErrors = errors.fieldErrors(submitError);
  const submitCode = submitError instanceof ApiClientError ? submitError.code : "";
  const submitMessage =
    submitCode !== "" && t(`saas.signup.error.${submitCode}`) !== `saas.signup.error.${submitCode}`
      ? t(`saas.signup.error.${submitCode}`)
      : errors.message(submitError);

  return (
    <div className="center" style={{ alignItems: "flex-start", paddingTop: 32 }}>
      <div className="stack" style={{ width: "min(720px, 100%)", gap: 16 }}>
        <SaasPageHeader
          title={t("saas.signup.title")}
          subtitle={t("saas.signup.subtitle")}
          meta={
            <span className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <span className="muted">
                {t("saas.onboarding.step")} {countText(locale, stepIndex + 1)} {t("saas.onboarding.of")}{" "}
                {countText(locale, STEPS.length)} · {t(`saas.signup.step.${step}`)}
              </span>
              <span className="row" role="group" aria-label={t("saas.signup.field.language")}>
                {LOCALES.map((code) => (
                  <button
                    key={code}
                    type="button"
                    className="muted"
                    aria-pressed={code === locale}
                    onClick={() => setLocale(code)}
                  >
                    {t(`locale.${code}`)}
                  </button>
                ))}
              </span>
            </span>
          }
        />

        {/* Навори пешрафт: матн ҳамеша дар DOM аст, ранг танҳо такрори он. */}
        <ol
          className="row"
          style={{ listStyle: "none", margin: 0, padding: 0, gap: 8, flexWrap: "wrap" }}
        >
          {STEPS.map((code, index) => (
            <li key={code}>
              <span
                data-step={code}
                data-active={code === step ? "true" : "false"}
                aria-current={code === step ? "step" : undefined}
                className="muted"
                style={{ fontWeight: code === step ? 700 : 400 }}
              >
                {countText(locale, index + 1)}. {t(`saas.signup.step.${code}`)}
              </span>
            </li>
          ))}
        </ol>

        <form
          className="stack"
          style={{ gap: 12 }}
          onSubmit={(event) => {
            event.preventDefault();
            if (step === "verify") return;
            if (step === "confirm") void onSubmit();
            else onNext();
          }}
        >
          {step === "account" ? (
            <>
              <SaasField
                label={t("saas.signup.field.firstName")}
                htmlFor="signup-first-name"
                required
                error={fieldErrors["account.first_name"]}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id="signup-first-name"
                    value={form.first_name}
                    autoComplete="given-name"
                    aria-describedby={describedBy}
                    aria-invalid={invalid}
                    style={saasControlStyle(invalid)}
                    onChange={(event) => setField("first_name", event.target.value)}
                  />
                )}
              </SaasField>

              <SaasField
                label={t("saas.signup.field.lastName")}
                htmlFor="signup-last-name"
                error={fieldErrors["account.last_name"]}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id="signup-last-name"
                    value={form.last_name}
                    autoComplete="family-name"
                    aria-describedby={describedBy}
                    aria-invalid={invalid}
                    style={saasControlStyle(invalid)}
                    onChange={(event) => setField("last_name", event.target.value)}
                  />
                )}
              </SaasField>

              <SaasField
                label={t("saas.signup.field.email")}
                htmlFor="signup-email"
                required
                error={
                  submitCode === "signup_email_taken"
                    ? t("saas.signup.error.signup_email_taken")
                    : fieldErrors["account.email"]
                }
              >
                {({ describedBy, invalid }) => (
                  <input
                    id="signup-email"
                    type="email"
                    value={form.email}
                    autoComplete="email"
                    aria-describedby={describedBy}
                    aria-invalid={invalid}
                    style={saasControlStyle(invalid)}
                    onChange={(event) => setField("email", event.target.value)}
                  />
                )}
              </SaasField>

              <SaasField
                label={t("saas.signup.field.password")}
                htmlFor="signup-password"
                required
                hint={t("saas.signup.hint.password")}
                error={fieldErrors["account.password"]}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id="signup-password"
                    type="password"
                    value={form.password}
                    autoComplete="new-password"
                    aria-describedby={describedBy}
                    aria-invalid={invalid}
                    style={saasControlStyle(invalid)}
                    onChange={(event) => setField("password", event.target.value)}
                  />
                )}
              </SaasField>
            </>
          ) : null}

          {step === "company" ? (
            <>
              <SaasField
                label={t("saas.signup.field.companyName")}
                htmlFor="signup-company-name"
                required
                error={fieldErrors["company.name"]}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id="signup-company-name"
                    value={form.company_name}
                    aria-describedby={describedBy}
                    aria-invalid={invalid}
                    style={saasControlStyle(invalid)}
                    onChange={(event) => setField("company_name", event.target.value)}
                  />
                )}
              </SaasField>

              <SaasField label={t("saas.signup.field.legalName")} htmlFor="signup-legal-name">
                {({ describedBy, invalid }) => (
                  <input
                    id="signup-legal-name"
                    value={form.legal_name}
                    aria-describedby={describedBy}
                    style={saasControlStyle(invalid)}
                    onChange={(event) => setField("legal_name", event.target.value)}
                  />
                )}
              </SaasField>

              <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
                <SaasField
                  label={t("saas.signup.field.country")}
                  htmlFor="signup-country"
                  style={{ flex: "1 1 200px" }}
                >
                  {({ describedBy, invalid }) => (
                    <input
                      id="signup-country"
                      value={form.country}
                      autoComplete="country-name"
                      aria-describedby={describedBy}
                      style={saasControlStyle(invalid)}
                      onChange={(event) => setField("country", event.target.value)}
                    />
                  )}
                </SaasField>

                <SaasField
                  label={t("saas.signup.field.city")}
                  htmlFor="signup-city"
                  style={{ flex: "1 1 200px" }}
                >
                  {({ describedBy, invalid }) => (
                    <input
                      id="signup-city"
                      value={form.city}
                      autoComplete="address-level2"
                      aria-describedby={describedBy}
                      style={saasControlStyle(invalid)}
                      onChange={(event) => setField("city", event.target.value)}
                    />
                  )}
                </SaasField>
              </div>

              <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
                <SaasField
                  label={t("saas.signup.field.timezone")}
                  htmlFor="signup-timezone"
                  style={{ flex: "1 1 200px" }}
                >
                  {({ describedBy, invalid }) => (
                    <input
                      id="signup-timezone"
                      value={form.timezone}
                      aria-describedby={describedBy}
                      style={saasControlStyle(invalid)}
                      onChange={(event) => setField("timezone", event.target.value)}
                    />
                  )}
                </SaasField>

                <SaasField
                  label={t("saas.signup.field.currency")}
                  htmlFor="signup-currency"
                  style={{ flex: "1 1 120px" }}
                >
                  {({ describedBy, invalid }) => (
                    <input
                      id="signup-currency"
                      value={form.currency}
                      maxLength={3}
                      aria-describedby={describedBy}
                      style={saasControlStyle(invalid)}
                      onChange={(event) => setField("currency", event.target.value)}
                    />
                  )}
                </SaasField>

                <SaasField
                  label={t("saas.signup.field.language")}
                  htmlFor="signup-language"
                  style={{ flex: "1 1 160px" }}
                >
                  {({ describedBy, invalid }) => (
                    <select
                      id="signup-language"
                      value={form.preferred_language}
                      aria-describedby={describedBy}
                      style={saasControlStyle(invalid)}
                      onChange={(event) =>
                        setField("preferred_language", event.target.value as "tg" | "ru")
                      }
                    >
                      {/* Танҳо ду забон: `User.Language.choices`-и backend. */}
                      <option value="tg">{t("locale.tg")}</option>
                      <option value="ru">{t("locale.ru")}</option>
                    </select>
                  )}
                </SaasField>
              </div>
            </>
          ) : null}

          {step === "workspace" ? (
            <SaasField
              label={t("saas.signup.field.slug")}
              htmlFor="signup-slug"
              required
              hint={t("saas.signup.hint.slug")}
              error={
                submitCode === "signup_slug_taken"
                  ? t("saas.signup.error.signup_slug_taken")
                  : fieldErrors["workspace.slug"]
              }
            >
              {({ describedBy, invalid }) => (
                <input
                  id="signup-slug"
                  value={form.slug}
                  maxLength={63}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  style={saasControlStyle(invalid)}
                  onChange={(event) => setField("slug", event.target.value)}
                />
              )}
            </SaasField>
          ) : null}

          {step === "plan" ? (
            <div className="stack" style={{ gap: 12 }}>
              <p className="muted" style={{ margin: 0 }}>
                {t("saas.signup.hint.plan")}
              </p>

              {plansError !== null ? (
                <SaasErrorState
                  message={errors.message(plansError)}
                  hint={t("saas.signup.error.plansUnavailable")}
                  requestId={errors.requestId(plansError)}
                  onRetry={loadPlans}
                  compact
                />
              ) : plans === null ? (
                <SaasLoadingState variant="panel" rows={3} />
              ) : plans.length === 0 ? (
                <SaasErrorState
                  variant="notFound"
                  message={t("saas.signup.error.plansEmpty")}
                  onRetry={loadPlans}
                  compact
                />
              ) : (
                <div
                  className="stack"
                  role="radiogroup"
                  aria-label={t("saas.signup.step.plan")}
                  style={{ gap: 12 }}
                >
                  {plans.map((plan) => (
                    <PlanCard
                      key={plan.code}
                      code={plan.code}
                      serverName={plan.name}
                      description={plan.description}
                      price={plan.monthly_price}
                      currency={plan.currency}
                      period={plan.billing_period}
                      features={featureCodesOf(plan)}
                      current={plan.code === form.plan_code}
                      actionLabel={t("saas.plan.choose")}
                      onAction={() => setField("plan_code", plan.code)}
                      footer={
                        plan.trial_days > 0 ? (
                          <span className="muted" style={{ fontSize: 12 }}>
                            {t("saas.plan.trialDays")}: {countText(locale, plan.trial_days)}
                          </span>
                        ) : null
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {step === "confirm" ? (
            <section className="stack" style={{ gap: 12 }} aria-label={t("saas.signup.summary.title")}>
              <h2 style={{ margin: 0, fontSize: 16 }}>{t("saas.signup.summary.title")}</h2>

              <dl className="stack" style={{ gap: 6, margin: 0 }}>
                <SummaryRow label={t("saas.signup.summary.company")} value={form.company_name} />
                <SummaryRow label={t("saas.signup.summary.workspace")} value={form.slug} />
                <SummaryRow
                  label={t("saas.signup.summary.owner")}
                  value={`${form.first_name} ${form.last_name}`.trim() || form.email}
                />
                <SummaryRow
                  label={t("saas.signup.summary.plan")}
                  value={selectedPlan === null ? EMPTY_TEXT : selectedPlan.name}
                />
                <SummaryRow
                  label={t("saas.signup.summary.price")}
                  value={
                    selectedPlan === null
                      ? EMPTY_TEXT
                      : `${moneyText(locale, selectedPlan.monthly_price, selectedPlan.currency)} · ${t(
                          `saas.billingPeriod.${selectedPlan.billing_period}`
                        )}`
                  }
                />
                <SummaryRow
                  label={t("saas.signup.summary.trial")}
                  value={
                    selectedPlan === null || selectedPlan.trial_days === 0
                      ? EMPTY_TEXT
                      : `${countText(locale, selectedPlan.trial_days)} ${t("saas.unit.day")}`
                  }
                />
              </dl>

              <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                {t("saas.signup.summary.priceHint")}
              </p>

              {selectedPlan === null ? null : (
                <section className="stack" style={{ gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 14 }}>{t("saas.signup.summary.limits")}</h3>
                  {Object.entries(selectedPlan.limits).map(([code, limit]) => (
                    <p key={code} className="row" style={{ justifyContent: "space-between", margin: 0 }}>
                      <span className="muted">{labelForLimit(t, code)}</span>
                      <span data-limit={code} style={{ fontWeight: 600 }}>
                        {/* `null` = бемаҳдудият; `0` = тамоман манъ — ду матни ҶУДО. */}
                        {limit === null ? t("saas.unit.unlimited") : countText(locale, limit)}
                      </span>
                    </p>
                  ))}
                </section>
              )}
            </section>
          ) : null}

          {step === "verify" ? (
            <section className="stack" style={{ gap: 12 }} data-step-body="verify">
              <h2 style={{ margin: 0, fontSize: 16 }}>{t("saas.signup.verify.title")}</h2>
              <EmailVerificationPanel
                api={client.saas.signup}
                // Почта ҚАСДАН таҳриршаванда НЕСТ: ҳисоб маҳз бо ҳамин суроға
                // сохта шуд ва таҳрири он корбарро ба тасдиқи ҳисоби БЕГОНА
                // мебурд.
                email={form.email.trim()}
                onLater={() => router.replace("/onboarding")}
              />
            </section>
          ) : null}

          {localError !== null ? (
            <p role="alert" className="error" style={{ margin: 0 }}>
              {localError}
            </p>
          ) : null}

          {submitError !== null ? (
            <SaasErrorState
              variant={errors.isBusinessRule(submitError) ? "businessRule" : "error"}
              message={submitMessage}
              requestId={errors.requestId(submitError)}
              compact
            />
          ) : null}

          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            {/* Дар қадами тасдиқ ҳеҷ «Бозгашт» нест: ширкат аллакай СОХТА
                шудааст ва бозгашт ба формаи бақайдгирӣ бемаъно (ва хатарнок —
                кӯшиши дуюм `signup_email_taken` мегирифт). */}
            {stepIndex > 0 && step !== "verify" ? (
              <button type="button" onClick={onBack} disabled={busy}>
                {t("saas.signup.action.back")}
              </button>
            ) : null}

            {step === "verify" ? null : step === "confirm" ? (
              <button type="submit" disabled={busy || selectedPlan === null}>
                {busy ? t("saas.signup.action.submitting") : t("saas.signup.action.submit")}
              </button>
            ) : (
              <button type="submit" disabled={busy}>
                {t("saas.signup.action.next")}
              </button>
            )}
          </div>
        </form>

        <p className="muted" style={{ margin: 0 }}>
          {t("saas.signup.haveAccount")} <Link href="/login">{t("saas.signup.login")}</Link>
        </p>
      </div>
    </div>
  );
}

// =============================================================================
// Ёварон
// =============================================================================

/**
 * Кадом қадам хатои серверро мегирад — аввал коди домен, баъд майдон.
 *
 * Коди домен афзалият дорад: `signup_slug_taken` ҳатто вақте меояд, ки ҳеҷ
 * `details.field` набошад (он 409 аст, на 400-и валидатсия).
 */
function errorTargetStep(error: unknown): Step | null {
  if (!(error instanceof ApiClientError)) return null;

  const byCode = ERROR_STEP[error.code];
  if (byCode !== undefined) return byCode;

  const details = error.details;
  if (Array.isArray(details)) {
    for (const entry of details) {
      const field = (entry as { field?: unknown }).field;
      if (typeof field !== "string") continue;
      const target = FIELD_STEP[field.split(".")[0] ?? ""];
      if (target !== undefined) return target;
    }
  }
  return null;
}

/** Кодҳои имконияти ФАЪОЛИ план (танҳо `true`). */
function featureCodesOf(plan: Plan): string[] {
  return Object.entries(plan.entitlements)
    .filter(([, enabled]) => enabled)
    .map(([code]) => code);
}

/** Номи ҳудуд аз луғат; коди ношинос ҳеҷ гоҳ хом нишон дода намешавад. */
function labelForLimit(t: (key: string) => string, code: string): string {
  const key = limitNameKey(code);
  const label = t(key);
  return label === key ? t("saas.usage.unknownMetric") : label;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
      <dt className="muted" style={{ margin: 0 }}>
        {label}
      </dt>
      <dd style={{ margin: 0, fontWeight: 600 }}>{value === "" ? EMPTY_TEXT : value}</dd>
    </div>
  );
}

// ЭЗОҲ: `UsageMeter` дар ин саҳифа қасдан истифода НАМЕШАВАД. Ҳудудҳои план
// ҳанӯз ИСТИФОДА надоранд (ширкат вуҷуд надорад) ва навори доимии 0% танҳо
// гумроҳ мекард — ин ҷо рӯйхати оддии «ҳад: рақам» дуруст аст.
