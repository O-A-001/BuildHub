"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { Button, EmptyState, IconInventory, IconLogout } from "@buildhub/ui";
import { AuthFrame } from "../components/AuthFrame";
import { useLocale } from "../locale";

/** Ҳарфҳои аввали ду калимаи аввали ном — барои аватари ширкат. */
function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

export default function SelectCompanyPage() {
  const { me, loading, selectCompany, logout } = useAuth();
  const { t } = useLocale();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !me) router.replace("/login");
  }, [me, loading, router]);

  async function choose(id: string) {
    await selectCompany(id);
    router.replace("/dashboard");
  }

  if (loading || !me) {
    return (
      <AuthFrame title={t("auth.selectCompany")}>
        <p role="status" className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("common.loading")}
        </p>
        <div aria-hidden="true" style={{ display: "grid", gap: 8 }}>
          <span className="bh-auth-skeleton" style={{ height: 58 }} />
          <span className="bh-auth-skeleton" style={{ height: 58 }} />
        </div>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title={t("auth.selectCompany")}>
      {me.companies.length === 0 ? (
        /* Роҳи сарбаста набошад: корбари бе узвият (масалан, ҳисоби платформа,
           ки нохост ба dashboard даромад) бояд фаҳмад, ки чӣ шуд, ва тавонад
           барояд. Матни `auth.noCompanies` мемонад — тестҳо онро мехонанд. */
        <EmptyState
          icon={<IconInventory />}
          title={t("auth.noCompanies")}
          hint={t("auth.noCompaniesHint")}
          action={
            <Button
              variant="secondary"
              icon={<IconLogout size={16} />}
              onClick={() => {
                void logout();
                router.replace("/login");
              }}
            >
              {t("auth.logout")}
            </Button>
          }
          style={{ paddingTop: 8, paddingBottom: 8, justifyItems: "start", textAlign: "left" }}
        />
      ) : (
        <ul className="bh-auth-list">
          {me.companies.map((c) => (
            <li key={c.id}>
              <span className="bh-auth-avatar" aria-hidden="true">
                {initialsOf(c.name)}
              </span>
              <div className="bh-auth-list-text">
                <strong>{c.name}</strong>
                <span>{c.job_title || c.slug}</span>
              </div>
              {/* Амали дуюмдараҷа: дар ин саҳифа ҳеҷ «амали асосии ягона» нест —
                  ҳар сатр интихоби баробар аст. */}
              <Button variant="secondary" onClick={() => choose(c.id)}>
                {t("auth.chooseCompany")}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </AuthFrame>
  );
}
