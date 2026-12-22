import { describe, expect, it } from "vitest";
import { compareVersions, parseClientHeader, platformOf } from "@/lib/client-platform";

describe("plateforme cliente", () => {
  it("en-tête de l'application mobile", () => {
    expect(parseClientHeader("ios/1.4.0")).toEqual({ platform: "ios", version: "1.4.0" });
    expect(parseClientHeader("Android")).toEqual({ platform: "android", version: null });
    expect(parseClientHeader("windows/1.0")).toBeNull();
    expect(parseClientHeader("ios/<script>")).toBeNull();
    expect(parseClientHeader(null)).toBeNull();
  });

  it("web, PWA installée ou application", () => {
    expect(platformOf(null, undefined)).toBe("web");
    expect(platformOf(null, "pwa")).toBe("pwa");
    expect(platformOf("android/2.0.1", "pwa")).toBe("android");
    expect(platformOf("n'importe quoi", "autre")).toBe("web");
  });

  it("comparaison de versions", () => {
    expect(compareVersions("1.2.10", "1.2.9")).toBeGreaterThan(0);
    expect(compareVersions("1.2", "1.2.0")).toBe(0);
    expect(compareVersions("0.9.0", "1.0.0")).toBeLessThan(0);
  });
});
