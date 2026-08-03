// Дубли санҷишии `next/link` — танҳо `<a>`-и оддӣ (ҳамон намунаи dashboard).
//
// `next/link`-и ҳақиқӣ ба router-и app-dir вобаста аст ва дар jsdom хато
// медиҳад. Барои тест муҳим аст, ки `href`, атрибутҳо ва матни истинод дуруст
// бошанд — `<a>` кофист ва `getByRole("link", …)` кор мекунад.

import React from "react";

export interface TestLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  /** Пропҳои хоси Next, ки ба DOM НАБОЯД раванд. */
  prefetch?: boolean;
  replace?: boolean;
  scroll?: boolean;
  shallow?: boolean;
  passHref?: boolean;
  legacyBehavior?: boolean;
}

export default function TestLink(props: TestLinkProps): React.ReactElement {
  const {
    href,
    prefetch,
    replace,
    scroll,
    shallow,
    passHref,
    legacyBehavior,
    children,
    ...rest
  } = props;
  void prefetch;
  void replace;
  void scroll;
  void shallow;
  void passHref;
  void legacyBehavior;

  return (
    <a href={href} {...rest}>
      {children}
    </a>
  );
}
