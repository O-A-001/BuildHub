"use client";

// Интихобкунандаҳои муштараки формаҳои фаъолият, ёддошт ва намоиш.
//
// *** ЧАРО НЕ `<select>`-и оддӣ ***
// Тамос, lead ва deal метавонанд ҳазорҳо сатр дошта бошанд. `<select>`-и пур
// маънои боркунии тамоми ҷадвалро дар ҳар кушоиши форма медод. Бинобар ин
// интихобкунанда бо ҶУСТУҶӮИ СЕРВЕРӢ кор мекунад: корбар ду ҳарф менависад,
// сервер то 20 сатр бармегардонад.
//
// *** ЧАРО ҶАВОБИ КӮҲНА ХАТАРНОК АСТ ***
// «А» -> «Ал» -> «Али»: се дархост дар парвоз. Агар ҷавоби «А» охирин ояд,
// рӯйхат ба матни воридшуда мувофиқ намемонад. `useCrmQuery` ҳам дархостро
// бекор мекунад ва ҳам ҷавоби кӯҳнаро рад мекунад — барои ҳамин ин ҷо ҳеҷ
// `fetch`-и дастӣ нест.
//
// *** ИҶОЗАТ ***
// Рӯйхати тамос/lead/deal иҷозати ХУДРО талаб мекунад (`crm_contact.view` ва
// ғ.). Агар корбар онро надошта бошад, дархост 403 медиҳад — интихобкунанда
// матни фаҳмо нишон медиҳад, на ҳолати «холӣ»-и норавшан.
//
// Ҳамаи матнҳо аз i18n; ҳеҷ сатри сахткодшуда.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import type { Membership, UUID } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { crmColors, srOnly } from "../shared/components/styles";
import { useCrmError } from "../shared/errors";
import { useCrmQuery } from "../shared/hooks";

// --- майдони форма -----------------------------------------------------------

export interface CrmFormFieldProps {
  /** `id`-и худи control — маҳз ба он `<label>` баста мешавад. */
  id: string;
  /**
   * Локатори устувори қарордоди CRM (`crm-<домен>-<майдони API>`).
   *
   * `id` барои ин кор намеояд: он аз `useId` меояд ва дар ҳар render метавонад
   * дигар шавад; label бошад тарҷумашаванда аст.
   */
  testId?: string;
  label: string;
  /** Матни ёрирасон — ҳамеша ба `aria-describedby` мепайвандад. */
  help?: string;
  required?: boolean;
  /** Хатои inline (маҳаллисозишуда); `null` = хато нест. */
  error?: string | null;
  /** Control — `render` `id`-ҳои дастрасиро мегирад. */
  children: (props: {
    id: string;
    "aria-describedby": string | undefined;
    "aria-invalid": true | undefined;
    "aria-required": true | undefined;
    "data-testid": string | undefined;
  }) => ReactNode;
  style?: CSSProperties;
}

/**
 * Ҷуфти «label + control» бо ҳимояи ПУРРАи дастрасӣ.
 *
 * *** ЧАРО НЕ `LabeledField`-и `components/unit/ui` ***
 * Он компонент ҷуфти сода аст ва `aria-describedby`, `aria-invalid` ва
 * `role="alert"`-ро НАМЕГУЗОРАД. Барои ФИЛТР ин кофист (ва маҳз он ҷо
 * `LabeledField` истифода мешавад), вале барои ФОРМА не: талаботи саҳифа
 * «валидатсияи inline + хатои сервер дар худи майдон»-ро мехоҳад, ва бе ин се
 * атрибут screen reader хаторо умуман эълон намекунад. Ин UI kit-и дуюм нест —
 * як ҷузъи мушаххас барои як эҳтиёҷи мушаххас.
 */
export function CrmFormField({
  id,
  testId,
  label,
  help,
  required = false,
  error = null,
  children,
  style,
}: CrmFormFieldProps) {
  const { t } = useLocale();
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = [help ? helpId : null, error !== null ? errorId : null]
    .filter((item): item is string => item !== null)
    .join(" ");

  return (
    <div className="stack" style={{ gap: 4, minWidth: 200, flex: "1 1 200px", ...style }}>
      <label htmlFor={id} style={{ fontSize: 12, color: crmColors.textMuted }}>
        {label}
        {required ? (
          <>
            <span aria-hidden="true"> *</span>
            <span style={srOnly}>{t("crm.common.required")}</span>
          </>
        ) : null}
      </label>
      {children({
        id,
        "aria-describedby": describedBy === "" ? undefined : describedBy,
        "aria-invalid": error !== null ? true : undefined,
        "aria-required": required ? true : undefined,
        "data-testid": testId,
      })}
      {help ? (
        <span id={helpId} className="muted" style={{ fontSize: 11 }}>
          {help}
        </span>
      ) : null}
      {error !== null ? (
        <span id={errorId} role="alert" style={{ fontSize: 12, color: crmColors.danger }}>
          {error}
        </span>
      ) : null}
    </div>
  );
}

/** Як варианти интихоб. */
export interface CrmRefOption {
  id: UUID;
  /** Матни намоиш — АЛЛАКАЙ тайёр (аз майдони намоишии сервер). */
  label: string;
  /** Сатри дуюм: ҳолат, навъ ё лоиҳа. */
  hint?: string;
}

/** Ҳадди аққали ҳарфҳо, ки дархост оғоз шавад. */
const MIN_SEARCH_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 300;

export interface CrmRefPickerProps {
  id: string;
  /**
   * Локатори устувори қарордоди CRM.
   *
   * Интихобкунанда `<select>` нест (ҷустуҷӯи серверӣ), бинобар ин локатор ба
   * майдони ҶУСТУҶӮ мебандад ва ҳар вариант `<testId>-option-<id>` мегирад.
   */
  testId?: string;
  label: string;
  help?: string;
  required?: boolean;
  value: CrmRefOption | null;
  onChange: (option: CrmRefOption | null) => void;
  /** Дархости ҷустуҷӯ; `signal` бекоркуниро мегузаронад. */
  load: (search: string, signal: AbortSignal) => Promise<CrmRefOption[]>;
  disabled?: boolean;
  /** Хатои сервер барои ҳамин майдон (аллакай маҳаллисозишуда). */
  error?: string | null;
  style?: CSSProperties;
}

export function CrmRefPicker({
  id,
  testId,
  label,
  help,
  required = false,
  value,
  onChange,
  load,
  disabled = false,
  error = null,
  style,
}: CrmRefPickerProps) {
  const { t } = useLocale();
  const { message } = useCrmError();

  const listId = `${id}-listbox`;
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;

  const [draft, setDraft] = useState("");
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  // Таъхир: бе он ҳар зарбаи клавиша як дархост мефиристод.
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setTerm(draft.trim()), SEARCH_DEBOUNCE_MS);
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, [draft]);

  const enabled = !disabled && value === null && term.length >= MIN_SEARCH_LENGTH;

  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  const query = useCrmQuery<CrmRefOption[]>((signal) => loadRef.current(term, signal), {
    enabled,
    deps: [term],
  });

  const options = useMemo(() => query.data ?? [], [query.data]);

  useEffect(() => {
    setActive(0);
  }, [options]);

  const choose = useCallback(
    (option: CrmRefOption) => {
      onChange(option);
      setOpen(false);
      setDraft("");
      setTerm("");
    },
    [onChange]
  );

  const clear = useCallback(() => {
    onChange(null);
    setDraft("");
    setTerm("");
    setOpen(false);
  }, [onChange]);

  const describedBy = [help ? helpId : null, error !== null ? errorId : null]
    .filter((item): item is string => item !== null)
    .join(" ");

  // --- ҳолати «интихоб шудааст» ---
  if (value !== null) {
    return (
      <div
        className="stack"
        data-testid={testId === undefined ? undefined : `${testId}-selected`}
        style={{ gap: 4, minWidth: 220, flex: "1 1 220px", ...style }}
      >
        <span style={{ fontSize: 12, color: crmColors.textMuted }}>
          {label}
          {required ? <span aria-hidden="true"> *</span> : null}
        </span>
        <div
          className="row"
          style={{
            gap: 8,
            alignItems: "center",
            border: `1px solid ${crmColors.border}`,
            borderRadius: 8,
            padding: "6px 10px",
            background: crmColors.surfaceMuted,
          }}
        >
          <span style={{ fontWeight: 600, minWidth: 0, overflowWrap: "anywhere" }}>
            {value.label}
          </span>
          {value.hint ? (
            <span className="muted" style={{ fontSize: 12 }}>
              {value.hint}
            </span>
          ) : null}
          <button
            type="button"
            className="crm-focusable"
            onClick={clear}
            disabled={disabled}
            style={{ marginLeft: "auto" }}
          >
            {t("crm.activities.picker.clear")}
          </button>
        </div>
        {help ? (
          <span id={helpId} className="muted" style={{ fontSize: 11 }}>
            {help}
          </span>
        ) : null}
      </div>
    );
  }

  // --- ҳолати «ҷустуҷӯ» ---
  return (
    <div className="stack" style={{ gap: 4, minWidth: 220, flex: "1 1 220px", ...style }}>
      <label htmlFor={id} style={{ fontSize: 12, color: crmColors.textMuted }}>
        {label}
        {required ? (
          <>
            <span aria-hidden="true"> *</span>
            <span style={srOnly}>{t("crm.common.required")}</span>
          </>
        ) : null}
      </label>

      <input
        id={id}
        data-testid={testId}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={open && options.length > 0}
        aria-controls={listId}
        aria-describedby={describedBy === "" ? undefined : describedBy}
        aria-invalid={error !== null ? true : undefined}
        aria-required={required || undefined}
        value={draft}
        disabled={disabled}
        placeholder={t("crm.activities.picker.search")}
        onChange={(event) => {
          setDraft(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setActive((index) => Math.min(index + 1, Math.max(0, options.length - 1)));
            return;
          }
          if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => Math.max(index - 1, 0));
            return;
          }
          if (event.key === "Enter") {
            const option = options[active];
            if (open && option !== undefined) {
              event.preventDefault();
              choose(option);
            }
            return;
          }
          if (event.key === "Escape") setOpen(false);
        }}
      />

      {help ? (
        <span id={helpId} className="muted" style={{ fontSize: 11 }}>
          {help}
        </span>
      ) : null}

      {error !== null ? (
        <span id={errorId} role="alert" style={{ fontSize: 12, color: crmColors.danger }}>
          {error}
        </span>
      ) : null}

      <span role="status" aria-live="polite" style={srOnly}>
        {query.loading ? t("crm.common.loading") : ""}
      </span>

      {query.error !== null && query.error !== undefined ? (
        <span style={{ fontSize: 12, color: crmColors.danger }}>
          {t("crm.activities.picker.unavailable")} {message(query.error)}
        </span>
      ) : null}

      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          style={{
            listStyle: "none",
            margin: 0,
            padding: 4,
            border: `1px solid ${crmColors.border}`,
            borderRadius: 8,
            background: crmColors.surface,
            maxHeight: 220,
            overflowY: "auto",
          }}
        >
          {term.length < MIN_SEARCH_LENGTH ? (
            <li className="muted" style={{ padding: "6px 8px", fontSize: 12 }}>
              {t("crm.activities.picker.searchHint")}
            </li>
          ) : null}

          {term.length >= MIN_SEARCH_LENGTH && !query.loading && options.length === 0 ? (
            <li className="muted" style={{ padding: "6px 8px", fontSize: 12 }}>
              {t("crm.activities.picker.noResults")}
            </li>
          ) : null}

          {options.map((option, index) => (
            <li key={option.id}>
              <button
                type="button"
                role="option"
                data-testid={testId === undefined ? undefined : `${testId}-option-${option.id}`}
                aria-selected={index === active}
                className="crm-menu-item crm-focusable"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  border: 0,
                  borderRadius: 6,
                  background: index === active ? crmColors.surfaceMuted : "transparent",
                  padding: "6px 8px",
                  font: "inherit",
                  cursor: "pointer",
                }}
              >
                <span style={{ fontWeight: 600 }}>{option.label}</span>
                {option.hint ? (
                  <span className="muted" style={{ display: "block", fontSize: 12 }}>
                    {option.hint}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

// --- интихоби корбар ---------------------------------------------------------

/** Ширкат -> ваъдаи рӯйхати аъзоён (як дархост дар як сессия). */
const membershipCache = new Map<string, Promise<Membership[]>>();

/** Танҳо барои тест ва барои иваз кардани ширкат. */
export function clearCrmMembershipCache(companyId?: string | null): void {
  if (companyId === undefined || companyId === null) membershipCache.clear();
  else membershipCache.delete(companyId);
}

export interface CrmUserSelectProps {
  id: string;
  /** Локатори устувори қарордоди CRM (`crm-<домен>-<майдони API>`). */
  testId?: string;
  label: string;
  help?: string;
  /** `""` = «ҳама» ё «бе иҷрокунанда» — вобаста ба `emptyLabel`. */
  value: string;
  onChange: (value: string) => void;
  emptyLabel: string;
  disabled?: boolean;
  error?: string | null;
  style?: CSSProperties;
}

/**
 * Интихоби корбари ширкат (иҷрокунанда, агент).
 *
 * Манбаъ — `GET /memberships/` (Phase 1). Рӯйхат хурд аст (даҳҳо сатр), бинобар
 * ин `<select>`-и оддӣ кофист ва ҷустуҷӯи серверӣ лозим нест.
 *
 * Агар иҷозати дидани аъзоён набошад, рӯйхат холӣ мемонад ва майдон бо матни
 * фаҳмо ғайрифаъол мешавад — форма ба ҳар ҳол кор мекунад, зеро иҷрокунанда
 * ихтиёрист.
 */
export function CrmUserSelect({
  id,
  testId,
  label,
  help,
  value,
  onChange,
  emptyLabel,
  disabled = false,
  error = null,
  style,
}: CrmUserSelectProps) {
  const { t } = useLocale();
  const { client, companyId } = useAuth();

  const [members, setMembers] = useState<Membership[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (companyId === null || companyId === "") return;
    let alive = true;
    const cached = membershipCache.get(companyId);
    const promise =
      cached ??
      client
        .memberships({ page_size: 200 })
        .then((page) => page.results)
        .catch((raised: unknown) => {
          membershipCache.delete(companyId);
          throw raised;
        });
    membershipCache.set(companyId, promise);
    promise.then(
      (rows) => {
        if (alive) setMembers(rows);
      },
      () => {
        if (alive) setFailed(true);
      }
    );
    return () => {
      alive = false;
    };
  }, [client, companyId]);

  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = [help ? helpId : null, error !== null ? errorId : null]
    .filter((item): item is string => item !== null)
    .join(" ");

  const sorted = useMemo(
    () =>
      members
        .slice()
        .sort((a, b) => a.user.full_name.localeCompare(b.user.full_name)),
    [members]
  );

  return (
    <div className="stack" style={{ gap: 4, minWidth: 200, flex: "1 1 200px", ...style }}>
      <label htmlFor={id} style={{ fontSize: 12, color: crmColors.textMuted }}>
        {label}
      </label>
      <select
        id={id}
        data-testid={testId}
        value={value}
        disabled={disabled || failed}
        aria-describedby={describedBy === "" ? undefined : describedBy}
        aria-invalid={error !== null ? true : undefined}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{emptyLabel}</option>
        {sorted.map((member) => (
          <option key={member.id} value={member.user.id}>
            {member.user.full_name === "" ? member.user.email : member.user.full_name}
          </option>
        ))}
      </select>
      {help ? (
        <span id={helpId} className="muted" style={{ fontSize: 11 }}>
          {help}
        </span>
      ) : null}
      {failed ? (
        <span className="muted" style={{ fontSize: 11 }}>
          {t("crm.activities.picker.unavailable")}
        </span>
      ) : null}
      {error !== null ? (
        <span id={errorId} role="alert" style={{ fontSize: 12, color: crmColors.danger }}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
