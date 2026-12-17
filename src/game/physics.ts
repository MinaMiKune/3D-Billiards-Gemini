import {
  AIDifficulty,
  AimPreview,
  BallGroup,
  BallState,
  MatchState,
  PhysicsEvent,
  PlayerTurn,
  ShotInput,
  ShotOutcome,
} from './types';

// Official 9ft tournament ratio (2:1) scaled in meters
export const TABLE_LENGTH = 2.54;
export const TABLE_WIDTH = 1.27;
export const HALF_L = TABLE_LENGTH / 2; // 1.27
export const HALF_W = TABLE_WIDTH / 2; // 0.635
export const BALL_RADIUS = 0.028575;
export const BALL_DIAMETER = BALL_RADIUS * 2;
export const HEAD_STRING_X = -HALF_L * 0.5; // -0.635 (break line)
export const FOOT_SPOT_X = HALF_L * 0.5; // +0.635 (apex of rack)

export interface PocketDef {
  x: number;
  z: number;
  radius: number;
  isCorner: boolean;
}

export const POCKETS: PocketDef[] = [
  { x: -HALF_L - 0.008, z: -HALF_W - 0.008, radius: 0.062, isCorner: true },
  { x: 0, z: -HALF_W - 0.022, radius: 0.058, isCorner: false },
  { x: HALF_L + 0.008, z: -HALF_W - 0.008, radius: 0.062, isCorner: true },
  { x: -HALF_L - 0.008, z: HALF_W + 0.008, radius: 0.062, isCorner: true },
  { x: 0, z: HALF_W + 0.022, radius: 0.058, isCorner: false },
  { x: HALF_L + 0.008, z: HALF_W + 0.008, radius: 0.062, isCorner: true },
];

// Cushion wall segments allowing openings into the 6 pockets
const CORNER_GAP = 0.072;
const SIDE_GAP = 0.062;

interface Segment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
}

export const CUSHION_SEGMENTS: Segment[] = [
  // Top rail (-Z): two halves
  { ax: -HALF_L + CORNER_GAP, az: -HALF_W, bx: -SIDE_GAP, bz: -HALF_W },
  { ax: SIDE_GAP, az: -HALF_W, bx: HALF_L - CORNER_GAP, bz: -HALF_W },
  // Bottom rail (+Z): two halves
  { ax: -HALF_L + CORNER_GAP, az: HALF_W, bx: -SIDE_GAP, bz: HALF_W },
  { ax: SIDE_GAP, az: HALF_W, bx: HALF_L - CORNER_GAP, bz: HALF_W },
  // Left rail (-X)
  { ax: -HALF_L, az: -HALF_W + CORNER_GAP, bx: -HALF_L, bz: HALF_W - CORNER_GAP },
  // Right rail (+X)
  { ax: HALF_L, az: -HALF_W + CORNER_GAP, bx: HALF_L, bz: HALF_W - CORNER_GAP },
  // Pocket jaws (knuckles) for realistic rattle & pocket entry funneling
  // Top-left corner jaws
  { ax: -HALF_L + CORNER_GAP, az: -HALF_W, bx: -HALF_L + CORNER_GAP - 0.032, bz: -HALF_W - 0.042 },
  { ax: -HALF_L, az: -HALF_W + CORNER_GAP, bx: -HALF_L - 0.042, bz: -HALF_W + CORNER_GAP - 0.032 },
  // Top-right corner jaws
  { ax: HALF_L - CORNER_GAP, az: -HALF_W, bx: HALF_L - CORNER_GAP + 0.032, bz: -HALF_W - 0.042 },
  { ax: HALF_L, az: -HALF_W + CORNER_GAP, bx: HALF_L + 0.042, bz: -HALF_W + CORNER_GAP - 0.032 },
  // Bottom-left corner jaws
  { ax: -HALF_L + CORNER_GAP, az: HALF_W, bx: -HALF_L + CORNER_GAP - 0.032, bz: HALF_W + 0.042 },
  { ax: -HALF_L, az: HALF_W - CORNER_GAP, bx: -HALF_L - 0.042, bz: HALF_W - CORNER_GAP + 0.032 },
  // Bottom-right corner jaws
  { ax: HALF_L - CORNER_GAP, az: HALF_W, bx: HALF_L - CORNER_GAP + 0.032, bz: HALF_W + 0.042 },
  { ax: HALF_L, az: HALF_W - CORNER_GAP, bx: HALF_L + 0.042, bz: HALF_W - CORNER_GAP + 0.032 },
  // Top side pocket jaws
  { ax: -SIDE_GAP, az: -HALF_W, bx: -SIDE_GAP + 0.012, bz: -HALF_W - 0.044 },
  { ax: SIDE_GAP, az: -HALF_W, bx: SIDE_GAP - 0.012, bz: -HALF_W - 0.044 },
  // Bottom side pocket jaws
  { ax: -SIDE_GAP, az: HALF_W, bx: -SIDE_GAP + 0.012, bz: HALF_W + 0.044 },
  { ax: SIDE_GAP, az: HALF_W, bx: SIDE_GAP - 0.012, bz: HALF_W + 0.044 },
];

export function getBallGroup(id: number): BallGroup | 'cue' | 'eight' {
  if (id === 0) return 'cue';
  if (id === 8) return 'eight';
  return id < 8 ? 'solid' : 'stripe';
}

function makeBall(id: number, x: number, z: number): BallState {
  return {
    id,
    x,
    z,
    y: BALL_RADIUS,
    vx: 0,
    vz: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    qx: 0,
    qy: 0,
    qz: 0,
    qw: 1,
    pocketed: false,
    pocketIndex: -1,
    dropProgress: 0,
  };
}

// Standard 8-ball triangle rack: 8 in center, alternating solids & stripes on corners
export function createInitialRack(): BallState[] {
  const balls: BallState[] = [];
  balls.push(makeBall(0, HEAD_STRING_X, 0));

  // Standard 15-ball rack order (row 0 to 4)
  // Corners must be one solid and one stripe; 8-ball in row 2 middle
  const order = [
    1,
    9, 2,
    3, 8, 10,
    11, 4, 12, 5,
    6, 13, 7, 14, 15,
  ];
  const rowDx = BALL_DIAMETER * Math.cos(Math.PI / 6) + 0.0005;
  const colDz = BALL_DIAMETER + 0.0006;

  let idx = 0;
  for (let row = 0; row < 5; row++) {
    const x = FOOT_SPOT_X + row * rowDx;
    for (let col = 0; col <= row; col++) {
      const z = (col - row / 2) * colDz;
      balls.push(makeBall(order[idx++], x, z));
    }
  }
  return balls;
}

export function createTutorialRack(): BallState[] {
  const balls: BallState[] = [];
  balls.push(makeBall(0, -0.55, 0.04));
  // Easy straight-ish shot on ball 1 into top-right corner
  balls.push(makeBall(1, 0.35, -0.18));
  balls.push(makeBall(2, 0.25, 0.26));
  balls.push(makeBall(9, -0.15, -0.32));
  balls.push(makeBall(8, 0.72, 0.0));
  return balls;
}

export function isCuePositionValid(
  balls: BallState[],
  x: number,
  z: number,
  behindHeadStringOnly = false
): boolean {
  const margin = BALL_RADIUS + 0.003;
  const maxX = behindHeadStringOnly ? HEAD_STRING_X : HALF_L - margin;
  if (x < -HALF_L + margin || x > maxX) return false;
  if (z < -HALF_W + margin || z > HALF_W - margin) return false;

  for (const b of balls) {
    if (b.id === 0 || b.pocketed) continue;
    const dx = b.x - x;
    const dz = b.z - z;
    if (dx * dx + dz * dz < (BALL_DIAMETER + 0.002) ** 2) {
      return false;
    }
  }
  return true;
}

export function findNearestValidCuePos(
  balls: BallState[],
  desiredX: number,
  desiredZ: number,
  behindHeadStringOnly = false
): { x: number; z: number } {
  const margin = BALL_RADIUS + 0.004;
  const minX = -HALF_L + margin;
  const maxX = behindHeadStringOnly ? HEAD_STRING_X : HALF_L - margin;
  const minZ = -HALF_W + margin;
  const maxZ = HALF_W - margin;

  const cx = Math.max(minX, Math.min(maxX, desiredX));
  const cz = Math.max(minZ, Math.min(maxZ, desiredZ));
  if (isCuePositionValid(balls, cx, cz, behindHeadStringOnly)) {
    return { x: cx, z: cz };
  }

  for (let r = 0.02; r < 0.8; r += 0.02) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      const tx = Math.max(minX, Math.min(maxX, cx + Math.cos(a) * r));
      const tz = Math.max(minZ, Math.min(maxZ, cz + Math.sin(a) * r));
      if (isCuePositionValid(balls, tx, tz, behindHeadStringOnly)) {
        return { x: tx, z: tz };
      }
    }
  }
  return { x: HEAD_STRING_X, z: 0 };
}

export function applyShotToCueBall(balls: BallState[], shot: ShotInput): void {
  const cue = balls.find((b) => b.id === 0);
  if (!cue) return;
  // Max break speed ~ 5.6 m/s (authentic energetic break without tunneling)
  const clampedPower = Math.max(0.05, Math.min(1, shot.power));
  const speed = 0.45 + Math.pow(clampedPower, 1.35) * 5.2;
  const dirX = Math.cos(shot.angle);
  const dirZ = Math.sin(shot.angle);

  cue.pocketed = false;
  cue.pocketIndex = -1;
  cue.dropProgress = 0;
  cue.y = BALL_RADIUS;
  cue.vx = dirX * speed;
  cue.vz = dirZ * speed;

  // Spin:
  // Natural rolling angular speed: |w| = speed / R, axis perpendicular to velocity: (vz/R, 0, -vx/R)
  // Follow (spinY > 0) adds extra forward roll; Draw (spinY < 0) adds backspin!
  const natWx = cue.vz / BALL_RADIUS;
  const natWz = -cue.vx / BALL_RADIUS;
  const followFactor = 1 + shot.spinY * 1.45;
  cue.wx = natWx * followFactor;
  cue.wz = natWz * followFactor;
  cue.wy = -shot.spinX * speed * 1.15; // sidespin around Y
}

export interface ShotTracker {
  firstHitBallId: number | null;
  cushionHitAfterContact: boolean;
  pocketedThisShot: number[];
  cuePocketed: boolean;
}

export function createShotTracker(): ShotTracker {
  return {
    firstHitBallId: null,
    cushionHitAfterContact: false,
    pocketedThisShot: [],
    cuePocketed: false,
  };
}

function integrateBallRotation(b: BallState, dt: number): void {
  const wMag = Math.hypot(b.wx, b.wy, b.wz);
  if (wMag < 1e-5) return;
  const halfAngle = 0.5 * wMag * dt;
  const s = Math.sin(halfAngle) / wMag;
  const dqx = b.wx * s;
  const dqy = b.wy * s;
  const dqz = b.wz * s;
  const dqw = Math.cos(halfAngle);

  // q = dq * q
  const nx = dqw * b.qx + dqx * b.qw + dqy * b.qz - dqz * b.qy;
  const ny = dqw * b.qy - dqx * b.qz + dqy * b.qw + dqz * b.qx;
  const nz = dqw * b.qz + dqx * b.qy - dqy * b.qx + dqz * b.qw;
  const nw = dqw * b.qw - dqx * b.qx - dqy * b.qy - dqz * b.qz;
  const len = Math.hypot(nx, ny, nz, nw) || 1;
  b.qx = nx / len;
  b.qy = ny / len;
  b.qz = nz / len;
  b.qw = nw / len;
}

const SLIDE_FRICTION = 1.65; // m/s^2 acceleration/deceleration from slip
const ROLL_DECEL = 0.36; // m/s^2 cloth rolling drag
const SPIN_Y_DECAY = 2.6;
const BALL_RESTITUTION = 0.96;
const RAIL_RESTITUTION = 0.82;

export function stepPhysics(
  balls: BallState[],
  dt: number,
  tracker: ShotTracker,
  eventsOut: PhysicsEvent[]
): boolean {
  const clampedDt = Math.min(dt, 0.033);
  const subSteps = 10;
  const subDt = clampedDt / subSteps;

  for (let step = 0; step < subSteps; step++) {
    // 1. Update positions & rolling/sliding friction
    for (const b of balls) {
      if (b.pocketed) {
        if (b.dropProgress < 1) {
          b.dropProgress = Math.min(1, b.dropProgress + subDt * 3.8);
          b.y = BALL_RADIUS - b.dropProgress * (BALL_RADIUS * 2.4);
          const p = POCKETS[b.pocketIndex];
          if (p) {
            b.x += (p.x - b.x) * Math.min(1, subDt * 12);
            b.z += (p.z - b.z) * Math.min(1, subDt * 12);
          }
        }
        continue;
      }

      // Surface slip velocity at contact point (bottom of ball):
      // v_contact = (vx + wz*R, vz - wx*R)
      const vcx = b.vx + b.wz * BALL_RADIUS;
      const vcz = b.vz - b.wx * BALL_RADIUS;
      const slipSpeed = Math.hypot(vcx, vcz);

      if (slipSpeed > 0.015) {
        const sx = vcx / slipSpeed;
        const sz = vcz / slipSpeed;
        const dv = Math.min(slipSpeed * 0.45, SLIDE_FRICTION * subDt);
        b.vx -= sx * dv;
        b.vz -= sz * dv;
        // Torque on sphere: I = 2/5 m R^2 => dw = 2.5 * dv / R
        b.wz -= (sx * dv * 2.5) / BALL_RADIUS;
        b.wx += (sz * dv * 2.5) / BALL_RADIUS;
      } else {
        // Pure rolling resistance
        const speed = Math.hypot(b.vx, b.vz);
        if (speed > 0.004) {
          const drop = Math.min(speed, ROLL_DECEL * subDt);
          const scale = (speed - drop) / speed;
          b.vx *= scale;
          b.vz *= scale;
          b.wx = b.vz / BALL_RADIUS;
          b.wz = -b.vx / BALL_RADIUS;
        } else {
          b.vx = 0;
          b.vz = 0;
          b.wx = 0;
          b.wz = 0;
        }
      }

      // Slight swerve from sidespin while moving slowly
      const speedNow = Math.hypot(b.vx, b.vz);
      if (Math.abs(b.wy) > 0.05 && speedNow > 0.03) {
        const swerve = b.wy * 0.0022 * subDt;
        const nx = -b.vz / speedNow;
        const nz = b.vx / speedNow;
        b.vx += nx * swerve;
        b.vz += nz * swerve;
      }
      b.wy *= Math.max(0, 1 - SPIN_Y_DECAY * subDt);
      if (Math.abs(b.wy) < 0.02) b.wy = 0;

      b.x += b.vx * subDt;
      b.z += b.vz * subDt;
      integrateBallRotation(b, subDt);

      // 2. Check pocket capture
      for (let pi = 0; pi < POCKETS.length; pi++) {
        const p = POCKETS[pi];
        const dx = b.x - p.x;
        const dz = b.z - p.z;
        const dist = Math.hypot(dx, dz);
        // Pull gently toward pocket center if already overhanging lip
        if (dist < p.radius + BALL_RADIUS * 0.15 && dist > p.radius * 0.72) {
          const pull = 3.2 * subDt;
          b.vx -= (dx / (dist || 1)) * pull;
          b.vz -= (dz / (dist || 1)) * pull;
        }
        if (dist < p.radius * 0.86) {
          b.pocketed = true;
          b.pocketIndex = pi;
          b.dropProgress = 0;
          const speed = Math.hypot(b.vx, b.vz);
          b.vx = 0;
          b.vz = 0;
          b.wx = 0;
          b.wy = 0;
          b.wz = 0;
          if (b.id === 0) {
            tracker.cuePocketed = true;
          } else if (!tracker.pocketedThisShot.includes(b.id)) {
            tracker.pocketedThisShot.push(b.id);
          }
          eventsOut.push({
            type: 'pocket',
            impulse: Math.max(0.3, Math.min(1, speed / 3.5)),
            ballA: b.id,
            pocketIndex: pi,
          });
          break;
        }
      }
    }

    // 3. Ball-to-cushion collisions
    for (const b of balls) {
      if (b.pocketed) continue;

      for (const seg of CUSHION_SEGMENTS) {
        const abx = seg.bx - seg.ax;
        const abz = seg.bz - seg.az;
        const abLenSq = abx * abx + abz * abz;
        if (abLenSq < 1e-9) continue;
        const t = Math.max(
          0,
          Math.min(1, ((b.x - seg.ax) * abx + (b.z - seg.az) * abz) / abLenSq)
        );
        const cx = seg.ax + t * abx;
        const cz = seg.az + t * abz;
        const dx = b.x - cx;
        const dz = b.z - cz;
        const dist = Math.hypot(dx, dz);

        if (dist < BALL_RADIUS && dist > 1e-7) {
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = BALL_RADIUS - dist;
          b.x += nx * overlap;
          b.z += nz * overlap;

          const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) {
            const tx = -nz;
            const tz = nx;
            const vt = b.vx * tx + b.vz * tz;
            // English spin shifts tangential velocity on cushion bounce
            const englishThrow = b.wy * BALL_RADIUS * 0.14;
            const newVn = -vn * RAIL_RESTITUTION;
            const newVt = vt * 0.96 + englishThrow;

            b.vx = nx * newVn + tx * newVt;
            b.vz = nz * newVn + tz * newVt;
            b.wy *= 0.65;

            if (tracker.firstHitBallId !== null) {
              tracker.cushionHitAfterContact = true;
            }
            const imp = Math.abs(vn);
            if (imp > 0.08) {
              eventsOut.push({
                type: 'cushion_hit',
                impulse: Math.min(1, imp / 4.5),
                ballA: b.id,
              });
            }
          }
        }
      }
    }

    // 4. Ball-to-ball collisions
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.pocketed) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.pocketed) continue;

        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const distSq = dx * dx + dz * dz;
        if (distSq < BALL_DIAMETER * BALL_DIAMETER && distSq > 1e-10) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (BALL_DIAMETER - dist) * 0.5;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const velAlongNormal = rvx * nx + rvz * nz;

          if (velAlongNormal < 0) {
            if (tracker.firstHitBallId === null) {
              if (a.id === 0) tracker.firstHitBallId = b.id;
              else if (b.id === 0) tracker.firstHitBallId = a.id;
            }

            const jImp = (-(1 + BALL_RESTITUTION) * velAlongNormal) * 0.5;
            a.vx -= jImp * nx;
            a.vz -= jImp * nz;
            b.vx += jImp * nx;
            b.vz += jImp * nz;

            // Slight spin-induced throw along tangent
            const tx = -nz;
            const tz = nx;
            const throwAmount = (a.wy - b.wy) * BALL_RADIUS * 0.015;
            a.vx -= tx * throwAmount;
            a.vz -= tz * throwAmount;
            b.vx += tx * throwAmount;
            b.vz += tz * throwAmount;

            const normImp = Math.min(1, Math.abs(velAlongNormal) / 4.8);
            if (normImp > 0.02) {
              eventsOut.push({
                type: 'ball_hit',
                impulse: normImp,
                ballA: a.id,
                ballB: b.id,
              });
            }
          }
        }
      }
    }
  }

  // Check if any ball is still moving or dropping
  for (const b of balls) {
    if (b.pocketed) {
      if (b.dropProgress < 1) return true;
      continue;
    }
    if (Math.hypot(b.vx, b.vz) > 0.004) return true;
  }
  return false;
}

export function getLegalTargetGroup(
  balls: BallState[],
  group: BallGroup | null
): 'solid' | 'stripe' | 'eight' | 'any' {
  if (!group) return 'any';
  const remaining = balls.filter((b) => !b.pocketed && getBallGroup(b.id) === group);
  return remaining.length === 0 ? 'eight' : group;
}

export function isBallLegalTarget(
  ballId: number,
  balls: BallState[],
  playerGroup: BallGroup | null,
  isBreakShot: boolean
): boolean {
  if (ballId === 0) return false;
  if (isBreakShot || playerGroup === null) {
    return ballId !== 8;
  }
  const legal = getLegalTargetGroup(balls, playerGroup);
  if (legal === 'eight') return ballId === 8;
  return getBallGroup(ballId) === legal;
}

export function evaluateShotRules(
  match: MatchState,
  balls: BallState[],
  tracker: ShotTracker
): ShotOutcome {
  const shooter = match.turn;
  const opponent: PlayerTurn = shooter === 'player1' ? 'player2' : 'player1';
  let groups = { ...match.groups };
  const shooterGroup = groups[shooter];

  const pocketed = tracker.pocketedThisShot;
  const eightPocketed = pocketed.includes(8);
  const cuePocketed = tracker.cuePocketed;

  // Tutorial / Practice mode simplified outcome
  if (match.mode === 'practice' || match.mode === 'tutorial') {
    if (cuePocketed) {
      return {
        pocketedBalls: pocketed,
        firstHitBallId: tracker.firstHitBallId,
        cushionHitAfterContact: tracker.cushionHitAfterContact,
        cuePocketed: true,
        foulReason: '母球落袋，请重新摆放白球',
        nextTurn: 'player1',
        ballInHand: true,
        assignedGroups: groups,
        winner: null,
        winReason: null,
      };
    }
    const remainingObj = balls.filter((b) => b.id !== 0 && !b.pocketed);
    if (remainingObj.length === 0) {
      return {
        pocketedBalls: pocketed,
        firstHitBallId: tracker.firstHitBallId,
        cushionHitAfterContact: tracker.cushionHitAfterContact,
        cuePocketed: false,
        foulReason: null,
        nextTurn: 'player1',
        ballInHand: false,
        assignedGroups: groups,
        winner: 'player1',
        winReason: '台面所有目标球已清台！',
      };
    }
    return {
      pocketedBalls: pocketed,
      firstHitBallId: tracker.firstHitBallId,
      cushionHitAfterContact: tracker.cushionHitAfterContact,
      cuePocketed: false,
      foulReason: null,
      nextTurn: 'player1',
      ballInHand: false,
      assignedGroups: groups,
      winner: null,
      winReason: null,
    };
  }

  // Standard 8-Ball Evaluation
  let foulReason: string | null = null;
  const remainingGroupBeforeShot =
    shooterGroup !== null
      ? balls.filter(
          (b) =>
            getBallGroup(b.id) === shooterGroup &&
            (!b.pocketed || pocketed.includes(b.id))
        ).length
      : 0;

  if (cuePocketed) {
    foulReason = '母球落袋犯规';
  } else if (tracker.firstHitBallId === null) {
    foulReason = '未击中任何目标球';
  } else if (match.isBreakShot) {
    // On break: legal if any ball pocketed or >= 4 rails touched (approximated via cushionHitAfterContact)
    if (pocketed.length === 0 && !tracker.cushionHitAfterContact) {
      foulReason = '开球未吃库且无进球';
    }
  } else {
    // Check first ball hit legality against the player's target BEFORE this shot
    if (shooterGroup !== null) {
      const legalTarget: 'solid' | 'stripe' | 'eight' =
        remainingGroupBeforeShot === 0 ? 'eight' : shooterGroup;
      const hitGroup = getBallGroup(tracker.firstHitBallId);
      if (legalTarget === 'eight' && tracker.firstHitBallId !== 8) {
        foulReason = '未先击中 8 号黑球';
      } else if (legalTarget !== 'eight' && hitGroup !== legalTarget) {
        foulReason =
          legalTarget === 'solid'
            ? '未先击中全色球 (1-7)'
            : '未先击中花色球 (9-15)';
      }
    } else if (tracker.firstHitBallId === 8) {
      foulReason = '未分花色前不能先击打 8 号球';
    }

    if (!foulReason && pocketed.length === 0 && !tracker.cushionHitAfterContact) {
      foulReason = '击球后无球落袋且未吃库';
    }
  }

  // 8-ball pocketed outcome
  if (eightPocketed) {
    const shooterClearedBeforeShot =
      shooterGroup !== null && remainingGroupBeforeShot === 0;

    if (match.isBreakShot && !cuePocketed) {
      // Break 8-ball win or re-spot? Standard casual/arcade 8-ball: win if legal break without scratch!
      return {
        pocketedBalls: pocketed,
        firstHitBallId: tracker.firstHitBallId,
        cushionHitAfterContact: tracker.cushionHitAfterContact,
        cuePocketed,
        foulReason: null,
        nextTurn: shooter,
        ballInHand: false,
        assignedGroups: groups,
        winner: shooter,
        winReason: '开球直接打进 8 号球，黄金开球获胜！',
      };
    }

    if (shooterClearedBeforeShot && !foulReason) {
      return {
        pocketedBalls: pocketed,
        firstHitBallId: tracker.firstHitBallId,
        cushionHitAfterContact: tracker.cushionHitAfterContact,
        cuePocketed: false,
        foulReason: null,
        nextTurn: shooter,
        ballInHand: false,
        assignedGroups: groups,
        winner: shooter,
        winReason: '清台并合法打进 8 号球获胜！',
      };
    } else {
      return {
        pocketedBalls: pocketed,
        firstHitBallId: tracker.firstHitBallId,
        cushionHitAfterContact: tracker.cushionHitAfterContact,
        cuePocketed,
        foulReason: foulReason || '未清完己方花色提前打进 8 号球',
        nextTurn: opponent,
        ballInHand: false,
        assignedGroups: groups,
        winner: opponent,
        winReason: foulReason ? `${foulReason}且 8 号球落袋，判负！` : '提前打进 8 号球，对手获胜！',
      };
    }
  }

  // Group assignment if table is open (after break shot)
  let continueTurn = false;
  if (!match.isBreakShot && groups.player1 === null && !foulReason) {
    const firstLegalPot = pocketed.find((id) => id !== 8);
    if (firstLegalPot !== undefined) {
      const pottedGroup = getBallGroup(firstLegalPot);
      if (pottedGroup === 'solid' || pottedGroup === 'stripe') {
        groups = {
          [shooter]: pottedGroup,
          [opponent]: pottedGroup === 'solid' ? 'stripe' : 'solid',
        } as { player1: BallGroup; player2: BallGroup };
        continueTurn = true;
      }
    }
  } else if (!foulReason) {
    if (match.isBreakShot) {
      continueTurn = pocketed.length > 0;
    } else if (groups[shooter]) {
      const myGroup = groups[shooter]!;
      continueTurn = pocketed.some((id) => getBallGroup(id) === myGroup);
    }
  }

  const nextTurn = foulReason ? opponent : continueTurn ? shooter : opponent;
  return {
    pocketedBalls: pocketed,
    firstHitBallId: tracker.firstHitBallId,
    cushionHitAfterContact: tracker.cushionHitAfterContact,
    cuePocketed,
    foulReason,
    nextTurn,
    ballInHand: Boolean(foulReason),
    assignedGroups: groups,
    winner: null,
    winReason: null,
  };
}

// Compute ghost ball & trajectory lines for aiming assist
export function computeAimPreview(
  balls: BallState[],
  angle: number,
  playerGroup: BallGroup | null,
  isBreakShot: boolean
): AimPreview {
  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.pocketed) {
    return {
      hitType: 'none',
      hitX: 0,
      hitZ: 0,
      ghostX: 0,
      ghostZ: 0,
      targetBallId: null,
      targetDirX: 0,
      targetDirZ: 0,
      cueDeflectX: 0,
      cueDeflectZ: 0,
      isLegalTarget: true,
    };
  }

  const dx = Math.cos(angle);
  const dz = Math.sin(angle);

  let bestT = Infinity;
  let hitBall: BallState | null = null;

  // Swept circle vs static circles (radius = 2 * BALL_RADIUS)
  const sumR = BALL_DIAMETER;
  for (const b of balls) {
    if (b.id === 0 || b.pocketed) continue;
    const fx = cue.x - b.x;
    const fz = cue.z - b.z;
    const bCoef = 2 * (fx * dx + fz * dz);
    const cCoef = fx * fx + fz * fz - sumR * sumR;
    const disc = bCoef * bCoef - 4 * cCoef;
    if (disc >= 0) {
      const t = (-bCoef - Math.sqrt(disc)) / 2;
      if (t > 0.001 && t < bestT) {
        bestT = t;
        hitBall = b;
      }
    }
  }

  // Swept circle vs table rail boundaries
  const minX = -HALF_L + BALL_RADIUS;
  const maxX = HALF_L - BALL_RADIUS;
  const minZ = -HALF_W + BALL_RADIUS;
  const maxZ = HALF_W - BALL_RADIUS;

  let railT = Infinity;
  if (dx > 1e-6) railT = Math.min(railT, (maxX - cue.x) / dx);
  else if (dx < -1e-6) railT = Math.min(railT, (minX - cue.x) / dx);
  if (dz > 1e-6) railT = Math.min(railT, (maxZ - cue.z) / dz);
  else if (dz < -1e-6) railT = Math.min(railT, (minZ - cue.z) / dz);

  if (hitBall && bestT <= railT) {
    const ghostX = cue.x + dx * bestT;
    const ghostZ = cue.z + dz * bestT;
    const tx = hitBall.x - ghostX;
    const tz = hitBall.z - ghostZ;
    const tLen = Math.hypot(tx, tz) || 1;
    const targetDirX = tx / tLen;
    const targetDirZ = tz / tLen;

    // Post-impact cue tangent deflection (90 deg to target line in forward half-plane)
    let cueDeflectX = -targetDirZ;
    let cueDeflectZ = targetDirX;
    if (cueDeflectX * dx + cueDeflectZ * dz < 0) {
      cueDeflectX = -cueDeflectX;
      cueDeflectZ = -cueDeflectZ;
    }

    return {
      hitType: 'ball',
      hitX: hitBall.x,
      hitZ: hitBall.z,
      ghostX,
      ghostZ,
      targetBallId: hitBall.id,
      targetDirX,
      targetDirZ,
      cueDeflectX,
      cueDeflectZ,
      isLegalTarget: isBallLegalTarget(hitBall.id, balls, playerGroup, isBreakShot),
    };
  }

  const endT = Math.max(0.05, Math.min(railT, 4));
  const gx = cue.x + dx * endT;
  const gz = cue.z + dz * endT;
  return {
    hitType: 'cushion',
    hitX: gx,
    hitZ: gz,
    ghostX: gx,
    ghostZ: gz,
    targetBallId: null,
    targetDirX: 0,
    targetDirZ: 0,
    cueDeflectX: 0,
    cueDeflectZ: 0,
    isLegalTarget: false,
  };
}

// Check if straight path between two points is free of obstructing balls
function isPathClear(
  balls: BallState[],
  ax: number,
  az: number,
  bx: number,
  bz: number,
  ignoreIds: number[]
): boolean {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-8) return true;
  const len = Math.sqrt(lenSq);
  const ux = vx / len;
  const uz = vz / len;

  for (const ball of balls) {
    if (ball.pocketed || ignoreIds.includes(ball.id)) continue;
    const px = ball.x - ax;
    const pz = ball.z - az;
    const proj = px * ux + pz * uz;
    if (proj <= 0 || proj >= len) continue;
    const perpSq = px * px + pz * pz - proj * proj;
    if (perpSq < (BALL_DIAMETER * 0.96) ** 2) {
      return false;
    }
  }
  return true;
}

export function computeAIShot(
  balls: BallState[],
  match: MatchState,
  difficulty: AIDifficulty
): { shot: ShotInput; cuePlacement?: { x: number; z: number } } {
  const aiGroup = match.groups.player2;
  let cue = balls.find((b) => b.id === 0)!;
  let cuePlacement: { x: number; z: number } | undefined;

  if (match.isBreakShot) {
    const jitter = difficulty === 'easy' ? 0.14 : difficulty === 'medium' ? 0.06 : 0.015;
    return {
      shot: {
        angle: (Math.random() - 0.5) * jitter,
        power: difficulty === 'easy' ? 0.72 : 0.94,
        spinX: 0,
        spinY: 0.2,
      },
    };
  }

  // If AI has ball-in-hand, pick a strong placement behind best legal ball
  const legalTargets = balls.filter((b) =>
    isBallLegalTarget(b.id, balls, aiGroup, false)
  );

  if (match.ballInHand && legalTargets.length > 0) {
    let bestPlace = findNearestValidCuePos(balls, HEAD_STRING_X, 0);
    let bestPlaceScore = -Infinity;

    for (const target of legalTargets) {
      for (const pocket of POCKETS) {
        const ptx = pocket.x - target.x;
        const ptz = pocket.z - target.z;
        const ptLen = Math.hypot(ptx, ptz) || 1;
        const ghostX = target.x - (ptx / ptLen) * BALL_DIAMETER;
        const ghostZ = target.z - (ptz / ptLen) * BALL_DIAMETER;
        const candX = ghostX - (ptx / ptLen) * 0.32;
        const candZ = ghostZ - (ptz / ptLen) * 0.32;

        if (isCuePositionValid(balls, candX, candZ)) {
          const clearObj = isPathClear(balls, target.x, target.z, pocket.x, pocket.z, [0, target.id]);
          const clearCue = isPathClear(balls, candX, candZ, ghostX, ghostZ, [0, target.id]);
          const score = (clearObj ? 10 : 0) + (clearCue ? 10 : 0) - ptLen * 2;
          if (score > bestPlaceScore) {
            bestPlaceScore = score;
            bestPlace = { x: candX, z: candZ };
          }
        }
      }
    }
    cuePlacement = bestPlace;
    cue = { ...cue, x: bestPlace.x, z: bestPlace.z };
  }

  interface Candidate {
    angle: number;
    power: number;
    spinY: number;
    score: number;
  }

  const candidates: Candidate[] = [];

  for (const target of legalTargets) {
    for (const pocket of POCKETS) {
      const toPocketX = pocket.x - target.x;
      const toPocketZ = pocket.z - target.z;
      const distToPocket = Math.hypot(toPocketX, toPocketZ);
      if (distToPocket < 0.01) continue;
      const pDirX = toPocketX / distToPocket;
      const pDirZ = toPocketZ / distToPocket;

      const ghostX = target.x - pDirX * BALL_DIAMETER;
      const ghostZ = target.z - pDirZ * BALL_DIAMETER;

      const toGhostX = ghostX - cue.x;
      const toGhostZ = ghostZ - cue.z;
      const distCueToGhost = Math.hypot(toGhostX, toGhostZ);
      if (distCueToGhost < 0.02) continue;
      const cDirX = toGhostX / distCueToGhost;
      const cDirZ = toGhostZ / distCueToGhost;

      // Alignment dot product (1 = straight in, 0 = impossible 90 deg cut)
      const cutCos = cDirX * pDirX + cDirZ * pDirZ;
      if (cutCos < 0.22) continue;

      const cueClear = isPathClear(balls, cue.x, cue.z, ghostX, ghostZ, [0, target.id]);
      const objClear = isPathClear(balls, target.x, target.z, pocket.x, pocket.z, [0, target.id]);
      if (!cueClear || !objClear) continue;

      let score = cutCos * 120 - distToPocket * 24 - distCueToGhost * 14;

      // Master AI checks if cue deflection points directly into a pocket (scratch avoidance)
      let spinY = 0;
      if (difficulty === 'hard') {
        let defX = -pDirZ;
        let defZ = pDirX;
        if (defX * cDirX + defZ * cDirZ < 0) {
          defX = -defX;
          defZ = -defZ;
        }
        for (const p of POCKETS) {
          const toPX = p.x - ghostX;
          const toPZ = p.z - ghostZ;
          const dP = Math.hypot(toPX, toPZ) || 1;
          const scratchDot = (toPX / dP) * defX + (toPZ / dP) * defZ;
          if (scratchDot > 0.94 && dP < 0.95) {
            score -= 65; // avoid scratch!
            spinY = -0.55; // pull back
          }
        }
        if (cutCos > 0.92 && distToPocket < 0.55) {
          spinY = 0.25;
        }
      }

      const angle = Math.atan2(cDirZ, cDirX);
      const neededPower = Math.min(
        0.92,
        Math.max(0.28, 0.24 + (distCueToGhost + distToPocket) * 0.22 + (1 - cutCos) * 0.25)
      );
      candidates.push({ angle, power: neededPower, spinY, score });
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.score - a.score);
    const pickIndex =
      difficulty === 'easy'
        ? Math.floor(Math.random() * Math.min(3, candidates.length))
        : 0;
    const chosen = candidates[pickIndex];
    const angleJitterDeg =
      difficulty === 'easy' ? 4.6 : difficulty === 'medium' ? 1.45 : 0.24;
    const jitterRad = ((Math.random() - 0.5) * 2 * angleJitterDeg * Math.PI) / 180;
    const powerJitter =
      difficulty === 'easy' ? (Math.random() - 0.5) * 0.22 : (Math.random() - 0.5) * 0.06;

    return {
      cuePlacement,
      shot: {
        angle: chosen.angle + jitterRad,
        power: Math.max(0.18, Math.min(0.95, chosen.power + powerJitter)),
        spinX: 0,
        spinY: difficulty === 'hard' ? chosen.spinY : 0,
      },
    };
  }

  // Fallback: hit nearest legal target ball cleanly (safety / cluster break)
  let fallbackTarget = legalTargets[0];
  let bestDist = Infinity;
  for (const t of legalTargets) {
    const d = Math.hypot(t.x - cue.x, t.z - cue.z);
    if (isPathClear(balls, cue.x, cue.z, t.x, t.z, [0, t.id]) && d < bestDist) {
      bestDist = d;
      fallbackTarget = t;
    }
  }

  if (fallbackTarget) {
    const angle = Math.atan2(fallbackTarget.z - cue.z, fallbackTarget.x - cue.x);
    return {
      cuePlacement,
      shot: {
        angle: angle + (Math.random() - 0.5) * 0.04,
        power: difficulty === 'hard' ? 0.36 : 0.52,
        spinX: 0,
        spinY: 0,
      },
    };
  }

  return {
    cuePlacement,
    shot: { angle: 0, power: 0.45, spinX: 0, spinY: 0 },
  };
}
