// Ҷамъбасти натиҷаи ҳисоб.
//
// Тартиби сатрҳо аз рӯи он чи ки харидор аввал мепурсад: пардохти моҳона,
// баъд маблағи қарз, баъд фоиз ва хароҷоти умумӣ.
//
// Ҳар сатри пулӣ аз сатри Decimal-и ядро меояд ва тавассути `formatMoney`
// (BigInt + Intl) render мешавад — ҳеҷ ҷо `parseFloat`.

import React from "react";
import type { Locale } from "@buildhub/i18n";

import { hasFees, money, percentShare, ratePerYear, termLabel } from "./format";
import type { Translate } from "./i18n";
import { MTG } from "./messages";
import type { MortgageResult } from "./types";

export interface MortgageSummaryProps {
  result: MortgageResult;
  locale: Locale;
  t: Translate;
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={strong ? "mtg-row mtg-row-strong" : "mtg-row"}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

export function MortgageSummary({ result, locale, t }: MortgageSummaryProps) {
  const currency = result.currency;

  return (
    <div className="mtg-summary">
      {result.noLoan ? (
        <p className="mtg-note" data-note="no-loan">
          <strong>{t(MTG.resultNoLoan)}</strong> {t(MTG.resultNoLoanText)}
        </p>
      ) : null}
      {!result.noLoan && result.zeroRate ? (
        <p className="mtg-note" data-note="zero-rate">
          {t(MTG.resultZeroRate)}
        </p>
      ) : null}

      <dl className="mtg-rows">
        {result.noLoan ? null : (
          <Row
            label={t(MTG.resultMonthlyPayment)}
            value={money(locale, result.monthlyPayment, currency)}
            strong
          />
        )}
        {hasFees(result) && !result.noLoan ? (
          <Row
            label={t(MTG.resultMonthlyTotal)}
            value={money(locale, result.monthlyTotal, currency)}
          />
        ) : null}
        <Row
          label={t(MTG.resultDownPayment)}
          value={`${money(locale, result.downPayment, currency)} · ${percentShare(
            locale,
            result.downPaymentPercent,
          )}`}
        />
        <Row label={t(MTG.resultLoanAmount)} value={money(locale, result.loanAmount, currency)} />
        {result.noLoan ? null : (
          <>
            <Row
              label={t(MTG.resultTotalInterest)}
              value={money(locale, result.totalInterest, currency)}
            />
            <Row
              label={t(MTG.resultTotalPayment)}
              value={money(locale, result.totalPayment, currency)}
            />
          </>
        )}
        <Row label={t(MTG.resultTotalCost)} value={money(locale, result.totalCost, currency)} />
        <Row label={t(MTG.resultRate)} value={ratePerYear(locale, result.annualRate, t)} />
        <Row label={t(MTG.resultTerm)} value={termLabel(result.termMonths, t)} />
      </dl>
    </div>
  );
}
