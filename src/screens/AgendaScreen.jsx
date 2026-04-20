/**
 * AgendaScreen.jsx — Chronological list view of streams, grouped by month.
 */
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import StreamFormModal from '../components/streams/StreamFormModal';
import StreamDetailPanel from '../components/streams/StreamDetailPanel';
import DebriefModal from '../components/streams/DebriefModal';
import { loadGroups, getGroupColorById, getGroupNameById } from '../lib/groups';
import { SkeletonStreamList } from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';

const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

function formatSupabaseError(error) {
  const msg = error?.message || String(error);
  if (/column .* does not exist|Could not find/.test(msg)) {
    const col = msg.match(/["']([^"']+)["']/)?.[1] || 'desconocida';
    return `Error de estructura: la columna "${col}" no existe en tu base de datos.`;
  }
  if (/row.level security|permission denied|not authorized/i.test(msg)) {
    return 'Error de autenticación: verifica que estés logueado correctamente.';
  }
  return msg;
}

export default function AgendaScreen() {
  const { user } = useAuth();
  const [streams, setStreams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterGroup, setFilterGroup] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [selected, setSelected] = useState(null);
  const [editModal, setEditModal] = useState(null);
  const [debriefStream, setDebriefStream] = useState(null);
  const [newModal, setNewModal] = useState(false);
  const groups = loadGroups();

  const fetchStreams = async () => {
    setLoading(true);
    const { data, error } = await supabase.from('streams').select('*').eq('user_id', user.id).order('date');
    if (error) console.error('❌ Error cargando streams:', formatSupabaseError(error));
    setStreams(data || []);
    setLoading(false);
  };
  useEffect(() => { fetchStreams(); }, []);

  // Cmd+N shortcut from AppLayout fires sessionStorage flag
  useEffect(() => {
    if (sessionStorage.getItem('sc:open-new-stream')) {
      sessionStorage.removeItem('sc:open-new-stream');
      setNewModal(true);
    }
  }, []);

  const filtered = streams.filter((s) => {
    if (filterGroup && s.group_id !== filterGroup) return false;
    if (filterStatus === 'pending' && s.done) return false;
    if (filterStatus === 'done' && !s.done) return false;
    return true;
  });

  // Group by YYYY-MM
  const grouped = {};
  for (const s of filtered) {
    const key = s.date.slice(0, 7);
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(s);
  }
  const sortedKeys = Object.keys(grouped).sort();

  const handleCreateStream = async (data) => {
    try {
      console.log('📝 Creando stream:', data);
      const { data: inserted, error } = await supabase.from('streams').insert([{ ...data, user_id: user.id }]).select().single();

      if (error) {
        const friendly = formatSupabaseError(error);
        console.error('❌ Error creando stream:', friendly);
        throw new Error(friendly);
      }

      console.log('✅ Stream creado:', inserted.id);
      setStreams((prev) => [...prev, inserted].sort((a, b) => a.date.localeCompare(b.date)));
      setNewModal(false);
      toast.success('Stream creado');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleUpdateStream = async (data, silent = false) => {
    try {
      const { data: updated, error } = await supabase.from('streams').update(data).eq('id', data.id).select().single();

      if (error) {
        const friendly = formatSupabaseError(error);
        throw new Error(friendly);
      }

      setStreams((prev) => prev.map((s) => s.id === updated.id ? updated : s));
      if (selected?.id === updated.id) setSelected(updated);
      if (!silent) { setEditModal(null); toast.success('Stream actualizado'); }
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDeleteStream = async (stream) => {
    if (!confirm(`¿Eliminar "${stream.title}"?`)) return;
    try {
      const { error } = await supabase.from('streams').delete().eq('id', stream.id);

      if (error) {
        const friendly = formatSupabaseError(error);
        throw new Error(friendly);
      }

      setStreams((prev) => prev.filter((s) => s.id !== stream.id));
      setSelected(null);
      toast.success('Stream eliminado');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleSaveDebrief = async (debriefData) => {
    try {
      const { error } = await supabase.from('debriefs').insert([{ ...debriefData, user_id: user.id, stream_id: debriefStream.id }]);

      if (error) {
        const friendly = formatSupabaseError(error);
        throw new Error(friendly);
      }

      await handleUpdateStream({ ...debriefStream, done: true, done_at: new Date().toISOString() }, true);
      setDebriefStream(null);
      fetchStreams();
      toast.success('¡Stream completado!');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-4 sm:mb-5">
        <h1 className="text-xl sm:text-2xl font-bold text-white">📋 Agenda</h1>
        <button onClick={() => setNewModal(true)}
          className="flex items-center gap-2 px-3 sm:px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-bold transition min-h-[44px]">
          + Nuevo stream
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 sm:gap-3 flex-wrap mb-4 sm:mb-6">
        <select value={filterGroup} onChange={(e) => setFilterGroup(e.target.value)}
          className="bg-surface border border-white/10 rounded-xl px-3 py-2 text-sm text-gray-300 focus:outline-none focus:border-brand-500 transition">
          <option value="" style={{ background: '#151521' }}>Todos los grupos</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id} style={{ background: '#151521' }}>{g.name}</option>
          ))}
        </select>
        {[['all', 'Todos'], ['pending', 'Pendientes'], ['done', 'Completados']].map(([v, l]) => (
          <button key={v} onClick={() => setFilterStatus(v)}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition
              ${filterStatus === v ? 'bg-brand-600 text-white' : 'border border-white/10 text-gray-400 hover:text-white hover:border-white/20'}`}>
            {l}
          </button>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <SkeletonStreamList count={5} />
      ) : sortedKeys.length === 0 ? (
        <EmptyState
          type="streams"
          title="No hay streams"
          description={filterGroup || filterStatus !== 'all' ? 'Prueba con otros filtros' : 'Crea tu primer stream para empezar a planificar'}
          action={filterGroup || filterStatus !== 'all' ? undefined : () => setNewModal(true)}
          actionLabel="+ Crear stream"
          size="lg"
        />
      ) : (
        <div className="space-y-6">
          {sortedKeys.map((key) => {
            const [y, m] = key.split('-');
            const monthLabel = `${MONTHS[parseInt(m) - 1]} ${y}`;
            return (
              <div key={key} className="space-y-2">
                <h2 className="text-xs font-bold text-gray-500 uppercase tracking-widest px-1">{monthLabel}</h2>
                {grouped[key].map((s) => {
                  const color = getGroupColorById(s.group_id, groups);
                  const groupName = getGroupNameById(s.group_id, groups);
                  const dateStr = new Date(s.date + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
                  const isPast = s.date < today;
                  return (
                    <motion.button key={s.id} onClick={() => setSelected(s)}
                      whileHover={{ x: 2 }}
                      className={`w-full flex items-center gap-3 sm:gap-4 p-3 sm:p-4 rounded-2xl border transition-all text-left min-h-[64px]
                        ${s.done ? 'border-white/3 opacity-60' : isPast ? 'border-orange-800/30 bg-orange-900/5' : 'border-white/5 hover:border-brand-500/30 bg-surface'}`}>
                      <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center flex-shrink-0 text-sm font-bold"
                        style={{ background: `${color}22`, color, border: `1px solid ${color}44` }}>
                        {s.date.slice(8)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className={`font-semibold text-sm ${s.done ? 'text-gray-500 line-through' : 'text-white'}`}>{s.title}</p>
                          {s.done && <span className="text-[10px] bg-green-900/30 text-green-400 border border-green-800/30 px-1.5 py-0.5 rounded-full flex-shrink-0">✓</span>}
                          {!s.done && isPast && <span className="text-[10px] bg-orange-900/30 text-orange-400 border border-orange-800/30 px-1.5 py-0.5 rounded-full flex-shrink-0">Pasado</span>}
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">{dateStr} · <span style={{ color }}>{groupName}</span></p>
                        {s.tags?.length > 0 && <div className="flex gap-1 mt-1 flex-wrap">
                          {s.tags.map((t) => <span key={t} className="text-[10px] text-gray-600 bg-white/5 rounded px-1.5 py-0.5">#{t}</span>)}
                        </div>}
                      </div>
                      <span className="text-gray-700">›</span>
                    </motion.button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      <AnimatePresence>
        {newModal && <StreamFormModal onSave={handleCreateStream} onClose={() => setNewModal(false)} />}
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
            onComplete={() => { setSelected(null); setDebriefStream(selected); }}
            onDelete={() => handleDeleteStream(selected)}
          />
        )}
        {debriefStream && <DebriefModal stream={debriefStream} onSave={handleSaveDebrief} onClose={() => setDebriefStream(null)} />}
      </AnimatePresence>
    </div>
  );
}
