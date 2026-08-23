"use client";

// Майдони ҷустуҷӯ бо таъхир (debounce).
//
// ЧАРО таъхир дар ҳамин ҷо: бе он ҳар зарбаи клавиша як дархости
// `?search=` мефиристод ва ҷавобҳо бо тартиби нодуруст меомаданд. Таъхир
// ҳолати ЧАШМӢ аст (матни воридшуда), на ҳолати домен — барои ҳамин он ба
// компоненти презентатсионӣ мувофиқ аст.
//
// `onChange` дар `ref` нигоҳ дошта мешавад: агар он ба вобастагии `useEffect`
// медаромад, ҳар render-и волид таймерро аз нав меандохт ва таъхир ҳеҷ гоҳ
// анҷом намеёфт.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { IconClose, IconSearch } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
// Аз худи модул, на аз barrel-и `./index` — вагарна даври воридот пайдо мешуд.
import { hydratedAttribute, useHydrated } from "./form-fields";
import { crmColors, srOnly, useCrmSharedStyles } from "./styles";

export interface CrmSearchInputProps {
  /** Қимати ҶОРИИ филтр (сарчашмаи ҳақиқат — URL/ҳолати саҳифа). */
  value: string;
  /** Баъди таъхир садо медиҳад. */
  onChange: (value: string) => void;
  /** Ҳангоми Enter — фавран, бе интизори таъхир. */
  onSubmit?: (value: string) => void;
  /** Матни placeholder; пешфарз — `crm.common.searchPlaceholder`. */
  placeholder?: string;
  /** Матни label (ноаён); пешфарз — `crm.common.search`. */
  label?: string;
  /** Label намоён бошад. */
  showLabel?: boolean;
  debounceMs?: number;
  disabled?: boolean;
  id?: string;
  style?: CSSProperties;
}

export function CrmSearchInput({
  value,
  onChange,
  onSubmit,
  placeholder,
  label,
  showLabel = false,
  debounceMs = 300,
  disabled = false,
  id,
  style,
}: CrmSearchInputProps) {
  const { t } = useLocale();
  const generatedId = useId();
  const inputId = id ?? `crm-search-${generatedId}`;

  const [draft, setDraft] = useState(value);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onChangeRef = useRef(onChange);
  /** Қимате, ки мо худамон ба боло фиристодем — то sync-и баръакс ҳалқа насозад. */
  const emittedRef = useRef(value);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (value === emittedRef.current) return;
    emittedRef.current = value;
    setDraft(value);
  }, [value]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  const emit = useCallback((next: string) => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (next === emittedRef.current) return;
    emittedRef.current = next;
    onChangeRef.current(next);
  }, []);

  const schedule = useCallback(
    (next: string) => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        emit(next);
      }, debounceMs);
    },
    [debounceMs, emit]
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    emit(draft);
    onSubmit?.(draft);
  };

  const clear = () => {
    setDraft("");
    emit("");
  };

  const labelText = label ?? t("crm.common.search");
  const hydrated = useHydrated();
  useCrmSharedStyles();

  return (
    <form
      role="search"
      // Майдони ҷустуҷӯ ҳам пеш аз hydration намоён ва пуршаванда аст, вале
      // `onChange` ҳанӯз нест: матни навишташуда ҳангоми пайвастшавии React бо
      // қимати `props` иваз мешуд ва бесадо гум мегардид.
      data-hydrated={hydratedAttribute(hydrated)}
      onSubmit={handleSubmit}
      style={{ display: "grid", gap: 6, minWidth: 200, flex: "1 1 220px", ...style }}
    >
      <label
        htmlFor={inputId}
        style={
          showLabel
            ? { fontSize: 13, fontWeight: 600, color: crmColors.textStrong, lineHeight: "18px" }
            : srOnly
        }
      >
        {labelText}
      </label>
      <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
        {/* Икон танҳо ороиш аст — маънои майдон аз `<label>` ва `role="search"` меояд. */}
        <span style={{ position: "relative", flex: "1 1 auto", minWidth: 0 }}>
          <span className="crm-search-icon">
            <IconSearch size={16} />
          </span>
          <input
            id={inputId}
            data-testid="crm-search"
            type="search"
            value={draft}
            disabled={disabled}
            placeholder={placeholder ?? t("crm.common.searchPlaceholder")}
            autoComplete="off"
            onChange={(event) => {
              setDraft(event.target.value);
              schedule(event.target.value);
            }}
            style={{ paddingLeft: 32 }}
          />
        </span>
        {draft === "" ? null : (
          <button
            type="button"
            className="bh-btn crm-focusable"
            data-variant="ghost"
            onClick={clear}
            disabled={disabled}
            style={{ whiteSpace: "nowrap", flex: "0 0 auto" }}
          >
            <IconClose size={14} />
            {t("crm.common.clear")}
          </button>
        )}
      </div>
    </form>
  );
}

export default CrmSearchInput;
