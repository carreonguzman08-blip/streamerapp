/**
 * ClipEditor.jsx
 * Side panel for editing a single clip's settings after processing.
 * Includes a live preview that updates in real-time as sliders move.
 */

import { useState } from 'react';
import LivePreview from './LivePreview';

// ─── Primitives ───────────────────────────────────────────────────────────

function Toggle({ checked, onChange, label }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-gray-300">{label}</span>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 rounded-full border-2 border-transparent
          transition-colors ${checked ? 'bg-brand-600' : 'bg-gray-700'}`}
      >
        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow
          transform transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
      </button>
    </div>
  );
}

function Slider({ label, value, onChange, min, max, step = 1, suffix = '%', disabled }) {
  return (
    <div className={`space-y-1.5 ${disabled ? 'opacity-40 pointer-events-none' : ''}`}>
      <div className="flex justify-between text-xs text-gray-400">
        <span>{label}</span>
        <span className="font-mono text-white bg-gray-800 px-2 py-0.5 rounded">
          {value}{suffix}
        </span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 appearance-none rounded-full bg-gray-700 accent-brand-500 cursor-pointer"
      />
    </div>
  );
}

function Section({ children }) {
  return (
    <div className="rounded-xl bg-gray-900/60 border border-gray-800 p-4 space-y-4">
      {children}
    </div>
  );
}

// ─── ClipEditor ───────────────────────────────────────────────────────────

export default function ClipEditor({ clip, jobId, initialConfig, onClose, onRegenerated }) {
  // Build nested localConfig from flat initialConfig
  const [localConfig, setLocalConfig] = useState({
    aspectRatio: initialConfig.aspectRatio ?? 'smartcrop',
    subtitles: {
      enabled:       initialConfig.subtitles      ?? true,
      fontSize:      initialConfig.subtitleFontSize ?? 44,
      position:      initialConfig.subtitlePosition ?? 65,
      maxWordsPerLine: initialConfig.maxWordsPerLine ?? 4,
    },
    watermark: {
      enabled:  initialConfig.watermark         ?? true,
      position: initialConfig.watermarkPosition ?? 75,
      fontSize: initialConfig.watermarkFontSize ?? 28,
    },
    kickLogo: {
      enabled: initialConfig.kickLogo        ?? true,
      variant: initialConfig.kickLogoVariant ?? 'green',
    },
  });

  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  // Helpers to update nested state
  const setSubs = (u) => setLocalConfig((c) => ({ ...c, subtitles: { ...c.subtitles, ...u } }));
  const setWm   = (u) => setLocalConfig((c) => ({ ...c, watermark: { ...c.watermark, ...u } }));
  const setLogo = (u) => setLocalConfig((c) => ({ ...c, kickLogo:  { ...c.kickLogo,  ...u } }));

  const handleRegenerate = async () => {
    setRegenerating(true);
    setError('');
    try {
      const res = await fetch('/api/regenerate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId, clipNum: clip.clipNum, config: localConfig }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error desconocido');
      setDone(true);
      onRegenerated({ clipNum: clip.clipNum, url: data.url, thumb: data.thumb });
    } catch (e) {
      setError(e.message);
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div className="flex-1 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Panel */}
      <div className="w-full max-w-[440px] bg-gray-950 border-l border-gray-800 flex flex-col h-full overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800 flex-shrink-0">
          <div>
            <h2 className="font-bold text-white text-base">Editar Clip #{clip.clipNum}</h2>
            <p className="text-xs text-gray-500 mt-0.5 truncate max-w-[260px]">{clip.filename}</p>
          </div>
          <button onClick={onClose}
            className="w-8 h-8 rounded-lg bg-gray-800 hover:bg-gray-700 flex items-center justify-center
              text-gray-400 hover:text-white transition text-lg leading-none">
            ×
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">

          {/* ── Two-column: preview + controls ── */}
          <div className="grid grid-cols-[auto_1fr] gap-4 items-start">

            {/* Live preview (uses the clip thumbnail — already 9:16) */}
            <div className="flex-shrink-0">
              <LivePreview
                frameUrl={clip.thumb || null}
                frameLoading={false}
                isHorizontal={false}
                aspectRatio={localConfig.aspectRatio}
                subtitles={localConfig.subtitles.enabled}
                subtitlePosition={localConfig.subtitles.position}
                subtitleFontSize={localConfig.subtitles.fontSize}
                watermark={localConfig.watermark.enabled}
                watermarkPosition={localConfig.watermark.position}
                watermarkFontSize={localConfig.watermark.fontSize}
                kickLogo={localConfig.kickLogo.enabled}
                kickLogoVariant={localConfig.kickLogo.variant}
              />
            </div>

            {/* Quick stats */}
            <div className="space-y-2 pt-1">
              <div className="text-[11px] text-gray-500 space-y-1">
                <div className="flex justify-between">
                  <span>Aspecto</span>
                  <span className="text-gray-300">
                    {localConfig.aspectRatio === 'smartcrop' ? '🎯 Smart' : '⬜ Comp'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Subtítulos</span>
                  <span className={localConfig.subtitles.enabled ? 'text-blue-400' : 'text-gray-600'}>
                    {localConfig.subtitles.enabled ? `ON · ${localConfig.subtitles.position}%` : 'OFF'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Watermark</span>
                  <span className={localConfig.watermark.enabled ? 'text-violet-400' : 'text-gray-600'}>
                    {localConfig.watermark.enabled ? `ON · ${localConfig.watermark.position}%` : 'OFF'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Logo</span>
                  <span className={localConfig.kickLogo.enabled ? 'text-green-400' : 'text-gray-600'}>
                    {localConfig.kickLogo.enabled ? localConfig.kickLogo.variant : 'OFF'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ── Aspect ratio ── */}
          <Section>
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Aspecto</p>
            <div className="grid grid-cols-2 gap-2">
              {[['smartcrop', '🎯 Smart Crop'], ['compress', '⬜ Comprimir']].map(([k, lbl]) => (
                <button key={k} type="button"
                  onClick={() => setLocalConfig((c) => ({ ...c, aspectRatio: k }))}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border transition
                    ${localConfig.aspectRatio === k
                      ? 'border-brand-500 bg-brand-900/30 text-brand-300'
                      : 'border-gray-700 bg-gray-800/30 text-gray-400 hover:border-gray-600'}`}>
                  {lbl}
                </button>
              ))}
            </div>
          </Section>

          {/* ── Subtítulos ── */}
          <Section>
            <Toggle
              checked={localConfig.subtitles.enabled}
              onChange={(v) => setSubs({ enabled: v })}
              label="Subtítulos"
            />
            {localConfig.subtitles.enabled && (
              <>
                <Slider label="Posición vertical" value={localConfig.subtitles.position}
                  onChange={(v) => setSubs({ position: v })} min={20} max={90} />
                <Slider label="Tamaño de fuente" value={localConfig.subtitles.fontSize}
                  onChange={(v) => setSubs({ fontSize: v })} min={24} max={72} step={2} suffix="px" />
              </>
            )}
          </Section>

          {/* ── Watermark ── */}
          <Section>
            <Toggle
              checked={localConfig.watermark.enabled}
              onChange={(v) => setWm({ enabled: v })}
              label="Watermark kick.com/carrreon"
            />
            {localConfig.watermark.enabled && (
              <>
                <Slider label="Posición vertical" value={localConfig.watermark.position}
                  onChange={(v) => setWm({ position: v })} min={20} max={95} />
                <Slider label="Tamaño de fuente" value={localConfig.watermark.fontSize}
                  onChange={(v) => setWm({ fontSize: v })} min={16} max={60} step={2} suffix="px" />
              </>
            )}
          </Section>

          {/* ── Logo de Kick ── */}
          <Section>
            <Toggle
              checked={localConfig.kickLogo.enabled}
              onChange={(v) => setLogo({ enabled: v })}
              label="Logo de Kick"
            />
            {localConfig.kickLogo.enabled && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                {[
                  { key: 'green', src: '/kick-logo.png',  label: 'Verde',        accent: 'border-green-500 bg-green-950/40' },
                  { key: 'white', src: '/kick-logo1.png', label: 'Blanco/Negro', accent: 'border-gray-400 bg-white/5' },
                ].map((opt) => (
                  <button key={opt.key} type="button"
                    onClick={() => setLogo({ variant: opt.key })}
                    className={`p-3 rounded-lg border-2 text-center transition-all
                      ${localConfig.kickLogo.variant === opt.key
                        ? opt.accent
                        : 'border-gray-700 bg-gray-800/30 hover:border-gray-600'}`}>
                    <div className="h-8 flex items-center justify-center mb-1.5">
                      <img src={opt.src} alt={opt.label}
                        className="max-h-full max-w-full object-contain"
                        onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                    </div>
                    <p className="text-[11px] font-medium text-gray-300">{opt.label}</p>
                  </button>
                ))}
              </div>
            )}
          </Section>

          {/* Error / success */}
          {error && (
            <div className="rounded-xl bg-red-950/40 border border-red-800/40 p-3 text-xs text-red-400">
              ❌ {error}
            </div>
          )}
          {done && !error && (
            <div className="rounded-xl bg-green-950/40 border border-green-800/40 p-3 text-xs text-green-400">
              ✅ Clip regenerado correctamente
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-800 flex-shrink-0 space-y-2">
          <button
            onClick={handleRegenerate}
            disabled={regenerating}
            className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50
              text-white font-bold text-sm transition flex items-center justify-center gap-2"
          >
            {regenerating ? (
              <>
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Regenerando...
              </>
            ) : (
              '⚙️ Regenerar clip'
            )}
          </button>
          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-xl border border-gray-700 hover:border-gray-500
              text-gray-400 hover:text-white text-sm transition"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
