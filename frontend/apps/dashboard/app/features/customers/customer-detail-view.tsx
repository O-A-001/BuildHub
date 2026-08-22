"use client";

// Мизи кории ЯК муштарӣ (§76) — `/customers/{customerId}`.
//
// Таб дар URL зиндагӣ мекунад (`?tab=payments`), то истинод ба ҳамон бахш
// нусхабардорӣ шавад ва тугмаи «бозгашт»-и браузер кор кунад.
//
// *** ЧАРО «КАФОЛАТ» БАЪДИ «ҚАБУЛ» МЕИСТАД ***
// Тартиби табҳо тартиби ҲАЁТИ воқеии муштарӣ аст, на тартиби модулҳо: кафолат
// маҳз аз лаҳзаи анҷоми супоридан оғоз меёбад (ҳамон ҷо `WarrantyPeriod`
// ХУДКОР сохта мешавад). Гузоштани он пеш аз «Қабул» кормандро водор мекард
// давраеро ҷустуҷӯ кунад, ки ҳанӯз вуҷуд надорад.

import { useAuth } from "@buildhub/auth";
import { useParams } from "next/navigation";
import type { StaffCustomerDetail } from "@buildhub/types";
import { useQueryState } from "../../components/unit/useQueryState";
import {
  CUSTOMERS_NAMESPACES,
  CUSTOMERS_PERMISSIONS,
  CustomersErrorState,
  CustomersLoadingState,
  CustomersPageHeader,
  CustomersStatusBadge,
  CustomersTabs,
  customersRoutes,
  isForbiddenError,
  isNotFoundError,
  useCustomersError,
  useCustomersQuery,
  useCustomersText,
  type CustomersTabItem,
} from "./shared";
import { CustomerContractsTab } from "./tabs/contracts";
import { CustomerDocumentsTab } from "./tabs/documents";
import { CustomerHandoverTab } from "./tabs/handover";
import { CustomerInstallmentsTab } from "./tabs/installments";
import { CustomerOverviewTab } from "./tabs/overview";
import { CustomerPaymentsTab } from "./tabs/payments";
import { CustomerPropertiesTab } from "./tabs/properties";
import { CustomerRequestsTab } from "./tabs/requests";
import { CustomerTimelineTab } from "./tabs/timeline";
import { CustomerWarrantyTab } from "./tabs/warranty";

/** Тартиби табҳо АЙНАН аз §76. */
const TAB_IDS = [
  "overview",
  "properties",
  "contracts",
  "installments",
  "payments",
  "documents",
  "requests",
  "handover",
  "warranty",
  "timeline",
] as const;

type TabId = (typeof TAB_IDS)[number];

function isTabId(value: string): value is TabId {
  return (TAB_IDS as readonly string[]).includes(value);
}

export function CustomerDetailView() {
  const { ct } = useCustomersText();
  const { client } = useAuth();
  const errors = useCustomersError();

  const params = useParams();
  const raw = params.customerId;
  const customerId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");

  const [state, setState] = useQueryState<{ tab: string }>({ tab: "overview" });
  const activeTab: TabId = isTabId(state.tab) ? state.tab : "overview";

  const customer = useCustomersQuery<StaffCustomerDetail>(
    () => client.customerPortal.staff.customers.get(customerId),
    { enabled: customerId !== "", deps: [customerId] }
  );

  const tabs: readonly CustomersTabItem[] = TAB_IDS.map((id) => ({
    id,
    label: ct(`customers.tab.${id}`),
  }));

  if (customer.loading && customer.data === null) {
    return <CustomersLoadingState variant="panel" rows={4} />;
  }

  if (customer.error !== null || customer.data === null) {
    const variant = isForbiddenError(customer.error)
      ? "forbidden"
      : isNotFoundError(customer.error)
        ? "notFound"
        : "error";
    return (
      <CustomersErrorState
        variant={variant}
        message={errors.message(customer.error)}
        requestId={errors.requestId(customer.error)}
        requiredPermission={
          variant === "forbidden"
            ? errors.requiredPermission(customer.error) || CUSTOMERS_PERMISSIONS.view
            : null
        }
        onRetry={customer.reload}
      />
    );
  }

  const row = customer.data;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CustomersPageHeader
        title={row.display_name === "" ? row.customer_number : row.display_name}
        subtitle={row.customer_number}
        backHref={customersRoutes.list}
        backLabel={ct("customers.list.title")}
        breadcrumbs={[
          { label: ct("customers.common.moduleName"), href: customersRoutes.list },
          { label: row.customer_number },
        ]}
        badges={
          <CustomersStatusBadge
            code={row.portal_status}
            namespace={CUSTOMERS_NAMESPACES.portalStatus}
          />
        }
      />

      <CustomersTabs
        tabs={tabs}
        active={activeTab}
        label={ct("customers.tabs.label")}
        onSelect={(id) => setState({ tab: id })}
      />

      <div role="tabpanel" aria-label={ct(`customers.tab.${activeTab}`)}>
        {activeTab === "overview" ? (
          <CustomerOverviewTab customer={row} onReload={customer.reload} />
        ) : null}
        {activeTab === "properties" ? <CustomerPropertiesTab customerId={row.id} /> : null}
        {activeTab === "contracts" ? <CustomerContractsTab customerId={row.id} /> : null}
        {activeTab === "installments" ? <CustomerInstallmentsTab customerId={row.id} /> : null}
        {activeTab === "payments" ? <CustomerPaymentsTab customerId={row.id} /> : null}
        {activeTab === "documents" ? <CustomerDocumentsTab customerId={row.id} /> : null}
        {activeTab === "requests" ? <CustomerRequestsTab customerId={row.id} /> : null}
        {activeTab === "handover" ? <CustomerHandoverTab customerId={row.id} /> : null}
        {activeTab === "warranty" ? <CustomerWarrantyTab customerId={row.id} /> : null}
        {activeTab === "timeline" ? <CustomerTimelineTab customerId={row.id} /> : null}
      </div>
    </div>
  );
}
