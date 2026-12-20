import { ForgotForm } from "./forgot-form";

export const metadata = { title: "Mot de passe oublié", robots: { index: false } };

export default function ForgotPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold">Mot de passe oublié</h1>
      <p className="mt-2 mb-6 text-muted-foreground">Nous vous envoyons un lien valable une heure.</p>
      <ForgotForm />
    </>
  );
}
