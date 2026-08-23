"use client";

// Ревизияҳои ҳуҷҷат: рӯйхат, боркунии нусхаи нав ва боргирии имзошуда.
//
// *** ҶАРАЁНИ БОРКУНӢ (се қадам, ҳар яке метавонад афтад) ***
//   1. `POST documents/{id}/revisions/` -> сатри ревизия + `upload` (presigned PUT);
//   2. `PUT upload.url` — файл МУСТАҚИМАН ба анбор меравад, на аз сервери мо;
//   3. `POST documents/{id}/revisions/{rev}/complete/` -> ревизия `current` мешавад.
//
// *** ЧАРО ДАР ҚАДАМИ 2 `fetch`-и ХОМ АСТ ***
// Ин ягона истиснои қоидаи «ҳамеша API client-и типнок» аст ва он қасдан аст:
// суроға ба АНБОР (MinIO/S3) мерасад, на ба `/api/v1/`. Гузаронидани он
// тавассути `ApiClient` маънои онро дошт, ки ба дархости бегона сарлавҳаи
// `Authorization` ва cookie-и мо часпонида шавад — яъне токени ширкат ба
// хосте, ки backend номбар кардааст. `upload.headers` аз ҳамон ҷавоби backend
// меояд ва ҳамон тавре ки ҳаст фиристода мешавад.
//
// *** ЧАРО БАЪДИ ҚАДАМИ 1 ҲУҶҶАТ АЗ НАВ ХОНДА МЕШАВАД ***
// `add_revision` версияи ҲУҶҶАТро БУМП мекунад (`row_version += 1`), вале
// ҷавоб танҳо ревизияро бармегардонад. Агар қадами 3 ҳамон версияи кӯҳнаро
// мефиристод, ҳамеша 409 `stale_version` мегирифт — ва корбар «ихтилофи
// версия»-и дурӯғ медид, дар ҳоле ки ҳеҷ кас ҳеҷ чиз тағйир надода буд.
// `+1` ҳисоб кардан низ рад шуд: он тахмин аст ва ҳар қоидаи нави backend
// онро хомӯшона мешикаст.

import { useCallback, useRef, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  ConstructionDocument,
  ConstructionDocumentRevision,
  ConstructionPresignedUpload,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  ConstructionDialog,
  ConstructionErrorState,
  ConstructionField,
  ConstructionStatusBadge,
  ConstructionVersionConflictDialog,
  constructionColors,
  controlStyle,
  formatFileSize,
  panelStyle,
  useConstructionError,
  useConstructionMutation,
} from "../../shared";
import { DocsAsyncState, DocsDateTime, DocsTable, type DocsColumn } from "./DocsPrimitives";
import { useDocsText } from "../messages";

/** Марҳилаи ҷараён — барои матни ҳолат ва блоки такрори клик. */
export type UploadStage = "idle" | "hashing" | "creating" | "uploading" | "completing" | "done";

/**
 * SHA-256 ҳамчун hex.
 *
 * Backend `hex`-и 32…128 аломатро талаб мекунад (`validate_checksum`), ва
 * SHA-256 маҳз 64 аломат медиҳад. Ҳисоб дар БРАУЗЕР мешавад: маҳз ҳамин ба
 * гиранда имкон медиҳад баъдтар исбот кунад, ки файли боргирифтааш ҳамон
 * нусхаи расмист.
 *
 * `crypto.subtle` танҳо дар контексти БЕХАТАР (https ё localhost) ҳаст. Дар
 * контексти ноамн он `undefined` мемонад — он гоҳ функсия `null` бармегардонад
 * ва UI ошкоро мегӯяд, ки боркунӣ имконнопазир аст. Хомӯшона фиристодани
 * checksum-и қалбакӣ мумкин НЕСТ: сервер онро ҳамчун ҳақиқат сабт мекард.
 */
export async function sha256Hex(file: Blob): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (subtle === undefined || typeof subtle.digest !== "function") return null;
  const buffer = await file.arrayBuffer();
  const digest = await subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** PUT-и мустақим ба анбор. Ҷавоби ғайри-2xx хатои ошкоро мешавад. */
export async function putToStorage(upload: ConstructionPresignedUpload, file: Blob): Promise<void> {
  const response = await fetch(upload.url, {
    method: upload.method || "PUT",
    headers: upload.headers,
    body: file,
    // Ба хости БЕГОНА ҳеҷ cookie намеравад — ин суроғаи анбор аст.
    credentials: "omit",
  });
  if (!response.ok) {
    throw new Error(`storage_put_failed:${response.status}`);
  }
}

export interface RevisionPanelProps {
  document: ConstructionDocument;
  revisions: readonly ConstructionDocumentRevision[];
  loading: boolean;
  error: unknown;
  canManage: boolean;
  /** Ҳуҷҷат ва рӯйхати ревизияҳоро аз нав мехонад. */
  onChanged: () => void | Promise<unknown>;
  onReloadRevisions: () => void;
}

export function RevisionPanel({
  document: documentRow,
  revisions,
  loading,
  error,
  canManage,
  onChanged,
  onReloadRevisions,
}: RevisionPanelProps) {
  const { client } = useAuth();
  const { t } = useLocale();
  const dt = useDocsText();
  const errors = useConstructionError();

  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<UploadStage>("idle");
  const [revisionCode, setRevisionCode] = useState("");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [staleError, setStaleError] = useState<unknown>(null);
  const [downloadError, setDownloadError] = useState<unknown>(null);

  // Қулфи ФАВРӢ: байни клики аввал ва render-и нав чанд миллисония ҳаст ва дар
  // ҳамон фосила клики дуюм мегузашт — ду ревизия, ду файл, ду сатри таърих.
  const busyRef = useRef(false);

  const reset = useCallback(() => {
    setStage("idle");
    setRevisionCode("");
    setNotes("");
    setFile(null);
    setLocalError(null);
    busyRef.current = false;
  }, []);

  const upload = useConstructionMutation<[], ConstructionDocumentRevision | null>(
    async () => {
      if (file === null) return null;

      setStage("hashing");
      const checksum = await sha256Hex(file);
      if (checksum === null) {
        throw new Error("checksum_unavailable");
      }

      setStage("creating");
      const created = await client.construction.documents.createRevision(
        documentRow.id,
        {
          expected_version: documentRow.row_version,
          revision_code: revisionCode,
          filename: file.name,
          content_type: file.type || "application/octet-stream",
          size: file.size,
          checksum,
          notes,
        },
        documentRow.row_version
      );

      setStage("uploading");
      await putToStorage(created.upload, file);

      // Версияи ТОЗА — `add_revision` онро аллакай бумп кардааст.
      setStage("completing");
      const fresh = await client.construction.documents.get(documentRow.id);
      const completed = await client.construction.documents.completeRevision(
        documentRow.id,
        created.revision.id,
        { expected_version: fresh.row_version, checksum },
        fresh.row_version
      );
      setStage("done");
      return completed;
    },
    {
      onSuccess: () => {
        void onChanged();
        setOpen(false);
        reset();
      },
      onStale: (staleness) => setStaleError(staleness),
      onError: () => setStage("idle"),
    }
  );

  const download = useConstructionMutation<[string], void>(async (revisionId) => {
    setDownloadError(null);
    const link = await client.construction.documents.revisionDownloadUrl(
      documentRow.id,
      revisionId
    );
    // URL кӯтоҳумр аст ва ҲАР боргирӣ дар backend audit мешавад — бинобар ин
    // он кэш ва такрор карда намешавад.
    if (typeof window !== "undefined") window.open(link.url, "_blank", "noopener,noreferrer");
  }, { onError: (raised) => setDownloadError(raised) });

  const columns: ReadonlyArray<DocsColumn<ConstructionDocumentRevision>> = [
    {
      key: "revision_code",
      header: t("construction.documents.revision.field.revisionCode"),
      render: (row) => (
        <span className="row" style={{ gap: 6 }}>
          <strong>{row.revision_code}</strong>
          {documentRow.current_revision?.id === row.id ? (
            <ConstructionStatusBadge
              label={t("construction.documents.field.currentRevision")}
              tone="success"
            />
          ) : null}
        </span>
      ),
    },
    {
      key: "original_filename",
      header: t("construction.documents.revision.field.originalFilename"),
      render: (row) => row.original_filename || t("construction.common.unknown"),
    },
    {
      key: "file_status",
      header: t("construction.documents.revision.field.fileStatus"),
      render: (row) => (
        <ConstructionStatusBadge code={row.file_status} namespace="construction.fileStatus" />
      ),
    },
    {
      key: "file_size",
      header: t("construction.documents.revision.field.fileSize"),
      hideOnMobile: true,
      render: (row) => formatFileSize(row.file_size),
    },
    {
      key: "checksum",
      header: t("construction.documents.revision.field.checksum"),
      hideOnMobile: true,
      // `user-select: all` — гиранда бо як клик нусха мегирад ва файли худро
      // месанҷад. Маҳз барои ҳамин checksum дар serializer намоён аст.
      render: (row) => (
        <code style={{ userSelect: "all", fontSize: 11 }}>{row.checksum}</code>
      ),
    },
    {
      key: "is_immutable",
      header: t("construction.documents.revision.field.isImmutable"),
      hideOnMobile: true,
      render: (row) =>
        row.is_immutable ? t("construction.common.yes") : t("construction.common.no"),
    },
    {
      key: "created_at",
      header: t("construction.common.createdAt"),
      hideOnMobile: true,
      render: (row) => <DocsDateTime value={row.created_at} />,
    },
    {
      key: "actions",
      header: t("construction.common.actions"),
      render: (row) => (
        <button
          type="button"
          className="bh-btn"
          data-variant="secondary"
          data-size="sm"
          disabled={download.loading}
          onClick={() => void download.mutate(row.id)}
        >
          {dt("construction.documents.action.downloadRevision")}
        </button>
      ),
    },
  ];

  const stageText: Record<UploadStage, string> = {
    idle: "",
    hashing: dt("construction.documents.upload.checksumPending"),
    creating: t("construction.common.submitInProgress"),
    uploading: dt("construction.documents.upload.uploading"),
    completing: t("construction.common.submitInProgress"),
    done: dt("construction.documents.upload.done"),
  };

  const submitUpload = () => {
    setLocalError(null);
    if (file === null) {
      setLocalError(dt("construction.documents.upload.selectFile"));
      return;
    }
    if (revisionCode.trim() === "") {
      setLocalError(t("construction.validation.required"));
      return;
    }
    if (busyRef.current) return;
    busyRef.current = true;
    void upload.mutate().finally(() => {
      busyRef.current = false;
    });
  };

  return (
    <section aria-label={t("construction.documents.revision.title")} className="stack" style={{ gap: 10 }}>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
          {t("construction.documents.revision.title")}
        </h2>
        {canManage ? (
          <button
            type="button"
            className="bh-btn"
            data-variant="secondary"
            onClick={() => {
              reset();
              setOpen(true);
            }}
          >
            {dt("construction.documents.action.uploadRevision")}
          </button>
        ) : null}
      </div>

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("construction.documents.revision.immutableHint")}
      </p>

      {downloadError !== null ? (
        <ConstructionErrorState
          compact
          variant={errors.requiredPermission(downloadError) ? "forbidden" : "error"}
          message={errors.message(downloadError)}
          requestId={errors.requestId(downloadError)}
          requiredPermission={errors.requiredPermission(downloadError)}
        />
      ) : null}

      <DocsAsyncState
        loading={loading}
        error={error}
        empty={revisions.length === 0}
        errorMessage={errors.message(error)}
        requestId={errors.requestId(error)}
        onRetry={onReloadRevisions}
      >
        <DocsTable
          caption={t("construction.documents.revision.title")}
          columns={columns}
          rows={revisions}
          rowKey={(row) => row.id}
        />
      </DocsAsyncState>

      <ConstructionDialog
        open={open}
        title={t("construction.documents.revision.createTitle")}
        message={dt("construction.documents.upload.hint")}
        confirmLabel={dt("construction.documents.action.uploadRevision")}
        pending={upload.loading}
        error={
          localError ??
          (upload.error !== null && !errors.isStale(upload.error)
            ? errors.message(upload.error)
            : null)
        }
        onConfirm={submitUpload}
        onCancel={() => {
          if (upload.loading) return;
          setOpen(false);
          reset();
        }}
      >
        <ConstructionField
          label={t("construction.documents.revision.field.revisionCode")}
          htmlFor="revision-code"
          required
        >
          {({ describedBy, invalid }) => (
            <input
              id="revision-code"
              type="text"
              maxLength={32}
              value={revisionCode}
              onChange={(event) => setRevisionCode(event.target.value)}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              style={controlStyle(invalid)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={dt("construction.documents.upload.selectFile")}
          htmlFor="revision-file"
          required
        >
          {({ describedBy }) => (
            <input
              id="revision-file"
              type="file"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              aria-describedby={describedBy}
              style={{ width: "100%" }}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.documents.revision.field.notes")}
          htmlFor="revision-notes"
        >
          {({ describedBy }) => (
            <textarea
              id="revision-notes"
              rows={2}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              aria-describedby={describedBy}
              style={controlStyle(false)}
            />
          )}
        </ConstructionField>

        {stage !== "idle" ? (
          // `aria-live` ҳатмист: се қадами ҷараён танҳо матн доранд ва бе эълон
          // корбари screen reader намедонист, ки боркунӣ ҳанӯз давом дорад.
          <p role="status" aria-live="polite" style={{ margin: 0, color: constructionColors.textMuted }}>
            {stageText[stage]}
          </p>
        ) : null}

        {file !== null ? (
          <p
            className="muted"
            style={{ margin: 0, fontSize: 12, ...panelStyle, padding: "8px 10px", background: constructionColors.surfaceMuted }}
          >
            {file.name} · {formatFileSize(file.size)}
          </p>
        ) : null}
      </ConstructionDialog>

      <ConstructionVersionConflictDialog
        error={staleError}
        onReload={() => onChanged()}
        onDismiss={() => setStaleError(null)}
      />
    </section>
  );
}
