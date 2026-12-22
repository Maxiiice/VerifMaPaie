"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { nativePlatform } from "@/lib/native/platform";

// Le code natif (verrou, mise à jour, notifications, partage) n'est téléchargé que dans l'application :
// dans un navigateur, ce composant ne pèse presque rien et ne retarde pas l'hydratation des pages.
const NativeShell = dynamic(() => import("./native-shell").then((m) => m.NativeShell), { ssr: false });

/** Pont entre le site et l'application iOS / Android, monté sur toutes les pages. */
export function NativeBridge() {
  const [native, setNative] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- window.Capacitor n'existe qu'après hydratation
    if (nativePlatform()) setNative(true);
  }, []);
  return native ? <NativeShell /> : null;
}
