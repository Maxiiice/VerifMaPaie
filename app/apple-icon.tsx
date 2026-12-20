import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: 180, height: 180, background: "#1b2236", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: 96, height: 122, background: "#fbf8f1", borderRadius: 14, display: "flex", flexDirection: "column", justifyContent: "center", padding: 12, gap: 10 }}>
          <div style={{ height: 7, width: "60%", background: "#1b2236", borderRadius: 99 }} />
          <div style={{ height: 22, width: "100%", background: "#e3ec58", borderRadius: 5 }} />
          <div style={{ height: 7, width: "45%", background: "#1b2236", borderRadius: 99 }} />
        </div>
      </div>
    ),
    size,
  );
}
