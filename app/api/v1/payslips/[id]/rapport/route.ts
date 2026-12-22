import { GET as report } from "@/app/(app)/app/bulletins/[id]/rapport/route";

/** Rapport PDF du contrôle, pour l'application (même document que sur le site). */
export async function GET(req: Request, ctx: RouteContext<"/api/v1/payslips/[id]/rapport">) {
  return report(req, ctx as unknown as RouteContext<"/app/bulletins/[id]/rapport">);
}
