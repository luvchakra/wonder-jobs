import { describe, expect, it, vi } from "vitest";

const { default: manifest } = await import("./manifest");

describe("web app manifest", () => {
  it("has everything browsers need to install it", async () => {
    const m = await manifest();
    expect(m).toMatchObject({ id: "/app", name: expect.any(String), short_name: "WonderWorks", start_url: "/app", scope: "/", display: "standalone" });
    expect(m.description).toBeTruthy();
    expect(m.theme_color).toBeTruthy();
    expect(m.background_color).toBeTruthy();
    const icons = m.icons ?? [];
    expect(icons.some((i) => i.sizes === "192x192")).toBe(true);
    expect(icons.some((i) => i.sizes === "512x512" && i.purpose === "any")).toBe(true);
    expect(icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable")).toBe(true);
  });

  it("lists itself as a related web app (same origin) so a tab can tell it's installed", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://wonderjobs.example");
    try {
      const m = await manifest();
      expect(m.related_applications).toEqual([{ platform: "webapp", url: "https://wonderjobs.example/manifest.webmanifest" }]);
      expect(m.prefer_related_applications).toBe(false);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("names a test deployment and versions its icons apart; production is unchanged", async () => {
    vi.stubEnv("NEXT_PUBLIC_WJ_ENV_LABEL", "test");
    try {
      const m = await manifest();
      expect(m.name).toBe("WonderWorks TEST");
      expect(m.short_name).toBe("WW TEST");
      expect((m.icons ?? []).every((i) => i.src.endsWith("-test"))).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
    const prod = await manifest();
    expect(prod.name).toBe("WonderWorks");
    expect((prod.icons ?? []).some((i) => i.src.includes("-test"))).toBe(false);
  });
});
