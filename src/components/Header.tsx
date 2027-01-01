import type { AppTab } from '../types/fasting';

interface HeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenWeighModal: () => void;
}

const NAV_ITEMS: { id: AppTab; label: string }[] = [
  { id: 'fasting', label: 'Jeûne' },
  { id: 'stats', label: 'Statistiques' },
  { id: 'reminders', label: 'Rappels' },
  { id: 'settings', label: 'Réglages' },
];

export function Header({ activeTab, onSelectTab, onOpenWeighModal }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-[var(--color-canvas)]/95 backdrop-blur-md border-b border-[var(--color-line)]">
      <div className="w-full max-w-6xl mx-auto px-5 md:px-8 h-[52px] md:h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onSelectTab('fasting')}
          className="font-[var(--font-display)] text-xl md:text-2xl font-medium tracking-tight text-[var(--color-ink)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Candid
        </button>

        <nav
          aria-label="Navigation principale"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-[var(--color-ink)]'
                    : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                {item.label}
                <span
                  className={`absolute inset-x-0 -bottom-[2px] h-[2px] rounded-full transition-opacity ${
                    isActive ? 'bg-[var(--color-sage)] opacity-100' : 'opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenWeighModal}
            className="min-h-[38px] md:min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg bg-[var(--color-sage)] text-white hover:bg-[var(--color-sage-hover)] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            Noter un poids
          </button>
        </div>
      </div>
    </header>
  );
}
