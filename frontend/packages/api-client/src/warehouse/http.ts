// Дарзи (seam) HTTP-и модули анбор — ҳамон нақшаи `construction/http.ts`.

import type { Paginated } from "@buildhub/types";
import type { QueryParams } from "../index";

/**
 * Ҳамаи амалиётҳои HTTP, ки домен-ҳои анбор лозим доранд.
 * Рӯйхат қасдан МАҲДУД аст — сарлавҳаҳо, refresh ва parse-и envelope-и
 * хато кори `ApiClient` мемонанд.
 */
export interface WarehouseHttp {
  /** `GET`-и рӯйхати саҳифабандишуда. */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /** `GET`-и як объект ё ҷавоби ғайрисаҳифабандӣ. */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /** `POST` — сохтан ё amali ҳуҷҷат (`/post/`, `/approve/` ва ғ.). */
  post<T>(path: string, body?: unknown): Promise<T>;
  /** `PATCH` — навсозии қисман (танҳо феҳрист ва анбор/ҷойгирҳо). */
  patch<T>(path: string, body: unknown): Promise<T>;
  /**
   * `DELETE` бо БАДАН — `expected_version` аз бадани дархост хонда
   * мешавад; `?expected_version=…` дар query 400 медиҳад.
   */
  del(path: string, body?: unknown): Promise<void>;
  /** Ба бадан `expected_version` илова мекунад (optimistic locking). */
  withVersion<T extends object>(
    body: T,
    expectedVersion: number
  ): T & { expected_version: number };
}

/**
 * Реша-и ҳамаи роҳҳои модул. Префикси `warehouse/` дар
 * `apps/common/api/urls_v1.py` гузошта шудааст.
 */
export const WAREHOUSE_ROOT = "/warehouse/";

// Конвенсияи файлҳои домен ҳамон қоидаҳои `procurement/http.ts` аст:
// типҳо танҳо аз `packages/types/src/warehouse/*`, роҳҳо нисбӣ бо `/`,
// филтрҳо бо spread, mutation-ҳо бо `withVersion`, гузаришҳо аз backend.
