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
//
// =============================================================================
// *** PHASE 14: ЧЕКБОКСИ ВАЪДАДИҲАНДАИ EMAIL/SMS БАРДОШТА ШУД ***
// =============================================================================
//
// То ин мавҷ ин форма се чекбокси ФАЪОЛ дошт — «Дар барнома», «Почта» ва
// «SMS». Backend ҳар серо содиқона нигоҳ медошт
// (`CustomerPreference.channel_email`/`channel_sms`), вале канали ВОҚЕИИ
// таҳвил вуҷуд надошт: `apps/portal/notifications.py` танҳо огоҳиномаи in-app
// месозад ва ҳеҷ ҷои код мактуб ё SMS-и муштариро намефиристад. Харидор
// қуттиро мезад, тугмаи «Нигоҳ доштан»-ро пахш мекард, «Танзимот нигоҳ дошта
// шуд»-ро мегирифт — ва ҳеҷ гоҳ ҳеҷ паём намегирифт. Ин на камбудии UX, балки
// ваъдаи дурӯғ буд.
//
// Ҳоло ҳарду қуттӣ ҒАЙРИФАЪОЛанд ва зери ҳар яке САБАБИ матнӣ меистад. Онҳо
// ҳамчунин ХОМӮШ нишон дода мешаванд, гарчанде дар база метавонанд `true`
// бошанд: қуттӣ ба саволи «оё ман паём мегирам?» ҷавоб медиҳад, на ба саволи
// «дар ҷадвал чӣ навишта шудааст». Ҷавоби рост «не» аст.
//
// *** ҚАРЗИ ОШКОР ***
// Портал сарҳади реестри канал НАДОРАД. `apps/notifications/channels.py`
// реестри пурраро дорад (`is_available`/`is_demo`), вале он на дар
// `apps/portal/urls.py` ва на дар `apps/notifications/urls.py` ба ягон роҳ
// васл нашудааст. Дар кабинети КОРМАНД ҳамон ҳолат бо ҳамон қоида пӯшонида
// мешавад (`features/notifications/views/settings-view.tsx`), вале он ҷо мизоҷ
// ҳадди аққал даъват карда метавонад ва 404-ро ҳамчун «номаълум» мехонад. Ин
// ҷо ҳатто даъвати чунин ҳам нест — бинобар ин ҳолат СОБИТ аст.
//
// Рӯзи васл шудани сарҳад ин ҷо як `useEffect` бо `channels()` илова мешавад ва
// `CHANNEL_STATE`-и поён аз ҷавоби сервер сохта мешавад; матнҳо аллакай тайёранд.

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
}

/**
 * Каналҳое, ки портал НИШОН медиҳад, вале ТАҒЙИР дода наметавонад.
 *
 * Рӯйхат ошкор аст, на ҳисобшуда: то он даме, ки сарҳади реестри канал вуҷуд
 * надорад, ҳар «ҳисоб» дар мизоҷ тахмин мебуд. Ҳар банд калиди тарҷумаи
 * НОМ-и худро аз ҳамон луғате мегирад, ки кабинети корманд истифода мебарад
 * (`notifications.channel.*`) — як ном барои як канал дар тамоми маҳсул.
 */
const LOCKED_CHANNELS = [
  { code: "email", inputId: "profile-channel-email" },
  { code: "sms", inputId: "profile-channel-sms" },
] as const;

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
  // `channel_email` ва `channel_sms` ФИРИСТОДА НАМЕШАВАНД: форма онҳоро тағйир
  // дода наметавонад ва фиристодани қимати бетағйир танҳо як навишти бемаънӣ
  // дар журнали аудит мегузошт.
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

          {/*
            Каналҳои ҲАНӮЗ ВАСЛНАШУДА. Қуттӣ ғайрифаъол ва ХОМӮШ аст, ва зери
            он сабаби матнӣ меистад (§28: ранги хокистарӣ ба корбар ҳеҷ чиз
            намегӯяд). Матн аз ҳамон луғате меояд, ки кабинети корманд
            истифода мебарад — як ҳақиқат барои ҳарду тараф.
          */}
          {LOCKED_CHANNELS.map((channel) => (
            <div key={channel.code} className="stack" data-channel={channel.code}>
              <label className="check" htmlFor={channel.inputId}>
                <input
                  id={channel.inputId}
                  type="checkbox"
                  disabled
                  checked={false}
                  readOnly
                  aria-describedby={`${channel.inputId}-reason`}
                />
                {t(`notifications.channel.${channel.code}.name`)}
              </label>
              <p
                id={`${channel.inputId}-reason`}
                className="muted"
                data-testid={`portal-channel-reason-${channel.code}`}
              >
                {`${t("notifications.channels.demo")} — ${t("notifications.channels.unknownHint")}`}
              </p>
            </div>
          ))}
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
