import { INITIAL_SEED_DATA, type LocalDatabaseState, type RawReservation } from '../data/seedData';
import { normalizeUrl } from '../lib/format';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  Couple,
  CoupleSummary,
  CreateCoupleInput,
  Family,
  GiftFormInput,
  GiverGiftDTO,
  OwnerGiftDTO,
  ShoppingListItem,
} from '../types/database';

const STORAGE_KEY = 'noel_en_famille_db_v1';
const AVATAR_COLORS = ['#1B4332', '#9B2226', '#8C5A2B', '#2D6A4F', '#6B3E26', '#3A5A40'];

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function readLocalDb(): LocalDatabaseState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_SEED_DATA));
      return structuredClone(INITIAL_SEED_DATA);
    }
    return JSON.parse(raw) as LocalDatabaseState;
  } catch {
    return structuredClone(INITIAL_SEED_DATA);
  }
}

function writeLocalDb(state: LocalDatabaseState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function sanitizeOwnerGift(gift: OwnerGiftDTO): OwnerGiftDTO {
  // Filtrage DTO explicite : garantit qu'aucun champ de réservation ne fuit vers le propriétaire.
  return {
    id: gift.id,
    couple_id: gift.couple_id,
    recipient_type: gift.recipient_type,
    title: gift.title,
    description: gift.description,
    url: gift.url,
    price: gift.price !== null && gift.price !== undefined ? Number(gift.price) : null,
    is_favorite: Boolean(gift.is_favorite),
    created_at: gift.created_at,
  };
}

function parsePriceInput(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (Number.isNaN(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

export const wishlistService = {
  isLiveMode(): boolean {
    return isSupabaseConfigured && supabase !== null;
  },

  resetDemoData(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_SEED_DATA));
  },

  // --------------------------------------------------------------------------
  // FAMILLE & COUPLES
  // --------------------------------------------------------------------------

  async getFamilyAndCouples(currentCoupleId: string): Promise<{
    family: Family;
    couples: CoupleSummary[];
  }> {
    if (this.isLiveMode() && supabase) {
      const { data: me, error: meError } = await supabase
        .from('couples')
        .select('family_id')
        .eq('id', currentCoupleId)
        .single();
      if (meError || !me) throw new Error('Impossible de charger votre foyer.');

      const [familyRes, couplesRes, giftsRes] = await Promise.all([
        supabase.from('families').select('*').eq('id', me.family_id).single(),
        supabase.from('couples').select('*').eq('family_id', me.family_id).order('created_at', { ascending: true }),
        supabase.from('gifts').select('id, couple_id'),
      ]);

      if (familyRes.error || !familyRes.data) throw new Error('Famille introuvable.');
      if (couplesRes.error) throw new Error('Impossible de charger les couples.');

      const counts = new Map<string, number>();
      for (const g of giftsRes.data ?? []) {
        counts.set(g.couple_id, (counts.get(g.couple_id) ?? 0) + 1);
      }

      const couples: CoupleSummary[] = (couplesRes.data as Couple[]).map((c) => ({
        ...c,
        gift_count: counts.get(c.id) ?? 0,
      }));

      return { family: familyRes.data as Family, couples };
    }

    const db = readLocalDb();
    const counts = new Map<string, number>();
    for (const g of db.gifts) {
      counts.set(g.couple_id, (counts.get(g.couple_id) ?? 0) + 1);
    }

    const couples: CoupleSummary[] = db.couples.map((c) => ({
      ...c,
      gift_count: counts.get(c.id) ?? 0,
    }));

    return { family: db.family, couples };
  },

  async listDemoCouples(): Promise<Couple[]> {
    const db = readLocalDb();
    return db.couples;
  },

  async createDemoCouple(input: CreateCoupleInput): Promise<Couple> {
    const db = readLocalDb();
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = db.couples.find((c) => c.email.toLowerCase() === normalizedEmail);
    if (existing) {
      throw new Error('Un foyer utilise déjà cette adresse e-mail.');
    }

    const newCouple: Couple = {
      id: generateId(),
      family_id: db.family.id,
      couple_name: input.couple_name.trim(),
      partner_1_name: input.partner_1_name.trim(),
      partner_2_name: input.partner_2_name?.trim() || null,
      email: normalizedEmail,
      avatar_color: AVATAR_COLORS[db.couples.length % AVATAR_COLORS.length],
      created_at: new Date().toISOString(),
    };

    db.couples.push(newCouple);
    writeLocalDb(db);
    return newCouple;
  },

  // --------------------------------------------------------------------------
  // VUE PROPRIÉTAIRE (ANTI-SPOILER STRICT : ZÉRO DONNÉE DE RÉSERVATION)
  // --------------------------------------------------------------------------

  async getOwnerWishlist(ownerCoupleId: string): Promise<OwnerGiftDTO[]> {
    if (this.isLiveMode() && supabase) {
      // Requête uniquement sur `gifts` — la table `reservations` n'est jamais interrogée.
      const { data, error } = await supabase
        .from('gifts')
        .select('id, couple_id, recipient_type, title, description, url, price, is_favorite, created_at')
        .eq('couple_id', ownerCoupleId)
        .order('is_favorite', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) throw new Error('Impossible de charger votre liste de souhaits.');
      return (data ?? []).map((row) => sanitizeOwnerGift(row as OwnerGiftDTO));
    }

    const db = readLocalDb();
    return db.gifts
      .filter((g) => g.couple_id === ownerCoupleId)
      .sort((a, b) => {
        if (a.is_favorite !== b.is_favorite) return a.is_favorite ? -1 : 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      })
      .map(sanitizeOwnerGift);
  },

  async createGift(ownerCoupleId: string, input: GiftFormInput): Promise<OwnerGiftDTO> {
    const payload = {
      couple_id: ownerCoupleId,
      recipient_type: input.recipient_type,
      title: input.title.trim(),
      description: input.description.trim() || null,
      url: normalizeUrl(input.url),
      price: parsePriceInput(input.price),
      is_favorite: input.is_favorite,
    };

    if (this.isLiveMode() && supabase) {
      const { data, error } = await supabase
        .from('gifts')
        .insert(payload)
        .select('id, couple_id, recipient_type, title, description, url, price, is_favorite, created_at')
        .single();

      if (error || !data) throw new Error("Impossible d'ajouter ce cadeau.");
      return sanitizeOwnerGift(data as OwnerGiftDTO);
    }

    const db = readLocalDb();
    const created: OwnerGiftDTO = {
      ...payload,
      id: generateId(),
      created_at: new Date().toISOString(),
    };
    db.gifts.unshift(created);
    writeLocalDb(db);
    return sanitizeOwnerGift(created);
  },

  async updateGift(ownerCoupleId: string, giftId: string, input: GiftFormInput): Promise<OwnerGiftDTO> {
    const patch = {
      recipient_type: input.recipient_type,
      title: input.title.trim(),
      description: input.description.trim() || null,
      url: normalizeUrl(input.url),
      price: parsePriceInput(input.price),
      is_favorite: input.is_favorite,
    };

    if (this.isLiveMode() && supabase) {
      const { data, error } = await supabase
        .from('gifts')
        .update(patch)
        .eq('id', giftId)
        .eq('couple_id', ownerCoupleId)
        .select('id, couple_id, recipient_type, title, description, url, price, is_favorite, created_at')
        .single();

      if (error || !data) throw new Error('Impossible de modifier ce cadeau.');
      return sanitizeOwnerGift(data as OwnerGiftDTO);
    }

    const db = readLocalDb();
    const index = db.gifts.findIndex((g) => g.id === giftId && g.couple_id === ownerCoupleId);
    if (index === -1) throw new Error('Cadeau introuvable.');
    db.gifts[index] = { ...db.gifts[index], ...patch };
    writeLocalDb(db);
    return sanitizeOwnerGift(db.gifts[index]);
  },

  async toggleGiftFavorite(ownerCoupleId: string, giftId: string, isFavorite: boolean): Promise<void> {
    if (this.isLiveMode() && supabase) {
      const { error } = await supabase
        .from('gifts')
        .update({ is_favorite: isFavorite })
        .eq('id', giftId)
        .eq('couple_id', ownerCoupleId);
      if (error) throw new Error('Impossible de mettre à jour le coup de cœur.');
      return;
    }

    const db = readLocalDb();
    const gift = db.gifts.find((g) => g.id === giftId && g.couple_id === ownerCoupleId);
    if (gift) {
      gift.is_favorite = isFavorite;
      writeLocalDb(db);
    }
  },

  async deleteGift(ownerCoupleId: string, giftId: string): Promise<void> {
    if (this.isLiveMode() && supabase) {
      const { error } = await supabase
        .from('gifts')
        .delete()
        .eq('id', giftId)
        .eq('couple_id', ownerCoupleId);
      if (error) throw new Error('Impossible de supprimer ce cadeau.');
      return;
    }

    const db = readLocalDb();
    db.gifts = db.gifts.filter((g) => !(g.id === giftId && g.couple_id === ownerCoupleId));
    db.reservations = db.reservations.filter((r) => r.gift_id !== giftId);
    writeLocalDb(db);
  },

  // --------------------------------------------------------------------------
  // VUE OFFREUR (TRANSPARENCE POUR LES AUTRES COUPLES)
  // --------------------------------------------------------------------------

  async getOtherCoupleWishlist(targetCoupleId: string, viewerCoupleId: string): Promise<GiverGiftDTO[]> {
    // Garde-fou métier (Règle #3) : impossible de demander la vue Offreur pour sa propre liste.
    if (targetCoupleId === viewerCoupleId) {
      throw new Error('Accès refusé : utilisez la vue propriétaire pour votre propre liste.');
    }

    if (this.isLiveMode() && supabase) {
      const [giftsRes, reservationsRes, couplesRes] = await Promise.all([
        supabase
          .from('gifts')
          .select('id, couple_id, recipient_type, title, description, url, price, is_favorite, created_at')
          .eq('couple_id', targetCoupleId)
          .order('is_favorite', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase
          .from('reservations')
          .select('id, gift_id, reserved_by_couple_id, is_purchased, created_at'),
        supabase.from('couples').select('id, couple_name'),
      ]);

      if (giftsRes.error) throw new Error('Impossible de charger cette liste.');

      const coupleNameById = new Map<string, string>();
      for (const c of couplesRes.data ?? []) {
        coupleNameById.set(c.id, c.couple_name);
      }

      const reservationByGift = new Map<string, RawReservation>();
      for (const r of (reservationsRes.data ?? []) as RawReservation[]) {
        reservationByGift.set(r.gift_id, r);
      }

      return (giftsRes.data ?? []).map((rawGift) => {
        const gift = sanitizeOwnerGift(rawGift as OwnerGiftDTO);
        const res = reservationByGift.get(gift.id);
        return {
          ...gift,
          reservation: res
            ? {
                id: res.id,
                gift_id: res.gift_id,
                reserved_by_couple_id: res.reserved_by_couple_id,
                reserved_by_couple_name: coupleNameById.get(res.reserved_by_couple_id) ?? 'Un autre couple',
                is_reserved_by_me: res.reserved_by_couple_id === viewerCoupleId,
                is_purchased: res.is_purchased,
                created_at: res.created_at,
              }
            : null,
        };
      });
    }

    const db = readLocalDb();
    const coupleNameById = new Map(db.couples.map((c) => [c.id, c.couple_name]));
    const reservationByGift = new Map(db.reservations.map((r) => [r.gift_id, r]));

    return db.gifts
      .filter((g) => g.couple_id === targetCoupleId)
      .sort((a, b) => {
        if (a.is_favorite !== b.is_favorite) return a.is_favorite ? -1 : 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      })
      .map((rawGift) => {
        const gift = sanitizeOwnerGift(rawGift);
        const res = reservationByGift.get(gift.id);
        return {
          ...gift,
          reservation: res
            ? {
                id: res.id,
                gift_id: res.gift_id,
                reserved_by_couple_id: res.reserved_by_couple_id,
                reserved_by_couple_name: coupleNameById.get(res.reserved_by_couple_id) ?? 'Un autre couple',
                is_reserved_by_me: res.reserved_by_couple_id === viewerCoupleId,
                is_purchased: res.is_purchased,
                created_at: res.created_at,
              }
            : null,
        };
      });
  },

  // --------------------------------------------------------------------------
  // RÉSERVATIONS & LISTE D'ACHATS PRIVÉE
  // --------------------------------------------------------------------------

  async reserveGift(giftId: string, viewerCoupleId: string): Promise<void> {
    if (this.isLiveMode() && supabase) {
      const { error } = await supabase.from('reservations').insert({
        gift_id: giftId,
        reserved_by_couple_id: viewerCoupleId,
        is_purchased: false,
      });

      if (error) {
        if (error.code === '23505') {
          throw new Error('Ce cadeau vient tout juste d’être réservé par un autre couple.');
        }
        throw new Error('Impossible de réserver ce cadeau.');
      }
      return;
    }

    const db = readLocalDb();
    const gift = db.gifts.find((g) => g.id === giftId);
    if (!gift) throw new Error('Cadeau introuvable.');
    if (gift.couple_id === viewerCoupleId) {
      throw new Error('Vous ne pouvez pas réserver un cadeau de votre propre liste.');
    }
    const alreadyReserved = db.reservations.some((r) => r.gift_id === giftId);
    if (alreadyReserved) {
      throw new Error('Ce cadeau vient tout juste d’être réservé par un autre couple.');
    }

    db.reservations.push({
      id: generateId(),
      gift_id: giftId,
      reserved_by_couple_id: viewerCoupleId,
      is_purchased: false,
      created_at: new Date().toISOString(),
    });
    writeLocalDb(db);
  },

  async cancelReservation(giftId: string, viewerCoupleId: string): Promise<void> {
    if (this.isLiveMode() && supabase) {
      const { error } = await supabase
        .from('reservations')
        .delete()
        .eq('gift_id', giftId)
        .eq('reserved_by_couple_id', viewerCoupleId);

      if (error) throw new Error("Impossible d'annuler cette réservation.");
      return;
    }

    const db = readLocalDb();
    db.reservations = db.reservations.filter(
      (r) => !(r.gift_id === giftId && r.reserved_by_couple_id === viewerCoupleId)
    );
    writeLocalDb(db);
  },

  async toggleReservationPurchased(
    reservationId: string,
    viewerCoupleId: string,
    isPurchased: boolean
  ): Promise<void> {
    if (this.isLiveMode() && supabase) {
      const { error } = await supabase
        .from('reservations')
        .update({ is_purchased: isPurchased })
        .eq('id', reservationId)
        .eq('reserved_by_couple_id', viewerCoupleId);

      if (error) throw new Error('Impossible de mettre à jour le statut d’achat.');
      return;
    }

    const db = readLocalDb();
    const res = db.reservations.find(
      (r) => r.id === reservationId && r.reserved_by_couple_id === viewerCoupleId
    );
    if (res) {
      res.is_purchased = isPurchased;
      writeLocalDb(db);
    }
  },

  async getMyShoppingList(viewerCoupleId: string): Promise<ShoppingListItem[]> {
    if (this.isLiveMode() && supabase) {
      const [reservationsRes, giftsRes, couplesRes] = await Promise.all([
        supabase
          .from('reservations')
          .select('id, gift_id, reserved_by_couple_id, is_purchased, created_at')
          .eq('reserved_by_couple_id', viewerCoupleId)
          .order('created_at', { ascending: false }),
        supabase
          .from('gifts')
          .select('id, couple_id, recipient_type, title, description, url, price, is_favorite, created_at'),
        supabase.from('couples').select('*'),
      ]);

      if (reservationsRes.error) throw new Error('Impossible de charger vos réservations.');

      const giftsById = new Map((giftsRes.data ?? []).map((g) => [g.id, sanitizeOwnerGift(g as OwnerGiftDTO)]));
      const couplesById = new Map((couplesRes.data ?? []).map((c) => [c.id, c as Couple]));

      const items: ShoppingListItem[] = [];
      for (const r of (reservationsRes.data ?? []) as RawReservation[]) {
        const gift = giftsById.get(r.gift_id);
        if (!gift || gift.couple_id === viewerCoupleId) continue;
        const recipientCouple = couplesById.get(gift.couple_id);
        if (!recipientCouple) continue;
        items.push({
          reservation_id: r.id,
          gift_id: gift.id,
          is_purchased: r.is_purchased,
          reserved_at: r.created_at,
          gift,
          recipient_couple: recipientCouple,
        });
      }
      return items;
    }

    const db = readLocalDb();
    const giftsById = new Map(db.gifts.map((g) => [g.id, sanitizeOwnerGift(g)]));
    const couplesById = new Map(db.couples.map((c) => [c.id, c]));

    return db.reservations
      .filter((r) => r.reserved_by_couple_id === viewerCoupleId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .reduce<ShoppingListItem[]>((acc, r) => {
        const gift = giftsById.get(r.gift_id);
        if (!gift || gift.couple_id === viewerCoupleId) return acc;
        const recipientCouple = couplesById.get(gift.couple_id);
        if (!recipientCouple) return acc;
        acc.push({
          reservation_id: r.id,
          gift_id: gift.id,
          is_purchased: r.is_purchased,
          reserved_at: r.created_at,
          gift,
          recipient_couple: recipientCouple,
        });
        return acc;
      }, []);
  },
};
