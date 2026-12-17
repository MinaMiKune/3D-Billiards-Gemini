import { BallState, LanRoomSummary, MatchState, PlayerTurn, ShotInput } from './types';

export type LanEvent =
  | { type: 'connected' }
  | { type: 'disconnected' }
  | { type: 'rooms_list'; rooms: LanRoomSummary[] }
  | { type: 'room_created'; roomCode: string; role: PlayerTurn; hostName: string }
  | {
      type: 'room_ready';
      roomCode: string;
      role: PlayerTurn;
      player1Name: string;
      player2Name: string;
    }
  | { type: 'aim_sync'; angle: number; pullBack: number }
  | { type: 'cue_move'; x: number; z: number }
  | { type: 'shot_executed'; shot: ShotInput; cuePos: { x: number; z: number } }
  | {
      type: 'state_reconcile';
      snapshot: { balls: BallState[]; match: MatchState };
    }
  | { type: 'opponent_left'; message: string }
  | { type: 'role_updated'; role: PlayerTurn; roomCode: string }
  | { type: 'rematch_started' }
  | { type: 'error'; message: string };

class LanClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<(ev: LanEvent) => void>();
  private lastAimEmit = 0;

  connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.emit({ type: 'connected' });
    };
    ws.onerror = () => {
      // Handled by onclose
    };
    ws.onclose = () => {
      if (this.ws === ws) this.ws = null;
      this.emit({ type: 'disconnected' });
      window.setTimeout(() => {
        if (!this.ws && this.listeners.size > 0) {
          this.connect();
        }
      }, 2500);
    };
    ws.onmessage = (msg) => {
      try {
        const data = JSON.parse(String(msg.data)) as LanEvent;
        this.emit(data);
      } catch {
        // ignore malformed
      }
    };
  }

  subscribe(fn: (ev: LanEvent) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(ev: LanEvent): void {
    this.listeners.forEach((fn) => fn(ev));
  }

  private send(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  listRooms(): void {
    this.send({ type: 'list_rooms' });
  }

  createRoom(playerName: string): void {
    this.send({ type: 'create_room', playerName });
  }

  joinRoom(roomCode: string, playerName: string): void {
    this.send({ type: 'join_room', roomCode, playerName });
  }

  leaveRoom(): void {
    this.send({ type: 'leave_room' });
  }

  sendAim(angle: number, pullBack: number): void {
    const now = performance.now();
    if (now - this.lastAimEmit < 45) return;
    this.lastAimEmit = now;
    this.send({ type: 'aim_sync', angle, pullBack });
  }

  sendCueMove(x: number, z: number): void {
    const now = performance.now();
    if (now - this.lastAimEmit < 45) return;
    this.lastAimEmit = now;
    this.send({ type: 'cue_move', x, z });
  }

  sendShot(shot: ShotInput, cuePos: { x: number; z: number }): void {
    this.send({ type: 'take_shot', shot, cuePos });
  }

  sendSettled(nextTurn: PlayerTurn, snapshot: { balls: BallState[]; match: MatchState }): void {
    this.send({ type: 'shot_settled', nextTurn, snapshot });
  }

  sendRematch(): void {
    this.send({ type: 'rematch' });
  }
}

export const lanClient = new LanClient();
