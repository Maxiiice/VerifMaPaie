import { Article, JsonLd } from "@/components/marketing/article";
import { getFaq } from "@/lib/server/content";

export const metadata = {
  title: "Questions fréquentes",
  description: "Taux, confidentialité, pointage hors ligne, suppression du compte : les réponses aux questions sur VérifMaPaie.",
  alternates: { canonical: "/faq" },
};

export default async function FaqPage() {
  const faq = await getFaq();
  return (
    <Article crumbs={[{ href: "/faq", label: "FAQ" }]} title="Questions fréquentes" lead="Tout ce qu'il faut savoir avant de confier vos heures et vos bulletins à VérifMaPaie.">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faq.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
        }}
      />
      <div className="not-prose grid gap-3">
        {faq.map((f) => (
          <details key={f.id} className="group rounded-2xl border bg-card p-5 open:shadow-card">
            <summary className="cursor-pointer list-none text-lg font-semibold marker:hidden">
              <span className="flex items-start justify-between gap-4">
                {f.question}
                <span aria-hidden className="mt-1 text-muted-foreground transition-transform group-open:rotate-45">
                  +
                </span>
              </span>
            </summary>
            <p className="mt-3 whitespace-pre-line text-muted-foreground">{f.answer}</p>
          </details>
        ))}
      </div>
    </Article>
  );
}
