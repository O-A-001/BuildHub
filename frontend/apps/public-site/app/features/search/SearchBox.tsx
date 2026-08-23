"use client";

// Майдони ҷустуҷӯ бо пешниҳодҳо ва таърихи маҳаллӣ.
//
// ДАСТРАСӢ (воқеан татбиқшуда, на «дар нақша»):
//   * намунаи `combobox` + `listbox` бо `aria-expanded`, `aria-controls`,
//     `aria-activedescendant`;
//   * клавиатура: ArrowDown/ArrowUp ҳаракат, Enter интихоб, Escape пӯшидан,
//     Tab рӯйхатро мебандад ва матни воридшударо нигоҳ медорад;
//   * рӯйхат бо муш низ кор мекунад ва ҳар банд тугмаи ВОҚЕӢ аст;
//   * матн ҳамеша аз луғат, ҳеҷ калиди хом.
//
// Пешниҳодҳо аз ҶАВОБИ backend меоянд (сарлавҳаи натиҷаҳои воқеӣ), таърих —
// аз `localStorage`-и ҳамин tenant. Ҳеҷ кадоме матни худи корбарро ба сервер
// намефиристад ва ҳеҷ кадоме HTML-и хом render намекунад.

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { IconClose } from "../../components/icons";
import { SEARCH } from "./messages";
import type { Translate } from "./format";
import type { SearchSuggestion } from "./types";

export interface SearchBoxProps {
  /** Матни ҷории URL (манбаи ҳақиқат). */
  value: string;
  /** Пешниҳодҳои backend барои пурсиши ҷорӣ. */
  suggestions: readonly SearchSuggestion[];
  /** Таърихи маҳаллӣ (танҳо вақте майдон холист нишон дода мешавад). */
  history: readonly string[];
  t: Translate;
  onSubmit: (value: string) => void;
  onRemoveHistory: (value: string) => void;
  onClearHistory: () => void;
}

interface Option {
  text: string;
  kind: "suggestion" | "history";
}

export function SearchBox({
  value,
  suggestions,
  history,
  t,
  onSubmit,
  onRemoveHistory,
  onClearHistory,
}: SearchBoxProps) {
  const [draft, setDraft] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listId = useId();

  // URL манбаи ҳақиқат аст: агар он берун иваз шавад (back/forward, ҳаволаи
  // пешниҳод), майдон ҳамон лаҳза бо он ҳамоҳанг мешавад.
  useEffect(() => {
    setDraft(value);
  }, [value]);

  const options = useMemo<Option[]>(() => {
    const rows: Option[] =
      draft.trim() === ""
        ? history.map((text) => ({ text, kind: "history" as const }))
        : suggestions.map((row) => ({ text: row.text, kind: "suggestion" as const }));
    const seen = new Set<string>();
    return rows.filter((row) => {
      const key = row.text.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [draft, history, suggestions]);

  const visible = open && options.length > 0;

  const choose = (text: string): void => {
    setDraft(text);
    setOpen(false);
    setActive(-1);
    onSubmit(text);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Escape") {
      setOpen(false);
      setActive(-1);
      return;
    }
    if (event.key === "Tab") {
      setOpen(false);
      setActive(-1);
      return;
    }
    if (!visible) {
      if (event.key === "ArrowDown" && options.length > 0) {
        event.preventDefault();
        setOpen(true);
        setActive(0);
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => (index + 1) % options.length);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => (index <= 0 ? options.length - 1 : index - 1));
      return;
    }
    if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      const option = options[active];
      if (option) choose(option.text);
    }
  };

  return (
    <div className="search-box">
      <form
        role="search"
        className="search-box-form"
        onSubmit={(event) => {
          event.preventDefault();
          setOpen(false);
          setActive(-1);
          onSubmit(draft);
        }}
      >
        <label className="pub-visually-hidden" htmlFor={`${listId}-input`}>
          {t(SEARCH.inputLabel)}
        </label>
        <input
          id={`${listId}-input`}
          ref={inputRef}
          type="search"
          className="search-box-input"
          role="combobox"
          autoComplete="off"
          aria-expanded={visible}
          aria-controls={`${listId}-list`}
          aria-autocomplete="list"
          aria-activedescendant={
            visible && active >= 0 ? `${listId}-option-${active}` : undefined
          }
          placeholder={t(SEARCH.inputPlaceholder)}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
        />
        {draft !== "" ? (
          <button
            type="button"
            className="search-box-clear"
            onClick={() => {
              setDraft("");
              setActive(-1);
              inputRef.current?.focus();
              onSubmit("");
            }}
          >
            {t(SEARCH.inputClear)}
          </button>
        ) : null}
        <button type="submit" className="pub-cta search-box-submit">
          {t(SEARCH.inputSubmit)}
        </button>
      </form>

      <p className="search-box-hint">{t(SEARCH.inputHint)}</p>

      {visible ? (
        <div className="search-box-popover">
          {draft.trim() === "" ? (
            <div className="search-box-popover-head">
              <span>{t(SEARCH.historyTitle)}</span>
              <button type="button" onClick={onClearHistory}>
                {t(SEARCH.historyClear)}
              </button>
            </div>
          ) : null}
          <ul
            id={`${listId}-list`}
            className="search-box-list"
            role="listbox"
            aria-label={t(SEARCH.a11ySuggestions)}
          >
            {options.map((option, index) => (
              <li
                key={`${option.kind}:${option.text}`}
                id={`${listId}-option-${index}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? "is-active" : undefined}
              >
                <button
                  type="button"
                  className="search-box-option"
                  // `onMouseDown` — вагарна blur-и input рӯйхатро пеш аз
                  // расидани `click` мебаст ва интихоб кор намекард.
                  onMouseDown={(event) => {
                    event.preventDefault();
                    choose(option.text);
                  }}
                >
                  {option.text}
                </button>
                {option.kind === "history" ? (
                  <button
                    type="button"
                    className="search-box-forget"
                    aria-label={`${t(SEARCH.historyRemove)}: ${option.text}`}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      onRemoveHistory(option.text);
                    }}
                  >
                    <IconClose size={16} />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
