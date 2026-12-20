import { OG_SIZE, ogImage } from "@/lib/og";

export const alt = "VérifMaPaie — votre fiche de paie, vérifiée ligne par ligne";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogImage("Votre fiche de paie, vérifiée ligne par ligne.");
}
