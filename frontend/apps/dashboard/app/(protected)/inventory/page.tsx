"use client";

// `/inventory` ба `/units` кӯчонида шуд — ин ҷо танҳо равонасозӣ мемонад, то
// истинодҳои мавҷуда (аз ҷумла менюи асосӣ) канда нашаванд.

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "../../locale";

export default function InventoryRedirectPage() {
  const router = useRouter();
  const { t } = useLocale();

  useEffect(() => {
    router.replace("/units");
  }, [router]);

  return <div>{t("common.loading")}</div>;
}
