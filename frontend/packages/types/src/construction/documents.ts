// Типҳои ҳуҷҷатҳои сохтмон ва transmittal (Phase 5.8).
//
// САРЧАШМА: `backend/apps/construction/serializers_document.py` +
// `models_document.py`.
//
// Метаданнаи ҳассос (`object_key`, `bucket`) дар ҳеҷ ҷавоб нест; боркашӣ танҳо
// тавассути `revisions/{id}/download-url/`. `checksum` бошад қасдан НАМОЁН
// аст — маҳз бо он гиранда месанҷад, ки файли боркардааш ҳамон нусхаи расмист.

import type {
  ConstructionListParams,
  ConstructionPresignedUpload,
  ConstructionVersionBody,
  ISODate,
  ISODateTime,
  UUID,
} from "./common";

// --- Enum-ҳо (аз `models_document.py`) ---------------------------------------
/** `DocumentStatus`. */
export const CONSTRUCTION_DOCUMENT_STATUSES = [
  "draft",
  "under_review",
  "approved",
  "rejected",
  "issued",
  "superseded",
  "archived",
] as const;
export type ConstructionDocumentStatus = (typeof CONSTRUCTION_DOCUMENT_STATUSES)[number];

/** `DocumentType`. */
export const CONSTRUCTION_DOCUMENT_TYPES = [
  "drawing",
  "specification",
  "method_statement",
  "calculation",
  "permit",
  "contract",
  "report",
  "certificate",
  "photo_log",
  "other",
] as const;
export type ConstructionDocumentType = (typeof CONSTRUCTION_DOCUMENT_TYPES)[number];

/** `DocumentDiscipline`. */
export const CONSTRUCTION_DOCUMENT_DISCIPLINES = [
  "general",
  "architectural",
  "structural",
  "electrical",
  "mechanical",
  "plumbing",
  "hvac",
  "civil",
  "geotechnical",
  "fire_safety",
  "landscape",
] as const;
export type ConstructionDocumentDiscipline =
  (typeof CONSTRUCTION_DOCUMENT_DISCIPLINES)[number];

/** `DocumentConfidentiality`. */
export const CONSTRUCTION_DOCUMENT_CONFIDENTIALITIES = [
  "internal",
  "restricted",
  "confidential",
] as const;
export type ConstructionDocumentConfidentiality =
  (typeof CONSTRUCTION_DOCUMENT_CONFIDENTIALITIES)[number];

/** `DistributionPurpose`. */
export const DISTRIBUTION_PURPOSES = [
  "for_information",
  "for_review",
  "for_approval",
  "for_construction",
  "for_record",
] as const;
export type DistributionPurpose = (typeof DISTRIBUTION_PURPOSES)[number];

/** `DocumentApprovalDecision`. */
export const DOCUMENT_APPROVAL_DECISIONS = [
  "pending",
  "approved",
  "approved_with_comments",
  "rejected",
] as const;
export type DocumentApprovalDecision = (typeof DOCUMENT_APPROVAL_DECISIONS)[number];

/** `TransmittalStatus`. */
export const TRANSMITTAL_STATUSES = [
  "draft",
  "issued",
  "acknowledged",
  "cancelled",
] as const;
export type TransmittalStatus = (typeof TRANSMITTAL_STATUSES)[number];

// --- Ревизия -----------------------------------------------------------------
/** `serializers_document.ConstructionDocumentRevisionSerializer`. */
export interface ConstructionDocumentRevision {
  id: UUID;
  document: UUID;
  revision_code: string;
  /** ҚАСДАН намоён — гиранда бо он аслӣ будани файлро месанҷад. */
  checksum: string;
  file_size: number;
  content_type: string;
  original_filename: string;
  file_status: string;
  notes: string;
  issued_at: ISODateTime | null;
  /** Ревизияи додашуда тағйирнопазир аст. */
  is_immutable: boolean;
  created_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

// --- Ҳуҷҷат ------------------------------------------------------------------
/** `serializers_document.ConstructionDocumentSerializer`. */
export interface ConstructionDocument {
  id: UUID;
  project: UUID;
  location: UUID | null;
  document_number: string;
  title: string;
  description: string;
  doc_type: ConstructionDocumentType;
  discipline: ConstructionDocumentDiscipline;
  status: ConstructionDocumentStatus;
  confidentiality: ConstructionDocumentConfidentiality;
  /** Объекти ПУРРА (ҷобаҷошуда), на ID — бар хилофи `ConstructionDocumentListItem`. */
  current_revision: ConstructionDocumentRevision | null;
  revisions_count: number;
  author: UUID | null;
  reviewer: UUID | null;
  approver: UUID | null;
  effective_date: ISODate | null;
  superseded_date: ISODate | null;
  superseded_by: UUID | null;
  archived_at: ISODateTime | null;
  created_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * `serializers_document.ConstructionDocumentListSerializer`.
 *
 * ДИҚҚАТ: ин ҷо `current_revision` ID-и хом аст (`UUID`), на объект — рӯйхат
 * ревизияро ҷобаҷо намекунад, то ҳар саҳифа дархости иловагӣ надиҳад.
 */
export interface ConstructionDocumentListItem {
  id: UUID;
  project: UUID;
  document_number: string;
  title: string;
  doc_type: ConstructionDocumentType;
  discipline: ConstructionDocumentDiscipline;
  status: ConstructionDocumentStatus;
  confidentiality: ConstructionDocumentConfidentiality;
  current_revision: UUID | null;
  current_revision_code: string;
  effective_date: ISODate | null;
  archived_at: ISODateTime | null;
  updated_at: ISODateTime;
  row_version: number;
}

/** `serializers_document.ConstructionDocumentApprovalSerializer`. */
export interface ConstructionDocumentApproval {
  id: UUID;
  document: UUID;
  revision: UUID;
  approver: UUID;
  /** Тартиби навбат дар занҷири тасдиқ. */
  sequence: number;
  decision: DocumentApprovalDecision;
  comment: string;
  decided_at: ISODateTime | null;
  row_version: number;
}

/** `serializers_document.ConstructionDocumentDistributionSerializer`. */
export interface ConstructionDocumentDistribution {
  id: UUID;
  transmittal: UUID;
  document: UUID;
  revision: UUID;
  recipient: UUID;
  issued_at: ISODateTime | null;
  acknowledged_at: ISODateTime | null;
  row_version: number;
}

/** `serializers_document.ConstructionDocumentCreateSerializer` — `status` НЕСТ. */
export interface ConstructionDocumentCreateBody {
  project: UUID;
  location?: UUID | null;
  document_number: string;
  title: string;
  description?: string;
  doc_type?: ConstructionDocumentType;
  discipline?: ConstructionDocumentDiscipline;
  confidentiality?: ConstructionDocumentConfidentiality;
}

/** `serializers_document.ConstructionDocumentUpdateSerializer`. */
export interface ConstructionDocumentUpdateBody extends ConstructionVersionBody {
  title?: string;
  description?: string;
  doc_type?: ConstructionDocumentType;
  discipline?: ConstructionDocumentDiscipline;
  confidentiality?: ConstructionDocumentConfidentiality;
  location?: UUID | null;
}

/** `serializers_document.RevisionCreateSerializer` — `checksum` ҲАТМӢ. */
export interface RevisionCreateBody extends ConstructionVersionBody {
  revision_code: string;
  filename: string;
  content_type: string;
  size: number;
  checksum: string;
  notes?: string;
}

/** `serializers_document.RevisionCompleteSerializer`. */
export interface RevisionCompleteBody extends ConstructionVersionBody {
  checksum?: string;
}

/** `serializers_document.RevisionCreatedSerializer`. */
export interface RevisionCreated {
  revision: ConstructionDocumentRevision;
  upload: ConstructionPresignedUpload;
}

/** `serializers_document.SubmitReviewSerializer` — 1…20 тасдиқкунанда. */
export interface DocumentSubmitReviewBody extends ConstructionVersionBody {
  approver_ids: UUID[];
  reason?: string;
}

/** `serializers_document.ApproveSerializer`. */
export interface DocumentApproveBody extends ConstructionVersionBody {
  comment?: string;
  /** `true` → қарори `approved_with_comments`. */
  with_comments?: boolean;
}

/** `serializers_document.RejectSerializer` — сабаб ҲАТМӢ. */
export interface DocumentRejectBody extends ConstructionVersionBody {
  reason: string;
}

/** `serializers_document.IssueSerializer`. */
export interface DocumentIssueBody extends ConstructionVersionBody {
  effective_date?: ISODate | null;
  reason?: string;
}

/** `serializers_document.SupersedeSerializer`. */
export interface DocumentSupersedeBody extends ConstructionVersionBody {
  superseded_by?: UUID | null;
  reason?: string;
}

/** `serializers_document.ArchiveSerializer`. */
export interface DocumentArchiveBody extends ConstructionVersionBody {
  reason?: string;
}

/**
 * `serializers_document.ConstructionStatusHistorySerializer`.
 *
 * ДИҚҚАТ: `changed_by_name` ин ҷо НЕСТ (бар хилофи `TaskHistoryEntry` ва
 * `DefectHistoryEntry`) — serializer танҳо ID-ро медиҳад.
 */
export interface ConstructionDocumentHistoryEntry {
  id: UUID;
  entity_type: string;
  entity_id: UUID;
  from_status: string;
  to_status: string;
  reason: string;
  changed_by: UUID | null;
  occurred_at: ISODateTime;
  metadata: Record<string, unknown>;
}

/** Филтрҳои `GET /construction/documents/`. */
export type ConstructionDocumentFilters = ConstructionListParams & {
  project?: UUID;
  location?: UUID;
  status?: ConstructionDocumentStatus;
  doc_type?: ConstructionDocumentType;
  discipline?: ConstructionDocumentDiscipline;
  confidentiality?: ConstructionDocumentConfidentiality;
  include_archived?: boolean;
};

// --- Transmittal -------------------------------------------------------------
/** `serializers_document.DocumentTransmittalSerializer`. */
export interface DocumentTransmittal {
  id: UUID;
  project: UUID;
  transmittal_number: string;
  subject: string;
  note: string;
  purpose: DistributionPurpose;
  status: TransmittalStatus;
  due_date: ISODate | null;
  issued_by: UUID | null;
  issued_at: ISODateTime | null;
  acknowledged_at: ISODateTime | null;
  distributions: ConstructionDocumentDistribution[];
  created_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `serializers_document.DocumentTransmittalListSerializer` — БЕ сатрҳо. */
export interface DocumentTransmittalListItem {
  id: UUID;
  project: UUID;
  transmittal_number: string;
  subject: string;
  purpose: DistributionPurpose;
  status: TransmittalStatus;
  due_date: ISODate | null;
  issued_at: ISODateTime | null;
  acknowledged_at: ISODateTime | null;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * `serializers_document.TransmittalCreateSerializer`.
 *
 * Ҳуҷҷатҳо ва гирандагон дар ҲАМОН дархост дода мешаванд (1…50 адад): сохтани
 * transmittal-и холӣ ва баъд илова кардани сатрҳо ду ҳолати нимкора медод.
 */
export interface TransmittalCreateBody {
  project: UUID;
  transmittal_number: string;
  subject: string;
  note?: string;
  purpose?: DistributionPurpose;
  due_date?: ISODate | null;
  document_ids: UUID[];
  recipient_ids: UUID[];
}

/** Филтрҳои `GET /construction/transmittals/`. */
export type DocumentTransmittalFilters = ConstructionListParams & {
  project?: UUID;
  status?: TransmittalStatus;
  purpose?: DistributionPurpose;
};
