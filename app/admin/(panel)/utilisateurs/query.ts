import type { Prisma } from "@/lib/generated/prisma/client";
import type { TableParams } from "@/lib/server/admin-table";

export const USER_SORTS = ["createdAt", "lastSeenAt", "email"] as const;
export const USER_FILTERS = ["status", "role", "demo"];

export function userWhere(p: TableParams<string>): Prisma.UserWhereInput {
  const f = p.filters;
  return {
    ...(p.q ? { OR: [{ email: { contains: p.q } }, { name: { contains: p.q } }] } : {}),
    ...(f.status === "ACTIVE" || f.status === "SUSPENDED" ? { status: f.status } : {}),
    ...(f.role === "USER" || f.role === "SUPER_ADMIN" ? { role: f.role } : {}),
    ...(f.demo === "oui" ? { isDemo: true } : f.demo === "non" ? { isDemo: false } : {}),
  };
}
