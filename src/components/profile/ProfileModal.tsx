import React, { useEffect, useState } from 'react';
import { X, Sparkles, Check, Copy, Share2, Lock, ChevronDown } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getCoupleInitials } from '../../lib/format';

const FESTIVE_COLORS = [
  { label: 'Vert Sapin', hex: '#1B4332' },
  { label: 'Rouge Baie', hex: '#9B2226' },
  { label: 'Caramel Doré', hex: '#8C5A2B' },
  { label: 'Forêt d’Hiver', hex: '#2D6A4F' },
  { label: 'Prune', hex: '#6D2E46' },
  { label: 'Ardoise', hex: '#334155' },
];

export const ProfileModal: React.FC = () => {
  const {
    currentCouple,
    family,
    profileModalOpen,
    setProfileModalOpen,
    updateProfile,
    changePassword,
    showToast,
  } = useApp();

  const [nickname, setNickname] = useState('');
  const [avatarColor, setAvatarColor] = useState('#1B4332');
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const [passwordSectionOpen, setPasswordSectionOpen] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    if (!profileModalOpen || !currentCouple) return;
    setNickname(currentCouple.nickname ?? '');
    setAvatarColor(currentCouple.avatar_color || '#1B4332');
    setCopied(false);
    setPasswordSectionOpen(false);
    setCurrentPwd('');
    setNewPwd('');
    setConfirmPwd('');
    setPwdError(null);
  }, [profileModalOpen, currentCouple]);

  if (!profileModalOpen || !currentCouple) return null;

  const isSolo = !currentCouple.partner_2_name;

  const inviteUrl = `${window.location.origin}/?famille=${encodeURIComponent(
    family?.invite_code ?? 'NOEL-BULTEL-2026'
  )}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      showToast('Lien du foyer copié ! Partagez-le sur WhatsApp ou par SMS.', 'info');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      showToast('Impossible de copier automatiquement le lien.', 'error');
    }
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({ nickname, avatar_color: avatarColor });
      setProfileModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitPassword = async () => {
    setPwdError(null);
    if (newPwd.trim().length < 4) {
      setPwdError('Le nouveau mot de passe doit contenir au moins 4 caractères.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdError('Les deux nouveaux mots de passe ne correspondent pas.');
      return;
    }
    setSavingPwd(true);
    try {
      await changePassword(currentPwd, newPwd);
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
      setPasswordSectionOpen(false);
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : 'Impossible de changer le mot de passe.');
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-charcoal/45 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-gold/30 shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col">
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-alabaster/70">
          <span className="w-10 h-1 rounded-full bg-gold/45" />
        </div>

        <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 border-b border-gold/20 bg-alabaster/70 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-gold" />
            <h2
              id="profile-modal-title"
              className="font-serif text-lg sm:text-xl font-semibold text-pine"
            >
              {isSolo ? 'Mon profil' : 'Profil du couple'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setProfileModalOpen(false)}
            aria-label="Fermer"
            className="p-2 rounded-xl text-slateMuted hover:text-charcoal hover:bg-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmitProfile} className="flex flex-col min-h-0 flex-1">
          <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
            {/* Aperçu */}
            <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-alabaster border border-gold/25">
              <span
                className="w-12 h-12 rounded-2xl text-white text-sm font-semibold flex items-center justify-center shadow-sm shrink-0 transition-colors"
                style={{ backgroundColor: avatarColor }}
              >
                {getCoupleInitials(currentCouple)}
              </span>
              <div className="min-w-0">
                <p className="font-serif text-lg font-semibold text-pine truncate">
                  {nickname.trim() || currentCouple.couple_name}
                </p>
                <p className="text-xs text-slateMuted truncate">{currentCouple.couple_name}</p>
              </div>
            </div>

            {/* Surnom */}
            <div>
              <label className="block text-xs font-medium text-charcoal mb-1.5">
                {isSolo ? 'Surnom' : 'Surnom du couple'}{' '}
                <span className="text-slateMuted font-normal">(optionnel)</span>
              </label>
              <input
                type="text"
                maxLength={40}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Ex : Team Raclette, Les Lutins..."
                className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-gold/30 bg-alabaster/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
              />
              <p className="text-[11px] text-slateMuted mt-1">
                Laissez vide pour afficher simplement « {currentCouple.couple_name} ».
              </p>
            </div>

            {/* Couleur du médaillon */}
            <div>
              <label className="block text-xs font-medium text-charcoal mb-2">
                Couleur de votre médaillon
              </label>
              <div className="grid grid-cols-6 gap-2.5">
                {FESTIVE_COLORS.map((c) => {
                  const selected = avatarColor.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.label}
                      aria-label={c.label}
                      onClick={() => setAvatarColor(c.hex)}
                      className={`h-10 rounded-xl flex items-center justify-center transition-transform ${
                        selected ? 'ring-2 ring-offset-2 ring-pine scale-105' : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    >
                      {selected && <Check className="w-4 h-4 text-white stroke-[3]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Changement de mot de passe du couple */}
            <div className="rounded-2xl border border-gold/25 bg-alabaster/50 overflow-hidden">
              <button
                type="button"
                onClick={() => setPasswordSectionOpen((o) => !o)}
                className="w-full px-4 py-3 flex items-center justify-between text-left text-xs font-semibold text-charcoal hover:bg-alabaster transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-pine" />
                  {isSolo ? 'Changer mon mot de passe' : 'Changer le mot de passe du couple'}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slateMuted transition-transform ${
                    passwordSectionOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {passwordSectionOpen && (
                <div className="px-4 pb-4 pt-1 space-y-2.5 border-t border-gold/20">
                  <input
                    type="password"
                    value={currentPwd}
                    onChange={(e) => setCurrentPwd(e.target.value)}
                    placeholder="Mot de passe actuel"
                    className="w-full px-3 py-2 text-base sm:text-sm rounded-xl border border-gold/30 bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                  />
                  <input
                    type="password"
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    placeholder="Nouveau mot de passe (min. 4 caractères)"
                    className="w-full px-3 py-2 text-base sm:text-sm rounded-xl border border-gold/30 bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                  />
                  <input
                    type="password"
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                    placeholder="Confirmer le nouveau mot de passe"
                    className="w-full px-3 py-2 text-base sm:text-sm rounded-xl border border-gold/30 bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                  />
                  {pwdError && (
                    <p className="text-xs text-berry font-medium">{pwdError}</p>
                  )}
                  <button
                    type="button"
                    disabled={savingPwd || !currentPwd || !newPwd}
                    onClick={() => void handleSubmitPassword()}
                    className="w-full py-2 rounded-xl bg-charcoal hover:bg-pine disabled:opacity-50 text-white text-xs font-medium transition-colors"
                  >
                    {savingPwd ? 'Mise à jour...' : 'Mettre à jour le mot de passe'}
                  </button>
                </div>
              )}
            </div>

            {/* Lien du foyer à partager */}
            <div className="p-3.5 rounded-2xl bg-pine-soft/50 border border-pine/15 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-pine">
                <Share2 className="w-3.5 h-3.5" />
                <span>Lien du foyer à partager à la famille</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={inviteUrl}
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono rounded-lg bg-white border border-gold/30 text-charcoal"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyInvite()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-pine text-white text-xs font-medium hover:bg-pine-light shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copié' : 'Copier'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="px-5 sm:px-6 py-3.5 border-t border-gold/20 bg-alabaster/70 flex items-center justify-end gap-2.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] shrink-0">
            <button
              type="button"
              onClick={() => setProfileModalOpen(false)}
              className="flex-1 sm:flex-none px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-medium text-slateMuted hover:text-charcoal hover:bg-white transition-colors"
            >
              Fermer
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 sm:flex-none px-5 py-2.5 min-h-[44px] rounded-xl bg-pine hover:bg-pine-light disabled:opacity-60 text-white text-sm font-medium shadow-sm transition-colors"
            >
              {saving ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
