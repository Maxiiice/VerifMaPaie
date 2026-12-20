import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { fmt } from "@/lib/format";
import { frenchHolidays } from "@/lib/time/holidays";
import { addDays, daysInMonth, isoWeekday, keyFromParts, todayKey } from "@/lib/time/tz";
import { cn } from "cn";

const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"];
const WEEKDAYS_LONG = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

export function monthParam(year: number, month: number) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function MonthCalendar({
  year,
  month,
  selected,
  minutesByDay,
  alertDays,
  kindsByDay,
  hrefFor,
}: {
  year: number;
  month: number;
  selected: string;
  minutesByDay: Map<string, number>;
  alertDays: Set<string>;
  kindsByDay: Map<string, Set<string>>;
  hrefFor: (params: { mois?: string; jour?: string }) => string;
}) {
  const first = keyFromParts(year, month, 1);
  const lead = isoWeekday(first) - 1;
  const total = daysInMonth(year, month);
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: total }, (_, i) => keyFromParts(year, month, i + 1))];
  while (cells.length % 7) cells.push(null);
  const holidays = frenchHolidays(year);
  const today = todayKey();
  const prev = month === 1 ? monthParam(year - 1, 12) : monthParam(year, month - 1);
  const next = month === 12 ? monthParam(year + 1, 1) : monthParam(year, month + 1);

  return (
    <section aria-labelledby="cal-title" className="rounded-3xl border bg-card p-4 shadow-card sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 id="cal-title" className="text-2xl font-semibold capitalize">
          {fmt.month(year, month)}
        </h2>
        <div className="flex gap-1">
          <Link href={hrefFor({ mois: prev })} aria-label="Mois précédent" className="grid size-11 place-items-center rounded-xl hover:bg-muted">
            <ChevronLeft aria-hidden className="size-5" />
          </Link>
          <Link href={hrefFor({ mois: next })} aria-label="Mois suivant" className="grid size-11 place-items-center rounded-xl hover:bg-muted">
            <ChevronRight aria-hidden className="size-5" />
          </Link>
        </div>
      </div>
      <table className="w-full table-fixed border-separate border-spacing-1">
        <caption className="sr-only">Calendrier des heures travaillées, {fmt.month(year, month)}</caption>
        <thead>
          <tr>
            {WEEKDAYS.map((d, i) => (
              <th key={i} scope="col" abbr={WEEKDAYS_LONG[i]} className="pb-1 text-xs font-medium text-muted-foreground">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: cells.length / 7 }, (_, w) => (
            <tr key={w}>
              {cells.slice(w * 7, w * 7 + 7).map((key, i) => {
                if (!key) return <td key={i} />;
                const min = minutesByDay.get(key) ?? 0;
                const holiday = holidays.get(key);
                const isSel = key === selected;
                const kinds = kindsByDay.get(key);
                return (
                  <td key={key} className="p-0">
                    <Link
                      href={hrefFor({ jour: key })}
                      aria-current={isSel ? "date" : undefined}
                      aria-label={`${fmt.dayKey(key)}${holiday ? ` (${holiday})` : ""}${min ? `, ${Math.round((min / 60) * 100) / 100} heures` : ""}${alertDays.has(key) ? ", alerte" : ""}`}
                      className={cn(
                        "relative flex h-14 flex-col items-center justify-center rounded-xl text-sm transition-colors sm:h-16",
                        isSel ? "bg-foreground text-background" : min ? "bg-muted hover:bg-accent" : "hover:bg-muted",
                        holiday && !isSel && "ring-1 ring-marker ring-inset",
                      )}
                    >
                      <span className={cn("font-medium", key === today && !isSel && "marker")}>{Number(key.slice(8))}</span>
                      {min >= 6 && <span className="figures text-[0.7rem] opacity-80">{(Math.round((min / 60) * 10) / 10).toLocaleString("fr-FR")} h</span>}
                      <span className="absolute top-1 right-1 flex gap-0.5" aria-hidden>
                        {alertDays.has(key) && <span className="size-1.5 rounded-full bg-missing" />}
                        {kinds?.has("NIGHT") && <span className="size-1.5 rounded-full bg-chart-1" />}
                        {kinds?.has("ON_CALL") && <span className="size-1.5 rounded-full bg-unset" />}
                      </span>
                    </Link>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-3 rounded ring-1 ring-marker" aria-hidden /> férié</span>
        <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-missing" aria-hidden /> alerte</span>
        <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-chart-1" aria-hidden /> nuit</span>
        <span className="flex items-center gap-1.5"><span className="size-1.5 rounded-full bg-unset" aria-hidden /> astreinte</span>
      </p>
    </section>
  );
}

export { addDays };
