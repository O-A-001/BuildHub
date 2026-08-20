"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { LOCALES } from "@buildhub/i18n";

import { useLocale } from "../../../locale";
import { visibleFieldMoreItems } from "../../../features/field/navigation";
import {
  FieldBadge,
  FieldGuard,
  FieldPageHeader,
  fieldCardStyle,
  fieldRoutes,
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
            <h2 style={{ margin: "0 0 8px", fontSize: 14, color: "#64748b" }}>
              {t("field.nav.label")}
            </h2>
            <nav aria-label={t("field.nav.label")} style={{ display: "grid", gap: 8 }}>
              {screens.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="bhfl-btn"
                  style={{ display: "block" }}
                  data-testid={`field-more-link-${item.href}`}
                >
                  {t(item.labelKey)}
                </Link>
              ))}
            </nav>
          </section>
        )}

        <section style={fieldCardStyle}>
          <h2 style={{ margin: "0 0 8px", fontSize: 14, color: "#64748b" }}>
            {t("field.more.account")}
          </h2>
          <p style={{ margin: 0, fontSize: 16, wordBreak: "break-all" }}>{me?.user.email ?? "—"}</p>
        </section>

        <section style={fieldCardStyle}>
          <h2 style={{ margin: "0 0 8px", fontSize: 14, color: "#64748b" }}>
            {t("field.more.connection")}
          </h2>
          {/* §28: ҳолат матн дорад, на танҳо ранг — нуқтаи сабз дар нури офтоб
              аз хокистарӣ фарқ намекунад. */}
          <FieldBadge
            tone={online ? "success" : "warning"}
            label={online ? t("field.shell.online") : t("field.shell.offline")}
          />
        </section>

        <section style={fieldCardStyle}>
          <h2 style={{ margin: "0 0 8px", fontSize: 14, color: "#64748b" }}>
            {t("field.more.language")}
          </h2>
          {/* Забонҳо аз `LOCALES` меоянд, на аз рӯйхати дастӣ: забони нав худ ба
              худ тугма мегирад — ҳамон қоидаи `(protected)/layout.tsx`. */}
          <div role="group" aria-label={t("field.more.language")} style={{ display: "grid", gap: 8 }}>
            {LOCALES.map((code) => (
              <button
                key={code}
                type="button"
                className="bhfl-btn"
                aria-pressed={code === locale}
                style={
                  code === locale
                    ? { borderColor: "#2563eb", color: "#2563eb" }
                    : undefined
                }
                onClick={() => setLocale(code)}
              >
                {t(`locale.${code}`)}
              </button>
            ))}
          </div>
        </section>

        <section style={fieldCardStyle}>
          <h2 style={{ margin: "0 0 8px", fontSize: 14, color: "#64748b" }}>
            {t("field.more.app")}
          </h2>
          <div style={{ display: "grid", gap: 8 }}>
            {/*
              Гузариш ба версияи пурра. Дар режими `standalone` ин суроға БЕРУН
              аз доираи `/field/` аст ва браузерро мекушояд — ва ин ҷо маҳз
              ҳамин рафтори ДУРУСТ аст: корбар ошкоро версияи компютериро
              мехоҳад ва бояд онро дар браузери пурра бо ҳамаи бахшҳо бигирад.
            */}
            <Link href="/dashboard" className="bhfl-btn" style={{ display: "block" }}>
              {t("field.more.openDashboard")}
            </Link>
            <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>
              {t("field.more.openDashboardHint")}
            </p>
          </div>
        </section>

        <button
          type="button"
          className="bhfl-btn"
          style={{ color: "#b91c1c", borderColor: "#fecaca" }}
          onClick={() => {
            void logout();
            router.replace(fieldRoutes.login);
          }}
        >
          {t("field.more.logout")}
        </button>
      </div>
    </FieldGuard>
  );
}
