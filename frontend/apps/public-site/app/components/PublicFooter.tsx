"use client";

// Footer-и сайти оммавӣ (қарордод §7.2): сутунҳо (бренд, меню, контактҳо,
// иҷтимоӣ) ва сатри копирайт. Ҳар сутуни ХОЛӢ тамоман render намешавад —
// «холӣ нишон дода нашавад».
//
// Истинодҳои иҷтимоӣ ҳамеша беруна ҳисоб мешаванд: target="_blank" +
// rel="noopener noreferrer" (муҳофизат аз reverse tabnabbing).

import React from "react";
import Link from "next/link";

import { socialLinks, visibleNavLinks, type NavLink } from "../../lib/navigation";
import { safeFooterStyle } from "../../lib/theme";
import { IconMail, IconPhone, IconPin } from "./icons";
import { useTenant } from "./TenantProvider";

function FooterNavAnchor({ link }: { link: NavLink }) {
  if (link.external) {
    return (
      <a
        href={link.href}
        target={link.newTab ? "_blank" : undefined}
        rel="noopener noreferrer"
      >
        {link.label}
      </a>
    );
  }
  return <Link href={link.href}>{link.label}</Link>;
}

export function PublicFooter(): React.ReactElement {
  const { bootstrap, locale, prefix, t } = useTenant();
  const { company, site } = bootstrap;

  const links = visibleNavLinks(bootstrap, prefix, locale);
  const social = socialLinks(company.contacts);
  const phone = company.contacts.phone;
  const email = company.contacts.email;
  const hasContacts = Boolean(phone || email || company.address);
  const year = new Date().getFullYear();
  // Варианти зоҳирии footer аз theme-и tenant — танҳо CSS, на мантиқ.
  const footerStyle = safeFooterStyle(bootstrap.theme.footer_style);

  return (
    <footer className="pub-footer" data-footer-style={footerStyle}>
      <div className="pub-container">
        <div className="pub-footer-cols">
          <div className="pub-footer-brand">
            <div className="pub-logo">{site.name || company.name}</div>
            {site.tagline ? <p>{site.tagline}</p> : null}
          </div>

          {links.length > 0 ? (
            <nav aria-label={t("public.navigation.footerLabel")}>
              <h2>{t("public.navigation.label")}</h2>
              <ul>
                {links.map((link) => (
                  <li key={link.key}>
                    <FooterNavAnchor link={link} />
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          {hasContacts ? (
            <div>
              <h2>{t("public.common.contacts")}</h2>
              <ul>
                {phone ? (
                  <li>
                    <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>
                      <IconPhone size={16} />
                      {phone}
                    </a>
                  </li>
                ) : null}
                {email ? (
                  <li>
                    <a href={`mailto:${email}`}>
                      <IconMail size={16} />
                      {email}
                    </a>
                  </li>
                ) : null}
                {company.address ? (
                  <li className="pub-footer-address">
                    <IconPin size={16} />
                    {company.address}
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}

          {social.length > 0 ? (
            <div>
              <h2>{t("public.common.social")}</h2>
              <ul>
                {social.map((item) => (
                  <li key={item.key}>
                    <a href={item.href} target="_blank" rel="noopener noreferrer">
                      {item.key}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="pub-footer-bottom">
          © {year} {company.name}. {t("public.common.allRightsReserved")}
        </div>
      </div>
    </footer>
  );
}
