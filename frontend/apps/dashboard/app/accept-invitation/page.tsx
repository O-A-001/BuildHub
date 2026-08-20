"use client";

// Қабули ДАЪВАТИ КОРМАНД (Phase 19) — `/accept-invitation?token=…`.
//
// *** ЧАРО ИН САҲИФА ЛОЗИМ ШУД ***
// `POST /api/v1/invitations/accept/` пурра кор мекард — `AllowAny`, throttle,
// `@idempotent`, идемпотентии қабули такрорӣ, банд кардани ҷои план — вале дар
// тамоми frontend на саҳифа буд ва на методи api-client. Даъватшуда дар мактуб
// як сатри тасодуфӣ мегирифт ва ҳеҷ роҳи истифодаи он надошт. Ҳамроҳи
// `INVITATION_URL_BASE` (Phase 19) маҳз ҳамин саҳифа ҳалқаро мебандад.
//
// *** ЧАРО САҲИФА БЕРУН АЗ `(protected)` АСТ ***
// Онро корбари ҲАНӮЗ НОМАЪЛУМ мекушояд: на сессия ҳаст, на ширкат, на иҷозат.
// `app/(protected)/layout.tsx` бе `me`/`companyId` ба `/login` redirect мекунад
// — яъне дар он дарахт саҳифа умуман кушода намешуд.
//
// *** ЧАРО ПАС АЗ МУВАФФАҚИЯТ ГУЗАРИШИ ХУДКОР НЕСТ ***
// `InvitationAcceptView` ҳеҷ токени сессия НАМЕДИҲАД (ҷавоб танҳо
// `membership_id` + `company_id`). Redirect-и худкор ба `/select-company`
// корбарро ба саҳифаи «ворид шавед» мепартофт, гӯё чизе нашуд. Ҳамон
// қарордоди `PasswordResetConfirmView` ва саҳифаи барқарорсозии портал:
// муваффақият ЭЪЛОН мешавад ва корбар ошкоро ба вуруд меравад.
//
// *** ЧАРО `<Suspense>` ДАР ҲАМИН ФАЙЛ ***
// `useSearchParams()` дар саҳифаи пешрендершаванда бояд дар дохили Suspense
// бошад — вагарна `next build` меафтад, гарчанде `tsc` инро НАМЕБИНАД.
//
// Дар `page.tsx` танҳо `export default` иҷозат аст, бинобар ин компонентҳои
// дарунӣ содир НАМЕШАВАНД.

import React, { Suspense, useCallback, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import { LocaleSwitcher } from "../LocaleSwitcher";
import { useLocale } from "../locale";
import {
  SaasField,
  SaasPageHeader,
  newIdempotencyKey,
  saasControlStyle,
  useSaasSharedStyles,
} from "../features/saas/shared";

/**
 * Коди backend -> калиди матни ҲАМИН экран.
 *
 * *** ЧАРО ХАРИТАИ МАҲАЛЛӢ, НА `saas.errors.<code>` ***
 * `invitation_invalid` дар ҷадвали умумӣ «даъватнома нодуруст» мешуд ва
 * корбарро дар бунбаст мемонд. Ин ҷо ҳар код ҚАДАМИ навбатиро мефаҳмонад —
 * «аз ширкат даъвати НАВ пурсед». Фарқи «нодуруст/бекоршуда» (400) аз
 * «мӯҳлат гузашт» (409) низ муҳим аст: дуюм гуноҳи корбар нест ва матн бояд
 * ҳаминро гӯяд.
 *
 * `plan_limit_reached` ягона хатоест, ки на даъватшуда, балки ШИРКАТ онро
 * ҳал мекунад — матн маҳз ба ин ишора мекунад.
 */
const ERROR_KEYS: Readonly<Record<string, string>> = {
  invitation_invalid: "saas.members.accept.error.invitation_invalid",
  invitation_expired: "saas.members.accept.error.invitation_expired",
  plan_limit_reached: "saas.members.accept.error.plan_limit_reached",
  validation_error: "saas.members.accept.error.validation_error",
  rate_limited: "saas.members.accept.error.rate_limited",
  rate_limit_exceeded: "saas.members.accept.error.rate_limited",
};

function AcceptInvitationScreen() {
  const { client } = useAuth();
  const { t } = useLocale();
  const params = useSearchParams();
  useSaasSharedStyles();

  const token = params.get("token") ?? "";

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  // *** ЧАРО ҲОЛАТИ ҶУДОГОНАИ «ҲИСОБ АЛЛАКАЙ ҲАСТ» ***
  // Форма пароли ҲАТМӢ мепурсид. Барои касе, ки аллакай ҳисоби BuildHub
  // дорад (масалан ба ширкати ДУЮМ даъват шудааст), он парол ҳеҷ гоҳ
  // гузошта намешуд: backend онро танҳо ҳангоми СОХТАНИ корбари нав
  // истифода мебарад. Дар санҷиши зинда ин чунин буд —
  //
  //     қабул (пароли нав) -> 201 «шумо ҳамроҳ шудед»
  //     вуруд (пароли нав) -> 401
  //     вуруд (пароли кӯҳна) -> 200
  //
  // Ҳоло backend чунин дархостро бо `409 invitation_account_exists` рад
  // мекунад (гузоштани парол аз рӯи токени даъват рабудани ҳисоб мебуд), ва
  // ин экран ба ҳолати бе парол мегузарад ва сабабро мефаҳмонад.
  const [existingAccount, setExistingAccount] = useState(false);

  // *** КАЛИДИ ИДЕМПОТЕНТӢ БА ПАЙКАРАИ БАДАН БАСТА МЕШАВАД ***
  // Ҳамон ду доми `app/signup/page.tsx`:
  //   * калиди НАВ дар ҳар кӯшиш маънои онро дошт, ки такрори шабакавӣ
  //     ҳимояи серверро умуман хомӯш мекунад;
  //   * калиди ЯККАРАТА барои тамоми умри саҳифа бошад пас аз ислоҳи парол
  //     409 `idempotency_key_conflict` медод, зеро `_hash_request` баданро
  //     hash мекунад — ва аз он ҳеҷ роҳи баромад набуд.
  const idempotency = useRef<{ signature: string; key: string } | null>(null);
  // Қулфи ФАВРӢ — бе `await` пеш аз он ду клики паиҳам мегузашт.
  const inFlight = useRef(false);

  const submit = useCallback(async () => {
    if (inFlight.current) return;
    if (token === "") {
      setErrorKey("saas.members.accept.error.missingToken");
      return;
    }
    if (!existingAccount) {
      if (firstName.trim() === "" || password === "") {
        setErrorKey("saas.members.accept.error.required");
        return;
      }
      if (password !== confirm) {
        setErrorKey("saas.members.accept.error.mismatch");
        return;
      }
    }

    // Барои ҳисоби мавҷуд ТАНҲО токен фиристода мешавад: на парол (онро
    // backend рад мекунад) ва на ном — профил ба ҳамаи ширкатҳои ҳамон одам
    // тааллуқ дорад ва даъвати як ширкат набояд онро аз нав нависад.
    const body = existingAccount
      ? { token }
      : {
          token,
          first_name: firstName.trim(),
          last_name: lastName.trim(),
          password,
        };
    const signature = JSON.stringify(body);
    if (idempotency.current === null || idempotency.current.signature !== signature) {
      idempotency.current = { signature, key: newIdempotencyKey() };
    }

    inFlight.current = true;
    setBusy(true);
    setErrorKey(null);
    try {
      await client.saas.members.accept(body, idempotency.current.key);
      setDone(true);
    } catch (raised: unknown) {
      const code = raised instanceof ApiClientError ? raised.code : "";
      if (code === "invitation_account_exists") {
        // Ин хато НЕСТ, балки маълумот: форма ба ҳолати бе парол мегузарад.
        // Худкор аз нав фиристода НАМЕШАВАД — вагарна майдонҳо бе ҳеҷ
        // фаҳмоиш нопадид мешуданд ва корбар намедонист, ки чаро.
        setExistingAccount(true);
        setPassword("");
        setConfirm("");
        setErrorKey(null);
      } else {
        setErrorKey(ERROR_KEYS[code] ?? "saas.members.accept.error.failed");
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, [client, confirm, existingAccount, firstName, lastName, password, token]);

  if (done) {
    return (
      <div className="center" style={{ alignItems: "flex-start", paddingTop: 32 }}>
        <div className="stack" style={{ width: "min(520px, 100%)", gap: 16 }}>
          <SaasPageHeader title={t("saas.members.accept.title")} />
          <p role="status" style={{ margin: 0 }} data-testid="accept-success">
            {t("saas.members.accept.success")}
          </p>
          <p className="muted" style={{ margin: 0 }}>
            {t(
              existingAccount
                ? "saas.members.accept.existing.successHint"
                : "saas.members.accept.successHint"
            )}
          </p>
          <p style={{ margin: 0 }}>
            <Link href="/login">{t("saas.members.accept.toLogin")}</Link>
          </p>
          <LocaleSwitcher testId="accept-locale-switcher" />
        </div>
      </div>
    );
  }

  return (
    <div className="center" style={{ alignItems: "flex-start", paddingTop: 32 }}>
      <div className="stack" style={{ width: "min(520px, 100%)", gap: 16 }}>
        <SaasPageHeader
          title={t("saas.members.accept.title")}
          subtitle={t("saas.members.accept.subtitle")}
        />

        {/* Истиноди бе токен ҳолати АЛОҲИДАест: формаи кушода корбарро маҷбур
            мекард маълумотро пур кунад ва танҳо пас аз клик хатои техникӣ
            бигирад. */}
        {token === "" ? (
          <p role="alert" className="error" style={{ margin: 0 }} data-testid="accept-no-token">
            {t("saas.members.accept.error.missingToken")}
          </p>
        ) : null}

        <form
          className="stack"
          style={{ gap: 12 }}
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {existingAccount ? (
            <p
              role="status"
              className="muted"
              style={{ margin: 0 }}
              data-testid="accept-existing-account"
            >
              {t("saas.members.accept.existing.notice")}
            </p>
          ) : (
            <>
            <SaasField label={t("saas.members.accept.firstName")} htmlFor="accept-first-name" required>
              {({ describedBy, invalid }) => (
                <input
                  id="accept-first-name"
                  value={firstName}
                  autoComplete="given-name"
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  style={saasControlStyle(invalid)}
                  onChange={(event) => setFirstName(event.target.value)}
                />
              )}
            </SaasField>

            <SaasField label={t("saas.members.accept.lastName")} htmlFor="accept-last-name">
              {({ describedBy, invalid }) => (
                <input
                  id="accept-last-name"
                  value={lastName}
                  autoComplete="family-name"
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  style={saasControlStyle(invalid)}
                  onChange={(event) => setLastName(event.target.value)}
                />
              )}
            </SaasField>

            <SaasField
              label={t("saas.members.accept.password")}
              htmlFor="accept-password"
              hint={t("saas.members.accept.passwordHint")}
              required
            >
              {({ describedBy, invalid }) => (
                <input
                  id="accept-password"
                  type="password"
                  value={password}
                  autoComplete="new-password"
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  style={saasControlStyle(invalid)}
                  onChange={(event) => setPassword(event.target.value)}
                />
              )}
            </SaasField>

            <SaasField
              label={t("saas.members.accept.passwordConfirm")}
              htmlFor="accept-password-confirm"
              required
            >
              {({ describedBy, invalid }) => (
                <input
                  id="accept-password-confirm"
                  type="password"
                  value={confirm}
                  autoComplete="new-password"
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  style={saasControlStyle(invalid)}
                  onChange={(event) => setConfirm(event.target.value)}
                />
              )}
            </SaasField>
            </>
          )}

          {errorKey !== null ? (
            <p role="alert" className="error" style={{ margin: 0 }} data-testid="accept-error">
              {t(errorKey)}
            </p>
          ) : null}

          <div className="row" style={{ gap: 8 }}>
            <button type="submit" data-testid="accept-submit" disabled={busy || token === ""}>
              {busy ? t("saas.members.accept.submitting") : t("saas.members.accept.submit")}
            </button>
          </div>
        </form>

        <p className="muted" style={{ margin: 0 }}>
          {t("saas.signup.haveAccount")} <Link href="/login">{t("saas.signup.login")}</Link>
        </p>

        {/*
          Даъватшаванда ин саҳифаро аз истиноди почта мекушояд ва ҳанӯз ҳеҷ
          профил надорад, ки забонашро эълон кунад. То ин ҷо роҳи иваз кардани
          забон умуман набуд — корбари русзабон формаи «Ном / Насаб / Парол»-ро
          бо забони пешфарз мехонд.
        */}
        <LocaleSwitcher testId="accept-locale-switcher" />
      </div>
    </div>
  );
}

export default function AcceptInvitationPage() {
  return (
    <Suspense fallback={null}>
      <AcceptInvitationScreen />
    </Suspense>
  );
}
