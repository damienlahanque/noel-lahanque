import {
  DEFAULT_FAMILY_CODE,
  INITIAL_SEED_DATA,
  type LocalDatabaseState,
  type RawComment,
  type RawReservation,
} from '../data/seedData';
import { getCoupleDisplayName, getMemberFirstName, normalizeUrl } from '../lib/format';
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
  MemberRole,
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

async function hashLocalPassword(
  coupleId: string,
  memberRole: MemberRole,
  password: string
): Promise<string> {
  const data = new TextEncoder().encode(`${coupleId}::${memberRole}::${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function credKey(coupleId: string, memberRole: MemberRole): string {
  return `${coupleId}:${memberRole}`;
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

function sanitizeOwnerGift(
  gift: Partial<OwnerGiftDTO> &
    Pick<OwnerGiftDTO, 'id' | 'couple_id' | 'recipient_type' | 'title' | 'created_at'>
): OwnerGiftDTO {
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

function resolveGiverDisplayName(
  giftCoupleId: string,
  res: RawReservation,
  couple: Pick<Couple, 'couple_name' | 'nickname' | 'partner_1_name' | 'partner_2_name'> | undefined
): string {
  if (!couple) return 'Un autre couple';
  // Si un partenaire a réservé un cadeau individuel sur sa propre liste,
  // les autres couples voient son prénom (ex. "Damien") plutôt que "Laurine & Damien".
  if (res.reserved_by_couple_id === giftCoupleId && couple.partner_2_name) {
    const role: MemberRole = res.reserved_by_member_role === 'partner_2' ? 'partner_2' : 'partner_1';
    return getMemberFirstName(couple, role);
  }
  return getCoupleDisplayName(couple);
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
  // AUTHENTIFICATION PAR SOUS-PROFIL (SANS E-MAIL, MOT DE PASSE BCRYPT)
  // --------------------------------------------------------------------------

  async listCouplesForLogin(inviteCode: string = DEFAULT_FAMILY_CODE): Promise<LoginCoupleOption[]> {
    const sb = getSupabaseClient();
    if (sb) {
      const { data, error } = await sb.rpc('list_family_couples_for_login', {
        p_invite_code: inviteCode,
      });
      if (error) {
        throw new Error(
          'Impossible de charger les profils du foyer. Vérifiez que la migration SQL 005 a bien été exécutée dans Supabase.'
        );
      }
      return (data ?? []).map((row: Partial<LoginCoupleOption>) => ({
        id: row.id!,
        family_id: row.family_id!,
        family_name: row.family_name ?? 'Noël en Famille',
        couple_name: row.couple_name!,
        nickname: row.nickname ?? null,
        partner_1_name: row.partner_1_name!,
        partner_2_name: row.partner_2_name ?? null,
        avatar_color: row.avatar_color ?? '#1B4332',
        has_password: Boolean(row.has_password),
        partner_1_has_password: Boolean(row.partner_1_has_password ?? row.has_password),
        partner_2_has_password: Boolean(row.partner_2_has_password),
      }));
    }

    const db = readLocalDb();
    return db.couples.map((c) => {
      const p1 = Boolean(db.credentials[credKey(c.id, 'partner_1')] || db.credentials[c.id]);
      const p2 = Boolean(db.credentials[credKey(c.id, 'partner_2')]);
      return {
        id: c.id,
        family_id: c.family_id,
        family_name: db.family.name,
        couple_name: c.couple_name,
        nickname: c.nickname,
        partner_1_name: c.partner_1_name,
        partner_2_name: c.partner_2_name,
        avatar_color: c.avatar_color,
        has_password: p1 || p2,
        partner_1_has_password: p1,
        partner_2_has_password: p2,
      };
    });
  },

  async activateCouplePassword(
    coupleId: string,
    password: string,
    memberRole: MemberRole = 'partner_1',
    nickname?: string
  ): Promise<{ token: string; couple: Couple; memberRole: MemberRole }> {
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
        p_member_role: memberRole,
      });
      if (error || !data) {
        throw new Error(error?.message || "Impossible d'activer ce profil.");
      }
      const payload = data as { token: string; couple: Couple; member_role?: MemberRole };
      setSupabaseSessionToken(payload.token);
      return {
        token: payload.token,
        couple: payload.couple,
        memberRole: payload.member_role ?? memberRole,
      };
    }

    const db = readLocalDb();
    const key = credKey(coupleId, memberRole);
    if (db.credentials[key]) {
      throw new Error('Ce profil a déjà défini son mot de passe.');
    }
    const couple = db.couples.find((c) => c.id === coupleId);
    if (!couple) throw new Error('Profil introuvable.');

    db.credentials[key] = await hashLocalPassword(coupleId, memberRole, cleanPassword);
    if (nickname?.trim()) {
      couple.nickname = nickname.trim();
    }
    writeLocalDb(db);
    return { token: `local:${coupleId}:${memberRole}`, couple, memberRole };
  },

  async loginCoupleWithPassword(
    coupleId: string,
    password: string,
    memberRole: MemberRole = 'partner_1'
  ): Promise<{ token: string; couple: Couple; memberRole: MemberRole }> {
    const cleanPassword = password.trim();
    if (!cleanPassword) {
      throw new Error('Veuillez saisir votre mot de passe.');
    }

    const sb = getSupabaseClient();
    if (sb) {
      const { data, error } = await sb.rpc('login_couple_with_password', {
        p_couple_id: coupleId,
        p_password: cleanPassword,
        p_member_role: memberRole,
      });
      if (error || !data) {
        throw new Error(error?.message || 'Mot de passe incorrect.');
      }
      const payload = data as { token: string; couple: Couple; member_role?: MemberRole };
      setSupabaseSessionToken(payload.token);
      return {
        token: payload.token,
        couple: payload.couple,
        memberRole: payload.member_role ?? memberRole,
      };
    }

    const db = readLocalDb();
    const key = credKey(coupleId, memberRole);
    const storedHash = db.credentials[key];
    if (!storedHash) {
      throw new Error("Ce profil n'a pas encore défini de mot de passe.");
    }
    const candidateHash = await hashLocalPassword(coupleId, memberRole, cleanPassword);
    if (candidateHash !== storedHash) {
      throw new Error('Mot de passe incorrect.');
    }
    const couple = db.couples.find((c) => c.id === coupleId);
    if (!couple) throw new Error('Profil introuvable.');
    return { token: `local:${coupleId}:${memberRole}`, couple, memberRole };
  },

  async changeCouplePassword(
    coupleId: string,
    memberRole: MemberRole,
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
    const key = credKey(coupleId, memberRole);
    const storedHash = db.credentials[key];
    const currentHash = await hashLocalPassword(coupleId, memberRole, currentPassword.trim());
    if (!storedHash || storedHash !== currentHash) {
      throw new Error('Le mot de passe actuel est incorrect.');
    }
    db.credentials[key] = await hashLocalPassword(coupleId, memberRole, newPassword.trim());
    writeLocalDb(db);
  },

  async restoreSession(token: string): Promise<{ couple: Couple; memberRole: MemberRole } | null> {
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
      // Supporte à la fois le format 005 ({ couple, member_role }) et l'ancien format 002 (Couple direct)
      if (typeof data === 'object' && 'couple' in data) {
        const payload = data as { couple: Couple; member_role?: MemberRole };
        return {
          couple: payload.couple,
          memberRole: payload.member_role ?? 'partner_1',
        };
      }
      return { couple: data as Couple, memberRole: 'partner_1' };
    }

    if (!token.startsWith('local:')) return null;
    const parts = token.split(':');
    const coupleId = parts[1];
    const memberRole: MemberRole = parts[2] === 'partner_2' ? 'partner_2' : 'partner_1';
    const db = readLocalDb();
    const couple = db.couples.find((c) => c.id === coupleId);
    return couple ? { couple, memberRole } : null;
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
    if (!couple) throw new Error('Profil introuvable.');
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
        sb
          .from('couples')
          .select('*')
          .eq('family_id', me.family_id)
          .order('created_at', { ascending: true }),
        sb.from('gifts').select('id, couple_id'),
      ]);

      if (familyRes.error || !familyRes.data) throw new Error('Famille introuvable.');
      if (couplesRes.error) throw new Error('Impossible de charger les membres.');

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
        .select(
          'id, couple_id, recipient_type, title, description, url, image_url, price, is_favorite, created_at'
        )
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

  /**
   * Charge les réservations et discussions secrètes UNIQUEMENT pour les cadeaux
   * individuels du partenaire (ex. pour Laurine quand Damien est connecté).
   * Ne touche JAMAIS aux cadeaux 'couple' ni aux cadeaux destinés au membre connecté.
   */
  async getPartnerSecretGifts(
    coupleId: string,
    viewerMemberRole: MemberRole
  ): Promise<GiverGiftDTO[]> {
    const targetRecipient: MemberRole = viewerMemberRole === 'partner_1' ? 'partner_2' : 'partner_1';

    const sb = getSupabaseClient();
    if (sb) {
      const [giftsRes, reservationsRes, commentsRes, couplesRes] = await Promise.all([
        sb
          .from('gifts')
          .select(
            'id, couple_id, recipient_type, title, description, url, image_url, price, is_favorite, created_at'
          )
          .eq('couple_id', coupleId)
          .eq('recipient_type', targetRecipient)
          .order('is_favorite', { ascending: false })
          .order('created_at', { ascending: false }),
        sb
          .from('reservations')
          .select(
            'id, gift_id, reserved_by_couple_id, reserved_by_member_role, is_purchased, is_group_gift, contribution_amount, created_at'
          )
          .order('created_at', { ascending: true }),
        sb
          .from('gift_comments')
          .select('id, gift_id, author_couple_id, content, created_at')
          .order('created_at', { ascending: true }),
        sb.from('couples').select('id, couple_name, nickname, partner_1_name, partner_2_name, avatar_color'),
      ]);

      if (giftsRes.error) throw new Error('Impossible de charger les idées de votre partenaire.');

      const coupleById = new Map<
        string,
        Pick<Couple, 'id' | 'couple_name' | 'nickname' | 'partner_1_name' | 'partner_2_name' | 'avatar_color'>
      >();
      for (const c of (couplesRes.data ?? []) as Array<
        Pick<Couple, 'id' | 'couple_name' | 'nickname' | 'partner_1_name' | 'partner_2_name' | 'avatar_color'>
      >) {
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
          reserved_by_couple_name: resolveGiverDisplayName(coupleId, r, c),
          is_reserved_by_me: r.reserved_by_couple_id === coupleId,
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
          author_couple_name:
            cm.author_couple_id === coupleId && c
              ? getMemberFirstName(c, viewerMemberRole)
              : c
                ? getCoupleDisplayName(c)
                : 'Un autre couple',
          author_avatar_color: c?.avatar_color ?? '#1B4332',
          is_mine: cm.author_couple_id === coupleId,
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
      .filter((g) => g.couple_id === coupleId && g.recipient_type === targetRecipient)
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
              reserved_by_couple_name: resolveGiverDisplayName(coupleId, r, c),
              is_reserved_by_me: r.reserved_by_couple_id === coupleId,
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
              author_couple_name:
                cm.author_couple_id === coupleId && c
                  ? getMemberFirstName(c, viewerMemberRole)
                  : c
                    ? getCoupleDisplayName(c)
                    : 'Un autre couple',
              author_avatar_color: c?.avatar_color ?? '#1B4332',
              is_mine: cm.author_couple_id === coupleId,
              content: cm.content,
              created_at: cm.created_at,
            };
          });

        return { ...gift, reservations, comments };
      });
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
        .select(
          'id, couple_id, recipient_type, title, description, url, image_url, price, is_favorite, created_at'
        )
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
        .select(
          'id, couple_id, recipient_type, title, description, url, image_url, price, is_favorite, created_at'
        )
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
  // VUE OFFREUR (AUTRES COUPLES)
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
          .select(
            'id, couple_id, recipient_type, title, description, url, image_url, price, is_favorite, created_at'
          )
          .eq('couple_id', targetCoupleId)
          .order('is_favorite', { ascending: false })
          .order('created_at', { ascending: false }),
        sb
          .from('reservations')
          .select(
            'id, gift_id, reserved_by_couple_id, reserved_by_member_role, is_purchased, is_group_gift, contribution_amount, created_at'
          )
          .order('created_at', { ascending: true }),
        sb
          .from('gift_comments')
          .select('id, gift_id, author_couple_id, content, created_at')
          .order('created_at', { ascending: true }),
        sb
          .from('couples')
          .select('id, couple_name, nickname, partner_1_name, partner_2_name, avatar_color'),
      ]);

      if (giftsRes.error) throw new Error('Impossible de charger cette liste.');

      const coupleById = new Map<
        string,
        Pick<Couple, 'id' | 'couple_name' | 'nickname' | 'partner_1_name' | 'partner_2_name' | 'avatar_color'>
      >();
      for (const c of (couplesRes.data ?? []) as Array<
        Pick<Couple, 'id' | 'couple_name' | 'nickname' | 'partner_1_name' | 'partner_2_name' | 'avatar_color'>
      >) {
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
          reserved_by_couple_name: resolveGiverDisplayName(targetCoupleId, r, c),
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
              reserved_by_couple_name: resolveGiverDisplayName(targetCoupleId, r, c),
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
  // RÉSERVATIONS (EXCLUSIVES, COMMUNES, OU SECRÈTES PARTENAIRE) & COMMENTAIRES
  // --------------------------------------------------------------------------

  async reserveGift(
    giftId: string,
    viewerCoupleId: string,
    viewerMemberRole: MemberRole,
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
        reserved_by_member_role: viewerMemberRole,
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
      const allowedTarget: MemberRole = viewerMemberRole === 'partner_1' ? 'partner_2' : 'partner_1';
      if (gift.recipient_type !== allowedTarget) {
        throw new Error('Vous ne pouvez pas réserver un cadeau qui vous est destiné.');
      }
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
      reserved_by_member_role: viewerMemberRole,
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

  async getMyShoppingList(
    viewerCoupleId: string,
    viewerMemberRole: MemberRole
  ): Promise<ShoppingListItem[]> {
    const partnerTargetRole: MemberRole =
      viewerMemberRole === 'partner_1' ? 'partner_2' : 'partner_1';

    const sb = getSupabaseClient();
    if (sb) {
      const [allReservationsRes, giftsRes, couplesRes] = await Promise.all([
        sb
          .from('reservations')
          .select(
            'id, gift_id, reserved_by_couple_id, reserved_by_member_role, is_purchased, is_group_gift, contribution_amount, created_at'
          )
          .order('created_at', { ascending: false }),
        sb
          .from('gifts')
          .select(
            'id, couple_id, recipient_type, title, description, url, image_url, price, is_favorite, created_at'
          ),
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
        if (!gift) continue;

        const isPartnerSecret = gift.couple_id === viewerCoupleId;
        // Double garde-fou anti-spoiler côté client (en plus de PostgreSQL RLS)
        if (isPartnerSecret && gift.recipient_type !== partnerTargetRole) continue;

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
                return resolveGiverDisplayName(gift.couple_id, other, c);
              })
          : [];

        items.push({
          reservation_id: r.id,
          gift_id: gift.id,
          is_purchased: r.is_purchased,
          is_group_gift: Boolean(r.is_group_gift),
          is_partner_secret: isPartnerSecret,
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
        if (!gift) return acc;

        const isPartnerSecret = gift.couple_id === viewerCoupleId;
        if (isPartnerSecret && gift.recipient_type !== partnerTargetRole) return acc;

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
                return resolveGiverDisplayName(gift.couple_id, other, c);
              })
          : [];

        acc.push({
          reservation_id: r.id,
          gift_id: gift.id,
          is_purchased: r.is_purchased,
          is_group_gift: Boolean(r.is_group_gift),
          is_partner_secret: isPartnerSecret,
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
