import { ok, unauthorized } from "@/lib/server/api";
import { contractView, entryView } from "@/lib/server/api-views";
import { getCurrentUser } from "@/lib/server/dal";
import { getMonthData } from "@/lib/server/hours";
import { monthParam } from "@/lib/server/month-param";
import { expectedForMonth } from "@/lib/server/payroll";

/** Relevé d'un mois (?mois=AAAA-MM) : pointages, compteurs par contrat, alertes et paie attendue. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const { key, year, month } = monthParam(new URL(req.url).searchParams.get("mois"));
  const [data, expected] = await Promise.all([getMonthData(user.id, year, month), expectedForMonth(user.id, year, month).catch(() => [])]);
  return ok({
    month: key,
    from: data.from,
    to: data.to,
    entries: data.entries.map(entryView),
    contracts: data.perContract.map(({ contract, counters, days }) => ({
      contract: contractView(contract),
      counters,
      // Minutes travaillées par jour (pour le calendrier)
      days: Object.fromEntries([...days].map(([d, s]) => [d, s.workedMinutes])),
      expected: (() => {
        const e = expected.find((x) => x.contract.id === contract.id);
        if (!e) return null;
        const r = e.result;
        return { gross: r.gross, grossPartial: r.grossPartial, netBeforeTax: r.netBeforeTax, netPaid: r.netPaid, hoursPaid: r.hoursPaid, unconfigured: r.unconfigured };
      })(),
    })),
    alerts: data.alerts,
  });
}
