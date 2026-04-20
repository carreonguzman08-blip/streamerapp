/**
 * ClipsReview.jsx
 * After auto-detection finishes, show the user every candidate clip with:
 *   - Number + timestamp + duration
 *   - Color-coded score bar (green / yellow / red)
 *   - Reason badge ("Pico de audio" / "Reacción fuerte" / "Cambio de escena")
 *   - Thumbnail of the peak moment
 *   - Checkbox (default ON) to include / skip
 *
 * The user picks which ones to render and clicks "Continuar".
 */

import { useState, useMemo, useEffect } from 'react';

// ─── Helpers ──────────────────────────────────────────────────────────────

function formatTime(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function scoreColor(score) {
  if (score >= 75) return { bar: 'bg-red-500',    text: 'text-red-400',    label: 'Muy alta' };
  if (score >= 50) return { bar: 'bg-yellow-500', text: 'text-yellow-400', label: 'Alta'     };
  return                   { bar: 'bg-green-500', text: 'text-green-400', label: 'Media'    };
}

function reasonBadge(reason) {
  const map = {
    'Reacción fuerte':  { bg: 'bg-red-900/40',    text: 'text-red-300',    icon: '🔥' },
    'Pico de audio':    { bg: 'bg-orange-900/40', text: 'text-orange-300', icon: '🎙️' },
    'Cambio de escena': { bg: 'bg-blue-900/40',   text: 'text-blue-300',   icon: '🎬' },
  };
  return map[reason] || { bg: 'bg-gray-800', text: 'text-gray-400', icon: '✨' };
}

// ─── Single clip card ─────────────────────────────────────────────────────

function ClipCard({ clip, selected, onToggle, idx }) {
  const sc = scoreColor(clip.score);
  const rb = reasonBadge(clip.reason);

  return (
    <div
      onClick={() => onToggle(clip.id)}
      className={`rounded-xl border-2 overflow-hidden cursor-pointer transition-all
        ${selected
          ? 'border-fuchsia-500 bg-fuchsia-950/20 shadow-lg shadow-fuchsia-900/20'
          : 'border-gray-800 bg-gray-900/60 hover:border-gray-700 opacity-60'}`}
    >
      {/* Thumbnail */}
      <div className="relative bg-black aspect-video">
        {clip.thumbUrl ? (
          <img src={clip.thumbUrl} alt={`Clip ${idx + 1}`} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-700 text-xs">
            Sin preview
          </div>
        )}

        {/* Number badge */}
        <div className="absolute top-2 left-2 bg-black/80 backdrop-blur-sm text-white text-xs font-bold px-2 py-1 rounded">
          #{idx + 1}
        </div>

        {/* Reason badge */}
        <div className={`absolute top-2 right-2 ${rb.bg} ${rb.text} text-[10px] font-bold px-2 py-1 rounded backdrop-blur-sm`}>
          {rb.icon} {clip.reason}
        </div>

        {/* Duration */}
        <div className="absolute bottom-2 right-2 bg-black/80 text-white text-[10px] font-mono px-1.5 py-0.5 rounded">
          {Math.round(clip.duration)}s
        </div>

        {/* Selection check */}
        <div className={`absolute bottom-2 left-2 w-6 h-6 rounded-md border-2 flex items-center justify-center transition-all
          ${selected ? 'bg-fuchsia-500 border-fuchsia-400' : 'bg-gray-900/80 border-gray-600'}`}>
          {selected && (
            <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
            </svg>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-3 space-y-2">
        {/* Timestamp */}
        <div className="flex items-center justify-between text-xs">
          <span className="text-gray-400 font-mono">
            {formatTime(clip.start)} → {formatTime(clip.end)}
          </span>
          <span className={`text-[10px] font-bold ${sc.text}`}>{sc.label}</span>
        </div>

        {/* Score bar */}
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] text-gray-600">
            <span>Intensidad</span>
            <span className="font-mono">{clip.score}/100</span>
          </div>
          <div className="w-full h-1.5 bg-gray-800 rounded-full overflow-hidden">
            <div
              className={`h-full ${sc.bar} transition-all duration-500`}
              style={{ width: `${clip.score}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main review screen ──────────────────────────────────────────────────

export default function ClipsReview({ candidates, onBack, onContinue }) {
  // Default: all selected
  const [selected, setSelected] = useState(() => new Set(candidates.map((c) => c.id)));

  // Reset when candidates change
  useEffect(() => {
    setSelected(new Set(candidates.map((c) => c.id)));
  }, [candidates]);

  const toggle = (id) => {
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };

  const selectAll = () => setSelected(new Set(candidates.map((c) => c.id)));
  const deselectAll = () => setSelected(new Set());

  const selectedIds = useMemo(() => Array.from(selected), [selected]);
  const sortedByTime = useMemo(
    () => [...candidates].sort((a, b) => a.start - b.start),
    [candidates]
  );

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Heading */}
      <div className="text-center space-y-1">
        <h2 className="text-2xl font-bold text-white">
          ✨ {candidates.length} momentos detectados
        </h2>
        <p className="text-gray-500 text-sm">
          Revisa cada clip y desmarca los que no quieras procesar
        </p>
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between flex-wrap gap-3 sticky top-16 z-10
        bg-gray-950/95 backdrop-blur border border-gray-800 rounded-xl px-4 py-3">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-fuchsia-400 font-bold">{selected.size}</span>
          <span className="text-gray-500">de {candidates.length} seleccionados</span>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={selectAll}
            disabled={selected.size === candidates.length}
            className="text-xs px-3 py-1.5 rounded-lg border border-gray-700
              hover:border-gray-500 text-gray-400 hover:text-white transition
              disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Seleccionar todos
          </button>
          <button
            type="button"
            onClick={deselectAll}
            disabled={selected.size === 0}
            className="text-xs px-3 py-1.5 rounded-lg border border-gray-700
              hover:border-gray-500 text-gray-400 hover:text-white transition
              disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Deseleccionar todos
          </button>
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
        {sortedByTime.map((clip, idx) => (
          <ClipCard
            key={clip.id}
            clip={clip}
            idx={idx}
            selected={selected.has(clip.id)}
            onToggle={toggle}
          />
        ))}
      </div>

      {/* Footer actions */}
      <div className="sticky bottom-0 -mx-6 px-6 py-4 bg-gray-950/95 backdrop-blur border-t border-gray-800 flex gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex-1 py-3 rounded-xl border border-gray-700 hover:border-gray-500
            text-gray-400 hover:text-white text-sm font-medium transition"
        >
          ← Volver
        </button>
        <button
          type="button"
          onClick={() => onContinue(selectedIds)}
          disabled={selectedIds.length === 0}
          className="flex-[2] py-3.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-purple-600
            hover:from-fuchsia-500 hover:to-purple-500
            disabled:from-gray-700 disabled:to-gray-700 disabled:cursor-not-allowed
            text-white font-bold text-base transition
            shadow-lg shadow-fuchsia-900/40 active:scale-[0.98]"
        >
          Continuar con {selectedIds.length} clip{selectedIds.length === 1 ? '' : 's'} →
        </button>
      </div>
    </div>
  );
}
