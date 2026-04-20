/**
 * AutoDetectConfig.jsx
 * Auto-mode setup screen: sensitivity + clip duration + max clips.
 * Shown right BEFORE detection starts (after the user uploaded the video).
 */

function Slider({ label, value, onChange, min, max, step = 1, suffix = 's' }) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center">
        <span className="text-xs text-gray-400">{label}</span>
        <span className="text-xs font-mono bg-gray-800 text-white px-2 py-0.5 rounded-md">
          {value}{suffix}
        </span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 appearance-none rounded-full bg-gray-700 accent-fuchsia-500 cursor-pointer"
      />
      <div className="flex justify-between text-[10px] text-gray-700">
        <span>{min}{suffix}</span><span>{max}{suffix}</span>
      </div>
    </div>
  );
}

const SENSITIVITY_OPTS = [
  {
    key: 'baja',
    label: 'Baja',
    desc: 'Solo momentos muy intensos',
    detail: 'Pocos clips, todos fuertes',
    icon: '🎯',
  },
  {
    key: 'media',
    label: 'Media',
    desc: 'Balance entre cantidad y calidad',
    detail: 'Recomendado',
    icon: '⚡',
  },
  {
    key: 'alta',
    label: 'Alta',
    desc: 'Detecta más momentos',
    detail: 'Muchos clips para revisar',
    icon: '🔍',
  },
];

const MAX_CLIPS_OPTS = [
  { key: '10', label: '10', desc: 'Solo top 10' },
  { key: '20', label: '20', desc: 'Recomendado' },
  { key: '30', label: '30', desc: 'Más clips' },
  { key: 'unlimited', label: '∞', desc: 'Sin límite' },
];

export default function AutoDetectConfig({ config, setConfig, file, streamName, onBack, onDetect }) {
  const set = (key, val) => setConfig((c) => ({ ...c, [key]: val }));

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* Heading */}
      <div className="text-center space-y-1 pb-2">
        <h2 className="text-2xl font-bold text-white">Configurar detección automática</h2>
        <p className="text-gray-500 text-sm">
          Ajusta cómo la IA buscará los mejores momentos
        </p>
      </div>

      {/* File summary */}
      <div className="rounded-2xl bg-gray-900/80 border border-gray-800 p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-fuchsia-900/40 flex items-center justify-center text-fuchsia-300 flex-shrink-0">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M15 10l4.553-2.276A1 1 0 0121 8.723v6.554a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-medium text-white text-sm truncate">{file?.name}</p>
          <p className="text-xs text-gray-500 mt-0.5">
            Stream: <span className="text-gray-400">{streamName}</span>
          </p>
        </div>
      </div>

      {/* Sensitivity */}
      <div className="rounded-2xl bg-gray-900/80 border border-gray-800 p-5 space-y-4">
        <div>
          <p className="text-sm font-semibold text-white">Sensibilidad de detección</p>
          <p className="text-xs text-gray-500 mt-0.5">Qué tan estricta es la IA al considerar "buen momento"</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {SENSITIVITY_OPTS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => set('sensitivity', opt.key)}
              className={`p-3 rounded-xl border-2 text-left transition-all
                ${config.sensitivity === opt.key
                  ? 'border-fuchsia-500 bg-fuchsia-950/40 shadow-lg shadow-fuchsia-900/20'
                  : 'border-gray-700/80 bg-gray-800/30 hover:border-gray-600'}`}
            >
              <div className="text-lg mb-1">{opt.icon}</div>
              <p className={`text-xs font-bold ${config.sensitivity === opt.key ? 'text-white' : 'text-gray-300'}`}>
                {opt.label}
              </p>
              <p className="text-[10px] text-gray-500 leading-tight mt-0.5">{opt.desc}</p>
              <p className={`text-[9px] mt-1 ${config.sensitivity === opt.key ? 'text-fuchsia-400' : 'text-gray-600'}`}>
                {opt.detail}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Duration */}
      <div className="rounded-2xl bg-gray-900/80 border border-gray-800 p-5 space-y-5">
        <div>
          <p className="text-sm font-semibold text-white">Duración de cada clip</p>
          <p className="text-xs text-gray-500 mt-0.5">Define el rango aceptable de duración</p>
        </div>
        <Slider
          label="Duración mínima"
          value={config.minDur}
          onChange={(v) => {
            set('minDur', v);
            if (v >= config.maxDur) set('maxDur', v + 5);
          }}
          min={5} max={20}
        />
        <Slider
          label="Duración máxima"
          value={config.maxDur}
          onChange={(v) => {
            set('maxDur', v);
            if (v <= config.minDur) set('minDur', Math.max(5, v - 5));
          }}
          min={20} max={60}
        />
      </div>

      {/* Max clips */}
      <div className="rounded-2xl bg-gray-900/80 border border-gray-800 p-5 space-y-3">
        <div>
          <p className="text-sm font-semibold text-white">Máximo de clips</p>
          <p className="text-xs text-gray-500 mt-0.5">Cuántos clips candidatos detectar como máximo</p>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {MAX_CLIPS_OPTS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => set('maxClips', opt.key)}
              className={`p-3 rounded-xl border-2 transition-all
                ${config.maxClips === opt.key
                  ? 'border-fuchsia-500 bg-fuchsia-950/40'
                  : 'border-gray-700/80 bg-gray-800/30 hover:border-gray-600'}`}
            >
              <p className={`text-lg font-bold ${config.maxClips === opt.key ? 'text-white' : 'text-gray-300'}`}>
                {opt.label}
              </p>
              <p className="text-[10px] text-gray-600 mt-0.5">{opt.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Buttons */}
      <div className="flex gap-3 pt-2">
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
          onClick={onDetect}
          className="flex-[2] py-3.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-purple-600
            hover:from-fuchsia-500 hover:to-purple-500
            text-white font-bold text-base transition
            shadow-lg shadow-fuchsia-900/40 active:scale-[0.98]"
        >
          ✨ Detectar mejores momentos
        </button>
      </div>

      <p className="text-[11px] text-gray-700 text-center">
        El análisis tarda ~1 min por cada 10 min de video
      </p>
    </div>
  );
}
