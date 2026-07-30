"use client";

// Истиноди «гузаштан ба мазмун» — аввалин унсури фокусшаванда дар саҳифа.
// То фокус ноаён аст (ниг. .pub-skip дар public.css).

import React from "react";

import { useTenant } from "./TenantProvider";

/** ID-и унсури асосии мазмун, ки skip-link ба он ишора мекунад. */
export const MAIN_CONTENT_ID = "main-content";

export function SkipToContent(): React.ReactElement {
  const { t } = useTenant();
  return (
    <a className="pub-skip" href={`#${MAIN_CONTENT_ID}`}>
      {t("public.common.skipToContent")}
    </a>
  );
}
