/**
 * ModeSelector.jsx
 * First screen: pick "Manual" (video already split by black screens)
 * or "Auto IA" (raw stream — let FFmpeg find the best moments).
 */

export default function ModeSelector({ onPick }) {
  return (
    <div className="max-w-3xl mx-auto space-y-8">
      {/* Heading */}
      <div className="text-center space-y-2">
        <h2 className="text-3xl font-bold text-white">¿Cómo quieres procesar tu stream?</h2>
        <p className="text-gray-500 text-sm">
          Elige cómo encontrar los clips dentro de tu video
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* ── Card 1: Manual ─────────────────────────────────────────── */}
        <button
          type="button"
          onClick={() => onPick('manual')}
          className="group p-6 rounded-2xl border-2 border-gray-800 bg-gray-900/60
            hover:border-brand-600 hover:bg-gray-900 hover:shadow-xl hover:shadow-brand-900/20
            transition-all duration-200 text-left space-y-4 active:scale-[0.99]"
        >
          {/* Icon */}
          <div className="w-14 h-14 rounded-2xl bg-brand-900/40 flex items-center justify-center
            text-brand-400 group-hover:bg-brand-800/50 group-hover:scale-105 transition-all">
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="6" cy="6" r="3" strokeWidth={2} />
              <circle cx="6" cy="18" r="3" strokeWidth={2} />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12" />
            </svg>
          </div>

          <div className="space-y-1">
            <h3 className="text-lg font-bold text-white">Modo Manual</h3>
            <p className="text-sm text-gray-400 leading-relaxed">
              Mi video ya tiene <span className="text-brand-300">pantallas negras</span> entre clips
            </p>
          </div>

          {/* Bullets */}
          <ul className="space-y-1.5 text-xs text-gray-500">
            <li className="flex items-start gap-2">
              <span className="text-brand-500 mt-0.5">✓</span>
              <span>Detección por pantalla negra (1 s mínimo)</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-brand-500 mt-0.5">✓</span>
              <span>Procesamiento más rápido</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-brand-500 mt-0.5">✓</span>
              <span>Ideal si ya editaste tu stream</span>
            </li>
          </ul>

          <div className="pt-2 text-xs font-medium text-brand-400 group-hover:text-brand-300">
            Empezar →
          </div>
        </button>

        {/* ── Card 2: Auto IA ────────────────────────────────────────── */}
        <button
          type="button"
          onClick={() => onPick('auto')}
          className="group relative p-6 rounded-2xl border-2 border-gray-800 bg-gradient-to-br from-gray-900/80 to-purple-950/30
            hover:border-fuchsia-500 hover:shadow-xl hover:shadow-fuchsia-900/20
            transition-all duration-200 text-left space-y-4 active:scale-[0.99] overflow-hidden"
        >
          {/* IA badge */}
          <div className="absolute top-3 right-3">
            <span className="text-[10px] font-bold uppercase tracking-wide bg-fuchsia-600/30 text-fuchsia-300 px-2 py-1 rounded-full border border-fuchsia-500/30">
              ✨ IA
            </span>
          </div>

          {/* Icon */}
          <div className="w-14 h-14 rounded-2xl bg-fuchsia-900/40 flex items-center justify-center
            text-fuchsia-300 group-hover:bg-fuchsia-800/50 group-hover:scale-105 transition-all">
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
                d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
          </div>

          <div className="space-y-1">
            <h3 className="text-lg font-bold text-white">Modo Automático IA</h3>
            <p className="text-sm text-gray-400 leading-relaxed">
              Sube el <span className="text-fuchsia-300">stream crudo</span>, yo detecto los mejores momentos
            </p>
          </div>

          {/* Bullets */}
          <ul className="space-y-1.5 text-xs text-gray-500">
            <li className="flex items-start gap-2">
              <span className="text-fuchsia-400 mt-0.5">✓</span>
              <span>Análisis de picos de audio (gritos, risas)</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-fuchsia-400 mt-0.5">✓</span>
              <span>Detección de cambios de escena</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-fuchsia-400 mt-0.5">✓</span>
              <span>Revisas y eliges qué clips procesar</span>
            </li>
          </ul>

          <div className="pt-2 text-xs font-medium text-fuchsia-400 group-hover:text-fuchsia-300">
            Probar IA →
          </div>
        </button>
      </div>

      <p className="text-center text-xs text-gray-700">
        Todo el procesamiento es local con FFmpeg · No se envía nada a internet
      </p>
    </div>
  );
}
