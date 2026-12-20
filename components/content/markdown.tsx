import Link from "next/link";
import { parseMarkdown, type Inline } from "@/lib/markdown";

function Inlines({ c }: { c: Inline[] }) {
  return (
    <>
      {c.map((i, k) => {
        switch (i.t) {
          case "text":
            return i.v;
          case "code":
            return <code key={k}>{i.v}</code>;
          case "strong":
            return (
              <strong key={k}>
                <Inlines c={i.c} />
              </strong>
            );
          case "em":
            return (
              <em key={k}>
                <Inlines c={i.c} />
              </em>
            );
          case "link":
            return i.href.startsWith("/") ? (
              <Link key={k} href={i.href}>
                <Inlines c={i.c} />
              </Link>
            ) : (
              <a key={k} href={i.href} rel="noopener noreferrer nofollow" target={i.href.startsWith("http") ? "_blank" : undefined}>
                <Inlines c={i.c} />
              </a>
            );
        }
      })}
    </>
  );
}

/** Rendu des pages éditées en Markdown (aucun HTML brut interprété). */
export function Markdown({ source, className }: { source: string; className?: string }) {
  return (
    <div className={className ?? "prose-app"}>
      {parseMarkdown(source).map((b, k) => {
        switch (b.t) {
          case "h":
            return b.level === 2 ? (
              <h2 key={k} id={b.id}>
                <Inlines c={b.c} />
              </h2>
            ) : (
              <h3 key={k} id={b.id}>
                <Inlines c={b.c} />
              </h3>
            );
          case "p":
            return (
              <p key={k}>
                <Inlines c={b.c} />
              </p>
            );
          case "quote":
            return (
              <blockquote key={k}>
                <Inlines c={b.c} />
              </blockquote>
            );
          case "hr":
            return <hr key={k} />;
          case "ul":
          case "ol": {
            const L = b.t;
            return (
              <L key={k}>
                {b.items.map((it, j) => (
                  <li key={j}>
                    <Inlines c={it} />
                  </li>
                ))}
              </L>
            );
          }
        }
      })}
    </div>
  );
}
