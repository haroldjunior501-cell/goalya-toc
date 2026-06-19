const { createProxyMiddleware } = require('http-proxy-middleware');
const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const claudeKey = process.env.CLAUDE_API_KEY || process.env.REACT_APP_CLAUDE_API_KEY || '';
const { createBandProxyHandler, bandStreamConfig, bandHealth } = require('../server/bandProxy');
const { mountBandStream } = require('../server/bandStream');

module.exports = function setupProxy(app) {
  app.use(
    '/api/claude',
    createProxyMiddleware({
      target: 'https://api.anthropic.com',
      changeOrigin: true,
      pathRewrite: { '^/api/claude': '' },
      onProxyReq: (proxyReq) => {
        if (claudeKey) proxyReq.setHeader('x-api-key', claudeKey);
        proxyReq.setHeader('anthropic-version', '2023-06-01');
      },
    })
  );

  app.all('/api/band/*', createBandProxyHandler());

  app.get('/api/health', (_req, res) => {
    const band = bandHealth();
    res.json({
      claude: Boolean(claudeKey),
      band: band.totalAgents > 0,
      bandAgents: band,
      bandChatId: process.env.REACT_APP_BAND_CHAT_ID || null,
      bandStream: band.compliant && Boolean(process.env.REACT_APP_BAND_CHAT_ID),
      proxy: 'dev',
    });
  });

  mountBandStream(app, bandStreamConfig);
};
