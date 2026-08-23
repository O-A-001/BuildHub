"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { BhLogo, bhColors } from "@buildhub/ui";
import { useLocale } from "./locale";

export default function Home() {
  const { me, loading, companyId } = useAuth();
  const { t } = useLocale();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!me) router.replace("/login");
    else if (!companyId) router.replace("/select-company");
    else router.replace("/dashboard");
  }, [me, loading, companyId, router]);

  // Экрани гузариш: ҳамон логотип ва ҳамон матни «Боркунӣ», ки дар саҳифаи
  // баъдӣ пайдо мешавад — на сатри тоҷикии сахткодшуда, ки ба забони
  // интихобшуда нигоҳ намекард.
  return (
    <div className="center" style={{ background: bhColors.surface }}>
      <div style={{ display: "grid", gap: 14, justifyItems: "center" }}>
        <BhLogo text={t("app.title")} size={17} />
        <p role="status" className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("common.loading")}
        </p>
      </div>
    </div>
  );
}
