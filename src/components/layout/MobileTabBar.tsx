import React from 'react';
import { Home, Gift, ShoppingBag } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const MobileTabBar: React.FC = () => {
  const { currentCouple, shoppingList, view, navigate } = useApp();

  if (!currentCouple) return null;

  const tabs = [
    {
      label: 'Famille',
      icon: Home,
      active: view.type === 'dashboard' || view.type === 'couple-wishlist',
      onClick: () => navigate({ type: 'dashboard' }),
    },
    {
      label: 'Ma liste',
      icon: Gift,
      active: view.type === 'my-wishlist',
      onClick: () => navigate({ type: 'my-wishlist' }),
    },
    {
      label: 'Mes achats',
      icon: ShoppingBag,
      badge: shoppingList.length > 0 ? shoppingList.length : undefined,
      active: view.type === 'shopping-list',
      onClick: () => navigate({ type: 'shopping-list' }),
    },
  ];

  return (
    <nav
      aria-label="Navigation principale mobile"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-gold/25 shadow-[0_-4px_20px_rgba(27,67,50,0.06)] px-2 pb-[max(0.25rem,env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-3 h-[60px]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.label}
              type="button"
              onClick={tab.onClick}
              className={`relative flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-all ${
                tab.active ? 'text-pine' : 'text-slateMuted'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${tab.active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                {tab.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-berry text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className={`text-[11px] ${tab.active ? 'font-semibold' : 'font-medium'}`}>
                {tab.label}
              </span>
              {tab.active && (
                <span className="absolute top-0 inset-x-7 h-0.5 rounded-full bg-pine" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
