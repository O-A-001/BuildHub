"use client";

// Сабабҳои МУВОФИҚ ва НОМУВОФИҚ.
//
// Ҳарду рӯйхат ҳамеша нишон дода мешаванд — ҳатто вақте ки яке холист. Ин
// қасдан аст: холи 82 бе рӯйхати «номувофиқ» ба агент мегӯяд «ҳама чиз хуб
// аст», дар ҳоле ки шояд объект аз буҷа берун бошад ва танҳо омилҳои дигар
// холро боло бурда бошанд. Маҳз ҳамин ҷо тасмими фурӯш қабул мешавад.
//
// Тартиби сабабҳо ТАҒЙИР ДОДА НАМЕШАВАД: сервер онҳоро бо тартиби собити
// `FACTOR_ORDER` медиҳад ва он барои ду дархости якхела байтбабайт такрор
// мешавад. Ҳар навъи сортировкаи маҳаллӣ ин кафолатро вайрон мекард.

import type { CSSProperties } from "react";
import type { CrmMatchReason } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { crmColors } from "../shared/components";
import { useMatchReasonText } from "./reasons";

export interface MatchReasonsProps {
  matched: readonly CrmMatchReason[];
  mismatched: readonly CrmMatchReason[];
  /** Тавсифи дастрас барои гурӯҳ (масалан «Сабабҳои объекти 101»). */
  groupLabel?: string;
  style?: CSSProperties;
}

interface ReasonListProps {
  title: string;
  tone: "positive" | "negative";
  reasons: readonly CrmMatchReason[];
  text: ReturnType<typeof useMatchReasonText>;
  emptyLabel: string;
}

function ReasonList({ title, tone, reasons, text, emptyLabel }: ReasonListProps) {
  const color = tone === "positive" ? crmColors.positive : crmColors.danger;
  const marker = tone === "positive" ? "+" : "−";

  return (
    <div className="stack" style={{ gap: 6, minWidth: 0 }} data-tone={tone}>
      <p style={{ margin: 0, fontSize: 12, fontWeight: 700, color, letterSpacing: 0.2 }}>
        {title}
      </p>
      {reasons.length === 0 ? (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {emptyLabel}
        </p>
      ) : (
        <ul className="stack" style={{ gap: 4, margin: 0, paddingLeft: 0, listStyle: "none" }}>
          {reasons.map((reason, index) => {
            const { text: sentence, detail } = text(reason);
            return (
              // Калид `code` + индекс аст: як код метавонад дар як рӯйхат
              // такрор нашавад, вале боварӣ ба ин кафолати сервер шарт нест.
              <li
                key={`${reason.code}-${index}`}
                data-code={reason.code}
                className="row"
                style={{ gap: 6, alignItems: "flex-start", fontSize: 13 }}
              >
                <span aria-hidden="true" style={{ color, fontWeight: 700, lineHeight: "20px" }}>
                  {marker}
                </span>
                <span style={{ minWidth: 0 }}>
                  {sentence}
                  {detail === "" ? null : (
                    <>
                      {" "}
                      <b style={{ fontVariantNumeric: "tabular-nums" }}>{detail}</b>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function MatchReasons({ matched, mismatched, groupLabel, style }: MatchReasonsProps) {
  const { t } = useLocale();
  const text = useMatchReasonText();
  const empty = t("crm.matching.results.noReasons");

  return (
    <div
      className="crm-match-reasons"
      aria-label={groupLabel}
      role={groupLabel === undefined ? undefined : "group"}
      style={{ display: "grid", gap: 16, ...style }}
    >
      <ReasonList
        title={t("crm.matching.results.matched")}
        tone="positive"
        reasons={matched}
        text={text}
        emptyLabel={empty}
      />
      <ReasonList
        title={t("crm.matching.results.mismatched")}
        tone="negative"
        reasons={mismatched}
        text={text}
        emptyLabel={empty}
      />
    </div>
  );
}

export default MatchReasons;
