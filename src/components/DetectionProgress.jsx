/**
 * DetectionProgress.jsx
 * Progress UI for the auto-detection phase (audio analysis + scene cuts + thumbs).
 * Different from ProgressSection because the steps and shape are different.
 */

const STEPS = [
  { key: 'audio',   icon: '🎙️', label: 'Picos de volumen' },
  { key: 'scene',   icon: '🎬', label: 'Cambios de escena' },
  { key: 'analyze', icon: '🧠', label: 'Combinando' },
  { key: 'thumbs',  icon: '🖼️', label: 'Thumbnails' },
];

function formatEta(seconds) {
  if (seconds == null || seconds <= 0) return null;
  if (seconds < 60) return `~${Math.round(seconds)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return s > 0 ? `~${m}m ${s}s` : `~${m}m`;
}

export default function DetectionProgress({ progress }) {
  const { step, stepLabel, pct = 0, message, eta, warnings = [] } = progress;
  const etaStr = formatEta(eta);

  return (
    <div className="rounded-2xl bg-gradient-to-br from-gray-900/80 to-purple-950/30
      border border-fuchsia-900/30 p-6 space-y-5">

      {/* Status header */}
      <div className="flex items-start gap-3">
        <div className="mt-0.5 w-7 h-7 rounded-full border-2 border-fuchsia-400 border-t-transparent animate-spin flex-shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-white leading-tight">{message || 'Iniciando análisis...'}</p>
          <div className="flex items-center gap-3 mt-1 flex-wrap">
            {stepLabel && (
              <span className="text-xs text-fuchsia-300 font-medium">
                ✨ {stepLabel}
              </span>
            )}
            {etaStr && (
              <span className="text-xs text-gray-500">
                ⏱ Tiempo restante: <span className="text-gray-300">{etaStr}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Progress bar */}
      <div className="space-y-2">
        <div className="flex justify-between items-center text-xs">
          <span className="text-gray-400">Análisis con FFmpeg</span>
          <span className="text-fuchsia-300 font-mono font-bold">{pct}%</span>
        </div>
        <div className="w-full h-3 bg-gray-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-fuchsia-700 via-fuchsia-500 to-purple-400 rounded-full transition-all duration-700 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Step breakdown */}
      <div className="grid grid-cols-4 gap-2 text-center">
        {STEPS.map((s) => (
          <div
            key={s.key}
            className={`rounded-lg py-2 px-1 transition-all duration-300
              ${step === s.key
                ? 'bg-fuchsia-900/40 border border-fuchsia-700/50'
                : 'bg-gray-900/30 border border-gray-800/50 opacity-40'
              }`}
          >
            <div className="text-lg">{s.icon}</div>
            <div className={`text-[10px] font-medium mt-0.5 ${step === s.key ? 'text-fuchsia-300' : 'text-gray-500'}`}>
              {s.label}
            </div>
          </div>
        ))}
      </div>

      {/* Warnings */}
      {warnings.length > 0 && (
        <div className="space-y-1">
          {warnings.map((w, i) => (
            <p key={i} className="text-xs text-yellow-400/80 bg-yellow-900/20 border border-yellow-800/30 px-3 py-1.5 rounded-lg">
              ⚠️ {w}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
