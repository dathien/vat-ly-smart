import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  GraduationCap,
  LogIn,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ALL_EXPERIMENTS } from '../../data/experiments';
import { SIMULATIONS_3D } from '../../data/simulations3d';
import { ConnectivityState } from '../../hooks/useConnectivity';
import { AuthUserProfile } from '../../types/lms';
import { NavSectionId } from '../../types/physics';
import { PWAInstallButton } from '../pwa/PWAInstallButton';

interface TopHeaderProps {
  authUser: AuthUserProfile | null;
  connectivityStatus: ConnectivityState;
  pendingSyncCount: number;
  onNavigate: (sec: NavSectionId) => void;
  onOpenMobileMenu: () => void;
  onOpenExperiment: (expId: string) => void;
  onOpenSim3D: (simId: string) => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  authUser,
  connectivityStatus,
  pendingSyncCount,
  onNavigate,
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

  const statusBadge = useMemo(() => {
    switch (connectivityStatus) {
      case 'offline':
        return {
          label: 'Ngoại tuyến',
          cls: 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100',
          icon: <WifiOff className="w-3.5 h-3.5 shrink-0" />,
        };
      case 'syncing':
        return {
          label: 'Đang đồng bộ',
          cls: 'bg-sky-50 border-sky-200 text-sky-800 hover:bg-sky-100',
          icon: <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />,
        };
      case 'sync-success':
        return {
          label: 'Đồng bộ thành công',
          cls: 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100',
          icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
        };
      case 'sync-error':
        return {
          label: 'Đồng bộ thất bại',
          cls: 'bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100',
          icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" />,
        };
      default:
        return {
          label: 'Trực tuyến',
          cls: 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100',
          icon: <Wifi className="w-3.5 h-3.5 shrink-0 text-emerald-600" />,
        };
    }
  }, [connectivityStatus]);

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

        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm nhanh thí nghiệm 2D, mô phỏng 3D..."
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
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {/* Compact Connectivity & Offline Sync Pill */}
        <button
          type="button"
          onClick={() => onNavigate('offline-manager')}
          className={`inline-flex items-center gap-1.5 min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${statusBadge.cls}`}
          title="Mở Quản lý dữ liệu ngoại tuyến & Đồng bộ thực hành"
        >
          {statusBadge.icon}
          <span className="hidden md:inline">{statusBadge.label}</span>
          {pendingSyncCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-md bg-amber-600 text-white text-[10px] font-bold">
              {pendingSyncCount}
            </span>
          )}
        </button>

        {/* Official PWA Install Button */}
        <PWAInstallButton variant="header" onOpenGuide={() => onNavigate('user-guide')} />

        {authUser ? (
          <button
            onClick={() => onNavigate('account')}
            className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-1.5 rounded-xl bg-slate-50 hover:bg-sky-50 border border-slate-200 text-left transition-colors"
          >
            {authUser.role === 'student' ? (
              <GraduationCap className="w-4 h-4 text-indigo-600 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
            )}
            <div className="leading-tight">
              <div className="text-xs font-bold text-slate-900">{authUser.displayName}</div>
              <div className="text-[11px] font-semibold text-sky-700">
                {authUser.role === 'student'
                  ? `Góc Học sinh · ${authUser.studentCode || authUser.username}`
                  : authUser.isAdmin
                  ? 'Góc Giáo viên · Quản trị'
                  : 'Góc Giáo viên'}
              </div>
            </div>
          </button>
        ) : (
          <button
            onClick={() => onNavigate('account')}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
          >
            <LogIn className="w-4 h-4" /> Đăng nhập (Giáo viên / Học sinh)
          </button>
        )}
      </div>
    </header>
  );
};
