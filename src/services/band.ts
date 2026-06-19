import type { BandMessageType } from '../types';
import { useTOCStore } from '../store/tocStore';
import {
  type BandParticipant,
  BRIDGE_AGENT_SLUG,
  CORE_BAND_AGENTS,
  bandAgentIdFromEnv,
  bridgeAgentIdFromEnv,
  formatBandMessageBody,
  isCoreBandAgent,
  mentionIdFromEnv,
  resolveBandMentionTarget,
  resolveBandSenderSlug,
  type BandApiSlug,
  type CoreBandAgent,
} from '../constants/bandAgents';

/** Proxy dev/prod → app.band.ai/api/v1/agent */
const BAND_API = process.env.REACT_APP_BAND_PROXY_URL ?? '/api/band';

export interface BandRoomMessage {
  id: string;
  from: string;
  to: string;
  content: string;
  type: BandMessageType;
  timestamp: number;
}

type RoomCallback = (message: BandRoomMessage) => void;

const roomSubscriptions = new Map<string, RoomCallback[]>();
const mockRoomMessages = new Map<string, BandRoomMessage[]>();

let bandInitialized = false;
let bandLive = false;
let bridgeLive = false;
let bandReceiving = false;
let chatId: string | null = null;
let participants = new Map<string, BandParticipant>();
let ownerParticipant: BandParticipant | null = null;
let bridgeParticipant: BandParticipant | null = null;
let bandAgentsLive = new Set<CoreBandAgent>();
const bandAgentParticipants = new Map<CoreBandAgent, BandParticipant>();
let eventSource: EventSource | null = null;
const seenInboundIds = new Set<string>();
const recentOutbound = new Map<string, number>();

function isMockMode(): boolean {
  return process.env.REACT_APP_BAND_MOCK_MODE === 'true';
}

function resolveEnvChatId(): string | null {
  return process.env.REACT_APP_BAND_CHAT_ID?.trim() || null;
}

function unwrapData<T extends Record<string, unknown>>(payload: T): T {
  const nested = payload.data;
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    return nested as T;
  }
  return payload;
}

async function bandFetch(
  path: string,
  init?: RequestInit,
  senderSlug?: BandApiSlug | null
): Promise<Response> {
  const slug = senderSlug ?? null;
  return fetch(`${BAND_API}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(slug ? { 'X-Band-Agent-Slug': slug } : {}),
      ...(init?.headers ?? {}),
    },
  });
}

function adminSlug(): BandApiSlug {
  return bridgeLive ? BRIDGE_AGENT_SLUG : 'executive-director';
}

function normalizeHandle(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function loadParticipants(roomId: string, asSlug: BandApiSlug): Promise<void> {
  const res = await bandFetch(`/chats/${roomId}/participants`, undefined, asSlug);
  if (!res.ok) {
    console.warn('[Band] Impossible de charger les participants:', res.status);
    return;
  }
  const raw = await res.json();
  const list: unknown[] = raw.data ?? raw.participants ?? (Array.isArray(raw) ? raw : []);
  participants = new Map();
  for (const item of list) {
    const p = item as Record<string, unknown>;
    const id = String(p.id ?? p.agent_id ?? p.user_id ?? '');
    if (!id) continue;
    const handle = String(p.handle ?? p.username ?? p.name ?? id);
    const name = String(p.name ?? p.display_name ?? handle);
    const participant: BandParticipant = { id, name, handle };
    participants.set(id, participant);
    participants.set(normalizeHandle(handle), participant);
    for (const slug of CORE_BAND_AGENTS) {
      const envId = bandAgentIdFromEnv(slug) ?? mentionIdFromEnv(slug);
      if (envId && envId === id) {
        bandAgentParticipants.set(slug, { ...participant, slug });
        participants.set(slug, { ...participant, slug });
      }
    }
    const bridgeId = bridgeAgentIdFromEnv();
    if (bridgeId && bridgeId === id) {
      bridgeParticipant = { ...participant, slug: BRIDGE_AGENT_SLUG };
      participants.set(BRIDGE_AGENT_SLUG, bridgeParticipant);
    }
  }
}

async function ensureBandAgentInChat(
  roomId: string,
  agentUuid: string,
  asSlug: BandApiSlug
): Promise<void> {
  if (!agentUuid || participants.has(agentUuid)) return;

  const res = await bandFetch(`/chats/${roomId}/participants`, {
    method: 'POST',
    body: JSON.stringify({ participant: { participant_id: agentUuid } }),
  }, asSlug);

  if (res.ok) {
    console.info(`[Band] Agent ${asSlug} ajouté à la salle`);
  } else {
    console.warn(`[Band] Ajout agent ${asSlug}:`, res.status, (await res.text()).slice(0, 100));
  }
}

async function ensureOwnerInChat(roomId: string, ownerUuid: string, asSlug: BandApiSlug): Promise<void> {
  if (!ownerUuid) return;
  if (participants.has(ownerUuid)) {
    ownerParticipant = participants.get(ownerUuid) ?? null;
    return;
  }

  const res = await bandFetch(`/chats/${roomId}/participants`, {
    method: 'POST',
    body: JSON.stringify({
      participant: { participant_id: ownerUuid },
    }),
  }, asSlug);

  if (res.ok) {
    const raw = await res.json();
    const p = unwrapData(raw as Record<string, unknown>);
    ownerParticipant = {
      id: String(p.id ?? ownerUuid),
      name: String(p.name ?? 'Owner'),
      handle: String(p.handle ?? ownerUuid),
    };
    participants.set(ownerParticipant.id, ownerParticipant);
    console.info('[Band] Propriétaire ajouté à la salle — visible sur app.band.ai/Chats');
    return;
  }

  console.warn('[Band] Ajout propriétaire échoué:', res.status, (await res.text()).slice(0, 120));
}

async function ensureChatRoom(asSlug: BandApiSlug): Promise<string | null> {
  chatId = resolveEnvChatId() ?? chatId;
  if (chatId) return chatId;

  const res = await bandFetch('/chats', {
    method: 'POST',
    body: JSON.stringify({ chat: { title: 'GOALYA TOC — World Cup 2026' } }),
  }, asSlug);

  if (!res.ok) {
    console.warn('[Band] Création chat échouée:', res.status, await res.text());
    return null;
  }

  const raw = await res.json();
  const data = unwrapData(raw as Record<string, unknown>);
  const id = String(data.id ?? '');
  if (id) {
    chatId = id;
    console.info(`[Band] Chat créé: ${id} — ajoutez REACT_APP_BAND_CHAT_ID=${id} dans .env`);
  }
  return chatId;
}

function bandMessageTypeFromEvent(eventType: string, metadata?: Record<string, unknown>): BandMessageType {
  const metaType = metadata?.type as BandMessageType | undefined;
  if (metaType) return metaType;
  if (eventType === 'error') return 'CRITICAL';
  if (eventType === 'task') return 'ALERT';
  return 'INFO';
}

function parseRouteContent(content: string): { from: string; to: string; text: string } | null {
  const cleaned = content.replace(/^@[\w.-]+\s+/, '').trim();
  const match = cleaned.match(/^\[([^\]]+?)\s*→\s*([^\]]+?)\]\s*([\s\S]*)$/);
  if (!match) return null;
  return { from: match[1].trim(), to: match[2].trim(), text: match[3].trim() };
}

function shouldSkipInbound(from: string, to: string, text: string, id: string): boolean {
  if (id && seenInboundIds.has(id)) return true;
  if (id) seenInboundIds.add(id);

  const fingerprint = `${from}|${to}|${text}`;
  const sentAt = recentOutbound.get(fingerprint);
  if (sentAt && Date.now() - sentAt < 15000) return true;

  return false;
}

function ingestInboundPayload(rawPayload: Record<string, unknown>, frameType: string): void {
  const payload = (rawPayload.event ?? rawPayload.message ?? rawPayload) as Record<string, unknown>;
  const id = String(payload.id ?? payload.message_id ?? payload.event_id ?? '');
  const rawContent = String(
    payload.content ?? payload.body ?? payload.text ?? payload.message ?? ''
  ).trim();
  if (!rawContent) return;

  const metadata = payload.metadata as Record<string, unknown> | undefined;
  let from = String(metadata?.from ?? '').trim();
  let to = String(metadata?.to ?? '').trim();
  let text = rawContent;
  let type = bandMessageTypeFromEvent(String(payload.message_type ?? frameType), metadata);

  const route = parseRouteContent(rawContent);
  if (route) {
    from = route.from;
    to = route.to;
    text = route.text;
    if (metadata?.type) type = metadata.type as BandMessageType;
  } else if (!from) {
    from = String(payload.sender_handle ?? payload.author_handle ?? 'band-user');
    to = 'ALL';
  }

  if (!text || shouldSkipInbound(from, to, text, id)) return;

  const message: BandRoomMessage = {
    id: id || `band-in-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    from,
    to,
    content: text,
    type,
    timestamp: Date.now(),
  };

  notifySubscribers(BAND_ROOMS.GLOBAL, message);
  useTOCStore.getState().addBandMessage({
    from: message.from,
    to: message.to,
    content: message.content,
    type: message.type,
  });
  console.info('[Band] ← reçu:', message.from, '→', message.to);
}

export function startBandReceive(force = false): void {
  if (isMockMode() || !bandLive || !chatId) return;
  if (eventSource && !force) {
    bandReceiving = true;
    return;
  }

  stopBandReceive();

  const url = `/api/band/stream?chatId=${encodeURIComponent(chatId)}`;
  eventSource = new EventSource(url);

  eventSource.onopen = () => {
    bandReceiving = true;
    console.info('[Band] Écoute WebSocket active (SSE relay)');
  };

  eventSource.onmessage = (ev) => {
    try {
      const data = JSON.parse(ev.data) as { type?: string; payload?: Record<string, unknown> };
      if (data.type === 'connected' || !data.payload) return;
      ingestInboundPayload(data.payload, data.type ?? 'message_created');
    } catch {
      /* ignore */
    }
  };

  eventSource.onerror = () => {
    bandReceiving = false;
    console.warn('[Band] Flux SSE interrompu — reconnexion automatique EventSource');
  };
}

export function stopBandReceive(): void {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
  bandReceiving = false;
}

function trackOutbound(from: string, to: string, content: string): void {
  recentOutbound.set(`${from}|${to}|${content}`, Date.now());
  if (recentOutbound.size > 200) {
    const cutoff = Date.now() - 60000;
    for (const [key, ts] of Array.from(recentOutbound.entries())) {
      if (ts < cutoff) recentOutbound.delete(key);
    }
  }
}

function bandMessageTypeToEvent(type: BandMessageType): string {
  if (type === 'CRITICAL') return 'error';
  if (type === 'ALERT') return 'task';
  if (type === 'DECISION') return 'task';
  return 'thought';
}

async function postBandEvent(
  roomId: string,
  from: string,
  to: string,
  content: string,
  type: BandMessageType,
  senderSlug: BandApiSlug
): Promise<boolean> {
  const res = await bandFetch(`/chats/${roomId}/events`, {
    method: 'POST',
    body: JSON.stringify({
      event: {
        content: to === 'ALL' ? content : `[${from} → ${to}] ${content}`,
        message_type: bandMessageTypeToEvent(type),
        metadata: { from, to, type, source: 'goalya-toc', bandGateway: senderSlug, relay: from !== senderSlug },
      },
    }),
  }, senderSlug);

  if (!res.ok) {
    console.warn('[Band] POST event failed:', res.status, (await res.text()).slice(0, 160));
    return false;
  }
  return true;
}

async function postBandMessageWithMention(
  roomId: string,
  recipient: BandParticipant,
  content: string,
  senderSlug: BandApiSlug
): Promise<string | null> {
  const body = {
    message: {
      content: `@${recipient.handle} ${content}`,
      mentions: [{ id: recipient.id, name: recipient.name, handle: recipient.handle }],
    },
  };

  const res = await bandFetch(`/chats/${roomId}/messages`, {
    method: 'POST',
    body: JSON.stringify(body),
  }, senderSlug);

  if (!res.ok) {
    console.warn('[Band] POST message failed:', res.status, (await res.text()).slice(0, 160));
    return null;
  }

  const raw = await res.json();
  const data = unwrapData(raw as Record<string, unknown>);
  return String(data.id ?? raw.message?.id ?? `band-${Date.now()}`);
}

async function resolveOwnerParticipant(ownerUuid: string, asSlug: BandApiSlug): Promise<void> {
  if (!ownerUuid) return;

  if (participants.has(ownerUuid)) {
    ownerParticipant = participants.get(ownerUuid) ?? null;
    if (ownerParticipant) return;
  }

  try {
    const res = await bandFetch('/peers', undefined, asSlug);
    if (!res.ok) return;
    const raw = await res.json();
    const list: unknown[] = raw.data ?? [];
    for (const item of list) {
      const p = item as Record<string, unknown>;
      const id = String(p.id ?? '');
      if (id !== ownerUuid) continue;
      ownerParticipant = {
        id,
        name: String(p.name ?? 'Owner'),
        handle: String(p.handle ?? id),
      };
      participants.set(id, ownerParticipant);
      return;
    }
  } catch {
    /* ignore */
  }
}

function resolveRecipientParticipant(from: string, to: string): BandParticipant | null {
  const target = resolveBandMentionTarget(from, to);
  if (target === 'owner') return ownerParticipant;
  if (isCoreBandAgent(target)) {
    return bandAgentParticipants.get(target) ?? participants.get(target) ?? null;
  }
  return ownerParticipant;
}

async function publishToBand(
  from: string,
  to: string,
  content: string,
  type: BandMessageType
): Promise<void> {
  if (!chatId) return;

  const gateway = resolveBandSenderSlug(from);
  if (!gateway) {
    console.warn(`[Band] ${from} → ${to} — département inconnu, message local uniquement`);
    return;
  }

  const recipient = resolveRecipientParticipant(from, to);
  const body = formatBandMessageBody(from, to, content);

  if (recipient) {
    await postBandMessageWithMention(chatId, recipient, body, gateway);
  }

  await postBandEvent(chatId, from, to, content, type, gateway);
}

/** External Agent — fil humain @owner + events (fonction d’origine) */
async function publishViaBridge(
  from: string,
  to: string,
  content: string,
  type: BandMessageType
): Promise<void> {
  if (!chatId || !bridgeLive || !ownerParticipant) return;

  const body = `@${ownerParticipant.handle} [${from} → ${to}] ${content}`;
  await bandFetch(`/chats/${chatId}/messages`, {
    method: 'POST',
    body: JSON.stringify({
      message: {
        content: body,
        mentions: [{
          id: ownerParticipant.id,
          name: ownerParticipant.name,
          handle: ownerParticipant.handle,
        }],
      },
    }),
  }, BRIDGE_AGENT_SLUG);

  await postBandEvent(chatId, from, to, content, type, BRIDGE_AGENT_SLUG);
}

export async function initBand(force = false): Promise<boolean> {
  if (bandInitialized && !force) return bandLive || isMockMode();

  if (force) {
    bandInitialized = false;
    bandLive = false;
  }

  bandInitialized = true;
  chatId = resolveEnvChatId();

  if (isMockMode()) {
    console.warn('[Band] Mock mode — REACT_APP_BAND_MOCK_MODE=true');
    return true;
  }

  try {
    bandAgentsLive = new Set();
    bandAgentParticipants.clear();
    bridgeLive = false;
    bridgeParticipant = null;

    const bridgeRes = await bandFetch('/me', undefined, BRIDGE_AGENT_SLUG);
    if (bridgeRes.ok) {
      const bridgeRaw = await bridgeRes.json();
      const bridgeMe = unwrapData(bridgeRaw as Record<string, unknown>);
      const bridgeId = String(bridgeMe.id ?? bridgeAgentIdFromEnv() ?? '');
      bridgeLive = true;
      if (bridgeId) {
        bridgeParticipant = {
          id: bridgeId,
          name: String(bridgeMe.name ?? 'External Agent'),
          handle: String(bridgeMe.handle ?? 'external-agent'),
          slug: BRIDGE_AGENT_SLUG,
        };
        participants.set(BRIDGE_AGENT_SLUG, bridgeParticipant);
      }
      console.info('[Band] External Agent (pont):', bridgeMe.name ?? bridgeId);
    } else {
      console.warn('[Band] External Agent — /me échoué (BAND_API_KEY) — fil humain indisponible');
    }

    for (const slug of CORE_BAND_AGENTS) {
      const meRes = await bandFetch('/me', undefined, slug);
      if (!meRes.ok) {
        console.warn(`[Band] Agent ${slug} — /me échoué (clé dédiée manquante?)`, meRes.status);
        continue;
      }
      const meRaw = await meRes.json();
      const me = unwrapData(meRaw as Record<string, unknown>);
      bandAgentsLive.add(slug);
      const id = String(me.id ?? '');
      if (id) {
        bandAgentParticipants.set(slug, {
          id,
          name: String(me.name ?? slug),
          handle: String(me.handle ?? slug),
          slug,
        });
      }
      console.info(`[Band] Agent hackathon: ${slug} (${me.name ?? id})`);
    }

    if (bandAgentsLive.size < 3) {
      console.warn(
        `[Band] Hackathon: ${bandAgentsLive.size}/3 agents dédiés — ajoutez Weather, Crisis, Executive (clés séparées)`
      );
    }

    const setupSlug = adminSlug();
    const roomId = chatId ?? (await ensureChatRoom(setupSlug));
    if (!roomId) {
      bandLive = false;
      return false;
    }
    chatId = roomId;

    let ownerUuid = '';
    if (bridgeLive) {
      const bridgeMe = await bandFetch('/me', undefined, BRIDGE_AGENT_SLUG);
      if (bridgeMe.ok) {
        const raw = await bridgeMe.json();
        ownerUuid = String(unwrapData(raw as Record<string, unknown>).owner_uuid ?? '');
      }
    }
    if (!ownerUuid && bandAgentsLive.has('executive-director')) {
      const execMe = await bandFetch('/me', undefined, 'executive-director');
      if (execMe.ok) {
        const raw = await execMe.json();
        ownerUuid = String(unwrapData(raw as Record<string, unknown>).owner_uuid ?? '');
      }
    }

    await loadParticipants(roomId, setupSlug);

    const idsToAdd = [
      bridgeAgentIdFromEnv(),
      ...CORE_BAND_AGENTS.map(s => bandAgentIdFromEnv(s) ?? bandAgentParticipants.get(s)?.id),
    ].filter(Boolean) as string[];

    for (const agentId of idsToAdd) {
      await ensureBandAgentInChat(roomId, agentId, setupSlug);
    }

    await ensureOwnerInChat(roomId, ownerUuid, setupSlug);
    await loadParticipants(roomId, setupSlug);
    await resolveOwnerParticipant(ownerUuid, setupSlug);

    bandLive = bridgeLive && bandAgentsLive.size >= 3;

    if (!bandLive) {
      console.warn(
        `[Band] Config incomplète — pont: ${bridgeLive}, hackathon: ${bandAgentsLive.size}/3 (4 agents attendus au total)`
      );
      return bridgeLive || bandAgentsLive.size > 0;
    }

    console.info(
      `[Band] Live — 4 agents (1 pont + ${bandAgentsLive.size} hackathon), chat ${roomId}`
    );
    startBandReceive(true);
    return true;
  } catch (err) {
    console.warn('[Band] Init error:', err);
    bandLive = false;
    return false;
  }
}

export async function createRoom(roomId: string): Promise<boolean> {
  if (isMockMode() || !bandLive) {
    if (!mockRoomMessages.has(roomId)) mockRoomMessages.set(roomId, []);
    return true;
  }
  return true;
}

export async function sendMessage(
  room: string,
  from: string,
  to: string,
  content: string,
  type: BandMessageType = 'INFO'
): Promise<BandRoomMessage> {
  const message: BandRoomMessage = {
    id: `band-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    from,
    to,
    content,
    type,
    timestamp: Date.now(),
  };

  const syncStore = () => {
    notifySubscribers(room, message);
    useTOCStore.getState().addBandMessage({
      from: message.from,
      to: message.to,
      content: message.content,
      type: message.type,
    });
  };

  if (isMockMode()) {
    const existing = mockRoomMessages.get(room) ?? [];
    mockRoomMessages.set(room, [...existing, message]);
    syncStore();
    return message;
  }

  if (!bandLive && !bridgeLive && bandAgentsLive.size === 0) {
    await initBand(true);
  }

  if (chatId && (bridgeLive || bandAgentsLive.size > 0)) {
    try {
      trackOutbound(from, to, content);
      if (bandAgentsLive.size > 0) {
        await publishToBand(from, to, content, type);
      }
      await publishViaBridge(from, to, content, type);
    } catch (err) {
      console.warn('[Band] sendMessage error:', err);
    }
  } else if (!chatId) {
    console.warn('[Band] Message local uniquement — Band non connecté (vérifiez .env + npm start)');
  }

  const existing = mockRoomMessages.get(room) ?? [];
  mockRoomMessages.set(room, [...existing, message]);
  syncStore();
  return message;
}

export function subscribeToRoom(roomId: string, callback: RoomCallback): () => void {
  const existing = roomSubscriptions.get(roomId) ?? [];
  roomSubscriptions.set(roomId, [...existing, callback]);
  return () => {
    const current = roomSubscriptions.get(roomId) ?? [];
    roomSubscriptions.set(roomId, current.filter(cb => cb !== callback));
  };
}

export function getRoomMessages(roomId: string): BandRoomMessage[] {
  return mockRoomMessages.get(roomId) ?? [];
}

export function isBandLive(): boolean {
  return bandLive;
}

export function isBandReceiving(): boolean {
  return bandReceiving;
}

export function getBandChatId(): string | null {
  return chatId;
}

export function getBandAgentsLiveCount(): number {
  return bandAgentsLive.size + (bridgeLive ? 1 : 0);
}

export function isBridgeLive(): boolean {
  return bridgeLive;
}

export function isBandHackathonCompliant(): boolean {
  return bandAgentsLive.size >= 3 && bridgeLive;
}

function notifySubscribers(roomId: string, message: BandRoomMessage): void {
  const callbacks = roomSubscriptions.get(roomId) ?? [];
  const globalCallbacks = roomSubscriptions.get('toc-global') ?? [];
  const targets = roomId === 'toc-global' ? callbacks : [...callbacks, ...globalCallbacks];
  targets.forEach(cb => cb(message));
}

export const BAND_ROOMS = {
  GLOBAL: 'toc-global',
  REPORTS: 'toc-reports',
  incidentRoom: (id: string) => `toc-incident-${id}`,
  matchRoom: (matchId: string) => `toc-match-${matchId}`,
} as const;
