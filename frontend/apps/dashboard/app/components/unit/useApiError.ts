"use client";

// Коркарди ягонаи хатоҳои API барои ҳамаи саҳифаҳои модул.
// Ҳар паём тавассути `errorMessage` маҳаллисозӣ мешавад — матни сахткодшуда нест.

import { useCallback, useState } from "react";
import { ApiClientError } from "@buildhub/api-client";
import { errorMessage } from "@buildhub/i18n";
import { useUnitLocale } from "./unitI18n";

/** Оё ин хато нишони версияи кӯҳна (409) аст? */
export function isStaleVersion(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    (error.code === "stale_version" || error.code === "conflict" || error.status === 409)
  );
}

export interface ApiErrorState {
  error: string | null;
  setError: (message: string | null) => void;
  /** Хаторо маҳаллисозӣ карда нишон медиҳад ва `true` бармегардонад, агар 409 бошад. */
  fail: (error: unknown) => boolean;
  clear: () => void;
}

export function useApiError(): ApiErrorState {
  const { locale, t } = useUnitLocale();
  const [error, setError] = useState<string | null>(null);

  const fail = useCallback(
    (raised: unknown) => {
      if (raised instanceof ApiClientError) {
        setError(errorMessage(locale, raised.code, raised.message));
        return isStaleVersion(raised);
      }
      setError(t("common.unknownError"));
      return false;
    },
    [locale, t]
  );

  const clear = useCallback(() => setError(null), []);

  return { error, setError, fail, clear };
}
