/**
 * ConfigScreen.jsx
 * Two-column config panel: options (left) + live preview (right).
 * Extracts a frame from the uploaded video file for the preview.
 */

import { useState, useEffect } from 'react';
import LivePreview from './LivePreview';

// ─── Primitives ────────────────────────────────────────────────────────────

function Toggle({ checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full
        border-2 border-transparent transition-colors duration-200 focus:outline-none
        ${checked ? 'bg-brand-600' : 'bg-gray-700'}`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow
          transform transition-transform duration-200
          ${checked ? 'translate-x-5' : 'translate-x-0'}`}
      />
    </button>
  );
}

function Slider({ label, value, onChange, min = 0, max = 100, step = 1, suffix = '%' }) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center">
        <span className="text-xs text-gray-400">{label}</span>
        <span className="text-xs font-mono bg-gray-800 text-white px-2 py-0.5 rounded-md">
          {value}{suffix}
        </span>
      </div>
      <input
        type="range"
        min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 appearance-none rounded-full bg-gray-700 accent-brand-500 cursor-pointer"
      />
      <div className="flex justify-between text-[10px] text-gray-700">
        <span>{min}{suffix}</span><span>{max}{suffix}</span>
      </div>
    </div>
  );
}

// Card wrapper for each config section
function Card({ children, className = '' }) {
  return (
    <div className={`bg-gray-900/80 border border-gray-800 rounded-2xl p-5 space-y-4 ${className}`}>
      {children}
    </div>
  );
}

function SectionHeader({ title, subtitle, extra }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-sm font-semibold text-white">{title}</p>
        {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
      </div>
      {extra}
    </div>
  );
}

// ─── Frame extractor ─────────────────────────────────────────────────────

async function extractVideoFrame(file) {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    let done = false;

    const finish = (dataUrl) => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(url);
      resolve(dataUrl);
    };

    video.addEventListener('seeked', () => {
      try {
        const W = Math.min(video.videoWidth, 640);
        const H = Math.round(W * video.videoHeight / video.videoWidth);
        const canvas = document.createElement('canvas');
        canvas.width = W; canvas.height = H;
        canvas.getContext('2d').drawImage(video, 0, 0, W, H);
        finish(canvas.toDataURL('image/jpeg', 0.82));
      } catch {
        finish(null);
      }
    }, { once: true });

    video.addEventListener('error', () => finish(null), { once: true });
    video.preload = 'metadata';
    video.muted = true;
    video.src = url;
    video.onloadedmetadata = () => { video.currentTime = 1; };

    // Fallback timeout
    setTimeout(() => finish(null), 8000);
  });
}

// ─── ConfigScreen ─────────────────────────────────────────────────────────

export default function ConfigScreen({ config, setConfig, file, streamName, onBack, onProcess }) {
  const [frameUrl, setFrameUrl] = useState(null);
  const [frameLoading, setFrameLoading] = useState(true);
  // Is the source frame horizontal? True for original camera footage (16:9)
  const [isHorizontal, setIsHorizontal] = useState(true);

  const set = (key, val) => setConfig((c) => ({ ...c, [key]: val }));

  // Extract first frame from the uploaded video
  useEffect(() => {
    if (!file) return;
    setFrameLoading(true);
    setFrameUrl(null);

    extractVideoFrame(file).then((url) => {
      if (url) {
        // Detect aspect ratio by loading the data URL into an Image
        const img = new Image();
        img.onload = () => {
          setIsHorizontal(img.naturalWidth >= img.naturalHeight);
          setFrameUrl(url);
          setFrameLoading(false);
        };
        img.src = url;
      } else {
        setFrameLoading(false);
      }
    });
  }, [file]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_200px] xl:grid-cols-[1fr_220px] gap-6 max-w-4xl mx-auto items-start">

      {/* ═══ LEFT: Options ═══════════════════════════════════════════════ */}
      <div className="space-y-4">

        {/* File summary */}
        <Card>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-900/50 flex items-center justify-center text-brand-400 flex-shrink-0">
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
        </Card>

        {/* ── Aspect ratio ── */}
        <Card>
          <SectionHeader
            title="Relación de aspecto"
            subtitle="¿Cómo convertir el video a formato vertical 9:16?"
          />
          <div className="grid grid-cols-2 gap-3">

            {/* Smart Crop */}
            <button
              type="button"
              onClick={() => set('aspectRatio', 'smartcrop')}
              className={`p-4 rounded-xl border-2 text-left transition-all duration-150 space-y-3
                ${config.aspectRatio === 'smartcrop'
                  ? 'border-brand-500 bg-brand-950/60 shadow-lg shadow-brand-900/20'
                  : 'border-gray-700/80 bg-gray-800/30 hover:border-gray-600 hover:bg-gray-800/50'}`}
            >
              {/* Illustration */}
              <div className="h-[60px] rounded-lg overflow-hidden relative bg-gray-950">
                {/* Blurred bands */}
                <div className="absolute inset-0 bg-gradient-to-b from-indigo-950/80 via-slate-900 to-indigo-950/80"
                  style={{ filter: 'blur(4px)' }} />
                {/* Sharp center band */}
                <div className="absolute inset-x-0 top-[28%] bottom-[28%] flex items-center justify-center
                  border-y border-blue-700/30 bg-blue-950/40">
                  <div className="flex items-center gap-1.5">
                    <div className="w-5 h-[1px] bg-gray-400/60" />
                    <span className="text-[7px] text-gray-300 font-medium uppercase tracking-wide">video</span>
                    <div className="w-5 h-[1px] bg-gray-400/60" />
                  </div>
                </div>
                {/* Blur label */}
                <span className="absolute top-1 right-2 text-[7px] text-gray-500">blur</span>
              </div>
              <div>
                <p className="text-xs font-bold text-white">Crop inteligente</p>
                <p className="text-[10px] text-gray-500 leading-snug mt-0.5">Fondo borroso del mismo video</p>
              </div>
              {config.aspectRatio === 'smartcrop' && (
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-brand-400" />
                  <span className="text-[10px] text-brand-400 font-medium">Seleccionado</span>
                </div>
              )}
            </button>

            {/* Compress */}
            <button
              type="button"
              onClick={() => set('aspectRatio', 'compress')}
              className={`p-4 rounded-xl border-2 text-left transition-all duration-150 space-y-3
                ${config.aspectRatio === 'compress'
                  ? 'border-brand-500 bg-brand-950/60 shadow-lg shadow-brand-900/20'
                  : 'border-gray-700/80 bg-gray-800/30 hover:border-gray-600 hover:bg-gray-800/50'}`}
            >
              {/* Illustration */}
              <div className="h-[60px] rounded-lg overflow-hidden relative bg-gray-950 flex items-stretch">
                <div className="flex-1 bg-gradient-to-br from-gray-800 to-gray-900 flex items-center justify-center">
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-10 h-[22px] border border-gray-600 rounded-sm bg-gray-700/60 flex items-center justify-center">
                      <span className="text-[6px] text-gray-400 font-mono">16:9</span>
                    </div>
                    <svg className="w-3 h-3 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                    <div className="w-6 h-[28px] border border-gray-600 rounded-sm bg-gray-700/60 flex items-center justify-center">
                      <span className="text-[6px] text-gray-400 font-mono">9:16</span>
                    </div>
                  </div>
                </div>
              </div>
              <div>
                <p className="text-xs font-bold text-white">Comprimir</p>
                <p className="text-[10px] text-gray-500 leading-snug mt-0.5">Escala directamente a 9:16</p>
              </div>
              {config.aspectRatio === 'compress' && (
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 rounded-full bg-brand-400" />
                  <span className="text-[10px] text-brand-400 font-medium">Seleccionado</span>
                </div>
              )}
            </button>
          </div>
        </Card>

        {/* ── Logo de Kick ── */}
        <Card>
          <SectionHeader
            title="Logo de Kick"
            subtitle="Aparece centrado encima del watermark"
            extra={<Toggle checked={config.kickLogo} onChange={(v) => set('kickLogo', v)} />}
          />
          {config.kickLogo && (
            <div className="space-y-3">
              <p className="text-xs text-gray-400 font-medium">Elige el logo:</p>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { key: 'green',  src: '/kick-logo.png',  label: 'Verde',       file: 'kick-logo.png',  accent: 'border-green-500 bg-green-950/40' },
                  { key: 'white',  src: '/kick-logo1.png', label: 'Blanco/Negro', file: 'kick-logo1.png', accent: 'border-gray-300 bg-white/5' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => set('kickLogoVariant', opt.key)}
                    className={`p-4 rounded-xl border-2 text-center transition-all duration-150 space-y-3
                      ${config.kickLogoVariant === opt.key
                        ? opt.accent
                        : 'border-gray-700/80 bg-gray-800/30 hover:border-gray-600'}`}
                  >
                    {/* Real logo image */}
                    <div className="h-10 flex items-center justify-center">
                      <img
                        src={opt.src}
                        alt={opt.label}
                        className="max-h-full max-w-full object-contain"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                          e.currentTarget.nextSibling.style.display = 'flex';
                        }}
                      />
                      <div style={{ display: 'none' }}
                        className="w-full h-full items-center justify-center text-gray-600 text-[10px]">
                        {opt.key === 'green' ? '🟢' : '⬜'} {opt.file}
                      </div>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-gray-200">{opt.label}</p>
                      <p className="text-[10px] text-gray-600 font-mono mt-0.5">{opt.file}</p>
                    </div>
                    {config.kickLogoVariant === opt.key && (
                      <div className="flex items-center justify-center gap-1">
                        <div className={`w-1.5 h-1.5 rounded-full ${opt.key === 'green' ? 'bg-green-400' : 'bg-gray-300'}`} />
                        <span className={`text-[10px] font-medium ${opt.key === 'green' ? 'text-green-400' : 'text-gray-300'}`}>
                          Seleccionado
                        </span>
                      </div>
                    )}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-gray-600 bg-gray-800/40 rounded-lg px-3 py-2">
                📁 Coloca los logos en <code className="text-gray-500">client/public/</code>
              </p>
            </div>
          )}
        </Card>

        {/* ── Subtítulos ── */}
        <Card>
          <SectionHeader
            title="Subtítulos automáticos"
            subtitle="Generados con Whisper · máx 4 palabras/línea"
            extra={<Toggle checked={config.subtitles} onChange={(v) => set('subtitles', v)} />}
          />
          {config.subtitles && (
            <div className="space-y-4 pt-1">
              {/* Style selector */}
              <div className="space-y-2">
                <p className="text-xs text-gray-400 font-medium">Estilo de subtítulos</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { key: 'tiktok',    label: 'TikTok Classic',   desc: 'Blanco, bold, fondo negro',    preview: { bg: '#000000cc', text: '#ffffff', weight: 'bold' } },
                    { key: 'podcast',   label: 'Podcast Style',    desc: 'Blanco fino, fondo sutil',     preview: { bg: '#00000066', text: '#e5e5e5', weight: 'normal' } },
                    { key: 'highlight', label: 'Highlight Words',  desc: 'Palabras clave en color',      preview: { bg: '#000000aa', text: '#facc15', weight: 'bold' } },
                    { key: 'minimal',   label: 'Minimal',          desc: 'Solo texto con sombra',        preview: { bg: 'transparent', text: '#ffffff', weight: 'bold' } },
                  ].map((style) => (
                    <button
                      key={style.key}
                      type="button"
                      onClick={() => set('subtitleStyle', style.key)}
                      className={`p-3 rounded-xl border-2 text-left transition-all duration-150 space-y-2
                        ${(config.subtitleStyle || 'tiktok') === style.key
                          ? 'border-brand-500 bg-brand-950/60'
                          : 'border-gray-700/80 bg-gray-800/30 hover:border-gray-600'}`}
                    >
                      <div className="h-8 rounded-lg flex items-center justify-center overflow-hidden"
                        style={{ background: style.preview.bg === 'transparent' ? 'linear-gradient(to right, #374151, #1f2937)' : style.preview.bg }}>
                        <span className="text-[11px] px-2"
                          style={{ color: style.preview.text, fontWeight: style.preview.weight, textShadow: style.preview.bg === 'transparent' ? '0 1px 4px #000' : 'none' }}>
                          {style.key === 'highlight' ? <><span style={{ color: '#facc15' }}>MEJOR</span> momento</> : 'Ejemplo texto'}
                        </span>
                      </div>
                      <div>
                        <p className="text-[11px] font-bold text-white">{style.label}</p>
                        <p className="text-[10px] text-gray-500 mt-0.5">{style.desc}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
              <Slider
                label="Posición vertical"
                value={config.subtitlePosition}
                onChange={(v) => set('subtitlePosition', v)}
                min={20} max={90}
              />
              <Slider
                label="Tamaño de fuente"
                value={config.subtitleFontSize}
                onChange={(v) => set('subtitleFontSize', v)}
                min={24} max={72} step={2} suffix="px"
              />
            </div>
          )}
        </Card>

        {/* ── Procesamiento avanzado ── */}
        <Card>
          <SectionHeader title="Opciones avanzadas" subtitle="Ajustes de audio, transiciones y calidad" />
          <div className="space-y-4 pt-1">
            <Slider
              label="Volumen del audio"
              value={config.volume ?? 100}
              onChange={(v) => set('volume', v)}
              min={50} max={150} step={5}
            />
            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center justify-between bg-gray-800/40 rounded-xl px-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-gray-200">Cortar silencios</p>
                  <p className="text-[10px] text-gray-500 mt-0.5">Elimina pausas largas</p>
                </div>
                <Toggle checked={config.silenceCrop ?? false} onChange={(v) => set('silenceCrop', v)} />
              </div>
              <div className="flex items-center justify-between bg-gray-800/40 rounded-xl px-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-gray-200">Fade in/out</p>
                  <p className="text-[10px] text-gray-500 mt-0.5">Transición suave</p>
                </div>
                <Toggle checked={config.fade ?? false} onChange={(v) => set('fade', v)} />
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs text-gray-400 font-medium">Calidad de exportación</p>
              <div className="flex gap-2">
                {[{ v: 8, label: '8 Mbps', sub: 'Alta' }, { v: 5, label: '5 Mbps', sub: 'Media' }, { v: 3, label: '3 Mbps', sub: 'Liviana' }].map((opt) => (
                  <button
                    key={opt.v}
                    type="button"
                    onClick={() => set('bitrate', opt.v)}
                    className={`flex-1 py-2.5 px-3 rounded-xl border-2 text-center transition-all
                      ${(config.bitrate ?? 5) === opt.v
                        ? 'border-brand-500 bg-brand-950/60'
                        : 'border-gray-700/80 bg-gray-800/30 hover:border-gray-600'}`}
                  >
                    <p className="text-xs font-bold text-white">{opt.label}</p>
                    <p className="text-[10px] text-gray-500">{opt.sub}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Card>

        {/* ── Watermark ── */}
        <Card>
          <SectionHeader
            title="Watermark"
            subtitle="kick.com/carrreon · texto blanco con sombra"
            extra={<Toggle checked={config.watermark} onChange={(v) => set('watermark', v)} />}
          />
          {config.watermark && (
            <div className="space-y-4 pt-1">
              <Slider
                label="Posición vertical"
                value={config.watermarkPosition}
                onChange={(v) => set('watermarkPosition', v)}
                min={20} max={95}
              />
              <Slider
                label="Tamaño de fuente"
                value={config.watermarkFontSize}
                onChange={(v) => set('watermarkFontSize', v)}
                min={16} max={60} step={2} suffix="px"
              />
            </div>
          )}
        </Card>

        {/* ── Buttons ── */}
        <div className="flex gap-3 pb-4">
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
            onClick={onProcess}
            className="flex-[2] py-3.5 rounded-xl bg-brand-600 hover:bg-brand-500
              text-white font-bold text-base transition
              shadow-lg shadow-brand-900/30 active:scale-[0.98]"
          >
            🎬 Procesar clips
          </button>
        </div>
      </div>

      {/* ═══ RIGHT: Live Preview (sticky) ════════════════════════════════ */}
      <div className="lg:sticky lg:top-24 lg:self-start">
        <div className="bg-gray-900/80 border border-gray-800 rounded-2xl p-4 space-y-3">
          {/* Header */}
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            <span className="text-xs font-semibold text-gray-300 uppercase tracking-wide">
              Preview en vivo
            </span>
          </div>

          <LivePreview
            frameUrl={frameUrl}
            frameLoading={frameLoading}
            isHorizontal={isHorizontal}
            aspectRatio={config.aspectRatio}
            subtitles={config.subtitles}
            subtitlePosition={config.subtitlePosition}
            subtitleFontSize={config.subtitleFontSize}
            watermark={config.watermark}
            watermarkPosition={config.watermarkPosition}
            watermarkFontSize={config.watermarkFontSize}
            kickLogo={config.kickLogo}
            kickLogoVariant={config.kickLogoVariant}
          />

          <p className="text-[10px] text-gray-600 text-center leading-relaxed">
            El preview refleja posiciones en tiempo real. Los detalles finales dependen del render.
          </p>
        </div>
      </div>

    </div>
  );
}
