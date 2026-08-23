"use client";

// Саҳифаи вуруд ба консоли платформа.
//
// *** СЕ МАЙДОН, НА ДУ ***
// `IsPlatformStaff` барои ҲАР дархости `/platform/**` дастгоҳи TOTP-и
// ТАСДИҚШУДАРО талаб мекунад. Login-и умумӣ (`/auth/login/`) 2FA-ро ҳатмӣ
// намекунад, яъне корбар метавонад бе рамз бомуваффақият ворид шавад ва
// фавран дар қадами дуюм 403 `platform_mfa_required` гирад. Майдони пинҳон
// ин ҳолатро ба «система вайрон аст» табдил медод.
//
// *** 404 ХАТОИ ТЕХНИКӢ НЕСТ ***
// Дарвоза барои корбари бе узвияти платформа ҚАСДАН 404 медиҳад, то худи
// мавҷудияти консол пинҳон монад. Барои корбаре, ки то ин ҷо расид, ин
// маънои «шумо ҳақ надоред»-ро дорад — ва матн маҳз ҳаминро мегӯяд, на
// «сервер ҷавоб надод».
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { isNoAccess, usePlatformAuth } from "../auth";
import { platformErrorKey } from "../errors";
import { LocaleSwitcher } from "../LocaleSwitcher";
import { useLocale } from "../locale";

export default function LoginPage() {
  const { locale, t } = useLocale();
  const { login, loading, me } = usePlatformAuth();
  const router = useRouter();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  // Сессия аллакай ҳаст (масалан корбар «Бозгашт»-ро зад) — ба консол.
  useEffect(() => {
    if (!loading && me !== null) router.replace("/dashboard");
  }, [loading, me, router]);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (identifier.trim() === "" || password === "") {
      setErrorKey("platform.auth.login.error.required");
      return;
    }
    setErrorKey(null);
    setSubmitting(true);
    try {
      await login(identifier.trim(), password, totp);
      router.replace("/dashboard");
    } catch (error) {
      // 404/`platform_access_denied` ҷумлаи ХУДРО мегиранд: коди хом
      // `not_found` дар ин контекст «саҳифа нест»-ро мефаҳмонд, дар ҳоле ки
      // маънои ҳақиқӣ «ин ҳисоб ба консол ҳақ надорад» мебошад.
      setErrorKey(
        isNoAccess(error)
          ? "platform.errors.accessDenied404"
          : platformErrorKey(locale, error, "platform.auth.login.error.failed")
      );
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
        <div className="login-head">
          {/* Аломати BuildHub — ороиши CSS-ӣ, бе матн (ниг. `.brand-mark`). */}
          <span className="brand-mark" aria-hidden="true" />
          <h1>{t("platform.auth.login.title")}</h1>
          <p className="muted">{t("platform.auth.login.subtitle")}</p>
        </div>

        <div className="field">
          <label htmlFor="platform-identifier">{t("platform.auth.login.identifier")}</label>
          <input
            id="platform-identifier"
            name="identifier"
            type="text"
            autoComplete="username"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
          />
          <span className="muted">{t("platform.auth.login.identifierHint")}</span>
        </div>

        <div className="field">
          <label htmlFor="platform-password">{t("platform.auth.login.password")}</label>
          <input
            id="platform-password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="platform-totp">{t("platform.auth.login.totp")}</label>
          <input
            id="platform-totp"
            name="totp"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={totp}
            onChange={(event) => setTotp(event.target.value)}
          />
          <span className="muted">{t("platform.auth.login.totpHint")}</span>
        </div>

        {errorKey !== null ? (
          <p className="error" role="alert">
            {t(errorKey)}
          </p>
        ) : null}

        <button type="submit" className="primary" disabled={submitting}>
          {submitting ? t("platform.auth.login.submitting") : t("platform.auth.login.submit")}
        </button>

        {/* *** ЧАРО ДУ ИСТИНОДИ БЕРУНӢ (Phase 19) ***
            Консол `basePath: "/platform"` дорад ва ҳарду саҳифаи зерин дар
            барномаи ДИГАР (`apps/dashboard`, `location /`-и nginx) мезиянд, —
            `next/link` онҳоро ҳамчун роҳи дохилӣ мефаҳмид ва `/platform/…`
            префикс мекард, яъне 404 медод. Аз ин рӯ `<a href>`-и ошкор.

            Ҳарду ҳалқаи БАСТАРО мекушоянд:
              * `/reset-password` — то ин ҷо консол ҳеҷ роҳи барқарорсозӣ
                надошт;
              * `/security` — `IsPlatformStaff` барои ҲАР
                дархост TOTP-и тасдиқшударо талаб мекунад, вале ҳеҷ саҳифаи UI
                сирри TOTP-ро гирифта наметавонист: админи НАВи платформа
                танҳо аз `manage.py shell` сабт мешуд. */}
        <p className="muted">
          <a href="/reset-password" data-testid="platform-login-forgot-password">
            {t("auth.forgotPassword")}
          </a>
        </p>
        <p className="muted">
          <a href="/security" data-testid="platform-login-setup-2fa">
            {t("saas.security.twoFactorSetup")}
          </a>
        </p>

        {/*
          *** ЧАРО ЗАБОН ИН ҶО ***
          Интихобкунанда танҳо дар `(platform)/layout.tsx` буд — паси вуруд.
          Вале маҳз ин экран матнҳои нозуктаринро дорад: «рамзи TOTP»,
          «шумо ҳақ надоред» ва хатоҳои вуруд. Админи нави платформа, ки ҳанӯз
          профил надорад, онҳоро бо забони пешфарз мехонд ва то ворид шудан
          роҳи ивазкунӣ надошт.
        */}
        <div className="field">
          <LocaleSwitcher id="platform-login-locale" testId="platform-login-locale-switcher" />
        </div>
      </form>
    </div>
  );
}
