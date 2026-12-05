// Martine's Sushi – Gemini proxy (Cloudflare Worker)
// De API-sleutel staat als geheim GEMINI_API_KEY in Cloudflare, nooit in de code of de pagina.

const ALLOWED_ORIGINS = ['https://bruggink64.github.io'];

// Alleen deze modellen/methodes mogen via de proxy worden aangeroepen.
const ALLOWED = {
  'gemini-3-flash-preview': ['generateContent'],
  'gemini-3.1-flash-image': ['generateContent'],
  'gemini-3.1-flash-lite-image': ['generateContent'],
  'gemini-2.5-flash-image': ['generateContent'],
  'imagen-3.0-generate-002': ['predict'],
};

const MAX_BODY_BYTES = 20_000;

function cors(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function json(status, obj, headers = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    if (!ALLOWED_ORIGINS.includes(origin)) {
      return json(403, { error: 'Origin niet toegestaan' });
    }
    const h = cors(origin);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (request.method !== 'POST') return json(405, { error: 'Alleen POST' }, h);

    // Gratis AI-afbeelding via Cloudflare Workers AI (FLUX.1 schnell)
    if (new URL(request.url).pathname === '/image') {
      if (env.RATE_LIMITER) {
        const ip = request.headers.get('CF-Connecting-IP') || 'onbekend';
        const { success } = await env.RATE_LIMITER.limit({ key: ip });
        if (!success) return json(429, { error: 'Even rustig aan, probeer het zo opnieuw.' }, h);
      }
      let prompt = '';
      try { prompt = String((await request.json()).prompt || '').slice(0, 1500); } catch (_) {}
      if (!prompt) return json(400, { error: 'Geen prompt' }, h);
      try {
        const out = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', { prompt, steps: 6 });
        return json(200, { image: out.image, mimeType: 'image/jpeg' }, h);
      } catch (e) {
        return json(502, { error: 'Afbeelding maken lukte niet' }, h);
      }
    }

    // Pad: /v1beta/models/<model>:<method>
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/v1beta\/models\/([\w.-]+):(\w+)$/);
    if (!m || !(ALLOWED[m[1]] || []).includes(m[2])) {
      return json(404, { error: 'Onbekend model of methode' }, h);
    }

    // Rate limit per IP (Cloudflare Rate Limiting binding, zie wrangler.toml)
    if (env.RATE_LIMITER) {
      const ip = request.headers.get('CF-Connecting-IP') || 'onbekend';
      const { success } = await env.RATE_LIMITER.limit({ key: ip });
      if (!success) return json(429, { error: 'Even rustig aan, probeer het zo opnieuw.' }, h);
    }

    const body = await request.text();
    if (body.length > MAX_BODY_BYTES) return json(413, { error: 'Verzoek te groot' }, h);

    const upstream = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${m[1]}:${m[2]}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
        body,
      }
    );

    return new Response(upstream.body, {
      status: upstream.status,
      headers: { 'Content-Type': 'application/json', ...h },
    });
  },
};
