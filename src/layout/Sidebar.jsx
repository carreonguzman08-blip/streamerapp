/**
 * Sidebar.jsx — Responsive navigation sidebar.
 * - Desktop (lg+): sticky sidebar, collapsible, state saved in localStorage
 * - Mobile (<lg): hidden by default, slides in as overlay via isOpen prop
 */
import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../auth/AuthProvider';
import {
  LayoutDashboard, Calendar, ClipboardList, Scissors,
  Lightbulb, Target, BarChart3, TrendingUp, Settings,
  Rocket, X, ChevronLeft, ChevronRight, LogOut, User, Search,
} from 'lucide-react';

const NAV = [
  { to: '/dashboard', icon: LayoutDashboard,  label: 'Dashboard' },
  { to: '/calendar',  icon: Calendar,         label: 'Calendario' },
  { to: '/agenda',    icon: ClipboardList,    label: 'Agenda' },
  { to: '/clipper',   icon: Scissors,         label: 'Stream Clipper', highlight: true },
  { to: '/ideas',     icon: Lightbulb,        label: 'Ideas Solo' },
  { to: '/goals',     icon: Target,           label: 'Metas / Setup' },
  { to: '/analytics', icon: BarChart3,        label: 'Analíticas' },
  { to: '/tiktok',    icon: TrendingUp,       label: 'TikTok Analytics' },
  { to: '/settings',  icon: Settings,         label: 'Settings' },
];

// ─── Shared nav link list ─────────────────────────────────────────────────────

function NavItems({ collapsed = false, onItemClick }) {
  return (
    <nav className="flex-1 py-3 space-y-0.5 overflow-y-auto overflow-x-hidden">
      {NAV.map(({ to, icon: Icon, label, highlight }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onItemClick}
          title={collapsed ? label : undefined}
          className={({ isActive }) =>
            `flex items-center gap-3 px-3 py-2.5 mx-2 rounded-xl transition-all duration-150 group relative
             ${highlight && !isActive
               ? 'text-fuchsia-300 bg-fuchsia-900/20 border border-fuchsia-700/30 hover:bg-fuchsia-900/30'
               : isActive
               ? 'bg-brand-600/20 text-brand-300 border border-brand-500/20'
               : 'text-gray-400 hover:bg-white/5 hover:text-white'}`
          }
        >
          <Icon size={18} className="flex-shrink-0" strokeWidth={1.75} />
          {!collapsed && (
            <span className="text-sm font-medium truncate whitespace-nowrap flex-1">{label}</span>
          )}
          {highlight && !collapsed && (
            <span className="text-[9px] font-bold bg-fuchsia-600/40 text-fuchsia-200 px-1.5 py-0.5 rounded-full flex-shrink-0">IA</span>
          )}
          {/* Tooltip for collapsed state */}
          {collapsed && (
            <span className="absolute left-full ml-3 px-2 py-1 rounded-lg bg-gray-800 text-white text-xs font-medium
              whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50 border border-white/10">
              {label}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

function BottomSection({ collapsed = false, onCockpit, onClose }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
    onClose?.();
  };

  return (
    <div className="border-t border-white/5 py-3 space-y-0.5 flex-shrink-0">
      <button
        onClick={() => { onCockpit(); onClose?.(); }}
        className="flex items-center gap-3 px-3 py-2.5 mx-2 rounded-xl w-full text-orange-400 hover:bg-orange-500/10 transition"
        title={collapsed ? 'Cockpit Check' : undefined}
      >
        <Rocket size={18} className="flex-shrink-0" strokeWidth={1.75} />
        {!collapsed && <span className="text-sm font-medium whitespace-nowrap">Cockpit Check</span>}
      </button>

      <div className="flex items-center gap-3 px-3 py-2 mx-2 rounded-xl">
        <div className="w-7 h-7 rounded-full bg-brand-700 flex items-center justify-center flex-shrink-0">
          <User size={14} className="text-white" strokeWidth={2} />
        </div>
        {!collapsed && (
          <div className="flex-1 min-w-0">
            <p className="text-xs text-gray-400 truncate">{user?.email}</p>
            <button onClick={handleSignOut} className="text-[10px] text-red-400 hover:text-red-300 transition flex items-center gap-1">
              <LogOut size={10} />
              Cerrar sesión
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export default function Sidebar({ onCockpit, onSearch, isOpen, onClose }) {
  const [desktopCollapsed, setDesktopCollapsed] = useState(() => {
    try { return localStorage.getItem('sidebar:collapsed') === 'true'; } catch { return false; }
  });

  const toggleDesktop = () => {
    setDesktopCollapsed((c) => {
      const next = !c;
      try { localStorage.setItem('sidebar:collapsed', String(next)); } catch {}
      return next;
    });
  };

  return (
    <>
      {/* ── Desktop sidebar (lg+): sticky, always in DOM ──────────────────── */}
      <motion.aside
        animate={{ width: desktopCollapsed ? 64 : 240 }}
        transition={{ duration: 0.25, ease: 'easeInOut' }}
        className="hidden lg:flex flex-shrink-0 h-screen sticky top-0 flex-col overflow-hidden border-r border-white/5 bg-surface z-10"
      >
        {/* Logo + collapse toggle */}
        <div className={`flex items-center h-16 border-b border-white/5 flex-shrink-0 px-4 ${desktopCollapsed ? 'justify-center' : 'justify-between'}`}>
          {!desktopCollapsed && (
            <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="text-sm font-bold text-white truncate leading-tight">
              Streamer<br /><span className="text-brand-400">Control Center</span>
            </motion.span>
          )}
          <button onClick={toggleDesktop}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white/5 text-gray-400 hover:text-white transition flex-shrink-0">
            {desktopCollapsed
              ? <ChevronRight size={16} />
              : <ChevronLeft size={16} />
            }
          </button>
        </div>

        {/* Search shortcut */}
        {!desktopCollapsed && (
          <button onClick={onSearch}
            className="mx-3 mb-1 flex items-center gap-2 px-3 py-2 rounded-xl border border-white/8 hover:border-white/15 text-gray-600 hover:text-gray-400 transition text-xs">
            <Search size={13} strokeWidth={1.75} />
            <span className="flex-1 text-left">Buscar...</span>
            <span className="font-mono bg-white/5 px-1.5 py-0.5 rounded text-[10px]">⌘K</span>
          </button>
        )}

        <NavItems collapsed={desktopCollapsed} />
        <BottomSection collapsed={desktopCollapsed} onCockpit={onCockpit} />
      </motion.aside>

      {/* ── Mobile sidebar (<lg): fixed overlay, controlled by isOpen ─────── */}
      <AnimatePresence>
        {isOpen && (
          <motion.aside
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className="lg:hidden fixed inset-y-0 left-0 z-50 w-72 max-w-[80vw] flex flex-col bg-surface border-r border-white/5 overflow-hidden"
          >
            {/* Header with X */}
            <div className="flex items-center justify-between h-16 px-4 border-b border-white/5 flex-shrink-0">
              <span className="text-sm font-bold text-white leading-tight">
                Streamer<br /><span className="text-brand-400">Control Center</span>
              </span>
              <button onClick={onClose}
                className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition">
                <X size={20} />
              </button>
            </div>

            <NavItems onItemClick={onClose} />
            <BottomSection onCockpit={onCockpit} onClose={onClose} />
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
