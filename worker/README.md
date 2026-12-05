# Gemini-proxy voor Martine's Sushi

Bezoekers gebruiken de AI-functies zonder eigen sleutel. De sleutel staat alleen als geheim in Cloudflare.

## Beveiliging
- Alleen verzoeken met Origin `https://bruggink64.github.io` (houdt andere websites tegen; een script kan dit wel nabootsen, daarom ook de punten hieronder).
- Alleen de modellen die de pagina gebruikt.
- Max 20 verzoeken per minuut per IP.
- Zet in Google AI Studio / Google Cloud een **budget-alert** en eventueel een lager quotum, zodat misbruik nooit veel kan kosten.

## Uitrollen
1. `cd worker && npx wrangler login`
2. `npx wrangler secret put GEMINI_API_KEY` (plak de sleutel; hij komt niet in git)
3. `npx wrangler deploy` → https://martines-sushi-ai.yannick-bruggink.workers.dev (staat al live, aangemaakt via het dashboard)
4. Zet die URL in `index.html` bij `const AI_PROXY_URL = '...'` en push naar `main`.
