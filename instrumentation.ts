import type { Instrumentation } from "next";

export const onRequestError: Instrumentation.onRequestError = async (err, request) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logError } = await import("@/lib/server/log");
  const e = err as Error & { digest?: string };
  // Les redirections et 404 internes ne sont pas des erreurs
  if (e?.digest?.startsWith("NEXT_")) return;
  await logError({
    message: e?.message ?? String(err),
    stack: e?.stack,
    digest: e?.digest,
    path: request.path,
  });
};
