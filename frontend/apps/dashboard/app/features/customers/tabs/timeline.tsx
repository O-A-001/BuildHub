"use client";

// Таби «Timeline» (§77) — `GET /customers/{id}/timeline/`.
//
// *** ЧАРО ИН АУДИТ НЕСТ ***
// Сатрҳо аз ҷадвалҳои ДОМЕН ҷамъ мешаванд (шартнома, пардохт, ҳуҷҷат,
// дархост, супоридан, кафолат), на аз `AuditEvent`. Аудит саволи «кӣ чиро
// тағйир дод»-ро ҷавоб медиҳад, timeline бошад саволи «бо ин муштарӣ чӣ рух
// дод»-ро — ва маҳз дуюмӣ ба корманд лозим аст.
//
// Ҷавоб саҳифабандӣ НАМЕШАВАД (то 100 сатр аз навтарин ба кӯҳна), бинобар ин
// ин ҷо `useCustomersQuery` аст, на `useCustomersList`.

import { useAuth } from "@buildhub/auth";
import type { StaffCustomerTimelineRow, UUID } from "@buildhub/types";
import {
  CUSTOMERS_NAMESPACES,
  CustomersEmptyState,
  CustomersErrorState,
  CustomersPanel,
  CustomersStatusBadge,
  CustomersTable,
  dateTimeText,
  useCustomersError,
  useCustomersQuery,
  useCustomersText,
  type CustomersColumn,
} from "../shared";

export interface CustomerTimelineTabProps {
  customerId: UUID;
}

export function CustomerTimelineTab({ customerId }: CustomerTimelineTabProps) {
  const { ct } = useCustomersText();
  const { client } = useAuth();
  const errors = useCustomersError();

  const timeline = useCustomersQuery<StaffCustomerTimelineRow[]>(
    () => client.customerPortal.staff.timeline(customerId),
    { deps: [customerId] }
  );

  const columns: ReadonlyArray<CustomersColumn<StaffCustomerTimelineRow>> = [
    {
      key: "at",
      header: ct("customers.field.date"),
      render: (row) => dateTimeText(row.at),
    },
    {
      key: "kind",
      header: ct("customers.timeline.kind"),
      render: (row) => (
        // Коди ношинос ба худи код меафтад — рӯйдоди нави backend экранро
        // намешиканад.
        <CustomersStatusBadge
          code={row.kind}
          namespace={CUSTOMERS_NAMESPACES.timelineKind}
          withDot={false}
        />
      ),
    },
    { key: "title", header: ct("customers.timeline.event"), render: (row) => row.title },
    {
      key: "reference",
      header: ct("customers.timeline.reference"),
      hideOnMobile: true,
      render: (row) => (row.reference === "" ? "—" : row.reference),
    },
    {
      key: "status",
      header: ct("customers.field.status"),
      hideOnMobile: true,
      render: (row) => (row.status === "" ? "—" : row.status),
    },
  ];

  const rows = timeline.data ?? [];

  return (
    <CustomersPanel title={ct("customers.timeline.title")}>
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {ct("customers.timeline.hint")}
      </p>

      {timeline.error ? (
        <CustomersErrorState
          message={errors.message(timeline.error)}
          requestId={errors.requestId(timeline.error)}
          onRetry={timeline.reload}
          compact
        />
      ) : null}

      {!timeline.loading && rows.length === 0 && timeline.error === null ? (
        <CustomersEmptyState compact />
      ) : (
        <CustomersTable
          columns={columns}
          rows={rows}
          rowKey={(row) => `${row.kind}-${row.entity_id}-${row.at}`}
          caption={ct("customers.timeline.caption")}
          loading={timeline.loading}
        />
      )}
    </CustomersPanel>
  );
}
