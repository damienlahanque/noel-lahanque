import type { Couple, Family, OwnerGiftDTO } from '../types/database';

export interface RawReservation {
  id: string;
  gift_id: string;
  reserved_by_couple_id: string;
  reserved_by_member_role?: 'partner_1' | 'partner_2' | null;
  is_purchased: boolean;
  is_group_gift: boolean;
  contribution_amount: number | null;
  created_at: string;
}

export interface RawComment {
  id: string;
  gift_id: string;
  author_couple_id: string;
  content: string;
  created_at: string;
}

export interface LocalDatabaseState {
  family: Family;
  couples: Couple[];
  credentials: Record<string, string>;
  gifts: OwnerGiftDTO[];
  reservations: RawReservation[];
  comments: RawComment[];
}

export const DEFAULT_FAMILY_CODE =
  (import.meta.env.VITE_DEFAULT_FAMILY_CODE as string | undefined)?.trim() || 'NOEL-BULTEL-2026';
export const DEMO_FAMILY_ID = '11111111-1111-1111-1111-111111111111';

export const INITIAL_SEED_DATA: LocalDatabaseState = {
  family: {
    id: DEMO_FAMILY_ID,
    name: 'Famille Bultel',
    invite_code: DEFAULT_FAMILY_CODE,
    created_at: '2026-11-01T10:00:00.000Z',
  },
  couples: [
    {
      id: '55555555-5555-5555-5555-555555555501',
      family_id: DEMO_FAMILY_ID,
      couple_name: 'Laurine & Damien',
      nickname: null,
      partner_1_name: 'Laurine',
      partner_2_name: 'Damien',
      email: null,
      avatar_color: '#1B4332',
      created_at: '2026-11-01T10:01:00.000Z',
    },
    {
      id: '55555555-5555-5555-5555-555555555502',
      family_id: DEMO_FAMILY_ID,
      couple_name: 'Christophe & Laurence',
      nickname: null,
      partner_1_name: 'Christophe',
      partner_2_name: 'Laurence',
      email: null,
      avatar_color: '#9B2226',
      created_at: '2026-11-01T10:02:00.000Z',
    },
    {
      id: '55555555-5555-5555-5555-555555555503',
      family_id: DEMO_FAMILY_ID,
      couple_name: 'Florian & Mathilde',
      nickname: null,
      partner_1_name: 'Florian',
      partner_2_name: 'Mathilde',
      email: null,
      avatar_color: '#8C5A2B',
      created_at: '2026-11-01T10:03:00.000Z',
    },
    {
      id: '55555555-5555-5555-5555-555555555504',
      family_id: DEMO_FAMILY_ID,
      couple_name: 'Clara & Matthias',
      nickname: null,
      partner_1_name: 'Clara',
      partner_2_name: 'Matthias',
      email: null,
      avatar_color: '#2D6A4F',
      created_at: '2026-11-01T10:04:00.000Z',
    },
  ],
  credentials: {},
  gifts: [],
  reservations: [],
  comments: [],
};
