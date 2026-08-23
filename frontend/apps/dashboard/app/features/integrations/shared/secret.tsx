"use client";

// =============================================================================
// ЭКРАНИ СИРРИ ЯКДАФЪАИНА — муҳимтарин компоненти ин модул
// =============================================================================
//
// Ин ягона ҷои тамоми маҳсулот аст, ки эътимодномаи ХОМ ба экран мебарояд:
// калиди API (`POST /api-keys/`, `POST /api-keys/{id}/rotate/`) ва сирри
// webhook (`POST /webhooks/`, `POST /webhooks/{id}/rotate-secret/`). Дар база
// танҳо `sha256` (калид) ё матни рамзгузошта (сирри webhook) мемонад — яъне
// «баъдтар нигоҳ мекунам» ВУҶУД НАДОРАД.
//
// *** ЧОР ҚОИДАИ ҚАТЪӢ, КИ ИН ФАЙЛ ОНҲОРО ИҶРО МЕКУНАД ***
//
// 1. Сирр ФАҚАТ дар ҳолати React мемонад ва ҳангоми пӯшидан ФАВРАН тоза
//    мешавад (`onClose` -> `setValue(null)` дар даъваткунанда + `useEffect`-и
//    поён, ки нусхаи дохилиро низ мекушад).
//
// 2. ҲЕҶ ГОҲ `localStorage`, `sessionStorage`, cookie, `history.pushState` ё
//    URL. Ҳар яке аз онҳо сиррро аз ҳаёти саҳифа дарозтар мекард: `localStorage`
//    то тоза кардани браузер, URL то таърихи браузер ва то log-и proxy.
//    Тести ошкор (`__tests__/secret.test.tsx`) маҳз ҳаминро месанҷад.
//
// 3. ҲЕҶ ГОҲ `console.*`. Дар devtools-и кушода сирр ба log мемонад ва
//    screenshot-и «хато»-и корбар онро ба тикети дастгирӣ мебарад.
//
// 4. Матни огоҳӣ ОШКОР аст, на бо ишора: корбар бояд бифаҳмад, ки пас аз
//    пӯшидан роҳи баргашт нест.
//
// *** ЧАРО ТУГМАИ «ПИНҲОН КАРДАН» ҲАСТ ***
// Маъмур аксаран экранро ба ҳамкор нишон медиҳад ё screenshot мегирад. Сирр бо
// пешфарз НАМОЁН аст (вагарна нусхабардорӣ бе дидан кӯр мешуд), вале як клик
// онро мепӯшонад — ин аз «ҳамеша пинҳон» амалӣтар аст.

import { useCallback, useEffect, useId, useState } from "react";
import type { ReactNode } from "react";
import { useLocale } from "../../../locale";
import { copyText } from "./constants";
import { IntegrationCodeBlock } from "./chrome";
import { IntegrationDialog } from "./dialogs";
import { Button, IconCopy, IconHide, IconShow, IconWarning, bhColors, bhRadius } from "@buildhub/ui";
import { monoStyle, srOnly } from "./styles";

export interface IntegrationSecretDialogProps {
  /**
   * Сирри ХОМ.
   *
   * `null` = диалог пӯшида аст. Даъваткунанда ҲАМЕША `null` мегузорад, вақте
   * ки диалог баста мешавад — маҳз ҳамин тарз сирр аз ҳолати React мебарояд.
   */
  secret: string | null;
  title: string;
  /** Огоҳии «ин дигар нишон дода намешавад». */
  warning: string;
  /** Номи майдон (масалан «Сатри пурраи калид»). */
  label: string;
  hint?: string;
  /** Ҷумлаи «агар гум шавад, чӣ кор кунед». */
  recovery?: string;
  /** Порчаи коди намунавӣ — БЕ сирри воқеӣ. */
  sample?: { code: string; label: string; language?: string } | null;
  extra?: ReactNode;
  onClose: () => void;
}

export function IntegrationSecretDialog({
  secret,
  title,
  warning,
  label,
  hint,
  recovery,
  sample = null,
  extra,
  onClose,
}: IntegrationSecretDialogProps) {
  const { t } = useLocale();
  const generatedId = useId();
  const fieldId = `bhin-secret-${generatedId}`;

  const [revealed, setRevealed] = useState(true);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const open = secret !== null && secret !== "";

  // Ҳар кушоиши нав аз ҳолати ТОЗА сар мешавад. Ҳамзамон ҳангоми пӯшидан
  // парчами «нусха бардошта шуд» тоза мешавад — вагарна диалоги навбатӣ
  // фавран «Нусха бардошта шуд»-ро нишон медод ва корбар фикр мекард, ки сирри
  // НАВ аллакай дар clipboard аст.
  useEffect(() => {
    setRevealed(true);
    setCopied(false);
    setCopyFailed(false);
  }, [secret]);

  const copy = useCallback(async () => {
    if (secret === null) return;
    const ok = await copyText(secret);
    setCopied(ok);
    setCopyFailed(!ok);
  }, [secret]);

  if (!open) return null;

  const masked = "•".repeat(Math.min(48, secret.length));

  return (
    <IntegrationDialog
      open
      title={title}
      // «Бекор кардан» маъно надорад: амал аллакай иҷро шудааст. Ягона тугма
      // «Ман нигоҳ доштам» аст ва он диалогро мебандад.
      cancelLabel={t("integrations.apiKeys.secretAcknowledge")}
      dismissible
      onCancel={onClose}
    >
      <p
        role="alert"
        data-testid="bhin-secret-warning"
        style={{
          margin: 0,
          display: "flex",
          alignItems: "flex-start",
          gap: 8,
          padding: "10px 12px",
          borderRadius: bhRadius.lg,
          border: `1px solid ${bhColors.dangerSoft}`,
          borderLeft: `3px solid ${bhColors.danger}`,
          background: bhColors.dangerSoft,
          fontWeight: 600,
          color: bhColors.danger,
        }}
      >
        <span style={{ display: "inline-flex", flex: "0 0 auto", paddingTop: 1 }}>
          <IconWarning size={16} />
        </span>
        <span>{warning}</span>
      </p>

      <div className="stack" style={{ gap: 4 }}>
        <label htmlFor={fieldId} style={{ fontSize: 13, fontWeight: 600 }}>
          {label}
        </label>
        {/*
          `readOnly` ва на `disabled`: майдони `disabled` ба нусхабардории
          дастӣ ва ба screen reader дастрас намемонад.

          `value` мустақиман аз prop меояд — ҳеҷ нусхаи иловагӣ дар state.
        */}
        <input
          id={fieldId}
          data-testid="bhin-secret-value"
          readOnly
          value={revealed ? secret : masked}
          // `autoComplete="off"` + `spellCheck={false}`: браузер набояд сиррро
          // ба анбори автопуркунӣ гирад.
          autoComplete="off"
          spellCheck={false}
          onFocus={(event) => event.currentTarget.select()}
          style={{ ...monoStyle, width: "100%", fontSize: 13 }}
        />
        {hint ? (
          <span className="muted" style={{ fontSize: 12 }}>
            {hint}
          </span>
        ) : null}
      </div>

      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <Button
          variant="primary"
          className="bhin-focusable"
          icon={<IconCopy size={16} />}
          onClick={() => void copy()}
        >
          {copied ? t("integrations.common.action.copied") : t("integrations.common.action.copy")}
        </Button>
        <Button
          variant="secondary"
          className="bhin-focusable"
          icon={revealed ? <IconHide size={16} /> : <IconShow size={16} />}
          aria-pressed={!revealed}
          onClick={() => setRevealed((value) => !value)}
        >
          {revealed
            ? t("integrations.common.action.hide")
            : t("integrations.common.action.details")}
        </Button>
      </div>

      {/* Натиҷаи нусхабардорӣ ҳамеша эълон мешавад — screen reader онро мешунавад. */}
      <span role="status" aria-live="polite" style={srOnly}>
        {copied ? t("integrations.common.action.copied") : ""}
      </span>
      {copyFailed ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("integrations.apiKeys.secretCopyHint")}
        </p>
      ) : null}

      {recovery ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {recovery}
        </p>
      ) : null}

      {extra}

      {sample === null ? null : (
        <div className="stack" style={{ gap: 4 }}>
          <IntegrationCodeBlock
            code={sample.code}
            label={sample.label}
            language={sample.language}
            testId="bhin-secret-sample"
          />
          <span className="muted" style={{ fontSize: 12 }}>
            {t("integrations.apiKeys.curlHint")}
          </span>
        </div>
      )}
    </IntegrationDialog>
  );
}

/**
 * Намунаи `curl` барои калиди API.
 *
 * *** ЧАРО СИРРИ ВОҚЕӢ ИН ҶО НАМЕАФТАД ***
 * Намунаи «тайёр» бо калиди ҳақиқӣ хеле қулай менамуд — ва маҳз он бо як клики
 * «Нусхабардорӣ» ба чати корӣ, ба тикет ва ба screenshot мерафт. Ҷойгузини
 * `<your-key>` корбарро маҷбур мекунад, ки калидро аз анбори худ гирад.
 *
 * Функсия СОФ аст ва ҳеҷ аргументи сирр НАМЕГИРАД — яъне ҳатто хатогии
 * даъваткунанда наметавонад сиррро ба матн ворид кунад.
 */
export const API_KEY_PLACEHOLDER = "<your-key>";

export function apiKeyCurlSample(baseUrl: string): string {
  return [
    `curl -sS "${baseUrl}/projects/?limit=50" \\`,
    `  -H "Authorization: ApiKey ${API_KEY_PLACEHOLDER}" \\`,
    `  -H "Accept: application/json"`,
  ].join("\n");
}
