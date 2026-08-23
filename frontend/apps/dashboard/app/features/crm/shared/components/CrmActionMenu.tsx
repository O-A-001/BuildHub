"use client";

// Менюи амалҳо (тугмаи «…») барои сатри ҷадвал ва сарлавҳаи саҳифа.
//
// Компонент ПРЕЗЕНТАТСИОНӢ аст: он ҳеҷ иҷозат ва ҳеҷ `allowed-actions`
// намесанҷад. Рӯйхати `items`-ро волид месозад — маҳз он медонад, ки кадом
// амал имрӯз иҷозат аст (ин кори F6 ва саҳифаи домен аст).
//
// ДАСТРАСӢ. Меню қарордоди WAI-ARIA-и «menu button»-ро иҷро мекунад:
//   * тугма `aria-haspopup="menu"` ва `aria-expanded` дорад;
//   * рӯйхат `role="menu"`, унсурҳо `role="menuitem"`;
//   * ↑/↓/Home/End фокусро мегардонанд, Esc мебандад ва фокусро ба тугма
//     БАРМЕГАРДОНАД (вагарна фокус ба `<body>` мепарид ва корбари клавиатура
//     ҷои худро гум мекард);
//   * унсури ғайрифаъол бо `aria-disabled` мемонад, на бо `disabled` — ҳамин
//     тавр он фокус мегирад ва корбар сабабро (`disabledReason`) мешунавад.
//
// ЭЗОҲ ОИД БА ФОКУС: унсури фаъол на бо массиви `ref`, балки бо
// `querySelectorAll('[role="menuitem"]')` ёфта мешавад. Сабаб амалист —
// `next/link` дар як муҳити санҷишӣ ref-ро намегузаронад, ва массиви ref
// хомӯшона холӣ мемонд; ҷустуҷӯи DOM аз тарзи render вобаста нест.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import Link from "next/link";
import { IconInfo, IconMore, bhShadow } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { crmColors, useCrmSharedStyles } from "./styles";

export interface CrmActionMenuItem {
  /** Калиди устувор (одатан коди амали backend). */
  key: string;
  /** Матни АЛЛАКАЙ тарҷумашуда. */
  label: string;
  onSelect?: () => void;
  /** Агар дода шавад, унсур ҳамчун истинод render мешавад. */
  href?: string;
  disabled?: boolean;
  /** Чаро ғайрифаъол — масалан матни `crm.permissions.*`. */
  disabledReason?: string;
  tone?: "default" | "danger";
  icon?: ReactNode;
}

export interface CrmActionMenuProps {
  items: readonly CrmActionMenuItem[];
  /** Номи дастраси тугма; пешфарз — `crm.common.actions`. */
  label?: string;
  /** `icon` = танҳо икони «…»; `button` = матн + икон. */
  variant?: "icon" | "button";
  /** Менюро аз кадом канор ҳамвор кунад. */
  align?: "start" | "end";
  disabled?: boolean;
  /** Матн ҳангоми набудани амал; пешфарз — `crm.permissions.actionUnavailable`. */
  emptyLabel?: string;
  style?: CSSProperties;
}

export function CrmActionMenu({
  items,
  label,
  variant = "icon",
  align = "end",
  disabled = false,
  emptyLabel,
  style,
}: CrmActionMenuProps) {
  const { t } = useLocale();
  useCrmSharedStyles();

  const generatedId = useId();
  const menuId = `crm-menu-${generatedId}`;

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const triggerLabel = label ?? t("crm.common.actions");
  const isEmpty = items.length === 0;

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  // Фокусро ба унсури фаъол мегузорад — ҳам ҳангоми кушодан, ҳам ҳангоми ↑/↓.
  useEffect(() => {
    if (!open) return;
    const root = menuRef.current;
    if (root === null) return;
    const node = root.querySelectorAll<HTMLElement>('[role="menuitem"]').item(activeIndex);
    if (node !== null) node.focus();
  }, [open, activeIndex]);

  // Пахши берун аз меню онро мебандад (бе баргардонидани фокус — корбар
  // аллакай ҷои дигарро интихоб кардааст).
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const root = containerRef.current;
      if (root && event.target instanceof Node && !root.contains(event.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  const openAt = (index: number) => {
    setActiveIndex(index);
    setOpen(true);
  };

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (isEmpty || disabled) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      openAt(0);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      openAt(items.length - 1);
    }
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
      return;
    }
    if (event.key === "Tab") {
      close(false);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % items.length);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) => (current - 1 + items.length) % items.length);
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(items.length - 1);
    }
  };

  const activate = (item: CrmActionMenuItem) => {
    if (item.disabled) return;
    close(true);
    item.onSelect?.();
  };

  const itemStyle = (item: CrmActionMenuItem): CSSProperties => ({
    display: "flex",
    alignItems: "center",
    gap: 8,
    width: "100%",
    textAlign: "left",
    padding: "8px 12px",
    border: 0,
    borderRadius: 0,
    background: "transparent",
    font: "inherit",
    fontSize: 13,
    fontWeight: 500,
    color: item.disabled
      ? crmColors.textSubtle
      : item.tone === "danger"
        ? crmColors.danger
        : crmColors.text,
    cursor: item.disabled ? "default" : "pointer",
    textDecoration: "none",
  });

  return (
    <div ref={containerRef} style={{ position: "relative", display: "inline-block", ...style }}>
      <button
        ref={triggerRef}
        type="button"
        className="bh-btn crm-focusable"
        data-variant={variant === "button" ? "secondary" : "ghost"}
        data-icon-only={variant === "icon" ? "true" : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={variant === "icon" ? triggerLabel : undefined}
        title={isEmpty ? emptyLabel ?? t("crm.permissions.actionUnavailable") : triggerLabel}
        disabled={disabled || isEmpty}
        onKeyDown={onTriggerKeyDown}
        onClick={() => (open ? close(true) : openAt(0))}
      >
        {variant === "button" ? <span>{triggerLabel}</span> : null}
        <IconMore size={16} />
      </button>

      {open ? (
        <div
          id={menuId}
          ref={menuRef}
          role="menu"
          aria-label={triggerLabel}
          onKeyDown={onMenuKeyDown}
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            right: align === "end" ? 0 : undefined,
            left: align === "end" ? undefined : 0,
            minWidth: 200,
            zIndex: 30,
            background: crmColors.surface,
            border: `1px solid ${crmColors.border}`,
            borderRadius: 8,
            boxShadow: bhShadow.md,
            padding: "4px 0",
            overflow: "hidden",
          }}
        >
          {items.map((item, index) => {
            const shared = {
              role: "menuitem" as const,
              tabIndex: index === activeIndex ? 0 : -1,
              "aria-disabled": item.disabled ? true : undefined,
              title: item.disabled ? item.disabledReason : undefined,
              className: "crm-menu-item crm-focusable",
              style: itemStyle(item),
            };

            if (item.href !== undefined && !item.disabled) {
              return (
                <Link key={item.key} href={item.href} {...shared} onClick={() => close(false)}>
                  {item.icon ? <span aria-hidden="true">{item.icon}</span> : null}
                  <span>{item.label}</span>
                </Link>
              );
            }

            return (
              <button key={item.key} type="button" {...shared} onClick={() => activate(item)}>
                {item.icon ? <span aria-hidden="true">{item.icon}</span> : null}
                <span>{item.label}</span>
                {item.disabled && item.disabledReason ? (
                  <span aria-hidden="true" style={{ marginLeft: "auto", display: "inline-flex" }}>
                    <IconInfo size={14} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export default CrmActionMenu;
