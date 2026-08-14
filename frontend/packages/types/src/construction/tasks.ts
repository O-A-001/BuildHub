// Типҳои вазифаҳои сохтмон (Phase 5.3).
//
// САРЧАШМА: `backend/apps/construction/serializers_task.py` + `models_task.py`.
//
// *** ДУ ҚОИДАИ ҲАТМӢ ***
// 1. `status` дар ҳеҷ бадани НАВИШТ нест — ҳолат танҳо аз `transition/`
//    мегузарад. Агар он дар `PATCH` мебуд, «таҳрири сарлавҳа» метавонист
//    вазифаро бе матритса ва бе таърих хотима диҳад.
// 2. Гузаришҳо ҳеҷ гоҳ дар frontend ҳисоб намешаванд — `allowed_transitions`
//    (дар detail) ва `GET .../allowed-actions/` манбаи ЯГОНА мебошанд.
//
// *** ЧАРО `expected_version` ИН ҶО ҲАТМИСТ, ГАРЧАНДЕ SERIALIZER `required=False` ***
// `views_task._TaskActorMixin._expected_version` онро ПЕШ аз serializer бо
// `parse_expected_version(..., required=True)` мехонад — набудани он 400
// `expected_version_required` медиҳад. `required=False` дар serializer танҳо
// барои он аст, ки хатои умумии майдон коди устувори домениро напӯшонад.
// Бинобар ин дар TypeScript он ҲАТМист: типи «ихтиёрӣ» дар ин ҷо танҳо
// дархостҳои шикастаро иҷозат медод.

import type {
  ConstructionHistoryCore,
  ConstructionListParams,
  ConstructionPresignedUpload,
  ConstructionVersionBody,
  DecimalString,
  ISODate,
  ISODateTime,
  UUID,
} from "./common";

// --- Enum-ҳо (аз `models_task.py`) -------------------------------------------
/** `ConstructionTask.Status`. */
export const CONSTRUCTION_TASK_STATUSES = [
  "draft",
  "planned",
  "ready",
  "in_progress",
  "blocked",
  "on_hold",
  "completed",
  "verified",
  "cancelled",
] as const;
export type ConstructionTaskStatus = (typeof CONSTRUCTION_TASK_STATUSES)[number];

/** `ConstructionTask.Priority`. */
export const CONSTRUCTION_TASK_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type ConstructionTaskPriority = (typeof CONSTRUCTION_TASK_PRIORITIES)[number];

/** `ConstructionTaskAttachment.Kind`. */
export const CONSTRUCTION_TASK_ATTACHMENT_KINDS = [
  "photo",
  "document",
  "drawing",
  "other",
] as const;
export type ConstructionTaskAttachmentKind =
  (typeof CONSTRUCTION_TASK_ATTACHMENT_KINDS)[number];

// --- Сатрҳои алоқаманд -------------------------------------------------------
/** `serializers_task.TaskChecklistItemSerializer`. */
export interface TaskChecklistItem {
  id: UUID;
  position: number;
  text: string;
  is_required: boolean;
  is_completed: boolean;
  completed_by: UUID | null;
  completed_by_name: string;
  completed_at: ISODateTime | null;
  /** `FileObject`-и ХУСУСӢ — далели иҷрои банд. */
  evidence: UUID | null;
  note: string;
  created_at: ISODateTime;
}

/** `serializers_task.TaskAssigneeSerializer`. */
export interface TaskAssignee {
  id: UUID;
  user: UUID;
  user_name: string;
  assigned_by: UUID | null;
  assigned_at: ISODateTime;
  note: string;
}

/** `serializers_task.TaskFollowerSerializer`. */
export interface TaskFollower {
  id: UUID;
  user: UUID;
  user_name: string;
  added_by: UUID | null;
  created_at: ISODateTime;
}

/** `serializers_task.TaskCommentSerializer`. */
export interface TaskComment {
  id: UUID;
  task: UUID;
  author: UUID | null;
  author_name: string;
  body: string;
  is_edited: boolean;
  edited_at: ISODateTime | null;
  created_at: ISODateTime;
}

/**
 * `serializers_task.TaskAttachmentSerializer`.
 *
 * `object_key` ҚАСДАН нест — калиди объект роҳи дохилии storage аст. Боркашӣ
 * танҳо тавассути URL-и имзошудаи кӯтоҳумр (`.../download/`).
 */
export interface TaskAttachment {
  id: UUID;
  task: UUID;
  file: UUID;
  filename: string;
  content_type: string;
  size: number;
  /** `pending` | `ready` | … — ҳолати худи `FileObject`. */
  file_status: string;
  kind: ConstructionTaskAttachmentKind;
  caption: string;
  uploaded_by: UUID | null;
  uploaded_by_name: string;
  created_at: ISODateTime;
}

/** `serializers_task.TaskHistorySerializer` — аз ҷадвали МУШТАРАКи домен. */
export interface TaskHistoryEntry extends ConstructionHistoryCore {
  id: UUID;
  entity_type: string;
  entity_id: UUID;
  changed_by_name: string;
}

/**
 * `serializers_task.TaskAllowedTransitionSerializer`.
 *
 * `required_permission` метавонад сатри ХОЛӢ бошад (гузариши бе иҷозати махсус).
 */
export interface TaskAllowedTransition {
  to_status: ConstructionTaskStatus;
  requires_reason: boolean;
  required_permission: string;
  is_reopen: boolean;
}

// --- Вазифа ------------------------------------------------------------------
/** `serializers_task.ConstructionTaskListSerializer` — сатри ҷадвал. */
export interface ConstructionTaskListItem {
  id: UUID;
  project: UUID;
  project_name: string;
  wbs_node: UUID | null;
  wbs_node_code: string;
  location: UUID | null;
  location_label: string;
  title: string;
  status: ConstructionTaskStatus;
  priority: ConstructionTaskPriority;
  planned_start_date: ISODate | null;
  planned_end_date: ISODate | null;
  /** `DecimalField(5, 2)` — фоиз ҳамеша САТР. */
  progress_percent: DecimalString;
  responsible_user: UUID | null;
  responsible_user_name: string;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  row_version: number;
}

/** `serializers_task.ConstructionTaskSerializer` — намоиши пурра. */
export interface ConstructionTask {
  id: UUID;
  project: UUID;
  wbs_node: UUID | null;
  location: UUID | null;
  title: string;
  description: string;
  status: ConstructionTaskStatus;
  priority: ConstructionTaskPriority;
  planned_start_date: ISODate | null;
  planned_end_date: ISODate | null;
  actual_start_date: ISODate | null;
  actual_end_date: ISODate | null;
  progress_percent: DecimalString;
  responsible_user: UUID | null;
  estimated_hours: DecimalString | null;
  blocked_reason: string;
  cancel_reason: string;
  started_at: ISODateTime | null;
  completed_at: ISODateTime | null;
  completed_by: UUID | null;
  verified_at: ISODateTime | null;
  verified_by: UUID | null;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
  responsible_user_name: string;
  checklist_items: TaskChecklistItem[];
  task_assignees: TaskAssignee[];
  predecessor_ids: UUID[];
  allowed_transitions: TaskAllowedTransition[];
}

/** `serializers_task.ConstructionTaskCreateSerializer` — вазифаи нав ҳамеша `draft`. */
export interface ConstructionTaskCreateBody {
  project: UUID;
  wbs_node?: UUID | null;
  location?: UUID | null;
  title: string;
  description?: string;
  priority?: ConstructionTaskPriority;
  planned_start_date?: ISODate | null;
  planned_end_date?: ISODate | null;
  estimated_hours?: DecimalString | null;
  responsible_user?: UUID | null;
  predecessors?: UUID[];
}

/**
 * `serializers_task.ConstructionTaskUpdateSerializer`.
 *
 * `PUT` қасдан вуҷуд надорад: навсозии пурра майдонҳои танҳо аз action
 * тағйирёбандаро (`status`, `responsible_user`) ба payload-и клиент мекашид.
 */
export interface ConstructionTaskUpdateBody extends ConstructionVersionBody {
  title?: string;
  description?: string;
  priority?: ConstructionTaskPriority;
  planned_start_date?: ISODate | null;
  planned_end_date?: ISODate | null;
  actual_start_date?: ISODate | null;
  actual_end_date?: ISODate | null;
  progress_percent?: DecimalString;
  estimated_hours?: DecimalString | null;
  wbs_node?: UUID | null;
  location?: UUID | null;
  predecessors?: UUID[];
}

/** `serializers_task.TaskTransitionSerializer`. */
export interface TaskTransitionBody extends ConstructionVersionBody {
  to_status: ConstructionTaskStatus;
  reason?: string;
  progress_percent?: DecimalString | null;
}

/** `serializers_task.TaskAssignSerializer` — ҳарду рӯйхат ошкоро ИВАЗ мешаванд. */
export interface TaskAssignBody extends ConstructionVersionBody {
  responsible_user?: UUID | null;
  assignees?: UUID[];
  note?: string;
}

/** `serializers_task.ChecklistItemCreateSerializer`. */
export interface TaskChecklistItemCreateBody extends ConstructionVersionBody {
  text: string;
  is_required?: boolean;
  position?: number | null;
}

/** `serializers_task.ChecklistItemCompleteSerializer`. */
export interface TaskChecklistItemCompleteBody extends ConstructionVersionBody {
  evidence?: UUID | null;
  note?: string;
}

/** `serializers_task.TaskCommentCreateSerializer` — БЕ `expected_version`. */
export interface TaskCommentCreateBody {
  body: string;
}

/** `serializers_task.TaskFollowSerializer` — ҳам барои `followers`, ҳам `unfollow`. */
export interface TaskFollowBody {
  user: UUID;
}

/** `serializers_task.TaskAttachmentCreateSerializer`. */
export interface TaskAttachmentCreateBody {
  kind: ConstructionTaskAttachmentKind;
  filename: string;
  content_type: string;
  size: number;
  caption?: string;
}

/** `serializers_task.TaskAttachmentCompleteSerializer`. */
export interface TaskAttachmentCompleteBody {
  checksum?: string;
}

/** `serializers_task.TaskAttachmentUploadSerializer` — ҷавоби оғози боркунӣ. */
export interface TaskAttachmentUploadResponse {
  attachment: TaskAttachment;
  upload: ConstructionPresignedUpload;
}

/** `serializers_task.TaskArchiveSerializer` — ҳам барои `archive`, ҳам `restore`. */
export interface TaskArchiveBody extends ConstructionVersionBody {
  reason?: string;
}

/** Филтрҳои `GET /construction/tasks/` — `filterset_fields`-и viewset. */
export type ConstructionTaskFilters = ConstructionListParams & {
  project?: UUID;
  wbs_node?: UUID;
  location?: UUID;
  status?: ConstructionTaskStatus;
  priority?: ConstructionTaskPriority;
  responsible_user?: UUID;
  include_archived?: boolean;
  /**
   * Филтрҳои саҳроӣ (Phase 15).
   *
   * `assigned_to_me` ва `overdue` дар СЕРВЕР ҳисоб мешаванд. Ҳисоби маҳаллии
   * «мӯҳлат гузашт» шарти «кадом ҳолат хотимавист»-ро такрор мекард — яъне
   * ҳамон матритсаи гузариш, ки frontend ҳеҷ гоҳ набояд донад.
   */
  assigned_to_me?: boolean;
  overdue?: boolean;
  /** Вазифаҳое, ки корбар дар бригадаи иҷрокунандаи онҳост. */
  assigned_team_member?: boolean;
  planned_end_date__gte?: ISODate;
  planned_end_date__lte?: ISODate;
};
