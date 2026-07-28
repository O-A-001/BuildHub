"use client";

// Шакли гузоштани банди муваққатӣ (soft hold).
//
// ТАРТИБИ ҚАДАМҲО (аз талаботи домен):
//   тамос/deal -> объект -> дастрасии ҶОРИИ объект -> нархи ҷорӣ -> мӯҳлат ->
//   вақти тахминии анҷом -> эзоҳ -> версияи ОБЪЕКТ -> тасдиқ.
//
// *** ЧАРО МАЪЛУМОТИ ОБЪЕКТ АЗ НАВ ГИРИФТА МЕШАВАД ***
// Сатри рӯйхат метавонад чанд дақиқа кӯҳна бошад. Банд бо `expected_version`-и
// ОБЪЕКТ фиристода мешавад, ва агар он кӯҳна бошад, сервер 409 медиҳад. Бинобар
// ин пас аз интихоб `GET /units/{id}/` иҷро мешавад: корбар ҲОЛАТИ ҶОРӢ ва
// НАРХИ ҶОРИРО мебинад, ва маҳз ҳамон версия ба дархост меафтад.
//
// *** ВАҚТИ АНҶОМ ТАХМИНӢ АСТ ***
// Он аз соати ДАСТГОҲ ҳисоб мешавад ва ошкоро ҳамчун тахминӣ навишта мешавад.
// Мӯҳлати воқеиро сервер мегузорад (`hold_started_at + duration`), ва пас аз
// сохтани банд саҳифаи тафсилот рақами дурустро нишон медиҳад.
//
// *** SUBMIT-И ДУКАРАТА = ИХТИЛОФИ ВОҚЕӢ ***
// Ду дархости банд барои як объект дар сервер бо constraint-и база рад мешавад
// ва корбар 409 мегирад. Барои ҳамин `useCrmMutation` қулфи фаврӣ дорад ва
// тугма ҳангоми иҷро баста мешавад.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { isDecimalString } from "@buildhub/i18n";
import type {
  ContactRef,
  Paginated,
  ReservationDetail,
  ReservationHoldBody,
  UnitDetail,
  UnitListItem,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  CrmCurrency,
  CrmDateTime,
  CrmErrorState,
  CrmForm,
  CrmStatusBadge,
  crmColors,
  panelStyle,
  srOnly,
  useCrmSharedStyles,
} from "../../shared/components";
import { CrmVersionConflictDialog } from "../../shared/stateful";
import { NON_FIELD_KEY, isStaleVersionError, useCrmError } from "../../shared/errors";
import { useCrmMutation, useCrmQuery, useCrmRealtimeEvent } from "../../shared/hooks";
import { reservationHref } from "../constants";
import { reservationConflictInfo } from "../errors";
import { unitStatusLabel } from "../labels";
import { ReservationConflictNotice } from "./ReservationConflictNotice";
import { ReservationEntityPicker, type ReservationPickerOption } from "./ReservationEntityPicker";

/** Андозаи саҳифаи ҷустуҷӯ — рӯйхати кӯтоҳ зудтар хонда мешавад. */
const LOOKUP_PAGE_SIZE = 10;
const MS_PER_HOUR = 3_600_000;

export interface HoldFormProps {
  /** Контексти аз саҳифаи қаблӣ гирифташуда (query string). */
  initialUnitId: string | null;
  initialContactId: string | null;
  leadId: string | null;
  opportunityId: string | null;
  /** Манбаи вақт барои ҳисоби тахминии анҷом (дар тест детерминистӣ). */
  now?: () => number;
}

/** Хатоҳои валидатсияи МАҲАЛЛӢ; калид — номи майдони backend. */
type LocalErrorField = "contact" | "unit" | "duration_hours" | "deposit_amount";
type LocalErrors = Partial<Record<LocalErrorField, string>>;

export function HoldForm({
  initialUnitId,
  initialContactId,
  leadId,
  opportunityId,
  now = Date.now,
}: HoldFormProps) {
  const { t, locale } = useLocale();
  const { client } = useAuth();
  const { message, fieldErrors } = useCrmError();
  const router = useRouter();
  useCrmSharedStyles();

  // --- интихоб ---
  const [contactId, setContactId] = useState<string | null>(initialContactId);
  const [unitId, setUnitId] = useState<string | null>(initialUnitId);
  const [contactSearch, setContactSearch] = useState("");
  const [unitSearch, setUnitSearch] = useState("");

  // --- шартҳо ---
  const [durationHours, setDurationHours] = useState("");
  const [comment, setComment] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [depositRequired, setDepositRequired] = useState(false);
  const [depositAmount, setDepositAmount] = useState("");

  const [localErrors, setLocalErrors] = useState<LocalErrors>({});
  const [staleError, setStaleError] = useState<unknown>(null);
  /** Пас аз муваффақият огоҳии «нигоҳ нашуд» лозим нест. */
  const [submitted, setSubmitted] = useState(false);

  // --- ҷустуҷӯи тамос ---
  const contactOptionsQuery = useCrmQuery<Paginated<ContactRef>>(
    () =>
      client.crm.reservations.contactOptions({
        page_size: LOOKUP_PAGE_SIZE,
        ...(contactSearch === "" ? {} : { search: contactSearch }),
      }),
    { enabled: contactId === null, deps: [contactSearch, contactId] }
  );

  // --- тамоси интихобшуда (ном барои намоиш) ---
  const contactQuery = useCrmQuery<ContactRef>(
    () => {
      if (contactId === null) return Promise.reject(new Error("contact is not selected"));
      return client.crm.reservations.contact(contactId);
    },
    { enabled: contactId !== null, deps: [contactId] }
  );

  // --- ҷустуҷӯи объект ---
  const unitOptionsQuery = useCrmQuery<Paginated<UnitListItem>>(
    () =>
      client.listUnits({
        page_size: LOOKUP_PAGE_SIZE,
        ...(unitSearch === "" ? {} : { search: unitSearch }),
      }),
    { enabled: unitId === null, deps: [unitSearch, unitId] }
  );

  // --- ҳолат ва нархи ҶОРИИ объект (манбаи `expected_version`) ---
  const unitQuery = useCrmQuery<UnitDetail>(
    () => {
      if (unitId === null) return Promise.reject(new Error("unit is not selected"));
      return client.getUnit(unitId);
    },
    { enabled: unitId !== null, deps: [unitId] }
  );

  const unit = unitQuery.data;
  const reloadUnit = unitQuery.reload;

  // Объекти интихобшуда метавонад дар лаҳзаи пуркунии форма аз ҷониби каси
  // дигар тағйир ёбад (нарх, ҳолат, банди рақиб). Рӯйдоди realtime маълумотро
  // фавран нав мекунад, то корбар версияи кӯҳнаро нафиристад.
  useCrmRealtimeEvent("unit.", (event) => {
    if (unitId === null) return;
    const raw = event.payload.unit_id ?? event.payload.id;
    if (typeof raw === "string" && raw === unitId) reloadUnit();
  });

  // --- огоҳии тағйироти нигоҳ надошта ---
  const dirty =
    contactId !== null ||
    unitId !== null ||
    durationHours !== "" ||
    comment !== "" ||
    internalNote !== "" ||
    depositRequired ||
    depositAmount !== "";

  useEffect(() => {
    if (!dirty || submitted) return;
    const guard = (event: BeforeUnloadEvent): void => {
      // Браузерҳои муосир матни худро нишон медиҳанд; `preventDefault` ягона
      // роҳи расмии кушодани он диалог аст.
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty, submitted]);

  // --- фиристодан ---
  const mutation = useCrmMutation<[ReservationHoldBody], ReservationDetail>(
    (body) => client.crm.reservations.createHold(body),
    {
      onSuccess: (created) => {
        setSubmitted(true);
        router.push(reservationHref(created.id));
      },
      onStale: (error) => setStaleError(error),
    }
  );

  const serverErrors = fieldErrors(mutation.error);

  const submit = useCallback(() => {
    const errors: LocalErrors = {};

    if (contactId === null) errors.contact = t("crm.reservations.form.pickContactFirst");
    if (unitId === null) errors.unit = t("crm.reservations.form.pickUnitFirst");
    else if (unit === null) errors.unit = t("crm.reservations.form.unitNotLoaded");

    let hours: number | null = null;
    if (durationHours !== "") {
      const parsed = Number(durationHours);
      if (!Number.isInteger(parsed) || parsed < 1) {
        errors.duration_hours = t("crm.validation.mustBePositive");
      } else {
        hours = parsed;
      }
    }

    if (depositRequired && depositAmount !== "" && !isDecimalString(depositAmount)) {
      errors.deposit_amount = t("crm.validation.invalidDecimal");
    }

    setLocalErrors(errors);
    if (Object.keys(errors).length > 0) return;
    // Такрори санҷиш барои TypeScript: он аз `errors` хулоса бароварда
    // наметавонад, ки ин се қимат ҳатман пуранд.
    if (contactId === null || unitId === null || unit === null) return;

    const body: ReservationHoldBody = {
      // Версияи ОБЪЕКТ — на версияи банд: банд ҳанӯз вуҷуд надорад.
      expected_version: unit.row_version,
      unit: unitId,
      contact: contactId,
      comment,
      internal_note: internalNote,
      deposit_required: depositRequired,
      ...(leadId === null ? {} : { lead: leadId }),
      ...(opportunityId === null ? {} : { opportunity: opportunityId }),
      ...(hours === null ? {} : { duration_hours: hours }),
      ...(depositRequired && depositAmount !== "" ? { deposit_amount: depositAmount } : {}),
    };

    void mutation.mutate(body);
  }, [
    comment,
    contactId,
    depositAmount,
    depositRequired,
    durationHours,
    internalNote,
    leadId,
    mutation,
    opportunityId,
    t,
    unit,
    unitId,
  ]);

  // --- маълумот барои интихобкунандаҳо ---
  const contactOptions: ReservationPickerOption[] = (contactOptionsQuery.data?.results ?? []).map(
    (row) => ({ id: row.id, label: row.display_name })
  );

  const unitOptions: ReservationPickerOption[] = (unitOptionsQuery.data?.results ?? []).map(
    (row) => ({
      id: row.id,
      label: row.number === "" ? row.label : row.number,
      hint: row.label,
      badge: <CrmStatusBadge code={row.status} label={unitStatusLabel(locale, t, row.status)} />,
    })
  );

  // Агар номи сатр бор нашуда бошад, худи ID нишон дода мешавад ва сабаб дар
  // сатри дуюм мемонад. Матни абадии «боркунӣ...» корбарро гумроҳ мекард:
  // интихоб ВОҚЕАН гузошта шудааст ва дархост бо он меравад.
  const selectedContact: ReservationPickerOption | null =
    contactId === null
      ? null
      : contactQuery.data !== null
        ? { id: contactQuery.data.id, label: contactQuery.data.display_name }
        : contactQuery.error !== null
          ? { id: contactId, label: contactId, hint: message(contactQuery.error) }
          : { id: contactId, label: t("crm.common.loading") };

  const selectedUnit: ReservationPickerOption | null =
    unitId === null
      ? null
      : unit !== null
        ? {
            id: unit.id,
            label: unit.number === "" ? unit.label : unit.number,
            hint: unit.label,
            badge: (
              <CrmStatusBadge code={unit.status} label={unitStatusLabel(locale, t, unit.status)} />
            ),
          }
        : unitQuery.error !== null
          ? { id: unitId, label: unitId, hint: message(unitQuery.error) }
          : { id: unitId, label: t("crm.common.loading") };

  // Вақти тахминии анҷом — ТАНҲО намоишӣ (соати дастгоҳ).
  const estimatedEnd = useMemo(() => {
    if (durationHours === "") return null;
    const parsed = Number(durationHours);
    if (!Number.isInteger(parsed) || parsed < 1) return null;
    return new Date(now() + parsed * MS_PER_HOUR).toISOString();
  }, [durationHours, now]);

  const busy = mutation.loading;
  const conflictInfo = reservationConflictInfo(mutation.error);
  // Хатои ихтилоф ва хатои версия блоки ХУДРО доранд — паёми умумӣ такрор
  // намешавад, вагарна корбар ду огоҳии якхеларо мехонад ва қадами дурустро
  // намебинад.
  const showGenericError =
    mutation.error !== null && conflictInfo === null && !isStaleVersionError(mutation.error);

  const durationError = localErrors.duration_hours ?? serverErrors.duration_hours ?? null;
  const depositError = localErrors.deposit_amount ?? serverErrors.deposit_amount ?? null;
  const nonFieldError = serverErrors[NON_FIELD_KEY];

  return (
    <CrmForm
      className="stack"
      style={{ gap: 20 }}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {/* --- 1. муштарӣ --- */}
      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <ReservationEntityPicker
          testId="crm-hold-contact"
          label={t("crm.reservations.form.contact")}
          help={t("crm.reservations.form.contactHelp")}
          required
          value={selectedContact}
          onSelect={(option) => {
            setContactId(option.id);
            setLocalErrors((previous) => ({ ...previous, contact: undefined }));
          }}
          onClear={() => setContactId(null)}
          search={contactSearch}
          onSearchChange={setContactSearch}
          searchLabel={t("crm.reservations.form.contactSearch")}
          options={contactOptions}
          loading={contactOptionsQuery.loading}
          error={contactOptionsQuery.error === null ? null : message(contactOptionsQuery.error)}
          onRetry={contactOptionsQuery.reload}
          emptyLabel={t("crm.reservations.form.contactEmpty")}
          fieldError={localErrors.contact ?? serverErrors.contact ?? null}
          disabled={busy}
        />

        {leadId === null && opportunityId === null ? null : (
          <div className="stack" style={{ gap: 4, fontSize: 13 }}>
            {leadId === null ? null : (
              <p style={{ margin: 0 }}>
                <span className="muted">{t("crm.reservations.form.linkedLead")}: </span>
                <span>{leadId}</span>
              </p>
            )}
            {opportunityId === null ? null : (
              <p style={{ margin: 0 }}>
                <span className="muted">{t("crm.reservations.form.linkedOpportunity")}: </span>
                <span>{opportunityId}</span>
              </p>
            )}
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("crm.reservations.form.linkedHelp")}
            </p>
          </div>
        )}
      </section>

      {/* --- 2. объект + ҳолати ҶОРИИ он --- */}
      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <ReservationEntityPicker
          testId="crm-hold-unit"
          label={t("crm.reservations.form.unit")}
          help={t("crm.reservations.form.unitHelp")}
          required
          value={selectedUnit}
          onSelect={(option) => {
            setUnitId(option.id);
            setLocalErrors((previous) => ({ ...previous, unit: undefined }));
          }}
          onClear={() => setUnitId(null)}
          search={unitSearch}
          onSearchChange={setUnitSearch}
          searchLabel={t("crm.reservations.form.unitSearch")}
          options={unitOptions}
          loading={unitOptionsQuery.loading}
          error={unitOptionsQuery.error === null ? null : message(unitOptionsQuery.error)}
          onRetry={unitOptionsQuery.reload}
          emptyLabel={t("crm.reservations.form.unitEmpty")}
          fieldError={localErrors.unit ?? serverErrors.unit ?? null}
          disabled={busy}
        />

        {unitQuery.error !== null && unitId !== null ? (
          <CrmErrorState
            compact
            message={message(unitQuery.error)}
            onRetry={reloadUnit}
            retryLabel={t("crm.reservations.conflict.refreshUnit")}
          />
        ) : null}

        {unit === null ? null : (
          <div className="stack" data-testid="hold-unit-current" style={{ gap: 6, fontSize: 14 }}>
            <p className="row" style={{ gap: 8, margin: 0 }}>
              <span className="muted">{t("crm.reservations.form.unitStatus")}</span>
              <CrmStatusBadge code={unit.status} label={unitStatusLabel(locale, t, unit.status)} />
            </p>
            <p className="row" style={{ gap: 8, margin: 0 }}>
              <span className="muted">{t("crm.reservations.form.unitPrice")}</span>
              <CrmCurrency
                value={unit.final_price ?? unit.current_price}
                currency={unit.currency}
              />
            </p>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("crm.reservations.form.unitVersionHelp")}
            </p>
          </div>
        )}
      </section>

      {/* --- 3. мӯҳлат --- */}
      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        {/* Матни ёрирасон БЕРУН аз `<label>` мемонад ва тавассути
            `aria-describedby` мепайвандад: агар он дар дохили label мебуд, ба
            НОМИ дастраси майдон меафтод ва screen reader ҳар бор тамоми
            параграфро ба ҷои номи кӯтоҳ мехонд. */}
        <div className="stack" style={{ gap: 4 }}>
          <label htmlFor="hold-duration">{t("crm.reservations.form.duration")}</label>
          <input
            id="hold-duration"
            data-testid="crm-hold-duration_hours"
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            value={durationHours}
            disabled={busy}
            placeholder={t("crm.reservations.form.durationServerDefault")}
            aria-describedby="hold-duration-help"
            aria-invalid={durationError === null ? undefined : true}
            onChange={(event) => setDurationHours(event.target.value)}
          />
          <span id="hold-duration-help" className="muted" style={{ fontSize: 12 }}>
            {t("crm.reservations.form.durationHelp")}
          </span>
          {durationError === null ? null : (
            <span role="alert" style={{ fontSize: 12, color: crmColors.danger }}>
              {durationError}
            </span>
          )}
        </div>

        <div className="stack" style={{ gap: 4 }}>
          <span className="muted" style={{ fontSize: 13 }}>
            {t("crm.reservations.form.endsAt")}
          </span>
          <strong data-testid="hold-estimated-end">
            {estimatedEnd === null ? (
              t("crm.reservations.form.durationServerDefault")
            ) : (
              <CrmDateTime value={estimatedEnd} mode="datetime" />
            )}
          </strong>
          <span className="muted" style={{ fontSize: 12 }}>
            {t("crm.reservations.form.endsAtHelp")}
          </span>
        </div>
      </section>

      {/* --- 4. эзоҳ ва пешпардохт --- */}
      <section className="stack" style={{ ...panelStyle, gap: 12 }}>
        <div className="stack" style={{ gap: 4 }}>
          <label htmlFor="hold-comment">{t("crm.reservations.form.comment")}</label>
          <textarea
            id="hold-comment"
            data-testid="crm-hold-comment"
            value={comment}
            rows={3}
            maxLength={512}
            disabled={busy}
            aria-describedby="hold-comment-help"
            onChange={(event) => setComment(event.target.value)}
          />
          <span id="hold-comment-help" className="muted" style={{ fontSize: 12 }}>
            {t("crm.reservations.form.commentHelp")}
          </span>
        </div>

        <div className="stack" style={{ gap: 4 }}>
          <label htmlFor="hold-note">{t("crm.reservations.form.internalNote")}</label>
          <textarea
            id="hold-note"
            data-testid="crm-hold-internal_note"
            value={internalNote}
            rows={2}
            maxLength={512}
            disabled={busy}
            aria-describedby="hold-note-help"
            onChange={(event) => setInternalNote(event.target.value)}
          />
          <span id="hold-note-help" className="muted" style={{ fontSize: 12 }}>
            {t("crm.reservations.form.internalNoteHelp")}
          </span>
        </div>

        <label className="row" style={{ gap: 8 }}>
          <input
            type="checkbox"
            data-testid="crm-hold-deposit_required"
            checked={depositRequired}
            disabled={busy}
            style={{ width: 16, height: 16, minWidth: 16, padding: 0, margin: 0 }}
            onChange={(event) => setDepositRequired(event.target.checked)}
          />
          <span>{t("crm.reservations.form.depositRequired")}</span>
        </label>

        {depositRequired ? (
          <div className="stack" style={{ gap: 4 }}>
            <label htmlFor="hold-deposit">{t("crm.reservations.form.depositAmount")}</label>
            <input
              id="hold-deposit"
              data-testid="crm-hold-deposit_amount"
              type="text"
              inputMode="decimal"
              value={depositAmount}
              disabled={busy}
              aria-describedby="hold-deposit-help"
              aria-invalid={depositError === null ? undefined : true}
              onChange={(event) => setDepositAmount(event.target.value)}
            />
            <span id="hold-deposit-help" className="muted" style={{ fontSize: 12 }}>
              {t("crm.reservations.form.depositHelp")}
            </span>
            {depositError === null ? null : (
              <span role="alert" style={{ fontSize: 12, color: crmColors.danger }}>
                {depositError}
              </span>
            )}
          </div>
        ) : null}

        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("crm.reservations.note.depositInfoOnly")}
        </p>
      </section>

      {/* --- хатоҳо --- */}
      <ReservationConflictNotice
        error={mutation.error}
        onRetry={reloadUnit}
        retryLabel={t("crm.reservations.conflict.refreshUnit")}
      />

      {showGenericError ? (
        <CrmErrorState
          compact
          message={message(mutation.error)}
          details={nonFieldError === undefined ? undefined : <span>{nonFieldError}</span>}
        />
      ) : null}

      {/* --- фиристодан --- */}
      <div className="row" style={{ gap: 12 }}>
        <button
          type="submit"
          className="crm-focusable"
          data-testid="crm-action-create-hold"
          disabled={busy}
          style={{ fontWeight: 600, padding: "10px 16px" }}
        >
          {busy ? t("crm.reservations.form.submitting") : t("crm.reservations.form.submit")}
        </button>
        <span role="status" aria-live="polite" style={srOnly}>
          {busy ? t("crm.common.submitInProgress") : ""}
        </span>
        {busy ? (
          <span className="muted" style={{ fontSize: 12 }}>
            {t("crm.common.doubleSubmitWarning")}
          </span>
        ) : null}
      </div>

      <CrmVersionConflictDialog
        error={staleError}
        hasUnsavedChanges={dirty}
        hint={t("crm.reservations.conflict.unitStale")}
        onReload={() => {
          setStaleError(null);
          reloadUnit();
        }}
        onDismiss={() => setStaleError(null)}
      />
    </CrmForm>
  );
}

export default HoldForm;
