/**
 * videoProcessor.js
 * Full pipeline: black-screen detection → clip extraction → Whisper → render
 *
 * Config object shape (nested, used internally):
 * {
 *   aspectRatio:  'smartcrop' | 'compress'
 *   subtitles:  { enabled, fontSize, position, maxWordsPerLine }
 *   watermark:  { enabled, position, fontSize }
 *   kickLogo:   { enabled, variant }   variant: 'green' | 'white'
 *   _jobId:     string  (injected by server)
 * }
 */

const { execFile, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { srtToAss } = require('./srtProcessor');

const FFMPEG = 'ffmpeg';
const FFPROBE = 'ffprobe';
const WHISPER = '/Users/santiago/Library/Python/3.9/bin/whisper';
const FONT_FILE = '/System/Library/Fonts/Helvetica.ttc';
const WATERMARK_TEXT = 'kick.com/carrreon';

const LOGO_HEIGHT = 60; // pixels in the 1920-tall output video

/** Returns absolute path to the logo file based on variant */
function getLogoPath(variant) {
  const pub = path.join(__dirname, '..', 'public');
  return variant === 'white'
    ? path.join(pub, 'kick-logo1.png')
    : path.join(pub, 'kick-logo.png'); // default: green
}

// ─── Shell helpers ────────────────────────────────────────────────────────

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 200 * 1024 * 1024, ...opts }, (err, stdout, stderr) => {
      if (err) {
        err.stderr = stderr || '';
        err.stdout = stdout || '';
        return reject(err);
      }
      resolve({ stdout, stderr });
    });
  });
}

function runStreamed(cmd, args) {
  return new Promise((resolve, reject) => {
    let out = '';
    const proc = spawn(cmd, args);
    proc.stderr.on('data', (d) => (out += d.toString()));
    proc.stdout.on('data', (d) => (out += d.toString()));
    proc.on('close', () => resolve(out));
    proc.on('error', reject);
  });
}

// ─── Video analysis ────────────────────────────────────────────────────────

async function getVideoDuration(videoPath) {
  const { stdout } = await run(FFPROBE, [
    '-v', 'quiet',
    '-print_format', 'json',
    '-show_format',
    videoPath,
  ]);
  return parseFloat(JSON.parse(stdout).format.duration);
}

async function detectBlackScreens(videoPath) {
  const output = await runStreamed(FFMPEG, [
    '-i', videoPath,
    '-vf', 'blackdetect=d=1.0:pix_th=0.10',
    '-an', '-f', 'null', '-',
  ]);
  const blacks = [];
  const re = /black_start:([\d.]+)\s+black_end:([\d.]+)\s+black_duration:([\d.]+)/g;
  let m;
  while ((m = re.exec(output)) !== null) {
    const dur = parseFloat(m[3]);
    if (dur >= 1.0) blacks.push({ start: parseFloat(m[1]), end: parseFloat(m[2]), duration: dur });
  }
  return blacks;
}

function calculateSegments(blacks, videoDuration, minDuration = 2) {
  const segs = [];
  let cur = 0;
  for (const b of blacks) {
    const d = b.start - cur;
    if (d >= minDuration) segs.push({ start: cur, end: b.start, duration: d });
    cur = b.end;
  }
  const last = videoDuration - cur;
  if (last >= minDuration) segs.push({ start: cur, end: videoDuration, duration: last });
  return segs;
}

// ─── Clip extraction ───────────────────────────────────────────────────────

async function extractClip(videoPath, outputPath, startTime, duration) {
  await run(FFMPEG, [
    '-y',
    '-ss', startTime.toFixed(3),
    '-t', duration.toFixed(3),
    '-i', videoPath,
    '-c', 'copy',
    '-avoid_negative_ts', 'make_zero',
    outputPath,
  ]);
}

// ─── Transcription ─────────────────────────────────────────────────────────

async function transcribeClip(clipPath, outputDir) {
  await run(
    WHISPER,
    [clipPath, '--model', 'base', '--output_format', 'srt', '--output_dir', outputDir, '--verbose', 'False'],
    { timeout: 300000 }
  );
  const srtName = path.basename(clipPath, path.extname(clipPath)) + '.srt';
  const srtPath = path.join(outputDir, srtName);
  return fs.existsSync(srtPath) ? srtPath : null;
}

// ─── Filter complex builder ────────────────────────────────────────────────

/**
 * Builds the FFmpeg filter_complex string from config + optional ASS file.
 *
 * Returns:
 *  filterComplex  {string}   Full filter chain string
 *  outputLabel    {string}   The label of the final video output
 *  extraInputs    {string[]} Additional -i paths (e.g. logo file)
 */
function buildFilterComplex(config, assPath) {
  const logoVariant = config.kickLogo?.variant || 'green';
  const LOGO_PATH = getLogoPath(logoVariant);
  const hasLogo = !!(config.kickLogo?.enabled && fs.existsSync(LOGO_PATH));

  // Shared measurements
  const wPos = config.watermark?.position ?? 75;
  const wFontSize = config.watermark?.fontSize ?? 28;
  const textY = Math.round(1920 * wPos / 100);

  let n = 0;
  const id = () => `fc${n++}`;

  const parts = [];
  let last = '0:v';

  // ── 1. Aspect ratio ─────────────────────────────────────────────────────
  const arOut = id();
  if (config.aspectRatio === 'smartcrop') {
    // Split → blurred BG (stretched) + sharp FG (width-fitted) → overlay
    const bgIn = id(), fgIn = id(), bg = id(), fg = id();
    parts.push(`[${last}]split=2[${bgIn}][${fgIn}]`);
    parts.push(`[${bgIn}]scale=1080:1920:force_original_aspect_ratio=disable,boxblur=20[${bg}]`);
    parts.push(`[${fgIn}]scale=1080:-1[${fg}]`);
    parts.push(`[${bg}][${fg}]overlay=(W-w)/2:(H-h)/2[${arOut}]`);
  } else {
    // Simple scale/compress
    parts.push(`[${last}]scale=1080:1920:force_original_aspect_ratio=disable[${arOut}]`);
  }
  last = arOut;

  // ── 2. Subtitles (ASS) ──────────────────────────────────────────────────
  if (config.subtitles?.enabled !== false && assPath && fs.existsSync(assPath)) {
    const subsOut = id();
    // Paths in /tmp have no spaces or colons; single-quote them for FFmpeg filter
    const escaped = assPath.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    parts.push(`[${last}]ass='${escaped}'[${subsOut}]`);
    last = subsOut;
  }

  // ── 3. Kick logo (image overlay above watermark text) ───────────────────
  let logoInputIdx = null;
  if (hasLogo) {
    logoInputIdx = 1; // logo is always the 2nd -i input
    const logoY = Math.max(0, textY - LOGO_HEIGHT - 10); // 10px gap above watermark text
    const logoScaled = id(), logoOut = id();
    // scale=-1:H preserves aspect ratio while setting exact height
    parts.push(`[${logoInputIdx}:v]scale=-1:${LOGO_HEIGHT}[${logoScaled}]`);
    parts.push(`[${last}][${logoScaled}]overlay=(W-w)/2:${logoY}[${logoOut}]`);
    last = logoOut;
  }

  // ── 4. Watermark drawtext ────────────────────────────────────────────────
  if (config.watermark?.enabled !== false) {
    const wmOut = id();
    // Escape Helvetica.ttc path colons for the drawtext filter
    const escapedFont = FONT_FILE.replace(/:/g, '\\:');
    parts.push(
      `[${last}]drawtext=fontfile='${escapedFont}':text='${WATERMARK_TEXT}':fontcolor=white:fontsize=${wFontSize}:x=(w-text_w)/2:y=${textY}:shadowcolor=black:shadowx=2:shadowy=2[${wmOut}]`
    );
    last = wmOut;
  }

  return {
    filterComplex: parts.join(';'),
    outputLabel: last,
    extraInputs: hasLogo ? [LOGO_PATH] : [],
  };
}

// ─── Thumbnail ─────────────────────────────────────────────────────────────

async function generateThumbnail(clipPath, thumbPath) {
  try {
    await run(FFMPEG, [
      '-y', '-ss', '00:00:02', '-i', clipPath,
      '-vframes', '1', '-q:v', '2', '-vf', 'scale=270:480',
      thumbPath,
    ]);
  } catch {
    // thumbnails are optional
  }
}

// ─── Main render ────────────────────────────────────────────────────────────

/**
 * Render a single clip: apply subtitles + logo + watermark + aspect ratio.
 *
 * @param {string} rawClipPath  - Extracted raw clip (stream-copied)
 * @param {string|null} srtPath - Path to .srt file (may be null)
 * @param {string} outputPath   - Final output .mp4 path
 * @param {object} config       - Nested config object
 */
async function renderFinalClip(rawClipPath, srtPath, outputPath, config) {
  // We need /tmp for the ASS file to avoid path-with-spaces issues
  const tmpId = `sc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const tmpDir = path.join(os.tmpdir(), tmpId);
  fs.mkdirSync(tmpDir, { recursive: true });

  try {
    // Generate ASS subtitle file in /tmp
    let assPath = null;
    if (config.subtitles?.enabled !== false && srtPath && fs.existsSync(srtPath)) {
      try {
        const assContent = srtToAss(srtPath, {
          fontSize: config.subtitles?.fontSize ?? 44,
          positionPercent: config.subtitles?.position ?? 65,
          maxWordsPerLine: config.subtitles?.maxWordsPerLine ?? 4,
        });
        assPath = path.join(tmpDir, 'subs.ass');
        fs.writeFileSync(assPath, assContent, 'utf8');
      } catch (e) {
        console.warn('⚠️  ASS generation failed:', e.message);
      }
    }

    const { filterComplex, outputLabel, extraInputs } = buildFilterComplex(config, assPath);

    const inputArgs = ['-i', rawClipPath];
    for (const p of extraInputs) inputArgs.push('-i', p);

    await run(
      FFMPEG,
      [
        '-y',
        ...inputArgs,
        '-filter_complex', filterComplex,
        '-map', `[${outputLabel}]`,
        '-map', '0:a',
        '-c:v', 'libx264',
        '-crf', '18',
        '-preset', 'medium',
        '-r', '60',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-movflags', '+faststart',
        outputPath,
      ],
      { timeout: 600000 }
    );
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

// ─── Main processing pipeline ───────────────────────────────────────────────

/**
 * Orchestrates the full pipeline for one uploaded video.
 *
 * @param {string}   videoPath  - Path to uploaded video
 * @param {string}   streamName - Sanitized stream name
 * @param {string}   outDir     - Output directory (absolute)
 * @param {object}   config     - Processing config (nested)
 * @param {Function} onProgress - Callback for SSE events
 * @param {Array|null} preDefinedSegments - Optional: skip blackdetect and use these
 *                                          [{ start, end }] in seconds
 */
async function processVideo(videoPath, streamName, outDir, config, onProgress, preDefinedSegments = null) {
  const jobId = config._jobId || `job-${Date.now()}`;
  const rawDir = path.join(outDir, 'raw');
  fs.mkdirSync(rawDir, { recursive: true });

  // Temp dir for Whisper output (cleaned up after)
  const tmpDir = path.join(os.tmpdir(), `sc-main-${Date.now()}`);
  fs.mkdirSync(tmpDir, { recursive: true });

  try {
    onProgress({ type: 'info', message: 'Analizando video...' });
    const duration = await getVideoDuration(videoPath);

    let segments;
    if (preDefinedSegments && preDefinedSegments.length > 0) {
      // ── Auto mode: use the segments the user picked from the review screen ──
      onProgress({ type: 'info', message: `Usando ${preDefinedSegments.length} clips seleccionados...` });
      segments = preDefinedSegments
        .map((s) => ({
          start: Math.max(0, s.start),
          end: Math.min(duration, s.end),
          duration: Math.min(duration, s.end) - Math.max(0, s.start),
        }))
        .filter((s) => s.duration > 0)
        .sort((a, b) => a.start - b.start);
    } else {
      // ── Manual mode (existing): detect black screens between clips ──
      onProgress({ type: 'info', message: 'Detectando cortes entre clips...' });
      const blacks = await detectBlackScreens(videoPath);
      segments = calculateSegments(blacks, duration);
    }
    if (segments.length === 0) throw new Error('No se encontraron clips válidos en el video.');

    onProgress({
      type: 'start',
      total: segments.length,
      message: `✅ ${segments.length} clips detectados. Iniciando procesamiento...`,
    });

    const clips = [];
    const metaSegments = [];
    const timings = []; // seconds per clip, for ETA

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const clipNum = i + 1;
      const clipStartMs = Date.now();

      // Paths
      const rawBase = `clip-${clipNum}-${streamName}-raw`;
      const rawClipPath = path.join(rawDir, `${rawBase}.mp4`);
      const rawSrtPath = path.join(rawDir, `${rawBase}.srt`);
      const outFilename = `clip-${clipNum}-${streamName}.mp4`;
      const thumbFilename = `clip-${clipNum}-${streamName}-thumb.jpg`;
      const outputPath = path.join(outDir, outFilename);
      const thumbPath = path.join(outDir, thumbFilename);

      // ETA (based on average time of completed clips)
      const eta =
        timings.length > 0
          ? Math.round((timings.reduce((a, b) => a + b, 0) / timings.length) * (segments.length - i))
          : null;

      // ── Extract ──────────────────────────────────────────────────────────
      onProgress({
        type: 'progress',
        current: clipNum,
        total: segments.length,
        step: 'extracting',
        stepLabel: 'Cortando',
        pct: Math.round(((i + 0.05) / segments.length) * 100),
        eta,
        message: `Cortando clip ${clipNum} de ${segments.length}...`,
      });
      await extractClip(videoPath, rawClipPath, seg.start, seg.duration);

      // ── Transcribe ───────────────────────────────────────────────────────
      onProgress({
        type: 'progress',
        current: clipNum,
        total: segments.length,
        step: 'transcribing',
        stepLabel: 'Transcribiendo audio',
        pct: Math.round(((i + 0.35) / segments.length) * 100),
        eta,
        message: `Transcribiendo audio: clip ${clipNum} de ${segments.length}...`,
      });

      let srtPath = null;
      if (config.subtitles?.enabled !== false) {
        try {
          const tmpSrt = await transcribeClip(rawClipPath, tmpDir);
          if (tmpSrt) {
            fs.copyFileSync(tmpSrt, rawSrtPath);
            srtPath = rawSrtPath;
          }
        } catch (e) {
          console.warn(`⚠️  Whisper falló clip ${clipNum}:`, e.message);
          onProgress({ type: 'warning', message: `Clip ${clipNum}: subtítulos omitidos (Whisper falló)` });
        }
      }

      // ── Render ───────────────────────────────────────────────────────────
      onProgress({
        type: 'progress',
        current: clipNum,
        total: segments.length,
        step: 'rendering',
        stepLabel: 'Aplicando efectos',
        pct: Math.round(((i + 0.65) / segments.length) * 100),
        eta,
        message: `Aplicando efectos: clip ${clipNum} de ${segments.length}...`,
      });
      await renderFinalClip(rawClipPath, srtPath, outputPath, config);
      await generateThumbnail(outputPath, thumbPath);

      timings.push((Date.now() - clipStartMs) / 1000);

      clips.push({
        clipNum,
        filename: outFilename,
        url: `/out/${outFilename}`,
        thumb: `/out/${thumbFilename}`,
        duration: Math.round(seg.duration),
        streamName,
      });

      metaSegments.push({
        clipNum,
        start: seg.start,
        duration: seg.duration,
        rawClipPath,
        srtPath: fs.existsSync(rawSrtPath) ? rawSrtPath : null,
        outputPath,
        thumbPath,
      });
    }

    // ── Save job metadata (for clip editor / regeneration) ─────────────────
    try {
      // Strip any non-serializable or circular values from config before writing
      const safeConfig = JSON.parse(JSON.stringify(config));
      const meta = {
        jobId,
        streamName,
        createdAt: new Date().toISOString(),
        config: safeConfig,
        segments: metaSegments,
      };
      fs.writeFileSync(path.join(outDir, `${jobId}-meta.json`), JSON.stringify(meta, null, 2));
    } catch (metaErr) {
      console.warn('⚠️  No se pudo guardar metadata del job:', metaErr.message);
      // Non-fatal — clips are already rendered, just log and continue
    }

    onProgress({
      type: 'complete',
      jobId,
      clips,
      message: `🎉 ¡Listo! ${clips.length} clips procesados.`,
    });
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

// ─── Clip regeneration (for editor) ───────────────────────────────────────

/**
 * Re-render a single clip with updated config.
 * Reads raw clip + SRT from saved metadata.
 *
 * @param {string} jobId     - Original job ID
 * @param {number} clipNum   - 1-based clip number
 * @param {object} newConfig - Merged config overrides (nested)
 * @param {string} outDir    - Output directory
 * @returns {{ clipNum, url, thumb }}
 */
async function regenerateClip(jobId, clipNum, newConfig, outDir) {
  const metaPath = path.join(outDir, `${jobId}-meta.json`);
  if (!fs.existsSync(metaPath)) throw new Error('Metadata del job no encontrada.');

  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  const seg = meta.segments.find((s) => s.clipNum === clipNum);
  if (!seg) throw new Error(`Clip ${clipNum} no encontrado.`);
  if (!fs.existsSync(seg.rawClipPath)) throw new Error('Raw clip no encontrado en disco.');

  // Merge: new config overrides original job config
  const mergedConfig = {
    ...meta.config,
    ...newConfig,
    subtitles: { ...meta.config.subtitles, ...newConfig.subtitles },
    watermark: { ...meta.config.watermark, ...newConfig.watermark },
    kickLogo: { ...meta.config.kickLogo, ...newConfig.kickLogo },
  };

  await renderFinalClip(seg.rawClipPath, seg.srtPath, seg.outputPath, mergedConfig);
  await generateThumbnail(seg.outputPath, seg.thumbPath);

  const ts = Date.now();
  return {
    clipNum,
    url: `/out/${path.basename(seg.outputPath)}?t=${ts}`,
    thumb: `/out/${path.basename(seg.thumbPath)}?t=${ts}`,
  };
}

module.exports = { processVideo, regenerateClip };
