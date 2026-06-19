import type { Match, BandMessage } from '../types';
import { callAgent, detectMessageType } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';

export async function runCompetitionOps(match: Match): Promise<BandMessage> {
  const store = useTOCStore.getState();
  store.updateAgentStatus('competition-ops', 'ACTIVE', 'Competition systems nominal — match data live', 'Match monitoring active');

  const userMessage = `Match: ${match.homeTeam} ${match.homeFlag} vs ${match.awayFlag} ${match.awayTeam} — ${match.stage} at ${match.stadium}, ${match.city}.
Current minute: ${match.minute ?? 0}'. Score: ${match.score.home}-${match.score.away}.
VAR system: operational. Goal-line technology: active. Referee comms: nominal.
Provide competition operations status report for the TOC.`;

  const content = await callAgent('competition-ops', userMessage);
  const msgType = detectMessageType(content);

  store.updateAgentStatus('competition-ops', 'ACTIVE', content, 'Match status transmitted');

  const bandMsg = await sendMessage(BAND_ROOMS.GLOBAL, 'competition-ops', 'executive-director', content, msgType);

  return { id: bandMsg.id, from: bandMsg.from, to: bandMsg.to, content: bandMsg.content, timestamp: bandMsg.timestamp, type: msgType };
}
