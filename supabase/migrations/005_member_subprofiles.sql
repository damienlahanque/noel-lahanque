-- ============================================================================
-- Noël en Famille — Migration 005 : Sous-profils individuels par Couple
-- ============================================================================
-- Permet à chaque partenaire d'un couple (ex. Laurine ou Damien) d'avoir son
-- propre mot de passe et sa propre session tout en conservant le fonctionnement
-- en Couple pour les autres foyers.
--
-- NON DESTRUCTIF : aucune donnée existante (familles, couples, cadeaux,
-- réservations, commentaires) n'est supprimée.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ÉVOLUTION DES TABLES (CREDENTIALS, SESSIONS, RÉSERVATIONS)
-- ----------------------------------------------------------------------------

-- Identifiants par membre du couple ('partner_1' ou 'partner_2')
ALTER TABLE public.couple_credentials
  ADD COLUMN IF NOT EXISTS member_role TEXT NOT NULL DEFAULT 'partner_1';

DO $$ BEGIN
  ALTER TABLE public.couple_credentials
    ADD CONSTRAINT couple_credentials_member_role_check
    CHECK (member_role IN ('partner_1', 'partner_2'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE public.couple_credentials
  DROP CONSTRAINT IF EXISTS couple_credentials_pkey;

ALTER TABLE public.couple_credentials
  ADD CONSTRAINT couple_credentials_pkey PRIMARY KEY (couple_id, member_role);

-- Sessions par membre du couple
ALTER TABLE public.couple_sessions
  ADD COLUMN IF NOT EXISTS member_role TEXT NOT NULL DEFAULT 'partner_1';

DO $$ BEGIN
  ALTER TABLE public.couple_sessions
    ADD CONSTRAINT couple_sessions_member_role_check
    CHECK (member_role IN ('partner_1', 'partner_2'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Traçabilité du partenaire ayant réservé (utile pour les cadeaux secrets intra-couple)
ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS reserved_by_member_role TEXT;

DO $$ BEGIN
  ALTER TABLE public.reservations
    ADD CONSTRAINT reservations_member_role_check
    CHECK (reserved_by_member_role IS NULL OR reserved_by_member_role IN ('partner_1', 'partner_2'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- 2. FONCTIONS HELPER DE SESSION & ANTI-SPOILER PAR PARTENAIRE
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_member_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT cs.member_role
  FROM public.couple_sessions cs
  WHERE cs.token = public.current_session_token()
    AND cs.expires_at > now()
  LIMIT 1;
$$;

-- Règle centrale Anti-Spoiler :
-- - Cadeau d'un AUTRE couple/membre de la famille => visible par tout le couple connecté
-- - Cadeau de MON propre couple :
--     * recipient_type = 'couple'     => JAMAIS visible
--     * recipient_type = 'partner_1'  => visible UNIQUEMENT par partner_2
--     * recipient_type = 'partner_2'  => visible UNIQUEMENT par partner_1
CREATE OR REPLACE FUNCTION public.can_view_gift_secrets(p_gift_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.gifts g
    JOIN public.couples owner_c ON owner_c.id = g.couple_id
    WHERE g.id = p_gift_id
      AND owner_c.family_id = public.current_family_id()
      AND (
        g.couple_id <> public.current_couple_id()
        OR (
          g.couple_id = public.current_couple_id()
          AND owner_c.partner_2_name IS NOT NULL
          AND (
            (g.recipient_type = 'partner_1' AND public.current_member_role() = 'partner_2')
            OR
            (g.recipient_type = 'partner_2' AND public.current_member_role() = 'partner_1')
          )
        )
      )
  );
$$;

-- Mise à jour du trigger anti auto-réservation : autorise un partenaire à réserver
-- un cadeau individuel de son/sa partenaire, interdit tout le reste sur sa propre liste.
CREATE OR REPLACE FUNCTION public.prevent_self_reservation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gift_owner UUID;
  v_recipient_type public.recipient_type;
  v_has_partner_2 BOOLEAN;
BEGIN
  SELECT g.couple_id, g.recipient_type, (c.partner_2_name IS NOT NULL)
  INTO v_gift_owner, v_recipient_type, v_has_partner_2
  FROM public.gifts g
  JOIN public.couples c ON c.id = g.couple_id
  WHERE g.id = NEW.gift_id;

  IF v_gift_owner IS NULL THEN
    RAISE EXCEPTION 'Cadeau introuvable.';
  END IF;

  IF v_gift_owner = NEW.reserved_by_couple_id THEN
    IF NOT v_has_partner_2 THEN
      RAISE EXCEPTION 'Vous ne pouvez pas réserver votre propre cadeau.';
    END IF;
    IF v_recipient_type = 'couple' THEN
      RAISE EXCEPTION 'Vous ne pouvez pas réserver un cadeau destiné au couple.';
    END IF;
    IF (v_recipient_type = 'partner_1' AND NEW.reserved_by_member_role IS DISTINCT FROM 'partner_2')
       OR (v_recipient_type = 'partner_2' AND NEW.reserved_by_member_role IS DISTINCT FROM 'partner_1') THEN
      RAISE EXCEPTION 'Vous ne pouvez pas réserver un cadeau qui vous est destiné.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. MISE À JOUR DES POLITIQUES RLS (RESERVATIONS & GIFT_COMMENTS)
-- ----------------------------------------------------------------------------

DROP POLICY IF EXISTS "reservations_select_anti_spoiler" ON public.reservations;
CREATE POLICY "reservations_select_anti_spoiler"
  ON public.reservations FOR SELECT
  TO anon, authenticated
  USING (public.can_view_gift_secrets(gift_id));

DROP POLICY IF EXISTS "reservations_insert_other_couple_only" ON public.reservations;
CREATE POLICY "reservations_insert_other_couple_only"
  ON public.reservations FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    reserved_by_couple_id = public.current_couple_id()
    AND public.can_view_gift_secrets(gift_id)
  );

DROP POLICY IF EXISTS "reservations_update_own_reservation" ON public.reservations;
CREATE POLICY "reservations_update_own_reservation"
  ON public.reservations FOR UPDATE
  TO anon, authenticated
  USING (
    reserved_by_couple_id = public.current_couple_id()
    AND public.can_view_gift_secrets(gift_id)
  )
  WITH CHECK (
    reserved_by_couple_id = public.current_couple_id()
    AND public.can_view_gift_secrets(gift_id)
  );

DROP POLICY IF EXISTS "reservations_delete_own_reservation" ON public.reservations;
CREATE POLICY "reservations_delete_own_reservation"
  ON public.reservations FOR DELETE
  TO anon, authenticated
  USING (
    reserved_by_couple_id = public.current_couple_id()
    AND public.can_view_gift_secrets(gift_id)
  );

DROP POLICY IF EXISTS "gift_comments_select_anti_spoiler" ON public.gift_comments;
CREATE POLICY "gift_comments_select_anti_spoiler"
  ON public.gift_comments FOR SELECT
  TO anon, authenticated
  USING (public.can_view_gift_secrets(gift_id));

DROP POLICY IF EXISTS "gift_comments_insert_other_couple_only" ON public.gift_comments;
CREATE POLICY "gift_comments_insert_other_couple_only"
  ON public.gift_comments FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    author_couple_id = public.current_couple_id()
    AND public.can_view_gift_secrets(gift_id)
  );

-- ----------------------------------------------------------------------------
-- 4. MISE À JOUR DES RPC D'AUTHENTIFICATION PAR SOUS-PROFIL
-- ----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.list_family_couples_for_login(TEXT);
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
  has_password BOOLEAN,
  partner_1_has_password BOOLEAN,
  partner_2_has_password BOOLEAN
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
    EXISTS (SELECT 1 FROM public.couple_credentials cc WHERE cc.couple_id = c.id) AS has_password,
    EXISTS (
      SELECT 1 FROM public.couple_credentials cc
      WHERE cc.couple_id = c.id AND cc.member_role = 'partner_1'
    ) AS partner_1_has_password,
    EXISTS (
      SELECT 1 FROM public.couple_credentials cc
      WHERE cc.couple_id = c.id AND cc.member_role = 'partner_2'
    ) AS partner_2_has_password
  FROM public.couples c
  JOIN public.families f ON f.id = c.family_id
  WHERE f.invite_code = p_invite_code
  ORDER BY c.created_at ASC;
$$;

DROP FUNCTION IF EXISTS public.activate_couple_password(UUID, TEXT, TEXT);
CREATE OR REPLACE FUNCTION public.activate_couple_password(
  p_couple_id UUID,
  p_password TEXT,
  p_nickname TEXT DEFAULT NULL,
  p_member_role TEXT DEFAULT 'partner_1'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_token TEXT;
  v_couple public.couples;
  v_role TEXT := COALESCE(NULLIF(trim(p_member_role), ''), 'partner_1');
BEGIN
  IF v_role NOT IN ('partner_1', 'partner_2') THEN
    RAISE EXCEPTION 'Rôle membre invalide.';
  END IF;

  IF length(trim(COALESCE(p_password, ''))) < 4 THEN
    RAISE EXCEPTION 'Le mot de passe doit contenir au moins 4 caractères.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.couple_credentials
    WHERE couple_id = p_couple_id AND member_role = v_role
  ) THEN
    RAISE EXCEPTION 'Ce profil a déjà défini son mot de passe.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.couples WHERE id = p_couple_id) THEN
    RAISE EXCEPTION 'Profil introuvable.';
  END IF;

  INSERT INTO public.couple_credentials (couple_id, member_role, password_hash)
  VALUES (p_couple_id, v_role, crypt(trim(p_password), gen_salt('bf', 10)));

  IF NULLIF(trim(COALESCE(p_nickname, '')), '') IS NOT NULL THEN
    UPDATE public.couples
    SET nickname = trim(p_nickname)
    WHERE id = p_couple_id;
  END IF;

  INSERT INTO public.couple_sessions (couple_id, member_role)
  VALUES (p_couple_id, v_role)
  RETURNING token INTO v_token;

  SELECT * INTO v_couple FROM public.couples WHERE id = p_couple_id;

  RETURN jsonb_build_object(
    'token', v_token,
    'member_role', v_role,
    'couple', to_jsonb(v_couple)
  );
END;
$$;

DROP FUNCTION IF EXISTS public.login_couple_with_password(UUID, TEXT);
CREATE OR REPLACE FUNCTION public.login_couple_with_password(
  p_couple_id UUID,
  p_password TEXT,
  p_member_role TEXT DEFAULT 'partner_1'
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
  v_role TEXT := COALESCE(NULLIF(trim(p_member_role), ''), 'partner_1');
BEGIN
  SELECT password_hash INTO v_hash
  FROM public.couple_credentials
  WHERE couple_id = p_couple_id AND member_role = v_role;

  IF v_hash IS NULL THEN
    RAISE EXCEPTION 'Ce profil n''a pas encore créé de mot de passe.';
  END IF;

  IF v_hash <> crypt(COALESCE(trim(p_password), ''), v_hash) THEN
    RAISE EXCEPTION 'Mot de passe incorrect.';
  END IF;

  INSERT INTO public.couple_sessions (couple_id, member_role)
  VALUES (p_couple_id, v_role)
  RETURNING token INTO v_token;

  SELECT * INTO v_couple FROM public.couples WHERE id = p_couple_id;

  RETURN jsonb_build_object(
    'token', v_token,
    'member_role', v_role,
    'couple', to_jsonb(v_couple)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_session_couple()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_couple_id UUID;
  v_role TEXT;
  v_couple public.couples;
BEGIN
  SELECT cs.couple_id, cs.member_role
  INTO v_couple_id, v_role
  FROM public.couple_sessions cs
  WHERE cs.token = public.current_session_token()
    AND cs.expires_at > now()
  LIMIT 1;

  IF v_couple_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_couple FROM public.couples WHERE id = v_couple_id;
  RETURN jsonb_build_object(
    'couple', to_jsonb(v_couple),
    'member_role', v_role
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.change_couple_password(
  p_current_password TEXT,
  p_new_password TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_couple_id UUID;
  v_role TEXT;
  v_hash TEXT;
BEGIN
  v_couple_id := public.current_couple_id();
  v_role := public.current_member_role();
  IF v_couple_id IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'Session expirée. Veuillez vous reconnecter.';
  END IF;

  IF length(trim(COALESCE(p_new_password, ''))) < 4 THEN
    RAISE EXCEPTION 'Le nouveau mot de passe doit contenir au moins 4 caractères.';
  END IF;

  SELECT password_hash INTO v_hash
  FROM public.couple_credentials
  WHERE couple_id = v_couple_id AND member_role = v_role;

  IF v_hash IS NULL OR v_hash <> crypt(COALESCE(trim(p_current_password), ''), v_hash) THEN
    RAISE EXCEPTION 'Le mot de passe actuel est incorrect.';
  END IF;

  UPDATE public.couple_credentials
  SET
    password_hash = crypt(trim(p_new_password), gen_salt('bf', 10)),
    updated_at = now()
  WHERE couple_id = v_couple_id AND member_role = v_role;
END;
$$;

GRANT EXECUTE ON FUNCTION public.list_family_couples_for_login(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_couple_password(UUID, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.login_couple_with_password(UUID, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_session_couple() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_couple_password(TEXT, TEXT) TO anon, authenticated;
