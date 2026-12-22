import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, Eye, FileText, UserRoundCog } from "lucide-react";
import { ActionForm } from "@/components/forms/action-form";
import { AdminHeader, Stat } from "@/components/admin/stat";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { db } from "@/lib/db";
import { fmt, formatDuration, formatEuro } from "@/lib/format";
import { logDataView } from "@/lib/server/audit";
import { requireAdmin } from "@/lib/server/dal";
import { IMPERSONATION_MINUTES } from "@/lib/server/impersonation";
import { monthParam } from "@/lib/server/month-param";
import { formatParamValue, PARAM_LABEL } from "./params";
import { CONTRACT_LABELS, ENTRY_KIND_LABELS } from "@/lib/site";
import { adminResetPasswordAction, deleteUserAction, setUserStatusAction } from "../../actions";

export const metadata = { title: "Fiche utilisateur" };

function ReasonField({ id }: { id: string }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Motif (inscrit au journal d&apos;audit)</Label>
      <Textarea id={id} name="reason" required minLength={10} maxLength={500} rows={2} />
    </div>
  );
}

const PARSE = {
  PENDING: { label: "En attente", v: "unset" },
  PARSED: { label: "Lu", v: "ok" },
  NEEDS_REVIEW: { label: "À relire", v: "missing" },
  FAILED: { label: "Illisible", v: "gap" },
} as const;

const EXPENSE = { MEAL: "Repas", KM: "Kilomètres", OTHER: "Autre frais" } as const;

const shiftMonth = (key: string, d: number) => {
  const [y, m] = key.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + d, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
};

/** Toutes les données d'un compte : contrats et profils, pointages et frais du mois, congés, bulletins. */
async function personalData(userId: string, monthKey: string) {
  const [y, m] = monthKey.split("-").map(Number);
  const from = new Date(Date.UTC(y, m - 1, 1) - 2 * 86400_000);
  const to = new Date(Date.UTC(y, m, 1) + 86400_000);
  const inMonth = (d: Date) => d.toISOString().slice(0, 7) === monthKey;
  const [contracts, entries, expenses, leaves, payslips] = await Promise.all([
    db.contract.findMany({
      where: { userId },
      orderBy: { startDate: "desc" },
      include: {
        missions: { orderBy: { startDate: "desc" } },
        profiles: { orderBy: { effectiveFrom: "desc" } },
        _count: { select: { entries: true } },
      },
    }),
    db.timeEntry.findMany({ where: { userId, start: { gte: from, lt: to } }, orderBy: { start: "asc" }, include: { contract: { select: { label: true } } } }),
    db.expense.findMany({ where: { userId, date: { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) } }, orderBy: { date: "asc" } }),
    db.leaveEntry.findMany({ where: { userId }, orderBy: { date: "desc" }, include: { contract: { select: { label: true } } } }),
    db.payslip.findMany({
      where: { userId },
      orderBy: { periodMonth: "desc" },
      include: {
        contract: { select: { label: true } },
        checks: { orderBy: { createdAt: "desc" }, take: 1, include: { findings: { where: { status: { in: ["MISMATCH", "MISSING"] } } } } },
      },
    }),
  ]);
  // Fenêtre élargie pour attraper les postes de nuit ; on ne garde que ceux qui commencent dans le mois (heure de Paris approchée par la date ISO).
  return { contracts, entries: entries.filter((e) => inMonth(new Date(e.start.getTime() + 2 * 3600_000))), expenses, leaves, payslips };
}

export default async function AdminUserPage({ params, searchParams }: PageProps<"/admin/utilisateurs/[id]">) {
  const admin = await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true, email: true, name: true, role: true, status: true, isDemo: true, totpEnabled: true, createdAt: true, lastSeenAt: true, onboardedAt: true,
      _count: { select: { contracts: true, entries: true, payslips: true, pushSubscriptions: true } },
    },
  });
  if (!user) notFound();
  let monthKey = typeof sp.mois === "string" ? monthParam(sp.mois).key : null;
  if (!monthKey) {
    const last = await db.timeEntry.findFirst({ where: { userId: user.id }, orderBy: { start: "desc" }, select: { start: true } });
    monthKey = last ? last.start.toISOString().slice(0, 7) : monthParam(null).key;
  }
  const [data, history] = await Promise.all([
    personalData(user.id, monthKey),
    db.auditLog.findMany({ where: { targetUserId: user.id }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  if (user.id !== admin.id) await logDataView(admin, user.id, "VIEW_USER_DATA", { mois: monthKey });
  const manageable = user.role !== "SUPER_ADMIN" && user.id !== admin.id;
  const [my, mm] = monthKey.split("-").map(Number);
  const workedMinutes = data.entries.reduce((t, e) => t + (e.end ? Math.max(0, (e.end.getTime() - e.start.getTime()) / 60000 - e.breakMinutes) : 0), 0);

  return (
    <>
      <Link href="/admin/utilisateurs" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Utilisateurs
      </Link>
      <AdminHeader
        title={user.email}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {user.name ?? "Sans nom"}
            <Badge variant={user.status === "ACTIVE" ? "ok" : "gap"}>{user.status === "ACTIVE" ? "Actif" : "Suspendu"}</Badge>
            {user.role === "SUPER_ADMIN" && <Badge variant="marker">Administrateur</Badge>}
            {user.isDemo && <Badge variant="unset">Démo</Badge>}
          </span>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Inscription" value={<span className="text-xl">{fmt.dateShort(user.createdAt)}</span>} hint={user.onboardedAt ? "Onboarding terminé" : "Onboarding non terminé"} />
        <Stat label="Dernière visite" value={<span className="text-xl">{user.lastSeenAt ? fmt.dateShort(user.lastSeenAt) : "—"}</span>} hint={user.totpEnabled ? "2FA activée" : "2FA non activée"} />
        <Stat label="Contrats / pointages" value={`${user._count.contracts} / ${user._count.entries}`} />
        <Stat label="Bulletins" value={user._count.payslips} hint={`${user._count.pushSubscriptions} appareil(s) abonné(s) aux rappels`} />
      </div>

      {manageable && (
        <section aria-labelledby="as-title" className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4">
          <UserRoundCog className="size-5 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <h2 id="as-title" className="font-semibold">Agir dans son espace</h2>
            <p className="text-sm text-muted-foreground">
              Vous voyez l&apos;application comme cet utilisateur et pouvez modifier ses données ({IMPERSONATION_MINUTES} min au plus). Début et fin
              sont inscrits au journal.
            </p>
          </div>
          <form action={`/admin/utilisateurs/${user.id}/incarner`} method="post">
            <button type="submit" className="inline-flex h-10 items-center rounded-full bg-foreground px-4 text-sm font-semibold text-background">
              Se connecter en tant que
            </button>
          </form>
        </section>
      )}

      <section aria-labelledby="data-title" className="mt-8 grid gap-8">
        <div>
          <h2 id="data-title" className="flex items-center gap-2 text-xl font-semibold">
            <Eye className="size-5" aria-hidden /> Données du compte
          </h2>
          <p className="text-sm text-muted-foreground">Accès direct administrateur : cette consultation est inscrite au journal d&apos;audit.</p>
        </div>

        <div>
          <h3 className="mb-2 font-semibold">Contrats et profils de paie</h3>
          {data.contracts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun contrat.</p>
          ) : (
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
              {data.contracts.map((c) => (
                <li key={c.id} className="rounded-xl border bg-card p-4 text-sm">
                  <p className="font-medium">
                    {c.label} <Badge variant="outline">{CONTRACT_LABELS[c.type]}</Badge> {c.status !== "ACTIVE" && <Badge variant="unset">{c.status}</Badge>}
                  </p>
                  <p className="text-muted-foreground">
                    {c.employerName}
                    {c.clientCompany ? ` → ${c.clientCompany}` : ""} · du {fmt.dateShort(c.startDate)}
                    {c.endDate ? ` au ${fmt.dateShort(c.endDate)}` : ""} · {Number(c.weeklyHours)} h/sem. · {c._count.entries} pointages
                  </p>
                  {c.missions.length > 0 && (
                    <p className="mt-1 text-muted-foreground">Missions : {c.missions.map((mi) => mi.label).join(", ")}</p>
                  )}
                  {c.profiles.length === 0 ? (
                    <p className="mt-2 text-muted-foreground">Aucun profil de paie.</p>
                  ) : (
                    <div className="mt-2 grid gap-1">
                      {c.profiles.map((pr) => {
                        const entriesP = Object.entries((pr.params ?? {}) as Record<string, unknown>).filter(([, v]) => v !== null && v !== "" && v !== undefined && !(Array.isArray(v) && v.length === 0));
                        return (
                          <details key={pr.id} className="rounded-lg bg-muted/50 px-3 py-2">
                            <summary className="cursor-pointer">
                              Profil applicable au {fmt.dateShort(pr.effectiveFrom)} · {pr.source === "PAYSLIP" ? "pré-rempli depuis un bulletin" : "saisi"} · {entriesP.length} valeur(s)
                            </summary>
                            <dl className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5">
                              {entriesP.map(([k, v]) => (
                                <div key={k} className="contents">
                                  <dt className="text-muted-foreground">{PARAM_LABEL[k] ?? k}</dt>
                                  <dd className="figures text-right">{formatParamValue(v)}</dd>
                                </div>
                              ))}
                            </dl>
                          </details>
                        );
                      })}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">
              Pointages de {fmt.month(my, mm)} <span className="font-normal text-muted-foreground">· {formatDuration(Math.round(workedMinutes))} travaillées</span>
            </h3>
            <nav aria-label="Changer de mois" className="flex gap-1">
              <Link href={`?mois=${shiftMonth(monthKey, -1)}`} className="inline-flex size-9 items-center justify-center rounded-full border" aria-label="Mois précédent">
                <ChevronLeft className="size-4" aria-hidden />
              </Link>
              <Link href={`?mois=${shiftMonth(monthKey, 1)}`} className="inline-flex size-9 items-center justify-center rounded-full border" aria-label="Mois suivant">
                <ChevronRight className="size-4" aria-hidden />
              </Link>
            </nav>
          </div>
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <table className="w-full text-sm">
              <caption className="sr-only">Pointages du mois</caption>
              <thead className="bg-muted/60 text-left">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Jour</th>
                  <th scope="col" className="px-3 py-2 font-medium">Horaires</th>
                  <th scope="col" className="px-3 py-2 font-medium">Pause</th>
                  <th scope="col" className="px-3 py-2 font-medium">Type</th>
                  <th scope="col" className="px-3 py-2 font-medium">Contrat</th>
                </tr>
              </thead>
              <tbody>
                {data.entries.map((e) => (
                  <tr key={e.id} className="border-t">
                    <td className="px-3 py-2">{fmt.dateShort(e.start)}</td>
                    <td className="figures px-3 py-2">
                      {fmt.time(e.start)} – {e.end ? fmt.time(e.end) : "en cours"}
                    </td>
                    <td className="px-3 py-2">{formatDuration(e.breakMinutes)}</td>
                    <td className="px-3 py-2">{ENTRY_KIND_LABELS[e.kind]}</td>
                    <td className="px-3 py-2">
                      {e.contract.label}
                      {e.note ? <span className="block text-xs text-muted-foreground">{e.note}</span> : null}
                    </td>
                  </tr>
                ))}
                {data.entries.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                      Aucun pointage ce mois-ci.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {data.expenses.length > 0 && (
            <ul className="mt-3 grid gap-1 text-sm">
              {data.expenses.map((x) => (
                <li key={x.id}>
                  {fmt.dateShort(x.date)} · {EXPENSE[x.kind]} × {Number(x.quantity)}
                  {x.amount != null ? ` · ${formatEuro(Number(x.amount))}` : ""}
                  {x.note ? ` — ${x.note}` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="mb-2 font-semibold">Congés</h3>
          {data.leaves.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune ligne de congés.</p>
          ) : (
            <ul className="grid gap-1 text-sm">
              {data.leaves.map((l) => (
                <li key={l.id}>
                  {fmt.dateShort(l.date)} · {l.kind} · {Number(l.days) > 0 ? "+" : ""}
                  {Number(l.days)} j · {l.contract.label}
                  {l.note ? ` — ${l.note}` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="mb-2 font-semibold">Bulletins et rapports ({data.payslips.length})</h3>
          {data.payslips.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun bulletin.</p>
          ) : (
            <ul className="grid gap-2">
              {data.payslips.map((p) => {
                const check = p.checks[0];
                return (
                  <li key={p.id} className="rounded-xl border bg-card p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">
                        {fmt.month(p.periodMonth.getUTCFullYear(), p.periodMonth.getUTCMonth() + 1)} · {p.contract?.label ?? "sans contrat"}{" "}
                        <Badge variant={PARSE[p.parseStatus].v}>{PARSE[p.parseStatus].label}</Badge>
                      </p>
                      <Link href={`/admin/utilisateurs/${user.id}/bulletins/${p.id}`} prefetch={false} className="inline-flex items-center gap-1 underline-offset-4 hover:underline">
                        <FileText className="size-4" aria-hidden /> Fichier original
                      </Link>
                    </div>
                    <p className="text-muted-foreground">
                      Brut {formatEuro(p.grossAmount == null ? null : Number(p.grossAmount))} · Net payé {formatEuro(p.netPaid == null ? null : Number(p.netPaid))}
                      {p.parseError ? ` · ${p.parseError}` : ""}
                    </p>
                    {check ? (
                      <div className="mt-1">
                        <p>
                          Score {check.score} % — {check.summary}
                        </p>
                        {check.findings.length > 0 && (
                          <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                            {check.findings.map((f) => (
                              <li key={f.id}>
                                {f.label} : attendu {formatEuro(f.expected == null ? null : Number(f.expected))}, lu {formatEuro(f.actual == null ? null : Number(f.actual))}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ) : (
                      <p className="text-muted-foreground">Pas encore contrôlé.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <section aria-labelledby="actions-title" className="mt-10">
        <h2 id="actions-title" className="mb-3 text-xl font-semibold">Actions sur le compte</h2>
        {!manageable ? (
          <p className="text-sm text-muted-foreground">Les comptes administrateurs (et le vôtre) se gèrent avec le script CLI, pas depuis ce panneau.</p>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border bg-card p-4">
              <h3 className="mb-2 font-semibold">{user.status === "ACTIVE" ? "Suspendre" : "Réactiver"}</h3>
              <ActionForm action={setUserStatusAction} submitLabel={user.status === "ACTIVE" ? "Suspendre le compte" : "Réactiver le compte"} variant="outline" resetOnSuccess>
                <input type="hidden" name="userId" value={user.id} />
                <input type="hidden" name="status" value={user.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE"} />
                <ReasonField id="status-reason" />
              </ActionForm>
            </div>
            <div className="rounded-2xl border bg-card p-4">
              <h3 className="mb-2 font-semibold">Réinitialiser le mot de passe</h3>
              <ActionForm action={adminResetPasswordAction} submitLabel="Envoyer un lien" variant="outline" resetOnSuccess>
                <input type="hidden" name="userId" value={user.id} />
                <ReasonField id="reset-reason" />
              </ActionForm>
            </div>
            <div className="rounded-2xl border border-gap/40 bg-card p-4">
              <h3 className="mb-2 font-semibold text-gap">Supprimer le compte</h3>
              <ActionForm action={deleteUserAction} submitLabel="Supprimer définitivement" variant="destructive">
                <input type="hidden" name="userId" value={user.id} />
                <ReasonField id="delete-reason" />
                <div className="grid gap-1.5">
                  <Label htmlFor="delete-confirm">Tapez SUPPRIMER</Label>
                  <Input id="delete-confirm" name="confirm" required autoComplete="off" />
                </div>
              </ActionForm>
            </div>
          </div>
        )}
      </section>

      <section aria-labelledby="history-title" className="mt-10">
        <h2 id="history-title" className="mb-3 text-xl font-semibold">Dernières actions d&apos;administration</h2>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune.</p>
        ) : (
          <ul className="grid gap-1 text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex flex-wrap gap-x-2">
                <span className="figures text-muted-foreground">
                  {fmt.dateShort(h.createdAt)} {fmt.time(h.createdAt)}
                </span>
                <span className="font-medium">{h.action}</span>
                <span className="text-muted-foreground">par {h.actorEmail}</span>
                <span className="min-w-0 break-words">— {h.reason}</span>
              </li>
            ))}
          </ul>
        )}
        <Link href={`/admin/audit?q=${encodeURIComponent(user.id)}`} className="mt-2 inline-block text-sm underline underline-offset-4">
          Tout le journal pour ce compte
        </Link>
      </section>
    </>
  );
}
