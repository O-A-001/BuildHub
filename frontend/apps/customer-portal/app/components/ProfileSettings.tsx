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
// *** PHASE 16: РӮЙХАТИ СОБИТ БО РЕЕСТРИ ЗИНДА ИВАЗ ШУД ***
// =============================================================================
//
// Таърихи ин ҷой се қадам дорад ва фаҳмидани он муҳим аст:
//
// 1. **То Phase 14** форма СЕ чекбокси ФАЪОЛ дошт. Backend ҳар серо содиқона
//    нигоҳ медошт (`CustomerPreference.channel_email`/`channel_sms`), вале
//    канали ВОҚЕИИ таҳвил вуҷуд надошт. Харидор қуттиро мезад, «Танзимот
//    нигоҳ дошта шуд»-ро мегирифт — ва ҳеҷ гоҳ ҳеҷ паём намегирифт.
//
// 2. **Phase 14** ҳарду қуттиро ғайрифаъол кард ва зери онҳо матни СОБИТи
//    «ҳолати канал маълум нест» гузошт. Он вақт ин рост буд: реестри
//    `apps/notifications/channels.py` вуҷуд дошт, вале ба портал васл набуд.
//    Вале матн СОБИТ буд — яъне рӯзи васл шудани канали воқеии почта ҳамон
//    ҷумла ба ДУРӮҒ табдил меёфт ва ҳеҷ тест инро намедид.
//
// 3. **Ҳоло** саҳифа ҳолатро аз `GET /portal/channels/` мехонад — ҳамон
//    реестре, ки худи таҳвил онро месанҷад. Ҳеҷ ҷумла дар ин файл дар бораи
//    кор кардан ё накардани канал сахт навишта нашудааст: ҳама аз
//    `channelState()` меояд.
//
// *** ЧАРО ҲОЛАТ ЧОРТОСТ, НА ДУТО ***
// `demo` («канал ҳаст, вале ба журнал менависад»), `unavailable` («сервер
// гуфт: дар ин муҳит кор намекунад»), `unknown` («ҷавоби сервер наомад») ва
// `available`. Матни умумии «дастнорас» ҳар серо мепӯшонд ва харидор
// намедонист, оё интизор шавад ё ба менеҷер занг занад.
//
// *** ЧАРО МАҲЗ СЕ КАНАЛ НИШОН ДОДА МЕШАВАД ***
// Реестр метавонад канали ЧОРУМ диҳад (Telegram, push), вале профили портал
// барои он сутуни `CustomerPreference` надорад — яъне интихоби корбарро
// нигоҳ дошта наметавонад. Чунин каналро нишон додан ҳамон ваъдаи дурӯғи
// боло мешуд, танҳо аз дари дигар; бинобар ин он хомӯшона гузаронида мешавад
// то рӯзи илова шудани сутун.
//
// *** ҶУФТИ «IN-APP НЕ, ПОЧТА ҲА» — АКНУН ВОҚЕАН КОР МЕКУНАД ***
//
// Қадами 3-и боло як оқибати ноаён дошт: бо SMTP-и воқеӣ `email` `available`
// мешавад, `in_app` бошад ҳамеша `available` аст — яъне харидор метавонад
// in-app-ро хомӯш ва почтаро фаъол гузорад. То Phase 16 backend дар чунин
// ҳолат ҲАМА ЧИЗРО мепартофт (на сатр, на мактуб), ва саҳифа ҳеҷ огоҳӣ
// намедод. Ҳамон ваъдаи иҷронашуда, танҳо аз дари дигар.
//
// Ислоҳ дар backend аст (`Notification.hidden_in_app`), на дар ин ҷо: UI
// ҷуфти дурустро БОЗ НАМЕДОРАД. Вазифаи саҳифа танҳо ростқавлона мондан аст —
// `shouldWarnInAppOff` мегӯяд, ки хабарҳо дар ин кабинет пайдо намешаванд.

import React, { useEffect, useState } from "react";
import { fallbackChannelRegistry } from "@buildhub/api-client";
import { LOCALES, type Locale } from "@buildhub/i18n";
import type {
  CustomerPortalMeUpdateBody,
  NotificationChannel,
  NotificationChannelRegistry,
  PortalLanguage,
} from "@buildhub/types";
import { isChannelOfferable } from "@buildhub/types";
import { useCustomerAuth } from "../auth";
import { portalErrorKey } from "../errors";
import { useLocale } from "../locale";
import { numberOrNone, textOrNone } from "./portalValue";

/** Ҳолати як канал дар ин насб — чор ҷавоби ҶУДО, на «кор мекунад/намекунад». */
export type PortalChannelState = "available" | "demo" | "unavailable" | "unknown";

/**
 * Оё огоҳии «дар кабинет чизе намебинед» нишон дода шавад — ФУНКСИЯИ СОФ.
 *
 * *** ЧАРО ИН ОГОҲӢ ЛОЗИМ АСТ, ГАРЧАНДЕ BACKEND ИСЛОҲ ШУД ***
 *
 * Backend акнун ин ҷуфтро воқеан иҷро мекунад (`Notification.hidden_in_app`):
 * сатр сохта мешавад, то мактуб лангар дошта бошад, вале аз рӯйхати кабинет
 * ва аз зангӯла берун мемонад. Яъне интихоб дигар ваъдаи дурӯғ НЕСТ.
 *
 * Вале натиҷаи он барои харидор ғайричашмдошт мемонад: ӯ «дар худи кабинет»-ро
 * хомӯш мекунад ва фардо ҳамин саҳифаро мекушояд, рӯйхати холиро мебинад ва
 * фикр мекунад, ки система шикастааст. Ин ҷумла маҳз ҳамон холигоҳро мепӯшонад
 * — вай ҲОЛАТи воқеиро мегӯяд, на ваъдаро.
 *
 * Он танҳо он вақт пайдо мешавад, ки ҳадди ақал як канали ДИГАР фаъол бошад:
 * «ҳама хомӯш» ҳолати тамоман дигар аст (ҳеҷ сатр умуман сохта намешавад) ва
 * ҳамон ҷумларо он ҷо гуфтан хонандаро гумроҳ мекард.
 */
export function shouldWarnInAppOff(
  channels: Record<string, boolean>,
  selectableFields: readonly string[]
): boolean {
  if (!selectableFields.includes("channel_in_app")) return false;
  if (channels.channel_in_app) return false;
  return selectableFields.some(
    (field) => field !== "channel_in_app" && channels[field] === true
  );
}

/**
 * Ҳолати канал аз реестр — ФУНКСИЯИ СОФ (тест онро бе DOM даъват мекунад).
 *
 * *** ЧАРО `resolved` АРГУМЕНТИ ҶУДОСТ ***
 * Реестри fallback ҳамон сохторро дорад, вале маънои он ДИГАР аст: он ҳолати
 * ВОҚЕИИ серверро НАМЕГӮЯД, балки эҳтиёти мизоҷ аст. Бе ин аргумент `email`-и
 * fallback ҳамчун «намоишӣ» хонда мешуд — яъне мо ба харидор чизе мегуфтем,
 * ки намедонем. `unknown` ягона ҷумлаи ростқавлона аст.
 *
 * `in_app` истисно аст ва ин тахмин НЕСТ: он ба ҳеҷ provider-и берунӣ вобаста
 * нест (база + WebSocket) ва худи ҳамин кабинет далели кор кардани он аст —
 * харидор огоҳиномаро дар зангӯла мебинад.
 *
 * Мантиқ АЙНАН ҳамони кабинети корманд аст. Он ҷо функсия дар
 * `apps/dashboard/…/settings-view.tsx` меистад ва портал онро ворид карда
 * НАМЕТАВОНАД (сарҳади ҷудоии Phase 9 — ниг. `__tests__/isolation.test.ts`),
 * бинобар ин қарори МУШТАРАК — `isChannelOfferable` — аз `@buildhub/types`
 * гирифта мешавад ва танҳо се сатри болои он такрор мешаванд.
 */
export function channelState(
  channel: NotificationChannel,
  resolved: boolean
): PortalChannelState {
  if (!resolved) return channel.code === "in_app" ? "available" : "unknown";
  if (channel.is_demo) return "demo";
  return isChannelOfferable(channel) ? "available" : "unavailable";
}

/** Калиди нишонаи ҳолат (`notifications.channels.*`). */
export function channelStateLabelKey(state: PortalChannelState): string {
  if (state === "demo") return "notifications.channels.demo";
  if (state === "unavailable") return "notifications.channels.unavailable";
  if (state === "unknown") return "notifications.channels.unknown";
  return "notifications.channels.available";
}

/** Калиди сабаби МАТНӢ; сатри холӣ барои канали кории тасдиқшуда. */
export function channelStateHintKey(state: PortalChannelState): string {
  if (state === "demo") return "notifications.channels.demoHint";
  if (state === "unavailable") return "notifications.channels.unavailableHint";
  if (state === "unknown") return "notifications.channels.unknownHint";
  return "";
}

/**
 * Канал -> майдони `PATCH /portal/me/`.
 *
 * Рӯйхат ошкор ва ПӮШИДА аст: ҳамин се майдон дар `PortalMeUpdateSerializer`
 * эълон шудаанд ва ҳамин се сутун дар `CustomerPreference` мавҷуданд. Канали
 * реестрии берун аз ин рӯйхат нишон дода НАМЕШАВАД (ниг. сарлавҳаи файл).
 */
const FIELD_BY_CODE = {
  in_app: "channel_in_app",
  email: "channel_email",
  sms: "channel_sms",
} as const;

type ChannelCode = keyof typeof FIELD_BY_CODE;
type ChannelField = (typeof FIELD_BY_CODE)[ChannelCode];

/**
 * Номи канал бо ЗАБОНИ ХАРИДОР.
 *
 * Сервер `name_key`-и КОРМАНДӢ мефиристад (`notifications.channel.<code>.name`
 * — «Дар барнома», «Почтаи электронӣ»). Он ном дуруст аст, вале хонандаи ин
 * саҳифа корманд нест: «Дар худи кабинет» ва «Ба почтаи электронӣ» ҳамон
 * мафҳумро бо забони рӯзмарра мегӯянд. Барои коди НОШИНОС ҳамон `name_key`-и
 * сервер мемонад — бе он канали нав бе ном мемонд.
 */
const PORTAL_LABEL_KEY: Record<string, string> = {
  in_app: "customerPortal.profile.notifications.inApp",
  email: "customerPortal.profile.notifications.email",
  sms: "customerPortal.profile.notifications.sms",
};

function isKnownChannel(code: string): code is ChannelCode {
  return Object.prototype.hasOwnProperty.call(FIELD_BY_CODE, code);
}

interface FormState {
  language: PortalLanguage;
  channels: Record<ChannelField, boolean>;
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
  // Ҳолати ОҒОЗ — реестри fallback-и БАСТА: то ҷавоби сервер ҳеҷ канал корӣ
  // ҳисоб намешавад ва саҳифа ҳеҷ ваъда намедиҳад (`resolved: false`).
  const [registry, setRegistry] = useState<NotificationChannelRegistry>(fallbackChannelRegistry);

  // Форма аз профили сервер пур мешавад — ва баъди ҳар навсозӣ аз нав
  // ҳамоҳанг мегардад, то ҳолати маҳаллӣ ҳеҷ гоҳ «кӯҳна» намонад.
  useEffect(() => {
    if (me === null) return;
    setForm({
      language: me.preferred_language,
      channels: {
        channel_in_app: me.notifications.channel_in_app,
        channel_email: me.notifications.channel_email,
        channel_sms: me.notifications.channel_sms,
      },
    });
  }, [me]);

  // Реестри канал — ЯК бор, бе polling. `list()` ҳеҷ гоҳ намепартояд: дар
  // нокомӣ реестри fallback меояд ва саҳифа «ҳолат маълум нест» менависад.
  useEffect(() => {
    if (me === null) return;
    let cancelled = false;
    void client.customerPortal.channels.list().then((value) => {
      if (!cancelled) setRegistry(value);
    });
    return () => {
      cancelled = true;
    };
  }, [client, me]);

  if (me === null || form === null) {
    return (
      <p className="muted loading" role="status">
        {t("customerPortal.common.state.loading")}
      </p>
    );
  }

  /** Каналҳое, ки ҳам дар реестранд ва ҳам майдони нигоҳдорӣ доранд. */
  const rows = registry.channels
    .filter((channel) => isKnownChannel(channel.code))
    .map((channel) => {
      const code = channel.code as ChannelCode;
      const state = channelState(channel, registry.resolved);
      return {
        code,
        field: FIELD_BY_CODE[code],
        state,
        selectable: state === "available",
        labelKey: PORTAL_LABEL_KEY[code] ?? channel.name_key,
        inputId: `profile-channel-${code.replace(/_/g, "-")}`,
      };
    });

  const warnInAppOff = shouldWarnInAppOff(
    form.channels,
    rows.filter((row) => row.selectable).map((row) => row.field)
  );

  const changes: CustomerPortalMeUpdateBody = {};
  if (form.language !== me.preferred_language) changes.preferred_language = form.language;
  for (const row of rows) {
    // Канали ғайрифаъол ҲЕҶ ГОҲ фиристода намешавад: форма онро тағйир дода
    // наметавонад ва фиристодани қимати бетағйир танҳо як навишти бемаънӣ дар
    // журнали аудит мегузошт ва ба сервер мегуфт, ки харидор чизе интихоб
    // кардааст.
    if (!row.selectable) continue;
    if (form.channels[row.field] !== me.notifications[row.field]) {
      changes[row.field] = form.channels[row.field];
    }
  }
  const dirty = Object.keys(changes).length > 0;

  const update = (patch: Partial<FormState>): void => {
    setSaved(false);
    setErrorKey(null);
    setForm({ ...form, ...patch });
  };

  const toggleChannel = (field: ChannelField, value: boolean): void => {
    update({ channels: { ...form.channels, [field]: value } });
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

          {rows.map((row) => (
            <div key={row.code} className="stack" data-channel={row.code}>
              <label className="check" htmlFor={row.inputId}>
                <input
                  id={row.inputId}
                  type="checkbox"
                  // Қуттӣ ба саволи «оё ман паём мегирам?» ҷавоб медиҳад, на ба
                  // саволи «дар ҷадвал чӣ навишта шудааст». Барои канали
                  // ғайрифаъол ҷавоби рост «не» аст — ҳатто агар дар база
                  // `true` бошад.
                  checked={row.selectable && form.channels[row.field]}
                  disabled={!row.selectable}
                  aria-describedby={row.selectable ? undefined : `${row.inputId}-reason`}
                  onChange={(event) => {
                    if (!row.selectable) return;
                    toggleChannel(row.field, event.target.checked);
                  }}
                />
                {t(row.labelKey)}
              </label>
              {/*
                §28: ранги хокистарӣ ба корбар ҳеҷ чиз намегӯяд. Зери ҳар
                қуттии басташуда САБАБИ он меистад ва сабаб аз ҲОЛАТИ ВОҚЕӢ
                меояд, на аз матни собит.
              */}
              {row.selectable ? null : (
                <p
                  id={`${row.inputId}-reason`}
                  className="muted"
                  data-testid={`portal-channel-reason-${row.code}`}
                >
                  {`${t(channelStateLabelKey(row.state))} — ${t(
                    channelStateHintKey(row.state)
                  )}`}
                </p>
              )}
            </div>
          ))}

          {warnInAppOff ? (
            <p className="muted" role="status" data-testid="portal-in-app-off-hint">
              {t("customerPortal.profile.notifications.inAppOffHint")}
            </p>
          ) : null}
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
