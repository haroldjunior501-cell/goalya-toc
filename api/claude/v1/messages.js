module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const claudeKey = process.env.CLAUDE_API_KEY || process.env.REACT_APP_CLAUDE_API_KEY || '';
  if (!claudeKey) {
    res.status(503).json({ error: 'CLAUDE_API_KEY not configured' });
    return;
  }

  try {
    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': claudeKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(req.body ?? {}),
    });
    const body = await upstream.text();
    res.status(upstream.status).setHeader('Content-Type', 'application/json').send(body);
  } catch (err) {
    res.status(502).json({ error: String(err) });
  }
};
