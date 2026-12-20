import { RegisterForm } from "./register-form";

export const metadata = { title: "Créer un espace", description: "Créez gratuitement votre espace VérifMaPaie." };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-3xl font-semibold">
        Votre espace, <span className="marker">en 30 secondes</span>.
      </h1>
      <p className="mt-2 mb-6 text-muted-foreground">Gratuit, sans carte bancaire.</p>
      <RegisterForm />
    </>
  );
}
