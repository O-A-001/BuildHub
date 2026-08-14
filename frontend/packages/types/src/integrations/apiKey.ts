// Типҳои КАЛИДИ API (Phase 12) — `backend/apps/integrations/serializers_api_key.py`.
//
// *** ДУ ТИПИ ҶАВОБ, НА ЯК БО МАЙДОНИ ИХТИЁРӢ ***
// Ҳамон қарори backend, айнан такрор карда мешавад дар типҳо: `ApiKey` майдони
// `key` УМУМАН надорад — на `string | null`, на `key?: string`. Майдони
// «баъзан пур» дар TypeScript хатарноктар аст, ки дар Python: як
// `key ?? ""`-и бепарво дар ҷадвали рӯйхат компилятсия мешавад ва ҳеҷ гейт
// онро намебинад. `ApiKeyCreated` (ворисӣ) ягона типест, ки сирри хом дорад,
// ва он танҳо аз ду ҷавоб бармегардад: `POST /api-keys/` ва
// `POST /api-keys/{id}/rotate/`.

import type { ISODateTime, UUID } from "../index";
import type { IntegrationScopeCodeLike, IntegrationScopeModule } from "./common";

/** Ҳолати калид — `models_api_key.ApiKeyStatus`; гузариш ҳамеша якҷониба. */
export const API_KEY_STATUSES = ["active", "revoked", "expired"] as const;

export type ApiKeyStatus = (typeof API_KEY_STATUSES)[number];
export type ApiKeyStatusLike = ApiKeyStatus | (string & {});

/**
 * Як банди каталоги `GET /api/v1/integrations/scopes/`.
 *
 * `name_key`/`description_key` калидҳои i18n мебошанд, на матни тайёр:
 * backend забони мизоҷро ҳеҷ гоҳ тахмин намекунад (ҳамон қарори
 * `feature_registry`-и Phase 11).
 */
export interface IntegrationScopeDefinition {
  code: IntegrationScopeCodeLike;
  name_key: string;
  description_key: string;
  module: IntegrationScopeModule | (string & {});
  /**
   * Оё ин доира маълумотро ТАҒЙИР дода метавонад.
   *
   * На танҳо маълумотист: throttle-и `api_ext_write` ва баҳогузории хатари UI
   * маҳз ба ҳамин парчам такя мекунанд, бинобар ин интихобкунандаи доира
   * бандҳои `write`-ро бо тамғаи ҷудо нишон медиҳад.
   */
  write: boolean;

  /**
   * Иҷозатҳое, ки узвият бояд ҲАМАИ онҳоро дошта бошад
   * (`ScopeDefinition.required_permissions`).
   *
   * Мантиқи «ҳама», на «яке аз»: як endpoint-и берунӣ метавонад аз ду ҷадвал
   * маълумот гирад (`properties.read` = бино + квартира) ва «яке аз» дари
   * нимкушода мемонд.
   */
  required_permissions: string[];

  /**
   * Оё КОРБАРИ ҶОРӢ ин доираро ба калид дода метавонад.
   *
   * *** ЧАРО ИН МАЙДОН БА КОРБАР ВОБАСТА АСТ ***
   * Калид ҳуқуқи узвияти созандаро мерос мегирад ва аз он зиёд шуда
   * наметавонад. Бе ин майдон UI ҳамаи 12 доираро фаъол нишон медод, корбар
   * доираеро интихоб мекард, ки худаш надорад — ва `422`-ро пас аз пур кардани
   * тамоми форма мегирифт. Дарвозаи ҲАҚИҚӢ ҳамоно дар backend аст
   * (`guard_scope_privileges`): ин майдон танҳо қулайии UI мебошад ва мизоҷе,
   * ки онро нодида мегирад, ҳеҷ чиз ба даст намеорад.
   */
  grantable: boolean;

  /**
   * Иҷозатҳои НАРАСИДА барои корбари ҷорӣ.
   *
   * Холӣ вақте ки `grantable === true`. UI маҳз ҳамин рӯйхатро дар назди
   * доираи хокистарӣ мебарорад — «дастрасӣ манъ»-и бе ном корбарро водор
   * мекард, ки ҳамаашро аз маъмур пурсад.
   */
  missing_permissions: string[];
}

/**
 * Ҷавоби ХОНИШ: `GET /api-keys/` ва `GET /api-keys/{id}/`.
 *
 * Сирр ин ҷо вуҷуд надорад ва ҳеҷ гоҳ нахоҳад дошт — танҳо `prefix`-и ОШКОР,
 * ки барои шинохти визуалӣ («ин ҳамон калидест, ки ман дар .env гузоштам?»)
 * кофист.
 */
export interface ApiKey {
  id: UUID;
  name: string;
  /** Қисми ОШКОРи калид — ГЛОБАЛӢ ягона, барои ҷустуҷӯи ЯК-`SELECT`-а. */
  prefix: string;
  scopes: IntegrationScopeCodeLike[];
  status: ApiKeyStatusLike;
  /**
   * Оё калид ҲОЗИР қабул мешавад.
   *
   * `status === "active"` кофӣ НЕСТ: ҳеҷ задачаи даврӣ калидҳои
   * мӯҳлатгузаштаро ба `expired` намегардонад ва набояд гардонад. Сервер
   * мӯҳлатро бо ВАҚТ месанҷад ва натиҷаро маҳз дар ҳамин майдон медиҳад —
   * UI онро аз нав ҳисоб НАМЕКУНАД.
   */
  is_usable: boolean;
  expires_at: ISODateTime | null;
  last_used_at: ISODateTime | null;
  last_used_ip: string | null;
  membership_id: UUID | null;
  created_by_id: UUID | null;
  /** Калиди КӮҲНА, ки ин калид ҷои онро гирифт (занҷири ротатсия). */
  rotated_from_id: UUID | null;
  revoked_at: ISODateTime | null;
  revoke_reason: string;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

/**
 * Ҷавоби СОХТАН ва РОТАТСИЯ — ягона ҷои баромадани сатри хом.
 *
 * *** `key` ЯК БОР МЕОЯД ВА ДИГАР ҲЕҶ ГОҲ ***
 * Дар база танҳо `sha256`-и қисми махфӣ мемонад. Агар корбар ин экранро бе
 * нусхабардорӣ пӯшад, ягона роҳ — ротатсия. Аз ин рӯ UI-и ин ҷавоб ҳеҷ гоҳ
 * онро ба `localStorage`, `sessionStorage`, URL ё `console` намедиҳад ва
 * ҳангоми пӯшидан аз ҳолати React низ тоза мекунад.
 */
export interface ApiKeyCreated extends ApiKey {
  /** `bh_live_<prefix>.<secret>` (дар `DEBUG` — `bh_test_`). */
  key: string;
}

/** Бадани `POST /api-keys/` — `Idempotency-Key` ҲАТМӢ. */
export interface ApiKeyCreateBody {
  name: string;
  /** Ҳадди аққал як доира; коди берун аз реестр `422 api_scope_unknown`. */
  scopes: IntegrationScopeCodeLike[];
  /** `null`/набудан = бе мӯҳлат. */
  expires_at?: ISODateTime | null;
}

/** Бадани `POST /api-keys/{id}/revoke/` — сабаб ихтиёрист. */
export interface ApiKeyRevokeBody {
  reason?: string;
}

/** Филтрҳои `GET /api-keys/`. */
export interface ApiKeyListFilters {
  status?: ApiKeyStatusLike;
  search?: string;
  ordering?: string;
}
