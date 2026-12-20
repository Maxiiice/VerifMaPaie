import "server-only";
import { db } from "@/lib/db";

export async function logError(input: {
  level?: "INFO" | "WARN" | "ERROR";
  message: string;
  stack?: string | null;
  path?: string | null;
  digest?: string | null;
  userId?: string | null;
}) {
  try {
    await db.errorLog.create({
      data: {
        level: input.level ?? "ERROR",
        message: input.message.slice(0, 1000),
        stack: input.stack?.slice(0, 20000) ?? null,
        path: input.path?.slice(0, 300) ?? null,
        digest: input.digest?.slice(0, 64) ?? null,
        userId: input.userId ?? null,
      },
    });
  } catch (e) {
    console.error("[logError] échec d'écriture", e);
  }
}
