/**
 * Détection de l'application mobile (Capacitor) depuis les pages du site.
 * Le site reste un site : sans l'application, toutes ces fonctions ne font rien.
 */
export type NativePlatform = "ios" | "android";

type CapacitorGlobal = { isNativePlatform?: () => boolean; getPlatform?: () => string };

export function nativePlatform(): NativePlatform | null {
  if (typeof window === "undefined") return null;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  const p = cap.getPlatform?.();
  return p === "ios" || p === "android" ? p : null;
}

/** Retour haptique discret sur les actions qui comptent (pointer, terminer). Sans effet hors de l'application. */
export async function haptic(kind: "light" | "success" | "warning" = "light") {
  if (!nativePlatform()) return;
  try {
    const { Haptics, ImpactStyle, NotificationType } = await import("@capacitor/haptics");
    if (kind === "light") await Haptics.impact({ style: ImpactStyle.Light });
    else await Haptics.notification({ type: kind === "success" ? NotificationType.Success : NotificationType.Warning });
  } catch {}
}
