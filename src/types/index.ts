export type AgentStatus = 'IDLE' | 'ACTIVE' | 'ALERT' | 'CRITICAL' | 'DONE';

export interface Agent {
  id: string;
  name: string;
  role: string;
  status: AgentStatus;
  lastMessage: string | null;
  lastAction: string | null;
  messagesCount: number;
}

export type BandMessageType = 'INFO' | 'ALERT' | 'CRITICAL' | 'DECISION';

export interface BandMessage {
  id: string;
  from: string;
  to: string | 'ALL';
  content: string;
  timestamp: number;
  type: BandMessageType;
}

export type IncidentActionStatus = 'PENDING' | 'IN_PROGRESS' | 'DONE';

export interface IncidentAction {
  id: string;
  description: string;
  assignedTo: string;
  status: IncidentActionStatus;
}

export interface Incident {
  id: string;
  type: string;
  level: 1 | 2 | 3 | 4 | 5;
  location: string;
  match: string;
  startTime: number;
  status: 'ACTIVE' | 'CONTAINED' | 'RESOLVED';
  agentsInvolved: string[];
  actions: IncidentAction[];
}

export interface Match {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeFlag: string;
  awayFlag: string;
  homeTeamId?: number;
  awayTeamId?: number;
  homeLogo?: string;
  awayLogo?: string;
  score: { home: number; away: number };
  minute: number | null;
  stadium: string;
  city: string;
  stage: string;
}

export type ScheduleStatus = 'live' | 'upcoming' | 'finished';

export interface MissionFixture extends Match {
  dateKey: string;
  dateLabel: string;
  time: string;
  group: string;
  kickoffMs: number;
  scheduleStatus: ScheduleStatus;
  homeTeamId?: number;
  awayTeamId?: number;
  homeLogo?: string;
  awayLogo?: string;
  capacity?: string;
  source?: 'fotmob' | 'demo';
}

export type Scenario = 'NORMAL' | 'WEATHER' | 'SECURITY';

export type TOCStatus = 'OFFLINE' | 'STANDBY' | 'OPERATIONAL' | 'INCIDENT' | 'REPORT_READY';

export interface TOCState {
  agents: Agent[];
  bandMessages: BandMessage[];
  incidents: Incident[];
  activeMatch: Match | null;
  activeScenario: Scenario | null;
  tocStatus: TOCStatus;
  reportContent: string | null;
}
