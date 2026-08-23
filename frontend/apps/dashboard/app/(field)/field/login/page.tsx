"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import { fieldErrorMessage } from "@buildhub/i18n";

import { BhLogo, IconLock } from "@buildhub/ui";

import { LocaleSwitcher } from "../../../LocaleSwitcher";
import { useLocale } from "../../../locale";
import {
  FieldBanner,
  FieldPageHeader,
  fieldColors,
  fieldRoutes,
  useOnline,
} from "../../../features/field/shared";

// Вуруди ХУДИ барномаи майдонӣ.
//
// *** ЧАРО НУСХАИ ҶУДО, ВА НА `/login`-и МАВҶУДА ***
// Доираи PWA `/field/` аст. Дар режими `standalone` гузариш ба суроғаи берун аз
// доира барномаро тарк мекунад: Chrome панели браузерро мекушояд ва корбар аз
// барномаи худ ба tab-и оддӣ меафтад — маҳз дар лаҳзае, ки ӯ мехоҳад ворид
// шавад. Ин на нозукии тарҳ, балки шикастани ҷараёни асосист.
//
// Форма ҳамон `login()`-и `@buildhub/auth`-ро даъват мекунад — ҳеҷ роҳи дуюми
// аутентификатсия сохта намешавад. Фарқ танҳо дар ЗОҲИР аст: ҳадафҳои 48px,
// ҳарфи 16px (пешгирии зуми iOS) ва хабари ростқавлонаи офлайн.
//
// *** ЧАРО ТУГМА ДАР ОФЛАЙН БАСТА НАМЕШАВАД ***
// `navigator.onLine` танҳо мегӯяд, ки интерфейси шабака фаъол аст; Wi-Fi-и бе
// интернет низ «онлайн» аст, ва баръакс — браузер метавонад дер хабар диҳад.
// Барнома ҳолатро ЭЪЛОН мекунад, вале қарорро ба дархости ВОҚЕӢ мемонад:
// тугмаи басташуда корбареро, ки шабакааш маҳз ҳозир баргашт, беҳуда нигоҳ
// медошт.
export default function FieldLoginPage() {
  const { login, companyId } = useAuth();
  const { t, locale } = useLocale();
  const router = useRouter();
  const online = useOnline();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setRequestId(null);
    setBusy(true);
    try {
      await login(identifier, password, totp.trim() === "" ? undefined : totp.trim());
      // Корбари БОЗГАШТА ширкати худро аллакай дар ин дастгоҳ дорад ва фавран
      // ба кор мегузарад — маҳз ҳамин ҳолати маъмулист. Танҳо корбари нав ба
      // интихоби ширкат меравад (он ҳанӯз берун аз доираи PWA аст — қарзи
      // ошкори мавҷ).
      router.replace(companyId === null ? "/select-company" : fieldRoutes.today);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(fieldErrorMessage(locale, err.code, err.message));
        setRequestId(err.requestId || null);
      } else {
        // Хатои ғайри-HTTP қариб ҳамеша маънои «дархост умуман нарафт»-ро
        // дорад. Матни шабакавӣ ба корбар роҳи ҲАҚИҚИИ баромадро мегӯяд, ҳол он
        // ки «хатои номаълум» ӯро ба такрори беҳуда мебурд.
        setError(fieldErrorMessage(locale, online ? "unknown" : "network_error"));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ maxWidth: 420, margin: "0 auto" }}>
      <div style={{ margin: "8px 0 20px" }}>
        <BhLogo size={17} />
      </div>
      <FieldPageHeader title={t("field.login.title")} />

      {online ? null : (
        <FieldBanner
          tone="warning"
          testId="field-login-offline"
          title={t("field.login.offline")}
          message={t("field.login.offlineHint")}
          style={{ position: "static", marginBottom: 16, borderRadius: 8, border: "1px solid" }}
        />
      )}

      <form onSubmit={onSubmit} style={{ display: "grid", gap: 16 }}>
        <div style={{ display: "grid", gap: 6 }}>
          <label htmlFor="bhfl-identifier" className="bhfl-label" style={{ marginBottom: 0 }}>
            {t("field.login.identifier")}
          </label>
          <input
            id="bhfl-identifier"
            className="bhfl-input"
            type="text"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            autoComplete="username"
            // `autoCapitalize`/`autoCorrect` дар iOS ҳарфи аввали почтаро калон
            // мекарданд ва вуруд бе ҳеҷ шарҳ намешуд.
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="email"
            required
          />
        </div>

        <div style={{ display: "grid", gap: 6 }}>
          <label htmlFor="bhfl-password" className="bhfl-label" style={{ marginBottom: 0 }}>
            {t("field.login.password")}
          </label>
          <input
            id="bhfl-password"
            className="bhfl-input"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
        </div>

        <div style={{ display: "grid", gap: 6 }}>
          <label htmlFor="bhfl-totp" className="bhfl-label" style={{ marginBottom: 0 }}>
            {t("field.login.totp")}
          </label>
          <input
            id="bhfl-totp"
            className="bhfl-input"
            type="text"
            value={totp}
            onChange={(event) => setTotp(event.target.value)}
            autoComplete="one-time-code"
            inputMode="numeric"
            aria-describedby="bhfl-totp-hint"
          />
          <span id="bhfl-totp-hint" style={{ fontSize: 13, color: fieldColors.textMuted }}>
            {t("field.login.totpHint")}
          </span>
        </div>

        {error ? (
          <div
            role="alert"
            style={{
              display: "grid",
              gap: 4,
              padding: "10px 12px",
              borderRadius: 6,
              background: fieldColors.dangerSoft,
              borderLeft: `3px solid ${fieldColors.danger}`,
            }}
          >
            <span style={{ color: fieldColors.danger, fontSize: 14, fontWeight: 600 }}>{error}</span>
            {requestId ? (
              <span style={{ color: fieldColors.textMuted, fontSize: 12 }}>
                {t("field.common.requestId")}: <code style={{ userSelect: "all" }}>{requestId}</code>
              </span>
            ) : null}
          </div>
        ) : null}

        <button type="submit" className="bhfl-btn bhfl-btn-primary" disabled={busy}>
          <IconLock size={18} />
          <span>{busy ? t("field.login.submitting") : t("field.login.submit")}</span>
        </button>

        {/* *** ЧАРО ИН ҶО `<a>`, НА `<Link>` ***
            `/reset-password` берун аз доираи PWA (`/field/`) мезияд ва дар
            режими `standalone` ҳар навигатсияи берун аз доира барномаро тарк
            мекунад. `next/link` инро пинҳон мекард — корбар «дар барнома»
            мемонд, вале service worker дигар ба он даст намерасонд. Гузариши
            ОШКОРИ ҳуҷҷат ростқавлонатар аст, ва ин ҷараён нодир мебошад.
            Саҳифаи ҷудои барқарорсозӣ дар доираи `/field/` ин мавҷ сохта
            намешавад: он нусхаи сеюми ҳамон ду форма мебуд. */}
        {/*
          `bhfl-touch` ин ҷо на ороиш, балки ислоҳи камбудии ЧЕНШУДА аст: дар
          390px ин истинод 358×20px буд, яъне баландии ҳадафи ламс 20px — камтар
          аз ду карат назар ба `FIELD_TOUCH_TARGET_MIN` (48px, WCAG 2.2 §2.5.8).
          Истиснои «истиноди дохили ҷумла»-и ҳамон меъёр ба ин ҷо ТААЛЛУҚ
          НАДОРАД: он унсури мустақили сатҳи блок аст, на калимаи дохили матн.
          Дар майдон корбар бо дасткаш ва бо як даст кор мекунад — маҳз ин
          ҳисоб дар `shared/constants.ts` навишта шудааст.
        */}
        <a
          href="/reset-password"
          data-testid="field-login-forgot-password"
          className="bhfl-touch"
          style={{
            fontSize: 15,
            fontWeight: 600,
            color: fieldColors.accentText,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {t("auth.forgotPassword")}
        </a>

        {/*
          *** ЧАРО ЗАБОН ИН ҶО, ДАР ЭКРАНИ ВУРУД ***
          Корманди майдонӣ барномаро дар телефон бори аввал мекушояд ва то
          вуруд ҳеҷ профиле надорад, ки забонашро эълон кунад. Ин ягона экрани
          то-вуруди PWA аст — бе интихобкунанда корбари русзабон «Воридшавӣ»-ро
          бо забони пешфарз мехонд ва ҳеҷ роҳи ивазкунӣ надошт.
          `bhfl-touch` на ороиш аст: ҳадафи ламс дар барномаи майдонӣ ҳатман
          ≥48px мешавад (`features/field/shared/constants.ts`,
          WCAG 2.2 §2.5.8) — корбар бо дасткаш ва бо як даст кор мекунад.
        */}
        <LocaleSwitcher
          testId="field-login-locale-switcher"
          buttonClassName="bhfl-touch bhfl-btn"
          className="bhfl-segment"
          style={{ marginTop: 8 }}
        />
      </form>
    </div>
  );
}
