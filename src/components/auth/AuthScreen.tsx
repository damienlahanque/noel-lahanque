import React, { useState } from 'react';
import { TreePine, Sparkles, Mail, Lock, ArrowRight, UserPlus, ShieldCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getCoupleInitials } from '../../lib/format';

type AuthMode = 'login' | 'magic' | 'register';

export const AuthScreen: React.FC = () => {
  const {
    isLiveMode,
    demoCouples,
    loginAsDemoCouple,
    loginWithEmailPassword,
    loginWithMagicLink,
    registerCouple,
  } = useApp();

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [coupleName, setCoupleName] = useState('');
  const [partner1, setPartner1] = useState('');
  const [partner2, setPartner2] = useState('');
  const [inviteCode, setInviteCode] = useState('NOEL-BULTEL-2026');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await loginWithEmailPassword(email, password);
      } else if (mode === 'magic') {
        await loginWithMagicLink(email);
      } else {
        if (!partner1.trim()) {
          throw new Error('Veuillez renseigner au moins le premier prénom.');
        }
        const computedCoupleName =
          coupleName.trim() ||
          (partner2.trim() ? `${partner1.trim()} & ${partner2.trim()}` : partner1.trim());
        await registerCouple({
          couple_name: computedCoupleName,
          partner_1_name: partner1.trim(),
          partner_2_name: partner2.trim() || undefined,
          email,
          password,
          invite_code: inviteCode,
        });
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
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-pine tracking-tight">
            Noël en Famille
          </h1>
          <p className="mt-1.5 sm:mt-2 text-sm text-slateMuted max-w-sm mx-auto leading-relaxed">
            Partagez vos envies de cadeaux par couple et réservez en toute discrétion, sans jamais
            gâcher la surprise.
          </p>
        </div>

        {/* Accès rapide Démo (si Supabase n'est pas configuré) */}
        {!isLiveMode && demoCouples.length > 0 && (
          <div className="card-surface p-5 mb-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-gold" />
                <h2 className="font-sans text-sm font-semibold text-charcoal">
                  Accès rapide — Famille Bultel
                </h2>
              </div>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-gold-soft text-gold border border-gold/30">
                Mode démo
              </span>
            </div>
            <p className="text-xs text-slateMuted mb-3.5">
              Choisissez un foyer pour tester immédiatement l’application et vérifier le système
              anti-spoiler :
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {demoCouples.map((couple) => (
                <button
                  key={couple.id}
                  type="button"
                  onClick={() => void loginAsDemoCouple(couple.id)}
                  className="group flex items-center gap-3 p-3 min-h-[56px] rounded-xl border border-gold/25 bg-alabaster/60 hover:bg-pine-soft/70 hover:border-pine/30 active:scale-[0.99] text-left transition-all"
                >
                  <span
                    className="w-9 h-9 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0 shadow-sm"
                    style={{ backgroundColor: couple.avatar_color }}
                  >
                    {getCoupleInitials(couple)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-serif text-sm font-semibold text-pine truncate">
                      {couple.couple_name}
                    </p>
                    <p className="text-[11px] text-slateMuted truncate">
                      {couple.partner_2_name
                        ? `${couple.partner_1_name} & ${couple.partner_2_name}`
                        : couple.partner_1_name}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slateMuted group-hover:text-pine group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Carte Connexion / Inscription */}
        <div className="card-surface p-6">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-alabaster border border-gold/20 mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs sm:text-sm font-medium rounded-lg transition-all ${
                mode === 'login'
                  ? 'bg-white text-pine shadow-sm'
                  : 'text-slateMuted hover:text-charcoal'
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('magic');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs sm:text-sm font-medium rounded-lg transition-all ${
                mode === 'magic'
                  ? 'bg-white text-pine shadow-sm'
                  : 'text-slateMuted hover:text-charcoal'
              }`}
            >
              Lien magique
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs sm:text-sm font-medium rounded-lg transition-all ${
                mode === 'register'
                  ? 'bg-white text-pine shadow-sm'
                  : 'text-slateMuted hover:text-charcoal'
              }`}
            >
              Nouveau foyer
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-charcoal mb-1.5">
                      Prénom 1 *
                    </label>
                    <input
                      type="text"
                      required
                      value={partner1}
                      onChange={(e) => setPartner1(e.target.value)}
                      placeholder="Ex : Claire"
                      className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-gold/30 bg-alabaster/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-charcoal mb-1.5">
                      Prénom 2 <span className="text-slateMuted font-normal">(optionnel)</span>
                    </label>
                    <input
                      type="text"
                      value={partner2}
                      onChange={(e) => setPartner2(e.target.value)}
                      placeholder="Ex : Antoine"
                      className="w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-gold/30 bg-alabaster/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-charcoal mb-1.5">
                    Nom affiché du foyer{' '}
                    <span className="text-slateMuted font-normal">(optionnel)</span>
                  </label>
                  <input
                    type="text"
                    value={coupleName}
                    onChange={(e) => setCoupleName(e.target.value)}
                    placeholder={
                      partner1 && partner2
                        ? `${partner1} & ${partner2}`
                        : partner1 || 'Ex : Maman & Papa'
                    }
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gold/30 bg-alabaster/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-charcoal mb-1.5">
                Adresse e-mail du couple
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slateMuted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="camille.lucas@exemple.fr"
                  className="w-full pl-10 pr-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-gold/30 bg-alabaster/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                />
              </div>
            </div>

            {mode !== 'magic' && (
              <div>
                <label className="block text-xs font-medium text-charcoal mb-1.5">
                  Mot de passe
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slateMuted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required={isLiveMode}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-3.5 py-2.5 text-base sm:text-sm rounded-xl border border-gold/30 bg-alabaster/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                  />
                </div>
              </div>
            )}

            {mode === 'register' && isLiveMode && (
              <div>
                <label className="block text-xs font-medium text-charcoal mb-1.5">
                  Code d’invitation familial
                </label>
                <input
                  type="text"
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-gold/30 bg-alabaster/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pine/20 focus:border-pine"
                />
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
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-pine hover:bg-pine-light disabled:opacity-60 text-white text-sm font-medium shadow-sm transition-colors"
            >
              {mode === 'register' ? (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>{submitting ? 'Création...' : 'Créer notre espace couple'}</span>
                </>
              ) : mode === 'magic' ? (
                <>
                  <Mail className="w-4 h-4" />
                  <span>{submitting ? 'Envoi...' : 'Recevoir un lien de connexion'}</span>
                </>
              ) : (
                <>
                  <span>{submitting ? 'Connexion...' : 'Se connecter'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>

        <div className="mt-5 flex items-center justify-center gap-2 text-xs text-slateMuted">
          <ShieldCheck className="w-4 h-4 text-pine" />
          <span>Garanti 100 % anti-spoiler : vos réservations restent secrètes.</span>
        </div>
      </div>
    </div>
  );
};
