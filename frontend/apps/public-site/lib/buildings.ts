import {
  publicRequestContext,
  resolutionHeaders,
  type PublicRequestContext,
} from "./bootstrap";
import { publicGet } from "./publicApi";
import type {
  PublicBuildingCard,
  PublicBuildingDetail,
  PublicFloorDetail,
} from "./types";

export async function fetchBuildings(
  locale: string,
  projectSlug: string,
  suppliedContext?: PublicRequestContext,
): Promise<PublicBuildingCard[] | null> {
  const context = suppliedContext ?? (await publicRequestContext());
  if (!context.slug && !context.host) return null;
  const query = new URLSearchParams({ locale });
  const result = await publicGet<{
    count: number;
    results: PublicBuildingCard[];
  }>(
    `/projects/${encodeURIComponent(projectSlug)}/buildings/?${query.toString()}`,
    { headers: resolutionHeaders(context), noStore: true },
  );
  return result.ok ? result.data.results : null;
}

export async function fetchBuildingDetail(
  locale: string,
  projectSlug: string,
  buildingSlug: string,
  previewToken?: string | null,
  suppliedContext?: PublicRequestContext,
): Promise<PublicBuildingDetail | null> {
  const context = suppliedContext ?? (await publicRequestContext());
  if (!context.slug && !context.host) return null;
  const query = new URLSearchParams({ locale });
  if (previewToken) query.set("preview_token", previewToken);
  const result = await publicGet<PublicBuildingDetail>(
    `/projects/${encodeURIComponent(projectSlug)}/buildings/${encodeURIComponent(buildingSlug)}/?${query.toString()}`,
    { headers: resolutionHeaders(context), noStore: true },
  );
  return result.ok ? result.data : null;
}

export async function fetchFloorDetail(
  locale: string,
  projectSlug: string,
  buildingSlug: string,
  floorIdentifier: string,
  previewToken?: string | null,
  suppliedContext?: PublicRequestContext,
): Promise<PublicFloorDetail | null> {
  const context = suppliedContext ?? (await publicRequestContext());
  if (!context.slug && !context.host) return null;
  const query = new URLSearchParams({ locale });
  if (previewToken) query.set("preview_token", previewToken);
  const result = await publicGet<PublicFloorDetail>(
    `/projects/${encodeURIComponent(projectSlug)}/buildings/${encodeURIComponent(buildingSlug)}/floors/${encodeURIComponent(floorIdentifier)}/?${query.toString()}`,
    { headers: resolutionHeaders(context), noStore: true },
  );
  return result.ok ? result.data : null;
}
