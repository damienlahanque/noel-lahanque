import {
  DEFAULT_FAMILY_CODE,
  INITIAL_SEED_DATA,
  type LocalDatabaseState,
  type RawComment,
  type RawReservation,
} from '../data/seedData';
import { getCoupleDisplayName, normalizeUrl } from '../lib/format';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  setSupabaseSessionToken,
} from '../lib/supabase';
import type {
  Couple,
  CoupleSummary,
  Family,
  GiftComment,
  GiftFormInput,
  GiftReservationInfo,
  GiverGiftDTO,
  LinkPreviewResult,
  LoginCoupleOption,
  OwnerGiftDTO,
  ShoppingListItem,
  UpdateProfileInput,
} from '../types/database';

const STORAGE_KEY = 'noel_en_famille_db_v2';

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

async function hashLocalPassword(coupleId: string, password: string): Promise<string> {
  const data = new TextEncoder().encode(`${coupleId}::${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readLocalDb(): LocalDatabaseState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_SEED_DATA));
      return structuredClone(INITIAL_SEED_DATA);
    }
    const parsed = JSON.parse(raw) as LocalDatabaseState;
    if (!parsed.credentials) parsed.credentials = {};
    if (!parsed.comments) parsed.comments = [];
    return parsed;
  } catch {
    return structuredClone(INITIAL_SEED_DATA);
  }
}

function writeLocalDb(state: LocalDatabaseState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function sanitizeOwnerGift(gift: Partial<OwnerGiftDTO> & Pick<OwnerGiftDTO, 'id' | 'couple_id' | 'recipient_type' | 'title' | 'created_at'>): OwnerGiftDTO {
  return {
    id: gift.id,
    couple_id: gift.couple_id,
    recipient_type: gift.recipient_type,
    title: gift.title,
    description: gift.description ?? null,
    url: gift.url ?? null,
    image_url: gift.image_url ?? null,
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
    return isSupabaseConfigured;
  },

  // --------------------------------------------------------------------------
  // APERÇU AUTOMATIQUE DE LIEN (NETLIFY FUNCTION)
  // --------------------------------------------------------------------------

  async fetchLinkPreview(rawUrl: string): Promise<LinkPreviewResult | null> {
    const normalized = normalizeUrl(rawUrl);
    if (!normalized) return null;

    try {
      const res = await fetch(
        `/.netlify/functions/link-preview?url=${encodeURIComponent(normalized)}`
      );
      if (!res.ok) return null;
      return (await res.json()) as LinkPreviewResult;
    } catch {
      return null;
    }
  },

  // --------------------------------------------------------------------------
  // AUTHENTIFICATION PAR COUPLE (SANS E-MAIL, MOT DE PASSE HACHÉ)
  // --------------------------------------------------------------------------

  async listCouplesForLogin(inviteCode: string = DEFAULT_FAMILY_CODE): Promise<LoginCoupleOption[]> {
    const sb = getSupabaseClient();
    if (sb) {
      const { data, error } = await sb.rpc('list_family_couples_for_login', {
        p_invite_code: inviteCode,
      });
      if (error) {
        throw new Error(
          'Impossible de charger les couples du foyer. Vérifiez que le script SQL 002 a bien été exécuté dans Supabase.'
        );
      }
      return (data ?? []) as LoginCoupleOption[];
    }

    const db = readLocalDb();
    return db.couples.map((c) => ({
      id: c.id,
      family_id: c.family_id,
      family_name: db.family.name,
      couple_name: c.couple_name,
      nickname: c.nickname,
      partner_1_name: c.partner_1_name,
      partner_2_name: c.partner_2_name,
      avatar_color: c.avatar_color,
      has_password: Boolean(db.credentials[c.id]),
    }));
  },

  async activateCouplePassword(
    coupleId: string,
    password: string,
    nickname?: string
  ): Promise<{ token: string; couple: Couple }> {
    const cleanPassword = password.trim();
    if (cleanPassword.length < 4) {
      throw new Error('Le mot de passe doit contenir au moins 4 caractères.');
    }

    const sb = getSupabaseClient();
    if (sb) {
      const { data, error } = await sb.rpc('activate_couple_password', {
        p_couple_id: coupleId,
        p_password: cleanPassword,
        p_nickname: nickname?.trim() || null,
      });
      if (error || !data) {
        throw new Error(error?.message || "Impossible d'activer ce couple.");
      }
      const payload = data as { token: string; couple: Couple };
      setSupabaseSessionToken(payload.token);
      return payload;
    }

    const db = readLocalDb();
    if (db.credentials[coupleId]) {
      throw new Error(
        'Ce couple a déjà défini son mot de passe. Demandez-le à votre partenaire pour vous connecter.'
      );
    }
    const couple = db.couples.find((c) => c.id === coupleId);
    if (!couple) throw new Error('Couple introuvable.');

    db.credentials[coupleId] = await hashLocalPassword(coupleId, cleanPassword);
    if (nickname?.trim()) {
      couple.nickname = nickname.trim();
    }
    writeLocalDb(db);
    return { token: `local:${coupleId}`, couple };
  },

  async loginCoupleWithPassword(
    coupleId: string,
    password: string
  ): Promise<{ token: string; couple: Couple }> {
    const cleanPassword = password.trim();
    if (!cleanPassword) {
      throw new Error('Veuillez saisir le mot de passe du couple.');
    }

    const sb = getSupabaseClient();
    if (sb) {
      const { data, error } = await sb.rpc('login_couple_with_password', {
        p_couple_id: coupleId,
        p_password: cleanPassword,
      });
      if (error || !data) {
        throw new Error(error?.message || 'Mot de passe incorrect.');
      }
      const payload = data as { token: string; couple: Couple };
      setSupabaseSessionToken(payload.token);
      return payload;
    }

    const db = readLocalDb();
    const storedHash = db.credentials[coupleId];
    if (!storedHash) {
      throw new Error("Ce couple n'a pas encore défini de mot de passe.");
    }
    const candidateHash = await hashLocalPassword(coupleId, cleanPassword);
    if (candidateHash !== storedHash) {
      throw new Error('Mot de passe incorrect. Vérifiez auprès de votre partenaire !');
    }
    const couple = db.couples.find((c) => c.id === coupleId);
    if (!couple) throw new Error('Couple introuvable.');
    return { token: `local:${coupleId}`, couple };
  },

  async changeCouplePassword(
    coupleId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<void> {
    if (newPassword.trim().length < 4) {
      throw new Error('Le nouveau mot de passe doit contenir au moins 4 caractères.');
    }

    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb.rpc('change_couple_password', {
        p_current_password: currentPassword.trim(),
        p_new_password: newPassword.trim(),
      });
      if (error) {
        throw new Error(error.message || 'Impossible de modifier le mot de passe.');
      }
      return;
    }

    const db = readLocalDb();
    const storedHash = db.credentials[coupleId];
    const currentHash = await hashLocalPassword(coupleId, currentPassword.trim());
    if (!storedHash || storedHash !== currentHash) {
      throw new Error('Le mot de passe actuel est incorrect.');
    }
    db.credentials[coupleId] = await hashLocalPassword(coupleId, newPassword.trim());
    writeLocalDb(db);
  },

  async restoreSession(token: string): Promise<Couple | null> {
    const sb = getSupabaseClient();
    if (sb) {
      setSupabaseSessionToken(token);
      const authedClient = getSupabaseClient();
      if (!authedClient) return null;
      const { data, error } = await authedClient.rpc('get_session_couple');
      if (error || !data) {
        setSupabaseSessionToken(null);
        return null;
      }
      return data as Couple;
    }

    if (!token.startsWith('local:')) return null;
    const coupleId = token.slice('local:'.length);
    const db = readLocalDb();
    return db.couples.find((c) => c.id === coupleId) ?? null;
  },

  async logoutSession(): Promise<void> {
    const sb = getSupabaseClient();
    if (sb) {
      try {
        await sb.rpc('logout_couple_session');
      } finally {
        setSupabaseSessionToken(null);
      }
    }
  },

  async updateCoupleProfile(coupleId: string, input: UpdateProfileInput): Promise<Couple> {
    const sb = getSupabaseClient();
    if (sb) {
      const { data, error } = await sb.rpc('update_couple_profile', {
        p_nickname: input.nickname.trim() || null,
        p_avatar_color: input.avatar_color,
      });
      if (error || !data) {
        throw new Error(error?.message || 'Impossible de mettre à jour le profil.');
      }
      return data as Couple;
    }

    const db = readLocalDb();
    const couple = db.couples.find((c) => c.id === coupleId);
    if (!couple) throw new Error('Couple introuvable.');
    couple.nickname = input.nickname.trim() || null;
    couple.avatar_color = input.avatar_color || couple.avatar_color;
    writeLocalDb(db);
    return { ...couple };
  },

  // --------------------------------------------------------------------------
  // FAMILLE & COUPLES
  // --------------------------------------------------------------------------

  async getFamilyAndCouples(currentCoupleId: string): Promise<{
    family: Family;
    couples: CoupleSummary[];
  }> {
    const sb = getSupabaseClient();
    if (sb) {
      const { data: me, error: meError } = await sb
        .from('couples')
        .select('family_id')
        .eq('id', currentCoupleId)
        .single();
      if (meError || !me) throw new Error('Impossible de charger votre foyer.');

      const [familyRes, couplesRes, giftsRes] = await Promise.all([
        sb.from('families').select('*').eq('id', me.family_id).single(),
        sb.from('couples').select('*').eq('family_id', me.family_id).order('created_at', { ascending: true }),
        sb.from('gifts').select('id, couple_id'),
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

  // --------------------------------------------------------------------------
  // VUE PROPRIÉTAIRE (ANTI-SPOILER STRICT : ZÉRO RÉSERVATION NI COMMENTAIRE)
  // --------------------------------------------------------------------------

  async getOwnerWishlist(ownerCoupleId: string): Promise<OwnerGiftDTO[]> {
    const sb = getSupabaseClient();
    if (sb) {
      const { data, error } = await sb
        .from('gifts')
        .select('id, couple_id, recipient_type, title, description, url, image_url, price, is_favorite, created_at')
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
      image_url: normalizeUrl(input.image_url),
      price: parsePriceInput(input.price),
      is_favorite: input.is_favorite,
    };

    const sb = getSupabaseClient();
    if (sb) {
      const { data, error } = await sb
        .from('gifts')
        .insert(payload)
        .select('id, couple_id, recipient_type, title, description, url, image_url, price, is_favorite, created_at')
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
      image_url: normalizeUrl(input.image_url),
      price: parsePriceInput(input.price),
      is_favorite: input.is_favorite,
    };

    const sb = getSupabaseClient();
    if (sb) {
      const { data, error } = await sb
        .from('gifts')
        .update(patch)
        .eq('id', giftId)
        .eq('couple_id', ownerCoupleId)
        .select('id, couple_id, recipient_type, title, description, url, image_url, price, is_favorite, created_at')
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
    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb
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
    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb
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
    db.comments = db.comments.filter((c) => c.gift_id !== giftId);
    writeLocalDb(db);
  },

  // --------------------------------------------------------------------------
  // VUE OFFREUR (RÉSERVATIONS SOLO / GROUPE + COMMENTAIRES SECRETS)
  // --------------------------------------------------------------------------

  async getOtherCoupleWishlist(targetCoupleId: string, viewerCoupleId: string): Promise<GiverGiftDTO[]> {
    if (targetCoupleId === viewerCoupleId) {
      throw new Error('Accès refusé : utilisez la vue propriétaire pour votre propre liste.');
    }

    const sb = getSupabaseClient();
    if (sb) {
      const [giftsRes, reservationsRes, commentsRes, couplesRes] = await Promise.all([
        sb
          .from('gifts')
          .select('id, couple_id, recipient_type, title, description, url, image_url, price, is_favorite, created_at')
          .eq('couple_id', targetCoupleId)
          .order('is_favorite', { ascending: false })
          .order('created_at', { ascending: false }),
        sb
          .from('reservations')
          .select('id, gift_id, reserved_by_couple_id, is_purchased, is_group_gift, contribution_amount, created_at')
          .order('created_at', { ascending: true }),
        sb
          .from('gift_comments')
          .select('id, gift_id, author_couple_id, content, created_at')
          .order('created_at', { ascending: true }),
        sb.from('couples').select('id, couple_name, nickname, avatar_color'),
      ]);

      if (giftsRes.error) throw new Error('Impossible de charger cette liste.');

      const coupleById = new Map<string, Pick<Couple, 'id' | 'couple_name' | 'nickname' | 'avatar_color'>>();
      for (const c of (couplesRes.data ?? []) as Array<Pick<Couple, 'id' | 'couple_name' | 'nickname' | 'avatar_color'>>) {
        coupleById.set(c.id, c);
      }

      const reservationsByGift = new Map<string, GiftReservationInfo[]>();
      for (const r of (reservationsRes.data ?? []) as RawReservation[]) {
        const c = coupleById.get(r.reserved_by_couple_id);
        const list = reservationsByGift.get(r.gift_id) ?? [];
        list.push({
          id: r.id,
          gift_id: r.gift_id,
          reserved_by_couple_id: r.reserved_by_couple_id,
          reserved_by_couple_name: c ? getCoupleDisplayName(c) : 'Un autre couple',
          is_reserved_by_me: r.reserved_by_couple_id === viewerCoupleId,
          is_purchased: r.is_purchased,
          is_group_gift: Boolean(r.is_group_gift),
          contribution_amount:
            r.contribution_amount !== null && r.contribution_amount !== undefined
              ? Number(r.contribution_amount)
              : null,
          created_at: r.created_at,
        });
        reservationsByGift.set(r.gift_id, list);
      }

      const commentsByGift = new Map<string, GiftComment[]>();
      for (const cm of (commentsRes.data ?? []) as RawComment[]) {
        const c = coupleById.get(cm.author_couple_id);
        const list = commentsByGift.get(cm.gift_id) ?? [];
        list.push({
          id: cm.id,
          gift_id: cm.gift_id,
          author_couple_id: cm.author_couple_id,
          author_couple_name: c ? getCoupleDisplayName(c) : 'Un autre couple',
          author_avatar_color: c?.avatar_color ?? '#1B4332',
          is_mine: cm.author_couple_id === viewerCoupleId,
          content: cm.content,
          created_at: cm.created_at,
        });
        commentsByGift.set(cm.gift_id, list);
      }

      return (giftsRes.data ?? []).map((rawGift) => {
        const gift = sanitizeOwnerGift(rawGift as OwnerGiftDTO);
        return {
          ...gift,
          reservations: reservationsByGift.get(gift.id) ?? [],
          comments: commentsByGift.get(gift.id) ?? [],
        };
      });
    }

    const db = readLocalDb();
    const coupleById = new Map(db.couples.map((c) => [c.id, c]));

    return db.gifts
      .filter((g) => g.couple_id === targetCoupleId)
      .sort((a, b) => {
        if (a.is_favorite !== b.is_favorite) return a.is_favorite ? -1 : 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      })
      .map((rawGift) => {
        const gift = sanitizeOwnerGift(rawGift);
        const reservations: GiftReservationInfo[] = db.reservations
          .filter((r) => r.gift_id === gift.id)
          .map((r) => {
            const c = coupleById.get(r.reserved_by_couple_id);
            return {
              id: r.id,
              gift_id: r.gift_id,
              reserved_by_couple_id: r.reserved_by_couple_id,
              reserved_by_couple_name: c ? getCoupleDisplayName(c) : 'Un autre couple',
              is_reserved_by_me: r.reserved_by_couple_id === viewerCoupleId,
              is_purchased: r.is_purchased,
              is_group_gift: Boolean(r.is_group_gift),
              contribution_amount: r.contribution_amount ?? null,
              created_at: r.created_at,
            };
          });

        const comments: GiftComment[] = db.comments
          .filter((cm) => cm.gift_id === gift.id)
          .map((cm) => {
            const c = coupleById.get(cm.author_couple_id);
            return {
              id: cm.id,
              gift_id: cm.gift_id,
              author_couple_id: cm.author_couple_id,
              author_couple_name: c ? getCoupleDisplayName(c) : 'Un autre couple',
              author_avatar_color: c?.avatar_color ?? '#1B4332',
              is_mine: cm.author_couple_id === viewerCoupleId,
              content: cm.content,
              created_at: cm.created_at,
            };
          });

        return { ...gift, reservations, comments };
      });
  },

  // --------------------------------------------------------------------------
  // RÉSERVATIONS (EXCLUSIVES OU COMMUNES) & COMMENTAIRES SECRETS
  // --------------------------------------------------------------------------

  async reserveGift(
    giftId: string,
    viewerCoupleId: string,
    options?: { isGroupGift?: boolean; contributionAmount?: number | null }
  ): Promise<void> {
    const isGroupGift = Boolean(options?.isGroupGift);
    const contributionAmount =
      options?.contributionAmount !== undefined ? options.contributionAmount : null;

    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb.from('reservations').insert({
        gift_id: giftId,
        reserved_by_couple_id: viewerCoupleId,
        is_purchased: false,
        is_group_gift: isGroupGift,
        contribution_amount: contributionAmount,
      });

      if (error) {
        if (error.code === '23505') {
          throw new Error('Vous participez déjà à ce cadeau.');
        }
        throw new Error(error.message || 'Impossible de réserver ce cadeau.');
      }
      return;
    }

    const db = readLocalDb();
    const gift = db.gifts.find((g) => g.id === giftId);
    if (!gift) throw new Error('Cadeau introuvable.');
    if (gift.couple_id === viewerCoupleId) {
      throw new Error('Vous ne pouvez pas réserver un cadeau de votre propre liste.');
    }

    const existing = db.reservations.filter((r) => r.gift_id === giftId);
    if (existing.some((r) => r.reserved_by_couple_id === viewerCoupleId)) {
      throw new Error('Vous participez déjà à ce cadeau.');
    }
    if (existing.some((r) => !r.is_group_gift)) {
      throw new Error('Ce cadeau est déjà réservé en exclusivité par un autre couple.');
    }
    if (existing.some((r) => r.is_group_gift) && !isGroupGift) {
      throw new Error('Ce cadeau est déjà ouvert en cadeau commun.');
    }

    db.reservations.push({
      id: generateId(),
      gift_id: giftId,
      reserved_by_couple_id: viewerCoupleId,
      is_purchased: false,
      is_group_gift: isGroupGift,
      contribution_amount: contributionAmount,
      created_at: new Date().toISOString(),
    });
    writeLocalDb(db);
  },

  async cancelReservation(giftId: string, viewerCoupleId: string): Promise<void> {
    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb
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
    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb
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

  async addGiftComment(giftId: string, authorCoupleId: string, content: string): Promise<void> {
    const clean = content.trim();
    if (!clean) return;

    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb.from('gift_comments').insert({
        gift_id: giftId,
        author_couple_id: authorCoupleId,
        content: clean,
      });
      if (error) throw new Error("Impossible d'envoyer le commentaire.");
      return;
    }

    const db = readLocalDb();
    db.comments.push({
      id: generateId(),
      gift_id: giftId,
      author_couple_id: authorCoupleId,
      content: clean,
      created_at: new Date().toISOString(),
    });
    writeLocalDb(db);
  },

  async deleteGiftComment(commentId: string, authorCoupleId: string): Promise<void> {
    const sb = getSupabaseClient();
    if (sb) {
      const { error } = await sb
        .from('gift_comments')
        .delete()
        .eq('id', commentId)
        .eq('author_couple_id', authorCoupleId);
      if (error) throw new Error('Impossible de supprimer ce commentaire.');
      return;
    }

    const db = readLocalDb();
    db.comments = db.comments.filter(
      (c) => !(c.id === commentId && c.author_couple_id === authorCoupleId)
    );
    writeLocalDb(db);
  },

  async getMyShoppingList(viewerCoupleId: string): Promise<ShoppingListItem[]> {
    const sb = getSupabaseClient();
    if (sb) {
      const [allReservationsRes, giftsRes, couplesRes] = await Promise.all([
        sb
          .from('reservations')
          .select('id, gift_id, reserved_by_couple_id, is_purchased, is_group_gift, contribution_amount, created_at')
          .order('created_at', { ascending: false }),
        sb
          .from('gifts')
          .select('id, couple_id, recipient_type, title, description, url, image_url, price, is_favorite, created_at'),
        sb.from('couples').select('*'),
      ]);

      if (allReservationsRes.error) throw new Error('Impossible de charger vos réservations.');

      const allRes = (allReservationsRes.data ?? []) as RawReservation[];
      const giftsById = new Map(
        (giftsRes.data ?? []).map((g) => [g.id, sanitizeOwnerGift(g as OwnerGiftDTO)])
      );
      const couplesById = new Map((couplesRes.data ?? []).map((c) => [c.id, c as Couple]));

      const myRes = allRes.filter((r) => r.reserved_by_couple_id === viewerCoupleId);

      const items: ShoppingListItem[] = [];
      for (const r of myRes) {
        const gift = giftsById.get(r.gift_id);
        if (!gift || gift.couple_id === viewerCoupleId) continue;
        const recipientCouple = couplesById.get(gift.couple_id);
        if (!recipientCouple) continue;

        const coGivers = r.is_group_gift
          ? allRes
              .filter(
                (other) =>
                  other.gift_id === r.gift_id && other.reserved_by_couple_id !== viewerCoupleId
              )
              .map((other) => {
                const c = couplesById.get(other.reserved_by_couple_id);
                return c ? getCoupleDisplayName(c) : 'Un autre couple';
              })
          : [];

        items.push({
          reservation_id: r.id,
          gift_id: gift.id,
          is_purchased: r.is_purchased,
          is_group_gift: Boolean(r.is_group_gift),
          contribution_amount:
            r.contribution_amount !== null && r.contribution_amount !== undefined
              ? Number(r.contribution_amount)
              : null,
          co_givers: coGivers,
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

        const coGivers = r.is_group_gift
          ? db.reservations
              .filter(
                (other) =>
                  other.gift_id === r.gift_id && other.reserved_by_couple_id !== viewerCoupleId
              )
              .map((other) => {
                const c = couplesById.get(other.reserved_by_couple_id);
                return c ? getCoupleDisplayName(c) : 'Un autre couple';
              })
          : [];

        acc.push({
          reservation_id: r.id,
          gift_id: gift.id,
          is_purchased: r.is_purchased,
          is_group_gift: Boolean(r.is_group_gift),
          contribution_amount: r.contribution_amount ?? null,
          co_givers: coGivers,
          reserved_at: r.created_at,
          gift,
          recipient_couple: recipientCouple,
        });
        return acc;
      }, []);
  },
};
