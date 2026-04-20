/**
 * IdeasScreen.jsx — Solo stream ideas with AI generation.
 */
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { aiSoloIdeas, hasApiKey } from '../lib/anthropic';

const CATEGORIES = ['Gaming', 'Reacción', 'Stake', 'Chill', 'IRL', 'Otro'];

function IdeaCard({ idea, onDelete }) {
  const COLORS = { Gaming: '#6366f1', Reacción: '#ec4899', Stake: '#22c55e', Chill: '#f97316', IRL: '#eab308', Otro: '#94a3b8' };
  const color = COLORS[idea.category] || '#94a3b8';
  return (
    <motion.div layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="card p-4 space-y-2 card-hover">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border"
            style={{ background: `${color}22`, color, borderColor: `${color}44` }}>
            {idea.category}
          </span>
        </div>
        <button onClick={() => onDelete(idea.id)} className="text-gray-700 hover:text-red-400 transition text-sm leading-none flex-shrink-0">×</button>
      </div>
      <h3 className="font-bold text-white text-sm leading-snug">{idea.title}</h3>
      {idea.notes && <p className="text-xs text-gray-500 leading-relaxed">{idea.notes}</p>}
    </motion.div>
  );
}

export default function IdeasScreen() {
  const { user } = useAuth();
  const [ideas, setIdeas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterCat, setFilterCat] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', category: 'Gaming', notes: '' });
  const [aiLoading, setAiLoading] = useState(false);
  const [aiModal, setAiModal] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState([]);
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    supabase.from('solo_ideas').select('*').eq('user_id', user.id).order('created_at', { ascending: false })
      .then(({ data }) => { setIdeas(data || []); setLoading(false); });
  }, [user.id]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    try {
      console.log('💡 Agregando idea:', form.title);
      // Optimistic UI
      const temp = { id: `tmp-${Date.now()}`, ...form, user_id: user.id, created_at: new Date().toISOString() };
      setIdeas((prev) => [temp, ...prev]);
      setForm({ title: '', category: 'Gaming', notes: '' });
      setShowForm(false);

      const { data, error } = await supabase.from('solo_ideas').insert([{ ...form, user_id: user.id }]).select().single();

      if (error) {
        throw new Error(`Error al agregar idea: ${error.message}`);
      }

      if (data) {
        console.log('✅ Idea guardada:', data.id);
        setIdeas((prev) => prev.map((i) => i.id === temp.id ? data : i));
      }
    } catch (err) {
      console.error('❌ Error agregando idea:', err);
      alert('❌ Error al agregar idea:\n\n' + err.message);
      // Rollback optimistic UI
      setIdeas((prev) => prev.filter((i) => !i.id.startsWith('tmp-')));
    }
  };

  const handleDelete = async (id) => {
    try {
      console.log('🗑️ Eliminando idea:', id);
      const { error } = await supabase.from('solo_ideas').delete().eq('id', id);

      if (error) {
        throw new Error(`Error al eliminar idea: ${error.message}`);
      }

      console.log('✅ Idea eliminada');
      setIdeas((prev) => prev.filter((i) => i.id !== id));
    } catch (err) {
      console.error('❌ Error eliminando idea:', err);
      alert('❌ Error al eliminar idea:\n\n' + err.message);
    }
  };

  const handleAiIdeas = async () => {
    if (!hasApiKey()) {
      setAiError('Configura tu Anthropic API Key en ⚙️ Settings.');
      setAiModal(true);
      return;
    }
    setAiLoading(true); setAiModal(true); setAiSuggestions([]); setAiError('');
    try {
      const suggestions = await aiSoloIdeas(CATEGORIES);
      setAiSuggestions(suggestions);
    } catch (e) { setAiError(e.message); }
    finally { setAiLoading(false); }
  };

  const handleAddFromAi = async (s) => {
    const temp = { id: `tmp-${Date.now()}`, ...s, user_id: user.id, created_at: new Date().toISOString() };
    setIdeas((prev) => [temp, ...prev]);
    const { data } = await supabase.from('solo_ideas').insert([{ title: s.title, category: s.category, notes: s.notes, user_id: user.id }]).select().single();
    if (data) setIdeas((prev) => prev.map((i) => i.id === temp.id ? data : i));
  };

  const filtered = filterCat ? ideas.filter((i) => i.category === filterCat) : ideas;

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-2xl font-bold text-white">💡 Ideas Solo</h1>
        <div className="flex gap-2">
          <motion.button onClick={handleAiIdeas} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600/20 to-purple-600/20 border border-fuchsia-500/30 text-fuchsia-300 text-sm font-semibold transition">
            ✨ Pedir ideas a la IA
          </motion.button>
          <button onClick={() => setShowForm(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-bold transition">
            + Nueva idea
          </button>
        </div>
      </div>

      {/* Category filter */}
      <div className="flex gap-2 flex-wrap mb-5">
        <button onClick={() => setFilterCat('')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${!filterCat ? 'bg-brand-600 text-white' : 'border border-white/10 text-gray-400 hover:text-white'}`}>
          Todas
        </button>
        {CATEGORIES.map((c) => (
          <button key={c} onClick={() => setFilterCat(filterCat === c ? '' : c)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${filterCat === c ? 'bg-brand-600 text-white' : 'border border-white/10 text-gray-400 hover:text-white'}`}>
            {c}
          </button>
        ))}
      </div>

      {/* New idea form */}
      <AnimatePresence>
        {showForm && (
          <motion.form onSubmit={handleAdd} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="card p-4 mb-5 space-y-3">
            <input required value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Título de la idea..."
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-brand-500 transition" />
            <div className="flex gap-3">
              <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-gray-300 focus:outline-none focus:border-brand-500 transition">
                {CATEGORIES.map((c) => <option key={c} value={c} style={{ background: '#151521' }}>{c}</option>)}
              </select>
              <input value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Notas (opcional)"
                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-brand-500 transition" />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="flex-1 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-bold transition">Agregar</button>
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-xl border border-white/10 text-gray-400 hover:text-white text-sm transition">Cancelar</button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Ideas grid */}
      {loading ? (
        <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <AnimatePresence>
            {filtered.length === 0 ? (
              <div className="col-span-3 text-center py-12 text-gray-600">
                <p className="text-3xl mb-3">💡</p>
                <p>Sin ideas todavía · Prueba pedir ideas a la IA</p>
              </div>
            ) : filtered.map((idea) => (
              <IdeaCard key={idea.id} idea={idea} onDelete={handleDelete} />
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* AI Modal */}
      <AnimatePresence>
        {aiModal && (
          <>
            <motion.div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setAiModal(false)} />
            <motion.div className="fixed inset-0 flex items-center justify-center z-50 p-4"
              initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
              <div className="bg-surface rounded-3xl w-full max-w-md shadow-2xl border border-fuchsia-900/30 overflow-hidden">
                <div className="flex items-center justify-between px-6 py-4 border-b border-white/5">
                  <div>
                    <h2 className="text-base font-bold text-white">✨ Ideas generadas por IA</h2>
                    <p className="text-xs text-gray-500 mt-0.5">Claude {aiLoading ? 'está pensando...' : `generó ${aiSuggestions.length} ideas`}</p>
                  </div>
                  <button onClick={() => setAiModal(false)} className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition text-lg">×</button>
                </div>
                <div className="p-4 space-y-3 max-h-[60vh] overflow-y-auto">
                  {aiLoading && <div className="py-8 flex justify-center"><div className="w-8 h-8 border-2 border-fuchsia-500 border-t-transparent rounded-full animate-spin" /></div>}
                  {aiError && <p className="text-sm text-amber-400 bg-amber-900/20 border border-amber-800/30 rounded-xl px-4 py-3">⚠️ {aiError}</p>}
                  {aiSuggestions.map((s, i) => (
                    <div key={i} className="card p-3 space-y-1.5 card-hover">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-white">{s.title}</p>
                        <span className="text-[10px] text-fuchsia-300 bg-fuchsia-900/30 px-2 py-0.5 rounded-full border border-fuchsia-700/30 flex-shrink-0">{s.category}</span>
                      </div>
                      <p className="text-xs text-gray-500">{s.notes}</p>
                      <button onClick={() => { handleAddFromAi(s); setAiSuggestions((p) => p.filter((_, idx) => idx !== i)); }}
                        className="text-xs text-brand-400 hover:text-brand-300 transition font-medium">
                        + Agregar a mis ideas
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
