"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { Button, Card } from "@buildhub/ui";
import { useLocale } from "../locale";

export default function SelectCompanyPage() {
  const { me, loading, selectCompany } = useAuth();
  const { t } = useLocale();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !me) router.replace("/login");
  }, [me, loading, router]);

  async function choose(id: string) {
    await selectCompany(id);
    router.replace("/dashboard");
  }

  if (loading || !me) return <div className="center">{t("common.loading")}</div>;

  return (
    <div className="center">
      <div style={{ width: 420 }}>
        <Card title={t("auth.selectCompany")}>
          <div className="stack">
            {me.companies.length === 0 ? (
              <div className="muted">{t("auth.noCompanies")}</div>
            ) : (
              me.companies.map((c) => (
                <div key={c.id} className="row" style={{ justifyContent: "space-between" }}>
                  <div>
                    <strong>{c.name}</strong>
                    <div className="muted">{c.job_title || c.slug}</div>
                  </div>
                  <Button onClick={() => choose(c.id)}>{t("auth.chooseCompany")}</Button>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
