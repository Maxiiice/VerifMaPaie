import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText, Lock, ShieldCheck } from "lucide-react";
import { ActionForm } from "@/components/admin/action-form";
import { AdminHeader, Stat } from "@/components/admin/stat";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { db } from "@/lib/db";
import { fmt, formatDuration, formatEuro } from "@/lib/format";
import { activeDataAccess, DATA_ACCESS_MINUTES } from "@/lib/server/audit";
import { requireAdmin } from "@/lib/server/dal";
import { CONTRACT_LABELS } from "@/lib/site";
import { adminResetPasswordAction, deleteUserAction, grantDataAccessAction, setUserStatusAction } from "../../actions";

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

async function personalData(userId: string) {
  const [contracts, entries, payslips] = await Promise.all([
    db.contract.findMany({ where: { userId }, orderBy: { startDate: "desc" }, include: { _count: { select: { entries: true, missions: true, profiles: true } } } }),
    db.timeEntry.findMany({ where: { userId }, orderBy: { start: "desc" }, take: 30, include: { contract: { select: { label: true } } } }),
    db.payslip.findMany({
      where: { userId },
      orderBy: { periodMonth: "desc" },
      take: 24,
      include: { checks: { orderBy: { createdAt: "desc" }, take: 1, include: { findings: { where: { status: { in: ["MISMATCH", "MISSING"] } }, take: 6 } } } },
    }),
  ]);
  return { contracts, entries, payslips };
}

export default async function AdminUserPage({ params }: PageProps<"/admin/utilisateurs/[id]">) {
  const admin = await requireAdmin();
  const { id } = await params;
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true, email: true, name: true, role: true, status: true, isDemo: true, totpEnabled: true, createdAt: true, lastSeenAt: true, onboardedAt: true,
      _count: { select: { contracts: true, entries: true, payslips: true, pushSubscriptions: true } },
    },
  });
  if (!user) notFound();
  const [access, history] = await Promise.all([
    activeDataAccess(admin.id, user.id),
    db.auditLog.findMany({ where: { targetUserId: user.id }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  const data = access ? await personalData(user.id) : null;
  const manageable = user.role !== "SUPER_ADMIN" && user.id !== admin.id;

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

      <section aria-labelledby="data-title" className="mt-8">
        <h2 id="data-title" className="mb-3 flex items-center gap-2 text-xl font-semibold">
          {access ? <ShieldCheck className="size-5 text-ok" aria-hidden /> : <Lock className="size-5" aria-hidden />} Données personnelles
        </h2>
        {!access || !data ? (
          <div className="max-w-xl rounded-2xl border bg-card p-5">
            <p className="mb-4 text-sm text-muted-foreground">
              Les contrats, pointages et bulletins de cet utilisateur sont masqués. Ouvrir l&apos;accès exige un motif ; il est valable {DATA_ACCESS_MINUTES} minutes et
              apparaît dans le journal d&apos;audit, consultable et non modifiable.
            </p>
            <ActionForm action={grantDataAccessAction} submitLabel="Ouvrir l'accès">
              <input type="hidden" name="userId" value={user.id} />
              <ReasonField id="access-reason" />
            </ActionForm>
          </div>
        ) : (
          <div className="grid gap-6">
            <p className="rounded-xl bg-ok-soft px-4 py-2 text-sm text-ok">
              Accès ouvert le {fmt.dateShort(access.createdAt)} à {fmt.time(access.createdAt)} — motif : « {access.reason} »
            </p>
            <div>
              <h3 className="mb-2 font-semibold">Contrats</h3>
              {data.contracts.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucun contrat.</p>
              ) : (
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 md:grid-cols-2">
                  {data.contracts.map((c) => (
                    <li key={c.id} className="rounded-xl border bg-card p-3 text-sm">
                      <p className="font-medium">
                        {c.label} <Badge variant="outline">{CONTRACT_LABELS[c.type]}</Badge>
                      </p>
                      <p className="text-muted-foreground">
                        {c.employerName}
                        {c.clientCompany ? ` → ${c.clientCompany}` : ""} · depuis le {fmt.dateShort(c.startDate)}
                        {c.endDate ? ` jusqu'au ${fmt.dateShort(c.endDate)}` : ""} · {Number(c.weeklyHours)} h/sem.
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {c._count.entries} pointages · {c._count.missions} missions · {c._count.profiles} version(s) de profil de paie
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-2 font-semibold">30 derniers pointages</h3>
              <div className="overflow-x-auto rounded-2xl border bg-card">
                <table className="w-full text-sm">
                  <caption className="sr-only">Derniers pointages</caption>
                  <thead className="bg-muted/60 text-left">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">Jour</th>
                      <th scope="col" className="px-3 py-2 font-medium">Horaires</th>
                      <th scope="col" className="px-3 py-2 font-medium">Pause</th>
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
                        <td className="px-3 py-2">{e.contract.label}</td>
                      </tr>
                    ))}
                    {data.entries.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
                          Aucun pointage.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <div>
              <h3 className="mb-2 font-semibold">Bulletins et rapports</h3>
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
                            {fmt.month(p.periodMonth.getUTCFullYear(), p.periodMonth.getUTCMonth() + 1)}{" "}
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
          </div>
        )}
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
