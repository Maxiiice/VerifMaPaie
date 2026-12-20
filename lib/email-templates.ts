/** Modèles d'e-mails par défaut. Éditables depuis /admin/contenu (table EmailTemplate). */
export const DEFAULT_EMAIL_TEMPLATES: Record<string, { subject: string; body: string; vars: string[] }> = {
  welcome: {
    subject: "Bienvenue sur VérifMaPaie",
    body: "Bonjour {{name}},\n\nVotre espace est prêt. Commencez par créer votre contrat, puis pointez vos heures : {{appUrl}}/app\n\nVérifMaPaie est un outil d'aide et ne remplace pas un expert paie.",
    vars: ["name", "appUrl"],
  },
  password_reset: {
    subject: "Réinitialisation de votre mot de passe",
    body: "Bonjour {{name}},\n\nPour choisir un nouveau mot de passe, ouvrez ce lien (valable 1 heure) :\n{{resetUrl}}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message.",
    vars: ["name", "resetUrl"],
  },
  admin_password_reset: {
    subject: "Votre mot de passe a été réinitialisé",
    body: "Bonjour {{name}},\n\nÀ votre demande, le support a réinitialisé l'accès à votre compte. Choisissez un nouveau mot de passe ici (lien valable 24 heures) :\n{{resetUrl}}",
    vars: ["name", "resetUrl"],
  },
  account_suspended: {
    subject: "Votre compte a été suspendu",
    body: "Bonjour {{name}},\n\nVotre compte VérifMaPaie a été suspendu. Pour toute question, répondez à cet e-mail.",
    vars: ["name"],
  },
  reminder: {
    subject: "Pensez à pointer vos heures",
    body: "Bonjour {{name}},\n\nPetit rappel : vos heures du jour ne sont pas encore saisies. {{appUrl}}/app",
    vars: ["name", "appUrl"],
  },
};

export function renderTemplate(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => vars[k] ?? "");
}
