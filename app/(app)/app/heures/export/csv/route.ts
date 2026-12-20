import { getCurrentUser } from "@/lib/server/dal";
import { monthParam } from "@/lib/server/month-param";
import { getTimesheet } from "@/lib/server/timesheet";
import { timesheetCsv } from "@/lib/time/timesheet";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Non connecté", { status: 401 });
  const { key, year, month } = monthParam(new URL(req.url).searchParams.get("mois"));
  const t = await getTimesheet(user.id, year, month);
  return new Response(timesheetCsv(t.rows, t.totals), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="releve-heures-${key}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
