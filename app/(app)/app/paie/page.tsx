import Link from "next/link";
import { ChevronLeft, ChevronRight, SlidersHorizontal } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { ExpectedLines } from "@/components/payroll/expected-lines";
import { Button } from "@/components/ui/button";
import { fmt, formatEuro } from "@/lib/format";
import { combine } from "@/lib/payroll/engine";
import { requireUser } from "@/lib/server/dal";
import { expectedForMonth } from "@/lib/server/payroll";
import { CONTRACT_LABELS } from "@/lib/site";
import { todayKey } from "@/lib/time/tz";

export const metadata = { title: "Paie attendue" };

export default async function ExpectedPayPage({ searchParams }: PageProps<"/app/paie">) {
  const user = await requireUser();
  const sp = await searchParams;
  const m = typeof sp.mois === "string" && /^\d{4}-\d{2}$/.test(sp.mois) ? sp.mois : todayKey().slice(0, 7);
  const [year, month] = m.split("-").map(Number);
  const prev = month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
  const next = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
  const expected = await expectedForMonth(user.id, year, month);
  const total = combine(expected.map((e) => e.result));

  return (
    <>
      <PageHeader
        eyebrow="Moteur de paie"
        title={<span className="capitalize">{fmt.month(year, month)}</span>}
        description="Ce que vos bulletins devraient contenir, recalculé à partir de vos pointages et de vos taux."
        actions={
          <div className="flex gap-1">
            <Button asChild variant="outline" size="icon" aria-label="Mois précédent">
              <Link href={`/app/paie?mois=${prev}`}>
                <ChevronLeft aria-hidden />
              </Link>
            </Button>
            <Button asChild variant="outline" size="icon" aria-label="Mois suivant">
              <Link href={`/app/paie?mois=${next}`}>
                <ChevronRight aria-hidden />
              </Link>
            </Button>
          </div>
        }
      />
      {expected.length === 0 ? (
        <EmptyState art="chart" title="Aucun contrat sur ce mois" description="Créez un contrat et pointez vos heures pour voir votre paie attendue." />
      ) : (
        <div className="space-y-6">
          {expected.length > 1 && (
            <section className="rounded-3xl bg-ink p-5 text-paper dark:bg-card dark:text-foreground" aria-label="Total tous contrats">
              <p className="text-sm opacity-80">Tous contrats confondus ({expected.length} bulletins attendus)</p>
              <p className="figures mt-1 text-3xl font-semibold">
                {formatEuro(total.gross)} <span className="text-base font-normal opacity-80">brut</span>
              </p>
              <p className="figures text-sm opacity-80">Net payé : {formatEuro(total.netPaid)}{total.partial && " · paramétrage incomplet"}</p>
            </section>
          )}
          {expected.map((e) => (
            <section key={e.contract.id} className="rounded-3xl border bg-card p-5 shadow-card sm:p-6" aria-labelledby={`c-${e.contract.id}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{CONTRACT_LABELS[e.contract.type]}</p>
                  <h2 id={`c-${e.contract.id}`} className="text-2xl font-semibold">
                    {e.contract.label}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {e.profile ? `Profil du ${fmt.dateShort(e.profile.effectiveFrom)}` : "Aucun profil de paie"} · {e.result.hoursPaid.toLocaleString("fr-FR")} h payables
                  </p>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/app/contrats/${e.contract.id}/profil`}>
                    <SlidersHorizontal aria-hidden /> Taux
                  </Link>
                </Button>
              </div>
              {e.result.unconfigured.length > 0 && (
                <p className="mt-4 rounded-2xl bg-unset-soft px-4 py-3 text-sm text-unset">
                  {e.result.unconfigured.length} ligne(s) non paramétrée(s) : elles ne seront pas contrôlées tant que les taux ne sont pas saisis.
                </p>
              )}
              <div className="mt-4">
                <ExpectedLines result={e.result} />
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
