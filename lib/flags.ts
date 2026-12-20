/** Feature flags connus de l'application, avec leur valeur quand aucune ligne n'existe en base. */
export const KNOWN_FLAGS = {
  signup: { default: true, description: "Inscriptions ouvertes au public" },
  demo: { default: true, description: "Mode démo (compte éphémère prérempli)" },
  ocr: { default: true, description: "Lecture OCR des bulletins scannés ou photographiés" },
} as const;

export type KnownFlag = keyof typeof KNOWN_FLAGS;
