import type { Couple, Family, OwnerGiftDTO } from '../types/database';

export interface RawReservation {
  id: string;
  gift_id: string;
  reserved_by_couple_id: string;
  is_purchased: boolean;
  created_at: string;
}

export interface LocalDatabaseState {
  family: Family;
  couples: Couple[];
  gifts: OwnerGiftDTO[];
  reservations: RawReservation[];
}

export const DEMO_FAMILY_ID = '11111111-1111-1111-1111-111111111111';

export const INITIAL_SEED_DATA: LocalDatabaseState = {
  family: {
    id: DEMO_FAMILY_ID,
    name: 'Famille Bultel',
    invite_code: 'NOEL-BULTEL-2026',
    created_at: '2026-11-01T10:00:00.000Z',
  },
  couples: [
    {
      id: '22222222-2222-2222-2222-222222222201',
      family_id: DEMO_FAMILY_ID,
      couple_name: 'Camille & Lucas',
      partner_1_name: 'Camille',
      partner_2_name: 'Lucas',
      email: 'camille.lucas@exemple.fr',
      avatar_color: '#1B4332',
      created_at: '2026-11-01T10:05:00.000Z',
    },
    {
      id: '22222222-2222-2222-2222-222222222202',
      family_id: DEMO_FAMILY_ID,
      couple_name: 'Sophie & Marc',
      partner_1_name: 'Sophie',
      partner_2_name: 'Marc',
      email: 'sophie.marc@exemple.fr',
      avatar_color: '#9B2226',
      created_at: '2026-11-01T10:10:00.000Z',
    },
    {
      id: '22222222-2222-2222-2222-222222222203',
      family_id: DEMO_FAMILY_ID,
      couple_name: 'Mamie & Papi',
      partner_1_name: 'Colette',
      partner_2_name: 'Henri',
      email: 'mamie.papi@exemple.fr',
      avatar_color: '#8C5A2B',
      created_at: '2026-11-01T10:15:00.000Z',
    },
    {
      id: '22222222-2222-2222-2222-222222222204',
      family_id: DEMO_FAMILY_ID,
      couple_name: 'Julie & Thomas',
      partner_1_name: 'Julie',
      partner_2_name: 'Thomas',
      email: 'julie.thomas@exemple.fr',
      avatar_color: '#2D6A4F',
      created_at: '2026-11-01T10:20:00.000Z',
    },
  ],
  gifts: [
    // Camille & Lucas
    {
      id: '33333333-3333-3333-3333-333333333301',
      couple_id: '22222222-2222-2222-2222-222222222201',
      recipient_type: 'couple',
      title: 'Appareil à raclette traditionnel en bois',
      description: 'Modèle pour 6 à 8 personnes avec poêlons antiadhésifs et spatules en bois.',
      url: 'https://www.boulanger.com',
      price: 89,
      is_favorite: true,
      created_at: '2026-11-10T18:00:00.000Z',
    },
    {
      id: '33333333-3333-3333-3333-333333333302',
      couple_id: '22222222-2222-2222-2222-222222222201',
      recipient_type: 'couple',
      title: 'Jeu de société Wingspan',
      description: 'Version française (Matagot). Parfait pour nos soirées d’hiver !',
      url: 'https://www.philibertnet.com',
      price: 54.9,
      is_favorite: false,
      created_at: '2026-11-11T14:20:00.000Z',
    },
    {
      id: '33333333-3333-3333-3333-333333333303',
      couple_id: '22222222-2222-2222-2222-222222222201',
      recipient_type: 'partner_1',
      title: 'Écharpe en cachemire camel',
      description: 'Couleur beige ou camel, maille douce.',
      url: 'https://www.sezane.com',
      price: 115,
      is_favorite: true,
      created_at: '2026-11-12T09:15:00.000Z',
    },
    {
      id: '33333333-3333-3333-3333-333333333304',
      couple_id: '22222222-2222-2222-2222-222222222201',
      recipient_type: 'partner_1',
      title: 'Coffret de thés d’hiver Mariage Frères',
      description: 'Noël à Paris ou Marco Polo, en vrac de préférence.',
      url: 'https://www.mariagefreres.com',
      price: 38,
      is_favorite: false,
      created_at: '2026-11-12T11:30:00.000Z',
    },
    {
      id: '33333333-3333-3333-3333-333333333305',
      couple_id: '22222222-2222-2222-2222-222222222201',
      recipient_type: 'partner_2',
      title: 'Moulin à café manuel Timemore',
      description: 'Pour préparer du café filtre V60 le week-end.',
      url: 'https://www.maxicoffee.com',
      price: 75,
      is_favorite: true,
      created_at: '2026-11-13T16:45:00.000Z',
    },
    // Sophie & Marc
    {
      id: '33333333-3333-3333-3333-333333333306',
      couple_id: '22222222-2222-2222-2222-222222222202',
      recipient_type: 'couple',
      title: 'Cocotte en fonte émaillée 26 cm',
      description: 'Couleur vert sapin ou crème (Staub ou Le Creuset).',
      url: 'https://www.lecreuset.fr',
      price: 240,
      is_favorite: true,
      created_at: '2026-11-14T10:00:00.000Z',
    },
    {
      id: '33333333-3333-3333-3333-333333333307',
      couple_id: '22222222-2222-2222-2222-222222222202',
      recipient_type: 'partner_1',
      title: 'Lampe de lecture nomade rechargeable',
      description: 'Lumière chaude réglable, finition laiton brossé.',
      url: 'https://www.madeindesign.com',
      price: 65,
      is_favorite: false,
      created_at: '2026-11-14T12:00:00.000Z',
    },
    {
      id: '33333333-3333-3333-3333-333333333308',
      couple_id: '22222222-2222-2222-2222-222222222202',
      recipient_type: 'partner_1',
      title: 'Roman « Jacaranda » de Gaël Faye',
      description: 'Édition grand format, disponible en librairie indépendante.',
      url: 'https://www.librairiesindependantes.com',
      price: 21,
      is_favorite: true,
      created_at: '2026-11-15T08:30:00.000Z',
    },
    {
      id: '33333333-3333-3333-3333-333333333309',
      couple_id: '22222222-2222-2222-2222-222222222202',
      recipient_type: 'partner_2',
      title: 'Whisky japonais Nikka From The Barrel',
      description: 'Ou un rhum vieux ambré de dégustation.',
      url: 'https://www.whisky.fr',
      price: 49,
      is_favorite: false,
      created_at: '2026-11-15T19:00:00.000Z',
    },
    // Mamie & Papi
    {
      id: '33333333-3333-3333-3333-333333333310',
      couple_id: '22222222-2222-2222-2222-222222222203',
      recipient_type: 'couple',
      title: 'Album photo imprimé de l’année 2026',
      description: 'Avec les photos des vacances en Bretagne et de toute la famille.',
      url: 'https://www.rosemood.fr',
      price: 45,
      is_favorite: true,
      created_at: '2026-11-16T15:00:00.000Z',
    },
    {
      id: '33333333-3333-3333-3333-333333333311',
      couple_id: '22222222-2222-2222-2222-222222222203',
      recipient_type: 'couple',
      title: 'Panier gourmand du Sud-Ouest',
      description: 'Terrines artisanales, confit de figues et biscuits sablés.',
      url: null,
      price: 60,
      is_favorite: false,
      created_at: '2026-11-17T09:00:00.000Z',
    },
    {
      id: '33333333-3333-3333-3333-333333333312',
      couple_id: '22222222-2222-2222-2222-222222222203',
      recipient_type: 'partner_1',
      title: 'Plaid en laine mérinos écrue',
      description: 'Bien chaud pour lire dans le salon.',
      url: 'https://www.brun-de-vian-tiran.com',
      price: 110,
      is_favorite: true,
      created_at: '2026-11-17T10:30:00.000Z',
    },
    {
      id: '33333333-3333-3333-3333-333333333313',
      couple_id: '22222222-2222-2222-2222-222222222203',
      recipient_type: 'partner_2',
      title: 'Sécateur japonais de précision',
      description: 'Pour tailler les rosiers du jardin au printemps.',
      url: 'https://www.botanic.com',
      price: 42,
      is_favorite: false,
      created_at: '2026-11-18T11:00:00.000Z',
    },
    // Julie & Thomas
    {
      id: '33333333-3333-3333-3333-333333333314',
      couple_id: '22222222-2222-2222-2222-222222222204',
      recipient_type: 'couple',
      title: 'Coffret week-end œnologie en Bourgogne',
      description: 'Une nuit en chambre d’hôtes avec dégustation.',
      url: 'https://www.staycation.co',
      price: 180,
      is_favorite: true,
      created_at: '2026-11-19T17:30:00.000Z',
    },
    {
      id: '33333333-3333-3333-3333-333333333315',
      couple_id: '22222222-2222-2222-2222-222222222204',
      recipient_type: 'partner_1',
      title: 'Bougie parfumée Diptyque « Sapin »',
      description: 'Édition limitée de Noël 190g.',
      url: 'https://www.diptyqueparis.com',
      price: 68,
      is_favorite: true,
      created_at: '2026-11-20T14:00:00.000Z',
    },
    {
      id: '33333333-3333-3333-3333-333333333316',
      couple_id: '22222222-2222-2222-2222-222222222204',
      recipient_type: 'partner_2',
      title: 'Pull en laine mérinos bleu marine',
      description: 'Taille L, col rond.',
      url: 'https://www.octobre-editions.com',
      price: 125,
      is_favorite: false,
      created_at: '2026-11-21T16:15:00.000Z',
    },
  ],
  reservations: [
    // Camille & Lucas ont réservé le roman de Sophie (déjà acheté) et l'album photo de Mamie & Papi
    {
      id: '44444444-4444-4444-4444-444444444401',
      gift_id: '33333333-3333-3333-3333-333333333308',
      reserved_by_couple_id: '22222222-2222-2222-2222-222222222201',
      is_purchased: true,
      created_at: '2026-11-22T11:00:00.000Z',
    },
    {
      id: '44444444-4444-4444-4444-444444444402',
      gift_id: '33333333-3333-3333-3333-333333333310',
      reserved_by_couple_id: '22222222-2222-2222-2222-222222222201',
      is_purchased: false,
      created_at: '2026-11-23T14:30:00.000Z',
    },
    // Sophie & Marc ont réservé l'appareil à raclette de Camille & Lucas
    // -> STRICTEMENT INVISIBLE quand Camille & Lucas sont connectés !
    {
      id: '44444444-4444-4444-4444-444444444403',
      gift_id: '33333333-3333-3333-3333-333333333301',
      reserved_by_couple_id: '22222222-2222-2222-2222-222222222202',
      is_purchased: true,
      created_at: '2026-11-24T09:45:00.000Z',
    },
    // Julie & Thomas ont réservé le whisky de Marc (Sophie & Marc)
    {
      id: '44444444-4444-4444-4444-444444444404',
      gift_id: '33333333-3333-3333-3333-333333333309',
      reserved_by_couple_id: '22222222-2222-2222-2222-222222222204',
      is_purchased: false,
      created_at: '2026-11-25T18:10:00.000Z',
    },
  ],
};
