import Link from "next/link";
import { Trash2 } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { LeaveForm } from "@/components/leave/leave-form";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { fmt, formatNumber } from "@/lib/format";
import { readProfileParams } from "@/lib/payroll/profile-schema";
import { requireUser } from "@/lib/server/dal";
import { profileAt } from "@/lib/server/hours";
import { completedMonths, leaveBalances, type LeaveBalance } from "@/lib/time/leave";
import { daysInMonth, fromParisLocal, todayKey } from "@/lib/time/tz";
import { deleteLeaveAction } from "./actions";

export const metadata = { title: "Congés et RTT" };

function Counter({ title, b, unit }: { title: string; b: LeaveBalance; unit: string }) {
  return (
    <div className="rounded-2xl bg-muted p-4">
      <p className="text-sm text-muted-foreground">{title}</p>
      <p className="figures text-3xl font-semibold">
        {formatNumber(b.balance, "auto")} <span className="text-base font-normal text-muted-foreground">{unit}</span>
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {b.configured ? `${formatNumber(b.acquired, "auto")} acquis` : "acquisition non paramétrée"}
        {b.adjustments > 0 && ` · +${formatNumber(b.adjustments, "auto")} ajustés`} · {formatNumber(b.taken, "auto")} pris
      </p>
    </div>
  );
}

export default async function LeavePage() {
  const user = await requireUser();
  const today = todayKey();
  const contracts = await db.contract.findMany({
    where: { userId: user.id },
    include: { profiles: true, leaves: { orderBy: { date: "desc" } } },
    orderBy: { startDate: "desc" },
  });

  return (
    <>
      <PageHeader
        eyebrow="Compteurs"
        title="Congés et RTT"
        description="Les jours acquis chaque mois viennent de votre profil de paie ; notez ici les jours pris et les reports."
      />
      {contracts.length === 0 ? (
        <EmptyState
          art="folder"
          title="Aucun contrat"
          description="Créez un contrat pour suivre vos congés."
          action={
            <Button asChild>
              <Link href="/app/contrats/nouveau">Créer un contrat</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="grid h-fit gap-4">
            {contracts.map((c) => {
              const months = completedMonths(c.startDate.toISOString().slice(0, 10), c.endDate?.toISOString().slice(0, 10) ?? null, today).map((key) => {
                const [y, m] = key.split("-").map(Number);
                const p = readProfileParams(profileAt(c.profiles, fromParisLocal(`${key}-${String(daysInMonth(y, m)).padStart(2, "0")}`))?.params);
                return { key, cpPerMonth: p.paidLeaveDaysPerMonth, rttPerMonth: p.rttDaysPerMonth };
              });
              const b = leaveBalances(months, c.leaves.map((l) => ({ kind: l.kind, days: l.days.toNumber() })));
              return (
                <section key={c.id} aria-labelledby={`leave-${c.id}`} className="rounded-3xl border bg-card p-5 shadow-card">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 id={`leave-${c.id}`} className="text-xl font-semibold">
                      {c.label}
                    </h2>
                    {!b.CP.configured && !b.RTT.configured && (
                      <Link href={`/app/contrats/${c.id}/profil`} className="text-sm underline underline-offset-4">
                        Paramétrer l&apos;acquisition
                      </Link>
                    )}
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <Counter title="Congés payés" b={b.CP} unit="j" />
                    <Counter title="RTT" b={b.RTT} unit="j" />
                  </div>
                  {c.leaves.length > 0 && (
                    <ul className="mt-4 divide-y text-sm">
                      {c.leaves.map((l) => (
                        <li key={l.id} className="flex items-center justify-between gap-3 py-2">
                          <span>
                            <span className="font-medium">{l.kind === "CP" ? "Congés payés" : "RTT"}</span> · {fmt.dateShort(l.date)}
                            {l.note && <span className="block text-xs text-muted-foreground">{l.note}</span>}
                          </span>
                          <span className="flex items-center gap-2">
                            <span className={l.days.toNumber() < 0 ? "figures text-gap" : "figures text-ok"}>
                              {l.days.toNumber() > 0 ? "+" : "−"}
                              {formatNumber(Math.abs(l.days.toNumber()), "auto")} j
                            </span>
                            <form action={deleteLeaveAction}>
                              <input type="hidden" name="id" value={l.id} />
                              <Button variant="ghost" size="icon-sm" aria-label={`Supprimer l'opération du ${fmt.dateShort(l.date)}`}>
                                <Trash2 aria-hidden />
                              </Button>
                            </form>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
          <aside className="h-fit rounded-3xl border bg-card p-5 shadow-card lg:sticky lg:top-8">
            <h2 className="mb-4 text-lg font-semibold">Noter une absence ou un report</h2>
            <LeaveForm contracts={contracts.map((c) => ({ id: c.id, label: c.label }))} today={today} />
          </aside>
        </div>
      )}
    </>
  );
}
