"use client";

// Тугмаи «мубодила».
//
// ДУ РОҲ, БО ТАРТИБИ АНИҚ:
//   1. `navigator.share` (мобилӣ) — варианти табиии система;
//   2. `navigator.clipboard.writeText` — нусхаи пайванд.
// Агар ҳарду набошанд, тугма УМУМАН render намешавад: тугмае, ки ҳангоми
// пахш ҳеҷ кор намекунад, аз набудани он бадтар аст.
//
// URL аз `window.location.href`-и лаҳзаи пахш гирифта мешавад — на аз prop:
// саҳифа метавонад бо `?preview_token=…` кушода шавад ва мо ҲАМОН чизеро
// мубодила мекунем, ки корбар мебинад. Токен қасдан бурида мешавад (ниг. поён).

import { useEffect, useState } from "react";

import { translate, type Locale } from "@buildhub/i18n";

import { APD } from "./messages";

export interface ShareButtonProps {
  /** Сарлавҳаи квартира — матни `navigator.share`. */
  title: string;
  /**
   * Локали ҷорӣ — ягона қимате, ки аз сарҳади сервер→клиент мегузарад.
   *
   * *** ЧАРО ИН ҶО `t` НЕСТ ***
   * Ин компонент клиентист, вале `ApartmentDetail` серверист. Функсия
   * серияликунонида намешавад: `t` ҳамчун prop render-и RSC-ро бо «Functions
   * cannot be passed directly to Client Components» мешикаст ва ин бахш
   * хомӯшона аз саҳифаи тафсилот меафтод.
   */
  locale: Locale;
}

/** Пайванди мубодилашаванда БЕ токени пешнамоиш. */
export function shareableUrl(href: string): string {
  try {
    const url = new URL(href);
    // Токени пешнамоиш ҳаққи дидани маводи ҲАНӮЗ НАНАШРШУДАРО медиҳад.
    // Мубодилаи он маънои додани ҳамон ҳаққ ба ҳар кас аст — бинобар ин он
    // ҳамеша бурида мешавад.
    url.searchParams.delete("preview_token");
    return url.toString();
  } catch {
    return href;
  }
}

export function ShareButton({ title, locale }: ShareButtonProps) {
  // Тарҷумон дар ҳамин ҷо сохта мешавад — ниг. эзоҳи `locale` дар props.
  const t = (key: string) => translate(locale, key);
  const [supported, setSupported] = useState(false);
  const [copied, setCopied] = useState(false);

  // Санҷиш дар `useEffect` меравад, на ҳангоми render: дар SSR `navigator`
  // вуҷуд надорад ва натиҷаи сервер ҳамеша «тугма нест» мебуд — яъне
  // hydration mismatch.
  useEffect(() => {
    setSupported(
      typeof navigator !== "undefined" &&
        (typeof navigator.share === "function" ||
          typeof navigator.clipboard?.writeText === "function"),
    );
  }, []);

  if (!supported) return null;

  const onClick = async () => {
    const url = shareableUrl(window.location.href);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // Бекоркунии корбар хато нест — ба нусхабардорӣ мегузарем.
      }
    }
    if (typeof navigator.clipboard?.writeText === "function") {
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      } catch {
        setCopied(false);
      }
    }
  };

  return (
    <p className="apd-share">
      <button type="button" className="apd-share-button" onClick={onClick}>
        {t(APD.shareLabel)}
      </button>
      {/* `aria-live` — натиҷа барои screen reader низ эълон мешавад. */}
      <span className="apd-share-status" role="status" aria-live="polite">
        {copied ? t(APD.shareCopied) : ""}
      </span>
    </p>
  );
}
