/**
 * ProgressSection.jsx
 * Real-time progress bar with step label, ETA, and per-clip dots.
 */

function formatEta(seconds) {
  if (seconds == null || seconds <= 0) return null;
  if (seconds < 60) return `~${Math.round(seconds)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return s > 0 ? `~${m}m ${s}s` : `~${m}m`;
}

const STEP_ICONS = {
  extracting:   '✂️',
  transcribing: '🎙️',
  rendering:    '🎬',
};

export default function ProgressSection({ progress }) {
  const { current = 0, total = 0, step, stepLabel, pct = 0, message, eta, warnings = [] } = progress;

  const icon = STEP_ICONS[step] || '⚙️';
  const etaStr = formatEta(eta);

  return (
    <div className="rounded-2xl bg-gray-900/70 border border-gray-800 p-6 space-y-5">

      {/* Status header */}
      <div className="flex items-start gap-3">
        <div className="mt-0.5 w-7 h-7 rounded-full border-2 border-brand-500 border-t-transparent animate-spin flex-shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-white leading-tight">{message}</p>
          <div className="flex items-center gap-3 mt-1 flex-wrap">
            {step && (
              <span className="text-xs text-brand-400 font-medium">
                {icon} {stepLabel || step}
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
      {total > 0 && (
        <div className="space-y-2.5">
          {/* Numbers + percentage */}
          <div className="flex justify-between items-center text-xs">
            <span className="text-gray-400">
              Procesando clip <span className="text-white font-semibold">{current}</span> de{' '}
              <span className="text-white font-semibold">{total}</span>
            </span>
            <span className="text-brand-400 font-mono font-bold">{pct}%</span>
          </div>

          {/* Bar */}
          <div className="w-full h-3 bg-gray-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-brand-700 via-brand-500 to-brand-400 rounded-full transition-all duration-700 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>

          {/* Per-clip dots */}
          {total <= 60 && (
            <div className="flex gap-1 flex-wrap mt-1">
              {Array.from({ length: total }).map((_, i) => {
                const done = i < current - 1;
                const active = i === current - 1;
                return (
                  <div
                    key={i}
                    title={`Clip ${i + 1}`}
                    className={`rounded-full transition-all duration-300 ${
                      active
                        ? 'w-3 h-3 bg-brand-400 ring-2 ring-brand-400/30 animate-pulse'
                        : done
                          ? 'w-2.5 h-2.5 bg-brand-600'
                          : 'w-2 h-2 bg-gray-700'
                    }`}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Step breakdown */}
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          { key: 'extracting',   icon: '✂️',  label: 'Cortando' },
          { key: 'transcribing', icon: '🎙️', label: 'Transcribiendo' },
          { key: 'rendering',    icon: '🎬',  label: 'Efectos' },
        ].map((s) => (
          <div
            key={s.key}
            className={`rounded-lg py-2 px-1 transition-all duration-300 ${
              step === s.key
                ? 'bg-brand-900/40 border border-brand-700/50'
                : 'bg-gray-900/30 border border-gray-800/50 opacity-40'
            }`}
          >
            <div className="text-lg">{s.icon}</div>
            <div className={`text-[10px] font-medium mt-0.5 ${step === s.key ? 'text-brand-300' : 'text-gray-500'}`}>
              {s.label}
            </div>
          </div>
        ))}
      </div>

      {/* Warnings */}
      {warnings.length > 0 && (
        <div className="space-y-1 max-h-24 overflow-y-auto">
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
