import Link from "next/link";
import { requireUser } from "@/lib/server/dal";
import { PageHeader } from "@/components/app/page-header";

export const metadata = { title: "Plus" };

export default async function MorePage() {
  await requireUser();
  return (
    <>
      <PageHeader title="Plus" />
      <Link href="/app/compte">Mon compte</Link>
    </>
  );
}
