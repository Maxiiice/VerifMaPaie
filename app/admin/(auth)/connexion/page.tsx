import { ShieldCheck } from "lucide-react";
import { LoginForm } from "@/app/(public)/(auth)/connexion/login-form";

export const metadata = { title: "Connexion administrateur", robots: { index: false, follow: false } };

export default function AdminLoginPage() {
  return (
    <div className="mx-auto grid min-h-dvh max-w-md content-center px-4 py-12">
      <div className="rounded-3xl border bg-card p-6 shadow-card sm:p-8">
        <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-muted-foreground uppercase">
          <ShieldCheck className="size-4" aria-hidden /> Administration
        </p>
        <h1 className="mt-2 mb-6 text-3xl font-semibold">Connexion sécurisée</h1>
        <LoginForm next="/admin" withTotp />
      </div>
    </div>
  );
}
