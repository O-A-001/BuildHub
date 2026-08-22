// Мизи кории КОРМАНД барои муштариён — `/customers/…` (Phase 9.1–9.2).
//
// *** ЧАРО ФАЗОИ НОМҲОИ ҶУДОГОНА `staff` ***
// Ҳамон домен, вале сарҳади ДИГАР. `client.customerPortal.staff.*` дар код
// ошкоро мегӯяд «ин дархости КОРМАНД аст» — ва тести изолятсияи
// `apps/customer-portal` метавонад маҳз ҳамин калимаро манъ кунад, бе он ки
// ҳар роҳро аз назар гузаронад.
//
// *** ТАРТИБИ РОҲҲО ***
// `CustomerViewSet` бо префикси ХОЛӢ сабт шудааст, бинобар ин
// `/customers/{id}/` ва `/customers/property-links/` дар як фазо зиндагӣ
// мекунанд. Дар backend `property-links` ПЕШ аз router-и холӣ сабт мешавад;
// дар ин ҷо ҳам роҳи собит ҳамчун собит навишта мешавад, на ҳамчун `${id}`.

import type {
  CustomerInvitationResult,
  CustomerInviteBody,
  CustomerPropertyTransitionBody,
  CustomerStatusBody,
  Paginated,
  StaffCustomerCreateBody,
  StaffCustomerDetail,
  StaffCustomerFilters,
  StaffCustomerListItem,
  StaffCustomerPropertyCreateBody,
  StaffCustomerPropertyLink,
  StaffCustomerTimelineRow,
  StaffCustomerUpdateBody,
  StaffPropertyLinkFilters,
  UUID,
} from "@buildhub/types";
import { STAFF_ROOT, type CustomerPortalHttp } from "./http";
import {
  createStaffContractsApi,
  createStaffDocumentsApi,
  createStaffInstallmentPlansApi,
  createStaffPaymentProofsApi,
  createStaffPaymentsApi,
} from "./staffBilling";
import {
  createStaffHandoverPolicyApi,
  createStaffHandoverTemplatesApi,
  createStaffHandoversApi,
} from "./staffHandover";
import { createStaffProgressPublicationsApi } from "./staffProgress";
import { createStaffRequestsApi } from "./staffRequests";
import {
  createStaffWarrantyPeriodsApi,
  createStaffWarrantyRequestsApi,
} from "./staffWarranty";

/** `/customers/property-links/` — роҳи СОБИТ (пеш аз `{id}` меистад). */
const PROPERTY_LINKS = `${STAFF_ROOT}property-links/`;

function customerPath(customerId: UUID): string {
  return `${STAFF_ROOT}${customerId}/`;
}

export function createStaffCustomersApi(http: CustomerPortalHttp) {
  return {
    list(params?: StaffCustomerFilters): Promise<Paginated<StaffCustomerListItem>> {
      return http.getList<StaffCustomerListItem>(STAFF_ROOT, { ...params });
    },

    get(customerId: UUID): Promise<StaffCustomerDetail> {
      return http.get<StaffCustomerDetail>(customerPath(customerId));
    },

    /**
     * Профили портал барои контакти МАВҶУДАи CRM.
     *
     * `customer_number` фиристода намешавад — он autogen ва тағйирнопазир
     * аст; `expected_version` низ не — сатр ҳанӯз вуҷуд надорад.
     */
    create(body: StaffCustomerCreateBody): Promise<StaffCustomerDetail> {
      return http.post<StaffCustomerDetail>(STAFF_ROOT, body);
    },

    /** PATCH: танҳо забон ва ёддошти дохилӣ; версия ҲАТМист. */
    update(
      customerId: UUID,
      body: StaffCustomerUpdateBody,
      expectedVersion: number
    ): Promise<StaffCustomerDetail> {
      return http.patch<StaffCustomerDetail>(
        customerPath(customerId),
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Soft-delete бо версия дар БАДАН. Сессияҳои фаъоли муштарӣ дар ҳамон
     * транзаксия бекор мешаванд (`revoke_customer_sessions`).
     */
    remove(customerId: UUID, expectedVersion: number): Promise<void> {
      return http.del(customerPath(customerId), http.withVersion({}, expectedVersion));
    },
  };
}

export function createStaffCustomerPropertiesApi(http: CustomerPortalHttp) {
  return {
    /** Алоқаҳои ЯК муштарӣ — `GET /customers/{id}/properties/`. */
    list(
      customerId: UUID,
      params?: StaffPropertyLinkFilters
    ): Promise<Paginated<StaffCustomerPropertyLink>> {
      return http.getList<StaffCustomerPropertyLink>(`${customerPath(customerId)}properties/`, {
        ...params,
      });
    },

    /**
     * Бастани объект ба муштарӣ — `POST /customers/{id}/properties/link/`.
     * Сатр ҳанӯз нест, бинобар ин версия намеравад (idempotency-key ҳаст).
     */
    create(
      customerId: UUID,
      body: StaffCustomerPropertyCreateBody
    ): Promise<StaffCustomerPropertyLink> {
      return http.post<StaffCustomerPropertyLink>(
        `${customerPath(customerId)}properties/link/`,
        body
      );
    },

    /**
     * Гузариши ҳолати алоқа — `POST /customers/{id}/properties/{link}/status/`.
     * Матритсаи гузариш дар `services_property.transition_property` аст;
     * frontend ҳеҷ гоҳ онро такрор намекунад.
     */
    transition(
      customerId: UUID,
      linkId: UUID,
      body: CustomerPropertyTransitionBody,
      expectedVersion: number
    ): Promise<StaffCustomerPropertyLink> {
      return http.post<StaffCustomerPropertyLink>(
        `${customerPath(customerId)}properties/${linkId}/status/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Рӯйхати ҲАМАИ алоқаҳои ширкат — роҳи СОБИТи `property-links/`. */
    links(params?: StaffPropertyLinkFilters): Promise<Paginated<StaffCustomerPropertyLink>> {
      return http.getList<StaffCustomerPropertyLink>(PROPERTY_LINKS, { ...params });
    },

    /** Як алоқа аз рӯйхати умумӣ (танҳо хондан). */
    getLink(linkId: UUID): Promise<StaffCustomerPropertyLink> {
      return http.get<StaffCustomerPropertyLink>(`${PROPERTY_LINKS}${linkId}/`);
    },
  };
}

export function createStaffCustomerPortalApi(http: CustomerPortalHttp) {
  return {
    customers: createStaffCustomersApi(http),
    properties: createStaffCustomerPropertiesApi(http),

    // --- 9.3–9.5: молия ва ҳуҷҷатҳо (роҳҳои СОБИТи `/customers/…`) --------
    contracts: createStaffContractsApi(http),
    documents: createStaffDocumentsApi(http),
    installmentPlans: createStaffInstallmentPlansApi(http),
    payments: createStaffPaymentsApi(http),
    paymentProofs: createStaffPaymentProofsApi(http),

    // --- 9.6–9.7: нашри пешрафт ва дархостҳо (боз ҳам роҳҳои СОБИТ) --------
    // Ҳарду ПЕШ аз router-и холии `CustomerViewSet` сабт шудаанд, бинобар ин
    // `progress-publications` ва `requests` ҳеҷ гоҳ ҳамчун `{customerId}`
    // хонда намешаванд.
    progressPublications: createStaffProgressPublicationsApi(http),
    requests: createStaffRequestsApi(http),

    // --- 9.8: супоридан ва кафолат (боз ҳам роҳҳои СОБИТ) ------------------
    handovers: createStaffHandoversApi(http),
    /**
     * Сиёсати супоридани ШИРКАТ — singleton, аз саҳифаи ТАНЗИМОТ даъват
     * мешавад, на аз кортаи муштарӣ.
     */
    handoverPolicy: createStaffHandoverPolicyApi(http),
    /**
     * ШАБЛОНи рӯйхати санҷиш — низ аз саҳифаи ТАНЗИМОТ идора мешавад.
     *
     * Бе ин API шаблон танҳо аз `seed_portal` пайдо мешуд ва ҳар ширкати
     * ВОҚЕӢ рӯйхати санҷиши ХОЛӢ мегирифт.
     */
    handoverTemplates: createStaffHandoverTemplatesApi(http),
    warrantyPeriods: createStaffWarrantyPeriodsApi(http),
    warrantyRequests: createStaffWarrantyRequestsApi(http),

    /**
     * `GET /customers/{id}/timeline/` — ҳикояи КОРИИ муштарӣ (§77).
     *
     * Сатрҳо аз ҷадвалҳои ДОМЕН ҷамъ мешаванд, на аз `AuditEvent`, ва ҷавоб
     * саҳифабандӣ НАМЕШАВАД (то 100 сатр аз навтарин ба кӯҳна).
     */
    timeline(customerId: UUID): Promise<StaffCustomerTimelineRow[]> {
      return http.get<StaffCustomerTimelineRow[]>(`${customerPath(customerId)}timeline/`);
    },

    /**
     * Даъвати муштарӣ ба портал — `POST /customers/{id}/invite/`.
     *
     * Токени хом ТАНҲО дар dev/QA бармегардад; дар production ҳарду майдон
     * `null`-анд ва линк аз SMS/email меравад.
     */
    invite(customerId: UUID, body: CustomerInviteBody = {}): Promise<CustomerInvitationResult> {
      return http.post<CustomerInvitationResult>(`${customerPath(customerId)}invite/`, body);
    },

    /**
     * Тағйири ҳолати портал — `POST /customers/{id}/status/`.
     * ЯГОНА роҳи тағйири `portal_status` (PATCH онро намебинад).
     */
    status(
      customerId: UUID,
      body: CustomerStatusBody,
      expectedVersion: number
    ): Promise<StaffCustomerDetail> {
      return http.post<StaffCustomerDetail>(
        `${customerPath(customerId)}status/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export type StaffCustomerPortalApi = ReturnType<typeof createStaffCustomerPortalApi>;
