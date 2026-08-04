// Ҳалкунандаи API-и бахши кор (вазифаҳо + ҳисоботи рӯзона).
//
// *** ЧАРО ҲАЛКУНАНДА, НА `client.construction` МУСТАҚИМ ***
// Домени сохтмон дар `packages/api-client/src/construction/*` ПУРРА навишта
// шудааст, вале adapter-и он дар constructor-и `ApiClient`
// (`packages/api-client/src/index.ts`) сохта мешавад — ва он файли МУШТАРАК аст,
// ки ба orchestrator тааллуқ дорад. То он сатрҳо васл нашаванд,
// `client.construction` `undefined` мемонад.
//
// Ҳамин ҳолат дар Phase 4.12 бо `publicContent` рух дод: модул тайёр буд,
// backend тайёр буд, вале як сатри васлкунӣ гум буд ва саҳифа ҳатто як дархост
// намефиристод — БЕ ягон хато ва бе ягон тести сурх. Ҳалли ҳамон ҷо
// (`features/public-content/api.ts`) ин ҷо такрор мешавад:
//
//   * агар adapter васл бошад — маҳз ҳамон истифода мешавад, бе ягон нусхаи
//     мантиқи auth/refresh/envelope;
//   * агар набошад — саҳифа ҳолати ХАТОи маҳаллисозишуда нишон медиҳад, на
//     маълумоти сохта ва на саҳифаи сафед.
//
// *** ЧАРО INTERFACE ИН ҶО ЭЪЛОН МЕШАВАД ***
// `@buildhub/api-client` ҳоло типи `ConstructionApi`-ро содир НАМЕКУНАД
// (`export * from "./construction"` низ ба orchestrator тааллуқ дорад), ва
// tsconfig импорти амиқи `@buildhub/api-client/construction`-ро иҷозат
// намедиҳад (alias танҳо ба реша нишон медиҳад). Бинобар ин ин ҷо ҲАМОН
// имзоҳо сохта мешаванд — ҳарф ба ҳарф аз
// `packages/api-client/src/construction/tasks.ts` ва `daily-reports.ts`.
// Азбаски санҷиши мутобиқат СОХТОРӢ аст, объекти воқеӣ ин interface-ро қонеъ
// мекунад; агар имзо дар пакет тағйир ёбад, `typecheck` дар ҷои даъват меафтад.

import type {
  ConstructionDownloadUrl,
  ConstructionListParams,
  ConstructionTask,
  ConstructionTaskCreateBody,
  ConstructionTaskFilters,
  ConstructionTaskListItem,
  ConstructionTaskUpdateBody,
  DailyReportAttachment,
  DailyReportAttachmentCompleteBody,
  DailyReportAttachmentCreated,
  DailyReportAttachmentRemoveBody,
  DailyReportAttachmentUploadBody,
  DailyReportDuplicateBody,
  DailyReportHistoryEntry,
  DailyReportTransitionBody,
  DailySiteReport,
  DailySiteReportCreateBody,
  DailySiteReportFilters,
  DailySiteReportListItem,
  DailySiteReportUpdateBody,
  Paginated,
  TaskAllowedTransition,
  TaskArchiveBody,
  TaskAssignBody,
  TaskAssignee,
  TaskAttachment,
  TaskAttachmentCompleteBody,
  TaskAttachmentCreateBody,
  TaskAttachmentUploadResponse,
  TaskChecklistItem,
  TaskChecklistItemCompleteBody,
  TaskChecklistItemCreateBody,
  TaskComment,
  TaskCommentCreateBody,
  TaskHistoryEntry,
  TaskTransitionBody,
  UUID,
} from "@buildhub/types";

// =============================================================================
// Имзоҳои интизорӣ
// =============================================================================

/** Зермаҷмӯи `createConstructionTasksApi`, ки бахши кор истифода мебарад. */
export interface TasksApiShape {
  list(params?: ConstructionTaskFilters): Promise<Paginated<ConstructionTaskListItem>>;
  get(id: UUID): Promise<ConstructionTask>;
  create(body: ConstructionTaskCreateBody): Promise<ConstructionTask>;
  update(
    id: UUID,
    body: ConstructionTaskUpdateBody,
    expectedVersion: number
  ): Promise<ConstructionTask>;
  transition(
    id: UUID,
    body: TaskTransitionBody,
    expectedVersion: number
  ): Promise<ConstructionTask>;
  assign(id: UUID, body: TaskAssignBody, expectedVersion: number): Promise<ConstructionTask>;
  archive(id: UUID, body: TaskArchiveBody, expectedVersion: number): Promise<ConstructionTask>;
  restore(id: UUID, body: TaskArchiveBody, expectedVersion: number): Promise<ConstructionTask>;
  listChecklist(id: UUID): Promise<TaskChecklistItem[]>;
  addChecklistItem(
    id: UUID,
    body: TaskChecklistItemCreateBody,
    expectedVersion: number
  ): Promise<TaskChecklistItem>;
  completeChecklistItem(
    id: UUID,
    itemId: UUID,
    body: TaskChecklistItemCompleteBody,
    expectedVersion: number
  ): Promise<TaskChecklistItem>;
  listComments(id: UUID, params?: ConstructionListParams): Promise<Paginated<TaskComment>>;
  addComment(id: UUID, body: TaskCommentCreateBody): Promise<TaskComment>;
  listAttachments(id: UUID): Promise<TaskAttachment[]>;
  requestAttachmentUpload(
    id: UUID,
    body: TaskAttachmentCreateBody
  ): Promise<TaskAttachmentUploadResponse>;
  completeAttachment(
    id: UUID,
    attachmentId: UUID,
    body: TaskAttachmentCompleteBody
  ): Promise<TaskAttachment>;
  attachmentDownloadUrl(id: UUID, attachmentId: UUID): Promise<ConstructionDownloadUrl>;
  listAssignees(id: UUID): Promise<TaskAssignee[]>;
  history(id: UUID, params?: ConstructionListParams): Promise<Paginated<TaskHistoryEntry>>;
  allowedActions(id: UUID): Promise<TaskAllowedTransition[]>;
}

/** Зермаҷмӯи `createConstructionDailyReportsApi`. */
export interface DailyReportsApiShape {
  list(params?: DailySiteReportFilters): Promise<Paginated<DailySiteReportListItem>>;
  get(id: UUID): Promise<DailySiteReport>;
  create(body: DailySiteReportCreateBody): Promise<DailySiteReport>;
  update(
    id: UUID,
    body: DailySiteReportUpdateBody,
    expectedVersion: number
  ): Promise<DailySiteReport>;
  submit(
    id: UUID,
    body: DailyReportTransitionBody,
    expectedVersion: number
  ): Promise<DailySiteReport>;
  approve(
    id: UUID,
    body: DailyReportTransitionBody,
    expectedVersion: number
  ): Promise<DailySiteReport>;
  reject(
    id: UUID,
    body: DailyReportTransitionBody,
    expectedVersion: number
  ): Promise<DailySiteReport>;
  reopen(
    id: UUID,
    body: DailyReportTransitionBody,
    expectedVersion: number
  ): Promise<DailySiteReport>;
  duplicate(
    id: UUID,
    body: DailyReportDuplicateBody,
    expectedVersion: number
  ): Promise<DailySiteReport>;
  history(id: UUID): Promise<DailyReportHistoryEntry[]>;
  requestAttachmentUpload(
    id: UUID,
    body: DailyReportAttachmentUploadBody,
    expectedVersion: number
  ): Promise<DailyReportAttachmentCreated>;
  completeAttachment(
    id: UUID,
    body: DailyReportAttachmentCompleteBody,
    attachmentExpectedVersion: number
  ): Promise<DailyReportAttachment>;
  removeAttachment(
    id: UUID,
    body: DailyReportAttachmentRemoveBody,
    attachmentExpectedVersion: number
  ): Promise<DailySiteReport>;
  attachmentDownloadUrl(id: UUID, attachmentId: UUID): Promise<ConstructionDownloadUrl>;
}

/** Он чизе, ки саҳифаҳои бахши кор аз `ApiClient` талаб мекунанд. */
export interface ConstructionWorkApi {
  tasks: TasksApiShape;
  dailyReports: DailyReportsApiShape;
}

// =============================================================================
// Ҳалкунанда
// =============================================================================

/** Клиенте, ки метавонад adapter-и сохтмонро дошта бошад (ё ҳанӯз надошта бошад). */
interface MaybeConstructionClient {
  construction?: {
    tasks?: TasksApiShape;
    dailyReports?: DailyReportsApiShape;
  };
}

/**
 * Adapter-и бахши кор ё `null`, агар он ҳанӯз ба `ApiClient` васл нашуда бошад.
 *
 * ДУ домен ҶУДОГОНА санҷида мешаванд: `client.construction` метавонад мавҷуд
 * бошад, вале яке аз домен-ҳо дар композитсия фаромӯш шуда бошад — ва он гоҳ
 * як саҳифа кор мекард, дигараш дар runtime бо `undefined is not a function`
 * меафтод.
 */
export function resolveConstructionWorkApi(client: unknown): ConstructionWorkApi | null {
  const root = (client as MaybeConstructionClient | null)?.construction;
  if (!root) return null;
  const { tasks, dailyReports } = root;
  if (!tasks || !dailyReports) return null;
  return { tasks, dailyReports };
}
