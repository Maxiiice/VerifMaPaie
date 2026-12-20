import Link from "next/link";
import { ChevronLeft, ChevronRight, FileDown, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmt } from "@/lib/format";
import { requireUser } from "@/lib/server/dal";
import { monthParam } from "@/lib/server/month-param";
import { getTimesheet } from "@/lib/server/timesheet";
import { formatMinutes } from "@/lib/time/tz";

export const metadata = { title: "Exporter mes heures" };

const shift = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1 + d, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
};

export default async function ExportPage({ searchParams }: PageProps<"/app/heures/export">) {
  const user = await requireUser();
  const { key, year, month } = monthParam((await searchParams).mois);
  const t = await getTimesheet(user.id, year, month);
  const worked = t.rows.reduce((s, r) => s + r.workedMinutes, 0);
  return (
    <section aria-labelledby="export-title" className="max-w-2xl rounded-3xl border bg-card p-5 shadow-card sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="export-title" className="text-2xl font-semibold capitalize">
          {fmt.month(year, month)}
        </h2>
        <div className="flex gap-1">
          <Button asChild variant="outline" size="icon" aria-label="Mois précédent">
            <Link href={`/app/heures/export?mois=${shift(year, month, -1)}`}>
              <ChevronLeft aria-hidden />
            </Link>
          </Button>
          <Button asChild variant="outline" size="icon" aria-label="Mois suivant">
            <Link href={`/app/heures/export?mois=${shift(year, month, 1)}`}>
              <ChevronRight aria-hidden />
            </Link>
          </Button>
        </div>
      </div>
      <p className="mt-2 text-muted-foreground">
        {t.rows.length} pointage(s) · <span className="figures">{formatMinutes(Math.round(worked))}</span> travaillées · {t.totals.length} contrat(s)
      </p>
      <p className="mt-4 text-sm text-muted-foreground">
        Le relevé détaille chaque pointage et les totaux par contrat (normales, complémentaires, supplémentaires, nuit, dimanche, férié, astreinte). Pratique à joindre à une
        réclamation ou à transmettre à votre agence.
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Button asChild size="lg" variant="marker">
          <a href={`/app/heures/export/pdf?mois=${key}`} download>
            <FileDown aria-hidden /> Relevé PDF
          </a>
        </Button>
        <Button asChild size="lg" variant="outline">
          <a href={`/app/heures/export/csv?mois=${key}`} download>
            <FileSpreadsheet aria-hidden /> Tableur (CSV)
          </a>
        </Button>
      </div>
    </section>
  );
}
