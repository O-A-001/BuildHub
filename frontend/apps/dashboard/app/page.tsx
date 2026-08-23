"use client";

// Решаи барнома — саҳифаи муаррифии BuildHub.
//
// *** ЧАРО ИН ҶО САҲИФАИ ПУРРА АСТ, НА REDIRECT ***
// То ин мавҷ `/` ҳар меҳмонро хомӯшона ба `/login` мебурд. Шахсе, ки бори
// аввал суроғаро мекушояд, бояд фаҳмад, ки ин чӣ платформа аст, ва аз ҳамин
// ҷо ворид шавад ё ширкаташро сабт кунад. Корбари воридшуда мисли пештара
// фавран ба ҷои кориаш меравад — муаррифӣ барои ӯ ҳатто милт намезанад,
// зеро redirect дар ҳамон render-и аввал рух медиҳад.
//
// Ҳеҷ рақами бофта нест: танҳо он чизе тавсиф мешавад, ки маҳсулот воқеан
// дорад (модулҳо, чор барнома, се забон, изолятсияи tenant, офлайни Field).

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import {
  BhLogo,
  bhColors,
  bhDark,
  IconChecklist,
  IconConstruction,
  IconCrm,
  IconCustomers,
  IconDocuments,
  IconExecutive,
  IconFinance,
  IconWebsite,
  IconInventory,
  IconLanguage,
  IconLock,
  IconOffline,
  IconProcurement,
  IconSite,
  IconUser,
  IconWarehouse,
  IconWorkforce,
  useInjectedStyles,
} from "@buildhub/ui";
import { LocaleSwitcher } from "./LocaleSwitcher";
import { useLocale } from "./locale";

const LANDING_CSS = `
.bh-landing { min-height: 100vh; background: ${bhColors.canvas}; color: ${bhColors.text}; }
.bh-landing-inner { max-width: 1120px; margin: 0 auto; padding: 0 24px; }
.bh-landing-topbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 14px 0; }
.bh-landing-topbar-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.bh-landing-hero { position: relative; background: ${bhDark.surface}; color: ${bhDark.text}; overflow: hidden; }
.bh-landing-hero::before { content: ""; position: absolute; inset: 0; background-image: linear-gradient(${bhDark.border} 1px, transparent 1px), linear-gradient(90deg, ${bhDark.border} 1px, transparent 1px); background-size: 44px 44px; opacity: 0.35; }
.bh-landing-hero-grid { position: relative; display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); gap: 40px; align-items: center; padding: 72px 0 84px; }
.bh-landing-badge { display: inline-flex; align-items: center; gap: 8px; padding: 4px 12px; border: 1px solid ${bhDark.border}; border-radius: 4px; background: ${bhDark.surfaceRaised}; color: ${bhDark.textMuted}; font-size: 12px; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; }
.bh-landing-badge::before { content: ""; width: 14px; height: 3px; background: ${bhDark.accent}; border-radius: 1px; }
.bh-landing-hero h1 { margin: 18px 0 14px; font-size: clamp(30px, 4.5vw, 46px); line-height: 1.12; font-weight: 700; letter-spacing: -0.02em; color: #ffffff; }
.bh-landing-hero p { margin: 0 0 26px; font-size: 16px; line-height: 1.6; color: ${bhDark.text}; max-width: 560px; }
.bh-landing-hero-cta { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; }
.bh-landing-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 46px; padding: 11px 22px; border-radius: 6px; border: 1px solid transparent; font-size: 15px; font-weight: 600; text-decoration: none; cursor: pointer; }
.bh-landing-btn:hover { text-decoration: none; }
.bh-landing-btn[data-variant="primary"] { background: ${bhColors.accent}; border-color: ${bhColors.accent}; color: #ffffff; }
.bh-landing-btn[data-variant="primary"]:hover { background: ${bhColors.accentHover}; border-color: ${bhColors.accentHover}; }
.bh-landing-btn[data-variant="ghost-dark"] { background: transparent; border-color: ${bhDark.border}; color: ${bhDark.text}; }
.bh-landing-btn[data-variant="ghost-dark"]:hover { background: ${bhDark.surfaceRaised}; color: #ffffff; }
.bh-landing-btn[data-variant="secondary"] { background: ${bhColors.surface}; border-color: ${bhColors.borderStrong}; color: ${bhColors.text}; }
.bh-landing-btn[data-variant="secondary"]:hover { background: ${bhColors.surfaceMuted}; }
.bh-landing-btn:focus-visible { outline: 2px solid ${bhDark.accent}; outline-offset: 2px; }
.bh-landing-hero-note { margin-top: 14px; font-size: 13px; color: ${bhDark.textMuted}; }
.bh-landing-hero-note a { color: ${bhDark.accent}; text-decoration: none; }
.bh-landing-hero-note a:hover { text-decoration: underline; }
.bh-landing-locale { display: inline-flex; border: 1px solid ${bhDark.border}; border-radius: 6px; overflow: hidden; }
.bh-landing-locale button { border: 0; border-radius: 0; background: transparent; color: ${bhDark.textMuted}; min-height: 44px; padding: 0 12px; font-size: 12px; font-weight: 600; letter-spacing: 0.04em; }
.bh-landing-locale button + button { border-left: 1px solid ${bhDark.border}; }
.bh-landing-locale button[aria-pressed="true"] { background: ${bhDark.surfaceRaised}; color: #ffffff; }
.bh-landing-locale button:hover:not(:disabled) { color: #ffffff; background: ${bhDark.surfaceRaised}; }
.bh-landing-art { position: relative; min-height: 280px; }
.bh-landing-section { padding: 64px 0 8px; }
.bh-landing-section h2 { margin: 0 0 8px; font-size: clamp(22px, 3vw, 30px); font-weight: 700; letter-spacing: -0.01em; }
.bh-landing-section > .bh-landing-sub { margin: 0 0 28px; font-size: 15px; color: ${bhColors.textMuted}; max-width: 640px; }
.bh-landing-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 14px; }
.bh-landing-card { background: ${bhColors.surface}; border: 1px solid ${bhColors.border}; border-radius: 8px; padding: 18px; display: grid; gap: 8px; align-content: start; border-top: 3px solid ${bhColors.primary}; }
.bh-landing-card[data-accent="true"] { border-top-color: ${bhColors.accent}; }
.bh-landing-card .bh-landing-icon { width: 38px; height: 38px; border-radius: 6px; display: grid; place-items: center; background: ${bhColors.surfaceSunken}; color: ${bhColors.textStrong}; }
.bh-landing-card h3 { margin: 2px 0 0; font-size: 15px; font-weight: 600; }
.bh-landing-card p { margin: 0; font-size: 13px; line-height: 1.55; color: ${bhColors.textMuted}; }
.bh-landing-steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; counter-reset: bh-step; }
.bh-landing-step { position: relative; background: ${bhColors.surface}; border: 1px solid ${bhColors.border}; border-radius: 8px; padding: 20px 18px 18px; }
.bh-landing-step::before { counter-increment: bh-step; content: counter(bh-step, decimal-leading-zero); display: block; font-size: 22px; font-weight: 700; color: ${bhColors.accent}; font-variant-numeric: tabular-nums; margin-bottom: 8px; }
.bh-landing-step h3 { margin: 0 0 6px; font-size: 15px; font-weight: 600; }
.bh-landing-step p { margin: 0; font-size: 13px; line-height: 1.55; color: ${bhColors.textMuted}; }
.bh-landing-trust { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 14px; }
.bh-landing-trust-item { display: flex; gap: 12px; align-items: flex-start; background: ${bhColors.surface}; border: 1px solid ${bhColors.border}; border-radius: 8px; padding: 16px; font-size: 13px; line-height: 1.55; color: ${bhColors.textStrong}; }
.bh-landing-trust-item > svg { flex: 0 0 auto; color: ${bhColors.accentText}; margin-top: 1px; }
.bh-landing-cta-band { margin: 64px 0 0; background: ${bhDark.surface}; }
.bh-landing-cta-inner { display: flex; align-items: center; justify-content: space-between; gap: 18px; flex-wrap: wrap; padding: 40px 0; }
.bh-landing-cta-inner h2 { margin: 0; font-size: clamp(20px, 2.6vw, 26px); font-weight: 700; color: #ffffff; }
.bh-landing-footer { background: ${bhDark.surface}; border-top: 1px solid ${bhDark.border}; color: ${bhDark.textMuted}; }
.bh-landing-footer-inner { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 20px 0; font-size: 13px; }
.bh-landing-footer a { color: ${bhDark.textMuted}; }
.bh-landing-footer a:hover { color: ${bhDark.text}; }
@media (max-width: 900px) {
  .bh-landing-hero-grid { grid-template-columns: minmax(0, 1fr); padding: 44px 0 52px; gap: 24px; }
  .bh-landing-art { display: none; }
  .bh-landing-steps { grid-template-columns: minmax(0, 1fr); }
  .bh-landing-section { padding: 44px 0 4px; }
}
@media (max-width: 900px), (pointer: coarse) {
  .bh-landing-btn { min-height: 48px; }
}
@media (prefers-reduced-motion: reduce) { .bh-landing * { transition: none !important; } }
`;

/** Тарҳи хатии бино бо кран — ҳамон услуби нақшавии AuthFrame. */
function BlueprintArt() {
  return (
    <svg
      className="bh-landing-art"
      viewBox="0 0 360 280"
      role="img"
      aria-hidden="true"
      focusable="false"
      style={{ width: "100%", height: "auto", display: "block", position: "relative" }}
    >
      <g stroke={bhDark.border} strokeWidth="1.4" fill="none">
        <rect x="30" y="120" width="110" height="140" />
        <path d="M30 155h110M30 190h110M30 225h110M66 120v140M103 120v140" />
        <rect x="170" y="70" width="120" height="190" />
        <path d="M170 108h120M170 146h120M170 184h120M170 222h120M210 70v190M250 70v190" />
      </g>
      <g stroke={bhDark.accent} strokeWidth="2" fill="none">
        <path d="M312 260V38h-14" />
        <path d="M298 38h-150" />
        <path d="M312 52l-22-14" />
        <path d="M200 38v18" strokeDasharray="4 4" />
        <rect x="193" y="56" width="14" height="10" fill={bhDark.accent} stroke="none" />
        <path d="M16 260h330" strokeWidth="2.5" />
      </g>
    </svg>
  );
}

export default function Home() {
  const { me, loading, companyId } = useAuth();
  const { t } = useLocale();
  const router = useRouter();
  useInjectedStyles("bh-landing-styles", LANDING_CSS);

  // Корбари воридшуда — мисли пештара мустақим ба ҷои кораш.
  useEffect(() => {
    if (loading || !me) return;
    router.replace(companyId ? "/dashboard" : "/select-company");
  }, [me, loading, companyId, router]);

  const modules = [
    { icon: <IconInventory size={19} />, title: t("landing.module.inventory.title"), desc: t("landing.module.inventory.desc"), accent: true },
    { icon: <IconCrm size={19} />, title: t("landing.module.crm.title"), desc: t("landing.module.crm.desc") },
    { icon: <IconConstruction size={19} />, title: t("landing.module.construction.title"), desc: t("landing.module.construction.desc"), accent: true },
    { icon: <IconProcurement size={19} />, title: t("landing.module.procurement.title"), desc: t("landing.module.procurement.desc") },
    { icon: <IconWarehouse size={19} />, title: t("landing.module.warehouse.title"), desc: t("landing.module.warehouse.desc") },
    { icon: <IconFinance size={19} />, title: t("landing.module.finance.title"), desc: t("landing.module.finance.desc") },
    { icon: <IconWorkforce size={19} />, title: t("landing.module.workforce.title"), desc: t("landing.module.workforce.desc") },
    { icon: <IconCustomers size={19} />, title: t("landing.module.customers.title"), desc: t("landing.module.customers.desc") },
    { icon: <IconDocuments size={19} />, title: t("landing.module.documents.title"), desc: t("landing.module.documents.desc") },
    { icon: <IconExecutive size={19} />, title: t("landing.module.executive.title"), desc: t("landing.module.executive.desc") },
  ];

  const apps = [
    { icon: <IconChecklist size={19} />, title: t("landing.apps.office.title"), desc: t("landing.apps.office.desc") },
    { icon: <IconSite size={19} />, title: t("landing.apps.field.title"), desc: t("landing.apps.field.desc") },
    { icon: <IconUser size={19} />, title: t("landing.apps.customer.title"), desc: t("landing.apps.customer.desc") },
    { icon: <IconWebsite size={19} />, title: t("landing.apps.site.title"), desc: t("landing.apps.site.desc") },
  ];

  return (
    <div className="bh-landing">
      <header className="bh-landing-hero">
        <div className="bh-landing-inner">
          <div className="bh-landing-topbar">
            <BhLogo text={t("app.title")} onDark size={16} />
            <div className="bh-landing-topbar-actions">
              <LocaleSwitcher testId="landing-locale-switcher" className="bh-landing-locale" buttonClassName="" />
              <Link href="/login" className="bh-landing-btn" data-variant="ghost-dark">
                {t("landing.cta.login")}
              </Link>
              <Link href="/signup" className="bh-landing-btn" data-variant="primary">
                {t("landing.cta.signup")}
              </Link>
            </div>
          </div>
          <div className="bh-landing-hero-grid">
            <div>
              <span className="bh-landing-badge">{t("landing.badge")}</span>
              <h1>{t("landing.hero.title")}</h1>
              <p>{t("landing.hero.subtitle")}</p>
              <div className="bh-landing-hero-cta">
                <Link href="/signup" className="bh-landing-btn" data-variant="primary">
                  {t("landing.cta.start")}
                </Link>
                <Link href="/login" className="bh-landing-btn" data-variant="ghost-dark">
                  {t("landing.cta.login")}
                </Link>
              </div>
              <p className="bh-landing-hero-note">
                {t("landing.cta.haveAccount")} <Link href="/login">{t("landing.cta.login")}</Link>
                {" · "}
                <Link href="/reset-password">{t("landing.cta.forgot")}</Link>
              </p>
            </div>
            <BlueprintArt />
          </div>
        </div>
      </header>

      <main>
        <section className="bh-landing-section" aria-labelledby="landing-modules">
          <div className="bh-landing-inner">
            <h2 id="landing-modules">{t("landing.modules.title")}</h2>
            <p className="bh-landing-sub">{t("landing.modules.subtitle")}</p>
            <div className="bh-landing-cards">
              {modules.map((m) => (
                <div key={m.title} className="bh-landing-card" data-accent={m.accent ? "true" : undefined}>
                  <span className="bh-landing-icon">{m.icon}</span>
                  <h3>{m.title}</h3>
                  <p>{m.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="bh-landing-section" aria-labelledby="landing-apps">
          <div className="bh-landing-inner">
            <h2 id="landing-apps">{t("landing.apps.title")}</h2>
            <p className="bh-landing-sub" />
            <div className="bh-landing-cards">
              {apps.map((a) => (
                <div key={a.title} className="bh-landing-card" data-accent="true">
                  <span className="bh-landing-icon">{a.icon}</span>
                  <h3>{a.title}</h3>
                  <p>{a.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="bh-landing-section" aria-labelledby="landing-how">
          <div className="bh-landing-inner">
            <h2 id="landing-how">{t("landing.how.title")}</h2>
            <p className="bh-landing-sub" />
            <div className="bh-landing-steps">
              {[1, 2, 3].map((n) => (
                <div key={n} className="bh-landing-step">
                  <h3>{t(`landing.how.step${n}.title`)}</h3>
                  <p>{t(`landing.how.step${n}.desc`)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="bh-landing-section" aria-labelledby="landing-trust">
          <div className="bh-landing-inner">
            <h2 id="landing-trust">{t("landing.trust.title")}</h2>
            <p className="bh-landing-sub" />
            <div className="bh-landing-trust">
              <div className="bh-landing-trust-item">
                <IconLock size={18} />
                <span>{t("landing.trust.isolation")}</span>
              </div>
              <div className="bh-landing-trust-item">
                <IconUser size={18} />
                <span>{t("landing.trust.roles")}</span>
              </div>
              <div className="bh-landing-trust-item">
                <IconLanguage size={18} />
                <span>{t("landing.trust.languages")}</span>
              </div>
              <div className="bh-landing-trust-item">
                <IconOffline size={18} />
                <span>{t("landing.trust.offline")}</span>
              </div>
            </div>
          </div>
        </section>

        <div className="bh-landing-cta-band">
          <div className="bh-landing-inner">
            <div className="bh-landing-cta-inner">
              <h2>{t("landing.hero.title")}</h2>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Link href="/signup" className="bh-landing-btn" data-variant="primary">
                  {t("landing.cta.start")}
                </Link>
                <Link href="/login" className="bh-landing-btn" data-variant="ghost-dark">
                  {t("landing.cta.login")}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="bh-landing-footer">
        <div className="bh-landing-inner">
          <div className="bh-landing-footer-inner">
            <span>
              {t("app.title")} — {t("landing.footer.tagline")}
            </span>
            <a href="/api/docs/">{t("landing.footer.docs")}</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
