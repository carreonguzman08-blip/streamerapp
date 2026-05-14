/**
 * api-server.js
 * API backend for Stream Clipper. Runs on port 3001.
 * In dev, Vite proxies /api and /out here (see vite.config.js).
 *
 * Endpoints:
 *   POST /api/detect           — Upload video + start auto-detection (returns jobId)
 *   POST /api/process          — Upload video + start manual processing (returns jobId)
 *   POST /api/process-detected — Process selected auto-detected clips (returns jobId)
 *   POST /api/regenerate       — Re-render a single clip with new config
 *   GET  /api/progress/:jobId  — SSE stream of progress events
 */

const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { detectClips } = require('./utils/audioAnalyzer');
const { processVideo, regenerateClip } = require('./utils/videoProcessor');

const app = express();
const PORT = process.env.API_PORT || 3001;

// ─── Global error guards ───────────────────────────────────────────────────
process.on('uncaughtException', (err) => {
  console.error('\n[FATAL] uncaughtException:', err.constructor?.name, err.message);
  console.error('[FATAL] Stack:\n', err.stack);
  // Don't exit — keep the server alive so we can see the log
});
process.on('unhandledRejection', (reason) => {
  console.error('\n[FATAL] unhandledRejection:', reason);
});

// ─── Directories ───────────────────────────────────────────────────────────
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const OUT_DIR = path.join(__dirname, 'out');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// ─── Middleware ────────────────────────────────────────────────────────────
app.use(express.json());
// Serve processed clips and thumbnails
app.use('/out', express.static(OUT_DIR));

// ─── Multer (video uploads) ────────────────────────────────────────────────
const upload = multer({
  dest: UPLOADS_DIR,
  limits: { fileSize: 100 * 1024 * 1024 * 1024 }, // 100 GB max
});

// ─── SSE job registry ──────────────────────────────────────────────────────
// jobId -> { clients: Set<res>, events: Array }
const jobs = new Map();

function createJob(jobId) {
  jobs.set(jobId, { clients: new Set(), events: [] });
}

// Large event types that should not be replayed to late-connecting clients
// (the client already has this data from the initial response, or they missed the boat)
const SKIP_REPLAY_TYPES = new Set(['detect-complete', 'complete']);

function emitJobEvent(jobId, event) {
  // Log a safe summary (not the full event, which may be large for 'complete')
  const summary = { type: event.type, pct: event.pct, step: event.step };
  if (event.message) summary.msg = event.message.slice(0, 80);
  console.log(`[JOB:${jobId}]`, JSON.stringify(summary));

  let payload;
  try {
    payload = JSON.stringify(event);
  } catch (serErr) {
    console.error(`[JOB:${jobId}] JSON.stringify failed:`, serErr.constructor?.name, serErr.message);
    console.error(`[JOB:${jobId}] JSON.stringify stack:\n`, serErr.stack);
    payload = JSON.stringify({ type: 'error', message: `Error de serialización: ${serErr.message}`, step: 'emit' });
  }

  const job = jobs.get(jobId);
  if (!job) return;

  // Only store small events for replay; large result events are ephemeral
  if (!SKIP_REPLAY_TYPES.has(event.type)) {
    job.events.push(event);
  }

  for (const client of job.clients) {
    try {
      client.write(`data: ${payload}\n\n`);
    } catch (writeErr) {
      // Client disconnected mid-write; remove it
      job.clients.delete(client);
    }
  }
}

// ─── Helpers ───────────────────────────────────────────────────────────────
function sanitizeName(name) {
  return String(name).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 40) || 'stream';
}

function genJobId(prefix = 'job') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Convert flat form/JSON config to the nested shape that videoProcessor expects */
function buildNestedConfig(flat, jobId) {
  return {
    _jobId: jobId,
    aspectRatio: flat.aspectRatio || 'smartcrop',
    subtitles: {
      enabled: flat.subtitles !== false && flat.subtitles !== 'false',
      fontSize: Number(flat.subtitleFontSize) || 44,
      position: Number(flat.subtitlePosition) || 65,
      maxWordsPerLine: Number(flat.maxWordsPerLine) || 4,
    },
    watermark: {
      enabled: flat.watermark !== false && flat.watermark !== 'false',
      position: Number(flat.watermarkPosition) || 75,
      fontSize: Number(flat.watermarkFontSize) || 28,
    },
    kickLogo: {
      enabled: flat.kickLogo !== false && flat.kickLogo !== 'false',
      variant: flat.kickLogoVariant || 'green',
    },
  };
}

// ─── GET /api/progress/:jobId  (SSE) ──────────────────────────────────────
app.get('/api/progress/:jobId', (req, res) => {
  const { jobId } = req.params;
  console.log(`[SSE] Client connected → job: ${jobId}`);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();

  // Create job entry if it doesn't exist yet (race: client may connect before job is registered)
  if (!jobs.has(jobId)) {
    jobs.set(jobId, { clients: new Set(), events: [] });
  }
  const job = jobs.get(jobId);

  // Replay already-emitted events so late-joining clients get the full picture
  for (const event of job.events) {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  }

  job.clients.add(res);

  // Keepalive heartbeat — prevents proxies from closing idle connections
  const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 15000);

  req.on('close', () => {
    clearInterval(heartbeat);
    const j = jobs.get(jobId);
    if (j) j.clients.delete(res);
    console.log(`[SSE] Client disconnected ← job: ${jobId}`);
  });
});

// ─── POST /api/detect ─────────────────────────────────────────────────────
app.post('/api/detect', upload.single('video'), async (req, res) => {
  console.log('[AUTO-DETECT] Iniciando detección...');

  if (!req.file) {
    console.error('[AUTO-DETECT] Error: no se recibió ningún archivo de video');
    return res.status(400).json({ error: 'No se recibió ningún video', step: 'upload' });
  }

  const { streamName = 'stream', sensitivity = 'media', minDur = '8', maxDur = '35', maxClips = '20' } = req.body;

  console.log('[AUTO-DETECT] Parámetros:', {
    streamName, sensitivity, minDur, maxDur, maxClips,
    originalName: req.file.originalname,
    fileSize: `${(req.file.size / 1024 / 1024).toFixed(1)} MB`,
    mimetype: req.file.mimetype,
  });

  // Restore original file extension so FFmpeg can identify the format
  const ext = path.extname(req.file.originalname) || '.mp4';
  const videoPath = req.file.path + ext;
  try {
    fs.renameSync(req.file.path, videoPath);
  } catch (renameErr) {
    console.error('[AUTO-DETECT] No se pudo renombrar el archivo:', renameErr.message);
    return res.status(500).json({ error: 'Error al guardar el video', details: renameErr.message, step: 'upload' });
  }

  console.log('[AUTO-DETECT] Video guardado en:', videoPath);

  const jobId = genJobId('detect');
  createJob(jobId);

  // Respond immediately — client subscribes to SSE for progress
  res.json({ jobId });

  // Run detection asynchronously
  ;(async () => {
    try {
      const maxClipsNum = maxClips === 'unlimited' || maxClips === '' ? null : parseInt(maxClips, 10);

      console.log('[AUTO-DETECT] Iniciando pipeline FFmpeg...', {
        jobId, videoPath, sensitivity,
        minDur: parseFloat(minDur), maxDur: parseFloat(maxDur), maxClipsNum,
      });

      await detectClips(
        videoPath,
        OUT_DIR,
        jobId,
        {
          sensitivity,
          minDur: parseFloat(minDur),
          maxDur: parseFloat(maxDur),
          maxClips: maxClipsNum,
        },
        (event) => emitJobEvent(jobId, event)
      );

      // Patch streamName into the candidates JSON so /api/process-detected can use it
      const candFile = path.join(OUT_DIR, `${jobId}-candidates.json`);
      if (fs.existsSync(candFile)) {
        try {
          const data = JSON.parse(fs.readFileSync(candFile, 'utf8'));
          data.streamName = sanitizeName(streamName);
          fs.writeFileSync(candFile, JSON.stringify(data, null, 2));
        } catch {}
      }

      console.log('[AUTO-DETECT] Pipeline completado para job:', jobId);
    } catch (err) {
      console.error('[AUTO-DETECT] ========== ERROR COMPLETO ==========');
      console.error('[AUTO-DETECT] Tipo:', err.constructor?.name);
      console.error('[AUTO-DETECT] Mensaje:', err.message);
      console.error('[AUTO-DETECT] Stack:\n', err.stack);
      if (err.stderr) console.error('[AUTO-DETECT] FFmpeg stderr:', err.stderr.slice(-2000));
      emitJobEvent(jobId, {
        type: 'error',
        message: err.message || 'Error desconocido en la detección automática',
        details: err.stderr ? err.stderr.slice(-500) : '',
        step: 'detection',
      });
    }
  })();
});

// ─── POST /api/process ────────────────────────────────────────────────────
app.post('/api/process', upload.single('video'), async (req, res) => {
  console.log('[PROCESS] Iniciando procesamiento manual...');

  if (!req.file) {
    console.error('[PROCESS] Error: no se recibió ningún archivo de video');
    return res.status(400).json({ error: 'No se recibió ningún video', step: 'upload' });
  }

  const { streamName = 'stream' } = req.body;

  console.log('[PROCESS] Parámetros:', {
    streamName, aspectRatio: req.body.aspectRatio,
    subtitles: req.body.subtitles, watermark: req.body.watermark, kickLogo: req.body.kickLogo,
    fileSize: `${(req.file.size / 1024 / 1024).toFixed(1)} MB`,
  });

  const ext = path.extname(req.file.originalname) || '.mp4';
  const videoPath = req.file.path + ext;
  try {
    fs.renameSync(req.file.path, videoPath);
  } catch (renameErr) {
    console.error('[PROCESS] No se pudo renombrar el archivo:', renameErr.message);
    return res.status(500).json({ error: 'Error al guardar el video', details: renameErr.message, step: 'upload' });
  }

  console.log('[PROCESS] Video guardado en:', videoPath);

  const jobId = genJobId('job');
  createJob(jobId);

  const config = buildNestedConfig(req.body, jobId);
  console.log('[PROCESS] Config anidada:', JSON.stringify(config, null, 2));

  res.json({ jobId });

  ;(async () => {
    try {
      console.log('[PROCESS] Iniciando processVideo...');
      await processVideo(
        videoPath,
        sanitizeName(streamName),
        OUT_DIR,
        config,
        (event) => emitJobEvent(jobId, event)
      );
      console.log('[PROCESS] Procesamiento completado para job:', jobId);
    } catch (err) {
      console.error('[PROCESS] ========== ERROR COMPLETO ==========');
      console.error('[PROCESS] Tipo:', err.constructor?.name);
      console.error('[PROCESS] Mensaje:', err.message);
      console.error('[PROCESS] Stack:\n', err.stack);
      if (err.stderr) console.error('[PROCESS] FFmpeg stderr:', err.stderr.slice(-2000));
      emitJobEvent(jobId, {
        type: 'error',
        message: err.message || 'Error desconocido en el procesamiento',
        details: err.stderr ? err.stderr.slice(-500) : '',
        step: 'processing',
      });
    }
  })();
});

// ─── POST /api/process-detected ───────────────────────────────────────────
app.post('/api/process-detected', async (req, res) => {
  const { jobId: detectJobId, selectedIds, config: flatConfig } = req.body;

  console.log('[PROCESS-DETECTED] Iniciando...', {
    detectJobId, selectedCount: selectedIds?.length,
  });

  // Validate inputs
  if (!detectJobId || !Array.isArray(selectedIds) || selectedIds.length === 0 || !flatConfig) {
    return res.status(400).json({
      error: 'Faltan parámetros requeridos: jobId, selectedIds, config',
      step: 'validation',
    });
  }

  // Read candidates from detection phase
  const candFile = path.join(OUT_DIR, `${detectJobId}-candidates.json`);
  console.log('[PROCESS-DETECTED] Buscando candidates en:', candFile);

  if (!fs.existsSync(candFile)) {
    console.error('[PROCESS-DETECTED] Candidates no encontrados:', candFile);
    return res.status(404).json({
      error: 'Los resultados de detección no se encontraron. El job puede haber expirado.',
      details: `Buscado en: ${candFile}`,
      step: 'candidates',
    });
  }

  let candData;
  try {
    candData = JSON.parse(fs.readFileSync(candFile, 'utf8'));
  } catch (parseErr) {
    return res.status(500).json({ error: 'Error al leer los candidates', details: parseErr.message, step: 'candidates' });
  }

  const selected = candData.candidates.filter((c) => selectedIds.includes(c.id));
  console.log('[PROCESS-DETECTED] Clips seleccionados:', selected.length, 'de', candData.candidates.length);

  if (selected.length === 0) {
    return res.status(400).json({ error: 'Ningún clip válido seleccionado', step: 'selection' });
  }

  const videoPath = candData.videoPath;
  console.log('[PROCESS-DETECTED] Video original en:', videoPath);

  if (!videoPath || !fs.existsSync(videoPath)) {
    return res.status(404).json({
      error: 'El video original ya no está disponible en el servidor.',
      details: `Path esperado: ${videoPath}`,
      step: 'video',
    });
  }

  const newJobId = genJobId('job');
  createJob(newJobId);

  const config = buildNestedConfig(flatConfig, newJobId);
  const segments = selected.map((c) => ({ start: c.start, end: c.end }));
  const streamName = sanitizeName(candData.streamName || 'stream');

  console.log('[PROCESS-DETECTED] Config:', JSON.stringify(config, null, 2));
  console.log('[PROCESS-DETECTED] Segmentos:', segments);

  res.json({ jobId: newJobId });

  ;(async () => {
    try {
      console.log('[PROCESS-DETECTED] Iniciando processVideo con', segments.length, 'segmentos...');
      await processVideo(
        videoPath,
        streamName,
        OUT_DIR,
        config,
        (event) => emitJobEvent(newJobId, event),
        segments
      );
      console.log('[PROCESS-DETECTED] Procesamiento completado para job:', newJobId);
    } catch (err) {
      console.error('[PROCESS-DETECTED] ========== ERROR COMPLETO ==========');
      console.error('[PROCESS-DETECTED] Tipo:', err.constructor?.name);
      console.error('[PROCESS-DETECTED] Mensaje:', err.message);
      console.error('[PROCESS-DETECTED] Stack:\n', err.stack);
      if (err.stderr) console.error('[PROCESS-DETECTED] FFmpeg stderr:', err.stderr.slice(-2000));
      emitJobEvent(newJobId, {
        type: 'error',
        message: err.message || 'Error en el procesamiento',
        details: err.stderr ? err.stderr.slice(-500) : '',
        step: 'processing',
      });
    }
  })();
});

// ─── POST /api/regenerate ─────────────────────────────────────────────────
app.post('/api/regenerate', async (req, res) => {
  const { jobId, clipNum, config: flatConfig } = req.body;

  console.log('[REGENERATE] jobId:', jobId, 'clipNum:', clipNum);

  if (!jobId || clipNum == null) {
    return res.status(400).json({ error: 'Faltan parámetros: jobId, clipNum', step: 'validation' });
  }

  const config = flatConfig ? buildNestedConfig(flatConfig, jobId) : {};

  try {
    const result = await regenerateClip(jobId, parseInt(clipNum, 10), config, OUT_DIR);
    console.log('[REGENERATE] Éxito:', result);
    res.json(result);
  } catch (err) {
    console.error('[REGENERATE] Error:', err.message);
    if (err.stderr) console.error('[REGENERATE] FFmpeg stderr:', err.stderr.slice(-2000));
    res.status(500).json({
      error: err.message || 'Error al regenerar el clip',
      details: err.stderr ? err.stderr.slice(-500) : '',
      step: 'regenerate',
    });
  }
});

// ─── Health check ─────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), jobs: jobs.size });
});

// ─── Multer error handler ─────────────────────────────────────────────────
// Must be defined AFTER routes. Express calls this when multer rejects upload.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err) {
    console.error('[MULTER/EXPRESS ERROR]', err.constructor?.name, err.message);
    console.error('[MULTER/EXPRESS ERROR] Stack:\n', err.stack);
    const status = err.status || err.statusCode || 500;
    return res.status(status).json({
      error: err.message || 'Error interno del servidor',
      details: err.code || '',
      step: 'upload',
    });
  }
  next();
});

// ─── Start ────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🎬 Stream Clipper API server running on port ${PORT}`);
  console.log(`   Uploads dir: ${UPLOADS_DIR}`);
  console.log(`   Output dir:  ${OUT_DIR}`);
  console.log(`   Endpoints: POST /api/detect | POST /api/process | POST /api/process-detected | POST /api/regenerate`);
  console.log(`   SSE:       GET  /api/progress/:jobId\n`);

  // Verify FFmpeg is accessible at startup
  const { execFile } = require('child_process');
  execFile('ffmpeg', ['-version'], (err, stdout) => {
    if (err) {
      console.warn('⚠️  FFmpeg no encontrado en PATH. La detección y procesamiento fallarán.');
      console.warn('   Instala FFmpeg: brew install ffmpeg');
    } else {
      const version = stdout.split('\n')[0];
      console.log(`   ✅ FFmpeg: ${version}`);
    }
  });

  execFile('ffprobe', ['-version'], (err, stdout) => {
    if (err) {
      console.warn('⚠️  FFprobe no encontrado en PATH.');
    } else {
      const version = stdout.split('\n')[0];
      console.log(`   ✅ FFprobe: ${version}`);
    }
  });
});
