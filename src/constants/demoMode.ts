/** Mode démo jury — réponses pré-rédigées si true (défaut: true). */
export function isDemoMode(): boolean {
  return process.env.REACT_APP_DEMO_MODE !== 'false';
}

/** Force un incident météo même par beau temps (scénario WEATHER). Défaut: true. */
export function forceWeatherIncident(): boolean {
  return process.env.REACT_APP_FORCE_WEATHER_INCIDENT !== 'false';
}

/** Utilise le proxy local /api/claude (clé côté serveur). */
export function isClaudeProxyEnabled(): boolean {
  return process.env.REACT_APP_CLAUDE_USE_PROXY !== 'false';
}

/** Utilise le proxy local /api/band (clé côté serveur). */
export function useBandProxy(): boolean {
  return process.env.REACT_APP_BAND_USE_PROXY === 'true';
}
