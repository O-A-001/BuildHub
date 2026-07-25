"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";

export default function Home() {
  const { me, loading, companyId } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!me) router.replace("/login");
    else if (!companyId) router.replace("/select-company");
    else router.replace("/dashboard");
  }, [me, loading, companyId, router]);

  return <div className="center">Боркунӣ...</div>;
}
