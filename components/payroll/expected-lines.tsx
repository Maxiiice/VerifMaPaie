import { Badge } from "@/components/ui/badge";
import { formatEuro, formatNumber } from "@/lib/format";
import type { ExpectedLine, PayrollResult } from "@/lib/payroll/engine";

const STATUS = {
  COMPUTED: null,
  UNCONFIGURED: { label: "non paramétré", v: "unset" },
  DEFERRED: { label: "en fin de contrat", v: "outline" },
} as const;

function Row({ l }: { l: ExpectedLine }) {
  const s = STATUS[l.status];
  return (
    <tr className="border-t align-top">
      <th scope="row" className="py-2.5 pr-3 text-left font-normal">
        <span className="font-medium">{l.label}</span>
        {s && (
          <Badge variant={s.v} className="ml-2 align-middle">
            {s.label}
          </Badge>
        )}
        {l.note && l.status !== "COMPUTED" && <span className="block text-xs text-muted-foreground">{l.note}</span>}
      </th>
      <td className="figures py-2.5 text-right text-muted-foreground">{formatNumber(l.base)}</td>
      <td className="figures hidden py-2.5 text-right text-muted-foreground sm:table-cell">{formatNumber(l.rate, "auto")}</td>
      <td className="figures py-2.5 text-right font-medium">{l.category === "CONTRIBUTION" || l.category === "TAX" ? (l.amount == null ? "—" : `− ${formatEuro(l.amount)}`) : formatEuro(l.amount)}</td>
    </tr>
  );
}

export function ExpectedLines({ result }: { result: PayrollResult }) {
  const groups: { title: string; filter: (l: ExpectedLine) => boolean }[] = [
    { title: "Rémunération", filter: (l) => !["CONTRIBUTION", "TAX", "EXPENSE"].includes(l.category) },
    { title: "Cotisations salariales", filter: (l) => l.category === "CONTRIBUTION" },
    { title: "Impôt et frais", filter: (l) => l.category === "TAX" || l.category === "EXPENSE" },
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[22rem] text-sm">
        <caption className="sr-only">Lignes de paie attendues</caption>
        <thead>
          <tr className="text-xs tracking-wider text-muted-foreground uppercase">
            <th scope="col" className="pb-2 text-left font-medium">Libellé</th>
            <th scope="col" className="pb-2 text-right font-medium">Base</th>
            <th scope="col" className="hidden pb-2 text-right font-medium sm:table-cell">Taux</th>
            <th scope="col" className="pb-2 text-right font-medium">Montant</th>
          </tr>
        </thead>
        {groups.map((g) => {
          const rows = result.lines.filter(g.filter);
          if (!rows.length) return null;
          return (
            <tbody key={g.title}>
              <tr>
                <th colSpan={4} scope="rowgroup" className="pt-5 pb-1 text-left text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  {g.title}
                </th>
              </tr>
              {rows.map((l) => (
                <Row key={l.code} l={l} />
              ))}
            </tbody>
          );
        })}
      </table>
      <dl className="mt-5 grid gap-2 rounded-2xl bg-muted p-4 text-sm sm:grid-cols-2">
        <div className="flex justify-between gap-3">
          <dt>Salaire brut{result.grossPartial && " (incomplet)"}</dt>
          <dd className="figures font-semibold">{formatEuro(result.gross)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>Net avant impôt</dt>
          <dd className="figures font-semibold">{formatEuro(result.netBeforeTax)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>Prélèvement à la source</dt>
          <dd className="figures">{formatEuro(result.withholding)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="font-semibold">Net payé</dt>
          <dd className="figures text-lg font-semibold">{result.netPaid == null ? "—" : <span className="marker">{formatEuro(result.netPaid)}</span>}</dd>
        </div>
      </dl>
    </div>
  );
}
