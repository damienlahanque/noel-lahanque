-- ============================================================================
-- Noël en Famille — Migration 002 : Connexion par Couple (mot de passe haché)
-- + Profils personnalisables (surnom, couleur) + Les 4 vrais couples Bultel
-- ============================================================================
-- Exécutez ce script dans l'éditeur SQL de Supabase après 001_initial_schema.sql.

CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;

-- ----------------------------------------------------------------------------
-- 1. ÉVOLUTION DU SCHÉMA (Surnom, email optionnel, identifiants & sessions)
-- ----------------------------------------------------------------------------

ALTER TABLE public.couples
  ADD COLUMN IF NOT EXISTS nickname TEXT,
  ALTER COLUMN email DROP NOT NULL;

-- Table isolée pour les mots de passe hachés (bcrypt) : jamais lisible en direct
CREATE TABLE IF NOT EXISTS public.couple_credentials (
  couple_id UUID PRIMARY KEY REFERENCES public.couples(id) ON DELETE CASCADE,
  password_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table des sessions persistantes (téléphone / ordinateur, 180 jours)
CREATE TABLE IF NOT EXISTS public.couple_sessions (
  token TEXT PRIMARY KEY DEFAULT encode(extensions.gen_random_bytes(32), 'hex'),
  couple_id UUID NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '180 days')
);

CREATE INDEX IF NOT EXISTS idx_couple_sessions_couple_id ON public.couple_sessions(couple_id);

-- Sécurisation stricte : aucun accès direct client sur credentials et sessions
ALTER TABLE public.couple_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couple_sessions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.couple_credentials FROM anon, authenticated;
REVOKE ALL ON public.couple_sessions FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. FONCTIONS HELPER DE SESSION (HEADER x-couple-session)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_session_token()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NULLIF(
    COALESCE((current_setting('request.headers', true)::jsonb ->> 'x-couple-session'), ''),
    ''
  );
$$;

CREATE OR REPLACE FUNCTION public.current_couple_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT cs.couple_id
  FROM public.couple_sessions cs
  WHERE cs.token = public.current_session_token()
    AND cs.expires_at > now()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_family_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.family_id
  FROM public.couples c
  WHERE c.id = public.current_couple_id()
  LIMIT 1;
$$;

-- ----------------------------------------------------------------------------
-- 3. MISE À JOUR DES POLITIQUES RLS (ANTI-SPOILER STRICT MAINTENU)
-- ----------------------------------------------------------------------------

-- FAMILIES
DROP POLICY IF EXISTS "families_select_own" ON public.families;
CREATE POLICY "families_select_own"
  ON public.families FOR SELECT
  TO anon, authenticated
  USING (id = public.current_family_id());

-- COUPLES
DROP POLICY IF EXISTS "couples_select_same_family" ON public.couples;
CREATE POLICY "couples_select_same_family"
  ON public.couples FOR SELECT
  TO anon, authenticated
  USING (family_id = public.current_family_id());

DROP POLICY IF EXISTS "couples_update_own" ON public.couples;
CREATE POLICY "couples_update_own"
  ON public.couples FOR UPDATE
  TO anon, authenticated
  USING (id = public.current_couple_id())
  WITH CHECK (id = public.current_couple_id());

-- GIFTS
DROP POLICY IF EXISTS "gifts_select_same_family" ON public.gifts;
CREATE POLICY "gifts_select_same_family"
  ON public.gifts FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.couples c
      WHERE c.id = gifts.couple_id
        AND c.family_id = public.current_family_id()
    )
  );

DROP POLICY IF EXISTS "gifts_insert_own" ON public.gifts;
CREATE POLICY "gifts_insert_own"
  ON public.gifts FOR INSERT
  TO anon, authenticated
  WITH CHECK (couple_id = public.current_couple_id());

DROP POLICY IF EXISTS "gifts_update_own" ON public.gifts;
CREATE POLICY "gifts_update_own"
  ON public.gifts FOR UPDATE
  TO anon, authenticated
  USING (couple_id = public.current_couple_id())
  WITH CHECK (couple_id = public.current_couple_id());

DROP POLICY IF EXISTS "gifts_delete_own" ON public.gifts;
CREATE POLICY "gifts_delete_own"
  ON public.gifts FOR DELETE
  TO anon, authenticated
  USING (couple_id = public.current_couple_id());

-- RESERVATIONS (ANTI-SPOILER STRICT : g.couple_id <> public.current_couple_id())
DROP POLICY IF EXISTS "reservations_select_anti_spoiler" ON public.reservations;
CREATE POLICY "reservations_select_anti_spoiler"
  ON public.reservations FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.gifts g
      JOIN public.couples owner_c ON owner_c.id = g.couple_id
      WHERE g.id = reservations.gift_id
        AND owner_c.family_id = public.current_family_id()
        AND g.couple_id <> public.current_couple_id()
    )
  );

DROP POLICY IF EXISTS "reservations_insert_other_couple_only" ON public.reservations;
CREATE POLICY "reservations_insert_other_couple_only"
  ON public.reservations FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    reserved_by_couple_id = public.current_couple_id()
    AND EXISTS (
      SELECT 1
      FROM public.gifts g
      JOIN public.couples owner_c ON owner_c.id = g.couple_id
      WHERE g.id = reservations.gift_id
        AND owner_c.family_id = public.current_family_id()
        AND g.couple_id <> public.current_couple_id()
    )
  );

DROP POLICY IF EXISTS "reservations_update_own_reservation" ON public.reservations;
CREATE POLICY "reservations_update_own_reservation"
  ON public.reservations FOR UPDATE
  TO anon, authenticated
  USING (reserved_by_couple_id = public.current_couple_id())
  WITH CHECK (reserved_by_couple_id = public.current_couple_id());

DROP POLICY IF EXISTS "reservations_delete_own_reservation" ON public.reservations;
CREATE POLICY "reservations_delete_own_reservation"
  ON public.reservations FOR DELETE
  TO anon, authenticated
  USING (reserved_by_couple_id = public.current_couple_id());

-- ----------------------------------------------------------------------------
-- 4. RPC SÉCURISÉS (ACTIVATION, CONNEXION BCRYPT, SESSION, PROFIL)
-- ----------------------------------------------------------------------------

-- Liste publique des couples d'un foyer pour l'écran de connexion (sans aucun hash)
CREATE OR REPLACE FUNCTION public.list_family_couples_for_login(
  p_invite_code TEXT DEFAULT 'NOEL-BULTEL-2026'
)
RETURNS TABLE (
  id UUID,
  family_id UUID,
  family_name TEXT,
  couple_name TEXT,
  nickname TEXT,
  partner_1_name TEXT,
  partner_2_name TEXT,
  avatar_color TEXT,
  has_password BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    c.id,
    c.family_id,
    f.name AS family_name,
    c.couple_name,
    c.nickname,
    c.partner_1_name,
    c.partner_2_name,
    c.avatar_color,
    (cc.couple_id IS NOT NULL) AS has_password
  FROM public.couples c
  JOIN public.families f ON f.id = c.family_id
  LEFT JOIN public.couple_credentials cc ON cc.couple_id = c.id
  WHERE f.invite_code = p_invite_code
  ORDER BY c.created_at ASC;
$$;

-- Première activation d'un couple : définit son mot de passe haché en bcrypt + crée une session
CREATE OR REPLACE FUNCTION public.activate_couple_password(
  p_couple_id UUID,
  p_password TEXT,
  p_nickname TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_token TEXT;
  v_couple public.couples;
BEGIN
  IF length(trim(COALESCE(p_password, ''))) < 4 THEN
    RAISE EXCEPTION 'Le mot de passe doit contenir au moins 4 caractères.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.couple_credentials WHERE couple_id = p_couple_id) THEN
    RAISE EXCEPTION 'Ce couple a déjà défini son mot de passe. Demandez-le à votre partenaire pour vous connecter.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.couples WHERE id = p_couple_id) THEN
    RAISE EXCEPTION 'Couple introuvable.';
  END IF;

  INSERT INTO public.couple_credentials (couple_id, password_hash)
  VALUES (p_couple_id, crypt(p_password, gen_salt('bf', 10)));

  IF NULLIF(trim(COALESCE(p_nickname, '')), '') IS NOT NULL THEN
    UPDATE public.couples
    SET nickname = trim(p_nickname)
    WHERE id = p_couple_id;
  END IF;

  INSERT INTO public.couple_sessions (couple_id)
  VALUES (p_couple_id)
  RETURNING token INTO v_token;

  SELECT * INTO v_couple FROM public.couples WHERE id = p_couple_id;

  RETURN jsonb_build_object(
    'token', v_token,
    'couple', to_jsonb(v_couple)
  );
END;
$$;

-- Connexion d'un couple déjà activé (vérification bcrypt)
CREATE OR REPLACE FUNCTION public.login_couple_with_password(
  p_couple_id UUID,
  p_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
  v_token TEXT;
  v_couple public.couples;
BEGIN
  SELECT password_hash INTO v_hash
  FROM public.couple_credentials
  WHERE couple_id = p_couple_id;

  IF v_hash IS NULL THEN
    RAISE EXCEPTION 'Ce couple n''a pas encore créé de mot de passe.';
  END IF;

  IF v_hash <> crypt(COALESCE(p_password, ''), v_hash) THEN
    RAISE EXCEPTION 'Mot de passe incorrect. Vérifiez auprès de votre partenaire !';
  END IF;

  INSERT INTO public.couple_sessions (couple_id)
  VALUES (p_couple_id)
  RETURNING token INTO v_token;

  SELECT * INTO v_couple FROM public.couples WHERE id = p_couple_id;

  RETURN jsonb_build_object(
    'token', v_token,
    'couple', to_jsonb(v_couple)
  );
END;
$$;

-- Restauration automatique de la session persistante sur le téléphone / ordinateur
CREATE OR REPLACE FUNCTION public.get_session_couple()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_couple_id UUID;
  v_couple public.couples;
BEGIN
  v_couple_id := public.current_couple_id();
  IF v_couple_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_couple FROM public.couples WHERE id = v_couple_id;
  RETURN to_jsonb(v_couple);
END;
$$;

-- Déconnexion propre de l'appareil courant
CREATE OR REPLACE FUNCTION public.logout_couple_session()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.couple_sessions
  WHERE token = public.current_session_token();
END;
$$;

-- Personnalisation du profil du couple connecté (surnom, couleur d'avatar)
CREATE OR REPLACE FUNCTION public.update_couple_profile(
  p_nickname TEXT DEFAULT NULL,
  p_avatar_color TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_couple_id UUID;
  v_couple public.couples;
BEGIN
  v_couple_id := public.current_couple_id();
  IF v_couple_id IS NULL THEN
    RAISE EXCEPTION 'Session expirée. Veuillez vous reconnecter.';
  END IF;

  UPDATE public.couples
  SET
    nickname = NULLIF(trim(COALESCE(p_nickname, '')), ''),
    avatar_color = COALESCE(NULLIF(trim(COALESCE(p_avatar_color, '')), ''), avatar_color)
  WHERE id = v_couple_id
  RETURNING * INTO v_couple;

  RETURN to_jsonb(v_couple);
END;
$$;

-- Autorisations d'exécution des RPC
GRANT EXECUTE ON FUNCTION public.list_family_couples_for_login(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_couple_password(UUID, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.login_couple_with_password(UUID, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_session_couple() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.logout_couple_session() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_couple_profile(TEXT, TEXT) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. FAMILLE BULTEL & LES 4 COUPLES RÉELS
-- ----------------------------------------------------------------------------

INSERT INTO public.families (id, name, invite_code)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'Famille Bultel',
  'NOEL-BULTEL-2026'
)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  invite_code = EXCLUDED.invite_code;

-- Nettoie les anciens couples de démonstration fictifs s'ils ont été insérés
DELETE FROM public.couples
WHERE id IN (
  '22222222-2222-2222-2222-222222222201',
  '22222222-2222-2222-2222-222222222202',
  '22222222-2222-2222-2222-222222222203',
  '22222222-2222-2222-2222-222222222204'
);

-- Insère les 4 couples de la famille Bultel (sans mot de passe initial : à activer à la 1re connexion)
INSERT INTO public.couples (id, family_id, couple_name, nickname, partner_1_name, partner_2_name, email, avatar_color, created_at)
VALUES
  (
    '55555555-5555-5555-5555-555555555501',
    '11111111-1111-1111-1111-111111111111',
    'Laurine & Damien',
    NULL,
    'Laurine',
    'Damien',
    NULL,
    '#1B4332',
    '2026-11-01T10:01:00.000Z'
  ),
  (
    '55555555-5555-5555-5555-555555555502',
    '11111111-1111-1111-1111-111111111111',
    'Christophe & Laurence',
    NULL,
    'Christophe',
    'Laurence',
    NULL,
    '#9B2226',
    '2026-11-01T10:02:00.000Z'
  ),
  (
    '55555555-5555-5555-5555-555555555503',
    '11111111-1111-1111-1111-111111111111',
    'Florian & Mathilde',
    NULL,
    'Florian',
    'Mathilde',
    NULL,
    '#8C5A2B',
    '2026-11-01T10:03:00.000Z'
  ),
  (
    '55555555-5555-5555-5555-555555555504',
    '11111111-1111-1111-1111-111111111111',
    'Clara & Matthias',
    NULL,
    'Clara',
    'Matthias',
    NULL,
    '#2D6A4F',
    '2026-11-01T10:04:00.000Z'
  )
ON CONFLICT (id) DO NOTHING;
