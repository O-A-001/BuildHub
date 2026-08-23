"use client";

// Ҳолати навигатсияи сомона: рӯйхат бо тартиб (боло/поён) ва пинҳон/намоён.
// Эдитори мураккаб ҚАСДАН нест (§24) — сохтани банд ва таҳрири матн дар ин
// марҳила дар доираи кор нест.

import React from "react";
import type { PublicNavigationItemDto } from "@buildhub/types";
import type { Locale } from "@buildhub/i18n";
import { Badge, Button, IconDown, IconUp, Panel } from "@buildhub/ui";
import { useLocale } from "../../locale";
import { usePublicSiteStyles } from "./styles";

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
  usePublicSiteStyles();

  return (
    <Panel
      as="section"
      aria-label={t("websiteSettings.navigation")}
      style={{ display: "grid", gap: 12 }}
    >
      <h2 className="bhcms-section-title">{t("websiteSettings.navigation")}</h2>
      {items.length === 0 ? (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("websiteSettings.nav.empty")}
        </p>
      ) : (
        <ol className="bhcms-list">
          {items.map((item, index) => {
            const label = navItemLabel(item, locale);
            return (
              <li key={item.id} className="bhcms-item">
                <span className="bhcms-item-index" aria-hidden="true">
                  {index + 1}
                </span>
                <span style={{ flex: "1 1 160px", minWidth: 0, fontWeight: 600 }}>{label}</span>
                {/* Намоён/пинҳон — плейт бо матн; ранг танҳо тақвият аст. */}
                <Badge tone={item.is_visible ? "success" : "muted"} withDot>
                  {item.is_visible
                    ? t("websiteSettings.nav.visible")
                    : t("websiteSettings.nav.hidden")}
                </Badge>
                {canManage ? (
                  <span className="bhcms-toolbar" style={{ marginLeft: "auto" }}>
                    <Button
                      variant="secondary"
                      size="sm"
                      iconOnly
                      icon={<IconUp size={16} />}
                      disabled={busy || index === 0}
                      aria-label={`${t("websiteSettings.nav.moveUp")}: ${label}`}
                      onClick={() => onMove(item.id, -1)}
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      iconOnly
                      icon={<IconDown size={16} />}
                      disabled={busy || index === items.length - 1}
                      aria-label={`${t("websiteSettings.nav.moveDown")}: ${label}`}
                      onClick={() => onMove(item.id, 1)}
                    />
                    <Button
                      variant="secondary"
                      size="sm"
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
                    </Button>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}
