import { ImageResponse } from "next/og";

const SIZES = { "96": 96, "192": 192, "512": 512, maskable: 512 } as const;

export function generateStaticParams() {
  return Object.keys(SIZES).map((size) => ({ size }));
}

export async function GET(_req: Request, ctx: RouteContext<"/icons/[size]">) {
  const { size: key } = await ctx.params;
  const size = SIZES[key as keyof typeof SIZES] ?? 192;
  const maskable = key === "maskable";
  const pad = maskable ? size * 0.2 : size * 0.12;
  const inner = size - pad * 2;
  return new ImageResponse(
    (
      <div style={{ width: size, height: size, background: "#1b2236", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: maskable ? 0 : size * 0.22 }}>
        <div style={{ width: inner * 0.62, height: inner * 0.8, background: "#fbf8f1", borderRadius: inner * 0.09, display: "flex", flexDirection: "column", justifyContent: "center", padding: inner * 0.07, gap: inner * 0.07 }}>
          <div style={{ height: inner * 0.05, width: "60%", background: "#1b2236", borderRadius: 99 }} />
          <div style={{ height: inner * 0.15, width: "100%", background: "#e3ec58", borderRadius: inner * 0.03 }} />
          <div style={{ height: inner * 0.05, width: "45%", background: "#1b2236", borderRadius: 99 }} />
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}
