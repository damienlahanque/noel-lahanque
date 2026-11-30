-- ============================================================================
-- Noël en Famille — Schéma PostgreSQL & Politiques Anti-Spoiler (Supabase RLS)
-- ============================================================================

-- Extensions nécessaires
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. TABLES
-- ----------------------------------------------------------------------------

-- Familles (un espace partagé par famille, rejoint via un code d'invitation)
CREATE TABLE IF NOT EXISTS public.families (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Couples / Foyers (entité centrale de l'application)
-- Note: partner_2_name est optionnel pour permettre un foyer d'une seule personne.
-- user_id relie le compte Supabase Auth au couple (plusieurs utilisateurs peuvent
-- aussi être liés via couple_members si souhaité ; ici 1 compte partagé par couple
-- par défaut, extensible facilement).
CREATE TABLE IF NOT EXISTS public.couples (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id UUID NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  couple_name TEXT NOT NULL,
  partner_1_name TEXT NOT NULL,
  partner_2_name TEXT,
  email TEXT NOT NULL UNIQUE,
  avatar_color TEXT DEFAULT '#1B4332',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Type de destinataire d'un cadeau
DO $$ BEGIN
  CREATE TYPE public.recipient_type AS ENUM ('couple', 'partner_1', 'partner_2');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Idées cadeaux (appartiennent à un couple)
CREATE TABLE IF NOT EXISTS public.gifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  couple_id UUID NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  recipient_type public.recipient_type NOT NULL DEFAULT 'couple',
  title TEXT NOT NULL,
  description TEXT,
  url TEXT,
  price NUMERIC(10, 2) CHECK (price IS NULL OR price >= 0),
  is_favorite BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Réservations secrètes
-- Contrainte UNIQUE sur gift_id : un cadeau ne peut être réservé que par un seul couple.
CREATE TABLE IF NOT EXISTS public.reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gift_id UUID NOT NULL UNIQUE REFERENCES public.gifts(id) ON DELETE CASCADE,
  reserved_by_couple_id UUID NOT NULL REFERENCES public.couples(id) ON DELETE CASCADE,
  is_purchased BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index pour les performances
CREATE INDEX IF NOT EXISTS idx_couples_family_id ON public.couples(family_id);
CREATE INDEX IF NOT EXISTS idx_couples_auth_user_id ON public.couples(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_gifts_couple_id ON public.gifts(couple_id);
CREATE INDEX IF NOT EXISTS idx_reservations_gift_id ON public.reservations(gift_id);
CREATE INDEX IF NOT EXISTS idx_reservations_by_couple ON public.reservations(reserved_by_couple_id);

-- Trigger de mise à jour automatique de updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_gifts_updated_at ON public.gifts;
CREATE TRIGGER trg_gifts_updated_at
  BEFORE UPDATE ON public.gifts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_reservations_updated_at ON public.reservations;
CREATE TRIGGER trg_reservations_updated_at
  BEFORE UPDATE ON public.reservations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. FONCTIONS HELPER DE SÉCURITÉ (SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- Retourne l'ID du couple de l'utilisateur authentifié courant
CREATE OR REPLACE FUNCTION public.current_couple_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.couples WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

-- Retourne l'ID de la famille de l'utilisateur authentifié courant
CREATE OR REPLACE FUNCTION public.current_family_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT family_id FROM public.couples WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

-- Empêche un couple de réserver son propre cadeau même via un appel direct SQL/API
CREATE OR REPLACE FUNCTION public.prevent_self_reservation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gift_owner UUID;
BEGIN
  SELECT couple_id INTO v_gift_owner FROM public.gifts WHERE id = NEW.gift_id;
  IF v_gift_owner IS NULL THEN
    RAISE EXCEPTION 'Cadeau introuvable.';
  END IF;
  IF v_gift_owner = NEW.reserved_by_couple_id THEN
    RAISE EXCEPTION 'Vous ne pouvez pas réserver un cadeau de votre propre liste.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_self_reservation ON public.reservations;
CREATE TRIGGER trg_prevent_self_reservation
  BEFORE INSERT OR UPDATE ON public.reservations
  FOR EACH ROW EXECUTE FUNCTION public.prevent_self_reservation();

-- ----------------------------------------------------------------------------
-- 3. ROW-LEVEL SECURITY (RLS) — RÈGLES ANTI-SPOILER STRICTES
-- ----------------------------------------------------------------------------

ALTER TABLE public.families ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.couples ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;

-- === FAMILIES ===
-- Un couple ne voit que sa propre famille.
DROP POLICY IF EXISTS "families_select_own" ON public.families;
CREATE POLICY "families_select_own"
  ON public.families FOR SELECT
  TO authenticated
  USING (id = public.current_family_id());

-- === COUPLES ===
-- Un couple voit tous les couples de sa famille.
DROP POLICY IF EXISTS "couples_select_same_family" ON public.couples;
CREATE POLICY "couples_select_same_family"
  ON public.couples FOR SELECT
  TO authenticated
  USING (family_id = public.current_family_id());

-- Un couple ne peut modifier que son propre profil.
DROP POLICY IF EXISTS "couples_update_own" ON public.couples;
CREATE POLICY "couples_update_own"
  ON public.couples FOR UPDATE
  TO authenticated
  USING (id = public.current_couple_id())
  WITH CHECK (id = public.current_couple_id());

-- Un nouvel utilisateur authentifié peut créer son propre foyer.
DROP POLICY IF EXISTS "couples_insert_own" ON public.couples;
CREATE POLICY "couples_insert_own"
  ON public.couples FOR INSERT
  TO authenticated
  WITH CHECK (auth_user_id = auth.uid());

-- Permet de résoudre un code d'invitation lors de l'inscription sans exposer les autres familles.
CREATE OR REPLACE FUNCTION public.resolve_family_by_invite_code(p_invite_code TEXT)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.families WHERE invite_code = p_invite_code LIMIT 1;
$$;

-- === GIFTS ===
-- Tous les membres d'une même famille peuvent voir les cadeaux des couples de leur famille.
DROP POLICY IF EXISTS "gifts_select_same_family" ON public.gifts;
CREATE POLICY "gifts_select_same_family"
  ON public.gifts FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.couples c
      WHERE c.id = gifts.couple_id
        AND c.family_id = public.current_family_id()
    )
  );

-- Seul le couple propriétaire peut ajouter un cadeau à sa liste.
DROP POLICY IF EXISTS "gifts_insert_own" ON public.gifts;
CREATE POLICY "gifts_insert_own"
  ON public.gifts FOR INSERT
  TO authenticated
  WITH CHECK (couple_id = public.current_couple_id());

-- Seul le couple propriétaire peut modifier ses cadeaux.
DROP POLICY IF EXISTS "gifts_update_own" ON public.gifts;
CREATE POLICY "gifts_update_own"
  ON public.gifts FOR UPDATE
  TO authenticated
  USING (couple_id = public.current_couple_id())
  WITH CHECK (couple_id = public.current_couple_id());

-- Seul le couple propriétaire peut supprimer ses cadeaux.
DROP POLICY IF EXISTS "gifts_delete_own" ON public.gifts;
CREATE POLICY "gifts_delete_own"
  ON public.gifts FOR DELETE
  TO authenticated
  USING (couple_id = public.current_couple_id());

-- === RESERVATIONS (CRITIQUE : ANTI-SPOILER AU NIVEAU BASE DE DONNÉES) ===

-- RÈGLE #1 & #3 : Un couple ne peut JAMAIS lire une ligne de `reservations`
-- si le cadeau associé appartient à son propre couple (`g.couple_id = current_couple_id()`).
-- Ainsi, même une requête directe `SELECT * FROM reservations` ne renverra JAMAIS
-- aucune réservation concernant ses propres cadeaux.
DROP POLICY IF EXISTS "reservations_select_anti_spoiler" ON public.reservations;
CREATE POLICY "reservations_select_anti_spoiler"
  ON public.reservations FOR SELECT
  TO authenticated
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

-- Un couple ne peut réserver que des cadeaux appartenant à un AUTRE couple de sa famille.
DROP POLICY IF EXISTS "reservations_insert_other_couple_only" ON public.reservations;
CREATE POLICY "reservations_insert_other_couple_only"
  ON public.reservations FOR INSERT
  TO authenticated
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

-- Seul le couple qui a effectué la réservation peut la mettre à jour (ex: is_purchased).
DROP POLICY IF EXISTS "reservations_update_own_reservation" ON public.reservations;
CREATE POLICY "reservations_update_own_reservation"
  ON public.reservations FOR UPDATE
  TO authenticated
  USING (reserved_by_couple_id = public.current_couple_id())
  WITH CHECK (reserved_by_couple_id = public.current_couple_id());

-- Seul le couple qui a effectué la réservation peut l'annuler (supprimer).
DROP POLICY IF EXISTS "reservations_delete_own_reservation" ON public.reservations;
CREATE POLICY "reservations_delete_own_reservation"
  ON public.reservations FOR DELETE
  TO authenticated
  USING (reserved_by_couple_id = public.current_couple_id());

-- ----------------------------------------------------------------------------
-- 4. TEMPS RÉEL (SUPABASE REALTIME)
-- ----------------------------------------------------------------------------
-- Active les mises à jour en temps réel sur `gifts` et `reservations`.
-- Note : Supabase Realtime applique automatiquement les politiques RLS ci-dessus
-- avant d'envoyer les événements aux clients abonnés.
ALTER PUBLICATION supabase_realtime ADD TABLE public.gifts;
ALTER PUBLICATION supabase_realtime ADD TABLE public.reservations;
