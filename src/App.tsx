import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BilliardCanvas } from './components/BilliardCanvas';
import { GameHUD } from './components/GameHUD';
import { LobbyOverlay } from './components/LobbyOverlay';
import {
  LeaderboardModal,
  MatchResultModal,
  PauseModal,
  RulesModal,
  SettingsModal,
} from './components/Modals';
import { TutorialOverlay } from './components/TutorialOverlay';
import { audio } from './game/audio';
import { haptics, HapticPulseVisual } from './game/haptics';
import { lanClient, LanEvent } from './game/lanClient';
import {
  applyShotToCueBall,
  BALL_RADIUS,
  computeAIShot,
  createInitialRack,
  createShotTracker,
  createTutorialRack,
  evaluateShotRules,
  findNearestValidCuePos,
  HEAD_STRING_X,
  ShotTracker,
  stepPhysics,
} from './game/physics';
import {
  AIDifficulty,
  BallState,
  CameraPreset,
  GameMode,
  GameSettings,
  LanRoomSummary,
  MatchState,
  PhysicsEvent,
  PlayerTurn,
  ShotInput,
  VfxEvent,
} from './game/types';

const SETTINGS_STORAGE_KEY = 'apex_cue_settings_v1';

const DEFAULT_SETTINGS: GameSettings = {
  sfxEnabled: true,
  musicEnabled: false,
  sfxVolume: 0.8,
  musicVolume: 0.3,
  hapticLevel: 'normal',
  lighting: 'club',
  cloth: 'emerald',
  aimAssist: true,
  playerName: '球手一号',
};

function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function createMatchState(
  mode: GameMode,
  difficulty: AIDifficulty,
  player1Name: string,
  player2Name: string
): MatchState {
  return {
    mode,
    difficulty,
    turn: 'player1',
    isBreakShot: mode !== 'tutorial',
    groups: { player1: null, player2: null },
    ballInHand: mode !== 'tutorial',
    isShooting: false,
    winner: null,
    winReason: null,
    lastNotice: mode === 'tutorial' ? '自由练习与引导台面' : null,
    foulCount: { player1: 0, player2: 0 },
    shotsTaken: { player1: 0, player2: 0 },
    potsCount: { player1: 0, player2: 0 },
    currentRun: 0,
    bestRun: 0,
    startTime: Date.now(),
    player1Name,
    player2Name,
  };
}

export function App() {
  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const [screen, setScreen] = useState<'lobby' | 'playing'>('lobby');
  const [isPortrait, setIsPortrait] = useState(
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false
  );
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('angled');
  const [fineAim, setFineAim] = useState(false);
  const [cuePlacementConfirmed, setCuePlacementConfirmed] = useState(false);
  const [spinX, setSpinX] = useState(0);
  const [spinY, setSpinY] = useState(0);

  // Modals & Overlays
  const [isPaused, setIsPaused] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);

  // Haptic visual indicator
  const [hapticPulse, setHapticPulse] = useState<HapticPulseVisual | null>(null);

  // LAN Multiplayer state
  const [lanConnected, setLanConnected] = useState(false);
  const [lanRooms, setLanRooms] = useState<LanRoomSummary[]>([]);
  const [hostingRoomCode, setHostingRoomCode] = useState<string | null>(null);
  const [lanError, setLanError] = useState<string | null>(null);
  const [localRole, setLocalRole] = useState<PlayerTurn>('player1');

  // Physics & Match Refs + React HUD Sync State
  const ballsRef = useRef<BallState[]>(createInitialRack());
  const aimAngleRef = useRef<number>(0);
  const pullBackRef = useRef<number>(0);
  const trackerRef = useRef<ShotTracker>(createShotTracker());
  const vfxQueueRef = useRef<VfxEvent[]>([]);

  const [match, setMatch] = useState<MatchState>(() =>
    createMatchState('ai', 'medium', settings.playerName, '中级 AI')
  );
  const matchRef = useRef<MatchState>(match);
  matchRef.current = match;

  const [hudBalls, setHudBalls] = useState<BallState[]>(() => ballsRef.current);
  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const localRoleRef = useRef(localRole);
  localRoleRef.current = localRole;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const cuePlacementConfirmedRef = useRef(cuePlacementConfirmed);
  cuePlacementConfirmedRef.current = cuePlacementConfirmed;

  // Sync audio & haptics with settings
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
    audio.configure({
      sfxEnabled: settings.sfxEnabled,
      musicEnabled: settings.musicEnabled,
      sfxVolume: settings.sfxVolume,
      musicVolume: settings.musicVolume,
    });
    haptics.setLevel(settings.hapticLevel);
  }, [settings]);

  // Pause audio in background (Home / app switch) and resume when returning
  useEffect(() => {
    const onVisibility = () => {
      audio.setBackgrounded(document.visibilityState === 'hidden');
    };
    const onPageHide = () => audio.setBackgrounded(true);
    const onPageShow = () => audio.setBackgrounded(false);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  useEffect(() => {
    haptics.onVisualPulse((pulse) => {
      setHapticPulse(pulse);
    });
    return () => haptics.onVisualPulse(null);
  }, []);

  // Actively track visualViewport dimensions & orientation on mobile devices
  useEffect(() => {
    const syncViewport = () => {
      const vv = window.visualViewport;
      const w = vv ? vv.width : window.innerWidth;
      const h = vv ? vv.height : window.innerHeight;
      document.documentElement.style.setProperty('--vvh', `${Math.round(h)}px`);
      document.documentElement.style.setProperty('--vvw', `${Math.round(w)}px`);
      setIsPortrait(h > w);
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('scroll', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('scroll', syncViewport);
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const recordMatchResult = useCallback(
    (finalMatch: MatchState) => {
      if (finalMatch.mode !== 'ai' && finalMatch.mode !== 'lan') return;
      const myRole = finalMatch.mode === 'ai' ? 'player1' : localRoleRef.current;
      const won = finalMatch.winner === myRole;
      const diffLabel =
        finalMatch.difficulty === 'easy'
          ? '初级 AI'
          : finalMatch.difficulty === 'medium'
          ? '中级 AI'
          : '大师 AI';
      const modeLabel = finalMatch.mode === 'lan' ? '局域网对战' : diffLabel;
      const delta =
        finalMatch.mode === 'lan'
          ? won
            ? 32
            : -14
          : won
          ? finalMatch.difficulty === 'hard'
            ? 35
            : finalMatch.difficulty === 'medium'
            ? 22
            : 14
          : -10;

      fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: settingsRef.current.playerName || '球手',
          won,
          bestRun: finalMatch.bestRun,
          modeLabel,
          ratingDelta: delta,
        }),
      }).catch(() => {});
    },
    []
  );

  // Execute a shot in physics world (used by local player, AI, and remote LAN player)
  const triggerShotSimulation = useCallback((shot: ShotInput, cuePos?: { x: number; z: number }) => {
    const balls = ballsRef.current;
    if (cuePos) {
      const cue = balls.find((b) => b.id === 0);
      if (cue) {
        cue.x = cuePos.x;
        cue.z = cuePos.z;
        cue.y = BALL_RADIUS;
        cue.pocketed = false;
      }
    }

    trackerRef.current = createShotTracker();
    applyShotToCueBall(balls, shot);
    const cueAfter = balls.find((b) => b.id === 0);
    if (cueAfter) {
      vfxQueueRef.current.push({
        kind: 'cue',
        x: cueAfter.x,
        z: cueAfter.z,
        impulse: shot.power,
      });
    }
    audio.playCueStrike(shot.power);
    haptics.cueStrike(shot.power);

    setCuePlacementConfirmed(false);
    setMatch((prev) => ({
      ...prev,
      isShooting: true,
      ballInHand: false,
      lastNotice: null,
      shotsTaken: {
        ...prev.shotsTaken,
        [prev.turn]: prev.shotsTaken[prev.turn] + 1,
      },
    }));
  }, []);

  // Main Physics Sub-Stepping Loop when balls are in motion
  useEffect(() => {
    if (screen !== 'playing' || !match.isShooting) return;

    let rafId = 0;
    let lastTime = performance.now();
    const events: PhysicsEvent[] = [];

    const stepLoop = (now: number) => {
      const dt = Math.min(0.033, (now - lastTime) / 1000);
      lastTime = now;

      if (isPausedRef.current && matchRef.current.mode !== 'lan') {
        rafId = requestAnimationFrame(stepLoop);
        return;
      }

      events.length = 0;
      const stillMoving = stepPhysics(ballsRef.current, dt, trackerRef.current, events);

      for (const ev of events) {
        if (ev.type === 'ball_hit') {
          audio.playBallHit(ev.impulse);
          haptics.ballCollision(ev.impulse);
          if (ev.impulse > 0.06 && ev.ballB !== undefined) {
            const bA = ballsRef.current.find((b) => b.id === ev.ballA);
            const bB = ballsRef.current.find((b) => b.id === ev.ballB);
            if (bA && bB) {
              vfxQueueRef.current.push({
                kind: 'hit',
                x: (bA.x + bB.x) * 0.5,
                z: (bA.z + bB.z) * 0.5,
                impulse: ev.impulse,
              });
            }
          }
        } else if (ev.type === 'cushion_hit') {
          audio.playCushionHit(ev.impulse);
          haptics.cushionBounce(ev.impulse);
          if (ev.impulse > 0.08) {
            const cb = ballsRef.current.find((b) => b.id === ev.ballA);
            if (cb) {
              vfxQueueRef.current.push({
                kind: 'cushion',
                x: cb.x,
                z: cb.z,
                impulse: ev.impulse,
              });
            }
          }
        } else if (ev.type === 'pocket') {
          audio.playPocketDrop();
          haptics.pocketDrop();
          if (ev.pocketIndex !== undefined) {
            vfxQueueRef.current.push({
              kind: 'pocket',
              x: 0,
              z: 0,
              impulse: ev.impulse,
              pocketIndex: ev.pocketIndex,
            });
          }
        }
      }

      if (stillMoving) {
        rafId = requestAnimationFrame(stepLoop);
      } else {
        // Shot finished -> evaluate 8-ball rules
        const currentMatch = matchRef.current;
        const outcome = evaluateShotRules(currentMatch, ballsRef.current, trackerRef.current);

        // Respawn cue ball if pocketed
        const cue = ballsRef.current.find((b) => b.id === 0);
        if (cue && (cue.pocketed || outcome.cuePocketed)) {
          const validPos = findNearestValidCuePos(ballsRef.current, HEAD_STRING_X, 0, false);
          cue.pocketed = false;
          cue.pocketIndex = -1;
          cue.dropProgress = 0;
          cue.y = BALL_RADIUS;
          cue.x = validPos.x;
          cue.z = validPos.z;
          cue.vx = 0;
          cue.vz = 0;
          cue.wx = 0;
          cue.wy = 0;
          cue.wz = 0;
        }

        if (outcome.foulReason && !outcome.winner) {
          audio.playFoul();
          haptics.foul();
        } else if (outcome.winner) {
          audio.playVictory();
          haptics.victory();
        }

        const shooter = currentMatch.turn;
        const legalPots = outcome.foulReason
          ? 0
          : outcome.pocketedBalls.filter((id) => id !== 8).length;
        const nextRun =
          outcome.nextTurn === shooter && !outcome.foulReason
            ? currentMatch.currentRun + legalPots
            : 0;
        const nextBestRun = Math.max(currentMatch.bestRun, nextRun);

        let notice: string | null = outcome.foulReason
          ? `${outcome.foulReason} · 对手获得自由球`
          : outcome.pocketedBalls.length > 0
          ? `漂亮进袋 ${outcome.pocketedBalls.map((id) => `${id}号`).join('、')}`
          : null;

        if (!currentMatch.groups.player1 && outcome.assignedGroups.player1) {
          const myGroup = outcome.assignedGroups[localRoleRef.current];
          notice = `花色已定：你负责${myGroup === 'solid' ? '全色球 (1-7)' : '花色球 (9-15)'}`;
        }

        const nextMatch: MatchState = {
          ...currentMatch,
          turn: outcome.nextTurn,
          isBreakShot: false,
          groups: outcome.assignedGroups,
          ballInHand: outcome.ballInHand,
          isShooting: false,
          winner: outcome.winner,
          winReason: outcome.winReason,
          lastNotice: notice,
          currentRun: nextRun,
          bestRun: nextBestRun,
          foulCount: outcome.foulReason
            ? {
                ...currentMatch.foulCount,
                [shooter]: currentMatch.foulCount[shooter] + 1,
              }
            : currentMatch.foulCount,
          potsCount: {
            ...currentMatch.potsCount,
            [shooter]: currentMatch.potsCount[shooter] + outcome.pocketedBalls.length,
          },
        };

        setMatch(nextMatch);
        setHudBalls([...ballsRef.current]);
        setCuePlacementConfirmed(false);
        setSpinX(0);
        setSpinY(0);

        if (nextMatch.winner) {
          recordMatchResult(nextMatch);
        }

        if (currentMatch.mode === 'lan' && shooter === localRoleRef.current) {
          lanClient.sendSettled(outcome.nextTurn, {
            balls: ballsRef.current.map((b) => ({ ...b })),
            match: nextMatch,
          });
        }
      }
    };

    rafId = requestAnimationFrame(stepLoop);
    return () => cancelAnimationFrame(rafId);
  }, [screen, match.isShooting, recordMatchResult]);

  // AI Turn Execution Choreography
  useEffect(() => {
    if (
      screen !== 'playing' ||
      match.mode !== 'ai' ||
      match.turn !== 'player2' ||
      match.isShooting ||
      match.winner ||
      isPaused
    ) {
      return;
    }

    let cancelled = false;
    let animId = 0;

    const thinkTimer = window.setTimeout(() => {
      if (cancelled) return;
      const plan = computeAIShot(ballsRef.current, matchRef.current, matchRef.current.difficulty);

      if (plan.cuePlacement) {
        const cue = ballsRef.current.find((b) => b.id === 0);
        if (cue) {
          cue.x = plan.cuePlacement.x;
          cue.z = plan.cuePlacement.z;
        }
      }

      const startAngle = aimAngleRef.current;
      let diff = plan.shot.angle - startAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const animStart = performance.now();
      const aimDur = 450;
      const pullDur = 360;

      const animateAI = (now: number) => {
        if (cancelled) return;
        const elapsed = now - animStart;
        if (elapsed < aimDur) {
          const t = elapsed / aimDur;
          const ease = 1 - Math.pow(1 - t, 3);
          aimAngleRef.current = startAngle + diff * ease;
          animId = requestAnimationFrame(animateAI);
        } else if (elapsed < aimDur + pullDur) {
          aimAngleRef.current = plan.shot.angle;
          const t = (elapsed - aimDur) / pullDur;
          pullBackRef.current = t * plan.shot.power;
          animId = requestAnimationFrame(animateAI);
        } else {
          pullBackRef.current = 0;
          triggerShotSimulation(plan.shot, plan.cuePlacement);
        }
      };
      animId = requestAnimationFrame(animateAI);
    }, 680);

    return () => {
      cancelled = true;
      clearTimeout(thinkTimer);
      cancelAnimationFrame(animId);
      pullBackRef.current = 0;
    };
  }, [screen, match.mode, match.turn, match.isShooting, match.winner, isPaused, triggerShotSimulation]);

  // Connect WebSocket for LAN Lobby & Multiplayer Synchronization
  useEffect(() => {
    lanClient.connect();
    const unsub = lanClient.subscribe((ev: LanEvent) => {
      if (ev.type === 'connected') {
        setLanConnected(true);
        lanClient.listRooms();
      } else if (ev.type === 'disconnected') {
        setLanConnected(false);
      } else if (ev.type === 'rooms_list') {
        setLanRooms(ev.rooms);
      } else if (ev.type === 'room_created') {
        setHostingRoomCode(ev.roomCode);
        setLocalRole(ev.role);
        setLanError(null);
      } else if (ev.type === 'room_ready') {
        setHostingRoomCode(null);
        setLanError(null);
        setLocalRole(ev.role);
        ballsRef.current = createInitialRack();
        aimAngleRef.current = 0;
        pullBackRef.current = 0;
        setHudBalls(ballsRef.current);
        setCuePlacementConfirmed(false);
        setMatch(createMatchState('lan', 'medium', ev.player1Name, ev.player2Name));
        setIsPaused(false);
        setScreen('playing');
      } else if (ev.type === 'aim_sync') {
        if (matchRef.current.turn !== localRoleRef.current) {
          aimAngleRef.current = ev.angle;
          pullBackRef.current = ev.pullBack;
        }
      } else if (ev.type === 'cue_move') {
        if (matchRef.current.turn !== localRoleRef.current) {
          const cue = ballsRef.current.find((b) => b.id === 0);
          if (cue) {
            cue.x = ev.x;
            cue.z = ev.z;
          }
        }
      } else if (ev.type === 'shot_executed') {
        if (matchRef.current.turn !== localRoleRef.current) {
          pullBackRef.current = 0;
          triggerShotSimulation(ev.shot, ev.cuePos);
        }
      } else if (ev.type === 'state_reconcile') {
        if (ev.snapshot?.balls && ev.snapshot?.match) {
          ballsRef.current = ev.snapshot.balls.map((b) => ({ ...b }));
          setHudBalls(ballsRef.current);
          setCuePlacementConfirmed(false);
          setMatch(ev.snapshot.match);
        }
      } else if (ev.type === 'opponent_left') {
        if (screenRef.current === 'playing' && matchRef.current.mode === 'lan') {
          setMatch((prev) => ({
            ...prev,
            isShooting: false,
            winner: localRoleRef.current,
            winReason: '对手已离开房间，你获得本局胜利',
          }));
        }
      } else if (ev.type === 'rematch_started') {
        ballsRef.current = createInitialRack();
        aimAngleRef.current = 0;
        pullBackRef.current = 0;
        setHudBalls(ballsRef.current);
        setCuePlacementConfirmed(false);
        setMatch((prev) =>
          createMatchState('lan', 'medium', prev.player1Name, prev.player2Name)
        );
        setIsPaused(false);
      } else if (ev.type === 'error') {
        setLanError(ev.message);
      }
    });
    return unsub;
  }, [triggerShotSimulation]);

  // Game Launchers
  const startAIMatch = useCallback(
    (difficulty: AIDifficulty) => {
      audio.unlock();
      const diffName =
        difficulty === 'easy'
          ? '初级 AI'
          : difficulty === 'medium'
          ? '中级 AI'
          : '大师 AI';
      ballsRef.current = createInitialRack();
      aimAngleRef.current = 0;
      pullBackRef.current = 0;
      setLocalRole('player1');
      setHudBalls(ballsRef.current);
      setCuePlacementConfirmed(false);
      setSpinX(0);
      setSpinY(0);
      setIsPaused(false);
      setMatch(
        createMatchState('ai', difficulty, settings.playerName || '球手', diffName)
      );
      setScreen('playing');
    },
    [settings.playerName]
  );

  const startPractice = useCallback(() => {
    audio.unlock();
    ballsRef.current = createInitialRack();
    aimAngleRef.current = 0;
    pullBackRef.current = 0;
    setLocalRole('player1');
    setHudBalls(ballsRef.current);
    setCuePlacementConfirmed(false);
    setSpinX(0);
    setSpinY(0);
    setIsPaused(false);
    setMatch(
      createMatchState('practice', 'medium', settings.playerName || '球手', '练习')
    );
    setScreen('playing');
  }, [settings.playerName]);

  const startTutorial = useCallback(() => {
    audio.unlock();
    ballsRef.current = createTutorialRack();
    const cue = ballsRef.current.find((b) => b.id === 0)!;
    const b1 = ballsRef.current.find((b) => b.id === 1)!;
    aimAngleRef.current = Math.atan2(b1.z - cue.z, b1.x - cue.x);
    pullBackRef.current = 0;
    setLocalRole('player1');
    setHudBalls(ballsRef.current);
    setCuePlacementConfirmed(false);
    setSpinX(0);
    setSpinY(0);
    setTutorialStep(0);
    setIsPaused(false);
    setMatch(
      createMatchState('tutorial', 'easy', settings.playerName || '球手', '教学')
    );
    setScreen('playing');
  }, [settings.playerName]);

  const handleRestartMatch = useCallback(() => {
    setIsPaused(false);
    if (match.mode === 'ai') {
      startAIMatch(match.difficulty);
    } else if (match.mode === 'practice') {
      startPractice();
    } else if (match.mode === 'tutorial') {
      startTutorial();
    } else if (match.mode === 'lan') {
      lanClient.sendRematch();
    }
  }, [match.mode, match.difficulty, startAIMatch, startPractice, startTutorial]);

  const handleQuitToLobby = useCallback(() => {
    if (match.mode === 'lan') {
      lanClient.leaveRoom();
    }
    setIsPaused(false);
    setHostingRoomCode(null);
    ballsRef.current = createInitialRack();
    setHudBalls(ballsRef.current);
    setScreen('lobby');
  }, [match.mode]);

  // Interactive Handlers from Canvas / HUD
  const handleAimChange = useCallback(
    (angle: number) => {
      aimAngleRef.current = angle;
      if (matchRef.current.mode === 'lan' && matchRef.current.turn === localRoleRef.current) {
        lanClient.sendAim(angle, pullBackRef.current);
      }
    },
    []
  );

  const handleCueBallMove = useCallback((x: number, z: number) => {
    const cue = ballsRef.current.find((b) => b.id === 0);
    if (cue) {
      cue.x = x;
      cue.z = z;
      if (matchRef.current.mode === 'lan' && matchRef.current.turn === localRoleRef.current) {
        lanClient.sendCueMove(x, z);
      }
    }
  }, []);

  const handlePullProgress = useCallback((power: number) => {
    pullBackRef.current = power;
    if (power > 0.08) {
      haptics.cueDrawTick(power);
    }
    if (matchRef.current.mode === 'lan' && matchRef.current.turn === localRoleRef.current) {
      lanClient.sendAim(aimAngleRef.current, power);
    }
  }, []);

  const handleShoot = useCallback(
    (power: number) => {
      const m = matchRef.current;
      if (m.isShooting || m.winner) return;
      if (m.ballInHand && !cuePlacementConfirmedRef.current) return;
      if (m.mode !== 'practice' && m.mode !== 'tutorial' && m.turn !== localRoleRef.current) {
        return;
      }

      const shot: ShotInput = {
        angle: aimAngleRef.current,
        power,
        spinX,
        spinY,
      };
      const cue = ballsRef.current.find((b) => b.id === 0);
      const cuePos = cue ? { x: cue.x, z: cue.z } : { x: HEAD_STRING_X, z: 0 };

      if (m.mode === 'lan') {
        lanClient.sendShot(shot, cuePos);
      }
      triggerShotSimulation(shot, cuePos);
    },
    [spinX, spinY, triggerShotSimulation]
  );

  const cycleCamera = useCallback(() => {
    setCameraPreset((prev) =>
      prev === 'angled' ? 'top' : prev === 'top' ? 'shooter' : 'angled'
    );
  }, []);

  const isMyTurnForCue =
    match.mode === 'practice' || match.mode === 'tutorial' || match.turn === localRole;

  const canInteractCanvas =
    screen === 'playing' &&
    !isPaused &&
    !match.isShooting &&
    !match.winner &&
    isMyTurnForCue;

  const isPlacingCue =
    screen === 'playing' &&
    match.ballInHand &&
    !cuePlacementConfirmed &&
    isMyTurnForCue &&
    !match.isShooting &&
    !match.winner;

  const playerGroup =
    match.mode === 'practice' || match.mode === 'tutorial'
      ? null
      : match.groups[localRole];

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0D1114] select-none">
      {/* Full-Viewport 3D WebGL Billiard Hall */}
      <BilliardCanvas
        ballsRef={ballsRef}
        aimAngleRef={aimAngleRef}
        pullBackRef={pullBackRef}
        vfxQueueRef={vfxQueueRef}
        canInteract={canInteractCanvas}
        isShooting={match.isShooting}
        ballInHand={match.ballInHand}
        isPlacingCue={isPlacingCue}
        isBreakShot={match.isBreakShot}
        playerGroup={playerGroup}
        cameraPreset={cameraPreset}
        lighting={settings.lighting}
        cloth={settings.cloth}
        aimAssist={settings.aimAssist}
        fineAim={fineAim}
        onAimChange={handleAimChange}
        onCueBallMove={handleCueBallMove}
        onOrientationChange={setIsPortrait}
      />

      {/* Lobby Screen */}
      {screen === 'lobby' && (
        <LobbyOverlay
          playerName={settings.playerName}
          onPlayerNameChange={(playerName) => updateSettings({ playerName })}
          onStartAI={startAIMatch}
          onStartPractice={startPractice}
          onStartTutorial={startTutorial}
          onOpenLeaderboard={() => setShowLeaderboard(true)}
          onOpenRules={() => setShowRules(true)}
          onOpenSettings={() => setShowSettings(true)}
          lanConnected={lanConnected}
          lanRooms={lanRooms}
          hostingRoomCode={hostingRoomCode}
          lanError={lanError}
          onCreateLanRoom={() => {
            setLanError(null);
            lanClient.createRoom(settings.playerName || '房主');
          }}
          onJoinLanRoom={(code) => {
            setLanError(null);
            lanClient.joinRoom(code, settings.playerName || '挑战者');
          }}
          onCancelLanRoom={() => {
            lanClient.leaveRoom();
            setHostingRoomCode(null);
          }}
          onRefreshLanRooms={() => lanClient.listRooms()}
        />
      )}

      {/* Active Game HUD (Adaptive Portrait & Landscape) */}
      {screen === 'playing' && (
        <GameHUD
          match={match}
          balls={hudBalls}
          localRole={localRole}
          isPortrait={isPortrait}
          cameraPreset={cameraPreset}
          fineAim={fineAim}
          isPlacingCue={isPlacingCue}
          spinX={spinX}
          spinY={spinY}
          sfxEnabled={settings.sfxEnabled}
          hapticPulse={hapticPulse}
          onCycleCamera={cycleCamera}
          onToggleFineAim={() => setFineAim((v) => !v)}
          onConfirmPlacement={() => setCuePlacementConfirmed(true)}
          onResetPlacement={() => setCuePlacementConfirmed(false)}
          onSpinChange={(x, y) => {
            setSpinX(x);
            setSpinY(y);
          }}
          onToggleSfx={() => updateSettings({ sfxEnabled: !settings.sfxEnabled })}
          onOpenPause={() => setIsPaused(true)}
          onPullProgress={handlePullProgress}
          onShoot={handleShoot}
        />
      )}

      {/* Interactive Tutorial Overlay */}
      {screen === 'playing' && match.mode === 'tutorial' && !isPaused && (
        <TutorialOverlay
          step={tutorialStep}
          onNext={() => {
            const next = Math.min(4, tutorialStep + 1);
            setTutorialStep(next);
            if (next === 3) {
              setCuePlacementConfirmed(false);
              setMatch((prev) => ({ ...prev, ballInHand: true }));
            }
          }}
          onPrev={() => setTutorialStep((s) => Math.max(0, s - 1))}
          onResetRack={startTutorial}
          onFinish={handleQuitToLobby}
        />
      )}

      {/* Pause & Mid-Game Quit Modal */}
      {screen === 'playing' && isPaused && (
        <PauseModal
          mode={match.mode}
          onResume={() => setIsPaused(false)}
          onRestart={handleRestartMatch}
          onOpenSettings={() => setShowSettings(true)}
          onOpenRules={() => setShowRules(true)}
          onQuitToLobby={handleQuitToLobby}
        />
      )}

      {/* Match Result Overlay */}
      {screen === 'playing' && match.winner && (
        <MatchResultModal
          match={match}
          localRole={localRole}
          onRematch={handleRestartMatch}
          onQuitToLobby={handleQuitToLobby}
        />
      )}

      {/* Rules, Leaderboard & Settings Modals */}
      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
      {showLeaderboard && (
        <LeaderboardModal
          currentPlayerName={settings.playerName}
          onClose={() => setShowLeaderboard(false)}
        />
      )}
      {showSettings && (
        <SettingsModal
          settings={settings}
          onUpdate={updateSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}

export default App;
