/** Informations de l'éditeur, fournies par l'environnement (voir .env.example). */
export function legalInfo() {
  const v = (k: string, fallback: string) => process.env[k]?.trim() || fallback;
  return {
    publisher: v("LEGAL_PUBLISHER", "L'éditeur du service (à renseigner : LEGAL_PUBLISHER)"),
    address: v("LEGAL_ADDRESS", "Adresse à renseigner (LEGAL_ADDRESS)"),
    contact: v("LEGAL_CONTACT", "contact@exemple.fr"),
    director: v("LEGAL_DIRECTOR", "Directeur de la publication à renseigner (LEGAL_DIRECTOR)"),
    host: v("LEGAL_HOST", "Hébergeur à renseigner (LEGAL_HOST)"),
  };
}
