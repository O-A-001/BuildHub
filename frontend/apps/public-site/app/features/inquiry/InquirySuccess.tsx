// Ҳолати муваффақият пас аз фиристодани форма (Phase 4.9).
//
// ҚОИДАҲОИ МАЗМУН:
//   * ҳеҷ маълумоти ҳассос: ин ҷо ҳеҷ гоҳ гуфта намешавад «квартира барои шумо
//     банд шуд» ё «ин квартира банд аст» — ҳолати воқеии инвентар сирри
//     дохилист ва backend низ онро намедиҳад;
//   * матни паём ва қадамҳои баъдӣ аз КАЛИДҲОи худи backend меоянд
//     (`message_key`, `next_steps`), на аз тахмини frontend — вагарна ду
//     тарафи қарордод ҷудо мешуданд;
//   * рақами истинод танҳо вақте нишон дода мешавад, ки ВОҚЕАН вуҷуд дорад.
//     `reference: null` маънои «сатр сохта нашуд»-ро дорад (дархости боти
//     эҳтимолӣ) ва рақами сохта ба корбар дурӯғ мегуфт.
//
// ДАСТРАСӢ: блок `role="status"` аст ва пас аз фиристодан фокус мегирад,
// бинобар ин хонандаи экран натиҷаро эълон мекунад ва корбари клавиатура дар
// ҷои дуруст мемонад.

import React from "react";

import type { Translate } from "./i18n";
import { INQ } from "./messages";
import type { InquirySubmissionResult } from "./types";

export interface InquirySuccessProps {
  result: InquirySubmissionResult;
  t: Translate;
  /** «Муроҷиати нав» — формаро аз нав мекушояд. */
  onReset?: () => void;
}

export const InquirySuccess = React.forwardRef<HTMLDivElement, InquirySuccessProps>(
  function InquirySuccess({ result, t, onReset }, ref) {
    const message = result.message_key ? t(result.message_key) : t(INQ.successMessage);
    return (
      <div
        className="inq-success"
        role="status"
        aria-live="polite"
        tabIndex={-1}
        ref={ref}
        data-testid="inquiry-success"
      >
        <h3 className="inq-success-title">{t(INQ.successTitle)}</h3>
        <p className="inq-success-message">{message}</p>

        {result.reference ? (
          <p className="inq-success-reference">
            <span className="inq-success-reference-label">{t(INQ.successReference)}</span>{" "}
            <strong data-testid="inquiry-reference">{result.reference}</strong>
            <span className="inq-success-reference-hint">{t(INQ.successReferenceHint)}</span>
          </p>
        ) : null}

        {result.next_steps.length > 0 ? (
          <>
            <h4 className="inq-success-steps-title">{t(INQ.successStepsTitle)}</h4>
            <ol className="inq-success-steps">
              {result.next_steps.map((key) => (
                <li key={key}>{t(key)}</li>
              ))}
            </ol>
          </>
        ) : null}

        {onReset ? (
          <button type="button" className="inq-button inq-button-ghost" onClick={onReset}>
            {t(INQ.successAgain)}
          </button>
        ) : null}
      </div>
    );
  }
);
