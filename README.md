# Noël en Famille — Listes de souhaits par Couple

Application web complète en français pour organiser les listes de cadeaux de Noël en famille autour des **Couples / Foyers**, avec un système de **réservations secrètes garanti 100 % anti-spoiler**.

## Fonctionnalités clés

- **Comptes centrés Couple / Foyer** : chaque foyer (ex. *Camille & Lucas*, *Sophie & Marc*, *Mamie & Papi*, ou une personne seule) dispose de sa propre page de souhaits.
- **3 catégories par liste** : *Pour le Couple*, *Pour [Prénom 1]* et *Pour [Prénom 2]* (avec titre, notes, lien boutique, prix estimé et coup de cœur).
- **Système Anti-Spoiler strict** :
  - **Règle #1 (Cécité totale du propriétaire)** : un couple ne voit jamais quelles idées de sa propre liste ont été réservées, par qui, ni même combien le sont.
  - **Règle #2 (Transparence entre offreurs)** : en consultant la liste d'un autre couple, on voit en temps réel les cadeaux disponibles (*Réserver ce cadeau*), ceux réservés par nous (*Réservé par nous* + *Annuler la réservation*) et ceux pris par un autre couple (*Déjà réservé · par [Nom du Couple]*).
  - **Règle #3 (Sécurité Backend & DTO)** : appliquée au niveau PostgreSQL via Row-Level Security (`reservations_select_anti_spoiler` + trigger `trg_prevent_self_reservation`) et via un DTO `OwnerGiftDTO` sans aucun champ de réservation.
- **Liste d'achats privée (« Mes cadeaux à acheter »)** : récapitulatif groupé par couple destinataire, suivi de budget et cases à cocher *Acheté / Emballé*.
- **Design chaleureux & mobile-first** : palette Alabaster (`#FAF9F6`), Vert Sapin (`#1B4332`), Rouge Baie (`#9B2226`) et Or doux (`#D4A373`), typographie `Playfair Display` + `Inter`.

---

## Démarrage rapide (Mode Démonstration immédiat)

Aucun compte externe n'est requis pour tester l'application : sans variables Supabase, elle démarre automatiquement en **mode démonstration local** pré-rempli avec **4 couples français** (*Camille & Lucas*, *Sophie & Marc*, *Mamie & Papi*, *Julie & Thomas*), leurs idées cadeaux et des réservations secrètes.

```bash
npm install
npm run dev
```

> **Astuce test anti-spoiler :** Connectez-vous en tant que *Camille & Lucas* et ouvrez « Ma liste » — l'appareil à raclette apparaît libre alors que *Sophie & Marc* l'ont déjà réservé ! Basculez ensuite sur *Sophie & Marc* depuis le menu en haut à droite pour constater la différence.

---

## Déploiement en production avec Supabase (PostgreSQL + Auth + RLS + Realtime)

1. Créez un projet sur [Supabase](https://supabase.com).
2. Dans l'éditeur SQL de Supabase, exécutez dans l'ordre :
   - `supabase/migrations/001_initial_schema.sql` (tables, triggers, politiques RLS anti-spoiler, Realtime)
   - `supabase/seed.sql` (optionnel : famille et données d'exemple)
3. Copiez `.env.example` en `.env.local` et renseignez vos clés :
   ```env
   VITE_SUPABASE_URL=https://votre-projet.supabase.co
   VITE_SUPABASE_ANON_KEY=votre-cle-anon-publique
   ```
4. Lancez `npm run dev` (ou `npm run build` pour déployer sur Vercel / Netlify).
