"use client";

// Ҳолати навигатсияи сомона: рӯйхат бо тартиб (боло/поён) ва пинҳон/намоён.
// Эдитори мураккаб ҚАСДАН нест (§24) — сохтани банд ва таҳрири матн дар ин
// марҳила дар доираи кор нест.

import React from "react";
import type { PublicNavigationItemDto } from "@buildhub/types";
import type { Locale } from "@buildhub/i18n";
import { useLocale } from "../../locale";

const sectionStyle: React.CSSProperties = {
  border: "1px solid #e2e8f0",
  borderRadius: 8,
  padding: "1rem",
  marginBottom: "1rem",
};

/** Нишонаи банд бо забони ҶОРИИ dashboard (на забони сомона). */
export function navItemLabel(item: PublicNavigationItemDto, locale: Locale): string {
  const byLocale: Record<Locale, string> = {
    tg: item.label_tg,
    ru: item.label_ru,
    en: item.label_en,
  };
  return byLocale[locale] || item.label_tg || item.route || item.external_url;
}

export interface NavigationSectionProps {
  items: readonly PublicNavigationItemDto[];
  /** Иҷозати `public_site.manage` — бе он танҳо намоиш. */
  canManage: boolean;
  onMove: (id: string, direction: -1 | 1) => void;
  onToggleVisible: (id: string) => void;
  busy: boolean;
}

export function NavigationSection({
  items,
  canManage,
  onMove,
  onToggleVisible,
  busy,
}: NavigationSectionProps) {
  const { t, locale } = useLocale();

  return (
    <section style={sectionStyle} aria-label={t("websiteSettings.navigation")}>
      <h2>{t("websiteSettings.navigation")}</h2>
      {items.length === 0 ? (
        <p>{t("websiteSettings.nav.empty")}</p>
      ) : (
        <ol>
          {items.map((item, index) => {
            const label = navItemLabel(item, locale);
            return (
              <li
                key={item.id}
                style={{ display: "flex", gap: "0.5rem", alignItems: "center", padding: "0.25rem 0" }}
              >
                <span>{label}</span>
                <span>
                  {item.is_visible
                    ? t("websiteSettings.nav.visible")
                    : t("websiteSettings.nav.hidden")}
                </span>
                {canManage ? (
                  <>
                    <button
                      type="button"
                      disabled={busy || index === 0}
                      aria-label={`${t("websiteSettings.nav.moveUp")}: ${label}`}
                      onClick={() => onMove(item.id, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={busy || index === items.length - 1}
                      aria-label={`${t("websiteSettings.nav.moveDown")}: ${label}`}
                      onClick={() => onMove(item.id, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`${
                        item.is_visible
                          ? t("websiteSettings.nav.hide")
                          : t("websiteSettings.nav.show")
                      }: ${label}`}
                      onClick={() => onToggleVisible(item.id)}
                    >
                      {item.is_visible
                        ? t("websiteSettings.nav.hide")
                        : t("websiteSettings.nav.show")}
                    </button>
                  </>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
