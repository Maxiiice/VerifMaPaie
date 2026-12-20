"use client";

import { useCallback, useSyncExternalStore } from "react";

export type ThemePref = "light" | "dark" | "system";
type Resolved = "light" | "dark";

function subscribe(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-theme-pref"] });
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const onMq = () => {
    if ((localStorage.getItem("vmp-theme") ?? "system") === "system") apply("system");
  };
  mq.addEventListener("change", onMq);
  return () => {
    mo.disconnect();
    mq.removeEventListener("change", onMq);
  };
}

function apply(pref: ThemePref) {
  const dark = pref === "dark" || (pref === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  document.documentElement.setAttribute("data-theme-pref", pref);
  const meta = document.querySelector('meta[name="theme-color"]:not([media])');
  meta?.setAttribute("content", dark ? "#151a2b" : "#fbf8f1");
}

export function useTheme() {
  const resolved = useSyncExternalStore<Resolved>(
    subscribe,
    () => (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light"),
    () => "light",
  );
  const pref = useSyncExternalStore<ThemePref>(
    subscribe,
    () => (document.documentElement.getAttribute("data-theme-pref") as ThemePref) ?? "system",
    () => "system",
  );
  const setTheme = useCallback((next: ThemePref) => {
    try {
      localStorage.setItem("vmp-theme", next);
    } catch {}
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (doc.startViewTransition && !reduce) doc.startViewTransition(() => apply(next));
    else apply(next);
  }, []);
  return { theme: pref, resolvedTheme: resolved, setTheme };
}
