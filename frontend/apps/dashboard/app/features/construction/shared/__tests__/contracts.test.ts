// ТЕСТИ ҚАРОРДОД — маҳз он чизе, ки дар Phase 4.5 набуд.
//
// Дар Phase 4.5 ҳарду тараф сабз буданд, вале дар браузер ҳеҷ чиз кор
// намекард: frontend майдони `filters`-ро ҳамчун вариантҳои филтр мехонд, вале
// backend дар он филтрҳои ТАТБИҚШУДА мегузошт; `slug` бар зидди `public_slug`.
// Сабаб: ҳар тараф fixture-и ШАКЛИ ХУДРО истифода мебурд.
//
// *** ЧАРО ИН ТЕСТ КОРРО ТАКРОР НАМЕКУНАД ***
// Рӯйхатҳои поён аз `Meta.fields`-и serializer-ҳои ВОҚЕӢ ДАСТӢ нусхабардорӣ
// шудаанд ва ба `contracts.ts` ҲЕҶ вобастагӣ надоранд. Агар касе дар
// `contracts.ts` майдонро иваз кунад (ё backend номро тағйир диҳад ва
// `contracts.ts` навсозӣ шавад, вале рӯйхат не), тест СУРХ мешавад. Тест
// худашро бо худаш муқоиса намекунад.
//
// МАНБАЪҲО (санаи санҷиш: шохаи `feat/phase-5-construction-management`):
//   backend/apps/construction/serializers_progress.py
//   backend/apps/construction/serializers_inspection.py
//   backend/apps/construction/serializers_task.py
//   backend/apps/construction/serializers_defect.py
//   backend/apps/construction/serializers_document.py
//   backend/apps/construction/serializers_wbs.py
//   backend/apps/construction/models.py

import { describe, expect, it } from "vitest";
import {
  CONSTRUCTION_LOCATION_KINDS,
  approvalFromDocument,
  approvalFromInspection,
  approvalFromProgress,
  evidenceFromDefect,
  evidenceFromInspection,
  evidenceFromProgress,
  evidenceFromTaskAttachment,
  locationOption,
  type ConstructionHistoryRow,
  type ConstructionLocationRow,
  type DefectEvidenceRow,
  type DocumentApprovalRow,
  type InspectionApprovalRow,
  type InspectionEvidenceRow,
  type ProgressApprovalRow,
  type ProgressEvidenceRow,
  type TaskAttachmentRow,
} from "../contracts";

// =============================================================================
// Литералҳои МУСТАҚИЛ — нусхаи дастии `Meta.fields`-и backend
// =============================================================================

/** `ProgressEvidenceSerializer.Meta.fields` (serializers_progress.py). */
const PROGRESS_EVIDENCE_FIELDS = [
  "id",
  "project",
  "progress_update",
  "measurement",
  "file",
  "file_name",
  "file_status",
  "file_size",
  "content_type",
  "is_private",
  "kind",
  "caption",
  "captured_at",
  "location",
  "created_at",
  "updated_at",
  "row_version",
];

/** `InspectionEvidenceSerializer.Meta.fields` (serializers_inspection.py). */
const INSPECTION_EVIDENCE_FIELDS = [
  "id",
  "inspection",
  "item_result",
  "item_key",
  "caption",
  "captured_at",
  "file",
  "original_filename",
  "content_type",
  "size",
  "file_status",
  "created_at",
  "row_version",
];

/** `TaskAttachmentSerializer.Meta.fields` (serializers_task.py). */
const TASK_ATTACHMENT_FIELDS = [
  "id",
  "task",
  "file",
  "filename",
  "content_type",
  "size",
  "file_status",
  "kind",
  "caption",
  "uploaded_by",
  "uploaded_by_name",
  "created_at",
];

/** `DefectEvidenceSerializer.Meta.fields` (serializers_defect.py). */
const DEFECT_EVIDENCE_FIELDS = [
  "id",
  "defect",
  "kind",
  "file",
  "file_name",
  "file_status",
  "content_type",
  "caption",
  "taken_at",
  "uploaded_by",
  "created_at",
];

/** `ProgressApprovalSerializer.Meta.fields` (serializers_progress.py). */
const PROGRESS_APPROVAL_FIELDS = [
  "id",
  "project",
  "progress_update",
  "measurement",
  "decision",
  "note",
  "approved_percent",
  "approved_quantity",
  "decided_by",
  "decided_by_name",
  "decided_at",
];

/** `InspectionApprovalSerializer.Meta.fields` (serializers_inspection.py). */
const INSPECTION_APPROVAL_FIELDS = [
  "id",
  "decision",
  "approver",
  "decided_at",
  "comment",
  "status_at_decision",
  "created_at",
];

/** `ConstructionDocumentApprovalSerializer.Meta.fields` (serializers_document.py). */
const DOCUMENT_APPROVAL_FIELDS = [
  "id",
  "document",
  "revision",
  "approver",
  "sequence",
  "decision",
  "comment",
  "decided_at",
  "row_version",
];

/** `TaskHistorySerializer.Meta.fields` (serializers_task.py). */
const HISTORY_FIELDS = [
  "id",
  "entity_type",
  "entity_id",
  "from_status",
  "to_status",
  "reason",
  "changed_by",
  "changed_by_name",
  "occurred_at",
  "metadata",
];

/** `ConstructionLocationSerializer.Meta.fields` (serializers_wbs.py). */
const LOCATION_FIELDS = [
  "id",
  "project",
  "kind",
  "building",
  "block",
  "entrance",
  "floor",
  "unit",
  "zone",
  "label",
  "created_at",
  "updated_at",
  "row_version",
];

/** `ConstructionLocation.Kind.choices` (models.py:139). */
const LOCATION_KIND_VALUES = [
  "project",
  "building",
  "block",
  "entrance",
  "floor",
  "unit",
  "zone",
];

// =============================================================================
// Fixture-ҳо: TypeScript набудани майдонро ҳамин ҷо рад мекунад
// =============================================================================

const progressEvidence: ProgressEvidenceRow = {
  id: "pe-1",
  file_name: "beton-b25.jpg",
  file_status: "ready",
  file_size: 2048,
  content_type: "image/jpeg",
  is_private: true,
  kind: "photo",
  caption: "Рехтани бетон",
  captured_at: "2026-08-01T09:00:00Z",
  created_at: "2026-08-01T10:00:00Z",
};

const inspectionEvidence: InspectionEvidenceRow = {
  id: "ie-1",
  item_key: "rebar_spacing",
  caption: "Фосилаи арматура",
  captured_at: "2026-08-02T09:00:00Z",
  original_filename: "rebar.png",
  content_type: "image/png",
  size: 4096,
  file_status: "ready",
  created_at: "2026-08-02T10:00:00Z",
};

const taskAttachment: TaskAttachmentRow = {
  id: "ta-1",
  filename: "plan.pdf",
  content_type: "application/pdf",
  size: 8192,
  file_status: "pending",
  kind: "drawing",
  caption: "Нақшаи иҷро",
  created_at: "2026-08-03T10:00:00Z",
};

const defectEvidence: DefectEvidenceRow = {
  id: "de-1",
  kind: "before",
  file_name: "crack.jpg",
  file_status: "ready",
  content_type: "image/jpeg",
  caption: "Тарқиш дар девор",
  taken_at: "2026-08-04T09:00:00Z",
  created_at: "2026-08-04T10:00:00Z",
};

const progressApproval: ProgressApprovalRow = {
  id: "pa-1",
  decision: "approved",
  note: "Тасдиқ шуд",
  approved_percent: "33.33",
  approved_quantity: null,
  decided_by: "u-1",
  decided_by_name: "Раҳим Раҳимов",
  decided_at: "2026-08-05T10:00:00Z",
};

const inspectionApproval: InspectionApprovalRow = {
  id: "ia-1",
  decision: "rejected",
  approver: "u-2",
  decided_at: "2026-08-06T10:00:00Z",
  comment: "Банди критикӣ афтод",
  status_at_decision: "failed",
  created_at: "2026-08-06T10:00:00Z",
};

const documentApproval: DocumentApprovalRow = {
  id: "da-1",
  revision: "rev-2",
  approver: "u-3",
  sequence: 2,
  decision: "approved_with_comments",
  comment: "Бо эродҳо",
  decided_at: "2026-08-07T10:00:00Z",
};

const historyRow: ConstructionHistoryRow = {
  id: "h-1",
  entity_type: "construction_task",
  entity_id: "t-1",
  from_status: "ready",
  to_status: "in_progress",
  reason: "",
  changed_by: "u-1",
  changed_by_name: "Раҳим Раҳимов",
  occurred_at: "2026-08-08T10:00:00Z",
  metadata: {},
};

const locationRow: ConstructionLocationRow = {
  id: "loc-1",
  project: "p-1",
  kind: "floor",
  building: "b-1",
  block: null,
  entrance: null,
  floor: "f-3",
  unit: null,
  zone: "",
  label: "Бинои А, ошёнаи 3",
};

/** Ҳар калиди fixture бояд дар рӯйхати serializer бошад. */
function expectFieldsExist(fixture: object, serializerFields: readonly string[]): void {
  for (const key of Object.keys(fixture)) {
    expect(serializerFields, `майдони «${key}» дар serializer-и backend нест`).toContain(key);
  }
}

// =============================================================================
describe("қарордоди далел (evidence)", () => {
  it("ҳар майдони `ProgressEvidenceRow` дар serializer-и backend ҳаст", () => {
    expectFieldsExist(progressEvidence, PROGRESS_EVIDENCE_FIELDS);
  });

  it("ҳар майдони `InspectionEvidenceRow` дар serializer-и backend ҳаст", () => {
    expectFieldsExist(inspectionEvidence, INSPECTION_EVIDENCE_FIELDS);
  });

  it("ҳар майдони `TaskAttachmentRow` дар serializer-и backend ҳаст", () => {
    expectFieldsExist(taskAttachment, TASK_ATTACHMENT_FIELDS);
  });

  it("ҳар майдони `DefectEvidenceRow` дар serializer-и backend ҳаст", () => {
    expectFieldsExist(defectEvidence, DEFECT_EVIDENCE_FIELDS);
  });

  // *** МАҲЗ ҲАМИН ТЕСТ КАМБУДИИ PHASE 4.5-РО МЕГИРИФТ ***
  // Чор serializer чор номи гуногун барои номи файл доранд. Агар галерея
  // «file_name»-ро аз ҳама интизор мешуд, се домен сатри холӣ медод.
  it("чор serializer чор номи ГУНОГУНи файл доранд ва ҳар яке дуруст хонда мешавад", () => {
    expect(PROGRESS_EVIDENCE_FIELDS).toContain("file_name");
    expect(INSPECTION_EVIDENCE_FIELDS).toContain("original_filename");
    expect(TASK_ATTACHMENT_FIELDS).toContain("filename");
    expect(DEFECT_EVIDENCE_FIELDS).toContain("file_name");

    // Ва ҳеҷ яке номи ҳамсояро НАДОРАД — вагарна «як ном барои ҳама» имконпазир
    // мешуд ва ин adapter-ҳо зиёдатӣ мебуданд.
    expect(INSPECTION_EVIDENCE_FIELDS).not.toContain("file_name");
    expect(TASK_ATTACHMENT_FIELDS).not.toContain("file_name");
    expect(PROGRESS_EVIDENCE_FIELDS).not.toContain("filename");

    expect(evidenceFromProgress(progressEvidence).fileName).toBe("beton-b25.jpg");
    expect(evidenceFromInspection(inspectionEvidence).fileName).toBe("rebar.png");
    expect(evidenceFromTaskAttachment(taskAttachment).fileName).toBe("plan.pdf");
    expect(evidenceFromDefect(defectEvidence).fileName).toBe("crack.jpg");
  });

  it("ҳаҷм: `file_size` бар зидди `size`; нуқс умуман ҳаҷм надорад", () => {
    expect(PROGRESS_EVIDENCE_FIELDS).toContain("file_size");
    expect(INSPECTION_EVIDENCE_FIELDS).toContain("size");
    expect(TASK_ATTACHMENT_FIELDS).toContain("size");
    expect(DEFECT_EVIDENCE_FIELDS).not.toContain("size");
    expect(DEFECT_EVIDENCE_FIELDS).not.toContain("file_size");

    expect(evidenceFromProgress(progressEvidence).size).toBe(2048);
    expect(evidenceFromInspection(inspectionEvidence).size).toBe(4096);
    expect(evidenceFromTaskAttachment(taskAttachment).size).toBe(8192);
    // `null`, на `0`: «ҳаҷм маълум нест» ва «файли холӣ» ду чизи ФАРҚКУНАНДА.
    expect(evidenceFromDefect(defectEvidence).size).toBeNull();
  });

  it("вақти сурат: `captured_at` бар зидди `taken_at`; замимаи вазифа онро надорад", () => {
    expect(PROGRESS_EVIDENCE_FIELDS).toContain("captured_at");
    expect(INSPECTION_EVIDENCE_FIELDS).toContain("captured_at");
    expect(DEFECT_EVIDENCE_FIELDS).toContain("taken_at");
    expect(TASK_ATTACHMENT_FIELDS).not.toContain("captured_at");
    expect(TASK_ATTACHMENT_FIELDS).not.toContain("taken_at");

    expect(evidenceFromDefect(defectEvidence).capturedAt).toBe("2026-08-04T09:00:00Z");
    // `created_at` ба ҷои `captured_at` ГУЗОШТА НАМЕШАВАД: сурати дирӯза
    // ҳамчун имрӯза нишон дода мешуд.
    expect(evidenceFromTaskAttachment(taskAttachment).capturedAt).toBeNull();
    expect(evidenceFromTaskAttachment(taskAttachment).createdAt).toBe("2026-08-03T10:00:00Z");
  });

  it("`InspectionEvidence` навъ надорад — `item_key` ба `kind` намеравад", () => {
    expect(INSPECTION_EVIDENCE_FIELDS).not.toContain("kind");
    const item = evidenceFromInspection(inspectionEvidence);
    expect(item.kind).toBe("");
    expect(item.kind).not.toBe("rebar_spacing");
  });

  it("ҳолати файл дар ҳар чор шакл нигоҳ дошта мешавад", () => {
    expect(evidenceFromProgress(progressEvidence).fileStatus).toBe("ready");
    expect(evidenceFromTaskAttachment(taskAttachment).fileStatus).toBe("pending");
  });
});

// =============================================================================
describe("қарордоди қарори тасдиқ (approval)", () => {
  it("ҳар майдони `ProgressApprovalRow` дар serializer-и backend ҳаст", () => {
    expectFieldsExist(progressApproval, PROGRESS_APPROVAL_FIELDS);
  });

  it("ҳар майдони `InspectionApprovalRow` дар serializer-и backend ҳаст", () => {
    expectFieldsExist(inspectionApproval, INSPECTION_APPROVAL_FIELDS);
  });

  it("ҳар майдони `DocumentApprovalRow` дар serializer-и backend ҳаст", () => {
    expectFieldsExist(documentApproval, DOCUMENT_APPROVAL_FIELDS);
  });

  it("матни қарор: `note` бар зидди `comment` — ҳарду ба `note` меоянд", () => {
    expect(PROGRESS_APPROVAL_FIELDS).toContain("note");
    expect(INSPECTION_APPROVAL_FIELDS).toContain("comment");
    expect(DOCUMENT_APPROVAL_FIELDS).toContain("comment");
    expect(INSPECTION_APPROVAL_FIELDS).not.toContain("note");

    expect(approvalFromProgress(progressApproval).note).toBe("Тасдиқ шуд");
    expect(approvalFromInspection(inspectionApproval).note).toBe("Банди критикӣ афтод");
    expect(approvalFromDocument(documentApproval).note).toBe("Бо эродҳо");
  });

  it("қарордиҳанда: `decided_by` бар зидди `approver`", () => {
    expect(PROGRESS_APPROVAL_FIELDS).toContain("decided_by");
    expect(INSPECTION_APPROVAL_FIELDS).toContain("approver");
    expect(PROGRESS_APPROVAL_FIELDS).not.toContain("approver");

    expect(approvalFromProgress(progressApproval).decidedById).toBe("u-1");
    expect(approvalFromProgress(progressApproval).decidedByName).toBe("Раҳим Раҳимов");
    expect(approvalFromInspection(inspectionApproval).decidedById).toBe("u-2");
    // Танҳо `progress` номро медиҳад — дигарон танҳо ID.
    expect(approvalFromInspection(inspectionApproval).decidedByName).toBe("");
  });

  it("фоизи тасдиқшуда САТР мемонад — `Decimal`-и backend ба `number` намеравад", () => {
    const record = approvalFromProgress(progressApproval);
    expect(record.detail).toBe("33.33%");
    // Санҷиши ошкоро: агар касе `Number(...)` илова кунад, ин сатр меафтад.
    expect(record.detail).not.toContain("33.329");
  });

  it("миқдор истифода мешавад, вақте фоиз нест", () => {
    const record = approvalFromProgress({
      ...progressApproval,
      approved_percent: null,
      approved_quantity: "12.500",
    });
    expect(record.detail).toBe("12.500");
  });
});

// =============================================================================
describe("қарордоди таърих ва ҷойгиршавӣ", () => {
  it("ҳар майдони `ConstructionHistoryRow` дар serializer-и backend ҳаст", () => {
    expectFieldsExist(historyRow, HISTORY_FIELDS);
  });

  it("ҳар майдони `ConstructionLocationRow` дар serializer-и backend ҳаст", () => {
    expectFieldsExist(locationRow, LOCATION_FIELDS);
  });

  it("навъҳои ҷойгиршавӣ бо `ConstructionLocation.Kind` мувофиқанд", () => {
    expect([...CONSTRUCTION_LOCATION_KINDS]).toEqual(LOCATION_KIND_VALUES);
  });

  it("`label`-и холӣ ба `id` иваз мешавад — вагарна варианти НОАЁН пайдо мешуд", () => {
    expect(locationOption(locationRow).label).toBe("Бинои А, ошёнаи 3");
    expect(locationOption({ ...locationRow, label: "   " }).label).toBe("loc-1");
  });
});
