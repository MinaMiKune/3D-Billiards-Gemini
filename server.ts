import express from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Persistent Leaderboard Store
interface LeaderboardRecord {
  id: string;
  playerName: string;
  rating: number;
  wins: number;
  losses: number;
  bestRun: number;
  modeBest: string;
  updatedAt: string;
}

const DATA_DIR = path.resolve(__dirname, 'data');
const LEADERBOARD_FILE = path.join(DATA_DIR, 'leaderboard.json');

const SEED_LEADERBOARD: LeaderboardRecord[] = [
  {
    id: 'seed-1',
    playerName: '陈致远 ·大师',
    rating: 1680,
    wins: 24,
    losses: 5,
    bestRun: 7,
    modeBest: '大师 AI',
    updatedAt: '2026-12-10T10:00:00.000Z',
  },
  {
    id: 'seed-2',
    playerName: '林星宇',
    rating: 1540,
    wins: 18,
    losses: 7,
    bestRun: 5,
    modeBest: '局域网对战',
    updatedAt: '2026-12-11T14:20:00.000Z',
  },
  {
    id: 'seed-3',
    playerName: '苏晚晴',
    rating: 1465,
    wins: 14,
    losses: 6,
    bestRun: 4,
    modeBest: '中级 AI',
    updatedAt: '2026-12-12T18:45:00.000Z',
  },
  {
    id: 'seed-4',
    playerName: '周子墨',
    rating: 1380,
    wins: 11,
    losses: 8,
    bestRun: 4,
    modeBest: '中级 AI',
    updatedAt: '2026-12-14T09:15:00.000Z',
  },
  {
    id: 'seed-5',
    playerName: 'KuroCue',
    rating: 1290,
    wins: 7,
    losses: 6,
    bestRun: 3,
    modeBest: '初级 AI',
    updatedAt: '2026-12-15T20:10:00.000Z',
  },
];

function loadLeaderboard(): LeaderboardRecord[] {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(LEADERBOARD_FILE)) {
      fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(SEED_LEADERBOARD, null, 2), 'utf-8');
      return [...SEED_LEADERBOARD];
    }
    const raw = fs.readFileSync(LEADERBOARD_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...SEED_LEADERBOARD];
  } catch {
    return [...SEED_LEADERBOARD];
  }
}

function saveLeaderboard(records: LeaderboardRecord[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(records, null, 2), 'utf-8');
  } catch {
    // Non-fatal in read-only sandboxes
  }
}

let leaderboardCache = loadLeaderboard();

// LAN Multiplayer Rooms
interface RoomPlayer {
  ws: WebSocket;
  name: string;
  role: 'player1' | 'player2';
}

interface LanRoom {
  roomCode: string;
  hostName: string;
  guestName: string | null;
  status: 'waiting' | 'playing';
  turn: 'player1' | 'player2';
  createdAt: number;
  players: {
    player1: RoomPlayer | null;
    player2: RoomPlayer | null;
  };
  latestSnapshot: unknown | null;
}

const rooms = new Map<string, LanRoom>();
const clientRoomMap = new Map<WebSocket, { roomCode: string; role: 'player1' | 'player2' }>();

function generateRoomCode(): string {
  for (let i = 0; i < 40; i++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-4);
}

function getRoomSummaries() {
  const list = [];
  for (const r of rooms.values()) {
    const count = (r.players.player1 ? 1 : 0) + (r.players.player2 ? 1 : 0);
    if (count > 0) {
      list.push({
        roomCode: r.roomCode,
        hostName: r.hostName,
        guestName: r.guestName,
        players: count,
        status: r.status,
        createdAt: r.createdAt,
      });
    }
  }
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

function sendJson(ws: WebSocket | null | undefined, payload: unknown): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoomList(wss: WebSocketServer): void {
  const payload = JSON.stringify({ type: 'rooms_list', rooms: getRoomSummaries() });
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN && !clientRoomMap.has(client)) {
      client.send(payload);
    }
  });
}

function getLocalNetworkUrls(): string[] {
  const urls: string[] = [];
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    const list = ifaces[name] || [];
    for (const info of list) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`http://${info.address}:${PORT}`);
      }
    }
  }
  return urls;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // REST API: LAN Info
  app.get('/api/lan-info', (_req, res) => {
    res.json({
      urls: getLocalNetworkUrls(),
      rooms: getRoomSummaries(),
    });
  });

  // REST API: Leaderboard GET
  app.get('/api/leaderboard', (_req, res) => {
    const sorted = [...leaderboardCache].sort((a, b) => b.rating - a.rating || b.wins - a.wins);
    res.json({ entries: sorted.slice(0, 50) });
  });

  // REST API: Leaderboard POST (Record match result)
  app.post('/api/leaderboard', (req, res) => {
    const body = req.body || {};
    const rawName = String(body.playerName || '球手').trim().slice(0, 20) || '球手';
    const won = Boolean(body.won);
    const bestRun = Math.max(0, Math.min(15, Number(body.bestRun) || 0));
    const modeLabel = String(body.modeLabel || 'AI 对战').slice(0, 20);
    const ratingDelta = Number(body.ratingDelta) || (won ? 24 : -10);

    const existing = leaderboardCache.find(
      (r) => r.playerName.toLowerCase() === rawName.toLowerCase()
    );

    if (existing) {
      existing.rating = Math.max(800, existing.rating + ratingDelta);
      if (won) existing.wins += 1;
      else existing.losses += 1;
      if (bestRun > existing.bestRun) existing.bestRun = bestRun;
      if (won) existing.modeBest = modeLabel;
      existing.updatedAt = new Date().toISOString();
    } else {
      leaderboardCache.push({
        id: `player-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        playerName: rawName,
        rating: Math.max(800, 1200 + ratingDelta),
        wins: won ? 1 : 0,
        losses: won ? 0 : 1,
        bestRun,
        modeBest: modeLabel,
        updatedAt: new Date().toISOString(),
      });
    }

    saveLeaderboard(leaderboardCache);
    const sorted = [...leaderboardCache].sort((a, b) => b.rating - a.rating || b.wins - a.wins);
    res.json({ ok: true, entries: sorted.slice(0, 50) });
  });

  const server = http.createServer(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  wss.on('connection', (ws) => {
    sendJson(ws, { type: 'rooms_list', rooms: getRoomSummaries() });

    const cleanupMember = () => {
      const info = clientRoomMap.get(ws);
      if (!info) return;
      clientRoomMap.delete(ws);
      const room = rooms.get(info.roomCode);
      if (!room) return;

      room.players[info.role] = null;
      const otherRole = info.role === 'player1' ? 'player2' : 'player1';
      const other = room.players[otherRole];
      if (other) {
        sendJson(other.ws, {
          type: 'opponent_left',
          message: '对手已离开房间',
        });
        if (info.role === 'player1') {
          // Promote guest to host if host leaves while waiting
          room.players.player1 = { ...other, role: 'player1' };
          room.players.player2 = null;
          room.hostName = other.name;
          room.guestName = null;
          room.status = 'waiting';
          clientRoomMap.set(other.ws, { roomCode: room.roomCode, role: 'player1' });
          sendJson(other.ws, {
            type: 'role_updated',
            role: 'player1',
            roomCode: room.roomCode,
          });
        } else {
          room.guestName = null;
          room.status = 'waiting';
        }
      } else {
        rooms.delete(info.roomCode);
      }
      broadcastRoomList(wss);
    };

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'list_rooms') {
        sendJson(ws, { type: 'rooms_list', rooms: getRoomSummaries() });
        return;
      }

      if (type === 'create_room') {
        cleanupMember();
        const playerName = String(msg.playerName || '房主').trim().slice(0, 18) || '房主';
        const roomCode = generateRoomCode();
        const room: LanRoom = {
          roomCode,
          hostName: playerName,
          guestName: null,
          status: 'waiting',
          turn: 'player1',
          createdAt: Date.now(),
          players: {
            player1: { ws, name: playerName, role: 'player1' },
            player2: null,
          },
          latestSnapshot: null,
        };
        rooms.set(roomCode, room);
        clientRoomMap.set(ws, { roomCode, role: 'player1' });
        sendJson(ws, {
          type: 'room_created',
          roomCode,
          role: 'player1',
          hostName: playerName,
        });
        broadcastRoomList(wss);
        return;
      }

      if (type === 'join_room') {
        const roomCode = String(msg.roomCode || '').trim();
        const playerName = String(msg.playerName || '挑战者').trim().slice(0, 18) || '挑战者';
        const room = rooms.get(roomCode);
        if (!room) {
          sendJson(ws, { type: 'error', message: `未找到房间 ${roomCode}` });
          return;
        }
        if (room.players.player2) {
          sendJson(ws, { type: 'error', message: `房间 ${roomCode} 已满员` });
          return;
        }
        cleanupMember();
        room.guestName = playerName;
        room.status = 'playing';
        room.turn = 'player1';
        room.players.player2 = { ws, name: playerName, role: 'player2' };
        clientRoomMap.set(ws, { roomCode, role: 'player2' });

        sendJson(room.players.player1?.ws, {
          type: 'room_ready',
          roomCode,
          role: 'player1',
          player1Name: room.hostName,
          player2Name: room.guestName,
        });
        sendJson(room.players.player2.ws, {
          type: 'room_ready',
          roomCode,
          role: 'player2',
          player1Name: room.hostName,
          player2Name: room.guestName,
        });
        broadcastRoomList(wss);
        return;
      }

      if (type === 'leave_room') {
        cleanupMember();
        return;
      }

      const member = clientRoomMap.get(ws);
      if (!member) return;
      const room = rooms.get(member.roomCode);
      if (!room) return;
      const otherRole = member.role === 'player1' ? 'player2' : 'player1';
      const otherWs = room.players[otherRole]?.ws;

      if (type === 'aim_sync') {
        if (room.turn !== member.role) return;
        sendJson(otherWs, {
          type: 'aim_sync',
          angle: msg.angle,
          pullBack: msg.pullBack,
        });
        return;
      }

      if (type === 'cue_move') {
        if (room.turn !== member.role) return;
        sendJson(otherWs, {
          type: 'cue_move',
          x: msg.x,
          z: msg.z,
        });
        return;
      }

      if (type === 'take_shot') {
        if (room.turn !== member.role) return;
        sendJson(otherWs, {
          type: 'shot_executed',
          shot: msg.shot,
          cuePos: msg.cuePos,
        });
        return;
      }

      if (type === 'shot_settled') {
        if (room.turn !== member.role) return;
        if (msg.nextTurn === 'player1' || msg.nextTurn === 'player2') {
          room.turn = msg.nextTurn;
        }
        room.latestSnapshot = msg.snapshot ?? null;
        sendJson(otherWs, {
          type: 'state_reconcile',
          snapshot: msg.snapshot,
        });
        return;
      }

      if (type === 'rematch') {
        room.turn = 'player1';
        room.status = 'playing';
        sendJson(room.players.player1?.ws, { type: 'rematch_started' });
        sendJson(room.players.player2?.ws, { type: 'rematch_started' });
      }
    });

    ws.on('close', cleanupMember);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Apex Cue Club server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
