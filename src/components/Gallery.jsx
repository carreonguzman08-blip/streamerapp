/**
 * Gallery.jsx
 * Grid of processed clips, each with play preview, download, and edit button.
 */

import { useState, useRef } from 'react';

function formatDuration(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

// ─── ClipCard ─────────────────────────────────────────────────────────────

function ClipCard({ clip, onEdit }) {
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef(null);

  const toggle = () => {
    if (!videoRef.current) return;
    if (playing) videoRef.current.pause();
    else videoRef.current.play();
    setPlaying(!playing);
  };

  const handleDownload = (e) => {
    e.stopPropagation();
    const a = document.createElement('a');
    // Strip cache-busting query for download
    a.href = clip.url.split('?')[0];
    a.download = clip.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="rounded-xl bg-gray-900 border border-gray-800 overflow-hidden group
      hover:border-gray-600 transition-all duration-200 flex flex-col">

      {/* Video preview (9:16) */}
      <div className="relative bg-black flex-shrink-0" style={{ aspectRatio: '9/16' }}>
        <video
          ref={videoRef}
          src={clip.url}
          poster={clip.thumb}
          className="w-full h-full object-cover"
          onEnded={() => setPlaying(false)}
          preload="metadata"
          playsInline
        />

        {/* Play/pause overlay */}
        <button
          onClick={toggle}
          className="absolute inset-0 flex items-center justify-center
            bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity"
        >
          {playing ? (
            <svg className="w-11 h-11 text-white drop-shadow-lg" fill="currentColor" viewBox="0 0 24 24">
              <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
            </svg>
          ) : (
            <svg className="w-11 h-11 text-white drop-shadow-lg" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>

        {/* Badges */}
        <div className="absolute top-2 left-2 bg-brand-600/90 text-white text-[11px] font-bold px-2 py-0.5 rounded-md">
          #{clip.clipNum}
        </div>
        {clip.duration > 0 && (
          <div className="absolute bottom-2 right-2 bg-black/70 text-white text-[10px] px-1.5 py-0.5 rounded">
            {formatDuration(clip.duration)}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-2.5 space-y-2">
        <p className="text-[10px] text-gray-500 truncate">{clip.filename}</p>
        <div className="flex gap-1.5">
          <button
            onClick={handleDownload}
            className="flex-1 flex items-center justify-center gap-1 bg-brand-700 hover:bg-brand-600
              text-white text-[11px] font-semibold px-2 py-1.5 rounded-lg transition"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Descargar
          </button>
          <button
            onClick={() => onEdit(clip)}
            className="flex items-center justify-center gap-1 bg-gray-700 hover:bg-gray-600
              text-white text-[11px] font-semibold px-2.5 py-1.5 rounded-lg transition"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            Editar
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Gallery ──────────────────────────────────────────────────────────────

export default function Gallery({ clips, onEdit }) {
  const downloadAll = async () => {
    for (let i = 0; i < clips.length; i++) {
      await new Promise((r) => setTimeout(r, i * 700));
      const a = document.createElement('a');
      a.href = clips[i].url.split('?')[0];
      a.download = clips[i].filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-green-900/40 flex items-center justify-center text-green-400">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">
              {clips.length} clips listos
            </h2>
            <p className="text-sm text-gray-400">
              Guardados en <code className="text-brand-400">out/</code>
            </p>
          </div>
        </div>

        <button
          onClick={downloadAll}
          className="flex items-center gap-2 bg-brand-600 hover:bg-brand-500 text-white
            font-semibold px-5 py-2.5 rounded-xl transition shadow-lg shadow-brand-900/30"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          Descargar todos
        </button>
      </div>

      {/* Clip grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
        {clips.map((clip) => (
          <ClipCard key={`${clip.clipNum}-${clip.url}`} clip={clip} onEdit={onEdit} />
        ))}
      </div>
    </div>
  );
}
