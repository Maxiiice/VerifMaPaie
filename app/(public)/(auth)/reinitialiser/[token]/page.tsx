import { Suspense } from "react";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Nouveau mot de passe", robots: { index: false } };

async function WithToken({ params }: { params: PageProps<"/reinitialiser/[token]">["params"] }) {
  const { token } = await params;
  return <ResetForm token={token} />;
}

export default function ResetPage(props: PageProps<"/reinitialiser/[token]">) {
  return (
    <>
      <h1 className="text-3xl font-semibold">Nouveau mot de passe</h1>
      <p className="mt-2 mb-6 text-muted-foreground">Toutes vos sessions ouvertes seront déconnectées.</p>
      <Suspense fallback={null}>
        <WithToken params={props.params} />
      </Suspense>
    </>
  );
}
