import React, { useEffect, useState } from 'react';
import { X, Heart, Link2, Euro, Sparkles, Wand2, Loader2, Trash2 } from 'lucide-react';
import type { Couple, GiftFormInput, OwnerGiftDTO, RecipientType } from '../../types/database';
import { getRecipientLabel } from '../../lib/format';
import { extractTitleFromUrlSlug, parseSharedProductInput } from '../../lib/urlParser';
import { wishlistService } from '../../services/wishlistService';

interface GiftFormModalProps {
  isOpen: boolean;
  couple: Couple;
  initialGift: OwnerGiftDTO | null;
  defaultRecipient?: RecipientType;
  onClose: () => void;
  onSubmit: (input: GiftFormInput) => Promise<void>;
}

export const GiftFormModal: React.FC<GiftFormModalProps> = ({
  isOpen,
  couple,
  initialGift,
  defaultRecipient = 'couple',
  onClose,
  onSubmit,
}) => {
  const [recipientType, setRecipientType] = useState<RecipientType>(defaultRecipient);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [url, setUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [price, setPrice] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);
  const [fetchingPreview, setFetchingPreview] = useState(false);
  const [previewInfo, setPreviewInfo] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialGift) {
      setRecipientType(initialGift.recipient_type);
      setTitle(initialGift.title);
      setDescription(initialGift.description ?? '');
      setUrl(initialGift.url ?? '');
      setImageUrl(initialGift.image_url ?? '');
      setPrice(initialGift.price !== null ? String(initialGift.price) : '');
      setIsFavorite(initialGift.is_favorite);
    } else {
      setRecipientType(defaultRecipient);
      setTitle('');
      setDescription('');
      setUrl('');
      setImageUrl('');
      setPrice('');
      setIsFavorite(false);
    }
    setPreviewInfo(null);
    setError(null);
  }, [isOpen, initialGift, defaultRecipient]);

  if (!isOpen) return null;

  const recipientOptions: RecipientType[] = couple.partner_2_name
    ? ['couple', 'partner_1', 'partner_2']
    : ['couple', 'partner_1'];

  const handleUrlInputChange = (rawValue: string) => {
    // Méthode 1 : si l'utilisateur colle un texte partagé depuis une appli mobile (titre + lien)
    const parsed = parseSharedProductInput(rawValue);
    setUrl(parsed.url);

    const autoFilled: string[] = [];
    if (parsed.extractedTitle && !title.trim()) {
      setTitle(parsed.extractedTitle);
      autoFilled.push('titre');
    }
    if (parsed.extractedPrice !== null && !price.trim()) {
      setPrice(String(parsed.extractedPrice));
      autoFilled.push('prix');
    }
    if (autoFilled.length > 0) {
      setPreviewInfo(`Extrait du partage mobile : ${autoFilled.join(' et ')}.`);
    }
  };

  const handleFetchPreview = async () => {
    if (!url.trim()) return;
    setFetchingPreview(true);
    setPreviewInfo(null);
    try {
      const parsed = parseSharedProductInput(url);
      const cleanUrl = parsed.url;
      if (cleanUrl !== url) setUrl(cleanUrl);

      const preview = await wishlistService.fetchLinkPreview(cleanUrl);
      const hasServerData = Boolean(
        preview &&
          (preview.title || preview.description || preview.image_url || preview.price !== null)
      );

      if (hasServerData && preview) {
        const filled: string[] = [];
        if (preview.title) {
          setTitle(preview.title);
          filled.push('titre');
        }
        if (preview.description && !description.trim()) {
          setDescription(preview.description);
          filled.push('description');
        }
        if (preview.price !== null) {
          setPrice(String(preview.price));
          filled.push('prix');
        }
        if (preview.image_url) {
          setImageUrl(preview.image_url);
          filled.push('photo');
        }

        // Si le serveur n'a pas eu le titre, tente l'extraction depuis le slug de l'URL (Méthode 2)
        if (!preview.title && !title.trim()) {
          const slugTitle = parsed.extractedTitle ?? extractTitleFromUrlSlug(cleanUrl);
          if (slugTitle) {
            setTitle(slugTitle);
            filled.push('titre (via lien)');
          }
        }

        setPreviewInfo(
          filled.length > 0
            ? `Récupéré automatiquement : ${filled.join(', ')}.`
            : 'Aperçu récupéré !'
        );
        return;
      }

      // Méthode 2 (repli instantané quand Amazon/Fnac bloquent le serveur)
      const fallbackTitle = parsed.extractedTitle ?? extractTitleFromUrlSlug(cleanUrl);
      if (fallbackTitle && !title.trim()) {
        setTitle(fallbackTitle);
        setPreviewInfo(
          'Titre extrait depuis le lien (ce site bloque la récupération auto de la photo et du prix).'
        );
      } else {
        setPreviewInfo(
          'Ce site bloque l’aperçu automatique : vous pouvez saisir le titre et le prix manuellement.'
        );
      }
    } finally {
      setFetchingPreview(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Veuillez saisir un titre pour ce cadeau.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        recipient_type: recipientType,
        title,
        description,
        url,
        image_url: imageUrl,
        price,
        is_favorite: isFavorite,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-charcoal/45 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gift-modal-title"
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-gold/30 shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col">
        {/* Poignée visuelle mobile */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-alabaster/70">
          <span className="w-10 h-1 rounded-full bg-gold/45" />
        </div>

        {/* En-tête */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 sm:py-4 border-b border-gold/20 bg-alabaster/70 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-gold" />
            <h2
              id="gift-modal-title"
              className="font-serif text-lg sm:text-xl font-semibold text-pine"
            >
              {initialGift ? 'Modifier le cadeau' : 'Ajouter un cadeau'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-2 rounded-xl text-slateMuted hover:text-charcoal hover:bg-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Formulaire */}
        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
            {/* Choix du destinataire (uniquement pour un foyer en couple) */}
            {couple.partner_2_name && (
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slateMuted mb-2">
                  Destinataire
                </label>
                <div className="flex flex-wrap gap-2">
                  {recipientOptions.map((opt) => {
                    const active = recipientType === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setRecipientType(opt)}
                        className={`flex-1 min-w-[100px] px-3 py-2.5 min-h-[42px] rounded-xl text-xs sm:text-sm font-medium border transition-all ${
                          active
                            ? 'bg-pine text-white border-pine shadow-sm'
                            : 'bg-alabaster/60 text-charcoal border-gold/30 hover:border-pine/40'
                        }`}
                      >
                        {getRecipientLabel(couple, opt)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Lien boutique + Aperçu automatique */}
            <div>
              <label className="block text-xs font-medium text-charcoal mb-1.5">
                Lien boutique <span className="text-slateMuted font-normal">(optionnel)</span>
              </label>
              <div className="flex items-stretch gap-2">
                <div className="relative flex-1 min-w-0">
                  <Link2 className="w-4 h-4 text-slateMuted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="url"
                    value={url}
                    onChange={(e) => handleUrlInputChange(e.target.value)}
                    placeholder="Collez un lien ou un partage mobile..."
                    className="w-full pl-10 pr-3 py-2.5 text-base sm:text-sm rounded-xl border border-gold/30 bg-alabaster/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                  />
                </div>
                <button
                  type="button"
                  disabled={!url.trim() || fetchingPreview}
                  onClick={() => void handleFetchPreview()}
                  className="inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-pine-soft text-pine hover:bg-pine hover:text-white disabled:opacity-45 text-xs font-semibold transition-colors shrink-0"
                  title="Récupérer automatiquement la photo, le titre et le prix"
                >
                  {fetchingPreview ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Wand2 className="w-4 h-4" />
                  )}
                  <span>{fetchingPreview ? 'Analyse...' : 'Aperçu'}</span>
                </button>
              </div>
              {previewInfo && (
                <p className="text-[11px] text-pine mt-1.5">{previewInfo}</p>
              )}
            </div>

            {/* Vignette photo récupérée */}
            {imageUrl && (
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-alabaster border border-gold/25">
                <img
                  src={imageUrl}
                  alt="Aperçu du cadeau"
                  onError={() => setImageUrl('')}
                  className="w-16 h-16 rounded-lg object-cover bg-white shrink-0 border border-gold/20"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-charcoal">Photo d’aperçu</p>
                  <p className="text-[11px] text-slateMuted truncate">{imageUrl}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  aria-label="Retirer la photo"
                  className="p-2 rounded-lg text-slateMuted hover:text-berry hover:bg-berry-soft transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Titre & Prix */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-charcoal mb-1.5">
                  Idée cadeau *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex : Appareil à raclette, Pull en laine..."
                  className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-gold/30 bg-alabaster/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-charcoal mb-1.5">
                  Prix estimé <span className="text-slateMuted font-normal">(€)</span>
                </label>
                <div className="relative">
                  <Euro className="w-4 h-4 text-slateMuted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="45"
                    className="w-full pl-9 pr-3 py-2.5 text-base sm:text-sm rounded-xl border border-gold/30 bg-alabaster/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                  />
                </div>
              </div>
            </div>

            {/* Notes */}
            <div>
              <label className="block text-xs font-medium text-charcoal mb-1.5">
                Précisions{' '}
                <span className="text-slateMuted font-normal">(taille, couleur, édition...)</span>
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex : Taille M, couleur vert sapin ou crème."
                className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-gold/30 bg-alabaster/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine resize-none"
              />
            </div>

            {/* Coup de cœur */}
            <button
              type="button"
              onClick={() => setIsFavorite((f) => !f)}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-all ${
                isFavorite
                  ? 'bg-berry-soft border-berry/30 text-berry'
                  : 'bg-alabaster/50 border-gold/25 text-charcoal hover:border-gold/50'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Heart
                  className={`w-4 h-4 shrink-0 ${
                    isFavorite ? 'fill-berry text-berry' : 'text-slateMuted'
                  }`}
                />
                <div className="text-left">
                  <p className="text-sm font-medium">Coup de cœur</p>
                  <p className="text-[11px] opacity-80">
                    Met en avant cette idée en haut de votre liste
                  </p>
                </div>
              </div>
              <span
                className={`w-10 h-5 rounded-full transition-colors relative shrink-0 ${
                  isFavorite ? 'bg-berry' : 'bg-slateMuted/30'
                }`}
              >
                <span
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                    isFavorite ? 'left-5' : 'left-0.5'
                  }`}
                />
              </span>
            </button>

            {error && (
              <div className="p-3 rounded-xl bg-berry-soft border border-berry/20 text-xs text-berry font-medium">
                {error}
              </div>
            )}
          </div>

          {/* Pied sticky */}
          <div className="px-5 sm:px-6 py-3.5 border-t border-gold/20 bg-alabaster/70 flex items-center justify-end gap-2.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-medium text-slateMuted hover:text-charcoal hover:bg-white transition-colors"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 sm:flex-none px-5 py-2.5 min-h-[44px] rounded-xl bg-pine hover:bg-pine-light disabled:opacity-60 text-white text-sm font-medium shadow-sm transition-colors"
            >
              {saving
                ? 'Enregistrement...'
                : initialGift
                  ? 'Enregistrer'
                  : 'Ajouter à la liste'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
