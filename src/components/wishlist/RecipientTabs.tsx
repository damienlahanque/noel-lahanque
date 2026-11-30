import React from 'react';
import { Users, User, LayoutGrid } from 'lucide-react';
import type { Couple, RecipientType } from '../../types/database';
import { getRecipientLabel } from '../../lib/format';

export type RecipientFilter = 'all' | RecipientType;

interface RecipientTabsProps {
  couple: Couple;
  selected: RecipientFilter;
  onChange: (filter: RecipientFilter) => void;
  counts: {
    all: number;
    couple: number;
    partner_1: number;
    partner_2: number;
  };
}

export const RecipientTabs: React.FC<RecipientTabsProps> = ({
  couple,
  selected,
  onChange,
  counts,
}) => {
  const tabs: Array<{
    id: RecipientFilter;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'all', label: 'Tous', count: counts.all, icon: LayoutGrid },
    {
      id: 'couple',
      label: getRecipientLabel(couple, 'couple'),
      count: counts.couple,
      icon: Users,
    },
    {
      id: 'partner_1',
      label: getRecipientLabel(couple, 'partner_1'),
      count: counts.partner_1,
      icon: User,
    },
  ];

  if (couple.partner_2_name) {
    tabs.push({
      id: 'partner_2',
      label: getRecipientLabel(couple, 'partner_2'),
      count: counts.partner_2,
      icon: User,
    });
  }

  return (
    <div className="-mx-4 px-4 sm:mx-0 sm:px-0">
      <div
        role="tablist"
        aria-label="Filtrer par destinataire"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1.5 bg-white border border-gold/25 rounded-2xl shadow-sm snap-x"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = selected === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => onChange(tab.id)}
              className={`snap-start flex items-center gap-2 px-3.5 py-2.5 sm:py-2 min-h-[40px] rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-all shrink-0 ${
                active
                  ? 'bg-pine text-white shadow-sm'
                  : 'text-charcoal/75 hover:text-pine hover:bg-pine-soft/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              <span
                className={`text-[11px] px-1.5 py-0.5 rounded-full font-semibold ${
                  active ? 'bg-white/20 text-white' : 'bg-alabaster text-slateMuted'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
