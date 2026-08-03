// Калкулятори ипотека — ягона ҷои нигоҳдории ҳолати форма.
//
// СТРАТЕГИЯ: ҳисоб ЗИНДА аст (`useMemo` ҳангоми ҳар тағйир), бинобар ин
// натиҷа ҳатто дар SSR тайёр меояд — Next компоненти клиентиро дар сервер низ
// render мекунад, пас crawler ва корбари бе JS рақамҳои воқеиро мебинанд, на
// ҷадвали холӣ.
//
// ХАТОҲО: матни хато ТАНҲО пас аз он нишон дода мешавад, ки корбар майдонро
// тарк кунад (`blur`) ё тугмаи «ҳисоб кардан»-ро пахш кунад. Вагарна дар
// вуруди «1», «12», «120» ҳар се қадам хатои «нарх бояд адади дуруст бошад»
// намоён мешуд ва форма бо корбар «баҳс» мекард.
//
// Ҳолат дар URL НИГОҲ ДОШТА НАМЕШАВАД: ин ҳисоби шахсии меҳмон аст, на
// каталоги муштарак; навиштани нарх ва пешпардохт ба сатри суроға онҳоро ба
// таърихи браузер, log-и proxy ва referrer мебурд.

"use client";

import React, { useCallback, useMemo, useState } from "react";
import type { Locale } from "@buildhub/i18n";

import { AmortizationTable } from "./AmortizationTable";
import { calculateMortgage } from "./calculator";
import { mortgageTranslator, type Translate } from "./i18n";
import { MTG, mortgageErrorKey } from "./messages";
import { MortgageForm } from "./MortgageForm";
import { MortgageSummary } from "./MortgageSummary";
import type { MortgageField, MortgageInput, MortgageOutcome } from "./types";

/**
 * ЭЗОҲ: тарҷумон ин ҷо аз `locale` СОХТА мешавад, на ҳамчун prop қабул.
 *
 * Ин компонент клиентист ва аз Server Component-и route даъват мешавад;
 * функсия ҳамчун prop аз сервер ба клиент ГУЗАШТА НАМЕШАВАД (сериализатсия
 * намешавад). Аз ин рӯ сарҳад танҳо маълумоти оддӣ мегирад.
 */
export interface MortgageCalculatorProps {
  initialInput: MortgageInput;
  /** Пешфарзи «аз нав оғоз кардан» — ҳамеша ба ҳолати тоза бармегардад. */
  resetInput: MortgageInput;
  locale: Locale;
}

type TouchedMap = Partial<Record<MortgageField, boolean>>;

/** Хатоҳои нишондодашаванда: танҳо майдонҳои «ламсшуда» ё пас аз submit. */
function visibleErrors(
  outcome: MortgageOutcome,
  touched: TouchedMap,
  submitted: boolean,
  t: Translate,
): Partial<Record<MortgageField, string>> {
  if (outcome.ok) return {};
  const errors: Partial<Record<MortgageField, string>> = {};
  for (const issue of outcome.issues) {
    if (!submitted && touched[issue.field] !== true) continue;
    // Аввалин хатои ҳар майдон боқӣ мемонад — ду сатри хато дар як майдон
    // танҳо садо мешавад.
    if (errors[issue.field] === undefined) errors[issue.field] = t(mortgageErrorKey(issue.code));
  }
  return errors;
}

export function MortgageCalculator({
  initialInput,
  resetInput,
  locale,
}: MortgageCalculatorProps) {
  const [input, setInput] = useState<MortgageInput>(initialInput);
  const [touched, setTouched] = useState<TouchedMap>({});
  const [submitted, setSubmitted] = useState(false);

  const t = useMemo(() => mortgageTranslator(locale), [locale]);
  const outcome = useMemo(() => calculateMortgage(input), [input]);
  const errors = visibleErrors(outcome, touched, submitted, t);
  const errorList = Object.values(errors);
  // Кушодани якуми саҳифа бе нархи пешакӣ хато НЕСТ — он ҳанӯз оғози кор аст.
  const untouched = !submitted && Object.keys(touched).length === 0;

  const handleChange = useCallback((patch: Partial<MortgageInput>) => {
    setInput((current) => ({ ...current, ...patch }));
  }, []);

  const handleBlur = useCallback((field: MortgageField) => {
    setTouched((current) => ({ ...current, [field]: true }));
  }, []);

  const handleSubmit = useCallback(() => setSubmitted(true), []);

  const handleReset = useCallback(() => {
    setInput({ ...resetInput });
    setTouched({});
    setSubmitted(false);
  }, [resetInput]);

  return (
    <div className="mtg-layout">
      <section className="mtg-panel" aria-labelledby="mtg-form-title">
        <h2 id="mtg-form-title">{t(MTG.formTitle)}</h2>
        <MortgageForm
          value={input}
          errors={errors}
          t={t}
          onChange={handleChange}
          onBlurField={handleBlur}
          onSubmit={handleSubmit}
          onReset={handleReset}
        />
      </section>

      <section
        className="mtg-panel mtg-result"
        aria-labelledby="mtg-result-title"
        // Натиҷа ҳангоми ҳар тағйир нав мешавад; `polite` онро эълон мекунад,
        // вале кори корбарро қатъ намекунад.
        aria-live="polite"
      >
        <h2 id="mtg-result-title">{t(MTG.resultTitle)}</h2>

        {errorList.length > 0 ? (
          <div className="mtg-error-summary" role="alert" aria-label={t(MTG.a11yErrors)}>
            <p>
              <strong>{t(MTG.errorTitle)}</strong>
            </p>
            <ul>
              {errorList.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {outcome.ok ? (
          <>
            <MortgageSummary result={outcome.result} locale={locale} t={t} />
            <AmortizationTable
              rows={outcome.result.schedule}
              currency={outcome.result.currency}
              locale={locale}
              t={t}
            />
          </>
        ) : (
          <p className="mtg-note">{untouched ? t(MTG.resultEmpty) : t(MTG.resultInvalid)}</p>
        )}
      </section>
    </div>
  );
}
