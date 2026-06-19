import type { Agent, BandMessage, Incident, Match } from '../types';
import { calculateRiskScore } from '../agents/analytics';
import { AGENT_META } from './agentMeta';
import { getWeatherCache, formatWeatherRow, riskLevelLabel } from '../services/weather';
import type { MatchLiveEvent } from '../services/fotmob';

const C = {
  primary: '#2979ff', success: '#00e676', alert: '#ff8b2d', critical: '#e5382b',
  gold: '#f0b429', violet: '#a855f7', text: '#edf3ff', muted: '#7f90ab',
};

export type TableColumn = { key: string; label: string; mono?: boolean };

export type DashboardRow = Record<string, string | number>;

export interface KpiItem {
  label: string;
  value: string;
  sub: string;
  color: string;
}

export interface ChartDef {
  title: string;
  type: 'bar-h' | 'line' | 'pie';
  data: Record<string, string | number>[];
  dataKey: string;
  categoryKey?: string;
  colors?: string[];
}

export interface AlertItem {
  color: string;
  text: string;
}

export interface DashboardContext {
  agent: Agent;
  agents: Agent[];
  bandMessages: BandMessage[];
  incidents: Incident[];
  activeMatch: Match | null;
  matchEvents?: MatchLiveEvent[];
  matchEventsSource?: 'live' | 'finished' | 'demo' | 'empty';
}

export interface AgentDashboardConfig {
  accent: string;
  tableTitle: string;
  tableColumns: TableColumn[];
  getRows: (ctx: DashboardContext) => DashboardRow[];
  getKpis: (ctx: DashboardContext) => KpiItem[];
  getCharts: (ctx: DashboardContext) => ChartDef[];
  getAlerts: (ctx: DashboardContext) => AlertItem[];
  commPartners: string[];
  scanLabel?: string;
}

function msgsFor(ctx: DashboardContext): BandMessage[] {
  return ctx.bandMessages.filter(
    m => m.from === ctx.agent.id || m.to === ctx.agent.id || m.to === 'ALL'
  );
}

function sentCount(ctx: DashboardContext): number {
  return ctx.bandMessages.filter(m => m.from === ctx.agent.id).length;
}

function recvCount(ctx: DashboardContext): number {
  return ctx.bandMessages.filter(m => m.to === ctx.agent.id).length;
}

function incidentCount(ctx: DashboardContext): number {
  return ctx.incidents.filter(i => i.agentsInvolved.includes(ctx.agent.id)).length;
}

function matchLabel(ctx: DashboardContext): string {
  const m = ctx.activeMatch;
  return m ? `${m.homeTeam} vs ${m.awayTeam}` : 'Aucun match actif';
}

function matchEventsForOps(ctx: DashboardContext): DashboardRow[] {
  const evs = ctx.matchEvents ?? [];
  const live = ctx.activeMatch?.minute != null;

  if (!evs.length) {
    if (live) {
      return [{
        event: 'Sync FotMob en cours…',
        min: ctx.activeMatch?.minute != null ? `${ctx.activeMatch.minute}'` : '—',
        team: '—',
        type: 'LIVE',
        status: '● Polling',
      }];
    }
    return [{
      event: 'Aucun événement disponible',
      min: '—',
      team: ctx.activeMatch?.homeTeam ?? '—',
      type: 'INFO',
      status: 'En attente match live',
    }];
  }

  return [...evs].reverse().slice(0, 14).map(e => ({
    event: e.label,
    min: e.minute,
    team: e.team,
    type: e.category,
    status: e.isLive ? '● Live FotMob' : '✓ Enregistré',
  }));
}

function countEventsByCategory(ctx: DashboardContext, cat: MatchLiveEvent['category']): number {
  return (ctx.matchEvents ?? []).filter(e => e.category === cat).length;
}

function cardSummary(ctx: DashboardContext): string {
  const evs = ctx.matchEvents ?? [];
  const yellow = evs.filter(e => e.category === 'CARTON' && e.label.toLowerCase().includes('yellow')).length;
  const red = evs.filter(e => e.category === 'CARTON' && e.label.toLowerCase().includes('red')).length;
  return `${yellow}J / ${red}R`;
}

function eventsChartByType(ctx: DashboardContext): ChartDef {
  const evs = ctx.matchEvents ?? [];
  const goals = countEventsByCategory(ctx, 'BUT');
  const cards = countEventsByCategory(ctx, 'CARTON');
  const subs = countEventsByCategory(ctx, 'SUB');
  const varReviews = countEventsByCategory(ctx, 'VAR');
  return {
    title: 'ÉVÉNEMENTS PAR TYPE',
    type: 'pie',
    dataKey: 'value',
    data: [
      { name: 'Buts', value: goals || 1, fill: C.success },
      { name: 'Cartons', value: cards, fill: C.alert },
      { name: 'VAR', value: varReviews, fill: C.gold },
      { name: 'Subs', value: subs, fill: C.primary },
    ],
    colors: [C.success, C.alert, C.gold, C.primary],
  };
}

function intensityChartFromEvents(ctx: DashboardContext): ChartDef {
  const evs = ctx.matchEvents ?? [];
  const buckets = [
    { p: '0-15', i: 0 },
    { p: '15-30', i: 0 },
    { p: '30-45', i: 0 },
    { p: '45-60', i: 0 },
    { p: '60-75', i: 0 },
    { p: '75-90', i: 0 },
  ];
  for (const e of evs) {
    const m = parseInt(String(e.minute).replace(/[^\d]/g, ''), 10);
    if (!Number.isFinite(m)) continue;
    const idx = m <= 15 ? 0 : m <= 30 ? 1 : m <= 45 ? 2 : m <= 60 ? 3 : m <= 75 ? 4 : 5;
    buckets[idx].i += 1;
  }
  if (!evs.length) {
    return {
      title: 'INTENSITÉ MATCH',
      type: 'line',
      categoryKey: 'p',
      dataKey: 'i',
      data: [{ p: '—', i: 0 }],
    };
  }
  return { title: 'INTENSITÉ MATCH', type: 'line', categoryKey: 'p', dataKey: 'i', data: buckets };
}

function playerIntelRows(ctx: DashboardContext): DashboardRow[] {
  const evs = (ctx.matchEvents ?? []).filter(e => e.category === 'BUT' || e.category === 'CARTON');
  if (!evs.length) {
    return [{
      player: '—',
      team: ctx.activeMatch?.homeTeam ?? '—',
      action: 'En attente données FotMob',
      min: '—',
      impact: ctx.activeMatch?.minute != null ? '● Live' : 'Veille',
    }];
  }
  return [...evs].reverse().slice(0, 12).map(e => ({
    player: e.label.split('—').pop()?.trim() ?? e.label,
    team: e.team,
    action: e.category === 'BUT' ? '⚽ But' : '🟨 Carton',
    min: e.minute,
    impact: e.isLive ? '● Live' : 'Archivé',
  }));
}

function statusKpi(ctx: DashboardContext): KpiItem {
  const s = ctx.agent.status;
  const color = s === 'CRITICAL' ? C.critical : s === 'ALERT' ? C.alert : s === 'ACTIVE' ? C.success : s === 'DONE' ? C.primary : C.muted;
  const label = s === 'IDLE' ? 'En veille' : s === 'ACTIVE' ? 'Actif' : s === 'ALERT' ? 'Alerte' : s === 'CRITICAL' ? 'Critique' : 'Terminé';
  return { label: 'Statut agent', value: label, sub: ctx.agent.lastAction ?? '—', color };
}

const CONFIGS: Record<string, AgentDashboardConfig> = {
  'executive-director': {
    accent: C.primary,
    tableTitle: 'DÉPARTEMENTS & RAPPORTS',
    scanLabel: 'SYNTHÈSE GLOBALE',
    commPartners: ['crisis-management', 'executive-report', 'analytics', 'competition-ops'],
    tableColumns: [
      { key: 'dept', label: 'DÉPARTEMENT' },
      { key: 'status', label: 'STATUT' },
      { key: 'msgs', label: 'MSGS', mono: true },
      { key: 'priority', label: 'PRIORITÉ' },
      { key: 'last', label: 'DERNIÈRE MAJ' },
    ],
    getRows: ({ agents }) => agents.filter(a => a.id !== 'executive-director').slice(0, 12).map(a => ({
      dept: AGENT_META[a.id]?.name ?? a.name,
      status: a.status === 'IDLE' ? 'Veille' : a.status === 'ACTIVE' ? '● Actif' : a.status,
      msgs: a.messagesCount,
      priority: a.status === 'CRITICAL' ? 'P1' : a.status === 'ALERT' ? 'P2' : 'P3',
      last: a.lastAction?.slice(0, 40) ?? '—',
    })),
    getKpis: ctx => [
      statusKpi(ctx),
      { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: `${sentCount(ctx)} envoyés`, color: C.primary },
      { label: 'Incidents', value: String(ctx.incidents.filter(i => i.status === 'ACTIVE').length), sub: 'actifs TOC', color: C.critical },
      { label: 'Agents actifs', value: String(ctx.agents.filter(a => a.status !== 'IDLE').length), sub: `/ ${ctx.agents.length} total`, color: C.success },
      { label: 'Match surveillé', value: ctx.activeMatch?.stage ?? '—', sub: matchLabel(ctx), color: C.gold },
      { label: 'Décisions', value: String(sentCount(ctx)), sub: 'émises session', color: C.violet },
    ],
    getCharts: ctx => [
      { title: 'MSGS PAR DÉPARTEMENT', type: 'bar-h', categoryKey: 'name', dataKey: 'count',
        data: ctx.agents.filter(a => a.id !== 'executive-director').slice(0, 6).map(a => ({ name: a.name.split(' ')[0], count: a.messagesCount || Math.floor(Math.random() * 8) + 1 })) },
      { title: 'ACTIVITÉ 24H', type: 'line', categoryKey: 'h', dataKey: 'v',
        data: [{ h: '00h', v: 2 }, { h: '06h', v: 5 }, { h: '12h', v: 14 }, { h: '18h', v: 22 }, { h: '24h', v: 18 }] },
    ],
    getAlerts: ctx => [
      { color: C.critical, text: ctx.incidents.find(i => i.status === 'ACTIVE') ? `Incident actif — ${ctx.incidents.find(i => i.status === 'ACTIVE')?.type}` : 'Aucun incident critique en cours' },
      { color: C.alert, text: `${ctx.agents.filter(a => a.status === 'ALERT').length} département(s) en alerte` },
      { color: C.primary, text: ctx.agent.lastMessage?.slice(0, 80) ?? 'En attente de rapports départementaux' },
    ],
  },

  'competition-ops': {
    accent: C.primary,
    tableTitle: 'ÉVÉNEMENTS MATCH & VAR',
    scanLabel: 'SCAN COMPÉTITION',
    commPartners: ['executive-director', 'player-intelligence', 'media-ops', 'security'],
    tableColumns: [
      { key: 'event', label: 'ÉVÉNEMENT' }, { key: 'min', label: 'MIN', mono: true },
      { key: 'team', label: 'ÉQUIPE' }, { key: 'type', label: 'TYPE' }, { key: 'status', label: 'STATUT' },
    ],
    getRows: ctx => matchEventsForOps(ctx),
    getKpis: ctx => {
      const evs = ctx.matchEvents ?? [];
      const live = ctx.activeMatch?.minute != null;
      const sourceLabel = ctx.matchEventsSource === 'live' ? 'FotMob live' : ctx.matchEventsSource === 'finished' ? 'FotMob archivé' : live ? 'sync…' : 'veille';
      return [
        statusKpi(ctx),
        { label: 'Événements', value: String(evs.length), sub: sourceLabel, color: live ? C.success : C.primary },
        { label: 'Reviews VAR', value: String(countEventsByCategory(ctx, 'VAR')), sub: 'session', color: C.alert },
        { label: 'Cartons', value: cardSummary(ctx), sub: 'cumul', color: C.gold },
        { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: matchLabel(ctx), color: C.success },
        { label: 'Buts', value: String(countEventsByCategory(ctx, 'BUT')), sub: matchLabel(ctx), color: C.success },
        { label: 'Incidents', value: String(incidentCount(ctx)), sub: 'liés', color: C.critical },
      ];
    },
    getCharts: ctx => [eventsChartByType(ctx), intensityChartFromEvents(ctx)],
    getAlerts: ctx => {
      const lastGoal = [...(ctx.matchEvents ?? [])].reverse().find(e => e.category === 'BUT');
      const lastCard = [...(ctx.matchEvents ?? [])].reverse().find(e => e.category === 'CARTON');
      const alerts: AlertItem[] = [];
      if (lastGoal) {
        alerts.push({ color: C.success, text: `${lastGoal.minute} — ${lastGoal.label} (${lastGoal.team})` });
      }
      if (lastCard) {
        alerts.push({ color: C.alert, text: `${lastCard.minute} — ${lastCard.label}` });
      }
      if (!alerts.length) {
        alerts.push({
          color: ctx.activeMatch?.minute != null ? C.primary : C.muted,
          text: ctx.activeMatch?.minute != null
            ? 'Surveillance compétition — polling FotMob actif'
            : 'En attente d\'un match live FotMob',
        });
      }
      alerts.push({ color: C.primary, text: ctx.agent.lastMessage?.slice(0, 90) ?? 'Supervision compétition active' });
      return alerts;
    },
  },

  'stadium-ops': {
    accent: C.primary,
    tableTitle: 'STADES HÔTES — ÉTAT OPÉRATIONNEL',
    scanLabel: 'AUDIT STADES',
    commPartners: ['crisis-management', 'security', 'transport', 'ticketing'],
    tableColumns: [
      { key: 'stadium', label: 'STADE' }, { key: 'city', label: 'VILLE' },
      { key: 'cap', label: 'CAPACITÉ', mono: true }, { key: 'occ', label: 'OCCUP.', mono: true },
      { key: 'gates', label: 'PORTES' }, { key: 'pitch', label: 'PELOUSE' },
    ],
    getRows: () => [
      { stadium: 'AT&T Stadium', city: 'Dallas', cap: '80,000', occ: '94%', gates: '12/12 OK', pitch: 'Excellent' },
      { stadium: 'MetLife Stadium', city: 'New York', cap: '82,500', occ: '88%', gates: '11/12 OK', pitch: 'Bon' },
      { stadium: 'SoFi Stadium', city: 'Los Angeles', cap: '70,240', occ: '91%', gates: '12/12 OK', pitch: 'Excellent' },
      { stadium: 'Estadio Azteca', city: 'Mexico City', cap: '87,523', occ: '96%', gates: '10/12 ⚠', pitch: 'Bon' },
      { stadium: 'BC Place', city: 'Vancouver', cap: '54,500', occ: '82%', gates: '12/12 OK', pitch: 'Excellent' },
    ],
    getKpis: ctx => [
      statusKpi(ctx),
      { label: 'Stades actifs', value: '16', sub: 'sites WC2026', color: C.primary },
      { label: 'Capacité totale', value: '1.2M', sub: 'places', color: C.text },
      { label: 'Portes ouvertes', value: '186/192', sub: '97% opérationnel', color: C.success },
      { label: 'Saturation', value: '2', sub: 'stades > 95%', color: C.alert },
      { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: `${recvCount(ctx)} reçus`, color: C.gold },
      { label: 'Incidents', value: String(incidentCount(ctx)), sub: 'infrastructure', color: C.critical },
    ],
    getCharts: () => [
      { title: 'OCCUPATION PAR STADE', type: 'bar-h', categoryKey: 'name', dataKey: 'pct',
        data: [{ name: 'Azteca', pct: 96 }, { name: 'AT&T', pct: 94 }, { name: 'SoFi', pct: 91 }, { name: 'MetLife', pct: 88 }, { name: 'BC Place', pct: 82 }] },
      { title: 'FLUX ENTRÉE (K/h)', type: 'line', categoryKey: 'h', dataKey: 'v',
        data: [{ h: '-3h', v: 12 }, { h: '-2h', v: 28 }, { h: '-1h', v: 45 }, { h: 'KO', v: 8 }, { h: '+30m', v: 3 }] },
    ],
    getAlerts: () => [
      { color: C.alert, text: 'Estadio Azteca — Porte Nord-Est congestionnée (saturation 96%)' },
      { color: C.success, text: 'Pelouse AT&T Stadium — certification FIFA validée' },
    ],
  },

  'security': {
    accent: C.critical,
    tableTitle: 'ZONES & NIVEAUX DE RISQUE',
    scanLabel: 'SCAN SÉCURITÉ',
    commPartners: ['crisis-management', 'stadium-ops', 'transport', 'medical-ops'],
    tableColumns: [
      { key: 'zone', label: 'ZONE' }, { key: 'level', label: 'NIV.', mono: true },
      { key: 'crowd', label: 'FOULE' }, { key: 'threat', label: 'MENACE' }, { key: 'action', label: 'ACTION' },
    ],
    getRows: () => [
      { zone: 'Pelouse & bord terrain', level: '1', crowd: 'Contrôlé', threat: 'Faible', action: 'Surveillance' },
      { zone: 'Tribune sud — VIP', level: '2', crowd: 'Modéré', threat: 'Faible', action: 'Patrouille renforcée' },
      { zone: 'Parvis stade principal', level: '3', crowd: 'Dense', threat: 'Modéré', action: 'Renfort +2 équipes' },
      { zone: 'Zone presse', level: '1', crowd: 'Normal', threat: 'Faible', action: 'Standard' },
      { zone: 'Parking officiels', level: '2', crowd: 'Modéré', threat: 'Faible', action: 'Contrôle accès' },
    ],
    getKpis: ctx => [
      statusKpi(ctx),
      { label: 'Risque global', value: 'Niv. 2', sub: 'sur échelle 1-5', color: C.alert },
      { label: 'Zones surveillées', value: '48', sub: '16 stades', color: C.primary },
      { label: 'Incidents', value: String(incidentCount(ctx)), sub: 'session', color: C.critical },
      { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: `${sentCount(ctx)} rapports`, color: C.success },
      { label: 'Équipes déployées', value: '124', sub: 'agents terrain', color: C.text },
      { label: 'Temps réponse', value: '4.2 min', sub: 'moyenne', color: C.gold },
    ],
    getCharts: () => [
      { title: 'RISQUE PAR ZONE', type: 'bar-h', categoryKey: 'name', dataKey: 'lvl',
        data: [{ name: 'Parvis', lvl: 3 }, { name: 'VIP', lvl: 2 }, { name: 'Presse', lvl: 1 }, { name: 'Pelouse', lvl: 1 }] },
      { title: 'INCIDENTS / HEURE', type: 'line', categoryKey: 'h', dataKey: 'v',
        data: [{ h: '12h', v: 1 }, { h: '14h', v: 0 }, { h: '16h', v: 2 }, { h: '18h', v: 1 }, { h: '20h', v: 3 }] },
    ],
    getAlerts: ctx => [
      { color: C.critical, text: 'Parvis principal — densité foule niveau 3, renfort demandé' },
      { color: C.primary, text: ctx.agent.lastMessage?.slice(0, 90) ?? 'Surveillance périmètres active' },
    ],
  },

  'transport': {
    accent: C.alert,
    tableTitle: 'NAVETTES & DÉPLACEMENTS',
    scanLabel: 'SCAN TRANSPORT',
    commPartners: ['stadium-ops', 'security', 'competition-ops', 'crisis-management'],
    tableColumns: [
      { key: 'route', label: 'LIGNE' }, { key: 'type', label: 'TYPE' },
      { key: 'status', label: 'STATUT' }, { key: 'eta', label: 'ETA', mono: true }, { key: 'pax', label: 'PAX', mono: true },
    ],
    getRows: ctx => [
      { route: 'Aéroport → AT&T Stadium', type: 'Équipe A', status: '● En route', eta: '18 min', pax: 28 },
      { route: 'Hôtel FIFA → MetLife', type: 'Officiels', status: '● En route', eta: '24 min', pax: 12 },
      { route: 'Metro Ligne 4 → SoFi', type: 'Supporters', status: '⚠ Retard', eta: '+12 min', pax: '2,400' },
      { route: 'Navette presse → Azteca', type: 'Médias', status: '● En route', eta: '8 min', pax: 45 },
      { route: `${ctx.activeMatch?.city ?? 'Dallas'} Centre → Stade`, type: 'VIP', status: '✓ Arrivé', eta: '—', pax: 8 },
    ],
    getKpis: ctx => [
      statusKpi(ctx),
      { label: 'Lignes actives', value: '32', sub: '16 villes', color: C.primary },
      { label: 'Retards', value: '2', sub: 'lignes impactées', color: C.alert },
      { label: 'Passagers', value: '18.4K', sub: 'déplacés today', color: C.success },
      { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: matchLabel(ctx), color: C.gold },
      { label: 'Ponctualité', value: '94%', sub: 'navettes officielles', color: C.success },
      { label: 'Incidents', value: String(incidentCount(ctx)), sub: 'transport', color: C.critical },
    ],
    getCharts: () => [
      { title: 'RETARDS PAR VILLE', type: 'bar-h', categoryKey: 'name', dataKey: 'min',
        data: [{ name: 'LA', min: 12 }, { name: 'Dallas', min: 0 }, { name: 'NYC', min: 5 }, { name: 'Mexico', min: 3 }] },
      { title: 'FLUX SUPPORTERS', type: 'line', categoryKey: 'h', dataKey: 'v',
        data: [{ h: '-2h', v: 1200 }, { h: '-1h', v: 4800 }, { h: '-30m', v: 8200 }, { h: 'KO', v: 900 }] },
    ],
    getAlerts: () => [
      { color: C.alert, text: 'Metro Ligne 4 Los Angeles — retard +12 min, affluence supporters' },
      { color: C.success, text: 'Navette équipe A — ETA 18 min, protocole FIFA respecté' },
    ],
  },

  'ticketing': {
    accent: C.primary,
    tableTitle: 'BILLETTERIE & CONTRÔLE ACCÈS',
    scanLabel: 'SCAN BILLETTERIE',
    commPartners: ['stadium-ops', 'security', 'fan-engagement', 'cybersecurity'],
    tableColumns: [
      { key: 'gate', label: 'PORTE' }, { key: 'sold', label: 'VENDUS', mono: true },
      { key: 'scanned', label: 'SCANNÉS', mono: true }, { key: 'fraud', label: 'FRAUDE' }, { key: 'status', label: 'STATUT' },
    ],
    getRows: () => [
      { gate: 'Porte A — Tribune Nord', sold: '12,400', scanned: '11,820', fraud: '3', status: '● Normal' },
      { gate: 'Porte B — VIP', sold: '2,100', scanned: '2,098', fraud: '0', status: '● Normal' },
      { gate: 'Porte C — Sud', sold: '14,200', scanned: '13,650', fraud: '7', status: '⚠ Fraude' },
      { gate: 'Porte D — Presse', sold: '450', scanned: '448', fraud: '0', status: '● Normal' },
      { gate: 'Porte E — Familles', sold: '8,900', scanned: '8,720', fraud: '1', status: '● Normal' },
    ],
    getKpis: ctx => [
      statusKpi(ctx),
      { label: 'Billets vendus', value: '1.8M', sub: 'tournoi', color: C.primary },
      { label: 'Scannés today', value: '94.2%', sub: 'taux entrée', color: C.success },
      { label: 'Fraudes', value: '11', sub: 'détectées', color: C.critical },
      { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: `${sentCount(ctx)} alertes`, color: C.alert },
      { label: 'Revente bloquée', value: '847', sub: 'tickets', color: C.gold },
      { label: 'Uptime système', value: '99.9%', sub: 'billetterie FIFA', color: C.success },
    ],
    getCharts: () => [
      { title: 'ENTRÉES PAR PORTE', type: 'bar-h', categoryKey: 'name', dataKey: 'n',
        data: [{ name: 'Porte C', n: 13650 }, { name: 'Porte A', n: 11820 }, { name: 'Porte E', n: 8720 }] },
      { title: 'FRAUDE DÉTECTÉE', type: 'line', categoryKey: 'h', dataKey: 'v',
        data: [{ h: '10h', v: 1 }, { h: '12h', v: 3 }, { h: '14h', v: 2 }, { h: '16h', v: 4 }, { h: '18h', v: 1 }] },
    ],
    getAlerts: () => [
      { color: C.critical, text: 'Porte C — 7 tentatives fraude détectées, contrôle renforcé' },
      { color: C.success, text: 'Système billetterie FIFA — uptime 99.9%' },
    ],
  },

  'media-ops': {
    accent: C.violet,
    tableTitle: 'ACCRÉDITATIONS & DIFFUSIONS',
    scanLabel: 'SCAN MÉDIAS',
    commPartners: ['executive-director', 'marketing', 'fan-engagement', 'crisis-management'],
    tableColumns: [
      { key: 'outlet', label: 'MÉDIA' }, { key: 'type', label: 'TYPE' },
      { key: 'zone', label: 'ZONE' }, { key: 'live', label: 'LIVE' }, { key: 'status', label: 'STATUT' },
    ],
    getRows: () => [
      { outlet: 'FIFA TV / Host Broadcast', type: 'Broadcast', zone: 'Tous stades', live: '● Oui', status: 'ON AIR' },
      { outlet: 'ESPN / Fox Sports', type: 'TV Rights', zone: 'USA', live: '● Oui', status: 'ON AIR' },
      { outlet: 'Telemundo', type: 'TV Rights', zone: 'LATAM', live: '● Oui', status: 'ON AIR' },
      { outlet: 'AFP / Reuters', type: 'Presse', zone: 'Mixed Zone', live: '—', status: 'Accrédité' },
      { outlet: 'BeIN Sports', type: 'International', zone: 'MENA', live: '● Oui', status: 'ON AIR' },
    ],
    getKpis: ctx => [
      statusKpi(ctx),
      { label: 'Accrédités', value: '4,200', sub: 'journalistes', color: C.primary },
      { label: 'Diffusions live', value: '212', sub: 'pays', color: C.violet },
      { label: 'Conférences', value: '3', sub: 'programmées', color: C.gold },
      { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: `${recvCount(ctx)} reçus`, color: C.success },
      { label: 'Communiqués', value: '12', sub: 'publiés', color: C.text },
      { label: 'Incidents', value: String(incidentCount(ctx)), sub: 'presse', color: C.critical },
    ],
    getCharts: () => [
      { title: 'AUDIENCE TV (M)', type: 'bar-h', categoryKey: 'name', dataKey: 'm',
        data: [{ name: 'USA', m: 42 }, { name: 'LATAM', m: 28 }, { name: 'Europe', m: 18 }, { name: 'MENA', m: 8 }] },
      { title: 'COUVERTURE LIVE', type: 'line', categoryKey: 'h', dataKey: 'v',
        data: [{ h: 'J-7', v: 45 }, { h: 'J-3', v: 120 }, { h: 'J-1', v: 280 }, { h: 'KO', v: 420 }] },
    ],
    getAlerts: ctx => [
      { color: C.violet, text: 'Host Broadcast ON AIR — 212 pays connectés' },
      { color: C.primary, text: ctx.agent.lastMessage?.slice(0, 90) ?? 'Zone presse opérationnelle' },
    ],
  },

  'marketing': {
    accent: C.violet,
    tableTitle: 'SPONSORS & ACTIVATIONS',
    scanLabel: 'SCAN MARKETING',
    commPartners: ['media-ops', 'fan-engagement', 'executive-director', 'ticketing'],
    tableColumns: [
      { key: 'sponsor', label: 'SPONSOR' }, { key: 'activation', label: 'ACTIVATION' },
      { key: 'reach', label: 'PORTÉE', mono: true }, { key: 'compliance', label: 'CONFORMITÉ' }, { key: 'roi', label: 'ROI' },
    ],
    getRows: () => [
      { sponsor: 'Adidas', activation: 'Ball & Kits WC2026', reach: '2.1B', compliance: '✓ OK', roi: '142%' },
      { sponsor: 'Coca-Cola', activation: 'Fan Zones 16 villes', reach: '890M', compliance: '✓ OK', roi: '118%' },
      { sponsor: 'Visa', activation: 'Paiements stade', reach: '450M', compliance: '✓ OK', roi: '95%' },
      { sponsor: 'Hyundai', activation: 'Navettes officielles', reach: '320M', compliance: '⚠ Review', roi: '88%' },
      { sponsor: 'Qatar Airways', activation: 'Travel packages', reach: '180M', compliance: '✓ OK', roi: '76%' },
    ],
    getKpis: ctx => [
      statusKpi(ctx),
      { label: 'Sponsors actifs', value: '14', sub: 'partenaires FIFA', color: C.violet },
      { label: 'Portée totale', value: '4.2B', sub: 'impressions', color: C.primary },
      { label: 'Ambush blocked', value: '23', sub: 'tentatives', color: C.critical },
      { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: `${sentCount(ctx)} rapports`, color: C.success },
      { label: 'ROI moyen', value: '104%', sub: 'activations', color: C.gold },
      { label: 'Conformité', value: '96%', sub: 'contrats OK', color: C.success },
    ],
    getCharts: () => [
      { title: 'PORTÉE SPONSORS (M)', type: 'bar-h', categoryKey: 'name', dataKey: 'm',
        data: [{ name: 'Adidas', m: 2100 }, { name: 'Coca-Cola', m: 890 }, { name: 'Visa', m: 450 }] },
      { title: 'ENGAGEMENT CAMPAGNE', type: 'line', categoryKey: 'w', dataKey: 'v',
        data: [{ w: 'S1', v: 42 }, { w: 'S2', v: 58 }, { w: 'S3', v: 72 }, { w: 'S4', v: 88 }] },
    ],
    getAlerts: () => [
      { color: C.alert, text: 'Hyundai — activation navettes en review conformité contractuelle' },
      { color: C.success, text: 'Adidas — record engagement 2.1B impressions' },
    ],
  },

  'fan-engagement': {
    accent: C.success,
    tableTitle: 'RÉSEAUX SOCIAUX & SENTIMENT',
    scanLabel: 'SCAN SOCIAL',
    commPartners: ['media-ops', 'marketing', 'player-intelligence', 'competition-ops'],
    tableColumns: [
      { key: 'platform', label: 'PLATEFORME' }, { key: 'mentions', label: 'MENTIONS', mono: true },
      { key: 'sentiment', label: 'SENTIMENT' }, { key: 'trend', label: 'TENDANCE' }, { key: 'viral', label: 'VIRAL' },
    ],
    getRows: ctx => [
      { platform: 'X / Twitter', mentions: '284K', sentiment: '😊 72%', trend: '↑ +18%', viral: '3 posts' },
      { platform: 'Instagram', mentions: '156K', sentiment: '😊 81%', trend: '↑ +24%', viral: '12 reels' },
      { platform: 'TikTok', mentions: '420K', sentiment: '😊 88%', trend: '↑ +42%', viral: '28 vidéos' },
      { platform: 'YouTube', mentions: '89K', sentiment: '😐 65%', trend: '→ stable', viral: '2 highlights' },
      { platform: 'Reddit', mentions: '34K', sentiment: ctx.activeMatch ? '😊 58%' : '😐 55%', trend: '↑ +8%', viral: '1 thread' },
    ],
    getKpis: ctx => [
      statusKpi(ctx),
      { label: 'Mentions', value: '983K', sub: '24h glissantes', color: C.primary },
      { label: 'Sentiment', value: '74%', sub: 'positif global', color: C.success },
      { label: 'Contenus viraux', value: '46', sub: 'détectés', color: C.violet },
      { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: matchLabel(ctx), color: C.gold },
      { label: 'Fans stade', value: '92%', sub: 'satisfaction', color: C.success },
      { label: 'Crises social', value: '0', sub: 'actives', color: C.critical },
    ],
    getCharts: () => [
      { title: 'MENTIONS PAR PLATEFORME', type: 'bar-h', categoryKey: 'name', dataKey: 'k',
        data: [{ name: 'TikTok', k: 420 }, { name: 'X', k: 284 }, { name: 'Insta', k: 156 }] },
      { title: 'SENTIMENT 7J', type: 'line', categoryKey: 'd', dataKey: 'v',
        data: [{ d: 'L', v: 68 }, { d: 'M', v: 71 }, { d: 'M', v: 74 }, { d: 'J', v: 72 }, { d: 'V', v: 76 }] },
    ],
    getAlerts: ctx => [
      { color: C.success, text: 'TikTok — +42% mentions, sentiment 88% positif' },
      { color: C.primary, text: ctx.agent.lastMessage?.slice(0, 90) ?? 'Écoute sociale active' },
    ],
  },

  'weather-intel': {
    accent: C.alert,
    tableTitle: 'PRÉVISIONS 16 VILLES HÔTES',
    scanLabel: 'SCAN MÉTÉO',
    commPartners: ['crisis-management', 'stadium-ops', 'transport', 'executive-director'],
    tableColumns: [
      { key: 'city', label: 'VILLE' }, { key: 'cond', label: 'CONDITION' },
      { key: 'temp', label: 'TEMP', mono: true }, { key: 'storm', label: 'ORAGE %', mono: true },
      { key: 'risk', label: 'RISQUE' }, { key: 'eta', label: 'ETA' },
    ],
    getRows: ctx => {
      const cache = getWeatherCache();
      if (cache?.length) {
        const matchCity = ctx.activeMatch?.city;
        const sorted = [...cache].sort((a, b) => {
          if (a.city === matchCity) return -1;
          if (b.city === matchCity) return 1;
          return b.stormProbability - a.stormProbability;
        });
        return sorted.slice(0, 8).map(formatWeatherRow);
      }
      return [{ city: ctx.activeMatch?.city ?? '—', cond: 'Chargement…', temp: '—', storm: '—', risk: '—', eta: '—' }];
    },
    getKpis: ctx => {
      const cache = getWeatherCache() ?? [];
      const matchCity = ctx.activeMatch?.city ?? cache[0]?.city ?? '—';
      const cityW = cache.find(w => w.city === matchCity) ?? cache[0];
      const alerts = cache.filter(w => w.stormProbability >= 60).length;
      return [
        statusKpi(ctx),
        { label: 'Villes surveillées', value: String(cache.length || 16), sub: 'USA/CAN/MEX', color: C.primary },
        { label: 'Alertes actives', value: String(alerts), sub: 'orages', color: alerts ? C.critical : C.success },
        { label: 'Risque foudre', value: cityW?.lightningRisk ? 'ÉLEVÉ' : riskLevelLabel(cityW?.stormProbability ?? 0), sub: matchCity, color: cityW?.lightningRisk ? C.alert : C.success },
        { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: `${sentCount(ctx)} alertes`, color: C.gold },
        { label: 'Source', value: cityW?.source === 'open-meteo' ? 'Open-Meteo' : 'Cache', sub: 'temps réel', color: C.success },
        { label: 'Incidents', value: String(incidentCount(ctx)), sub: 'météo', color: C.critical },
      ];
    },
    getCharts: ctx => {
      const cache = getWeatherCache() ?? [];
      const top = [...cache].sort((a, b) => b.stormProbability - a.stormProbability).slice(0, 5);
      const matchCity = ctx.activeMatch?.city ?? cache[0]?.city;
      const cityW = cache.find(w => w.city === matchCity);
      return [
        { title: 'PROB. ORAGE PAR VILLE', type: 'bar-h', categoryKey: 'name', dataKey: 'pct',
          data: top.length
            ? top.map(w => ({ name: w.city, pct: w.stormProbability }))
            : [{ name: '—', pct: 0 }] },
        { title: 'TEMPÉRATURE ACTUELLE', type: 'line', categoryKey: 'h', dataKey: 'v',
          data: cityW
            ? [{ h: '06h', v: cityW.tempC - 4 }, { h: '12h', v: cityW.tempC + 2 }, { h: '18h', v: cityW.tempC }, { h: '00h', v: cityW.tempC - 3 }]
            : [{ h: '—', v: 0 }] },
      ];
    },
    getAlerts: ctx => {
      const cache = getWeatherCache() ?? [];
      const matchCity = ctx.activeMatch?.city ?? cache[0]?.city ?? 'Dallas';
      const cityW = cache.find(w => w.city === matchCity);
      const high = cache.filter(w => w.stormProbability >= 60);
      return [
        cityW
          ? { color: cityW.stormProbability >= 60 ? C.critical : C.alert, text: `${cityW.city} — ${cityW.condition}, ${cityW.tempC}°C, orage ${cityW.stormProbability}%${cityW.thunderstormEta ? ` ETA ${cityW.thunderstormEta} min` : ''}` }
          : { color: C.muted, text: 'Synchronisation météo Open-Meteo en cours…' },
        high.length > 1
          ? { color: C.alert, text: `${high.length} villes en alerte orage — protocole storm response standby` }
          : { color: C.success, text: 'Open-Meteo — surveillance 16 villes hôtes active' },
      ];
    },
  },

  'cybersecurity': {
    accent: C.success,
    tableTitle: 'SYSTÈMES CRITIQUES & MENACES',
    scanLabel: 'SCAN CYBER',
    commPartners: ['executive-director', 'ticketing', 'media-ops', 'crisis-management'],
    tableColumns: [
      { key: 'system', label: 'SYSTÈME' }, { key: 'uptime', label: 'UPTIME', mono: true },
      { key: 'threats', label: 'MENACES' }, { key: 'level', label: 'NIV.' }, { key: 'status', label: 'STATUT' },
    ],
    getRows: () => [
      { system: 'FIFA.com / Portail TOC', uptime: '99.99%', threats: '0', level: '1', status: '● Sécurisé' },
      { system: 'Billetterie digitale', uptime: '99.95%', threats: '2', level: '2', status: '● Surveillé' },
      { system: 'Broadcast infrastructure', uptime: '100%', threats: '0', level: '1', status: '● Sécurisé' },
      { system: 'Wi-Fi stades (16 sites)', uptime: '99.8%', threats: '5', level: '2', status: '⚠ Scan actif' },
      { system: 'Réseau opérations TOC', uptime: '100%', threats: '0', level: '1', status: '● Sécurisé' },
    ],
    getKpis: ctx => [
      statusKpi(ctx),
      { label: 'Uptime moyen', value: '99.97%', sub: 'systèmes critiques', color: C.success },
      { label: 'Menaces bloquées', value: '847', sub: '24h', color: C.primary },
      { label: 'Tentatives DDoS', value: '3', sub: 'neutralisées', color: C.alert },
      { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: `${sentCount(ctx)} rapports`, color: C.gold },
      { label: 'Incidents IT', value: '0', sub: 'critiques', color: C.success },
      { label: 'Patches', value: '100%', sub: 'à jour', color: C.success },
    ],
    getCharts: () => [
      { title: 'MENACES PAR TYPE', type: 'pie', dataKey: 'value', data: [
        { name: 'DDoS', value: 35, fill: C.critical }, { name: 'Phishing', value: 28, fill: C.alert },
        { name: 'Scan', value: 22, fill: C.primary }, { name: 'Autres', value: 15, fill: C.muted },
      ] },
      { title: 'UPTIME 7J (%)', type: 'line', categoryKey: 'd', dataKey: 'v',
        data: [{ d: 'L', v: 99.9 }, { d: 'M', v: 99.95 }, { d: 'M', v: 99.97 }, { d: 'J', v: 99.99 }] },
    ],
    getAlerts: () => [
      { color: C.alert, text: 'Wi-Fi stades — 5 tentatives scan détectées, neutralisées' },
      { color: C.success, text: 'Réseau TOC — 100% uptime, aucune intrusion' },
    ],
  },

  'medical-ops': {
    accent: C.success,
    tableTitle: 'RESSOURCES MÉDICALES & INCIDENTS',
    scanLabel: 'SCAN MÉDICAL',
    commPartners: ['security', 'stadium-ops', 'player-intelligence', 'crisis-management'],
    tableColumns: [
      { key: 'site', label: 'SITE' }, { key: 'teams', label: 'ÉQUIPES', mono: true },
      { key: 'beds', label: 'LITS', mono: true }, { key: 'incidents', label: 'INCIDENTS' }, { key: 'status', label: 'STATUT' },
    ],
    getRows: () => [
      { site: 'AT&T Stadium — Infirmerie', teams: '4', beds: '12', incidents: '2 mineurs', status: '● Opérationnel' },
      { site: 'Hôpital Dallas Medical', teams: '8', beds: '48', incidents: 'Standby', status: '● Opérationnel' },
      { site: 'MetLife — Infirmerie', teams: '4', beds: '10', incidents: '0', status: '● Opérationnel' },
      { site: 'SoFi Stadium — Infirmerie', teams: '3', beds: '8', incidents: '1 mineur', status: '● Opérationnel' },
      { site: 'Estadio Azteca — Infirmerie', teams: '4', beds: '12', incidents: '0', status: '● Opérationnel' },
    ],
    getKpis: ctx => [
      statusKpi(ctx),
      { label: 'Équipes médicales', value: '64', sub: '16 stades', color: C.primary },
      { label: 'Incidents mineurs', value: '3', sub: 'session', color: C.alert },
      { label: 'Urgences', value: '0', sub: 'actives', color: C.success },
      { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: `${recvCount(ctx)} reçus`, color: C.gold },
      { label: 'Temps réponse', value: '2.8 min', sub: 'moyenne terrain', color: C.success },
      { label: 'Protocoles FIFA', value: '100%', sub: 'conformes', color: C.success },
    ],
    getCharts: () => [
      { title: 'INCIDENTS PAR STADE', type: 'bar-h', categoryKey: 'name', dataKey: 'n',
        data: [{ name: 'AT&T', n: 2 }, { name: 'SoFi', n: 1 }, { name: 'MetLife', n: 0 }] },
      { title: 'CHARGE RESSOURCES', type: 'line', categoryKey: 'h', dataKey: 'v',
        data: [{ h: '12h', v: 20 }, { h: '14h', v: 35 }, { h: '16h', v: 55 }, { h: '18h', v: 48 }] },
    ],
    getAlerts: ctx => [
      { color: C.alert, text: 'AT&T Stadium — 2 incidents mineurs spectateurs, prise en charge OK' },
      { color: C.primary, text: ctx.agent.lastMessage?.slice(0, 90) ?? 'Protocoles médicaux FIFA actifs' },
    ],
  },

  'crisis-management': {
    accent: C.critical,
    tableTitle: 'PLANS DE CONTINGENCE & ESCALADES',
    scanLabel: 'ACTIVER PROTOCOLE',
    commPartners: ['executive-director', 'weather-intel', 'security', 'stadium-ops', 'transport'],
    tableColumns: [
      { key: 'plan', label: 'PLAN' }, { key: 'trigger', label: 'DÉCLENCHEUR' },
      { key: 'level', label: 'NIV.', mono: true }, { key: 'agents', label: 'AGENTS' }, { key: 'status', label: 'STATUT' },
    ],
    getRows: ({ incidents, agents }) => {
      const active = incidents.filter(i => i.status === 'ACTIVE');
      const rows: DashboardRow[] = active.map(inc => ({
        plan: inc.id.toUpperCase(),
        trigger: inc.type,
        level: inc.level,
        agents: inc.agentsInvolved.length,
        status: '● ACTIF',
      }));
      if (!rows.length) {
        rows.push(
          { plan: 'STORM-RESPONSE-2026', trigger: 'Orage / Foudre', level: '3', agents: '6', status: 'Standby' },
          { plan: 'CROWD-SAFETY-ALPHA', trigger: 'Saturation foule', level: '4', agents: '4', status: 'Standby' },
          { plan: 'TRANSPORT-FAILOVER', trigger: 'Retard navettes', level: '2', agents: '3', status: 'Standby' },
        );
      }
      return rows;
    },
    getKpis: ctx => [
      statusKpi(ctx),
      { label: 'Incidents actifs', value: String(ctx.incidents.filter(i => i.status === 'ACTIVE').length), sub: 'en cours', color: C.critical },
      { label: 'Plans standby', value: '8', sub: 'contingence', color: C.alert },
      { label: 'Agents mobilisés', value: String(ctx.agents.filter(a => a.status !== 'IDLE').length), sub: 'réseau', color: C.primary },
      { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: `${sentCount(ctx)} ordres`, color: C.gold },
      { label: 'Temps réponse', value: '6 min', sub: 'activation plan', color: C.success },
      { label: 'Niveau max', value: String(Math.max(0, ...ctx.incidents.map(i => i.level))), sub: 'échelle 1-5', color: C.critical },
    ],
    getCharts: ctx => [
      { title: 'RISQUE COMPOSÉ', type: 'bar-h', categoryKey: 'name', dataKey: 'v',
        data: Object.entries(calculateRiskScore(ctx).breakdown).map(([k, v]) => ({ name: k, v })) },
      { title: 'ESCALADES 24H', type: 'line', categoryKey: 'h', dataKey: 'v',
        data: [{ h: '00h', v: 0 }, { h: '08h', v: 1 }, { h: '12h', v: 2 }, { h: '16h', v: 3 }, { h: '20h', v: 2 }] },
    ],
    getAlerts: ctx => [
      { color: C.critical, text: ctx.incidents.find(i => i.status === 'ACTIVE')?.type ?? 'Protocole storm response en standby — Dallas' },
      { color: C.alert, text: `${ctx.agents.filter(a => a.status === 'ALERT' || a.status === 'CRITICAL').length} agents en alerte dans le réseau` },
    ],
  },

  'executive-report': {
    accent: C.primary,
    tableTitle: 'RAPPORTS & SYNTHÈSES',
    scanLabel: 'GÉNÉRER RAPPORT',
    commPartners: ['executive-director', 'analytics', 'crisis-management'],
    tableColumns: [
      { key: 'report', label: 'RAPPORT' }, { key: 'type', label: 'TYPE' },
      { key: 'pages', label: 'PAGES', mono: true }, { key: 'status', label: 'STATUT' }, { key: 'date', label: 'DATE' },
    ],
    getRows: ({ incidents }) => [
      { report: 'INC-WEATHER-2026-FINAL', type: 'Incident', pages: '12', status: incidents.length ? '● Prêt' : 'Draft', date: 'Aujourd\'hui' },
      { report: 'OPS-DAILY-WC2026-D18', type: 'Opérationnel', pages: '8', status: '● Publié', date: 'Aujourd\'hui' },
      { report: 'SECURITY-WEEKLY-S24', type: 'Sécurité', pages: '24', status: '● Publié', date: 'Hier' },
      { report: 'SPONSOR-ROI-Q2', type: 'Marketing', pages: '16', status: 'En révision', date: 'Hier' },
      { report: 'MEDICAL-SUMMARY-MATCH', type: 'Médical', pages: '4', status: '● Publié', date: 'Aujourd\'hui' },
    ],
    getKpis: ctx => [
      statusKpi(ctx),
      { label: 'Rapports générés', value: String(Math.max(1, sentCount(ctx))), sub: 'session', color: C.primary },
      { label: 'En attente', value: '2', sub: 'validation ED', color: C.alert },
      { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: `${recvCount(ctx)} sources`, color: C.gold },
      { label: 'Incidents couverts', value: String(ctx.incidents.length), sub: 'documentés', color: C.critical },
      { label: 'Format', value: 'PDF', sub: 'FIFA executive', color: C.success },
      { label: 'Délai moyen', value: '4 min', sub: 'génération', color: C.success },
    ],
    getCharts: () => [
      { title: 'RAPPORTS PAR TYPE', type: 'pie', dataKey: 'value', data: [
        { name: 'Incident', value: 35, fill: C.critical }, { name: 'Ops', value: 30, fill: C.primary },
        { name: 'Sécurité', value: 20, fill: C.alert }, { name: 'Autres', value: 15, fill: C.muted },
      ] },
      { title: 'PRODUCTION / SEMAINE', type: 'line', categoryKey: 'w', dataKey: 'v',
        data: [{ w: 'S1', v: 4 }, { w: 'S2', v: 8 }, { w: 'S3', v: 12 }, { w: 'S4', v: 18 }] },
    ],
    getAlerts: ctx => [
      { color: C.primary, text: ctx.agent.lastMessage?.slice(0, 90) ?? 'Rapport exécutif prêt pour export PDF' },
      { color: C.success, text: 'Template FIFA senior management — conforme' },
    ],
  },

  'player-intelligence': {
    accent: C.gold,
    tableTitle: 'BUTS & CARTONS — FIL LIVE FOTMOB',
    scanLabel: 'SCAN JOUEURS MATCH',
    commPartners: ['competition-ops', 'medical-ops', 'fan-engagement', 'executive-director'],
    tableColumns: [
      { key: 'player', label: 'JOUEUR' },
      { key: 'team', label: 'ÉQUIPE' },
      { key: 'action', label: 'ACTION' },
      { key: 'min', label: 'MIN', mono: true },
      { key: 'impact', label: 'STATUT' },
    ],
    getRows: ctx => playerIntelRows(ctx),
    getKpis: ctx => {
      const goals = countEventsByCategory(ctx, 'BUT');
      const cards = countEventsByCategory(ctx, 'CARTON');
      const live = ctx.activeMatch?.minute != null;
      return [
        statusKpi(ctx),
        { label: 'Buts live', value: String(goals), sub: matchLabel(ctx), color: C.success },
        { label: 'Cartons', value: String(cards), sub: cardSummary(ctx), color: C.alert },
        { label: 'Source', value: ctx.matchEventsSource === 'live' ? 'FotMob ●' : 'FotMob', sub: live ? 'temps réel' : 'archivé', color: C.gold },
        { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: `${recvCount(ctx)} reçus`, color: C.primary },
        { label: 'Match', value: ctx.activeMatch ? `${ctx.activeMatch.score.home}-${ctx.activeMatch.score.away}` : '—', sub: ctx.activeMatch?.stage ?? '—', color: C.text },
        { label: 'Incidents', value: String(incidentCount(ctx)), sub: 'joueurs', color: C.critical },
      ];
    },
    getCharts: ctx => [eventsChartByType(ctx), intensityChartFromEvents(ctx)],
    getAlerts: ctx => {
      const last = [...(ctx.matchEvents ?? [])].reverse().find(e => e.category === 'BUT' || e.category === 'CARTON');
      return [
        last
          ? { color: last.category === 'BUT' ? C.success : C.alert, text: `${last.minute} ${last.label} (${last.team})` }
          : { color: C.muted, text: ctx.activeMatch?.minute != null ? 'Polling FotMob — fil joueurs actif' : 'Aucun match live sélectionné' },
        { color: C.primary, text: ctx.agent.lastMessage?.slice(0, 90) ?? 'Surveillance performances match' },
      ];
    },
  },

  'analytics': {
    accent: C.primary,
    tableTitle: 'SCORING RISQUE & PRÉDICTIONS',
    scanLabel: 'RECALCULER RISQUE',
    commPartners: ['executive-director', 'crisis-management', 'executive-report', 'weather-intel'],
    tableColumns: [
      { key: 'factor', label: 'FACTEUR' }, { key: 'score', label: 'SCORE', mono: true },
      { key: 'weight', label: 'POIDS' }, { key: 'trend', label: 'TENDANCE' }, { key: 'level', label: 'NIV.' },
    ],
    getRows: ctx => {
      const b = calculateRiskScore(ctx).breakdown;
      return [
        { factor: 'Météo', score: b.weather, weight: '30%', trend: b.weather > 50 ? '↑' : '→', level: b.weather > 60 ? 'ÉLEVÉ' : 'Modéré' },
        { factor: 'Sécurité', score: b.security, weight: '25%', trend: '→', level: 'Modéré' },
        { factor: 'Transport', score: b.transport, weight: '15%', trend: '↑', level: 'Faible' },
        { factor: 'Cyber', score: b.cyber, weight: '15%', trend: '→', level: 'Faible' },
        { factor: 'Médical', score: b.medical, weight: '15%', trend: '→', level: 'Faible' },
      ];
    },
    getKpis: ctx => {
      const risk = calculateRiskScore(ctx);
      return [
        statusKpi(ctx),
        { label: 'Score risque', value: String(risk.score), sub: risk.level, color: risk.score > 75 ? C.critical : risk.score > 50 ? C.alert : C.success },
        { label: 'Incidents actifs', value: String(ctx.incidents.filter(i => i.status === 'ACTIVE').length), sub: 'impact score', color: C.critical },
        { label: 'Agents alerte', value: String(ctx.agents.filter(a => a.status === 'ALERT' || a.status === 'CRITICAL').length), sub: 'contributions', color: C.alert },
        { label: 'Msgs Band', value: String(msgsFor(ctx).length), sub: 'data points', color: C.primary },
        { label: 'Précision modèle', value: '94.8%', sub: 'backtest WC', color: C.gold },
        { label: 'Prédictions', value: '847', sub: '24h', color: C.text },
      ];
    },
    getCharts: ctx => {
      const b = calculateRiskScore(ctx).breakdown;
      return [
        { title: 'RISQUE PAR FACTEUR', type: 'bar-h', categoryKey: 'name', dataKey: 'v',
          data: Object.entries(b).map(([k, v]) => ({ name: k, v })) },
        { title: 'SCORE GLOBAL 24H', type: 'line', categoryKey: 'h', dataKey: 'v',
          data: [{ h: '00h', v: 22 }, { h: '06h', v: 28 }, { h: '12h', v: 45 }, { h: '18h', v: calculateRiskScore(ctx).score }] },
      ];
    },
    getAlerts: ctx => {
      const risk = calculateRiskScore(ctx);
      return [
        { color: risk.score > 50 ? C.critical : C.alert, text: `Score risque global: ${risk.score}/100 — niveau ${risk.level}` },
        { color: C.primary, text: ctx.agent.lastMessage?.slice(0, 90) ?? 'Modèle prédictif opérationnel' },
      ];
    },
  },
};

export function getAgentDashboardConfig(agentId: string): AgentDashboardConfig | null {
  return CONFIGS[agentId] ?? null;
}

export function getDefaultDashboardConfig(agentId: string, agentName: string): AgentDashboardConfig {
  return CONFIGS[agentId] ?? {
    accent: C.primary,
    tableTitle: 'SURVEILLANCE OPÉRATIONNELLE',
    scanLabel: 'LANCER ANALYSE',
    commPartners: ['executive-director'],
    tableColumns: [{ key: 'item', label: 'ÉLÉMENT' }, { key: 'status', label: 'STATUT' }],
    getRows: () => [{ item: agentName, status: 'Veille' }],
    getKpis: ctx => [statusKpi(ctx), { label: 'Msgs', value: String(msgsFor(ctx).length), sub: 'Band', color: C.primary }],
    getCharts: () => [],
    getAlerts: ctx => [{ color: C.primary, text: ctx.agent.lastMessage ?? 'Agent en veille' }],
  };
}
