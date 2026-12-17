import React, { useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crosshair,
  Move,
  Pause,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HapticPulseVisual } from '../game/haptics';
import { getBallGroup } from '../game/physics';
import {
  BallGroup,
  BallState,
  CameraPreset,
  MatchState,
  PlayerTurn,
} from '../game/types';
import { SpinSelector } from './SpinSelector';

interface GameHUDProps {
  match: MatchState;
  balls: BallState[];
  localRole: PlayerTurn;
  isPortrait: boolean;
  cameraPreset: CameraPreset;
  fineAim: boolean;
  isPlacingCue: boolean;
  spinX: number;
  spinY: number;
  sfxEnabled: boolean;
  hapticPulse: HapticPulseVisual | null;
  onCycleCamera: () => void;
  onToggleFineAim: () => void;
  onConfirmPlacement: () => void;
  onResetPlacement: () => void;
  onSpinChange: (x: number, y: number) => void;
  onToggleSfx: () => void;
  onOpenPause: () => void;
  onPullProgress: (power: number) => void;
  onShoot: (power: number) => void;
}

const BALL_HEX: Record<number, string> = {
  1: '#EAB308',
  2: '#2563EB',
  3: '#DC2626',
  4: '#7C3AED',
  5: '#EA580C',
  6: '#16A34A',
  7: '#991B1B',
  8: '#18181B',
  9: '#EAB308',
  10: '#2563EB',
  11: '#DC2626',
  12: '#7C3AED',
  13: '#EA580C',
  14: '#16A34A',
  15: '#991B1B',
};

const GroupBallsStrip: React.FC<{
  group: BallGroup | null;
  balls: BallState[];
  align?: 'left' | 'right';
}> = ({ group, balls, align = 'left' }) => {
  if (!group) {
    return (
      <span className="text-[11px] text-slate-400 whitespace-nowrap">
        未分花色
      </span>
    );
  }
  const ids = group === 'solid' ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
  const remaining = ids.filter((id) => !balls.find((b) => b.id === id)?.pocketed);
  const showEight = remaining.length === 0;

  return (
    <div
      className={`flex items-center gap-0.5 sm:gap-1 ${
        align === 'right' ? 'justify-end' : 'justify-start'
      }`}
    >
      {showEight ? (
        <span
          className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-[#14161A] border border-white/50 text-[8px] sm:text-[9px] font-bold text-white flex items-center justify-center"
          title="8号黑球"
        >
          8
        </span>
      ) : (
        remaining.map((id) => (
          <span
            key={id}
            className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 rounded-full border border-black/40 flex items-center justify-center overflow-hidden shrink-0"
            style={{
              backgroundColor: id >= 9 ? '#F5F2E9' : BALL_HEX[id],
            }}
            title={`${id}号球`}
          >
            {id >= 9 && (
              <span
                className="w-full h-1 sm:h-1.5 block"
                style={{ backgroundColor: BALL_HEX[id] }}
              />
            )}
          </span>
        ))
      )}
    </div>
  );
};

export const GameHUD: React.FC<GameHUDProps> = ({
  match,
  balls,
  localRole,
  isPortrait,
  cameraPreset,
  fineAim,
  isPlacingCue,
  spinX,
  spinY,
  sfxEnabled,
  hapticPulse,
  onCycleCamera,
  onToggleFineAim,
  onConfirmPlacement,
  onResetPlacement,
  onSpinChange,
  onToggleSfx,
  onOpenPause,
  onPullProgress,
  onShoot,
}) => {
  const [showSpin, setShowSpin] = useState(false);
  const [powerPct, setPowerPct] = useState(0);
  const powerTrackRef = useRef<HTMLDivElement | null>(null);
  const activePowerRef = useRef(0);
  const startCoordRef = useRef(0);
  const draggingPowerRef = useRef(false);

  const isMyTurn =
    match.mode === 'practice' || match.mode === 'tutorial'
      ? true
      : match.turn === localRole;
  const canShootNow = isMyTurn && !match.isShooting && !match.winner && !isPlacingCue;

  const cameraLabel =
    cameraPreset === 'angled' ? '立体' : cameraPreset === 'top' ? '俯视' : '球杆';

  // Power Bar Drag Handlers (Vertical in Landscape, Horizontal in Portrait)
  const updatePowerFromDrag = (clientX: number, clientY: number) => {
    const el = powerTrackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    let ratio = 0;
    if (isPortrait) {
      // Drag right-to-left OR left-to-right from start anchor: pulling right charges up, left cancels
      const delta = clientX - startCoordRef.current;
      const span = Math.max(120, rect.width * 0.78);
      ratio = Math.max(0, Math.min(1, delta / span));
    } else {
      // Vertical drag downward pulls cue stick back cleanly
      const delta = clientY - startCoordRef.current;
      const span = Math.max(130, rect.height * 0.78);
      ratio = Math.max(0, Math.min(1, delta / span));
    }
    activePowerRef.current = ratio;
    setPowerPct(Math.round(ratio * 100));
    onPullProgress(ratio);
  };

  const handlePowerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canShootNow) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingPowerRef.current = true;
    startCoordRef.current = isPortrait ? e.clientX : e.clientY;
    activePowerRef.current = 0.04;
    setPowerPct(4);
    onPullProgress(0.04);
  };

  const handlePowerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingPowerRef.current) return;
    updatePowerFromDrag(e.clientX, e.clientY);
  };

  const handlePowerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingPowerRef.current) return;
    draggingPowerRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const finalPower = activePowerRef.current;
    activePowerRef.current = 0;
    setPowerPct(0);
    onPullProgress(0);
    if (finalPower >= 0.07) {
      onShoot(finalPower);
    }
  };

  const turnStatusText = match.winner
    ? '对局结束'
    : match.isShooting
    ? '球体运动中'
    : !isMyTurn
    ? match.mode === 'ai'
      ? 'AI 思考瞄准中'
      : '对手回合'
    : isPlacingCue
    ? match.isBreakShot
      ? '第一步 · 点击开球区摆放白球'
      : '第一步 · 点击球桌任意位置摆球'
    : match.isBreakShot
    ? '第二步 · 瞄准并拉杆开球'
    : '你的回合 · 瞄准击球';

  const pulseRecent = hapticPulse && performance.now() - hapticPulse.at < 260;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between">
      {/* TOP BAR (Safe-area aware header, zero status-bar or notch occlusion) */}
      <header className="pointer-events-auto flex items-center justify-between gap-1.5 sm:gap-2 pt-[var(--hud-top)] pb-2 pl-[var(--hud-left)] pr-[var(--hud-right)] bg-[#0D1114]/92 border-b border-white/10">
        {/* Player 1 & Player 2 Match Strip */}
        <div className="flex items-center gap-1.5 sm:gap-4 min-w-0 flex-1">
          {/* Player 1 */}
          <div
            className={`flex flex-col min-w-0 flex-1 sm:flex-initial px-1.5 sm:px-2 py-1 rounded-lg border transition-colors overflow-hidden ${
              match.turn === 'player1' && !match.winner
                ? 'border-[#D4A853]/70 bg-[#D4A853]/10'
                : 'border-white/5 bg-white/[0.03]'
            }`}
          >
            <div className="flex items-center gap-1">
              <span className="text-[11px] sm:text-xs font-semibold text-[#F5F3EE] truncate max-w-[68px] sm:max-w-[120px]">
                {match.player1Name}
              </span>
              {match.mode !== 'practice' && match.mode !== 'tutorial' && (
                <span className="font-mono-tabular text-[10px] sm:text-[11px] text-[#D4A853] shrink-0">
                  {match.potsCount.player1}
                </span>
              )}
            </div>
            {match.mode !== 'practice' && match.mode !== 'tutorial' && (
              <GroupBallsStrip group={match.groups.player1} balls={balls} />
            )}
          </div>

          {/* Center Status */}
          <div className="hidden md:flex flex-col items-center px-2">
            <span className="text-xs font-medium text-[#F5F3EE] whitespace-nowrap">
              {turnStatusText}
            </span>
            {match.lastNotice && (
              <span className="text-[11px] text-amber-300 truncate max-w-[220px]">
                {match.lastNotice}
              </span>
            )}
          </div>

          {/* Player 2 (hidden in practice/tutorial) */}
          {match.mode !== 'practice' && match.mode !== 'tutorial' && (
            <div
              className={`flex flex-col min-w-0 flex-1 sm:flex-initial px-1.5 sm:px-2 py-1 rounded-lg border transition-colors overflow-hidden ${
                match.turn === 'player2' && !match.winner
                  ? 'border-[#D4A853]/70 bg-[#D4A853]/10'
                  : 'border-white/5 bg-white/[0.03]'
              }`}
            >
              <div className="flex items-center gap-1 justify-end">
                <span className="font-mono-tabular text-[10px] sm:text-[11px] text-[#D4A853] shrink-0">
                  {match.potsCount.player2}
                </span>
                <span className="text-[11px] sm:text-xs font-semibold text-[#F5F3EE] truncate max-w-[68px] sm:max-w-[120px]">
                  {match.player2Name}
                </span>
              </div>
              <GroupBallsStrip group={match.groups.player2} balls={balls} align="right" />
            </div>
          )}
        </div>

        {/* Right Utility Actions (>= 44px touch targets) */}
        <div className="flex items-center gap-1.5 shrink-0">
          {pulseRecent && (
            <span
              className="hidden sm:inline-block text-[11px] font-mono-tabular text-[#D4A853] pr-1"
              title="触感振动触发"
            >
              触感
            </span>
          )}
          <button
            type="button"
            onClick={onCycleCamera}
            className="min-h-[40px] px-2.5 rounded-lg bg-white/8 hover:bg-white/14 border border-white/10 text-xs font-medium text-[#F5F3EE] flex items-center gap-1.5 whitespace-nowrap"
            title="切换视角"
          >
            <Camera className="w-4 h-4 text-[#D4A853]" />
            <span className="hidden sm:inline">{cameraLabel}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSfx}
            className="min-w-[40px] min-h-[40px] rounded-lg bg-white/8 hover:bg-white/14 border border-white/10 flex items-center justify-center text-[#F5F3EE]"
            aria-label={sfxEnabled ? '静音' : '开启音效'}
          >
            {sfxEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>

          <button
            type="button"
            onClick={onOpenPause}
            className="min-w-[40px] min-h-[40px] px-2.5 rounded-lg bg-white/8 hover:bg-white/14 border border-white/10 flex items-center justify-center gap-1.5 text-xs font-medium text-[#F5F3EE]"
            aria-label="暂停"
          >
            <Pause className="w-4 h-4" />
            <span className="hidden sm:inline">暂停</span>
          </button>
        </div>
      </header>

      {/* Mobile Portrait/Compact Turn Banner (just below header, unobtrusive) */}
      <div className="md:hidden flex justify-center px-[var(--hud-left)] pt-1.5">
        <div className="px-3 py-1 rounded-lg bg-[#0D1114]/84 border border-white/10 text-center max-w-full">
          <span className="text-[11px] font-medium text-[#F5F3EE]">{turnStatusText}</span>
          {match.lastNotice && (
            <span className="block text-[10px] text-amber-300 truncate max-w-[85vw]">
              {match.lastNotice}
            </span>
          )}
        </div>
      </div>

      {/* Spacer for unobstructed 3D table center */}
      <div className="flex-1 relative">
        {/* LANDSCAPE RIGHT-THUMB VERTICAL PULL-TO-SHOOT POWER BAR */}
        {!isPortrait && (
          <div className="pointer-events-auto absolute right-[var(--hud-right)] top-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5">
            <div className="text-[11px] font-mono-tabular text-[#F5F3EE] bg-[#0D1114]/85 border border-white/10 px-2 py-0.5 rounded">
              {powerPct > 0 ? `${powerPct}%` : '力度'}
            </div>
            <div
              ref={powerTrackRef}
              onPointerDown={handlePowerDown}
              onPointerMove={handlePowerMove}
              onPointerUp={handlePowerUp}
              onPointerCancel={handlePowerUp}
              className={`relative w-12 sm:w-14 h-[clamp(112px,42dvh,224px)] rounded-2xl border select-none touch-none overflow-hidden transition-opacity ${
                canShootNow
                  ? 'bg-[#0D1114]/90 border-[#D4A853]/45 cursor-ns-resize opacity-100'
                  : 'bg-[#0D1114]/60 border-white/10 opacity-45 cursor-not-allowed'
              }`}
            >
              {/* Power fill */}
              <div
                className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 opacity-85 pointer-events-none"
                style={{ height: `${powerPct}%` }}
              />
              {/* Calibrated tick marks */}
              {[25, 50, 75].map((tick) => (
                <div
                  key={tick}
                  className="absolute left-2 right-2 h-px bg-white/25 pointer-events-none"
                  style={{ bottom: `${tick}%` }}
                />
              ))}
              {/* Mini 3D cue handle */}
              <div
                className="absolute left-1/2 -translate-x-1/2 w-9 sm:w-10 h-8 sm:h-10 rounded-xl bg-[#F5F3EE] border-2 border-[#0D1114] shadow-lg flex items-center justify-center pointer-events-none"
                style={{
                  top: `${Math.min(76, 6 + powerPct * 0.7)}%`,
                }}
              >
                <span className="w-5 h-1 rounded-full bg-[#1F2937]" />
              </div>
            </div>
            <span className="text-[10px] text-slate-300 bg-[#0D1114]/80 px-2 py-0.5 rounded">
              下滑蓄力
            </span>
          </div>
        )}

        {/* LANDSCAPE BOTTOM-CENTER STEP 1 PLACEMENT CONFIRM CTA */}
        {!isPortrait && isPlacingCue && (
          <div className="pointer-events-auto absolute bottom-[var(--hud-bottom)] left-1/2 -translate-x-1/2 max-w-[calc(100%-var(--hud-left)-var(--hud-right)-1rem)] flex items-center gap-3 bg-[#0D1114]/92 border border-emerald-500/45 rounded-2xl px-4 py-2 shadow-2xl">
            <span className="text-xs text-slate-200 whitespace-nowrap hidden sm:inline">
              点击或拖动球桌任意位置摆放白球
            </span>
            <button
              type="button"
              onClick={onConfirmPlacement}
              className="min-h-[42px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0D1114] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Check className="w-4 h-4" />
              确认摆球 · 操作球杆
            </button>
          </div>
        )}

        {/* LANDSCAPE BOTTOM-LEFT COMPACT TOOLS (Step 2 Cue Operations) */}
        {!isPortrait && !isPlacingCue && (
          <div className="pointer-events-auto absolute left-[var(--hud-left)] bottom-[var(--hud-bottom)] flex items-end gap-2">
            {showSpin && (
              <div className="mb-1">
                <SpinSelector
                  spinX={spinX}
                  spinY={spinY}
                  onChange={onSpinChange}
                  onClose={() => setShowSpin(false)}
                />
              </div>
            )}
            <div className="flex items-center gap-1.5 sm:gap-2 bg-[#0D1114]/88 border border-white/12 rounded-xl p-1.5">
              <button
                type="button"
                onClick={() => setShowSpin((v) => !v)}
                className={`min-h-[42px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors ${
                  showSpin || Math.hypot(spinX, spinY) > 0.12
                    ? 'bg-[#D4A853] text-[#0D1114]'
                    : 'bg-white/8 text-[#F5F3EE] hover:bg-white/14'
                }`}
              >
                <span className="relative w-5 h-5 rounded-full bg-[#F5F3EE] border border-black/30 inline-block">
                  <span
                    className="absolute w-1.5 h-1.5 rounded-full bg-red-600 -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${50 + spinX * 32}%`, top: `${50 - spinY * 32}%` }}
                  />
                </span>
                加塞
              </button>

              <button
                type="button"
                onClick={onToggleFineAim}
                className={`min-h-[42px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  fineAim
                    ? 'bg-emerald-500 text-[#0D1114]'
                    : 'bg-white/8 text-[#F5F3EE] hover:bg-white/14'
                }`}
              >
                <Crosshair className="w-4 h-4" />
                {fineAim ? '微调开启' : '微调'}
              </button>

              {match.ballInHand && isMyTurn && !match.isShooting && !match.winner && (
                <button
                  type="button"
                  onClick={onResetPlacement}
                  className="min-h-[42px] sm:min-h-[44px] px-2.5 sm:px-3 rounded-lg text-xs font-medium bg-white/8 text-emerald-300 hover:bg-white/14 flex items-center gap-1.5"
                >
                  <Move className="w-4 h-4" />
                  重新摆球
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* PORTRAIT BOTTOM THUMB-ZONE DOCK */}
      {isPortrait && (
        <div className="pointer-events-auto relative bg-[#0D1114]/94 border-t border-white/10 pt-2.5 pl-[var(--hud-left)] pr-[var(--hud-right)] pb-[var(--hud-bottom)]">
          {showSpin && !isPlacingCue && (
            <div className="absolute bottom-full left-[var(--hud-left)] mb-2 z-30">
              <SpinSelector
                spinX={spinX}
                spinY={spinY}
                onChange={onSpinChange}
                onClose={() => setShowSpin(false)}
              />
            </div>
          )}

          {isPlacingCue ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-slate-300 leading-snug">
                点击球桌任意位置摆球
              </span>
              <button
                type="button"
                onClick={onConfirmPlacement}
                className="min-h-[46px] px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0D1114] text-sm font-semibold flex items-center gap-1.5 shrink-0"
              >
                <Check className="w-4 h-4" />
                确认摆球
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {/* Spin Toggle */}
              <button
                type="button"
                onClick={() => setShowSpin((v) => !v)}
                className={`min-h-[46px] min-w-[44px] px-2 rounded-xl border flex flex-col items-center justify-center gap-0.5 shrink-0 ${
                  showSpin || Math.hypot(spinX, spinY) > 0.12
                    ? 'bg-[#D4A853] border-[#D4A853] text-[#0D1114]'
                    : 'bg-white/8 border-white/10 text-[#F5F3EE]'
                }`}
              >
                <span className="relative w-5 h-5 rounded-full bg-[#F5F3EE] border border-black/30">
                  <span
                    className="absolute w-1.5 h-1.5 rounded-full bg-red-600 -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${50 + spinX * 32}%`, top: `${50 - spinY * 32}%` }}
                  />
                </span>
                <span className="text-[10px] font-medium">加塞</span>
              </button>

              {/* Fine Aim Toggle */}
              <button
                type="button"
                onClick={onToggleFineAim}
                className={`min-h-[46px] min-w-[44px] px-2 rounded-xl border flex flex-col items-center justify-center gap-0.5 shrink-0 ${
                  fineAim
                    ? 'bg-emerald-500 border-emerald-400 text-[#0D1114]'
                    : 'bg-white/8 border-white/10 text-[#F5F3EE]'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="text-[10px] font-medium">{fineAim ? '微调中' : '微调'}</span>
              </button>

              {match.ballInHand && isMyTurn && !match.isShooting && !match.winner && (
                <button
                  type="button"
                  onClick={onResetPlacement}
                  className="min-h-[46px] min-w-[44px] px-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 flex flex-col items-center justify-center gap-0.5 shrink-0"
                >
                  <Move className="w-4 h-4" />
                  <span className="text-[10px] font-medium">重摆</span>
                </button>
              )}

              {/* Horizontal Pull-to-Shoot Power Bar */}
              <div
                ref={powerTrackRef}
                onPointerDown={handlePowerDown}
                onPointerMove={handlePowerMove}
                onPointerUp={handlePowerUp}
                onPointerCancel={handlePowerUp}
                className={`relative flex-1 h-[46px] rounded-xl border select-none touch-none overflow-hidden flex items-center justify-center ${
                  canShootNow
                    ? 'bg-white/[0.06] border-[#D4A853]/50 cursor-ew-resize'
                    : 'bg-white/[0.03] border-white/10 opacity-45 cursor-not-allowed'
                }`}
              >
                <div
                  className="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500 opacity-80 pointer-events-none"
                  style={{ width: `${powerPct}%` }}
                />
                <span className="relative z-10 text-xs font-medium text-[#F5F3EE] font-mono-tabular pointer-events-none">
                  {!canShootNow
                    ? match.isShooting
                      ? '等待停球...'
                      : '对手击球中'
                    : powerPct > 0
                    ? `蓄力 ${powerPct}% · 松手出杆`
                    : '向右滑拉杆蓄力 · 松手击球'}
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// Re-export helper so group ball count is clean if needed
export { getBallGroup };
