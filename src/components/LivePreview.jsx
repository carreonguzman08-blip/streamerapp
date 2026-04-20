/**
 * LivePreview.jsx
 * Shared real-time CSS preview for ConfigScreen and ClipEditor.
 *
 * Shows a 9:16 "phone screen" with:
 *  - Smart-crop blur simulation (CSS blur + object-fit)
 *  - Subtitle placeholder at the configured vertical position
 *  - Logo image (from /kick-logo.png or /kick-logo1.png) at configured position
 *  - Watermark text at configured position
 *
 * All positions update instantly as props change — no re-render delay.
 */

// ─── Scale helpers ────────────────────────────────────────────────────────
// Preview container is ~300 px tall; actual video is 1920 px.
// We scale text sizes to be readable while preserving proportions.
const PREVIEW_H_PX = 300;
const VIDEO_H_PX   = 1920;
const S             = (PREVIEW_H_PX / VIDEO_H_PX) * 2.8; // scale factor (×2.8 for readability)

function px(actualPx, minPx = 7) {
  return `${Math.max(minPx, Math.round(actualPx * S))}px`;
}

// ─── SmartCrop BG ─────────────────────────────────────────────────────────
// Simulates the blurred-background + sharp-center effect in CSS.
function SmartCropFrame({ frameUrl }) {
  return (
    <>
      {/* Blurred stretched background */}
      <div className="absolute inset-0 overflow-hidden">
        <img
          src={frameUrl}
          alt=""
          className="absolute inset-0 w-full h-full"
          style={{
            objectFit: 'cover',
            filter: 'blur(10px) brightness(0.7)',
            transform: 'scale(1.08)',
            transformOrigin: 'center',
          }}
        />
      </div>
      {/* Sharp foreground — width-fitted, vertically centered */}
      <div className="absolute inset-0 flex items-center overflow-hidden">
        <img
          src={frameUrl}
          alt=""
          className="w-full"
          style={{ objectFit: 'contain', display: 'block' }}
        />
      </div>
    </>
  );
}

// ─── LivePreview ──────────────────────────────────────────────────────────

/**
 * @param {string|null} frameUrl         URL of video frame to display (null = placeholder)
 * @param {boolean}     frameLoading     Show spinner instead of frame
 * @param {boolean}     isHorizontal     true = source frame is 16:9 (original video)
 *                                       false = already 9:16 (processed thumbnail)
 * @param {string}      aspectRatio      'smartcrop' | 'compress'
 * @param {boolean}     subtitles
 * @param {number}      subtitlePosition % from top (0-100)
 * @param {number}      subtitleFontSize actual px in the 1920-tall video
 * @param {boolean}     watermark
 * @param {number}      watermarkPosition % from top (0-100)
 * @param {number}      watermarkFontSize actual px
 * @param {boolean}     kickLogo
 * @param {string}      kickLogoVariant  'green' | 'white'
 */
export default function LivePreview({
  frameUrl       = null,
  frameLoading   = false,
  isHorizontal   = true,
  aspectRatio    = 'smartcrop',
  subtitles      = true,
  subtitlePosition  = 65,
  subtitleFontSize  = 44,
  watermark      = true,
  watermarkPosition = 75,
  watermarkFontSize = 28,
  kickLogo       = true,
  kickLogoVariant   = 'green',
}) {
  const logoSrc = kickLogoVariant === 'white' ? '/kick-logo1.png' : '/kick-logo.png';

  // Logo height in preview pixels (60px in 1920-tall video)
  const logoH = Math.max(14, Math.round(60 * S));

  return (
    <div className="space-y-3">
      {/* ── Phone frame ──────────────────────────────────────────────────── */}
      <div
        className="relative mx-auto rounded-[18px] overflow-hidden shadow-2xl ring-1 ring-white/10"
        style={{ aspectRatio: '9/16', width: '160px', background: '#111' }}
      >
        {/* ── Base image / placeholder ── */}
        {frameLoading ? (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
            <div className="w-6 h-6 border-2 border-gray-700 border-t-brand-500 rounded-full animate-spin" />
          </div>
        ) : frameUrl ? (
          isHorizontal && aspectRatio === 'smartcrop' ? (
            <SmartCropFrame frameUrl={frameUrl} />
          ) : (
            <img
              src={frameUrl}
              alt=""
              className="absolute inset-0 w-full h-full"
              style={{ objectFit: isHorizontal ? 'fill' : 'cover' }}
            />
          )
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gray-900">
            <svg className="w-7 h-7 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M15 10l4.553-2.276A1 1 0 0121 8.723v6.554a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            <span className="text-[10px] text-gray-600">Sin preview</span>
          </div>
        )}

        {/* ── Subtitle overlay ── */}
        {subtitles && (
          <div
            className="absolute left-0 right-0 flex justify-center px-1 pointer-events-none"
            style={{ top: `${subtitlePosition}%`, transform: 'translateY(-50%)' }}
          >
            <div
              className="bg-black/80 text-white font-bold text-center leading-tight rounded-sm px-2 py-[2px]"
              style={{ fontSize: px(subtitleFontSize, 8), fontFamily: 'Helvetica, Arial, sans-serif' }}
            >
              Ejemplo de subtítulo
            </div>
          </div>
        )}

        {/* ── Logo + Watermark stack ── */}
        {(kickLogo || watermark) && (
          <div
            className="absolute left-0 right-0 flex flex-col items-center pointer-events-none"
            style={{ top: `${watermarkPosition}%`, transform: 'translateY(-50%)' }}
          >
            {kickLogo && (
              <img
                src={logoSrc}
                alt="Logo"
                style={{ height: `${logoH}px`, objectFit: 'contain', maxWidth: '70%', marginBottom: '2px' }}
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
            )}
            {watermark && (
              <span
                style={{
                  fontSize: px(watermarkFontSize, 7),
                  color: 'white',
                  fontFamily: 'Helvetica, Arial, sans-serif',
                  fontWeight: '600',
                  textShadow: '1px 1px 3px rgba(0,0,0,0.95)',
                  letterSpacing: '0.01em',
                  lineHeight: 1.25,
                }}
              >
                kick.com/carrreon
              </span>
            )}
          </div>
        )}

        {/* ── Position guide lines ── */}
        {subtitles && (
          <div
            className="absolute left-0 right-0 border-t border-dashed border-blue-400/50 pointer-events-none"
            style={{ top: `${subtitlePosition}%` }}
          />
        )}
        {(kickLogo || watermark) && (
          <div
            className="absolute left-0 right-0 border-t border-dashed border-violet-400/50 pointer-events-none"
            style={{ top: `${watermarkPosition}%` }}
          />
        )}

        {/* Corner badge: aspect ratio */}
        <div className="absolute top-2 left-2 bg-black/60 text-[8px] text-gray-300 px-1.5 py-0.5 rounded font-mono">
          {aspectRatio === 'smartcrop' ? '🎯 Crop' : '⬜ Comp'}
        </div>
      </div>

      {/* ── Legend ── */}
      <div className="space-y-1 px-1">
        {(watermark || kickLogo) && (
          <div className="flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1.5 text-gray-500">
              <div className="w-3 h-px bg-violet-400" />
              <span>Watermark</span>
            </div>
            <span className="text-violet-400 font-mono">{watermarkPosition}%</span>
          </div>
        )}
        {subtitles && (
          <div className="flex items-center justify-between text-[11px]">
            <div className="flex items-center gap-1.5 text-gray-500">
              <div className="w-3 h-px bg-blue-400" />
              <span>Subtítulos</span>
            </div>
            <span className="text-blue-400 font-mono">{subtitlePosition}%</span>
          </div>
        )}
      </div>
    </div>
  );
}
