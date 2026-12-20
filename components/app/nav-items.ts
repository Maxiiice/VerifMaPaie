import { CalendarDays, FileCheck2, FolderKanban, LayoutGrid, Timer } from "lucide-react";

export const NAV_ITEMS = [
  { href: "/app", label: "Aujourd'hui", Icon: Timer, exact: true },
  { href: "/app/heures", label: "Heures", Icon: CalendarDays },
  { href: "/app/bulletins", label: "Bulletins", Icon: FileCheck2 },
  { href: "/app/contrats", label: "Contrats", Icon: FolderKanban },
  { href: "/app/plus", label: "Plus", Icon: LayoutGrid },
] as const;
