const { getBandApiKey } = require('../../server/bandKeys');

function resolveBandSubPath(req) {
  const segments = req.query.path;
  if (Array.isArray(segments) && segments.length > 0) return segments.join('/');
  if (typeof segments === 'string' && segments) return segments;

  const raw = String(req.url ?? '').split('?')[0];
  const fromApi = raw.match(/\/api\/band\/?(.*)$/);
  if (fromApi?.[1]) return fromApi[1];
  return raw.replace(/^\//, '');
}

module.exports = async (req, res) => {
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

  const subPath = resolveBandSubPath(req);
  if (!subPath) {
    res.status(400).json({ error: 'Missing Band API path' });
    return;
  }

  const qs = req.url?.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  const url = `https://app.band.ai/api/v1/agent/${subPath}${qs}`;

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
    res.status(upstream.status).setHeader('Content-Type', 'application/json').send(body);
  } catch (err) {
    res.status(502).json({ error: String(err) });
  }
};
