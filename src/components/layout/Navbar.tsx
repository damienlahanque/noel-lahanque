import React, { useState, useRef, useEffect } from 'react';
import {
  TreePine,
  Home,
  Gift,
  ShoppingBag,
  LogOut,
  ChevronDown,
  UserPen,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getCoupleDisplayName, getCoupleInitials } from '../../lib/format';

export const Navbar: React.FC = () => {
  const {
    currentCouple,
    currentMemberName,
    family,
    shoppingList,
    view,
    navigate,
    setProfileModalOpen,
    logout,
  } = useApp();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!currentCouple) return null;

  const displayName = getCoupleDisplayName(currentCouple);

  const navItems = [
    {
      id: 'dashboard' as const,
      label: 'Famille',
      icon: Home,
      active: view.type === 'dashboard' || view.type === 'couple-wishlist',
      onClick: () => navigate({ type: 'dashboard' }),
    },
    {
      id: 'my-wishlist' as const,
      label: 'Ma liste',
      icon: Gift,
      active: view.type === 'my-wishlist',
      onClick: () => navigate({ type: 'my-wishlist' }),
    },
    {
      id: 'shopping-list' as const,
      label: 'Mes réservations',
      icon: ShoppingBag,
      badge: shoppingList.length > 0 ? shoppingList.length : undefined,
      active: view.type === 'shopping-list',
      onClick: () => navigate({ type: 'shopping-list' }),
    },
  ];

  return (
    <header className="sticky top-0 z-40 bg-alabaster/95 backdrop-blur-md border-b border-gold/25 pt-[env(safe-area-inset-top)]">
      <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
        {/* Logo & Nom de famille */}
        <button
          type="button"
          onClick={() => navigate({ type: 'dashboard' })}
          className="flex items-center gap-2.5 text-left group focus:outline-none min-w-0"
        >
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-pine text-alabaster flex items-center justify-center shadow-sm group-hover:bg-pine-light transition-colors shrink-0">
            <TreePine className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="leading-tight min-w-0">
            <span className="block font-serif text-base sm:text-lg font-semibold text-pine tracking-tight truncate">
              Noël en Famille
            </span>
            {family && (
              <span className="block text-[11px] font-medium text-slateMuted truncate">
                {family.name}
              </span>
            )}
          </div>
        </button>

        {/* Navigation Desktop */}
        <nav className="hidden md:flex items-center gap-1 bg-white/80 p-1 rounded-full border border-gold/25">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                  item.active
                    ? 'bg-pine text-white shadow-sm'
                    : 'text-charcoal/80 hover:text-pine hover:bg-pine-soft/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className={`ml-0.5 text-xs px-1.5 py-0.5 rounded-full font-semibold ${
                      item.active ? 'bg-white/20 text-white' : 'bg-berry-soft text-berry'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Menu Couple connecté */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="flex items-center gap-2 pl-1.5 pr-2.5 sm:pr-3 py-1 rounded-full bg-white border border-gold/30 hover:border-gold/60 shadow-sm transition-all"
          >
            <span
              className="w-7 h-7 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0"
              style={{ backgroundColor: currentCouple.avatar_color }}
            >
              {getCoupleInitials(currentCouple)}
            </span>
            <span className="hidden sm:inline text-sm font-medium text-charcoal max-w-[150px] truncate">
              {currentCouple.partner_2_name ? currentMemberName : displayName}
            </span>
            <ChevronDown className="w-4 h-4 text-slateMuted" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-[min(17rem,calc(100vw-1.5rem))] bg-white rounded-2xl border border-gold/30 shadow-xl py-2 z-50">
              <div className="px-4 py-2.5 border-b border-gold/20">
                <p className="text-[11px] uppercase tracking-wider text-slateMuted font-medium">
                  Connecté en tant que
                </p>
                <p className="font-serif text-base font-semibold text-pine mt-0.5 truncate">
                  {currentCouple.partner_2_name ? currentMemberName : displayName}
                </p>
                {currentCouple.partner_2_name ? (
                  <p className="text-xs text-slateMuted truncate">{displayName}</p>
                ) : (
                  currentCouple.nickname && (
                    <p className="text-xs text-slateMuted truncate">{currentCouple.couple_name}</p>
                  )
                )}
              </div>

              <div className="pt-1.5 px-2 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setProfileModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm text-charcoal hover:text-pine hover:bg-pine-soft/60 transition-colors"
                >
                  <UserPen className="w-4 h-4 text-pine" />
                  <span>Personnaliser notre profil</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setMenuOpen(false);
                    await logout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm text-berry hover:bg-berry-soft transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Se déconnecter</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Navigation Mobile en haut (évite tout chevauchement avec le bas d'écran) */}
      <div className="md:hidden border-t border-gold/20 bg-alabaster/95 px-3 py-2">
        <nav aria-label="Navigation principale mobile" className="grid grid-cols-3 gap-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const mobileLabel = item.id === 'shopping-list' ? 'Mes achats' : item.label;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[40px] rounded-xl text-xs font-medium transition-all active:scale-[0.98] ${
                  item.active
                    ? 'bg-pine text-white shadow-sm'
                    : 'bg-white/90 text-charcoal/80 border border-gold/25 hover:text-pine'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{mobileLabel}</span>
                {item.badge !== undefined && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold leading-none ${
                      item.active ? 'bg-white/20 text-white' : 'bg-berry-soft text-berry'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
