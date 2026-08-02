"use client";

// Формаи универсалии оммавӣ — муроҷиат ва дархости банд (Phase 4.9).
//
// ЯК компонент барои ҲАР ДУ форма. Фарқ танҳо дар `kind`: он endpoint, матни
// сарлавҳа/тугма ва маҷмӯи майдонҳои иловагиро муайян мекунад. Ду компоненти
// ҷудогона маънои ду нусхаи мантиқи валидатсия, ҳимоя аз дубора фиристодан ва
// дастрасӣ мебуд — ва онҳо ҳатман аз ҳам ҷудо мешуданд.
//
// ҲИМОЯ АЗ ФИРИСТОДАНИ ДУКАРАТА — се қабат, ҳар кадом як ҳолати дигарро
// мебандад:
//   1. `pending` — тугма ғайрифаъол ва `submit`-и такрорӣ фавран бармегардад
//      (клики дукарата, Enter дар майдон);
//   2. калиди ИДЕМПОТЕНТӢ, ки то муваффақият ИВАЗ НАМЕШАВАД — такрор пас аз
//      timeout-и шабака сатри нав намесозад, backend ҳамон рақами истинодро
//      бармегардонад;
//   3. пас аз муваффақият форма ба ҳолати натиҷа мегузарад ва дигар render
//      намешавад.
//
// ДАСТРАСӢ:
//   * ҳар майдон `<label for>`-и ВОҚЕӢ дорад (placeholder ном нест);
//   * шарҳ ва хато бо `aria-describedby` баста мешаванд;
//   * майдони хатодор `aria-invalid="true"` мегирад;
//   * хулосаи хатоҳо (`role="alert"`) рӯйхати истинодҳост — пахши ҳар банд
//     фокусро ба ҳамон майдон мебарад;
//   * пас аз фиристодани нобарор фокус ба АВВАЛИН майдони хатодор меравад;
//   * ҳолати фиристодан дар минтақаи `aria-live` эълон мешавад.

import React from "react";

import { submitInquiry, createIdempotencyKey, currentSourcePage } from "./api";
import type { Translate } from "./i18n";
import { INQ, inquiryErrorKey, inquiryOptionKey, inquiryServerErrorKey } from "./messages";
import { InquirySuccess } from "./InquirySuccess";
import {
  CONTACT_TIMES,
  FINANCING_TYPES,
  INQUIRY_LANGUAGES,
  INQUIRY_TOPICS,
  type InquiryErrors,
  type InquiryField,
  type InquiryFormValue,
  type InquiryKind,
  type InquirySubmissionResult,
} from "./types";
import {
  MAX_MESSAGE_LENGTH,
  MAX_NAME_LENGTH,
  emptyInquiryValue,
  firstErrorField,
  hasErrors,
  validateInquiry,
} from "./validation";

export interface InquiryFormProps {
  kind: InquiryKind;
  /** Забони ҷорӣ — ба backend ҳамчун забони афзал меравад. */
  locale: string;
  t: Translate;
  /** `public_slug`-и квартира; барои `kind="reservation"` ҲАТМӢ. */
  apartment?: string;
  /** `public_slug`-и лоиҳа (барои муроҷиат аз саҳифаи лоиҳа). */
  project?: string;
  /** Мавзӯи пешфарз — саҳифа онро аз контексти худ медиҳад. */
  defaultTopic?: InquiryFormValue["topic"];
  /** Сарлавҳа нишон дода шавад? (дар modal метавонад берун бошад). */
  showHeading?: boolean;
  /** Барои тест ва Storybook — иваз кардани фиристанда. */
  onSubmitted?: (result: InquirySubmissionResult) => void;
}

interface FieldShellProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  optionalLabel?: string;
  children: (aria: { id: string; describedBy?: string; invalid?: true }) => React.ReactNode;
}

/** Қолаби ягонаи майдон: label, шарҳ, хато ва бастани `aria-describedby`. */
function Field({
  id,
  label,
  hint,
  error,
  required,
  optionalLabel,
  children,
}: FieldShellProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="inq-field">
      <label htmlFor={id}>
        {label}
        {required ? (
          <span className="inq-required" aria-hidden="true">
            *
          </span>
        ) : optionalLabel ? (
          <span className="inq-optional">{optionalLabel}</span>
        ) : null}
      </label>
      {children({ id, describedBy, invalid: error ? true : undefined })}
      {hint ? (
        <p className="inq-hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="inq-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function InquiryForm({
  kind,
  locale,
  t,
  apartment,
  project,
  defaultTopic,
  showHeading = true,
  onSubmitted,
}: InquiryFormProps) {
  const isReservation = kind === "reservation";
  const initial = React.useMemo(
    () =>
      emptyInquiryValue({
        topic: defaultTopic ?? (apartment ? "apartment" : project ? "project" : "general"),
        preferredLanguage: (INQUIRY_LANGUAGES as readonly string[]).includes(locale)
          ? (locale as InquiryFormValue["preferredLanguage"])
          : "tg",
      }),
    [apartment, defaultTopic, locale, project]
  );

  const [value, setValue] = React.useState<InquiryFormValue>(initial);
  const [errors, setErrors] = React.useState<InquiryErrors>({});
  const [showErrors, setShowErrors] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<InquirySubmissionResult | null>(null);

  // Калид ҳангоми ҳар кӯшиш ҲАМОН мемонад — ниг. docstring-и модул.
  const idempotencyKey = React.useRef<string>(createIdempotencyKey());
  const successRef = React.useRef<HTMLDivElement | null>(null);
  const fieldRefs = React.useRef<Partial<Record<InquiryField, HTMLElement | null>>>({});

  const setField = React.useCallback(
    (patch: Partial<InquiryFormValue>) => {
      setValue((previous) => ({ ...previous, ...patch }));
      setServerError(null);
    },
    []
  );

  React.useEffect(() => {
    if (result && successRef.current) successRef.current.focus();
  }, [result]);

  const focusField = React.useCallback((field: InquiryField) => {
    const node = fieldRefs.current[field];
    if (node) node.focus();
  }, []);

  const handleSubmit = React.useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      // Қабати 1: дархости дуюм то анҷоми якум умуман сар намезанад.
      if (pending) return;

      const found = validateInquiry(value, {
        requireApartment: isReservation,
        apartment,
      });
      setErrors(found);
      setShowErrors(true);
      if (hasErrors(found)) {
        const first = firstErrorField(found);
        if (first) focusField(first);
        return;
      }

      setPending(true);
      setServerError(null);
      const outcome = await submitInquiry({
        kind,
        value,
        apartment,
        project,
        locale,
        sourcePage: currentSourcePage(),
        idempotencyKey: idempotencyKey.current,
      });
      setPending(false);

      if (!outcome.ok) {
        setServerError(outcome.error.code);
        return;
      }
      setResult(outcome.data);
      onSubmitted?.(outcome.data);
    },
    [apartment, focusField, isReservation, kind, locale, onSubmitted, pending, project, value]
  );

  const handleReset = React.useCallback(() => {
    setValue(initial);
    setErrors({});
    setShowErrors(false);
    setServerError(null);
    setResult(null);
    // Муроҷиати НАВ — калиди нав, вагарна backend онро такрори кӯҳна меҳисобид.
    idempotencyKey.current = createIdempotencyKey();
  }, [initial]);

  if (result) {
    return <InquirySuccess result={result} t={t} onReset={handleReset} ref={successRef} />;
  }

  const visibleErrors = showErrors ? errors : {};
  const errorEntries = (Object.keys(visibleErrors) as InquiryField[]).filter(
    (field) => visibleErrors[field]
  );
  const errorText = (field: InquiryField): string | undefined => {
    const code = visibleErrors[field];
    return code ? t(inquiryErrorKey(code)) : undefined;
  };

  return (
    <form
      className="inq-form"
      noValidate
      onSubmit={handleSubmit}
      aria-label={t(INQ.a11yForm)}
      data-testid="inquiry-form"
    >
      {showHeading ? (
        <header className="inq-header">
          <h2>{t(isReservation ? INQ.reservationTitle : INQ.title)}</h2>
          <p>{t(isReservation ? INQ.reservationSubtitle : INQ.subtitle)}</p>
        </header>
      ) : null}

      {isReservation ? (
        // Ошкоро гуфтан, ки ин ҳанӯз банд НЕСТ — интизории бардурӯғ хатари
        // воқеии ҳуқуқӣ ва обрӯист.
        <p className="inq-notice">{t(INQ.reservationNotice)}</p>
      ) : null}

      {errorEntries.length > 0 ? (
        <div
          className="inq-error-summary"
          role="alert"
          aria-labelledby="inq-error-summary-title"
          data-testid="inquiry-error-summary"
        >
          <h3 id="inq-error-summary-title">{t(INQ.errorSummary)}</h3>
          <ul aria-label={t(INQ.a11yErrorSummary)}>
            {errorEntries.map((field) => (
              <li key={field}>
                <button type="button" className="inq-link" onClick={() => focusField(field)}>
                  {t(inquiryErrorKey(visibleErrors[field] as string))}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <fieldset className="inq-fieldset">
        <legend>{t(INQ.legend)}</legend>

        <Field
          id="inq-full-name"
          label={t(INQ.name)}
          hint={t(INQ.nameHint)}
          error={errorText("fullName")}
          required
        >
          {(aria) => (
            <input
              id={aria.id}
              name="full_name"
              type="text"
              autoComplete="name"
              maxLength={MAX_NAME_LENGTH}
              value={value.fullName}
              aria-invalid={aria.invalid}
              aria-describedby={aria.describedBy}
              aria-required="true"
              ref={(node) => {
                fieldRefs.current.fullName = node;
              }}
              onChange={(event) => setField({ fullName: event.target.value })}
            />
          )}
        </Field>

        <Field
          id="inq-phone"
          label={t(INQ.phone)}
          hint={t(INQ.phoneHint)}
          error={errorText("phone")}
          required
        >
          {(aria) => (
            <input
              id={aria.id}
              name="phone"
              // `type="tel"` клавиатураи мувофиқ медиҳад; валидатсияи браузер
              // қасдан хомӯш аст (`noValidate`) — матни худамон возеҳтар аст.
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={64}
              value={value.phone}
              aria-invalid={aria.invalid}
              aria-describedby={aria.describedBy}
              aria-required="true"
              ref={(node) => {
                fieldRefs.current.phone = node;
              }}
              onChange={(event) => setField({ phone: event.target.value })}
            />
          )}
        </Field>

        <Field
          id="inq-email"
          label={t(INQ.email)}
          hint={t(INQ.emailHint)}
          error={errorText("email")}
          optionalLabel={t(INQ.optional)}
        >
          {(aria) => (
            <input
              id={aria.id}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              maxLength={254}
              value={value.email}
              aria-invalid={aria.invalid}
              aria-describedby={aria.describedBy}
              ref={(node) => {
                fieldRefs.current.email = node;
              }}
              onChange={(event) => setField({ email: event.target.value })}
            />
          )}
        </Field>

        <Field id="inq-language" label={t(INQ.language)}>
          {(aria) => (
            <select
              id={aria.id}
              name="preferred_language"
              value={value.preferredLanguage}
              aria-describedby={aria.describedBy}
              onChange={(event) =>
                setField({
                  preferredLanguage: event.target
                    .value as InquiryFormValue["preferredLanguage"],
                })
              }
            >
              {INQUIRY_LANGUAGES.map((code) => (
                <option key={code} value={code}>
                  {t(inquiryOptionKey("language", code))}
                </option>
              ))}
            </select>
          )}
        </Field>

        {isReservation ? (
          <>
            <Field id="inq-financing" label={t(INQ.financing)}>
              {(aria) => (
                <select
                  id={aria.id}
                  name="financing_type"
                  value={value.financingType}
                  aria-describedby={aria.describedBy}
                  onChange={(event) =>
                    setField({
                      financingType: event.target.value as InquiryFormValue["financingType"],
                    })
                  }
                >
                  {FINANCING_TYPES.map((code) => (
                    <option key={code} value={code}>
                      {t(inquiryOptionKey("financing", code))}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            <Field id="inq-contact-time" label={t(INQ.contactTime)}>
              {(aria) => (
                <select
                  id={aria.id}
                  name="preferred_contact_time"
                  value={value.contactTime}
                  aria-describedby={aria.describedBy}
                  onChange={(event) =>
                    setField({
                      contactTime: event.target.value as InquiryFormValue["contactTime"],
                    })
                  }
                >
                  {CONTACT_TIMES.map((code) => (
                    <option key={code} value={code}>
                      {t(inquiryOptionKey("contactTime", code))}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </>
        ) : (
          <Field id="inq-topic" label={t(INQ.topic)}>
            {(aria) => (
              <select
                id={aria.id}
                name="topic"
                value={value.topic}
                aria-describedby={aria.describedBy}
                onChange={(event) =>
                  setField({ topic: event.target.value as InquiryFormValue["topic"] })
                }
              >
                {INQUIRY_TOPICS.map((code) => (
                  <option key={code} value={code}>
                    {t(inquiryOptionKey("topic", code))}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}

        <Field
          id="inq-message"
          label={t(INQ.message)}
          hint={t(INQ.messageHint)}
          error={errorText("message")}
          optionalLabel={t(INQ.optional)}
        >
          {(aria) => (
            <textarea
              id={aria.id}
              name="message"
              rows={4}
              maxLength={MAX_MESSAGE_LENGTH}
              value={value.message}
              aria-invalid={aria.invalid}
              aria-describedby={aria.describedBy}
              ref={(node) => {
                fieldRefs.current.message = node;
              }}
              onChange={(event) => setField({ message: event.target.value })}
            />
          )}
        </Field>
      </fieldset>

      <div className="inq-consent">
        <div className="inq-checkbox">
          <input
            id="inq-consent"
            name="consent"
            type="checkbox"
            checked={value.consent}
            aria-invalid={visibleErrors.consent ? true : undefined}
            aria-describedby={
              [
                "inq-consent-text",
                visibleErrors.consent ? "inq-consent-error" : undefined,
              ]
                .filter(Boolean)
                .join(" ") || undefined
            }
            aria-required="true"
            ref={(node) => {
              fieldRefs.current.consent = node;
            }}
            onChange={(event) => setField({ consent: event.target.checked })}
          />
          <label htmlFor="inq-consent">{t(INQ.consent)}</label>
        </div>
        <p className="inq-hint" id="inq-consent-text">
          {t(INQ.consentText)}
        </p>
        {visibleErrors.consent ? (
          <p className="inq-error" id="inq-consent-error">
            {t(inquiryErrorKey(visibleErrors.consent))}
          </p>
        ) : null}

        <div className="inq-checkbox">
          <input
            id="inq-marketing"
            name="marketing_consent"
            type="checkbox"
            checked={value.marketingConsent}
            onChange={(event) => setField({ marketingConsent: event.target.checked })}
          />
          <label htmlFor="inq-marketing">{t(INQ.marketing)}</label>
        </div>
      </div>

      {/*
        Дом (honeypot). Он `hidden` НЕСТ ва `display:none`-и inline надорад:
        баъзе ботҳо маҳз ҳамин ду аломатро мешиносанд. Ба ҷои он аз экран бо
        CSS бароварда мешавад, аз ток-тартиби клавиатура (`tabIndex={-1}`) ва
        аз дарахти дастрасӣ (`aria-hidden`) хориҷ аст, ва `autoComplete="off"`
        дорад — пас на корбар ва на менеҷери парол онро пур намекунад.
      */}
      <div className="inq-hp" aria-hidden="true">
        <label htmlFor="inq-company-website">Company website</label>
        <input
          id="inq-company-website"
          name="company_website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={value.companyWebsite}
          onChange={(event) => setField({ companyWebsite: event.target.value })}
        />
      </div>

      <div className="inq-actions">
        <button type="submit" className="inq-button inq-button-primary" disabled={pending}>
          {pending
            ? t(INQ.submitting)
            : t(isReservation ? INQ.submitReservation : INQ.submit)}
        </button>
      </div>

      <p className="inq-status" role="status" aria-live="polite" aria-label={t(INQ.a11yStatus)}>
        {pending ? t(INQ.submitting) : ""}
      </p>

      {serverError ? (
        <div className="inq-server-error" role="alert" data-testid="inquiry-server-error">
          <p>{t(inquiryServerErrorKey(serverError))}</p>
        </div>
      ) : null}
    </form>
  );
}
