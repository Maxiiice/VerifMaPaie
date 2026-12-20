"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { CopyPlus, Repeat } from "lucide-react";
import { toast } from "sonner";
import { applyTemplateAction, duplicateWeekAction } from "@/app/(app)/app/heures/actions";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { addDays } from "@/lib/time/tz";

export function WeekActions({ weekStart, templates }: { weekStart: string; templates: { id: string; name: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; message: string }>) =>
    start(async () => {
      const r = await fn();
      if (r.ok) toast.success(r.message);
      else toast.error(r.message);
      router.refresh();
    });

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => duplicateWeekAction(weekStart, addDays(weekStart, 7)))}>
        <CopyPlus aria-hidden /> Dupliquer vers la semaine suivante
      </Button>
      {templates.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" disabled={pending}>
              <Repeat aria-hidden /> Appliquer un modèle
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Remplir cette semaine avec…</DropdownMenuLabel>
            {templates.map((t) => (
              <DropdownMenuItem key={t.id} onSelect={() => run(() => applyTemplateAction(t.id, weekStart))}>
                {t.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
