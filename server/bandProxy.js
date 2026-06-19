const { getBandApiKey, bandHealth, listStreamAgents } = require('./bandKeys');

function createBandProxyHandler() {
  return async (req, res) => {
    const slug = String(req.headers['x-band-agent-slug'] ?? '').trim();
    const apiKey = getBandApiKey(slug);

    if (!apiKey) {
      res.status(503).json({
        error: slug
          ? `Band API key missing for "${slug}"`
          : 'BAND_API_KEY not configured',
      });
      return;
    }

    const subPath = req.originalUrl.replace(/^\/api\/band/, '').split('?')[0];
    const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
    const url = `https://app.band.ai/api/v1/agent${subPath}${qs}`;

    try {
      const init = {
        method: req.method,
        headers: { 'X-API-Key': apiKey },
      };
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        init.headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(req.body ?? {});
      }
      const upstream = await fetch(url, init);
      const body = await upstream.text();
      res.status(upstream.status).type('application/json').send(body);
    } catch (err) {
      res.status(502).json({ error: String(err) });
    }
  };
}

function bandStreamConfig() {
  const chatId = process.env.REACT_APP_BAND_CHAT_ID || null;
  return { agents: listStreamAgents(), chatId };
}

module.exports = { createBandProxyHandler, bandStreamConfig, bandHealth };
