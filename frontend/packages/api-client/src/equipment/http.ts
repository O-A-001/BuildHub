// Дарзи (seam) HTTP-и модули таҷҳизот — ҳамон нақшаи `construction/http.ts`.

import type { Paginated } from "@buildhub/types";
import type { QueryParams } from "../index";

/** Ҳамаи амалиётҳои HTTP, ки домен-ҳои таҷҳизот лозим доранд. */
export interface EquipmentHttp {
  /** `GET`-и рӯйхати саҳифабандишуда. */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /** `GET`-и як объект. */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /** `POST` — сохтан ё amali домен (`/assign/`, `/return/` ва ғ.). */
  post<T>(path: string, body?: unknown): Promise<T>;
  /** `PATCH` — навсозии қисман. */
  patch<T>(path: string, body: unknown): Promise<T>;
  /** `DELETE` бо БАДАН — `expected_version` аз бадани дархост хонда мешавад. */
  del(path: string, body?: unknown): Promise<void>;
  /** Ба бадан `expected_version` илова мекунад (optimistic locking). */
  withVersion<T extends object>(
    body: T,
    expectedVersion: number
  ): T & { expected_version: number };
}

/**
 * Реша-и ҳамаи роҳҳои модул. Префикси `equipment/` дар
 * `apps/common/api/urls_v1.py` аст; router боз prefix-и `equipment`-ро
 * барои худи ресурс дорад (`/equipment/equipment/`).
 */
export const EQUIPMENT_ROOT = "/equipment/";

// Конвенсияи файлҳои домен ҳамон қоидаҳои `procurement/http.ts` аст.
