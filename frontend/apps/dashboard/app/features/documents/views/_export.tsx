"use client";

// Тугма ва натиҷаи СОДИРОТи CSV — `/documents` (Phase 13, W3-A).
//
// *** ЧАРО ҲАМ ТУГМА ВА ҲАМ НАТИҶА ДАР ЯК ҶО ***
// Содирот амали ЯКДАФЪАИНАест, ки хабари ХУДРО дорад — «файл бурида шуд».
// Гузоштани тугма дар сарлавҳа ва хабар дар ҷои дигар маънои онро дошт, ки
// корбар пас аз клик поён нигоҳ намекунад ва хабари ҳалкунандаро намебинад.
//
// *** ДУ КАНАЛИ ЭЪЛОНИ БУРИДАН ***
// Backend буриданро ДУ бор эълон мекунад: сарлавҳаҳои `X-Export-*` ва САТРИ
// ОХИРини худи CSV бо маркери `__truncated__`. Сабаб дар танзимот аст —
// `CORS_EXPOSE_HEADERS` НЕСТ, яъне сарлавҳаи хусусӣ ба JS-и cross-origin
// умуман намерасад ва `Headers.get` `null` медиҳад.
//
// Ин компонент ҳарду каналро мехонад (`isExportTruncated`) ва ҳеҷ гоҳ
// «ҳамааш содир шуд»-ро ваъда намедиҳад:
//
//   * буридан ошкор шуд   → огоҳии САРХ бо рақамҳо ва қадами баъдӣ;
//   * сарлавҳа нарасид    → матни ошкор, ки рақамҳо аз ХУДИ файл гирифта
//                            шудаанд;
//   * ҳеҷ буридан нест    → тасдиқи оддӣ + шумораи сатр, агар маълум бошад.
//
// Пеш аз ҳар содирот низ огоҳии ПЕШАКӢ ҳаст (`limitNotice`): ҳадди сатр вуҷуд
// дорад ва корбар бояд онро БУБИНАД, на пас аз кушодани файл дар Excel кашф
// кунад.

import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import { exportHeadersVisible, isExportTruncated } from "@buildhub/api-client";
import type { DocumentExportFilters, DocumentExportResult } from "@buildhub/types";
import { Button, IconDownload } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  CSV_MIME,
  DOCUMENT_PERMISSIONS,
  DocumentBanner,
  fallbackExportFilename,
  saveTextFile,
  useDocumentError,
  useDocumentMutation,
} from "../shared";

export interface DocumentExportPanelProps {
  /** Филтрҳои саҳифаи ҶОРӢ — файл маҳз ҳамонҳоро мегирад. */
  filters: DocumentExportFilters;
  /** Ҳангоми боркунии рӯйхат тугма баста мешавад. */
  disabled?: boolean;
}

export function DocumentExportPanel({ filters, disabled = false }: DocumentExportPanelProps) {
  const { client, hasPermission } = useAuth();
  const { t } = useLocale();
  const errors = useDocumentError();

  const [result, setResult] = useState<DocumentExportResult | null>(null);

  const runExport = useDocumentMutation(
    async (params: DocumentExportFilters) => client.documents.registry.export(params),
    {
      onSuccess: (data) => {
        setResult(data);
        saveTextFile(
          data.content,
          data.filename === "" ? fallbackExportFilename(new Date()) : data.filename,
          CSV_MIME
        );
      },
    }
  );

  // Гейт: иҷозати содирот аз иҷозати ХОНИШ ҶУДОСТ. Бе он тугма УМУМАН
  // render намешавад — тугмаи ҳамеша 403-диҳанда банди «мурда»-и §132 аст.
  if (!hasPermission(DOCUMENT_PERMISSIONS.export)) return null;

  const truncated = result !== null && isExportTruncated(result);
  const headersSeen = result !== null && exportHeadersVisible(result);

  return (
    <div className="stack" style={{ gap: 8 }} data-testid="documents-export">
      <div className="row" style={{ gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <Button
          variant="secondary"
          className="bhd-focusable"
          icon={<IconDownload size={16} />}
          busy={runExport.loading}
          disabled={disabled}
          onClick={() => {
            setResult(null);
            void runExport.mutate(filters);
          }}
          data-testid="documents-export-button"
        >
          {runExport.loading ? t("documents.export.preparing") : t("documents.export.action")}
        </Button>
        <span className="muted" style={{ fontSize: 12 }}>
          {t("documents.export.hint")}
        </span>
      </div>

      {/* Огоҳии ПЕШАКӢ — ҳадди сатр ҳамеша вуҷуд дорад. */}
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("documents.export.limitNotice")}
      </p>

      {runExport.error !== null ? (
        <DocumentBanner
          tone="danger"
          role="alert"
          title={
            errors.isRateLimited(runExport.error)
              ? t("documents.export.throttled")
              : t("documents.export.failed")
          }
          // 429 паёми ХУДРО дорад: такрори фаврӣ ҳамон 429-ро медиҳад ва
          // паёми умумии «хато рух дод» корбарро ба клики бефоида мебурд.
          message={
            errors.isRateLimited(runExport.error) ? undefined : errors.message(runExport.error)
          }
          testId="documents-export-error"
        />
      ) : null}

      {result !== null && truncated ? (
        <DocumentBanner
          tone="warning"
          role="alert"
          title={t("documents.export.truncatedWarning")}
          message={countsText(t, result, headersSeen)}
          hint={t("documents.export.truncatedHint")}
          testId="documents-export-truncated"
        />
      ) : null}

      {result !== null && !truncated ? (
        <DocumentBanner
          tone="success"
          title={t("documents.export.ready")}
          message={countsText(t, result, headersSeen)}
          testId="documents-export-ready"
        />
      ) : null}

      {result !== null && !headersSeen ? (
        // Сарлавҳа НАРАСИД — мо инро ошкоро мегӯем, на рақами тахминиро
        // ҳамчун ҳақиқат пешниҳод мекунем.
        <p className="muted" style={{ margin: 0, fontSize: 12 }} data-testid="documents-export-no-headers">
          {t("documents.export.headersUnavailable")}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Матни рақамҳо — ё аз сарлавҳа, ё аз худи маркер.
 *
 * Сатри холӣ бармегардад, вақте ки ҳеҷ манбаъ рақам надод: «0 сатр»-и
 * бофташуда аз набудани рақам бадтар аст.
 */
function countsText(
  t: (key: string) => string,
  result: DocumentExportResult,
  headersSeen: boolean
): string | undefined {
  const rows = headersSeen ? result.rows : result.markerRows;
  const total = headersSeen ? result.total : result.markerTotal;
  const parts: string[] = [];
  if (rows !== null) parts.push(`${t("documents.export.rows")}: ${rows}`);
  if (total !== null) parts.push(`${t("documents.export.total")}: ${total}`);
  if (headersSeen && result.rowLimit !== null) {
    parts.push(`${t("documents.export.rowLimit")}: ${result.rowLimit}`);
  }
  return parts.length === 0 ? undefined : parts.join(" · ");
}
