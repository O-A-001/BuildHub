// API-и пойдевори таъминот — `/procurement/settings/` ва
// `/procurement/approval-policies/`.
//
// ЭЗОҲ: типҳо аз роҳи амиқи пакет ворид мешаванд, зеро barrel-и глобалии
// `@buildhub/types` то wiring-и оркестратор домени навро содир намекунад.
// Пас аз wiring ҳарду роҳ кор мекунанд — иваз кардан ҳатмӣ нест.

import type { Paginated, UUID } from "@buildhub/types";
import type {
  ApprovalPolicy,
  ApprovalPolicyCreateBody,
  ApprovalPolicyUpdateBody,
  ProcurementListParams,
  ProcurementSettings,
  ProcurementSettingsUpdateBody,
} from "@buildhub/types/src/procurement";
import { PROCUREMENT_ROOT, type ProcurementHttp } from "./http";

const SETTINGS = `${PROCUREMENT_ROOT}settings/`;
const POLICIES = `${PROCUREMENT_ROOT}approval-policies/`;

/** Филтрҳои рӯйхати сиёсатҳо (`filterset_fields`). */
export type ApprovalPolicyFilters = ProcurementListParams & {
  document_type?: string;
  is_active?: boolean;
};

export function createProcurementSettingsApi(http: ProcurementHttp) {
  return {
    /**
     * `GET settings/` singleton-и ширкатро БЕ рӯйхат бармегардонад
     * (`list` дар backend override шудааст) ва дар аввалин хониш онро
     * lazily месозад.
     */
    get(): Promise<ProcurementSettings> {
      return http.get<ProcurementSettings>(SETTINGS);
    },

    /** `PATCH settings/{id}/` — версия ҳатмист (`InventoryViewSetMixin`). */
    update(
      id: UUID,
      body: ProcurementSettingsUpdateBody,
      expectedVersion: number
    ): Promise<ProcurementSettings> {
      return http.patch<ProcurementSettings>(
        `${SETTINGS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export function createApprovalPoliciesApi(http: ProcurementHttp) {
  return {
    list(params?: ApprovalPolicyFilters): Promise<Paginated<ApprovalPolicy>> {
      return http.getList<ApprovalPolicy>(POLICIES, { ...params });
    },

    get(id: UUID): Promise<ApprovalPolicy> {
      return http.get<ApprovalPolicy>(`${POLICIES}${id}/`);
    },

    create(body: ApprovalPolicyCreateBody, idempotencyKey?: string): Promise<ApprovalPolicy> {
      return http.post<ApprovalPolicy>(POLICIES, body, idempotencyKey);
    },

    /** `steps` занҷири ПУРРАИ навро иваз мекунад, на patch-и қадам. */
    update(
      id: UUID,
      body: ApprovalPolicyUpdateBody,
      expectedVersion: number
    ): Promise<ApprovalPolicy> {
      return http.patch<ApprovalPolicy>(
        `${POLICIES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Soft-delete бо версияи ҳатмӣ — қадамҳо низ soft-delete мешаванд. */
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${POLICIES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export type ProcurementSettingsApi = ReturnType<typeof createProcurementSettingsApi>;
export type ApprovalPoliciesApi = ReturnType<typeof createApprovalPoliciesApi>;
