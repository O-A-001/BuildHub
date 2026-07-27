"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../locale";

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { me, loading, companyId, logout, hasPermission } = useAuth();
  const { t, setLocale } = useLocale();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!me) router.replace("/login");
    else if (!companyId) router.replace("/select-company");
  }, [me, loading, companyId, router]);

  if (loading || !me || !companyId) return <div className="center">{t("common.loading")}</div>;

  const nav: Array<[string, string, string | null]> = [
    ["/dashboard", t("nav.dashboard"), null],
    ["/projects", t("nav.projects"), "project.view"],
    ["/inventory", t("nav.inventory"), "unit.view"],
    ["/crm/dashboard", t("crm.navigation.crm"), "crm_contact.view"],
    ["/members", t("nav.members"), "membership.view"],
    ["/branches", t("nav.branches"), "branch.view"],
    ["/audit", t("nav.audit"), "audit.view"],
  ];

  return (
    <div>
      <nav className="nav">
        <strong>BuildHub</strong>
        {nav.map(([href, label, perm]) =>
          !perm || hasPermission(perm) ? (
            <Link key={href} href={href}>
              {label}
            </Link>
          ) : null
        )}
        <span style={{ marginLeft: "auto" }} />
        <button className="muted" onClick={() => setLocale("tg")}>TJ</button>
        <button className="muted" onClick={() => setLocale("ru")}>RU</button>
        <span className="muted">{me.user.email}</span>
        <button className="muted" onClick={() => { void logout(); router.replace("/login"); }}>
          {t("auth.logout")}
        </button>
      </nav>
      <main className="container">{children}</main>
    </div>
  );
}
