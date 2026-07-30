import { beforeEach, describe, expect, it, vi } from "vitest";

import { fetchBootstrap } from "../../../lib/bootstrap";
import { GET } from "../route";

vi.mock("../../../lib/bootstrap", () => ({
  fetchBootstrap: vi.fn(),
}));

const mockedFetchBootstrap = vi.mocked(fetchBootstrap);

describe("tenant favicon route", () => {
  beforeEach(() => {
    mockedFetchBootstrap.mockReset();
  });

  it("redirects to the public tenant favicon", async () => {
    mockedFetchBootstrap.mockResolvedValue({
      branding: {
        favicon: "https://cdn.example.test/tenant/favicon.ico",
      },
    } as Awaited<ReturnType<typeof fetchBootstrap>>);

    const response = await GET();

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://cdn.example.test/tenant/favicon.ico",
    );
  });

  it("serves a cacheable fallback icon when tenant branding has no favicon", async () => {
    mockedFetchBootstrap.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/svg+xml");
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
    expect(await response.text()).toContain("<svg");
  });
});
