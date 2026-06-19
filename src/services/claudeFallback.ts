/** Réponses pré-rédigées pour la démo jury (sans clé Claude ou en cas d'erreur CORS). */
export function getDemoAgentResponse(agentId: string, userMessage: string): string {
  const match = userMessage.match(/Match:\s*(.+?)(?:\s+—|\n|$)/i)?.[1]?.trim() ?? 'WC2026 match';
  const city = userMessage.match(/,\s*([A-Za-z\s]+)\./)?.[1]?.trim() ?? 'host city';

  const responses: Record<string, string> = {
    'executive-director': `TOC CONFIRMED. All 16 agents reporting. Match ${match} under full supervision. Maintain operational readiness across all host venues.`,
    'competition-ops': `Match ${match} — kickoff on schedule, VAR operational, FIFA competition rules enforced. No regulatory issues detected.`,
    'stadium-ops': `Stadium capacity at 94%. Gates A–D nominal flow. Pitch inspection complete — FIFA Grade A. VIP and media zones secured.`,
    'security': `ALERT — Perimeter breach detected at sector North-7, ${city}. Threat level 4/5. Crowd density rising at gates E/F. Crisis Management notified immediately.`,
    'transport': `Shuttle routes nominal. 12 official buses on standby. Alternate evacuation route Route-7 activated — ETA 18 min to safe zone.`,
    'ticketing': `77,412 valid entries scanned. 3 duplicate attempts blocked at Gate C. No capacity discrepancy. Fraud detection nominal.`,
    'media-ops': `Press zone operational. Official FIFA statement draft ready in EN/FR/ES. Broadcast feed to 214 countries — nominal.`,
    'marketing': `Sponsor activations compliant. FIFA partners visibility at 98%. No ambush marketing detected on-site.`,
    'fan-engagement': `Social sentiment: 78% positive. #WC2026 trending in 42 countries. Fan zones active — no viral negative incidents.`,
    'weather-intel': `CRITICAL WEATHER ALERT — Severe thunderstorm approaching ${city} within 45 minutes. Storm probability 87%. Lightning risk HIGH. Immediate stadium protocol required.`,
    'cybersecurity': `CRITICAL — DDoS spike detected on ticketing API. 847 req/s blocked. Threat level HIGH. TOC internal systems isolated. Executive Director notified.`,
    'medical-ops': `Medical teams deployed — 24 staff on standby. Triage Level 2 capacity available. No active medical incidents.`,
    'crisis-management': `CONTINGENCY PLAN ACTIVATED: (1) Stadium Ops — open gates E/F for accelerated fan flow. (2) Security — reinforce North-7 perimeter, crowd control at entries. (3) Transport — redirect shuttles via Route-7. (4) Media Ops — issue official advisory in EN/FR/ES to 85,000 fans.`,
    'executive-report': `EXECUTIVE SUMMARY — Incident managed across 6 agents. Duration: 12 minutes. Band messages: coordinated response. Decision: match continuity maintained with enhanced safety protocols. FIFA senior management brief ready.`,
    'analytics': `Risk score: 72/100 (ELEVATED). Primary factors: weather/security compound risk. Escalation probability 34% without intervention. Recommend full agent mobilization.`,
    'player-intelligence': `736 players monitored. No injury alerts for ${match}. Disciplinary status nominal. Live performance metrics streaming to competition ops.`,
  };

  return responses[agentId] ?? `[${agentId}] Operational status confirmed for ${match}. All systems nominal.`;
}
