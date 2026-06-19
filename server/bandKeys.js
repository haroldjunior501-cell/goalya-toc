/**
 * Clés API Band — 4 agents sur app.band.ai :
 * - external-bridge : External Agent historique (BAND_API_KEY) — fil humain + stats
 * - weather-intel, crisis-management, executive-director : 3 agents hackathon
 */
const BRIDGE_SLUG = 'external-bridge';
const CORE_BAND_SLUGS = ['weather-intel', 'crisis-management', 'executive-director'];

function envKeyForSlug(slug) {
  return `BAND_API_KEY_${slug.replace(/-/g, '_').toUpperCase()}`;
}

function envAgentIdForSlug(slug) {
  return `REACT_APP_BAND_AGENT_ID_${slug.replace(/-/g, '_').toUpperCase()}`;
}

function getBridgeKey() {
  return (process.env.BAND_API_KEY || process.env.REACT_APP_BAND_API_KEY || '').trim();
}

function getBandApiKey(slug) {
  if (!slug || slug === BRIDGE_SLUG) return getBridgeKey();
  return (process.env[envKeyForSlug(slug)] || '').trim();
}

function getBandAgentId(slug) {
  if (slug === BRIDGE_SLUG) {
    return (process.env.REACT_APP_BAND_AGENT_ID || '').trim();
  }
  return (process.env[envAgentIdForSlug(slug)] || '').trim();
}

function listHackathonAgents() {
  return CORE_BAND_SLUGS.filter((slug) => Boolean(getBandApiKey(slug)));
}

function listStreamAgents() {
  const agents = [];
  const bridgeKey = getBridgeKey();
  if (bridgeKey) {
    agents.push({
      slug: BRIDGE_SLUG,
      apiKey: bridgeKey,
      agentId: getBandAgentId(BRIDGE_SLUG),
    });
  }
  for (const slug of CORE_BAND_SLUGS) {
    const apiKey = getBandApiKey(slug);
    if (apiKey) {
      agents.push({ slug, apiKey, agentId: getBandAgentId(slug) });
    }
  }
  return agents;
}

function bandHealth() {
  const bridge = Boolean(getBridgeKey());
  const hackathon = listHackathonAgents();
  return {
    bridgeSlug: BRIDGE_SLUG,
    coreSlugs: CORE_BAND_SLUGS,
    bridgeAgent: bridge,
    hackathonAgents: hackathon,
    hackathonCount: hackathon.length,
    compliant: hackathon.length >= 3,
    totalAgents: (bridge ? 1 : 0) + hackathon.length,
  };
}

module.exports = {
  BRIDGE_SLUG,
  CORE_BAND_SLUGS,
  getBridgeKey,
  getBandApiKey,
  getBandAgentId,
  listHackathonAgents,
  listStreamAgents,
  bandHealth,
};
