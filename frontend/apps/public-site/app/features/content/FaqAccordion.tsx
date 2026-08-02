"use client";

// Аккордеони FAQ.
//
// Дар `<details>/<summary>`-и НАТИВӢ сохта шудааст, на дар `div` бо
// `onClick`: браузер худаш ҳолати кушода/пӯшида, дастрасии клавиатура,
// `aria-expanded` ва ҷустуҷӯи Ctrl+F дар мазмуни пӯшидаро таъмин мекунад.
// Ҳар татбиқи дастӣ аз ин камтар дастрас мешуд.
//
// `use client` танҳо барои `onToggle`-и матни тугма лозим аст; худи мазмун
// дар SSR ҳаст ва бе JS низ пурра кор мекунад.

import { useState } from "react";
import { translate, type Locale } from "@buildhub/i18n";

import { htmlToText, isTrustedHtml, type Translate } from "./format";
import { CNT } from "./messages";
import type { ContentCard } from "./types";

export interface FaqAccordionProps {
  items: Array<ContentCard & { body_html?: string }>;
  /**
   * Локали ҷорӣ — ягона қимате, ки аз сарҳади сервер→клиент мегузарад.
   *
   * *** ЧАРО ИН ҶО `t` НЕСТ ***
   * Ин компонент клиентист, вале саҳифаи `/faq` серверист. Функсия
   * серияликунонида намешавад: `t` ҳамчун prop render-и RSC-ро бо «Functions
   * cannot be passed directly to Client Components» мешикаст — яъне ҳамин ки
   * ҳадди ақал ЯК банди FAQ нашр мешуд, саҳифа 500 медод.
   */
  locale: Locale;
}

function FaqItem({ item, t }: { item: ContentCard & { body_html?: string }; t: Translate }) {
  const [open, setOpen] = useState(false);
  const body = item.body_html ?? "";
  const trusted = isTrustedHtml(body);

  return (
    <details
      className="cnt-faq-item"
      open={open}
      onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}
    >
      <summary className="cnt-faq-question">
        <span>{item.title}</span>
        <span className="pub-visually-hidden">
          {open ? t(CNT.faqCollapse) : t(CNT.faqExpand)}
        </span>
      </summary>
      <div className="cnt-faq-answer">
        {body === "" ? (
          <p>{item.summary}</p>
        ) : trusted ? (
          <div dangerouslySetInnerHTML={{ __html: body }} />
        ) : (
          <p>{htmlToText(body)}</p>
        )}
      </div>
    </details>
  );
}

export function FaqAccordion({ items, locale }: FaqAccordionProps) {
  const t: Translate = (key: string) => translate(locale, key);
  return (
    <div className="cnt-faq" role="region" aria-label={t(CNT.faqRegion)}>
      {items.map((item) => (
        <FaqItem key={item.public_id} item={item} t={t} />
      ))}
    </div>
  );
}
