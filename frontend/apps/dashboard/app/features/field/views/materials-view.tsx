"use client";

// Экрани «Мавод» — `/field/materials`.
//
// =============================================================================
// *** ЧАРО ИН ЭКРАН ҲУҶҶАТИ ҚАБУЛРО НАМЕСОЗАД ***
// =============================================================================
// `POST /warehouse/goods-receipts/` `warehouse` ва рӯйхати `lines[].material`-ро
// талаб мекунад, яъне ду интихобкунандаи каталог. Ду сабаби ҷудо онро аз ин
// экран берун мекунанд:
//
//   1. ИҶОЗАТ. Сохтан `warehouse.receive` мехоҳад. Нақшҳое, ки барномаи
//      майдониро истифода мебаранд (`foreman`, `engineer`), танҳо
//      `warehouse.view` доранд (`_ENGINEERING` -> `_WAREHOUSE_VIEW`). Экрани
//      сохтан барои онҳо саҳифаи мурда мебуд.
//   2. МАЪЛУМОТ. `GoodsReceiptLineSerializer` номи маводро НАМЕДИҲАД (танҳо
//      `material`-и UUID), ва `MaterialFilters` филтри `id__in` надорад. Яъне
//      барои се сатр каталоги пурраи мавод кашида мешуд — дар телефон ин
//      садҳо килобайт барои се ном аст.
//
// Аз ин рӯ экран ҳуҷҷатҳои МАВҶУДАРО пеш мебарад: `receive` -> `inspect` ->
// `post`. Ҳамон сабаби дуюм боиси он шуд, ки сатр «Рамзи мавод» ном дорад, на
// «Мавод»: нишон додани UUID зери сарлавҳаи «Мавод» ба корбар мефаҳмонд, ки
// ном гум шудааст.
//
// =============================================================================
// *** ГРАНИТИ ВАЛИДАТСИЯ: ҶАМЪ <= ОМАДА ***
// =============================================================================
// `services_receiving.inspect_receipt` (сатри ~360) ошкоро мегӯяд:
//     passed + failed + damaged > line.quantity_received -> ValidationError
// Ҳамин санҷиш дар МИЗОҶ низ ҳаст ва дархост УМУМАН намеравад. Сабаб на
// «сарфаи трафик» аст, балки ҳолати корӣ: анбордор дар назди мошин истода,
// рақамҳоро аз коғаз мехонад. Ҷавоби сервер дар шабакаи заиф 10–20 сония
// меояд ва дар ин муддат ӯ аллакай ба сатри дигар гузаштааст. Хатои ФАВРИИ
// зери ҳамон сатр ӯро дар ҷои хато нигоҳ медорад.
//
// =============================================================================
// *** АКСИ ҚАБУЛ ***
// =============================================================================
// Ҷараёни сеқадамаи ҳамон қарордоди домен: `requestAttachmentUpload` ->
// `PUT`-и МУСТАҚИМ ба анбори файл -> `completeAttachment`. Байти акс ҳеҷ гоҳ
// аз backend-и мо намегузарад.
//
// *** ЧАРО ТУГМАИ АКС ДАР ҲАР ҲУҶҶАТ, НА ЯК ТУГМАИ УМУМӢ ***
// `GoodsReceiptAttachment.receipt` ҳатмист — акс бе ҳуҷҷат вуҷуд надорад.
// Тугмаи умумии болои экран аз анбордор мепурсид «ин акс ба кадом қабул?», ва
// дар назди мошин ҳамон савол маҳз ҷои хатост. Тугма дар дохили ҳамон корт
// меистад, ки ҳуҷҷаташ кушода шудааст.
//
// *** ЧАРО `warehouse.receive`, НА `warehouse.view` ***
// `views_receiving.py` сатрҳои 92–93: `attachments` ва `complete_attachment`
// маҳз `RECEIVE_PERMISSION` мехоҳанд. Нишон додани тугма ба нозири
// танҳо-хониш ба ӯ 403-и ногаҳонӣ медод — гейт ҳамон `canReceive` аст.

import { useCallback, useMemo, useRef, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type {
  DeliverySchedule,
  GoodsReceipt,
  GoodsReceiptLine,
  Paginated,
  ReceivingInspectionLineWriteBody,
  SupplierDelivery,
} from "@buildhub/types";

import { IconCheck, IconInspection } from "@buildhub/ui";

import { useLocale } from "../../../locale";
import {
  FIELD_PERMISSIONS,
  FieldBadge,
  FieldBanner,
  FieldEmptyState,
  FieldErrorState,
  FieldListSection,
  FieldLoadingState,
  FieldPageHeader,
  FieldPhotoPicker,
  fieldCardStyle,
  fieldColors,
  fieldListStyle,
  fieldRowStyle,
  fieldStripeStyle,
  useFieldSharedStyles,
  useOnline,
  type FieldPhotoUploader,
  type FieldTone,
} from "../shared";
import {
  fieldDate,
  fieldNumber,
  fieldQuantity,
  fieldShortId,
  useFieldAction,
  useFieldError,
  useFieldLoad,
} from "./_data";
// `readFieldPresignedUpload` дар `reporting-shared` зиндагӣ мекунад, зеро
// аввалин соҳиби он ҳамон ҷо буд. Нусхаи дуюм сохта НАМЕШАВАД: `upload` дар
// ҳамаи доменҳо `DictField`-и бе схема аст ва як санҷиши муштарак маҳз он
// чизест, ки `fetch(undefined)`-и норавшанро пешгирӣ мекунад.
import { readFieldPresignedUpload } from "./reporting-shared";

/**
 * Гейти ХОНИШ ва гейти НАВИШТ — ҳамон кодҳои `views_receiving.py`.
 *
 * *** ЧАРО ГЕЙТИ ХОНИШ ДИГАР САТРИ ХОМ НЕСТ ***
 * Пеш ин ҷо `"warehouse.view"`-и дастӣ меистод, зеро `FIELD_PERMISSIONS` танҳо
 * се банди навори поёниро медонист. Ҳоло реестри навигатсия рӯйхати «Бештар»-ро
 * низ дорад (`FIELD_MORE_ITEMS`) ва ҲАМОН кодро талаб мекунад — сатри хом чорум
 * мешуд ва рӯзе яке аз чор аз се дигар ҷудо мегашт. НОМИ содирот бетағйир
 * мемонад: он ҳанӯз ҳам мегӯяд, ки ин экран кадом сарҳадро мекушояд — акнун
 * танҳо ба манбаи ЯГОНА ишора мекунад.
 *
 * Гейти НАВИШТ (`warehouse.receive`) ин ҷо мемонад: онро ҳеҷ ҷои дигар талаб
 * намекунад ва ба реестри навигатсия дахл надорад.
 */
export const MATERIALS_VIEW_PERMISSION: string = FIELD_PERMISSIONS.warehouse;
export const MATERIALS_RECEIVE_PERMISSION = "warehouse.receive";

const RECEIPT_TONES: Readonly<Record<string, FieldTone>> = {
  draft: "neutral",
  received: "info",
  inspection_pending: "warning",
  accepted: "success",
  partially_accepted: "warning",
  rejected: "danger",
  posted: "success",
  reversed: "neutral",
};

/**
 * Ҳолатҳое, ки амали додашударо ҚАБУЛ мекунанд — АЙНАН аз
 * `services_receiving.py` гирифта шудаанд.
 *
 * *** ЧАРО ИН ҶАДВАЛ ДАР МИЗОҶ АСТ ***
 * `GoodsReceipt` майдони `allowed_actions` НАДОРАД (он танҳо дар домени CRM
 * ҳаст). Яъне мизоҷ роҳи дигаре надорад ҷуз такрори ҷадвал. Ин ҚАРЗИ ошкор
 * аст: ҳамин ки сарҳади анбор `allowed_actions`-ро содир кунад, ин се рӯйхат
 * бояд НЕСТ шаванд, на нав карда шаванд.
 */
const RECEIVE_FROM = new Set(["draft"]);
const INSPECT_FROM = new Set(["received", "inspection_pending"]);
const POST_FROM = new Set(["received", "accepted", "partially_accepted"]);

/**
 * Ҳолатҳое, ки замимаи НАВро қабул НАМЕКУНАНД.
 *
 * *** ЧАРО МАҲЗ `reversed` ВА ЧАРО `posted` ДАР ИН РӮЙХАТ НЕСТ ***
 * `services_receiving_attachments.request_attachment_upload` (сатри 76) танҳо
 * ЯК ҳолатро мебандад: ҳуҷҷати сторношуда беэътибор аст ва далели нав ба он
 * таърихро дурӯғ мекунад. Ҳолати `posted` баръакс КУШОДА мемонад — баргардонӣ
 * ба таъминкунанда маҳз ПАС аз пост сохта мешавад ва аксҳои вайронӣ далели
 * ҳамон баҳсанд.
 *
 * Ин рӯйхат бо ЗИНДА санҷиш пайдо шуд: панели акс дар ҳар корт менамуд ва дар
 * ҳуҷҷати сторношуда сервер `409 immutable_record` медод — анбордор аксро
 * мегирифт ва танҳо баъд «нашуд»-ро мехонд.
 */
const ATTACH_BLOCKED_FROM = new Set(["reversed"]);

/** Як сатри формаи санҷиш (ҳамаашон САТР — майдони рақамии холӣ лозим аст). */
export interface InspectDraftLine {
  accepted: string;
  rejected: string;
  damaged: string;
}

export type InspectDraft = Record<string, InspectDraftLine>;

/**
 * Хатои сатр ё `null`. ФУНКСИЯИ СОФ — тест онро мустақим даъват мекунад.
 *
 * `"tooBig"` ва `"negative"` калидҳои i18n-и ҳамин экранро номбар мекунанд,
 * на матн: тарҷума кори қабати намоиш аст.
 */
export function inspectLineError(
  line: Pick<GoodsReceiptLine, "quantity_received">,
  draft: InspectDraftLine
): "negative" | "tooBig" | null {
  const parts = [draft.accepted, draft.rejected, draft.damaged].map((value) =>
    value.trim() === "" ? 0 : Number(value)
  );
  // Матни номаълум (`"аз"`) ҳамчун МАНФӢ ҳисоб мешавад, на ҳамчун сифр: сифр
  // хомӯшона қабул мешуд ва анбордор фикр мекард, ки рақами ӯ рафт.
  if (parts.some((value) => !Number.isFinite(value) || value < 0)) return "negative";
  const received = fieldNumber(line.quantity_received);
  if (received === null) return null;
  const sum = parts.reduce((total, value) => total + value, 0);
  return sum > received ? "tooBig" : null;
}

/** Аввалин хатои ҳуҷҷат ё `null` — ҳамин ҷавоб тугмаро мебандад. */
export function inspectDraftError(
  lines: readonly GoodsReceiptLine[],
  draft: InspectDraft
): "negative" | "tooBig" | null {
  for (const line of lines) {
    const entry = draft[line.id];
    if (entry === undefined) continue;
    const error = inspectLineError(line, entry);
    if (error !== null) return error;
  }
  return null;
}

/** Формаи санҷишро ба баданаи сарҳад табдил медиҳад. */
export function inspectBody(
  lines: readonly GoodsReceiptLine[],
  draft: InspectDraft
): ReceivingInspectionLineWriteBody[] {
  return lines.map((line) => {
    const entry = draft[line.id] ?? { accepted: "", rejected: "", damaged: "" };
    return {
      receipt_line_id: line.id,
      quantity_passed: entry.accepted.trim() === "" ? "0" : entry.accepted.trim(),
      quantity_failed: entry.rejected.trim() === "" ? "0" : entry.rejected.trim(),
      quantity_damaged: entry.damaged.trim() === "" ? "0" : entry.damaged.trim(),
    };
  });
}

export function FieldMaterialsView() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFieldError();
  useFieldSharedStyles();

  const canReceive = hasPermission(MATERIALS_RECEIVE_PERMISSION);

  const [openReceipt, setOpenReceipt] = useState("");
  const [draft, setDraft] = useState<InspectDraft>({});
  const [conflict, setConflict] = useState(false);

  const schedules = useFieldLoad<Paginated<DeliverySchedule>>(
    () => client.procurement.deliverySchedules.list({ ordering: "expected_date", page_size: 10 }),
    { deps: [] }
  );

  const deliveries = useFieldLoad<Paginated<SupplierDelivery>>(
    () => client.procurement.supplierDeliveries.list({ ordering: "-arrived_at", page_size: 10 }),
    { deps: [] }
  );

  const receipts = useFieldLoad<Paginated<GoodsReceipt>>(
    () => client.warehouse.goodsReceipts.list({ ordering: "-created_at", page_size: 20 }),
    { deps: [] }
  );

  const receive = useFieldAction(async (receipt: GoodsReceipt, requireInspection: boolean) =>
    client.warehouse.goodsReceipts.receive(
      receipt.id,
      { require_inspection: requireInspection },
      receipt.row_version
    )
  );

  const inspect = useFieldAction(
    async (receipt: GoodsReceipt, lines: ReceivingInspectionLineWriteBody[]) =>
      client.warehouse.goodsReceipts.inspect(receipt.id, { lines }, receipt.row_version)
  );

  const postReceipt = useFieldAction(async (receipt: GoodsReceipt) =>
    client.warehouse.goodsReceipts.post(receipt.id, receipt.row_version)
  );

  const busy = receive.loading || inspect.loading || postReceipt.loading;
  const actionError = receive.error ?? inspect.error ?? postReceipt.error;

  const finish = useCallback(
    (outcome: { status: string; error?: unknown }) => {
      if (outcome.status === "failed" && errors.isConflict(outcome.error)) setConflict(true);
      if (outcome.status === "done") {
        setOpenReceipt("");
        receipts.reload();
      }
    },
    [errors, receipts]
  );

  const onReceive = useCallback(
    async (receipt: GoodsReceipt, requireInspection: boolean) => {
      finish(await receive.run(receipt, requireInspection));
    },
    [finish, receive]
  );

  const onPost = useCallback(
    async (receipt: GoodsReceipt) => {
      finish(await postReceipt.run(receipt));
    },
    [finish, postReceipt]
  );

  const onInspect = useCallback(
    async (receipt: GoodsReceipt) => {
      // Посбони ДУЮМ. Тугма аллакай баста аст, вале агар рӯзе касе шарти
      // `disabled`-ро иваз кунад, дархости нодуруст ҳамоно наравад.
      if (inspectDraftError(receipt.lines, draft) !== null) return;
      finish(await inspect.run(receipt, inspectBody(receipt.lines, draft)));
    },
    [draft, finish, inspect]
  );

  const setLine = useCallback(
    (lineId: string, patch: Partial<InspectDraftLine>) => {
      setDraft((previous) => ({
        ...previous,
        [lineId]: {
          accepted: "",
          rejected: "",
          damaged: "",
          ...previous[lineId],
          ...patch,
        },
      }));
    },
    []
  );

  return (
    <>
      <FieldPageHeader title={t("field.materials.title")} />

      {conflict ? (
        <FieldBanner
          role="alert"
          tone="warning"
          testId="field-materials-conflict"
          title={t("field.materials.conflict")}
          message={translate(locale, "field.errors.stale_version")}
          action={
            <button
              type="button"
              className="bhfl-btn bhfl-btn-inline"
              onClick={() => {
                setConflict(false);
                receipts.reload();
              }}
            >
              {t("field.common.action.refresh")}
            </button>
          }
        />
      ) : null}

      {!canReceive ? (
        <div
          data-testid="field-materials-read-only"
          style={{
            ...fieldCardStyle,
            ...fieldStripeStyle("neutral"),
            marginTop: 16,
            display: "grid",
            gap: 6,
          }}
        >
          <strong style={{ fontSize: 15 }}>{t("field.materials.readOnly")}</strong>
          <span style={{ fontSize: 14, color: fieldColors.textMuted }}>
            {t("field.materials.readOnlyHint")}
          </span>
          <span style={{ fontSize: 12, color: fieldColors.textMuted }}>
            {t("field.common.requiredPermission")}:{" "}
            <code style={{ userSelect: "all" }}>{MATERIALS_RECEIVE_PERMISSION}</code>
          </span>
        </div>
      ) : null}

      {actionError ? (
        <FieldErrorState
          message={errors.message(actionError)}
          requestId={errors.requestId(actionError) || null}
          requiredPermission={errors.requiredPermission(actionError) || null}
          style={{ padding: "16px 4px" }}
        />
      ) : null}

      {/* --- расониданиҳои банақшагирифта --- */}
      <FieldListSection title={t("field.materials.expected")}>
        {schedules.loading ? <FieldLoadingState /> : null}
        {schedules.error ? (
          <FieldErrorState
            message={errors.message(schedules.error)}
            requestId={errors.requestId(schedules.error) || null}
            onRetry={schedules.reload}
          />
        ) : null}
        {!schedules.loading && !schedules.error && (schedules.data?.results.length ?? 0) === 0 ? (
          <FieldEmptyState title={t("field.materials.expectedEmpty")} hint="" />
        ) : null}
        <ul style={fieldListStyle} data-testid="field-materials-schedules">
          {(schedules.data?.results ?? []).map((schedule) => (
            <li
              key={schedule.id}
              style={{ ...fieldCardStyle, ...fieldStripeStyle("info"), display: "grid", gap: 4 }}
            >
              <strong style={{ fontSize: 16 }}>
                {t("field.materials.expectedDate")}: {fieldDate(schedule.expected_date)}
              </strong>
              {schedule.note ? <span style={{ fontSize: 13 }}>{schedule.note}</span> : null}
            </li>
          ))}
        </ul>
      </FieldListSection>

      {/* --- расониданиҳои омада --- */}
      <FieldListSection title={t("field.materials.arrived")}>
        {deliveries.loading ? <FieldLoadingState /> : null}
        {deliveries.error ? (
          <FieldErrorState
            message={errors.message(deliveries.error)}
            requestId={errors.requestId(deliveries.error) || null}
            onRetry={deliveries.reload}
          />
        ) : null}
        {!deliveries.loading && !deliveries.error && (deliveries.data?.results.length ?? 0) === 0 ? (
          <FieldEmptyState title={t("field.materials.arrivedEmpty")} hint="" />
        ) : null}
        <ul style={fieldListStyle} data-testid="field-materials-deliveries">
          {(deliveries.data?.results ?? []).map((delivery) => (
            <li
              key={delivery.id}
              style={{ ...fieldCardStyle, ...fieldStripeStyle("success"), display: "grid", gap: 4 }}
            >
              <strong style={{ fontSize: 16, overflowWrap: "anywhere" }}>
                {t("field.materials.reference")}: {delivery.delivery_reference}
              </strong>
              <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                {t("field.materials.arrivedAt")}: {fieldDate(delivery.arrived_at)}
              </span>
              {delivery.vehicle ? (
                <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                  {t("field.materials.vehicle")}: {delivery.vehicle}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </FieldListSection>

      {/* --- қабулҳои анбор --- */}
      <FieldListSection title={t("field.materials.receipts")}>
        {receipts.loading ? <FieldLoadingState /> : null}
        {receipts.error ? (
          <FieldErrorState
            message={errors.message(receipts.error)}
            requestId={errors.requestId(receipts.error) || null}
            onRetry={receipts.reload}
          />
        ) : null}
        {!receipts.loading && !receipts.error && (receipts.data?.results.length ?? 0) === 0 ? (
          <FieldEmptyState
            title={t("field.materials.empty")}
            hint={t("field.materials.emptyHint")}
          />
        ) : null}

        <ul style={fieldListStyle} data-testid="field-materials-receipts">
          {(receipts.data?.results ?? []).map((receipt) => (
            <ReceiptCard
              key={receipt.id}
              receipt={receipt}
              canReceive={canReceive}
              busy={busy}
              open={openReceipt === receipt.id}
              draft={draft}
              onToggle={() =>
                setOpenReceipt((current) => (current === receipt.id ? "" : receipt.id))
              }
              onLineChange={setLine}
              onReceive={onReceive}
              onInspect={onInspect}
              onPost={onPost}
            />
          ))}
        </ul>
      </FieldListSection>
    </>
  );
}

// =============================================================================
// Ҷузъҳои дохилӣ
// =============================================================================

interface ReceiptCardProps {
  receipt: GoodsReceipt;
  canReceive: boolean;
  busy: boolean;
  open: boolean;
  draft: InspectDraft;
  onToggle: () => void;
  onLineChange: (lineId: string, patch: Partial<InspectDraftLine>) => void;
  onReceive: (receipt: GoodsReceipt, requireInspection: boolean) => void;
  onInspect: (receipt: GoodsReceipt) => void;
  onPost: (receipt: GoodsReceipt) => void;
}

function ReceiptCard({
  receipt,
  canReceive,
  busy,
  open,
  draft,
  onToggle,
  onLineChange,
  onReceive,
  onInspect,
  onPost,
}: ReceiptCardProps) {
  const { t, locale } = useLocale();
  const [requireInspection, setRequireInspection] = useState(true);

  const draftError = useMemo(
    () => inspectDraftError(receipt.lines, draft),
    [draft, receipt.lines]
  );

  const showReceive = canReceive && RECEIVE_FROM.has(receipt.status);
  const showInspect = canReceive && INSPECT_FROM.has(receipt.status);
  const showPost = canReceive && POST_FROM.has(receipt.status);
  const canAttach = canReceive && !ATTACH_BLOCKED_FROM.has(receipt.status);

  const tone = RECEIPT_TONES[receipt.status] ?? "neutral";

  return (
    <li style={{ ...fieldCardStyle, ...fieldStripeStyle(tone), display: "grid", gap: 10 }}>
      <div style={fieldRowStyle}>
        <strong style={{ fontSize: 16, minWidth: 0, overflowWrap: "anywhere" }}>
          {receipt.number}
        </strong>
        <FieldBadge
          tone={tone}
          label={translate(locale, `warehouse.receiptStatus.${receipt.status}`)}
        />
      </div>

      <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
        {t("field.materials.lines")}: {receipt.lines.length}
      </span>

      {showReceive ? (
        <>
          <label
            className="bhfl-touch"
            style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15, fontWeight: 500 }}
          >
            <input
              type="checkbox"
              className="bhfl-touch"
              checked={requireInspection}
              onChange={(event) => setRequireInspection(event.target.checked)}
            />
            {t("field.materials.requireInspection")}
          </label>
          <button
            type="button"
            className="bhfl-btn bhfl-btn-primary"
            disabled={busy}
            onClick={() => onReceive(receipt, requireInspection)}
          >
            <IconCheck size={18} />
            <span>{t("field.materials.actionReceive")}</span>
          </button>
        </>
      ) : null}

      {showInspect ? (
        <button type="button" className="bhfl-btn" aria-expanded={open} onClick={onToggle}>
          <IconInspection size={18} />
          <span>{t("field.materials.actionInspect")}</span>
        </button>
      ) : null}

      {showInspect && open ? (
        <div
          className="bhfl-divider"
          style={{ display: "grid", gap: 12 }}
          data-testid="field-materials-inspect"
        >
          <p style={{ margin: 0, fontSize: 13, color: fieldColors.textMuted }}>
            {t("field.materials.inspectIntro")}
          </p>
          <p style={{ margin: 0, fontSize: 12, color: fieldColors.textMuted }}>
            {t("field.materials.materialUnnamed")}
          </p>

          {receipt.lines.map((line) => {
            const entry = draft[line.id] ?? { accepted: "", rejected: "", damaged: "" };
            const lineError = inspectLineError(line, entry);
            return (
              <fieldset
                key={line.id}
                style={{ border: 0, margin: 0, padding: 0, display: "grid", gap: 8 }}
              >
                <legend
                  style={{
                    fontSize: 14,
                    fontWeight: 600,
                    padding: 0,
                    marginBottom: 4,
                    color: fieldColors.textStrong,
                  }}
                >
                  {t("field.materials.material")}: {fieldShortId(line.material)} ·{" "}
                  {t("field.materials.received")}: {fieldQuantity(line.quantity_received)}
                </legend>

                <NumberField
                  label={t("field.materials.accepted")}
                  value={entry.accepted}
                  onChange={(value) => onLineChange(line.id, { accepted: value })}
                />
                <NumberField
                  label={t("field.materials.rejected")}
                  value={entry.rejected}
                  onChange={(value) => onLineChange(line.id, { rejected: value })}
                />
                <NumberField
                  label={t("field.materials.damaged")}
                  value={entry.damaged}
                  onChange={(value) => onLineChange(line.id, { damaged: value })}
                />

                {lineError !== null ? (
                  <p
                    role="alert"
                    style={{ margin: 0, fontSize: 13, fontWeight: 600, color: fieldColors.danger }}
                  >
                    {t(
                      lineError === "tooBig"
                        ? "field.materials.sumTooBig"
                        : "field.materials.negative"
                    )}
                  </p>
                ) : null}
              </fieldset>
            );
          })}

          <button
            type="button"
            className="bhfl-btn bhfl-btn-primary"
            data-testid="field-materials-inspect-submit"
            disabled={busy || draftError !== null}
            onClick={() => onInspect(receipt)}
          >
            {t("field.materials.actionInspect")}
          </button>
        </div>
      ) : null}

      {showPost ? (
        <button
          type="button"
          className="bhfl-btn"
          disabled={busy}
          onClick={() => onPost(receipt)}
        >
          {t("field.materials.actionPost")}
        </button>
      ) : null}

      {canAttach ? <ReceiptPhotos receiptId={receipt.id} /> : null}
    </li>
  );
}

/**
 * Аксҳои ЯК ҳуҷҷати қабул.
 *
 * *** ЧАРО КОМПОНЕНТИ ҶУДО ***
 * Қадами сеюм (`completeAttachment`) `expected_version`-и ХУДИ ЗАМИМАро мехоҳад
 * — на версияи ҳуҷҷат. Он рақам танҳо дар ҷавоби қадами ЯКУМ меояд ва то
 * қадами сеюм бояд нигоҳ дошта шавад. `useRef` дар компоненти ҷудо ҳамон корро
 * мекунад ва рӯйхати ҳуҷҷатҳо бе харитаи глобалӣ мемонад (ҳамон нақшаи
 * `ProgressEvidencePicker`).
 */
function ReceiptPhotos({ receiptId }: { receiptId: string }) {
  const { t } = useLocale();
  const { client } = useAuth();
  const online = useOnline();
  const versions = useRef(new Map<string, number>());

  const uploader = useMemo<FieldPhotoUploader>(
    () => ({
      async begin(input) {
        const response = await client.warehouse.goodsReceipts.requestAttachmentUpload(
          receiptId,
          {
            filename: input.filename,
            content_type: input.contentType,
            size: input.size,
            // `goods` навъи ПЕШФАРЗи backend аст ва маҳз ҳамон чизест, ки
            // анбордор мегирад: худи мол. `damage` қарори ҷудост ва аз ин
            // экран ҳанӯз дода намешавад — сохтани интихобкунандаи навъ дар
            // назди мошин як ламси зиёдатӣ мебуд.
            attachment_kind: "goods",
          }
        );
        const upload = readFieldPresignedUpload(response.upload);
        if (upload === null) throw new Error("presigned upload is missing a url");
        versions.current.set(response.attachment.id, response.attachment.row_version);
        return { attachmentId: response.attachment.id, upload };
      },
      async complete(attachmentId) {
        const version = versions.current.get(attachmentId);
        if (version === undefined) throw new Error("attachment version was lost between steps");
        await client.warehouse.goodsReceipts.completeAttachment(
          receiptId,
          attachmentId,
          version
        );
      },
    }),
    [client, receiptId]
  );

  return (
    <div
      data-testid="field-materials-photos"
      className="bhfl-divider"
      style={{ display: "grid", gap: 6 }}
    >
      <strong style={{ fontSize: 14 }}>{t("field.materials.photos")}</strong>
      <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
        {online ? t("field.materials.photosHint") : t("field.materials.photosOffline")}
      </span>
      <FieldPhotoPicker uploader={uploader} online={online} />
    </div>
  );
}

interface NumberFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

/**
 * Майдони рақамӣ бо клавиатураи ДАҲӢ.
 *
 * `inputMode="decimal"` дар телефон клавиатураи рақамиро мекушояд, вале худи
 * `type` матнӣ мемонад: `type="number"` дар Android ҳарфи «,»-ро (маҳз ҳамон
 * ҷудокунандаи даҳии маҳаллӣ) хомӯшона мепартояд ва майдон холӣ мешавад.
 */
function NumberField({ label, value, onChange }: NumberFieldProps) {
  return (
    <label style={{ display: "grid", gap: 6 }}>
      <span className="bhfl-label" style={{ marginBottom: 0 }}>{label}</span>
      <input
        className="bhfl-input"
        type="text"
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
