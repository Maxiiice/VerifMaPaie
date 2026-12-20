import { requireUser } from "@/lib/server/dal";
import { PageHeader } from "@/components/app/page-header";

export const metadata = { title: "Aujourd'hui" };

export default async function TodayPage() {
  const user = await requireUser();
  return <PageHeader eyebrow="Aujourd'hui" title={`Bonjour${user.name ? ` ${user.name}` : ""}.`} />;
}
