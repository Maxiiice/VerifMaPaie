import Link from "next/link";
import { Download, LogOut, ShieldCheck } from "lucide-react";
import { logoutAction } from "@/app/(public)/(auth)/actions";
import { PageHeader } from "@/components/app/page-header";
import { AppLockSetting } from "@/components/native/app-lock-setting";
import { ActionForm } from "@/components/forms/action-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { db } from "@/lib/db";
import { fmt } from "@/lib/format";
import { requireUser } from "@/lib/server/dal";
import { changePasswordAction, deleteAccountAction, updateNameAction } from "./actions";

export const metadata = { title: "Mon compte" };

function Card({ title, children, tone }: { title: string; children: React.ReactNode; tone?: "danger" }) {
  return (
    <section className={`rounded-3xl border bg-card p-5 shadow-card ${tone === "danger" ? "border-gap/40" : ""}`}>
      <h2 className={`mb-3 text-xl font-semibold ${tone === "danger" ? "text-gap" : ""}`}>{title}</h2>
      {children}
    </section>
  );
}

export default async function AccountPage() {
  const user = await requireUser();
  const [account, accesses] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { createdAt: true, email: true, name: true } }),
    db.auditLog.count({ where: { targetUserId: user.id, action: { in: ["ACCESS_USER_DATA", "VIEW_USER_DATA", "VIEW_PAYSLIP_FILE", "IMPERSONATE_START"] } } }),
  ]);
  return (
    <>
      <PageHeader title="Mon compte" description={`${account.email} · inscrit le ${fmt.dateShort(account.createdAt)}`} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Card title="Profil">
          <ActionForm action={updateNameAction} submitLabel="Enregistrer" variant="outline">
            <div className="grid gap-1.5">
              <Label htmlFor="acc-name">Prénom ou nom affiché</Label>
              <Input id="acc-name" name="name" defaultValue={account.name ?? ""} maxLength={120} autoComplete="name" />
            </div>
          </ActionForm>
        </Card>

        {!user.isDemo && (
          <Card title="Mot de passe">
            <ActionForm action={changePasswordAction} submitLabel="Changer le mot de passe" variant="outline">
              <div className="grid gap-1.5">
                <Label htmlFor="acc-current">Mot de passe actuel</Label>
                <Input id="acc-current" name="current" type="password" autoComplete="current-password" required />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="acc-next">Nouveau mot de passe</Label>
                <Input id="acc-next" name="next" type="password" autoComplete="new-password" required minLength={10} />
                <p className="text-xs text-muted-foreground">10 caractères minimum, lettres et chiffres. Vous serez reconnecté.</p>
              </div>
            </ActionForm>
          </Card>
        )}

        <AppLockSetting />

        <Card title="Mes données">
          <p className="mb-3 text-sm text-muted-foreground">
            Téléchargez tout ce que VérifMaPaie conserve sur vous : contrats, profils de paie, pointages, frais, bulletins lus et rapports, congés, et la
            liste des accès d&apos;un administrateur à vos données.
          </p>
          <Button asChild variant="outline">
            <a href="/app/compte/export" download>
              <Download aria-hidden /> Exporter mes données (JSON)
            </a>
          </Button>
          <p className="mt-4 flex items-start gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              {accesses === 0
                ? "Aucun administrateur n'a consulté vos données."
                : `${accesses} consultation(s) de vos données par un administrateur, toutes inscrites au journal (détail dans l'export).`}{" "}
              <Link href="/confidentialite" className="underline underline-offset-4">
                Politique de confidentialité
              </Link>
            </span>
          </p>
        </Card>

        <Card title="Session">
          <form action={logoutAction}>
            <Button type="submit" variant="outline">
              <LogOut aria-hidden /> Se déconnecter
            </Button>
          </form>
        </Card>

        <Card title="Supprimer mon compte" tone="danger">
          <p className="mb-3 text-sm text-muted-foreground">
            Suppression immédiate et définitive du compte, des pointages, des bulletins (fichiers chiffrés compris) et des rapports. Pensez à exporter vos
            données avant.
          </p>
          <ActionForm action={deleteAccountAction} submitLabel="Supprimer définitivement" variant="destructive">
            {!user.isDemo && (
              <div className="grid gap-1.5">
                <Label htmlFor="del-password">Mot de passe</Label>
                <Input id="del-password" name="password" type="password" autoComplete="current-password" required />
              </div>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="del-confirm">Tapez SUPPRIMER</Label>
              <Input id="del-confirm" name="confirm" required autoComplete="off" />
            </div>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
