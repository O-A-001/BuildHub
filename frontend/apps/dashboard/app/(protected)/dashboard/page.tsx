"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { Card } from "@buildhub/ui";
import { useLocale } from "../../locale";

export default function DashboardPage() {
  const { me, client } = useAuth();
  const { t } = useLocale();
  const [counts, setCounts] = useState<{ branches?: number; members?: number }>({});

  useEffect(() => {
    let active = true;
    async function load() {
      const next: { branches?: number; members?: number } = {};
      try {
        if (me?.permissions.includes("branch.view")) next.branches = (await client.branches()).count;
      } catch {
        /* ignore */
      }
      try {
        if (me?.permissions.includes("membership.view"))
          next.members = (await client.memberships()).count;
      } catch {
        /* ignore */
      }
      if (active) setCounts(next);
    }
    void load();
    return () => {
      active = false;
    };
  }, [client, me]);

  return (
    <div className="stack">
      <h1>{t("nav.dashboard")}</h1>
      <div className="row">
        {counts.branches !== undefined ? (
          <Card title={t("nav.branches")}>
            <div style={{ fontSize: 32, fontWeight: 700 }}>{counts.branches}</div>
          </Card>
        ) : null}
        {counts.members !== undefined ? (
          <Card title={t("nav.members")}>
            <div style={{ fontSize: 32, fontWeight: 700 }}>{counts.members}</div>
          </Card>
        ) : null}
      </div>
      <Card title={t("auth.profile")}>
        <div>{me?.user.full_name || me?.user.email}</div>
        <div className="muted">
          {t("auth.permissionsCount")}: {me?.permissions.length}
        </div>
      </Card>
    </div>
  );
}
