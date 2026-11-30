export type RecipientType = 'couple' | 'partner_1' | 'partner_2';

export interface Family {
  id: string;
  name: string;
  invite_code: string;
  created_at: string;
}

export interface Couple {
  id: string;
  family_id: string;
  couple_name: string;
  nickname: string | null;
  partner_1_name: string;
  partner_2_name: string | null;
  email: string | null;
  avatar_color: string;
  created_at: string;
}

export interface LoginCoupleOption {
  id: string;
  family_id: string;
  family_name: string;
  couple_name: string;
  nickname: string | null;
  partner_1_name: string;
  partner_2_name: string | null;
  avatar_color: string;
  has_password: boolean;
}

export interface CoupleSummary extends Couple {
  gift_count: number;
}

/**
 * DTO strict pour la vue Propriétaire (Règle Anti-Spoiler #1 & #3) :
 * Aucune donnée de réservation n'existe sur ce type.
 */
export interface OwnerGiftDTO {
  id: string;
  couple_id: string;
  recipient_type: RecipientType;
  title: string;
  description: string | null;
  url: string | null;
  price: number | null;
  is_favorite: boolean;
  created_at: string;
}

export interface GiftReservationInfo {
  id: string;
  gift_id: string;
  reserved_by_couple_id: string;
  reserved_by_couple_name: string;
  is_reserved_by_me: boolean;
  is_purchased: boolean;
  created_at: string;
}

/**
 * DTO pour la vue Offreur (Couple A regardant la liste du Couple B).
 */
export interface GiverGiftDTO extends OwnerGiftDTO {
  reservation: GiftReservationInfo | null;
}

/**
 * Élément de la liste d'achats privée ("Mes cadeaux à acheter").
 */
export interface ShoppingListItem {
  reservation_id: string;
  gift_id: string;
  is_purchased: boolean;
  reserved_at: string;
  gift: OwnerGiftDTO;
  recipient_couple: Couple;
}

export interface GiftFormInput {
  recipient_type: RecipientType;
  title: string;
  description: string;
  url: string;
  price: string;
  is_favorite: boolean;
}

export interface UpdateProfileInput {
  nickname: string;
  avatar_color: string;
}

export interface ToastMessage {
  id: string;
  message: string;
  variant: 'success' | 'info' | 'error';
}
