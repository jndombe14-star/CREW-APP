// Supabase auth errors come back in English; map the common ones to plain French.
export function frenchAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-mail ou mot de passe incorrect.';
  if (m.includes('email not confirmed')) return "Ton adresse e-mail n'est pas encore confirmée.";
  if (m.includes('already registered') || m.includes('already been registered')) return 'Un compte existe déjà avec cette adresse e-mail.';
  if (m.includes('rate limit')) return 'Trop de tentatives. Réessaie dans quelques minutes.';
  if (m.includes('password should be at least')) return 'Le mot de passe est trop court.';
  if (m.includes('token has expired') || m.includes('invalid') && m.includes('token')) return 'Code invalide ou expiré. Demande-en un nouveau.';
  if (m.includes('database error saving new user') || m.includes('invite_required')) return "Inscription impossible : code d'invitation invalide, expiré ou déjà utilisé.";
  if (m.includes('network') || m.includes('fetch')) return 'Connexion impossible. Vérifie ta connexion internet.';
  return message;
}

export const PASSWORD_RULES = [
  { key: 'length', label: '8+ caractères', test: (p: string) => p.length >= 8 },
  { key: 'digit', label: '1 chiffre', test: (p: string) => /\d/.test(p) },
  { key: 'symbol', label: '1 symbole (#, @, !)', test: (p: string) => /[^A-Za-z0-9]/.test(p) },
] as const;

export function passwordScore(password: string): number {
  return PASSWORD_RULES.filter((rule) => rule.test(password)).length;
}
