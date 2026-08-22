// Thin API client. Parses the unified error envelope (06-api/errors.md),
// surfaces the request_id, and performs a one-shot refresh on 401.
//
// ҚОИДАҲО:
// * ҳар дархости mutation ҳатман `expected_version` мефиристад — бе он backend
//   400 `expected_version_required` ва бо version-и кӯҳна 409 `stale_version`
//   бармегардонад;
// * ҳар метод-рӯйхат параметрҳои саҳифабандиро (`page`, `page_size`) қабул
//   мекунад ва `Paginated<T>` бармегардонад;
// * гузаришҳои ҳолат ҳеҷ гоҳ дар frontend ҳисоб намешаванд — `allowedActions`.

import type {
  ApiError,
  Branch,
  LoginResponse,
  MeResponse,
  Membership,
  AuditActionOption,
  AuditEvent,
  Paginated,
  Project,
  ProjectSummary,
  ProjectWriteBody,
  Building,
  BuildingWriteBody,
  Block,
  BlockWriteBody,
  Entrance,
  EntranceWriteBody,
  Floor,
  FloorWriteBody,
  UnitType,
  UnitTypeWriteBody,
  UnitDetail,
  UnitListItem,
  UnitListFilters,
  UnitCreateInput,
  UnitUpdateInput,
  UnitChangePriceBody,
  ChangeUnitPriceInput,
  UnitReverseSaleBody,
  UnitStatus,
  UnitStatusHistory,
  UnitPriceHistory,
  AllowedActions,
  AuthDetailResponse,
  LogoutAllResponse,
  UnitFeatureDefinition,
  UnitFeatureDefinitionWriteBody,
  UnitFeatureValue,
  UnitFeatureValueWriteBody,
  FeatureValue,
  ProjectMedia,
  ProjectDocument,
  BuildingMedia,
  BuildingDocument,
  UnitMedia,
  UnitDocument,
  MediaWriteBody,
  DocumentWriteBody,
  DownloadUrl,
  BulkCreateBody,
  BulkCreateResult,
  BulkUpdateBody,
  BulkUpdateResult,
  Chessboard,
  InventoryStats,
  ImportJob,
  UUID,
  TotpConfirmResponse,
  TotpSetupResponse,
} from "@buildhub/types";
import { createCrmApi, type CrmApi } from "./crm";
import { createPublicSiteApi, type PublicSiteApi } from "./public-site";
import { createUnitPublicApi, type UnitPublicApi } from "./unit-public";
import { createPublicContentApi, type PublicContentApi } from "./public-content";
import { createConstructionApi, type ConstructionApi } from "./construction";
import { createProcurementApi, type ProcurementApi } from "./procurement";
import { createWarehouseApi, type WarehouseApi } from "./warehouse";
import { createEquipmentApi, type EquipmentApi } from "./equipment";
import { createFieldApi, type FieldApi } from "./field";
import { createFinanceApi, type FinanceApi } from "./finance";
import { createWorkforceApi, type WorkforceApi } from "./workforce";
import { createCustomerPortalApi, type CustomerPortalApi } from "./customerPortal";
import { createExecutiveApi, type ExecutiveApi } from "./executive";
import { createSaasApi, type SaasApi } from "./saas";
import { createPlatformApi, type PlatformApi } from "./platform";
import { createIntegrationsApi, type IntegrationsApi } from "./integrations";
import { createDocumentsApi, type DocumentsApi } from "./documents";
import { createNotificationsApi, type NotificationsApi } from "./notifications";
import { createComplianceApi, type ComplianceApi } from "./compliance";

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

export function buildQuery(params?: QueryParams): string {
  if (!params) return "";
  const usp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") usp.set(key, String(value));
  }
  const qs = usp.toString();
  return qs ? `?${qs}` : "";
}

const BASE =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_BASE_URL) ||
  "http://localhost:8000/api/v1";

/**
 * Номи файл аз `Content-Disposition`.
 *
 * Сатри холӣ маънои «сарлавҳа нарасид ё шакли ношинос дорад»-ро дорад — ва
 * даъваткунанда бояд номи худро созад, на сатри холиро ба корбар нишон диҳад.
 * Ном дар backend аллакай аз ҳар ҳарфи хатарнок тоза мешавад
 * (`services_export.export_filename`), бинобар ин ин ҷо танҳо хондан лозим аст.
 */
function parseFilename(disposition: string): string {
  const quoted = /filename="([^"]+)"/.exec(disposition);
  if (quoted !== null) return quoted[1] ?? "";
  const bare = /filename=([^;]+)/.exec(disposition);
  return (bare?.[1] ?? "").trim();
}

export class ApiClientError extends Error {
  code: string;
  status: number;
  requestId: string;
  details: ApiError["details"];
  constructor(status: number, error: ApiError) {
    super(error.message);
    this.code = error.code;
    this.status = status;
    this.requestId = error.request_id;
    this.details = error.details;
  }
}

export interface Tokens {
  access: string | null;
  refresh: string | null;
}

export interface ClientOptions {
  getTokens: () => Tokens;
  setTokens: (t: Tokens) => void;
  companyId?: () => string | null;
  /**
   * Қимати CSRF барои сарлавҳаи `X-CSRF-Token`. Азбаски `refresh` дар cookie
   * аст, браузер онро худкор мефиристад — бинобар ин ҳимояи double-submit
   * ҳатмист.
   */
  csrfToken?: () => string | null;
  /**
   * Роҳи барқарорсозии сессия. Пешфарз `/auth/refresh/` — сессияи КОРМАНДӢ.
   *
   * *** ЧАРО ИН ТАНЗИМ ЛОЗИМ ШУД (Phase 9) ***
   * Портали муштарӣ cookie-и ҶУДОГОНАИ refresh дорад (`bh_portal_refresh`)
   * ва endpoint-и ҷудогона — `/portal/auth/refresh/`. Бе ин майдон
   * `tryRefresh()` (401-и худкор) ва `refreshSession()` ҳарду ба
   * `/auth/refresh/`-и кормандӣ мезаданд: харидор пас аз ҳар 401 хомӯшона
   * баромада мешуд, ва дар браузере, ки dashboard низ кушода буд, портал
   * сессияи КОРМАНДРО барқарор мекард — ҳамдастрасии байни ду қабат.
   */
  refreshPath?: string;
}

/** Роҳи пешфарзи refresh — сессияи кормандӣ (dashboard/super-admin). */
const DEFAULT_REFRESH_PATH = "/auth/refresh/";

export class ApiClient {
  /**
   * API-и CRM (Phase 3) — дар модулҳои `./crm/*` зиндагӣ мекунад.
   *
   * Домен-ҳо ба ин класс вобаста нестанд: онҳо танҳо `CrmHttp`-ро мебинанд.
   * Adapter-и поён helper-ҳои private-ро ба он interface мебандад; arrow-ҳо
   * `this`-ро нигоҳ медоранд, бинобар ин ҳеҷ `bind` лозим нест.
   */
  readonly crm: CrmApi;

  /**
   * API-и идоракунии сомонаи оммавӣ (Phase 4.1) — дар `./public-site.ts`.
   * Ҳамон нақшаи adapter-и CRM: домен танҳо interface-и тангро мебинад.
   */
  readonly publicSite: PublicSiteApi;

  /**
   * API-и профили оммавии объект (Phase 4.5) — дар `./unit-public.ts`.
   * Ҳамон нақшаи adapter: домен танҳо interface-и тангро мебинад.
   */
  readonly unitPublic: UnitPublicApi;

  /**
   * API-и CMS-и мазмун (Phase 4.12) — дар `./public-content.ts`.
   *
   * *** ЧАРО ИН ҶО ШАРҲИ АЛОҲИДА ***
   * Модул пурра навишта шуда буд ва backend-и `/public-site/content/pages/`
   * низ тайёр буд, вале ин сатр гум буд — `client.publicContent` `undefined`
   * мемонд, `resolveContentApi` ҳамеша `null` бармегардонд ва саҳифаи
   * `/content`-и dashboard ҳеҷ гоҳ ҳатто як дархост намефиристод. Ҳеҷ гейт
   * инро надид, зеро TypeScript аз майдони набуда шикоят намекунад, вақте ки
   * хонанда онро тавассути `as MaybeContentClient` мехонад. Тести
   * `index.test.ts` акнун мавҷудияти ҳар домени `ApiClient`-ро талаб мекунад.
   */
  readonly publicContent: PublicContentApi;

  /**
   * API-и идоракунии сохтмон (Phase 5) — дар `./construction/`.
   *
   * 20 зердомен (wbs, schedule, tasks, dailyReports, progress,
   * inspections, defects, documents, analytics ва ғайра) як seam-и
   * ягона мегиранд, бинобар ин ҳар mutation худ ба худ `expected_version`
   * ва refresh-и 401-ро мерос мегирад.
   */
  readonly construction: ConstructionApi;

  /**
   * Phase 6 — таъминот, анбор ва таҷҳизот (`./procurement/`, `./warehouse/`,
   * `./equipment/`). Ҳамон қарордоди construction: ҳар mutation
   * `expected_version`-ро typed-ҳатмӣ мегирад ва DELETE бо бадан меравад.
   */
  readonly procurement: ProcurementApi;
  readonly warehouse: WarehouseApi;
  readonly equipment: EquipmentApi;

  /**
   * Phase 15 — BuildHub Field (`./field.ts`).
   *
   * ЯК сарҳади хониш (`/field/today/`), ки ҷамъбасти рӯзи корбарро аз ҳашт
   * домен дар ЯК ҷавоб медиҳад. Ҷои он маҳз ин ҷост, на дар `construction`:
   * бахшҳои он аз кадр, анбор, таҷҳизот, огоҳинома ва сабади тасдиқ низ
   * меоянд — вобаста кардани он ба ЯК домен номи дурӯғ мебуд.
   */
  readonly field: FieldApi;

  /**
   * Phase 7 — молияи лоиҳа (`./finance/`).
   *
   * 27 зердомен (буҷет, смета, шартнома, ӯҳдадорӣ, ҳисобнома, пардохт,
   * хароҷот, интиқол, пешбинӣ, фармоиши тағйирот, analytics, ҳисоботҳо) як
   * seam-и ягона мегиранд. Ҳамон қарордоди Phase 6: ҳар mutation
   * `expected_version`-ро typed-ҲАТМӢ мегирад ва DELETE бо БАДАН меравад —
   * `del: (p, b) => this.remove(p, b)`. Бе аргументи дуюм ҳар ҳазфи молия
   * хомӯшона 400 `expected_version_required` мегирифт.
   */
  readonly finance: FinanceApi;

  /**
   * Phase 8 — қувваи корӣ (`./workforce/`).
   *
   * 30+ зердомен (кормандон, тахассус, пудратчиён, дастаҳо, таъинот, бастҳо,
   * ҳозирӣ, корвақт, рухсатӣ, бехатарӣ, analytics, ҳисоботҳо) як seam-и
   * ягона мегиранд. Ҳамон қарордоди Phase 7: ҳар mutation `expected_version`-ро
   * typed-ҲАТМӢ мегирад ва DELETE бо БАДАН меравад —
   * `del: (p, b) => this.remove(p, b)`.
   */
  readonly workforce: WorkforceApi;

  /**
   * Phase 9 — портали муштарӣ (`./customerPortal/`).
   *
   * ДУ сарҳад дар як домен: `me`/`properties`/auth — он чи МУШТАРӢ мебинад
   * (`/portal/…`), ва `staff.*` — мизи кории КОРМАНД (`/customers/…`).
   * Аз ин рӯ seam-и он ҳам `patch`/`del`/`withVersion` мегирад: навиштан
   * ТАНҲО дар тарафи корманд ҳаст, харидор ҳеҷ сабтро ҳазф намекунад.
   *
   * Ҳангоми истифода дар портал `refreshPath`-и `ClientOptions` ҳатман ба
   * `/portal/auth/refresh/` гузошта шавад — ниг. эзоҳи он майдон.
   */
  readonly customerPortal: CustomerPortalApi;

  /**
   * Phase 10 — Маркази назорати роҳбарият (`./executive/`).
   *
   * Набудани ин калид маънои онро дорад, ки constructor wiring-и
   * `createExecutiveApi`-ро гум кардааст ва ҳар саҳифаи `/executive/*`
   * хомӯшона `undefined.dashboard.summary(...)` мехонд.
   *
   * Seam-и он ЯГОНА seam-и системаест, ки `put` дорад: `preferences/` ва
   * `projects/{id}/health-override/` дар backend қасдан `PUT`-анд ва
   * `PATCH` надоранд.
   */
  readonly executive: ExecutiveApi;

  /**
   * Phase 11 — платформаи SaaS (`./saas/`).
   *
   * План, бақайдгирӣ, онбординг, обуна ва истифодаи ҳудудҳо.
   *
   * *** ЧАРО СЕАМИ ОН ДУ МЕТОДИ «PUBLIC» ДОРАД ***
   * Ин ЯГОНА домен аст, ки як қисми сарҳади он БЕ auth кор мекунад:
   * `PlanCatalogView`, `FeatureCatalogView` ва ҳар се view-и `signup/`
   * `authentication_classes = []` доранд. Бе `getPublic`/`postPublic` ҳар
   * дархости меҳмон аз `raw()`-и умумӣ мегузашт ва он дар 401 занҷири
   * `refresh`-и худкорро оғоз мекард — браузери меҳмон cookie надорад, аз ин
   * рӯ refresh ноком мешавад ва `setTokens({access: null})` сессияи ҷории
   * корбари ДИГАРРО (масалан дар ҳамон компютер) нест мекард.
   *
   * Инчунин `postPublic` ягона роҳест, ки сарлавҳаи иловагӣ
   * (`Idempotency-Key`) мебарад — `POST /signup/` онро САХТ талаб мекунад.
   */
  readonly saas: SaasApi;

  /**
   * Phase 11 — КОНСОЛИ ПЛАТФОРМА (`./platform/`, `/api/v1/platform/**`).
   *
   * Домени ҶУДО аз `saas`: `saas` сарҳади МУШТАРӢ дар доираи як tenant аст,
   * ин ҷо бошад сарҳади СОҲИБИ ПЛАТФОРМА аз болои ҳамаи tenant-ҳо. Он ҳеҷ
   * гоҳ `X-Company-ID` намефиристад ва мафҳуми ширкати ҷорӣ надорад.
   *
   * *** ЧАРО СЕАМИ ОН ҲАНӮЗ ҲАМ КӮТОҲТАРИН АСТ ***
   * Дар ин домен `put` ва `withVersion` умуман нестанд: ҳеҷ view-и
   * `apps/platform_admin/urls.py` метод-и `PUT` надорад ва ҳеҷ модели домен
   * `row_version` надорад. `patch` бошад ЯК истеъмолкунанда дорад —
   * `PATCH /platform/plans/{id}/` аз мавҷи каталоги планҳо.
   */
  readonly platform: PlatformApi;

  /**
   * Phase 12 — МАРКАЗИ ИНТЕГРАТСИЯ (`./integrations/`,
   * `/api/v1/integrations/**`).
   *
   * Калидҳои API, webhook-ҳо ва журнали таҳвил — сарҳади ДОХИЛӢ бо JWT-и
   * муқаррарӣ.
   *
   * *** ЧАРО САРҲАДИ БЕРУНИИ `/api/ext/v1/` ИН ҶО НЕСТ ***
   * Он бо `Authorization: ApiKey …` кушода мешавад ва мизоҷи он системаи
   * БЕГОНА аст. Гузоштани он ба ҳамин класс маънои онро медод, ки мизи корӣ
   * метавонад бо калиди API дархост фиристад — яъне ҳамон омехтаи ду сарҳад,
   * ки backend қасдан пешгирӣ мекунад (калид набояд калиди нав созад).
   * Саҳифаи `/settings/integrations/docs` сарҳади беруниро ТАВСИФ мекунад ва
   * ҳеҷ дархост ба он намефиристад.
   *
   * *** ЧАРО СЕАМИ ОН `put`/`withVersion` НАДОРАД ***
   * Ҳеҷ view-и `apps/integrations/urls.py` метод-и `PUT` надорад, ва ягона
   * модели versioned (`WebhookEndpoint`) `expected_version`-ро дар БАДАНи
   * ошкори `PATCH` мегирад — `withVersion`-и худкор он ҷо рақами тахминӣ
   * мегузошт.
   */
  readonly integrations: IntegrationsApi;

  /**
   * Phase 13 — МАРКАЗИ ҲУҶҶАТ (`./documents/`, `/api/v1/documents/**`).
   *
   * Феҳристи ЯГОНАи 25 навъи ҳуҷҷат, ҷустуҷӯи cross-domain, сабади тасдиқ ва
   * делегатсия.
   *
   * *** ЧАРО ИН `construction.documents`-РО ИВАЗ НАМЕКУНАД ***
   * `client.construction.documents` реестри ДОМЕН аст: ревизия, transmittal,
   * занҷири тасдиқ, тағйири ҳолат. Ин ҷо қабати ФЕДЕРАТСИЯ аст ва он ҳеҷ
   * mutation-и ҳуҷҷат надорад — ҳар сатр ба саҳифаи домени худ мебарад.
   * Кӯшиши «як API барои ҳарду» ё реестри доменро содда мекард, ё федератсияро
   * ба ҷамъбасти истисноҳо табдил медод.
   *
   * *** ЧАРО СЕАМИ ОН `put`/`withVersion` НАДОРАД ***
   * Ҳеҷ view-и `apps/documents/urls.py` метод-и `PUT` надорад, ва ягона
   * mutation-и versioned (`PATCH /delegations/{id}/`) `expected_version`-ро
   * дар БАДАНи ошкори худ мегирад (`ApprovalDelegationUpdateBody`) —
   * `withVersion`-и худкор он ҷо рақами тахминӣ мегузошт.
   */
  readonly documents: DocumentsApi;

  /**
   * Phase 14 — МАРКАЗИ ОГОҲИНОМА (`./notifications/`,
   * `/api/v1/notifications/**` ва `/api/v1/notification-preferences/`).
   *
   * Рӯйхати огоҳиномаҳои ХУДИ корбар, «хондашуда» кардан, танзимоти канал бо
   * соатҳои хомӯшӣ ва реестри каналҳои таҳвил.
   *
   * *** ЧАРО ИН `customerPortal.notifications`-РО ИВАЗ НАМЕКУНАД ***
   * Он сарҳади МУШТАРИИ берунист (`/api/v1/portal/…`) бо auth-и худи портал ва
   * бо `unread-count/`/`read-all/`-и ХУДӢ. Ин ҷо сарҳади КОРМАНДи дохилист ва
   * он ду сарҳадро НАДОРАД. Як домени «умумӣ» маҷбур мешуд ҳар методро бо
   * шарти «кадом сарҳад?» печонад — ва аввалин фаромӯшӣ огоҳиномаи кормандро
   * ба муштарӣ мебурд.
   *
   * *** ЧАРО СЕАМИ ОН `put`/`withVersion` НАДОРАД ***
   * Ҳеҷ view-и `apps/notifications/urls.py` метод-и `PUT` надорад, ва ҳеҷ
   * mutation-и он `expected_version` намехонад: `Notification` модели
   * versioned нест ва `NotificationPreference` бо `update_or_create` навишта
   * мешавад.
   */
  readonly notifications: NotificationsApi;

  /**
   * МАРКАЗИ РИОЯИ ҚОНУН (Phase 17, `/api/v1/compliance/**`) — содироти
   * маълумот ва дархости несткунии ҳисоб.
   *
   * *** ЧАРО ИН ДОМЕН БЕ ГЕЙТИ ПЛАН АСТ ***
   * Ягона домене, ки `RequiresFeature` НАДОРАД. Сабаб дар худи
   * `apps/compliance/views.py` сабт шудааст: гирифтани нусхаи маълумоти ХУД
   * ва бастани ҳисоби ХУД ҲУҚУҚ аст, на функсияи фурӯхташаванда. Гузоштани
   * онҳо ба плани гарон маънои «барои гирифтани маълумоти худатон пул диҳед»-
   * ро дошт.
   *
   * *** ЧАРО СЕАМИ ОН `patch`/`del`/`withVersion` НАДОРАД ***
   * `views.py` ошкоро `http_method_names = ["get", "post", "head", "options"]`
   * эълон мекунад — таҳрир дар ин домен ВУҶУД НАДОРАД ва давраи ҳаётро worker
   * ва task-и даврӣ пеш мебаранд. Имзои иловагӣ ба даъватгоҳ «мумкин аст»
   * мегуфт, ҳол он ки ҷавоб ҳамеша `405` мешуд.
   */
  readonly compliance: ComplianceApi;

  constructor(private opts: ClientOptions) {
    this.crm = createCrmApi({
      getList: (p, q) => this.getList(p, q),
      get: (p, q) => this.getOne(p, q),
      post: (p, b) => this.post(p, b),
      patch: (p, b) => this.patch(p, b),
      del: (p) => this.remove(p),
      upload: (p, f) => this.upload(p, f),
      withVersion: (b, v) => this.withVersion(b, v),
    });
    this.publicSite = createPublicSiteApi({
      getList: (p, q) => this.getList(p, q),
      get: (p, q) => this.getOne(p, q),
      post: (p, b) => this.post(p, b),
      patch: (p, b) => this.patch(p, b),
      del: (p) => this.remove(p),
      withVersion: (b, v) => this.withVersion(b, v),
    });
    this.unitPublic = createUnitPublicApi({
      get: (p, q) => this.getOne(p, q),
      post: (p, b) => this.post(p, b),
      patch: (p, b) => this.patch(p, b),
      withVersion: (b, v) => this.withVersion(b, v),
    });
    this.construction = createConstructionApi({
      getList: (p, q) => this.getList(p, q),
      get: (p, q) => this.getOne(p, q),
      // `postWithKey`/`patchWithKey`, на `post`/`patch` — Phase 15 ва 18.
      //
      // Дар `apps/construction/views_task.py` ҳар навишт бо
      // `@_idempotent_write` (яъне `@idempotent("construction_task_mutate",
      // required=False)`) пӯшида шудааст — ба истиснои ошкори
      // `followers`/`unfollow`, ки дедупликатсияи худро дар қабати service
      // доранд. Бе ин ду сатр калиди навбати офлайн ба `fetch` НАМЕРАСИД:
      // навбат онро месохт, адаптер онро мепартофт, ва ҳимояи серверӣ
      // хомӯшона беэътибор мемонд.
      post: (p, b, k) => this.postWithKey(p, b, k),
      patch: (p, b, k) => this.patchWithKey(p, b, k),
      del: (p, b) => this.remove(p, b),
      withVersion: (b, v) => this.withVersion(b, v),
    });
    this.procurement = createProcurementApi({
      getList: (p, q) => this.getList(p, q),
      get: (p, q) => this.getOne(p, q),
      // `postWithKey`, на `post` — ҳамон сабаби `construction` дар боло, вале
      // барои се домени Phase 6 он то ҳол гум буд: ҳар view-и навишти
      // `apps/{procurement,warehouse,equipment}` `@idempotent(...,
      // required=False)` дорад, вале калид ба `fetch` НАМЕРАСИД. Такрори
      // шабакавии як POST ду ҳуҷҷати ҷудо месохт (PR-2026-000059 ва
      // PR-2026-000060 — исботи зинда). `PATCH` ин ҷо қасдан оддӣ мемонад:
      // дар ин се app ягон `PATCH` бо `@idempotent` пӯшида нашудааст.
      post: (p, b, k) => this.postWithKey(p, b, k),
      patch: (p, b) => this.patch(p, b),
      del: (p, b) => this.remove(p, b),
      withVersion: (b, v) => this.withVersion(b, v),
    });
    this.warehouse = createWarehouseApi({
      getList: (p, q) => this.getList(p, q),
      get: (p, q) => this.getOne(p, q),
      post: (p, b, k) => this.postWithKey(p, b, k),
      patch: (p, b) => this.patch(p, b),
      del: (p, b) => this.remove(p, b),
      withVersion: (b, v) => this.withVersion(b, v),
    });
    this.equipment = createEquipmentApi({
      getList: (p, q) => this.getList(p, q),
      get: (p, q) => this.getOne(p, q),
      post: (p, b, k) => this.postWithKey(p, b, k),
      patch: (p, b) => this.patch(p, b),
      del: (p, b) => this.remove(p, b),
      withVersion: (b, v) => this.withVersion(b, v),
    });
    // Танҳо `get`: модули майдонӣ ҳеҷ навишт надорад ва seam-и он ҳамон
    // тангиро инъикос мекунад — рӯзе, ки касе хоҳад `POST`-и «майдонӣ» илова
    // кунад, ӯ маҷбур мешавад ин ҷо ошкоро иҷозат диҳад.
    this.field = createFieldApi({
      get: (p, q) => this.getOne(p, q),
    });
    this.finance = createFinanceApi({
      getList: (p, q) => this.getList(p, q),
      get: (p, q) => this.getOne(p, q),
      post: (p, b) => this.post(p, b),
      patch: (p, b) => this.patch(p, b),
      del: (p, b) => this.remove(p, b),
      withVersion: (b, v) => this.withVersion(b, v),
    });
    this.workforce = createWorkforceApi({
      getList: (p, q) => this.getList(p, q),
      get: (p, q) => this.getOne(p, q),
      post: (p, b) => this.post(p, b),
      patch: (p, b) => this.patch(p, b),
      del: (p, b) => this.remove(p, b),
      withVersion: (b, v) => this.withVersion(b, v),
    });
    this.customerPortal = createCustomerPortalApi({
      getList: (p, q) => this.getList(p, q),
      get: (p, q) => this.getOne(p, q),
      post: (p, b) => this.post(p, b),
      patch: (p, b) => this.patch(p, b),
      // `remove(path, body)` — версия дар БАДАН меравад, на дар query.
      del: (p, b) => this.remove(p, b),
      withVersion: (b, v) => this.withVersion(b, v),
    });
    this.executive = createExecutiveApi({
      getList: (p, q) => this.getList(p, q),
      get: (p, q) => this.getOne(p, q),
      post: (p, b) => this.post(p, b),
      patch: (p, b) => this.patch(p, b),
      // `preferences/` ва `health-override/` дар backend ТАНҲО `PUT` доранд.
      put: (p, b) => this.put(p, b),
      del: (p, b) => this.remove(p, b),
      withVersion: (b, v) => this.withVersion(b, v),
    });
    this.saas = createSaasApi({
      getList: (p, q) => this.getList(p, q),
      get: (p, q) => this.getOne(p, q),
      // Калиди идемпотентӣ ихтиёрист: танҳо `change-plan/` онро мебарад.
      post: (p, b, k) => this.postWithKey(p, b, k),
      patch: (p, b) => this.patch(p, b),
      // `billing/profile/` ягона захираи домен аст, ки ТАНҲО `PUT` дорад.
      put: (p, b) => this.put(p, b),
      // Сарҳади ОММАВӢ: бе `Authorization`, бе refresh-и худкор.
      getPublic: (p, q) => this.getPublicJson(p, q),
      postPublic: (p, b, h) => this.postPublicJson(p, b, h),
    });
    this.platform = createPlatformApi({
      getList: (p, q) => this.getList(p, q),
      get: (p, q) => this.getOne(p, q),
      // Калиди идемпотентӣ ИХТИЁРист ва танҳо ду роҳи Phase 17.2 онро
      // мебаранд (`POST invoices/`, `POST payments/` — ҳарду
      // `@idempotent(..., required=False)`). Ҳамон як метод ҳарду ҳолатро
      // мепӯшонад: бе аргументи сеюм сарлавҳа умуман гузошта намешавад.
      post: (p, b, k) => this.postWithKey(p, b, k),
      // ЯГОНА истеъмолкунанда `PATCH /platform/plans/{id}/` мебошад —
      // дигар ҳеҷ view-и `apps/platform_admin` навсозии қисман надорад.
      patch: (p, b) => this.patch(p, b),
      // `DELETE /platform/members/{id}/` сабабро аз БАДАН мехонад
      // (`request.data.get("reason", …)`) — бе аргументи дуюм ҳар бекоркунӣ
      // сатри таърихи «revoked»-и бемаъно мегирифт.
      del: (p, b) => this.remove(p, b),
      // `platform/auth/login/` сарҳади БЕ auth аст: токени кӯҳна фиристода
      // намешавад ва 401-и он занҷири refresh-ро оғоз НАМЕКУНАД — вагарна
      // вуруди нокоми консол сессияи кормандии ҳамон браузерро мекушт.
      postPublic: (p, b) => this.postPublicJson(p, b),
      // Гардиш аз ҳамон `refreshPath`-е, ки 401-и худкор истифода мебарад —
      // ду имплементатсия рӯзе ду роҳи гуногун месохт.
      refreshSession: () => this.refreshSession(),
    });
    this.integrations = createIntegrationsApi({
      getList: (p, q) => this.getList(p, q),
      get: (p, q) => this.getOne(p, q),
      // `POST /api-keys/` ва `POST /webhooks/` `Idempotency-Key`-и ҲАТМӢ
      // мегиранд (`@idempotent(..., required=True)`) — бе он 400.
      post: (p, b, k) => this.postWithKey(p, b, k),
      patch: (p, b) => this.patch(p, b),
      // `DELETE /webhooks/{id}/` `expected_version`-ро НАМЕХОНАД: ҳазф
      // soft-delete аст. Бадан фиристода намешавад.
      del: (p) => this.remove(p),
    });
    this.documents = createDocumentsApi({
      getList: (p, q) => this.getList(p, q),
      // `kinds/` массиви оддӣ медиҳад ва `approvals/inbox/` объекти ҳамвор —
      // ҳарду `APIView`-и бе пагинатсияанд.
      get: (p, q) => this.getOne(p, q),
      // `delegations/`, `revoke/` ва `decide/` `@idempotent(..., required=False)`
      // доранд: калид ихтиёрист, вале мизоҷ онро ҳамеша мефиристад.
      post: (p, b, k) => this.postWithKey(p, b, k),
      patch: (p, b) => this.patch(p, b),
      // `DELETE /delegations/{id}/` бекоркунист, на ҳазф. Бадан фиристода
      // мешавад, то қарордоди ЯГОНАИ лоиҳа («`expected_version` дар
      // `request.data`») нигоҳ дошта шавад.
      del: (p, b) => this.remove(p, b),
      // `GET /documents/export/` CSV медиҳад, на JSON, ва сарлавҳаҳои
      // `X-Export-*`-и он ҷузъи ҶАВОБанд — ниг. `downloadFile`.
      download: (p, q) => this.downloadFile(p, q),
    });
    this.notifications = createNotificationsApi({
      getList: (p, q) => this.getList(p, q),
      // `notification-preferences/` объекти ҳамвор бо `results` медиҳад ва
      // реестри канал массиви оддӣ — ҳарду `APIView`-и бе пагинатсияанд.
      get: (p, q) => this.getOne(p, q),
      // `POST /{id}/read/` ҳоло `@idempotent` надорад ва такрори он безарар
      // аст, вале «ҳамаро хондан» ҳалқаи дархостҳост — калиди ихтиёрӣ ҳамон
      // ҷоро арзон мебандад.
      post: (p, b, k) => this.postWithKey(p, b, k),
      patch: (p, b) => this.patch(p, b),
      // Ҳеҷ сарҳади ҲОЗИРА `DELETE` надорад; имзо бо бадан эълон мешавад, то
      // қарордоди ЯГОНАИ лоиҳа («`expected_version` дар `request.data`») аз
      // рӯзи аввал ҷой дошта бошад.
      del: (p, b) => this.remove(p, b),
    });
    this.compliance = createComplianceApi({
      getList: (p, q) => this.getList(p, q),
      // `disclosure/` объекти ҲАМВОР медиҳад (`@action(detail=False)` бе
      // пагинатсия) — `getList` дар он ҷо `results`-и `undefined` медод ва
      // диалоги тасдиқ БЕ МАТН мемонд.
      get: (p, q) => this.getOne(p, q),
      // Ҳарду `create` `@idempotent(..., required=False)` доранд: калид
      // ихтиёрист, вале мизоҷ онро ҳамеша мефиристад — содирот амали ГАРОН
      // аст ва дархости несткунӣ маҳдудияти ЯГОНАГӢ дорад
      // (`uq_deletion_open_*`), яъне такрори шабакавӣ 409-и беҳуда медод.
      post: (p, b, k) => this.postWithKey(p, b, k),
    });
    this.publicContent = createPublicContentApi({
      get: (p, q) => this.getOne(p, q),
      post: (p, b) => this.post(p, b),
      patch: (p, b) => this.patch(p, b),
      remove: (p) => this.remove(p),
      withVersion: (b, v) => this.withVersion(b, v),
    });
  }

  /**
   * In-flight refresh, shared by every concurrent caller. The backend rotates
   * and blacklists refresh tokens, so parallel refreshes would invalidate each
   * other and log the user out spuriously.
   *
   * *** ЧАРО `refreshSession` НИЗ АЗ ҲАМИН ҶО МЕГУЗАРАД (QA-и зинда, Phase 18) ***
   *
   * Посбон пештар ТАНҲО дар `tryRefresh` буд, ва `refreshSession` дархости
   * хоми худро мефиристод. Дар боркунии АВВАЛИ саҳифа ҳарду роҳ якбора кор
   * мекунанд: shell сессияро аз cookie барқарор мекунад, ва ҳамзамон аввалин
   * дархости маълумот 401 гирифта, худаш refresh-ро оғоз мекунад. Ду POST-и
   * мувозӣ бо ҲАМОН cookie-и refresh мераванд; сервер дуюмиро дуруст ҳамчун
   * `token_refresh_reuse` мешиносад ва ТАМОМИ оилаи токенро бекор мекунад.
   *
   * Барои корбар ин баромади ТАСОДУФӢ буд — QA-и зинда онро дар ~5–7% аз
   * боркуниҳои Field PWA чен кард, ҳар бор дар саҳифаи дигар. Маҳз тасодуфӣ
   * буданаш сабаби ноаён монданаш буд.
   *
   * Ҳоло ҳар ду роҳ ҳамон як ваъдаро мубодила мекунанд, пас дар як лаҳза
   * ҳамеша ЯК дархости refresh дар парвоз аст.
   */
  private refreshInFlight: Promise<{ access: string; csrf_token?: string }> | null = null;

  private async raw(path: string, init: RequestInit, retry = true): Promise<Response> {
    const { access } = this.opts.getTokens();
    const headers = new Headers(init.headers);
    headers.set("Content-Type", "application/json");
    if (access) headers.set("Authorization", `Bearer ${access}`);
    const companyId = this.opts.companyId?.();
    if (companyId) headers.set("X-Company-ID", companyId);

    const csrf = this.opts.csrfToken?.();
    if (csrf) headers.set("X-CSRF-Token", csrf);

    // `credentials: "include"` ҳатмист: cookie-и HttpOnly-и refresh бе он
    // фиристода намешавад.
    const res = await fetch(`${BASE}${path}`, { ...init, headers, credentials: "include" });
    if (res.status === 401 && retry) {
      // Cookie-и refresh барои JS ноаён аст, бинобар ин мо намедонем, ки он
      // ҳаст ё не — кӯшиши refresh мекунем ва натиҷаро мебинем.
      const refreshed = await this.tryRefresh();
      if (refreshed) return this.raw(path, init, false);
    }
    return res;
  }

  /** Ягона ҷои дархости refresh — ҳарду роҳи оммавӣ аз ҳамин мегузаранд. */
  private sharedRefresh(): Promise<{ access: string; csrf_token?: string }> {
    if (this.refreshInFlight) return this.refreshInFlight;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const csrf = this.opts.csrfToken?.();
    if (csrf) headers["X-CSRF-Token"] = csrf;
    // Токени refresh дар cookie-и HttpOnly аст — онро браузер мефиристад,
    // бинобар ин дар бадан ҳеҷ чиз лозим нест.
    this.refreshInFlight = fetch(`${BASE}${this.opts.refreshPath ?? DEFAULT_REFRESH_PATH}`, {
      method: "POST",
      headers,
      credentials: "include",
      body: JSON.stringify({}),
    })
      .then((res) => this.parse<{ access: string; csrf_token?: string }>(res))
      .finally(() => {
        this.refreshInFlight = null;
      });
    return this.refreshInFlight;
  }

  private tryRefresh(): Promise<boolean> {
    return this.sharedRefresh().then(
      (data) => {
        this.opts.setTokens({ access: data.access, refresh: null });
        return true;
      },
      () => {
        this.opts.setTokens({ access: null, refresh: null });
        return false;
      }
    );
  }

  /**
   * Сессияро аз cookie-и refresh барқарор мекунад (ҳангоми боркунии саҳифа).
   * Токени нави дастрасӣ ва қимати CSRF-ро бармегардонад.
   *
   * Хато ҳамчун истисно мебарояд (ҳамон рафтори пештара) — даъваткунанда
   * фарқи «сессия нест» ва «шабака афтод»-ро худаш ҳал мекунад.
   */
  refreshSession(): Promise<{ access: string; csrf_token?: string }> {
    return this.sharedRefresh();
  }

  private async parse<T>(res: Response): Promise<T> {
    const text = await res.text();
    // A non-JSON body (proxy/gateway HTML, empty 502) must still surface as a
    // typed ApiClientError rather than an opaque SyntaxError.
    let body: unknown = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        if (!res.ok) {
          throw new ApiClientError(res.status, {
            code: "internal_error",
            message: res.statusText || "Unexpected non-JSON response",
            details: null,
            request_id: res.headers.get("X-Request-ID") ?? "",
          });
        }
        throw new ApiClientError(res.status, {
          code: "internal_error",
          message: "Malformed JSON response",
          details: null,
          request_id: res.headers.get("X-Request-ID") ?? "",
        });
      }
    }
    if (!res.ok) {
      const envelope = body as { error?: ApiError } | null;
      const err: ApiError = envelope?.error ?? {
        code: "internal_error",
        message: res.statusText,
        details: null,
        request_id: res.headers.get("X-Request-ID") ?? "",
      };
      throw new ApiClientError(res.status, err);
    }
    return body as T;
  }

  private async json<T>(path: string, init: RequestInit = {}): Promise<T> {
    return this.parse<T>(await this.raw(path, init));
  }

  // Multipart upload — the browser sets the multipart boundary, so no JSON
  // Content-Type here. Used for file imports.
  private async upload<T>(path: string, form: FormData): Promise<T> {
    const { access } = this.opts.getTokens();
    const headers = new Headers();
    if (access) headers.set("Authorization", `Bearer ${access}`);
    const companyId = this.opts.companyId?.();
    if (companyId) headers.set("X-Company-ID", companyId);
    const csrf = this.opts.csrfToken?.();
    if (csrf) headers.set("X-CSRF-Token", csrf);
    const res = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers,
      body: form,
      credentials: "include",
    });
    return this.parse<T>(res);
  }

  /**
   * Дархости сарҳади ОММАВӢ — БЕ `Authorization` ва БЕ refresh-и худкор.
   *
   * *** ЧАРО НУСХАИ ҶУДО, НА БАЙРАҚ ДАР `raw()` ***
   * `raw()` се коре мекунад, ки барои сарҳади оммавӣ на танҳо зиёдатӣ, балки
   * ЗАРАРНОКанд:
   *
   * 1. `Authorization`-и токени ҷорӣ. View-и оммавӣ
   *    (`authentication_classes = []`) онро умуман намехонад, вале
   *    фиристодани токен ба сарҳади бе auth маънои паҳн кардани сирри
   *    бефоида дорад.
   * 2. Refresh-и худкори 401. Барои МЕҲМОН cookie-и refresh вуҷуд надорад —
   *    `doRefresh()` ноком мешавад ва `setTokens({access: null})`-и он
   *    сессияи КОРБАРИ ВОРИДШУДАРО дар ҳамон браузер нест мекунад. Яъне
   *    кушодани саҳифаи `/signup` дар табчаи дуюм корбарро аз мизи корӣ
   *    мебаровард.
   * 3. `X-Company-ID`. Дар лаҳзаи бақайдгирӣ ҳанӯз ҳеҷ ширкат нест;
   *    сарлавҳаи ширкати ПЕШИНА tenant-и бегонаро ба дархости меҳмон
   *    мебаст.
   *
   * `credentials: "include"` ҳамоно мемонад: `SignupView` дар ҷавоб cookie-и
   * HttpOnly-и refresh мегузорад ва бе он сессияи нав дар ҳамон дархост
   * барқарор намешуд.
   */
  private async rawPublic(
    path: string,
    init: RequestInit,
    extraHeaders?: Record<string, string>
  ): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("Content-Type", "application/json");
    for (const [name, value] of Object.entries(extraHeaders ?? {})) headers.set(name, value);
    return fetch(`${BASE}${path}`, { ...init, headers, credentials: "include" });
  }

  private async getPublicJson<T>(path: string, params?: QueryParams): Promise<T> {
    return this.parse<T>(await this.rawPublic(`${path}${buildQuery(params)}`, {}));
  }

  private async postPublicJson<T>(
    path: string,
    body: unknown,
    extraHeaders?: Record<string, string>
  ): Promise<T> {
    return this.parse<T>(
      await this.rawPublic(
        path,
        { method: "POST", body: JSON.stringify(body ?? {}) },
        extraHeaders
      )
    );
  }

  /**
   * `GET`-и ҷавоби ҒАЙРИ-JSON бо СAРЛАВҲАҲОи он (ҳозир — CSV-и содирот).
   *
   * *** ЧАРО МЕТОДИ ҶУДО, НА `json<string>` ***
   * `parse()` ҳар ҷавобро ҳамчун JSON мехонад ва CSV-ро бо `internal_error`
   * мепартояд. Вале сабаби асосӣ дигар аст: содирот на танҳо БАДАН, балки
   * сарлавҳаҳои `X-Export-*`-ро низ лозим дорад, ва ҳеҷ helper-и мавҷуда
   * онҳоро намебинад — `json()` `Response`-ро дур мепартояд.
   *
   * *** ЧАРО ХАТО ҲАМОНО АЗ `parse()` МЕГУЗАРАД ***
   * Ҷавоби МУВАФФАҚ CSV аст, вале ҳар ХАТО (403, 422, 429) ҳамон лифофаи
   * ягонаи JSON аст — `HasPermission`, `parse_filters` ва throttle ҳамаашон аз
   * `apps/common/api` мегузаранд. Аз ин рӯ шохаи хато бетағйир мемонад ва
   * саҳифа ҳамон `ApiClientError`-ро мебинад, ки ҳар дархости дигар медиҳад.
   *
   * *** ЧАРО ЛУҒАТИ САРЛАВҲА ХУРДҲАРФ АСТ ***
   * `Headers.get` регистрро нодида мегирад, вале объекти оддии JS — не. Як ҷои
   * нормализатсия аз даҳ муқоисаи `"X-Export-Rows"`/`"x-export-rows"` дар код
   * бехатартар аст. Сарлавҳае, ки cross-origin НАРАСИД, дар луғат умуман
   * намеояд — ва маҳз ҳамин фарқ ба мизоҷ имкон медиҳад «намедонам»-ро аз
   * «сифр» ҷудо кунад.
   */
  private async downloadFile(
    path: string,
    params?: QueryParams
  ): Promise<{ content: string; filename: string; headers: Record<string, string> }> {
    const res = await this.raw(`${path}${buildQuery(params)}`, {});
    if (!res.ok) return this.parse(res);
    const headers: Record<string, string> = {};
    res.headers.forEach((value, name) => {
      headers[name.toLowerCase()] = value;
    });
    return {
      content: await res.text(),
      filename: parseFilename(headers["content-disposition"] ?? ""),
      headers,
    };
  }

  // --- helper-ҳои дохилӣ (CRUD-и якхела) ------------------------------------
  private getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>> {
    return this.json<Paginated<T>>(`${path}${buildQuery(params)}`);
  }

  private getOne<T>(path: string, params?: QueryParams): Promise<T> {
    return this.json<T>(`${path}${buildQuery(params)}`);
  }

  private post<T>(path: string, body?: unknown): Promise<T> {
    return this.json<T>(path, {
      method: "POST",
      body: JSON.stringify(body ?? {}),
    });
  }

  /**
   * `POST` бо сарлавҳаи ИХТИЁРИИ `Idempotency-Key`.
   *
   * `post()`-и оддӣ сарлавҳаи иловагӣ намебарад, вале ду view-и Phase 11
   * (`signup/`, `subscriptions/change-plan/`) бо `@idempotent` пӯшида
   * шудаанд. Барои дархости ПУЛ ин на ороиш аст: такрори шабакавии
   * `change-plan/` бе калид ду амали молиявии ҷудо месохт.
   */
  private postWithKey<T>(path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
    const headers: Record<string, string> =
      idempotencyKey === undefined ? {} : { "Idempotency-Key": idempotencyKey };
    return this.json<T>(path, {
      method: "POST",
      body: JSON.stringify(body ?? {}),
      headers,
    });
  }

  private patch<T>(path: string, body: unknown): Promise<T> {
    return this.json<T>(path, { method: "PATCH", body: JSON.stringify(body) });
  }

  /**
   * `PATCH` бо сарлавҳаи ИХТИЁРИИ `Idempotency-Key` — нусхаи `postWithKey`.
   *
   * *** ЧАРО `PATCH` НИЗ КАЛИД МЕХОҲАД (Phase 18) ***
   *
   * `POST`-и такрорӣ бе калид сатри ДУЮМ месозад — камбудии ошкор. `PATCH`-и
   * такрорӣ бошад камбудии ПИНҲОН дошт: навишти якум `row_version`-ро сарф
   * мекунад, ва такрори ДАҚИҚАН ҳамон дархост 409 `stale_version` мегирад.
   * Корбар хатои «касе онро иваз кард»-ро мебинад, дар ҳоле ки ҳеҷ кас чизе
   * иваз накардааст ва кори худи ӯ аллакай сабт шудааст.
   *
   * Маҳз ин ба `task.progress`-и навбати офлайн мезад: `tasks.update()` калид
   * намебурд, зеро ин метод умуман вуҷуд надошт.
   */
  private patchWithKey<T>(path: string, body: unknown, idempotencyKey?: string): Promise<T> {
    const headers: Record<string, string> =
      idempotencyKey === undefined ? {} : { "Idempotency-Key": idempotencyKey };
    return this.json<T>(path, {
      method: "PATCH",
      body: JSON.stringify(body),
      headers,
    });
  }

  /**
   * `PUT` — иваз кардани ПУРРАи сатр.
   *
   * *** ЧАРО ИН МЕТОД ТО PHASE 10 ЛОЗИМ НАБУД ***
   * Тамоми API-и BuildHub ба `PATCH` такя мекунад: ҳар serializer-и
   * навиштан `partial=True` мегирад ва фиристодани майдонҳои тағйирнаёфта
   * танҳо роҳи гум кардани навсозии каси дигар мебуд. Ду захираи Phase 10
   * истиснои ОШКОРанд ва ҳарду сабаби худро доранд:
   *
   * * `executive/preferences/` — сатри ЯГОНАИ дархосткунанда, ки `pk`
   *   надорад ва `ViewSet` шуда наметавонад (`ExecutivePreferenceView`);
   * * `executive/projects/{id}/health-override/` — «як сатр ба як лоиҳа»,
   *   ки бо ҳамон дархост ҳам сохта ва ҳам навсозӣ мешавад.
   *
   * Ҳарду `PATCH` НАДОРАНД: дархости `PATCH` ба онҳо 405 мегирад.
   */
  private put<T>(path: string, body: unknown): Promise<T> {
    return this.json<T>(path, { method: "PUT", body: JSON.stringify(body) });
  }

  /**
   * `DELETE` бо БАДАНи ихтиёрӣ.
   *
   * *** ЧАРО БАДАН ЛОЗИМ АСТ ***
   * Ҳар `destroy`-и Phase 5 (`schedule/entries/`, `milestones/`,
   * `dependencies/`, `calendars/`) `expected_version`-ро бо
   * `parse_expected_version(request.data)` мехонад — яъне аз БАДАН.
   * `request.query_params` умуман хонда намешавад. Агар ин метод баданро
   * напартояд, ҳар ҳазфи Phase 5 хомӯшона 400 `expected_version_required`
   * мегирад ва ҳеҷ тести пакет инро намебинад.
   *
   * Домен-ҳои кӯҳна `del(path)`-и бебадан даъват мекунанд — рафтори онҳо
   * бетағйир мемонад, зеро `body` ихтиёрист.
   */
  private remove(path: string, body?: unknown): Promise<void> {
    if (body === undefined) return this.json<void>(path, { method: "DELETE" });
    return this.json<void>(path, { method: "DELETE", body: JSON.stringify(body) });
  }

  /**
   * Ҳар mutation-и объекти versioned бояд `expected_version` дошта бошад.
   * Онро дар як ҷо мегузорем, то ягон метод фаромӯш накунад.
   */
  private withVersion<T extends object>(
    body: T,
    expectedVersion: number
  ): T & { expected_version: number } {
    return { ...body, expected_version: expectedVersion };
  }

  // --- auth ---
  login(identifier: string, password: string, totp_code?: string): Promise<LoginResponse> {
    return this.json("/auth/login/", {
      method: "POST",
      body: JSON.stringify({ identifier, password, totp_code }),
    });
  }
  me(): Promise<MeResponse> {
    return this.json("/auth/me/");
  }

  /**
   * `PATCH /api/v1/auth/me/preferences/` — афзалиятҳои ШАХСИИ корбари ҷорӣ.
   *
   * *** ЧАРО ИН МЕТОД ЛОЗИМ ШУД ***
   * Интихобкунаки забони dashboard танҳо `localStorage["bh.locale"]`-ро
   * менавишт, яъне сервер интихоби корбарро ҲЕҶ ГОҲ намедид. Занҷири
   * `apps.common.locale.resolve_locale` зинаи 2-и худро аз
   * `user.preferred_language` мегирад — ва он танҳо ҳангоми сабти ном
   * гузошта мешуд. Натиҷа: ҳар канали БЕРУН аз ҳамон браузер (почта, SMS,
   * PDF, огоҳинома) забони лаҳзаи сабти номро истифода мебурд, ҳарчанд корбар
   * забонро дар интерфейс кайҳо иваз карда буд.
   *
   * *** ЧАРО ФАҚАТ ЯК МАЙДОН ***
   * Сарҳади сервер рӯйхати САФЕД дорад ва ҳар калиди дигар (`email`,
   * `is_staff`, `password`) ба модел УМУМАН намерасад. Имзои ин ҷо ҳамон
   * маҳдудиятро такрор мекунад, то мизоҷ баданеро насозад, ки сервер хомӯшона
   * як қисмашро мепартояд.
   */
  updateMyPreferences(preferences: {
    preferred_language: MeResponse["user"]["preferred_language"];
  }): Promise<{ user: MeResponse["user"] }> {
    return this.patch("/auth/me/preferences/", preferences);
  }
  selectCompany(
    company_id: string
  ): Promise<{ access: string; company: { id: string; name: string } }> {
    return this.json("/auth/select-company/", {
      method: "POST",
      body: JSON.stringify({ company_id }),
    });
  }
  logout(): Promise<void> {
    return this.json("/auth/logout/", { method: "POST" });
  }

  /**
   * `POST /api/v1/auth/logout-all/` — ҳамаи сессияҳои корбар.
   *
   * То Phase 19 сарҳад СИФР даъваткунанда дошт. Он маҳз он тугмаест, ки пас
   * аз «ноутбукамро дуздиданд» лозим мешавад, ва набудани он корбарро бе
   * ҳеҷ роҳи худидоракунӣ мемонд.
   */
  logoutAll(): Promise<LogoutAllResponse> {
    return this.json("/auth/logout-all/", { method: "POST" });
  }

  /**
   * `POST /api/v1/auth/password/change/` — иваз кардани пароли ХУД.
   *
   * Сарҳад аз Phase 1 кор мекунад ва СИФР даъваткунанда дошт: корманд
   * паролашро иваз карда наметавонист ва маҷбур мешуд ҷараёни
   * «фаромӯш кардам»-ро аз почта гузарад.
   *
   * Сервер пас аз муваффақият ҳамаи сессияҳоро мебандад — саҳифа бояд инро
   * ошкоро эълон кунад ва корбарро ба вуруд барад.
   */
  changePassword(oldPassword: string, newPassword: string): Promise<AuthDetailResponse> {
    return this.json("/auth/password/change/", {
      method: "POST",
      body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
    });
  }

  // --- барқарорсозии парол (сарҳади ОММАВӢ) ---------------------------------
  //
  // *** ЧАРО `postPublicJson`, НА `json` ***
  // Ҳарду view `authentication_classes = []` доранд ва корбар ин ҷо МЕҲМОН
  // аст. Роҳи муқаррарӣ се коре мекард, ки ин ҷо зарароваранд: токени ҷориро
  // мефиристод, `X-Company-ID`-и tenant-и пешинаро мечаспонд ва дар 401
  // (истиноди нодуруст — ҳолати ОДДИИ ин экран) занҷири refresh-ро оғоз
  // мекард, ки `setTokens({access: null})`-и он сессияи корбари ДИГАРРО дар
  // ҳамон браузер мекушт.

  /**
   * `POST /api/v1/auth/password/reset/` — ҷавоб ҲАМЕША якхела.
   *
   * Сервер барои почтаи мавҷуда ва мавҷуднабуда як `detail` медиҳад; саҳифа
   * набояд аз натиҷа хулосаи «ин почта ҳаст» барорад.
   */
  requestPasswordReset(email: string): Promise<AuthDetailResponse> {
    return this.postPublicJson("/auth/password/reset/", { email });
  }

  /** `POST /api/v1/auth/password/reset/confirm/` — `cid`+`token`-и истиноди почта. */
  confirmPasswordReset(
    challengeId: string,
    token: string,
    newPassword: string
  ): Promise<AuthDetailResponse> {
    return this.postPublicJson("/auth/password/reset/confirm/", {
      challenge_id: challengeId,
      token,
      new_password: newPassword,
    });
  }

  // --- 2FA (TOTP) -----------------------------------------------------------
  //
  // *** ЧАРО ИН СЕ МЕТОД ДАР РЕША ЗИНДАГӢ МЕКУНАНД, НА ДАР ДОМЕН ***
  //
  // Онҳо ба ҳамон `/auth/**` тааллуқ доранд, ки `login`/`me`/`logout` —
  // сарҳади ХУДИ КОРБАР, на сарҳади ширкат ва на сарҳади консол. Гузоштани
  // онҳо ба `saas` ё `platform` маънои онро дошт, ки ду барномаи гуногун ду
  // роҳи гуногуни ҳамон endpoint-ро месозанд.
  //
  // *** ЧАРО НАБУДАНИ ОНҲО КАМБУДИИ P0 БУД ***
  //
  // `apps/super-admin` барои ҲАР дархости `/platform/**` дастгоҳи TOTP-и
  // ТАСДИҚШУДАРО талаб мекунад (`IsPlatformStaff`), вале ҳеҷ саҳифаи UI сирри
  // TOTP-ро гирифта наметавонист. Яъне админи НАВи платформа ҳеҷ гоҳ ворид
  // шуда наметавонист — сабт танҳо аз `manage.py shell` мумкин буд.

  /**
   * `POST /api/v1/auth/2fa/setup/` — сирри НАВи ТАСДИҚНАШУДА.
   *
   * `password` танҳо он вақт лозим аст, ки корбар аллакай дастгоҳи
   * ТАСДИҚШУДА дорад (`services.setup_totp`): иваз кардани он ҳамон
   * эътимодномаро мехоҳад, ки хомӯш кардан. Барои насби АВВАЛИН аргумент
   * партофта мешавад.
   *
   * Сирр ба `pending_secret_encrypted` меравад ва дастгоҳи ФАЪОЛ то
   * `confirmTotp`-и муваффақ даст нарасида мемонад.
   */
  setupTotp(password?: string): Promise<TotpSetupResponse> {
    return this.json("/auth/2fa/setup/", {
      method: "POST",
      body: JSON.stringify(password === undefined ? {} : { password }),
    });
  }

  /**
   * `POST /api/v1/auth/2fa/confirm/` — рамзро месанҷад ва сиррро ФАЪОЛ мекунад.
   *
   * Ҳашт рамзи барқарорсозӣ ЯК МАРОТИБА бармегарданд: дар база танҳо hash-и
   * онҳо мемонад. Саҳифа бояд инро ошкоро гӯяд.
   */
  confirmTotp(code: string): Promise<TotpConfirmResponse> {
    return this.json("/auth/2fa/confirm/", {
      method: "POST",
      body: JSON.stringify({ code }),
    });
  }

  /** `POST /api/v1/auth/2fa/disable/` — парол ҲАТМӢ (`TOTPDisableSerializer`). */
  disableTotp(password: string): Promise<AuthDetailResponse> {
    return this.json("/auth/2fa/disable/", {
      method: "POST",
      body: JSON.stringify({ password }),
    });
  }

  // --- resources ---
  branches(params?: QueryParams): Promise<Paginated<Branch>> {
    return this.getList<Branch>("/branches/", params);
  }
  memberships(params?: QueryParams): Promise<Paginated<Membership>> {
    return this.getList<Membership>("/memberships/", params);
  }
  auditEvents(params?: QueryParams): Promise<Paginated<AuditEvent>> {
    return this.getList<AuditEvent>("/audit-events/", params);
  }
  /**
   * Каталоги филтри «Амал».
   *
   * ҶАВОБ САҲИФАБАНДӢ НАДОРАД ва `getList` истифода НАМЕШАВАД: сарҳад рӯйхати
   * ҳамворро медиҳад. `<select>` «саҳифаи дуюм»-ро бор карда наметавонад, ва
   * интихобкунандаи нопурра маҳз ҳамон камбудиеро бармегардонд, ки барои
   * бартараф кардани он сохта шудааст.
   */
  auditActions(): Promise<AuditActionOption[]> {
    return this.getOne<AuditActionOption[]>("/audit-events/actions/");
  }

  // --- projects -------------------------------------------------------------
  projects(params?: QueryParams): Promise<Paginated<Project>> {
    return this.getList<Project>("/projects/", params);
  }
  project(id: UUID): Promise<Project> {
    return this.getOne<Project>(`/projects/${id}/`);
  }
  createProject(body: ProjectWriteBody): Promise<Project> {
    return this.post<Project>("/projects/", body);
  }
  updateProject(id: UUID, body: ProjectWriteBody, expectedVersion: number): Promise<Project> {
    return this.patch<Project>(`/projects/${id}/`, this.withVersion(body, expectedVersion));
  }
  archiveProject(id: UUID, expectedVersion: number): Promise<Project> {
    return this.post<Project>(`/projects/${id}/archive/`, this.withVersion({}, expectedVersion));
  }
  restoreProject(id: UUID, expectedVersion: number): Promise<Project> {
    return this.post<Project>(`/projects/${id}/restore/`, this.withVersion({}, expectedVersion));
  }
  projectSummary(id: UUID): Promise<ProjectSummary> {
    return this.getOne<ProjectSummary>(`/projects/${id}/summary/`);
  }

  // --- buildings ------------------------------------------------------------
  // ЭЗОҲ: бино `DELETE` надорад — ба ҷои он `archiveBuilding` истифода мешавад.
  buildings(params?: QueryParams): Promise<Paginated<Building>> {
    return this.getList<Building>("/buildings/", params);
  }
  building(id: UUID): Promise<Building> {
    return this.getOne<Building>(`/buildings/${id}/`);
  }
  createBuilding(body: BuildingWriteBody): Promise<Building> {
    return this.post<Building>("/buildings/", body);
  }
  updateBuilding(id: UUID, body: BuildingWriteBody, expectedVersion: number): Promise<Building> {
    return this.patch<Building>(`/buildings/${id}/`, this.withVersion(body, expectedVersion));
  }
  archiveBuilding(id: UUID, expectedVersion: number): Promise<Building> {
    return this.post<Building>(`/buildings/${id}/archive/`, this.withVersion({}, expectedVersion));
  }
  restoreBuilding(id: UUID, expectedVersion: number): Promise<Building> {
    return this.post<Building>(`/buildings/${id}/restore/`, this.withVersion({}, expectedVersion));
  }
  chessboard(buildingId: UUID, params?: QueryParams): Promise<Chessboard> {
    return this.getOne<Chessboard>(`/buildings/${buildingId}/chessboard/`, params);
  }

  // --- blocks ---------------------------------------------------------------
  blocks(params?: QueryParams): Promise<Paginated<Block>> {
    return this.getList<Block>("/blocks/", params);
  }
  block(id: UUID): Promise<Block> {
    return this.getOne<Block>(`/blocks/${id}/`);
  }
  createBlock(body: BlockWriteBody): Promise<Block> {
    return this.post<Block>("/blocks/", body);
  }
  updateBlock(id: UUID, body: BlockWriteBody, expectedVersion: number): Promise<Block> {
    return this.patch<Block>(`/blocks/${id}/`, this.withVersion(body, expectedVersion));
  }
  deleteBlock(id: UUID): Promise<void> {
    return this.remove(`/blocks/${id}/`);
  }

  // --- entrances ------------------------------------------------------------
  entrances(params?: QueryParams): Promise<Paginated<Entrance>> {
    return this.getList<Entrance>("/entrances/", params);
  }
  entrance(id: UUID): Promise<Entrance> {
    return this.getOne<Entrance>(`/entrances/${id}/`);
  }
  createEntrance(body: EntranceWriteBody): Promise<Entrance> {
    return this.post<Entrance>("/entrances/", body);
  }
  updateEntrance(id: UUID, body: EntranceWriteBody, expectedVersion: number): Promise<Entrance> {
    return this.patch<Entrance>(`/entrances/${id}/`, this.withVersion(body, expectedVersion));
  }
  deleteEntrance(id: UUID): Promise<void> {
    return this.remove(`/entrances/${id}/`);
  }

  // --- floors ---------------------------------------------------------------
  floors(params?: QueryParams): Promise<Paginated<Floor>> {
    return this.getList<Floor>("/floors/", params);
  }
  floor(id: UUID): Promise<Floor> {
    return this.getOne<Floor>(`/floors/${id}/`);
  }
  createFloor(body: FloorWriteBody): Promise<Floor> {
    return this.post<Floor>("/floors/", body);
  }
  updateFloor(id: UUID, body: FloorWriteBody, expectedVersion: number): Promise<Floor> {
    return this.patch<Floor>(`/floors/${id}/`, this.withVersion(body, expectedVersion));
  }
  deleteFloor(id: UUID): Promise<void> {
    return this.remove(`/floors/${id}/`);
  }

  // --- unit types -----------------------------------------------------------
  // `UnitType` майдони `row_version` надорад — mutation-и он version намехоҳад.
  unitTypes(params?: QueryParams): Promise<Paginated<UnitType>> {
    return this.getList<UnitType>("/unit-types/", params);
  }
  unitType(id: UUID): Promise<UnitType> {
    return this.getOne<UnitType>(`/unit-types/${id}/`);
  }
  createUnitType(body: UnitTypeWriteBody): Promise<UnitType> {
    return this.post<UnitType>("/unit-types/", body);
  }
  updateUnitType(id: UUID, body: UnitTypeWriteBody): Promise<UnitType> {
    return this.patch<UnitType>(`/unit-types/${id}/`, { ...body });
  }
  deleteUnitType(id: UUID): Promise<void> {
    return this.remove(`/unit-types/${id}/`);
  }

  // --- units ----------------------------------------------------------------
  /**
   * Рӯйхати объектҳо бо ҳамаи филтрҳои `UnitFilter`.
   *
   * `options` typed аст — калиди нодуруст ё қимати нодурусти enum ҳанӯз дар
   * вақти компилятсия хато медиҳад, на ҳамчун параметри хомӯшона нодидагирифта.
   */
  listUnits(options: UnitListFilters = {}): Promise<Paginated<UnitListItem>> {
    return this.getList<UnitListItem>("/units/", options);
  }
  /** Номи кӯҳна; `QueryParams`-и хом мегирад. */
  units(params?: QueryParams): Promise<Paginated<UnitListItem>> {
    return this.getList<UnitListItem>("/units/", params);
  }
  getUnit(id: UUID): Promise<UnitDetail> {
    return this.getOne<UnitDetail>(`/units/${id}/`);
  }
  /** Номи кӯҳнаи `getUnit`. */
  unit(id: UUID): Promise<UnitDetail> {
    return this.getUnit(id);
  }
  createUnit(body: UnitCreateInput): Promise<UnitDetail> {
    return this.post<UnitDetail>("/units/", body);
  }
  /**
   * Навсозии оддӣ. Майдонҳои нарх ин ҷо ҚАБУЛ НАМЕШАВАНД (`UnitUpdateInput`) —
   * барои онҳо `changeUnitPrice` истифода мешавад.
   */
  updateUnit(id: UUID, body: UnitUpdateInput, expectedVersion: number): Promise<UnitDetail> {
    return this.patch<UnitDetail>(`/units/${id}/`, this.withVersion(body, expectedVersion));
  }

  /** Гузариши ҳолат — мақсад бояд аз `getUnitAllowedActions` гирифта шавад. */
  changeUnitStatus(
    id: UUID,
    to_status: UnitStatus,
    expectedVersion: number,
    reason = ""
  ): Promise<UnitDetail> {
    return this.post<UnitDetail>(
      `/units/${id}/change-status/`,
      this.withVersion({ to_status, reason }, expectedVersion)
    );
  }

  /**
   * Тағйири нарх. `expected_version` метавонад дар бадан ё ҳамчун аргументи
   * сеюм дода шавад — вале ҲАТМИСТ (overload-ҳо инро кафолат медиҳанд):
   * ягон роҳи typed-и даъват кардани ин метод бе версия вуҷуд надорад.
   */
  changeUnitPrice(id: UUID, body: ChangeUnitPriceInput): Promise<UnitDetail>;
  changeUnitPrice(
    id: UUID,
    body: UnitChangePriceBody,
    expectedVersion: number
  ): Promise<UnitDetail>;
  changeUnitPrice(
    id: UUID,
    body: UnitChangePriceBody & { expected_version?: number },
    expectedVersion?: number
  ): Promise<UnitDetail> {
    // Агар ҳарду холӣ бошанд (танҳо аз JS имконпазир), калид фиристода
    // намешавад ва backend хатои дурусти `expected_version_required` медиҳад.
    const version = expectedVersion ?? body.expected_version;
    return this.post<UnitDetail>(`/units/${id}/change-price/`, {
      ...body,
      expected_version: version,
    });
  }

  /** Бекор кардани фурӯш (sold -> available) — сабаб ҳатмист. */
  reverseUnitSale(
    id: UUID,
    body: UnitReverseSaleBody,
    expectedVersion: number
  ): Promise<UnitDetail> {
    return this.post<UnitDetail>(
      `/units/${id}/reverse-sale/`,
      this.withVersion({ ...body }, expectedVersion)
    );
  }

  archiveUnit(id: UUID, expectedVersion: number, reason = ""): Promise<UnitDetail> {
    return this.post<UnitDetail>(
      `/units/${id}/archive/`,
      this.withVersion({ reason }, expectedVersion)
    );
  }

  restoreUnit(id: UUID, expectedVersion: number, reason = ""): Promise<UnitDetail> {
    return this.post<UnitDetail>(
      `/units/${id}/restore/`,
      this.withVersion({ reason }, expectedVersion)
    );
  }

  /** Манбаи ягонаи ҳақиқат барои тугмаҳо ва гузаришҳои ҳолат. */
  getUnitAllowedActions(id: UUID): Promise<AllowedActions> {
    return this.getOne<AllowedActions>(`/units/${id}/allowed-actions/`);
  }
  /** Номи кӯҳнаи `getUnitAllowedActions`. */
  allowedActions(id: UUID): Promise<AllowedActions> {
    return this.getUnitAllowedActions(id);
  }

  getUnitStatusHistory(id: UUID, params?: QueryParams): Promise<Paginated<UnitStatusHistory>> {
    return this.getList<UnitStatusHistory>(`/units/${id}/status-history/`, params);
  }
  /** Номи кӯҳнаи `getUnitStatusHistory`. */
  unitStatusHistory(id: UUID, params?: QueryParams): Promise<Paginated<UnitStatusHistory>> {
    return this.getUnitStatusHistory(id, params);
  }

  getUnitPriceHistory(id: UUID, params?: QueryParams): Promise<Paginated<UnitPriceHistory>> {
    return this.getList<UnitPriceHistory>(`/units/${id}/price-history/`, params);
  }
  /** Номи кӯҳнаи `getUnitPriceHistory`. */
  unitPriceHistory(id: UUID, params?: QueryParams): Promise<Paginated<UnitPriceHistory>> {
    return this.getUnitPriceHistory(id, params);
  }

  /** `mode: "preview"` танҳо тафтиш мекунад, `"commit"` менависад. */
  bulkCreateUnits(body: BulkCreateBody): Promise<BulkCreateResult> {
    return this.post<BulkCreateResult>("/units/bulk-create/", { ...body });
  }

  bulkUpdateUnits(body: BulkUpdateBody): Promise<BulkUpdateResult> {
    return this.post<BulkUpdateResult>("/units/bulk-update/", { ...body });
  }

  // --- unit features --------------------------------------------------------
  unitFeatureDefinitions(params?: QueryParams): Promise<Paginated<UnitFeatureDefinition>> {
    return this.getList<UnitFeatureDefinition>("/unit-features/", params);
  }
  unitFeatureDefinition(id: UUID): Promise<UnitFeatureDefinition> {
    return this.getOne<UnitFeatureDefinition>(`/unit-features/${id}/`);
  }
  createUnitFeatureDefinition(
    body: UnitFeatureDefinitionWriteBody
  ): Promise<UnitFeatureDefinition> {
    return this.post<UnitFeatureDefinition>("/unit-features/", body);
  }
  updateUnitFeatureDefinition(
    id: UUID,
    body: UnitFeatureDefinitionWriteBody
  ): Promise<UnitFeatureDefinition> {
    return this.patch<UnitFeatureDefinition>(`/unit-features/${id}/`, { ...body });
  }
  deleteUnitFeatureDefinition(id: UUID): Promise<void> {
    return this.remove(`/unit-features/${id}/`);
  }

  unitFeatureValues(params?: QueryParams): Promise<Paginated<UnitFeatureValue>> {
    return this.getList<UnitFeatureValue>("/unit-feature-values/", params);
  }
  unitFeatureValue(id: UUID): Promise<UnitFeatureValue> {
    return this.getOne<UnitFeatureValue>(`/unit-feature-values/${id}/`);
  }
  createUnitFeatureValue(body: UnitFeatureValueWriteBody): Promise<UnitFeatureValue> {
    return this.post<UnitFeatureValue>("/unit-feature-values/", { ...body });
  }
  updateUnitFeatureValue(
    id: UUID,
    body: Partial<UnitFeatureValueWriteBody>
  ): Promise<UnitFeatureValue> {
    return this.patch<UnitFeatureValue>(`/unit-feature-values/${id}/`, { ...body });
  }
  /** Месозад ё навсозӣ мекунад (як қимат барои ҳар ҷуфти unit+feature). */
  upsertUnitFeatureValue(body: UnitFeatureValueWriteBody): Promise<UnitFeatureValue> {
    return this.patch<UnitFeatureValue>("/unit-feature-values/upsert/", { ...body });
  }
  deleteUnitFeatureValue(id: UUID): Promise<void> {
    return this.remove(`/unit-feature-values/${id}/`);
  }

  /** Ҳамаи қиматҳои хусусияти як объект (массиви оддӣ, бе саҳифабандӣ). */
  unitFeatures(unitId: UUID): Promise<UnitFeatureValue[]> {
    return this.getOne<UnitFeatureValue[]>(`/units/${unitId}/features/`);
  }
  setUnitFeature(unitId: UUID, feature: UUID, value: FeatureValue): Promise<UnitFeatureValue> {
    return this.post<UnitFeatureValue>(`/units/${unitId}/features/`, { feature, value });
  }

  // --- media & documents: project ------------------------------------------
  projectMedia(params?: QueryParams): Promise<Paginated<ProjectMedia>> {
    return this.getList<ProjectMedia>("/project-media/", params);
  }
  createProjectMedia(body: MediaWriteBody & { project: UUID }): Promise<ProjectMedia> {
    return this.post<ProjectMedia>("/project-media/", { ...body });
  }
  deleteProjectMedia(id: UUID): Promise<void> {
    return this.remove(`/project-media/${id}/`);
  }
  projectMediaDownload(id: UUID): Promise<DownloadUrl> {
    return this.getOne<DownloadUrl>(`/project-media/${id}/download/`);
  }

  projectDocuments(params?: QueryParams): Promise<Paginated<ProjectDocument>> {
    return this.getList<ProjectDocument>("/project-documents/", params);
  }
  createProjectDocument(body: DocumentWriteBody & { project: UUID }): Promise<ProjectDocument> {
    return this.post<ProjectDocument>("/project-documents/", { ...body });
  }
  deleteProjectDocument(id: UUID): Promise<void> {
    return this.remove(`/project-documents/${id}/`);
  }
  projectDocumentDownload(id: UUID): Promise<DownloadUrl> {
    return this.getOne<DownloadUrl>(`/project-documents/${id}/download/`);
  }

  // --- media & documents: building -----------------------------------------
  buildingMedia(params?: QueryParams): Promise<Paginated<BuildingMedia>> {
    return this.getList<BuildingMedia>("/building-media/", params);
  }
  createBuildingMedia(body: MediaWriteBody & { building: UUID }): Promise<BuildingMedia> {
    return this.post<BuildingMedia>("/building-media/", { ...body });
  }
  deleteBuildingMedia(id: UUID): Promise<void> {
    return this.remove(`/building-media/${id}/`);
  }
  buildingMediaDownload(id: UUID): Promise<DownloadUrl> {
    return this.getOne<DownloadUrl>(`/building-media/${id}/download/`);
  }

  buildingDocuments(params?: QueryParams): Promise<Paginated<BuildingDocument>> {
    return this.getList<BuildingDocument>("/building-documents/", params);
  }
  createBuildingDocument(body: DocumentWriteBody & { building: UUID }): Promise<BuildingDocument> {
    return this.post<BuildingDocument>("/building-documents/", { ...body });
  }
  deleteBuildingDocument(id: UUID): Promise<void> {
    return this.remove(`/building-documents/${id}/`);
  }
  buildingDocumentDownload(id: UUID): Promise<DownloadUrl> {
    return this.getOne<DownloadUrl>(`/building-documents/${id}/download/`);
  }

  // --- media & documents: unit ---------------------------------------------
  unitMedia(params?: QueryParams): Promise<Paginated<UnitMedia>> {
    return this.getList<UnitMedia>("/unit-media/", params);
  }
  createUnitMedia(body: MediaWriteBody & { unit: UUID }): Promise<UnitMedia> {
    return this.post<UnitMedia>("/unit-media/", { ...body });
  }
  deleteUnitMedia(id: UUID): Promise<void> {
    return this.remove(`/unit-media/${id}/`);
  }
  unitMediaDownload(id: UUID): Promise<DownloadUrl> {
    return this.getOne<DownloadUrl>(`/unit-media/${id}/download/`);
  }

  unitDocuments(params?: QueryParams): Promise<Paginated<UnitDocument>> {
    return this.getList<UnitDocument>("/unit-documents/", params);
  }
  createUnitDocument(body: DocumentWriteBody & { unit: UUID }): Promise<UnitDocument> {
    return this.post<UnitDocument>("/unit-documents/", { ...body });
  }
  deleteUnitDocument(id: UUID): Promise<void> {
    return this.remove(`/unit-documents/${id}/`);
  }
  unitDocumentDownload(id: UUID): Promise<DownloadUrl> {
    return this.getOne<DownloadUrl>(`/unit-documents/${id}/download/`);
  }

  // --- inventory analytics --------------------------------------------------
  inventoryStats(params?: QueryParams): Promise<InventoryStats> {
    return this.getOne<InventoryStats>("/inventory/stats/", params);
  }

  // --- imports --------------------------------------------------------------
  importJobs(params?: QueryParams): Promise<Paginated<ImportJob>> {
    return this.getList<ImportJob>("/unit-imports/", params);
  }
  importJob(id: UUID): Promise<ImportJob> {
    return this.getOne<ImportJob>(`/unit-imports/${id}/`);
  }
  uploadImport(buildingId: UUID, file: File, projectId?: UUID): Promise<ImportJob> {
    const form = new FormData();
    form.set("building", buildingId);
    if (projectId) form.set("project", projectId);
    form.set("file", file);
    return this.upload<ImportJob>("/unit-imports/", form);
  }
  confirmImport(id: UUID): Promise<ImportJob> {
    return this.post<ImportJob>(`/unit-imports/${id}/confirm/`);
  }
  cancelImport(id: UUID): Promise<ImportJob> {
    return this.post<ImportJob>(`/unit-imports/${id}/cancel/`);
  }

  // --- realtime (WebSocket) -------------------------------------------------
  /**
   * Ticket-и якдафъаинаи WebSocket (TTL <= 60s, як бор истифода мешавад).
   *
   * ЧАРО: handshake-и WS сарлавҳаи `Authorization` намегирад ва эътимоднома
   * ба query string меравад, ки nginx онро пурра log мекунад. Ба ҷои access
   * JWT ин ticket-и сӯхтанӣ ба `?ticket=` гузошта мешавад — ихроҷи он ба log
   * безарар аст. Пеш аз ҲАР пайваст ticket-и нав гирифта шавад.
   */
  createWsTicket(): Promise<{ ticket: string; expires_in: number }> {
    return this.post<{ ticket: string; expires_in: number }>("/notifications/ws-ticket/");
  }
}

// Типҳо ва factory-ҳои CRM аз ҳамин ҷо ҳам дастрасанд, то истеъмолкунанда
// нисфи чизро аз `@buildhub/api-client` ва нисфи дигарро аз роҳи дохилӣ нагирад.
export * from "./crm";
export * from "./public-site";
export * from "./unit-public";
export * from "./public-content";
export * from "./construction";
export * from "./procurement";
export * from "./warehouse";
export * from "./equipment";
export * from "./field";
export * from "./finance";
export * from "./workforce";
export * from "./customerPortal";
export * from "./executive";
export * from "./saas";
export * from "./platform";
export * from "./integrations";
export * from "./documents";
export * from "./notifications";
