import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata = { title: "Connexion", robots: { index: false } };

async function Form({ searchParams }: { searchParams: PageProps<"/connexion">["searchParams"] }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  const notice = sp.reset ? "Mot de passe modifié. Vous pouvez vous connecter." : undefined;
  return <LoginForm next={next} notice={notice} />;
}

export default function LoginPage(props: PageProps<"/connexion">) {
  return (
    <>
      <h1 className="text-3xl font-semibold">Bon retour.</h1>
      <p className="mt-2 mb-6 text-muted-foreground">Retrouvez vos heures et vos bulletins.</p>
      <Suspense fallback={<LoginForm />}>
        <Form searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
