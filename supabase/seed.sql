-- ============================================================================
-- Noël en Famille — Données de démonstration (Seed)
-- ============================================================================
-- Exécutez ce script dans l'éditeur SQL de Supabase après 001_initial_schema.sql
-- pour peupler la famille de démonstration avec 4 couples et des idées cadeaux.

INSERT INTO public.families (id, name, invite_code)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'Famille Bultel',
  'NOEL-BULTEL-2026'
)
ON CONFLICT (id) DO NOTHING;

-- 4 Couples fictifs
INSERT INTO public.couples (id, family_id, couple_name, partner_1_name, partner_2_name, email, avatar_color)
VALUES
  (
    '22222222-2222-2222-2222-222222222201',
    '11111111-1111-1111-1111-111111111111',
    'Camille & Lucas',
    'Camille',
    'Lucas',
    'camille.lucas@exemple.fr',
    '#1B4332'
  ),
  (
    '22222222-2222-2222-2222-222222222202',
    '11111111-1111-1111-1111-111111111111',
    'Sophie & Marc',
    'Sophie',
    'Marc',
    'sophie.marc@exemple.fr',
    '#9B2226'
  ),
  (
    '22222222-2222-2222-2222-222222222203',
    '11111111-1111-1111-1111-111111111111',
    'Mamie & Papi',
    'Colette',
    'Henri',
    'mamie.papi@exemple.fr',
    '#8C5A2B'
  ),
  (
    '22222222-2222-2222-2222-222222222204',
    '11111111-1111-1111-1111-111111111111',
    'Julie & Thomas',
    'Julie',
    'Thomas',
    'julie.thomas@exemple.fr',
    '#2D6A4F'
  )
ON CONFLICT (id) DO NOTHING;

-- Idées cadeaux
INSERT INTO public.gifts (id, couple_id, recipient_type, title, description, url, price, is_favorite)
VALUES
  -- Camille & Lucas
  (
    '33333333-3333-3333-3333-333333333301',
    '22222222-2222-2222-2222-222222222201',
    'couple',
    'Appareil à raclette traditionnel en bois',
    'Modèle pour 6 à 8 personnes avec poêlons antiadhésifs et spatules en bois.',
    'https://www.boulanger.com',
    89.00,
    true
  ),
  (
    '33333333-3333-3333-3333-333333333302',
    '22222222-2222-2222-2222-222222222201',
    'couple',
    'Jeu de société Wingspan',
    'Version française (Matagot). Parfait pour nos soirées d''hiver !',
    'https://www.philibertnet.com',
    54.90,
    false
  ),
  (
    '33333333-3333-3333-3333-333333333303',
    '22222222-2222-2222-2222-222222222201',
    'partner_1',
    'Écharpe en cachemire camel',
    'Couleur beige ou camel, maille douce.',
    'https://www.sezane.com',
    115.00,
    true
  ),
  (
    '33333333-3333-3333-3333-333333333304',
    '22222222-2222-2222-2222-222222222201',
    'partner_1',
    'Coffret de thés d''hiver Mariage Frères',
    'Noël à Paris ou Marco Polo, en vrac de préférence.',
    'https://www.mariagefreres.com',
    38.00,
    false
  ),
  (
    '33333333-3333-3333-3333-333333333305',
    '22222222-2222-2222-2222-222222222201',
    'partner_2',
    'Moulin à café manuel Commandanté ou Timemore',
    'Pour préparer du café filtre V60 le week-end.',
    'https://www.maxicoffee.com',
    75.00,
    true
  ),
  -- Sophie & Marc
  (
    '33333333-3333-3333-3333-333333333306',
    '22222222-2222-2222-2222-222222222202',
    'couple',
    'Cocotte en fonte émaillée 26 cm',
    'Couleur vert sapin ou crème (Staub ou Le Creuset).',
    'https://www.lecreuset.fr',
    240.00,
    true
  ),
  (
    '33333333-3333-3333-3333-333333333307',
    '22222222-2222-2222-2222-222222222202',
    'partner_1',
    'Lampe de lecture nomade rechargeable',
    'Lumière chaude réglable, finition laiton brossé.',
    'https://www.madeindesign.com',
    65.00,
    false
  ),
  (
    '33333333-3333-3333-3333-333333333308',
    '22222222-2222-2222-2222-222222222202',
    'partner_1',
    'Roman « Jacaranda » de Gaël Faye',
    'Édition grand format.',
    'https://www.librairiesindependantes.com',
    21.00,
    true
  ),
  (
    '33333333-3333-3333-3333-333333333309',
    '22222222-2222-2222-2222-222222222202',
    'partner_2',
    'Bouteille de Whisky japonais Nikka From The Barrel',
    'Ou un rhum vieux ambré de dégustation.',
    'https://www.whisky.fr',
    49.00,
    false
  ),
  -- Mamie & Papi
  (
    '33333333-3333-3333-3333-333333333310',
    '22222222-2222-2222-2222-222222222203',
    'couple',
    'Album photo imprimé de l''année 2026',
    'Avec les photos des vacances en Bretagne et des petits-enfants.',
    'https://www.rosemod.fr',
    45.00,
    true
  ),
  (
    '33333333-3333-3333-3333-333333333311',
    '22222222-2222-2222-2222-222222222203',
    'couple',
    'Panier gourmand du Sud-Ouest',
    'Terrines artisanales, confit de figues et biscuits sablés.',
    NULL,
    60.00,
    false
  ),
  (
    '33333333-3333-3333-3333-333333333312',
    '22222222-2222-2222-2222-222222222203',
    'partner_1',
    'Plaid en laine mérinos écrue',
    'Bien chaud pour lire dans le salon.',
    'https://www.brun-de-vian-tiran.com',
    110.00,
    true
  ),
  (
    '33333333-3333-3333-3333-333333333313',
    '22222222-2222-2222-2222-222222222203',
    'partner_2',
    'Sécateur japonais de précision',
    'Pour tailler les rosiers du jardin au printemps.',
    'https://www.botanic.com',
    42.00,
    false
  ),
  -- Julie & Thomas
  (
    '33333333-3333-3333-3333-333333333314',
    '22222222-2222-2222-2222-222222222204',
    'couple',
    'Coffret week-end œnologie en Bourgogne',
    'Une nuit en chambre d''hôtes avec dégustation.',
    'https://www.staycation.co',
    180.00,
    true
  ),
  (
    '33333333-3333-3333-3333-333333333315',
    '22222222-2222-2222-2222-222222222204',
    'partner_1',
    'Bougie parfumée Diptyque « Sapin »',
    'Édition limitée de Noël 190g.',
    'https://www.diptyqueparis.com',
    68.00,
    true
  ),
  (
    '33333333-3333-3333-3333-333333333316',
    '22222222-2222-2222-2222-222222222204',
    'partner_2',
    'Pull en laine mérinos bleu marine',
    'Taille L, col rond.',
    'https://www.octobre-editions.com',
    125.00,
    false
  )
ON CONFLICT (id) DO NOTHING;

-- Réservations de démonstration (invisibles pour les propriétaires grâce à RLS !)
INSERT INTO public.reservations (gift_id, reserved_by_couple_id, is_purchased)
VALUES
  -- Camille & Lucas ont réservé 2 cadeaux pour d'autres couples
  ('33333333-3333-3333-3333-333333333308', '22222222-2222-2222-2222-222222222201', true),
  ('33333333-3333-3333-3333-333333333310', '22222222-2222-2222-2222-222222222201', false),
  -- Sophie & Marc ont réservé un cadeau pour Camille & Lucas (invisible pour Camille & Lucas !)
  ('33333333-3333-3333-3333-333333333301', '22222222-2222-2222-2222-222222222202', true),
  -- Julie & Thomas ont réservé un cadeau pour Sophie & Marc
  ('33333333-3333-3333-3333-333333333309', '22222222-2222-2222-2222-222222222204', false)
ON CONFLICT (gift_id) DO NOTHING;
