import React, { useRef } from 'react';
import { RotateCcw } from 'lucide-react';

interface SpinSelectorProps {
  spinX: number;
  spinY: number;
  onChange: (x: number, y: number) => void;
  onClose: () => void;
}

export const SpinSelector: React.FC<SpinSelectorProps> = ({
  spinX,
  spinY,
  onChange,
  onClose,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.4;
    let dx = (clientX - cx) / maxR;
    let dy = -(clientY - cy) / maxR; // up is positive topspin
    const mag = Math.hypot(dx, dy);
    if (mag > 1) {
      dx /= mag;
      dy /= mag;
    }
    onChange(Number(dx.toFixed(2)), Number(dy.toFixed(2)));
  };

  const label =
    Math.hypot(spinX, spinY) < 0.15
      ? '中杆 (无旋转)'
      : `${spinY > 0.2 ? '高杆 ' : spinY < -0.2 ? '低杆 ' : ''}${
          spinX < -0.2 ? '左塞' : spinX > 0.2 ? '右塞' : ''
        }`.trim();

  return (
    <div className="w-56 rounded-2xl bg-[#13181D] border border-white/15 p-4 shadow-2xl">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-[#F5F3EE]">击球点调节</span>
        <button
          type="button"
          onClick={() => onChange(0, 0)}
          className="flex items-center gap-1 text-xs text-[#D4A853] hover:text-[#E5BE70] min-h-[28px] px-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          回中
        </button>
      </div>

      <div className="flex justify-center">
        <div
          ref={padRef}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            updateFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (e.buttons > 0 || e.pointerType === 'touch') {
              updateFromPointer(e.clientX, e.clientY);
            }
          }}
          className="relative w-32 h-32 rounded-full bg-gradient-to-br from-[#FAF7EE] via-[#ECE7D9] to-[#C8C0AE] border-2 border-white/20 shadow-inner cursor-crosshair touch-none"
        >
          {/* Crosshair */}
          <div className="absolute left-1/2 top-3 bottom-3 w-px bg-black/15 -translate-x-1/2 pointer-events-none" />
          <div className="absolute top-1/2 left-3 right-3 h-px bg-black/15 -translate-y-1/2 pointer-events-none" />
          {/* Safe strike boundary */}
          <div className="absolute inset-3 rounded-full border border-dashed border-black/20 pointer-events-none" />
          {/* Red strike dot */}
          <div
            className="absolute w-4 h-4 rounded-full bg-[#DC2626] border-2 border-white shadow pointer-events-none -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${50 + spinX * 36}%`,
              top: `${50 - spinY * 36}%`,
            }}
          />
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between text-xs text-slate-300">
        <span>{label}</span>
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[#F5F3EE] font-medium"
        >
          完成
        </button>
      </div>
    </div>
  );
};
