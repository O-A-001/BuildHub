"use client";

// Амалҳои банд: тасдиқ, дарозкунӣ, бекоркунӣ, озодкунӣ.
//
// *** ҲЕҶ ШАРТИ ҲОЛАТ ДАР ИН ФАЙЛ НЕСТ ***
// Ин ҷо ягон сатри намуди «агар status === "active" бошад, тасдиқро нишон
// деҳ» вуҷуд надорад ва набояд пайдо шавад. Рӯйхати тугмаҳо аз
// `GET /reservations/{id}/allowed-actions/` меояд: сервер ҳолат, мӯҳлат ва
// иҷозати корбарро ҳамзамон ба ҳисоб мегирад. Ҳар нусхаи маҳаллии ин мантиқ
// дер ё зуд аз сервер қафо мемонад.
//
// *** ЧАРО `CrmAllowedActions`-и МУШТАРАК ИСТИФОДА НАМЕШАВАД ***
// Он компонент худаш `allowed-actions`-ро мегирад. Вале саҳифаи банд аз ҲАМОН
// ҷавоб як майдони дигарро низ лозим дорад — `is_expired`, ки СЕРВЕР ҳисоб
// мекунад ва ҳисоби мӯҳлат ба он такя мекунад. Агар компонент дархости худро
// мефиристод, як endpoint ду бор пурсида мешуд ва ду ҷавоб метавонистанд
// ФАРҚ кунанд (мӯҳлат маҳз дар ҳамон фосила мегузашт). Барои ҳамин саҳифа ЯК
// дархост мефиристад ва натиҷаро ба ҳама ҷо мефиристонад.
//
// `requires_reason` низ аз ҳамон ҷавоб меояд: барои `cancel`/`release` сабаб
// ҳатмист (сервер сатри холиро рад мекунад), барои `confirm`/`extend` не.
// Форма ин парчамро ХОНДА, майдонро ҳатмӣ мекунад — на аз рӯи номи амал.
//
// ҲИМОЯИ SUBMIT-И ДУКАРАТА: `useCrmMutation` қулфи фавриро дар `ref` дорад,
// ва диалог ҳангоми иҷро ҳамаи тугмаҳояшро мебандад. Такрори `confirm` дар
// backend идемпотент аст, вале такрори `extend` мӯҳлатро ДУ баробар дароз
// мекард — маҳз барои ҳамин қулф ин ҷо ҳатмист.

import { useCallback, useState } from "react";
import type { CSSProperties } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { useAuth } from "@buildhub/auth";
import type { ReservationAllowedActions, ReservationDetail } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import { CrmConfirmDialog, crmColors } from "../../shared/components";
import { isStaleVersionError, useCrmError } from "../../shared/errors";
import { useCrmMutation } from "../../shared/hooks";
import {
  ACTION_CANCEL,
  ACTION_CONFIRM,
  ACTION_CONVERT_TO_CONTRACT,
  ACTION_EXTEND,
  ACTION_RELEASE,
} from "../constants";
import { reservationConflictInfo } from "../errors";
import { ReservationConflictNotice } from "./ReservationConflictNotice";

/** Тавсифи НАМОИШИИ як амал — матн, оҳанг ва матни диалог. */
interface ActionPresentation {
  labelKey: string;
  titleKey: string;
  messageKey: string;
  danger: boolean;
}

/**
 * Харитаи «коди амал -> матн».
 *
 * Ин қоидаи бизнес НЕСТ: он намегӯяд, ки амал КАЙ дастрас аст, балки танҳо
 * чӣ гуна номида шавад ва диалоги он чӣ гӯяд.
 */
const PRESENTATION: Readonly<Record<string, ActionPresentation>> = {
  [ACTION_CONFIRM]: {
    labelKey: "crm.reservations.action.confirm",
    titleKey: "crm.reservations.dialog.confirmTitle",
    messageKey: "crm.reservations.dialog.confirmMessage",
    danger: false,
  },
  [ACTION_EXTEND]: {
    labelKey: "crm.reservations.action.extend",
    titleKey: "crm.reservations.dialog.extendTitle",
    messageKey: "crm.reservations.dialog.extendMessage",
    danger: false,
  },
  [ACTION_CONVERT_TO_CONTRACT]: {
    labelKey: "crm.reservations.action.convert",
    titleKey: "crm.reservations.dialog.convertTitle",
    messageKey: "crm.reservations.dialog.convertMessage",
    danger: false,
  },
  [ACTION_CANCEL]: {
    labelKey: "crm.reservations.action.cancel",
    titleKey: "crm.reservations.dialog.cancelTitle",
    messageKey: "crm.reservations.dialog.cancelMessage",
    danger: true,
  },
  [ACTION_RELEASE]: {
    labelKey: "crm.reservations.action.release",
    titleKey: "crm.reservations.dialog.releaseTitle",
    messageKey: "crm.reservations.dialog.releaseMessage",
    danger: true,
  },
};

/** Тартиби намоиш: аз амали созанда ба амали бебозгашт. */
const ACTION_ORDER: readonly string[] = [
  ACTION_CONFIRM,
  ACTION_CONVERT_TO_CONTRACT,
  ACTION_EXTEND,
  ACTION_CANCEL,
  ACTION_RELEASE,
];

/** Амали кушодашуда ва он чизе, ки сервер дар бораи он гуфт. */
interface PendingAction {
  action: string;
  requiresReason: boolean;
}

export interface ReservationActionsProps {
  reservation: ReservationDetail;
  /** Ҷавоби `allowed-actions`; `null` = ҳанӯз бор нашуд. */
  allowed: ReservationAllowedActions | null;
  loading: boolean;
  /**
   * `row_version`-и ҶОРИИ объект.
   *
   * Ҳангоми тасдиқ ҳамчун `expected_unit_version` фиристода мешавад — қулфи
   * дуюм, ки кафолат медиҳад: нархи ба шартнома мераванда баъди дидани корбар
   * тағйир наёфтааст. `null` -> қулфи дуюм фиристода намешавад (маълумоти
   * объект бор нашуд).
   */
  unitRowVersion: number | null;
  /** Сатри навшуда аз ҷавоби сервер. */
  onUpdated: (next: ReservationDetail) => void;
  /** 409 `stale_version` — волид диалоги ихтилофро мекушояд. */
  onStale: (error: unknown) => void;
  style?: CSSProperties;
}

export function ReservationActions({
  reservation,
  allowed,
  loading,
  unitRowVersion,
  onUpdated,
  onStale,
  style,
}: ReservationActionsProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message, fieldErrors } = useCrmError();

  const [pending, setPending] = useState<PendingAction | null>(null);
  const [reason, setReason] = useState("");
  const [hours, setHours] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const close = useCallback(() => {
    setPending(null);
    setReason("");
    setHours("");
    setLocalError(null);
  }, []);

  const mutation = useCrmMutation<[string, string, string], ReservationDetail>(
    (action, reasonText, hoursText) => {
      // Версияи тоза бартарӣ дорад: `allowed-actions` пас аз ҳар амал аз нав
      // хонда мешавад ва аз сатри кэшшуда навтар аст.
      const expected = allowed?.row_version ?? reservation.row_version;
      const api = client.crm.reservations;

      if (action === ACTION_CONFIRM) {
        return api.confirm(reservation.id, {
          expected_version: expected,
          reason: reasonText,
          // Қулфи дуюм танҳо он гоҳ, ки версияи объектро воқеан медонем.
          ...(unitRowVersion === null ? {} : { expected_unit_version: unitRowVersion }),
        });
      }
      if (action === ACTION_EXTEND) {
        return api.extend(reservation.id, {
          expected_version: expected,
          hours: Number(hoursText),
          reason: reasonText,
        });
      }
      if (action === ACTION_CANCEL) {
        return api.cancel(reservation.id, { expected_version: expected, reason: reasonText });
      }
      if (action === ACTION_RELEASE) {
        return api.release(reservation.id, { expected_version: expected, reason: reasonText });
      }
      if (action === ACTION_CONVERT_TO_CONTRACT) {
        // *** ЧАРО ҲЕҶ МАЙДОНИ ИЛОВАГӢ ФИРИСТОДА НАМЕШАВАД ***
        // Нарх, асъор ва муштарӣ ҳама аз худи банди тасдиқшуда гирифта
        // мешаванд. Маҳз ҳамин такрори дастии вуруд буд, ки P0-1 онро
        // бартараф мекунад — форма набояд онҳоро аз нав пурсад.
        return api
          .convertToContract(reservation.id, { expected_version: expected })
          .then((result) => result.reservation);
      }
      // Ба ин ҷо расидан маънои камбудии код дорад: рӯйхати тугмаҳо баста аст.
      return Promise.reject(new Error(`Амали номаълуми банд: ${action}`));
    },
    {
      onSuccess: (next) => {
        onUpdated(next);
        close();
      },
      onStale: (error) => onStale(error),
    }
  );

  const open = (action: string): void => {
    setReason("");
    setHours("");
    setLocalError(null);
    mutation.reset();
    setPending({
      action,
      // Талаботи сабаб аз СЕРВЕР меояд, на аз номи амал.
      requiresReason:
        allowed?.allowed_actions.find((item) => item.action === action)?.requires_reason ?? false,
    });
  };

  // --- шартнома бе профили муштарӣ -----------------------------------------
  // Сервер табдилро бо 404 `customer_not_found` рад мекунад, агар барои
  // контакт профили муштарӣ ҳанӯз сохта нашуда бошад. Дар UI ин пештар ба
  // «Сатр ёфт нашуд»-и умумӣ меафтод ва корбар роҳи ҳалро намедид (чени
  // зинда). Ин ҷо профил дар ҷояш сохта, табдил такрор мешавад.
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const customerMissing =
    mutation.error instanceof ApiClientError && mutation.error.code === "customer_not_found";

  const createCustomerAndRetry = useCallback(async () => {
    setCreatingCustomer(true);
    try {
      await client.customerPortal.staff.customers.create({ contact: reservation.contact });
    } catch {
      // Мусобиқа (профил дар айни замон сохта шуд) ё хатои дигар — такрори
      // табдил ҳақиқатро аз сервер мегирад ва ҳамон ҷо нишон медиҳад.
    } finally {
      setCreatingCustomer(false);
    }
    void mutation.mutate(ACTION_CONVERT_TO_CONTRACT, reason.trim(), hours);
  }, [client, hours, mutation, reason, reservation.contact]);

  const submit = useCallback(() => {
    if (pending === null) return;

    const trimmedReason = reason.trim();
    if (pending.requiresReason && trimmedReason === "") {
      setLocalError(t("crm.validation.reasonRequired"));
      return;
    }

    if (pending.action === ACTION_EXTEND) {
      const parsed = Number(hours);
      if (!Number.isInteger(parsed) || parsed < 1) {
        setLocalError(t("crm.validation.mustBePositive"));
        return;
      }
    }

    setLocalError(null);
    void mutation.mutate(pending.action, trimmedReason, hours);
  }, [hours, mutation, pending, reason, t]);

  // Ҳангоми боркунӣ ҳамаи номзадҳо ғайрифаъол нишон дода мешаванд: ҷои холӣ
  // баъди ҷавоб «мепарид» ва корбар ба тугмаи дигар мезад.
  const visible = allowed === null ? ACTION_ORDER : ACTION_ORDER.filter((action) => allowed.actions.includes(action));

  const view = pending === null ? undefined : PRESENTATION[pending.action];
  const serverFieldErrors = fieldErrors(mutation.error);
  const reasonError = localError ?? serverFieldErrors.reason ?? null;
  const conflict = reservationConflictInfo(mutation.error);
  // Ихтилофи домен блоки худро дорад, ва ихтилофи версия диалоги алоҳидаи
  // волидро мекушояд — такрори ҳамон матн дар сатри хато танҳо садоро зиёд
  // мекард ва қадами дурустро пинҳон медошт.
  const dialogError =
    mutation.error === null || conflict !== null || isStaleVersionError(mutation.error)
      ? null
      : message(mutation.error);

  return (
    <div className="stack" style={{ gap: 8, ...style }}>
      {visible.length === 0 && !loading ? (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("crm.permissions.actionUnavailable")}
        </p>
      ) : (
        <div
          className="row"
          role="group"
          aria-label={t("crm.common.actions")}
          aria-busy={loading}
          style={{ gap: 8 }}
        >
          {visible.map((action) => {
            const presentation = PRESENTATION[action];
            if (presentation === undefined) return null;
            return (
              <button
                key={action}
                type="button"
                className="crm-focusable"
                // ҲАМОН қарордоди `CrmAllowedActions`: коди амали backend, на
                // матни тарҷумашаванда. Ин панел танҳо аз он сабаб ҷудост, ки
                // ҷавоби `allowed-actions`-ро саҳифа ЯК бор мехонад.
                data-testid={`crm-action-${action}`}
                disabled={allowed === null || loading || mutation.loading}
                onClick={() => open(action)}
                style={{
                  padding: "8px 12px",
                  fontWeight: 600,
                  color: presentation.danger ? crmColors.danger : crmColors.text,
                  borderColor: presentation.danger ? crmColors.danger : crmColors.border,
                }}
              >
                {t(presentation.labelKey)}
              </button>
            );
          })}
        </div>
      )}

      <CrmConfirmDialog
        open={pending !== null}
        title={view === undefined ? t("crm.common.confirm") : t(view.titleKey)}
        message={view === undefined ? undefined : t(view.messageKey)}
        danger={view?.danger ?? false}
        pending={mutation.loading}
        error={dialogError}
        confirmLabel={view === undefined ? t("crm.common.confirm") : t(view.labelKey)}
        // Тугмаи «бекор»-и диалог набояд бо амали «бекор кардани банд» омехта
        // шавад: як пахши хато мӯҳлати муштариро несту нобуд мекунад. Барои
        // ҳамин матни он «пӯшидан» аст, на «бекор кардан».
        cancelLabel={t("crm.common.close")}
        onConfirm={submit}
        onCancel={close}
        // Ҳангоми иҷрои дархост пахши тасодуфии Esc набояд корбарро дар
        // номуайянӣ гузорад.
        dismissible={!mutation.loading}
      >
        <div className="stack" style={{ gap: 12 }}>
          {pending?.action === ACTION_CONFIRM ? (
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("crm.reservations.dialog.confirmPriceLock")}
            </p>
          ) : null}

          {/* Матни ёрирасон БЕРУН аз `<label>` мемонад ва тавассути
              `aria-describedby` мепайвандад: дар дохили label он ба НОМИ
              дастраси майдон меафтод ва screen reader ба ҷои номи кӯтоҳ
              тамоми параграфро мехонд. */}
          {pending?.action === ACTION_EXTEND ? (
            <div className="stack" style={{ gap: 4 }}>
              <label htmlFor="reservation-extend-hours">
                {t("crm.reservations.dialog.extendHours")}{" "}
                <span aria-hidden="true" style={{ color: crmColors.danger }}>
                  *
                </span>
              </label>
              <input
                id="reservation-extend-hours"
                data-testid="crm-reservation-hours"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={hours}
                required
                disabled={mutation.loading}
                aria-describedby="reservation-extend-help"
                onChange={(event) => setHours(event.target.value)}
              />
              <span id="reservation-extend-help" className="muted" style={{ fontSize: 12 }}>
                {t("crm.reservations.dialog.extendHoursHelp")}
              </span>
            </div>
          ) : null}

          {pending === null ? null : (
            <div className="stack" style={{ gap: 4 }}>
              <label htmlFor="reservation-reason">
                {t("crm.reservations.dialog.reason")}{" "}
                {pending.requiresReason ? (
                  <span aria-hidden="true" style={{ color: crmColors.danger }}>
                    *
                  </span>
                ) : null}
              </label>
              <textarea
                id="reservation-reason"
                data-testid="crm-reservation-reason"
                value={reason}
                rows={3}
                maxLength={255}
                required={pending.requiresReason}
                disabled={mutation.loading}
                aria-invalid={reasonError === null ? undefined : true}
                aria-describedby="reservation-reason-help"
                onChange={(event) => setReason(event.target.value)}
              />
              <span id="reservation-reason-help" className="muted" style={{ fontSize: 12 }}>
                {pending.requiresReason
                  ? t("crm.reservations.dialog.reasonHelp")
                  : `${t("crm.common.optional")} — ${t("crm.reservations.dialog.reasonOptional")}`}
              </span>
              {reasonError === null ? null : (
                <span role="alert" style={{ fontSize: 12, color: crmColors.danger }}>
                  {reasonError}
                </span>
              )}
            </div>
          )}

          <ReservationConflictNotice error={mutation.error} />

          {pending?.action === ACTION_CONVERT_TO_CONTRACT && customerMissing ? (
            <div className="stack" style={{ gap: 6 }}>
              <span className="muted" style={{ fontSize: 12 }}>
                {t("crm.reservations.dialog.customerMissingHint")}
              </span>
              <button
                type="button"
                className="bh-btn crm-focusable"
                data-variant="secondary"
                data-testid="crm-reservation-create-customer"
                disabled={mutation.loading || creatingCustomer}
                onClick={() => void createCustomerAndRetry()}
              >
                {creatingCustomer
                  ? t("crm.common.saving")
                  : t("crm.reservations.dialog.createCustomerRetry")}
              </button>
            </div>
          ) : null}
        </div>
      </CrmConfirmDialog>
    </div>
  );
}

export default ReservationActions;
