/**
 * ClipperScreen.jsx
 * Wraps the original Stream Clipper app inside the new Streamer Control Center layout.
 * All video processing logic is IDENTICAL to the original App.jsx — only import paths changed.
 *
 * State machine:
 *   mode-select → idle → (manual) config → uploading → processing → complete
 *               → idle → (auto)   auto-config → detecting → review → config → uploading → processing → complete
 */
import { useState, useRef, useCallback, useEffect } from 'react';
import ModeSelector from '../components/ModeSelector';
import AutoDetectConfig from '../components/AutoDetectConfig';
import DetectionProgress from '../components/DetectionProgress';
import ClipsReview from '../components/ClipsReview';
import ConfigScreen from '../components/ConfigScreen';
import ProgressSection from '../components/ProgressSection';
import Gallery from '../components/Gallery';
import ClipEditor from '../components/ClipEditor';

const DEFAULT_CONFIG = {
  aspectRatio: 'smartcrop',
  subtitles: true,
  subtitleStyle: 'tiktok',
  watermark: true,
  watermarkPosition: 75,
  watermarkFontSize: 28,
  kickLogo: true,
  kickLogoVariant: 'green',
  subtitlePosition: 65,
  subtitleFontSize: 44,
  maxWordsPerLine: 4,
  volume: 100,
  silenceCrop: false,
  fade: false,
  bitrate: 5,
};

const DEFAULT_AUTO_CONFIG = {
  sensitivity: 'media',
  minDur: 8,
  maxDur: 35,
  maxClips: '20',
};

const ScissorsIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <circle cx="6" cy="6" r="3" strokeWidth={2} />
    <circle cx="6" cy="18" r="3" strokeWidth={2} />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12" />
  </svg>
);

const UploadIcon = () => (
  <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
      d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
  </svg>
);

function formatFileSize(b) {
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`;
  return `${(b / 1024 ** 3).toFixed(2)} GB`;
}

function DropZone({ file, onFile, disabled, accent = 'brand' }) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);
  const onDrop = useCallback((e) => {
    e.preventDefault(); setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f && f.type.startsWith('video/')) onFile(f);
  }, [onFile]);

  const accentBorder = accent === 'fuchsia' ? 'border-fuchsia-400 bg-fuchsia-900/20' : 'border-brand-400 bg-brand-900/20';
  const fileBorder   = accent === 'fuchsia' ? 'border-fuchsia-600 bg-fuchsia-900/10' : 'border-brand-600 bg-brand-900/10';
  const iconBg       = accent === 'fuchsia' ? 'bg-fuchsia-700/30 text-fuchsia-300'   : 'bg-brand-700/30 text-brand-400';

  return (
    <div
      onClick={() => !disabled && inputRef.current?.click()}
      onDrop={onDrop}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      className={`rounded-2xl border-2 border-dashed transition-all duration-200 cursor-pointer
        flex flex-col items-center justify-center gap-4 p-10 min-h-[200px]
        ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
        ${dragging ? `${accentBorder} scale-[1.01]` : file ? fileBorder : 'border-gray-700 bg-gray-900/40 hover:border-gray-500'}`}
    >
      <input ref={inputRef} type="file" accept="video/*" className="hidden"
        disabled={disabled} onChange={(e) => e.target.files[0] && onFile(e.target.files[0])} />
      {file ? (
        <>
          <div className={`w-14 h-14 rounded-2xl ${iconBg} flex items-center justify-center`}>
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M15 10l4.553-2.276A1 1 0 0121 8.723v6.554a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          </div>
          <div className="text-center">
            <p className="font-semibold text-white truncate max-w-xs">{file.name}</p>
            <p className="text-sm text-gray-400 mt-1">{formatFileSize(file.size)}</p>
          </div>
          {!disabled && <p className="text-xs text-gray-600">Clic para cambiar</p>}
        </>
      ) : (
        <>
          <div className="text-gray-500"><UploadIcon /></div>
          <div className="text-center">
            <p className="text-lg font-medium text-gray-300">{dragging ? 'Suelta el video aquí' : 'Arrastra tu stream aquí'}</p>
            <p className="text-sm text-gray-500 mt-1">o haz clic para seleccionar</p>
            <p className="text-xs text-gray-600 mt-2">MP4, MOV, MKV · Cualquier tamaño</p>
          </div>
        </>
      )}
    </div>
  );
}

function PhaseBar({ phase, mode }) {
  const stepsAuto   = ['Modo', 'Subir', 'Detectar', 'Revisar', 'Config', 'Procesar', 'Listo'];
  const stepsManual = ['Modo', 'Subir', 'Configurar', 'Procesar', 'Listo'];
  const steps = mode === 'auto' ? stepsAuto : stepsManual;
  const idxMap = mode === 'auto'
    ? { 'mode-select':0, idle:1, 'auto-config':2, detecting:2, review:3, config:4, uploading:5, processing:5, complete:6, error:5 }
    : { 'mode-select':0, idle:1, config:2, uploading:3, processing:3, complete:4, error:3 };
  const idx = idxMap[phase] ?? 0;
  return (
    <div className="flex items-center gap-1 justify-center flex-wrap">
      {steps.map((s, i) => (
        <div key={s} className="flex items-center gap-1">
          <div className={`flex items-center gap-1.5 text-xs font-medium transition-colors
            ${i < idx ? 'text-brand-400' : i === idx ? 'text-white' : 'text-gray-600'}`}>
            <div className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border
              ${i < idx ? 'bg-brand-600 border-brand-600 text-white' : i === idx ? 'bg-gray-800 border-brand-500 text-white' : 'bg-gray-900 border-gray-700 text-gray-600'}`}>
              {i < idx ? '✓' : i + 1}
            </div>
            <span className="hidden sm:inline">{s}</span>
          </div>
          {i < steps.length - 1 && <div className={`w-6 h-px ${i < idx ? 'bg-brand-600' : 'bg-gray-800'}`} />}
        </div>
      ))}
    </div>
  );
}

const HELP_ITEMS = [
  { q: '¿Cómo funciona?', a: 'Sube tu stream completo (MP4, MOV, MKV). En modo Manual, detecta cortes por pantalla negra. En modo IA, analiza audio y escenas para encontrar los mejores momentos automáticamente.' },
  { q: '¿Qué formatos acepta?', a: 'Cualquier video: MP4, MOV, MKV, AVI, FLV. No hay límite de tamaño. Un stream de 2 horas pesa ~5-10 GB.' },
  { q: '¿Cuánto tarda?', a: 'Aproximadamente 1-3 minutos por clip (cortar + transcribir con Whisper + renderizar). Un stream de 2 horas con 15 clips tarda ~20-40 minutos.' },
  { q: '¿Qué incluye cada clip?', a: 'El video se convierte a 9:16 vertical con crop inteligente o compresión. Opcionalmente: subtítulos automáticos Whisper, watermark de texto y logo de Kick.' },
  { q: '¿Dónde se guardan los clips?', a: 'En la carpeta out/ del servidor, accesibles desde la galería final. Puedes descargarlos directamente desde la app.' },
];

function HelpAccordion() {
  const [open, setOpen] = useState(null);
  return (
    <div className="max-w-xl mx-auto space-y-2">
      <p className="text-xs font-bold text-gray-500 uppercase tracking-widest text-center mb-4">❓ Preguntas frecuentes</p>
      {HELP_ITEMS.map((item, i) => (
        <div key={i} className="border border-white/8 rounded-xl overflow-hidden">
          <button
            onClick={() => setOpen(open === i ? null : i)}
            className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-white/5 transition">
            <span className="text-sm font-medium text-gray-200">{item.q}</span>
            <span className={`text-gray-500 transition-transform duration-200 flex-shrink-0 ml-3 ${open === i ? 'rotate-180' : ''}`}>▾</span>
          </button>
          {open === i && (
            <div className="px-4 pb-3 text-sm text-gray-400 leading-relaxed border-t border-white/5">
              {item.a}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export default function ClipperScreen() {
  const [phase, setPhase] = useState('mode-select');
  const [mode, setMode] = useState(null);
  const [file, setFile] = useState(null);
  const [streamName, setStreamName] = useState('');
  const [config, setConfig] = useState({ ...DEFAULT_CONFIG });
  const [autoConfig, setAutoConfig] = useState({ ...DEFAULT_AUTO_CONFIG });
  const [detectJobId, setDetectJobId] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [selectedClipIds, setSelectedClipIds] = useState([]);
  const [detectProgress, setDetectProgress] = useState({ pct: 0, step: '', stepLabel: '', message: '', eta: null, warnings: [] });
  const detectStartedRef = useRef(0);
  const [progress, setProgress] = useState({ current: 0, total: 0, step: '', stepLabel: '', pct: 0, message: '', eta: null, warnings: [] });
  const [clips, setClips] = useState([]);
  const [jobId, setJobId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [editingClip, setEditingClip] = useState(null);
  const esRef = useRef(null);

  useEffect(() => () => esRef.current?.close(), []);

  const canContinue = file && streamName.trim().length > 0;

  const handleReset = () => {
    esRef.current?.close();
    setPhase('mode-select'); setMode(null); setFile(null); setStreamName('');
    setConfig({ ...DEFAULT_CONFIG }); setAutoConfig({ ...DEFAULT_AUTO_CONFIG });
    setDetectJobId(null); setCandidates([]); setSelectedClipIds([]);
    setDetectProgress({ pct: 0, step: '', stepLabel: '', message: '', eta: null, warnings: [] });
    setProgress({ current: 0, total: 0, step: '', stepLabel: '', pct: 0, message: '', eta: null, warnings: [] });
    setClips([]); setJobId(null); setErrorMsg(''); setEditingClip(null);
  };

  const subscribeProcessSse = (jid) => {
    const es = new EventSource(`/api/progress/${jid}`);
    esRef.current = es;
    es.onmessage = (e) => {
      const data = JSON.parse(e.data);
      if (data.type === 'info')         setProgress((p) => ({ ...p, message: data.message }));
      else if (data.type === 'warning') setProgress((p) => ({ ...p, warnings: [...(p.warnings || []), data.message] }));
      else if (data.type === 'start')   setProgress((p) => ({ ...p, total: data.total, message: data.message }));
      else if (data.type === 'progress') setProgress((p) => ({ ...p, current: data.current, total: data.total, step: data.step, stepLabel: data.stepLabel, pct: data.pct, message: data.message, eta: data.eta }));
      else if (data.type === 'complete') { setClips(data.clips); setJobId(data.jobId); setPhase('complete'); es.close(); }
      else if (data.type === 'error')    { setErrorMsg(data.message); setPhase('error'); es.close(); }
    };
    es.onerror = () => { if (phase !== 'complete') { setErrorMsg('Se perdió la conexión con el servidor.'); setPhase('error'); } es.close(); };
  };

  const handleProcessManual = async () => {
    setPhase('uploading');
    setProgress((p) => ({ ...p, message: 'Subiendo video...' }));
    try {
      const fd = new FormData();
      fd.append('video', file); fd.append('streamName', streamName.trim());
      fd.append('aspectRatio', config.aspectRatio); fd.append('subtitles', String(config.subtitles));
      fd.append('subtitleFontSize', String(config.subtitleFontSize)); fd.append('subtitlePosition', String(config.subtitlePosition));
      fd.append('maxWordsPerLine', String(config.maxWordsPerLine)); fd.append('watermark', String(config.watermark));
      fd.append('watermarkPosition', String(config.watermarkPosition)); fd.append('watermarkFontSize', String(config.watermarkFontSize));
      fd.append('kickLogo', String(config.kickLogo)); fd.append('kickLogoVariant', config.kickLogoVariant || 'green');
      fd.append('subtitleStyle', config.subtitleStyle || 'tiktok');
      fd.append('volume', String(config.volume ?? 100));
      fd.append('silenceCrop', String(config.silenceCrop ?? false));
      fd.append('fade', String(config.fade ?? false));
      fd.append('bitrate', String(config.bitrate ?? 5));
      const res = await fetch('/api/process', { method: 'POST', body: fd });
      if (!res.ok) throw new Error('Error al iniciar el procesamiento');
      const { jobId: jid } = await res.json();
      setJobId(jid); setPhase('processing'); subscribeProcessSse(jid);
    } catch (err) { setErrorMsg(err.message); setPhase('error'); }
  };

  const handleStartDetection = async () => {
    setPhase('detecting');
    setDetectProgress({ pct: 0, step: '', stepLabel: 'Iniciando', message: 'Subiendo video...', eta: null, warnings: [] });
    detectStartedRef.current = Date.now();
    try {
      const fd = new FormData();
      fd.append('video', file); fd.append('streamName', streamName.trim());
      fd.append('sensitivity', autoConfig.sensitivity); fd.append('minDur', String(autoConfig.minDur));
      fd.append('maxDur', String(autoConfig.maxDur)); fd.append('maxClips', autoConfig.maxClips);
      const res = await fetch('/api/detect', { method: 'POST', body: fd });
      if (!res.ok) throw new Error('Error al iniciar la detección');
      const { jobId: jid } = await res.json();
      setDetectJobId(jid);
      const es = new EventSource(`/api/progress/${jid}`);
      esRef.current = es;
      es.onmessage = (e) => {
        const data = JSON.parse(e.data);
        if (data.type === 'detect-info') setDetectProgress((p) => ({ ...p, message: data.message, pct: data.pct ?? p.pct }));
        else if (data.type === 'detect-warning') setDetectProgress((p) => ({ ...p, warnings: [...(p.warnings || []), data.message] }));
        else if (data.type === 'detect-progress') {
          const elapsed = (Date.now() - detectStartedRef.current) / 1000;
          const eta = data.pct > 5 ? Math.round((elapsed / data.pct) * (100 - data.pct)) : null;
          setDetectProgress((p) => ({ ...p, step: data.step, stepLabel: data.stepLabel, pct: data.pct, message: data.message, eta }));
        } else if (data.type === 'detect-complete') {
          setCandidates(data.candidates); setSelectedClipIds(data.candidates.map((c) => c.id));
          setPhase('review'); es.close();
        } else if (data.type === 'error') { setErrorMsg(data.message); setPhase('error'); es.close(); }
      };
      es.onerror = () => { setErrorMsg('Se perdió la conexión.'); setPhase('error'); es.close(); };
    } catch (err) { setErrorMsg(err.message); setPhase('error'); }
  };

  const handleProcessAuto = async () => {
    setPhase('uploading');
    setProgress((p) => ({ ...p, message: 'Iniciando procesamiento...' }));
    try {
      const res = await fetch('/api/process-detected', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: detectJobId, selectedIds: selectedClipIds, config: {
          aspectRatio: config.aspectRatio, subtitles: config.subtitles,
          subtitleStyle: config.subtitleStyle || 'tiktok',
          subtitleFontSize: config.subtitleFontSize, subtitlePosition: config.subtitlePosition,
          maxWordsPerLine: config.maxWordsPerLine, watermark: config.watermark,
          watermarkPosition: config.watermarkPosition, watermarkFontSize: config.watermarkFontSize,
          kickLogo: config.kickLogo, kickLogoVariant: config.kickLogoVariant,
          volume: config.volume ?? 100, silenceCrop: config.silenceCrop ?? false,
          fade: config.fade ?? false, bitrate: config.bitrate ?? 5,
        }}),
      });
      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || 'Error'); }
      const { jobId: jid } = await res.json();
      setJobId(jid); setPhase('processing'); subscribeProcessSse(jid);
    } catch (err) { setErrorMsg(err.message); setPhase('error'); }
  };

  const handleProcess = () => (mode === 'auto' ? handleProcessAuto() : handleProcessManual());

  const handleRegenerated = ({ clipNum, url, thumb }) =>
    setClips((prev) => prev.map((c) => (c.clipNum === clipNum ? { ...c, url, thumb } : c)));

  return (
    <div className="min-h-screen bg-app">
      {/* Inner header */}
      <div className="sticky top-0 z-10 border-b border-white/5 bg-app/90 backdrop-blur">
        <div className="max-w-7xl mx-auto px-6 py-3 flex items-center gap-3">
          <div className="w-7 h-7 rounded-lg bg-brand-700 flex items-center justify-center text-white text-sm flex-shrink-0">
            <ScissorsIcon />
          </div>
          <div className="flex-1">
            <span className="text-sm font-bold text-white">Stream Clipper</span>
            {mode === 'auto' && <span className="ml-2 text-[10px] font-bold uppercase bg-fuchsia-600/30 text-fuchsia-300 px-2 py-0.5 rounded-full border border-fuchsia-500/30">✨ IA</span>}
            {mode === 'manual' && <span className="ml-2 text-[10px] font-bold uppercase bg-brand-600/30 text-brand-300 px-2 py-0.5 rounded-full border border-brand-500/30">Manual</span>}
          </div>
          <PhaseBar phase={phase} mode={mode} />
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8">

        {phase === 'mode-select' && (
          <div className="space-y-10">
            <ModeSelector onPick={(m) => { setMode(m); setPhase('idle'); }} />
            <HelpAccordion />
          </div>
        )}

        {phase === 'idle' && (
          <div className="max-w-xl mx-auto space-y-6">
            <div className="text-center space-y-1 pb-2">
              <h2 className="text-2xl font-bold text-white">{mode === 'auto' ? 'Sube tu stream crudo' : 'Sube tu stream'}</h2>
              <p className="text-gray-500 text-sm">{mode === 'auto' ? 'La IA detectará los mejores momentos automáticamente' : 'Detecta automáticamente los clips separados por pantalla negra'}</p>
            </div>
            <DropZone file={file} onFile={setFile} accent={mode === 'auto' ? 'fuchsia' : 'brand'} />
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-300">Nombre del stream</label>
              <input type="text" value={streamName} onChange={(e) => setStreamName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && canContinue && setPhase(mode === 'auto' ? 'auto-config' : 'config')}
                placeholder="ej: warzone-tournamento-abril"
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500/50 transition" />
              <p className="text-xs text-gray-600">Los clips se llamarán: <code className="text-gray-500">clip-1-{streamName || 'nombre'}.mp4</code></p>
            </div>
            {file && (() => {
              const sizeMB = file.size / (1024 * 1024);
              const estDurMin = Math.round(sizeMB / 100); // ~100 MB/min for 13 Mbps stream
              const estClips = Math.max(1, Math.round(estDurMin / 8));
              const estLow = estClips * 1;
              const estHigh = estClips * 3;
              return (
                <div className="bg-gray-900/50 border border-gray-800 rounded-xl px-4 py-3 space-y-2.5">
                  <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Estimación pre-procesamiento</p>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div>
                      <p className="text-sm font-bold text-white">{sizeMB < 1024 ? `${sizeMB.toFixed(0)} MB` : `${(sizeMB/1024).toFixed(1)} GB`}</p>
                      <p className="text-[10px] text-gray-600 mt-0.5">Archivo</p>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white">~{estDurMin > 0 ? estDurMin : '?'} min</p>
                      <p className="text-[10px] text-gray-600 mt-0.5">Duración est.</p>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white">~{estLow}–{estHigh} min</p>
                      <p className="text-[10px] text-gray-600 mt-0.5">Procesado est.</p>
                    </div>
                  </div>
                  <p className="text-[10px] text-gray-700 text-center">Estimación basada en ~{estClips} clips. Puede variar.</p>
                </div>
              );
            })()}

            <div className="flex gap-3">
              <button onClick={() => setPhase('mode-select')} className="px-5 py-4 rounded-xl border border-white/10 hover:border-white/20 text-gray-400 hover:text-white transition">←</button>
              <button onClick={() => setPhase(mode === 'auto' ? 'auto-config' : 'config')} disabled={!canContinue}
                className={`flex-1 py-4 rounded-xl font-bold text-base transition-all text-white shadow-lg active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed
                  ${mode === 'auto' ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 hover:from-fuchsia-500 hover:to-purple-500 shadow-fuchsia-900/40' : 'bg-brand-600 hover:bg-brand-500 shadow-brand-900/30'}`}>
                {mode === 'auto' ? '✨ Configurar detección →' : 'Continuar → Configurar'}
              </button>
            </div>
          </div>
        )}

        {phase === 'auto-config' && (
          <AutoDetectConfig config={autoConfig} setConfig={setAutoConfig} file={file} streamName={streamName}
            onBack={() => setPhase('idle')} onDetect={handleStartDetection} />
        )}

        {phase === 'detecting' && (
          <div className="max-w-xl mx-auto space-y-4">
            <div className="text-center space-y-1 pb-2">
              <h2 className="text-2xl font-bold text-white">✨ Analizando stream</h2>
              <p className="text-gray-500 text-sm">FFmpeg está revisando audio y escenas</p>
            </div>
            <DetectionProgress progress={detectProgress} />
          </div>
        )}

        {phase === 'review' && (
          <ClipsReview candidates={candidates} onBack={() => setPhase('auto-config')}
            onContinue={(ids) => { setSelectedClipIds(ids); setPhase('config'); }} />
        )}

        {phase === 'config' && (
          <div className="space-y-4">
            <div className="text-center space-y-1 pb-2">
              <h2 className="text-2xl font-bold text-white">Configuración</h2>
              <p className="text-gray-500 text-sm">{mode === 'auto' ? `${selectedClipIds.length} clips seleccionados` : 'Ajusta cómo se procesarán los clips'}</p>
            </div>
            <ConfigScreen config={config} setConfig={setConfig} file={file} streamName={streamName}
              onBack={() => setPhase(mode === 'auto' ? 'review' : 'idle')} onProcess={handleProcess} />
          </div>
        )}

        {(phase === 'uploading' || phase === 'processing') && (
          <div className="max-w-xl mx-auto space-y-4">
            <div className="text-center space-y-1 pb-2">
              <h2 className="text-2xl font-bold text-white">Procesando</h2>
              <p className="text-gray-500 text-sm">No cierres esta ventana</p>
            </div>
            <ProgressSection progress={progress} />
            <p className="text-center text-xs text-gray-600">Los clips se guardan en <code>out/</code> conforme se procesan</p>
          </div>
        )}

        {phase === 'complete' && clips.length > 0 && (
          <div className="space-y-8">
            <Gallery clips={clips} onEdit={(clip) => setEditingClip(clip)} />
            <div className="flex justify-center">
              <button onClick={handleReset} className="px-6 py-3 rounded-xl border border-white/10 hover:border-brand-600 text-gray-400 hover:text-white transition text-sm">
                ← Procesar otro stream
              </button>
            </div>
          </div>
        )}

        {phase === 'error' && (
          <div className="max-w-xl mx-auto space-y-4">
            <div className="rounded-2xl bg-red-950/40 border border-red-800/60 p-8 text-center space-y-3">
              <p className="text-3xl">❌</p>
              <p className="font-semibold text-red-300 text-lg">Error</p>
              <p className="text-sm text-red-400/80 font-mono">{errorMsg}</p>
            </div>
            <button onClick={handleReset} className="w-full py-3 rounded-xl border border-white/10 hover:border-white/20 text-gray-300 hover:text-white transition">Volver al inicio</button>
          </div>
        )}
      </main>

      {editingClip && (
        <ClipEditor clip={editingClip} jobId={jobId} initialConfig={config}
          onClose={() => setEditingClip(null)} onRegenerated={handleRegenerated} />
      )}
    </div>
  );
}
