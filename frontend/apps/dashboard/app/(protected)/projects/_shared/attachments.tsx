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

const BADGE: React.CSSProperties = {
  borderRadius: 999,
  padding: "2px 8px",
  fontSize: 11,
  fontWeight: 600,
  color: "#fff",
};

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
        <form className="stack" onSubmit={submit} style={{ gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>{t("dialog.uploadMediaTitle")}</h2>
          <p className="muted" style={{ margin: 0 }}>
            {t("media.coverHint")}
          </p>
          <div className="row">
            <label className="row" style={{ gap: 6 }}>
              <span className="muted">{t("field.file")}</span>
              <input
                type="file"
                accept={IMAGE_ACCEPT}
                required
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                style={{ maxWidth: 260 }}
              />
            </label>
            <label className="row" style={{ gap: 6 }}>
              <span className="muted">{t("field.mediaKind")}</span>
              <select
                value={kind}
                onChange={(event) => setKind(event.target.value)}
                style={{ maxWidth: 190 }}
              >
                {MEDIA_KINDS.map((value) => (
                  <option key={value} value={value}>
                    {t(`attachmentKind.${value}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="row">
            <label className="row" style={{ gap: 6 }}>
              <span className="muted">{t("field.title")}</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                style={{ maxWidth: 200 }}
              />
            </label>
            <label className="row" style={{ gap: 6 }}>
              <span className="muted">{t("field.caption")}</span>
              <input
                value={caption}
                onChange={(event) => setCaption(event.target.value)}
                style={{ maxWidth: 220 }}
              />
            </label>
            <label className="row" style={{ gap: 6 }}>
              <span className="muted">{t("field.sortOrder")}</span>
              <input
                value={sortOrder}
                inputMode="numeric"
                onChange={(event) => setSortOrder(event.target.value)}
                style={{ maxWidth: 90 }}
              />
            </label>
            <label className="row" style={{ gap: 6 }}>
              <input
                type="checkbox"
                checked={isCover}
                onChange={(event) => setIsCover(event.target.checked)}
                style={{ width: "auto" }}
              />
              <span className="muted">{t("field.isCover")}</span>
            </label>
            <button type="submit" disabled={busy || !file}>
              {busy ? t("common.uploading") : t("common.upload")}
            </button>
          </div>
        </form>
      )}

      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="muted">
          {t("common.total")}: {formatDecimal(locale, String(total), 0)}
        </span>
        <label className="row" style={{ gap: 6 }}>
          <span className="muted">{t("common.sort")}</span>
          <select
            value={sortMode}
            onChange={(event) => setSortMode(event.target.value === "newest" ? "newest" : "order")}
            style={{ maxWidth: 190 }}
          >
            <option value="order">{t("media.sortByOrder")}</option>
            <option value="newest">{t("media.sortByNewest")}</option>
          </select>
        </label>
      </div>

      {loading ? (
        <Loading />
      ) : sorted.length === 0 ? (
        <EmptyState />
      ) : (
        <ul
          style={{
            listStyle: "none",
            margin: 0,
            padding: 0,
            display: "grid",
            gap: 12,
            gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
          }}
        >
          {sorted.map((item) => (
            <li key={item.id} className="card" style={{ padding: 10 }}>
              <div
                style={{
                  height: 130,
                  display: "grid",
                  placeItems: "center",
                  overflow: "hidden",
                  borderRadius: 8,
                  background: "#f1f5f9",
                }}
              >
                {item.url && isImage(item.content_type) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.url}
                    alt={item.title || item.original_filename}
                    style={{ maxWidth: "100%", maxHeight: 130, objectFit: "cover" }}
                  />
                ) : (
                  <span className="muted">{t("media.noPreview")}</span>
                )}
              </div>
              <div className="stack" style={{ gap: 4, marginTop: 8 }}>
                <strong style={{ fontSize: 13 }}>{item.title || item.original_filename}</strong>
                <span className="muted" style={{ fontSize: 12 }}>
                  {t(`attachmentKind.${item.kind}`)} · {formatSize(locale, item.size)}
                </span>
                {item.caption && <span style={{ fontSize: 12 }}>{item.caption}</span>}
                <span className="muted" style={{ fontSize: 12 }}>
                  {t("field.sortOrder")}: {formatDecimal(locale, String(item.sort_order), 0)}
                </span>
                {item.is_cover && (
                  <span style={{ ...BADGE, alignSelf: "start", background: "#2563eb" }}>
                    {t("attachmentKind.cover")}
                  </span>
                )}
                {canDelete && (
                  <button type="button" onClick={() => void onDelete(item.id)} disabled={busy}>
                    {t("common.delete")}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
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

  return (
    <div className="stack">
      <ErrorBox message={error} details={details} onRetry={() => void load()} />

      {canUpload && (
        <form className="row" onSubmit={submit}>
          <label className="row" style={{ gap: 6 }}>
            <span className="muted">{t("field.file")}</span>
            <input
              type="file"
              accept={DOCUMENT_ACCEPT}
              required
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              style={{ maxWidth: 240 }}
            />
          </label>
          <label className="row" style={{ gap: 6 }}>
            <span className="muted">{t("field.docType")}</span>
            <select
              value={docType}
              onChange={(event) => setDocType(event.target.value)}
              style={{ maxWidth: 200 }}
            >
              {DOCUMENT_TYPES.map((value) => (
                <option key={value} value={value}>
                  {t(`attachmentDocType.${value}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="row" style={{ gap: 6 }}>
            <span className="muted">{t("field.title")}</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              style={{ maxWidth: 200 }}
            />
          </label>
          <label className="row" style={{ gap: 6 }}>
            <input
              type="checkbox"
              checked={isConfidential}
              onChange={(event) => setIsConfidential(event.target.checked)}
              style={{ width: "auto" }}
            />
            <span className="muted">{t("field.isConfidential")}</span>
          </label>
          <button type="submit" disabled={busy || !file}>
            {busy ? t("common.uploading") : t("common.upload")}
          </button>
        </form>
      )}

      {loading ? (
        <Loading />
      ) : (
        <div className="table-wrap">
          <table>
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
                  <td>
                    {item.title || item.original_filename}{" "}
                    {item.is_confidential && (
                      <span style={{ ...BADGE, background: "#7c3aed" }}>
                        {t("document.confidential")}
                      </span>
                    )}
                  </td>
                  <td>{t(`attachmentDocType.${item.doc_type}`)}</td>
                  <td>{formatSize(locale, item.size)}</td>
                  <td>{formatDateTime(locale, item.created_at)}</td>
                  <td>
                    <div className="row" style={{ gap: 6 }}>
                      <button type="button" onClick={() => void onDownload(item.id)}>
                        {t("common.download")}
                      </button>
                      {canDelete && (
                        <button type="button" onClick={() => void onDelete(item.id)} disabled={busy}>
                          {t("common.delete")}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">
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
