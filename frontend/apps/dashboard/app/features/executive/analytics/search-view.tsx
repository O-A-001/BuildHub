"use client";

// Ҷустуҷӯи умумии Маркази назорат (§87, §90, §135).
//
// *** ЧАРО ИН ФАЙЛ АЗ `../overview` ҲЕҶ ЧИЗ ВОРИД НАМЕКУНАД ***
// `overview/chrome.tsx` ҳамин компонентро дар subnav render мекунад. Агар мо
// аз он ҷо чизе мегирифтем, ҳалқаи модулҳо пайдо мешуд ва дар jsdom
// `undefined`-и хомӯш медод. Вобастагиҳо ТАНҲО ба `../shared` мераванд.
//
// *** DEBOUNCE ҲАТМИСТ ***
// Ҳар зарбаи клавиатура як дархост ба нӯҳ ҷадвали база мебурд. 300ms
// ҳадди ақали қарордоди лоиҳа аст.
//
// *** НАВЪИ МАНЪШУДА УМУМАН НАМЕОЯД ***
// Сервер танҳо навъҳои иҷозатдодашударо мепурсад ва `types`/`counts`-и ҷавоб
// маҳз онҳоро доранд. UI рӯи `response.types` мегардад, на рӯи рӯйхати
// собит — вагарна сарлавҳаи «Кормандон» бо рӯйхати холӣ пайдо мешуд ва
// худи он маълумот мебуд.

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  EXECUTIVE_SEARCH_MIN_TERM_LENGTH,
  type ExecutiveSearchResponse,
  type ExecutiveSearchResult,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ExecutiveLoadingState,
  controlStyle,
  executiveColors,
  panelStyle,
  srOnly,
  useExecutiveError,
} from "../shared";

/** Таъхири ҳатмии қарордод (§90). */
export const EXECUTIVE_SEARCH_DEBOUNCE_MS = 300;

/** Номи навъ; навъи ношинос ба «Номаълум» меафтад, на ба коди хом (§127). */
function typeLabel(t: (key: string) => string, type: string): string {
  const key = `executive.search.type.${type}`;
  const text = t(key);
  return text === key ? t("executive.common.unknown") : text;
}

/**
 * Матни воридшуда бо таъхир.
 *
 * Таймер дар ҳар тағйир аз нав сар мешавад; ҳангоми unmount тоза мешавад —
 * вагарна `setState`-и баъд аз unmount дар тест огоҳии React медод.
 */
function useDebounced(value: string, delay: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [delay, value]);
  return debounced;
}

export interface ExecutiveSearchProps {
  /** Ҳадди натиҷа барои ҳар навъ; сервер онро ба 5 маҳдуд мекунад. */
  limit?: number;
}

export function ExecutiveSearch({ limit }: ExecutiveSearchProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  const errors = useExecutiveError();

  const inputId = useId();
  const [term, setTerm] = useState("");
  const [data, setData] = useState<ExecutiveSearchResponse | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);

  const debounced = useDebounced(term, EXECUTIVE_SEARCH_DEBOUNCE_MS);
  const seqRef = useRef(0);

  const tooShort = debounced.trim().length < EXECUTIVE_SEARCH_MIN_TERM_LENGTH;

  useEffect(() => {
    if (tooShort) {
      seqRef.current += 1;
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }

    const seq = (seqRef.current += 1);
    setLoading(true);
    setError(null);

    client.executive.search
      .search(limit === undefined ? { q: debounced } : { q: debounced, limit })
      .then(
        (result) => {
          if (seqRef.current !== seq) return;
          setData(result);
          setLoading(false);
        },
        (raised: unknown) => {
          if (seqRef.current !== seq) return;
          setError(raised);
          setLoading(false);
        }
      );
  }, [client, debounced, limit, tooShort]);

  // Гурӯҳбандӣ АЗ РӮИ `types`-и ҷавоб: тартиб ҳамон тартиби сервер мемонад ва
  // навъи бе натиҷа сарлавҳаи холӣ намегирад.
  const groups = useMemo(() => {
    if (data === null) return [];
    const buckets = new Map<string, ExecutiveSearchResult[]>();
    for (const item of data.results) {
      const list = buckets.get(item.type);
      if (list === undefined) buckets.set(item.type, [item]);
      else list.push(item);
    }
    return data.types
      .map((type) => ({ type, items: buckets.get(type) ?? [] }))
      .filter((group) => group.items.length > 0);
  }, [data]);

  return (
    <section
      className="stack"
      data-testid="executive-search"
      aria-label={t("executive.search.label")}
      style={{ gap: 8, minWidth: 240 }}
    >
      {/* Матн танҳо барои screen reader: навори subnav ҷои ном надорад, вале
          майдони бе ном барои клавиатура ва овозхон дастнорас мемонад. */}
      <label htmlFor={inputId} style={srOnly}>
        {t("executive.search.label")}
      </label>
      <input
        id={inputId}
        type="search"
        value={term}
        placeholder={t("executive.search.placeholder")}
        aria-describedby={`${inputId}-hint`}
        onChange={(event) => setTerm(event.target.value)}
        style={{ ...controlStyle(false), maxWidth: 320 }}
      />
      <span id={`${inputId}-hint`} className="muted" style={{ fontSize: 11 }}>
        {t("executive.search.hint")}
      </span>

      {loading ? <ExecutiveLoadingState variant="inline" label={t("executive.search.searching")} /> : null}

      {error !== null && error !== undefined ? (
        <p role="alert" style={{ margin: 0, fontSize: 12, color: executiveColors.danger }}>
          {errors.message(error)}
        </p>
      ) : null}

      {data === null || loading ? null : (
        <div
          role="region"
          aria-label={t("executive.search.results")}
          data-testid="executive-search-results"
          className="stack"
          style={{ ...panelStyle, gap: 10, padding: 12, maxWidth: 420 }}
        >
          <p className="muted" style={{ margin: 0, fontSize: 11 }}>
            {`${t("executive.search.count")}: ${data.count}`}
          </p>

          {groups.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13 }}>{t("executive.search.noResults")}</p>
          ) : null}

          {groups.map((group) => (
            <div key={group.type} className="stack" style={{ gap: 4 }}>
              <h3
                style={{
                  margin: 0,
                  fontSize: 11,
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  color: executiveColors.textMuted,
                }}
              >
                {typeLabel(t, group.type)}
              </h3>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {group.items.map((item) => (
                  <li key={`${item.type}-${item.id}`} style={{ padding: "2px 0" }}>
                    {/* §132: роҳи холӣ истиноди мурда намесозад. */}
                    {item.url === "" ? (
                      <span style={{ fontSize: 13 }}>{item.label}</span>
                    ) : (
                      <Link
                        href={item.url}
                        className="bhx-focusable"
                        data-search-type={item.type}
                        style={{ fontSize: 13 }}
                      >
                        {item.label}
                      </Link>
                    )}
                    {item.sublabel === "" ? null : (
                      <span className="muted" style={{ fontSize: 11, marginInlineStart: 6 }}>
                        {item.sublabel}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {data.truncated ? (
            <p className="muted" style={{ margin: 0, fontSize: 11 }}>
              {t("executive.search.truncated")}
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
