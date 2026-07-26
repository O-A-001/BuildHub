"use client";

// `/inventory/import` ба `/units/import` кӯчонида шуд; параметри `building`
// нигоҳ дошта мешавад, то истинодҳои кӯҳна кор кунанд.

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "../../../locale";

function InventoryImportRedirect() {
  const router = useRouter();
  const params = useSearchParams();
  const { t } = useLocale();
  const search = params.toString();

  useEffect(() => {
    router.replace(search ? `/units/import?${search}` : "/units/import");
  }, [router, search]);

  return <div>{t("common.loading")}</div>;
}

export default function InventoryImportRedirectPage() {
  return (
    <Suspense fallback={<div />}>
      <InventoryImportRedirect />
    </Suspense>
  );
}
