import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

/** Gabarit d'image Open Graph commun (titre éditorial + trait de surligneur). */
export function ogImage(title: string, kicker = "VérifMaPaie") {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#fbf8f1", color: "#1b2236" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 30, fontWeight: 700 }}>
          <div style={{ width: 54, height: 54, borderRadius: 14, background: "#1b2236", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 30, height: 10, background: "#e3ec58", borderRadius: 3 }} />
          </div>
          {kicker}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 72, lineHeight: 1.05, fontWeight: 700, letterSpacing: -2, maxWidth: 1000 }}>{title}</div>
          <div style={{ height: 18, width: 360, background: "#e3ec58", borderRadius: 6 }} />
        </div>
        <div style={{ fontSize: 26, opacity: 0.7 }}>Pointage des heures · vérification des bulletins de paie</div>
      </div>
    ),
    OG_SIZE,
  );
}
