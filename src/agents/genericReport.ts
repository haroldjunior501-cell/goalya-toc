import type { Match } from '../types';
import { callAgent, detectMessageType } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';

/** Rapport opérationnel standard pour un agent (match en cours, pas d'incident). */
export async function runAgentMatchReport(agentId: string, match: Match): Promise<void> {
  const store = useTOCStore.getState();
  store.updateAgentStatus(agentId, 'ACTIVE', 'Analyse en cours…', 'Scan initiated');

  const content = await callAgent(
    agentId,
    `Match: ${match.homeTeam} ${match.homeFlag} vs ${match.awayFlag} ${match.awayTeam} — ${match.stage} at ${match.stadium}, ${match.city}.
Score: ${match.score.home}-${match.score.away}. Minute: ${match.minute ?? 0}'.
Provide your operational status report for the GOALYA TOC. Be specific to your department.`
  );

  store.updateAgentStatus(agentId, 'ACTIVE', content, 'Status report transmitted');
  await sendMessage(
    BAND_ROOMS.GLOBAL,
    agentId,
    'executive-director',
    content,
    detectMessageType(content)
  );
}
