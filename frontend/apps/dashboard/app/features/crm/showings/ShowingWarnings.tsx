"use client";

// Огоҳиҳои ҷавоби амали намоиш (`warnings[]`).
//
// *** ЧАРО ИН КОМПОНЕНТ ЛОЗИМ АСТ ***
// Дар домени намоиш бархӯрди ҷадвал ва сиёсати ҳолати объект хато НЕСТАНД —
// амал ИҶРО МЕШАВАД, вале сервер ошкоро мегӯяд, ки шарте вайрон шудааст.
// Агар UI онҳоро нишон намедод, агент бовар мекард, ки ҳама чиз тоза аст, ва
// баъдтар мефаҳмид, ки ду мизоҷ дар як вақт таъин шудаанд.
//
// Огоҳӣ бо `role="status"` эълон мешавад, на бо `role="alert"`: амал муваффақ
// шуд ва садои таъҷилӣ ба ҳолати воқеӣ мувофиқ нест.

import type { CrmShowingWarning } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { BADGE_TONES, crmColors } from "../shared/components/styles";
import { showingWarningText } from "./constants";

export interface ShowingWarningsProps {
  warnings: readonly CrmShowingWarning[];
  /** Огоҳиҳоро мебандад (баъди хондан). */
  onDismiss?: () => void;
}

export function ShowingWarnings({ warnings, onDismiss }: ShowingWarningsProps) {
  const { locale, t } = useLocale();
  if (warnings.length === 0) return null;

  return (
    <section
      role="status"
      aria-live="polite"
      className="stack"
      style={{
        gap: 6,
        border: `1px solid ${BADGE_TONES.warning.border}`,
        background: BADGE_TONES.warning.background,
        color: BADGE_TONES.warning.color,
        borderRadius: 10,
        padding: 12,
      }}
    >
      <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
        <strong>{t("crm.showings.warning.title")}</strong>
        {onDismiss ? (
          <button
            type="button"
            className="crm-focusable"
            onClick={onDismiss}
            style={{ background: "transparent", borderColor: crmColors.border }}
          >
            {t("crm.common.close")}
          </button>
        ) : null}
      </div>
      <ul style={{ margin: 0, paddingInlineStart: 20 }}>
        {warnings.map((warning) => (
          <li key={warning.code}>{showingWarningText(warning, locale, t)}</li>
        ))}
      </ul>
    </section>
  );
}

export default ShowingWarnings;
