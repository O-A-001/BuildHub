"use client";

// Доираи маълумот, давраи АМАЛКУНАНДА ва огоҳии минтақаи вақт.
//
// *** ЧАРО ИН БЛОК ҲАТМӢ АСТ ***
// Ҳар ҷавоби таҳлил се чизи ҳалкунандаро бармегардонад, ки худи рақамҳо онҳоро
// нишон намедиҳанд:
//   * `scope` — «12 lead» дар доираи «танҳо ман» ва дар доираи «тамоми ширкат»
//     ду хабари тамоман гуногунанд. Доираро СЕРВЕР аз рӯи иҷозат интихоб
//     мекунад, ва корбар бе ин сатр намедонад, ки чиро мебинад;
//   * `date_from`/`date_to` — агар корбар сана надода бошад, сервер 90 рӯзи
//     охирро мегирад. Бе нишон додани давраи амалкунанда рақам «беохир»
//     менамуд;
//   * минтақаи вақт — сана дар браузери корбар, вале рӯзи «имрӯз»-и snapshot-ҳо
//     дар минтақаи вақти ЛОИҲА ҳисоб мешавад. Ин фарқ ошкоро гуфта мешавад, на
//     пинҳон.
//
// Матни доира аз i18n меояд, на аз сервер: `scope` калиди мошинист ва ҳеҷ гоҳ
// ҳамчун коди хом нишон дода намешавад. Қимати ношиноси оянда матни умумии
// «доираи маълумот»-ро мегирад.

import type { CrmAnalyticsEnvelope } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { BADGE_TONES, badgeStyle, crmColors, formatDateTime } from "../shared";

const SCOPE_KEYS: Readonly<Record<string, string>> = {
  own: "crm.analytics.scope.own",
  team: "crm.analytics.scope.team",
  company: "crm.analytics.scope.company",
};

export interface EnvelopeNoticeProps {
  envelope: CrmAnalyticsEnvelope | null;
  /** Огоҳии минтақаи вақтро нишон медиҳад (дар саҳифа як бор кофист). */
  showTimezone?: boolean;
}

export function EnvelopeNotice({ envelope, showTimezone = true }: EnvelopeNoticeProps) {
  const { locale, t } = useLocale();
  if (envelope === null) return null;

  const scopeKey = SCOPE_KEYS[envelope.scope];
  const scopeLabel = scopeKey === undefined ? t("crm.analytics.scope") : t(scopeKey);
  const from = formatDateTime(envelope.date_from, locale);
  const to = formatDateTime(envelope.date_to, locale);

  return (
    <div
      className="stack"
      data-scope={envelope.scope}
      style={{ gap: 6, fontSize: 12, color: crmColors.textMuted }}
    >
      <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <span
          title={t("crm.analytics.scope.hint")}
          style={{
            ...badgeStyle,
            background: BADGE_TONES.accent.background,
            color: BADGE_TONES.accent.color,
            borderColor: BADGE_TONES.accent.border,
          }}
        >
          {t("crm.analytics.scope")}: {scopeLabel}
        </span>
        <span title={t("crm.analytics.period.hint")}>
          {t("crm.analytics.period")}: <time dateTime={envelope.date_from}>{from}</time> —{" "}
          <time dateTime={envelope.date_to}>{to}</time>
        </span>
      </div>
      {showTimezone ? <p style={{ margin: 0 }}>{t("crm.analytics.timezoneNotice")}</p> : null}
    </div>
  );
}

export default EnvelopeNotice;
