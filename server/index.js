/**
 * Serveur production hackathon — proxy Claude/Band + static CRA build.
 * Usage: npm run build && npm run serve
 */
const express = require('express');
const path = require('path');
const { createBandProxyHandler, bandStreamConfig, bandHealth } = require('./bandProxy');
const { mountBandStream } = require('./bandStream');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const CLAUDE_KEY = process.env.CLAUDE_API_KEY || process.env.REACT_APP_CLAUDE_API_KEY || '';
const PORT = Number(process.env.PORT || 3000);

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  const band = bandHealth();
  res.json({
    claude: Boolean(CLAUDE_KEY),
    band: band.totalAgents > 0,
    bandAgents: band,
    bandStream: band.compliant && Boolean(process.env.REACT_APP_BAND_CHAT_ID),
    proxy: 'production',
  });
});

app.post('/api/claude/v1/messages', async (req, res) => {
  if (!CLAUDE_KEY) {
    res.status(503).json({ error: 'CLAUDE_API_KEY not configured on server' });
    return;
  }
  try {
    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': CLAUDE_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(req.body),
    });
    const body = await upstream.text();
    res.status(upstream.status).type('application/json').send(body);
  } catch (err) {
    res.status(502).json({ error: String(err) });
  }
});

app.all('/api/band/*', createBandProxyHandler());

mountBandStream(app, bandStreamConfig);

const buildDir = path.join(__dirname, '..', 'build');
app.use(express.static(buildDir));
app.get('*', (_req, res) => {
  res.sendFile(path.join(buildDir, 'index.html'));
});

app.listen(PORT, () => {
  const band = bandHealth();
  console.log(`[GOALYA TOC] http://localhost:${PORT}`);
  console.log(`[Proxy] Claude: ${CLAUDE_KEY ? 'OK' : 'MISSING'}`);
  console.log(
    `[Proxy] Band:   ${band.compliant ? 'OK — 3 agents' : `${band.totalAgents}/4 agents — configure BAND_API_KEY_*`}`
  );
});
