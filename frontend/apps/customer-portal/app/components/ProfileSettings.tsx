"use client";

// Профил ва танзимот — ЯК форма, ду роҳ (`/profile` ва `/settings`).
//
// *** ЧАРО КОМПОНЕНТИ МУШТАРАК ***
// Ҳарду саҳифа ҳамон як дархостро мефиристанд (`PATCH /portal/me/`) ва ҳамон
// як маҳдудияти backend-ро доранд: ТАНҲО забон ва каналҳои огоҳинома. Ду
// нусхаи форма маънои ду ҷои фаромӯшкунӣ мебуд — масалан як тараф
// `refreshMe()`-ро даъват мекард ва дигаре не, ва профили дар экран нишондода
// аз воқеият ҷудо мешуд.
//
// *** БАДАНИ ХОЛӢ 400 МЕГИРАД ***
// `PortalMeUpdateSerializer.validate` дархости бе ягон майдонро рад мекунад.
// Аз ин рӯ танҳо майдонҳои ТАҒЙИРЁФТА фиристода мешаванд ва тугма то аввалин
// тағйир хомӯш аст — ҳеҷ 400-и «сунъӣ» ба харидор намерасад.

import React, { useEffect, useState } from "react";
import { LOCALES, type Locale } from "@buildhub/i18n";
import type { CustomerPortalMeUpdateBody, PortalLanguage } from "@buildhub/types";
import { useCustomerAuth } from "../auth";
import { portalErrorKey } from "../errors";
import { useLocale } from "../locale";
import { numberOrNone, textOrNone } from "./portalValue";

interface FormState {
  language: PortalLanguage;
  channelInApp: boolean;
  channelEmail: boolean;
  channelSms: boolean;
}

export function ProfileSettings({
  titleKey,
  subtitleKey,
}: {
  titleKey: string;
  subtitleKey: string;
}): React.ReactElement {
  const { locale, setLocale, t } = useLocale();
  const { me, client, refreshMe } = useCustomerAuth();

  const [form, setForm] = useState<FormState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  // Форма аз профили сервер пур мешавад — ва баъди ҳар навсозӣ аз нав
  // ҳамоҳанг мегардад, то ҳолати маҳаллӣ ҳеҷ гоҳ «кӯҳна» намонад.
  useEffect(() => {
    if (me === null) return;
    setForm({
      language: me.preferred_language,
      channelInApp: me.notifications.channel_in_app,
      channelEmail: me.notifications.channel_email,
      channelSms: me.notifications.channel_sms,
    });
  }, [me]);

  if (me === null || form === null) {
    return (
      <p className="muted" role="status">
        {t("customerPortal.common.state.loading")}
      </p>
    );
  }

  const changes: CustomerPortalMeUpdateBody = {};
  if (form.language !== me.preferred_language) changes.preferred_language = form.language;
  if (form.channelInApp !== me.notifications.channel_in_app) {
    changes.channel_in_app = form.channelInApp;
  }
  if (form.channelEmail !== me.notifications.channel_email) {
    changes.channel_email = form.channelEmail;
  }
  if (form.channelSms !== me.notifications.channel_sms) changes.channel_sms = form.channelSms;
  const dirty = Object.keys(changes).length > 0;

  const update = (patch: Partial<FormState>): void => {
    setSaved(false);
    setErrorKey(null);
    setForm({ ...form, ...patch });
  };

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!dirty) return;
    setErrorKey(null);
    setSaved(false);
    setSubmitting(true);
    try {
      await client.customerPortal.me.patch(changes);
      // Забони ИНТЕРФЕЙС танҳо баъди тасдиқи сервер иваз мешавад — вагарна
      // экран бо забони нав, вале профил бо забони кӯҳна мемонд.
      if (changes.preferred_language !== undefined) {
        setLocale(changes.preferred_language as Locale);
      }
      await refreshMe();
      setSaved(true);
    } catch (error) {
      setErrorKey(portalErrorKey(locale, error, "customerPortal.profile.error"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <section>
        <h1>{t(titleKey)}</h1>
        <p className="muted">{t(subtitleKey)}</p>
      </section>

      <section className="card">
        <h2>{t("customerPortal.profile.title")}</h2>
        <dl className="pairs">
          <dt>{t("customerPortal.profile.customerNumber")}</dt>
          <dd>{textOrNone(t, me.customer_number)}</dd>

          <dt>{t("customerPortal.profile.name")}</dt>
          <dd>{textOrNone(t, me.display_name)}</dd>

          <dt>{t("customerPortal.profile.properties")}</dt>
          <dd>{numberOrNone(t, me.properties_count)}</dd>
        </dl>
      </section>

      <form
        className="card form-block"
        onSubmit={(event) => {
          void onSubmit(event);
        }}
      >
        <div className="field">
          <label htmlFor="profile-language">{t("customerPortal.profile.language")}</label>
          <select
            id="profile-language"
            value={form.language}
            onChange={(event) => update({ language: event.target.value as PortalLanguage })}
          >
            {LOCALES.map((code) => (
              <option key={code} value={code}>
                {t(`customerPortal.common.language.${code}`)}
              </option>
            ))}
          </select>
          <span className="muted">{t("customerPortal.profile.languageHint")}</span>
        </div>

        <fieldset className="field">
          <legend>{t("customerPortal.profile.notifications.title")}</legend>
          <span className="muted">{t("customerPortal.profile.notifications.hint")}</span>

          <label className="check" htmlFor="profile-channel-in-app">
            <input
              id="profile-channel-in-app"
              type="checkbox"
              checked={form.channelInApp}
              onChange={(event) => update({ channelInApp: event.target.checked })}
            />
            {t("customerPortal.profile.notifications.inApp")}
          </label>

          <label className="check" htmlFor="profile-channel-email">
            <input
              id="profile-channel-email"
              type="checkbox"
              checked={form.channelEmail}
              onChange={(event) => update({ channelEmail: event.target.checked })}
            />
            {t("customerPortal.profile.notifications.email")}
          </label>

          <label className="check" htmlFor="profile-channel-sms">
            <input
              id="profile-channel-sms"
              type="checkbox"
              checked={form.channelSms}
              onChange={(event) => update({ channelSms: event.target.checked })}
            />
            {t("customerPortal.profile.notifications.sms")}
          </label>
        </fieldset>

        {errorKey !== null ? (
          <p className="error" role="alert">
            {t(errorKey)}
          </p>
        ) : null}
        {saved ? (
          <p className="muted" role="status">
            {t("customerPortal.profile.saved")}
          </p>
        ) : null}

        <button type="submit" className="primary" disabled={submitting || !dirty}>
          {submitting ? t("customerPortal.profile.saving") : t("customerPortal.profile.save")}
        </button>
      </form>

      <section className="card">
        <h2>{t("customerPortal.common.help.title")}</h2>
        <p className="k">{t("customerPortal.common.help.text")}</p>
      </section>
    </>
  );
}
