"use client";

// Саҳифаи як банди объект.
//
// *** ЧОР ДАРХОСТ ВА ЧАРО МАҲЗ ЧОР ***
//   1. `GET /reservations/{id}/`            — худи банд;
//   2. `GET /reservations/{id}/allowed-actions/` — тугмаҳо ВА `is_expired`-и
//      сервер (ҳисоби мӯҳлат ба он такя мекунад);
//   3. `GET /units/{id}/`                   — ҳолат ва нархи ҶОРИИ объект, то
//      корбар бубинад, ки объект баъди банд тағйир ёфт ё не;
//   4. `GET /crm/contacts/{id}/`            — номи муштарӣ.
//
// Дархостҳои 3 ва 4 маҳз барои он лозиманд, ки `ReservationSerializer` танҳо
// FK-и хом медиҳад: на номи контакт, на рақами объект ва на ҳолати ҷории он.
// Рӯйхат ин майдонҳоро дорад, тафсилот — не.
//
// *** МӮҲЛАТ ***
// Countdown танҳо намоишӣ аст. Ҳақиқат `allowed.is_expired` аст. Вақте ҳисоби
// маҳаллӣ ба сифр мерасад, саҳифа `allowed-actions`-ро аз нав мепурсад ва
// СЕРВЕР мегӯяд, ки воқеан чӣ шуд.

import { useCallback, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type {
  ContactRef,
  ReservationAllowedActions,
  ReservationDetail,
  UnitDetail,
} from "@buildhub/types";
import {
  RESERVATION_DEPOSIT_STATUS_ENUM,
  RESERVATION_STATUS_ENUM,
  RESERVATION_TYPE_ENUM,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  CrmCurrency,
  CrmDateTime,
  CrmErrorState,
  CrmLoadingState,
  CrmPageHeader,
  CrmStatusBadge,
  crmColors,
  panelStyle,
} from "../../../../features/crm/shared/components";
import {
  CrmPermissionGuard,
  CrmVersionConflictDialog,
} from "../../../../features/crm/shared/stateful";
import {
  isForbiddenError,
  isNotFoundError,
  useCrmError,
} from "../../../../features/crm/shared/errors";
import {
  useCrmDictionaries,
  useCrmQuery,
  useCrmRealtimeEvent,
} from "../../../../features/crm/shared/hooks";
import {
  RESERVATIONS_HREF,
  RESERVATION_VIEW,
  ReservationActions,
  ReservationCountdown,
  ReservationHistory,
  contactHref,
  leadHref,
  opportunityHref,
  unitHref,
  // Ҳолати объект аз луғати Phase 2 меояд, на аз enum-ҳои CRM — ниг.
  // `features/crm/reservations/labels.ts`.
  unitStatusLabel as unitStatusText,
} from "../../../../features/crm/reservations";

export default function ReservationDetailPage() {
  return (
    <CrmPermissionGuard permission={RESERVATION_VIEW}>
      <ReservationDetailView />
    </CrmPermissionGuard>
  );
}

/** Сегменти динамикӣ метавонад массив бошад — аввалин қимат гирифта мешавад. */
function firstParam(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value === undefined || value === "" ? null : value;
}

function ReservationDetailView() {
  const { t, locale } = useLocale();
  const { client } = useAuth();
  const { message } = useCrmError();
  const { label } = useCrmDictionaries();

  const params = useParams();
  const reservationId = firstParam(params.reservationId);

  /** Ҳар амали муваффақ ин рақамро зиёд мекунад -> `allowed-actions` ва таърих нав мешаванд. */
  const [refreshToken, setRefreshToken] = useState(0);
  const [staleError, setStaleError] = useState<unknown>(null);

  const reservationQuery = useCrmQuery<ReservationDetail>(
    () => {
      if (reservationId === null) return Promise.reject(new Error("reservation id is missing"));
      return client.crm.reservations.get(reservationId);
    },
    { enabled: reservationId !== null, deps: [reservationId] }
  );

  const allowedQuery = useCrmQuery<ReservationAllowedActions>(
    () => {
      if (reservationId === null) return Promise.reject(new Error("reservation id is missing"));
      return client.crm.reservations.allowedActions(reservationId);
    },
    // `keepPreviousData` — то ҷавоби нав тугмаҳо ҷои худро нигоҳ медоранд.
    { enabled: reservationId !== null, deps: [reservationId, refreshToken], keepPreviousData: true }
  );

  const reservation = reservationQuery.data;
  const unitId = reservation === null ? null : reservation.unit;
  const contactId = reservation === null ? null : reservation.contact;

  const unitQuery = useCrmQuery<UnitDetail>(
    () => {
      if (unitId === null) return Promise.reject(new Error("unit id is missing"));
      return client.getUnit(unitId);
    },
    { enabled: unitId !== null, deps: [unitId, refreshToken] }
  );

  const contactQuery = useCrmQuery<ContactRef>(
    () => {
      if (contactId === null) return Promise.reject(new Error("contact id is missing"));
      return client.crm.reservations.contact(contactId);
    },
    { enabled: contactId !== null, deps: [contactId] }
  );

  const bumpRefresh = useCallback(() => setRefreshToken((token) => token + 1), []);

  // Банд ва объект метавонанд аз ҷониби корбари дигар ё аз ҷониби кори
  // худкори «мӯҳлат гузашт» тағйир ёбанд. Рӯйдоди realtime `allowed-actions`,
  // ҳолати объект ва таърихро аз нав мегирад — бе он корбар тугмаеро мезад,
  // ки сервер аллакай рад мекунад.
  useCrmRealtimeEvent("reservation.", (event) => {
    const raw = event.payload.reservation_id ?? event.payload.id;
    if (typeof raw === "string" && raw !== reservationId) return;
    bumpRefresh();
  });
  useCrmRealtimeEvent("unit.", (event) => {
    if (unitId === null) return;
    const raw = event.payload.unit_id ?? event.payload.id;
    if (typeof raw === "string" && raw === unitId) bumpRefresh();
  });

  const setReservation = reservationQuery.setData;
  const onUpdated = useCallback(
    (next: ReservationDetail) => {
      setReservation(next);
      bumpRefresh();
    },
    [bumpRefresh, setReservation]
  );

  const reloadAll = useCallback(() => {
    reservationQuery.reload();
    bumpRefresh();
    setStaleError(null);
  }, [bumpRefresh, reservationQuery]);

  // --- ҳолатҳои саҳифа ---
  if (reservationId === null) {
    return <CrmErrorState variant="notFound" action={<BackLink label={t("crm.reservations.backToList")} />} />;
  }

  if (reservationQuery.error !== null) {
    const error = reservationQuery.error;
    const variant = isNotFoundError(error) ? "notFound" : isForbiddenError(error) ? "forbidden" : "error";
    return (
      <CrmErrorState
        variant={variant}
        message={message(error)}
        onRetry={variant === "error" ? reservationQuery.reload : undefined}
        action={<BackLink label={t("crm.reservations.backToList")} />}
      />
    );
  }

  if (reservation === null) return <CrmLoadingState variant="panel" rows={6} />;

  const allowed = allowedQuery.data;
  const unit = unitQuery.data;

  // Объект баъди банд тағйир ёфт? Snapshot версияи объектро дар лаҳзаи банд
  // нигоҳ медорад — муқоисаи он бо версияи ҶОРӢ ягона роҳи боэътимоди ин
  // савол аст (нархи баробар ҳам маънои «чизе тағйир наёфт» надорад).
  const snapshotUnitVersion =
    reservation.price_snapshot.unit_row_version ?? reservation.expected_unit_version;
  const unitChanged =
    unit !== null && snapshotUnitVersion !== null && snapshotUnitVersion !== undefined
      ? unit.row_version !== snapshotUnitVersion
      : false;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CrmPageHeader
        title={
          reservation.reservation_number === ""
            ? t("crm.reservations.detailFallbackTitle")
            : reservation.reservation_number
        }
        backHref={RESERVATIONS_HREF}
        backLabel={t("crm.reservations.backToList")}
        badges={
          <>
            <CrmStatusBadge
              code={reservation.status}
              label={label(RESERVATION_STATUS_ENUM, reservation.status)}
            />
            <CrmStatusBadge
              withDot={false}
              tone="neutral"
              code={reservation.reservation_type}
              label={label(RESERVATION_TYPE_ENUM, reservation.reservation_type)}
            />
          </>
        }
        actions={
          <ReservationActions
            reservation={reservation}
            allowed={allowed}
            loading={allowedQuery.loading}
            unitRowVersion={unit === null ? null : unit.row_version}
            onUpdated={onUpdated}
            onStale={setStaleError}
          />
        }
        meta={
          <span className="row" style={{ gap: 12, fontSize: 12 }}>
            <span className="muted">
              {t("crm.common.createdAt")}: <CrmDateTime value={reservation.created_at} />
            </span>
            <span className="muted">
              {t("crm.common.updatedAt")}: <CrmDateTime value={reservation.updated_at} />
            </span>
            <span className="muted">
              {t("crm.reservations.field.rowVersion")}: {reservation.row_version}
            </span>
          </span>
        }
      />

      {allowedQuery.error !== null ? (
        <CrmErrorState compact message={message(allowedQuery.error)} onRetry={bumpRefresh} />
      ) : null}

      {/* --- мӯҳлат --- */}
      <section className="stack" style={{ ...panelStyle, gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("crm.reservations.section.timing")}</h2>
        <ReservationCountdown
          expiresAt={reservation.hold_expires_at}
          serverExpired={allowed === null ? null : allowed.is_expired}
          onLocalExpiry={bumpRefresh}
        />
        <dl className="stack" style={{ gap: 6, margin: 0, fontSize: 14 }}>
          <Field label={t("crm.reservations.field.holdStartedAt")}>
            <CrmDateTime value={reservation.hold_started_at} mode="datetime" />
          </Field>
          <Field label={t("crm.reservations.field.confirmedAt")}>
            <CrmDateTime value={reservation.confirmed_at} mode="datetime" />
          </Field>
          <Field label={t("crm.reservations.field.cancelledAt")}>
            <CrmDateTime value={reservation.cancelled_at} mode="datetime" />
          </Field>
          <Field label={t("crm.reservations.field.expiredAt")}>
            <CrmDateTime value={reservation.expired_at} mode="datetime" />
          </Field>
          <Field label={t("crm.reservations.field.releasedAt")}>
            <CrmDateTime value={reservation.released_at} mode="datetime" />
          </Field>
        </dl>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("crm.reservations.note.serverTimeAuthority")}
        </p>
      </section>

      {/* --- муштарӣ --- */}
      <section className="stack" style={{ ...panelStyle, gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("crm.reservations.section.customer")}</h2>
        <dl className="stack" style={{ gap: 6, margin: 0, fontSize: 14 }}>
          <Field label={t("crm.reservations.column.contact")}>
            {contactQuery.error !== null ? (
              <span className="muted">{message(contactQuery.error)}</span>
            ) : contactQuery.data === null ? (
              <span className="muted">{t("crm.common.loading")}</span>
            ) : (
              <Link href={contactHref(contactQuery.data.id)} className="crm-focusable">
                {contactQuery.data.display_name}
              </Link>
            )}
          </Field>
          <Field label={t("crm.reservations.field.lead")}>
            {reservation.lead === null ? (
              <span className="muted">{t("crm.common.none")}</span>
            ) : (
              <Link href={leadHref(reservation.lead)} className="crm-focusable">
                {reservation.lead}
              </Link>
            )}
          </Field>
          <Field label={t("crm.reservations.field.opportunity")}>
            {reservation.opportunity === null ? (
              <span className="muted">{t("crm.common.none")}</span>
            ) : (
              <Link href={opportunityHref(reservation.opportunity)} className="crm-focusable">
                {reservation.opportunity}
              </Link>
            )}
          </Field>
          <Field label={t("crm.reservations.field.agent")}>
            {reservation.assigned_to === null ? (
              <span className="muted">{t("crm.common.notSet")}</span>
            ) : (
              <span>{reservation.assigned_to}</span>
            )}
          </Field>
        </dl>
      </section>

      {/* --- объект --- */}
      <section className="stack" style={{ ...panelStyle, gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("crm.reservations.section.unit")}</h2>

        {unitQuery.error !== null ? (
          <CrmErrorState compact message={message(unitQuery.error)} onRetry={unitQuery.reload} />
        ) : null}

        <dl className="stack" style={{ gap: 6, margin: 0, fontSize: 14 }}>
          <Field label={t("crm.reservations.column.unit")}>
            <Link href={unitHref(reservation.unit)} className="crm-focusable">
              {unit === null ? t("crm.reservations.action.openUnit") : unit.number || unit.label}
            </Link>
          </Field>
          <Field label={t("crm.reservations.field.unitCurrentStatus")}>
            {unit === null ? (
              <span className="muted">{t("crm.common.loading")}</span>
            ) : (
              <CrmStatusBadge code={unit.status} label={unitStatusText(locale, t, unit.status)} />
            )}
          </Field>
          <Field label={t("crm.reservations.field.expectedUnitVersion")}>
            <span>
              {reservation.expected_unit_version === null
                ? t("crm.common.notSet")
                : reservation.expected_unit_version}
            </span>
          </Field>
        </dl>

        {unitChanged ? (
          <p
            role="status"
            data-testid="unit-changed-warning"
            style={{ margin: 0, fontSize: 13, color: crmColors.danger }}
          >
            {t("crm.reservations.note.unitChangedSinceHold")}
          </p>
        ) : null}
      </section>

      {/* --- нархи қайдшуда --- */}
      <section className="stack" style={{ ...panelStyle, gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("crm.reservations.section.price")}</h2>
        <dl className="stack" style={{ gap: 6, margin: 0, fontSize: 14 }}>
          <Field label={t("crm.reservations.field.basePrice")}>
            <CrmCurrency value={reservation.base_price_snapshot} currency={reservation.currency} />
          </Field>
          <Field label={t("crm.reservations.field.discount")}>
            <CrmCurrency value={reservation.discount_snapshot} currency={reservation.currency} />
          </Field>
          <Field label={t("crm.reservations.field.finalPrice")}>
            <CrmCurrency
              bold
              value={reservation.final_price_snapshot}
              currency={reservation.currency}
            />
          </Field>
          <Field label={t("crm.reservations.field.capturedAt")}>
            <CrmDateTime value={reservation.price_snapshot.captured_at ?? null} mode="datetime" />
          </Field>
        </dl>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("crm.reservations.note.priceSnapshotExplained")}
        </p>
      </section>

      {/* --- пешпардохт --- */}
      <section className="stack" style={{ ...panelStyle, gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("crm.reservations.section.deposit")}</h2>
        <dl className="stack" style={{ gap: 6, margin: 0, fontSize: 14 }}>
          <Field label={t("crm.reservations.field.depositRequired")}>
            <span>{reservation.deposit_required ? t("crm.common.yes") : t("crm.common.no")}</span>
          </Field>
          <Field label={t("crm.reservations.field.depositAmount")}>
            <CrmCurrency value={reservation.deposit_amount} currency={reservation.currency} />
          </Field>
          <Field label={t("crm.reservations.field.depositStatus")}>
            <span>{label(RESERVATION_DEPOSIT_STATUS_ENUM, reservation.deposit_status)}</span>
          </Field>
        </dl>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("crm.reservations.note.depositInfoOnly")}
        </p>
      </section>

      {/* --- эзоҳҳо --- */}
      <section className="stack" style={{ ...panelStyle, gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("crm.reservations.section.notes")}</h2>
        <dl className="stack" style={{ gap: 6, margin: 0, fontSize: 14 }}>
          <Field label={t("crm.reservations.field.customerComment")}>
            <span>
              {reservation.customer_comment === ""
                ? t("crm.common.none")
                : reservation.customer_comment}
            </span>
          </Field>
          <Field label={t("crm.reservations.field.internalNote")}>
            <span>
              {reservation.internal_note === "" ? t("crm.common.none") : reservation.internal_note}
            </span>
          </Field>
          <Field label={t("crm.reservations.field.reason")}>
            <span>{reservation.reason === "" ? t("crm.common.none") : reservation.reason}</span>
          </Field>
        </dl>
      </section>

      {/* --- таърих --- */}
      <section className="stack" style={{ ...panelStyle, gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("crm.reservations.section.history")}</h2>
        <ReservationHistory reservationId={reservation.id} refreshToken={refreshToken} />
      </section>

      <CrmVersionConflictDialog
        error={staleError}
        hint={t("crm.reservations.note.staleReservation")}
        onReload={reloadAll}
        onDismiss={() => setStaleError(null)}
      />
    </div>
  );
}

/** Як сатри «ном -> қимат» дар `<dl>`. */
function Field({ label: name, children }: { label: string; children: ReactNode }) {
  return (
    <div className="row" style={{ gap: 8, alignItems: "baseline" }}>
      <dt className="muted" style={{ minWidth: 190 }}>
        {name}
      </dt>
      <dd style={{ margin: 0 }}>{children}</dd>
    </div>
  );
}

function BackLink({ label }: { label: string }) {
  return (
    <Link href={RESERVATIONS_HREF} className="crm-focusable">
      {label}
    </Link>
  );
}
