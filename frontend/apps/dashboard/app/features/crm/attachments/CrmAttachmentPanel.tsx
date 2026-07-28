"use client";

// Панели ТАКРОРШАВАНДАИ замимаҳои CRM.
//
// Ҳамин як компонент дар саҳифаи контакт, lead, аҳд, фаъолият, намоиш ва банд
// истифода мешавад: пайванд (`target`) МАҲЗ ЯК майдон дорад ва панел худаш
// филтри рӯйхатро аз он месозад. Ҳеҷ саҳифа рӯйхати замимаро аз нав насозад.
//
// *** ЧАРО ФИЛТРҲО ДАР URL НЕСТАНД ***
// Қоидаи «филтр дар URL» ба ҶАДВАЛИ САҲИФА тааллуқ дорад. Ин панел ҷузъи
// дарунӣ аст ва як саҳифа метавонад ду нусхаи онро дошта бошад (масалан
// ҳуҷҷатҳои контакт ва ҳуҷҷатҳои аҳд). Агар он ба query string менавишт, ду
// нусха як калидро мекашиданд ва ҳар кушодани саҳифа суроғаро ифлос мекард.
// Барои ҳамин ҳолати панел маҳаллист.
//
// *** КАЛИДИ ХОМИ ОБЪЕКТ ҲЕҶ ГОҲ НАМОЁН НАМЕШАВАД ***
// `object_key`/`bucket` дар қарордоди backend умуман нестанд, ва URL-и
// имзошуда низ render НАМЕШАВАД: он фақат ба `window.open` дода мешавад.
// Барои ҳамин дар ин файл ҳеҷ ҷо `{url}` дар JSX нест.
//
// *** МӮҲЛАТИ ИСТИНОД ***
// `download-url` истиноди КӮТОҲУМР медиҳад (`expires_in`). Корбар метавонад
// панелро кушода монад ва пас аз ним соат «кушодан»-ро пахш кунад — он гоҳ
// MinIO 403 медод ва сабаб норавшан мемонд. Панел лаҳзаи хотимаро нигоҳ
// медорад ва пеш аз кушодани такрорӣ онро месанҷад: истиноди кӯҳна бо матни
// фаҳмо иваз мешавад, на бо хатои шабака.

import { useCallback, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { useAuth } from "@buildhub/auth";
import {
  CRM_ATTACHMENT_TYPES,
  type CrmAttachment,
  type CrmAttachmentFilters,
  type CrmAttachmentLink,
  type CrmAttachmentType,
  type Paginated,
  type UUID,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  CrmConfirmDialog,
  CrmDataTable,
  CrmDateTime,
  CrmFileUploader,
  CrmPagination,
  CrmPermissionGuard,
  CrmStatusBadge,
  CrmVersionConflictDialog,
  crmColors,
  formatFileSize,
  intlLocale,
  panelStyle,
  useCrmError,
  useCrmMutation,
  useCrmQuery,
  type CrmColumn,
  type CrmUploadTarget,
} from "../shared";
import { crmAttachmentUploadTransport, isCrmAttachmentType } from "./transport";

/**
 * Кодҳои иҷозат — нусхаи қарордоди `services_attachments.py`.
 *
 * Ҳамон конвенсияи `features/crm/navigation.ts`: код дар frontend ИХТИРОЪ
 * намешавад, балки аз backend нусхабардорӣ мешавад ва дар ЯК ҷо ҷамъ мемонад.
 * Санҷиши ҳақиқӣ ба ҳар ҳол дар сервер аст — ин ҷо танҳо намоиши тугмаҳо.
 */
export const CRM_ATTACHMENT_PERMISSIONS = {
  view: "crm_attachment.view",
  upload: "crm_attachment.upload",
  download: "crm_attachment.download",
  archive: "crm_attachment.archive",
  confidential: "crm_attachment.view_confidential",
} as const;

/** Пешфарзи саҳифа — панели дарунӣ набояд рӯйхати дароз кашад. */
const DEFAULT_PAGE_SIZE = 10;

/** Ҷавоби холии саҳифабандишуда — барои ҳолати «пайванд нест». */
const EMPTY_PAGE: Paginated<CrmAttachment> = {
  count: 0,
  next: null,
  previous: null,
  results: [],
};

/**
 * Филтри рӯйхат аз рӯи пайванд.
 *
 * `null` маънои «пайванд дода нашуд» дорад. Ин ҳолат бояд ОШКОРО коркард
 * шавад: филтри ХОЛӢ ба сервер маънои «ҳамаи замимаҳои ширкат»-ро медод, ва
 * панели ҳуҷҷатҳои як контакт ногаҳон ҳуҷҷатҳои ҳамаро нишон медод.
 */
export function crmAttachmentFilters(link: CrmAttachmentLink): CrmAttachmentFilters | null {
  if (link.contact) return { contact: link.contact };
  if (link.lead) return { lead: link.lead };
  if (link.opportunity) return { opportunity: link.opportunity };
  if (link.activity) return { activity: link.activity };
  if (link.showing) return { showing: link.showing };
  if (link.reservation_id) return { reservation: link.reservation_id };
  return null;
}

/**
 * Пайвандро ба шакли `CrmFileUploader` меорад.
 *
 * Фарқ хурд, вале воқеист: `CrmAttachmentLink` `null`-ро иҷозат медиҳад (сервер
 * онро ҳамчун «пуркарда нашуд» мефаҳмад), ва `CrmUploadTarget` танҳо `UUID`.
 * Ба ҷои `as` майдонҳои холӣ ҳамин ҷо партофта мешаванд — cast ин фарқро
 * пинҳон мекард, на ҳал.
 */
export function crmUploadTargetFrom(link: CrmAttachmentLink): CrmUploadTarget {
  const target: CrmUploadTarget = {};
  if (link.contact) target.contact = link.contact;
  if (link.lead) target.lead = link.lead;
  if (link.opportunity) target.opportunity = link.opportunity;
  if (link.activity) target.activity = link.activity;
  if (link.showing) target.showing = link.showing;
  if (link.reservation_id) target.reservation_id = link.reservation_id;
  return target;
}

/**
 * Истиноди боркаширо мекушояд.
 *
 * `noopener,noreferrer` ҳатмист: варақаи нав набояд ба `window.opener`-и мо
 * дастрасӣ дошта бошад.
 */
export function openCrmDownloadUrl(url: string): void {
  if (typeof window === "undefined") return;
  window.open(url, "_blank", "noopener,noreferrer");
}

/** Истиноди кӯтоҳумри барои як замима додашуда. */
interface IssuedLink {
  attachmentId: UUID;
  url: string;
  /** Лаҳзаи хотима (ms) — `Date.now() + expires_in * 1000`. */
  expiresAt: number;
}

/** Ҳолати диалоги тасдиқи бойгонӣ/барқарор. */
interface PendingArchive {
  row: CrmAttachment;
  mode: "archive" | "restore";
}

export interface CrmAttachmentPanelProps {
  /** Пайванди замима — МАҲЗ ЯК майдон пур шавад. */
  target: CrmAttachmentLink;
  /**
   * Навъи замимаи НАВ.
   *
   * Агар дода нашавад, панел `<select>`-и навъҳоро нишон медиҳад — ҳамон
   * рӯйхати `CRM_ATTACHMENT_TYPES` бо матни `crm.files.type.*`.
   */
  attachmentType?: CrmAttachmentType;
  /** Сарлавҳаи блок; пешфарз — `crm.files.title`. */
  title?: string;
  /** Тугмаи «махфӣ» дар боркунӣ. */
  allowConfidential?: boolean;
  /**
   * Ҳадди ҳаҷм (байт) аз танзимоти сервер.
   *
   * Агар дода нашавад, санҷиш ба сервер мемонад (413 `file_too_large`) —
   * беҳтар аз рақами кӯҳнаи сахткодшуда дар клиент.
   */
  maxBytes?: number;
  pageSize?: number;
  style?: CSSProperties;
}

export function CrmAttachmentPanel({
  target,
  attachmentType,
  title,
  allowConfidential = true,
  maxBytes,
  pageSize = DEFAULT_PAGE_SIZE,
  style,
}: CrmAttachmentPanelProps) {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const { message } = useCrmError();

  const [page, setPage] = useState(1);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [newType, setNewType] = useState<CrmAttachmentType>(attachmentType ?? "other");
  const [issued, setIssued] = useState<IssuedLink | null>(null);
  const [linkNotice, setLinkNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingArchive | null>(null);

  const baseFilters = useMemo(() => crmAttachmentFilters(target), [target]);
  const uploadTarget = useMemo(() => crmUploadTargetFrom(target), [target]);

  const params = useMemo<CrmAttachmentFilters | null>(() => {
    if (baseFilters === null) return null;
    return {
      ...baseFilters,
      page,
      page_size: pageSize,
      // `undefined` аз query string комилан меафтад — суроға тоза мемонад.
      include_archived: includeArchived ? true : undefined,
    };
  }, [baseFilters, includeArchived, page, pageSize]);

  const paramsKey = JSON.stringify(params);

  const list = useCrmQuery<Paginated<CrmAttachment>>(
    () =>
      params === null ? Promise.resolve(EMPTY_PAGE) : client.crm.attachments.list(params),
    { enabled: params !== null, deps: [paramsKey], keepPreviousData: true }
  );

  const rows = list.data?.results ?? [];
  const count = list.data?.count ?? 0;

  const { setData: setListData, reload: reloadList } = list;

  /** Як сатрро дар ҷои худ иваз мекунад — бе дархости такрории тамоми рӯйхат. */
  const replaceRow = useCallback(
    (updated: CrmAttachment) => {
      setListData((previous) =>
        previous === null
          ? previous
          : {
              ...previous,
              results: previous.results.map((row) => (row.id === updated.id ? updated : row)),
            }
      );
    },
    [setListData]
  );

  // --- боркашӣ ---------------------------------------------------------------
  const download = useCrmMutation(
    (row: CrmAttachment) => client.crm.attachments.downloadUrl(row.id),
    {
      onSuccess: (result, row) => {
        setLinkNotice(null);
        setIssued({
          attachmentId: row.id,
          url: result.url,
          expiresAt: Date.now() + result.expires_in * 1000,
        });
        openCrmDownloadUrl(result.url);
      },
      onError: () => setIssued(null),
    }
  );
  const startDownload = download.mutate;
  const downloading = download.loading;

  /**
   * Истиноди аллакай додашударо аз нав мекушояд.
   *
   * Маҳз ин ҷо мӯҳлат санҷида мешавад: истиноди кӯҳна ба ҷои 403-и номафҳум
   * матни «истинод кӯҳна шуд» мегирад ва корбар медонад, ки бояд аз нав пурсад.
   */
  const reopen = useCallback(
    (link: IssuedLink) => {
      if (Date.now() >= link.expiresAt) {
        setIssued(null);
        setLinkNotice(`${t("crm.files.linkExpired")} ${t("crm.files.regenerateLink")}`);
        return;
      }
      openCrmDownloadUrl(link.url);
    },
    [t]
  );

  // --- бойгонӣ / барқарор ----------------------------------------------------
  const archive = useCrmMutation(
    (row: CrmAttachment, mode: "archive" | "restore") =>
      mode === "archive"
        ? client.crm.attachments.archive(row.id, row.row_version)
        : client.crm.attachments.restore(row.id, row.row_version),
    {
      onSuccess: (updated) => {
        replaceRow(updated);
        setPending(null);
      },
    }
  );

  const canUpload = hasPermission(CRM_ATTACHMENT_PERMISSIONS.upload);
  const canDownload = hasPermission(CRM_ATTACHMENT_PERMISSIONS.download);
  const canArchive = hasPermission(CRM_ATTACHMENT_PERMISSIONS.archive);

  const columns = useMemo<ReadonlyArray<CrmColumn<CrmAttachment>>>(
    () => [
      {
        key: "name",
        header: t("crm.files.name"),
        render: (row) => (
          <span className="stack" style={{ gap: 2 }}>
            <span style={{ fontWeight: 600 }}>{row.original_filename}</span>
            {row.title === "" ? null : (
              <span className="muted" style={{ fontSize: 12 }}>
                {row.title}
              </span>
            )}
            <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              {row.is_confidential ? (
                <CrmStatusBadge label={t("crm.files.confidential")} tone="danger" />
              ) : null}
              {row.archived_at === null ? null : (
                <CrmStatusBadge label={t("crm.files.archived")} tone="muted" />
              )}
              {row.file_status === "ready" ? null : (
                <CrmStatusBadge label={t("crm.files.uploading")} tone="warning" />
              )}
            </span>
          </span>
        ),
      },
      {
        key: "attachment_type",
        header: t("crm.files.type"),
        sortable: false,
        render: (row) => t(`crm.files.type.${row.attachment_type}`),
      },
      {
        key: "size",
        header: t("crm.files.size"),
        align: "end",
        hideOnMobile: true,
        render: (row) => formatFileSize(row.size, intlLocale(locale)),
      },
      {
        key: "created_at",
        header: t("crm.files.uploadedAt"),
        hideOnMobile: true,
        render: (row) => <CrmDateTime value={row.created_at} mode="date" />,
      },
      {
        key: "actions",
        header: t("crm.common.actions"),
        align: "end",
        render: (row) => (
          <span className="row" style={{ gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
            {canDownload && row.archived_at === null && row.file_status === "ready" ? (
              <button
                type="button"
                className="crm-focusable"
                disabled={downloading}
                onClick={() => void startDownload(row)}
              >
                {downloading ? t("crm.files.downloading") : t("crm.files.download")}
              </button>
            ) : null}
            {issued !== null && issued.attachmentId === row.id ? (
              <button type="button" className="crm-focusable" onClick={() => reopen(issued)}>
                {t("crm.common.open")}
              </button>
            ) : null}
            {canArchive ? (
              <button
                type="button"
                className="crm-focusable"
                onClick={() =>
                  setPending({ row, mode: row.archived_at === null ? "archive" : "restore" })
                }
              >
                {row.archived_at === null ? t("crm.files.archive") : t("crm.files.restore")}
              </button>
            ) : null}
          </span>
        ),
      },
    ],
    [canArchive, canDownload, downloading, issued, locale, reopen, startDownload, t]
  );

  if (baseFilters === null) {
    // Пайванди набуда камбудии барномасозист, на ҳолати корбар — вале панел
    // набояд ба ҷои он ҳамаи замимаҳои ширкатро нишон диҳад.
    return (
      <section style={{ ...panelStyle, ...style }} aria-label={title ?? t("crm.files.title")}>
        <p role="alert" className="error" style={{ margin: 0 }}>
          {t("crm.errors.unknown")}
        </p>
      </section>
    );
  }

  return (
    <CrmPermissionGuard permission={CRM_ATTACHMENT_PERMISSIONS.view} compact>
      <section className="stack" style={{ ...panelStyle, gap: 16, ...style }}>
        <header
          className="row"
          style={{ gap: 12, justifyContent: "space-between", flexWrap: "wrap" }}
        >
          <h2 style={{ margin: 0, fontSize: 16 }}>{title ?? t("crm.files.title")}</h2>
          <label className="row" style={{ gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(event) => {
                setIncludeArchived(event.target.checked);
                setPage(1);
              }}
              style={{ width: 16, height: 16, minWidth: 16, padding: 0, margin: 0 }}
            />
            <span>{t("crm.files.includeArchived")}</span>
          </label>
        </header>

        {linkNotice === null ? null : (
          <p role="status" aria-live="polite" style={{ margin: 0, color: crmColors.danger }}>
            {linkNotice}
          </p>
        )}
        {download.error === null ? null : (
          <p role="alert" className="error" style={{ margin: 0 }}>
            {message(download.error)}
          </p>
        )}

        <CrmDataTable<CrmAttachment>
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          caption={title ?? t("crm.files.title")}
          loading={list.loading}
          error={list.error === null ? null : message(list.error)}
          onRetry={reloadList}
          emptyTitle={t("crm.files.empty")}
          emptyHint={t("crm.files.emptyHint")}
        />

        <CrmPagination
          page={page}
          pageSize={pageSize}
          count={count}
          onPageChange={setPage}
          disabled={list.loading}
          hideOnSinglePage
        />

        {canUpload ? (
          <div className="stack" style={{ gap: 8 }}>
            {attachmentType === undefined ? (
              <label className="stack" style={{ gap: 4, fontSize: 13 }}>
                <span style={{ fontWeight: 600 }}>{t("crm.files.type")}</span>
                <select
                  value={newType}
                  onChange={(event) => {
                    // `<select>` танҳо аз рӯйхати худи мо қимат медиҳад, вале
                    // муҳофиз типро БЕ `as` танг мекунад.
                    const value = event.target.value;
                    if (isCrmAttachmentType(value)) setNewType(value);
                  }}
                >
                  {CRM_ATTACHMENT_TYPES.map((code) => (
                    <option key={code} value={code}>
                      {t(`crm.files.type.${code}`)}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <CrmFileUploader
              target={uploadTarget}
              attachmentType={attachmentType ?? newType}
              transport={crmAttachmentUploadTransport}
              allowConfidential={allowConfidential}
              maxBytes={maxBytes}
              onUploaded={() => {
                setPage(1);
                reloadList();
              }}
            />
          </div>
        ) : (
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {t("crm.permissions.cannotUpload")}
          </p>
        )}

        <CrmConfirmDialog
          open={pending !== null}
          title={
            pending?.mode === "restore"
              ? t("crm.files.confirmRestore")
              : t("crm.files.confirmArchive")
          }
          message={pending?.row.original_filename}
          confirmLabel={
            pending?.mode === "restore" ? t("crm.files.restore") : t("crm.files.archive")
          }
          danger={pending?.mode === "archive"}
          pending={archive.loading}
          error={archive.error === null ? null : message(archive.error)}
          onConfirm={() => {
            if (pending !== null) void archive.mutate(pending.row, pending.mode);
          }}
          onCancel={() => {
            archive.reset();
            setPending(null);
          }}
        />

        <CrmVersionConflictDialog
          error={archive.error}
          onReload={() => {
            setPending(null);
            archive.reset();
            reloadList();
          }}
          onDismiss={() => archive.reset()}
        />
      </section>
    </CrmPermissionGuard>
  );
}

export default CrmAttachmentPanel;
