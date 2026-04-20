/**
 * CockpitModal.jsx — Pre-stream checklist. Resets every time it opens.
 */
import { useState } from 'react';
import { motion } from 'framer-motion';

const ITEMS = [
  { id: 'cam',      label: 'Cámara lista',          icon: '📷' },
  { id: 'mic',      label: 'Micrófono on',           icon: '🎙️' },
  { id: 'obs',      label: 'Escenas OBS seteadas',   icon: '🎬' },
  { id: 'battery',  label: 'Batería cargada',        icon: '🔋' },
  { id: 'internet', label: 'Internet estable',       icon: '📶' },
  { id: 'food',     label: 'Agua / Comida cerca',    icon: '🥤' },
];

export default function CockpitModal({ onClose }) {
  const [checked, setChecked] = useState({});

  const toggle = (id) => setChecked((prev) => ({ ...prev, [id]: !prev[id] }));
  const allDone = ITEMS.every((i) => checked[i.id]);

  return (
    <>
      {/* Backdrop */}
      <motion.div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
      />

      {/* Panel */}
      <motion.div
        className="fixed inset-0 flex items-center justify-center z-50 p-4"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.2 }}
      >
        <div className="bg-surface rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-white/5 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-white">🚀 Cockpit Check</h2>
              <p className="text-xs text-gray-500 mt-0.5">Antes de empezar el stream</p>
            </div>
            <button onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition text-lg">
              ×
            </button>
          </div>

          <div className="space-y-2">
            {ITEMS.map((item) => (
              <motion.button
                key={item.id}
                onClick={() => toggle(item.id)}
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.98 }}
                className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left
                  ${checked[item.id]
                    ? 'border-green-500/40 bg-green-900/20'
                    : 'border-white/5 bg-white/3 hover:border-white/10'}`}
              >
                <span className="text-xl">{item.icon}</span>
                <span className={`flex-1 text-sm font-medium ${checked[item.id] ? 'text-green-300 line-through' : 'text-gray-200'}`}>
                  {item.label}
                </span>
                <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all
                  ${checked[item.id] ? 'bg-green-500 border-green-500' : 'border-gray-600'}`}>
                  {checked[item.id] && (
                    <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </div>
              </motion.button>
            ))}
          </div>

          {allDone && (
            <motion.div
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className="rounded-xl bg-green-900/30 border border-green-700/40 p-3 text-center">
              <p className="text-green-300 font-bold text-sm">✅ ¡Todo listo para streamear!</p>
            </motion.div>
          )}

          <div className="text-center text-xs text-gray-600">
            {ITEMS.filter((i) => checked[i.id]).length} / {ITEMS.length} completados
          </div>
        </div>
      </motion.div>
    </>
  );
}
