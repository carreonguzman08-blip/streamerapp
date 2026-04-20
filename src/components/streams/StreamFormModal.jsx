/**
 * StreamFormModal.jsx — Create / Edit a stream event.
 * Saves group_id to Supabase (NOT group_name or group_color).
 */
import { useState } from 'react';
import { motion } from 'framer-motion';
import { loadGroups } from '../../lib/groups';

export default function StreamFormModal({ initial, onSave, onClose }) {
  const groups = loadGroups();
  const today = new Date().toISOString().slice(0, 10);

  const resolveGroupId = () => {
    if (initial?.group_id) return initial.group_id;
    // backward compat: initial might come from old data with group_name
    if (initial?.group_name) {
      const match = groups.find((g) => g.name === initial.group_name);
      if (match) return match.id;
    }
    return groups[0]?.id || 'solo';
  };

  const [form, setForm] = useState({
    title: initial?.title || '',
    date: initial?.date || today,
    group_id: resolveGroupId(),
    description: initial?.description || '',
    notes: initial?.notes || '',
    micro_activities: initial?.micro_activities || [],
    tags: initial?.tags?.join(', ') || '',
  });

  const [activityInput, setActivityInput] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const currentGroup = groups.find((g) => g.id === form.group_id) || groups[0];

  const addActivity = () => {
    if (!activityInput.trim()) return;
    set('micro_activities', [...form.micro_activities, { text: activityInput.trim(), done: false }]);
    setActivityInput('');
  };

  const removeActivity = (i) =>
    set('micro_activities', form.micro_activities.filter((_, idx) => idx !== i));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      // Only pass columns that exist in the streams table
      await onSave({
        title: form.title,
        date: form.date,
        group_id: form.group_id,
        description: form.description,
        notes: form.notes,
        tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <motion.div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />

      <motion.div className="fixed inset-0 flex items-end sm:items-center justify-center z-50 sm:p-4"
        initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 40 }} transition={{ duration: 0.2 }}>

        <div className="bg-surface rounded-t-3xl sm:rounded-3xl w-full sm:max-w-lg shadow-2xl border border-white/5 overflow-hidden">
          <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/5">
            <h2 className="text-base sm:text-lg font-bold text-white">{initial ? 'Editar stream' : 'Nuevo stream'}</h2>
            <button onClick={onClose} className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition text-lg">×</button>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            {/* Title */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Título *</label>
              <input required value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="Ej: Warzone con Matías"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white placeholder-gray-600 focus:outline-none focus:border-brand-500 transition" />
            </div>

            {/* Date + Group */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Fecha *</label>
                <input required type="date" value={form.date} onChange={(e) => set('date', e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white focus:outline-none focus:border-brand-500 transition" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Grupo</label>
                <select value={form.group_id} onChange={(e) => set('group_id', e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-white focus:outline-none focus:border-brand-500 transition">
                  {groups.map((g) => (
                    <option key={g.id} value={g.id} style={{ background: '#151521' }}>{g.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Group color preview */}
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <div className="w-3 h-3 rounded-full" style={{ background: currentGroup?.color || '#6366f1' }} />
              <span>{currentGroup?.name || form.group_id}</span>
            </div>

            {/* Description */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Descripción</label>
              <textarea value={form.description} onChange={(e) => set('description', e.target.value)} rows={2} placeholder="Notas del stream..."
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white placeholder-gray-600 focus:outline-none focus:border-brand-500 transition resize-none" />
            </div>

            {/* Tags */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Tags (separados por coma)</label>
              <input value={form.tags} onChange={(e) => set('tags', e.target.value)} placeholder="warzone, ranked, clutch"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white placeholder-gray-600 focus:outline-none focus:border-brand-500 transition" />
            </div>

            {/* Micro-activities */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Actividades / Checklist</label>
              <div className="space-y-1.5">
                {form.micro_activities.map((a, i) => (
                  <div key={i} className="flex items-center gap-2 bg-white/3 rounded-lg px-3 py-1.5">
                    <span className="flex-1 text-sm text-gray-300">{a.text}</span>
                    <button type="button" onClick={() => removeActivity(i)} className="text-gray-600 hover:text-red-400 transition text-lg leading-none">×</button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input value={activityInput} onChange={(e) => setActivityInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addActivity())}
                  placeholder="Nueva actividad... (Enter para agregar)"
                  className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white placeholder-gray-600 text-sm focus:outline-none focus:border-brand-500 transition" />
                <button type="button" onClick={addActivity}
                  className="px-4 py-2 rounded-xl bg-brand-600/20 hover:bg-brand-600/40 text-brand-300 text-sm font-medium transition">
                  +
                </button>
              </div>
            </div>

            {/* Submit */}
            <button type="submit" disabled={saving}
              className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-60 text-white font-bold transition mt-2">
              {saving ? 'Guardando...' : initial ? 'Guardar cambios' : 'Crear stream'}
            </button>
          </form>
        </div>
      </motion.div>
    </>
  );
}
