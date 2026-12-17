import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  LogOut,
  Play,
  RotateCcw,
  Settings,
  Trophy,
  Vibrate,
  X,
} from 'lucide-react';
import { haptics } from '../game/haptics';
import { CLOTH_PALETTES } from '../game/textures';
import {
  ClothPreset,
  GameMode,
  GameSettings,
  HapticLevel,
  LeaderboardEntry,
  LightingPreset,
  MatchState,
  PlayerTurn,
} from '../game/types';

// 1. Pause & Quit Mid-Game Modal
export const PauseModal: React.FC<{
  mode: GameMode;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onOpenRules: () => void;
  onQuitToLobby: () => void;
}> = ({ mode, onResume, onRestart, onOpenSettings, onOpenRules, onQuitToLobby }) => {
  const [confirmQuit, setConfirmQuit] = useState(false);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 pt-[var(--hud-top)] pb-[var(--hud-bottom)] pl-[var(--hud-left)] pr-[var(--hud-right)]">
      <div className="w-full max-w-sm max-h-full overflow-y-auto rounded-2xl bg-[#13181D] border border-white/15 p-5 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display text-xl font-bold text-[#F5F3EE]">游戏暂停</h2>
          <button
            type="button"
            onClick={onResume}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/8 hover:bg-white/14 flex items-center justify-center text-slate-300"
            aria-label="继续"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full min-h-[46px] rounded-xl bg-[#D4A853] hover:bg-[#E2B765] text-[#0D1114] font-semibold text-sm flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" />
            继续对局
          </button>

          {mode !== 'lan' && (
            <button
              type="button"
              onClick={onRestart}
              className="w-full min-h-[44px] rounded-xl bg-white/8 hover:bg-white/14 text-[#F5F3EE] font-medium text-sm flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              重新开局
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full min-h-[44px] rounded-xl bg-white/8 hover:bg-white/14 text-[#F5F3EE] font-medium text-sm flex items-center justify-center gap-2"
          >
            <Settings className="w-4 h-4" />
            音效 / 光源 / 触感设置
          </button>

          <button
            type="button"
            onClick={onOpenRules}
            className="w-full min-h-[44px] rounded-xl bg-white/8 hover:bg-white/14 text-[#F5F3EE] font-medium text-sm flex items-center justify-center gap-2"
          >
            <BookOpen className="w-4 h-4" />
            查看完整规则说明
          </button>

          {!confirmQuit ? (
            <button
              type="button"
              onClick={() => setConfirmQuit(true)}
              className="w-full min-h-[44px] mt-1 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-medium text-sm flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              中途退出回到大厅
            </button>
          ) : (
            <div className="mt-1 p-3 rounded-xl bg-rose-950/50 border border-rose-500/40">
              <p className="text-xs text-rose-200 mb-2.5 text-center">
                {mode === 'lan'
                  ? '中途退出将断开当前联机房间并判负，确认退出吗？'
                  : '确认放弃当前对局返回大厅吗？'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmQuit(false)}
                  className="min-h-[38px] rounded-lg bg-white/10 text-xs font-medium text-[#F5F3EE]"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={onQuitToLobby}
                  className="min-h-[38px] rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white"
                >
                  确认退出
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// 2. Match Result Overlay
export const MatchResultModal: React.FC<{
  match: MatchState;
  localRole: PlayerTurn;
  onRematch: () => void;
  onQuitToLobby: () => void;
}> = ({ match, localRole, onRematch, onQuitToLobby }) => {
  const isWinner =
    match.mode === 'practice' || match.mode === 'tutorial'
      ? true
      : match.winner === localRole;
  const elapsedSec = Math.max(1, Math.round((Date.now() - match.startTime) / 1000));
  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 pt-[var(--hud-top)] pb-[var(--hud-bottom)] pl-[var(--hud-left)] pr-[var(--hud-right)]">
      <div className="w-full max-w-md max-h-full overflow-y-auto rounded-2xl bg-[#13181D] border border-[#D4A853]/35 p-5 sm:p-6 shadow-2xl text-center">
        <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-[#D4A853]/15 border border-[#D4A853]/40 flex items-center justify-center">
          <Trophy className={`w-7 h-7 ${isWinner ? 'text-[#D4A853]' : 'text-slate-400'}`} />
        </div>
        <h2 className="font-display text-2xl font-bold text-[#F5F3EE]">
          {match.mode === 'practice'
            ? '清台完成'
            : isWinner
            ? '本局胜利'
            : '惜败一局'}
        </h2>
        <p className="mt-1.5 text-sm text-slate-300">{match.winReason}</p>

        <div className="mt-5 grid grid-cols-3 gap-2.5 text-left">
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <div className="text-[11px] text-slate-400">己方进球</div>
            <div className="mt-0.5 text-lg font-bold font-mono-tabular text-[#F5F3EE]">
              {match.potsCount[localRole]}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <div className="text-[11px] text-slate-400">最高连杆</div>
            <div className="mt-0.5 text-lg font-bold font-mono-tabular text-[#D4A853]">
              {match.bestRun}
            </div>
          </div>
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3">
            <div className="text-[11px] text-slate-400">对局时长</div>
            <div className="mt-0.5 text-lg font-bold font-mono-tabular text-[#F5F3EE]">
              {mins}:{String(secs).padStart(2, '0')}
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onQuitToLobby}
            className="min-h-[46px] rounded-xl bg-white/8 hover:bg-white/14 text-sm font-medium text-[#F5F3EE]"
          >
            返回大厅
          </button>
          <button
            type="button"
            onClick={onRematch}
            className="min-h-[46px] rounded-xl bg-[#D4A853] hover:bg-[#E2B765] text-sm font-semibold text-[#0D1114]"
          >
            再来一局
          </button>
        </div>
      </div>
    </div>
  );
};

// 3. Complete Rules Manual Modal
export const RulesModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 pt-[var(--hud-top)] pb-[var(--hud-bottom)] pl-[var(--hud-left)] pr-[var(--hud-right)]">
      <div className="w-full max-w-2xl max-h-full flex flex-col rounded-2xl bg-[#13181D] border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="font-display text-lg font-bold text-[#F5F3EE]">
            标准八球台球规则与操作指南
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/8 hover:bg-white/14 flex items-center justify-center text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5 text-sm text-slate-300 leading-relaxed">
          <section>
            <h3 className="font-display text-base font-semibold text-[#D4A853] mb-1.5">
              1. 球组与开球规则
            </h3>
            <p>
              标准台面共 16 颗球：1 颗白色主球（母球）、1–7 号全色球、8 号黑球及 9–15 号花色球。开球时，白球置于开球线后方，需击中三角球堆并至少使一颗球落袋或让目标球触碰库边，否则判为开球犯规。
            </p>
          </section>

          <section>
            <h3 className="font-display text-base font-semibold text-[#D4A853] mb-1.5">
              2. 确定花色（开台分球）
            </h3>
            <p>
              开球结束后台面处于“开放球局”（未分花色）。双方均可击打除 8 号球外的任意球；某一方在无犯规的前提下率先合法打进一颗全色球（1–7）或花色球（9–15），即确定该组为己方目标花色，另一组归对手所有。
            </p>
          </section>

          <section>
            <h3 className="font-display text-base font-semibold text-[#D4A853] mb-1.5">
              3. 合法击球与犯规判定（自由球）
            </h3>
            <ul className="list-disc pl-5 space-y-1">
              <li>每次击球时，白球必须率先碰撞己方花色组内的目标球（未分花色前不能先碰 8 号球）。</li>
              <li>撞击后，必须至少有一颗球落袋，或白球/目标球触碰任意库边。</li>
              <li>若发生母球落袋、未击中目标球、先击中对手球或未吃库，均判为犯规。</li>
              <li>一方犯规后，对手获得「自由球」权利：第一步点击球桌任意合法空位摆球并点击「确认摆球」，第二步再操作球杆瞄准击球（出杆前仍可点击「重新摆球」调整）。</li>
            </ul>
          </section>

          <section>
            <h3 className="font-display text-base font-semibold text-[#D4A853] mb-1.5">
              4. 8 号球致胜与直接判负条件
            </h3>
            <ul className="list-disc pl-5 space-y-1">
              <li>当己方花色组的 7 颗球全部落袋后，即可合法击打 8 号黑球进袋赢下比赛。</li>
              <li>若未清空己方花色前意外打进 8 号球，或击打 8 号球时同时母球落袋/犯规，均直接判负。</li>
              <li>黄金开球：开球时未犯规且直接将 8 号球轰入袋中，直接获胜！</li>
            </ul>
          </section>

          <section>
            <h3 className="font-display text-base font-semibold text-[#D4A853] mb-1.5">
              5. 触屏操作与物理加塞技巧
            </h3>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong className="text-[#F5F3EE]">瞄准与微调</strong>：在桌面滑动即可瞄准；开启「微调」后可进行毫米级精准切角校准。</li>
              <li><strong className="text-[#F5F3EE]">拉杆蓄力</strong>：竖屏向右拖动底部力度条、横屏向下拖动右侧力度条蓄力，松手出杆；滑回 0% 可取消击球。</li>
              <li><strong className="text-[#F5F3EE]">高杆 / 低杆 / 偏塞</strong>：在「加塞」面板调整白球击打点，可做出走位跟进、强力拉杆回缩与库边变线。</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};

// 4. Leaderboard Modal
export const LeaderboardModal: React.FC<{
  currentPlayerName: string;
  onClose: () => void;
}> = ({ currentPlayerName, onClose }) => {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/leaderboard')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setEntries(Array.isArray(data.entries) ? data.entries : []);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError('无法连接排行榜服务器');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 pt-[var(--hud-top)] pb-[var(--hud-bottom)] pl-[var(--hud-left)] pr-[var(--hud-right)]">
      <div className="w-full max-w-2xl max-h-full flex flex-col rounded-2xl bg-[#13181D] border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-[#D4A853]" />
            <h2 className="font-display text-lg font-bold text-[#F5F3EE]">俱乐部积分排行榜</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/8 hover:bg-white/14 flex items-center justify-center text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 sm:p-5">
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-400">加载战绩数据中...</div>
          ) : error ? (
            <div className="py-12 text-center text-sm text-rose-400">{error}</div>
          ) : entries.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">暂无对局记录</div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="py-2.5 px-2 font-medium">名次</th>
                  <th className="py-2.5 px-2 font-medium">球手</th>
                  <th className="py-2.5 px-2 font-medium text-right">积分</th>
                  <th className="py-2.5 px-2 font-medium text-right">胜/负</th>
                  <th className="py-2.5 px-2 font-medium text-right hidden sm:table-cell">最高连杆</th>
                  <th className="py-2.5 px-2 font-medium text-right hidden sm:table-cell">最佳战绩</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {entries.map((row, idx) => {
                  const isMe =
                    row.playerName.toLowerCase() === currentPlayerName.trim().toLowerCase();
                  return (
                    <tr
                      key={row.id}
                      className={isMe ? 'bg-[#D4A853]/12' : 'hover:bg-white/[0.02]'}
                    >
                      <td className="py-3 px-2 font-mono-tabular font-bold text-[#D4A853]">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-2 font-medium text-[#F5F3EE]">
                        {row.playerName}
                        {isMe && (
                          <span className="ml-2 text-[11px] text-[#D4A853]">· 本机</span>
                        )}
                      </td>
                      <td className="py-3 px-2 text-right font-mono-tabular font-semibold text-[#F5F3EE]">
                        {row.rating}
                      </td>
                      <td className="py-3 px-2 text-right font-mono-tabular text-slate-300">
                        {row.wins} / {row.losses}
                      </td>
                      <td className="py-3 px-2 text-right font-mono-tabular text-slate-300 hidden sm:table-cell">
                        {row.bestRun}
                      </td>
                      <td className="py-3 px-2 text-right text-xs text-slate-400 hidden sm:table-cell">
                        {row.modeBest}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

// 5. Settings Modal (Sound, Music, Haptics Vibration, Lighting, Cloth, Aim Assist)
export const SettingsModal: React.FC<{
  settings: GameSettings;
  onUpdate: (patch: Partial<GameSettings>) => void;
  onClose: () => void;
}> = ({ settings, onUpdate, onClose }) => {
  const vibSupported = haptics.isSupported();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 pt-[var(--hud-top)] pb-[var(--hud-bottom)] pl-[var(--hud-left)] pr-[var(--hud-right)]">
      <div className="w-full max-w-lg max-h-full flex flex-col rounded-2xl bg-[#13181D]/96 border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="font-display text-lg font-bold text-[#F5F3EE]">游戏与仿真触感设置</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/8 hover:bg-white/14 flex items-center justify-center text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5 text-sm">
          {/* Haptics */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-[#F5F3EE] font-medium">
                <Vibrate className="w-4 h-4 text-[#D4A853]" />
                振动传感器仿真触感
              </div>
              <button
                type="button"
                onClick={() => haptics.pocketDrop()}
                className="text-xs text-[#D4A853] hover:underline px-2 py-1"
              >
                测试触感
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {([
                ['off', '关闭'],
                ['normal', '标准物理'],
                ['strong', '强力冲击'],
              ] as [HapticLevel, string][]).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onUpdate({ hapticLevel: val })}
                  className={`min-h-[40px] rounded-xl border text-xs font-medium transition-colors ${
                    settings.hapticLevel === val
                      ? 'bg-[#D4A853] border-[#D4A853] text-[#0D1114]'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              {vibSupported
                ? '已检测到设备振动器，出杆、撞球、吃库与落袋将触发实时振动波形。'
                : '当前浏览器未开放硬件振动接口，桌面端将通过视觉脉冲提示。'}
            </p>
          </div>

          {/* Lighting Preset */}
          <div>
            <div className="text-[#F5F3EE] font-medium mb-2">仿真光源氛围</div>
            <div className="grid grid-cols-3 gap-2">
              {([
                ['club', '俱乐部暖光'],
                ['championship', '锦标赛亮白'],
                ['lounge', '午夜爵士'],
              ] as [LightingPreset, string][]).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onUpdate({ lighting: val })}
                  className={`min-h-[40px] rounded-xl border text-xs font-medium transition-colors ${
                    settings.lighting === val
                      ? 'bg-[#D4A853] border-[#D4A853] text-[#0D1114]'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Table Cloth */}
          <div>
            <div className="text-[#F5F3EE] font-medium mb-2">台呢材质与色彩</div>
            <div className="grid grid-cols-3 gap-2">
              {(['emerald', 'sapphire', 'burgundy'] as ClothPreset[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onUpdate({ cloth: c })}
                  className={`min-h-[42px] rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors ${
                    settings.cloth === c
                      ? 'bg-white/15 border-[#D4A853] text-[#F5F3EE]'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/30"
                    style={{ backgroundColor: CLOTH_PALETTES[c].base }}
                  />
                  {CLOTH_PALETTES[c].label}
                </button>
              ))}
            </div>
          </div>

          {/* Audio Controls */}
          <div className="space-y-3 pt-1 border-t border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-[#F5F3EE] font-medium">物理撞击音效</span>
              <button
                type="button"
                onClick={() => onUpdate({ sfxEnabled: !settings.sfxEnabled })}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  settings.sfxEnabled
                    ? 'bg-emerald-500 text-[#0D1114]'
                    : 'bg-white/10 text-slate-300'
                }`}
              >
                {settings.sfxEnabled ? '已开启' : '已关闭'}
              </button>
            </div>
            {settings.sfxEnabled && (
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(e) => onUpdate({ sfxVolume: Number(e.target.value) })}
                className="w-full cue-slider"
              />
            )}

            <div className="flex items-center justify-between pt-2">
              <span className="text-[#F5F3EE] font-medium">俱乐部爵士背景音乐</span>
              <button
                type="button"
                onClick={() => onUpdate({ musicEnabled: !settings.musicEnabled })}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  settings.musicEnabled
                    ? 'bg-emerald-500 text-[#0D1114]'
                    : 'bg-white/10 text-slate-300'
                }`}
              >
                {settings.musicEnabled ? '播放中' : '已关闭'}
              </button>
            </div>
            {settings.musicEnabled && (
              <input
                type="range"
                min={0.05}
                max={0.8}
                step={0.05}
                value={settings.musicVolume}
                onChange={(e) => onUpdate({ musicVolume: Number(e.target.value) })}
                className="w-full cue-slider"
              />
            )}

            <div className="flex items-center justify-between pt-2">
              <span className="text-[#F5F3EE] font-medium">瞄准延长辅助线</span>
              <button
                type="button"
                onClick={() => onUpdate({ aimAssist: !settings.aimAssist })}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  settings.aimAssist
                    ? 'bg-emerald-500 text-[#0D1114]'
                    : 'bg-white/10 text-slate-300'
                }`}
              >
                {settings.aimAssist ? '已开启' : '纯手瞄'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
