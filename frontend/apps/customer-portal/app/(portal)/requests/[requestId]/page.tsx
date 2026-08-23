"use client";

// Мукотибаи як дархост (Phase 9.7).
//
// *** ХАТАРИ HTML ***
// `body` дар backend бо `services_request.plain_text` тоза мешавад, вале
// экран ба он такя НАМЕКУНАД: матн ҳамчун МАТНи React (`{message.body}`)
// render мешавад ва `dangerouslySetInnerHTML` дар портал умуман истифода
// намешавад. Ҳатто агар як сатри кӯҳна дар база тег дошта бошад, харидор ва
// корманд онро ҳамчун МАТН мебинанд, на ҳамчун разметка.
//
// *** ДУ ТАРАФ, БЕ НОМИ КОРМАНД ***
// Паём танҳо `author_kind` дорад. «Шумо»/«Ширкат»/«Система» — маҳз ҳамин се
// тараф. Номи корманди мушаххас PII аст ва сохтори дастаро ошкор мекунад.
//
// *** ЧАРО `read` ФАВРАН ПАС АЗ БОРКУНӢ ***
// Нишони «ҷавоби нахонда» дар рӯйхат аз `unread_for_customer` меояд ва
// сервер онро ТАНҲО дар ҳамин action сифр мекунад. Бе он харидор мукотибаро
// мехонд ва нишон то абад мемонд.
//
// *** ВЕРСИЯИ `cancel` — маҳдудияти ошкори қарордод ***
// `PortalRequestDetailSerializer` майдони `row_version`-ро НАМЕДИҲАД (он
// маълумоти дохилист), вале `PortalRequestCancelSerializer`
// `expected_version`-и ҲАТМӢ талаб мекунад. Аз ин рӯ ин ҷо як кӯшиши аввал бо
// версияи пешфарзи модел (`1`) меравад ва ҳангоми `stale_version` сервер
// худаш `details.current_version`-ро бармегардонад — БОР ДИГАР (ЯК бор)
// фиристода мешавад. Ҳалқа вуҷуд надорад: кӯшиши дуюм охирин аст.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ApiClientError } from "@buildhub/api-client";
import {
  CLOSED_REQUEST_STATUSES,
  type CustomerRequestDetail,
  type CustomerRequestMessage,
  type UUID,
} from "@buildhub/types";
import { IconBack } from "@buildhub/ui";
import { useCustomerAuth } from "../../../auth";
import { PortalBadge } from "../../../components/PortalBadge";
import {
  dateTimeOrNone,
  enumText,
  requestTone,
  textOrNone,
} from "../../../components/portalValue";
import { uploadPortalFile } from "../../../components/portalUpload";
import { portalErrorKey } from "../../../errors";
import { useLocale } from "../../../locale";

/** Версияи пешфарзи `VersionedModel` — нуқтаи оғози кӯшиши аввал. */
const FIRST_VERSION_GUESS = 1;

/** `details.current_version`-и ҷавоби `stale_version` ё `null`. */
function currentVersionFrom(error: unknown): number | null {
  if (!(error instanceof ApiClientError)) return null;
  const details = error.details;
  if (details === null || Array.isArray(details)) return null;
  const value = (details as Record<string, unknown>).current_version;
  return typeof value === "number" ? value : null;
}

export default function RequestDetailPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();
  const params = useParams();

  const raw = params.requestId;
  const requestId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");

  const [item, setItem] = useState<CustomerRequestDetail | null>(null);
  const [messages, setMessages] = useState<CustomerRequestMessage[]>([]);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [sendErrorKey, setSendErrorKey] = useState<string | null>(null);

  const [reason, setReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [cancelErrorKey, setCancelErrorKey] = useState<string | null>(null);

  const loadMessages = useCallback(async (): Promise<void> => {
    try {
      const page = await client.customerPortal.requests.messages(requestId);
      setMessages(page.results);
    } catch (error) {
      setMessages([]);
      setSendErrorKey(portalErrorKey(locale, error, "customerPortal.requests.messages.error"));
    }
  }, [client, locale, requestId]);

  const load = useCallback(async (): Promise<void> => {
    if (requestId === "") return;
    setErrorKey(null);
    try {
      setItem(await client.customerPortal.requests.get(requestId));
    } catch (error) {
      setItem(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.requests.detail.error"));
      return;
    }

    await loadMessages();

    // Нишони «нахонда»-ро сервер сифр мекунад — ниг. эзоҳи модул. Нокомии он
    // саҳифаро намекушад: харидор мукотибаро ҳамоно мебинад.
    try {
      setItem(await client.customerPortal.requests.read(requestId));
    } catch {
      /* нишон то дархости навбатӣ мемонад — хатои НОФАЪОЛ */
    }
  }, [client, loadMessages, locale, requestId]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setSendErrorKey(null);

    if (body.trim() === "") {
      setSendErrorKey("customerPortal.requests.messages.error.required");
      return;
    }

    setSending(true);
    try {
      const fileIds: UUID[] = [];
      if (file !== null) {
        try {
          fileIds.push(await uploadPortalFile(client, file, "request_attachment"));
        } catch (error) {
          // Хатои АНБОР аз хатои домен фарқ мекунад: харидор бояд бидонад, ки
          // худи файл нарасид, на матн нодуруст аст.
          setSendErrorKey(
            portalErrorKey(locale, error, "customerPortal.requests.messages.error.upload")
          );
          return;
        }
      }

      await client.customerPortal.requests.sendMessage(requestId, {
        body: body.trim(),
        file_ids: fileIds,
      });
      setBody("");
      setFile(null);
      await loadMessages();
    } catch (error) {
      setSendErrorKey(
        portalErrorKey(locale, error, "customerPortal.requests.messages.error.failed")
      );
    } finally {
      setSending(false);
    }
  };

  const cancel = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setCancelErrorKey(null);

    if (reason.trim() === "") {
      setCancelErrorKey("customerPortal.requests.cancel.error.required");
      return;
    }

    setCancelling(true);
    try {
      const payload = { reason: reason.trim() };
      let updated: CustomerRequestDetail;
      try {
        updated = await client.customerPortal.requests.cancel(
          requestId,
          payload,
          FIRST_VERSION_GUESS
        );
      } catch (error) {
        const current = currentVersionFrom(error);
        if (current === null) throw error;
        // ЯК кӯшиши дуюм бо версияи ҲАҚИҚИИ сервер — баъд аз он не.
        updated = await client.customerPortal.requests.cancel(requestId, payload, current);
      }
      setItem(updated);
      setReason("");
      await loadMessages();
    } catch (error) {
      setCancelErrorKey(
        portalErrorKey(locale, error, "customerPortal.requests.cancel.error.failed")
      );
    } finally {
      setCancelling(false);
    }
  };

  if (errorKey !== null) {
    return (
      <section className="card">
        <p className="error" role="alert">
          {t(errorKey)}
        </p>
        <Link className="row-link row-link--back" href="/requests">
          <IconBack size={18} />
          {t("customerPortal.common.action.back")}
        </Link>
      </section>
    );
  }

  if (item === null) {
    return (
      <p className="muted loading" role="status">
        {t("customerPortal.common.state.loading")}
      </p>
    );
  }

  const closed = CLOSED_REQUEST_STATUSES.includes(item.status);
  const canCancel = item.status === "open";

  return (
    <>
      <section>
        <Link className="row-link row-link--back" href="/requests">
          <IconBack size={18} />
          {t("customerPortal.common.action.back")}
        </Link>
        <h1>{textOrNone(t, item.subject)}</h1>
        <p className="muted">{t("customerPortal.requests.detail.title")}</p>
        <p>
          <PortalBadge
            tone={requestTone(item.status)}
            label={enumText(locale, t, "customerPortal.requests.status.", item.status)}
          />
        </p>
      </section>

      <section className="card">
        <dl className="pairs">
          <dt>{t("customerPortal.requests.field.number")}</dt>
          <dd>{textOrNone(t, item.request_number)}</dd>

          <dt>{t("customerPortal.requests.field.type")}</dt>
          <dd>{enumText(locale, t, "customerPortal.requests.type.", item.request_type)}</dd>

          <dt>{t("customerPortal.requests.field.priority")}</dt>
          <dd>{enumText(locale, t, "customerPortal.requests.priority.", item.priority)}</dd>

          <dt>{t("customerPortal.requests.field.createdAt")}</dt>
          <dd>{dateTimeOrNone(locale, t, item.created_at)}</dd>

          <dt>{t("customerPortal.requests.field.resolvedAt")}</dt>
          <dd>{dateTimeOrNone(locale, t, item.resolved_at)}</dd>

          {item.unit_number === "" ? null : (
            <>
              <dt>{t("customerPortal.requests.field.unit")}</dt>
              <dd>{item.unit_number}</dd>
            </>
          )}
        </dl>

        {item.description === "" ? null : (
          <>
            <h2>{t("customerPortal.requests.field.description")}</h2>
            <p>{item.description}</p>
          </>
        )}
      </section>

      {/* --- МУКОТИБА ---------------------------------------------------- */}
      <section className="card">
        <h2>{t("customerPortal.requests.messages.title")}</h2>
        {messages.length === 0 ? (
          <p className="k">{t("customerPortal.requests.messages.empty")}</p>
        ) : (
          <ul className="thread">
            {messages.map((message) => (
              <li
                key={message.id}
                // Класс ду тарафро аз ҳам ҷудо мекунад, вале ФАРҚИ асосӣ
                // матн аст («Шумо»/«Ширкат») — §95.
                className={
                  message.author_kind === "customer" ? "msg msg--mine" : "msg msg--theirs"
                }
              >
                <p className="k">
                  {message.author_kind === "customer"
                    ? t("customerPortal.requests.messages.you")
                    : message.author_kind === "staff"
                      ? t("customerPortal.requests.messages.company")
                      : t("customerPortal.requests.messages.system")}
                  {` — ${dateTimeOrNone(locale, t, message.created_at)}`}
                </p>
                {/* МАТН ҳамчун матн: ҳеҷ `dangerouslySetInnerHTML`. */}
                <p>{message.body}</p>

                {message.attachments.length === 0 ? null : (
                  <ul className="attachments">
                    {message.attachments.map((attachment) =>
                      attachment.url === null ? null : (
                        <li key={attachment.id}>
                          <a href={attachment.url} target="_blank" rel="noreferrer">
                            {textOrNone(t, attachment.filename)}
                          </a>
                        </li>
                      )
                    )}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}

        {closed ? (
          <p className="k">{t("customerPortal.requests.closed")}</p>
        ) : (
          <form className="form-block" onSubmit={(event) => void send(event)}>
            <div className="field">
              <label htmlFor="message-body">{t("customerPortal.requests.messages.new")}</label>
              <textarea
                id="message-body"
                rows={4}
                maxLength={8000}
                value={body}
                placeholder={t("customerPortal.requests.messages.placeholder")}
                onChange={(event) => setBody(event.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="message-file">{t("customerPortal.requests.messages.attach")}</label>
              <input
                id="message-file"
                type="file"
                accept="image/*,application/pdf"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
            </div>

            {sendErrorKey !== null ? (
              <p className="error" role="alert">
                {t(sendErrorKey)}
              </p>
            ) : null}

            <button type="submit" className="primary" disabled={sending}>
              {sending
                ? t("customerPortal.requests.messages.sending")
                : t("customerPortal.requests.messages.send")}
            </button>
          </form>
        )}
      </section>

      {/* --- БЕКОР КАРДАН: танҳо аз ҳолати `open` ------------------------- */}
      <section className="card">
        <h2>{t("customerPortal.requests.cancel.action")}</h2>
        {canCancel ? (
          <form className="form-block" onSubmit={(event) => void cancel(event)}>
            <div className="field">
              <label htmlFor="cancel-reason">{t("customerPortal.requests.cancel.reason")}</label>
              <input
                id="cancel-reason"
                value={reason}
                maxLength={255}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>

            {cancelErrorKey !== null ? (
              <p className="error" role="alert">
                {t(cancelErrorKey)}
              </p>
            ) : null}

            <button type="submit" disabled={cancelling}>
              {cancelling
                ? t("customerPortal.requests.cancel.submitting")
                : t("customerPortal.requests.cancel.submit")}
            </button>
          </form>
        ) : (
          <p className="k">{t("customerPortal.requests.cancel.unavailable")}</p>
        )}
      </section>
    </>
  );
}
