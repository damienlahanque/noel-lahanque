-- ============================================================================
-- Noël en Famille — Migration 003 :
-- 1. Cadeaux communs / cagnotte à plusieurs couples
-- 2. Commentaires secrets entre offreurs (100 % anti-spoiler)
-- 3. Photo d'aperçu des cadeaux (image_url)
-- 4. Changement sécurisé du mot de passe du couple
-- ============================================================================
-- Exécutez ce script dans l'éditeur SQL de Supabase après 002_couple_password_auth.sql.

-- ----------------------------------------------------------------------------
-- 1. PHOTO D'APERÇU SUR LES CADEAUX
-- ----------------------------------------------------------------------------

ALTER TABLE public.gifts
  ADD COLUMN IF NOT EXISTS image_url TEXT;

-- ----------------------------------------------------------------------------
-- 2. CADEAUX COMMUNS / PARTICIPATIONS MULTI-COUPLES
-- ----------------------------------------------------------------------------

ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS is_group_gift BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS contribution_amount NUMERIC(10, 2)
    CHECK (contribution_amount IS NULL OR contribution_amount >= 0);

-- Remplace l'unicité stricte sur gift_id par une unicité (gift_id, reserved_by_couple_id)
ALTER TABLE public.reservations
  DROP CONSTRAINT IF EXISTS reservations_gift_id_key;

DO $$ BEGIN
  ALTER TABLE public.reservations
    ADD CONSTRAINT reservations_gift_couple_unique UNIQUE (gift_id, reserved_by_couple_id);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Validation cohérente : un cadeau exclusif ne peut pas être réservé par un second couple,
-- et un cadeau commun accepte plusieurs participants en mode groupe.
CREATE OR REPLACE FUNCTION public.validate_reservation_mode()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing_solo BOOLEAN;
  v_existing_group BOOLEAN;
BEGIN
  SELECT
    EXISTS (
      SELECT 1 FROM public.reservations
      WHERE gift_id = NEW.gift_id
        AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
        AND is_group_gift = false
    ),
    EXISTS (
      SELECT 1 FROM public.reservations
      WHERE gift_id = NEW.gift_id
        AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
        AND is_group_gift = true
    )
  INTO v_existing_solo, v_existing_group;

  IF v_existing_solo THEN
    RAISE EXCEPTION 'Ce cadeau est déjà réservé en exclusivité par un autre couple.';
  END IF;

  IF v_existing_group AND NEW.is_group_gift = false THEN
    RAISE EXCEPTION 'Ce cadeau est déjà ouvert en cadeau commun. Participez en mode groupe !';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_reservation_mode ON public.reservations;
CREATE TRIGGER trg_validate_reservation_mode
  BEFORE INSERT OR UPDATE ON public.reservations
  FOR EACH ROW EXECUTE FUNCTION public.validate_reservation_mode();

-- ----------------------------------------------------------------------------
-- 3. COMMENTAIRES SECRETS ENTRE OFFREURS (ANTI-SPOILER STRICT)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.gift_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gift_id UUID NOT NULL REFERENCES public.gifts(id) ON DELETE CASCADE,
  author_couple_id UUID NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK (length(trim(content)) > 0 AND length(content) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gift_comments_gift_id ON public.gift_comments(gift_id);

ALTER TABLE public.gift_comments ENABLE ROW LEVEL SECURITY;

-- RÈGLE ANTI-SPOILER : le propriétaire du cadeau ne peut JAMAIS lire les commentaires
DROP POLICY IF EXISTS "gift_comments_select_anti_spoiler" ON public.gift_comments;
CREATE POLICY "gift_comments_select_anti_spoiler"
  ON public.gift_comments FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.gifts g
      JOIN public.couples owner_c ON owner_c.id = g.couple_id
      WHERE g.id = gift_comments.gift_id
        AND owner_c.family_id = public.current_family_id()
        AND g.couple_id <> public.current_couple_id()
    )
  );

DROP POLICY IF EXISTS "gift_comments_insert_other_couple_only" ON public.gift_comments;
CREATE POLICY "gift_comments_insert_other_couple_only"
  ON public.gift_comments FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    author_couple_id = public.current_couple_id()
    AND EXISTS (
      SELECT 1
      FROM public.gifts g
      JOIN public.couples owner_c ON owner_c.id = g.couple_id
      WHERE g.id = gift_comments.gift_id
        AND owner_c.family_id = public.current_family_id()
        AND g.couple_id <> public.current_couple_id()
    )
  );

DROP POLICY IF EXISTS "gift_comments_delete_own" ON public.gift_comments;
CREATE POLICY "gift_comments_delete_own"
  ON public.gift_comments FOR DELETE
  TO anon, authenticated
  USING (author_couple_id = public.current_couple_id());

-- Active le temps réel sur les commentaires secrets
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.gift_comments;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- ----------------------------------------------------------------------------
-- 4. CHANGEMENT SÉCURISÉ DU MOT DE PASSE DU COUPLE
-- ----------------------------------------------------------------------------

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
  v_hash TEXT;
BEGIN
  v_couple_id := public.current_couple_id();
  IF v_couple_id IS NULL THEN
    RAISE EXCEPTION 'Session expirée. Veuillez vous reconnecter.';
  END IF;

  IF length(trim(COALESCE(p_new_password, ''))) < 4 THEN
    RAISE EXCEPTION 'Le nouveau mot de passe doit contenir au moins 4 caractères.';
  END IF;

  SELECT password_hash INTO v_hash
  FROM public.couple_credentials
  WHERE couple_id = v_couple_id;

  IF v_hash IS NULL OR v_hash <> crypt(COALESCE(p_current_password, ''), v_hash) THEN
    RAISE EXCEPTION 'Le mot de passe actuel est incorrect.';
  END IF;

  UPDATE public.couple_credentials
  SET
    password_hash = crypt(trim(p_new_password), gen_salt('bf', 10)),
    updated_at = now()
  WHERE couple_id = v_couple_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.change_couple_password(TEXT, TEXT) TO anon, authenticated;
