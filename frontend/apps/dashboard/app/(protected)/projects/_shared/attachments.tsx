"use client";

// Галереяи медиа ва рӯйхати ҳуҷҷатҳо барои Лоиҳа ва Бино.
//
// ҶАРАЁНИ БОРКУНӢ (`apps/files`):
//   1. `POST /files/presign-upload/` — иҷозат ва URL;
//   2. `PUT` бо ҳамон URL — худи файл ба анбор меравад;
//   3. `POST /files/complete-upload/` — файл `ready` мешавад;
//   4. `POST /project-media/` (ё `/building-documents/` ва ғ.) — замима.
//
// ЭЗОҲ: endpoint-ҳои медиа `PATCH` надоранд (`http_method_names` танҳо
// get/post/delete), бинобар ин `is_cover` ва `sort_order` ФАҚАТ ҳангоми
// боркунӣ таъин мешаванд — ин ба корбар бо `media.coverHint` фаҳмонида мешавад.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { createFilesApi } from "@buildhub/api-client/src/files";
import { formatDateTime, formatDecimal, type Locale } from "@buildhub/i18n";
import type {
  ApiErrorDetailField,
  AttachmentDocumentType,
  AttachmentMediaKind,
  DocumentWriteBody,
  DownloadUrl,
  ISODateTime,
  MediaWriteBody,
  Paginated,
  UUID,
} from "@buildhub/types";
import {
  Badge,
  Button,
  Card,
  IconDelete,
  IconDownload,
  IconPhoto,
  IconUpload,
  Panel,
  bhColors,
} from "@buildhub/ui";
import { useCoreSharedStyles, useInventoryStyles } from "../../../components/coreStyles";
import { useT } from "../../../components/i18nExtra";
import { apiMessage, fieldErrors } from "./errors";
import { EmptyState, ErrorBox, Loading } from "./state";

/** Майдонҳои муштараки `ProjectMedia` ва `BuildingMedia`. */
export interface AttachmentMediaItem {
  id: UUID;
  file: UUID;
  kind: AttachmentMediaKind;
  title: string;
  caption: string;
  is_cover: boolean;
  sort_order: number;
  original_filename: string;
  content_type: string;
  size: number;
  url: string | null;
  created_at: ISODateTime;
}

/** Майдонҳои муштараки `ProjectDocument` ва `BuildingDocument`. */
export interface AttachmentDocumentItem {
  id: UUID;
  file: UUID;
  doc_type: AttachmentDocumentType;
  title: string;
  is_confidential: boolean;
  original_filename: string;
  content_type: string;
  size: number;
  url: string | null;
  created_at: ISODateTime;
}

const MEDIA_KINDS: readonly AttachmentMediaKind[] = [
  "cover",
  "gallery",
  "rendering",
  "floor_plan",
  "master_plan",
  "construction_photo",
  "video",
  "panorama",
  "other",
];

const DOCUMENT_TYPES: readonly AttachmentDocumentType[] = [
  "project_plan",
  "building_permit",
  "cadastral",
  "technical_passport",
  "floor_plan",
  "contract_template",
  "sales_brochure",
  "certificate",
  "legal",
  "other",
];

// Аз `FILE_ALLOWED_CONTENT_TYPES` (config/settings/base.py) гирифта шудааст —
// backend навъҳои дигарро бо `file_type_not_allowed` рад мекунад.
const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp";
const DOCUMENT_ACCEPT =
  "application/pdf,text/csv,application/vnd.ms-excel," +
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Ҳаҷми файл барои НАМОИШ (аз API адади бутуни байт меояд). */
function formatSize(locale: Locale, bytes: number): string {
  if (bytes < 1024) return `${formatDecimal(locale, String(bytes), 0)} B`;
  if (bytes < 1024 * 1024) return `${formatDecimal(locale, (bytes / 1024).toFixed(1), 1)} KB`;
  return `${formatDecimal(locale, (bytes / (1024 * 1024)).toFixed(1), 1)} MB`;
}

function isImage(contentType: string): boolean {
  return contentType.startsWith("image/");
}

const LABEL: CSSProperties = {
  display: "block",
  fontSize: 13,
  fontWeight: 600,
  color: bhColors.textStrong,
  lineHeight: "18px",
  marginBottom: 6,
};

/** Тамға + назорат дар шабакаи форма. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label style={{ display: "block", minWidth: 0 }}>
      <span style={LABEL}>{label}</span>
      {children}
    </label>
  );
}

// --- Галереяи медиа ---------------------------------------------------------
export interface MediaGalleryProps {
  canUpload: boolean;
  canDelete: boolean;
  /** Категория дар анбор, масалан "project-media". */
  category: string;
  list: () => Promise<Paginated<AttachmentMediaItem>>;
  attach: (body: MediaWriteBody) => Promise<AttachmentMediaItem>;
  remove: (id: UUID) => Promise<void>;
}

export function MediaGallery({
  canUpload,
  canDelete,
  category,
  list,
  attach,
  remove,
}: MediaGalleryProps) {
  useCoreSharedStyles();
  useInventoryStyles();
  const { t, locale } = useT();
  const files = useMemo(() => createFilesApi(), []);

  // Callback-ҳо дар ref нигоҳ дошта мешаванд, то тағйири идентификати онҳо
  // боиси такрори беохири боркунӣ нашавад.
  const api = useRef({ list, attach, remove });
  useEffect(() => {
    api.current = { list, attach, remove };
  });

  const [items, setItems] = useState<AttachmentMediaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<ApiErrorDetailField[]>([]);
  const [sortMode, setSortMode] = useState<"order" | "newest">("order");

  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<string>("gallery");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [isCover, setIsCover] = useState(false);
  const [sortOrder, setSortOrder] = useState("0");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setDetails([]);
    try {
      const page = await api.current.list();
      setItems(page.results);
      setTotal(page.count);
    } catch (err) {
      setError(apiMessage(locale, err));
      setDetails(fieldErrors(err));
    } finally {
      setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    void load();
  }, [load]);

  const sorted = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) =>
      sortMode === "newest"
        ? b.created_at.localeCompare(a.created_at)
        : a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)
    );
    return copy;
  }, [items, sortMode]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setError(null);
    setDetails([]);
    try {
      const uploaded = await files.uploadFile(file, { category });
      await api.current.attach({
        file: uploaded.id,
        kind,
        title,
        caption,
        is_cover: isCover,
        sort_order: Number.parseInt(sortOrder, 10) || 0,
      });
      setFile(null);
      setTitle("");
      setCaption("");
      setIsCover(false);
      setSortOrder("0");
      await load();
    } catch (err) {
      setError(apiMessage(locale, err));
      setDetails(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (id: UUID) => {
    if (!window.confirm(t("dialog.confirmDelete"))) return;
    setBusy(true);
    setError(null);
    try {
      await api.current.remove(id);
      await load();
    } catch (err) {
      setError(apiMessage(locale, err));
      setDetails(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <ErrorBox message={error} details={details} onRetry={() => void load()} />

      {canUpload && (
        <Card title={t("dialog.uploadMediaTitle")} subtitle={t("media.coverHint")}>
          <form className="stack" onSubmit={submit} style={{ gap: 14 }}>
            <div className="bhinv-form-grid">
              <Field label={t("field.file")}>
                <input
                  type="file"
                  accept={IMAGE_ACCEPT}
                  required
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                />
              </Field>
              <Field label={t("field.mediaKind")}>
                <select value={kind} onChange={(event) => setKind(event.target.value)}>
                  {MEDIA_KINDS.map((value) => (
                    <option key={value} value={value}>
                      {t(`attachmentKind.${value}`)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("field.title")}>
                <input value={title} onChange={(event) => setTitle(event.target.value)} />
              </Field>
              <Field label={t("field.caption")}>
                <input value={caption} onChange={(event) => setCaption(event.target.value)} />
              </Field>
              <Field label={t("field.sortOrder")}>
                <input
                  value={sortOrder}
                  inputMode="numeric"
                  onChange={(event) => setSortOrder(event.target.value)}
                />
              </Field>
            </div>
            <div className="row" style={{ gap: 16 }}>
              <label className="row" style={{ gap: 8, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={isCover}
                  onChange={(event) => setIsCover(event.target.checked)}
                />
                <span>{t("field.isCover")}</span>
              </label>
              <Button
                type="submit"
                variant="primary"
                icon={<IconUpload size={16} />}
                busy={busy}
                disabled={!file}
              >
                {busy ? t("common.uploading") : t("common.upload")}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <span className="muted" style={{ fontSize: 13 }}>
          {t("common.total")}: {formatDecimal(locale, String(total), 0)}
        </span>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
          <span className="muted">{t("common.sort")}</span>
          <select
            value={sortMode}
            onChange={(event) => setSortMode(event.target.value === "newest" ? "newest" : "order")}
            style={{ width: "auto", minWidth: 160 }}
          >
            <option value="order">{t("media.sortByOrder")}</option>
            <option value="newest">{t("media.sortByNewest")}</option>
          </select>
        </label>
      </div>

      {loading ? (
        <Loading rows={3} />
      ) : sorted.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="bhinv-gallery">
          {sorted.map((item) => (
            <Panel as="article" key={item.id} padding={10}>
              <div className="bhinv-thumb">
                {item.url && isImage(item.content_type) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.url} alt={item.title || item.original_filename} />
                ) : (
                  <span
                    style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                  >
                    <IconPhoto size={16} />
                    {t("media.noPreview")}
                  </span>
                )}
              </div>
              <div className="stack" style={{ gap: 4, marginTop: 10 }}>
                <strong style={{ fontSize: 13, overflowWrap: "anywhere" }}>
                  {item.title || item.original_filename}
                </strong>
                <span className="muted" style={{ fontSize: 12 }}>
                  {t(`attachmentKind.${item.kind}`)} · {formatSize(locale, item.size)}
                </span>
                {item.caption && <span style={{ fontSize: 12 }}>{item.caption}</span>}
                <span className="muted" style={{ fontSize: 12 }}>
                  {t("field.sortOrder")}: {formatDecimal(locale, String(item.sort_order), 0)}
                </span>
                {item.is_cover && (
                  <span>
                    <Badge tone="accent">{t("attachmentKind.cover")}</Badge>
                  </span>
                )}
                {canDelete && (
                  <div>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<IconDelete size={14} />}
                      onClick={() => void onDelete(item.id)}
                      disabled={busy}
                    >
                      {t("common.delete")}
                    </Button>
                  </div>
                )}
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}

// --- Рӯйхати ҳуҷҷатҳо -------------------------------------------------------
export interface DocumentListProps {
  canUpload: boolean;
  canDelete: boolean;
  category: string;
  list: () => Promise<Paginated<AttachmentDocumentItem>>;
  attach: (body: DocumentWriteBody) => Promise<AttachmentDocumentItem>;
  remove: (id: UUID) => Promise<void>;
  download: (id: UUID) => Promise<DownloadUrl>;
}

export function DocumentList({
  canUpload,
  canDelete,
  category,
  list,
  attach,
  remove,
  download,
}: DocumentListProps) {
  useCoreSharedStyles();
  useInventoryStyles();
  const { t, locale } = useT();
  const files = useMemo(() => createFilesApi(), []);

  const api = useRef({ list, attach, remove, download });
  useEffect(() => {
    api.current = { list, attach, remove, download };
  });

  const [items, setItems] = useState<AttachmentDocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<ApiErrorDetailField[]>([]);

  const [file, setFile] = useState<File | null>(null);
  const [docType, setDocType] = useState<string>("other");
  const [title, setTitle] = useState("");
  const [isConfidential, setIsConfidential] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setDetails([]);
    try {
      const page = await api.current.list();
      setItems(page.results);
    } catch (err) {
      setError(apiMessage(locale, err));
      setDetails(fieldErrors(err));
    } finally {
      setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setError(null);
    setDetails([]);
    try {
      const uploaded = await files.uploadFile(file, { category });
      await api.current.attach({
        file: uploaded.id,
        doc_type: docType,
        title,
        is_confidential: isConfidential,
      });
      setFile(null);
      setTitle("");
      setIsConfidential(false);
      await load();
    } catch (err) {
      setError(apiMessage(locale, err));
      setDetails(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  const onDownload = async (id: UUID) => {
    setError(null);
    try {
      const link = await api.current.download(id);
      window.open(link.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(apiMessage(locale, err));
      setDetails(fieldErrors(err));
    }
  };

  const onDelete = async (id: UUID) => {
    if (!window.confirm(t("dialog.confirmDelete"))) return;
    setBusy(true);
    setError(null);
    try {
      await api.current.remove(id);
      await load();
    } catch (err) {
      setError(apiMessage(locale, err));
      setDetails(fieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  const cellLabel = (label: string) => (
    <span className="bhcore-cell-label" aria-hidden="true">
      {label}
    </span>
  );

  return (
    <div className="stack">
      <ErrorBox message={error} details={details} onRetry={() => void load()} />

      {canUpload && (
        <Card title={t("dialog.uploadDocumentTitle")}>
          <form className="stack" onSubmit={submit} style={{ gap: 14 }}>
            <div className="bhinv-form-grid">
              <Field label={t("field.file")}>
                <input
                  type="file"
                  accept={DOCUMENT_ACCEPT}
                  required
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                />
              </Field>
              <Field label={t("field.docType")}>
                <select value={docType} onChange={(event) => setDocType(event.target.value)}>
                  {DOCUMENT_TYPES.map((value) => (
                    <option key={value} value={value}>
                      {t(`attachmentDocType.${value}`)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("field.title")}>
                <input value={title} onChange={(event) => setTitle(event.target.value)} />
              </Field>
            </div>
            <div className="row" style={{ gap: 16 }}>
              <label className="row" style={{ gap: 8, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={isConfidential}
                  onChange={(event) => setIsConfidential(event.target.checked)}
                />
                <span>{t("field.isConfidential")}</span>
              </label>
              <Button
                type="submit"
                variant="primary"
                icon={<IconUpload size={16} />}
                busy={busy}
                disabled={!file}
              >
                {busy ? t("common.uploading") : t("common.upload")}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {loading ? (
        <Loading rows={3} />
      ) : (
        <div className="bhcore-table-wrap">
          <table className="bhcore-table">
            <thead>
              <tr>
                <th>{t("field.title")}</th>
                <th>{t("field.docType")}</th>
                <th>{t("field.size")}</th>
                <th>{t("field.createdAt")}</th>
                <th>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td style={{ fontWeight: 500 }}>
                    {cellLabel(t("field.title"))}
                    <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                      {item.title || item.original_filename}
                      {item.is_confidential && (
                        <Badge tone="warning">{t("document.confidential")}</Badge>
                      )}
                    </span>
                  </td>
                  <td>
                    {cellLabel(t("field.docType"))}
                    {t(`attachmentDocType.${item.doc_type}`)}
                  </td>
                  <td>
                    {cellLabel(t("field.size"))}
                    {formatSize(locale, item.size)}
                  </td>
                  <td>
                    {cellLabel(t("field.createdAt"))}
                    {formatDateTime(locale, item.created_at)}
                  </td>
                  <td>
                    {cellLabel(t("common.actions"))}
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<IconDownload size={14} />}
                        onClick={() => void onDownload(item.id)}
                      >
                        {t("common.download")}
                      </Button>
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<IconDelete size={14} />}
                          onClick={() => void onDelete(item.id)}
                          disabled={busy}
                        >
                          {t("common.delete")}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="muted"
                    style={{ textAlign: "center", padding: "28px 12px" }}
                  >
                    {t("common.empty")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
