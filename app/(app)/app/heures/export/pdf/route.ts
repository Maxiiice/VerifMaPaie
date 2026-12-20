import { fmt } from "@/lib/format";
import { createDoc } from "@/lib/pdf/doc";
import { getCurrentUser } from "@/lib/server/dal";
import { monthParam } from "@/lib/server/month-param";
import { getTimesheet } from "@/lib/server/timesheet";
import { ENTRY_KIND_LABELS, SITE } from "@/lib/site";
import { formatMinutes } from "@/lib/time/tz";

const h = (min: number) => formatMinutes(Math.round(min));

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Non connecté", { status: 401 });
  const { key, year, month } = monthParam(new URL(req.url).searchParams.get("mois"));
  const t = await getTimesheet(user.id, year, month);
  const title = `Relevé d'heures — ${fmt.month(year, month)}`;
  const doc = await createDoc({ title, landscape: true, footer: "VérifMaPaie" });
  doc.accent();
  doc.text(title, { size: 18, bold: true });
  doc.text(`${user.name ?? user.email} · édité le ${new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}`, { muted: true });
  doc.space(10);
  doc.table(
    [
      { title: "Date", width: 9 },
      { title: "Contrat", width: 16 },
      { title: "Mission", width: 12 },
      { title: "Début", width: 6, align: "right" },
      { title: "Fin", width: 6, align: "right" },
      { title: "Pause", width: 6, align: "right" },
      { title: "Durée", width: 7, align: "right" },
      { title: "Type", width: 8 },
      { title: "Note", width: 22 },
    ],
    t.rows.map((r) => [fmt.dayKey(r.date), r.contract, r.mission ?? "", r.start, r.end ?? "en cours", `${r.breakMinutes} min`, h(r.workedMinutes), ENTRY_KIND_LABELS[r.kind], r.note ?? ""]),
  );
  doc.space(16);
  doc.text("Totaux par contrat", { bold: true, size: 12 });
  doc.space(4);
  doc.table(
    [
      { title: "Contrat", width: 18 },
      { title: "Travaillé", width: 8, align: "right" },
      { title: "Normal", width: 8, align: "right" },
      { title: "Complém.", width: 8, align: "right" },
      { title: "Supp.", width: 8, align: "right" },
      { title: "Nuit", width: 7, align: "right" },
      { title: "Dimanche", width: 8, align: "right" },
      { title: "Férié", width: 7, align: "right" },
      { title: "Astreinte", width: 8, align: "right" },
      { title: "Jours", width: 6, align: "right" },
    ],
    t.totals.map(({ contract, counters: c }) => [
      contract,
      h(c.workedMinutes),
      h(c.normalMinutes),
      h(c.complementary.reduce((s, x) => s + x.minutes, 0)),
      h(c.overtime.reduce((s, x) => s + x.minutes, 0)),
      h(c.nightMinutes),
      h(c.sundayMinutes),
      h(c.holidayMinutes),
      h(c.onCallMinutes),
      String(c.daysWorked),
    ]),
  );
  doc.space(14);
  doc.text(SITE.disclaimer, { size: 7.5, muted: true });
  return new Response(new Uint8Array(await doc.save()), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="releve-heures-${key}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
