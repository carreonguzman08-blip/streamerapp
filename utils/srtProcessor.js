/**
 * srtProcessor.js
 * Parses Whisper SRT output → ASS subtitle format with:
 *  - Max N words per line (splits proportionally)
 *  - Bold white text with black border + semi-transparent background
 *  - Fade-in animation via \fad override tag
 *  - Exact vertical positioning via \pos override tag
 */

const fs = require('fs');

// ─── Time helpers ─────────────────────────────────────────────────────────

function parseSrtTime(str) {
  const clean = str.trim().replace(',', '.');
  const dotIdx = clean.lastIndexOf('.');
  const msStr = clean.substring(dotIdx + 1);
  const hms = clean.substring(0, dotIdx);
  const [h, m, s] = hms.split(':').map(Number);
  return h * 3600 + m * 60 + s + parseFloat('0.' + msStr);
}

/**
 * Seconds → ASS timestamp "H:MM:SS.cs" (centiseconds, not milliseconds)
 */
function toAssTime(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const si = Math.floor(s);
  const cs = Math.min(99, Math.round((s - si) * 100));
  return `${h}:${String(m).padStart(2, '0')}:${String(si).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

// ─── SRT parser ───────────────────────────────────────────────────────────

function parseSrt(content) {
  const entries = [];
  const blocks = content.trim().split(/\r?\n\s*\r?\n/);

  for (const block of blocks) {
    const lines = block.trim().split(/\r?\n/);
    if (lines.length < 2) continue;

    const timeLine = lines.find((l) => l.includes('-->'));
    if (!timeLine) continue;

    const match = timeLine.match(
      /(\d{2}:\d{2}:\d{2}[,.]?\d{1,3})\s*-->\s*(\d{2}:\d{2}:\d{2}[,.]?\d{1,3})/
    );
    if (!match) continue;

    const timeIdx = lines.indexOf(timeLine);
    const text = lines
      .slice(timeIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '') // strip HTML tags
      .replace(/\{[^}]+\}/g, '') // strip ASS tags
      .trim();

    if (!text) continue;

    entries.push({
      start: parseSrtTime(match[1]),
      end: parseSrtTime(match[2]),
      text,
    });
  }
  return entries;
}

// ─── Word splitter ────────────────────────────────────────────────────────

function splitToMaxWords(entries, maxWords) {
  const result = [];
  for (const entry of entries) {
    const words = entry.text.split(/\s+/).filter(Boolean);
    if (words.length <= maxWords) {
      result.push(entry);
      continue;
    }
    const dur = entry.end - entry.start;
    const totalChunks = Math.ceil(words.length / maxWords);
    for (let ci = 0; ci < totalChunks; ci++) {
      const chunk = words.slice(ci * maxWords, (ci + 1) * maxWords);
      result.push({
        start: entry.start + (ci / totalChunks) * dur,
        end: entry.start + ((ci + 1) / totalChunks) * dur,
        text: chunk.join(' '),
      });
    }
  }
  return result;
}

// ─── ASS generator ────────────────────────────────────────────────────────

/**
 * Convert SRT file to ASS subtitle content string.
 *
 * @param {string} srtPath  - Absolute path to .srt file
 * @param {object} options
 *   fontSize         {number}  - Font size in pixels (default 44)
 *   positionPercent  {number}  - Vertical position as % from top (default 65)
 *   videoWidth       {number}  - (default 1080)
 *   videoHeight      {number}  - (default 1920)
 *   maxWordsPerLine  {number}  - Max words before splitting (default 4)
 * @returns {string} ASS file content
 */
function srtToAss(srtPath, options = {}) {
  const {
    fontSize = 44,
    positionPercent = 65,
    videoWidth = 1080,
    videoHeight = 1920,
    maxWordsPerLine = 4,
  } = options;

  const srtContent = fs.readFileSync(srtPath, 'utf8');
  const entries = parseSrt(srtContent);
  const split = splitToMaxWords(entries, maxWordsPerLine);

  const xCenter = Math.round(videoWidth / 2);
  const yPos = Math.round(videoHeight * (positionPercent / 100));

  // ASS color format: &HAABBGGRR  (AA=0 opaque, AA=FF transparent)
  // White text, black outline, 60%-opaque black background box
  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${videoWidth}`,
    `PlayResY: ${videoHeight}`,
    'WrapStyle: 1',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    // BorderStyle=3 → opaque box  BackColour=&H99000000 → ~60% opaque black
    // Alignment=8 → top-center (numpad layout), \pos overrides y to exact pixel
    `Style: Default,Helvetica,${fontSize},&H00FFFFFF,&H000000FF,&H00000000,&H99000000,-1,0,0,0,100,100,0,0,3,2,0,8,20,20,0,1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ].join('\n');

  const dialogues = split.map((e) => {
    // \pos(x,y) for exact positioning, \fad(ms_in, ms_out) for fade-in
    const text = `{\\pos(${xCenter},${yPos})\\fad(150,0)}${e.text}`;
    return `Dialogue: 0,${toAssTime(e.start)},${toAssTime(e.end)},Default,,0,0,0,,${text}`;
  });

  return header + '\n' + dialogues.join('\n') + '\n';
}

module.exports = { srtToAss };
