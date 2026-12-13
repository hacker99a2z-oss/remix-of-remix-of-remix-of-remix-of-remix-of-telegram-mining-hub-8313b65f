import { useState, type RefObject } from 'react';

function Pedal({ label, value, pedal, large }: { label: string; value: number; pedal: RefObject<number>; large?: boolean }) {
  const [down, setDown] = useState(false);
  const release = () => { setDown(false); if (pedal.current === value) pedal.current = 0; };
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={down}
      className={`relative touch-none select-none rounded-xl border-2 border-zinc-900 bg-linear-to-b from-zinc-500 to-zinc-800 transition-transform duration-100 ease-out ${large ? 'h-36 w-20' : 'h-24 w-16'} ${down ? 'translate-y-2 scale-95 shadow-sm brightness-90' : 'shadow-[0_8px_0_#18181b,0_10px_16px_rgba(0,0,0,.4)]'}`}
      onPointerDown={e => { e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); setDown(true); pedal.current = value; }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={e => e.preventDefault()}
    >
      <span aria-hidden="true" className="absolute inset-2 flex flex-col justify-evenly">
        {Array.from({ length: large ? 6 : 4 }, (_, i) => <span key={i} className="h-1 rounded-full bg-zinc-900/70" />)}
      </span>
    </button>
  );
}

export function CarPedals({ pedal }: { pedal: RefObject<number> }) {
  return (
    <div data-map-control className="absolute right-6 bottom-8 z-50 flex items-end gap-3">
      <Pedal label="পিছনে যাও" value={1} pedal={pedal} />
      <Pedal label="সামনে যাও" value={-1} pedal={pedal} large />
    </div>
  );
}
