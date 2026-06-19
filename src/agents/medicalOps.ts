import type { Match, BandMessage } from '../types';
import { callAgent, detectMessageType } from '../services/claude';
import { sendMessage, BAND_ROOMS } from '../services/band';
import { useTOCStore } from '../store/tocStore';

export async function runMedicalOps(match: Match): Promise<BandMessage> {
  const store = useTOCStore.getState();
  store.updateAgentStatus('medical-ops', 'ACTIVE', 'Medical teams deployed — all stations operational', 'Medical monitoring active');

  const userMessage = `Match: ${match.homeTeam} vs ${match.awayTeam} — ${match.stage} at ${match.stadium}, ${match.city}.
Medical operations status:
- Field medical team: 2 FIFA-certified physicians, 4 paramedics — on-pitch standby
- Stadium medical stations: 12 active (capacity: 48 patients), currently treating: 7 minor cases
- Ambulances on site: 4 (Bays A, B, C, D — all clear, engines running)
- Defibrillators: 89 units active across all zones, 100% operational
- Heat-related cases (90°F outside): 3 treated, 0 hospitalizations
- Nearest trauma center: Medical City Dallas (8.2km, 11min) — pre-alerted
- Player medical: no pre-existing concerns declared for either team
- COVID/infectious disease screening: all clear
Provide medical operations status report.`;

  const content = await callAgent('medical-ops', userMessage);
  const msgType = detectMessageType(content);

  store.updateAgentStatus('medical-ops', 'ACTIVE', content, 'Medical status report transmitted');

  const bandMsg = await sendMessage(BAND_ROOMS.GLOBAL, 'medical-ops', 'executive-director', content, msgType);

  return { id: bandMsg.id, from: bandMsg.from, to: bandMsg.to, content: bandMsg.content, timestamp: bandMsg.timestamp, type: msgType };
}
