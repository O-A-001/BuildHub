"use client";

// Саҳифаи ТАНЗИМОТи огоҳинома — `/settings/notifications`.
//
// *** ҲАСТАИ ИН МАВҶ: ЧЕКБОКСИ ВАЪДАДИҲАНДА МАНЪ АСТ ***
//
// Канал се сабаби ТАМОМАН гуногун дорад, ки ӯро ғайрифаъол мекунанд, ва ҳар се
// матни ХУДРО мегиранд:
//
//   * `demo`        — `EMAIL_BACKEND` консол аст ё `SMS_ADAPTER`
//                     `ConsoleSmsAdapter`. Паём ба журнал меравад ва ба гиранда
//                     ҲЕҶ ГОҲ намерасад. Маҳз ҳамин ҳолат дар портал ҳамчун
//                     чекбокси фаъол нишон дода мешуд — харидор фикр мекард, ки
//                     SMS мегирад;
//   * `unavailable` — сервер ошкоро гуфт: дар ин муҳит кор намекунад;
//   * `unknown`     — сарҳади `GET /notifications/channels/` ҲАНӮЗ ВУҶУД
//                     НАДОРАД (реестри Python ҳаст, роҳ не), бинобар ин мизоҷ
//                     ҳолати воқеиро НАМЕДОНАД. Ин ҷо гумони хушбинона маҳз он
//                     ваъдаи дурӯғ мебуд, ки мо мебандем — аз ин рӯ канал
//                     ғайрифаъол мемонад ва сабаб ошкоро навишта мешавад.
//
// *** ЧАРО СОАТҲОИ ХОМӮШӢ ДАР САТРИ `*` НИГОҲ ДОШТА МЕШАВАНД ***
// `NotificationPreference` калиди ягонаи `(user, company, event_type)` дорад,
// вале «шаб ба ман паём нафирист» хосияти КОРБАР аст, на хосияти навъи рӯйдод.
// `services_gate` маҳз сатри `event_type="*"`-ро мехонад ва мо ҳамон
// қарордодро такрор мекунем — вагарна корбар тирезаро мегузошт ва дарвоза онро
// ҳеҷ гоҳ намедид.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { notificationChannelHint, notificationChannelName } from "@buildhub/i18n";
import type { NotificationChannel, NotificationChannelRegistry } from "@buildhub/types";
import { NOTIFICATION_QUIET_HOURS_EVENT_TYPE } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CHANNEL_STATE_TONES,
  NOTIFICATION_PERMISSIONS,
  NotificationBadge,
  NotificationBanner,
  NotificationErrorState,
  NotificationField,
  NotificationLoadingState,
  NotificationPageHeader,
  NotificationSection,
  checkboxStyle,
  monoStyle,
  notificationColors,
  notificationControlStyle,
  notificationRoutes,
  quietWindowState,
  quietWindowText,
  timeInputValue,
  isQuietWindowSavable,
  useNotificationError,
  useNotificationMutation,
  useNotificationQuery,
  type QuietWindowState,
} from "../shared";

// =============================================================================
// Мантиқи СОФ (тестҳо онро мустақим даъват мекунанд)
// =============================================================================

/** Ҳолати як канал дар ин насб. */
export type ChannelState = "available" | "demo" | "unavailable" | "unknown";

/**
 * Ҳолати канал аз реестр — ФУНКСИЯИ СОФ.
 *
 * *** ЧАРО `resolved` АРГУМЕНТИ ҶУДОСТ ***
 * Реестри fallback ҳамон сохторро дорад, вале маънои он ДИГАР аст: он ҳолати
 * ВОҚЕИИ серверро НАМЕГӮЯД, балки эҳтиёти мизоҷ аст. Бе ин аргумент `email`-и
 * fallback ҳамчун «намоишӣ» хонда мешуд — яъне мо ба корбар чизе мегуфтем, ки
 * намедонем. `unknown` ягона ҷумлаи ростқавлона аст.
 *
 * `in_app` истисно аст ва ин тахмин НЕСТ: он ба ҳеҷ provider-и берунӣ вобаста
 * нест (база + WebSocket), ва худи ҳамин саҳифа далели кор кардани он мебошад —
 * корбар онро дар зангӯла ва дар рӯйхат мебинад.
 */
export function channelState(channel: NotificationChannel, resolved: boolean): ChannelState {
  if (!resolved) return channel.code === "in_app" ? "available" : "unknown";
  if (channel.is_demo) return "demo";
  if (!channel.is_available) return "unavailable";
  return "available";
}

/** Оё чекбокси ин канал КУШОДА мешавад? Танҳо ҳолати тасдиқшуда мегузарад. */
export function isChannelSelectable(state: ChannelState): boolean {
  return state === "available";
}

/** Калиди матни сабаб барои ҳолати ғайрифаъол; сатри холӣ барои `available`. */
export function channelStateHintKey(state: ChannelState): string {
  if (state === "demo") return "notifications.channels.demoHint";
  if (state === "unavailable") return "notifications.channels.unavailableHint";
  if (state === "unknown") return "notifications.channels.unknownHint";
  return "";
}

/** Калиди нишонаи ҳолат. */
export function channelStateLabelKey(state: ChannelState): string {
  if (state === "demo") return "notifications.channels.demo";
  if (state === "unavailable") return "notifications.channels.unavailable";
  if (state === "unknown") return "notifications.channels.unknown";
  return "notifications.channels.available";
}

/** Калиди хатои тиреза; сатри холӣ агар тиреза дуруст бошад. */
export function quietWindowErrorKey(state: QuietWindowState): string {
  if (state === "incomplete") return "notifications.quietHours.incomplete";
  if (state === "equal") return "notifications.quietHours.equal";
  if (state === "invalid") return "notifications.quietHours.incomplete";
  return "";
}

interface FormState {
  in_app_enabled: boolean;
  email_enabled: boolean;
  sms_enabled: boolean;
  quietEnabled: boolean;
  quietStart: string;
  quietEnd: string;
}

// =============================================================================
// Компонент
// =============================================================================

export function NotificationSettingsView() {
  const { client, hasPermission } = useAuth();
  const { locale, t } = useLocale();
  const errors = useNotificationError();

  const canManage = hasPermission(NOTIFICATION_PERMISSIONS.managePreferences);

  const [form, setForm] = useState<FormState | null>(null);
  const [saved, setSaved] = useState(false);

  // Реестри канал ва танзимот ДУ дархости мустақиланд: реестр ҳатто ҳангоми
  // нокомии танзимот лозим аст (маҳз он мегӯяд, кадом канал кор мекунад).
  const registry = useNotificationQuery<NotificationChannelRegistry>(
    () => client.notifications.channels(),
    { keepPreviousData: true }
  );

  const preferences = useNotificationQuery(() => client.notifications.preferences.list(), {
    keepPreviousData: true,
  });

  // Форма аз ҷавоби сервер пур мешавад — ва пас аз ҳар нигоҳдорӣ аз нав
  // ҳамоҳанг мегардад, то ҳолати маҳаллӣ ҳеҷ гоҳ «кӯҳна» намонад.
  useEffect(() => {
    const rows = preferences.data;
    if (rows === null) return;
    const wildcard =
      rows.find((row) => row.event_type === NOTIFICATION_QUIET_HOURS_EVENT_TYPE) ?? null;
    const start = timeInputValue(wildcard?.quiet_hours_start ?? null);
    const end = timeInputValue(wildcard?.quiet_hours_end ?? null);
    setForm({
      in_app_enabled: wildcard?.in_app_enabled ?? true,
      email_enabled: wildcard?.email_enabled ?? true,
      sms_enabled: wildcard?.sms_enabled ?? false,
      quietEnabled: start !== "" && end !== "",
      quietStart: start,
      quietEnd: end,
    });
  }, [preferences.data]);

  const save = useNotificationMutation(
    async (body: Parameters<typeof client.notifications.preferences.upsert>[0]) =>
      client.notifications.preferences.upsert(body),
    {
      onSuccess: () => {
        setSaved(true);
        preferences.reload();
      },
    }
  );

  const update = useCallback((patch: Partial<FormState>): void => {
    setSaved(false);
    setForm((previous) => (previous === null ? previous : { ...previous, ...patch }));
  }, []);

  if (registry.loading && registry.data === null) {
    return <NotificationLoadingState rows={4} />;
  }

  const channels = registry.data?.channels ?? [];
  const resolved = registry.data?.resolved ?? false;

  if (preferences.error !== null && preferences.error !== undefined) {
    return (
      <NotificationErrorState
        variant={errors.isForbidden(preferences.error) ? "forbidden" : "error"}
        message={errors.message(preferences.error)}
        requestId={errors.requestId(preferences.error) || null}
        onRetry={() => preferences.reload()}
      />
    );
  }

  if (form === null) return <NotificationLoadingState rows={4} />;

  const windowState = quietWindowState(
    form.quietEnabled ? form.quietStart : null,
    form.quietEnabled ? form.quietEnd : null
  );
  const windowErrorKey = quietWindowErrorKey(windowState);
  const savable = canManage && isQuietWindowSavable(windowState) && !save.loading;

  const channelEnabled: Record<string, boolean> = {
    in_app: form.in_app_enabled,
    email: form.email_enabled,
    sms: form.sms_enabled,
  };
  const channelField: Record<string, keyof FormState> = {
    in_app: "in_app_enabled",
    email: "email_enabled",
    sms: "sms_enabled",
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!savable) return;
    void save.mutate({
      event_type: NOTIFICATION_QUIET_HOURS_EVENT_TYPE,
      in_app_enabled: form.in_app_enabled,
      email_enabled: form.email_enabled,
      sms_enabled: form.sms_enabled,
      // `null` маънои ОШКОРИ «тирезаро бекор кун»-ро дорад; бе он корбар
      // тирезаро гузошта, дигар ҳеҷ гоҳ бекор карда наметавонист.
      quiet_hours_start: form.quietEnabled ? form.quietStart : null,
      quiet_hours_end: form.quietEnabled ? form.quietEnd : null,
    });
  };

  const fieldErrors = errors.fieldErrors(save.error);

  return (
    <form className="stack" style={{ gap: 16 }} onSubmit={onSubmit}>
      <NotificationPageHeader
        title={t("notifications.settings.title")}
        subtitle={t("notifications.settings.subtitle")}
        actions={
          <Link href={notificationRoutes.list} className="bhm-focusable">
            {t("notifications.nav.list")}
          </Link>
        }
        meta={<span>{t("notifications.settings.eventTypeHint")}</span>}
      />

      {/*
        Баннери ҲАҚИҚАТ: реестри канал аз сервер наомад. Бе он саҳифа
        «email хомӯш аст» менамуд, ҳол он ки маънои воқеӣ «мо намедонем» аст.
      */}
      {resolved ? null : (
        <NotificationBanner
          tone="warning"
          role="status"
          testId="notifications-channel-registry-unknown"
          title={t("notifications.channels.unknown")}
          message={t("notifications.channels.unknownHint")}
        />
      )}

      {canManage ? null : (
        <NotificationBanner
          tone="neutral"
          role="status"
          testId="notifications-settings-readonly"
          title={t("notifications.common.forbidden")}
          message={t("notifications.common.forbiddenHint")}
          hint={`${t("notifications.common.requiredPermission")}: ${NOTIFICATION_PERMISSIONS.managePreferences}`}
        />
      )}

      <NotificationSection
        title={t("notifications.channels.title")}
        description={t("notifications.channels.description")}
      >
        <div className="bhm-channels">
          {channels.map((channel) => {
            const state = channelState(channel, resolved);
            const selectable = isChannelSelectable(state);
            const hintKey = channelStateHintKey(state);
            const inputId = `notifications-channel-${channel.code}`;
            const field = channelField[channel.code];

            return (
              <div
                key={channel.code}
                data-channel={channel.code}
                data-state={state}
                className="stack"
                style={{
                  gap: 6,
                  padding: 12,
                  borderRadius: 10,
                  border: `1px solid ${notificationColors.border}`,
                  background: selectable
                    ? notificationColors.surface
                    : notificationColors.surfaceMuted,
                }}
              >
                <div className="row" style={{ gap: 8, justifyContent: "space-between" }}>
                  <label
                    htmlFor={inputId}
                    className="row"
                    style={{ gap: 8, fontWeight: 600, fontSize: 14 }}
                  >
                    <input
                      id={inputId}
                      type="checkbox"
                      style={checkboxStyle}
                      // ЧЕКБОКСИ ВАЪДАДИҲАНДА МАНЪ: канали тасдиқнашуда ҳам
                      // ғайрифаъол аст, ҳам хомӯш нишон дода мешавад.
                      disabled={!selectable || !canManage}
                      checked={selectable && field !== undefined ? channelEnabled[channel.code] : false}
                      onChange={(event) => {
                        if (field === undefined) return;
                        update({ [field]: event.target.checked } as Partial<FormState>);
                      }}
                    />
                    {notificationChannelName(locale, channel.code)}
                  </label>
                  <NotificationBadge
                    label={t(channelStateLabelKey(state))}
                    code={state}
                    toneMap={CHANNEL_STATE_TONES}
                  />
                </div>

                <span className="muted" style={{ fontSize: 12 }}>
                  {notificationChannelHint(locale, channel.code)}
                </span>

                {/*
                  САБАБ ҲАМЕША МАТН АСТ (§28): ранги хокистарии чекбокси
                  ғайрифаъол ба корбар ҳеҷ чиз намегӯяд ва маҳз ҳамин ҷо ӯ
                  мефаҳмад, ки чаро канал кор намекунад ва кӣ бояд онро ислоҳ
                  кунад.
                */}
                {hintKey === "" ? null : (
                  <p
                    data-testid={`notifications-channel-reason-${channel.code}`}
                    style={{ margin: 0, fontSize: 12, color: notificationColors.textMuted }}
                  >
                    {t(hintKey)}
                  </p>
                )}

                {channel.provider_hint === "" ? null : (
                  <span style={{ ...monoStyle, color: notificationColors.textMuted }}>
                    {`${t("notifications.channels.providerHint")}: ${channel.provider_hint}`}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </NotificationSection>

      <NotificationSection
        title={t("notifications.quietHours.title")}
        description={t("notifications.quietHours.hint")}
      >
        <label className="row" style={{ gap: 8, fontSize: 14, fontWeight: 600 }}>
          <input
            type="checkbox"
            style={checkboxStyle}
            disabled={!canManage}
            checked={form.quietEnabled}
            onChange={(event) => update({ quietEnabled: event.target.checked })}
          />
          {t("notifications.quietHours.enable")}
        </label>

        {form.quietEnabled ? (
          <>
            <div className="row" style={{ gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
              <NotificationField
                label={t("notifications.quietHours.start")}
                htmlFor="notifications-quiet-start"
                error={fieldErrors.quiet_hours_start}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id="notifications-quiet-start"
                    type="time"
                    aria-describedby={describedBy}
                    disabled={!canManage}
                    style={notificationControlStyle(invalid)}
                    value={form.quietStart}
                    onChange={(event) => update({ quietStart: event.target.value })}
                  />
                )}
              </NotificationField>

              <NotificationField
                label={t("notifications.quietHours.end")}
                htmlFor="notifications-quiet-end"
                error={fieldErrors.quiet_hours_end ?? (windowErrorKey === "" ? undefined : t(windowErrorKey))}
              >
                {({ describedBy, invalid }) => (
                  <input
                    id="notifications-quiet-end"
                    type="time"
                    aria-describedby={describedBy}
                    disabled={!canManage}
                    style={notificationControlStyle(invalid)}
                    value={form.quietEnd}
                    onChange={(event) => update({ quietEnd: event.target.value })}
                  />
                )}
              </NotificationField>
            </div>

            {/*
              Пешнамоиши тиреза. Маҳз ин ҷумла камбудии классикиро мебандад:
              «22:00–07:00» шабро мепӯшонад, на аз соати 22 то 7-и ҲАМОН рӯз
              (яъне ҳеҷ вақт). Бе он корбар тирезаро мегузошт, паём шабона
              мегирифт ва фикр мекард, ки танзимот кор намекунад.
            */}
            <p
              data-testid="notifications-quiet-window"
              data-window={windowState}
              style={{ margin: 0, fontSize: 13 }}
            >
              {`${t("notifications.quietHours.window")}: ${quietWindowText(form.quietStart, form.quietEnd) || "—"}`}
            </p>
            {windowState === "overnight" ? (
              <p className="muted" style={{ margin: 0, fontSize: 12 }} role="status">
                {`${t("notifications.quietHours.overnight")} — ${t("notifications.quietHours.overnightHint")}`}
              </p>
            ) : null}
          </>
        ) : (
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {t("notifications.quietHours.disabled")}
          </p>
        )}
      </NotificationSection>

      {save.error !== null && save.error !== undefined ? (
        <NotificationErrorState
          compact
          variant={errors.isForbidden(save.error) ? "forbidden" : "error"}
          message={errors.message(save.error)}
          requestId={errors.requestId(save.error) || null}
        />
      ) : null}

      {saved ? (
        <p role="status" className="muted" style={{ margin: 0 }}>
          {t("notifications.settings.saved")}
        </p>
      ) : null}

      <div className="row" style={{ gap: 8 }}>
        <button type="submit" className="primary bhm-focusable" disabled={!savable}>
          {save.loading ? t("notifications.settings.saving") : t("notifications.settings.save")}
        </button>
      </div>
    </form>
  );
}
