import React from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

interface TutorialOverlayProps {
  step: number;
  onNext: () => void;
  onPrev: () => void;
  onResetRack: () => void;
  onFinish: () => void;
}

const TUTORIAL_STEPS = [
  {
    title: '01. 滑动桌面瞄准与微调',
    body: '直接在台球桌上滑动或点击目标球方向，即可旋转球杆并预览白球与目标球的碰撞延长线。需要极细微角度切球时，点击左下角「微调」按钮进入高精度慢速校准。',
    tip: '试试在球桌上拖动手指，将白色虚线对齐 1 号黄球！',
  },
  {
    title: '02. 击球点调节（高杆 / 低杆 / 加塞）',
    body: '点击「加塞」打开白球击球点面板：向上推为高杆（撞击后白球继续跟进），向下拉为低杆（撞击后白球回拉），左右偏移可施加旋转改变吃库反弹角度。',
    tip: '真实物理引擎会模拟滑行到滚动的摩擦力转换，红点白球清晰展示旋转轨迹。',
  },
  {
    title: '03. 拉杆蓄力与振动触感',
    body: '竖屏时在底部力度条向右滑动拉杆，横屏时在右侧力度条向下拉杆；蓄力时手机将产生递增微振反馈，撞击与落袋也会触发对应的真实物理振动波形。',
    tip: '现在拉动蓄力条并松手，将 1 号球击入底袋吧！若想取消出杆，滑回 0% 松手即可。',
  },
  {
    title: '04. 自由球分步摆球与视角切换',
    body: '获得自由球或开球时进入分步操作：第一步直接点击或拖动球桌任意合法位置放置白球，满意后点击「确认摆球」；第二步球杆出现后再瞄准拉杆出杆，也可随时点「重新摆球」微调。',
    tip: '右上角可切换「立体 / 俯视 / 球杆」视角，手机横竖屏自动适配。',
  },
  {
    title: '05. 标准 8 球胜负核心规则',
    body: '开球后率先合法打进全色球 (1-7) 或花色球 (9-15) 即确定己方花色；清空己方所有花色球后，再将 8 号黑球合法打入任意袋中即可获胜！',
    tip: '你已掌握全部核心操作！点击下方按钮重置球局或直接开始 AI 对战。',
  },
];

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  step,
  onNext,
  onPrev,
  onResetRack,
  onFinish,
}) => {
  const current = TUTORIAL_STEPS[Math.min(step, TUTORIAL_STEPS.length - 1)];
  const isLast = step >= TUTORIAL_STEPS.length - 1;

  return (
    <div className="fixed left-[var(--hud-left)] right-[var(--hud-right)] top-[calc(var(--hud-top)+3.65rem)] sm:left-auto sm:right-[calc(var(--hud-right)+4.5rem)] sm:top-[calc(var(--hud-top)+3.75rem)] sm:w-96 z-30 pointer-events-auto">
      <div className="rounded-2xl bg-[#11161B]/95 border border-[#D4A853]/35 p-3.5 sm:p-4 shadow-2xl max-h-[calc(var(--vvh,100dvh)-var(--hud-top)-var(--hud-bottom)-9rem)] overflow-y-auto">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-xs font-mono-tabular text-[#D4A853]">
            教学引导 {step + 1} / {TUTORIAL_STEPS.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onResetRack}
              className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/14 text-[11px] text-slate-200"
            >
              重置球形
            </button>
            <button
              type="button"
              onClick={onFinish}
              className="p-1.5 rounded-lg bg-white/8 hover:bg-white/14 text-slate-300"
              aria-label="退出教学"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <h3 className="font-display text-base font-semibold text-[#F5F3EE] mb-1.5">
          {current.title}
        </h3>
        <p className="text-xs leading-relaxed text-slate-300 mb-2">{current.body}</p>
        <p className="text-[11px] text-emerald-300/95 bg-emerald-950/50 border border-emerald-500/20 rounded-lg px-2.5 py-1.5 mb-3">
          {current.tip}
        </p>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={step === 0}
            onClick={onPrev}
            className="min-h-[38px] px-3 rounded-lg bg-white/8 hover:bg-white/14 disabled:opacity-35 text-xs font-medium text-[#F5F3EE] flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" />
            上一步
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={onFinish}
              className="min-h-[38px] px-4 rounded-lg bg-[#D4A853] hover:bg-[#E2B765] text-xs font-semibold text-[#0D1114]"
            >
              完成教学并回大厅
            </button>
          ) : (
            <button
              type="button"
              onClick={onNext}
              className="min-h-[38px] px-4 rounded-lg bg-[#D4A853] hover:bg-[#E2B765] text-xs font-semibold text-[#0D1114] flex items-center gap-1"
            >
              下一步
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
