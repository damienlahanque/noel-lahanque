import React, { useMemo } from 'react';
import {
  Gift,
  ShoppingBag,
  ArrowRight,
  Sparkles,
  Users,
  CheckCircle2,
  CalendarHeart,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatPrice, getCoupleDisplayName, getCoupleInitials } from '../../lib/format';
import { InstallAppBanner } from './InstallAppBanner';

function getChristmasCountdownLabel(): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let christmas = new Date(now.getFullYear(), 11, 25);
  if (today > christmas) {
    christmas = new Date(now.getFullYear() + 1, 11, 25);
  }
  const diffDays = Math.round((christmas.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Joyeux Noël !';
  if (diffDays === 1) return 'C’est demain !';
  return `J-${diffDays} avant Noël`;
}

export const FamilyDashboard: React.FC = () => {
  const { currentCouple, currentMemberName, family, couples, shoppingList, navigate } = useApp();

  const countdownLabel = useMemo(() => getChristmasCountdownLabel(), []);

  if (!currentCouple) return null;

  const myCoupleSummary = couples.find((c) => c.id === currentCouple.id);
  const otherCouples = couples.filter((c) => c.id !== currentCouple.id);

  const totalReservedBudget = shoppingList.reduce(
    (sum, item) => sum + (item.contribution_amount ?? item.gift.price ?? 0),
    0
  );
  const purchasedCount = shoppingList.filter((item) => item.is_purchased).length;

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Bannière mobile "Ajouter à l'écran d'accueil" */}
      <InstallAppBanner />

      {/* En-tête éditorial chaleureux + Compte à rebours */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-gold uppercase tracking-wider mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{family?.name ?? 'Espace familial'}</span>
          </div>
          <h1 className="font-serif text-2xl sm:text-4xl font-semibold text-pine tracking-tight">
            Bonjour {currentCouple.partner_2_name ? currentMemberName : getCoupleDisplayName(currentCouple)}
          </h1>
          <p className="mt-1 sm:mt-1.5 text-sm text-slateMuted">
            Consultez les listes de vos proches et préparez vos cadeaux en toute sérénité.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 self-start sm:self-auto px-3.5 py-2 rounded-2xl bg-white border border-gold/35 shadow-sm">
          <CalendarHeart className="w-4 h-4 text-berry shrink-0" />
          <span className="text-xs sm:text-sm font-semibold text-pine">{countdownLabel}</span>
        </div>
      </section>

      {/* Bannières d'accès rapide : Ma liste & Mes réservations */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
        {/* Ma liste de souhaits */}
        <button
          type="button"
          onClick={() => navigate({ type: 'my-wishlist' })}
          className="group text-left p-4 sm:p-6 rounded-2xl bg-pine text-white shadow-card hover:bg-pine-light active:scale-[0.99] transition-all relative overflow-hidden"
        >
          <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-white/5 pointer-events-none" />
          <div className="flex items-start justify-between gap-4">
            <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5 text-gold-light" />
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-white/15 text-alabaster">
              {myCoupleSummary?.gift_count ?? 0}{' '}
              {(myCoupleSummary?.gift_count ?? 0) > 1 ? 'idées' : 'idée'}
            </span>
          </div>
          <h2 className="font-serif text-xl font-semibold mt-4">Ma liste de souhaits</h2>
          <p className="text-sm text-white/80 mt-1 leading-relaxed">
            Ajoutez vos envies pour le couple ou pour chacun de vous deux. Aucune réservation n’y
            est visible.
          </p>
          <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-gold-light group-hover:translate-x-0.5 transition-transform">
            <span>Gérer notre liste</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
        </button>

        {/* Mes réservations / Budget */}
        <button
          type="button"
          onClick={() => navigate({ type: 'shopping-list' })}
          className="group text-left p-4 sm:p-6 card-surface-interactive active:scale-[0.99] relative overflow-hidden"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="w-11 h-11 rounded-xl bg-berry-soft text-berry flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div className="text-right">
              <span className="block text-xs text-slateMuted">Budget estimé</span>
              <span className="font-serif text-lg font-semibold text-charcoal">
                {formatPrice(totalReservedBudget) ?? '0 €'}
              </span>
            </div>
          </div>
          <h2 className="font-serif text-xl font-semibold text-pine mt-4">Mes réservations</h2>
          <p className="text-sm text-slateMuted mt-1 leading-relaxed">
            {shoppingList.length === 0
              ? 'Vous n’avez encore réservé aucun cadeau. Parcourez les listes de la famille ci-dessous.'
              : `${shoppingList.length} ${shoppingList.length > 1 ? 'cadeaux réservés' : 'cadeau réservé'} · ${purchasedCount} ${purchasedCount > 1 ? 'achetés / emballés' : 'acheté / emballé'}.`}
          </p>
          <div className="mt-4 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-pine group-hover:translate-x-0.5 transition-transform">
              <span>Voir ma liste d’achats</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
            {shoppingList.length > 0 && purchasedCount === shoppingList.length && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-pine bg-pine-soft px-2.5 py-0.5 rounded-full">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Tout est prêt !
              </span>
            )}
          </div>
        </button>
      </section>

      {/* Grille des autres couples de la famille */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-pine" />
            <h2 className="font-serif text-2xl font-semibold text-pine">
              Les listes de la famille
            </h2>
          </div>
          <span className="text-xs font-medium text-slateMuted">
            {otherCouples.length}{' '}
            {otherCouples.every((c) => !c.partner_2_name)
              ? otherCouples.length > 1
                ? 'proches'
                : 'proche'
              : otherCouples.length > 1
                ? 'foyers'
                : 'foyer'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
          {otherCouples.map((couple) => {
            const reservedByUsForThisCouple = shoppingList.filter(
              (item) => item.recipient_couple.id === couple.id
            ).length;

            return (
              <button
                key={couple.id}
                type="button"
                onClick={() => navigate({ type: 'couple-wishlist', coupleId: couple.id })}
                className="group card-surface-interactive active:scale-[0.99] p-4 sm:p-5 text-left flex flex-col justify-between min-h-[148px] sm:min-h-[172px]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className="w-11 h-11 rounded-2xl text-white text-sm font-semibold flex items-center justify-center shadow-sm shrink-0"
                      style={{ backgroundColor: couple.avatar_color }}
                    >
                      {getCoupleInitials(couple)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-alabaster border border-gold/30 text-charcoal">
                      <Gift className="w-3.5 h-3.5 text-gold" />
                      {couple.gift_count} {couple.gift_count > 1 ? 'idées' : 'idée'}
                    </span>
                  </div>

                  <h3 className="font-serif text-xl font-semibold text-pine mt-4 group-hover:text-pine-light transition-colors">
                    {getCoupleDisplayName(couple)}
                  </h3>
                  <p className="text-xs text-slateMuted mt-0.5">
                    {couple.nickname
                      ? couple.couple_name
                      : couple.partner_2_name
                        ? `${couple.partner_1_name} & ${couple.partner_2_name}`
                        : couple.partner_1_name}
                  </p>
                </div>

                <div className="mt-5 pt-3.5 border-t border-gold/20 flex items-center justify-between gap-2">
                  {reservedByUsForThisCouple > 0 ? (
                    <span className="text-xs font-medium text-berry bg-berry-soft px-2.5 py-0.5 rounded-full">
                      {reservedByUsForThisCouple}{' '}
                      {reservedByUsForThisCouple > 1 ? 'réservés par nous' : 'réservé par nous'}
                    </span>
                  ) : (
                    <span className="text-xs text-slateMuted">Découvrir leurs envies</span>
                  )}
                  <ArrowRight className="w-4 h-4 text-pine group-hover:translate-x-1 transition-transform shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
