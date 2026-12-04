import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Coffee,
  Flame,
  Pause,
  Shield,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  formatBnNumber,
  toBnDigits,
  type GameHUDState,
  type LaneIndex,
  type ScorePopupEvent,
  type SpeechBubbleEvent,
} from '../game/types';

interface GameHUDProps {
  hud: GameHUDState;
  muted: boolean;
  dockCollapsed: boolean;
  speechBubbles: SpeechBubbleEvent[];
  scorePopups: ScorePopupEvent[];
  onToggleMute: () => void;
  onTogglePause: () => void;
  onToggleDock: () => void;
  onMoveLane: (delta: -1 | 1) => void;
  onSelectLane: (lane: LaneIndex) => void;
}

const BUBBLE_TONE: Record<SpeechBubbleEvent['tone'], string> = {
  good: 'border-emerald-400/80 bg-[#06291e]/95 text-emerald-100',
  power: 'border-amber-400/85 bg-[#2a1a05]/95 text-amber-100',
  bad: 'border-rose-400/90 bg-[#360d14]/95 text-rose-100',
  rush: 'border-teal-300/90 bg-[#062925]/95 text-teal-100',
};

export function GameHUD({
  hud,
  muted,
  dockCollapsed,
  speechBubbles,
  scorePopups,
  onToggleMute,
  onTogglePause,
  onToggleDock,
  onMoveLane,
  onSelectLane,
}: GameHUDProps) {
  if (hud.phase === 'title') {
    return null;
  }

  const lowHealth = hud.health <= 30;
  const lowEnergy = hud.energy <= 30;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Floating Speech Bubbles & Score Popups */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {speechBubbles.map((b) => (
          <div
            key={b.id}
            style={{
              left: `${b.xPct}%`,
              top: `${b.yPct}%`,
              transform: 'translate(-50%, -100%)',
            }}
            className={`bubble-pop absolute max-w-[260px] rounded-2xl border px-3 py-1.5 text-center text-xs font-bold shadow-xl ${BUBBLE_TONE[b.tone]}`}
          >
            {b.text}
          </div>
        ))}

        {scorePopups.map((p) => (
          <div
            key={p.id}
            style={{
              left: `${p.xPct}%`,
              top: `${p.yPct}%`,
              color: p.color,
              transform: 'translate(-50%, -50%)',
            }}
            className="popup-rise absolute font-display text-sm font-extrabold drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)] sm:text-base whitespace-nowrap"
          >
            {p.text}
          </div>
        ))}
      </div>

      {/* TOP HUD STRIP */}
      <div className="relative z-20 flex items-start justify-between gap-2 sm:gap-3">
        {/* Left: Lead Score / Leads / Streak */}
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/15 bg-[#0a1024]/94 px-3 py-1.5 shadow-xl sm:px-3.5 sm:py-2">
          <div>
            <div className="text-[10px] font-semibold text-amber-300/90 whitespace-nowrap">
              লিড স্কোর
            </div>
            <div className="font-display text-lg font-extrabold leading-none text-white tabular-nums sm:text-2xl">
              {formatBnNumber(hud.score)}
            </div>
          </div>

          <div className="h-7 w-px bg-white/12" />

          <div className="flex items-center gap-2.5 text-[11px] font-bold tabular-nums">
            <span className="text-emerald-300 whitespace-nowrap">
              লিড {formatBnNumber(hud.leads)}
            </span>
            <span className="hidden text-cyan-200 sm:inline whitespace-nowrap">
              স্ট্রিক {toBnDigits(hud.streak)}
            </span>
            {hud.multiplier > 1 && (
              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-[#1a1103] whitespace-nowrap">
                {toBnDigits(hud.multiplier)}x
              </span>
            )}
          </div>
        </div>

        {/* Center: Shift Clock */}
        <div className="pointer-events-auto hidden min-w-[200px] max-w-[250px] flex-1 flex-col gap-1 rounded-xl border border-white/15 bg-[#0a1024]/94 px-3.5 py-2 shadow-xl md:flex">
          <div className="flex items-center justify-between text-xs font-bold text-white">
            <span className="flex items-center gap-1.5 tabular-nums whitespace-nowrap">
              <Clock className="h-3.5 w-3.5 text-cyan-300" />
              {hud.shiftTimeLabel}
            </span>
            {hud.isOvertime && (
              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-[#1a1103]">
                ওভারটাইম
              </span>
            )}
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-orange-400 via-cyan-400 to-amber-200 transition-all duration-200"
              style={{ width: `${Math.round(hud.shiftProgress * 100)}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] font-semibold text-slate-400">
            <span>সন্ধ্যা ৭:০০</span>
            <span>ভোর ৫:০০</span>
          </div>
        </div>

        {/* Right: Account Health + Energy + Utility Buttons */}
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/15 bg-[#0a1024]/94 px-2.5 py-1.5 shadow-xl sm:px-3 sm:py-2">
          <div className="w-[72px] sm:w-[92px]">
            <div className="flex justify-between text-[10px] font-bold">
              <span className={lowHealth ? 'text-rose-300' : 'text-cyan-200'}>অ্যাকাউন্ট</span>
              <span className="text-white tabular-nums">{toBnDigits(Math.round(hud.health))}%</span>
            </div>
            <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  lowHealth ? 'bg-rose-500' : 'bg-cyan-400'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, Math.round(hud.health)))}%` }}
              />
            </div>
          </div>

          <div className="w-[72px] sm:w-[92px]">
            <div className="flex justify-between text-[10px] font-bold">
              <span className={lowEnergy ? 'text-rose-300' : 'text-amber-300'}>এনার্জি</span>
              <span className="text-white tabular-nums">{toBnDigits(Math.round(hud.energy))}%</span>
            </div>
            <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  lowEnergy ? 'bg-rose-500' : 'bg-amber-400'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, Math.round(hud.energy)))}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-1 border-l border-white/12 pl-1.5">
            <button
              type="button"
              onClick={onToggleMute}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-slate-800 text-slate-100 hover:bg-slate-700 cursor-pointer shrink-0"
              aria-label={muted ? 'সাউন্ড চালু করুন' : 'সাউন্ড বন্ধ করুন'}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onTogglePause}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-slate-800 text-slate-100 hover:bg-slate-700 cursor-pointer shrink-0"
              aria-label="বিরতি"
            >
              <Pause className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ACTIVE BUFF / EVENT BANNERS */}
      <div className="pointer-events-none fixed left-1/2 top-[76px] z-20 flex -translate-x-1/2 flex-wrap items-center justify-center gap-1.5">
        {hud.shiftCelebrationBanner && (
          <div className="flex items-center gap-1.5 rounded-xl border border-amber-300 bg-[#2a1c04]/95 px-3 py-1 text-xs font-bold text-amber-100 shadow-lg whitespace-nowrap">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            ভোর ৫:০০ বেজে গেছে, অফিস ছুটি!
          </div>
        )}
        {hud.slowMoTimeLeft > 0 && (
          <div className="flex items-center gap-1 rounded-lg border border-amber-300/80 bg-[#2b1a04]/95 px-2.5 py-1 text-[11px] font-bold text-amber-100 tabular-nums whitespace-nowrap">
            <Coffee className="h-3.5 w-3.5 text-amber-300" />
            স্লো-মো ফোকাস {toBnDigits(Math.ceil(hud.slowMoTimeLeft))}সে.
          </div>
        )}
        {hud.shieldTimeLeft > 0 && (
          <div className="flex items-center gap-1 rounded-lg border border-sky-300/80 bg-[#062038]/95 px-2.5 py-1 text-[11px] font-bold text-sky-100 tabular-nums whitespace-nowrap">
            <Shield className="h-3.5 w-3.5 text-sky-300" />
            প্রক্সি শিল্ড {toBnDigits(Math.ceil(hud.shieldTimeLeft))}সে.
          </div>
        )}
        {hud.luckEvent === 'hot_rush' && (
          <div className="flex items-center gap-1 rounded-lg border border-teal-300/80 bg-[#052924]/95 px-2.5 py-1 text-[11px] font-bold text-teal-100 tabular-nums whitespace-nowrap">
            <Flame className="h-3.5 w-3.5 text-teal-300" />
            হট রাশ ২x · {toBnDigits(Math.ceil(hud.luckEventTimeLeft))}সে.
          </div>
        )}
        {hud.luckEvent === 'shadowban' && (
          <div className="flex items-center gap-1 rounded-lg border border-rose-400/80 bg-[#320a12]/95 px-2.5 py-1 text-[11px] font-bold text-rose-100 tabular-nums whitespace-nowrap">
            <ShieldAlert className="h-3.5 w-3.5 text-rose-300" />
            শ্যাডোব্যান · {toBnDigits(Math.ceil(hud.luckEventTimeLeft))}সে.
          </div>
        )}
      </div>

      {/* BOTTOM LANE CONTROLS DOCK */}
      <div className="pointer-events-auto relative z-20 mx-auto flex flex-col items-center">
        <button
          type="button"
          onClick={onToggleDock}
          className="flex items-center gap-1 rounded-t-lg border border-b-0 border-white/15 bg-[#0a1024]/92 px-3 py-0.5 text-[10px] font-bold text-slate-200 hover:text-white cursor-pointer whitespace-nowrap"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3 w-3" />
              কন্ট্রোল দেখান
            </>
          ) : (
            <>
              <ChevronDown className="h-3 w-3" />
              কন্ট্রোল লুকান
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/15 bg-[#0a1024]/94 px-3 py-2 shadow-2xl">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onMoveLane(-1)}
                className="flex items-center gap-1 rounded-xl border border-white/15 bg-slate-800 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700 active:scale-95 cursor-pointer whitespace-nowrap"
              >
                <ChevronLeft className="h-4 w-4" />
                বামে
              </button>

              {(
                [
                  { lane: 0 as LaneIndex, label: 'বা' },
                  { lane: 1 as LaneIndex, label: 'মা' },
                  { lane: 2 as LaneIndex, label: 'ডা' },
                ] as const
              ).map((item) => (
                <button
                  key={item.lane}
                  type="button"
                  onClick={() => onSelectLane(item.lane)}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                    hud.lane === item.lane
                      ? 'border-cyan-200 bg-cyan-400 text-[#041d22]'
                      : 'border-white/12 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => onMoveLane(1)}
                className="flex items-center gap-1 rounded-xl border border-white/15 bg-slate-800 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700 active:scale-95 cursor-pointer whitespace-nowrap"
              >
                ডানে
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="hidden items-center gap-1.5 text-[10px] font-medium text-slate-400 sm:flex">
              <Zap className="h-3 w-3 text-amber-300" />
              <span>A / D বা বাম-ডান তীর · ১-২-৩ লেন · P বিরতি · M সাউন্ড · H লুকান</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
