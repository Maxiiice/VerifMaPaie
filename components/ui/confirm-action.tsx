"use client";

import { useState, useTransition } from "react";
import { Button } from "./button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./dialog";

/** Bouton qui ouvre une confirmation avant d'appeler une Server Action. */
export function ConfirmAction({
  action,
  fields,
  title,
  description,
  confirmLabel = "Confirmer",
  trigger,
  destructive = true,
}: {
  action: (fd: FormData) => Promise<unknown> | void;
  fields: Record<string, string>;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  trigger: React.ReactNode;
  destructive?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>
            Annuler
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const fd = new FormData();
                Object.entries(fields).forEach(([k, v]) => fd.set(k, v));
                await action(fd);
                setOpen(false);
              })
            }
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
