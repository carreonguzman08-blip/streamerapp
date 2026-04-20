/**
 * DashboardScreen.jsx — Home screen with stats and upcoming streams.
 */
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CalendarDays, CheckCircle2, Eye, CalendarClock,
  Calendar, Scissors, BarChart3, Sparkles, Cpu, Captions,
  Smartphone, Droplets, Plus,
} from 'lucide-react';
import { SkeletonStatCards, SkeletonStreamList } from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import StreamFormModal from '../components/streams/StreamFormModal';
import { loadGroups, getGroupColorById, getGroupNameById } from '../lib/groups';

const QUOTES = [
  'El éxito en el streaming es constancia + autenticidad.',
  'Cada stream es una oportunidad de crecer.',
  'Tu comunidad te está esperando. Dale.',
  'Los grandes streamers empezaron exactamente donde estás tú.',
  'Hoy puede ser el mejor stream de tu carrera.',
  'La consistencia supera al talento siempre.',
];

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08 } },
};
const item = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: 'easeOut' } },
};

function StatCard({ icon: Icon, label, value, sub, color = 'brand' }) {
  const colors = {
    brand:  { bg: 'from-brand-900/40 to-brand-800/20',  border: 'border-brand-700/30',  text: 'text-brand-300',  icon: 'text-brand-400'  },
    green:  { bg: 'from-green-900/40 to-green-800/20',  border: 'border-green-700/30',  text: 'text-green-300',  icon: 'text-green-400'  },
    orange: { bg: 'from-orange-900/40 to-orange-800/20',border: 'border-orange-700/30', text: 'text-orange-300', icon: 'text-orange-400' },
    pink:   { bg: 'from-pink-900/40 to-pink-800/20',    border: 'border-pink-700/30',   text: 'text-pink-300',   icon: 'text-pink-400'   },
  };
  const c = colors[color] || colors.brand;
  return (
    <motion.div variants={item}
      className={`card card-hover p-5 bg-gradient-to-br ${c.bg} border ${c.border}`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">{label}</p>
          <p className={`text-3xl font-black ${c.text}`}>{value ?? '–'}</p>
          {sub && <p className="text-xs text-gray-600 mt-1">{sub}</p>}
        </div>
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center bg-white/5 ${c.icon}`}>
          <Icon size={18} strokeWidth={1.75} />
        </div>
      </div>
    </motion.div>
  );
}

function UpcomingRow({ stream, onClick, groups }) {
  const color = getGroupColorById(stream.group_id, groups);
  const groupName = getGroupNameById(stream.group_id, groups);
  const dateStr = new Date(stream.date + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <button onClick={onClick}
      className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-white/5 transition text-left group">
      <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: `${color}22`, border: `1px solid ${color}44` }}>
        <CalendarDays size={16} style={{ color }} strokeWidth={1.75} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-white truncate">{stream.title}</p>
        <p className="text-xs text-gray-500">{dateStr} · <span style={{ color }}>{groupName}</span></p>
      </div>
      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: color }} />
    </button>
  );
}

/** Countdown to next stream */
function Countdown({ nextStream }) {
  const [diff, setDiff] = useState(null);
  useEffect(() => {
    if (!nextStream) return;
    const calc = () => {
      const target = new Date(nextStream.date + 'T20:00:00');
      const now = new Date();
      const ms = target - now;
      if (ms <= 0) { setDiff(null); return; }
      const d = Math.floor(ms / 86400000);
      const h = Math.floor((ms % 86400000) / 3600000);
      const m = Math.floor((ms % 3600000) / 60000);
      setDiff({ d, h, m });
    };
    calc();
    const id = setInterval(calc, 30000);
    return () => clearInterval(id);
  }, [nextStream]);

  if (!diff) return null;

  return (
    <div className="flex items-center gap-2 mt-3">
      <CalendarClock size={14} className="text-brand-400" strokeWidth={1.75} />
      <span className="text-xs text-brand-300 font-medium">
        En {diff.d > 0 ? `${diff.d}d ` : ''}{diff.h}h {diff.m}m — {nextStream.title}
      </span>
    </div>
  );
}

export default function DashboardScreen() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [streams, setStreams] = useState([]);
  const [debriefs, setDebriefs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newStream, setNewStream] = useState(false);
  const quote = QUOTES[new Date().getDate() % QUOTES.length];
  const groups = loadGroups();

  useEffect(() => {
    async function load() {
      const [{ data: s }, { data: d }] = await Promise.all([
        supabase.from('streams').select('*').eq('user_id', user.id).order('date'),
        supabase.from('debriefs').select('*').eq('user_id', user.id),
      ]);
      setStreams(s || []);
      setDebriefs(d || []);
      setLoading(false);
    }
    load();
  }, [user.id]);

  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const streamsThisMonth = streams.filter((s) => s.date.startsWith(thisMonth)).length;
  const completed = streams.filter((s) => s.done).length;
  const avgCcv = debriefs.length ? Math.round(debriefs.reduce((a, d) => a + (d.avg_ccv || 0), 0) / debriefs.length) : null;
  const upcoming = streams.filter((s) => !s.done && s.date >= now.toISOString().slice(0, 10)).slice(0, 3);
  const nextStream = upcoming[0];

  const handleCreateStream = async (data) => {
    const { data: inserted } = await supabase.from('streams').insert([{ ...data, user_id: user.id }]).select().single();
    if (inserted) setStreams((prev) => [...prev, inserted].sort((a, b) => a.date.localeCompare(b.date)));
  };

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <motion.div variants={container} initial="hidden" animate="show" className="space-y-4 sm:space-y-6">

        {/* Banner */}
        <motion.div variants={item}
          className="rounded-2xl sm:rounded-3xl p-4 sm:p-6 bg-gradient-to-br from-brand-900/60 via-brand-800/30 to-purple-900/40 border border-brand-700/30 relative overflow-hidden">
          {/* Animated gradient blob */}
          <motion.div
            className="absolute inset-0 opacity-20 pointer-events-none"
            animate={{ backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'] }}
            transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
            style={{ background: 'radial-gradient(circle at 70% 50%, #6366f1, transparent 60%)' }}
          />
          <div className="relative z-10 space-y-2">
            <div className="flex items-center gap-2 text-xs text-brand-400 font-semibold uppercase tracking-wide">
              <Sparkles size={12} strokeWidth={2} />
              <span>Frase del día</span>
            </div>
            <motion.p
              key={quote}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="text-base sm:text-xl font-bold text-white leading-snug max-w-xl">
              "{quote}"
            </motion.p>
            {nextStream && (
              <p className="text-sm text-brand-300 mt-3">
                Próximo stream: <span className="font-semibold text-white">{nextStream.title}</span>
                <span className="text-gray-400"> · {new Date(nextStream.date + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}</span>
              </p>
            )}
            <Countdown nextStream={nextStream} />
          </div>
        </motion.div>

        {/* Stats */}
        {loading ? <SkeletonStatCards /> : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <StatCard icon={CalendarDays}  label="Streams este mes" value={streamsThisMonth} color="brand" />
            <StatCard icon={CheckCircle2}  label="Completados"       value={completed} sub={`de ${streams.length} totales`} color="green" />
            <StatCard icon={Eye}           label="Media viewers"     value={avgCcv ? `${avgCcv}` : null} sub="histórico" color="orange" />
            <StatCard icon={CalendarClock} label="Próximo stream"    value={nextStream ? new Date(nextStream.date + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : 'Sin planear'} color="pink" />
          </div>
        )}

        {/* ¿Qué quieres hacer hoy? */}
        <motion.div variants={item} className="space-y-3">
          <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">¿Qué quieres hacer hoy?</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            {[
              {
                icon: Calendar, label: 'Planear Streams',
                desc: 'Agenda tus próximos streams y organiza tu semana',
                btn: 'Ir al Calendario', path: '/calendar',
                gradient: 'from-brand-900/50 to-brand-800/20', border: 'border-brand-700/30',
                btnColor: 'bg-brand-600 hover:bg-brand-500', iconColor: 'text-brand-400',
              },
              {
                icon: Scissors, label: 'Procesar Clips',
                desc: 'Convierte tu último stream en clips virales para TikTok',
                btn: 'Crear Clips', path: '/clipper',
                gradient: 'from-fuchsia-900/50 to-purple-900/20', border: 'border-fuchsia-700/30',
                btnColor: 'bg-fuchsia-600 hover:bg-fuchsia-500', iconColor: 'text-fuchsia-400',
              },
              {
                icon: BarChart3, label: 'Revisar Analíticas',
                desc: 'Analiza el rendimiento de tus streams y contenido de TikTok',
                btn: 'Ver Stats', path: '/tiktok',
                gradient: 'from-pink-900/40 to-rose-900/20', border: 'border-pink-700/30',
                btnColor: 'bg-pink-600 hover:bg-pink-500', iconColor: 'text-pink-400',
              },
            ].map((card) => (
              <motion.div key={card.path}
                whileHover={{ scale: 1.02, y: -2 }} whileTap={{ scale: 0.98 }}
                className={`rounded-2xl p-5 bg-gradient-to-br ${card.gradient} border ${card.border} flex flex-col gap-3`}>
                <div className={`w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center ${card.iconColor}`}>
                  <card.icon size={20} strokeWidth={1.75} />
                </div>
                <div className="flex-1">
                  <p className="font-bold text-white text-sm">{card.label}</p>
                  <p className="text-xs text-gray-400 mt-1 leading-relaxed">{card.desc}</p>
                </div>
                <button onClick={() => navigate(card.path)}
                  className={`w-full py-2 rounded-xl ${card.btnColor} text-white text-xs font-bold transition`}>
                  {card.btn}
                </button>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Upcoming + quick actions */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-3 sm:gap-4">
          {/* Upcoming */}
          <motion.div variants={item} className="card p-4 space-y-2">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Próximos streams</p>
              <button onClick={() => navigate('/calendar')} className="text-xs text-brand-400 hover:text-brand-300 transition">Ver calendario →</button>
            </div>
            {loading ? (
              <SkeletonStreamList count={3} />
            ) : upcoming.length === 0 ? (
              <EmptyState
                type="streams"
                title="Sin streams planificados"
                description="Crea tu primer stream para empezar"
                action={() => setNewStream(true)}
                actionLabel="+ Nuevo stream"
                size="sm"
              />
            ) : (
              upcoming.map((s) => <UpcomingRow key={s.id} stream={s} groups={groups} onClick={() => navigate('/calendar')} />)
            )}
          </motion.div>

          {/* Quick action */}
          <motion.div variants={item} className="flex flex-col gap-3">
            <motion.button onClick={() => setNewStream(true)}
              whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
              className="flex items-center gap-3 px-5 py-4 rounded-2xl bg-brand-600 hover:bg-brand-500 text-white font-bold transition shadow-lg shadow-brand-900/40">
              <Plus size={20} strokeWidth={2.5} />
              <span>Nuevo stream</span>
            </motion.button>
          </motion.div>
        </div>

        {/* Stream Clipper Hero Card */}
        <motion.div variants={item}
          onClick={() => navigate('/clipper')}
          whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }}
          className="rounded-3xl p-6 bg-gradient-to-br from-fuchsia-900/50 via-purple-900/30 to-brand-900/40 border border-fuchsia-700/30 relative overflow-hidden cursor-pointer group">
          <div className="absolute inset-0 opacity-10" style={{ background: 'radial-gradient(circle at 30% 50%, #a855f7, transparent 60%)' }} />
          <div className="relative z-10 flex items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Scissors size={18} className="text-fuchsia-400" strokeWidth={1.75} />
                <span className="text-xs font-bold text-fuchsia-400 uppercase tracking-widest">Stream Clipper</span>
                <span className="text-[10px] font-bold bg-fuchsia-600/30 border border-fuchsia-500/40 text-fuchsia-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Sparkles size={9} strokeWidth={2} /> IA
                </span>
              </div>
              <h3 className="text-xl font-black text-white leading-tight">Procesar Clips de Stream</h3>
              <p className="text-sm text-fuchsia-200/70 max-w-lg">Convierte tu stream en clips verticales 9:16 con subtítulos automáticos Whisper, detección de momentos con IA y watermark personalizado.</p>
              <div className="flex items-center gap-2 pt-1 flex-wrap">
                <span className="text-xs bg-fuchsia-900/50 border border-fuchsia-700/50 text-fuchsia-300 px-2.5 py-1 rounded-full font-medium flex items-center gap-1">
                  <Cpu size={10} strokeWidth={2} /> Detección IA
                </span>
                <span className="text-xs bg-brand-900/50 border border-brand-700/50 text-brand-300 px-2.5 py-1 rounded-full font-medium flex items-center gap-1">
                  <Captions size={10} strokeWidth={2} /> Subtítulos Whisper
                </span>
                <span className="text-xs bg-green-900/50 border border-green-700/50 text-green-300 px-2.5 py-1 rounded-full font-medium flex items-center gap-1">
                  <Smartphone size={10} strokeWidth={2} /> Formato 9:16
                </span>
                <span className="text-xs bg-purple-900/50 border border-purple-700/50 text-purple-300 px-2.5 py-1 rounded-full font-medium flex items-center gap-1">
                  <Droplets size={10} strokeWidth={2} /> Watermark
                </span>
              </div>
            </div>
            <div className="flex-shrink-0 hidden sm:block">
              <motion.div
                whileHover={{ scale: 1.1, rotate: -5 }}
                transition={{ type: 'spring', stiffness: 400, damping: 15 }}
                className="w-20 h-20 rounded-3xl bg-fuchsia-600/20 border border-fuchsia-500/30 flex items-center justify-center">
                <Scissors size={36} className="text-fuchsia-400" strokeWidth={1.5} />
              </motion.div>
            </div>
          </div>
          <div className="absolute bottom-4 right-6 text-fuchsia-300/40 text-sm font-bold group-hover:text-fuchsia-300/80 transition">
            Abrir →
          </div>
        </motion.div>
      </motion.div>

      <AnimatePresence>
        {newStream && <StreamFormModal onSave={handleCreateStream} onClose={() => setNewStream(false)} />}
      </AnimatePresence>
    </div>
  );
}
