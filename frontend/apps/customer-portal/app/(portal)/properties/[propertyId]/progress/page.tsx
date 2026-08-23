"use client";

// «Рафти сохтмон» барои ЯК объект (Phase 9.6).
//
// *** ЧАРО ДУ ДАРХОСТ ***
// Роҳ UUID-и АЛОҚАи муштарӣ ↔ объектро мегирад, вале нашр ба ЛОИҲА ва БИНО
// баста аст (`CustomerProgressPublication` ба квартира ForeignKey надорад ва
// нахоҳад дошт — як нашр ба даҳҳо харидор тааллуқ дорад). Аз ин рӯ аввал
// тафсилоти объект хонда мешавад (лоиҳа + бино), баъд лентаи ҳамон лоиҳа.
//
// *** ЧАРО ФИЛТРИ БИНО ДАР БРАУЗЕР ***
// Backend филтри `building`-ро дорад, вале нашри сатҳи ЛОИҲА
// (`building = NULL`) ба он намеафтад — ва маҳз он нашр ба ҳамаи харидорони
// лоиҳа тааллуқ дорад. Ду дархост («лоиҳа» + «бино») ҳамон рӯйхатро ду бор
// мегирифт, бинобар ин як дархост бо филтри `project` меравад ва сатрҳои
// бинои БЕГОНА ин ҷо партофта мешаванд. Ин филтри НАМОИШ аст, на амниятӣ:
// эгадорӣ аллакай дар `customer_visible_publications` санҷида шудааст.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type {
  CustomerProgressPublicationListItem,
  CustomerPropertyDetail,
} from "@buildhub/types";
import { IconBack } from "@buildhub/ui";
import { useCustomerAuth } from "../../../../auth";
import { ProgressUpdateCard } from "../../../../components/ProgressUpdateCard";
import { portalErrorKey } from "../../../../errors";
import { useLocale } from "../../../../locale";

export default function PropertyProgressPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();
  const params = useParams();

  const raw = params.propertyId;
  const propertyId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");

  const [property, setProperty] = useState<CustomerPropertyDetail | null>(null);
  const [items, setItems] = useState<CustomerProgressPublicationListItem[] | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    if (propertyId === "") return;
    setErrorKey(null);

    let detail: CustomerPropertyDetail;
    try {
      detail = await client.customerPortal.properties.get(propertyId);
      setProperty(detail);
    } catch (error) {
      setProperty(null);
      setItems(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.properties.detail.error"));
      return;
    }

    const projectId = detail.project.id;
    if (projectId === null) {
      // Объекти бе лоиҳа нашр ҳам надорад — ин хато нест, балки холигӣ.
      setItems([]);
      return;
    }

    try {
      const page = await client.customerPortal.progress.list({ project: projectId });
      const buildingId = detail.building.id;
      setItems(
        page.results.filter(
          (row) => row.building.id === null || row.building.id === buildingId
        )
      );
    } catch (error) {
      setItems(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.progress.property.error"));
    }
  }, [client, locale, propertyId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <section>
        <Link className="row-link row-link--back" href={`/properties/${propertyId}`}>
          <IconBack size={18} />
          {t("customerPortal.common.action.back")}
        </Link>
        <h1>{t("customerPortal.progress.property.title")}</h1>
        <p className="muted">
          {property === null
            ? t("customerPortal.progress.subtitle")
            : `${t("customerPortal.properties.field.unit")} ${property.unit.number}`}
        </p>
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
          <p className="k">{t("customerPortal.progress.property.empty")}</p>
        </section>
      ) : (
        <ul className="card-list">
          {items.map((item) => (
            <ProgressUpdateCard key={item.id} locale={locale} t={t} item={item} />
          ))}
        </ul>
      )}
    </>
  );
}
