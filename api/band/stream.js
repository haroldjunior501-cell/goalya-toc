/**
 * SSE Band relay — non disponible en serverless Vercel (connexion persistante).
 * L'envoi vers Band (/api/band/*) fonctionne ; la réception repose sur le fil local TOC.
 */
module.exports = (_req, res) => {
  res.status(503).json({
    error: 'Band SSE stream unavailable on Vercel serverless',
    hint: 'Messages are still published to app.band.ai. Open Band chat for live view.',
  });
};
