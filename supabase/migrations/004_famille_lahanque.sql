-- ============================================================================
-- Noël en Famille — Migration 004 : Famille Lahanque (mode individuel)
-- Membres : Jonathan, Baptiste, Damien, Chantal, Théa, Laurine
-- ============================================================================
-- Exécutez ce script dans l'éditeur SQL de Supabase après 003_enhancements.sql.
-- Grâce au cloisonnement par family_id + RLS, les deux familles (Bultel et
-- Lahanque) partagent la même base Supabase sans jamais se mélanger.

INSERT INTO public.families (id, name, invite_code)
VALUES (
  '11111111-1111-1111-1111-111111111112',
  'Famille Lahanque',
  'NOEL-LAHANQUE-2026'
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  invite_code = EXCLUDED.invite_code;

INSERT INTO public.couples (
  id,
  family_id,
  couple_name,
  nickname,
  partner_1_name,
  partner_2_name,
  email,
  avatar_color,
  created_at
)
VALUES
  (
    '66666666-6666-6666-6666-666666666601',
    '11111111-1111-1111-1111-111111111112',
    'Jonathan',
    NULL,
    'Jonathan',
    NULL,
    NULL,
    '#1B4332',
    '2026-11-01T10:01:00.000Z'
  ),
  (
    '66666666-6666-6666-6666-666666666602',
    '11111111-1111-1111-1111-111111111112',
    'Baptiste',
    NULL,
    'Baptiste',
    NULL,
    NULL,
    '#9B2226',
    '2026-11-01T10:02:00.000Z'
  ),
  (
    '66666666-6666-6666-6666-666666666603',
    '11111111-1111-1111-1111-111111111112',
    'Damien',
    NULL,
    'Damien',
    NULL,
    NULL,
    '#2D6A4F',
    '2026-11-01T10:03:00.000Z'
  ),
  (
    '66666666-6666-6666-6666-666666666604',
    '11111111-1111-1111-1111-111111111112',
    'Chantal',
    NULL,
    'Chantal',
    NULL,
    NULL,
    '#8C5A2B',
    '2026-11-01T10:04:00.000Z'
  ),
  (
    '66666666-6666-6666-6666-666666666605',
    '11111111-1111-1111-1111-111111111112',
    'Théa',
    NULL,
    'Théa',
    NULL,
    NULL,
    '#6D2E46',
    '2026-11-01T10:05:00.000Z'
  ),
  (
    '66666666-6666-6666-6666-666666666606',
    '11111111-1111-1111-1111-111111111112',
    'Laurine',
    NULL,
    'Laurine',
    NULL,
    NULL,
    '#334155',
    '2026-11-01T10:06:00.000Z'
  )
ON CONFLICT (id) DO NOTHING;
