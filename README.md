# GOALYA TOC — Tournament Operations Center

Centre opérations FIFA Coupe du Monde 2026 : **16 agents IA** (Claude) coordonnés via **4 agents Band**, données live FotMob + Open-Meteo.

**Live demo:** https://goalya-toc.vercel.app  
**Band chat:** https://app.band.ai/chat/b116294e-6855-4021-b7ad-2003f5c0df5b

Documentation hackathon → [`docs/HACKATHON.md`](docs/HACKATHON.md)

## Quick start

```bash
npm install
cp .env.example .env   # fill API keys
npm start
```

http://localhost:3000

## Deploy (Vercel)

```bash
npm run build
vercel deploy --prod
node scripts/sync-vercel-env.mjs
```

## Band — 4 agents

| Agent | Env key |
|-------|---------|
| External Agent (bridge) | `BAND_API_KEY` |
| Weather Intel | `BAND_API_KEY_WEATHER_INTEL` |
| Crisis Management | `BAND_API_KEY_CRISIS_MANAGEMENT` |
| Executive Director | `BAND_API_KEY_EXECUTIVE_DIRECTOR` |

See [`docs/HACKATHON.md`](docs/HACKATHON.md) for full setup.
