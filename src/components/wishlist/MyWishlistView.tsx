import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Gift, ShieldCheck, ArrowLeft, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { wishlistService } from '../../services/wishlistService';
import type { GiftFormInput, GiverGiftDTO, MemberRole, OwnerGiftDTO } from '../../types/database';
import { RecipientTabs, type RecipientFilter } from './RecipientTabs';
import { GiverGiftCard, OwnerGiftCard } from './GiftCard';
import { GiftFormModal } from './GiftFormModal';

export const MyWishlistView: React.FC = () => {
  const {
    currentCouple,
    currentMemberRole,
    partnerName,
    dataVersion,
    navigate,
    refreshFamilyData,
    showToast,
  } = useApp();

  const [gifts, setGifts] = useState<OwnerGiftDTO[]>([]);
  const [partnerSecretGifts, setPartnerSecretGifts] = useState<GiverGiftDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<RecipientFilter>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGift, setEditingGift] = useState<OwnerGiftDTO | null>(null);
  const [busyGiftId, setBusyGiftId] = useState<string | null>(null);

  const partnerRole: MemberRole | null =
    currentCouple?.partner_2_name
      ? currentMemberRole === 'partner_1'
        ? 'partner_2'
        : 'partner_1'
      : null;

  const isViewingPartnerSecretTab = Boolean(partnerRole && filter === partnerRole);

  const loadGifts = useCallback(async () => {
    if (!currentCouple) return;
    try {
      const ownerData = await wishlistService.getOwnerWishlist(currentCouple.id);
      setGifts(ownerData);

      // Charge les réservations/discussions secrètes UNIQUEMENT pour les cadeaux
      // individuels du partenaire (jamais 'couple', jamais mes propres cadeaux).
      if (currentCouple.partner_2_name) {
        const partnerData = await wishlistService.getPartnerSecretGifts(
          currentCouple.id,
          currentMemberRole
        );
        setPartnerSecretGifts(partnerData);
      } else {
        setPartnerSecretGifts([]);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur de chargement.', 'error');
    } finally {
      setLoading(false);
    }
  }, [currentCouple, currentMemberRole, showToast]);

  useEffect(() => {
    void loadGifts();
  }, [loadGifts, dataVersion]);

  const counts = useMemo(
    () => ({
      all: gifts.length,
      couple: gifts.filter((g) => g.recipient_type === 'couple').length,
      partner_1: gifts.filter((g) => g.recipient_type === 'partner_1').length,
      partner_2: gifts.filter((g) => g.recipient_type === 'partner_2').length,
    }),
    [gifts]
  );

  const filteredGifts = useMemo(() => {
    if (filter === 'all') return gifts;
    return gifts.filter((g) => g.recipient_type === filter);
  }, [gifts, filter]);

  if (!currentCouple) return null;

  const handleOpenAdd = () => {
    setEditingGift(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (gift: OwnerGiftDTO) => {
    setEditingGift(gift);
    setModalOpen(true);
  };

  const handleFormSubmit = async (input: GiftFormInput) => {
    if (editingGift) {
      await wishlistService.updateGift(currentCouple.id, editingGift.id, input);
      showToast('Cadeau mis à jour.');
    } else {
      await wishlistService.createGift(currentCouple.id, input);
      showToast('Idée cadeau ajoutée à votre liste !');
    }
    await loadGifts();
    await refreshFamilyData();
  };

  const handleDelete = async (giftId: string) => {
    await wishlistService.deleteGift(currentCouple.id, giftId);
    showToast('Cadeau supprimé de votre liste.', 'info');
    await loadGifts();
    await refreshFamilyData();
  };

  const handleToggleFavorite = async (giftId: string, nextValue: boolean) => {
    await wishlistService.toggleGiftFavorite(currentCouple.id, giftId, nextValue);
    await loadGifts();
  };

  const handleReservePartnerGift = async (
    giftId: string,
    options?: { isGroupGift?: boolean; contributionAmount?: number | null }
  ) => {
    setBusyGiftId(giftId);
    try {
      await wishlistService.reserveGift(giftId, currentCouple.id, currentMemberRole, options);
      showToast(
        options?.isGroupGift
          ? `Participation enregistrée en secret pour ${partnerName} !`
          : `Cadeau réservé en secret pour ${partnerName} ! Retrouvez-le dans « Mes réservations ».`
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

  const handleCancelPartnerReservation = async (giftId: string) => {
    setBusyGiftId(giftId);
    try {
      await wishlistService.cancelReservation(giftId, currentCouple.id);
      showToast('Réservation secrète annulée.', 'info');
      await loadGifts();
      await refreshFamilyData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Impossible d'annuler.", 'error');
    } finally {
      setBusyGiftId(null);
    }
  };

  const handleAddPartnerComment = async (giftId: string, content: string) => {
    try {
      await wishlistService.addGiftComment(giftId, currentCouple.id, content);
      await loadGifts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Impossible d'envoyer le message.", 'error');
    }
  };

  const handleDeletePartnerComment = async (commentId: string) => {
    try {
      await wishlistService.deleteGiftComment(commentId, currentCouple.id);
      await loadGifts();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Impossible de supprimer le message.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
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
            Ma liste de souhaits
          </h1>
          <p className="mt-1 text-sm text-slateMuted">
            {currentCouple.couple_name} · Ajoutez vos envies librement.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-pine hover:bg-pine-light active:scale-[0.99] text-white text-sm font-medium shadow-sm transition-all shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter un cadeau</span>
        </button>
      </div>

      {/* Note contextuelle anti-spoiler */}
      {isViewingPartnerSecretTab && partnerName ? (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-gold-soft/85 border border-gold/35 text-xs text-charcoal">
          <Sparkles className="w-4 h-4 text-gold shrink-0" />
          <span>
            <strong>Mode surprise pour {partnerName} :</strong> vous pouvez réserver secrètement un
            cadeau individuel pour {partnerName} ou participer avec un autre couple — {partnerName}{' '}
            ne verra rien !
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-pine-soft/60 border border-pine/15 text-xs text-pine">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            <strong>Mode surprise activé :</strong> les réservations sur vos cadeaux restent
            totalement invisibles pour vous.
            {partnerName && (
              <>
                {' '}
                Cliquez sur l’onglet <strong>« Pour {partnerName} »</strong> pour lui réserver un
                cadeau en secret.
              </>
            )}
          </span>
        </div>
      )}

      {/* Onglets par destinataire (uniquement pour les foyers en couple) */}
      {currentCouple.partner_2_name && (
        <RecipientTabs
          couple={currentCouple}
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
              className="h-44 rounded-2xl bg-white border border-gold/20 animate-pulse"
            />
          ))}
        </div>
      ) : isViewingPartnerSecretTab ? (
        partnerSecretGifts.length === 0 ? (
          <div className="card-surface p-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-gold-soft text-gold flex items-center justify-center mx-auto mb-3">
              <Gift className="w-6 h-6" />
            </div>
            <h2 className="font-serif text-xl font-semibold text-pine">
              {partnerName} n’a pas encore ajouté d’idées individuelles
            </h2>
            <p className="text-sm text-slateMuted mt-1 max-w-sm mx-auto">
              Dès que {partnerName} ajoutera une idée dans « Pour {partnerName} », vous pourrez la
              réserver ici en toute discrétion.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {partnerSecretGifts.map((gift) => (
              <GiverGiftCard
                key={gift.id}
                gift={gift}
                targetCouple={currentCouple}
                busy={busyGiftId === gift.id}
                onReserve={handleReservePartnerGift}
                onCancelReservation={handleCancelPartnerReservation}
                onAddComment={handleAddPartnerComment}
                onDeleteComment={handleDeletePartnerComment}
              />
            ))}
          </div>
        )
      ) : filteredGifts.length === 0 ? (
        <div className="card-surface p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-pine-soft text-pine flex items-center justify-center mx-auto mb-3">
            <Gift className="w-6 h-6" />
          </div>
          <h2 className="font-serif text-xl font-semibold text-pine">
            Aucune idée dans cette catégorie
          </h2>
          <p className="text-sm text-slateMuted mt-1 max-w-sm mx-auto">
            Ajoutez une première idée cadeau pour inspirer vos proches à Noël.
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-pine hover:bg-pine-light text-white text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Ajouter un cadeau</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredGifts.map((gift) => (
            <OwnerGiftCard
              key={gift.id}
              gift={gift}
              couple={currentCouple}
              onEdit={handleOpenEdit}
              onDelete={handleDelete}
              onToggleFavorite={handleToggleFavorite}
            />
          ))}
        </div>
      )}

      <GiftFormModal
        isOpen={modalOpen}
        couple={currentCouple}
        initialGift={editingGift}
        defaultRecipient={
          currentCouple.partner_2_name
            ? filter === 'all'
              ? 'couple'
              : filter
            : 'partner_1'
        }
        onClose={() => setModalOpen(false)}
        onSubmit={handleFormSubmit}
      />
    </div>
  );
};
