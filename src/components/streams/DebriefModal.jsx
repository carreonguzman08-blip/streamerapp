/**
 * DebriefModal.jsx — Register post-stream metrics.
 */
import { useState } from 'react';
import { motion } from 'framer-motion';

export default function DebriefModal({ stream, onSave, onClose }) {
  const [form, setForm] = useState({ avg_ccv: '', peak_viewers: '', new_subs: '', rating: 7, notes: '' });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        stream_id: stream.id,
        avg_ccv: form.avg_ccv ? parseInt(form.avg_ccv) : null,
        peak_viewers: form.peak_viewers ? parseInt(form.peak_viewers) : null,
        new_subs: form.new_subs ? parseInt(form.new_subs) : null,
        rating: form.rating,
        notes: form.notes || null,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <motion.div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.div className="fixed inset-0 flex items-center justify-center z-50 p-4"
        initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }} transition={{ duration: 0.2 }}>
        <div className="bg-surface rounded-3xl w-full max-w-md shadow-2xl border border-white/5">
          <div className="flex items-center justify-between px-6 py-4 border-b border-white/5">
            <div>
              <h2 className="text-lg font-bold text-white">📝 Debrief</h2>
              <p className="text-xs text-gray-500 mt-0.5 truncate max-w-[280px]">{stream?.title}</p>
            </div>
            <button onClick={onClose} className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition text-lg">×</button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div className="grid grid-cols-3 gap-3">
              {[['avg_ccv', '👁️ CCV medio'], ['peak_viewers', '🔝 Pico viewers'], ['new_subs', '🎯 Nuevos subs']].map(([k, label]) => (
                <div key={k} className="space-y-1">
                  <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide leading-tight block">{label}</label>
                  <input type="number" min="0" value={form[k]} onChange={(e) => set(k, e.target.value)}
                    placeholder="0"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-700 text-sm focus:outline-none focus:border-brand-500 transition" />
                </div>
              ))}
            </div>

            {/* Rating */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Rating del stream</label>
                <span className="text-lg font-bold text-brand-300">{form.rating}/10</span>
              </div>
              <input type="range" min={1} max={10} value={form.rating} onChange={(e) => set('rating', parseInt(e.target.value))}
                className="w-full h-1.5 appearance-none rounded-full bg-gray-700 accent-brand-500 cursor-pointer" />
              <div className="flex justify-between text-[10px] text-gray-700"><span>1 (pésimo)</span><span>10 (perfecto)</span></div>
            </div>

            {/* Notes */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Notas / Qué mejorar</label>
              <textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={3}
                placeholder="Qué funcionó, qué mejorar..."
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-brand-500 transition resize-none" />
            </div>

            <button type="submit" disabled={saving}
              className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-60 text-white font-bold transition">
              {saving ? 'Guardando...' : '✅ Guardar debrief y completar stream'}
            </button>
          </form>
        </div>
      </motion.div>
    </>
  );
}
