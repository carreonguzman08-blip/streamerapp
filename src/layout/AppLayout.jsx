/**
 * AppLayout.jsx — Shell: sidebar + scrollable content + mobile nav.
 * - Mobile (<lg): top bar with hamburger + bottom tab bar
 * - Desktop (lg+): sidebar only
 * - Global: Cmd+K search, Cmd+N new stream, Cmd+, settings
 */
import { useState, useEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigate, NavLink } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Menu, LayoutDashboard, Calendar, Scissors, TrendingUp, Settings,
  Search, X, Clock, CalendarDays, Lightbulb, Target, BarChart3,
  ClipboardList, Plus,
} from 'lucide-react';
import Sidebar from './Sidebar';
import CockpitModal from './CockpitModal';

const pageVariants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.2, ease: 'easeOut' } },
  exit:    { opacity: 0, transition: { duration: 0.12 } },
};

const BOTTOM_NAV = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Inicio' },
  { to: '/calendar',  icon: Calendar,        label: 'Calendario' },
  { to: '/clipper',   icon: Scissors,        label: 'Clipper' },
  { to: '/tiktok',    icon: TrendingUp,      label: 'TikTok' },
  { to: '/settings',  icon: Settings,        label: 'Ajustes' },
];

// Quick-nav items shown in search modal
const QUICK_NAV = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard',        desc: 'Pantalla principal' },
  { to: '/calendar',  icon: Calendar,        label: 'Calendario',       desc: 'Ver y planear streams' },
  { to: '/agenda',    icon: ClipboardList,   label: 'Agenda',           desc: 'Lista cronológica' },
  { to: '/clipper',   icon: Scissors,        label: 'Stream Clipper',   desc: 'Crear clips con IA' },
  { to: '/tiktok',    icon: TrendingUp,      label: 'TikTok Analytics', desc: 'Estadísticas por video' },
  { to: '/ideas',     icon: Lightbulb,       label: 'Ideas Solo',       desc: 'Ideas de contenido' },
  { to: '/goals',     icon: Target,          label: 'Metas / Setup',    desc: 'Objetivos de streamer' },
  { to: '/analytics', icon: BarChart3,       label: 'Analíticas',       desc: 'Métricas generales' },
  { to: '/settings',  icon: Settings,        label: 'Settings',         desc: 'Configuración' },
];

// ─── Global Search Modal ──────────────────────────────────────────────────────
function SearchModal({ onClose, onNewStream }) {
  const [query, setQuery] = useState('');
  const [recent] = useState(() => {
    try { return JSON.parse(localStorage.getItem('sc:recent-nav') || '[]'); } catch { return []; }
  });
  const navigate = useNavigate();
  const inputRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const filtered = query.trim()
    ? QUICK_NAV.filter((n) =>
        n.label.toLowerCase().includes(query.toLowerCase()) ||
        n.desc.toLowerCase().includes(query.toLowerCase()))
    : QUICK_NAV;

  const handleNav = (to) => {
    try {
      const prev = JSON.parse(localStorage.getItem('sc:recent-nav') || '[]');
      const updated = [to, ...prev.filter((p) => p !== to)].slice(0, 5);
      localStorage.setItem('sc:recent-nav', JSON.stringify(updated));
    } catch {}
    navigate(to);
    onClose();
  };

  const recentItems = recent
    .map((to) => QUICK_NAV.find((n) => n.to === to))
    .filter(Boolean);

  return (
    <>
      <motion.div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[60]"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose} />

      <motion.div
        className="fixed top-[10vh] left-1/2 -translate-x-1/2 w-full max-w-lg z-[70] px-4"
        initial={{ opacity: 0, scale: 0.96, y: -10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: -10 }}
        transition={{ duration: 0.15 }}>

        <div className="bg-surface border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
          {/* Search input */}
          <div className="flex items-center gap-3 px-4 py-3 border-b border-white/5">
            <Search size={18} className="text-gray-500 flex-shrink-0" strokeWidth={1.75} />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') onClose();
                if (e.key === 'Enter' && filtered.length > 0) handleNav(filtered[0].to);
              }}
              placeholder="Buscar pantalla, función..."
              className="flex-1 bg-transparent text-white placeholder-gray-600 text-sm focus:outline-none"
            />
            <button onClick={onClose} className="text-gray-600 hover:text-gray-400 transition">
              <X size={16} />
            </button>
          </div>

          {/* Quick actions */}
          {!query && (
            <div className="px-4 py-2 border-b border-white/5">
              <button
                onClick={() => { onNewStream(); onClose(); }}
                className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/5 transition text-left">
                <div className="w-7 h-7 rounded-lg bg-brand-600/20 flex items-center justify-center">
                  <Plus size={14} className="text-brand-400" strokeWidth={2.5} />
                </div>
                <div>
                  <p className="text-sm text-white font-medium">Nuevo stream</p>
                  <p className="text-xs text-gray-600">Cmd+N</p>
                </div>
              </button>
            </div>
          )}

          {/* Recent (when no query) */}
          {!query && recentItems.length > 0 && (
            <div className="px-4 py-2 border-b border-white/5">
              <p className="text-[10px] font-semibold text-gray-600 uppercase tracking-wider mb-1 px-2 flex items-center gap-1.5">
                <Clock size={10} /> Recientes
              </p>
              {recentItems.map(({ to, icon: Icon, label }) => (
                <button key={to} onClick={() => handleNav(to)}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/5 transition text-left">
                  <Icon size={15} className="text-gray-500 flex-shrink-0" strokeWidth={1.75} />
                  <span className="text-sm text-gray-300">{label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Navigation results */}
          <div className="px-4 py-2 max-h-72 overflow-y-auto">
            {!query && (
              <p className="text-[10px] font-semibold text-gray-600 uppercase tracking-wider mb-1 px-2">
                Navegación
              </p>
            )}
            {filtered.length === 0 ? (
              <p className="text-sm text-gray-600 text-center py-6">Sin resultados para "{query}"</p>
            ) : (
              filtered.map(({ to, icon: Icon, label, desc }) => (
                <button key={to} onClick={() => handleNav(to)}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/5 transition text-left group">
                  <div className="w-7 h-7 rounded-lg bg-white/5 flex items-center justify-center flex-shrink-0 group-hover:bg-white/10 transition">
                    <Icon size={14} className="text-gray-400" strokeWidth={1.75} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-200 font-medium">{label}</p>
                    <p className="text-xs text-gray-600">{desc}</p>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Footer hint */}
          <div className="px-4 py-2 border-t border-white/5 flex items-center gap-4 text-[10px] text-gray-700">
            <span><kbd className="font-mono bg-white/5 px-1.5 py-0.5 rounded">↵</kbd> navegar</span>
            <span><kbd className="font-mono bg-white/5 px-1.5 py-0.5 rounded">Esc</kbd> cerrar</span>
            <span className="ml-auto">⌘K para abrir</span>
          </div>
        </div>
      </motion.div>
    </>
  );
}

// ─── New Stream Quick Modal ───────────────────────────────────────────────────
// Just navigates to agenda and triggers the modal — we pass a signal via sessionStorage
function triggerNewStream(navigate) {
  sessionStorage.setItem('sc:open-new-stream', '1');
  navigate('/agenda');
}

function BottomNav() {
  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-white/8 bg-surface/95 backdrop-blur flex">
      {BOTTOM_NAV.map(({ to, icon: Icon, label }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `flex-1 flex flex-col items-center justify-center py-2 gap-0.5 transition-colors
             ${isActive ? 'text-brand-400' : 'text-gray-600 hover:text-gray-300'}`
          }
        >
          <Icon size={20} strokeWidth={1.75} />
          <span className="text-[10px] font-medium">{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

function MobileHeader({ onHamburger, onSearch }) {
  return (
    <header className="lg:hidden flex items-center justify-between px-4 h-14 border-b border-white/5 bg-surface/95 backdrop-blur flex-shrink-0 sticky top-0 z-30">
      <button
        onClick={onHamburger}
        aria-label="Abrir menú"
        className="w-10 h-10 flex items-center justify-center rounded-xl text-gray-400 hover:text-white hover:bg-white/5 active:bg-white/10 transition"
      >
        <Menu size={22} strokeWidth={1.75} />
      </button>
      <span className="text-sm font-bold text-white">Streamer <span className="text-brand-400">Control</span></span>
      <button
        onClick={onSearch}
        aria-label="Buscar"
        className="w-10 h-10 flex items-center justify-center rounded-xl text-gray-400 hover:text-white hover:bg-white/5 transition"
      >
        <Search size={20} strokeWidth={1.75} />
      </button>
    </header>
  );
}

export default function AppLayout() {
  const [cockpitOpen, setCockpitOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Close mobile sidebar on route change
  useEffect(() => { setSidebarOpen(false); }, [location.pathname]);

  // Lock body scroll when mobile sidebar is open
  useEffect(() => {
    document.body.style.overflow = sidebarOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [sidebarOpen]);

  // Global keyboard shortcuts
  useEffect(() => {
    const handler = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;

      if (e.key === 'k') {
        e.preventDefault();
        setSearchOpen((s) => !s);
      }
      if (e.key === 'n') {
        e.preventDefault();
        triggerNewStream(navigate);
      }
      if (e.key === ',') {
        e.preventDefault();
        navigate('/settings');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [navigate]);

  // Escape closes search
  useEffect(() => {
    if (!searchOpen) return;
    const handler = (e) => { if (e.key === 'Escape') setSearchOpen(false); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [searchOpen]);

  return (
    <div className="flex h-screen overflow-hidden bg-app">

      {/* Mobile sidebar backdrop */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="lg:hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
            onClick={() => setSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      <Sidebar
        onCockpit={() => setCockpitOpen(true)}
        onSearch={() => setSearchOpen(true)}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main column */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <MobileHeader
          onHamburger={() => setSidebarOpen(true)}
          onSearch={() => setSearchOpen(true)}
        />

        <main className="flex-1 overflow-y-auto min-w-0 pb-[72px] lg:pb-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              variants={pageVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="min-h-full"
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile bottom nav */}
      <BottomNav />

      {/* Global search */}
      <AnimatePresence>
        {searchOpen && (
          <SearchModal
            onClose={() => setSearchOpen(false)}
            onNewStream={() => triggerNewStream(navigate)}
          />
        )}
      </AnimatePresence>

      {/* Cockpit modal */}
      <AnimatePresence>
        {cockpitOpen && <CockpitModal onClose={() => setCockpitOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}
