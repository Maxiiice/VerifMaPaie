import { LoginForm, type LoginParams } from "./login-form";

export const metadata = { title: "Connexion", robots: { index: false } };

export default function LoginPage(props: PageProps<"/connexion">) {
  const params: Promise<LoginParams> = props.searchParams.then((sp) => ({
    next: typeof sp.next === "string" ? sp.next : undefined,
    notice: sp.reset ? "Mot de passe modifié. Vous pouvez vous connecter." : undefined,
  }));
  return (
    <>
      <h1 className="text-3xl font-semibold">Bon retour.</h1>
      <p className="mt-2 mb-6 text-muted-foreground">Retrouvez vos heures et vos bulletins.</p>
      <LoginForm params={params} />
    </>
  );
}
