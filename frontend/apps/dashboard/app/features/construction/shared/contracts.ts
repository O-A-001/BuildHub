// Қарордоди байни serializer-ҳои backend ва компонентҳои муштараки сохтмон.
//
// *** ЧАРО ИН ФАЙЛ УМУМАН ВУҶУД ДОРАД — ДАРСИ PHASE 4.5 ***
//
// Дар Phase 4.5 ҳарду тараф сабз буданд, вале дар браузер ҳеҷ чиз кор
// намекард: ҳар тараф fixture-и ШАКЛИ ХУДРО истифода мебурд ва номи майдонҳо
// мувофиқ набуданд. Дар модули сохтмон ҳамин хатар БИСЁР ҶИДДИТАР аст, зеро
// ЧОР serializer-и далел (evidence) ЧОР номи гуногун барои ҲАМОН як чиз
// доранд:
//
//   ном/файл:  `file_name`   (ProgressEvidenceSerializer, DefectEvidenceSerializer)
//              `original_filename` (InspectionEvidenceSerializer)
//              `filename`    (TaskAttachmentSerializer)
//   ҳаҷм:      `file_size`   (ProgressEvidenceSerializer)
//              `size`        (InspectionEvidenceSerializer, TaskAttachmentSerializer)
//              — умуман нест  (DefectEvidenceSerializer)
//   вақти сурат: `captured_at` (Progress, Inspection)
//              `taken_at`    (Defect)
//              — умуман нест  (TaskAttachment)
//
// Агар галерея «мустақиман» майдонҳоро мехонд, се домен аз чор кор мекард ва
// чорумаш сатри холӣ нишон медод — БЕ ягон хато, бе ягон тести сурх.
//
// РОҲИ ҲАЛЛ: галерея (ва панели тасдиқ, ва лента) шакли НОРМАЛИЗОНИДАШУДА
// мегиранд, ва табдил дар ин ҷо, дар ЯК ҷо, бо adapter-и алоҳида барои ҳар
// serializer-и ВОҚЕӢ иҷро мешавад. Ҳар interface-и `*Row` айнан рӯйхати
// `Meta.fields`-и serializer аст; тести қарордод рӯйхатро бо literal-и
// МУСТАҚИЛ муқоиса мекунад.
//
// МАНБАИ ҲАҚИҚАТ:
//   backend/apps/construction/serializers_progress.py   (ProgressEvidence, ProgressApproval)
//   backend/apps/construction/serializers_inspection.py (InspectionEvidence, InspectionApproval)
//   backend/apps/construction/serializers_task.py       (TaskAttachment, TaskHistory)
//   backend/apps/construction/serializers_defect.py     (DefectEvidence)
//   backend/apps/construction/serializers_document.py   (ConstructionDocumentApproval)
//   backend/apps/construction/serializers_wbs.py        (ConstructionLocation)

// =============================================================================
// 1. Далел (evidence)
// =============================================================================

/** Шакли ЯГОНАи далел, ки `ConstructionEvidenceGallery` мефаҳмад. */
export interface ConstructionEvidenceItem {
  id: string;
  /** Номи аслии файл; сатри холӣ агар backend онро надода бошад. */
  fileName: string;
  contentType: string;
  /** Ҳаҷм бо байт; `null` вақте serializer онро умуман надорад. */
  size: number | null;
  /** Ҳолати файл дар storage (`pending`/`ready`/…) — аз `apps.files`. */
  fileStatus: string;
  /** Навъи далел (`photo`, `document`, `before`, `after`, …); "" агар набошад. */
  kind: string;
  caption: string;
  /** Вақти сурат/ченкунӣ, ISO; `null` агар набошад. */
  capturedAt: string | null;
  createdAt: string | null;
}

/** `ProgressEvidenceSerializer.Meta.fields` — қисми барои UI лозим. */
export interface ProgressEvidenceRow {
  id: string;
  file_name: string;
  file_status: string;
  file_size: number;
  content_type: string;
  is_private: boolean;
  kind: string;
  caption: string;
  captured_at: string | null;
  created_at: string;
}

/** `InspectionEvidenceSerializer.Meta.fields` — қисми барои UI лозим. */
export interface InspectionEvidenceRow {
  id: string;
  item_key: string;
  caption: string;
  captured_at: string | null;
  original_filename: string;
  content_type: string;
  size: number;
  file_status: string;
  created_at: string;
}

/** `TaskAttachmentSerializer.Meta.fields` — қисми барои UI лозим. */
export interface TaskAttachmentRow {
  id: string;
  filename: string;
  content_type: string;
  size: number;
  file_status: string;
  kind: string;
  caption: string;
  created_at: string;
}

/** `DefectEvidenceSerializer.Meta.fields` — қисми барои UI лозим. */
export interface DefectEvidenceRow {
  id: string;
  kind: string;
  file_name: string;
  file_status: string;
  content_type: string;
  caption: string;
  taken_at: string | null;
  created_at: string;
}

export function evidenceFromProgress(row: ProgressEvidenceRow): ConstructionEvidenceItem {
  return {
    id: row.id,
    fileName: row.file_name,
    contentType: row.content_type,
    size: row.file_size,
    fileStatus: row.file_status,
    kind: row.kind,
    caption: row.caption,
    capturedAt: row.captured_at,
    createdAt: row.created_at,
  };
}

export function evidenceFromInspection(row: InspectionEvidenceRow): ConstructionEvidenceItem {
  return {
    id: row.id,
    fileName: row.original_filename,
    contentType: row.content_type,
    size: row.size,
    fileStatus: row.file_status,
    // `InspectionEvidence` навъ надорад — банди рӯйхати санҷиш нақши онро
    // мебозад. Ҳамон `item_key` ба `kind` НАМЕРАВАД: он маънои дигар дорад ва
    // омехтани онҳо галереяро гумроҳ мекард.
    kind: "",
    caption: row.caption,
    capturedAt: row.captured_at,
    createdAt: row.created_at,
  };
}

export function evidenceFromTaskAttachment(row: TaskAttachmentRow): ConstructionEvidenceItem {
  return {
    id: row.id,
    fileName: row.filename,
    contentType: row.content_type,
    size: row.size,
    fileStatus: row.file_status,
    kind: row.kind,
    caption: row.caption,
    // Замимаи вазифа вақти сурат надорад — `null`, на `created_at`: ин ду чиз
    // фарқ мекунанд ва иваз кардани онҳо «сурати дирӯза»-ро ҳамчун «имрӯза»
    // нишон медод.
    capturedAt: null,
    createdAt: row.created_at,
  };
}

export function evidenceFromDefect(row: DefectEvidenceRow): ConstructionEvidenceItem {
  return {
    id: row.id,
    fileName: row.file_name,
    contentType: row.content_type,
    // `DefectEvidenceSerializer` ҳаҷмро умуман намедиҳад.
    size: null,
    fileStatus: row.file_status,
    kind: row.kind,
    caption: row.caption,
    capturedAt: row.taken_at,
    createdAt: row.created_at,
  };
}

// =============================================================================
// 2. Қарори тасдиқ (approval)
// =============================================================================

/** Шакли ЯГОНАи қарор, ки `ConstructionApprovalPanel` мефаҳмад. */
export interface ConstructionApprovalRecord {
  id: string;
  /** `approved` | `rejected` | `pending` | `approved_with_comments`. */
  decision: string;
  /** Матни қарор (дар backend ё `note`, ё `comment`). */
  note: string;
  /** Номи қарордиҳанда; сатри холӣ агар танҳо ID маълум бошад. */
  decidedByName: string;
  /** ID-и қарордиҳанда (`decided_by` ё `approver`). */
  decidedById: string | null;
  decidedAt: string | null;
  /** Сатри иловагӣ: фоизи тасдиқшуда, ҳолати лаҳза, рақами навбат ва ғ. */
  detail: string;
}

/** `ProgressApprovalSerializer.Meta.fields` — қисми барои UI лозим. */
export interface ProgressApprovalRow {
  id: string;
  decision: string;
  note: string;
  approved_percent: string | null;
  approved_quantity: string | null;
  decided_by: string | null;
  decided_by_name: string;
  decided_at: string | null;
}

/** `InspectionApprovalSerializer.Meta.fields` — қисми барои UI лозим. */
export interface InspectionApprovalRow {
  id: string;
  decision: string;
  approver: string | null;
  decided_at: string | null;
  comment: string;
  status_at_decision: string;
  created_at: string;
}

/** `ConstructionDocumentApprovalSerializer.Meta.fields` — қисми барои UI лозим. */
export interface DocumentApprovalRow {
  id: string;
  revision: string | null;
  approver: string | null;
  sequence: number;
  decision: string;
  comment: string;
  decided_at: string | null;
}

export function approvalFromProgress(row: ProgressApprovalRow): ConstructionApprovalRecord {
  // Фоиз ҳамеша ҳамчун САТР мемонад: `Decimal`-и DRF ба `number` табдил дода
  // шавад, «33.33» ба 33.329999… мешавад ва ҷамъи фоизҳо аз ҳисоби сервер
  // фарқ мекунад.
  const detail =
    row.approved_percent !== null && row.approved_percent !== ""
      ? `${row.approved_percent}%`
      : row.approved_quantity !== null && row.approved_quantity !== ""
        ? row.approved_quantity
        : "";
  return {
    id: row.id,
    decision: row.decision,
    note: row.note,
    decidedByName: row.decided_by_name,
    decidedById: row.decided_by,
    decidedAt: row.decided_at,
    detail,
  };
}

export function approvalFromInspection(row: InspectionApprovalRow): ConstructionApprovalRecord {
  return {
    id: row.id,
    decision: row.decision,
    note: row.comment,
    // `InspectionApprovalSerializer` танҳо ID медиҳад — ном лозим бошад,
    // саҳифа онро аз `useCompanyUserName`-и худ мегирад.
    decidedByName: "",
    decidedById: row.approver,
    decidedAt: row.decided_at,
    detail: row.status_at_decision,
  };
}

export function approvalFromDocument(row: DocumentApprovalRow): ConstructionApprovalRecord {
  return {
    id: row.id,
    decision: row.decision,
    note: row.comment,
    decidedByName: "",
    decidedById: row.approver,
    decidedAt: row.decided_at,
    detail: String(row.sequence),
  };
}

// =============================================================================
// 3. Таърихи ҳолат (`ConstructionStatusHistory`)
// =============================================================================

/**
 * `TaskHistorySerializer.Meta.fields` — АЙНАН.
 *
 * Ҷадвали `construction_status_history` ЯГОНА барои ҳамаи домен аст (вазифа,
 * ҳисобот, санҷиш, нуқс, ҳуҷҷат), бинобар ин ин ҳамон шакл барои ҳама.
 */
export interface ConstructionHistoryRow {
  id: string;
  entity_type: string;
  entity_id: string;
  from_status: string;
  to_status: string;
  reason: string;
  changed_by: string | null;
  changed_by_name: string;
  occurred_at: string;
  metadata: Record<string, unknown>;
}

// =============================================================================
// 4. Ҷойгиршавӣ (`ConstructionLocationSerializer`)
// =============================================================================

/** Навъҳои ҷойгиршавӣ — `ConstructionLocation.Kind` (backend `models.py:139`). */
export const CONSTRUCTION_LOCATION_KINDS = [
  "project",
  "building",
  "block",
  "entrance",
  "floor",
  "unit",
  "zone",
] as const;

export type ConstructionLocationKind = (typeof CONSTRUCTION_LOCATION_KINDS)[number];

/** `ConstructionLocationSerializer.Meta.fields` — қисми барои UI лозим. */
export interface ConstructionLocationRow {
  id: string;
  project: string;
  kind: string;
  building: string | null;
  block: string | null;
  entrance: string | null;
  floor: string | null;
  unit: string | null;
  zone: string;
  label: string;
}

/** Варианти интихоб дар `ConstructionLocationPicker`. */
export interface ConstructionLocationOption {
  id: string;
  kind: string;
  /** Матни намоиш; ҳеҷ гоҳ холӣ намемонад (фолбэк — худи `id`). */
  label: string;
  zone: string;
}

export function locationOption(row: ConstructionLocationRow): ConstructionLocationOption {
  return {
    id: row.id,
    kind: row.kind,
    // `label` дар backend `blank=True` аст, бинобар ин холӣ шуда метавонад.
    // Сатри холӣ дар `<option>` варианти «ноаён»-ро месохт, ки корбар онро
    // интихоб карда наметавонист.
    label: row.label.trim() === "" ? row.id : row.label,
    zone: row.zone,
  };
}

// =============================================================================
// 5. Иҷрокунанда (assignee)
// =============================================================================

/**
 * Варианти интихоби корбар.
 *
 * ДИҚҚАТ: ба сервер ID-и КОРБАР меравад, на ID-и узвият — `/memberships/`
 * ҳарду ID-ро дар як объект медиҳад ва маҳз ин ҷо хатои маъмул рух медиҳад.
 */
export interface ConstructionUserOption {
  id: string;
  /** Ном ё почта; ҳеҷ гоҳ холӣ намемонад. */
  name: string;
  /**
   * Нақш, агар маълум бошад — ДУ шакл дошта метавонад:
   *   * рамзи `ConstructionProjectRole.Role` (`foreman`, `engineer` …), ки дар
   *     `construction.role.*` тарҷума дорад;
   *   * матни ОЗОДИ `MembershipRow.job_title` («Owner», «CTO»), ки ширкат
   *     худаш менависад ва ҳеҷ гоҳ калиди тарҷума намешавад — маҳз ҳамин
   *     шаклро `useUserOptions` мефиристад.
   * Бинобар ин намоиш ҲАТМАН аз `assigneeRoleLabel()` мегузарад, на аз `t()`-и
   * бевосита: вагарна калиди хом («construction.role.Owner») ба экран мебарояд.
   */
  role?: string;
}
