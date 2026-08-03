"use client";

// Формаи муроҷиати саҳифаи «Тамос» (Phase 4.13).
//
// ҚОИДАҲО:
//
// 1. **Роҳи ЯГОНА.** Форма ба `POST /api/public/v1/inquiries/`-и Phase 4.9
//    меравад. Ҳеҷ endpoint-и дуюм ва ҳеҷ маҷмӯи дуюми қоидаҳои antispam.
// 2. **Идемпотентӣ дар ХУДИ форма.** `idempotency_key` ЯК бор дар оғози
//    пуркунӣ сохта мешавад ва то муваффақият ТАҒЙИР НАМЕЁБАД: маҳз ҳамин
//    «Submit»-и дубора ва такрори баъди хатои шабакаро аз сохтани lead-и
//    дуюм нигоҳ медорад. Пас аз муваффақият калиди НАВ сохта мешавад —
//    вагарна муроҷиати дуюми ҳамон корбар хомӯшона ҳамон ҷавобро мегирифт.
// 3. **Honeypot.** Майдони `company_website` барои чашм пинҳон, вале барои
//    бот дидашаванда аст. Он ҲАМЕША фиристода мешавад ва ҳамеша холист.
// 4. **Ризоият дар худи форма баста мешавад** — тугма то `consent` фаъол
//    намешавад. Backend низ онро месанҷад; ин ҷо танҳо тезии вокуниш аст.
// 5. **Ҳеҷ матни backend ба корбар нишон дода намешавад** — танҳо калиди
//    i18n аз рӯи коди хато (`formErrorKey`).
// 6. **Дастрасӣ.** Ҳар майдон `label`-и воқеӣ дорад; хато `role="alert"` ва
//    `aria-describedby` мегирад; ҳолати муваффақият фокус мегирад, то
//    хонандаи экран онро эълон кунад.

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import type { Locale } from "@buildhub/i18n";

import { newIdempotencyKey, submitInquiry } from "./api";
import { formErrorKey } from "./format";
import { CONTACT, resolveTranslate, topicKey } from "./messages";
import { INQUIRY_TOPICS, type InquiryTopic } from "./types";

export interface ContactFormProps {
  /**
   * Локали ҷорӣ — ба backend ҳамчун `preferred_language` меравад ВА манбаи
   * ягонаи тарҷума аст.
   *
   * *** ЧАРО ИН ҶО `t` НЕСТ ***
   * Ин компонент клиентист (`"use client"`), ва саҳифаи `contact` серверӣ.
   * Функсияро аз компоненти СЕРВЕРӢ ба компоненти КЛИЕНТӢ додан мумкин нест:
   * React онро серияликунонида наметавонад ва render бо «Functions cannot be
   * passed directly to Client Components» шикаста, саҳифа 500 медиҳад. Маҳз
   * ҳамин камбудӣ ҳангоми фаъол шудани `feature_contact_form` саҳифаи
   * `/contact`-ро мешикаст. `resolveTranslate` пок аст ва дар клиент низ
   * кор мекунад, бинобар ин тарҷумон ИН ҶО сохта мешавад.
   */
  locale: Locale;
  /** Роҳи саҳифа (`/tg/contact`) — дар CRM ҳамчун манбаи муроҷиат сабт мешавад. */
  sourcePage: string;
  /** Мавзӯи пешфарз; саҳифаи тамос «саволи умумӣ» мегирад. */
  defaultTopic?: InquiryTopic;
}

interface FormState {
  fullName: string;
  phone: string;
  email: string;
  topic: InquiryTopic;
  message: string;
  consent: boolean;
  marketing: boolean;
}

const EMPTY: FormState = {
  fullName: "",
  phone: "",
  email: "",
  topic: "general",
  message: "",
  consent: false,
  marketing: false,
};

export function ContactForm({ locale, sourcePage, defaultTopic = "general" }: ContactFormProps) {
  const t = useMemo(() => resolveTranslate(locale), [locale]);
  const [form, setForm] = useState<FormState>({ ...EMPTY, topic: defaultTopic });
  const [pending, setPending] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const successRef = useRef<HTMLDivElement | null>(null);
  const idempotencyKey = useRef<string>("");

  // Калид ЯК бор дар mount сохта мешавад — ниг. банди 2-и эзоҳи модул.
  if (idempotencyKey.current === "") idempotencyKey.current = newIdempotencyKey();

  const canSubmit = useMemo(
    () => form.consent && form.fullName.trim() !== "" && form.phone.trim() !== "" && !pending,
    [form.consent, form.fullName, form.phone, pending],
  );

  useEffect(() => {
    if (done) successRef.current?.focus();
  }, [done]);

  const update = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
  }, []);

  const onSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!form.consent) {
        setErrorKey(CONTACT.consentRequired);
        return;
      }
      setPending(true);
      setErrorKey(null);

      const result = await submitInquiry({
        full_name: form.fullName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        topic: form.topic,
        message: form.message.trim(),
        consent: true,
        marketing_consent: form.marketing,
        source_page: sourcePage,
        preferred_language: locale,
        idempotency_key: idempotencyKey.current,
        // Дом — ҳамеша холӣ аз клиенти ҳалол.
        company_website: "",
      });

      setPending(false);
      if (!result.ok) {
        setErrorKey(formErrorKey(result.error.code, result.error.status));
        return;
      }
      setReference(result.data.reference);
      setDone(true);
      // Муроҷиати ОЯНДА калиди худро мегирад (банди 2-и эзоҳи модул).
      idempotencyKey.current = newIdempotencyKey();
    },
    [form, locale, sourcePage],
  );

  const startOver = useCallback(() => {
    setForm({ ...EMPTY, topic: defaultTopic });
    setReference(null);
    setDone(false);
    setErrorKey(null);
  }, [defaultTopic]);

  if (done) {
    return (
      <div
        className="pub-contact-success"
        role="status"
        tabIndex={-1}
        ref={successRef}
        data-testid="contact-success"
      >
        <h3>{t(CONTACT.successTitle)}</h3>
        <p>{t(CONTACT.successText)}</p>
        {reference ? (
          <p className="pub-contact-reference">
            <strong>{t(CONTACT.successReference)}:</strong> <code>{reference}</code>
          </p>
        ) : null}
        <button type="button" onClick={startOver}>
          {t(CONTACT.successAgain)}
        </button>
      </div>
    );
  }

  return (
    <form className="pub-contact-form" aria-label={t(CONTACT.a11yForm)} onSubmit={onSubmit} noValidate>
      {errorKey ? (
        <p className="pub-contact-error" role="alert" id="contact-form-error">
          <strong>{t(CONTACT.formErrorTitle)}:</strong> {t(errorKey)}
        </p>
      ) : null}

      <p className="pub-field">
        <label htmlFor="contact-name">
          {t(CONTACT.fieldName)} <span aria-hidden="true">*</span>
          <span className="pub-sr-only"> ({t(CONTACT.fieldRequired)})</span>
        </label>
        <input
          id="contact-name"
          name="full_name"
          type="text"
          required
          autoComplete="name"
          maxLength={150}
          placeholder={t(CONTACT.fieldNamePlaceholder)}
          value={form.fullName}
          onChange={(event) => update("fullName", event.target.value)}
        />
      </p>

      <p className="pub-field">
        <label htmlFor="contact-phone">
          {t(CONTACT.fieldPhone)} <span aria-hidden="true">*</span>
          <span className="pub-sr-only"> ({t(CONTACT.fieldRequired)})</span>
        </label>
        <input
          id="contact-phone"
          name="phone"
          type="tel"
          required
          autoComplete="tel"
          maxLength={64}
          placeholder={t(CONTACT.fieldPhonePlaceholder)}
          value={form.phone}
          onChange={(event) => update("phone", event.target.value)}
        />
      </p>

      <p className="pub-field">
        <label htmlFor="contact-email">
          {t(CONTACT.fieldEmail)} <span className="pub-hint">({t(CONTACT.fieldOptional)})</span>
        </label>
        <input
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          placeholder={t(CONTACT.fieldEmailPlaceholder)}
          aria-describedby="contact-email-hint"
          value={form.email}
          onChange={(event) => update("email", event.target.value)}
        />
        <span className="pub-hint" id="contact-email-hint">
          {t(CONTACT.fieldEmailHint)}
        </span>
      </p>

      <p className="pub-field">
        <label htmlFor="contact-topic">{t(CONTACT.fieldTopic)}</label>
        <select
          id="contact-topic"
          name="topic"
          value={form.topic}
          onChange={(event) => update("topic", event.target.value as InquiryTopic)}
        >
          {INQUIRY_TOPICS.map((topic) => (
            <option key={topic} value={topic}>
              {t(topicKey(topic))}
            </option>
          ))}
        </select>
      </p>

      <p className="pub-field">
        <label htmlFor="contact-message">{t(CONTACT.fieldMessage)}</label>
        <textarea
          id="contact-message"
          name="message"
          rows={5}
          maxLength={2000}
          placeholder={t(CONTACT.fieldMessagePlaceholder)}
          value={form.message}
          onChange={(event) => update("message", event.target.value)}
        />
      </p>

      {/* Дом: барои чашм пинҳон, барои бот дида мешавад. `aria-hidden` +
          `tabIndex={-1}` кафолат медиҳанд, ки корбари клавиатура ва хонандаи
          экран ба он НАРАСАНД — вагарна дом ба доми худи мо табдил меёфт. */}
      <div className="pub-honeypot" aria-hidden="true">
        <label htmlFor="contact-company-website">{t(CONTACT.honeypotLabel)}</label>
        <input
          id="contact-company-website"
          name="company_website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
        />
      </div>

      <p className="pub-field pub-field-check">
        <label htmlFor="contact-consent">
          <input
            id="contact-consent"
            name="consent"
            type="checkbox"
            required
            checked={form.consent}
            onChange={(event) => update("consent", event.target.checked)}
          />{" "}
          {t(CONTACT.consentLabel)} <span aria-hidden="true">*</span>
        </label>
      </p>

      <p className="pub-field pub-field-check">
        <label htmlFor="contact-marketing">
          <input
            id="contact-marketing"
            name="marketing_consent"
            type="checkbox"
            checked={form.marketing}
            onChange={(event) => update("marketing", event.target.checked)}
          />{" "}
          {t(CONTACT.consentMarketing)}
        </label>
      </p>

      <p className="pub-contact-submit">
        <button type="submit" className="pub-cta" disabled={!canSubmit}>
          {pending ? t(CONTACT.submitting) : t(CONTACT.submit)}
        </button>
        {!form.consent ? <span className="pub-hint">{t(CONTACT.consentRequired)}</span> : null}
      </p>
    </form>
  );
}

export default ContactForm;
