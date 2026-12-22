/** Verrouillage biométrique de l'application (réglage propre à l'appareil, gardé dans ses préférences). */
const PREF = "vmp_lock";
export const LOCK_EVENT = "vmp:lock-changed";

async function plugin() {
  return import("@capgo/capacitor-native-biometric");
}

export async function lockEnabled(): Promise<boolean> {
  const { Preferences } = await import("@capacitor/preferences");
  return (await Preferences.get({ key: PREF })).value === "on";
}

/** Face ID, Touch ID ou empreinte ; null si l'appareil n'a ni biométrie ni code. */
export async function lockAvailability(): Promise<string | null> {
  try {
    const { NativeBiometric } = await plugin();
    const r = await NativeBiometric.isAvailable({ useFallback: true });
    return r.isAvailable ? await biometryLabel() : null;
  } catch {
    return null;
  }
}

export async function biometryLabel(): Promise<string> {
  try {
    const { NativeBiometric, BiometryType } = await plugin();
    const { biometryType } = await NativeBiometric.isAvailable({ useFallback: true });
    if (biometryType === BiometryType.FACE_ID) return "Face ID";
    if (biometryType === BiometryType.TOUCH_ID) return "Touch ID";
    if (biometryType === BiometryType.FINGERPRINT) return "l'empreinte";
    if (biometryType === BiometryType.FACE_AUTHENTICATION) return "le visage";
    if (biometryType === BiometryType.DEVICE_CREDENTIAL) return "le code de l'appareil";
  } catch {}
  return "la biométrie";
}

/** Demande Face ID, Touch ID, l'empreinte ou, à défaut, le code de l'appareil. */
export async function verifyOwner(): Promise<boolean> {
  try {
    const { NativeBiometric } = await plugin();
    await NativeBiometric.verifyIdentity({
      reason: "Déverrouiller VérifMaPaie",
      title: "Déverrouiller VérifMaPaie",
      subtitle: "Confirmez que c'est bien vous",
      negativeButtonText: "Annuler",
      useFallback: true,
      maxAttempts: 3,
    });
    return true;
  } catch {
    return false;
  }
}

/** Activer demande une vérification d'abord : on ne verrouille pas l'application derrière une biométrie qui échoue. */
export async function setLockEnabled(on: boolean): Promise<boolean> {
  if (on && !(await verifyOwner())) return false;
  const { Preferences } = await import("@capacitor/preferences");
  await Preferences.set({ key: PREF, value: on ? "on" : "off" });
  window.dispatchEvent(new CustomEvent(LOCK_EVENT, { detail: on }));
  return true;
}
