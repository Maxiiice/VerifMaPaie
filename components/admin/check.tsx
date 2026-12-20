/** Case à cocher native, lisible et sans JavaScript, pour les formulaires d'administration. */
export function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="size-4 accent-primary" />
      {label}
    </label>
  );
}

/** Petit bouton de formulaire relié à une Server Action (supprimer, basculer…). */
export function InlineAction({ action, fields, label, tone = "default" }: { action: (fd: FormData) => Promise<void>; fields: Record<string, string>; label: string; tone?: "default" | "danger" }) {
  return (
    <form action={action}>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button type="submit" className={tone === "danger" ? "text-sm text-gap underline-offset-4 hover:underline" : "text-sm underline-offset-4 hover:underline"}>
        {label}
      </button>
    </form>
  );
}
