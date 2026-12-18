export type BallGroup = 'solid' | 'stripe';
export type GameMode = 'ai' | 'lan' | 'practice' | 'tutorial';
export type AIDifficulty = 'easy' | 'medium' | 'hard';
export type CameraPreset = 'angled' | 'top' | 'shooter';
export type LightingPreset = 'club' | 'championship' | 'lounge';
export type ClothPreset = 'emerald' | 'sapphire' | 'burgundy';
export type HapticLevel = 'off' | 'normal' | 'strong';
export type PlayerTurn = 'player1' | 'player2';

export interface BallState {
  id: number; // 0 = cue ball, 1-7 = solids, 8 = black 8-ball, 9-15 = stripes
  x: number;
  z: number;
  y: number; // height (BALL_RADIUS on felt, drops when pocketed)
  vx: number;
  vz: number;
  // Angular velocity for realistic spin & rolling visuals
  wx: number;
  wy: number; // sidespin (English)
  wz: number;
  // Accumulated rotation quaternion components [x, y, z, w]
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  pocketed: boolean;
  pocketIndex: number; // -1 if on table
  dropProgress: number; // 0..1 animation into pocket
}

export interface ShotInput {
  angle: number; // radians in XZ plane
  power: number; // 0.05 .. 1.0
  spinX: number; // -1 (left English) .. +1 (right English)
  spinY: number; // -1 (draw/backspin) .. +1 (follow/topspin)
}

export interface PhysicsEvent {
  type: 'ball_hit' | 'cushion_hit' | 'pocket' | 'cue_hit';
  impulse: number;
  ballA: number;
  ballB?: number;
  pocketIndex?: number;
}

export interface VfxEvent {
  kind: 'cue' | 'hit' | 'pocket' | 'cushion';
  x: number;
  z: number;
  impulse: number;
  pocketIndex?: number;
}

export interface ShotOutcome {
  pocketedBalls: number[];
  firstHitBallId: number | null;
  cushionHitAfterContact: boolean;
  cuePocketed: boolean;
  foulReason: string | null;
  nextTurn: PlayerTurn;
  ballInHand: boolean;
  assignedGroups: {
    player1: BallGroup | null;
    player2: BallGroup | null;
  };
  winner: PlayerTurn | null;
  winReason: string | null;
}

export interface MatchState {
  mode: GameMode;
  difficulty: AIDifficulty;
  turn: PlayerTurn;
  isBreakShot: boolean;
  groups: {
    player1: BallGroup | null;
    player2: BallGroup | null;
  };
  ballInHand: boolean;
  isShooting: boolean; // balls currently in motion
  winner: PlayerTurn | null;
  winReason: string | null;
  lastNotice: string | null;
  foulCount: { player1: number; player2: number };
  shotsTaken: { player1: number; player2: number };
  potsCount: { player1: number; player2: number };
  currentRun: number;
  bestRun: number;
  startTime: number;
  player1Name: string;
  player2Name: string;
}

export interface AimPreview {
  hitType: 'ball' | 'cushion' | 'none';
  hitX: number;
  hitZ: number;
  ghostX: number;
  ghostZ: number;
  targetBallId: number | null;
  targetDirX: number;
  targetDirZ: number;
  cueDeflectX: number;
  cueDeflectZ: number;
  isLegalTarget: boolean;
}

export interface GameSettings {
  sfxEnabled: boolean;
  musicEnabled: boolean;
  sfxVolume: number;
  musicVolume: number;
  hapticLevel: HapticLevel;
  lighting: LightingPreset;
  cloth: ClothPreset;
  aimAssist: boolean;
  playerName: string;
}

export interface LeaderboardEntry {
  id: string;
  playerName: string;
  rating: number;
  wins: number;
  losses: number;
  bestRun: number;
  modeBest: string;
  updatedAt: string;
}

export interface LanRoomSummary {
  roomCode: string;
  hostName: string;
  guestName: string | null;
  players: number;
  status: 'waiting' | 'playing';
  createdAt: number;
}
