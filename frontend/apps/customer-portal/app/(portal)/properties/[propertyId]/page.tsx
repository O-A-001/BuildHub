"use client";

// Тафсилоти як квартира (Phase 9.2, §19).
//
// *** ЧИ ДАР ЭКРАН НЕСТ ***
// UUID (на алоқа, на квартира, на лоиҳа), `internal_code`, ёддошти дохилӣ,
// ҳолати анбори фурӯш (`unit.status`) ва нарх. Backend аллакай нархро
// намедиҳад, вале UUID-ҳо дар ҷавоб ҳастанд — онҳо барои НАВИГАТСИЯ лозиманд,
// на барои намоиш. Тести `app/components/__tests__/propertyDetail.test.tsx`
// маҳз ҳаминро месанҷад: ҳеҷ UUID дар DOM набошад.
//
// *** БАХШИ «ҲАНӮЗ ДАСТРАС НЕСТ» ДИГАР НЕСТ (Phase 16) ***
// Охирин placeholder — «Шартнома» — бартараф шуд. Он ваъдаи дурӯғи БАРЪАКС
// буд: `GET /portal/contracts/` ҲАМОН шартномаро аллакай медод ва саҳифаи
// `/contracts` онро нишон медод, вале ин экран мегуфт «дастрас нест». Акнун
// маълумот аз худи `GET /portal/properties/{id}/` меояд (майдони `contract`)
// ва СЕ ҳолат ошкоро ҷудо шудаанд:
//   * шартнома ҲАСТ    -> майдонҳои воқеӣ + истинод ба худи шартнома;
//   * шартнома НЕСТ    -> ҷумлаи ҲАМИН квартира («барои ин квартира ҳанӯз
//     шартнома нест»), на ҷумлаи ГЛОБАЛии саҳифаи `/contracts`;
//   * шакл НОФАҲМО    -> ХАТОи ошкор. Хомӯш «шартнома нест» гуфтан ҳамон
//     ваъдаи дурӯғро аз backend ба клиент мекӯчонд (ниг. `readContract`).
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { formatDate } from "@buildhub/i18n";
import type {
  CustomerBalance,
  CustomerHandoverListItem,
  CustomerProgressPublicationListItem,
  CustomerPropertyDetail,
  PortalPendingSection,
} from "@buildhub/types";
import { IconBack } from "@buildhub/ui";
import { useCustomerAuth } from "../../../auth";
import { PortalBadge } from "../../../components/PortalBadge";
import { StatusBadge } from "../../../components/StatusBadge";
import {
  areaOrNone,
  contractTone,
  dateOrNone,
  dateTimeOrNone,
  enumText,
  finishingText,
  handoverTone,
  moneyOrNone,
  noData,
  numberOrNone,
  percentOrNone,
  progressPercent,
  roleText,
  textOrNone,
} from "../../../components/portalValue";
import { portalErrorKey } from "../../../errors";
import { useLocale } from "../../../locale";

/**
 * Бахши `contract`-и `PortalPropertyDetailSerializer`.
 *
 * *** ЧАРО ТИПИ МАҲАЛЛӢ ***
 * Дар `@buildhub/types` майдон ҳанӯз `PortalPendingSection`
 * (`Record<string, unknown> | null`) аст — қарордоди мавҷи 9.2, вақте ки
 * backend ҳамеша `null` медод. Ҳамин саҳифа соҳиби он бастаи тип нест,
 * бинобар ин шакл ин ҷо МАҲАЛЛӢ эълон мешавад. Backend майдонҳои
 * `unit_number`/`project_name`-ро низ медиҳад (serializer бо саҳифаи
 * `/contracts` муштарак аст), вале ин экран онҳоро аллакай дар боло дорад
 * ва такрор намекунад.
 */
type PropertyContract = {
  id: string;
  contract_number: string;
  contract_type: string;
  status: string;
  currency: string;
  contract_value: string;
  signed_date: string | null;
  effective_date: string | null;
};

/**
 * Натиҷаи хондани бахши `contract` — СЕ ҳолати ҶУДО.
 *
 * *** ЧАРО СЕТО, НА ДУТО ***
 * Пеш аз ин ҳар номувофиқати шакл `null` мешуд ва экран «ҳоло ягон шартнома
 * кушода нашудааст» менавишт — яъне ҳамон синфи ваъдаи дурӯғ, ки ин кор
 * мехост бартараф кунад, аз backend ба клиент кӯчид. «Шартнома НЕСТ» ҷавоби
 * ДОМЕН аст (объект танҳо банд аст), «шаклро нафаҳмидам» нуқсони СИСТЕМА —
 * ва харидор набояд дуюмиро ҳамчун аввалӣ бихонад.
 */
type ContractRead =
  | { kind: "none" }
  | { kind: "invalid" }
  | { kind: "ready"; contract: PropertyContract };

/**
 * Маблағ ба САТРи Decimal — БЕ ҳеҷ ҳисоби float.
 *
 * *** ЧАРО РАҚАМ НИЗ ҚАБУЛ МЕШАВАД ***
 * `PortalContractListSerializer.contract_value` `DecimalField` аст ва он
 * сатр ё рақам баровардани худро аз танзими ГЛОБАЛии DRF
 * `COERCE_DECIMAL_TO_STRING` мегирад. Он дар `REST_FRAMEWORK`-и лоиҳа умуман
 * эълон нашудааст, яъне ба пешфарзи худи DRF такя мекунад — як сатри
 * танзимот дар оянда кофист, ки ин майдон рақами JSON шавад. То ҳол ҳамон
 * сатр бахши шартномаро ба «шартнома нест» табдил медод, дар ҳоле ки саҳифаи
 * `/contracts` ҳамон шартномаро нишон медод.
 *
 * `Number(...)`/`parseFloat` ин ҷо низ МАМНӮЪ: рақам аллакай аз `JSON.parse`
 * омадааст ва ягона кори бехатар аз он сохтани САТР аст, бе ҳисоб. Шакли
 * экспоненсиалӣ (`1e+21`) рад мешавад — `formatMoney` бо BigInt кор мекунад
 * ва чунин сатр ба он қимати бемаъно медиҳад.
 */
function readMoney(value: unknown): string | null {
  if (typeof value === "string") return value.trim() === "" ? null : value;
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const text = String(value);
  return /^-?\d+(\.\d+)?$/.test(text) ? text : null;
}

/**
 * `contract`-и ҷавобро мехонад — бо санҷиши RUNTIME, на бо `as`.
 *
 * `as` дурӯғи дуюмро месохт: агар сервер рӯзе шакли дигар диҳад, экран бо
 * `undefined` дар нимаи ҷадвал мешикаст. Ин ҷо ҷавоби ғайричашмдошт ба
 * ҳолати ХАТО меравад (ниг. `ContractRead`), на ба «шартнома нест».
 */
function readContract(value: PortalPendingSection): ContractRead {
  if (value === null) return { kind: "none" };
  const { id, contract_number, contract_type, status, currency } = value;
  const contractValue = readMoney(value.contract_value);
  if (
    typeof id !== "string" ||
    typeof contract_number !== "string" ||
    typeof contract_type !== "string" ||
    typeof status !== "string" ||
    typeof currency !== "string" ||
    contractValue === null
  ) {
    return { kind: "invalid" };
  }
  const signed = value.signed_date;
  const effective = value.effective_date;
  return {
    kind: "ready",
    contract: {
      id,
      contract_number,
      contract_type,
      status,
      currency,
      contract_value: contractValue,
      signed_date: typeof signed === "string" ? signed : null,
      effective_date: typeof effective === "string" ? effective : null,
    },
  };
}

export default function PropertyDetailPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();
  const params = useParams();

  const raw = params.propertyId;
  const propertyId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");

  const [item, setItem] = useState<CustomerPropertyDetail | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [balance, setBalance] = useState<CustomerBalance | null>(null);
  const [balanceErrorKey, setBalanceErrorKey] = useState<string | null>(null);
  const [progress, setProgress] = useState<CustomerProgressPublicationListItem | null>(null);
  const [progressErrorKey, setProgressErrorKey] = useState<string | null>(null);
  const [handover, setHandover] = useState<CustomerHandoverListItem | null>(null);
  const [handoverErrorKey, setHandoverErrorKey] = useState<string | null>(null);
  //: Нақшаи ошёна бор нашуд (URL-и имзошуда мӯҳлаташ гузашт) — ниг. шарҳи
  //: шохаи намоиш дар поён.
  const [planBroken, setPlanBroken] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    if (propertyId === "") return;
    setErrorKey(null);
    setBalanceErrorKey(null);
    setProgressErrorKey(null);
    let detail: CustomerPropertyDetail;
    try {
      detail = await client.customerPortal.properties.get(propertyId);
      setItem(detail);
    } catch (error) {
      setItem(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.properties.detail.error"));
      return;
    }

    // Тавозун дархости ҶУДОГОНА аст ва хатои он саҳифаи квартираро намекушад.
    // ДИҚҚАТ: `GET /portal/balance/` тавозуни ПУРРАи муштарӣ мебошад, на
    // танҳо ҳамин объект — backend буриши обектӣ намедиҳад, бинобар ин экран
    // онро ҳамчун ҷамъбасти умумӣ имзо мекунад ва ба саҳифаи қистҳо мебарад.
    try {
      setBalance(await client.customerPortal.balance.get());
    } catch (error) {
      setBalance(null);
      setBalanceErrorKey(
        portalErrorKey(locale, error, "customerPortal.installments.summary.error")
      );
    }

    // Рафти сохтмон: нашр ба ЛОИҲА/БИНО баста аст, на ба квартира — бинобар
    // ин филтри `project` меравад ва сатри бинои БЕГОНА ин ҷо партофта
    // мешавад (филтри НАМОИШ, на амниятӣ: эгадорӣ дар backend санҷида шуд).
    const projectId = detail.project.id;
    if (projectId === null) {
      setProgress(null);
      return;
    }
    try {
      const page = await client.customerPortal.progress.list({ project: projectId });
      const buildingId = detail.building.id;
      setProgress(
        page.results.find(
          (row) => row.building.id === null || row.building.id === buildingId
        ) ?? null
      );
    } catch (error) {
      setProgress(null);
      setProgressErrorKey(
        portalErrorKey(locale, error, "customerPortal.progress.property.error")
      );
    }
  }, [client, locale, propertyId]);

  // *** ҚАБУЛ: дархости ҶУДОГОНА ***
  // `GET /portal/handover/` филтри объект надорад (`filterset_fields` танҳо
  // `status` аст), бинобар ин рӯйхати кӯтоҳи худи харидор гирифта мешавад ва
  // сатри ҲАМИН квартира аз рӯи `property_id` интихоб мегардад. Ин филтри
  // НАМОИШ аст, на амниятӣ: эгадорӣ дар backend санҷида шудааст.
  const loadHandover = useCallback(async (): Promise<void> => {
    if (propertyId === "") return;
    setHandoverErrorKey(null);
    try {
      const page = await client.customerPortal.handover.list();
      setHandover(page.results.find((row) => row.property_id === propertyId) ?? null);
    } catch (error) {
      setHandover(null);
      setHandoverErrorKey(
        portalErrorKey(locale, error, "customerPortal.handover.property.error")
      );
    }
  }, [client, locale, propertyId]);

  useEffect(() => {
    void load();
    void loadHandover();
  }, [load, loadHandover]);

  if (errorKey !== null) {
    return (
      <section className="card">
        <p className="error" role="alert">
          {t(errorKey)}
        </p>
        <Link className="row-link row-link--back" href="/properties">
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

  const contract = readContract(item.contract);

  // Ошёна: рақам ва номи он метавонанд ҳарду холӣ бошанд.
  const floorText =
    item.floor.number === null
      ? textOrNone(t, item.floor.name)
      : `${item.floor.number}${item.floor.name === "" ? "" : ` — ${item.floor.name}`}`;

  return (
    <>
      <section>
        <Link className="row-link row-link--back" href="/properties">
          <IconBack size={18} />
          {t("customerPortal.common.action.back")}
        </Link>
        <h1>
          {t("customerPortal.properties.field.unit")} {item.unit.number}
        </h1>
        <p className="muted">{t("customerPortal.properties.detail.title")}</p>
        <p>
          <StatusBadge locale={locale} t={t} status={item.status} />
        </p>
      </section>

      <section className="card">
        <h2>{t("customerPortal.properties.detail.title")}</h2>
        <dl className="pairs">
          <dt>{t("customerPortal.properties.field.project")}</dt>
          <dd>{textOrNone(t, item.project.name)}</dd>

          <dt>{t("customerPortal.properties.field.building")}</dt>
          <dd>{textOrNone(t, item.building.name)}</dd>

          <dt>{t("customerPortal.properties.field.address")}</dt>
          <dd>{textOrNone(t, item.building.address)}</dd>

          <dt>{t("customerPortal.properties.field.floor")}</dt>
          <dd>{floorText}</dd>

          <dt>{t("customerPortal.properties.field.rooms")}</dt>
          <dd>{numberOrNone(t, item.unit.rooms)}</dd>

          <dt>{t("customerPortal.properties.field.totalArea")}</dt>
          <dd>{areaOrNone(locale, t, item.unit.total_area)}</dd>

          <dt>{t("customerPortal.properties.field.livingArea")}</dt>
          <dd>{areaOrNone(locale, t, item.unit.living_area)}</dd>

          <dt>{t("customerPortal.properties.field.finishing")}</dt>
          <dd>{finishingText(locale, t, item.unit.finishing_type)}</dd>

          <dt>{t("customerPortal.properties.field.role")}</dt>
          <dd>{roleText(locale, t, item.role)}</dd>

          <dt>{t("customerPortal.properties.field.share")}</dt>
          <dd>{percentOrNone(locale, t, item.share_percent)}</dd>

          <dt>{t("customerPortal.properties.field.startedAt")}</dt>
          <dd>
            {item.started_at === null ? noData(t) : formatDate(locale, item.started_at)}
          </dd>
        </dl>
      </section>

      <section className="card">
        <h2>{t("customerPortal.properties.plan.title")}</h2>
        {item.floor_plan_url === null || planBroken ? (
          // *** ЧАРО `planBroken` ДАР ҲАМИН ШОХА АСТ ***
          //
          // URL-и нақшаи ошёна ИМЗОШУДА ва КӮТОҲМУДДАТ аст. Пас аз мӯҳлат
          // сурат бор намешавад ва браузер иконкаи шикастаро бо матни `alt`
          // мегузорад — корбар «нақша хароб шуд» мефаҳмад. Ҳолати ҳақиқӣ бошад
          // ҳамон «ҳозир дида наметавонам» аст, ва барои он аллакай ҷумлаи
          // ТАРҶУМАШУДА ҳаст (`plan.missing`). Аз ин рӯ хатои боркунӣ ба ҲАМОН
          // шоха мебарад, на ба матни нав.
          <p className="k">{t("customerPortal.properties.plan.missing")}</p>
        ) : (
          // `next/image` ҚАСДАН нест: сарчашма аз S3-и tenant меояд ва домени
          // он дар `next.config.js` пешакӣ маълум нест. `<img>` бо
          // `max-width: 100%` ҳамон вазифаро бе танзими домен иҷро мекунад.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="plan"
            src={item.floor_plan_url}
            alt={t("customerPortal.properties.plan.alt")}
            onError={() => setPlanBroken(true)}
          />
        )}
      </section>

      {/* --- ШАРТНОМА: маълумоти ВОҚЕӢ аз худи ҷавоби объект (Phase 16) --- */}
      <section className="card">
        <h2>{t("customerPortal.properties.section.contract")}</h2>
        {contract.kind === "none" ? (
          // «Ҳанӯз шартнома нест» — матни ҲАМИН квартира, на ҷумлаи ГЛОБАЛии
          // саҳифаи `/contracts` («ягон шартнома надоред»). Харидор метавонад
          // барои квартираи дигар шартнома дошта бошад ва ҷумлаи умумӣ ин ҷо
          // дурӯғ мебуд. Ин ҳолати ВОҚЕиест (объект танҳо банд аст), на
          // нуқсони система.
          <p className="k">{t("customerPortal.properties.contract.empty")}</p>
        ) : contract.kind === "invalid" ? (
          // Шакли ҷавобро нафаҳмидем. Хомӯш «шартнома нест» гуфтан ҳамон
          // ваъдаи дурӯғе мебуд, ки ин кор барояш вуҷуд дорад — бинобар ин
          // ошкоро хато нишон дода мешавад ва роҳи `/contracts` мемонад.
          <p className="error" role="alert">
            {t("customerPortal.properties.contract.error")}
          </p>
        ) : (
          <>
            <p>
              <PortalBadge
                tone={contractTone(contract.contract.status)}
                label={enumText(
                  locale,
                  t,
                  "customerPortal.contracts.status.",
                  contract.contract.status
                )}
              />
            </p>
            <dl className="pairs">
              <dt>{t("customerPortal.contracts.field.number")}</dt>
              <dd>{textOrNone(t, contract.contract.contract_number)}</dd>

              <dt>{t("customerPortal.contracts.field.type")}</dt>
              <dd>
                {enumText(
                  locale,
                  t,
                  "customerPortal.contracts.type.",
                  contract.contract.contract_type
                )}
              </dd>

              <dt>{t("customerPortal.contracts.field.value")}</dt>
              <dd>
                {moneyOrNone(
                  locale,
                  t,
                  contract.contract.contract_value,
                  contract.contract.currency
                )}
              </dd>

              <dt>{t("customerPortal.contracts.field.signedDate")}</dt>
              <dd>{dateOrNone(locale, t, contract.contract.signed_date)}</dd>

              <dt>{t("customerPortal.contracts.field.effectiveDate")}</dt>
              <dd>{dateOrNone(locale, t, contract.contract.effective_date)}</dd>
            </dl>
            <Link className="row-link" href={`/contracts/${contract.contract.id}`}>
              {t("customerPortal.contracts.open")}
            </Link>
          </>
        )}
        <Link className="row-link" href="/contracts">
          {t("customerPortal.contracts.title")}
        </Link>
      </section>

      {/* --- МОЛИЯ: маълумоти ВОҚЕӢ аз `GET /portal/balance/` (§42) -------- */}
      <section className="card">
        <h2>{t("customerPortal.properties.section.finance")}</h2>
        {balanceErrorKey !== null ? (
          <p className="error" role="alert">
            {t(balanceErrorKey)}
          </p>
        ) : balance === null ? (
          <p className="muted loading" role="status">
            {t("customerPortal.common.state.loading")}
          </p>
        ) : (
          <>
            <div className="stat-grid">
              <div className="stat">
                <div className="k">{t("customerPortal.installments.summary.contractValue")}</div>
                <div className="v">
                  {moneyOrNone(locale, t, balance.contract_value, balance.currency)}
                </div>
              </div>
              <div className="stat">
                <div className="k">{t("customerPortal.installments.summary.paid")}</div>
                <div className="v">{moneyOrNone(locale, t, balance.paid, balance.currency)}</div>
              </div>
              <div className="stat">
                <div className="k">{t("customerPortal.installments.summary.outstanding")}</div>
                <div className="v">
                  {moneyOrNone(locale, t, balance.outstanding, balance.currency)}
                </div>
              </div>
              <div className="stat stat--alert">
                <div className="k">{t("customerPortal.installments.summary.overdue")}</div>
                <div className="v">{moneyOrNone(locale, t, balance.overdue, balance.currency)}</div>
              </div>
            </div>
            {balance.next_due_date === null ? (
              <p className="k">{t("customerPortal.installments.summary.nextDueNone")}</p>
            ) : (
              <p className="k">
                {`${t("customerPortal.installments.summary.nextDue")}: ${dateOrNone(
                  locale,
                  t,
                  balance.next_due_date
                )} — ${moneyOrNone(locale, t, balance.next_due_amount, balance.currency)}`}
              </p>
            )}
          </>
        )}
        <Link className="row-link" href="/installments">
          {t("customerPortal.installments.title")}
        </Link>
      </section>

      {/* --- РАФТИ СОХТМОН: навсозии ВОҚЕИИ нашршуда (9.6) ---------------- */}
      <section className="card">
        <h2>{t("customerPortal.properties.section.progress")}</h2>
        {progressErrorKey !== null ? (
          <p className="error" role="alert">
            {t(progressErrorKey)}
          </p>
        ) : progress === null ? (
          <p className="k">{t("customerPortal.progress.property.empty")}</p>
        ) : (
          <>
            <p className="v">{textOrNone(t, progress.title)}</p>
            <p className="k">
              {`${t("customerPortal.progress.field.asOf")}: ${dateOrNone(
                locale,
                t,
                progress.as_of_date
              )}`}
            </p>
            {progress.building_percent === null && progress.percent === null ? null : (
              <p className="k">
                {progress.building_percent === null
                  ? `${t("customerPortal.progress.field.percent")}: ${progressPercent(
                      locale,
                      t,
                      progress.percent
                    )}`
                  : `${t("customerPortal.progress.field.buildingPercent")}: ${progressPercent(
                      locale,
                      t,
                      progress.building_percent
                    )}`}
              </p>
            )}
            {progress.summary === "" ? null : <p>{progress.summary}</p>}
          </>
        )}
        <Link className="row-link" href={`/properties/${propertyId}/progress`}>
          {t("customerPortal.progress.title")}
        </Link>
      </section>

      {/* --- ҚАБУЛ: раванди ВОҚЕИИ супоридан (9.8) ------------------------ */}
      <section className="card">
        <h2>{t("customerPortal.properties.section.handover")}</h2>
        {handoverErrorKey !== null ? (
          <p className="error" role="alert">
            {t(handoverErrorKey)}
          </p>
        ) : handover === null ? (
          <p className="k">{t("customerPortal.handover.property.empty")}</p>
        ) : (
          <>
            <p>
              <PortalBadge
                tone={handoverTone(handover.status)}
                label={enumText(
                  locale,
                  t,
                  "customerPortal.handover.status.",
                  handover.status
                )}
              />
            </p>
            {/* Омодагӣ ҷумла аст, на код: сарҳади муштарӣ танҳо `readiness`
                ва `blockers_count` дорад — матни blocker барои корманд аст. */}
            <p className="k">
              {handover.readiness
                ? t("customerPortal.handover.readiness.ready")
                : t("customerPortal.handover.readiness.notReady")}
            </p>
            {handover.appointment === null ? (
              <p className="k">{t("customerPortal.handover.appointment.none")}</p>
            ) : (
              <p className="k">
                {`${t("customerPortal.handover.appointment.date")}: ${dateTimeOrNone(
                  locale,
                  t,
                  handover.appointment.scheduled_at
                )}`}
              </p>
            )}
            <Link className="row-link" href={`/handover/${handover.id}`}>
              {t("customerPortal.handover.open")}
            </Link>
          </>
        )}
        <Link className="row-link" href="/handover">
          {t("customerPortal.handover.title")}
        </Link>
      </section>
    </>
  );
}
