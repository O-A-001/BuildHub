"use client";

// Формаи «Дархости нав» (Phase 9.7).
//
// *** ХАТОИ 429 ҶУМЛАИ ХУДРО ДОРАД ***
// Backend ду қабати маҳдудият дорад (сатили лаҳзавӣ ва ҳадди шабонарӯзии
// §56) ва ҳарду коди `customer_request_rate_limited`-ро медиҳанд. Барои
// харидор «Хатои номаълум» ин ҷо бадтарин ҷавоб мебуд: ӯ формаро такрор ба
// такрор пур мекард. Матн ошкоро мегӯяд, ки ЧӢ КОР КАРДАН лозим аст —
// пагоҳ такрор кардан ё ба менеҷер занг задан.
//
// *** ҲОЛАТ ВА РАҚАМ ДАР ФОРМА НЕСТАНД ***
// `status` ҳамеша `open` аст, `request_number` аз ҳисобкунаки ягона меояд ва
// таъинот кори корманд. Serializer-и backend ҳеҷ якеро қабул намекунад.
//
// *** ОБЪЕКТ ИХТИЁРӢ АСТ ***
// «Кай шартномаро имзо мекунем» ба ҳеҷ квартира баста нест. Рӯйхат аз
// `GET /portal/properties/` меояд ва қимат UUID-и АЛОҚА аст, на UUID-и
// квартира.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiClientError } from "@buildhub/api-client";
import {
  REQUEST_PRIORITIES,
  REQUEST_TYPES,
  type CustomerPropertyListItem,
  type RequestPriority,
  type RequestType,
} from "@buildhub/types";
import { IconBack } from "@buildhub/ui";
import { useCustomerAuth } from "../../../auth";
import { portalErrorKey } from "../../../errors";
import { useLocale } from "../../../locale";

export default function NewRequestPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();
  const router = useRouter();

  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [requestType, setRequestType] = useState<RequestType>("general");
  const [priority, setPriority] = useState<RequestPriority>("normal");
  const [propertyId, setPropertyId] = useState("");
  const [properties, setProperties] = useState<CustomerPropertyListItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const loadProperties = useCallback(async (): Promise<void> => {
    try {
      const page = await client.customerPortal.properties.list();
      setProperties(page.results);
    } catch {
      // Рӯйхати объектҳо ИХТИЁРӢ аст — набудани он формаро намебандад.
      setProperties([]);
    }
  }, [client]);

  useEffect(() => {
    void loadProperties();
  }, [loadProperties]);

  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setErrorKey(null);

    if (subject.trim() === "") {
      setErrorKey("customerPortal.requests.form.error.required");
      return;
    }

    setBusy(true);
    try {
      const created = await client.customerPortal.requests.create({
        subject: subject.trim(),
        description: description.trim(),
        request_type: requestType,
        priority,
        property: propertyId === "" ? null : propertyId,
      });
      router.push(`/requests/${created.id}`);
    } catch (error) {
      // 429 ҶУМЛАИ ХУДРО мегирад — ниг. эзоҳи модул.
      if (error instanceof ApiClientError && error.code === "customer_request_rate_limited") {
        setErrorKey("customerPortal.requests.form.error.rateLimited");
      } else {
        setErrorKey(portalErrorKey(locale, error, "customerPortal.requests.form.error.failed"));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section>
        <Link className="row-link row-link--back" href="/requests">
          <IconBack size={18} />
          {t("customerPortal.common.action.back")}
        </Link>
        <h1>{t("customerPortal.requests.form.title")}</h1>
        <p className="muted">{t("customerPortal.requests.form.hint")}</p>
      </section>

      <section className="card">
        <form className="form-block" onSubmit={(event) => void submit(event)}>
          <div className="field">
            <label htmlFor="request-subject">{t("customerPortal.requests.form.subject")}</label>
            <input
              id="request-subject"
              value={subject}
              maxLength={255}
              onChange={(event) => setSubject(event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="request-description">
              {t("customerPortal.requests.form.description")}
            </label>
            <textarea
              id="request-description"
              rows={5}
              maxLength={8000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="request-type">{t("customerPortal.requests.form.type")}</label>
            <select
              id="request-type"
              value={requestType}
              onChange={(event) => setRequestType(event.target.value as RequestType)}
            >
              {REQUEST_TYPES.map((code) => (
                <option key={code} value={code}>
                  {t(`customerPortal.requests.type.${code}`)}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="request-priority">{t("customerPortal.requests.form.priority")}</label>
            <select
              id="request-priority"
              value={priority}
              onChange={(event) => setPriority(event.target.value as RequestPriority)}
            >
              {REQUEST_PRIORITIES.map((code) => (
                <option key={code} value={code}>
                  {t(`customerPortal.requests.priority.${code}`)}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="request-property">{t("customerPortal.requests.form.property")}</label>
            <select
              id="request-property"
              value={propertyId}
              onChange={(event) => setPropertyId(event.target.value)}
            >
              <option value="">{t("customerPortal.requests.form.propertyNone")}</option>
              {properties.map((item) => (
                <option key={item.id} value={item.id}>
                  {`${item.project_name} — ${item.unit_number}`}
                </option>
              ))}
            </select>
          </div>

          {errorKey !== null ? (
            <p className="error" role="alert">
              {t(errorKey)}
            </p>
          ) : null}

          <button type="submit" className="primary" disabled={busy}>
            {busy
              ? t("customerPortal.requests.form.submitting")
              : t("customerPortal.requests.form.submit")}
          </button>
        </form>
      </section>
    </>
  );
}
