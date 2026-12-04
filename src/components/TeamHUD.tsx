import {
  AlertTriangle,
  Armchair,
  ArrowUpFromLine,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  Copy,
  Crown,
  Flame,
  Hand,
  LogOut,
  Mic,
  MicOff,
  Monitor,
  Moon,
  Music,
  Pause,
  ShieldAlert,
  Sparkles,
  Trophy,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';
import { QUICK_EMOTES, type NetRoomSnapshot } from '../game/multiplayerTypes';
import type { TeamCameraPreset } from '../game/teamEngine';
import {
  isAlertState,
  type CoworkerOverlayMarker,
  type TeamBubbleEvent,
  type TeamHUDState,
  type TeamPopupEvent,
} from '../game/teamTypes';
import { formatBnNumber, toBnDigits } from '../game/types';
import type { VoiceStatus } from '../game/voiceChat';

interface TeamHUDProps {
  hud: TeamHUDState;
  muted: boolean;
  cameraPreset: TeamCameraPreset;
  dockCollapsed: boolean;
  bubbles: TeamBubbleEvent[];
  popups: TeamPopupEvent[];
  roomSnapshot: NetRoomSnapshot | null;
  myPlayerId: string | null;
  micEnabled: boolean;
  voiceStatus: VoiceStatus;
  voiceError: string | null;
  speakingPlayerIds: ReadonlySet<string>;
  onToggleMute: () => void;
  onToggleLofi: () => void;
  onToggleMic: () => void;
  onCollectDelivery: () => void;
  onTogglePause: () => void;
  onToggleDock: () => void;
  onCameraPreset: (preset: TeamCameraPreset) => void;
  onInteractCoworker: (id: number) => void;
  onInteractTeaCorner: () => void;
  onInteractNearest: () => void;
  onJoystickMove: (dx: number, dz: number) => void;
  onOpenLeaderboard: () => void;
  onMyTeaBreak: () => void;
  onReturnToDesk: () => void;
  onSendEmote: (emoteId: string) => void;
  onLeaveRoom: () => void;
  onCompleteTask: () => void;
  onRecoverOwnAccount: () => void;
  onChooseNap: () => void;
  onChooseTea: () => void;
  onStopNap: () => void;
  onDismissSleepChoice: () => void;
  onStandUp: () => void;
}

const BUBBLE_TONE: Record<TeamBubbleEvent['tone'], string> = {
  good: 'bg-[#06291e]/95 border-emerald-400/80 text-emerald-100',
  tea: 'bg-[#2a1a05]/95 border-amber-400/85 text-amber-100',
  sleep: 'bg-[#1f1238]/95 border-purple-400/85 text-purple-100',
  alert: 'bg-[#360d14]/95 border-rose-400/90 text-rose-100',
  cheer: 'bg-[#082b30]/95 border-cyan-400/85 text-cyan-100',
  rush: 'bg-[#062925]/95 border-teal-300/90 text-teal-100',
};

function getMarkerAction(m: CoworkerOverlayMarker): {
  label: string;
  badgeClass: string;
  urgent: boolean;
} | null {
  switch (m.state) {
    case 'asleep':
      return {
        label: 'নক করুন!',
        badgeClass: 'bg-purple-500 text-white border-purple-200',
        urgent: true,
      };
    case 'napping':
      return {
        label: 'লুকিয়ে ঘুম',
        badgeClass: 'bg-rose-600 text-white border-rose-200',
        urgent: !m.isSelf,
      };
    case 'alert_locked':
      return {
        label: 'লক ঠিক করুন',
        badgeClass: 'bg-rose-500 text-white border-rose-200',
        urgent: true,
      };
    case 'alert_suspended':
      return {
        label: 'সাসপেন্ডেড',
        badgeClass: 'bg-orange-500 text-white border-orange-200',
        urgent: true,
      };
    case 'alert_disabled':
      return {
        label: 'ডিজেবল্ড',
        badgeClass: 'bg-red-600 text-white border-red-200',
        urgent: true,
      };
    case 'brewing_tea':
      return {
        label: m.cheered ? 'দ্রুত চা' : 'উৎসাহ দিন',
        badgeClass: m.cheered
          ? 'bg-cyan-400 text-[#042024] border-cyan-100'
          : 'bg-amber-400 text-[#1d1202] border-amber-100',
        urgent: !m.cheered,
      };
    case 'walking_to_tea':
      return {
        label: m.cheered ? 'তাড়াতাড়ি!' : 'উৎসাহ!',
        badgeClass: m.cheered
          ? 'bg-cyan-400 text-[#042024] border-cyan-100'
          : 'bg-amber-400/95 text-[#1d1202] border-amber-200',
        urgent: false,
      };
    case 'walking_back':
      return {
        label: 'চা রেডি',
        badgeClass: 'bg-emerald-500 text-[#031d14] border-emerald-200',
        urgent: false,
      };
    case 'drowsy':
      return {
        label: 'চা পাঠান',
        badgeClass: 'bg-amber-500/95 text-[#1a1103] border-amber-200',
        urgent: false,
      };
    case 'roaming':
      return {
        label: 'হাঁটছে',
        badgeClass: 'bg-cyan-500/95 text-[#041d21] border-cyan-200',
        urgent: false,
      };
    default:
      if (m.teaBoostLeft > 0) {
        return {
          label: `২x ${toBnDigits(Math.ceil(m.teaBoostLeft))}সে.`,
          badgeClass: 'bg-amber-400 text-[#1a1103] border-amber-100',
          urgent: false,
        };
      }
      return null;
  }
}

function getShortStateLabel(m: CoworkerOverlayMarker): string {
  switch (m.state) {
    case 'asleep':
      return 'ঘুম';
    case 'napping':
      return 'লুকানো';
    case 'alert_disabled':
      return 'ব্যান';
    case 'alert_locked':
    case 'alert_suspended':
      return 'লক';
    case 'brewing_tea':
      return 'চা...';
    case 'walking_to_tea':
    case 'walking_back':
      return 'যাচ্ছে';
    case 'roaming':
      return 'হাঁটছে';
    default:
      if (m.teaBoostLeft > 0) return '২x';
      return `${toBnDigits(Math.round(m.energy))}%`;
  }
}

function getOwnAlertTitle(state: TeamHUDState['myState']): string {
  if (state === 'alert_disabled') return 'USA FB আইডি ডিজেবল্ড!';
  if (state === 'alert_suspended') return 'মার্কেটপ্লেস সাসপেন্ডেড!';
  return 'অ্যাকাউন্ট লকড!';
}

function getMobileActionLabel(
  tone: NonNullable<TeamHUDState['nearbyPrompt']>['tone'] | undefined,
): string {
  switch (tone) {
    case 'knock':
      return 'নক';
    case 'fix':
      return 'ঠিক';
    case 'tea':
      return 'চা';
    case 'sit':
      return 'বসুন';
    case 'lead':
      return 'টাস্ক';
    case 'cheer':
      return 'উৎসাহ';
    case 'delivery':
      return 'খাবার';
    case 'radio':
      return 'মিউজিক';
    default:
      return 'অ্যাকশন';
  }
}

function SoundWaveBars() {
  return (
    <span className="inline-flex h-2.5 items-end gap-[1.5px] shrink-0" aria-hidden="true">
      <span className="voice-wave-bar block h-2.5 w-[2px] rounded-full bg-emerald-300" />
      <span className="voice-wave-bar voice-wave-bar-2 block h-2.5 w-[2px] rounded-full bg-emerald-200" />
      <span className="voice-wave-bar voice-wave-bar-3 block h-2.5 w-[2px] rounded-full bg-emerald-300" />
    </span>
  );
}

export function TeamHUD({
  hud,
  muted,
  cameraPreset,
  dockCollapsed,
  bubbles,
  popups,
  roomSnapshot,
  myPlayerId,
  micEnabled,
  voiceStatus,
  voiceError,
  speakingPlayerIds,
  onToggleMute,
  onToggleLofi,
  onToggleMic,
  onCollectDelivery,
  onTogglePause,
  onToggleDock,
  onCameraPreset,
  onInteractCoworker,
  onInteractTeaCorner,
  onInteractNearest,
  onJoystickMove,
  onOpenLeaderboard,
  onMyTeaBreak,
  onReturnToDesk,
  onSendEmote,
  onLeaveRoom,
  onCompleteTask,
  onRecoverOwnAccount,
  onChooseNap,
  onChooseTea,
  onStopNap,
  onDismissSleepChoice,
  onStandUp,
}: TeamHUDProps) {
  const [boardOpen, setBoardOpen] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);

  // Mobile virtual thumb joystick state
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const updateJoystick = useCallback(
    (clientX: number, clientY: number) => {
      const el = joyBaseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = Math.max(24, rect.width * 0.36);
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      setJoyKnob({ x: dx, y: dy });
      const nx = dx / maxR;
      const nz = dy / maxR;
      if (Math.hypot(nx, nz) < 0.14) {
        onJoystickMove(0, 0);
      } else {
        onJoystickMove(nx, nz);
      }
    },
    [onJoystickMove],
  );

  const resetJoystick = useCallback(() => {
    joyPointerIdRef.current = null;
    setJoyKnob({ x: 0, y: 0 });
    onJoystickMove(0, 0);
  }, [onJoystickMove]);

  const sortedPlayers = useMemo(() => {
    if (!roomSnapshot) return [];
    return [...roomSnapshot.players].sort((a, b) => b.score - a.score || b.leads - a.leads);
  }, [roomSnapshot]);

  const isMulti = roomSnapshot !== null;
  const myMarker = hud.markers.find((m) => m.isSelf) ?? null;
  const isMyAvatarRoaming = myMarker?.state === 'roaming';
  const isMyAlert = isAlertState(hud.myState);

  const handleCopyCode = () => {
    if (!roomSnapshot) return;
    navigator.clipboard?.writeText(roomSnapshot.code).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1600);
  };

  if (hud.phase === 'title') {
    return null;
  }

  const moraleDanger = hud.morale <= 30;
  const energyDanger = hud.myEnergy < 40;
  const teaBoostActive = hud.myTeaBoostLeft > 0;
  const teaBusy = hud.activeTeaTrips > 0;
  const showTaskCard = !hud.showSleepChoice && !hud.isNapping && hud.phase === 'playing';
  const taskUrgent = (hud.activeTask?.timeLeft ?? 99) <= 4.2;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* 3D-Projected Coworker Status Markers (NO floating lead numbers above heads!) */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {hud.markers.map((m) => {
          if (!m.visible) return null;
          // Hide own overhead plate while seated in first-person desk POV
          if (cameraPreset === 'desk_pov' && hud.isSeatedAtOwnDesk && m.isSelf) return null;

          const action = getMarkerAction(m);
          const lowEnergy = m.energy < 35;
          const isPlayerOwned = m.ownerName !== null;
          const isSpeaking = Boolean(m.ownerPlayerId && speakingPlayerIds.has(m.ownerPlayerId));

          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onInteractCoworker(m.id)}
              style={{
                left: `${m.xPct}%`,
                top: `${m.yPct}%`,
                transform: 'translate(-50%, -100%)',
              }}
              className={`pointer-events-auto absolute flex flex-col items-center gap-0.5 cursor-pointer transition-transform hover:scale-105 ${
                action?.urgent || isSpeaking ? 'z-20' : m.isSelf ? 'z-20' : 'z-10'
              }`}
              title={`${m.name} — ইন্টারঅ্যাক্ট করতে ক্লিক করুন`}
            >
              {action && (
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-bold tracking-tight shadow-md whitespace-nowrap ${action.badgeClass}`}
                >
                  {action.label}
                </span>
              )}

              <div
                className={`flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 shadow-md transition-shadow ${
                  isSpeaking
                    ? 'voice-speaking-ring border-emerald-300 bg-[#052c1f]/96'
                    : m.isSelf
                      ? 'border-cyan-300 bg-[#07262d]/95'
                      : isPlayerOwned
                        ? 'border-teal-400/70 bg-[#081c2b]/92'
                        : 'border-white/15 bg-[#090f24]/88'
                }`}
              >
                {isSpeaking && <SoundWaveBars />}
                <span
                  className={`text-[10px] font-bold leading-none whitespace-nowrap ${
                    isSpeaking
                      ? 'text-emerald-200'
                      : m.isSelf
                        ? 'text-cyan-200'
                        : isPlayerOwned
                          ? 'text-teal-200'
                          : 'text-slate-100'
                  }`}
                >
                  {m.isSelf ? `${m.name} (আপনি)` : isPlayerOwned ? m.ownerName : m.name}
                </span>
                <span className="h-1.5 w-8 overflow-hidden rounded-full bg-slate-800">
                  <span
                    className={`block h-full transition-all duration-150 ${
                      m.state === 'brewing_tea'
                        ? 'bg-amber-400'
                        : m.teaBoostLeft > 0
                          ? 'bg-yellow-300'
                          : lowEnergy
                            ? 'bg-rose-500'
                            : m.energy < 60
                              ? 'bg-amber-400'
                              : 'bg-emerald-400'
                    }`}
                    style={{
                      width: `${
                        m.state === 'brewing_tea'
                          ? Math.max(8, Math.round(m.brewProgress * 100))
                          : Math.max(4, Math.round(m.energy))
                      }%`,
                    }}
                  />
                </span>
              </div>
            </button>
          );
        })}

        {/* Floating Cha Station helper label when hovered or a coworker is brewing */}
        {(teaBusy || hud.teaCornerHovered) &&
          hud.teaCornerScreen.xPct > 4 &&
          hud.teaCornerScreen.xPct < 96 &&
          hud.teaCornerScreen.yPct > 8 &&
          hud.teaCornerScreen.yPct < 88 && (
            <button
              type="button"
              onClick={onInteractTeaCorner}
              style={{
                left: `${hud.teaCornerScreen.xPct}%`,
                top: `${hud.teaCornerScreen.yPct}%`,
                transform: 'translate(-50%, -100%)',
              }}
              className="pointer-events-auto absolute z-20 flex items-center gap-1 rounded-lg border border-amber-300/90 bg-[#2a1904]/95 px-2.5 py-1 text-[11px] font-bold text-amber-100 shadow-lg hover:bg-amber-500 hover:text-[#1b1102] cursor-pointer whitespace-nowrap"
            >
              <Coffee className="h-3.5 w-3.5" />
              {teaBusy ? 'চা কর্নার · উৎসাহ দিন!' : 'চা কর্নার · চা বানান'}
            </button>
          )}

        {/* Floating 3:00 AM Kacchi Biryani & Singara Delivery Pickup Button */}
        {hud.deliveryActive &&
          !hud.deliveryCollected &&
          hud.deliveryScreen.visible &&
          hud.deliveryScreen.xPct > 3 &&
          hud.deliveryScreen.xPct < 97 &&
          hud.deliveryScreen.yPct > 8 &&
          hud.deliveryScreen.yPct < 88 && (
            <button
              type="button"
              onClick={onCollectDelivery}
              style={{
                left: `${hud.deliveryScreen.xPct}%`,
                top: `${hud.deliveryScreen.yPct}%`,
                transform: 'translate(-50%, -100%)',
              }}
              className="pointer-events-auto absolute z-25 flex items-center gap-1.5 rounded-xl border-2 border-amber-300 bg-[#253007]/96 px-3 py-1.5 text-[11px] font-extrabold text-amber-100 shadow-2xl transition hover:scale-105 hover:bg-amber-400 hover:text-[#1b1102] cursor-pointer whitespace-nowrap tabular-nums"
            >
              <UtensilsCrossed className="h-3.5 w-3.5 text-amber-300" />
              <span>
                🍛 বিরিয়ানি রিসিভ করুন ({toBnDigits(Math.max(1, Math.ceil(hud.deliveryTimeLeft)))}সে.)
              </span>
            </button>
          )}

        {/* 3D-Projected Bengali Speech Bubbles */}
        {bubbles.map((b) => (
          <div
            key={b.id}
            style={{
              left: `${b.xPct}%`,
              top: `${b.yPct}%`,
              transform: 'translate(-50%, -100%)',
            }}
            className={`bubble-pop absolute z-30 max-w-[270px] rounded-2xl border px-3 py-1.5 text-center shadow-xl ${BUBBLE_TONE[b.tone]}`}
          >
            <div className="text-[10px] font-bold tracking-wide opacity-80">{b.speaker}</div>
            <div className="text-[12px] font-bold leading-snug">{b.text}</div>
          </div>
        ))}

        {/* 3D-Projected Action Popups (knock / fix / fine / tea — never floating lead counts) */}
        {popups.map((p) => (
          <div
            key={p.id}
            style={{
              left: `${p.xPct}%`,
              top: `${p.yPct}%`,
              color: p.color,
              transform: 'translate(-50%, -50%)',
            }}
            className="popup-rise absolute z-30 font-display text-sm font-bold tracking-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)] sm:text-base whitespace-nowrap"
          >
            {p.text}
          </div>
        ))}
      </div>

      {/* TOP SINGLE-ROW HUD STRIP */}
      <div className="pointer-events-none relative z-20 flex items-start justify-between gap-2 sm:gap-3">
        {/* Left: Leads, Taka Balance & Compact Office Stats */}
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-white/15 bg-[#0a1024]/94 px-3 py-1.5 shadow-xl sm:gap-3.5 sm:px-3.5 sm:py-2">
          <div>
            <div className="text-[10px] font-semibold text-emerald-300/90 whitespace-nowrap">
              মোট লিড
            </div>
            <div className="font-display text-lg font-bold leading-none text-emerald-300 tabular-nums sm:text-2xl">
              {formatBnNumber(hud.leads)}
            </div>
          </div>

          <div className="h-7 w-px bg-white/12" />

          <div>
            <div className="text-[10px] font-semibold text-amber-300/90 whitespace-nowrap">
              ব্যালেন্স
            </div>
            <div className="font-display text-base font-bold leading-none text-amber-300 tabular-nums sm:text-xl whitespace-nowrap">
              ৳{formatBnNumber(hud.salaryTk)}
            </div>
          </div>

          <div className="hidden items-center gap-2.5 border-l border-white/12 pl-3 text-[11px] font-semibold text-slate-200 xl:flex tabular-nums">
            <span className="whitespace-nowrap text-cyan-200">
              আমার লিড {formatBnNumber(hud.myLeads)}
            </span>
            <span className="text-white/20">·</span>
            <span className="whitespace-nowrap text-white">
              স্কোর {formatBnNumber(hud.score)}
            </span>
            <span className="text-white/20">·</span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap text-amber-200">
              <Coffee className="h-3 w-3 text-amber-300" />
              চা {toBnDigits(hud.teasBrewed)}
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap text-purple-200">
              <Hand className="h-3 w-3 text-purple-300" />
              নক {toBnDigits(hud.deskKnocks)}
            </span>
            {hud.finesTotalTk > 0 && (
              <>
                <span className="text-white/20">·</span>
                <span className="whitespace-nowrap text-rose-300 font-bold">
                  ফাইন -৳{formatBnNumber(hud.finesTotalTk)}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Center: Shift Clock (সন্ধ্যা ৭:০০ → ভোর ৫:০০) */}
        <div className="pointer-events-auto hidden min-w-[205px] max-w-[250px] flex-1 flex-col gap-1 rounded-xl border border-white/15 bg-[#0a1024]/94 px-3.5 py-2 shadow-xl md:flex">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-white">
            <span className="flex items-center gap-1.5 whitespace-nowrap tabular-nums">
              <Clock className="h-3.5 w-3.5 text-cyan-300" />
              {hud.shiftTimeLabel}
            </span>
            {hud.isOvertime && (
              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-[#1a1103] whitespace-nowrap">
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
          <div className="flex items-center justify-between text-[10px] font-semibold text-slate-300/90 whitespace-nowrap">
            <span>সন্ধ্যা ৭:০০</span>
            <span className="text-cyan-200/90">{hud.skyPhaseLabel}</span>
            <span>ভোর ৫:০০</span>
          </div>
        </div>

        {/* Right: My Energy Bar, Office Morale Bar & Utility Buttons */}
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0a1024]/94 px-2.5 py-1.5 shadow-xl sm:gap-2.5 sm:px-3 sm:py-2">
          {/* My Energy */}
          <div className="w-[74px] sm:w-[100px]">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span
                className={`whitespace-nowrap ${
                  energyDanger
                    ? 'text-rose-300'
                    : teaBoostActive
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                }`}
              >
                এনার্জি
              </span>
              <span className="text-white tabular-nums">{toBnDigits(Math.round(hud.myEnergy))}%</span>
            </div>
            <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  energyDanger
                    ? 'bg-rose-500'
                    : teaBoostActive
                      ? 'bg-amber-300'
                      : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, Math.round(hud.myEnergy)))}%` }}
              />
            </div>
          </div>

          {/* Office Morale */}
          <div className="hidden w-[112px] sm:block">
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className={moraleDanger ? 'text-rose-300' : 'text-cyan-200'}>মনোবল</span>
              <span className="text-white tabular-nums">{toBnDigits(Math.round(hud.morale))}%</span>
            </div>
            <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  moraleDanger
                    ? 'bg-rose-500'
                    : hud.morale < 60
                      ? 'bg-amber-400'
                      : 'bg-cyan-400'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, Math.round(hud.morale)))}%` }}
              />
            </div>
            <div className="mt-0.5 text-[9px] font-semibold text-slate-300/90 tabular-nums whitespace-nowrap">
              {toBnDigits(hud.sleepingCount)} ঘুম · {toBnDigits(hud.alertCount)} লক
            </div>
          </div>

          <div className="flex items-center gap-1 border-l border-white/12 pl-1.5 sm:pl-2">
            {/* Offline Procedural Lofi Night Music Radio Toggle */}
            <button
              type="button"
              onClick={onToggleLofi}
              className={`flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                hud.lofiPlaying
                  ? 'border-amber-300/80 bg-amber-500/25 text-amber-100'
                  : 'border-white/12 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
              }`}
              title="রাতের লো-ফাই মিউজিক রেডিও (L)"
              aria-label={hud.lofiPlaying ? 'লো-ফাই মিউজিক বন্ধ করুন' : 'লো-ফাই মিউজিক চালু করুন'}
            >
              <Music className={`h-3.5 w-3.5 ${hud.lofiPlaying ? 'text-amber-300' : 'text-slate-300'}`} />
              <span className="hidden xl:inline">
                {hud.lofiPlaying ? 'লো-ফাই মিউজিক: চালু' : 'লো-ফাই মিউজিক: বন্ধ'}
              </span>
              <span className="hidden sm:inline xl:hidden">
                {hud.lofiPlaying ? 'লো-ফাই চালু' : 'লো-ফাই বন্ধ'}
              </span>
            </button>

            {/* Multiplayer WebRTC Voice Chat Mic Toggle */}
            {isMulti && (
              <button
                type="button"
                onClick={onToggleMic}
                disabled={voiceStatus === 'connecting'}
                className={`flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 ${
                  micEnabled
                    ? 'border-emerald-300 bg-emerald-500/25 text-emerald-100 shadow-[0_0_12px_rgba(16,185,129,0.45)]'
                    : 'border-white/15 bg-slate-800/90 text-slate-200 hover:bg-slate-700'
                }`}
                title="মাল্টিপ্লেয়ার ভয়েস চ্যাট মাইক চালু / মিউট"
                aria-label={micEnabled ? 'মাইক মিউট করুন' : 'মাইক চালু করুন'}
              >
                {micEnabled ? (
                  <>
                    <Mic className="h-3.5 w-3.5 text-emerald-300" />
                    <span className="hidden sm:inline">মাইক চালু</span>
                    {myPlayerId && speakingPlayerIds.has(myPlayerId) && <SoundWaveBars />}
                  </>
                ) : (
                  <>
                    <MicOff className="h-3.5 w-3.5 text-slate-300" />
                    <span className="hidden sm:inline">
                      {voiceStatus === 'connecting' ? 'সংযোগ...' : 'মিউট'}
                    </span>
                  </>
                )}
              </button>
            )}

            {isMulti && roomSnapshot && (
              <button
                type="button"
                onClick={() => setBoardOpen((prev) => !prev)}
                className={`flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  boardOpen
                    ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100'
                    : 'border-white/15 bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                }`}
                title="টিম স্কোরবোর্ড"
              >
                <Users className="h-3.5 w-3.5 text-cyan-300" />
                <span className="hidden sm:inline tabular-nums">
                  {toBnDigits(roomSnapshot.code)}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-slate-800/90 text-amber-300 hover:bg-slate-700 cursor-pointer shrink-0"
              title="গ্লোবাল লিডারবোর্ড"
              aria-label="গ্লোবাল লিডারবোর্ড"
            >
              <Trophy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-slate-800/90 text-slate-100 hover:bg-slate-700 cursor-pointer shrink-0"
              title={muted ? 'সাউন্ড চালু করুন (M)' : 'সাউন্ড বন্ধ করুন (M)'}
              aria-label={muted ? 'সাউন্ড চালু করুন' : 'সাউন্ড বন্ধ করুন'}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            {isMulti ? (
              <button
                type="button"
                onClick={onLeaveRoom}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-400/35 bg-rose-950/80 text-rose-200 hover:bg-rose-900 cursor-pointer shrink-0"
                title="রুম ছাড়ুন"
                aria-label="রুম ছাড়ুন"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onTogglePause}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-slate-800/90 text-slate-100 hover:bg-slate-700 cursor-pointer shrink-0"
                title="বিরতি (P)"
                aria-label="বিরতি"
              >
                <Pause className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* MOBILE COMPACT SHIFT CLOCK ROW */}
      <div className="pointer-events-none relative z-20 mt-1.5 flex items-center justify-center md:hidden">
        <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#0a1024]/92 px-2.5 py-1 text-[11px] font-bold text-white shadow-md tabular-nums whitespace-nowrap">
          <Clock className="h-3 w-3 text-cyan-300" />
          <span>{hud.shiftTimeLabel}</span>
          <span className="text-white/25">·</span>
          <span className="text-cyan-200">{hud.skyPhaseLabel}</span>
          <span className="text-white/25">·</span>
          <span className={moraleDanger ? 'text-rose-300' : 'text-slate-200'}>
            মনোবল {toBnDigits(Math.round(hud.morale))}%
          </span>
        </div>
      </div>

      {/* TOP ALERT BANNERS (Boss Entry / 3 AM Biryani / Fine Alarm / Shift Celebration / Hot Rush / Shadowban) */}
      <div className="pointer-events-none fixed left-1/2 top-[76px] z-30 flex w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2 flex-col items-center gap-1.5 sm:top-[78px]">
        {hud.bossAlertBanner && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-xl border-2 border-red-400 bg-[#4c0519]/96 px-3.5 py-2 text-center text-xs font-extrabold text-red-50 shadow-2xl sm:text-sm">
            <span>🚨 {hud.bossAlertBanner}</span>
            {(hud.bossPhase === 'warning' || hud.bossPhase === 'patrolling') && (
              <span className="rounded-md border border-red-300/60 bg-red-600/60 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums whitespace-nowrap">
                {hud.bossPhase === 'warning' ? 'ঢুকছেন' : 'টহল'}{' '}
                {toBnDigits(Math.max(1, Math.ceil(hud.bossTimeLeft)))} সে.
              </span>
            )}
            {(hud.bossPhase === 'warning' || hud.bossPhase === 'patrolling') &&
              !hud.isSeatedAtOwnDesk && (
                <button
                  type="button"
                  onClick={onReturnToDesk}
                  className="rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-[#1a1103] hover:bg-amber-300 cursor-pointer whitespace-nowrap shrink-0"
                >
                  সিটে বসুন (R)
                </button>
              )}
          </div>
        )}

        {hud.deliveryBanner && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-xl border-2 border-amber-300 bg-[#1f2908]/96 px-3.5 py-2 text-center text-xs font-extrabold text-amber-100 shadow-2xl sm:text-sm">
            <span>🍛 {hud.deliveryBanner}</span>
            {hud.deliveryActive && !hud.deliveryCollected && (
              <button
                type="button"
                onClick={onCollectDelivery}
                className="rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-[#1a1103] hover:bg-amber-300 cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
              >
                দরজায় যান ({toBnDigits(Math.max(1, Math.ceil(hud.deliveryTimeLeft)))}সে.)
              </button>
            )}
          </div>
        )}

        {hud.fineAlertBanner && (
          <div className="flex items-center gap-2 rounded-xl border-2 border-rose-400 bg-[#450a0a]/96 px-4 py-2 text-center text-xs font-bold text-rose-100 shadow-2xl sm:text-sm">
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-300" />
            <span>{hud.fineAlertBanner}</span>
          </div>
        )}

        {voiceError && (
          <div className="flex items-center gap-1.5 rounded-lg border border-amber-400/80 bg-[#2a1704]/95 px-3 py-1 text-[11px] font-bold text-amber-100 shadow-lg">
            <MicOff className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span>{voiceError}</span>
          </div>
        )}

        {hud.shiftCelebrationBanner && (
          <div className="flex items-center gap-2 rounded-xl border-2 border-amber-300 bg-[#2a1c04]/96 px-4 py-2 text-center text-xs font-bold text-amber-100 shadow-2xl sm:text-sm">
            <Sparkles className="h-4 w-4 shrink-0 text-amber-300" />
            <span>ভোর ৫:০০ বেজে গেছে, অফিস ছুটি! · +৳৫০০ বোনাস · ওভারটাইম চালু</span>
          </div>
        )}

        {hud.luckEvent === 'hot_rush' && (
          <div className="flex items-center gap-1.5 rounded-lg border border-teal-300/80 bg-[#052924]/95 px-3 py-1 text-[11px] font-bold text-teal-100 shadow-lg tabular-nums whitespace-nowrap">
            <Flame className="h-3.5 w-3.5 text-teal-300" />
            <span>
              হট লিস্টিং রাশ! (২x লিড) · {toBnDigits(Math.ceil(hud.luckEventTimeLeft))} সে.
            </span>
          </div>
        )}

        {hud.luckEvent === 'shadowban' && (
          <div className="flex items-center gap-1.5 rounded-lg border border-rose-400/80 bg-[#320a12]/95 px-3 py-1 text-[11px] font-bold text-rose-100 shadow-lg tabular-nums whitespace-nowrap">
            <AlertTriangle className="h-3.5 w-3.5 text-rose-300" />
            <span>
              সতর্কতা: শ্যাডোব্যান চলছে · আইডি লক ঝুঁকি বেশি ·{' '}
              {toBnDigits(Math.ceil(hud.luckEventTimeLeft))} সে.
            </span>
          </div>
        )}
      </div>

      {/* MULTIPLAYER LIVE SHARED SCOREBOARD DRAWER */}
      {isMulti && roomSnapshot && boardOpen && (
        <aside className="pointer-events-auto fixed right-2.5 top-[108px] z-20 hidden w-[232px] rounded-xl border border-cyan-400/35 bg-[#081024]/94 p-2.5 shadow-xl lg:block">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
            <div>
              <div className="text-[11px] font-bold text-cyan-200">Metabriz IT স্কোরবোর্ড</div>
              <div className="text-[10px] font-semibold text-slate-300 tabular-nums">
                রুম {toBnDigits(roomSnapshot.code)} · {toBnDigits(roomSnapshot.players.length)}/৭
                অনলাইন
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="flex items-center gap-1 rounded-md border border-white/15 bg-slate-800/90 px-2 py-1 text-[10px] font-bold text-slate-100 hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedCode ? (
                <>
                  <Check className="h-3 w-3 text-emerald-300" />
                  কপি হয়েছে
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3 text-cyan-300" />
                  কপি
                </>
              )}
            </button>
          </div>
          <ul className="mt-1.5 max-h-[190px] space-y-1 overflow-y-auto pr-0.5">
            {sortedPlayers.map((p, idx) => {
              const isMe = p.id === myPlayerId;
              const talking = speakingPlayerIds.has(p.id);
              return (
                <li
                  key={p.id}
                  className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${
                    talking
                      ? 'border-emerald-400 bg-emerald-500/20 text-white shadow-[0_0_10px_rgba(16,185,129,0.4)]'
                      : isMe
                        ? 'border-cyan-400/60 bg-cyan-500/15 text-white'
                        : 'border-white/8 bg-slate-900/80 text-slate-200'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-1">
                    <span className="w-3.5 text-[10px] font-bold text-slate-400 tabular-nums">
                      {toBnDigits(idx + 1)}.
                    </span>
                    {talking && <SoundWaveBars />}
                    <span className="truncate font-bold">
                      {p.name}
                      {isMe ? ' (আপনি)' : ''}
                    </span>
                    {p.isHost && (
                      <span
                        title="হোস্ট"
                        className="inline-flex shrink-0 items-center text-amber-300"
                      >
                        <Crown className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 text-[10px] font-bold tabular-nums">
                    <span className="text-emerald-300">{formatBnNumber(p.leads)} লিড</span>
                    <span className="text-amber-300">৳{formatBnNumber(p.salaryTk)}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>
      )}

      {/* INTERACTIVE MONITOR TASK CARD / OWN ACCOUNT RECOVERY CARD */}
      {showTaskCard && (isMyAlert || hud.activeTask || hud.lastTaskFlash) && (
        <div
          className={`pointer-events-auto fixed left-1/2 z-25 w-[calc(100%-1.5rem)] max-w-[330px] -translate-x-1/2 sm:left-auto sm:right-4 sm:translate-x-0 ${
            dockCollapsed ? 'bottom-16' : 'bottom-[152px] sm:bottom-[142px]'
          }`}
        >
          {isMyAlert ? (
            <div className="rounded-2xl border-2 border-rose-400 bg-[#3a0a12]/96 p-3.5 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-200">
                  <ShieldAlert className="h-4 w-4 text-rose-300" />
                  {getOwnAlertTitle(hud.myState)}
                </span>
                <span className="rounded bg-rose-500/30 px-1.5 py-0.5 text-[10px] font-bold text-rose-100 whitespace-nowrap">
                  সতর্কতা
                </span>
              </div>
              <p className="mt-1.5 text-sm font-bold text-white">“আজিব বাত তো!”</p>
              <p className="mt-0.5 text-[11px] text-rose-100/90">
                সময়মতো কাজ না করায় USA মার্কেটপ্লেস অ্যাকাউন্ট বন্ধ হয়ে গেছে।
              </p>
              <button
                type="button"
                onClick={onRecoverOwnAccount}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-3 py-2 text-xs font-bold text-[#042116] shadow-md transition hover:bg-emerald-300 cursor-pointer whitespace-nowrap"
              >
                <Wrench className="h-3.5 w-3.5" />
                নতুন ব্যাকআপ আইডি ধরুন (F)
              </button>
            </div>
          ) : hud.activeTask ? (
            <div
              className={`rounded-2xl border-2 p-3 shadow-2xl ${
                taskUrgent
                  ? 'border-rose-400 bg-[#2d0c16]/96'
                  : 'border-cyan-400/80 bg-[#08172b]/96'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
                <span className="inline-flex items-center gap-1 text-cyan-200 whitespace-nowrap">
                  <Monitor className="h-3.5 w-3.5 text-cyan-300" />
                  মার্কেটপ্লেস টাস্ক · {hud.activeTask.cityTag}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 tabular-nums whitespace-nowrap ${
                    taskUrgent
                      ? 'bg-rose-500 text-white'
                      : 'bg-cyan-500/20 text-cyan-100 border border-cyan-400/40'
                  }`}
                >
                  বাকি {toBnDigits(Math.ceil(hud.activeTask.timeLeft))} সে.
                </span>
              </div>

              <div className="mt-1.5 text-sm font-bold leading-snug text-white">
                {hud.activeTask.title}
              </div>
              <div className="mt-0.5 text-[11px] font-medium text-slate-200/90">
                {hud.activeTask.detail}
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-100 ${
                    taskUrgent ? 'bg-rose-400' : 'bg-emerald-400'
                  }`}
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(100, Math.round((hud.activeTask.timeLeft / Math.max(0.1, hud.activeTask.duration)) * 100)),
                    )}%`,
                  }}
                />
              </div>

              <button
                type="button"
                onClick={onCompleteTask}
                className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-3 py-2 text-xs font-bold text-[#042116] shadow-md transition hover:bg-emerald-300 cursor-pointer whitespace-nowrap"
              >
                <Zap className="h-3.5 w-3.5" />
                {hud.activeTask.buttonLabel} (F)
              </button>
            </div>
          ) : hud.lastTaskFlash ? (
            <div
              className={`rounded-xl border px-3 py-1.5 text-center text-xs font-bold shadow-lg ${
                hud.lastTaskFlash.tone === 'good'
                  ? 'border-emerald-400/80 bg-[#05291d]/95 text-emerald-100'
                  : 'border-rose-400/80 bg-[#360b13]/95 text-rose-100'
              }`}
            >
              {hud.lastTaskFlash.text}
            </div>
          ) : null}
        </div>
      )}

      {/* SLEEP CHOICE MODAL CARD (when myEnergy < 40%) */}
      {hud.showSleepChoice && !hud.isNapping && hud.phase === 'playing' && (
        <div className="pointer-events-auto fixed bottom-[152px] left-1/2 z-30 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-2xl border-2 border-amber-400/85 bg-[#0c1228]/96 p-4 shadow-2xl sm:bottom-[156px]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold leading-snug text-white sm:text-lg">
                চোখ তো বুজে আসছে! এখন কী করবেন — ঘুমাবেন নাকি চা খাবেন?
              </h3>
              <p className="mt-1 text-xs font-semibold text-slate-300 tabular-nums">
                আপনার এনার্জি {toBnDigits(Math.round(hud.myEnergy))}% · বর্তমান ব্যালেন্স ৳
                {formatBnNumber(hud.salaryTk)}
              </p>
            </div>
            <button
              type="button"
              onClick={onDismissSleepChoice}
              className="rounded-lg border border-white/15 bg-slate-800/90 px-2 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              একটু পরে
            </button>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={onChooseNap}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-purple-300/70 bg-purple-700 px-3 py-2.5 text-xs font-bold text-white shadow-md transition hover:bg-purple-600 cursor-pointer"
            >
              <span>😴 লুকিয়ে ঘুমাবো — ঝুঁকি: ২০০ টাকা ফাইন</span>
            </button>
            <button
              type="button"
              onClick={onChooseTea}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-400 px-3 py-2.5 text-xs font-bold text-[#1d1202] shadow-md transition hover:bg-amber-300 cursor-pointer"
            >
              <span>☕ চা বানিয়ে খাবো — নিরাপদ</span>
            </button>
          </div>
        </div>
      )}

      {/* ACTIVE SECRET NAP STATUS BAR */}
      {hud.isNapping && hud.phase === 'playing' && (
        <div
          className={`pointer-events-auto fixed bottom-[152px] left-1/2 z-30 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-2xl border-2 p-3.5 shadow-2xl sm:bottom-[156px] ${
            hud.napDangerLevel > 0.45
              ? 'border-rose-400 bg-[#380b15]/96'
              : 'border-purple-400/85 bg-[#191030]/96'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-sm font-bold text-white">
              <Moon className="h-4 w-4 text-purple-300" />
              <span>😴 লুকিয়ে ঘুমাচ্ছেন...</span>
            </div>
            <span className="text-xs font-bold text-emerald-300 tabular-nums">
              এনার্জি {toBnDigits(Math.round(hud.myEnergy))}%
            </span>
          </div>

          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-900">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all duration-150"
              style={{ width: `${Math.max(0, Math.min(100, Math.round(hud.myEnergy)))}%` }}
            />
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] font-bold">
            <span
              className={
                hud.napDangerLevel > 0.45 ? 'text-rose-200' : 'text-purple-200'
              }
            >
              {hud.napDangerLevel > 0.45
                ? 'সাবধান! টিম লিড কাছে আসছে!'
                : 'এখন নিরাপদ, চোখ খোলা রাখুন'}
            </span>
            <span className="text-[10px] text-slate-300 tabular-nums">
              ঝুঁকি {toBnDigits(Math.round(hud.napDangerLevel * 100))}%
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
            <div
              className={`h-full rounded-full transition-all duration-100 ${
                hud.napDangerLevel > 0.65
                  ? 'bg-rose-500'
                  : hud.napDangerLevel > 0.35
                    ? 'bg-amber-400'
                    : 'bg-purple-400'
              }`}
              style={{ width: `${Math.max(4, Math.min(100, Math.round(hud.napDangerLevel * 100)))}%` }}
            />
          </div>

          <button
            type="button"
            onClick={onStopNap}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-[#1a1103] shadow-md hover:bg-amber-300 cursor-pointer whitespace-nowrap"
          >
            দ্রুত উঠে পড়ুন (E)
          </button>
        </div>
      )}

      {/* MOBILE VIRTUAL THUMB JOYSTICK + ACTION BUTTON */}
      {hud.phase === 'playing' && !hud.showSleepChoice && !hud.isNapping && (
        <div className="pointer-events-none fixed bottom-[106px] left-3 right-3 z-20 flex items-end justify-between md:hidden">
          <div
            ref={joyBaseRef}
            onPointerDown={(e) => {
              joyPointerIdRef.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateJoystick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (joyPointerIdRef.current !== e.pointerId) return;
              updateJoystick(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (joyPointerIdRef.current !== e.pointerId) return;
              resetJoystick();
            }}
            onPointerCancel={resetJoystick}
            className="pointer-events-auto relative flex h-20 w-20 touch-none items-center justify-center rounded-full border-2 border-cyan-300/50 bg-[#0a1228]/80 shadow-xl"
            aria-label="হাঁটার জয়স্টিক"
          >
            <div
              style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
              className="h-9 w-9 rounded-full border border-cyan-100 bg-cyan-400/90 shadow-md"
            />
          </div>

          <button
            type="button"
            onClick={onInteractNearest}
            className="pointer-events-auto flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 border-amber-200 bg-amber-400/95 text-[11px] font-bold text-[#1a1103] shadow-xl active:scale-95 cursor-pointer whitespace-nowrap"
          >
            <Hand className="h-4 w-4" />
            <span>{getMobileActionLabel(hud.nearbyPrompt?.tone)}</span>
          </button>
        </div>
      )}

      {/* BOTTOM CONTROL DOCK */}
      <div className="pointer-events-none relative z-20 flex flex-col items-center gap-1.5">
        {/* Contextual [E / Space] Nearby Prompt */}
        {hud.nearbyPrompt && hud.phase === 'playing' && !hud.showSleepChoice && !hud.isNapping && (
          <button
            type="button"
            onClick={onInteractNearest}
            className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-amber-300/80 bg-[#0c142c]/95 px-3 py-1 text-xs font-bold text-amber-100 shadow-lg hover:bg-amber-400 hover:text-[#1b1102] cursor-pointer whitespace-nowrap"
          >
            <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-[#1a1103]">
              E / Space
            </span>
            <span>{hud.nearbyPrompt.label}</span>
          </button>
        )}

        <div className="pointer-events-auto flex flex-col items-center gap-1.5 w-full max-w-5xl">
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
            <div className="flex w-full flex-col gap-1.5 rounded-2xl border border-white/15 bg-[#0a1024]/94 px-2.5 py-2 shadow-2xl sm:px-3">
              {/* Row 1: Primary Actions + 7 Coworker Quick Strip + Camera Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                {/* Primary Player Actions */}
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  <button
                    type="button"
                    onClick={onMyTeaBreak}
                    className="flex items-center gap-1 rounded-lg border border-amber-300/80 bg-amber-400 px-2.5 py-1.5 text-[11px] font-bold text-[#1a1103] hover:bg-amber-300 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Coffee className="h-3.5 w-3.5" />
                    চা বানান (T)
                  </button>

                  {hud.activeTeaTrips > 0 && (
                    <button
                      type="button"
                      onClick={onInteractTeaCorner}
                      className="flex items-center gap-1 rounded-lg border border-cyan-300/80 bg-cyan-500/20 px-2.5 py-1.5 text-[11px] font-bold text-cyan-100 hover:bg-cyan-500/35 cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                      উৎসাহ ({toBnDigits(hud.activeTeaTrips)})
                    </button>
                  )}

                  {hud.isSeatedAtOwnDesk && !hud.isNapping && !isMyAlert && (
                    <button
                      type="button"
                      onClick={onStandUp}
                      className="flex items-center gap-1 rounded-lg border border-white/15 bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-slate-100 hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <ArrowUpFromLine className="h-3.5 w-3.5 text-cyan-300" />
                      উঠুন
                    </button>
                  )}

                  {hud.deliveryActive && !hud.deliveryCollected && (
                    <button
                      type="button"
                      onClick={onCollectDelivery}
                      className="flex items-center gap-1 rounded-lg border border-amber-300 bg-emerald-500/25 px-2.5 py-1.5 text-[11px] font-extrabold text-amber-100 hover:bg-amber-400 hover:text-[#1a1103] cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
                    >
                      <UtensilsCrossed className="h-3.5 w-3.5 text-amber-300" />
                      বিরিয়ানি ({toBnDigits(Math.max(1, Math.ceil(hud.deliveryTimeLeft)))}সে.)
                    </button>
                  )}

                  {isMyAvatarRoaming && (
                    <button
                      type="button"
                      onClick={onReturnToDesk}
                      className="flex items-center gap-1 rounded-lg border border-emerald-400/70 bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/35 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Armchair className="h-3.5 w-3.5 text-emerald-300" />
                      ডেস্ক (R)
                    </button>
                  )}
                </div>

                {/* 7 Coworker Quick Status Strip */}
                <div className="hidden items-center gap-1 lg:flex">
                  {hud.markers.map((m) => {
                    const isUrgent = m.state === 'asleep' || isAlertState(m.state);
                    const isNap = m.state === 'napping';
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onInteractCoworker(m.id)}
                        className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                          isUrgent
                            ? 'border-rose-400 bg-rose-600/30 text-rose-100 hover:bg-rose-600/45'
                            : isNap
                              ? 'border-purple-400 bg-purple-600/30 text-purple-100 hover:bg-purple-600/45'
                              : m.isSelf
                                ? 'border-cyan-400/75 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30'
                                : m.teaBoostLeft > 0
                                  ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                                  : 'border-white/12 bg-slate-900/90 text-slate-200 hover:bg-slate-800'
                        }`}
                        title={`${m.name} (${getShortStateLabel(m)})`}
                      >
                        <span>{m.name}</span>
                        <span className="opacity-80">{getShortStateLabel(m)}</span>
                      </button>
                    );
                  })}
                </div>

                {/* 3-Button Camera Switcher */}
                <div className="flex items-center gap-1 rounded-lg border border-white/12 bg-slate-900/90 p-0.5">
                  <Camera className="mx-1 hidden h-3 w-3 text-slate-400 sm:block" />
                  {(
                    [
                      { id: 'desk_pov', label: 'ডেস্ক ভিউ' },
                      { id: 'overview', label: 'অফিস ভিউ' },
                      { id: 'tea_corner', label: 'চা কর্নার' },
                    ] as const
                  ).map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => onCameraPreset(cam.id)}
                      className={`rounded-md px-2 py-1 text-[10px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                        cameraPreset === cam.id
                          ? 'bg-cyan-400 text-[#041d22]'
                          : 'text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Multiplayer Quick Bengali Emotes */}
              {isMulti && (
                <div className="flex items-center gap-1 overflow-x-auto border-t border-white/10 pt-1.5">
                  <span className="mr-0.5 text-[10px] font-bold text-cyan-300 whitespace-nowrap shrink-0">
                    বলুন:
                  </span>
                  {QUICK_EMOTES.map((em) => (
                    <button
                      key={em.id}
                      type="button"
                      onClick={() => onSendEmote(em.id)}
                      className="rounded-md border border-white/12 bg-slate-800/90 px-2 py-0.5 text-[10px] font-bold text-slate-100 hover:border-cyan-400/60 hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {em.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Desktop Concise Bengali Control Hint */}
              <div className="hidden text-center text-[10px] font-medium text-slate-400 sm:block">
                ড্র্যাগ করে চারপাশ দেখুন · WASD / তীর বা ফ্লোরে ক্লিক · F টাস্ক · E / Space নক বা
                বিরিয়ানি · T চা · R ডেস্ক · L লো-ফাই · V ক্যামেরা
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
