import { create } from 'zustand';
import type {
  Agent,
  AgentStatus,
  BandMessage,
  Incident,
  IncidentAction,
  Match,
  Scenario,
  TOCState,
  TOCStatus,
} from '../types';


const INITIAL_AGENTS: Agent[] = [
  {
    id: 'executive-director',
    name: 'Executive Director',
    role: 'Supervision globale & Décision finale',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
  {
    id: 'competition-ops',
    name: 'Competition Operations',
    role: 'Gestion matchs, arbitres, règles FIFA',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
  {
    id: 'stadium-ops',
    name: 'Stadium Operations',
    role: 'Capacité, accès, infrastructure terrain',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
  {
    id: 'security',
    name: 'Security',
    role: 'Incidents, flux supporters, niveau de risque',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
  {
    id: 'transport',
    name: 'Transport',
    role: 'Déplacements équipes, navettes, retards',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
  {
    id: 'ticketing',
    name: 'Ticketing',
    role: 'Ventes, fraude, contrôle accès',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
  {
    id: 'media-ops',
    name: 'Media Operations',
    role: 'Journalistes, conférences, communiqués',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
  {
    id: 'marketing',
    name: 'Marketing & Sponsorship',
    role: 'Sponsors, campagnes, activation visibilité',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
  {
    id: 'fan-engagement',
    name: 'Fan Engagement',
    role: 'Réseaux sociaux, sentiment, tendances',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
  {
    id: 'weather-intel',
    name: 'Weather Intelligence',
    role: 'Météo villes hôtes, risques climatiques',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
  {
    id: 'cybersecurity',
    name: 'Cybersecurity',
    role: 'Systèmes critiques, alertes intrusion',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
  {
    id: 'medical-ops',
    name: 'Medical Operations',
    role: 'Incidents médicaux, ressources, urgences',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
  {
    id: 'crisis-management',
    name: 'Crisis Management',
    role: 'Agrégation incidents, plans de contingence',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
  {
    id: 'executive-report',
    name: 'Executive Report',
    role: 'Génération rapports décisionnels PDF',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
  {
    id: 'player-intelligence',
    name: 'Player Intelligence',
    role: 'Surveillance joueurs & performances WC2026',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
  {
    id: 'analytics',
    name: 'Analytics',
    role: 'Risk scoring & prédictions',
    status: 'IDLE',
    lastMessage: null,
    lastAction: null,
    messagesCount: 0,
  },
];

export const AGENT_COUNT = INITIAL_AGENTS.length;

interface TOCActions {
  updateAgentStatus: (agentId: string, status: AgentStatus, message?: string, action?: string) => void;
  addBandMessage: (message: Omit<BandMessage, 'id' | 'timestamp'>) => void;
  createIncident: (incident: Omit<Incident, 'id' | 'startTime'>) => string;
  updateIncidentAction: (incidentId: string, actionId: string, status: IncidentAction['status']) => void;
  setActiveMatch: (match: Match | null) => void;
  setScenario: (scenario: Scenario | null) => void;
  setTOCStatus: (status: TOCStatus) => void;
  setReportContent: (content: string) => void;
  resetTOC: () => void;
}

const INITIAL_STATE: TOCState = {
  agents: INITIAL_AGENTS,
  bandMessages: [],
  incidents: [],
  activeMatch: null,
  activeScenario: null,
  tocStatus: 'OFFLINE',
  reportContent: null,
};

export const useTOCStore = create<TOCState & TOCActions>((set) => ({
  ...INITIAL_STATE,

  updateAgentStatus: (agentId, status, message, action) =>
    set((state) => ({
      agents: state.agents.map((a) =>
        a.id === agentId
          ? {
              ...a,
              status,
              lastMessage: message ?? a.lastMessage,
              lastAction: action ?? a.lastAction,
              messagesCount: message ? a.messagesCount + 1 : a.messagesCount,
            }
          : a
      ),
    })),

  addBandMessage: (message) => {
    const full: BandMessage = {
      ...message,
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
    };
    set((state) => ({
      bandMessages: [...state.bandMessages, full],
    }));
    // Update sending agent message count
    set((state) => ({
      agents: state.agents.map((a) =>
        a.id === full.from
          ? { ...a, lastMessage: full.content, messagesCount: a.messagesCount + 1 }
          : a
      ),
    }));
  },

  createIncident: (incident) => {
    const id = `incident-${Date.now()}`;
    const full: Incident = {
      ...incident,
      id,
      startTime: Date.now(),
      actions: incident.actions ?? [],
    };
    set((state) => ({
      incidents: [...state.incidents, full],
      tocStatus: 'INCIDENT',
    }));
    return id;
  },

  updateIncidentAction: (incidentId, actionId, status) =>
    set((state) => ({
      incidents: state.incidents.map((inc) =>
        inc.id === incidentId
          ? {
              ...inc,
              actions: inc.actions.map((a) =>
                a.id === actionId ? { ...a, status } : a
              ),
            }
          : inc
      ),
    })),

  setActiveMatch: (match) => set({ activeMatch: match }),

  setScenario: (scenario) => set({ activeScenario: scenario }),

  setTOCStatus: (status) => set({ tocStatus: status }),

  setReportContent: (content: string) => set({ reportContent: content }),

  resetTOC: () =>
    set({
      ...INITIAL_STATE,
      agents: INITIAL_AGENTS.map((a) => ({ ...a })),
    }),
}));
