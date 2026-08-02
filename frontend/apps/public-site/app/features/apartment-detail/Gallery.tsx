"use client";

// Галереяи квартира бо lightbox.
//
// ДАСТРАСӢ (ҳамон сатҳи `FilterDrawer`-и Phase 4.5 — ин ҷо ҳам dialog аст):
//   * `role="dialog"` + `aria-modal="true"` + `aria-labelledby`;
//   * ФОКУС-ТРАП: Tab ва Shift+Tab дар дохили dialog давр мезананд;
//   * пӯшидан бо `Escape`, `←`/`→` барои гузаштан;
//   * қулфи скролли body ва БАРГАРДОНИДАНИ фокус ба тугмаи кушоянда;
//   * backdrop `aria-hidden="true"`.
//
// МОБИЛӢ: swipe бо рӯйдодҳои `pointer` (як API барои ламс, муш ва қалам).
// Ҳаракати амудӣ ба скролл дахл намекунад: танҳо ҳаракати УФУҚИИ ба қадри
// кофӣ дароз ҳамчун swipe ҳисоб мешавад.
//
// ҲЕҶ autoplay: тағйири худкори сурат ҳам ҳаракати ғайричашмдошт аст (ҳам
// `prefers-reduced-motion`-ро вайрон мекунад), ҳам корбарро аз хондан бозмедорад.

import { useCallback, useEffect, useId, useRef, useState } from "react";

import { translate, type Locale } from "@buildhub/i18n";

import { APD } from "./messages";
import type { ApartmentGalleryImage } from "./types";

export interface GalleryProps {
  images: readonly ApartmentGalleryImage[];
  /** Сарлавҳаи квартира — ҷойгузини `alt`-и холӣ. */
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

/** Элементҳое, ки метавонанд фокус гиранд (ҳамон рӯйхати `FilterDrawer`). */
const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/** Ҳадди ақали ҳаракати уфуқӣ (px), ки ҳамчун swipe ҳисоб мешавад. */
const SWIPE_THRESHOLD = 48;

export function Gallery({ images, title, locale }: GalleryProps) {
  // Тарҷумон дар ҳамин ҷо сохта мешавад — ниг. эзоҳи `locale` дар props.
  const t = (key: string) => translate(locale, key);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const titleId = useId();

  const total = images.length;
  const isOpen = openIndex !== null;

  const close = useCallback(() => {
    setOpenIndex(null);
  }, []);

  const step = useCallback(
    (delta: number) => {
      setOpenIndex((current) => {
        if (current === null || total === 0) return current;
        // Даврӣ: аз охирин ба аввалин. Ҳадди сахт корбарро дар охири рӯйхат
        // бе ягон нишона мемонд.
        return (current + delta + total) % total;
      });
    },
    [total],
  );

  const open = useCallback((index: number, element: HTMLElement | null) => {
    openerRef.current = element;
    setOpenIndex(index);
  }, []);

  // Қулфи скролл + баргардонидани фокус.
  useEffect(() => {
    if (!isOpen) return;
    const { body } = document;
    const previousOverflow = body.style.overflow;
    body.style.overflow = "hidden";
    const opener = openerRef.current;
    dialogRef.current?.focus();
    return () => {
      body.style.overflow = previousOverflow;
      // Фокус ҲАМЕША ба тугмаи кушоянда бармегардад: бе он корбари клавиатура
      // пас аз пӯшидан дар аввали ҳуҷҷат меафтод.
      opener?.focus();
    };
  }, [isOpen]);

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close();
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        step(1);
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        step(-1);
        return;
      }
      if (event.key !== "Tab") return;
      const container = dialogRef.current;
      if (!container) return;
      const focusable = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (focusable.length === 0) return;
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === container)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    },
    [close, step],
  );

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    pointerStart.current = { x: event.clientX, y: event.clientY };
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    // Ҳаракати асосан амудӣ = скролл, на swipe.
    if (Math.abs(dx) < SWIPE_THRESHOLD || Math.abs(dx) <= Math.abs(dy)) return;
    step(dx < 0 ? 1 : -1);
  };

  if (total === 0) {
    return (
      <section className="apd-gallery apd-gallery-empty" aria-labelledby={`${titleId}-empty`}>
        <h2 id={`${titleId}-empty`} className="apd-section-title">
          {t(APD.galleryTitle)}
        </h2>
        <p>{t(APD.galleryEmpty)}</p>
      </section>
    );
  }

  // `openIndex` дар як тағйирёбандаи маҳаллӣ баста мешавад: TypeScript
  // танги навъро баъди `?.` дар JSX нигоҳ намедорад ва `openIndex + 1` дар
  // ҳисобкунак «шояд null» мешуд.
  const activeIndex = openIndex;
  const current = activeIndex === null ? null : images[activeIndex]!;

  return (
    <section className="apd-gallery" aria-labelledby={titleId}>
      <h2 id={titleId} className="apd-section-title">
        {t(APD.galleryTitle)}
      </h2>

      <ul className="apd-gallery-grid" aria-label={t(APD.galleryThumbnails)}>
        {images.map((image, index) => (
          <li key={image.url} className="apd-gallery-item">
            <button
              type="button"
              className="apd-gallery-button"
              onClick={(event) => open(index, event.currentTarget)}
            >
              <img
                src={image.url}
                alt={image.alt || title}
                width={640}
                height={480}
                // Сурати аввал ҳамон тасвири асосии саҳифа аст — он eager
                // мемонад, боқимонда lazy: галерея набояд боркунии саҳифаро
                // суст кунад.
                loading={index === 0 ? "eager" : "lazy"}
                decoding="async"
              />
              <span className="pub-visually-hidden">
                {t(APD.galleryOpen)} — {image.alt || title}
              </span>
            </button>
            {image.caption ? (
              <p className="apd-gallery-caption">{image.caption}</p>
            ) : null}
          </li>
        ))}
      </ul>

      {activeIndex !== null && current !== null ? (
        <>
          <div className="apd-lightbox-backdrop" aria-hidden="true" onClick={close} />
          <div
            ref={dialogRef}
            className="apd-lightbox"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${titleId}-dialog`}
            tabIndex={-1}
            onKeyDown={onKeyDown}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
          >
            <p id={`${titleId}-dialog`} className="pub-visually-hidden">
              {t(APD.galleryDialog)}
            </p>
            <div className="apd-lightbox-bar">
              <p className="apd-lightbox-counter">
                {t(APD.galleryCounter)} {activeIndex + 1} / {total}
              </p>
              <button type="button" className="apd-lightbox-close" onClick={close}>
                {t(APD.galleryClose)}
              </button>
            </div>
            <figure className="apd-lightbox-figure">
              <img src={current.url} alt={current.alt || title} decoding="async" />
              {current.caption ? <figcaption>{current.caption}</figcaption> : null}
            </figure>
            {total > 1 ? (
              <div className="apd-lightbox-nav">
                <button type="button" onClick={() => step(-1)}>
                  {t(APD.galleryPrevious)}
                </button>
                <button type="button" onClick={() => step(1)}>
                  {t(APD.galleryNext)}
                </button>
              </div>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  );
}
