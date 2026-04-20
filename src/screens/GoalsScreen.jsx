/**
 * GoalsScreen.jsx — Equipment / setup savings goals with AI-generated suggestions.
 */
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { askClaude, hasApiKey } from '../lib/anthropic';

const CATEGORIES = ['Cámara', 'Audio', 'Iluminación', 'Conectividad', 'Otro'];
const CAT_ICONS = { Cámara: '📷', Audio: '🎙️', Iluminación: '💡', Conectividad: '📶', Otro: '🛒' };

const CONTENT_TYPES = ['IRL', 'Gaming', 'Reacción', 'Variety'];
const LIMITATIONS = ['Audio', 'Video', 'Conectividad', 'Iluminación', 'Otro'];
const PRIORITIES = ['Calidad visual', 'Audio profesional', 'Movilidad IRL', 'Estabilidad de conexión'];

function GoalCard({ goal, onAddSavings, onDelete }) {
  const pct = Math.min(100, goal.target_amount > 0 ? Math.round((goal.saved_amount / goal.target_amount) * 100) : 0);
  const done = pct >= 100;
  return (
    <motion.div layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}
      className={`card p-5 space-y-3 card-hover ${done ? 'border-green-700/30 bg-green-900/5' : ''}`}>
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xl">{CAT_ICONS[goal.category] || '🛒'}</span>
          <div>
            <p className="font-bold text-white text-sm">{goal.name}</p>
            <p className="text-xs text-gray-600">{goal.category}</p>
          </div>
        </div>
        <button onClick={() => onDelete(goal.id)} className="text-gray-700 hover:text-red-400 transition text-lg leading-none">×</button>
      </div>

      {/* AI reason badge */}
      {goal.ai_reason && (
        <p className="text-[11px] text-fuchsia-400 bg-fuchsia-900/20 border border-fuchsia-800/30 rounded-lg px-2.5 py-1.5 leading-relaxed">
          ✨ {goal.ai_reason}
        </p>
      )}

      {/* Progress bar */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span className="text-gray-400">
            <span className={`font-bold text-sm ${done ? 'text-green-300' : 'text-white'}`}>${goal.saved_amount?.toLocaleString()}</span>
            <span className="text-gray-600"> / ${goal.target_amount?.toLocaleString()}</span>
          </span>
          <span className={`font-bold ${done ? 'text-green-400' : 'text-brand-300'}`}>{pct}%</span>
        </div>
        <div className="w-full h-2.5 bg-gray-800 rounded-full overflow-hidden">
          <motion.div
            className={`h-full rounded-full ${done ? 'bg-green-500' : 'bg-gradient-to-r from-brand-600 to-brand-400'}`}
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
          />
        </div>
      </div>

      {done ? (
        <div className="text-center text-xs text-green-400 font-semibold">✅ Meta alcanzada!</div>
      ) : (
        <button onClick={() => onAddSavings(goal)}
          className="w-full py-2 rounded-xl border border-brand-500/30 hover:border-brand-500/60 text-brand-400 hover:text-brand-300 text-xs font-semibold transition">
          + Agregar ahorro
        </button>
      )}
    </motion.div>
  );
}

// ─── AI Goals Modal ───────────────────────────────────────────────────────────

function AiGoalsModal({ user, onGoalsGenerated, onClose }) {
  const [step, setStep] = useState('form'); // 'form' | 'loading' | 'results'
  const [answers, setAnswers] = useState({
    contentType: 'Gaming',
    limitation: 'Audio',
    budget: 2000,
    priority: 'Audio profesional',
  });
  const [generatedGoals, setGeneratedGoals] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleGenerate = async () => {
    if (!hasApiKey()) {
      setError('Configura tu Anthropic API Key en ⚙️ Settings primero.');
      return;
    }
    setStep('loading');
    setError('');
    try {
      // Fetch stream activity from last 60 days
      const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const { data: recentStreams } = await supabase
        .from('streams')
        .select('avg_viewers')
        .eq('user_id', user.id)
        .gte('date', since);

      const streamCount = recentStreams?.length || 0;
      const withViewers = (recentStreams || []).filter((s) => s.avg_viewers);
      const avgViewers = withViewers.length
        ? Math.round(withViewers.reduce((sum, s) => sum + s.avg_viewers, 0) / withViewers.length)
        : 0;

      const prompt = `Eres un asesor técnico de equipamiento para streamers. Analiza este perfil:
- Tipo de contenido: ${answers.contentType}
- Limitación técnica actual: ${answers.limitation}
- Presupuesto mensual: $${answers.budget} MXN
- Prioridad de mejora: ${answers.priority}
- Actividad: ${streamCount} streams en los últimos 2 meses, promedio ${avgViewers} viewers

Genera una lista de 3-5 metas de equipamiento específicas con:
- Nombre del producto/categoría exacta
- Precio estimado en MXN
- Por qué es relevante para este streamer
- Orden de prioridad (1 = más urgente)
- Categoría (Cámara, Audio, Iluminación, Conectividad u Otro)

Responde SOLO con un JSON así (sin markdown, sin texto extra):
[
  {
    "name": "Shure MV7 Micrófono Dinámico",
    "category": "Audio",
    "price": 5500,
    "reason": "Audio profesional para IRL sin ruido ambiental",
    "priority": 1
  }
]`;

      console.log('🤖 Generando metas con IA...');
      const text = await askClaude(prompt, { maxTokens: 1200 });
      const match = text.match(/\[[\s\S]*\]/);
      if (!match) throw new Error('Claude no devolvió JSON válido. Intenta de nuevo.');
      const goals = JSON.parse(match[0]);
      if (!Array.isArray(goals) || goals.length === 0) throw new Error('No se generaron metas. Intenta de nuevo.');
      setGeneratedGoals(goals.sort((a, b) => a.priority - b.priority));
      setStep('results');
    } catch (err) {
      console.error('❌ Error generando metas:', err);
      setError(err.message);
      setStep('form');
    }
  };

  const handleSaveGoals = async () => {
    setSaving(true);
    try {
      const rows = generatedGoals.map((g) => ({
        name: g.name,
        category: g.category || 'Otro',
        target_amount: g.price || 0,
        saved_amount: 0,
        ai_reason: g.reason || null,
        user_id: user.id,
      }));

      console.log('💾 Guardando', rows.length, 'metas en Supabase...');
      const { data, error } = await supabase.from('setup_goals').insert(rows).select();

      if (error) {
        // ai_reason column might not exist yet — retry without it
        if (/ai_reason|column/.test(error.message)) {
          console.warn('⚠️ Columna ai_reason no existe, guardando sin ella...');
          const rowsNoReason = rows.map(({ ai_reason, ...r }) => r);
          const { data: d2, error: e2 } = await supabase.from('setup_goals').insert(rowsNoReason).select();
          if (e2) throw new Error(e2.message);
          onGoalsGenerated(d2 || []);
        } else {
          throw new Error(error.message);
        }
      } else {
        onGoalsGenerated(data || []);
      }

      console.log('✅ Metas guardadas');
      onClose();
    } catch (err) {
      console.error('❌ Error guardando metas:', err);
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <motion.div className="fixed inset-0 bg-black/70 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.div className="fixed inset-0 flex items-center justify-center z-50 p-4"
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
        <div className="bg-surface rounded-3xl w-full max-w-lg shadow-2xl border border-white/5 overflow-hidden max-h-[90vh] flex flex-col">
          <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 flex-shrink-0">
            <h2 className="text-lg font-bold text-white">✨ Generar metas con IA</h2>
            <button onClick={onClose} className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition text-lg">×</button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {step === 'loading' && (
              <div className="flex flex-col items-center justify-center py-12 gap-4">
                <div className="w-10 h-10 border-2 border-fuchsia-400 border-t-transparent rounded-full animate-spin" />
                <p className="text-gray-400 text-sm">Analizando tu perfil y generando metas...</p>
              </div>
            )}

            {step === 'form' && (
              <>
                {error && (
                  <div className="text-xs text-red-400 bg-red-900/20 border border-red-800/30 rounded-xl px-3 py-2">
                    ⚠️ {error}
                  </div>
                )}

                {/* Q1 */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wide">¿Qué tipo de contenido haces principalmente?</label>
                  <div className="grid grid-cols-2 gap-2">
                    {CONTENT_TYPES.map((t) => (
                      <button key={t} type="button" onClick={() => setAnswers(a => ({ ...a, contentType: t }))}
                        className={`py-2.5 rounded-xl border text-sm font-medium transition
                          ${answers.contentType === t ? 'bg-brand-600 border-brand-500 text-white' : 'border-white/10 text-gray-400 hover:border-white/20 hover:text-white'}`}>
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Q2 */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wide">¿Cuál es tu mayor limitación técnica actual?</label>
                  <div className="grid grid-cols-3 gap-2">
                    {LIMITATIONS.map((l) => (
                      <button key={l} type="button" onClick={() => setAnswers(a => ({ ...a, limitation: l }))}
                        className={`py-2.5 rounded-xl border text-sm font-medium transition
                          ${answers.limitation === l ? 'bg-brand-600 border-brand-500 text-white' : 'border-white/10 text-gray-400 hover:border-white/20 hover:text-white'}`}>
                        {l}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Q3 — Budget slider */}
                <div className="space-y-3">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wide">Presupuesto mensual para equipo</label>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-600 w-8">$0</span>
                    <input
                      type="range" min="0" max="10000" step="500"
                      value={answers.budget}
                      onChange={(e) => setAnswers(a => ({ ...a, budget: parseInt(e.target.value) }))}
                      className="flex-1 accent-brand-500"
                    />
                    <span className="text-xs text-gray-600 w-16 text-right">$10,000</span>
                  </div>
                  <div className="text-center">
                    <span className="text-2xl font-black text-white">${answers.budget.toLocaleString()}</span>
                    <span className="text-gray-500 text-sm ml-1">MXN / mes</span>
                  </div>
                </div>

                {/* Q4 */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-wide">¿Qué aspecto de tu stream quieres mejorar primero?</label>
                  <div className="grid grid-cols-2 gap-2">
                    {PRIORITIES.map((p) => (
                      <button key={p} type="button" onClick={() => setAnswers(a => ({ ...a, priority: p }))}
                        className={`py-2.5 px-3 rounded-xl border text-sm font-medium transition text-left
                          ${answers.priority === p ? 'bg-brand-600 border-brand-500 text-white' : 'border-white/10 text-gray-400 hover:border-white/20 hover:text-white'}`}>
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                <motion.button onClick={handleGenerate}
                  whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.97 }}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-fuchsia-600 to-purple-600 hover:from-fuchsia-500 hover:to-purple-500 text-white font-bold text-sm transition">
                  ✨ Generar mis metas personalizadas
                </motion.button>
              </>
            )}

            {step === 'results' && (
              <>
                <p className="text-xs text-gray-500">Claude generó estas metas basadas en tu perfil. Puedes guardarlas todas o cancelar.</p>
                <div className="space-y-3">
                  {generatedGoals.map((g, i) => (
                    <div key={i} className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-lg">{CAT_ICONS[g.category] || '🛒'}</span>
                          <div>
                            <p className="font-bold text-white text-sm">{g.name}</p>
                            <p className="text-xs text-gray-500">{g.category} · Prioridad {g.priority}</p>
                          </div>
                        </div>
                        <span className="text-brand-300 font-bold text-sm flex-shrink-0">${(g.price || 0).toLocaleString()} MXN</span>
                      </div>
                      <p className="text-xs text-fuchsia-400 bg-fuchsia-900/20 border border-fuchsia-800/30 rounded-lg px-2.5 py-1.5">
                        ✨ {g.reason}
                      </p>
                    </div>
                  ))}
                </div>

                {error && (
                  <div className="text-xs text-red-400 bg-red-900/20 border border-red-800/30 rounded-xl px-3 py-2">
                    ⚠️ {error}
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <button onClick={() => setStep('form')} className="flex-1 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm transition hover:text-white">
                    ← Volver
                  </button>
                  <motion.button onClick={handleSaveGoals} disabled={saving}
                    whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.97 }}
                    className="flex-1 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-sm transition disabled:opacity-60 flex items-center justify-center gap-2">
                    {saving ? (
                      <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />Guardando...</>
                    ) : '💾 Guardar metas'}
                  </motion.button>
                </div>
              </>
            )}
          </div>
        </div>
      </motion.div>
    </>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function GoalsScreen() {
  const { user } = useAuth();
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [savingsModal, setSavingsModal] = useState(null);
  const [savingsAmt, setSavingsAmt] = useState('');
  const [form, setForm] = useState({ name: '', category: 'Cámara', target_amount: '', saved_amount: 0 });

  useEffect(() => {
    supabase.from('setup_goals').select('*').eq('user_id', user.id).order('created_at', { ascending: false })
      .then(({ data }) => { setGoals(data || []); setLoading(false); });
  }, [user.id]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      console.log('🎯 Creando meta:', form.name);
      const newGoal = { ...form, target_amount: parseFloat(form.target_amount), saved_amount: 0, user_id: user.id };
      const temp = { id: `tmp-${Date.now()}`, ...newGoal };

      setGoals((prev) => [temp, ...prev]);
      setShowForm(false);
      setForm({ name: '', category: 'Cámara', target_amount: '', saved_amount: 0 });

      const { data, error } = await supabase.from('setup_goals').insert([newGoal]).select().single();
      if (error) throw new Error(error.message);
      if (data) {
        console.log('✅ Meta creada:', data.id);
        setGoals((prev) => prev.map((g) => g.id === temp.id ? data : g));
      }
    } catch (err) {
      console.error('❌ Error creando meta:', err);
      alert('❌ Error al crear meta:\n\n' + err.message);
      setGoals((prev) => prev.filter((g) => !String(g.id).startsWith('tmp-')));
    }
  };

  const handleAddSavings = async () => {
    const amt = parseFloat(savingsAmt);
    if (!amt || amt <= 0) return;
    try {
      const newSaved = (savingsModal.saved_amount || 0) + amt;
      setGoals((prev) => prev.map((g) => g.id === savingsModal.id ? { ...g, saved_amount: newSaved } : g));
      setSavingsModal(null); setSavingsAmt('');
      const { error } = await supabase.from('setup_goals').update({ saved_amount: newSaved }).eq('id', savingsModal.id);
      if (error) throw new Error(error.message);
      console.log('✅ Ahorro agregado');
    } catch (err) {
      console.error('❌ Error agregando ahorro:', err);
      alert('❌ Error al agregar ahorro:\n\n' + err.message);
    }
  };

  const handleDelete = async (id) => {
    try {
      const { error } = await supabase.from('setup_goals').delete().eq('id', id);
      if (error) throw new Error(error.message);
      setGoals((prev) => prev.filter((g) => g.id !== id));
    } catch (err) {
      console.error('❌ Error eliminando meta:', err);
      alert('❌ Error al eliminar meta:\n\n' + err.message);
    }
  };

  const handleAiGoalsGenerated = (newGoals) => {
    setGoals((prev) => [...newGoals, ...prev]);
  };

  const totalTarget = goals.reduce((a, g) => a + (g.target_amount || 0), 0);
  const totalSaved = goals.reduce((a, g) => a + (g.saved_amount || 0), 0);

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-2xl font-bold text-white">🎯 Metas de Setup</h1>
        <div className="flex gap-2">
          <motion.button onClick={() => setShowAiModal(true)}
            whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600/20 to-purple-600/20 border border-fuchsia-500/30 hover:from-fuchsia-600/30 text-fuchsia-300 text-sm font-bold transition">
            ✨ Generar con IA
          </motion.button>
          <button onClick={() => setShowForm(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-bold transition">
            + Nueva meta
          </button>
        </div>
      </div>

      {/* Summary bar */}
      {goals.length > 0 && (
        <div className="card p-4 mb-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wide">Total ahorrado</p>
            <p className="text-2xl font-black text-white">${totalSaved.toLocaleString()} <span className="text-sm font-normal text-gray-500">/ ${totalTarget.toLocaleString()}</span></p>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-500">Falta</p>
            <p className="text-lg font-bold text-brand-300">${(totalTarget - totalSaved).toLocaleString()}</p>
          </div>
        </div>
      )}

      {/* New goal form */}
      <AnimatePresence>
        {showForm && (
          <motion.form onSubmit={handleCreate} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="card p-5 mb-5 space-y-3">
            <h3 className="font-bold text-white text-sm">Nueva meta</h3>
            <div className="grid grid-cols-2 gap-3">
              <input required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ej: Shure SM7B"
                className="bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-brand-500 transition" />
              <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-gray-300 focus:outline-none focus:border-brand-500 transition">
                {CATEGORIES.map((c) => <option key={c} value={c} style={{ background: '#151521' }}>{c}</option>)}
              </select>
            </div>
            <input required type="number" min="1" value={form.target_amount} onChange={(e) => setForm((f) => ({ ...f, target_amount: e.target.value }))}
              placeholder="Precio objetivo (MXN)"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-brand-500 transition" />
            <div className="flex gap-2">
              <button type="submit" className="flex-1 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-bold transition">Crear meta</button>
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-xl border border-white/10 text-gray-400 hover:text-white text-sm transition">Cancelar</button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Goals grid */}
      {loading ? (
        <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : goals.length === 0 ? (
        <div className="text-center py-16 text-gray-600 space-y-3">
          <p className="text-4xl">🎯</p>
          <p>Sin metas de setup</p>
          <button onClick={() => setShowAiModal(true)} className="text-fuchsia-400 hover:text-fuchsia-300 text-sm transition">✨ Genera metas personalizadas con IA</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <AnimatePresence>
            {goals.map((g) => <GoalCard key={g.id} goal={g} onAddSavings={(g) => { setSavingsModal(g); setSavingsAmt(''); }} onDelete={handleDelete} />)}
          </AnimatePresence>
        </div>
      )}

      {/* Add savings modal */}
      <AnimatePresence>
        {savingsModal && (
          <>
            <motion.div className="fixed inset-0 bg-black/60 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSavingsModal(null)} />
            <motion.div className="fixed inset-0 flex items-center justify-center z-50 p-4"
              initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
              <div className="bg-surface rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-white/5 space-y-4">
                <h3 className="font-bold text-white">+ Agregar ahorro a "{savingsModal.name}"</h3>
                <p className="text-xs text-gray-500">Ahorro actual: ${savingsModal.saved_amount?.toLocaleString()} / ${savingsModal.target_amount?.toLocaleString()}</p>
                <input type="number" min="1" value={savingsAmt} onChange={(e) => setSavingsAmt(e.target.value)}
                  placeholder="Cantidad a agregar (MXN)"
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-brand-500 transition" />
                <div className="flex gap-2">
                  <button onClick={handleAddSavings} className="flex-1 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-sm transition">Agregar</button>
                  <button onClick={() => setSavingsModal(null)} className="px-4 py-2.5 rounded-xl border border-white/10 text-gray-400 text-sm transition">Cancelar</button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* AI Goals Modal */}
      <AnimatePresence>
        {showAiModal && (
          <AiGoalsModal
            user={user}
            onGoalsGenerated={handleAiGoalsGenerated}
            onClose={() => setShowAiModal(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
