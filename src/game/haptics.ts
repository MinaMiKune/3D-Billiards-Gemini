import { HapticLevel } from './types';

export interface HapticPulseVisual {
  kind: 'strike' | 'collision' | 'cushion' | 'pocket' | 'foul' | 'tick';
  strength: number;
  at: number;
}

class HapticsEngine {
  private level: HapticLevel = 'normal';
  private lastCollisionAt = 0;
  private lastTickAt = 0;
  private listener: ((pulse: HapticPulseVisual) => void) | null = null;

  setLevel(level: HapticLevel): void {
    this.level = level;
  }

  getLevel(): HapticLevel {
    return this.level;
  }

  isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  }

  onVisualPulse(cb: ((pulse: HapticPulseVisual) => void) | null): void {
    this.listener = cb;
  }

  private emit(kind: HapticPulseVisual['kind'], strength: number, pattern: number | number[]): void {
    if (this.level === 'off') return;
    const scale = this.level === 'strong' ? 1.45 : 1.0;

    if (this.isSupported()) {
      try {
        const scaled = Array.isArray(pattern)
          ? pattern.map((ms, idx) => (idx % 2 === 0 ? Math.max(5, Math.round(ms * scale)) : ms))
          : Math.max(5, Math.round(pattern * scale));
        navigator.vibrate(scaled);
      } catch {
        // Ignore on restricted WebViews
      }
    }

    if (this.listener) {
      this.listener({ kind, strength: Math.min(1, strength * scale), at: performance.now() });
    }
  }

  cueDrawTick(power: number): void {
    const now = performance.now();
    if (now - this.lastTickAt < 75) return;
    this.lastTickAt = now;
    this.emit('tick', 0.25 + power * 0.35, 7 + Math.round(power * 6));
  }

  aimPocketSnap(): void {
    const now = performance.now();
    if (now - this.lastTickAt < 140) return;
    this.lastTickAt = now;
    this.emit('tick', 0.3, 6);
  }

  cueStrike(power: number): void {
    const ms = Math.round(16 + power * 36);
    this.emit('strike', 0.4 + power * 0.6, ms);
  }

  ballCollision(impulse: number): void {
    const now = performance.now();
    if (now - this.lastCollisionAt < 38) return;
    this.lastCollisionAt = now;
    if (impulse < 0.06) return;
    const ms = Math.round(8 + impulse * 26);
    this.emit('collision', impulse, ms);
  }

  cushionBounce(impulse: number): void {
    const now = performance.now();
    if (now - this.lastCollisionAt < 45) return;
    this.lastCollisionAt = now;
    if (impulse < 0.1) return;
    const ms = Math.round(7 + impulse * 14);
    this.emit('cushion', impulse * 0.7, ms);
  }

  pocketDrop(): void {
    this.emit('pocket', 0.8, [18, 28, 28]);
  }

  foul(): void {
    this.emit('foul', 0.9, [42, 40, 42]);
  }

  victory(): void {
    this.emit('pocket', 1.0, [28, 45, 28, 45, 70]);
  }
}

export const haptics = new HapticsEngine();
