export const SITE = {
  name: "VérifMaPaie",
  url: process.env.NEXT_PUBLIC_APP_URL ?? process.env.APP_URL ?? "http://localhost:3000",
  description:
    "Pointez vos heures, même hors ligne, et vérifiez votre bulletin de paie ligne par ligne : intérim, CDI, CDD, temps partiel, saisonnier, apprenti.",
  disclaimer:
    "VérifMaPaie est un outil d'aide : il ne remplace pas un expert paie, un juriste ou les représentants du personnel. Les taux utilisés sont ceux que vous saisissez à partir de vos bulletins.",
} as const;

export const CONTRACT_LABELS = {
  INTERIM: "Intérim",
  CDI: "CDI",
  CDD: "CDD",
  TEMPS_PARTIEL: "Temps partiel",
  SAISONNIER: "Saisonnier",
  APPRENTI: "Apprenti",
} as const;

export const ENTRY_KIND_LABELS = {
  NORMAL: "Normal",
  NIGHT: "Nuit",
  SUNDAY: "Dimanche",
  HOLIDAY: "Férié",
  ON_CALL: "Astreinte",
} as const;
