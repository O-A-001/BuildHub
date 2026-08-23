"use client";

// `/inventory` ба `/units` кӯчонида шуд — ин ҷо танҳо равонасозӣ мемонад, то
// истинодҳои мавҷуда (аз ҷумла менюи асосӣ) канда нашаванд.

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loading } from "../projects/_shared/state";

export default function InventoryRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/units");
  }, [router]);

  return <Loading />;
}
