import type { Couple, LoginCoupleOption, MemberRole, RecipientType } from '../types/database';

/**
 * Formate un prix en euros selon les conventions françaises (ex: "89 €" ou "54,90 €").
 */
export function formatPrice(price: number | null | undefined): string | null {
  if (price === null || price === undefined || Number.isNaN(price)) return null;
  const isWhole = Math.abs(price - Math.round(price)) < 0.001;
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(price);
}

/**
 * Extrait un nom de domaine lisible depuis une URL externe.
 */
export function extractDomain(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const normalized =
      url.startsWith('http://') || url.startsWith('https://') ? url : `https://${url}`;
    const parsed = new URL(normalized);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

/**
 * Normalise une URL saisie par l'utilisateur.
 */
export function normalizeUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/**
 * Retourne le nom principal affiché d'un couple (surnom s'il existe, sinon couple_name).
 */
export function getCoupleDisplayName(
  couple: Pick<Couple | LoginCoupleOption, 'couple_name' | 'nickname'>
): string {
  return couple.nickname?.trim() || couple.couple_name;
}

/**
 * Retourne le libellé français d'une catégorie destinataire pour un couple donné.
 */
export function getRecipientLabel(couple: Couple, type: RecipientType): string {
  switch (type) {
    case 'couple':
      return couple.partner_2_name ? 'Pour le Couple' : 'Pour la Maison';
    case 'partner_1':
      return `Pour ${couple.partner_1_name}`;
    case 'partner_2':
      return couple.partner_2_name
        ? `Pour ${couple.partner_2_name}`
        : `Pour ${couple.partner_1_name}`;
  }
}

/**
 * Retourne le prénom du membre connecté dans un couple.
 */
export function getMemberFirstName(
  couple: Pick<Couple | LoginCoupleOption, 'partner_1_name' | 'partner_2_name'>,
  role: MemberRole
): string {
  if (role === 'partner_2' && couple.partner_2_name) {
    return couple.partner_2_name;
  }
  return couple.partner_1_name;
}

/**
 * Retourne le prénom de l'autre partenaire (ou null si profil individuel).
 */
export function getPartnerFirstName(
  couple: Pick<Couple | LoginCoupleOption, 'partner_1_name' | 'partner_2_name'>,
  role: MemberRole
): string | null {
  if (!couple.partner_2_name) return null;
  return role === 'partner_1' ? couple.partner_2_name : couple.partner_1_name;
}

/**
 * Retourne les initiales d'un couple pour son médaillon avatar.
 */
export function getCoupleInitials(
  couple: Pick<Couple | LoginCoupleOption, 'partner_1_name' | 'partner_2_name'>
): string {
  const first = couple.partner_1_name.trim().charAt(0).toUpperCase();
  const second = couple.partner_2_name?.trim().charAt(0).toUpperCase();
  return second ? `${first}&${second}` : first;
}
