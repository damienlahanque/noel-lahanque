import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { wishlistService } from '../services/wishlistService';
import type {
  Couple,
  CoupleSummary,
  CreateCoupleInput,
  Family,
  ShoppingListItem,
  ToastMessage,
} from '../types/database';

export type AppView =
  | { type: 'dashboard' }
  | { type: 'my-wishlist' }
  | { type: 'couple-wishlist'; coupleId: string }
  | { type: 'shopping-list' };

const DEMO_SESSION_KEY = 'noel_en_famille_demo_couple_id';

interface AppContextValue {
  isLiveMode: boolean;
  isLoadingAuth: boolean;
  currentCouple: Couple | null;
  family: Family | null;
  couples: CoupleSummary[];
  demoCouples: Couple[];
  shoppingList: ShoppingListItem[];
  view: AppView;
  dataVersion: number;
  toasts: ToastMessage[];
  navigate: (next: AppView) => void;
  refreshFamilyData: () => Promise<void>;
  loginAsDemoCouple: (coupleId: string) => Promise<void>;
  loginWithEmailPassword: (email: string, password: string) => Promise<void>;
  loginWithMagicLink: (email: string) => Promise<void>;
  registerCouple: (input: CreateCoupleInput) => Promise<void>;
  logout: () => Promise<void>;
  resetDemoData: () => Promise<void>;
  showToast: (message: string, variant?: ToastMessage['variant']) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isLiveMode = isSupabaseConfigured && supabase !== null;

  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [currentCouple, setCurrentCouple] = useState<Couple | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [couples, setCouples] = useState<CoupleSummary[]>([]);
  const [demoCouples, setDemoCouples] = useState<Couple[]>([]);
  const [shoppingList, setShoppingList] = useState<ShoppingListItem[]>([]);
  const [view, setView] = useState<AppView>({ type: 'dashboard' });
  const [dataVersion, setDataVersion] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = useCallback((message: string, variant: ToastMessage['variant'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, variant }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const navigate = useCallback(
    (next: AppView) => {
      if (next.type === 'couple-wishlist' && currentCouple && next.coupleId === currentCouple.id) {
        setView({ type: 'my-wishlist' });
      } else {
        setView(next);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [currentCouple]
  );

  const loadFamilyDataForCouple = useCallback(async (coupleId: string) => {
    const [familyBundle, myShopping] = await Promise.all([
      wishlistService.getFamilyAndCouples(coupleId),
      wishlistService.getMyShoppingList(coupleId),
    ]);
    setFamily(familyBundle.family);
    setCouples(familyBundle.couples);
    setShoppingList(myShopping);
    setDataVersion((v) => v + 1);
  }, []);

  const refreshFamilyData = useCallback(async () => {
    if (!currentCouple) return;
    await loadFamilyDataForCouple(currentCouple.id);
    if (!isLiveMode) {
      const allDemo = await wishlistService.listDemoCouples();
      setDemoCouples(allDemo);
    }
  }, [currentCouple, isLiveMode, loadFamilyDataForCouple]);

  // Initialisation de session (Supabase Auth ou Mode Démo local)
  useEffect(() => {
    let active = true;

    async function init() {
      try {
        if (isLiveMode && supabase) {
          const {
            data: { session },
          } = await supabase.auth.getSession();

          if (session?.user) {
            const { data: coupleRow } = await supabase
              .from('couples')
              .select('*')
              .eq('auth_user_id', session.user.id)
              .maybeSingle();

            if (active && coupleRow) {
              setCurrentCouple(coupleRow as Couple);
              await loadFamilyDataForCouple(coupleRow.id);
            }
          }
        } else {
          const allDemo = await wishlistService.listDemoCouples();
          if (!active) return;
          setDemoCouples(allDemo);

          const savedId = localStorage.getItem(DEMO_SESSION_KEY);
          const matched = savedId ? allDemo.find((c) => c.id === savedId) : null;
          if (matched) {
            setCurrentCouple(matched);
            await loadFamilyDataForCouple(matched.id);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (active) setIsLoadingAuth(false);
      }
    }

    init();

    if (isLiveMode && supabase) {
      const sb = supabase;
      const {
        data: { subscription },
      } = sb.auth.onAuthStateChange(async (_event, session) => {
        if (!session?.user) {
          setCurrentCouple(null);
          setFamily(null);
          setCouples([]);
          setShoppingList([]);
          return;
        }
        const { data: coupleRow } = await sb
          .from('couples')
          .select('*')
          .eq('auth_user_id', session.user.id)
          .maybeSingle();

        if (coupleRow) {
          setCurrentCouple(coupleRow as Couple);
          await loadFamilyDataForCouple(coupleRow.id);
        }
      });

      return () => {
        active = false;
        subscription.unsubscribe();
      };
    }

    return () => {
      active = false;
    };
  }, [isLiveMode, loadFamilyDataForCouple]);

  // Synchronisation temps réel (Supabase Realtime ou cross-tab localStorage en mode démo)
  useEffect(() => {
    if (!currentCouple) return;

    if (isLiveMode && supabase) {
      const sb = supabase;
      const channel = sb
        .channel('wishlist-realtime')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'gifts' },
          () => {
            void loadFamilyDataForCouple(currentCouple.id);
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'reservations' },
          () => {
            void loadFamilyDataForCouple(currentCouple.id);
          }
        )
        .subscribe();

      return () => {
        void sb.removeChannel(channel);
      };
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === 'noel_en_famille_db_v1') {
        void loadFamilyDataForCouple(currentCouple.id);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [currentCouple, isLiveMode, loadFamilyDataForCouple]);

  const loginAsDemoCouple = useCallback(
    async (coupleId: string) => {
      const allDemo = await wishlistService.listDemoCouples();
      const target = allDemo.find((c) => c.id === coupleId);
      if (!target) throw new Error('Foyer introuvable.');
      localStorage.setItem(DEMO_SESSION_KEY, target.id);
      setDemoCouples(allDemo);
      setCurrentCouple(target);
      await loadFamilyDataForCouple(target.id);
      setView({ type: 'dashboard' });
      showToast(`Connecté en tant que ${target.couple_name}`, 'info');
    },
    [loadFamilyDataForCouple, showToast]
  );

  const loginWithEmailPassword = useCallback(
    async (email: string, password: string) => {
      if (!isLiveMode || !supabase) {
        const allDemo = await wishlistService.listDemoCouples();
        const found = allDemo.find((c) => c.email.toLowerCase() === email.trim().toLowerCase());
        if (!found) {
          throw new Error(
            'Aucun foyer trouvé avec cet e-mail en mode démo. Sélectionnez un couple ci-dessous ou créez votre foyer.'
          );
        }
        await loginAsDemoCouple(found.id);
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw new Error('E-mail ou mot de passe incorrect.');
      setView({ type: 'dashboard' });
      showToast('Bon retour dans votre espace familial !');
    },
    [isLiveMode, loginAsDemoCouple, showToast]
  );

  const loginWithMagicLink = useCallback(
    async (email: string) => {
      if (!isLiveMode || !supabase) {
        throw new Error(
          'Les liens magiques nécessitent Supabase. En mode démo, cliquez directement sur un couple ou connectez-vous par e-mail.'
        );
      }
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) throw new Error("Impossible d'envoyer le lien de connexion.");
      showToast('Lien magique envoyé ! Vérifiez votre boîte de réception.', 'info');
    },
    [isLiveMode, showToast]
  );

  const registerCouple = useCallback(
    async (input: CreateCoupleInput) => {
      if (!isLiveMode || !supabase) {
        const created = await wishlistService.createDemoCouple(input);
        await loginAsDemoCouple(created.id);
        showToast(`Bienvenue ${created.couple_name} ! Votre espace est prêt.`);
        return;
      }

      if (!input.password || input.password.length < 6) {
        throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
      }

      const { data: authData, error: signUpError } = await supabase.auth.signUp({
        email: input.email.trim(),
        password: input.password,
      });
      if (signUpError || !authData.user) {
        throw new Error(signUpError?.message ?? 'Impossible de créer le compte.');
      }

      const inviteCode = input.invite_code?.trim() || 'NOEL-BULTEL-2026';
      const { data: familyId, error: famError } = await supabase.rpc(
        'resolve_family_by_invite_code',
        { p_invite_code: inviteCode }
      );

      if (famError || !familyId) {
        throw new Error("Code d'invitation familial introuvable.");
      }

      const { data: coupleRow, error: coupleError } = await supabase
        .from('couples')
        .insert({
          family_id: familyId as string,
          auth_user_id: authData.user.id,
          couple_name: input.couple_name.trim(),
          partner_1_name: input.partner_1_name.trim(),
          partner_2_name: input.partner_2_name?.trim() || null,
          email: input.email.trim().toLowerCase(),
        })
        .select('*')
        .single();

      if (coupleError || !coupleRow) {
        throw new Error('Compte créé, mais impossible de rattacher le foyer.');
      }

      setCurrentCouple(coupleRow as Couple);
      await loadFamilyDataForCouple(coupleRow.id);
      setView({ type: 'dashboard' });
      showToast(`Bienvenue ${coupleRow.couple_name} !`);
    },
    [isLiveMode, loadFamilyDataForCouple, loginAsDemoCouple, showToast]
  );

  const logout = useCallback(async () => {
    if (isLiveMode && supabase) {
      await supabase.auth.signOut();
    } else {
      localStorage.removeItem(DEMO_SESSION_KEY);
    }
    setCurrentCouple(null);
    setFamily(null);
    setCouples([]);
    setShoppingList([]);
    setView({ type: 'dashboard' });
  }, [isLiveMode]);

  const resetDemoData = useCallback(async () => {
    wishlistService.resetDemoData();
    const allDemo = await wishlistService.listDemoCouples();
    setDemoCouples(allDemo);
    const fallback = allDemo[0];
    if (fallback) {
      localStorage.setItem(DEMO_SESSION_KEY, fallback.id);
      setCurrentCouple(fallback);
      await loadFamilyDataForCouple(fallback.id);
      setView({ type: 'dashboard' });
    }
    showToast('Données de démonstration réinitialisées.', 'info');
  }, [loadFamilyDataForCouple, showToast]);

  return (
    <AppContext.Provider
      value={{
        isLiveMode,
        isLoadingAuth,
        currentCouple,
        family,
        couples,
        demoCouples,
        shoppingList,
        view,
        dataVersion,
        toasts,
        navigate,
        refreshFamilyData,
        loginAsDemoCouple,
        loginWithEmailPassword,
        loginWithMagicLink,
        registerCouple,
        logout,
        resetDemoData,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp doit être utilisé dans un AppProvider.');
  return ctx;
}
