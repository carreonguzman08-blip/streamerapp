/**
 * Anthropic API helper — calls the Messages API directly from the browser
 * using the user's own API key stored in localStorage.
 *
 * Uses the "anthropic-dangerous-direct-browser-access: true" header so we
 * don't need a proxy server.
 */

const API_KEY_STORAGE = 'sc:anthropic-key';

export function getApiKey() {
  return localStorage.getItem(API_KEY_STORAGE) || '';
}

export function setApiKey(key) {
  if (!key) localStorage.removeItem(API_KEY_STORAGE);
  else localStorage.setItem(API_KEY_STORAGE, key.trim());
}

export function hasApiKey() {
  return Boolean(getApiKey());
}

const MODEL = 'claude-3-5-sonnet-20241022';

/**
 * Send a prompt to Claude and get the text back.
 *
 * @param {string} prompt
 * @param {object} opts
 *   system    {string}   Optional system prompt
 *   maxTokens {number}   Default 1024
 * @returns {Promise<string>} assistant text
 */
export async function askClaude(prompt, opts = {}) {
  const key = getApiKey();
  if (!key) {
    throw new Error(
      'Falta configurar tu Anthropic API Key. Ve a Settings y agrégala.'
    );
  }

  const body = {
    model: opts.model || MODEL,
    max_tokens: opts.maxTokens || 1024,
    messages: [{ role: 'user', content: prompt }],
  };
  if (opts.system) body.system = opts.system;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const j = await res.json();
      detail = j.error?.message || detail;
    } catch {}
    throw new Error(`Claude API: ${detail}`);
  }

  const data = await res.json();
  const text = data.content?.[0]?.text || '';
  return text;
}

// ─── High-level helpers ───────────────────────────────────────────────────

/**
 * Generates 3 clickbait titles + 1 viral tweet for a stream idea.
 * Returns { titles: string[], tweet: string }.
 */
export async function aiMagicStream({ title, description, group, tags }) {
  const prompt = `Soy un streamer de Kick. Tengo planeado este stream:

Título: ${title}
${description ? `Descripción: ${description}\n` : ''}${group ? `Grupo/Personas: ${group}\n` : ''}${tags?.length ? `Tags: ${tags.join(', ')}\n` : ''}
Genera EXACTAMENTE este formato JSON sin texto adicional:

{
  "titles": [
    "título clickbait 1",
    "título clickbait 2",
    "título clickbait 3"
  ],
  "tweet": "tweet viral de máximo 240 caracteres con 2-3 emojis"
}

Los títulos deben ser en español, gancheros, con emojis, máximo 60 caracteres.`;

  const text = await askClaude(prompt, { maxTokens: 700 });
  // Try to extract JSON from the response
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('Respuesta inesperada de Claude');
  return JSON.parse(match[0]);
}

/**
 * Generates 5 solo-stream ideas based on user categories.
 */
export async function aiSoloIdeas(categories = ['Gaming', 'Reacción', 'Stake', 'Chill']) {
  const prompt = `Soy un streamer de Kick haciendo streams solo. Dame 5 ideas frescas y creativas de streams distribuidas entre estas categorías: ${categories.join(', ')}.

Devuelve SOLO JSON sin texto extra:

{
  "ideas": [
    { "title": "idea", "category": "${categories[0]}", "notes": "por qué funciona y cómo ejecutarla, 1-2 frases" }
  ]
}

Exactamente 5 ideas. Lenguaje natural, gancho fuerte, factible en 2-4 horas.`;

  const text = await askClaude(prompt, { maxTokens: 900 });
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('Respuesta inesperada de Claude');
  return JSON.parse(match[0]).ideas;
}
