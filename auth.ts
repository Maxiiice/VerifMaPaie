import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { rateLimit } from "@/lib/server/rate-limit";
import { verifyTotp } from "@/lib/server/totp";

class SignInError extends CredentialsSignin {
  constructor(code: string) {
    super();
    this.code = code;
  }
}

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(191),
  password: z.string().min(1).max(200),
  totp: z
    .string()
    .trim()
    .regex(/^\d{6}$/)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

declare module "next-auth" {
  interface Session {
    user: { id: string; role: "USER" | "SUPER_ADMIN"; email: string; name?: string | null };
  }
  interface User {
    role?: "USER" | "SUPER_ADMIN";
    sessionVersion?: number;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 14 },
  trustHost: true,
  pages: { signIn: "/connexion" },
  providers: [
    Credentials({
      credentials: { email: {}, password: {}, totp: {} },
      async authorize(raw, request) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) throw new SignInError("invalid");
        const { email, password, totp } = parsed.data;
        const ip = request?.headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
        const limit = await rateLimit(`login:${email}:${ip}`, 8, 15 * 60);
        if (!limit.ok) throw new SignInError("rate_limited");

        const user = await db.user.findUnique({ where: { email } });
        // comparaison systématique pour lisser le temps de réponse
        const ok = await bcrypt.compare(password, user?.passwordHash ?? "$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv");
        if (!user || !ok) throw new SignInError("invalid");
        if (user.status !== "ACTIVE") throw new SignInError("suspended");
        if (user.role === "SUPER_ADMIN") {
          if (!user.totpEnabled) throw new SignInError("totp_setup");
          if (!totp) throw new SignInError("totp_required");
          if (!(await verifyTotp(user.totpSecretEnc, totp))) throw new SignInError("totp_invalid");
        }
        return { id: user.id, email: user.email, name: user.name, role: user.role, sessionVersion: user.sessionVersion };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
        token.role = user.role ?? "USER";
        token.sv = user.sessionVersion ?? 1;
      }
      return token;
    },
    async session({ session, token }) {
      session.user.id = String(token.uid ?? "");
      session.user.role = (token.role as "USER" | "SUPER_ADMIN") ?? "USER";
      (session as unknown as { sv: number }).sv = Number(token.sv ?? 0);
      return session;
    },
  },
});
