import {
  publicRequestContext,
  resolutionHeaders,
  type PublicRequestContext,
} from "./bootstrap";
import { publicGet } from "./publicApi";
import type { PublicProjectCatalog, PublicProjectDetail } from "./types";

export async function fetchProjects(
  locale: string,
  filters: Record<string, string | undefined>,
  suppliedContext?: PublicRequestContext,
): Promise<PublicProjectCatalog | null> {
  const context = suppliedContext ?? (await publicRequestContext());
  if (!context.slug && !context.host) return null;
  const query = new URLSearchParams({ locale });
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  const result = await publicGet<PublicProjectCatalog>(
    `/projects/?${query.toString()}`,
    {
      headers: resolutionHeaders(context),
      noStore: true,
    },
  );
  return result.ok ? result.data : null;
}

export async function fetchProjectDetail(
  locale: string,
  slug: string,
  previewToken?: string | null,
  suppliedContext?: PublicRequestContext,
): Promise<PublicProjectDetail | null> {
  const context = suppliedContext ?? (await publicRequestContext());
  if (!context.slug && !context.host) return null;
  const query = new URLSearchParams({ locale });
  if (previewToken) query.set("preview_token", previewToken);
  const result = await publicGet<PublicProjectDetail>(
    `/projects/${encodeURIComponent(slug)}/?${query.toString()}`,
    {
      headers: resolutionHeaders(context),
      noStore: true,
    },
  );
  return result.ok ? result.data : null;
}
