"use client";

import { useParams } from "next/navigation";

/** Сегменти динамикии масирро ҳамчун сатр бармегардонад ("" агар набошад). */
export function useRouteId(key: string): string {
  const params = useParams();
  const raw = params[key];
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) return raw[0] ?? "";
  return "";
}
