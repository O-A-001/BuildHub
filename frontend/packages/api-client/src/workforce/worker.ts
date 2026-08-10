// API-и феҳристи кормандон (Phase 8.1) — `workers/`, `worker-addresses/`,
// `worker-emergency-contacts/`.
//
// *** PII ***
// Сатрҳои тобеъ (`worker-addresses/`, `worker-emergency-contacts/`) ҲАТТО
// барои list `workforce.view_sensitive` мехоҳанд; бе он 403 меояд — UI бояд
// онро ҳамчун «дастрасӣ маҳдуд» нишон диҳад, на ҳамчун хатои тасодуфӣ.

import type {
  Paginated,
  UUID,
  Worker,
  WorkerAddress,
  WorkerAddressWriteBody,
  WorkerChildFilters,
  WorkerCreateBody,
  WorkerEmergencyContact,
  WorkerEmergencyContactWriteBody,
  WorkerFilters,
  WorkerWriteBody,
  WorkforceTransitionBody,
} from "@buildhub/types";
import { WORKFORCE_ROOT, type WorkforceHttp } from "./http";

const WORKERS = `${WORKFORCE_ROOT}workers/`;
const ADDRESSES = `${WORKFORCE_ROOT}worker-addresses/`;
const EMERGENCY_CONTACTS = `${WORKFORCE_ROOT}worker-emergency-contacts/`;

export function createWorkersApi(http: WorkforceHttp) {
  return {
    list(params?: WorkerFilters): Promise<Paginated<Worker>> {
      return http.getList<Worker>(WORKERS, { ...params });
    },

    get(id: UUID): Promise<Worker> {
      return http.get<Worker>(`${WORKERS}${id}/`);
    },

    /** `worker_number` autogen аст — дар бадан фиристода намешавад. */
    create(body: WorkerCreateBody): Promise<Worker> {
      return http.post<Worker>(WORKERS, body);
    },

    /** PATCH статусро намебинад — гузаришҳо танҳо аз action-ҳо. */
    update(id: UUID, body: WorkerWriteBody, expectedVersion: number): Promise<Worker> {
      return http.patch<Worker>(`${WORKERS}${id}/`, http.withVersion(body, expectedVersion));
    },

    /** Soft-delete бо версияи ҳатмӣ дар БАДАН (ниг. `WorkforceHttp.del`). */
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${WORKERS}${id}/`, http.withVersion({}, expectedVersion));
    },

    // --- гузаришҳои ҳолат (матритса дар service-и backend) -------------------
    activate(id: UUID, body: WorkforceTransitionBody, expectedVersion: number): Promise<Worker> {
      return http.post<Worker>(
        `${WORKERS}${id}/activate/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Сабаб ҲАТМист (қоидаи service) — бе он 422 меояд. */
    suspend(id: UUID, body: WorkforceTransitionBody, expectedVersion: number): Promise<Worker> {
      return http.post<Worker>(`${WORKERS}${id}/suspend/`, http.withVersion(body, expectedVersion));
    },

    /** Сабаб ҲАТМист; профили кӯҳна таърихи худро нигоҳ медорад. */
    terminate(id: UUID, body: WorkforceTransitionBody, expectedVersion: number): Promise<Worker> {
      return http.post<Worker>(
        `${WORKERS}${id}/terminate/`,
        http.withVersion(body, expectedVersion)
      );
    },

    archive(id: UUID, body: WorkforceTransitionBody, expectedVersion: number): Promise<Worker> {
      return http.post<Worker>(`${WORKERS}${id}/archive/`, http.withVersion(body, expectedVersion));
    },

    restore(id: UUID, body: WorkforceTransitionBody, expectedVersion: number): Promise<Worker> {
      return http.post<Worker>(`${WORKERS}${id}/restore/`, http.withVersion(body, expectedVersion));
    },
  };
}

export function createWorkerAddressesApi(http: WorkforceHttp) {
  return {
    /** Танҳо бо `workforce.view_sensitive` — ҳатто рӯйхат. */
    list(params?: WorkerChildFilters): Promise<Paginated<WorkerAddress>> {
      return http.getList<WorkerAddress>(ADDRESSES, { ...params });
    },

    get(id: UUID): Promise<WorkerAddress> {
      return http.get<WorkerAddress>(`${ADDRESSES}${id}/`);
    },

    create(body: WorkerAddressWriteBody & { worker: UUID }): Promise<WorkerAddress> {
      return http.post<WorkerAddress>(ADDRESSES, body);
    },

    update(
      id: UUID,
      body: WorkerAddressWriteBody,
      expectedVersion: number
    ): Promise<WorkerAddress> {
      return http.patch<WorkerAddress>(`${ADDRESSES}${id}/`, http.withVersion(body, expectedVersion));
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${ADDRESSES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createWorkerEmergencyContactsApi(http: WorkforceHttp) {
  return {
    /** Танҳо бо `workforce.view_sensitive` — ҳатто рӯйхат. */
    list(params?: WorkerChildFilters): Promise<Paginated<WorkerEmergencyContact>> {
      return http.getList<WorkerEmergencyContact>(EMERGENCY_CONTACTS, { ...params });
    },

    get(id: UUID): Promise<WorkerEmergencyContact> {
      return http.get<WorkerEmergencyContact>(`${EMERGENCY_CONTACTS}${id}/`);
    },

    create(
      body: WorkerEmergencyContactWriteBody & { worker: UUID; name: string; phone: string }
    ): Promise<WorkerEmergencyContact> {
      return http.post<WorkerEmergencyContact>(EMERGENCY_CONTACTS, body);
    },

    update(
      id: UUID,
      body: WorkerEmergencyContactWriteBody,
      expectedVersion: number
    ): Promise<WorkerEmergencyContact> {
      return http.patch<WorkerEmergencyContact>(
        `${EMERGENCY_CONTACTS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${EMERGENCY_CONTACTS}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export type WorkersApi = ReturnType<typeof createWorkersApi>;
export type WorkerAddressesApi = ReturnType<typeof createWorkerAddressesApi>;
export type WorkerEmergencyContactsApi = ReturnType<typeof createWorkerEmergencyContactsApi>;
