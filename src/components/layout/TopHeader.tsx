import React, { useMemo, useState } from 'react';
import { Menu, Search, UserCircle2 } from 'lucide-react';
import { ALL_EXPERIMENTS } from '../../data/experiments';
import { SIMULATIONS_3D } from '../../data/simulations3d';
import { UserAccount, UserRole } from '../../types/physics';

interface TopHeaderProps {
  currentUser: UserAccount;
  accounts: UserAccount[];
  onSwitchAccount: (acc: UserAccount) => void;
  onOpenMobileMenu: () => void;
  onOpenExperiment: (expId: string) => void;
  onOpenSim3D: (simId: string) => void;
}

const ROLE_LABEL: Record<UserRole, string> = {
  teacher: 'Giáo viên',
  student: 'Học sinh',
  parent: 'Phụ huynh',
};

export const TopHeader: React.FC<TopHeaderProps> = ({
  currentUser,
  accounts,
  onSwitchAccount,
  onOpenMobileMenu,
  onOpenExperiment,
  onOpenSim3D,
}) => {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { exps: [], sims: [] };
    return {
      exps: ALL_EXPERIMENTS.filter(
        (e) => e.title.toLowerCase().includes(q) || e.code.toLowerCase().includes(q)
      ).slice(0, 5),
      sims: SIMULATIONS_3D.filter((s) => s.title.toLowerCase().includes(q)).slice(0, 3),
    };
  }, [query]);

  return (
    <header className="sticky top-0 z-30 bg-white/95 border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 print:hidden">
      <div className="flex items-center gap-3 flex-1 min-w-[220px]">
        <button
          onClick={onOpenMobileMenu}
          className="lg:hidden min-h-[44px] min-w-[44px] p-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center justify-center"
          title="Mở menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {currentUser.role !== 'parent' && (
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm nhanh thí nghiệm, mô phỏng 3D..."
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-[15px] rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-sky-500"
            />
            {searchFocused && (searchResults.exps.length > 0 || searchResults.sims.length > 0) && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg p-2 z-50 space-y-1">
                {searchResults.exps.map((ex) => (
                  <button
                    key={ex.id}
                    onMouseDown={() => {
                      onOpenExperiment(ex.id);
                      setQuery('');
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-sky-50 text-[15px]"
                  >
                    <span className="font-mono font-bold text-sky-700 mr-1.5">[{ex.code}]</span>
                    <span className="text-slate-800 font-medium">{ex.title}</span>
                  </button>
                ))}
                {searchResults.sims.map((sim) => (
                  <button
                    key={sim.id}
                    onMouseDown={() => {
                      onOpenSim3D(sim.id);
                      setQuery('');
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-indigo-50 text-[15px]"
                  >
                    <span className="font-mono font-bold text-indigo-700 mr-1.5">[3D #{sim.index}]</span>
                    <span className="text-slate-800 font-medium">{sim.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2 min-h-[44px] px-3.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
          <UserCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
          <select
            value={currentUser.id}
            onChange={(e) => {
              const found = accounts.find((a) => a.id === e.target.value);
              if (found) onSwitchAccount(found);
            }}
            className="bg-transparent text-[15px] font-semibold text-slate-800 focus:outline-none cursor-pointer"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {ROLE_LABEL[a.role]}: {a.name}
              </option>
            ))}
          </select>
        </div>
      </div>
    </header>
  );
};
