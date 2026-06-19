# GOALYA TOC — Hackathon Band of Agents

**Tournament Operations Center** — 16 agents IA coordonnent les opérations FIFA Coupe du Monde 2026.

---

## Architecture Band — 4 agents

```
External Agent (existant)     →  pont humain @mention + stats (BAND_API_KEY)
GOALYA Weather Intel          →  collab hackathon (clé dédiée)
GOALYA Crisis Management      →  collab hackathon (clé dédiée)
GOALYA Executive Director     →  collab hackathon (clé dédiée, NOUVEAU agent)
         +
16 départements TOC → publiés via les 3 gateways hackathon + copie pont
```

- **External Agent** : rôle **inchangé** — tu le vois toujours sur app.band.ai avec ses messages/events.
- **Executive Director** sur Band = **un 4ᵉ agent à créer**, distinct du pont.
- Les **16 départements** collaborent via les 3 agents hackathon ; le pont te notifie en parallèle.

### Configuration

| Agent Band | Variables | Rôle |
|------------|-----------|------|
| *(existant)* External Agent | `BAND_API_KEY` | Pont → fil humain |
| Weather Intel | `BAND_API_KEY_WEATHER_INTEL` | Gateway météo |
| Crisis Management | `BAND_API_KEY_CRISIS_MANAGEMENT` | Gateway terrain |
| Executive Director | `BAND_API_KEY_EXECUTIVE_DIRECTOR` | Gateway direction |

Les **4 agents + toi** dans la même salle `REACT_APP_BAND_CHAT_ID`.

- Node.js 18+
- Compte [app.band.ai](https://app.band.ai) (gratuit)
- Clé [Anthropic Claude](https://console.anthropic.com)

---

## Installation locale

```bash
git clone <repo>
cd goalya-toc
cp .env.example .env
# Remplir .env (voir section Band ci-dessous)
npm install
npm start
```

Ouvrir http://localhost:3000

---

## Configuration Band (important)

### 1. Garder ton External Agent (pont)

```env
BAND_API_KEY=sk_live_...          # inchangé
REACT_APP_BAND_AGENT_ID=agt_...   # inchangé
```

→ Il **n'est pas** l'Executive Director. Il continue le fil @mention vers toi.

### 2. Créer 3 nouveaux agents Band

| Agent à créer | Variable clé |
|---------------|--------------|
| GOALYA Weather Intel | `BAND_API_KEY_WEATHER_INTEL` |
| GOALYA Crisis Management | `BAND_API_KEY_CRISIS_MANAGEMENT` |
| GOALYA Executive Director | `BAND_API_KEY_EXECUTIVE_DIRECTOR` |

→ **4 cartes** visibles sur app.band.ai / Agents.

### 3. Vérifier

Attendu : `bandAgents.totalAgents: 4`, `compliant: true`

---

## Démo jury (5 min)

**2 écrans** : GOALYA TOC (gauche) + app.band.ai Discussions (droite).

| Étape | Route | Action |
|-------|-------|--------|
| 1 | `/` | Vue globale — carte 16 villes |
| 2 | `/mission` | Choisir match + **INCIDENT MÉTÉO** → LANCER |
| 3 | `/agents` | Réseau 16 agents · flux Band · cliquer Weather / Crisis |
| 4 | Band | Montrer @mentions Weather → Crisis → Executive |
| 5 | `/crisis` | Plan de contingence actif |
| 6 | `/report` | Rapport exécutif |

Guide intégré : bouton **GUIDE JURY** (bas droite).

---

## Déploiement (URL publique)

### Build + serveur Node

```bash
npm run build
npm run serve
```

Le serveur sert le build **et** proxy Claude/Band/WebSocket (port `3000` ou `PORT`).

### Render.com (recommandé)

1. New **Web Service** → repo GitHub
2. **Build command** : `npm install && npm run build`
3. **Start command** : `npm run serve`
4. Variables d'environnement : copier tout le `.env` (sans committer)
5. URL publique → mettre dans la soumission hackathon

### Railway / Fly.io

Même principe : service Node unique, `npm run serve`, variables serveur.

---

## Script vidéo (voix-off ~4 min)

| Time | Visuel | Texte |
|------|--------|-------|
| 0:00 | Logo + carte `/` | « GOALYA TOC — centre opérations Coupe du Monde 2026. 16 départements, 16 stades, une mission : zéro surprise le jour J. » |
| 0:30 | `/mission` | « On sélectionne un match et on lance un incident météo — orage sur un stade hôte. » |
| 1:00 | Mission en cours | « 16 agents IA s'activent : météo Open-Meteo, stades, transport, sécurité… » |
| 1:30 | `/agents` + panneau Weather | « Chaque agent a son tableau ops et son fil Band. » |
| 2:00 | Band Discussions | « Trois agents Band distincts collaborent : Weather alerte Crisis, Crisis coordonne le terrain, Executive décide. » |
| 2:30 | Fil Band `[stadium-ops → …]` | « Les 16 départements sont tracés via trois gateways — notre External Agent historique pilote la direction. » |
| 3:00 | `/crisis` | « Salle de crise : plan storm response, actions assignées. » |
| 3:30 | `/report` | « Rapport exécutif généré pour la direction FIFA. » |
| 4:00 | Archi slide | « Stack : Claude, Band Agent API + WebSocket, FotMob, Open-Meteo. Enterprise-ready. » |

---

## Stack technique

| Couche | Techno |
|--------|--------|
| UI | React 19, TypeScript, Zustand |
| IA | Claude (Anthropic API) |
| Collab | Band Agent API + WebSocket (SSE relay) |
| Data | FotMob, Open-Meteo, Mapbox |
| Serveur | Express (proxy clés + static) |

---

## Soumission hackathon — checklist

- [ ] Repo GitHub **public**
- [ ] URL démo **déployée**
- [ ] Vidéo **3–5 min** (YouTube / Loom)
- [ ] **3 agents Band** avec clés distinctes (`dedicatedCount: 3`)
- [ ] External Agent **conservé** comme Executive Director
- [ ] README (ce fichier) + lien Band visible dans la vidéo

---

## Pitch organisateur (Band compliance)

> We register **3 distinct External Agents** on Band (Weather Intel, Crisis Management, Executive Director). Our original External Agent remains the Executive gateway. All 16 TOC departments publish to a shared Band room via three gateways; agents collaborate through @mentions and WebSocket. The 16-agent orchestration runs in-app; Band is the real-time collaboration layer required by the hackathon.

---

## Support

Projet : GOALYA TOC — Band of Agents Hackathon 2026
