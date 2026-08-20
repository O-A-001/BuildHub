"use client";

// Фаъолсозии кабинет: token аз истиноди SMS + гузоштани парол.
//
// *** ЧАРО `<Suspense>` ДАР ҲАМИН ФАЙЛ ***
// `useSearchParams()` дар саҳифаи пешрендершаванда ҳатман дар дохили
// Suspense бошад — вагарна `next build` бо
// «useSearchParams() should be wrapped in a suspense boundary» меафтад
// (ҳамон дарси Phase 8: `tsc` инро НАМЕБИНАД, танҳо build мебинад).
// Компоненти дохилӣ ҚАСДАН экспорт НАМЕШАВАД: дар `page.tsx` танҳо `default`
// ва `metadata` иҷозат аст.

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCustomerAuth } from "../auth";
import { portalErrorKey } from "../errors";
import { LocaleSwitcher } from "../LocaleSwitcher";
import { useLocale } from "../locale";

function ActivateForm() {
  const { locale, t } = useLocale();
  const { activate, loading, me } = useCustomerAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && me !== null) router.replace("/dashboard");
  }, [loading, me, router]);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (token === "") {
      setErrorKey("customerPortal.auth.activate.error.missingToken");
      return;
    }
    if (password === "" || confirm === "") {
      setErrorKey("customerPortal.auth.activate.error.required");
      return;
    }
    if (password !== confirm) {
      setErrorKey("customerPortal.auth.activate.error.mismatch");
      return;
    }
    setErrorKey(null);
    setSubmitting(true);
    try {
      await activate(token, password);
      router.replace("/dashboard");
    } catch (error) {
      setErrorKey(portalErrorKey(locale, error, "customerPortal.auth.activate.error.failed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="center">
      <form
        className="form"
        onSubmit={(event) => {
          void onSubmit(event);
        }}
      >
        <div>
          <h1>{t("customerPortal.auth.activate.title")}</h1>
          <p className="muted">{t("customerPortal.auth.activate.subtitle")}</p>
        </div>

        {token === "" ? (
          <p className="error" role="alert">
            {t("customerPortal.auth.activate.error.missingToken")}
          </p>
        ) : null}

        <div className="field">
          <label htmlFor="portal-new-password">
            {t("customerPortal.auth.activate.password")}
          </label>
          <input
            id="portal-new-password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="portal-confirm-password">
            {t("customerPortal.auth.activate.passwordConfirm")}
          </label>
          <input
            id="portal-confirm-password"
            name="passwordConfirm"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </div>

        {errorKey !== null ? (
          <p className="error" role="alert">
            {t(errorKey)}
          </p>
        ) : null}

        <button type="submit" className="primary" disabled={submitting || token === ""}>
          {submitting
            ? t("customerPortal.auth.activate.submitting")
            : t("customerPortal.auth.activate.submit")}
        </button>

        {/*
          Фаъолсозӣ ЯКУМИН экранест, ки харидори нав мебинад — рост аз истиноди
          почта, бе ҳеҷ профил ва бе ҳеҷ сессия. Бе интихобкунанда ӯ маҷбур буд
          формаи «Парол / Такрори парол»-ро бо забони пешфарз хонад.
        */}
        <div className="field">
          <LocaleSwitcher id="portal-activate-locale" testId="portal-activate-locale-switcher" />
        </div>
      </form>
    </div>
  );
}

export default function ActivatePage() {
  return (
    <Suspense fallback={null}>
      <ActivateForm />
    </Suspense>
  );
}
