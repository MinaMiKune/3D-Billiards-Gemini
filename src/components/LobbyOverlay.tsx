import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  Copy,
  Download,
  GraduationCap,
  Settings,
  Trophy,
  Users,
  Wifi,
} from 'lucide-react';
import { usePWAInstall } from '../game/usePWAInstall';
import { AIDifficulty, LanRoomSummary } from '../game/types';

interface LobbyOverlayProps {
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  onStartAI: (difficulty: AIDifficulty) => void;
  onStartPractice: () => void;
  onStartTutorial: () => void;
  onOpenLeaderboard: () => void;
  onOpenRules: () => void;
  onOpenSettings: () => void;
  // LAN multiplayer props
  lanConnected: boolean;
  lanRooms: LanRoomSummary[];
  hostingRoomCode: string | null;
  lanError: string | null;
  onCreateLanRoom: () => void;
  onJoinLanRoom: (code: string) => void;
  onCancelLanRoom: () => void;
  onRefreshLanRooms: () => void;
}

export const LobbyOverlay: React.FC<LobbyOverlayProps> = ({
  playerName,
  onPlayerNameChange,
  onStartAI,
  onStartPractice,
  onStartTutorial,
  onOpenLeaderboard,
  onOpenRules,
  onOpenSettings,
  lanConnected,
  lanRooms,
  hostingRoomCode,
  lanError,
  onCreateLanRoom,
  onJoinLanRoom,
  onCancelLanRoom,
  onRefreshLanRooms,
}) => {
  const [aiDiff, setAiDiff] = useState<AIDifficulty>('medium');
  const [showLanPanel, setShowLanPanel] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const pwa = usePWAInstall();

  useEffect(() => {
    if (!showLanPanel) return;
    onRefreshLanRooms();
    fetch('/api/lan-info')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.urls)) setLanUrls(data.urls);
      })
      .catch(() => {});
  }, [showLanPanel, onRefreshLanRooms]);

  const copyInviteUrl = () => {
    const url = lanUrls[0] || window.location.href;
    navigator.clipboard?.writeText(url).then(() => {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    }).catch(() => {});
  };

  return (
    <div className="fixed inset-0 z-30 bg-[#090C0F]/72 overflow-y-auto pt-[var(--hud-top)] pb-[var(--hud-bottom)] pl-[var(--hud-left)] pr-[var(--hud-right)]">
      <div className="min-h-full flex items-center justify-center p-2 sm:p-4">
        <div className="w-full max-w-4xl rounded-3xl bg-[#11161B]/95 border border-white/12 p-4 sm:p-8 shadow-2xl">
        {/* Top Brand & Player Name Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/10">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F3EE]">
              巅峰桌球 · Apex Cue Club
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-400">
              3D 物理引擎 · 仿真光源与振动触感 · 横竖屏自适应
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-400 whitespace-nowrap" htmlFor="player-nick">
              球手昵称
            </label>
            <input
              id="player-nick"
              type="text"
              maxLength={16}
              value={playerName}
              onChange={(e) => onPlayerNameChange(e.target.value)}
              placeholder="输入昵称"
              className="w-36 sm:w-44 min-h-[40px] px-3 rounded-xl bg-white/6 border border-white/12 text-sm text-[#F5F3EE] focus:outline-none focus:border-[#D4A853]"
            />
          </div>
        </div>

        {/* Main Content: Mode Cards or LAN Room Lobby */}
        {!showLanPanel ? (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Single-Player vs AI (3 Difficulty Tiers) */}
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5 text-[#D4A853] mb-2">
                  <Bot className="w-5 h-5" />
                  <h2 className="font-display text-lg font-semibold text-[#F5F3EE]">
                    单人对战 AI
                  </h2>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed mb-4">
                  标准中式/美式 8 球规则，三档智能难度：从休闲练习到擅长走位与防犯规的职业大师。
                </p>

                <div className="grid grid-cols-3 gap-2 mb-4">
                  {([
                    ['easy', '初级 · 休闲'],
                    ['medium', '中级 · 进阶'],
                    ['hard', '大师 · 职业'],
                  ] as [AIDifficulty, string][]).map(([diff, label]) => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => setAiDiff(diff)}
                      className={`min-h-[42px] px-2 rounded-xl border text-xs font-medium transition-colors ${
                        aiDiff === diff
                          ? 'bg-[#D4A853] border-[#D4A853] text-[#0D1114] font-semibold'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onStartAI(aiDiff)}
                className="w-full min-h-[48px] rounded-xl bg-[#D4A853] hover:bg-[#E2B765] text-[#0D1114] font-semibold text-sm transition-colors"
              >
                开始单人 AI 对局
              </button>
            </div>

            {/* LAN Multiplayer & Solo Practice */}
            <div className="flex flex-col gap-4">
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2.5 text-emerald-400 mb-2">
                    <Users className="w-5 h-5" />
                    <h2 className="font-display text-lg font-semibold text-[#F5F3EE]">
                      局域网实时对战
                    </h2>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed mb-4">
                    同局域网 / Wi-Fi 手机或电脑创建 4 位房间号，实时同步瞄准角度、出杆力度与台面球局。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLanPanel(true)}
                  className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Wifi className="w-4 h-4" />
                  进入局域网大厅
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={onStartTutorial}
                  className="min-h-[48px] px-3 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-xs sm:text-sm font-medium text-[#F5F3EE] flex items-center justify-center gap-2"
                >
                  <GraduationCap className="w-4 h-4 text-[#D4A853]" />
                  新手游玩教程
                </button>
                <button
                  type="button"
                  onClick={onStartPractice}
                  className="min-h-[48px] px-3 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-xs sm:text-sm font-medium text-[#F5F3EE] flex items-center justify-center gap-2"
                >
                  自由练球
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* LAN MULTIPLAYER LOBBY */
          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wifi className={`w-4 h-4 ${lanConnected ? 'text-emerald-400' : 'text-amber-400'}`} />
                <h2 className="font-display text-lg font-semibold text-[#F5F3EE]">
                  局域网对战房间
                </h2>
                <span className="text-xs text-slate-400">
                  · {lanConnected ? '已连接联机服务' : '连接中...'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (hostingRoomCode) onCancelLanRoom();
                  setShowLanPanel(false);
                }}
                className="min-h-[38px] px-3 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-medium text-[#F5F3EE]"
              >
                返回模式选择
              </button>
            </div>

            {lanError && (
              <div className="px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                {lanError}
              </div>
            )}

            {hostingRoomCode ? (
              <div className="rounded-2xl bg-emerald-950/35 border border-emerald-500/35 p-5 text-center space-y-3">
                <div className="text-xs text-emerald-300">房间已创建 · 等待同网段对手加入</div>
                <div className="font-mono-tabular text-4xl font-bold tracking-widest text-[#F5F3EE]">
                  {hostingRoomCode}
                </div>
                {lanUrls.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <span className="text-xs text-slate-300 font-mono-tabular">
                      同 Wi-Fi 访问：{lanUrls[0]}
                    </span>
                    <button
                      type="button"
                      onClick={copyInviteUrl}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/16 text-xs text-[#F5F3EE] flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedUrl ? '已复制' : '复制地址'}
                    </button>
                  </div>
                )}
                <div>
                  <button
                    type="button"
                    onClick={onCancelLanRoom}
                    className="min-h-[40px] px-5 rounded-xl bg-white/10 hover:bg-white/16 text-xs font-medium text-slate-200"
                  >
                    取消房间
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-3">
                  <div className="text-sm font-medium text-[#F5F3EE]">创建房间或输入房号</div>
                  <button
                    type="button"
                    onClick={onCreateLanRoom}
                    className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white"
                  >
                    创建新房间 (房主先开球)
                  </button>

                  <div className="flex gap-2 pt-2 border-t border-white/10">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="输入 4 位房间号"
                      className="flex-1 min-h-[44px] px-3 rounded-xl bg-white/6 border border-white/12 font-mono-tabular text-sm text-[#F5F3EE] focus:outline-none focus:border-[#D4A853]"
                    />
                    <button
                      type="button"
                      disabled={joinCode.length < 4}
                      onClick={() => onJoinLanRoom(joinCode)}
                      className="min-h-[44px] px-4 rounded-xl bg-[#D4A853] hover:bg-[#E2B765] disabled:opacity-40 text-sm font-semibold text-[#0D1114]"
                    >
                      加入
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 flex flex-col">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-[#F5F3EE]">附近在线房间</span>
                    <button
                      type="button"
                      onClick={onRefreshLanRooms}
                      className="text-xs text-[#D4A853] hover:underline"
                    >
                      刷新
                    </button>
                  </div>
                  <div className="flex-1 max-h-36 overflow-y-auto space-y-2">
                    {lanRooms.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-400">
                        暂无等待中的房间，点击左侧创建一个吧
                      </div>
                    ) : (
                      lanRooms.map((rm) => (
                        <div
                          key={rm.roomCode}
                          className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/5 border border-white/8"
                        >
                          <div>
                            <div className="text-xs font-medium text-[#F5F3EE]">
                              {rm.hostName} 的球台
                            </div>
                            <div className="text-[11px] font-mono-tabular text-slate-400">
                              房号 {rm.roomCode} · {rm.players}/2 人
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={rm.players >= 2}
                            onClick={() => onJoinLanRoom(rm.roomCode)}
                            className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white"
                          >
                            {rm.players >= 2 ? '对战中' : '加入'}
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Bottom Action Strip: Leaderboard, Rules, Settings, PWA Install */}
        <div className="mt-6 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="min-h-[44px] px-3.5 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-medium text-[#F5F3EE] flex items-center gap-2"
            >
              <Trophy className="w-4 h-4 text-[#D4A853]" />
              排行榜
            </button>
            <button
              type="button"
              onClick={onOpenRules}
              className="min-h-[44px] px-3.5 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-medium text-[#F5F3EE] flex items-center gap-2"
            >
              <BookOpen className="w-4 h-4 text-[#D4A853]" />
              完整规则
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[44px] px-3.5 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-medium text-[#F5F3EE] flex items-center gap-2"
            >
              <Settings className="w-4 h-4 text-[#D4A853]" />
              音效与触感设置
            </button>
          </div>

          {!pwa.isInstalled && (pwa.isInstallable || pwa.isIOS) && (
            <button
              type="button"
              onClick={() => (pwa.isInstallable ? pwa.install() : setShowIOSGuide(true))}
              className="min-h-[44px] px-3.5 rounded-xl bg-white/8 hover:bg-white/14 border border-[#D4A853]/40 text-xs font-medium text-[#D4A853] flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              添加到手机桌面
            </button>
          )}
        </div>
        </div>
      </div>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 pt-[var(--hud-top)] pb-[var(--hud-bottom)] pl-[var(--hud-left)] pr-[var(--hud-right)]">
          <div className="w-full max-w-sm rounded-2xl bg-[#13181D] border border-white/15 p-5 text-sm text-slate-200">
            <h3 className="font-display text-base font-bold text-[#F5F3EE] mb-2">
              安装到主屏幕
            </h3>
            <p className="text-xs leading-relaxed text-slate-300">
              1. 点击浏览器底部的「分享」按钮。<br />
              2. 向下滑动并选择「添加到主屏幕」，即可全屏横竖屏畅玩。
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full min-h-[40px] rounded-xl bg-[#D4A853] text-[#0D1114] font-semibold text-xs"
            >
              知道了
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
