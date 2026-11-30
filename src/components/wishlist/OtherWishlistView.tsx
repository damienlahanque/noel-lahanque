import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Gift, EyeOff, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { wishlistService } from '../../services/wishlistService';
import type { GiverGiftDTO } from '../../types/database';
import { getCoupleDisplayName, getCoupleInitials } from '../../lib/format';
import { RecipientTabs, type RecipientFilter } from './RecipientTabs';
import { GiverGiftCard } from './GiftCard';

interface OtherWishlistViewProps {
  targetCoupleId: string;
}

function isGiftAvailable(gift: GiverGiftDTO): boolean {
  if (gift.reservations.length === 0) return true;
  // Un cadeau commun reste ouvert à la participation d'autres couples
  return gift.reservations.some((r) => r.is_group_gift);
}

export const OtherWishlistView: React.FC<OtherWishlistViewProps> = ({ targetCoupleId }) => {
  const {
    currentCouple,
    currentMemberRole,
    couples,
    dataVersion,
    navigate,
    refreshFamilyData,
    showToast,
  } = useApp();

  const [gifts, setGifts] = useState<GiverGiftDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<RecipientFilter>('all');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [busyGiftId, setBusyGiftId] = useState<string | null>(null);

  const targetCouple = couples.find((c) => c.id === targetCoupleId) ?? null;

  const loadGifts = useCallback(async () => {
    if (!currentCouple || targetCoupleId === currentCouple.id) return;
    try {
      const data = await wishlistService.getOtherCoupleWishlist(
        targetCoupleId,
        currentCouple.id
      );
      setGifts(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur de chargement.', 'error');
    } finally {
      setLoading(false);
    }
  }, [currentCouple, targetCoupleId, showToast]);

  useEffect(() => {
    setLoading(true);
    setFilter('all');
    void loadGifts();
  }, [targetCoupleId, loadGifts]);

  useEffect(() => {
    if (dataVersion > 0) {
      void loadGifts();
    }
  }, [dataVersion, loadGifts]);

  const counts = useMemo(
    () => ({
      all: gifts.length,
      couple: gifts.filter((g) => g.recipient_type === 'couple').length,
      partner_1: gifts.filter((g) => g.recipient_type === 'partner_1').length,
      partner_2: gifts.filter((g) => g.recipient_type === 'partner_2').length,
    }),
    [gifts]
  );

  const availableCount = useMemo(
    () => gifts.filter(isGiftAvailable).length,
    [gifts]
  );

  const filteredGifts = useMemo(() => {
    return gifts.filter((g) => {
      if (filter !== 'all' && g.recipient_type !== filter) return false;
      if (onlyAvailable && !isGiftAvailable(g)) return false;
      return true;
    });
  }, [gifts, filter, onlyAvailable]);

  if (!currentCouple || !targetCouple) {
    return (
      <div className="card-surface p-8 text-center">
        <p className="font-serif text-lg text-pine">Liste introuvable.</p>
        <button
          type="button"
          onClick={() => navigate({ type: 'dashboard' })}
          className="mt-4 px-4 py-2 rounded-xl bg-pine text-white text-sm font-medium"
        >
          Retour à l’accueil
        </button>
      </div>
    );
  }

  const handleReserve = async (
    giftId: string,
    options?: { isGroupGift?: boolean; contributionAmount?: number | null }
  ) => {
    setBusyGiftId(giftId);
    try {
      await wishlistService.reserveGift(giftId, currentCouple.id, currentMemberRole, options);
      showToast(
        options?.isGroupGift
          ? 'Participation au cadeau commun enregistrée !'
          : 'Cadeau réservé en secret ! Retrouvez-le dans « Mes réservations ».'
      );
      await loadGifts();
      await refreshFamilyData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Impossible de réserver.', 'error');
      await loadGifts();
    } finally {
      setBusyGiftId(null);
    }
  };

  const handleCancelReservation = async (giftId: string) => {
    setBusyGiftId(giftId);
    try {
      await wishlistService.cancelReservation(giftId, currentCouple.id);
      showToast('Réservation annulée.', 'info');
      await loadGifts();
      await refreshFamilyData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Impossible d'annuler.", 'error');
    } finally {
      setBusyGiftId(null);
    }
  };

  const handleAddComment = async (giftId: string, content: string) => {
    try {
      await wishlistService.addGiftComment(giftId, currentCouple.id, content);
      await loadGifts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Impossible d'envoyer le message.", 'error');
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await wishlistService.deleteGiftComment(commentId, currentCouple.id);
      await loadGifts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Impossible de supprimer le message.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête du couple consulté */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => navigate({ type: 'dashboard' })}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slateMuted hover:text-pine mb-2.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Toutes les listes</span>
          </button>

          <div className="flex items-center gap-3.5">
            <span
              className="w-12 h-12 rounded-2xl text-white text-sm font-semibold flex items-center justify-center shadow-sm shrink-0"
              style={{ backgroundColor: targetCouple.avatar_color }}
            >
              {getCoupleInitials(targetCouple)}
            </span>
            <div>
              <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-pine tracking-tight">
                {getCoupleDisplayName(targetCouple)}
              </h1>
              <p className="text-sm text-slateMuted mt-0.5">
                {availableCount}{' '}
                {availableCount > 1 ? 'cadeaux disponibles' : 'cadeau disponible'} sur{' '}
                {gifts.length}
              </p>
            </div>
          </div>
        </div>

        {/* Toggle "Afficher uniquement les cadeaux disponibles" */}
        <label className="w-full sm:w-auto min-h-[44px] flex items-center justify-between sm:justify-start gap-3 px-4 py-2.5 rounded-xl bg-white border border-gold/30 shadow-sm cursor-pointer select-none">
          <span className="text-xs sm:text-sm font-medium text-charcoal">
            Afficher uniquement les cadeaux disponibles
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={onlyAvailable}
            onClick={() => setOnlyAvailable((v) => !v)}
            className={`w-10 h-5 rounded-full transition-colors relative shrink-0 ${
              onlyAvailable ? 'bg-pine' : 'bg-slateMuted/30'
            }`}
          >
            <span
              className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                onlyAvailable ? 'left-5' : 'left-0.5'
              }`}
            />
          </button>
        </label>
      </div>

      {/* Rappel discret */}
      <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-gold-soft/80 border border-gold/30 text-xs text-charcoal/80">
        <EyeOff className="w-4 h-4 text-gold shrink-0" />
        <span>
          <strong>{getCoupleDisplayName(targetCouple)}</strong> ne peuvent voir ni vos réservations
          ni vos discussions secrètes.
        </span>
      </div>

      {/* Onglets destinataires (uniquement pour les foyers en couple) */}
      {targetCouple.partner_2_name && (
        <RecipientTabs
          couple={targetCouple}
          selected={filter}
          onChange={setFilter}
          counts={counts}
        />
      )}

      {/* Grille des cadeaux */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-48 rounded-2xl bg-white border border-gold/20 animate-pulse"
            />
          ))}
        </div>
      ) : filteredGifts.length === 0 ? (
        <div className="card-surface p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-gold-soft text-gold flex items-center justify-center mx-auto mb-3">
            {onlyAvailable ? <Sparkles className="w-6 h-6" /> : <Gift className="w-6 h-6" />}
          </div>
          <h2 className="font-serif text-xl font-semibold text-pine">
            {onlyAvailable
              ? 'Tous les cadeaux de cette section sont déjà réservés'
              : 'Aucune idée cadeau pour le moment'}
          </h2>
          <p className="text-sm text-slateMuted mt-1">
            {onlyAvailable
              ? 'Désactivez le filtre ou essayez un autre onglet.'
              : `${getCoupleDisplayName(targetCouple)} n’ont pas encore ajouté d’envies ici.`}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredGifts.map((gift) => (
            <GiverGiftCard
              key={gift.id}
              gift={gift}
              targetCouple={targetCouple}
              busy={busyGiftId === gift.id}
              onReserve={handleReserve}
              onCancelReservation={handleCancelReservation}
              onAddComment={handleAddComment}
              onDeleteComment={handleDeleteComment}
            />
          ))}
        </div>
      )}
    </div>
  );
};
