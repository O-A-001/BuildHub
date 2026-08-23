// Дублҳои тестии домени public-site.
//
// Ҳамон нақшаи `makeCrmHttp`-и тестҳои CRM: ба ҷои mock кардани ҳар метод, як
// `PublicSiteHttp`-и сабткунанда сохта мешавад ва ба ҲАМОН `createPublicSiteApi`
// дода мешавад — ҳамин тавр тестҳо РОҲҲОИ воқеӣ ва бадани воқеии дархостҳоро
// месанҷанд, на танзими худи mock-ро.
//
// Ҳеҷ маълумоти воқеӣ/PII нест — ҳамааш сохта.

import { createPublicSiteApi, type PublicSiteApi, type PublicSiteHttp } from "@buildhub/api-client";
import type {
  CompanyDomainDto,
  Paginated,
  PublicNavigationItemDto,
  PublicSiteSettingsDto,
} from "@buildhub/types";

export interface RecordedCall {
  path: string;
  body?: unknown;
  params?: unknown;
}

export interface HttpRecorder {
  getList: RecordedCall[];
  get: RecordedCall[];
  post: RecordedCall[];
  patch: RecordedCall[];
  del: string[];
}

/**
 * Ҷадвали роҳҳо: ҳар handler метавонад `undefined` диҳад — он гоҳ даъват
 * ҳамчун «роҳи интизорнашуда» бо хатои возеҳ меафтад, на бо дархости шабака.
 */
export interface PublicSiteRoutes {
  getList?: (path: string, params?: unknown) => Promise<Paginated<unknown>> | undefined;
  get?: (path: string) => Promise<unknown> | undefined;
  post?: (path: string, body?: unknown) => Promise<unknown> | undefined;
  patch?: (path: string, body: unknown) => Promise<unknown> | undefined;
}

export function makePublicSiteApiStub(routes: PublicSiteRoutes): {
  publicSite: PublicSiteApi;
  calls: HttpRecorder;
} {
  const calls: HttpRecorder = { getList: [], get: [], post: [], patch: [], del: [] };

  const http: PublicSiteHttp = {
    getList<T>(path: string, params?: unknown): Promise<Paginated<T>> {
      calls.getList.push({ path, params });
      const result = routes.getList?.(path, params);
      if (result === undefined) return Promise.reject(new Error(`unexpected getList ${path}`));
      return result as Promise<Paginated<T>>;
    },
    get<T>(path: string): Promise<T> {
      calls.get.push({ path });
      const result = routes.get?.(path);
      if (result === undefined) return Promise.reject(new Error(`unexpected get ${path}`));
      return result as Promise<T>;
    },
    post<T>(path: string, body?: unknown): Promise<T> {
      calls.post.push({ path, body });
      const result = routes.post?.(path, body);
      if (result === undefined) return Promise.reject(new Error(`unexpected post ${path}`));
      return result as Promise<T>;
    },
    patch<T>(path: string, body: unknown): Promise<T> {
      calls.patch.push({ path, body });
      const result = routes.patch?.(path, body);
      if (result === undefined) return Promise.reject(new Error(`unexpected patch ${path}`));
      return result as Promise<T>;
    },
    del(path: string): Promise<void> {
      calls.del.push(path);
      return Promise.resolve();
    },
    withVersion: (body, expectedVersion) => ({ ...body, expected_version: expectedVersion }),
  };

  return { publicSite: createPublicSiteApi(http), calls };
}

// --- сохторҳои домен ---------------------------------------------------------

export function makeSettings(
  overrides: Partial<PublicSiteSettingsDto> = {}
): PublicSiteSettingsDto {
  return {
    id: "ps-1",
    company: "company-1",
    status: "draft",
    is_enabled: true,
    published_at: null,
    site_name: "Сомонаи ширкат",
    tagline: "Хона аз боварӣ оғоз мешавад",
    logo: null,
    logo_dark: null,
    favicon: null,
    og_image: null,
    primary_color: "#1d4ed8",
    secondary_color: "#0f172a",
    accent_color: "#f59e0b",
    background_color: "#ffffff",
    surface_color: "#f8fafc",
    text_color: "#0f172a",
    heading_font: "Inter",
    body_font: "Inter",
    header_style: "default",
    footer_style: "default",
    contact_phone: "+992 00 000 0000",
    contact_email: "site@example.test",
    whatsapp: "",
    telegram: "",
    instagram: "",
    facebook: "",
    youtube: "",
    address: "Душанбе",
    map_lat: null,
    map_lng: null,
    supported_locales: ["tg", "ru"],
    default_locale: "tg",
    seo_title: "",
    seo_description: "",
    seo_keywords: "",
    robots_index: true,
    robots_follow: true,
    subdomain: "company-a",
    path_slug: "company-a",
    created_at: "2026-07-01T00:00:00Z",
    updated_at: "2026-07-02T00:00:00Z",
    row_version: 3,
    ...overrides,
  };
}

export function makeDomain(overrides: Partial<CompanyDomainDto> = {}): CompanyDomainDto {
  return {
    id: "dom-1",
    domain: "sites.example.test",
    domain_type: "custom",
    status: "pending",
    is_primary: false,
    verified_at: null,
    failure_reason: "",
    last_checked_at: null,
    check_attempts: 0,
    tls_status: "unknown",
    tls_checked_at: null,
    dns_instructions: {
      txt_record_type: "TXT",
      txt_record_name: "_buildhub-verify.sites.example.test",
      txt_record_value: "buildhub-site-verification=stub-token",
      target_record_type: "CNAME",
      target_record_name: "sites.example.test",
      target_record_value: "sites.buildhub.test",
      apex_requires_a_record: false,
    },
    created_at: "2026-07-01T00:00:00Z",
    updated_at: "2026-07-01T00:00:00Z",
    ...overrides,
  };
}

export function makeNavItem(
  overrides: Partial<PublicNavigationItemDto> = {}
): PublicNavigationItemDto {
  return {
    id: "nav-1",
    label_tg: "Асосӣ",
    label_ru: "Главная",
    label_en: "Home",
    destination_type: "route",
    route: "home",
    external_url: "",
    parent: null,
    order: 1,
    is_visible: true,
    open_in_new_tab: false,
    required_feature: "",
    created_at: "2026-07-01T00:00:00Z",
    updated_at: "2026-07-01T00:00:00Z",
    ...overrides,
  };
}
