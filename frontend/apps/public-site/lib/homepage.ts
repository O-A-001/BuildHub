import { publicGet } from "./publicApi";
import {
  publicRequestContext,
  resolutionHeaders,
  type PublicRequestContext,
} from "./bootstrap";
import type { PublicHomepage } from "./types";

export async function fetchHomepage(
  locale: string,
  previewToken?: string | null,
  suppliedContext?: PublicRequestContext,
): Promise<PublicHomepage | null> {
  const context = suppliedContext ?? (await publicRequestContext());
  if (!context.slug && !context.host) return null;
  const query = new URLSearchParams({ locale });
  if (previewToken) query.set("preview_token", previewToken);
  const result = await publicGet<PublicHomepage>(
    `/homepage/?${query.toString()}`,
    {
      headers: resolutionHeaders(context),
      noStore: true,
    },
  );
  if (!result.ok || !result.data || !Array.isArray(result.data.sections))
    return null;
  return result.data;
}
