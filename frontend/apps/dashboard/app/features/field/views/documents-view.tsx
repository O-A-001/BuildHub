"use client";

// Экрани «Ҳуҷҷатҳо» — `/field/documents`.
//
// =============================================================================
// *** ЧАРО ИН ЭКРАН РЕЕСТРИ ФЕДЕРАТСИЯШУДАРО (`/documents/`) ИСТИФОДА
//     НАМЕБАРАД — ва ин маҳз талаботи амниятиро иҷро мекунад ***
// =============================================================================
//
// Талабот равшан аст: дар майдон нақшаи ТАСДИҚНАШУДА набояд ҳамчун «нақшаи
// охирин» намояд. Роҳи аввал реестри Phase 13 буд бо `?status=`. Вале аудити
// қарордод нишон дод, ки чунин филтр УМУМАН вуҷуд надорад:
//
//   * `DocumentListFilters` (`packages/types/src/documents/registry.ts`) танҳо
//     `kind`, `module`, `owner_id`, `is_confidential`, `document_date__gte/lte`
//     ва саҳифабандиро дорад;
//   * `DocumentIndexEntry.status` сатри ОЗОД аст (25 домен бо луғати гуногун);
//   * DRF параметри ношиносро ХОМӮШОНА мепартояд, яъне `?status=issued`
//     фиристода мешуд ва рӯйхат бо draft-ҳо бармегашт — бе ҳеҷ хато.
//
// Роҳи дуюм — филтри МИЗОҶӢ болои реестр — боз ҳам бадтар аст: `count` ва
// саҳифабандӣ аз СЕРВЕР меоянд ва ба сатрҳои ФИЛТРНАШУДА тааллуқ доранд.
// Экран «12 ҳуҷҷат» менавишт ва панҷтоашро нишон медод; саҳифаи дуюм
// метавонист УМУМАН холӣ бошад. Ин ҳамон ваъдаи дурӯғест, ки қоида манъ
// мекунад.
//
// Аз ин рӯ экран сарҳади ДОМЕНро мегирад — `/construction/documents/`. Он
// `status`-и ВОҚЕИИ серверӣ дорад (`ConstructionDocumentStatus` — иттиҳодияи
// типшуда), `search`-и серверӣ дорад ва боркашии ревизия ҳам аз ҳамон ҷост.
// Натиҷа: экран draft-ро на пинҳон мекунад, балки УМУМАН дархост НАМЕКУНАД —
// ва ин фарқи муҳим аст, зеро он аз хатои мизоҷ вобаста нест.
//
// НАРХИ ҚАРОР ошкоро сабт мешавад: ҳуҷҷатҳои ғайрисохтмонӣ (молия, кадр,
// таъминот) дар ин экран НЕСТАНД. Дар майдон маҳз нақша, спецификатсия ва
// дастури иҷро лозим аст; шартнома ва ҳисобнома дар ҳамон ҷое мемонанд, ки
// ҳастанд. Рӯзе, ки реестр филтри `status` гирад, ин экран метавонад ба он
// баргардад — ва он гоҳ ҳамин эзоҳ бояд НЕСТ шавад.
//
// =============================================================================
// *** ЧАРО ДУ ҲОЛАТ, НА ЯК ***
// =============================================================================
// `issued` = ба кор дода шудааст (ҳамон нусхае, ки дар объект кор мекунад);
// `approved` = тасдиқ шудааст, вале ҳанӯз transmittal нагирифтааст. Ҳарду
// БЕХАТАРАНД. `draft`, `under_review` ва `rejected` дар ин рӯйхат УМУМАН нест
// — на ҳамчун интихоб, на ҳамчун қимати пешфарз.

import { useCallback, useState } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type {
  ConstructionDocumentListItem,
  ConstructionDocumentStatus,
  DocumentTransmittalListItem,
  Paginated,
} from "@buildhub/types";

import { useLocale } from "../../../locale";
import {
  FieldBadge,
  FieldBanner,
  FieldEmptyState,
  FieldErrorState,
  FieldLoadingState,
  FieldPageHeader,
  fieldCardStyle,
  fieldColors,
  useFieldSharedStyles,
} from "../shared";
import {
  FieldProjectPicker,
  fieldDate,
  useFieldAction,
  useFieldError,
  useFieldLoad,
} from "./_data";
import type { Project } from "@buildhub/types";

/** Гейти ҳарду сарҳад — ҳуҷҷат ва transmittal ҳамон коди сохтмонро мехоҳанд. */
export const DOCUMENTS_VIEW_PERMISSION = "construction.view";

/**
 * Ҳолатҳои иҷозатдодашуда — ЯГОНА ҷои қарор.
 *
 * Тести экран маҳз ҳамин массивро месанҷад: агар рӯзе касе «draft»-ро ба он
 * илова кунад, тест сурх мешавад ва сабабро дар ҳамин ҷо мехонад.
 */
export const FIELD_DOCUMENT_STATUSES: readonly ConstructionDocumentStatus[] = [
  "issued",
  "approved",
];

export function FieldDocumentsView() {
  const { t, locale } = useLocale();
  const { client } = useAuth();
  const errors = useFieldError();
  useFieldSharedStyles();

  const [projectId, setProjectId] = useState("");
  const [status, setStatus] = useState<ConstructionDocumentStatus>("issued");
  const [query, setQuery] = useState("");
  const [conflict, setConflict] = useState(false);
  const [links, setLinks] = useState<Record<string, string>>({});

  const projects = useFieldLoad<Paginated<Project>>(
    () => client.projects({ page_size: 100, ordering: "name", is_active: true }),
    { deps: [] }
  );

  const documents = useFieldLoad<Paginated<ConstructionDocumentListItem>>(
    () =>
      client.construction.documents.list({
        project: projectId,
        // Ҳолат ҲАМЕША фиристода мешавад. Набудани он «ҳамаро деҳ»-ро маъно
        // мекард — маҳз ҳамон ҳолате, ки ин экран пеш мегирад.
        status,
        ...(query.trim() === "" ? {} : { search: query.trim() }),
        page_size: 20,
        ordering: "-updated_at",
      }),
    { enabled: projectId !== "", deps: [projectId, status, query] }
  );

  const transmittals = useFieldLoad<Paginated<DocumentTransmittalListItem>>(
    () =>
      client.construction.transmittals.list({
        project: projectId,
        status: "issued",
        page_size: 10,
        ordering: "-issued_at",
      }),
    { enabled: projectId !== "", deps: [projectId] }
  );

  const download = useFieldAction(async (documentId: string, revisionId: string) =>
    client.construction.documents.revisionDownloadUrl(documentId, revisionId)
  );

  const acknowledge = useFieldAction(async (item: DocumentTransmittalListItem) =>
    client.construction.transmittals.acknowledge(item.id, item.row_version)
  );

  const onDownload = useCallback(
    async (documentId: string, revisionId: string) => {
      const outcome = await download.run(documentId, revisionId);
      if (outcome.status === "done") {
        setLinks((previous) => ({ ...previous, [documentId]: outcome.data.url }));
      }
    },
    [download]
  );

  const onAcknowledge = useCallback(
    async (item: DocumentTransmittalListItem) => {
      const outcome = await acknowledge.run(item);
      if (outcome.status === "failed" && errors.isConflict(outcome.error)) setConflict(true);
      if (outcome.status === "done") transmittals.reload();
    },
    [acknowledge, errors, transmittals]
  );

  const actionError = download.error ?? acknowledge.error;

  /**
   * ПОСБОНИ ДУЮМ — филтри мизоҷӣ болои филтри серверӣ.
   *
   * *** ЧАРО ИН ТАКРОР ЛОЗИМ АСТ ***
   * DRF параметри НОШИНОСи query-ро ХОМӮШОНА мепартояд. Агар рӯзе номи филтр
   * дар `filterset_fields`-и `ConstructionDocumentViewSet` иваз шавад, дархости
   * мо ҳамоно 200 мегирад — вале бо ҲАМАИ ҳолатҳо, аз ҷумла `draft`. Ҳеҷ тест
   * ва ҳеҷ хато инро намедид, ва прораб нақшаи тасдиқнашударо ҳамчун охирин
   * мегирифт.
   *
   * Ин филтр `count`-ро дурӯғ НАМЕКУНАД, зеро экран рақами умумиро умуман
   * нишон намедиҳад — маҳз аз ҳамин сабаб рақам ин ҷо нест.
   */
  const rows = (documents.data?.results ?? []).filter((row) =>
    FIELD_DOCUMENT_STATUSES.includes(row.status)
  );

  return (
    <>
      <FieldPageHeader title={t("field.documents.title")} />

      {conflict ? (
        <FieldBanner
          role="alert"
          tone="warning"
          testId="field-documents-conflict"
          title={t("field.documents.conflict")}
          message={translate(locale, "field.errors.stale_version")}
          action={
            <button
              type="button"
              className="bhfl-btn"
              onClick={() => {
                setConflict(false);
                transmittals.reload();
              }}
            >
              {t("field.common.action.refresh")}
            </button>
          }
        />
      ) : null}

      <FieldProjectPicker
        label={t("field.documents.project")}
        placeholder={t("field.documents.projectPick")}
        value={projectId}
        onChange={setProjectId}
        state={projects}
      />

      <div
        data-testid="field-documents-released"
        style={{ ...fieldCardStyle, marginTop: 12, display: "grid", gap: 4 }}
      >
        <strong style={{ fontSize: 14 }}>{t("field.documents.released")}</strong>
        <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
          {t("field.documents.releasedHint")}
        </span>
      </div>

      <label style={{ display: "grid", gap: 6, marginTop: 12 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{t("field.documents.search")}</span>
        <input
          className="bhfl-input"
          type="search"
          data-testid="field-documents-search"
          placeholder={t("field.documents.searchPlaceholder")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>

      <div
        role="group"
        aria-label={t("field.documents.released")}
        data-testid="field-documents-status"
        style={{ display: "flex", gap: 8, marginTop: 12 }}
      >
        {FIELD_DOCUMENT_STATUSES.map((code) => (
          <button
            key={code}
            type="button"
            className={code === status ? "bhfl-btn bhfl-btn-primary" : "bhfl-btn"}
            aria-pressed={code === status}
            onClick={() => setStatus(code)}
          >
            {translate(locale, `construction.documentStatus.${code}`)}
          </button>
        ))}
      </div>

      {actionError ? (
        <FieldErrorState
          message={errors.message(actionError)}
          requestId={errors.requestId(actionError) || null}
          requiredPermission={errors.requiredPermission(actionError) || null}
          style={{ padding: "16px 4px" }}
        />
      ) : null}

      {/* --- ҳуҷҷатҳо --- */}
      <Section title={t("field.documents.title")}>
        {projectId === "" ? (
          <FieldEmptyState variant="noResults" title={t("field.documents.projectPick")} hint="" />
        ) : null}
        {documents.loading ? <FieldLoadingState /> : null}
        {documents.error ? (
          <FieldErrorState
            message={errors.message(documents.error)}
            requestId={errors.requestId(documents.error) || null}
            onRetry={documents.reload}
          />
        ) : null}
        {!documents.loading && !documents.error && projectId !== "" && rows.length === 0 ? (
          <FieldEmptyState
            title={t("field.documents.empty")}
            hint={t("field.documents.emptyHint")}
          />
        ) : null}

        <ul style={listStyle} data-testid="field-documents-list">
          {rows.map((item) => (
            <li key={item.id} style={{ ...fieldCardStyle, display: "grid", gap: 6 }}>
              <div style={rowStyle}>
                <strong style={{ fontSize: 15 }}>{item.title}</strong>
                <FieldBadge
                  tone={item.status === "issued" ? "success" : "info"}
                  label={translate(locale, `construction.documentStatus.${item.status}`)}
                />
              </div>
              <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                {item.document_number}
              </span>
              <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                {t("field.documents.revision")}:{" "}
                {item.current_revision === null
                  ? t("field.documents.revisionNone")
                  : item.current_revision_code}
              </span>
              {item.effective_date ? (
                <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                  {t("field.documents.effective")}: {fieldDate(item.effective_date)}
                </span>
              ) : null}

              {/*
                Тугмаи боркашӣ ТАНҲО ҳангоми мавҷуд будани ревизия. Бе ревизия
                худи сарҳад 404 медод — тугмаи мурда.
              */}
              {item.current_revision !== null ? (
                links[item.id] === undefined ? (
                  <button
                    type="button"
                    className="bhfl-btn"
                    disabled={download.loading}
                    onClick={() => onDownload(item.id, item.current_revision as string)}
                  >
                    {t("field.documents.download")}
                  </button>
                ) : (
                  <>
                    <a
                      className="bhfl-btn"
                      href={links[item.id]}
                      target="_blank"
                      rel="noreferrer"
                      style={{ display: "block", textDecoration: "none", lineHeight: "24px" }}
                    >
                      {t("field.common.action.open")}
                    </a>
                    <span style={{ fontSize: 12, color: fieldColors.textMuted }}>
                      {t("field.documents.downloadHint")}
                    </span>
                  </>
                )
              ) : null}
            </li>
          ))}
        </ul>
      </Section>

      {/* --- transmittal-ҳо --- */}
      <Section title={t("field.documents.transmittals")}>
        {transmittals.loading ? <FieldLoadingState /> : null}
        {transmittals.error ? (
          <FieldErrorState
            message={errors.message(transmittals.error)}
            requestId={errors.requestId(transmittals.error) || null}
            onRetry={transmittals.reload}
          />
        ) : null}
        {!transmittals.loading &&
        !transmittals.error &&
        projectId !== "" &&
        (transmittals.data?.results.length ?? 0) === 0 ? (
          <FieldEmptyState title={t("field.documents.transmittalsEmpty")} hint="" />
        ) : null}

        <ul style={listStyle} data-testid="field-documents-transmittals">
          {(transmittals.data?.results ?? []).map((item) => (
            <li key={item.id} style={{ ...fieldCardStyle, display: "grid", gap: 6 }}>
              <div style={rowStyle}>
                <strong style={{ fontSize: 15 }}>{item.subject}</strong>
                <FieldBadge
                  tone={item.status === "acknowledged" ? "success" : "info"}
                  label={translate(locale, `construction.transmittalStatus.${item.status}`)}
                />
              </div>
              <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                {item.transmittal_number}
              </span>
              {item.due_date ? (
                <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                  {t("field.documents.due")}: {fieldDate(item.due_date)}
                </span>
              ) : null}

              {/*
                `acknowledged_at` ҷавоби СЕРВЕР аст, на ҳолати маҳаллӣ: пас аз
                тасдиқ рӯйхат аз нав хонда мешавад ва тугма нест мешавад. Тугмаи
                «тасдиқ»-и такрорӣ дар сервер идемпотент аст, вале дар экран ба
                корбар мефаҳмонд, ки амали ӯ нарафт.
              */}
              {item.acknowledged_at === null ? (
                <button
                  type="button"
                  className="bhfl-btn bhfl-btn-primary"
                  disabled={acknowledge.loading}
                  onClick={() => onAcknowledge(item)}
                >
                  {t("field.documents.acknowledge")}
                </button>
              ) : (
                <span style={{ fontSize: 13, color: fieldColors.positive }}>
                  {t("field.documents.acknowledged")}
                </span>
              )}
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

// =============================================================================
// Ҷузъҳои дохилӣ
// =============================================================================

const listStyle = { listStyle: "none", margin: "12px 0 0", padding: 0, display: "grid", gap: 12 };
const rowStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
} as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginTop: 24 }}>
      <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{title}</h2>
      {children}
    </section>
  );
}
