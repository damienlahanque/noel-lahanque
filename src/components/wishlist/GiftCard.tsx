import React, { useState } from 'react';
import {
  Heart,
  ExternalLink,
  Pencil,
  Trash2,
  Check,
  Gift,
  Lock,
  Undo2,
} from 'lucide-react';
import type { Couple, GiverGiftDTO, OwnerGiftDTO } from '../../types/database';
import { extractDomain, formatPrice, getRecipientLabel } from '../../lib/format';

// ============================================================================
// CARTE PROPRIÉTAIRE (MODE OWNER) — ZÉRO INFORMATION DE RÉSERVATION
// ============================================================================

interface OwnerGiftCardProps {
  gift: OwnerGiftDTO;
  couple: Couple;
  onEdit: (gift: OwnerGiftDTO) => void;
  onDelete: (giftId: string) => Promise<void>;
  onToggleFavorite: (giftId: string, nextValue: boolean) => Promise<void>;
}

export const OwnerGiftCard: React.FC<OwnerGiftCardProps> = ({
  gift,
  couple,
  onEdit,
  onDelete,
  onToggleFavorite,
}) => {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const formattedPrice = formatPrice(gift.price);
  const domain = extractDomain(gift.url);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(gift.id);
    } finally {
      setDeleting(false);
      setConfirmingDelete(false);
    }
  };

  return (
    <article className="card-surface p-4 sm:p-5 flex flex-col justify-between gap-4">
      <div>
        <div className="flex items-start justify-between gap-3">
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-alabaster text-pine border border-gold/30">
            {getRecipientLabel(couple, gift.recipient_type)}
          </span>

          <div className="flex items-center gap-1">
            {formattedPrice && (
              <span className="text-sm font-semibold text-charcoal mr-1.5">
                {formattedPrice}
              </span>
            )}
            <button
              type="button"
              onClick={() => void onToggleFavorite(gift.id, !gift.is_favorite)}
              aria-label={gift.is_favorite ? 'Retirer des coups de cœur' : 'Marquer comme coup de cœur'}
              className={`p-1.5 rounded-lg transition-colors ${
                gift.is_favorite
                  ? 'text-berry bg-berry-soft'
                  : 'text-slateMuted hover:text-berry hover:bg-berry-soft/60'
              }`}
            >
              <Heart className={`w-4 h-4 ${gift.is_favorite ? 'fill-berry' : ''}`} />
            </button>
          </div>
        </div>

        <h3 className="font-serif text-lg font-semibold text-charcoal mt-2.5 leading-snug break-words">
          {gift.title}
        </h3>

        {gift.description && (
          <p className="text-sm text-slateMuted mt-1.5 leading-relaxed break-words">
            {gift.description}
          </p>
        )}
      </div>

      <div className="pt-3.5 border-t border-gold/20 flex items-center justify-between gap-2 flex-wrap">
        {gift.url ? (
          <a
            href={gift.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-pine hover:text-pine-light bg-pine-soft/70 hover:bg-pine-soft px-3 py-1.5 rounded-lg transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="truncate max-w-[160px]">{domain ?? 'Voir le lien'}</span>
          </a>
        ) : (
          <span className="text-xs text-slateMuted/70">Sans lien externe</span>
        )}

        <div className="flex items-center gap-1.5">
          {confirmingDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDelete()}
                className="px-2.5 py-1.5 rounded-lg bg-berry text-white text-xs font-medium hover:bg-berry-light transition-colors"
              >
                {deleting ? '...' : 'Confirmer'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="px-2 py-1.5 rounded-lg text-xs text-slateMuted hover:bg-alabaster transition-colors"
              >
                Annuler
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onEdit(gift)}
                aria-label="Modifier ce cadeau"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slateMuted hover:text-pine hover:bg-alabaster transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Modifier</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                aria-label="Supprimer ce cadeau"
                className="p-2 rounded-xl text-slateMuted hover:text-berry hover:bg-berry-soft transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
};

// ============================================================================
// CARTE OFFREUR (MODE GIVER) — RÉSERVATION EN UN CLIC & COORDINATION
// ============================================================================

interface GiverGiftCardProps {
  gift: GiverGiftDTO;
  targetCouple: Couple;
  busy: boolean;
  onReserve: (giftId: string) => Promise<void>;
  onCancelReservation: (giftId: string) => Promise<void>;
}

export const GiverGiftCard: React.FC<GiverGiftCardProps> = ({
  gift,
  targetCouple,
  busy,
  onReserve,
  onCancelReservation,
}) => {
  const formattedPrice = formatPrice(gift.price);
  const domain = extractDomain(gift.url);

  const isReserved = gift.reservation !== null;
  const isReservedByMe = gift.reservation?.is_reserved_by_me ?? false;
  const isReservedByOther = isReserved && !isReservedByMe;

  return (
    <article
      className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all ${
        isReservedByMe
          ? 'bg-pine-soft/45 border-pine/35 shadow-card'
          : isReservedByOther
            ? 'bg-alabaster/70 border-gold/20 opacity-85'
            : 'card-surface-interactive'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-alabaster text-pine border border-gold/30">
              {getRecipientLabel(targetCouple, gift.recipient_type)}
            </span>
            {gift.is_favorite && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium bg-berry-soft text-berry">
                <Heart className="w-3 h-3 fill-berry" />
                Coup de cœur
              </span>
            )}
          </div>

          {formattedPrice && (
            <span className="text-sm font-semibold text-charcoal shrink-0">
              {formattedPrice}
            </span>
          )}
        </div>

        <h3
          className={`font-serif text-lg font-semibold mt-3 leading-snug ${
            isReservedByOther ? 'text-slateMuted line-through decoration-gold/60' : 'text-charcoal'
          }`}
        >
          {gift.title}
        </h3>

        {gift.description && (
          <p className="text-sm text-slateMuted mt-1.5 leading-relaxed">{gift.description}</p>
        )}

        {gift.url && (
          <div className="mt-3">
            <a
              href={gift.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-pine hover:text-pine-light bg-white border border-gold/30 hover:border-pine/30 px-3 py-1.5 rounded-lg transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="truncate max-w-[200px]">Voir sur {domain ?? 'le site'}</span>
            </a>
          </div>
        )}
      </div>

      {/* Zone d'action Réservation */}
      <div className="pt-3.5 border-t border-gold/20">
        {!isReserved && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onReserve(gift.id)}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-pine hover:bg-pine-light active:scale-[0.99] disabled:opacity-60 text-white text-sm font-medium shadow-sm transition-all"
          >
            <Gift className="w-4 h-4" />
            <span>{busy ? 'Réservation...' : 'Réserver ce cadeau'}</span>
          </button>
        )}

        {isReservedByMe && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="inline-flex items-center justify-center sm:justify-start gap-1.5 px-3 py-2 rounded-xl bg-pine text-white text-xs font-semibold">
              <Check className="w-3.5 h-3.5" />
              Réservé par nous
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onCancelReservation(gift.id)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium text-berry bg-berry-soft/60 sm:bg-transparent hover:bg-berry-soft transition-colors disabled:opacity-60"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>{busy ? '...' : 'Annuler la réservation'}</span>
            </button>
          </div>
        )}

        {isReservedByOther && gift.reservation && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/80 border border-gold/25">
            <div className="flex items-center gap-2 text-xs text-slateMuted">
              <Lock className="w-3.5 h-3.5 text-gold shrink-0" />
              <span>
                <strong className="font-semibold text-charcoal">Déjà réservé</strong> · par{' '}
                {gift.reservation.reserved_by_couple_name}
              </span>
            </div>
          </div>
        )}
      </div>
    </article>
  );
};
