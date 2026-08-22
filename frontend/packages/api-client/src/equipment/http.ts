// Дарзи (seam) HTTP-и модули таҷҳизот — ҳамон нақшаи `construction/http.ts`.

import type { Paginated } from "@buildhub/types";
import type { QueryParams } from "../index";

/** Ҳамаи амалиётҳои HTTP, ки домен-ҳои таҷҳизот лозим доранд. */
export interface EquipmentHttp {
  /** `GET`-и рӯйхати саҳифабандишуда. */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /** `GET`-и як объект. */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /**
   * `POST` — сохтан ё amali домен (`/assign/`, `/return/` ва ғ.).
   *
   * *** ЧАРО ПАРАМЕТРИ СЕЮМ ***
   *
   * Дар `apps/equipment` ҳар навишти муҳим бо `@idempotent(..., required=False)`
   * пӯшида шудааст — яъне сервер калидро аз рӯзи аввал қабул мекард. Вале то
   * ин ҷо имзо танҳо `(path, body)` буд ва адаптери `ApiClient` онро ба
   * `this.post` мебаст, ки сарлавҳаи иловагӣ намебарад: калид дар байни роҳ
   * ГУМ мешуд ва тамоми ҳимоя хомӯшона беэътибор мемонд. Исботи зинда — ду
   * POST-и айнан якхела ба `/purchase-requests/` ду ҳуҷҷати ҷудо доданд.
   *
   * Ихтиёрӣ аст — ҳамаи даъватҳои мавҷуд бе тағйир кор мекунанд. Ҳамон
   * қарордоди `ConstructionHttp.post`.
   */
  post<T>(path: string, body?: unknown, idempotencyKey?: string): Promise<T>;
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
