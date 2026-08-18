// API-и вазифаҳои сохтмон — `/construction/tasks/`.
//
// `PUT` ва `DELETE` вуҷуд надоранд (`http_method_names` танҳо
// `get`/`post`/`patch`): вазифа бойгонӣ мешавад, на ҳазф.
//
// *** ЧАРО ҲАР ГУЗАРИШ ЯК МЕТОД НЕСТ ***
// Backend ЯК роҳи `transition/` дорад ва матритса дар `services_task` аст.
// Агар ин ҷо `start()`, `complete()`, `verify()` месохтем, номи гузаришҳо дар
// frontend такрор мешуданд ва ҳар тағйири матритса ду ҷойро мехост.
// Рӯйхати гузаришҳои дастрас аз `task.allowed_transitions` ё
// `allowedActions()` меояд.

import type {
  ConstructionDownloadUrl,
  ConstructionTask,
  ConstructionTaskCreateBody,
  ConstructionTaskFilters,
  ConstructionTaskListItem,
  ConstructionTaskUpdateBody,
  ConstructionListParams,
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
  TaskFollowBody,
  TaskFollower,
  TaskHistoryEntry,
  TaskTransitionBody,
  UUID,
} from "@buildhub/types";
import { CONSTRUCTION_ROOT, type ConstructionHttp } from "./http";

const TASKS = `${CONSTRUCTION_ROOT}tasks/`;

export function createConstructionTasksApi(http: ConstructionHttp) {
  return {
    list(params?: ConstructionTaskFilters): Promise<Paginated<ConstructionTaskListItem>> {
      return http.getList<ConstructionTaskListItem>(TASKS, { ...params });
    },

    /** Вазифаи пурра — бо рӯйхати санҷиш, бригада ва гузаришҳои иҷозатдодашуда. */
    get(id: UUID): Promise<ConstructionTask> {
      return http.get<ConstructionTask>(`${TASKS}${id}/`);
    },

    /** Вазифаи нав ҳамеша `draft` аст — `status` дар бадан НЕСТ. */
    create(body: ConstructionTaskCreateBody): Promise<ConstructionTask> {
      return http.post<ConstructionTask>(TASKS, body);
    },

    /**
     * `idempotencyKey` ихтиёрист ва маҳз барои навбати ОФЛАЙНи Field аст
     * (`task.progress`).
     *
     * Бе он такрори ДАҚИҚАН ҳамон `PATCH` 409 `stale_version` мегирифт:
     * навишти якум `row_version`-ро сарф мекунад ва такрор ба версияи кӯҳна
     * мезанад. Корбар banner-и конфликти БАРДУРӮҒ бо талаби Reload/Discard
     * медид, гарчанде фоизи ӯ аллакай дар сервер буд.
     */
    update(
      id: UUID,
      body: ConstructionTaskUpdateBody,
      expectedVersion: number,
      idempotencyKey?: string
    ): Promise<ConstructionTask> {
      return http.patch<ConstructionTask>(
        `${TASKS}${id}/`,
        http.withVersion(body, expectedVersion),
        idempotencyKey
      );
    },

    /** Гузариши ҳолат — ҳадаф аз `allowed_transitions` гирифта мешавад. */
    /**
     * `idempotencyKey` ихтиёрист ва маҳз барои навбати ОФЛАЙНи Field аст.
     *
     * Навбат такрорро МАҲАЛЛӢ мебандад (сатри `synced` дигар фиристода
     * намешавад), вале як тиреза кушода мемонд: агар tab маҳз ҳангоми
     * дархост баста шавад, сабт ҳамчун `syncing` дар диск мемонад ва
     * ҳангоми хониши навбатӣ ба `queued` бармегардад — яъне ҳамон амал
     * ДУ БОР мерафт. Танҳо калиди сервер инро баста метавонад.
     */
    transition(
      id: UUID,
      body: TaskTransitionBody,
      expectedVersion: number,
      idempotencyKey?: string
    ): Promise<ConstructionTask> {
      return http.post<ConstructionTask>(
        `${TASKS}${id}/transition/`,
        http.withVersion(body, expectedVersion),
        idempotencyKey
      );
    },

    /** Таъини масъул ва бригада — ҳарду рӯйхат ошкоро ИВАЗ мешаванд. */
    assign(id: UUID, body: TaskAssignBody, expectedVersion: number): Promise<ConstructionTask> {
      return http.post<ConstructionTask>(
        `${TASKS}${id}/assign/`,
        http.withVersion(body, expectedVersion)
      );
    },

    archive(id: UUID, body: TaskArchiveBody, expectedVersion: number): Promise<ConstructionTask> {
      return http.post<ConstructionTask>(
        `${TASKS}${id}/archive/`,
        http.withVersion(body, expectedVersion)
      );
    },

    restore(id: UUID, body: TaskArchiveBody, expectedVersion: number): Promise<ConstructionTask> {
      return http.post<ConstructionTask>(
        `${TASKS}${id}/restore/`,
        http.withVersion(body, expectedVersion)
      );
    },

    // --- рӯйхати санҷиш ---
    /** Ҷавоб рӯйхати ХОМ аст (бе саҳифабандӣ) — ниг. `views_task.checklist`. */
    listChecklist(id: UUID): Promise<TaskChecklistItem[]> {
      return http.get<TaskChecklistItem[]>(`${TASKS}${id}/checklist/`);
    },

    /** Банди нав. `expectedVersion` версияи ВАЗИФА аст, на банд. */
    addChecklistItem(
      id: UUID,
      body: TaskChecklistItemCreateBody,
      expectedVersion: number
    ): Promise<TaskChecklistItem> {
      return http.post<TaskChecklistItem>(
        `${TASKS}${id}/checklist/`,
        http.withVersion(body, expectedVersion)
      );
    },

    completeChecklistItem(
      id: UUID,
      itemId: UUID,
      body: TaskChecklistItemCompleteBody,
      expectedVersion: number,
      idempotencyKey?: string
    ): Promise<TaskChecklistItem> {
      return http.post<TaskChecklistItem>(
        `${TASKS}${id}/checklist/${itemId}/complete/`,
        http.withVersion(body, expectedVersion),
        idempotencyKey
      );
    },

    // --- шарҳҳо ---
    /** Шарҳҳо САҲИФАБАНДӢ мешаванд (`paginate_queryset` дар view). */
    listComments(id: UUID, params?: ConstructionListParams): Promise<Paginated<TaskComment>> {
      return http.getList<TaskComment>(`${TASKS}${id}/comments/`, { ...params });
    },

    /** Шарҳ БЕ `expected_version` — он ҳолати вазифаро тағйир намедиҳад. */
    addComment(
      id: UUID,
      body: TaskCommentCreateBody,
      idempotencyKey?: string
    ): Promise<TaskComment> {
      return http.post<TaskComment>(`${TASKS}${id}/comments/`, body, idempotencyKey);
    },

    // --- замимаҳо ---
    /** Рӯйхати ХОМ (бе саҳифабандӣ). */
    listAttachments(id: UUID): Promise<TaskAttachment[]> {
      return http.get<TaskAttachment[]>(`${TASKS}${id}/attachments/`);
    },

    /**
     * Оғози боркунӣ — presigned PUT.
     *
     * `expected_version` НЕСТ: сатри вазифа тағйир намеёбад, танҳо сатри
     * замимаи нав сохта мешавад (`TaskAttachmentCreateSerializer` онро
     * умуман надорад).
     */
    requestAttachmentUpload(
      id: UUID,
      body: TaskAttachmentCreateBody
    ): Promise<TaskAttachmentUploadResponse> {
      return http.post<TaskAttachmentUploadResponse>(`${TASKS}${id}/attachments/`, body);
    },

    /** Анҷоми боркунӣ — идемпотент. */
    completeAttachment(
      id: UUID,
      attachmentId: UUID,
      body: TaskAttachmentCompleteBody
    ): Promise<TaskAttachment> {
      return http.post<TaskAttachment>(
        `${TASKS}${id}/attachments/${attachmentId}/complete/`,
        body
      );
    },

    /** URL-и имзошудаи КӮТОҲУМР — ҳамаи файлҳои Phase 5 хусусианд. */
    attachmentDownloadUrl(id: UUID, attachmentId: UUID): Promise<ConstructionDownloadUrl> {
      return http.get<ConstructionDownloadUrl>(
        `${TASKS}${id}/attachments/${attachmentId}/download/`
      );
    },

    // --- нозирон ---
    listFollowers(id: UUID): Promise<TaskFollower[]> {
      return http.get<TaskFollower[]>(`${TASKS}${id}/followers/`);
    },

    /** Илова кардани нозир — идемпотент. */
    follow(id: UUID, body: TaskFollowBody): Promise<TaskFollower> {
      return http.post<TaskFollower>(`${TASKS}${id}/followers/`, body);
    },

    /** Хориҷ кардани нозир — `POST`, на `DELETE` (роҳи алоҳида дар view). */
    unfollow(id: UUID, body: TaskFollowBody): Promise<void> {
      return http.post<void>(`${TASKS}${id}/unfollow/`, body);
    },

    /** Бригадаи ҷорӣ — рӯйхати ХОМ. */
    listAssignees(id: UUID): Promise<TaskAssignee[]> {
      return http.get<TaskAssignee[]>(`${TASKS}${id}/assignees/`);
    },

    // --- таърих ва амалҳо ---
    /** Таърих САҲИФАБАНДӢ мешавад. */
    history(id: UUID, params?: ConstructionListParams): Promise<Paginated<TaskHistoryEntry>> {
      return http.getList<TaskHistoryEntry>(`${TASKS}${id}/history/`, { ...params });
    },

    /**
     * Гузаришҳои имконпазир бо талаботи сабаб/иҷозати ҳар яке.
     *
     * Манбаъ ҲАМОН матритсаи service аст, бинобар ин UI ва сервер ҳеҷ гоҳ ду
     * ҷавоби гуногун дода наметавонанд.
     */
    allowedActions(id: UUID): Promise<TaskAllowedTransition[]> {
      return http.get<TaskAllowedTransition[]>(`${TASKS}${id}/allowed-actions/`);
    },
  };
}

export type ConstructionTasksApi = ReturnType<typeof createConstructionTasksApi>;
