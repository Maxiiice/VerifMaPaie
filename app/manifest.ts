import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
    name: "VérifMaPaie",
    short_name: "VérifMaPaie",
    description: "Pointage des heures et vérification des bulletins de paie.",
    lang: "fr",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fbf8f1",
    theme_color: "#fbf8f1",
    categories: ["productivity", "finance", "business"],
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Pointer", url: "/app", icons: [{ src: "/icons/96", sizes: "96x96" }] },
      { name: "Vérifier un bulletin", url: "/app/bulletins/nouveau", icons: [{ src: "/icons/96", sizes: "96x96" }] },
    ],
  };
}
