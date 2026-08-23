"use client";

// `/inventory/import` ба `/units/import` кӯчонида шуд; параметри `building`
// нигоҳ дошта мешавад, то истинодҳои кӯҳна кор кунанд.

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loading } from "../../projects/_shared/state";

function InventoryImportRedirect() {
  const router = useRouter();
  const params = useSearchParams();
  const search = params.toString();

  useEffect(() => {
    router.replace(search ? `/units/import?${search}` : "/units/import");
  }, [router, search]);

  return <Loading />;
}

export default function InventoryImportRedirectPage() {
  return (
    <Suspense fallback={<div />}>
      <InventoryImportRedirect />
    </Suspense>
  );
}
