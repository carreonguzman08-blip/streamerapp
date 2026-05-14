/**
 * audioAnalyzer.js
 * Auto-detection of "best moments" in raw stream videos using FFmpeg.
 *
 * Pipeline:
 *  1. Audio RMS analysis (1-second buckets) → peaks, sustained highs, variance bursts
 *  2. Scene change detection (scdet)        → abrupt visual cuts
 *  3. Combine into clip candidates [start, end]
 *  4. Filter (min/max duration), dedup overlaps, sort by score
 *  5. Cap at maxClips, generate thumbnails
 *
 * Moment types detected:
 *  - "Reacción fuerte"   : sudden RMS spike far above baseline (laughs, shouts, hype)
 *  - "Pico de audio"     : moderate RMS peak above threshold
 *  - "Energía sostenida" : multi-second window of consistently elevated volume
 *  - "Momento dinámico"  : high audio variance (animated conversation, storytelling)
 *  - "Cambio de escena"  : scdet-detected visual cut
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
  media: { dbThreshold: 11, sceneThreshold: 10 },
  alta:  { dbThreshold: 7,  sceneThreshold: 6  },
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
 * Returns: [{ time: seconds, rms: dB (negative) }, ...]
 */
async function analyzeAudioRMS(videoPath, onProgress) {
  const tmpFile = path.join(
    os.tmpdir(),
    `sc-audio-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.txt`
  );

  try {
    await new Promise((resolve, reject) => {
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
        const m = stderr.match(/time=(\d+):(\d+):(\d+\.?\d*)/g);
        if (m && m.length > 0 && onProgress) {
          const last = m[m.length - 1].replace('time=', '');
          const [h, mi, s] = last.split(':').map(Number);
          const t = h * 3600 + mi * 60 + s;
          onProgress(t);
        }
      });

      proc.on('close', (code) =>
        code === 0 ? resolve() : reject(new Error(`ffmpeg audio RMS exited ${code}`))
      );
      proc.on('error', reject);
    });

    const samples = [];
    if (!fs.existsSync(tmpFile)) return samples;

    const text = fs.readFileSync(tmpFile, 'utf8');
    const lines = text.split(/\r?\n/);
    let pendingTime = null;

    for (const line of lines) {
      const ht = line.match(/pts_time:(-?\d+\.?\d*)/);
      if (ht) { pendingTime = parseFloat(ht[1]); continue; }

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

// ─── 3. Signal analysis helpers ───────────────────────────────────────────

/**
 * Rolling-window average over rmsSamples (1-second buckets).
 */
function rollingAvg(samples, windowSec) {
  const half = Math.floor(windowSec / 2);
  return samples.map((_, i) => {
    const lo = Math.max(0, i - half);
    const hi = Math.min(samples.length - 1, i + half);
    let sum = 0;
    for (let j = lo; j <= hi; j++) sum += samples[j].rms;
    return sum / (hi - lo + 1);
  });
}

/**
 * Rolling-window standard deviation of RMS (energy variance detector).
 */
function rollingStd(samples, windowSec) {
  const half = Math.floor(windowSec / 2);
  return samples.map((_, i) => {
    const lo = Math.max(0, i - half);
    const hi = Math.min(samples.length - 1, i + half);
    const n = hi - lo + 1;
    let sum = 0, sumSq = 0;
    for (let j = lo; j <= hi; j++) {
      sum += samples[j].rms;
      sumSq += samples[j].rms ** 2;
    }
    const mean = sum / n;
    return Math.sqrt(Math.max(0, sumSq / n - mean ** 2));
  });
}

// ─── 4. Build candidate clips ─────────────────────────────────────────────

/**
 * Combines audio peaks + sustained energy + variance + scene cuts into clip candidates.
 *
 * @param {Array}  rmsSamples   - [{ time, rms }]
 * @param {Array}  sceneCuts    - [{ time, score }]
 * @param {number} duration     - total video duration (seconds)
 * @param {object} opts
 *   dbThreshold {number}  - dB above avg to count as a "peak"
 *   minDur      {number}  - min clip duration (seconds)
 *   maxDur      {number}  - max clip duration (seconds)
 *   maxClips    {number|null}
 */
function buildCandidates(rmsSamples, sceneCuts, duration, opts) {
  const {
    dbThreshold = 11,
    minDur = 8,
    maxDur = 55,
    maxClips = 35,
  } = opts;

  if (rmsSamples.length === 0) return [];

  // ── Compute statistics ────────────────────────────────────────────────
  const rmsValues = rmsSamples.map((s) => s.rms);
  const avg = rmsValues.reduce((a, b) => a + b, 0) / rmsValues.length;
  const maxRms = Math.max(...rmsValues);

  const peakLine    = avg + dbThreshold;
  const strongLine  = avg + dbThreshold + 5;  // "Reacción fuerte"
  const sustainLine = avg + dbThreshold * 0.6; // lower bar for sustained detection

  // Rolling windows for multi-second energy analysis
  const rolling10 = rollingAvg(rmsSamples, 10);
  const std5      = rollingStd(rmsSamples, 5);

  // Intensity 0..1 for a given rms value
  const intensityOf = (rms) =>
    Math.max(0, Math.min(1, (rms - avg) / Math.max(0.001, maxRms - avg)));

  const all = [];

  // ── A. Single-second peak candidates ────────────────────────────────
  for (let i = 0; i < rmsSamples.length; i++) {
    const s = rmsSamples[i];
    if (s.rms < peakLine) continue;

    // Adaptive pre-roll: extend back while energy stays elevated
    let preRoll = 8;
    for (let k = i - 1; k >= Math.max(0, i - 20); k--) {
      if (rmsSamples[k].rms >= sustainLine) preRoll = Math.max(preRoll, i - k + 2);
      else break;
    }
    preRoll = Math.min(preRoll, 15);

    // Adaptive post-roll: extend forward while energy stays elevated
    let postRoll = 18;
    for (let k = i + 1; k < Math.min(rmsSamples.length, i + 40); k++) {
      if (rmsSamples[k].rms >= sustainLine) postRoll = Math.max(postRoll, k - i + 3);
      else break;
    }
    postRoll = Math.min(postRoll, 30);

    const start = Math.max(0, s.time - preRoll);
    const end   = Math.min(duration, s.time + postRoll);

    all.push({
      start, end,
      duration: end - start,
      score: Math.round(intensityOf(s.rms) * 100),
      reason: s.rms >= strongLine ? 'Reacción fuerte' : 'Pico de audio',
      peakTime: s.time,
    });
  }

  // ── B. Sustained energy candidates ───────────────────────────────────
  // Find runs of seconds where the 10-second rolling average stays elevated
  let sustainRunStart = -1;
  for (let i = 0; i <= rmsSamples.length; i++) {
    const elevated = i < rmsSamples.length && rolling10[i] >= sustainLine + 2;
    if (elevated && sustainRunStart < 0) {
      sustainRunStart = i;
    } else if (!elevated && sustainRunStart >= 0) {
      const runEnd = i - 1;
      // Only use runs of at least 8 seconds
      if (runEnd - sustainRunStart >= 8) {
        // Find the loudest second in this run
        let peakIdx = sustainRunStart;
        for (let k = sustainRunStart; k <= runEnd; k++) {
          if (rmsSamples[k].rms > rmsSamples[peakIdx].rms) peakIdx = k;
        }
        const start = Math.max(0, rmsSamples[sustainRunStart].time - 5);
        const end   = Math.min(duration, rmsSamples[runEnd].time + 10);

        if (end - start >= minDur) {
          all.push({
            start, end,
            duration: end - start,
            score: Math.round(intensityOf(rolling10[sustainRunStart]) * 80 + 20),
            reason: 'Energía sostenida',
            peakTime: rmsSamples[peakIdx].time,
          });
        }
      }
      sustainRunStart = -1;
    }
  }

  // ── C. High-variance candidates (dynamic, animated moments) ──────────
  const STD_THRESHOLD = 4; // dB std dev — animated conversation / reactions
  let varRunStart = -1;
  for (let i = 0; i <= rmsSamples.length; i++) {
    const dynamic = i < rmsSamples.length &&
      std5[i] >= STD_THRESHOLD &&
      rmsSamples[i].rms >= avg - 5; // must have at least some volume
    if (dynamic && varRunStart < 0) {
      varRunStart = i;
    } else if (!dynamic && varRunStart >= 0) {
      const runEnd = i - 1;
      if (runEnd - varRunStart >= 4) {
        let peakIdx = varRunStart;
        for (let k = varRunStart; k <= runEnd; k++) {
          if (rmsSamples[k].rms > rmsSamples[peakIdx].rms) peakIdx = k;
        }
        const start = Math.max(0, rmsSamples[varRunStart].time - 5);
        const end   = Math.min(duration, rmsSamples[runEnd].time + 15);

        if (end - start >= minDur && end - start <= maxDur) {
          all.push({
            start, end,
            duration: end - start,
            score: Math.min(65, Math.round((std5[varRunStart] / 10) * 65)),
            reason: 'Momento dinámico',
            peakTime: rmsSamples[peakIdx].time,
          });
        }
      }
      varRunStart = -1;
    }
  }

  // ── D. Scene cuts → candidates ────────────────────────────────────────
  for (const c of sceneCuts) {
    const start = Math.max(0, c.time - 4);
    const end   = Math.min(duration, c.time + 18);
    all.push({
      start, end,
      duration: end - start,
      score: Math.round(Math.min(70, c.score * 3)),
      reason: 'Cambio de escena',
      peakTime: c.time,
    });
  }

  // ── Filter by duration ────────────────────────────────────────────────
  const filtered = all.filter((c) => c.duration >= minDur && c.duration <= maxDur);

  // ── Dedup: sort by start, merge overlaps keeping best score ──────────
  filtered.sort((a, b) => a.start - b.start);

  const deduped = [];
  for (const c of filtered) {
    const last = deduped[deduped.length - 1];
    if (last && c.start < last.end) {
      // Overlapping — merge into one, keeping highest score + widest window
      const mergedStart = Math.min(last.start, c.start);
      const mergedEnd   = Math.max(last.end, c.end);
      const merged = {
        ...(c.score > last.score ? c : last),
        start:    mergedStart,
        end:      mergedEnd,
        duration: mergedEnd - mergedStart,
      };
      // If merged duration exceeds maxDur, keep only the better-scored clip's window
      if (merged.duration > maxDur) {
        deduped[deduped.length - 1] = c.score > last.score ? c : last;
      } else {
        deduped[deduped.length - 1] = merged;
      }
    } else {
      deduped.push({ ...c });
    }
  }

  // Re-filter after merge (duration may have changed)
  const reDuped = deduped.filter((c) => c.duration >= minDur && c.duration <= maxDur);

  // ── Sort by score (high → low) and cap ───────────────────────────────
  reDuped.sort((a, b) => b.score - a.score);
  const capped = maxClips ? reDuped.slice(0, maxClips) : reDuped;

  // Re-sort chronologically for UI display
  capped.sort((a, b) => a.start - b.start);

  return capped;
}

// ─── 5. Generate thumbnails for review screen ─────────────────────────────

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

// ─── 6. Main entry: detect best clips ─────────────────────────────────────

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
 * @returns {Array} candidates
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

  // ── Audio RMS analysis ────────────────────────────────────────────────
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
    throw new Error(
      'No se detectaron clips. Prueba con sensibilidad "Alta" o verifica que el video tenga audio.'
    );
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

  // Stamp each candidate with an id (1..N)
  candidates.forEach((c, i) => { c.id = i + 1; });

  // ── Save candidates JSON ──────────────────────────────────────────────
  const candFile = path.join(outDir, `${jobId}-candidates.json`);
  try {
    fs.writeFileSync(candFile, JSON.stringify({
      jobId,
      videoPath,
      duration,
      audioStats: { samples: rmsSamples.length, audioMs, sceneCuts: sceneCuts.length },
      sensitivity,
      options: { minDur, maxDur, maxClips },
      candidates,
    }, null, 2));
  } catch (writeErr) {
    console.warn('[audioAnalyzer] No se pudo guardar candidates JSON:', writeErr.message);
  }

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
