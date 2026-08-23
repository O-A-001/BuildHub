"use client";

// Огоҳиномаҳои in-app (Phase 9.7, §117).
//
// *** ЧАРО КОДИ РӮЙДОД ТАРҶУМА МЕШАВАД, НА `title`-и СЕРВЕР ***
// `Notification.title` дар backend матни СТАТИКИИ ЯК забон аст
// (`portal/notifications.py::EVENT_TITLES`). Барои харидори русзабон он
// тоҷикӣ мемонд. Аз ин рӯ экран аз рӯи КОДи `type` тарҷума мекунад ва танҳо
// агар код нашиносад, `title`-и серверро мегузорад — коди хом
// (`portal.request.replied`) ҳеҷ гоҳ ба экран намебарояд.
//
// *** `payload` ЧОП НАМЕШАВАД ***
// Он аз `scrub_notification_data` мегузарад, вале ҳамоно ID-ҳои дохилиро дар
// бар мегирад. Ба харидор ID чизе намегӯяд — тафсилот аз худи бахши
// муҳофизатшуда гирифта мешавад.
//
// *** ШУМОРАИ ХОНДАНАШУДА ***
// Пас аз «ҳамаро хондашуда кун» рақами нишони навигатсия ФАВРАН сифр
// мешавад (`setUnreadCount(0)`) — дархости иловагӣ намеравад, зеро сервер
// ҳамон лаҳза ҳамаро хондашуда кардааст.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import type { PortalNotification } from "@buildhub/types";
import { useCustomerAuth } from "../../auth";
import { dateTimeOrNone, notificationTitle } from "../../components/portalValue";
import { setUnreadCount } from "../../components/unreadNotifications";
import { portalErrorKey } from "../../errors";
import { useLocale } from "../../locale";

export default function NotificationsPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();

  const [items, setItems] = useState<PortalNotification[] | null>(null);
  const [unread, setUnread] = useState<number | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const loadList = useCallback(async (): Promise<void> => {
    setErrorKey(null);
    try {
      const page = await client.customerPortal.notifications.list();
      setItems(page.results);
    } catch (error) {
      setItems(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.notifications.error"));
    }
  }, [client, locale]);

  const load = useCallback(async (): Promise<void> => {
    await loadList();

    // Рақам аз СЕРВЕР меояд: рӯйхат саҳифабандӣ шудааст ва шумориши маҳаллӣ
    // танҳо саҳифаи аввалро медид (§42).
    try {
      const { count } = await client.customerPortal.notifications.unreadCount();
      setUnread(count);
      setUnreadCount(count);
    } catch {
      setUnread(null);
    }
  }, [client, loadList]);

  useEffect(() => {
    void load();
  }, [load]);

  const readAll = async (): Promise<void> => {
    setErrorKey(null);
    setDone(false);
    setBusy(true);
    try {
      await client.customerPortal.notifications.readAll();
      // Рақам БЕ дархости иловагӣ сифр мешавад: сервер ҳамон лаҳза ҳамаро
      // хондашуда кард ва пурсиши такрорӣ танҳо як рафту омади зиёдатӣ
      // мебуд. Рӯйхат бошад аз нав хонда мешавад — ҳолати ҳар сатр иваз шуд.
      setUnread(0);
      setUnreadCount(0);
      setDone(true);
      await loadList();
    } catch (error) {
      setErrorKey(portalErrorKey(locale, error, "customerPortal.notifications.readAllError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section>
        <h1>{t("customerPortal.notifications.title")}</h1>
        <p className="muted">{t("customerPortal.notifications.subtitle")}</p>
        {unread === null ? null : (
          <p className="k">{`${t("customerPortal.notifications.unread")}: ${unread}`}</p>
        )}
      </section>

      {errorKey !== null ? (
        <section className="card">
          <p className="error" role="alert">
            {t(errorKey)}
          </p>
          <button
            type="button"
            onClick={() => {
              void load();
            }}
          >
            {t("customerPortal.common.action.retry")}
          </button>
        </section>
      ) : items === null ? (
        <p className="muted loading" role="status">
          {t("customerPortal.common.state.loading")}
        </p>
      ) : items.length === 0 ? (
        <section className="card">
          <p className="k">{t("customerPortal.notifications.empty")}</p>
        </section>
      ) : (
        <>
          <section className="card">
            <button
              type="button"
              className="primary"
              disabled={busy || unread === 0}
              onClick={() => {
                void readAll();
              }}
            >
              {t("customerPortal.notifications.readAll")}
            </button>
            {done ? (
              <p className="k" role="status">
                {t("customerPortal.notifications.readAllDone")}
              </p>
            ) : null}
          </section>

          <ul className="card-list">
            {items.map((item) => (
              <li
                key={item.id}
                className={item.status === "unread" ? "card card--unread" : "card"}
              >
                <div className="card-head">
                  <h2>{notificationTitle(locale, t, item.type, item.title)}</h2>
                  {item.status === "unread" ? (
                    <span className="k">{t("customerPortal.notifications.unread")}</span>
                  ) : (
                    <span className="k">{t("customerPortal.notifications.markRead")}</span>
                  )}
                </div>
                <dl className="pairs">
                  <dt>{t("customerPortal.notifications.field.createdAt")}</dt>
                  <dd>{dateTimeOrNone(locale, t, item.created_at)}</dd>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
