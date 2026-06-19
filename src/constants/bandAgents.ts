/**
 * Band sur app.band.ai — 4 agents au total :
 *
 * 1. EXTERNAL-BRIDGE — ton External Agent existant (BAND_API_KEY)
 *    → fil @mention humain + events (fonction d’origine, inchangée)
 *
 * 2–4. Hackathon — 3 agents dédiés (clés séparées) :
 *    weather-intel · crisis-management · executive-director (TOC)
 *    → collab inter-agents @mention entre eux
 */
export const BRIDGE_AGENT_SLUG = 'external-bridge' as const;

export const CORE_BAND_AGENTS = [
  'weather-intel',
  'crisis-management',
  'executive-director',
] as const;

export type CoreBandAgent = (typeof CORE_BAND_AGENTS)[number];
export type BridgeAgentSlug = typeof BRIDGE_AGENT_SLUG;
export type BandApiSlug = CoreBandAgent | BridgeAgentSlug;

export const TOC_AGENT_HANDLES: Record<string, string> = {
  'executive-director': 'executive-director',
  'crisis-management': 'crisis-management',
  'weather-intel': 'weather-intel',
  'stadium-ops': 'stadium-ops',
  'security': 'security',
  'transport': 'transport',
  'media-ops': 'media-ops',
  'competition-ops': 'competition-ops',
  'executive-report': 'executive-report',
  'player-intelligence': 'player-intelligence',
  'fan-engagement': 'fan-engagement',
  'ticketing': 'ticketing',
  'marketing': 'marketing',
  'cybersecurity': 'cybersecurity',
  'medical-ops': 'medical-ops',
  'analytics': 'analytics',
};

/** Routage @mention : département TOC → agent Band destinataire */
const BAND_MENTION_TARGET: Record<string, CoreBandAgent> = {
  'weather-intel': 'weather-intel',
  'crisis-management': 'crisis-management',
  'executive-director': 'executive-director',
  'executive-report': 'executive-director',
  'analytics': 'executive-director',
  'stadium-ops': 'crisis-management',
  'security': 'crisis-management',
  'transport': 'crisis-management',
  'medical-ops': 'crisis-management',
  'media-ops': 'crisis-management',
  'competition-ops': 'executive-director',
  'player-intelligence': 'executive-director',
  'fan-engagement': 'executive-director',
  'ticketing': 'executive-director',
  'marketing': 'executive-director',
  'cybersecurity': 'executive-director',
};

/**
 * Quel agent Band (clé API) publie pour un département TOC.
 * 3 gateways — 16 départements : tout transite par Band, 3 comptes réels.
 *
 * Pôle Météo     → weather-intel
 * Pôle Terrain   → crisis-management (crise, stades, sécu, transport, médical, médias)
 * Pôle Direction → executive-director (ED, rapport, compétition, fans, etc.)
 */
const BAND_GATEWAY_FOR: Record<string, CoreBandAgent> = {
  'weather-intel': 'weather-intel',
  'crisis-management': 'crisis-management',
  'stadium-ops': 'crisis-management',
  'security': 'crisis-management',
  'transport': 'crisis-management',
  'medical-ops': 'crisis-management',
  'media-ops': 'crisis-management',
  'executive-director': 'executive-director',
  'executive-report': 'executive-director',
  'analytics': 'executive-director',
  'competition-ops': 'executive-director',
  'player-intelligence': 'executive-director',
  'fan-engagement': 'executive-director',
  'ticketing': 'executive-director',
  'marketing': 'executive-director',
  'cybersecurity': 'executive-director',
};

export const TOC_AGENT_IDS = Object.keys(TOC_AGENT_HANDLES);

export function resolveBandGateway(fromTocAgent: string): CoreBandAgent | null {
  return BAND_GATEWAY_FOR[fromTocAgent] ?? null;
}

/** true = l’agent Band parle en son propre nom ; false = relay d’un département sous sa gateway */
export function isDirectBandSpeaker(fromTocAgent: string): boolean {
  return isCoreBandAgent(fromTocAgent);
}

export interface BandParticipant {
  id: string;
  name: string;
  handle: string;
  slug?: string;
}

export function isCoreBandAgent(slug: string): slug is CoreBandAgent {
  return (CORE_BAND_AGENTS as readonly string[]).includes(slug);
}

/** Clé API Band utilisée pour publier (gateway des 16 départements) */
export function resolveBandSenderSlug(fromTocAgent: string): CoreBandAgent | null {
  return resolveBandGateway(fromTocAgent);
}

export function resolveBandMentionTarget(
  fromTocAgent: string,
  toTocAgent: string
): CoreBandAgent | 'owner' {
  if (toTocAgent === 'ALL') return 'owner';

  const toGateway = BAND_MENTION_TARGET[toTocAgent] ?? 'executive-director';
  const fromGateway = resolveBandGateway(fromTocAgent);

  // Même gateway Band (ex. stadium-ops → security) : @mention la Direction, pas soi-même
  if (fromGateway && fromGateway === toGateway && fromTocAgent !== toTocAgent) {
    return 'executive-director';
  }

  return toGateway;
}

export function formatBandMessageBody(
  fromTocAgent: string,
  toTocAgent: string,
  content: string
): string {
  if (isDirectBandSpeaker(fromTocAgent)) {
    return toTocAgent === 'ALL' ? content : content;
  }
  return `[${fromTocAgent} → ${toTocAgent}] ${content}`;
}

export function bandAgentIdFromEnv(slug: CoreBandAgent): string | undefined {
  const envKey = `REACT_APP_BAND_AGENT_ID_${slug.replace(/-/g, '_').toUpperCase()}`;
  return process.env[envKey]?.trim() || undefined;
}

export function bridgeAgentIdFromEnv(): string | undefined {
  return process.env.REACT_APP_BAND_AGENT_ID?.trim() || undefined;
}

export function mentionIdFromEnv(agentSlug: string): string | undefined {
  const envKey = `REACT_APP_BAND_MENTION_${agentSlug.replace(/-/g, '_').toUpperCase()}`;
  const val = process.env[envKey];
  return val?.trim() || bandAgentIdFromEnv(agentSlug as CoreBandAgent) || undefined;
}
