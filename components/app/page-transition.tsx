import { ViewTransition } from "react";

/** Transition d'entrée/sortie entre pages (View Transitions API, ignorée si non supportée). */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      {children}
    </ViewTransition>
  );
}
