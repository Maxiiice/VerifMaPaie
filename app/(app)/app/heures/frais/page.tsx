import { Trash2 } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { ExpenseForm } from "@/components/hours/expense-form";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { fmt, formatEuro, formatNumber } from "@/lib/format";
import { requireUser } from "@/lib/server/dal";
import { todayKey } from "@/lib/time/tz";
import { deleteExpenseAction } from "../actions";

export const metadata = { title: "Frais" };

const KIND = { MEAL: "Panier", KM: "Kilomètres", OTHER: "Autre" } as const;

export default async function ExpensesPage() {
  const user = await requireUser();
  const [contracts, expenses] = await Promise.all([
    db.contract.findMany({ where: { userId: user.id }, select: { id: true, label: true }, orderBy: { startDate: "desc" } }),
    db.expense.findMany({ where: { userId: user.id }, orderBy: { date: "desc" }, take: 60, include: { contract: { select: { label: true } } } }),
  ]);
  return (
    <>
      <PageHeader eyebrow="Heures" title="Frais" description="Paniers repas, kilomètres et autres frais remboursables." />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <section className="rounded-3xl border bg-card p-5 shadow-card sm:p-6" aria-label="Ajouter un frais">
          {contracts.length ? <ExpenseForm contracts={contracts} today={todayKey()} /> : <p className="text-sm text-muted-foreground">Créez d&apos;abord un contrat.</p>}
        </section>
        <section aria-label="Derniers frais">
          {expenses.length === 0 ? (
            <EmptyState art="inbox" title="Aucun frais" description="Les paniers et kilomètres saisis ici sont contrôlés sur le bulletin." />
          ) : (
            <ul className="divide-y rounded-3xl border bg-card shadow-card">
              {expenses.map((x) => (
                <li key={x.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {KIND[x.kind]} · <span className="figures">{x.kind === "OTHER" ? formatEuro(Number(x.amount)) : formatNumber(Number(x.quantity), "auto")}</span>
                      {x.kind === "KM" && " km"}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">
                      {fmt.dateShort(x.date)} · {x.contract.label}
                      {x.note ? ` · ${x.note}` : ""}
                    </p>
                  </div>
                  <form action={deleteExpenseAction}>
                    <input type="hidden" name="id" value={x.id} />
                    <Button variant="ghost" size="icon-sm" aria-label="Supprimer ce frais">
                      <Trash2 aria-hidden />
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
