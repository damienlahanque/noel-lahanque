import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  ShoppingBag,
  Undo2,
  Gift,
  Sparkles,
  Users,
  Lock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { wishlistService } from '../../services/wishlistService';
import {
  extractDomain,
  formatPrice,
  getCoupleDisplayName,
  getCoupleInitials,
  getRecipientLabel,
} from '../../lib/format';
import type { Couple, ShoppingListItem } from '../../types/database';

interface CoupleGroup {
  key: string;
  couple: Couple;
  isPartnerSecret: boolean;
  items: ShoppingListItem[];
  subtotal: number;
}

function getEffectiveItemCost(item: ShoppingListItem): number {
  return item.contribution_amount ?? item.gift.price ?? 0;
}

export const ShoppingListView: React.FC = () => {
  const {
    currentCouple,
    currentMemberName,
    partnerName,
    shoppingList,
    navigate,
    refreshFamilyData,
    showToast,
  } = useApp();
  const [busyId, setBusyId] = useState<string | null>(null);

  const groupedByCouple = useMemo<CoupleGroup[]>(() => {
    const map = new Map<string, CoupleGroup>();
    for (const item of shoppingList) {
      const cost = getEffectiveItemCost(item);
      const groupKey = item.is_partner_secret ? 'partner_secret' : item.recipient_couple.id;
      const existing = map.get(groupKey);
      if (existing) {
        existing.items.push(item);
        existing.subtotal += cost;
      } else {
        map.set(groupKey, {
          key: groupKey,
          couple: item.recipient_couple,
          isPartnerSecret: item.is_partner_secret,
          items: [item],
          subtotal: cost,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.isPartnerSecret === b.isPartnerSecret ? 0 : a.isPartnerSecret ? -1 : 1
    );
  }, [shoppingList]);

  const totalBudget = useMemo(
    () => shoppingList.reduce((acc, item) => acc + getEffectiveItemCost(item), 0),
    [shoppingList]
  );

  const purchasedBudget = useMemo(
    () =>
      shoppingList
        .filter((item) => item.is_purchased)
        .reduce((acc, item) => acc + getEffectiveItemCost(item), 0),
    [shoppingList]
  );

  const purchasedCount = useMemo(
    () => shoppingList.filter((item) => item.is_purchased).length,
    [shoppingList]
  );

  const progressPercent =
    shoppingList.length > 0 ? Math.round((purchasedCount / shoppingList.length) * 100) : 0;

  if (!currentCouple) return null;

  const handleTogglePurchased = async (item: ShoppingListItem) => {
    setBusyId(item.reservation_id);
    try {
      await wishlistService.toggleReservationPurchased(
        item.reservation_id,
        currentCouple.id,
        !item.is_purchased
      );
      await refreshFamilyData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Impossible de mettre à jour.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (item: ShoppingListItem) => {
    setBusyId(item.reservation_id);
    try {
      await wishlistService.cancelReservation(item.gift_id, currentCouple.id);
      showToast(`Réservation annulée pour « ${item.gift.title} ».`, 'info');
      await refreshFamilyData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Impossible d'annuler.", 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div>
        <button
          type="button"
          onClick={() => navigate({ type: 'dashboard' })}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slateMuted hover:text-pine mb-2 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Retour à la famille</span>
        </button>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-pine tracking-tight">
          Mes cadeaux à acheter
        </h1>
        <p className="mt-1 text-sm text-slateMuted">
          Liste privée de {getCoupleDisplayName(currentCouple)} · Suivez vos achats et votre budget
          de Noël.
        </p>
      </div>

      {/* Synthèse Budget & Progression */}
      <section className="card-surface p-4 sm:p-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 sm:gap-4">
          <div>
            <p className="text-xs font-medium text-slateMuted">Cadeaux réservés</p>
            <p className="font-serif text-2xl font-semibold text-pine mt-1">
              {shoppingList.length}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slateMuted">Budget total estimé</p>
            <p className="font-serif text-2xl font-semibold text-charcoal mt-1">
              {formatPrice(totalBudget) ?? '0 €'}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <p className="text-xs font-medium text-slateMuted">Achetés / Emballés</p>
            <p className="font-serif text-2xl font-semibold text-berry mt-1">
              {purchasedCount} / {shoppingList.length}
              {purchasedBudget > 0 && (
                <span className="font-sans text-xs font-medium text-slateMuted ml-2">
                  ({formatPrice(purchasedBudget)})
                </span>
              )}
            </p>
          </div>
        </div>

        {shoppingList.length > 0 && (
          <div className="mt-5">
            <div className="flex items-center justify-between text-xs text-slateMuted mb-1.5">
              <span>Avancement de vos achats</span>
              <span className="font-semibold text-pine">{progressPercent} %</span>
            </div>
            <div className="h-2 w-full rounded-full bg-alabaster border border-gold/25 overflow-hidden">
              <div
                className="h-full rounded-full bg-pine transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {/* Liste groupée par couple destinataire */}
      {groupedByCouple.length === 0 ? (
        <div className="card-surface p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-berry-soft text-berry flex items-center justify-center mx-auto mb-3">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <h2 className="font-serif text-xl font-semibold text-pine">
            Votre liste d’achats est vide
          </h2>
          <p className="text-sm text-slateMuted mt-1 max-w-sm mx-auto">
            Parcourez les listes de souhaits de la famille et réservez vos premiers cadeaux en un
            clic.
          </p>
          <button
            type="button"
            onClick={() => navigate({ type: 'dashboard' })}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-pine hover:bg-pine-light text-white text-sm font-medium transition-colors"
          >
            <Gift className="w-4 h-4" />
            <span>Voir les listes de la famille</span>
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedByCouple.map((group) => (
            <section
              key={group.key}
              className={`card-surface overflow-hidden ${
                group.isPartnerSecret ? 'border-berry/30' : ''
              }`}
            >
              {/* En-tête du groupe couple */}
              <div
                className={`px-4 sm:px-5 py-4 border-b border-gold/20 flex items-center justify-between gap-3 ${
                  group.isPartnerSecret ? 'bg-berry-soft/60' : 'bg-alabaster/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    group.isPartnerSecret
                      ? navigate({ type: 'my-wishlist' })
                      : navigate({ type: 'couple-wishlist', coupleId: group.couple.id })
                  }
                  className="flex items-center gap-3 text-left group min-w-0"
                >
                  <span
                    className="w-9 h-9 rounded-xl text-white text-xs font-semibold flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: group.isPartnerSecret
                        ? '#9B2226'
                        : group.couple.avatar_color,
                    }}
                  >
                    {group.isPartnerSecret ? (
                      <Lock className="w-4 h-4" />
                    ) : (
                      getCoupleInitials(group.couple)
                    )}
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-serif text-lg font-semibold text-pine group-hover:underline truncate">
                      {group.isPartnerSecret
                        ? `Mes cadeaux secrets pour ${partnerName}`
                        : getCoupleDisplayName(group.couple)}
                    </h2>
                    <p className="text-xs text-slateMuted">
                      {group.isPartnerSecret
                        ? `Visible uniquement par ${currentMemberName} · invisible pour ${partnerName}`
                        : `${group.items.length} ${group.items.length > 1 ? 'cadeaux' : 'cadeau'}`}
                    </p>
                  </div>
                </button>

                {group.subtotal > 0 && (
                  <span className="text-sm font-semibold text-charcoal shrink-0">
                    {formatPrice(group.subtotal)}
                  </span>
                )}
              </div>

              {/* Cadeaux du groupe */}
              <ul className="divide-y divide-gold/15">
                {group.items.map((item) => {
                  const isBusy = busyId === item.reservation_id;
                  const domain = extractDomain(item.gift.url);
                  const displayCost = formatPrice(
                    item.contribution_amount ?? item.gift.price
                  );

                  return (
                    <li
                      key={item.reservation_id}
                      className={`p-4 sm:px-5 flex items-start gap-3.5 transition-colors ${
                        item.is_purchased ? 'bg-pine-soft/30' : 'bg-white'
                      }`}
                    >
                      {/* Case à cocher Acheté / Emballé */}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleTogglePurchased(item)}
                        aria-label={
                          item.is_purchased
                            ? 'Marquer comme non acheté'
                            : 'Marquer comme acheté et emballé'
                        }
                        className="p-1.5 -m-1.5 shrink-0 focus:outline-none"
                      >
                        <span
                          className={`w-7 h-7 sm:w-6 sm:h-6 rounded-lg border-2 flex items-center justify-center transition-all ${
                            item.is_purchased
                              ? 'bg-pine border-pine text-white'
                              : 'border-gold/60 bg-white hover:border-pine'
                          }`}
                        >
                          {item.is_purchased && (
                            <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5 stroke-[3]" />
                          )}
                        </span>
                      </button>

                      {/* Détails du cadeau */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-alabaster text-pine border border-gold/30">
                                {getRecipientLabel(group.couple, item.gift.recipient_type)}
                              </span>
                              {item.is_group_gift && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-gold-soft text-gold border border-gold/35">
                                  <Users className="w-3 h-3" />
                                  {item.co_givers.length > 0
                                    ? `Avec ${item.co_givers.join(', ')}`
                                    : 'Cadeau commun'}
                                </span>
                              )}
                              {item.is_purchased && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-pine">
                                  <Sparkles className="w-3 h-3" />
                                  Acheté / Emballé
                                </span>
                              )}
                            </div>

                            <h3
                              className={`font-serif text-base font-semibold mt-1.5 break-words ${
                                item.is_purchased
                                  ? 'text-slateMuted line-through decoration-pine/50'
                                  : 'text-charcoal'
                              }`}
                            >
                              {item.gift.title}
                            </h3>
                          </div>

                          {displayCost && (
                            <div className="text-right shrink-0">
                              <span className="text-sm font-semibold text-charcoal block">
                                {displayCost}
                              </span>
                              {item.contribution_amount && item.gift.price && (
                                <span className="text-[10px] text-slateMuted">
                                  sur {formatPrice(item.gift.price)}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {item.gift.description && (
                          <p className="text-xs sm:text-sm text-slateMuted mt-1 leading-relaxed break-words">
                            {item.gift.description}
                          </p>
                        )}

                        <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            {item.gift.url && (
                              <a
                                href={item.gift.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-medium text-pine hover:text-pine-light bg-pine-soft/70 px-2.5 py-1.5 rounded-lg transition-colors"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>{domain ?? 'Ouvrir le lien'}</span>
                              </a>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleCancel(item)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slateMuted hover:text-berry transition-colors"
                          >
                            <Undo2 className="w-3.5 h-3.5" />
                            <span>Libérer ce cadeau</span>
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
