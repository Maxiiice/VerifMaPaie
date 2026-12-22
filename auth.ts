import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verifyCredentials } from "@/lib/server/credentials";

class SignInError extends CredentialsSignin {
  constructor(code: string) {
    super();
    this.code = code;
  }
}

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
        const ip = request?.headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
        const r = await verifyCredentials(raw, ip);
        if (!r.ok) throw new SignInError(r.code);
        return r.user;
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
