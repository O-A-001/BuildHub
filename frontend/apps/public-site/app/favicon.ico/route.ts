import { fetchBootstrap } from "../../lib/bootstrap";

const FALLBACK_ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#1d4ed8"/>
  <path d="M16 46V25l16-10 16 10v21H36V34h-8v12H16Z" fill="#fff"/>
</svg>`;

export async function GET(): Promise<Response> {
  const bootstrap = await fetchBootstrap();
  if (bootstrap?.branding.favicon) {
    return Response.redirect(bootstrap.branding.favicon, 307);
  }
  return new Response(FALLBACK_ICON, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
