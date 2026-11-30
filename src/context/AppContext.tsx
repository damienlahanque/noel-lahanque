import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_FAMILY_CODE } from '../data/seedData';
import { getCoupleDisplayName } from '../lib/format';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import { wishlistService } from '../services/wishlistService';
import type {
  Couple,
  CoupleSummary,
  Family,
  LoginCoupleOption,
  ShoppingListItem,
  ToastMessage,
  UpdateProfileInput,
} from '../types/database';

export type AppView =
  | { type: 'dashboard' }
  | { type: 'my-wishlist' }
  | { type: 'couple-wishlist'; coupleId: string }
  | { type: 'shopping-list' };

const SESSION_TOKEN_PREFIX = 'noel_session_token_v2_';

function getSessionTokenKey(code: string): string {
  return `${SESSION_TOKEN_PREFIX}${code}`;
}

function readInviteCodeFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('famille')?.trim();
    if (fromUrl) return fromUrl;
  } catch {
    // ignore
  }
  return DEFAULT_FAMILY_CODE;
}

interface AppContextValue {
  isLiveMode: boolean;
  isLoadingAuth: boolean;
  inviteCode: string;
  currentCouple: Couple | null;
  family: Family | null;
  couples: CoupleSummary[];
  loginCouples: LoginCoupleOption[];
  loginError: string | null;
  shoppingList: ShoppingListItem[];
  view: AppView;
  dataVersion: number;
  toasts: ToastMessage[];
  profileModalOpen: boolean;
  setProfileModalOpen: (open: boolean) => void;
  navigate: (next: AppView) => void;
  refreshFamilyData: () => Promise<void>;
  refreshLoginCouples: () => Promise<void>;
  activateCouple: (coupleId: string, password: string, nickname?: string) => Promise<void>;
  loginCouple: (coupleId: string, password: string) => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  showToast: (message: string, variant?: ToastMessage['variant']) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isLiveMode = isSupabaseConfigured;
  const [inviteCode] = useState<string>(() => readInviteCodeFromUrl());

  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [currentCouple, setCurrentCouple] = useState<Couple | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [couples, setCouples] = useState<CoupleSummary[]>([]);
  const [loginCouples, setLoginCouples] = useState<LoginCoupleOption[]>([]);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [shoppingList, setShoppingList] = useState<ShoppingListItem[]>([]);
  const [view, setView] = useState<AppView>({ type: 'dashboard' });
  const [dataVersion, setDataVersion] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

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

  const refreshLoginCouples = useCallback(async () => {
    try {
      setLoginError(null);
      const list = await wishlistService.listCouplesForLogin(inviteCode);
      setLoginCouples(list);
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Impossible de charger les couples.');
    }
  }, [inviteCode]);

  const refreshFamilyData = useCallback(async () => {
    if (!currentCouple) return;
    await loadFamilyDataForCouple(currentCouple.id);
  }, [currentCouple, loadFamilyDataForCouple]);

  // Restauration automatique de session sur téléphone / ordinateur
  useEffect(() => {
    let active = true;
    const tokenKey = getSessionTokenKey(inviteCode);

    async function init() {
      try {
        const savedToken = localStorage.getItem(tokenKey);
        if (savedToken) {
          const restored = await wishlistService.restoreSession(savedToken);
          if (active && restored) {
            setCurrentCouple(restored);
            await loadFamilyDataForCouple(restored.id);
            return;
          }
          localStorage.removeItem(tokenKey);
        }

        if (active) {
          await refreshLoginCouples();
        }
      } catch (err) {
        console.error(err);
        if (active) {
          await refreshLoginCouples();
        }
      } finally {
        if (active) setIsLoadingAuth(false);
      }
    }

    void init();

    return () => {
      active = false;
    };
  }, [inviteCode, loadFamilyDataForCouple, refreshLoginCouples]);

  // Synchronisation temps réel (Supabase Realtime ou cross-tab localStorage)
  useEffect(() => {
    if (!currentCouple) return;

    const sb = getSupabaseClient();
    if (isLiveMode && sb) {
      const channel = sb
        .channel('wishlist-realtime')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'gifts' }, () => {
          void loadFamilyDataForCouple(currentCouple.id);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'reservations' }, () => {
          void loadFamilyDataForCouple(currentCouple.id);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'couples' }, () => {
          void loadFamilyDataForCouple(currentCouple.id);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'gift_comments' }, () => {
          setDataVersion((v) => v + 1);
        })
        .subscribe();

      return () => {
        void sb.removeChannel(channel);
      };
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === 'noel_en_famille_db_v2') {
        void loadFamilyDataForCouple(currentCouple.id);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [currentCouple, isLiveMode, loadFamilyDataForCouple]);

  const activateCouple = useCallback(
    async (coupleId: string, password: string, nickname?: string) => {
      const { token, couple } = await wishlistService.activateCouplePassword(
        coupleId,
        password,
        nickname
      );
      localStorage.setItem(getSessionTokenKey(inviteCode), token);
      setCurrentCouple(couple);
      await loadFamilyDataForCouple(couple.id);
      setView({ type: 'dashboard' });
      showToast(`Bienvenue ${getCoupleDisplayName(couple)} ! Mot de passe enregistré.`);
    },
    [inviteCode, loadFamilyDataForCouple, showToast]
  );

  const loginCouple = useCallback(
    async (coupleId: string, password: string) => {
      const { token, couple } = await wishlistService.loginCoupleWithPassword(coupleId, password);
      localStorage.setItem(getSessionTokenKey(inviteCode), token);
      setCurrentCouple(couple);
      await loadFamilyDataForCouple(couple.id);
      setView({ type: 'dashboard' });
      showToast(`Bon retour ${getCoupleDisplayName(couple)} !`);
    },
    [inviteCode, loadFamilyDataForCouple, showToast]
  );

  const updateProfile = useCallback(
    async (input: UpdateProfileInput) => {
      if (!currentCouple) return;
      const updated = await wishlistService.updateCoupleProfile(currentCouple.id, input);
      setCurrentCouple(updated);
      await loadFamilyDataForCouple(updated.id);
      showToast('Profil mis à jour !');
    },
    [currentCouple, loadFamilyDataForCouple, showToast]
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!currentCouple) return;
      await wishlistService.changeCouplePassword(currentCouple.id, currentPassword, newPassword);
      showToast('Mot de passe du couple mis à jour !');
    },
    [currentCouple, showToast]
  );

  const logout = useCallback(async () => {
    await wishlistService.logoutSession();
    localStorage.removeItem(getSessionTokenKey(inviteCode));
    setCurrentCouple(null);
    setFamily(null);
    setCouples([]);
    setShoppingList([]);
    setProfileModalOpen(false);
    setView({ type: 'dashboard' });
    await refreshLoginCouples();
  }, [inviteCode, refreshLoginCouples]);

  return (
    <AppContext.Provider
      value={{
        isLiveMode,
        isLoadingAuth,
        inviteCode,
        currentCouple,
        family,
        couples,
        loginCouples,
        loginError,
        shoppingList,
        view,
        dataVersion,
        toasts,
        profileModalOpen,
        setProfileModalOpen,
        navigate,
        refreshFamilyData,
        refreshLoginCouples,
        activateCouple,
        loginCouple,
        updateProfile,
        changePassword,
        logout,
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
