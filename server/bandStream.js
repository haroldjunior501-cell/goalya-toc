/**
 * Relay multi-agents Band WebSocket → SSE (hackathon : ≥3 agents).
 */
const WebSocket = require('ws');

const BAND_WS = 'wss://app.band.ai/api/v1/socket/websocket';

class BandStreamHub {
  constructor(apiKey, chatId, agentId, slug) {
    this.apiKey = apiKey;
    this.chatId = chatId;
    this.agentId = agentId;
    this.slug = slug;
    /** @type {Set<(data: object) => void>} */
    this.listeners = new Set();
    this.ws = null;
    this.ref = 1;
    this.joinRef = '1';
    this.heartbeat = null;
    this.reconnectTimer = null;
    this.joinedTopics = new Set();
  }

  onMessage(listener) {
    this.listeners.add(listener);
    if (!this.ws) this.connect();
    return () => this.listeners.delete(listener);
  }

  teardown() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.heartbeat) {
      clearInterval(this.heartbeat);
      this.heartbeat = null;
    }
    if (this.ws) {
      this.ws.removeAllListeners();
      this.ws.close();
      this.ws = null;
    }
    this.joinedTopics.clear();
    this.listeners.clear();
  }

  connect() {
    if (!this.apiKey || !this.chatId) return;

    const url = `${BAND_WS}?api_key=${encodeURIComponent(this.apiKey)}&vsn=2.0.0`;
    this.ws = new WebSocket(url);

    this.ws.on('open', () => {
      console.info(`[Band WS:${this.slug}] connecté — chat ${this.chatId}`);
      this.joinTopic(`chat_room:${this.chatId}`);
      if (this.agentId) {
        this.joinTopic(`agent_rooms:${this.agentId}`);
      }
      this.heartbeat = setInterval(() => {
        this.sendEnvelope(null, 'phoenix', 'heartbeat', {});
      }, 25000);
    });

    this.ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        this.handlePhoenixMessage(msg);
      } catch {
        /* ignore */
      }
    });

    this.ws.on('error', (err) => {
      console.warn(`[Band WS:${this.slug}]`, err.message);
    });

    this.ws.on('close', () => {
      if (this.heartbeat) {
        clearInterval(this.heartbeat);
        this.heartbeat = null;
      }
      this.ws = null;
      this.joinedTopics.clear();
      if (this.listeners.size > 0 && !this.reconnectTimer) {
        this.reconnectTimer = setTimeout(() => {
          this.reconnectTimer = null;
          this.connect();
        }, 4000);
      }
    });
  }

  joinTopic(topic) {
    if (this.joinedTopics.has(topic)) return;
    this.sendEnvelope(topic, 'phx_join', {});
    this.joinedTopics.add(topic);
  }

  sendEnvelope(topic, event, payload) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const ref = String(this.ref++);
    const envelope =
      topic === null
        ? [null, ref, 'phoenix', event, payload]
        : [this.joinRef, ref, topic, event, payload];
    this.ws.send(JSON.stringify(envelope));
  }

  handlePhoenixMessage(raw) {
    if (!Array.isArray(raw) || raw.length < 5) return;
    const [, , topic, event, payload] = raw;

    if (event === 'phx_reply') {
      if (payload?.status === 'error') {
        console.warn(`[Band WS:${this.slug}] join error:`, topic, payload?.response);
      }
      return;
    }

    const relayEvents = new Set([
      'message_created',
      'message_updated',
      'event_created',
      'event_updated',
    ]);

    if (relayEvents.has(event)) {
      const data = { type: event, topic, bandAgent: this.slug, payload: payload ?? {} };
      for (const listener of this.listeners) listener(data);
    }
  }
}

class MultiBandStreamHub {
  constructor(agents, chatId) {
    this.chatId = chatId;
    this.agents = agents;
    /** @type {Set<import('http').ServerResponse>} */
    this.clients = new Set();
    /** @type {BandStreamHub[]} */
    this.hubs = agents.map(
      (a) => new BandStreamHub(a.apiKey, chatId, a.agentId, a.slug)
    );
    this.unsubs = this.hubs.map((hub) =>
      hub.onMessage((data) => this.broadcast(data))
    );
  }

  addClient(res) {
    this.clients.add(res);
    res.on('close', () => {
      this.clients.delete(res);
      if (this.clients.size === 0) this.teardown();
    });
  }

  teardown() {
    for (const off of this.unsubs) off();
    this.unsubs = [];
    for (const hub of this.hubs) hub.teardown();
    this.hubs = [];
    this.clients.clear();
  }

  broadcast(data) {
    const line = `data: ${JSON.stringify(data)}\n\n`;
    for (const client of this.clients) {
      try {
        client.write(line);
      } catch {
        this.clients.delete(client);
      }
    }
  }
}

/** @type {MultiBandStreamHub | null} */
let multiHub = null;

function getMultiBandStream(agents, chatId) {
  const sig = `${chatId}:${agents.map((a) => a.slug).join('|')}`;
  if (!multiHub || multiHub.sig !== sig) {
    if (multiHub) multiHub.teardown();
    multiHub = new MultiBandStreamHub(agents, chatId);
    multiHub.sig = sig;
  }
  return multiHub;
}

/**
 * @param {import('express').Express} app
 * @param {() => { agents: { slug: string; apiKey: string; agentId: string }[]; chatId: string | null }} getConfig
 */
function mountBandStream(app, getConfig) {
  app.get('/api/band/stream', (req, res) => {
    const { agents, chatId } = getConfig();
    const roomId = String(req.query.chatId ?? chatId ?? '').trim();

    if (!agents.length) {
      res.status(503).json({ error: 'No Band agent keys configured' });
      return;
    }
    if (!roomId) {
      res.status(400).json({ error: 'REACT_APP_BAND_CHAT_ID required' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    const stream = getMultiBandStream(agents, roomId);
    stream.addClient(res);
    res.write(
      `data: ${JSON.stringify({ type: 'connected', chatId: roomId, agents: agents.map((a) => a.slug) })}\n\n`
    );

    req.on('close', () => res.end());
  });
}

module.exports = { mountBandStream };
