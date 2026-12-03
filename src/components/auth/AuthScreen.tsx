import React, { useState } from 'react';
import {
  TreePine,
  Sparkles,
  Lock,
  KeyRound,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Smartphone,
  Eye,
  EyeOff,
  RefreshCw,
  User,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getCoupleDisplayName, getCoupleInitials, getMemberFirstName } from '../../lib/format';
import type { LoginCoupleOption, MemberRole } from '../../types/database';

export const AuthScreen: React.FC = () => {
  const {
    loginCouples,
    loginError,
    inviteCode,
    activateCouple,
    loginCouple,
    refreshLoginCouples,
  } = useApp();

  const [selectedCouple, setSelectedCouple] = useState<LoginCoupleOption | null>(null);
  const [selectedRole, setSelectedRole] = useState<MemberRole | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const familyName = loginCouples[0]?.family_name ?? 'Noël en Famille';
  const isIndividualFamily =
    loginCouples.length > 0 && loginCouples.every((c) => !c.partner_2_name);

  const isSoloSelected = Boolean(selectedCouple && !selectedCouple.partner_2_name);
  const activeRoleHasPassword =
    selectedCouple && selectedRole
      ? selectedRole === 'partner_1'
        ? selectedCouple.partner_1_has_password
        : selectedCouple.partner_2_has_password
      : false;
  const activeMemberName =
    selectedCouple && selectedRole ? getMemberFirstName(selectedCouple, selectedRole) : '';

  const handleSelectCouple = (couple: LoginCoupleOption) => {
    setSelectedCouple(couple);
    // En mode individuel (sans partenaire 2), on passe directement au mot de passe
    setSelectedRole(couple.partner_2_name ? null : 'partner_1');
    setPassword('');
    setConfirmPassword('');
    setNickname(couple.nickname ?? '');
    setShowPassword(false);
    setError(null);
  };

  const handleSelectRole = (role: MemberRole) => {
    setSelectedRole(role);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCouple || !selectedRole) return;
    setError(null);

    if (!activeRoleHasPassword) {
      if (password.trim().length < 4) {
        setError('Choisissez un mot de passe d’au moins 4 caractères.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Les deux mots de passe ne correspondent pas.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (activeRoleHasPassword) {
        await loginCouple(selectedCouple.id, password, selectedRole);
      } else {
        await activateCouple(selectedCouple.id, password, selectedRole, nickname);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-alabaster flex flex-col justify-center py-6 sm:py-10 px-4 sm:px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="max-w-md w-full mx-auto">
        {/* En-tête festif minimaliste */}
        <div className="text-center mb-6 sm:mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-pine text-alabaster shadow-md mb-3 sm:mb-4">
            <TreePine className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-widest text-gold mb-1">
            {familyName}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-pine tracking-tight">
            Noël en Famille
          </h1>
          <p className="mt-1.5 text-sm text-slateMuted max-w-sm mx-auto leading-relaxed">
            {isIndividualFamily
              ? 'Sélectionnez votre prénom pour accéder aux listes de cadeaux secrètes.'
              : 'Sélectionnez votre couple puis votre prénom pour accéder aux listes secrètes.'}
          </p>
        </div>

        {/* Étape 1 : Choix du couple / membre */}
        {!selectedCouple && (
          <div className="card-surface p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-gold" />
                <h2 className="font-sans text-sm font-semibold text-charcoal">
                  Qui êtes-vous ?
                </h2>
              </div>
              <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-full bg-alabaster text-slateMuted border border-gold/25">
                {inviteCode}
              </span>
            </div>

            {loginError ? (
              <div className="p-4 rounded-xl bg-berry-soft border border-berry/20 text-xs text-berry space-y-3">
                <p className="font-medium leading-relaxed">{loginError}</p>
                <button
                  type="button"
                  onClick={() => void refreshLoginCouples()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-berry text-white font-medium"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Réessayer</span>
                </button>
              </div>
            ) : loginCouples.length === 0 ? (
              <div className="p-6 text-center text-sm text-slateMuted">
                Aucun profil trouvé pour ce foyer.
              </div>
            ) : (
              <div className="space-y-2.5">
                {loginCouples.map((couple) => {
                  const displayName = getCoupleDisplayName(couple);
                  const hasNickname = Boolean(couple.nickname?.trim());
                  const allActivated = couple.partner_2_name
                    ? couple.partner_1_has_password && couple.partner_2_has_password
                    : couple.partner_1_has_password;

                  return (
                    <button
                      key={couple.id}
                      type="button"
                      onClick={() => handleSelectCouple(couple)}
                      className="w-full group flex items-center gap-3.5 p-3.5 min-h-[68px] rounded-2xl border border-gold/25 bg-alabaster/60 hover:bg-pine-soft/70 hover:border-pine/35 active:scale-[0.99] text-left transition-all"
                    >
                      <span
                        className="w-11 h-11 rounded-2xl text-white text-xs font-semibold flex items-center justify-center shrink-0 shadow-sm"
                        style={{ backgroundColor: couple.avatar_color }}
                      >
                        {getCoupleInitials(couple)}
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="font-serif text-base font-semibold text-pine truncate">
                          {displayName}
                        </p>
                        {hasNickname && (
                          <p className="text-[11px] text-slateMuted truncate">
                            {couple.couple_name}
                          </p>
                        )}
                        <div className="mt-1">
                          {allActivated ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slateMuted">
                              <Lock className="w-3 h-3 text-pine" />
                              Protégé par mot de passe
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gold">
                              <KeyRound className="w-3 h-3" />
                              {couple.partner_2_name && couple.has_password
                                ? '1 partenaire activé · 1 à activer'
                                : 'Première connexion · À activer'}
                            </span>
                          )}
                        </div>
                      </div>

                      <ArrowRight className="w-4 h-4 text-slateMuted group-hover:text-pine group-hover:translate-x-0.5 transition-all shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-5 pt-4 border-t border-gold/20 flex items-center gap-2 text-xs text-slateMuted">
              <Smartphone className="w-4 h-4 text-pine shrink-0" />
              <span>
                Une fois connecté, votre téléphone retient automatiquement votre session.
              </span>
            </div>
          </div>
        )}

        {/* Étape 2 (Couples uniquement) : Qui tient le téléphone ? */}
        {selectedCouple && selectedCouple.partner_2_name && !selectedRole && (
          <div className="card-surface p-5 sm:p-6">
            <button
              type="button"
              onClick={() => {
                setSelectedCouple(null);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slateMuted hover:text-pine mb-4 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Changer de couple</span>
            </button>

            <div className="flex items-center gap-3.5 mb-4">
              <span
                className="w-12 h-12 rounded-2xl text-white text-sm font-semibold flex items-center justify-center shrink-0 shadow-sm"
                style={{ backgroundColor: selectedCouple.avatar_color }}
              >
                {getCoupleInitials(selectedCouple)}
              </span>
              <div className="min-w-0">
                <h2 className="font-serif text-xl font-semibold text-pine truncate">
                  {getCoupleDisplayName(selectedCouple)}
                </h2>
                <p className="text-xs text-slateMuted">Qui utilise ce téléphone ?</p>
              </div>
            </div>

            <div className="mb-4 p-3 rounded-xl bg-pine-soft/70 border border-pine/15 text-xs text-pine leading-relaxed">
              Chacun dispose de son propre mot de passe : vous agissez <strong>en couple</strong>{' '}
              pour le reste de la famille, tout en pouvant réserver secrètement des cadeaux
              individuels pour votre partenaire !
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  {
                    role: 'partner_1' as const,
                    name: selectedCouple.partner_1_name,
                    hasPwd: selectedCouple.partner_1_has_password,
                  },
                  {
                    role: 'partner_2' as const,
                    name: selectedCouple.partner_2_name,
                    hasPwd: selectedCouple.partner_2_has_password,
                  },
                ] as const
              ).map((member) => (
                <button
                  key={member.role}
                  type="button"
                  onClick={() => handleSelectRole(member.role)}
                  className="group p-4 rounded-2xl border border-gold/30 bg-alabaster/60 hover:bg-pine-soft/70 hover:border-pine/40 active:scale-[0.99] text-left transition-all flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-9 h-9 rounded-xl bg-white border border-gold/30 text-pine flex items-center justify-center">
                      <User className="w-4 h-4" />
                    </span>
                    <ArrowRight className="w-4 h-4 text-slateMuted group-hover:text-pine group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <div>
                    <p className="font-serif text-lg font-semibold text-pine">{member.name}</p>
                    <p className="text-[11px] mt-0.5 flex items-center gap-1 text-slateMuted">
                      {member.hasPwd ? (
                        <>
                          <Lock className="w-3 h-3 text-pine" />
                          Mot de passe créé
                        </>
                      ) : (
                        <span className="text-gold font-semibold inline-flex items-center gap-1">
                          <KeyRound className="w-3 h-3" />À activer
                        </span>
                      )}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Étape 3 : Activation ou Connexion par mot de passe personnel */}
        {selectedCouple && selectedRole && (
          <div className="card-surface p-5 sm:p-6">
            <button
              type="button"
              onClick={() => {
                if (isSoloSelected) {
                  setSelectedCouple(null);
                  setSelectedRole(null);
                } else {
                  setSelectedRole(null);
                }
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slateMuted hover:text-pine mb-4 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isSoloSelected ? 'Changer de prénom' : 'Changer de partenaire'}</span>
            </button>

            <div className="flex items-center gap-3.5 mb-5">
              <span
                className="w-12 h-12 rounded-2xl text-white text-sm font-semibold flex items-center justify-center shrink-0 shadow-sm"
                style={{ backgroundColor: selectedCouple.avatar_color }}
              >
                {activeMemberName.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <h2 className="font-serif text-xl font-semibold text-pine truncate">
                  {activeMemberName}
                </h2>
                <p className="text-xs text-slateMuted truncate">
                  {!isSoloSelected ? `${getCoupleDisplayName(selectedCouple)} · ` : ''}
                  {activeRoleHasPassword
                    ? 'Entrez votre mot de passe'
                    : 'Première connexion · Créez votre mot de passe'}
                </p>
              </div>
            </div>

            {!activeRoleHasPassword ? (
              <div className="mb-4 p-3 rounded-xl bg-pine-soft/70 border border-pine/15 text-xs text-pine leading-relaxed">
                {isSoloSelected
                  ? 'Choisissez un mot de passe personnel (min. 4 caractères) pour protéger votre liste.'
                  : 'Choisissez votre mot de passe personnel (gardez-le secret !). Votre partenaire choisira le sien sur son téléphone pour garder vos cadeaux mutuels 100 % secrets.'}
              </div>
            ) : (
              <div className="mb-4 p-3 rounded-xl bg-gold-soft/80 border border-gold/30 text-xs text-charcoal/85 leading-relaxed">
                Saisissez votre mot de passe personnel pour retrouver vos listes sur cet appareil.
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {!activeRoleHasPassword && !selectedCouple.nickname && (
                <div>
                  <label className="block text-xs font-medium text-charcoal mb-1.5">
                    {isSoloSelected ? 'Surnom' : 'Surnom du couple'}{' '}
                    <span className="text-slateMuted font-normal">(optionnel, modifiable ensuite)</span>
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder={
                      isSoloSelected
                        ? `Ex : Lutin en chef, ou laisser « ${selectedCouple.couple_name} »`
                        : `Ex : Team Raclette, ou laisser « ${selectedCouple.couple_name} »`
                    }
                    className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-gold/30 bg-alabaster/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-charcoal mb-1.5">
                  {activeRoleHasPassword
                    ? 'Votre mot de passe'
                    : 'Créer votre mot de passe personnel (min. 4 caractères)'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slateMuted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoFocus
                    minLength={activeRoleHasPassword ? 1 : 4}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-11 py-2.5 text-base sm:text-sm rounded-xl border border-gold/30 bg-alabaster/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Masquer' : 'Afficher'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slateMuted hover:text-charcoal"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {!activeRoleHasPassword && (
                <div>
                  <label className="block text-xs font-medium text-charcoal mb-1.5">
                    Confirmer le mot de passe
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slateMuted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={4}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-gold/30 bg-alabaster/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                    />
                  </div>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-berry-soft border border-berry/20 text-xs text-berry font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-pine hover:bg-pine-light active:scale-[0.99] disabled:opacity-60 text-white text-sm font-medium shadow-sm transition-all"
              >
                <span>
                  {submitting
                    ? 'Connexion...'
                    : activeRoleHasPassword
                      ? 'Se connecter'
                      : 'Activer et accéder aux listes'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

        <div className="mt-5 flex items-center justify-center gap-2 text-xs text-slateMuted">
          <ShieldCheck className="w-4 h-4 text-pine shrink-0" />
          <span>Mot de passe chiffré · Réservations 100 % anti-spoiler.</span>
        </div>
      </div>
    </div>
  );
};
