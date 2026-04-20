/**
 * CalendarScreen.jsx — Full month calendar with stream chips and detail panel.
 */
import { useState, useEffect, useCallback } from 'react';
import { useIsMobile } from '../hooks/useMediaQuery';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { loadGroups, getGroupColorById, getGroupNameById } from '../lib/groups';
import StreamFormModal from '../components/streams/StreamFormModal';
import StreamDetailPanel from '../components/streams/StreamDetailPanel';
import DebriefModal from '../components/streams/DebriefModal';

const DAYS        = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const DAYS_SHORT  = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

function getDaysInMonth(year, month) { return new Date(year, month + 1, 0).getDate(); }
function getFirstDayOfWeek(year, month) {
  const d = new Date(year, month, 1).getDay();
  return d === 0 ? 6 : d - 1;
}
function toDateStr(y, m, d) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function formatSupabaseError(error) {
  const msg = error?.message || String(error);
  if (/column .* does not exist|Could not find/.test(msg)) {
    const col = msg.match(/["']([^"']+)["']/)?.[1] || 'desconocida';
    return `Error de estructura: la columna "${col}" no existe en tu base de datos.`;
  }
  if (/row.level security|permission denied|not authorized/i.test(msg)) {
    return 'Error de autenticación: verifica que estés logueado.';
  }
  return msg;
}

export default function CalendarScreen() {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [streams, setStreams] = useState([]);
  const [loading, setLoading] = useState(true);
  const groups = loadGroups();
  const [mobileView, setMobileView] = useState('list'); // 'list' | 'month'

  const [newModal, setNewModal]     = useState(null);
  const [selected, setSelected]     = useState(null);
  const [editModal, setEditModal]   = useState(null);
  const [debriefStream, setDebriefStream] = useState(null);

  const fetchStreams = useCallback(async () => {
    setLoading(true);
    const firstDay = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const lastDay  = `${year}-${String(month + 1).padStart(2, '0')}-${getDaysInMonth(year, month)}`;
    console.log('📅 Cargando streams:', firstDay, '→', lastDay);
    const { data, error } = await supabase.from('streams').select('*').eq('user_id', user.id)
      .gte('date', firstDay).lte('date', lastDay).order('date');
    if (error) console.error('❌', formatSupabaseError(error));
    setStreams(data || []);
    setLoading(false);
  }, [user.id, year, month]);

  useEffect(() => { fetchStreams(); }, [fetchStreams]);

  const prevMonth = () => { if (month === 0) { setYear(y => y - 1); setMonth(11); } else setMonth(m => m - 1); };
  const nextMonth = () => { if (month === 11) { setYear(y => y + 1); setMonth(0); } else setMonth(m => m + 1); };

  const streamsByDate = {};
  for (const s of streams) {
    if (!streamsByDate[s.date]) streamsByDate[s.date] = [];
    streamsByDate[s.date].push(s);
  }

  const daysInMonth = getDaysInMonth(year, month);
  const firstDow    = getFirstDayOfWeek(year, month);
  const todayStr    = now.toISOString().slice(0, 10);

  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length < 42) cells.push(null);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleCreateStream = async (data) => {
    try {
      console.log('📝 Creando stream:', data.title);
      const { data: inserted, error } = await supabase
        .from('streams').insert([{ ...data, user_id: user.id }]).select().single();
      if (error) throw new Error(formatSupabaseError(error));
      console.log('✅ Stream creado:', inserted.id);
      setStreams((prev) => [...prev, inserted]);
      setNewModal(null);
    } catch (err) {
      console.error('❌', err.message);
      alert('❌ Error al crear stream:\n\n' + err.message);
    }
  };

  const handleUpdateStream = async (data, silent = false) => {
    try {
      console.log('📝 Actualizando stream:', data.id);
      const { data: updated, error } = await supabase
        .from('streams').update(data).eq('id', data.id).select().single();
      if (error) throw new Error(formatSupabaseError(error));
      console.log('✅ Stream actualizado:', updated.id);
      setStreams((prev) => prev.map((s) => s.id === updated.id ? updated : s));
      if (selected?.id === updated.id) setSelected(updated);
      if (!silent) setEditModal(null);
    } catch (err) {
      console.error('❌', err.message);
      alert('❌ Error al actualizar stream:\n\n' + err.message);
    }
  };

  const handleDeleteStream = async (stream) => {
    if (!confirm(`¿Eliminar "${stream.title}"?`)) return;
    try {
      console.log('🗑️ Eliminando stream:', stream.id);
      const { error } = await supabase.from('streams').delete().eq('id', stream.id);
      if (error) throw new Error(formatSupabaseError(error));
      console.log('✅ Stream eliminado');
      setStreams((prev) => prev.filter((s) => s.id !== stream.id));
      setSelected(null);
    } catch (err) {
      console.error('❌', err.message);
      alert('❌ Error al eliminar stream:\n\n' + err.message);
    }
  };

  const handleComplete = (stream) => {
    setSelected(null);
    setDebriefStream(stream);
  };

  const handleSaveDebrief = async (debriefData) => {
    try {
      console.log('📝 Guardando debrief para stream:', debriefStream.id);
      const { error } = await supabase.from('debriefs').insert([{
        ...debriefData, user_id: user.id, stream_id: debriefStream.id
      }]);
      if (error) throw new Error(formatSupabaseError(error));

      // Mark stream as done using the actual DB column name
      await handleUpdateStream({
        ...debriefStream,
        done: true,
        done_at: new Date().toISOString(),
      }, true);

      console.log('✅ Debrief guardado y stream marcado como completado');
      setDebriefStream(null);
      fetchStreams();
    } catch (err) {
      console.error('❌', err.message);
      alert('❌ Error al guardar debrief:\n\n' + err.message);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  // ── Mobile list view: sorted streams for the current month ──────────────
  const monthStreams = [...streams].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className={`${isMobile ? 'p-3' : 'p-4 sm:p-8'} h-full flex flex-col mx-auto`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-4 sm:mb-8 flex-shrink-0 gap-2">
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          <h1 className="text-xl sm:text-4xl font-black text-white truncate">{MONTHS[month]} {year}</h1>
          <button onClick={() => { setYear(now.getFullYear()); setMonth(now.getMonth()); }}
            className="text-xs sm:text-sm px-2 sm:px-4 py-1.5 sm:py-2.5 rounded-xl border border-brand-500/30 hover:border-brand-500/60 text-brand-400 hover:text-brand-300 font-semibold transition flex-shrink-0">
            Hoy
          </button>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-3">
          {/* Mobile: list/month toggle */}
          {isMobile && (
            <button onClick={() => setMobileView(v => v === 'list' ? 'month' : 'list')}
              className="w-9 h-9 rounded-xl border border-white/10 flex items-center justify-center text-gray-400 hover:text-white text-sm transition">
              {mobileView === 'list' ? '📅' : '📋'}
            </button>
          )}
          <button onClick={prevMonth} className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl border border-white/10 hover:border-brand-500/40 flex items-center justify-center text-lg sm:text-xl text-gray-400 hover:text-white hover:bg-white/5 transition">‹</button>
          <button onClick={nextMonth} className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl border border-white/10 hover:border-brand-500/40 flex items-center justify-center text-lg sm:text-xl text-gray-400 hover:text-white hover:bg-white/5 transition">›</button>
          <button onClick={() => setNewModal({ date: todayStr })}
            className="flex items-center gap-1 sm:gap-2 px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs sm:text-sm font-bold transition shadow-lg shadow-brand-600/20">
            <span className="hidden sm:inline">+ Nuevo stream</span>
            <span className="sm:hidden">+ Stream</span>
          </button>
        </div>
      </div>

      {/* ── Mobile list view ─────────────────────────────────────────────── */}
      {isMobile && mobileView === 'list' && (
        <div className="flex-1 overflow-y-auto space-y-2">
          {loading ? (
            <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
          ) : monthStreams.length === 0 ? (
            <div className="text-center py-16 space-y-3">
              <p className="text-3xl">📅</p>
              <p className="text-gray-500 text-sm">Sin streams este mes</p>
              <button onClick={() => setNewModal({ date: todayStr })} className="text-brand-400 text-sm">+ Nuevo stream</button>
            </div>
          ) : (
            monthStreams.map((s) => {
              const color = getGroupColorById(s.group_id, groups);
              const groupName = getGroupNameById(s.group_id, groups);
              const dateStr = new Date(s.date + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
              const isToday = s.date === todayStr;
              return (
                <motion.button key={s.id} onClick={() => setSelected(s)} whileHover={{ x: 2 }}
                  className={`w-full flex items-center gap-3 p-3.5 rounded-2xl border transition-all text-left
                    ${s.done ? 'border-white/5 opacity-60' : isToday ? 'border-brand-500/50 bg-brand-900/20' : 'border-white/8 bg-white/2 hover:border-white/15'}`}>
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-sm font-black"
                    style={{ background: `${color}22`, color, border: `1.5px solid ${color}44` }}>
                    {s.date.slice(8)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-semibold truncate ${s.done ? 'line-through text-gray-500' : 'text-white'}`}>{s.title}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{dateStr} · <span style={{ color }}>{groupName}</span></p>
                  </div>
                  {s.done && <span className="text-[10px] text-green-400">✓</span>}
                </motion.button>
              );
            })
          )}
        </div>
      )}

      {/* ── Month grid (desktop always, mobile when toggled to 'month') ──── */}
      {(!isMobile || mobileView === 'month') && (
        <>
      {/* Day headers */}
      <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2 sm:mb-3 flex-shrink-0 px-0.5 sm:px-1">
        {(isMobile ? DAYS_SHORT : DAYS).map((d) => (
          <div key={d} className="text-center text-[10px] sm:text-xs font-bold text-gray-500 uppercase tracking-widest py-1 sm:py-2">{d}</div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 gap-1 sm:gap-2 flex-1 px-0.5 sm:px-1">
        {cells.map((day, idx) => {
          if (!day) return <div key={`empty-${idx}`} className="min-h-[60px] sm:min-h-[120px] lg:min-h-[160px]" />;
          const dateStr = toDateStr(year, month, day);
          const dayStreams = streamsByDate[dateStr] || [];
          const isToday = dateStr === todayStr;
          const isPast = dateStr < todayStr && !isToday;

          return (
            <motion.div
              key={dateStr}
              onClick={() => dayStreams.length === 0 && setNewModal({ date: dateStr })}
              whileHover={{ scale: 1.01 }}
              className={`min-h-[60px] sm:min-h-[120px] lg:min-h-[160px] rounded-xl sm:rounded-2xl p-1.5 sm:p-3 border-2 transition-all cursor-pointer group flex flex-col gap-1
                ${isToday
                  ? 'border-brand-500 bg-brand-900/30 shadow-lg shadow-brand-500/10'
                  : isPast
                  ? 'border-gray-700/40 bg-white/[0.01]'
                  : 'border-white/5 hover:border-white/15 hover:bg-white/5'}`}
            >
              {/* Day number */}
              <div className={`text-xs sm:text-sm font-black w-6 h-6 sm:w-8 sm:h-8 flex items-center justify-center rounded-md sm:rounded-lg flex-shrink-0
                ${isToday
                  ? 'bg-brand-500 text-white shadow-lg shadow-brand-500/30'
                  : 'text-gray-400 group-hover:text-white bg-white/5 group-hover:bg-white/10'}`}>
                {day}
              </div>

              {/* Stream chips — dots only on mobile, full chips on desktop */}
              <div className="flex flex-col gap-0.5 sm:gap-1 flex-1 min-h-0 overflow-hidden">
                {isMobile ? (
                  /* Mobile: colored dots */
                  <div className="flex flex-wrap gap-1 px-0.5 pt-0.5">
                    {dayStreams.slice(0, 3).map((s) => {
                      const color = getGroupColorById(s.group_id, groups);
                      return (
                        <button key={s.id} onClick={(e) => { e.stopPropagation(); setSelected(s); }}
                          className="w-2 h-2 rounded-full flex-shrink-0 active:scale-150 transition-transform"
                          style={{ background: color }} />
                      );
                    })}
                    {dayStreams.length > 3 && <span className="text-[8px] text-gray-600">+{dayStreams.length - 3}</span>}
                  </div>
                ) : (
                  /* Desktop: full chips */
                  <>
                    {dayStreams.slice(0, 2).map((s) => {
                      const color = getGroupColorById(s.group_id, groups);
                      const groupName = getGroupNameById(s.group_id, groups);
                      const isDone = s.done;
                      return (
                        <motion.button key={s.id}
                          onClick={(e) => { e.stopPropagation(); setSelected(s); }}
                          whileHover={{ scale: 1.03, x: 2 }}
                          className="w-full text-left rounded-xl transition-all overflow-hidden flex-shrink-0"
                          style={{ background: `${color}18`, border: `1.5px solid ${color}${isDone ? '40' : '55'}`, opacity: isDone ? 0.55 : 1 }}
                        >
                          <div className="px-2 pt-1.5 flex items-center gap-1">
                            <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: color }} />
                            <span className="text-[9px] font-semibold truncate tracking-wide" style={{ color }}>{groupName}</span>
                            {isDone && <span className="ml-auto text-[9px] text-green-400 flex-shrink-0">✓</span>}
                          </div>
                          <p className="px-2 pb-1.5 pt-0.5 text-[11px] font-bold text-white leading-snug"
                            style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', textDecoration: isDone ? 'line-through' : 'none' }}>
                            {s.title}
                          </p>
                        </motion.button>
                      );
                    })}
                    {dayStreams.length > 2 && (
                      <motion.button onClick={(e) => { e.stopPropagation(); setSelected(dayStreams[0]); }} whileHover={{ scale: 1.03 }}
                        className="w-full text-left text-[10px] px-2 py-1 rounded-lg font-semibold text-brand-400 bg-brand-900/20 border border-brand-700/40 transition flex-shrink-0">
                        +{dayStreams.length - 2} más
                      </motion.button>
                    )}
                  </>
                )}

                {dayStreams.length === 0 && !isMobile && (
                  <div className="opacity-0 group-hover:opacity-100 transition text-[10px] text-gray-600 text-center flex-1 flex items-center justify-center font-medium">
                    ➕ Agregar
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
      </> /* end month grid */
      )}

      {/* Modals */}
      <AnimatePresence>
        {newModal && (
          <StreamFormModal initial={{ date: newModal.date }} onSave={handleCreateStream} onClose={() => setNewModal(null)} />
        )}
        {editModal && (
          <StreamFormModal initial={editModal} onSave={(data) => handleUpdateStream({ ...editModal, ...data })} onClose={() => setEditModal(null)} />
        )}
        {selected && (
          <StreamDetailPanel
            stream={selected}
            groups={groups}
            onClose={() => setSelected(null)}
            onEdit={(data, silent) => {
              if (typeof data === 'object' && data.id) handleUpdateStream(data, silent);
              else { setSelected(null); setEditModal(selected); }
            }}
            onComplete={() => handleComplete(selected)}
            onDelete={() => handleDeleteStream(selected)}
          />
        )}
        {debriefStream && (
          <DebriefModal stream={debriefStream} onSave={handleSaveDebrief} onClose={() => setDebriefStream(null)} />
        )}
      </AnimatePresence>
    </div>
  );
}
