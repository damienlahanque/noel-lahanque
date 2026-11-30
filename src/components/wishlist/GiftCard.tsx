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
  Users,
  MessageCircle,
  Send,
  Euro,
} from 'lucide-react';
import type { Couple, GiverGiftDTO, OwnerGiftDTO } from '../../types/database';
import { extractDomain, formatPrice, getRecipientLabel } from '../../lib/format';

// ============================================================================
// CARTE PROPRIÉTAIRE (MODE OWNER) — ZÉRO RÉSERVATION NI COMMENTAIRE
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
  const [imgError, setImgError] = useState(false);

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

          <div className="flex items-center gap-1 shrink-0">
            {formattedPrice && (
              <span className="text-sm font-semibold text-charcoal mr-1.5">
                {formattedPrice}
              </span>
            )}
            <button
              type="button"
              onClick={() => void onToggleFavorite(gift.id, !gift.is_favorite)}
              aria-label={gift.is_favorite ? 'Retirer des coups de cœur' : 'Marquer comme coup de cœur'}
              className={`p-2 rounded-xl transition-colors ${
                gift.is_favorite
                  ? 'text-berry bg-berry-soft'
                  : 'text-slateMuted hover:text-berry hover:bg-berry-soft/60'
              }`}
            >
              <Heart className={`w-4 h-4 ${gift.is_favorite ? 'fill-berry' : ''}`} />
            </button>
          </div>
        </div>

        <div className="mt-3 flex items-start gap-3.5">
          {gift.image_url && !imgError && (
            <img
              src={gift.image_url}
              alt={gift.title}
              loading="lazy"
              onError={() => setImgError(true)}
              className="w-20 h-20 rounded-xl object-cover bg-alabaster border border-gold/25 shrink-0"
            />
          )}
          <div className="min-w-0 flex-1">
            <h3 className="font-serif text-lg font-semibold text-charcoal leading-snug break-words">
              {gift.title}
            </h3>
            {gift.description && (
              <p className="text-sm text-slateMuted mt-1.5 leading-relaxed break-words">
                {gift.description}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="pt-3.5 border-t border-gold/20 flex items-center justify-between gap-2 flex-wrap">
        {gift.url ? (
          <a
            href={gift.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-pine hover:text-pine-light bg-pine-soft/70 hover:bg-pine-soft px-3 py-2 rounded-xl transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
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
                className="px-3 py-2 rounded-xl bg-berry text-white text-xs font-medium hover:bg-berry-light transition-colors"
              >
                {deleting ? '...' : 'Confirmer'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="px-3 py-2 rounded-xl text-xs text-slateMuted hover:bg-alabaster transition-colors"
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
// CARTE OFFREUR (MODE GIVER) — SOLO / CADEAU COMMUN + DISCUSSION SECRÈTE
// ============================================================================

interface GiverGiftCardProps {
  gift: GiverGiftDTO;
  targetCouple: Couple;
  busy: boolean;
  onReserve: (
    giftId: string,
    options?: { isGroupGift?: boolean; contributionAmount?: number | null }
  ) => Promise<void>;
  onCancelReservation: (giftId: string) => Promise<void>;
  onAddComment: (giftId: string, content: string) => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
}

export const GiverGiftCard: React.FC<GiverGiftCardProps> = ({
  gift,
  targetCouple,
  busy,
  onReserve,
  onCancelReservation,
  onAddComment,
  onDeleteComment,
}) => {
  const [imgError, setImgError] = useState(false);
  const [groupPromptOpen, setGroupPromptOpen] = useState(false);
  const [contribution, setContribution] = useState('');
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  const formattedPrice = formatPrice(gift.price);
  const domain = extractDomain(gift.url);

  const reservations = gift.reservations;
  const myReservation = reservations.find((r) => r.is_reserved_by_me) ?? null;
  const isGroupGift = reservations.some((r) => r.is_group_gift);
  const soloReservation = !isGroupGift && reservations.length > 0 ? reservations[0] : null;
  const isSoloTakenByOther = Boolean(soloReservation && !soloReservation.is_reserved_by_me);

  const totalPledged = reservations.reduce((acc, r) => acc + (r.contribution_amount ?? 0), 0);

  const handleConfirmGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = contribution.trim().replace(',', '.');
    const parsed = cleaned ? Number(cleaned) : null;
    const validAmount = parsed !== null && !Number.isNaN(parsed) && parsed > 0 ? parsed : null;
    await onReserve(gift.id, { isGroupGift: true, contributionAmount: validAmount });
    setGroupPromptOpen(false);
    setContribution('');
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setSendingComment(true);
    try {
      await onAddComment(gift.id, commentText);
      setCommentText('');
    } finally {
      setSendingComment(false);
    }
  };

  return (
    <article
      className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all ${
        myReservation
          ? 'bg-pine-soft/45 border-pine/35 shadow-card'
          : isSoloTakenByOther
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
            {isGroupGift && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium bg-gold-soft text-gold border border-gold/35">
                <Users className="w-3 h-3" />
                Cadeau commun
              </span>
            )}
          </div>

          {formattedPrice && (
            <span className="text-sm font-semibold text-charcoal shrink-0">
              {formattedPrice}
            </span>
          )}
        </div>

        <div className="mt-3 flex items-start gap-3.5">
          {gift.image_url && !imgError && (
            <img
              src={gift.image_url}
              alt={gift.title}
              loading="lazy"
              onError={() => setImgError(true)}
              className="w-20 h-20 rounded-xl object-cover bg-white border border-gold/25 shrink-0"
            />
          )}
          <div className="min-w-0 flex-1">
            <h3
              className={`font-serif text-lg font-semibold leading-snug break-words ${
                isSoloTakenByOther
                  ? 'text-slateMuted line-through decoration-gold/60'
                  : 'text-charcoal'
              }`}
            >
              {gift.title}
            </h3>

            {gift.description && (
              <p className="text-sm text-slateMuted mt-1.5 leading-relaxed break-words">
                {gift.description}
              </p>
            )}
          </div>
        </div>

        {gift.url && (
          <div className="mt-3">
            <a
              href={gift.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-pine hover:text-pine-light bg-white border border-gold/30 hover:border-pine/30 px-3 py-1.5 rounded-xl transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-[200px]">Voir sur {domain ?? 'le site'}</span>
            </a>
          </div>
        )}
      </div>

      {/* Zone Réservation (Solo ou Cadeau commun) */}
      <div className="pt-3.5 border-t border-gold/20 space-y-3">
        {/* Liste des participants si cadeau commun */}
        {isGroupGift && (
          <div className="p-3 rounded-xl bg-white/85 border border-gold/30 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-pine inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                Participants ({reservations.length})
              </span>
              {totalPledged > 0 && (
                <span className="font-semibold text-charcoal">
                  {formatPrice(totalPledged)}
                  {gift.price ? ` / ${formatPrice(gift.price)}` : ''}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {reservations.map((r) => (
                <span
                  key={r.id}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                    r.is_reserved_by_me
                      ? 'bg-pine text-white'
                      : 'bg-alabaster text-charcoal border border-gold/30'
                  }`}
                >
                  <span>{r.is_reserved_by_me ? 'Nous' : r.reserved_by_couple_name}</span>
                  {r.contribution_amount ? (
                    <span className="opacity-85">({formatPrice(r.contribution_amount)})</span>
                  ) : null}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Formulaire rapide de participation cagnotte */}
        {groupPromptOpen && (
          <form
            onSubmit={handleConfirmGroup}
            className="p-3 rounded-xl bg-gold-soft/80 border border-gold/35 space-y-2.5"
          >
            <p className="text-xs font-medium text-charcoal">
              {isGroupGift
                ? 'Rejoindre ce cadeau commun :'
                : 'Ouvrir en cadeau commun pour partager avec d’autres couples :'}
            </p>
            <div className="relative">
              <Euro className="w-4 h-4 text-slateMuted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="1"
                value={contribution}
                onChange={(e) => setContribution(e.target.value)}
                placeholder="Votre participation en € (optionnel)"
                className="w-full pl-9 pr-3 py-2 text-base sm:text-sm rounded-xl border border-gold/35 bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 py-2 px-3 rounded-xl bg-pine text-white text-xs font-semibold hover:bg-pine-light disabled:opacity-60"
              >
                {busy ? '...' : 'Confirmer notre participation'}
              </button>
              <button
                type="button"
                onClick={() => setGroupPromptOpen(false)}
                className="py-2 px-3 rounded-xl text-xs font-medium text-slateMuted hover:bg-white"
              >
                Annuler
              </button>
            </div>
          </form>
        )}

        {/* Boutons d'action selon l'état */}
        {reservations.length === 0 && !groupPromptOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void onReserve(gift.id, { isGroupGift: false })}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-pine hover:bg-pine-light active:scale-[0.99] disabled:opacity-60 text-white text-sm font-medium shadow-sm transition-all"
            >
              <Gift className="w-4 h-4" />
              <span>{busy ? '...' : 'Réserver'}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setGroupPromptOpen(true)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gold-soft hover:bg-gold/25 border border-gold/40 text-charcoal text-xs sm:text-sm font-medium transition-colors"
            >
              <Users className="w-4 h-4 text-gold" />
              <span>Offrir à plusieurs</span>
            </button>
          </div>
        )}

        {isGroupGift && !myReservation && !groupPromptOpen && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setGroupPromptOpen(true)}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-pine hover:bg-pine-light text-white text-sm font-medium shadow-sm transition-colors"
          >
            <Users className="w-4 h-4" />
            <span>Participer à ce cadeau commun</span>
          </button>
        )}

        {myReservation && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="inline-flex items-center justify-center sm:justify-start gap-1.5 px-3 py-2 rounded-xl bg-pine text-white text-xs font-semibold">
              <Check className="w-3.5 h-3.5" />
              {myReservation.is_group_gift ? 'Nous participons' : 'Réservé par nous'}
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

        {isSoloTakenByOther && soloReservation && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/80 border border-gold/25">
            <div className="flex items-center gap-2 text-xs text-slateMuted">
              <Lock className="w-3.5 h-3.5 text-gold shrink-0" />
              <span>
                <strong className="font-semibold text-charcoal">Déjà réservé</strong> · par{' '}
                {soloReservation.reserved_by_couple_name}
              </span>
            </div>
          </div>
        )}

        {/* Discussion secrète entre offreurs */}
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setCommentsOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slateMuted hover:text-pine transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>
              Discussion secrète
              {gift.comments.length > 0 ? ` (${gift.comments.length})` : ''}
            </span>
          </button>

          {commentsOpen && (
            <div className="mt-2.5 p-3 rounded-xl bg-white border border-gold/25 space-y-2.5">
              {gift.comments.length === 0 ? (
                <p className="text-[11px] text-slateMuted">
                  Aucun message pour l’instant. Coordonnez-vous ici entre offreurs (invisible pour{' '}
                  {targetCouple.couple_name}).
                </p>
              ) : (
                <ul className="space-y-2 max-h-44 overflow-y-auto pr-1">
                  {gift.comments.map((cm) => (
                    <li
                      key={cm.id}
                      className="text-xs bg-alabaster/80 rounded-xl px-3 py-2 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span
                          className="font-semibold text-[11px]"
                          style={{ color: cm.author_avatar_color }}
                        >
                          {cm.is_mine ? 'Nous' : cm.author_couple_name}
                        </span>
                        <p className="text-charcoal mt-0.5 leading-snug break-words">{cm.content}</p>
                      </div>
                      {cm.is_mine && (
                        <button
                          type="button"
                          onClick={() => void onDeleteComment(cm.id)}
                          aria-label="Supprimer le message"
                          className="p-1 text-slateMuted hover:text-berry shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              <form onSubmit={handleSendComment} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={500}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Écrire aux autres offreurs..."
                  className="flex-1 min-w-0 px-3 py-2 text-base sm:text-xs rounded-xl border border-gold/30 bg-alabaster/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                />
                <button
                  type="submit"
                  disabled={sendingComment || !commentText.trim()}
                  aria-label="Envoyer"
                  className="p-2.5 rounded-xl bg-pine hover:bg-pine-light disabled:opacity-45 text-white shrink-0 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </article>
  );
};
