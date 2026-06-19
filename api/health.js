const { bandHealth } = require('../server/bandKeys');

module.exports = (_req, res) => {
  const claudeKey = process.env.CLAUDE_API_KEY || process.env.REACT_APP_CLAUDE_API_KEY || '';
  const band = bandHealth();
  res.status(200).json({
    claude: Boolean(claudeKey),
    band: band.totalAgents > 0,
    bandAgents: band,
    bandChatId: process.env.REACT_APP_BAND_CHAT_ID || null,
    bandStream: false,
    proxy: 'vercel',
  });
};
