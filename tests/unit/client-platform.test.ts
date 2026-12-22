import { describe, expect, it } from "vitest";
import { compareVersions, nativeClientOf, parseClientHeader, platformOf } from "@/lib/client-platform";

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

  it("application reconnue à son agent utilisateur", () => {
    const ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 VerifMaPaieApp/ios/1.3.0";
    expect(nativeClientOf(null, ua)).toBe("ios/1.3.0");
    expect(nativeClientOf("android/2.0.0", ua)).toBe("android/2.0.0");
    expect(nativeClientOf(null, "Mozilla/5.0 (Linux; Android 16) Chrome/141.0 Mobile Safari/537.36")).toBeNull();
    expect(platformOf(null, "pwa", ua)).toBe("ios");
    expect(platformOf(null, undefined, "Mozilla/5.0 (Linux; Android 16; wv) VerifMaPaieApp/android/1.0.0")).toBe("android");
  });

  it("comparaison de versions", () => {
    expect(compareVersions("1.2.10", "1.2.9")).toBeGreaterThan(0);
    expect(compareVersions("1.2", "1.2.0")).toBe(0);
    expect(compareVersions("0.9.0", "1.0.0")).toBeLessThan(0);
  });
});
