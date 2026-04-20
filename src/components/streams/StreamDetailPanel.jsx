/**
 * StreamDetailPanel.jsx — Slide-over panel with stream details, micro-activities, AI Magic.
 * Resolves group name + color from group_id via groups prop (or loadGroups fallback).
 */
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { aiMagicStream, hasApiKey } from '../../lib/anthropic';
import { loadGroups, getGroupColorById, getGroupNameById } from '../../lib/groups';

export default function StreamDetailPanel({ stream, groups: groupsProp, onClose, onEdit, onComplete, onDelete }) {
  const groups = groupsProp || loadGroups();
  const groupColor = getGroupColorById(stream.group_id, groups);
  const groupName = getGroupNameById(stream.group_id, groups);

  const [activities, setActivities] = useState(stream.micro_activities || []);
  const [aiResult, setAiResult] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const toggleActivity = (i) => {
    // micro_activities lives in a separate table — keep toggle as local UI state only
    setActivities((prev) => prev.map((a, idx) => idx === i ? { ...a, done: !a.done } : a));
  };

  const handleAiMagic = async () => {
    if (!hasApiKey()) {
      setAiError('Configura tu Anthropic API Key en ⚙️ Settings para usar IA.');
      return;
    }
    setAiLoading(true); setAiResult(null); setAiError('');
    try {
      const result = await aiMagicStream({
        title: stream.title,
        description: stream.description,
        group: groupName,
        tags: stream.tags,
      });
      setAiResult(result);
    } catch (e) {
      setAiError(e.message);
    } finally {
      setAiLoading(false);
    }
  };

  const done = activities.filter((a) => a.done).length;
  const total = activities.length;

  return (
    <>
      {/* Backdrop */}
      <motion.div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-30"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />

      {/* Panel */}
      <motion.div
        className="fixed right-0 top-0 h-full w-full sm:max-w-md bg-surface border-l border-white/5 z-40 flex flex-col overflow-hidden"
        initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}>

        {/* Header */}
        <div className="flex items-start justify-between px-5 py-4 border-b border-white/5 flex-shrink-0">
          <div className="flex-1 min-w-0 pr-3">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: groupColor }} />
              <span className="text-xs text-gray-500">{groupName}</span>
              {stream.done && <span className="text-[10px] bg-green-900/30 text-green-400 border border-green-700/30 px-2 py-0.5 rounded-full">Completado</span>}
            </div>
            <h2 className="font-bold text-white text-base leading-tight line-clamp-2">{stream.title}</h2>
            <p className="text-xs text-gray-500 mt-1">📅 {new Date(stream.date + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition text-lg flex-shrink-0">×</button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Description */}
          {stream.description && (
            <div className="space-y-1">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Descripción</p>
              <p className="text-sm text-gray-300 leading-relaxed">{stream.description}</p>
            </div>
          )}

          {/* Tags */}
          {stream.tags?.length > 0 && (
            <div className="flex gap-1.5 flex-wrap">
              {stream.tags.map((t) => (
                <span key={t} className="text-[11px] bg-white/5 border border-white/10 text-gray-400 px-2 py-0.5 rounded-full">#{t}</span>
              ))}
            </div>
          )}

          {/* Micro-activities */}
          {total > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Checklist</p>
                <span className="text-xs text-gray-600">{done}/{total}</span>
              </div>
              <div className="w-full h-1.5 bg-gray-800 rounded-full overflow-hidden">
                <div className="h-full bg-brand-500 rounded-full transition-all duration-500"
                  style={{ width: total > 0 ? `${(done / total) * 100}%` : '0%' }} />
              </div>
              <div className="space-y-1.5">
                {activities.map((a, i) => (
                  <button key={i} onClick={() => toggleActivity(i)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-xl border transition-all text-left
                      ${a.done ? 'border-brand-500/30 bg-brand-900/20' : 'border-white/5 hover:border-white/10 bg-white/2'}`}>
                    <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all
                      ${a.done ? 'bg-brand-500 border-brand-500' : 'border-gray-600'}`}>
                      {a.done && <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>}
                    </div>
                    <span className={`text-sm flex-1 ${a.done ? 'text-gray-500 line-through' : 'text-gray-200'}`}>{a.text}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* AI Magic */}
          <div className="space-y-3">
            <motion.button onClick={handleAiMagic} disabled={aiLoading}
              whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600/20 to-purple-600/20 border border-fuchsia-500/30
                hover:from-fuchsia-600/30 hover:to-purple-600/30 text-fuchsia-300 font-semibold text-sm transition flex items-center justify-center gap-2 disabled:opacity-60">
              {aiLoading ? (
                <><span className="w-4 h-4 border-2 border-fuchsia-400 border-t-transparent rounded-full animate-spin" />Generando...</>
              ) : '✨ AI Magic — Títulos y tweet'}
            </motion.button>

            <AnimatePresence>
              {aiError && (
                <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="text-xs text-amber-400 bg-amber-900/20 border border-amber-800/30 rounded-xl px-3 py-2">
                  ⚠️ {aiError}
                </motion.p>
              )}
              {aiResult && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className="space-y-3">
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">Títulos clickbait</p>
                    {aiResult.titles?.map((t, i) => (
                      <div key={i} className="bg-white/5 border border-white/5 rounded-xl px-3 py-2 text-sm text-gray-200 cursor-pointer hover:border-brand-500/30 transition"
                        onClick={() => navigator.clipboard.writeText(t)}>
                        {t} <span className="text-[10px] text-gray-600 ml-1">clic para copiar</span>
                      </div>
                    ))}
                  </div>
                  {aiResult.tweet && (
                    <div className="space-y-1">
                      <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">Tweet viral</p>
                      <div className="bg-sky-900/20 border border-sky-700/30 rounded-xl px-3 py-2 text-sm text-sky-200 cursor-pointer hover:border-sky-500/50 transition"
                        onClick={() => navigator.clipboard.writeText(aiResult.tweet)}>
                        {aiResult.tweet} <span className="text-[10px] text-sky-600 ml-1">clic para copiar</span>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Footer actions */}
        {!stream.done && (
          <div className="border-t border-white/5 p-4 space-y-2 flex-shrink-0">
            <motion.button onClick={onComplete} whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }}
              className="w-full py-2.5 rounded-xl bg-green-600 hover:bg-green-500 text-white font-bold text-sm transition">
              ✅ Marcar como completado
            </motion.button>
            <div className="flex gap-2">
              <button onClick={onEdit} className="flex-1 py-2 rounded-xl border border-white/10 hover:border-white/20 text-gray-400 hover:text-white text-sm transition">
                ✏️ Editar
              </button>
              <button onClick={onDelete} className="flex-1 py-2 rounded-xl border border-red-800/40 hover:border-red-600/60 text-red-400 hover:text-red-300 text-sm transition">
                🗑️ Eliminar
              </button>
            </div>
          </div>
        )}
        {stream.done && (
          <div className="border-t border-white/5 p-4 flex-shrink-0">
            <button onClick={onDelete} className="w-full py-2 rounded-xl border border-red-800/40 hover:border-red-600/60 text-red-400 hover:text-red-300 text-sm transition">
              🗑️ Eliminar
            </button>
          </div>
        )}
      </motion.div>
    </>
  );
}
