"use client";

// Таби «Кафолат» (Phase 9.8) — давраҳои кафолат ва даъвоҳои кафолатии як муштарӣ.
//
// *** ЧАРО ИН ТАБ ПАЙДО ШУД ***
// Модули кафолат дар backend аз Phase 9.8 пурра аст, вале мизи кории корманд
// ҳеҷ дареча ба он надошт. Пас аз он ки анҷоми супоридан `WarrantyPeriod`-ро
// ХУДКОР месозад, ин камбудӣ хатарнок шуд: сатре пайдо мешавад, ки ҳеҷ кас
// онро дида ва ислоҳ карда наметавонад. Таб маҳз ҳамон даречаро мекушояд.
// Ҷои он дар навбати табҳо баъди «Қабул» ва пеш аз «Timeline» аст, зеро дар
// ҳаёти воқеӣ кафолат маҳз пас аз супоридан оғоз меёбад.
//
// *** ЧАРО ДАВРАҲО БО N ДАРХОСТ ГИРИФТА МЕШАВАНД ***
// `WarrantyPeriodViewSet.filterset_fields` = `warranty_type`, `property`,
// `unit`, `project` — филтри `customer` УМУМАН НЕСТ ва давра ба муштарӣ
// мустақим баста нашудааст (доираи он объект/квартира/лоиҳа аст). Аз ин рӯ
// «давраҳои ин муштарӣ» бо ЯК дархост ифода намешавад.
//
// Роҳи қабулшуда: аввал алоқаҳои муштарӣ ↔ объект гирифта мешаванд (ҳамон
// даъвати `tabs/properties.tsx`), сипас барои ҲАР алоқа як дархости
// `?property=<id>` меравад ва натиҷаҳо якҷоя мешаванд. Ду варианти дигар рад
// шуданд:
//   * `?property=a&property=b` — django-filter танҳо қимати ОХИРИНро мегирад,
//     яъне рӯйхат хомӯшона нопурра мешуд;
//   * гирифтани ҲАМАИ давраҳои ширкат ва филтр дар браузер — саҳифабандии
//     сервер сатрҳоро мебурид ва муштарии «саҳифаи дуюм» давраи худро
//     умуман намедид.
// Шумораи дархостҳо ба шумораи объектҳои ЯК муштарӣ баробар аст (одатан 1–3).
//
// *** ЧАРО ПАНЕЛИ ДАВРАҲО ГЕЙТИ `customers.manage` ДОРАД ***
// Худи `/customers/warranty-periods/` бо `customers.view` кушода мешавад, вале
// рӯйхати объектҳои муштарӣ (`CustomerViewSet.properties`) дар backend
// `customers.manage` талаб мекунад. Бе он мо ID-и алоқаҳоро надорем ва
// дархостро сохта наметавонем — бинобар ин ба ҷои 403-и хомӯш сабаб ОШКОРО
// навишта мешавад. Панели даъвоҳо ба ин вобаста нест: он филтри `customer`
// дорад ва бо `customers.view` кор мекунад.
//
// *** ЧАРО «АМАЛ МЕКУНАД / МӮҲЛАТ ГУЗАШТ» ДАР БРАУЗЕР ҲИСОБ МЕШАВАД ***
// `WarrantyPeriodSerializer` майдони `is_active` НАДОРАД (он танҳо дар
// serializer-и ХАРИДОР ҳаст, зеро ҷавоби ҳуқуқӣ ба харидор набояд ба соати
// дастгоҳ вобаста бошад). Ин ҷо тамошобин КОРМАНД аст ва ҳарду санаи аслӣ
// дар ҳамон сатр дида мешаванд — нишона танҳо ёрии визуалист, на изҳороти
// ҳуқуқӣ. Аз ин рӯ муқоисаи содда бо санаи имрӯза кофист.
//
// *** ЧАРО ДИАЛОГИ ИХТИЛОФИ ВЕРСИЯ НЕСТ ***
// Ягона амали навишти ин таб `POST /customers/warranty-periods/` аст, ки
// `expected_version` НАМЕБАРАД (сатри НАВ месозад ва сатри мавҷударо тағйир
// намедиҳад). Таҳрир ва нест кардани давра дар ин мавҷ кушода нашудаанд, пас
// 409 `stale_version` дар ин ҷо асосан рух дода наметавонад ва диалоги низоъ
// танҳо коди мурда мебуд.

import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  WARRANTY_TYPES,
  type StaffCustomerPropertyLink,
  type StaffWarrantyPeriod,
  type StaffWarrantyRequest,
  type UUID,
  type WarrantyType,
} from "@buildhub/types";
import {
  CUSTOMERS_NAMESPACES,
  CUSTOMERS_PERMISSIONS,
  CustomersDialog,
  CustomersEmptyState,
  CustomersErrorState,
  CustomersField,
  CustomersPagination,
  CustomersPanel,
  CustomersStatusBadge,
  CustomersTable,
  controlStyle,
  dateText,
  toQuery,
  useCustomersError,
  useCustomersList,
  useCustomersMutation,
  useCustomersQuery,
  useCustomersText,
  type CustomersColumn,
  type CustomersFilterValues,
  type CustomersTone,
} from "../shared";

export interface CustomerWarrantyTabProps {
  customerId: UUID;
}

/**
 * Оҳангҳои `WarrantyRequestStatus`.
 *
 * Харита МАҲАЛЛӢ аст, на дар `shared/styles.ts`: ин ягона ҷоест, ки ҳолати
 * даъвои кафолатӣ render мешавад, ва кӯчонидани он ба қабати муштарак
 * файлеро мекушояд, ки чанд агенти дигар низ ба он менависанд.
 */
const WARRANTY_STATUS_TONES: Readonly<Record<string, CustomersTone>> = {
  submitted: "info",
  under_review: "accent",
  accepted: "accent",
  rejected: "danger",
  scheduled: "warning",
  in_progress: "accent",
  resolved: "success",
  closed: "muted",
};

/**
 * Рӯйхати даъвоҳо БЕ филтр аст (ҳамаи даъвоҳои ҳамин муштарӣ дида мешаванд),
 * вале `useCustomersList` барои саҳифабандии дар URL нигоҳдошташуда лозим аст.
 */
const WARRANTY_REQUEST_FILTER_DEFAULTS: CustomersFilterValues = {};

/**
 * Зинаҳои давраи ҳаёти даъво — ҳамон кодҳои `WARRANTY_REQUEST_STATUSES` бе
 * шохаи `rejected`, танҳо барои НАМОИШи роҳи муқаррарӣ (зинанизоми уфуқӣ).
 */
const WARRANTY_LIFECYCLE: readonly string[] = [
  "submitted",
  "under_review",
  "accepted",
  "scheduled",
  "in_progress",
  "resolved",
  "closed",
];

/** Санаи имрӯза дар шакли `YYYY-MM-DD` — ҳамон шакли `ISODate`-и сервер. */
function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function CustomerWarrantyTab({ customerId }: CustomerWarrantyTabProps) {
  const { ct } = useCustomersText();
  const { client, hasPermission } = useAuth();
  const errors = useCustomersError();

  const canManageWarranty = hasPermission(CUSTOMERS_PERMISSIONS.manageWarranty);
  const canReadProperties = hasPermission(CUSTOMERS_PERMISSIONS.manage);

  const [createOpen, setCreateOpen] = useState(false);
  const [propertyId, setPropertyId] = useState("");
  const [warrantyType, setWarrantyType] = useState<WarrantyType>("structure");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [terms, setTerms] = useState("");

  const links = useCustomersQuery(
    () => client.customerPortal.staff.properties.list(customerId),
    { enabled: canReadProperties, deps: [customerId] }
  );

  const linkRows: StaffCustomerPropertyLink[] = links.data?.results ?? [];

  // Калиди СТАБИЛӢ: массиви нав дар ҳар render identity-и нав медиҳад ва
  // `deps` дархостро беохир такрор мекард.
  const linkKey = linkRows.map((row) => row.id).join(",");

  const periods = useCustomersQuery<StaffWarrantyPeriod[]>(
    async () => {
      const ids = linkKey === "" ? [] : linkKey.split(",");
      const pages = await Promise.all(
        ids.map((id) =>
          client.customerPortal.staff.warrantyPeriods.list({
            property: id,
            page: 1,
            page_size: 100,
          })
        )
      );
      return pages.flatMap((page) => page.results);
    },
    { enabled: canReadProperties && linkKey !== "", deps: [linkKey] }
  );

  const requests = useCustomersList<StaffWarrantyRequest, CustomersFilterValues>({
    defaults: WARRANTY_REQUEST_FILTER_DEFAULTS,
    prefix: "wp",
    fetch: (params) =>
      client.customerPortal.staff.warrantyRequests.list(
        toQuery({ ...params, customer: customerId })
      ),
  });

  const create = useCustomersMutation(
    () =>
      client.customerPortal.staff.warrantyPeriods.create({
        property: propertyId,
        warranty_type: warrantyType,
        starts_at: startsAt,
        ends_at: endsAt,
        terms,
      }),
    {
      onSuccess: () => {
        setCreateOpen(false);
        setTerms("");
        periods.reload();
      },
    }
  );

  /** Рақами квартираи алоқа — то доираи давра ҳамчун UUID-и урён набарояд. */
  const unitLabels = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of linkRows) {
      map.set(row.id, row.unit_number === "" ? row.unit : row.unit_number);
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkKey]);

  const today = todayIso();

  const periodColumns: ReadonlyArray<CustomersColumn<StaffWarrantyPeriod>> = [
    {
      key: "warranty_type",
      header: ct("customers.warranty.field.type"),
      render: (row) => ct(`${CUSTOMERS_NAMESPACES.warrantyType}.${row.warranty_type}`),
    },
    {
      key: "starts_at",
      header: ct("customers.warranty.field.startsAt"),
      render: (row) => dateText(row.starts_at),
    },
    {
      key: "ends_at",
      header: ct("customers.warranty.field.endsAt"),
      render: (row) => dateText(row.ends_at),
    },
    {
      key: "state",
      header: ct("customers.field.status"),
      render: (row) => {
        const started = row.starts_at <= today;
        const ended = row.ends_at < today;
        const key = !started
          ? "customers.warranty.state.future"
          : ended
            ? "customers.warranty.state.expired"
            : "customers.warranty.state.active";
        const tone: CustomersTone = !started ? "neutral" : ended ? "muted" : "success";
        return <CustomersStatusBadge label={ct(key)} tone={tone} />;
      },
    },
    {
      key: "scope",
      header: ct("customers.warranty.field.scope"),
      hideOnMobile: true,
      render: (row) => {
        if (row.property !== null) {
          return unitLabels.get(row.property) ?? ct("customers.warranty.scope.unit");
        }
        if (row.unit !== null) return ct("customers.warranty.scope.unit");
        if (row.project !== null) return ct("customers.warranty.scope.project");
        return "—";
      },
    },
  ];

  const requestColumns: ReadonlyArray<CustomersColumn<StaffWarrantyRequest>> = [
    {
      key: "request_number",
      header: ct("customers.warranty.field.number"),
      render: (row) => row.request_number,
    },
    {
      key: "category",
      header: ct("customers.warranty.field.category"),
      render: (row) => ct(`${CUSTOMERS_NAMESPACES.warrantyRequestCategory}.${row.category}`),
    },
    {
      key: "status",
      header: ct("customers.field.status"),
      render: (row) => (
        <CustomersStatusBadge
          code={row.status}
          namespace={CUSTOMERS_NAMESPACES.warrantyRequestStatus}
          toneMap={WARRANTY_STATUS_TONES}
        />
      ),
    },
    {
      key: "created_at",
      header: ct("customers.field.createdAt"),
      hideOnMobile: true,
      render: (row) => dateText(row.created_at),
    },
    {
      key: "scheduled_at",
      header: ct("customers.warranty.field.scheduledAt"),
      hideOnMobile: true,
      render: (row) => dateText(row.scheduled_at),
    },
  ];

  const periodRows = periods.data ?? [];
  const periodsLoading = links.loading || periods.loading;
  const periodsError = links.error ?? periods.error;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CustomersPanel
        title={ct("customers.warranty.periods.title")}
        actions={
          canManageWarranty && canReadProperties ? (
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              onClick={() => {
                setPropertyId(linkRows[0]?.id ?? "");
                setStartsAt(today);
                setEndsAt("");
                setCreateOpen(true);
              }}
            >
              {ct("customers.warranty.create")}
            </button>
          ) : null
        }
      >
        {!canReadProperties ? (
          <CustomersErrorState
            variant="forbidden"
            message={ct("customers.warranty.periods.needLinks")}
            requiredPermission={CUSTOMERS_PERMISSIONS.manage}
            compact
          />
        ) : periodsError ? (
          <CustomersErrorState
            message={errors.message(periodsError)}
            requestId={errors.requestId(periodsError)}
            onRetry={() => {
              links.reload();
              periods.reload();
            }}
            compact
          />
        ) : !periodsLoading && periodRows.length === 0 ? (
          <CustomersEmptyState
            compact
            title={ct("customers.warranty.periods.empty")}
            hint={ct("customers.warranty.periods.emptyHint")}
          />
        ) : (
          <CustomersTable
            columns={periodColumns}
            rows={periodRows}
            rowKey={(row) => row.id}
            caption={ct("customers.warranty.periods.caption")}
            loading={periodsLoading}
          />
        )}
      </CustomersPanel>

      <CustomersPanel title={ct("customers.warranty.requests.title")}>
        <ol className="bhcu-stepper" aria-label={ct("customers.field.status")}>
          {WARRANTY_LIFECYCLE.map((code, index) => (
            <li key={code} className="bhcu-step" data-state="pending">
              <span className="bhcu-step-index" aria-hidden="true">
                {index + 1}
              </span>
              {ct(`${CUSTOMERS_NAMESPACES.warrantyRequestStatus}.${code}`)}
            </li>
          ))}
        </ol>
        {requests.error ? (
          <CustomersErrorState
            message={errors.message(requests.error)}
            requestId={errors.requestId(requests.error)}
            onRetry={requests.reload}
            compact
          />
        ) : !requests.loading && requests.items.length === 0 ? (
          <CustomersEmptyState
            compact
            title={ct("customers.warranty.requests.empty")}
            hint={ct("customers.warranty.requests.emptyHint")}
          />
        ) : (
          <CustomersTable
            columns={requestColumns}
            rows={requests.items}
            rowKey={(row) => row.id}
            caption={ct("customers.warranty.requests.caption")}
            loading={requests.loading}
          />
        )}

        <CustomersPagination
          page={requests.page}
          pageCount={requests.pageCount}
          count={requests.count}
          pageSize={requests.pageSize}
          onPage={requests.setPage}
          disabled={requests.loading}
        />
      </CustomersPanel>

      {/* --- сохтани давраи кафолат (роҳи ислоҳи сатри худкор) --- */}
      <CustomersDialog
        open={createOpen}
        title={ct("customers.warranty.create")}
        message={ct("customers.warranty.createHint")}
        pending={create.loading}
        error={create.error ? errors.message(create.error) : null}
        confirmDisabled={propertyId === "" || startsAt === "" || endsAt === ""}
        onConfirm={() => void create.mutate()}
        onCancel={() => setCreateOpen(false)}
      >
        {linkRows.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            {ct("customers.warranty.noProperties")}
          </p>
        ) : (
          <CustomersField
            label={ct("customers.warranty.field.property")}
            htmlFor="customers-warranty-property"
            required
            error={errors.fieldErrors(create.error).property}
          >
            {({ describedBy, invalid }) => (
              <select
                id="customers-warranty-property"
                value={propertyId}
                aria-describedby={describedBy}
                style={controlStyle(invalid)}
                onChange={(event) => setPropertyId(event.target.value)}
              >
                {linkRows.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.unit_number === "" ? row.unit : row.unit_number}
                  </option>
                ))}
              </select>
            )}
          </CustomersField>
        )}

        <CustomersField
          label={ct("customers.warranty.field.type")}
          htmlFor="customers-warranty-type"
        >
          {({ describedBy }) => (
            <select
              id="customers-warranty-type"
              value={warrantyType}
              aria-describedby={describedBy}
              style={controlStyle(false)}
              onChange={(event) => setWarrantyType(event.target.value as WarrantyType)}
            >
              {WARRANTY_TYPES.map((code) => (
                <option key={code} value={code}>
                  {ct(`${CUSTOMERS_NAMESPACES.warrantyType}.${code}`)}
                </option>
              ))}
            </select>
          )}
        </CustomersField>

        <CustomersField
          label={ct("customers.warranty.field.startsAt")}
          htmlFor="customers-warranty-starts"
          required
          error={errors.fieldErrors(create.error).starts_at}
        >
          {({ describedBy, invalid }) => (
            <input
              id="customers-warranty-starts"
              type="date"
              value={startsAt}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setStartsAt(event.target.value)}
            />
          )}
        </CustomersField>

        <CustomersField
          label={ct("customers.warranty.field.endsAt")}
          htmlFor="customers-warranty-ends"
          required
          error={errors.fieldErrors(create.error).ends_at}
        >
          {({ describedBy, invalid }) => (
            <input
              id="customers-warranty-ends"
              type="date"
              value={endsAt}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setEndsAt(event.target.value)}
            />
          )}
        </CustomersField>

        <CustomersField
          label={ct("customers.warranty.field.terms")}
          htmlFor="customers-warranty-terms"
          error={errors.fieldErrors(create.error).terms}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="customers-warranty-terms"
              rows={3}
              value={terms}
              aria-describedby={describedBy}
              style={controlStyle(invalid)}
              onChange={(event) => setTerms(event.target.value)}
            />
          )}
        </CustomersField>
      </CustomersDialog>
    </div>
  );
}
