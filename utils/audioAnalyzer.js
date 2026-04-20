/**
 * audioAnalyzer.js
 * Auto-detection of "best moments" in raw stream videos using FFmpeg.
 *
 * Pipeline:
 *  1. Audio RMS analysis (1-second buckets) → find peaks above (avg + Xdb)
 *  2. Scene change detection (scdet)        → find abrupt visual cuts
 *  3. Combine into clip candidates [start, end]
 *  4. Filter (min/max duration), dedup overlaps, sort by score
 *  5. Cap at maxClips, generate thumbnails
 */

const { execFile, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const FFMPEG = 'ffmpeg';
const FFPROBE = 'ffprobe';

// ─── Sensitivity profiles ─────────────────────────────────────────────────
// dbThreshold: how many dB above the average RMS counts as a "peak"
// sceneThreshold: scdet threshold — lower = more cuts detected
const SENSITIVITY = {
  baja:  { dbThreshold: 16, sceneThreshold: 14 },
  media: { dbThreshold: 12, sceneThreshold: 10 },
  alta:  { dbThreshold: 8,  sceneThreshold: 7  },
};

// ─── Shell helpers ────────────────────────────────────────────────────────

function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 200 * 1024 * 1024, ...opts }, (err, stdout, stderr) => {
      if (err) {
        err.stderr = stderr || '';
        return reject(err);
      }
      resolve({ stdout, stderr });
    });
  });
}

async function getVideoDuration(videoPath) {
  const { stdout } = await run(FFPROBE, [
    '-v', 'quiet', '-print_format', 'json', '-show_format', videoPath,
  ]);
  return parseFloat(JSON.parse(stdout).format.duration);
}

// ─── 1. Audio RMS analysis ────────────────────────────────────────────────

/**
 * Runs FFmpeg with astats + ametadata to extract per-second RMS levels.
 * Writes the metadata to a temp file and parses it line-by-line.
 *
 * Returns: [{ time: seconds, rms: dB (negative) }, ...]
 */
async function analyzeAudioRMS(videoPath, onProgress) {
  const tmpFile = path.join(os.tmpdir(), `sc-audio-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.txt`);

  try {
    await new Promise((resolve, reject) => {
      // length=1 → 1-second buckets;  reset=1 → reset stats each bucket
      // ametadata writes "lavfi.astats.Overall.RMS_level=<dB>" lines + "frame:N pts:X pts_time:Y" headers
      const args = [
        '-hide_banner', '-nostats',
        '-i', videoPath,
        '-af', `astats=metadata=1:reset=1:length=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=${tmpFile}`,
        '-vn', '-f', 'null', '-',
      ];
      const proc = spawn(FFMPEG, args);
      let stderr = '';

      proc.stderr.on('data', (chunk) => {
        stderr += chunk.toString();
        // Try to parse "time=HH:MM:SS.xx" for progress reporting
        const m = stderr.match(/time=(\d+):(\d+):(\d+\.?\d*)/g);
        if (m && m.length > 0 && onProgress) {
          const last = m[m.length - 1].replace('time=', '');
          const [h, mi, s] = last.split(':').map(Number);
          const t = h * 3600 + mi * 60 + s;
          onProgress(t);
        }
      });

      proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg audio RMS exited ${code}`))));
      proc.on('error', reject);
    });

    // Parse the metadata file
    const samples = [];
    if (!fs.existsSync(tmpFile)) return samples;

    const text = fs.readFileSync(tmpFile, 'utf8');
    const lines = text.split(/\r?\n/);
    let pendingTime = null;

    for (const line of lines) {
      // Headers look like: "frame:0  pts:0  pts_time:0"
      const ht = line.match(/pts_time:(-?\d+\.?\d*)/);
      if (ht) {
        pendingTime = parseFloat(ht[1]);
        continue;
      }
      // RMS line: "lavfi.astats.Overall.RMS_level=-23.456789"
      const rm = line.match(/lavfi\.astats\.Overall\.RMS_level=(-?\d+\.?\d*|-?inf)/);
      if (rm && pendingTime != null) {
        const v = rm[1];
        const rms = v === '-inf' || v === 'inf' ? -100 : parseFloat(v);
        if (!Number.isNaN(rms) && rms > -200) {
          samples.push({ time: pendingTime, rms });
        }
        pendingTime = null;
      }
    }
    return samples;
  } finally {
    try { fs.unlinkSync(tmpFile); } catch {}
  }
}

// ─── 2. Scene change detection ────────────────────────────────────────────

/**
 * Uses scdet filter to find abrupt scene cuts.
 * Returns: [{ time: seconds, score: 0..100 }, ...]
 */
async function detectSceneChanges(videoPath, threshold = 10) {
  return new Promise((resolve, reject) => {
    const proc = spawn(FFMPEG, [
      '-hide_banner', '-nostats',
      '-i', videoPath,
      '-vf', `scdet=threshold=${threshold}`,
      '-an', '-f', 'null', '-',
    ]);
    let stderr = '';
    proc.stderr.on('data', (d) => (stderr += d.toString()));
    proc.on('close', () => {
      const cuts = [];
      // scdet logs: "[scdet @ 0x...] lavfi.scd.score: 12.345 lavfi.scd.time: 23.456"
      const re = /lavfi\.scd\.score:\s*(-?\d+\.?\d*)\s+lavfi\.scd\.time:\s*(-?\d+\.?\d*)/g;
      let m;
      while ((m = re.exec(stderr)) !== null) {
        cuts.push({ time: parseFloat(m[2]), score: parseFloat(m[1]) });
      }
      resolve(cuts);
    });
    proc.on('error', reject);
  });
}

// ─── 3. Build candidate clips ─────────────────────────────────────────────

/**
 * Combines audio peaks + scene cuts into clip candidates.
 *
 * @param {Array}  rmsSamples   - [{ time, rms }]
 * @param {Array}  sceneCuts    - [{ time, score }]
 * @param {number} duration     - total video duration (seconds)
 * @param {object} opts
 *   dbThreshold {number}  - dB above avg to count as peak
 *   minDur      {number}  - min clip duration (seconds)
 *   maxDur      {number}  - max clip duration (seconds)
 *   preRoll     {number}  - seconds to take before peak (default 8)
 *   postRoll    {number}  - seconds to take after peak (default 25)
 *   maxClips    {number|null} - cap on total clips (null = unlimited)
 *
 * @returns {Array<{ start, end, duration, score, reason, peakTime }>}
 */
function buildCandidates(rmsSamples, sceneCuts, duration, opts) {
  const {
    dbThreshold = 12,
    minDur = 8,
    maxDur = 55,
    preRoll = 8,
    postRoll = 25,
    maxClips = 35,
  } = opts;

  // ── Compute baseline (avg RMS) ─────────────────────────────────────────
  let avg = -100;
  let maxRms = -100;
  if (rmsSamples.length > 0) {
    const sum = rmsSamples.reduce((s, x) => s + x.rms, 0);
    avg = sum / rmsSamples.length;
    maxRms = Math.max(...rmsSamples.map((s) => s.rms));
  }
  const peakLine = avg + dbThreshold;       // RMS above this = peak
  const reactionLine = avg + dbThreshold + 6; // RMS above this = "fuerte"

  // ── Audio peaks → candidates ──────────────────────────────────────────
  const audioCandidates = [];
  for (const s of rmsSamples) {
    if (s.rms < peakLine) continue;
    const start = Math.max(0, s.time - preRoll);
    const end = Math.min(duration, s.time + postRoll);
    const intensity = (s.rms - avg) / Math.max(0.001, maxRms - avg); // 0..1
    audioCandidates.push({
      start,
      end,
      duration: end - start,
      score: Math.round(intensity * 100),
      reason: s.rms >= reactionLine ? 'Reacción fuerte' : 'Pico de audio',
      peakTime: s.time,
    });
  }

  // ── Scene cuts → candidates ──────────────────────────────────────────
  // For scene cuts, take a slightly shorter window centered on the cut
  const sceneCandidates = [];
  for (const c of sceneCuts) {
    const start = Math.max(0, c.time - 4);
    const end = Math.min(duration, c.time + 18);
    sceneCandidates.push({
      start,
      end,
      duration: end - start,
      score: Math.round(Math.min(100, c.score * 4)), // scdet score ~10-30
      reason: 'Cambio de escena',
      peakTime: c.time,
    });
  }

  // ── Combine + filter by duration ──────────────────────────────────────
  const all = [...audioCandidates, ...sceneCandidates].filter(
    (c) => c.duration >= minDur && c.duration <= maxDur
  );

  // ── Dedup overlapping clips: keep highest score ───────────────────────
  // Sort by start time, then merge
  all.sort((a, b) => a.start - b.start);
  const deduped = [];
  for (const c of all) {
    const last = deduped[deduped.length - 1];
    if (last && c.start < last.end) {
      // overlaps with previous — keep the one with higher score
      if (c.score > last.score) deduped[deduped.length - 1] = c;
    } else {
      deduped.push(c);
    }
  }

  // ── Sort by score (high → low) and cap ────────────────────────────────
  deduped.sort((a, b) => b.score - a.score);
  const capped = maxClips ? deduped.slice(0, maxClips) : deduped;

  // Re-sort by start time so the user sees them chronologically
  capped.sort((a, b) => a.start - b.start);

  return capped;
}

// ─── 4. Generate thumbnails for review screen ─────────────────────────────

async function generateThumbnail(videoPath, atSeconds, outPath) {
  try {
    await run(FFMPEG, [
      '-y',
      '-ss', atSeconds.toFixed(2),
      '-i', videoPath,
      '-vframes', '1',
      '-q:v', '3',
      '-vf', 'scale=320:-1',
      outPath,
    ]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Generate thumbnails for all candidates (in batches of 4 to limit CPU).
 */
async function generateAllThumbs(videoPath, candidates, outDir, jobId, onProgress) {
  const BATCH = 4;
  for (let i = 0; i < candidates.length; i += BATCH) {
    const batch = candidates.slice(i, i + BATCH);
    await Promise.all(
      batch.map(async (c, idx) => {
        const globalIdx = i + idx;
        const thumbName = `${jobId}-cand-${globalIdx}.jpg`;
        const thumbPath = path.join(outDir, thumbName);
        const ok = await generateThumbnail(videoPath, c.peakTime, thumbPath);
        c.thumbUrl = ok ? `/out/${thumbName}` : null;
      })
    );
    if (onProgress) onProgress(Math.min(candidates.length, i + BATCH), candidates.length);
  }
  return candidates;
}

// ─── 5. Main entry: detect best clips ─────────────────────────────────────

/**
 * Full auto-detection pipeline.
 *
 * @param {string}   videoPath
 * @param {string}   outDir   - dir to save thumbnails
 * @param {string}   jobId
 * @param {object}   options
 *   sensitivity {string}  - 'baja' | 'media' | 'alta'
 *   minDur      {number}
 *   maxDur      {number}
 *   maxClips    {number|null}
 * @param {Function} onEvent  - SSE-style emitter: ({ type, ...data }) => void
 *
 * @returns {Array} candidates (also written to disk)
 */
async function detectClips(videoPath, outDir, jobId, options, onEvent) {
  const {
    sensitivity = 'media',
    minDur = 8,
    maxDur = 55,
    maxClips = 35,
  } = options;

  const profile = SENSITIVITY[sensitivity] || SENSITIVITY.media;

  onEvent({ type: 'detect-info', message: 'Analizando duración del video...', pct: 2 });
  const duration = await getVideoDuration(videoPath);

  // ── Audio RMS analysis (longest step, ~30-50% of video duration) ─────
  onEvent({ type: 'detect-info', message: 'Analizando audio (volumen y picos)...', pct: 5 });
  const startedAudio = Date.now();
  const rmsSamples = await analyzeAudioRMS(videoPath, (currentT) => {
    const audioPct = Math.min(0.55, currentT / duration * 0.55);
    onEvent({
      type: 'detect-progress',
      step: 'audio',
      stepLabel: 'Detectando picos de volumen',
      pct: Math.round(5 + audioPct * 100),
      message: `Detectando picos de volumen... ${Math.round(currentT)}s / ${Math.round(duration)}s`,
    });
  });
  const audioMs = Date.now() - startedAudio;

  // ── Scene change detection ────────────────────────────────────────────
  onEvent({
    type: 'detect-progress',
    step: 'scene',
    stepLabel: 'Analizando cambios de escena',
    pct: 60,
    message: 'Analizando cambios de escena...',
  });
  let sceneCuts = [];
  try {
    sceneCuts = await detectSceneChanges(videoPath, profile.sceneThreshold);
  } catch (e) {
    // Scene detection failure is non-fatal
    onEvent({ type: 'detect-warning', message: 'Detección de escenas falló, usando solo audio.' });
  }

  // ── Build candidates ──────────────────────────────────────────────────
  onEvent({
    type: 'detect-progress',
    step: 'analyze',
    stepLabel: 'Combinando resultados',
    pct: 75,
    message: `Combinando ${rmsSamples.length} muestras de audio + ${sceneCuts.length} cambios de escena...`,
  });
  const candidates = buildCandidates(rmsSamples, sceneCuts, duration, {
    dbThreshold: profile.dbThreshold,
    minDur, maxDur, maxClips,
  });

  if (candidates.length === 0) {
    throw new Error('No se detectaron clips. Intenta con sensibilidad alta.');
  }

  // ── Generate thumbnails ───────────────────────────────────────────────
  onEvent({
    type: 'detect-progress',
    step: 'thumbs',
    stepLabel: 'Generando thumbnails',
    pct: 80,
    message: `Generando thumbnails (${candidates.length} clips)...`,
  });
  await generateAllThumbs(videoPath, candidates, outDir, jobId, (done, total) => {
    onEvent({
      type: 'detect-progress',
      step: 'thumbs',
      stepLabel: 'Generando thumbnails',
      pct: Math.round(80 + (done / total) * 18),
      message: `Generando thumbnails... ${done}/${total}`,
    });
  });

  // Stamp each candidate with an id (1..N) for the UI
  candidates.forEach((c, i) => { c.id = i + 1; });

  // ── Save candidates JSON ──────────────────────────────────────────────
  const candFile = path.join(outDir, `${jobId}-candidates.json`);
  fs.writeFileSync(candFile, JSON.stringify({
    jobId,
    videoPath,
    duration,
    audioStats: { samples: rmsSamples.length, audioMs, sceneCuts: sceneCuts.length },
    sensitivity,
    options: { minDur, maxDur, maxClips },
    candidates,
  }, null, 2));

  onEvent({
    type: 'detect-complete',
    pct: 100,
    message: `${candidates.length} clips detectados`,
    jobId,
    candidates,
    duration,
  });

  return candidates;
}

module.exports = { detectClips, getVideoDuration };
