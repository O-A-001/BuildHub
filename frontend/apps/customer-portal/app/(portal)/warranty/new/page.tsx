"use client";

// Формаи «Даъвои кафолатӣ» (Phase 9.8).
//
// *** «МӮҲЛАТ ГУЗАШТ» ХАТОИ ТЕХНИКӢ НЕСТ ***
// Backend барои чунин ҳолат 422 бо коди `warranty_expired` медиҳад. «Хатои
// номаълум» ин ҷо бадтарин ҷавоб мебуд: харидор формаро такрор ба такрор пур
// мекард. Матн ошкоро мегӯяд, ки ЧӢ рӯй дод ва ЧӢ КОР КАРДАН лозим аст.
// Ҳамон қоида барои `warranty_request_invalid` (квартира ҳанӯз қабул
// нашудааст).
//
// *** АКС ПЕШ АЗ ДАЪВО БОР МЕШАВАД ***
// Backend файлро бо `uploaded_by` ва категорияи `warranty_evidence` месанҷад
// (`services_upload.ensure_customer_file`), бинобар ин тартиб ҳамин аст:
// presign -> PUT -> complete -> сохтани даъво -> `evidence/`. Агар боркунӣ
// ноком шавад, мо даъворо ҳам намесозем — вагарна харидор даъвои бе акс
// мегирифт ва аз он хабар намедошт.
//
// *** ҲОЛАТ ВА РАҚАМ ДАР ФОРМА НЕСТАНД ***
// `status` ҳамеша `submitted` аст ва `request_number` аз ҳисобкунаки ягона
// меояд. `allow_expired` умуман дар сарҳади муштарӣ вуҷуд надорад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiClientError } from "@buildhub/api-client";
import {
  WARRANTY_REQUEST_CATEGORIES,
  type CustomerPropertyListItem,
  type WarrantyRequestCategory,
} from "@buildhub/types";
import { IconBack } from "@buildhub/ui";
import { useCustomerAuth } from "../../../auth";
import { uploadPortalFile } from "../../../components/portalUpload";
import { portalErrorKey } from "../../../errors";
import { useLocale } from "../../../locale";

export default function NewWarrantyRequestPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();
  const router = useRouter();

  const [propertyId, setPropertyId] = useState("");
  const [category, setCategory] = useState<WarrantyRequestCategory>("other");
  const [description, setDescription] = useState("");
  const [locationNote, setLocationNote] = useState("");
  const [contact, setContact] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [properties, setProperties] = useState<CustomerPropertyListItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const loadProperties = useCallback(async (): Promise<void> => {
    try {
      const page = await client.customerPortal.properties.list();
      setProperties(page.results);
    } catch {
      // Рӯйхат ХАТОИ НОФАЪОЛ аст: формаро намебандад, вале бе он даъво
      // фиристода намешавад — `property` дар backend ҲАТМист.
      setProperties([]);
    }
  }, [client]);

  useEffect(() => {
    void loadProperties();
  }, [loadProperties]);

  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    setErrorKey(null);

    if (propertyId === "" || description.trim() === "") {
      setErrorKey("customerPortal.warranty.form.error.required");
      return;
    }

    setBusy(true);
    try {
      // Қадами 1 — акс (агар бошад). Нокомии он даъворо НАМЕСОЗАД.
      let fileId: string | null = null;
      if (file !== null) {
        setUploading(true);
        try {
          fileId = await uploadPortalFile(client, file, "warranty_evidence");
        } catch {
          setErrorKey("customerPortal.warranty.form.error.upload");
          return;
        } finally {
          setUploading(false);
        }
      }

      // Қадами 2 — худи даъво.
      const created = await client.customerPortal.warranty.create({
        property: propertyId,
        category,
        description: description.trim(),
        location_note: locationNote.trim(),
        preferred_contact: contact.trim(),
      });

      // Қадами 3 — васли акс. Даъво аллакай сохта шудааст, бинобар ин
      // нокомии ин қадам харидорро ба саҳифаи даъво мебарад: он ҷо тугмаи
      // «Акси нав» ҳаст ва такрор кардан мумкин аст.
      if (fileId !== null) {
        try {
          await client.customerPortal.warranty.evidence(created.id, { file_ids: [fileId] });
        } catch {
          // Хомӯшона: даъво муҳимтар аз акс аст.
        }
      }

      router.push(`/warranty/${created.id}`);
    } catch (error) {
      if (error instanceof ApiClientError && error.code === "warranty_expired") {
        setErrorKey("customerPortal.warranty.form.error.expired");
      } else if (
        error instanceof ApiClientError &&
        error.code === "warranty_request_invalid"
      ) {
        setErrorKey("customerPortal.warranty.form.error.notHandedOver");
      } else {
        setErrorKey(portalErrorKey(locale, error, "customerPortal.warranty.form.error.failed"));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section>
        <Link className="row-link row-link--back" href="/warranty">
          <IconBack size={18} />
          {t("customerPortal.common.action.back")}
        </Link>
        <h1>{t("customerPortal.warranty.form.title")}</h1>
        <p className="muted">{t("customerPortal.warranty.form.hint")}</p>
      </section>

      <section className="card">
        <form className="form-block" onSubmit={(event) => void submit(event)}>
          <div className="field">
            <label htmlFor="warranty-property">
              {t("customerPortal.warranty.form.property")}
            </label>
            <select
              id="warranty-property"
              value={propertyId}
              onChange={(event) => setPropertyId(event.target.value)}
            >
              <option value="">{t("customerPortal.common.value.none")}</option>
              {properties.map((item) => (
                <option key={item.id} value={item.id}>
                  {`${item.project_name} — ${item.unit_number}`}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="warranty-category">
              {t("customerPortal.warranty.form.category")}
            </label>
            <select
              id="warranty-category"
              value={category}
              onChange={(event) => setCategory(event.target.value as WarrantyRequestCategory)}
            >
              {WARRANTY_REQUEST_CATEGORIES.map((code) => (
                <option key={code} value={code}>
                  {t(`customerPortal.warranty.category.${code}`)}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="warranty-description">
              {t("customerPortal.warranty.form.description")}
            </label>
            <textarea
              id="warranty-description"
              rows={5}
              maxLength={4000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="warranty-location">
              {t("customerPortal.warranty.form.location")}
            </label>
            <input
              id="warranty-location"
              value={locationNote}
              maxLength={255}
              onChange={(event) => setLocationNote(event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="warranty-contact">{t("customerPortal.warranty.form.contact")}</label>
            <input
              id="warranty-contact"
              value={contact}
              maxLength={255}
              onChange={(event) => setContact(event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="warranty-photo">{t("customerPortal.warranty.form.photo")}</label>
            <input
              id="warranty-photo"
              type="file"
              accept="image/*,application/pdf"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
            <p className="k">{t("customerPortal.warranty.form.photoHint")}</p>
          </div>

          {errorKey !== null ? (
            <p className="error" role="alert">
              {t(errorKey)}
            </p>
          ) : null}

          <button type="submit" className="primary" disabled={busy}>
            {uploading
              ? t("customerPortal.warranty.form.uploading")
              : busy
                ? t("customerPortal.warranty.form.submitting")
                : t("customerPortal.warranty.form.submit")}
          </button>
        </form>
      </section>
    </>
  );
}
