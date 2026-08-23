"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { LOCALES } from "@buildhub/i18n";
import {
  IconCalendar,
  IconChevronRight,
  IconDefect,
  IconDocuments,
  IconEquipment,
  IconExternal,
  IconInspection,
  IconLogout,
  IconMaterial,
  IconOffline,
  IconSuccess,
  IconTrendUp,
  IconUser,
  type BhIconProps,
} from "@buildhub/ui";

import { useLocale } from "../../../locale";
import { visibleFieldMoreItems } from "../../../features/field/navigation";
import {
  FieldBadge,
  FieldGuard,
  FieldPageHeader,
  fieldCardStyle,
  fieldColors,
  fieldRoutes,
  fieldSectionTitleStyle,
  useOnline,
} from "../../../features/field/shared";

// Экрани «Бештар» — ҳисоб, забон ва ҳолати барнома.
//
// *** ЧАРО МАҲЗ ИН ЭКРАН МАЗМУНИ ВОҚЕӢ ДОРАД ***
// Ҳамаи экранҳои дигар ба маълумоти сервер такя мекунанд ва бе API холӣ
// мемонанд. Ин экран чунин нест: забон, почтаи корбар, ҳолати шабака ва
// баромадан аллакай дар мизоҷ ҳастанд. Сохтани «ҷои холии зебо» дар ҳолате, ки
// мазмуни воқеӣ имконпазир аст, корбарро бе роҳи баромадан мемонд.
//
// Гейти иҷозат надорад: ин экрани ХУДИ корбар аст. Бастани он ба коде, ки ҳеҷ
// кас талаб намекунад, корбари воридшударо бе тугмаи «Баромадан» мемонд.
//
// *** ЧАРО ЗАБОН ИН ҶО, НА ДАР НАВОРИ БОЛОӢ ***
// Дар dashboard интихоби забон дар навори болост, вале дар телефон навори болоӣ
// умуман нест — ҷои он ба сарлавҳаи экран дода шудааст. Танзимоти нодир ба
// «Бештар» меравад, ҳамон тавре ки дар ҳар барномаи мобилӣ.

/**
 * Икони экранҳои «Бештар» аз рӯи суроға — танҳо намоиш; реестри
 * `navigation.ts` қарордоди роҳу иҷозат аст ва икон намедонад. Суроғаи ношинос
 * бе икон мемонад ва ҳамоно кор мекунад.
 */
const MORE_ICONS: Readonly<Record<string, (props: BhIconProps) => JSX.Element>> = {
  "/field/daily-report": IconCalendar,
  "/field/progress": IconTrendUp,
  "/field/inspections": IconInspection,
  "/field/defects": IconDefect,
  "/field/documents": IconDocuments,
  "/field/materials": IconMaterial,
  "/field/equipment": IconEquipment,
};

export default function FieldMorePage() {
  const { me, logout, hasPermission } = useAuth();
  const { t, locale, setLocale } = useLocale();
  const router = useRouter();
  const online = useOnline();

  // Экранҳое, ки дар навори панҷбандаи поёнӣ ҷой надоранд. Сабаби пурраи
  // мавҷудияти ин рӯйхат дар `features/field/navigation.ts` навишта шудааст:
  // бе он се экран (`daily-report`, `progress`, `documents`) дар ТАМОМИ барнома
  // ягон истиноди даромад надоштанд ва танҳо бо навиштани дастии суроға кушода
  // мешуданд.
  const screens = visibleFieldMoreItems(hasPermission);

  return (
    <FieldGuard>
      <FieldPageHeader title={t("field.more.title")} />

      <div style={{ display: "grid", gap: 16 }}>
        {screens.length === 0 ? null : (
          <section style={fieldCardStyle} data-testid="field-more-screens">
            <h2 style={{ ...fieldSectionTitleStyle, marginBottom: 10 }}>{t("field.nav.label")}</h2>
            <nav aria-label={t("field.nav.label")} style={{ display: "grid", gap: 8 }}>
              {screens.map((item) => {
                const Icon = MORE_ICONS[item.href];
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="bhfl-btn"
                    style={{ justifyContent: "space-between", textAlign: "left" }}
                    data-testid={`field-more-link-${item.href}`}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      {Icon === undefined ? null : <Icon size={20} />}
                      <span style={{ overflowWrap: "anywhere" }}>{t(item.labelKey)}</span>
                    </span>
                    <IconChevronRight size={18} style={{ color: fieldColors.textMuted }} />
                  </Link>
                );
              })}
            </nav>
          </section>
        )}

        <section style={fieldCardStyle}>
          <h2 style={{ ...fieldSectionTitleStyle, marginBottom: 10 }}>{t("field.more.account")}</h2>
          <p
            style={{
              margin: 0,
              display: "flex",
              alignItems: "center",
              gap: 10,
              fontSize: 16,
              overflowWrap: "anywhere",
            }}
          >
            <span className="bhfl-mark" style={{ width: 36, height: 36, flex: "0 0 auto" }} aria-hidden="true">
              <IconUser size={18} />
            </span>
            <span style={{ minWidth: 0 }}>{me?.user.email ?? "—"}</span>
          </p>
        </section>

        <section style={fieldCardStyle}>
          <h2 style={{ ...fieldSectionTitleStyle, marginBottom: 10 }}>{t("field.more.connection")}</h2>
          {/* §28: ҳолат матн дорад, на танҳо ранг — нуқтаи сабз дар нури офтоб
              аз хокистарӣ фарқ намекунад. */}
          <FieldBadge
            tone={online ? "success" : "warning"}
            icon={online ? <IconSuccess size={14} /> : <IconOffline size={14} />}
            label={online ? t("field.shell.online") : t("field.shell.offline")}
          />
        </section>

        <section style={fieldCardStyle}>
          <h2 style={{ ...fieldSectionTitleStyle, marginBottom: 10 }}>{t("field.more.language")}</h2>
          {/* Забонҳо аз `LOCALES` меоянд, на аз рӯйхати дастӣ: забони нав худ ба
              худ тугма мегирад — ҳамон қоидаи `(protected)/layout.tsx`. Ҳолати
              интихобшуда аз `aria-pressed` меояд (варақаи `bhfl-`). */}
          <div role="group" aria-label={t("field.more.language")} className="bhfl-segment">
            {LOCALES.map((code) => (
              <button
                key={code}
                type="button"
                className="bhfl-btn"
                aria-pressed={code === locale}
                onClick={() => setLocale(code)}
              >
                {t(`locale.${code}`)}
              </button>
            ))}
          </div>
        </section>

        <section style={fieldCardStyle}>
          <h2 style={{ ...fieldSectionTitleStyle, marginBottom: 10 }}>{t("field.more.app")}</h2>
          <div style={{ display: "grid", gap: 8 }}>
            {/*
              Гузариш ба версияи пурра. Дар режими `standalone` ин суроға БЕРУН
              аз доираи `/field/` аст ва браузерро мекушояд — ва ин ҷо маҳз
              ҳамин рафтори ДУРУСТ аст: корбар ошкоро версияи компютериро
              мехоҳад ва бояд онро дар браузери пурра бо ҳамаи бахшҳо бигирад.
            */}
            <Link href="/dashboard" className="bhfl-btn">
              <span>{t("field.more.openDashboard")}</span>
              <IconExternal size={16} />
            </Link>
            <p style={{ margin: 0, fontSize: 13, color: fieldColors.textMuted }}>
              {t("field.more.openDashboardHint")}
            </p>
          </div>
        </section>

        <button
          type="button"
          className="bhfl-btn bhfl-btn-danger"
          onClick={() => {
            void logout();
            router.replace(fieldRoutes.login);
          }}
        >
          <IconLogout size={18} />
          <span>{t("field.more.logout")}</span>
        </button>
      </div>
    </FieldGuard>
  );
}
