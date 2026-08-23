"use client";

// Саҳифаи ОММАВИИ «бекор кардани обуна» — `/unsubscribe?token=…`.
//
// *** ЧАРО ИН САҲИФА P0 БУД ***
//
// Мактуби МАРКЕТИНГӢ ба гиранда менавишт: «аз истиноди «бекор кардани обуна»
// истифода баред». Истинод вуҷуд НАДОШТ — на дар матни қолаб (ҳеҷ
// `{unsubscribe_url}`), на дар токен (`issue_unsubscribe_token` танҳо аз
// тестҳо даъват мешуд), на дар frontend (ҳеҷ саҳифа). Худи сарҳади backend
// бошад зинда буд: `GET /api/v1/notifications/unsubscribe/?token=zzz` →
// `200 {"valid": false}`. Яъне ҳар гирандаи эълони оммавӣ дастури
// ИҶРОНАШАВАНДА мегирифт ва ин хатари ҳуқуқист (GDPR/CAN-SPAM), на нуқси UI.
//
// *** ЧАРО САҲИФА БЕРУН АЗ `(protected)` АСТ ***
//
// Гиранда метавонад ҳеҷ ҳисоби BuildHub надошта бошад (контакти CRM, гирандаи
// рӯйхати воридотӣ, муштарии ҳанӯз фаъолнашуда). Талаби вуруд маҳз он «роҳи
// осон ва бемонеаи даст кашидан»-ро вайрон мекард, ки қонун талаб мекунад.
// Ҷои auth-ро токени 32-байтаи истинод мегирад. Ҳамон ҷои файлӣ, ки
// `reset-password/` ва `accept-invitation/` доранд.
//
// *** ЧАРО ДУ ЗИНА: ТАСДИҚ → ТУГМА ***
//
// `GET` ҳеҷ чизро тағйир намедиҳад ва танҳо мегӯяд, ки токен эътибор дорад ё
// не; амали воқеӣ `POST` аст. Ин ҷудоӣ ҲАТМИСТ: сканери зиддивируси почта ва
// пешбор кардани истинод дар мизоҷи почта ҳар `GET`-ро худ ба худ мекушоянд —
// агар кушодани саҳифа бекор мекард, обунаи одам бе хости ӯ қатъ мешуд.
//
// *** ЧАРО ТРАНСПОРТИ ҶУДО (`marketingUnsubscribe`), НА `useAuth().client` ***
//
// Ҳар методи `ApiClient` токени ҷорӣ, сарлавҳаи `X-Company-ID` ва занҷири
// `refresh`-и 401-ро мебарад. Дар ин саҳифа ҳар се зарароваранд: браузер
// метавонад ҳисоби корманди ДИГАРРО дошта бошад ва 401-и сарҳади оммавӣ
// сессияи ӯро мекушт. Ниг. `packages/api-client/src/notifications/public.ts`.
//
// *** ЧАРО `<Suspense>` ***
//
// `useSearchParams()` дар саҳифаи пешрендершаванда бояд дар дохили Suspense
// бошад — вагарна `next build` меафтад, гарчанде `tsc --noEmit` инро НАМЕБИНАД.
//
// Дар `page.tsx` танҳо `export default` иҷозат аст.

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { confirmMarketingUnsubscribe, marketingUnsubscribe } from "@buildhub/api-client";
import { Button } from "@buildhub/ui";
import { AuthFrame, AuthNotice } from "../components/AuthFrame";
import { useLocale } from "../locale";

/**
 * Ҳолати экран — ЯГОНА манбаи он чи корбар мебинад.
 *
 * `"checking"` ҳолати ибтидоист ва ҳеҷ гоҳ бо `"invalid"` омехта намешавад:
 * то ҷавоби сервер саҳифа набояд бигӯяд «истинод кор намекунад» — ин ҳамон
 * ваъдаи дурӯғ мебуд, танҳо аз тарафи муқобил.
 */
type ScreenState = "checking" | "ready" | "already" | "done" | "invalid" | "failed";

function UnsubscribeFlow(): React.ReactElement {
  const { t } = useLocale();
  const params = useSearchParams();
  const token = params.get("token") ?? "";

  const [state, setState] = useState<ScreenState>(token === "" ? "invalid" : "checking");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (token === "") return;
    let cancelled = false;
    void confirmMarketingUnsubscribe(token).then(
      (status) => {
        if (cancelled) return;
        if (!status.valid) setState("invalid");
        else setState(status.unsubscribed ? "already" : "ready");
      },
      () => {
        // Нокомии шабака ≠ токени нодуруст. Омехта кардани онҳо ба корбар
        // мегуфт, ки истинодаш вайрон аст — ва ӯ дигар ҳеҷ гоҳ барнамегашт.
        if (!cancelled) setState("failed");
      }
    );
    return () => {
      cancelled = true;
    };
  }, [token]);

  const onConfirm = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const status = await marketingUnsubscribe(token);
      setState(status.unsubscribed ? "done" : "failed");
    } catch {
      setState("failed");
    } finally {
      setBusy(false);
    }
  }, [busy, token]);

  if (token === "") {
    return (
      <>
        <AuthNotice tone="danger" className="error" role="alert" data-testid="unsubscribe-error">
          {t("notifications.unsubscribe.missingToken")}
        </AuthNotice>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("notifications.unsubscribe.invalidHint")}
        </p>
      </>
    );
  }

  return (
    <>
      {state === "checking" ? (
        <p className="muted" role="status" data-testid="unsubscribe-checking" style={{ margin: 0 }}>
          {t("notifications.unsubscribe.checking")}
        </p>
      ) : null}

      {state === "invalid" ? (
        <>
          <AuthNotice tone="danger" className="error" role="alert" data-testid="unsubscribe-error">
            {t("notifications.unsubscribe.invalid")}
          </AuthNotice>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {t("notifications.unsubscribe.invalidHint")}
          </p>
        </>
      ) : null}

      {state === "failed" ? (
        <AuthNotice tone="danger" className="error" role="alert" data-testid="unsubscribe-error">
          {t("notifications.unsubscribe.failed")}
        </AuthNotice>
      ) : null}

      {state === "ready" ? (
        <div className="stack" style={{ gap: 12 }}>
          <p style={{ margin: 0 }}>{t("notifications.unsubscribe.intro")}</p>
          {/*
            Ин ҷумла ҲАТМИСТ: бе он корбар фикр мекунад, ки бо як клик
            ҳисобномаи худро низ гум мекунад ва аз ҳамин тарс тугмаро
            намезанад — яъне «роҳи осони даст кашидан» боз кор намекунад.
          */}
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {t("notifications.unsubscribe.keepsTransactional")}
          </p>
          <span data-testid="unsubscribe-confirm" className="bh-auth-actions">
            <Button
              type="button"
              size="lg"
              className="bh-auth-submit"
              onClick={() => {
                void onConfirm();
              }}
              disabled={busy}
            >
              {busy
                ? t("notifications.unsubscribe.pending")
                : t("notifications.unsubscribe.action")}
            </Button>
          </span>
        </div>
      ) : null}

      {state === "already" ? (
        <AuthNotice tone="info" role="status" data-testid="unsubscribe-already">
          {t("notifications.unsubscribe.already")}
        </AuthNotice>
      ) : null}

      {state === "done" ? (
        <div className="stack" style={{ gap: 8 }}>
          <AuthNotice tone="success" role="status" data-testid="unsubscribe-done">
            {t("notifications.unsubscribe.done")}
          </AuthNotice>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {t("notifications.unsubscribe.keepsTransactional")}
          </p>
        </div>
      ) : null}
    </>
  );
}

export default function UnsubscribePage(): React.ReactElement {
  const { t } = useLocale();
  // Унвон ва чорчӯба берун аз `Suspense` мемонанд: `useSearchParams` танҳо дар
  // `UnsubscribeFlow` аст, бинобар ин сарлавҳа ҳатто пеш аз ҳалли query
  // render мешавад ва саҳифа «чашмак» намезанад.
  return (
    <AuthFrame title={t("notifications.unsubscribe.title")}>
      <Suspense fallback={null}>
        <UnsubscribeFlow />
      </Suspense>
    </AuthFrame>
  );
}
