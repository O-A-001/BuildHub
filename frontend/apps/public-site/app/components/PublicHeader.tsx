"use client";

// Header-и сайти оммавӣ: logo, менюи асосӣ, амалҳои зуд, интихобкунандаи
// забон, CTA ва менюи мобилӣ бо accessibility-и пурра (қарордод §7.2):
//   * тугма aria-expanded/aria-controls дорад;
//   * Esc менюро мепӯшад ва фокусро ба тугма бармегардонад;
//   * фокус дар дохили менюи кушода давр мезанад (focus trap);
//   * скролли саҳифа ҳангоми кушода будан баста мешавад (scroll lock);
//   * клик ба истинод менюро мепӯшад.
//
// АМАЛҲОИ ЗУД (ҷустуҷӯ, дилхоҳҳо, муқоиса) аз бандҳои оддии меню ҷудоянд:
// онҳо аломат ва ҳисобкунак доранд ва тартибашон аз менюи tenant вобаста
// нест. Ҳар яке ТАНҲО вақте пайдо мешавад, ки `isRouteEnabled` route-и
// мувофиқро иҷозат диҳад — ҳамон гейти `lib/navigation.ts`, то ҳеҷ гоҳ
// истиноди мурда (404) дар header набошад.

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";

import {
  isRouteEnabled,
  routeHref,
  visibleNavLinks,
  type NavLink,
} from "../../lib/navigation";
import { useCompare, useFavorites } from "../features/favorites";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { useTenant } from "./TenantProvider";

const FOCUSABLE_SELECTOR = "a[href], button:not([disabled])";

/** Банди «амали зуд»-и header. */
interface HeaderAction {
  key: "search" | "favorites" | "compare";
  href: string;
  label: string;
  /** Аломат — танҳо ороишӣ, ҳамеша `aria-hidden`. */
  glyph: string;
  /** `null` — банд ҳисобкунак надорад (ҷустуҷӯ). */
  count: number | null;
  /** Матни маънои ҳисобкунак барои `aria-label`. */
  countLabel: string;
}

/**
 * Истиноди амали зуд.
 *
 * ДАСТРАСӢ: вақте ҳисобкунак ҳаст, номи дастраси истинод АШКОРО дода мешавад
 * (`aria-label`), вагарна хонандаи экран «Дилхоҳҳо 3»-и норавшанро мехонд.
 * Худи рақам `aria-hidden` аст — он такрори ҳамон маълумот аст.
 */
function ActionAnchor({
  action,
  onNavigate,
}: {
  action: HeaderAction;
  onNavigate?: () => void;
}) {
  const hasCount = action.count !== null;
  return (
    <Link
      className="pub-header-action"
      href={action.href}
      data-action={action.key}
      data-count={hasCount ? String(action.count) : undefined}
      aria-label={
        hasCount ? `${action.label} — ${action.countLabel}: ${action.count}` : undefined
      }
      onClick={onNavigate}
    >
      <span aria-hidden="true" className="pub-header-action-glyph">
        {action.glyph}
      </span>
      <span className="pub-header-action-label">{action.label}</span>
      {hasCount ? (
        <span aria-hidden="true" className="pub-header-count">
          {action.count}
        </span>
      ) : null}
    </Link>
  );
}

function NavAnchor({ link, onNavigate }: { link: NavLink; onNavigate?: () => void }) {
  if (link.external) {
    // Истиноди беруна: ҳамеша rel-и бехатар; равзанаи нав танҳо бо хости tenant
    return (
      <a
        href={link.href}
        target={link.newTab ? "_blank" : undefined}
        rel="noopener noreferrer"
        onClick={onNavigate}
      >
        {link.label}
      </a>
    );
  }
  return (
    <Link href={link.href} target={link.newTab ? "_blank" : undefined} onClick={onNavigate}>
      {link.label}
    </Link>
  );
}

export function PublicHeader(): React.ReactElement {
  const { bootstrap, locale, prefix, t } = useTenant();
  const [menuOpen, setMenuOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelId = useId();

  // Ҳисобкунакҳо аз ҲАМОН store-и тугмаҳои корт мехонанд (`useSyncExternalStore`)
  // — ҳеҷ ҳолати дугона нест: илова дар корт дарҳол дар header дида мешавад.
  // Hook-ҳо БЕШАРТ даъват мешаванд (қоидаи hooks), гейт танҳо дар render аст.
  const favorites = useFavorites();
  const compare = useCompare();

  const links = visibleNavLinks(bootstrap, prefix, locale);
  const homeHref = routeHref(prefix, locale, "home");
  const contactHref = routeHref(prefix, locale, "contact");
  const logoUrl = bootstrap.branding.logo ?? bootstrap.company.logo_url;

  const actions: HeaderAction[] = [];
  if (isRouteEnabled("search", bootstrap.features)) {
    actions.push({
      key: "search",
      href: routeHref(prefix, locale, "search"),
      label: t("public.navigation.search"),
      glyph: "⌕",
      count: null,
      countLabel: "",
    });
  }
  if (isRouteEnabled("favorites", bootstrap.features)) {
    actions.push({
      key: "favorites",
      href: routeHref(prefix, locale, "favorites"),
      label: t("public.navigation.favorites"),
      glyph: "★",
      count: favorites.count,
      countLabel: t("public.navigation.favoritesCount"),
    });
  }
  if (isRouteEnabled("compare", bootstrap.features)) {
    actions.push({
      key: "compare",
      href: routeHref(prefix, locale, "compare"),
      label: t("public.navigation.compare"),
      glyph: "⇄",
      count: compare.count,
      countLabel: t("public.navigation.compareCount"),
    });
  }

  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    buttonRef.current?.focus();
  }, []);

  // Esc + focus trap — танҳо вақте меню кушода аст
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu();
        return;
      }
      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      const button = buttonRef.current;
      if (!panel || !button) return;
      const focusable = [
        button,
        ...Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)),
      ];
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [menuOpen, closeMenu]);

  // Scroll lock
  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [menuOpen]);

  return (
    <header className="pub-header">
      <div className="pub-container pub-header-row">
        <Link className="pub-logo" href={homeHref}>
          {logoUrl ? (
            <img src={logoUrl} alt={bootstrap.company.name} />
          ) : (
            <span>{bootstrap.site.name || bootstrap.company.name}</span>
          )}
        </Link>

        <nav className="pub-nav" aria-label={t("public.navigation.label")}>
          {links.map((link) => (
            <NavAnchor key={link.key} link={link} />
          ))}
          {actions.length > 0 ? (
            <span
              className="pub-header-actions"
              role="group"
              aria-label={t("public.navigation.actionsLabel")}
            >
              {actions.map((action) => (
                <ActionAnchor key={action.key} action={action} />
              ))}
            </span>
          ) : null}
          <LanguageSwitcher />
          <Link className="pub-cta" href={contactHref}>
            {t("public.common.contactCta")}
          </Link>
        </nav>

        <button
          ref={buttonRef}
          type="button"
          className="pub-menu-button"
          aria-expanded={menuOpen}
          aria-controls={panelId}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? t("public.navigation.closeMenu") : t("public.navigation.openMenu")}
        </button>
      </div>

      {menuOpen ? (
        <div ref={panelRef} id={panelId} className="pub-mobile-panel">
          <nav aria-label={t("public.navigation.mobileLabel")}>
            {links.map((link) => (
              <NavAnchor key={link.key} link={link} onNavigate={() => setMenuOpen(false)} />
            ))}
            {actions.map((action) => (
              <ActionAnchor
                key={action.key}
                action={action}
                onNavigate={() => setMenuOpen(false)}
              />
            ))}
            <Link className="pub-cta" href={contactHref} onClick={() => setMenuOpen(false)}>
              {t("public.common.contactCta")}
            </Link>
          </nav>
          <LanguageSwitcher />
        </div>
      ) : (
        <div id={panelId} hidden />
      )}
    </header>
  );
}
