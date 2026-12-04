import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Check,
  Coffee,
  Copy,
  Crown,
  Globe,
  Hand,
  Link2,
  LogOut,
  Mic,
  Monitor,
  Moon,
  Music,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { ConnectionStatus } from '../game/multiplayerClient';
import type { NetRoomSnapshot } from '../game/multiplayerTypes';
import { COWORKER_PROFILES, type GameMode, type TeamHUDState } from '../game/teamTypes';
import {
  formatBnNumber,
  ITEM_CATALOG,
  toBnDigits,
  type GameHUDState,
  type ItemKind,
  type LeaderboardEntry,
} from '../game/types';
import { PWAInstallButton } from './PWABanner';

export type LaunchTab = 'solo' | 'multi' | 'lane';

interface TitleOverlayProps {
  launchTab: LaunchTab;
  selectedCoworkerId: number;
  bestScore: number;
  muted: boolean;
  lofiPlaying: boolean;
  isOnline: boolean;
  onTabChange: (tab: LaunchTab) => void;
  onSelectCoworker: (id: number) => void;
  onStartSolo: () => void;
  onOpenMultiplayer: () => void;
  onOpenLeaderboard: () => void;
  onOpenGuide: () => void;
  onToggleMute: () => void;
  onToggleLofi: () => void;
}

export function TitleOverlay({
  launchTab,
  selectedCoworkerId,
  bestScore,
  muted,
  lofiPlaying,
  isOnline,
  onTabChange,
  onSelectCoworker,
  onStartSolo,
  onOpenMultiplayer,
  onOpenLeaderboard,
  onOpenGuide,
  onToggleMute,
  onToggleLofi,
}: TitleOverlayProps) {
  const chosen = COWORKER_PROFILES[selectedCoworkerId] ?? COWORKER_PROFILES[5];

  const subtitle =
    launchTab === 'multi'
      ? 'লাইভ অনলাইন কো-অপ অফিস · ভয়েস চ্যাটসহ খেলুন'
      : launchTab === 'lane'
        ? 'USA Marketplace লেন হাসল 3D'
        : 'সন্ধ্যা ৭:০০ – ভোর ৫:০০ · ১০০% অফলাইন একক শিফট';

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 sm:p-7">
      {/* Top Bar: Kicker + Install + Lofi + Best Score */}
      <div className="flex items-start justify-between gap-3">
        <div className="pointer-events-auto">
          <div className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/40 bg-[#081226]/92 px-3 py-1 text-xs font-bold tracking-wide text-cyan-200 shadow-lg">
            <span>Metabriz IT · ঢাকা অফিস</span>
          </div>
          <h1 className="mt-2 font-display text-3xl font-extrabold leading-tight tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.88)] sm:text-5xl">
            নাইট শিফট হিরো 3D
          </h1>
          <p className="mt-1 text-sm font-semibold text-slate-200 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] sm:text-base">
            {subtitle}
          </p>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
          <PWAInstallButton />
          <div className="hidden items-center gap-1.5 rounded-xl border border-amber-400/40 bg-[#121226]/92 px-3 py-2 text-xs font-bold text-amber-200 shadow-lg sm:flex tabular-nums whitespace-nowrap">
            <Trophy className="h-3.5 w-3.5 text-amber-300" />
            সেরা স্কোর {formatBnNumber(bestScore)}
          </div>
          {launchTab !== 'lane' && (
            <button
              type="button"
              onClick={onToggleLofi}
              className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold shadow-lg transition cursor-pointer whitespace-nowrap shrink-0 ${
                lofiPlaying
                  ? 'border-amber-300/80 bg-amber-500/25 text-amber-100'
                  : 'border-white/18 bg-[#0b1228]/92 text-slate-100 hover:bg-slate-800'
              }`}
              title="রাতের লো-ফাই মিউজিক (L)"
            >
              <Music className={`h-4 w-4 ${lofiPlaying ? 'text-amber-300' : 'text-slate-300'}`} />
              <span className="hidden md:inline">
                {lofiPlaying ? 'লো-ফাই: চালু' : 'লো-ফাই: বন্ধ'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/18 bg-[#0b1228]/92 text-slate-100 shadow-lg hover:bg-slate-800 cursor-pointer shrink-0"
            title={muted ? 'সাউন্ড চালু করুন' : 'সাউন্ড বন্ধ করুন'}
            aria-label={muted ? 'সাউন্ড চালু করুন' : 'সাউন্ড বন্ধ করুন'}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Bottom Launch Panel (keeps live 3D office scene open in the center!) */}
      <div className="pointer-events-auto mx-auto flex w-full max-w-2xl flex-col gap-3 rounded-2xl border border-white/15 bg-[#080f24]/92 p-3.5 shadow-2xl sm:p-4">
        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-[#050918] p-1">
          {(
            [
              { id: 'solo', label: 'একক খেলা' },
              { id: 'multi', label: 'মাল্টিপ্লেয়ার রুম' },
              { id: 'lane', label: 'লেন হাসল' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onTabChange(t.id)}
              className={`rounded-lg px-2 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap sm:text-sm ${
                launchTab === t.id
                  ? 'bg-cyan-400 text-[#041d22] shadow'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* 7-Coworker Picker (Solo & Multiplayer) */}
        {launchTab !== 'lane' && (
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold">
              <span className="text-cyan-200">
                আপনার চরিত্র:{' '}
                <strong className="text-white">
                  {chosen.name} ({chosen.role})
                </strong>
              </span>
              <span className="text-slate-400">
                {launchTab === 'solo'
                  ? 'বাকি ৬ ডেস্কে স্মার্ট AI সহকর্মী'
                  : 'খালি ডেস্কে স্মার্ট AI সহকর্মী'}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
              {COWORKER_PROFILES.map((p) => {
                const active = p.id === selectedCoworkerId;
                const swatch = `#${p.shirtHex.toString(16).padStart(6, '0')}`;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectCoworker(p.id)}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-1.5 py-1.5 text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-cyan-300 bg-cyan-500/20 text-white shadow'
                        : 'border-white/12 bg-slate-900/85 text-slate-300 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    <span
                      className="h-2.5 w-6 rounded-full border border-white/30"
                      style={{ backgroundColor: swatch }}
                    />
                    <span className="leading-none">{p.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Offline note specifically on Multiplayer tab */}
        {launchTab === 'multi' && !isOnline && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-950/50 px-3 py-2 text-xs font-semibold text-amber-100">
            <WifiOff className="h-4 w-4 shrink-0 text-amber-300" />
            <span>ইন্টারনেট নেই · একক খেলা ও লেন হাসল ১০০% অফলাইনে চলবে!</span>
          </div>
        )}

        {/* Primary Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {launchTab === 'multi' ? (
            <button
              type="button"
              onClick={onOpenMultiplayer}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-extrabold text-[#041d22] shadow-lg transition hover:bg-cyan-300 cursor-pointer whitespace-nowrap shrink-0 sm:text-base"
            >
              <Users className="h-4 w-4" />
              রুম তৈরি / জয়েন
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartSolo}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-sm font-extrabold text-[#1a1103] shadow-lg transition hover:bg-amber-300 cursor-pointer whitespace-nowrap shrink-0 sm:text-base"
            >
              <Play className="h-4 w-4 fill-current" />
              {launchTab === 'solo' ? `${chosen.name} হিসেবে শুরু করুন` : 'শিফট শুরু করুন'}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/16 bg-slate-800/95 px-3.5 py-3 text-xs font-bold text-amber-200 hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0 sm:text-sm"
          >
            <Trophy className="h-4 w-4 text-amber-300" />
            গ্লোবাল লিডারবোর্ড
          </button>

          <button
            type="button"
            onClick={onOpenGuide}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/16 bg-slate-800/95 px-3.5 py-3 text-xs font-bold text-slate-100 hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0 sm:text-sm"
          >
            <BookOpen className="h-4 w-4 text-cyan-300" />
            {launchTab === 'lane' ? 'আইটেম গাইড' : 'খেলার নিয়ম'}
          </button>
        </div>

        {/* Footer Hint */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-slate-400">
          <span>
            {launchTab === 'lane'
              ? 'তীর / A-D বা সোয়াইপ করে লেন বদলান · চা-কফিতে স্লো-মো ফোকাস'
              : 'ডেস্ক ভিউ থেকে USA FB টাস্ক করুন · শুরুর ব্যালেন্স ৳১,০০০ · Space চেপে শুরু'}
          </span>
          <span className="font-bold text-amber-300 sm:hidden tabular-nums">
            সেরা {formatBnNumber(bestScore)}
          </span>
        </div>
      </div>
    </div>
  );
}

/* =========================== MULTIPLAYER JOIN MODAL =========================== */

interface MultiplayerJoinModalProps {
  defaultName: string;
  initialCode: string;
  initialSeatId: number;
  status: ConnectionStatus;
  errorMsg: string | null;
  onCreateRoom: (name: string, preferredCoworkerId: number) => void;
  onJoinRoom: (code: string, name: string, preferredCoworkerId: number) => void;
  onClose: () => void;
}

export function MultiplayerJoinModal({
  defaultName,
  initialCode,
  initialSeatId,
  status,
  errorMsg,
  onCreateRoom,
  onJoinRoom,
  onClose,
}: MultiplayerJoinModalProps) {
  const [name, setName] = useState(defaultName || 'ঢাকা হিরো');
  const [code, setCode] = useState(initialCode);
  const [seatId, setSeatId] = useState(initialSeatId);

  const busy = status === 'connecting' || status === 'reconnecting';
  const cleanName = name.trim().slice(0, 18) || 'ঢাকা হিরো';

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = code.replace(/\D/g, '').slice(0, 4);
    if (cleaned.length !== 4 || busy) return;
    onJoinRoom(cleaned, cleanName, seatId);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#040712]/80 p-4">
      <div className="w-full max-w-md rounded-2xl border border-cyan-400/35 bg-[#0a1228] p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-cyan-300" />
            <h2 className="font-display text-xl font-bold text-white">মাল্টিপ্লেয়ার রুম</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-200">আপনার নাম</label>
            <input
              type="text"
              maxLength={18}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="যেমন: আরিফ, নাবিল, রাফি"
              className="w-full rounded-xl border border-white/15 bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-white outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <div className="mb-1.5 text-xs font-bold text-slate-200">পছন্দের ডেস্ক বেছে নিন</div>
            <div className="grid grid-cols-4 gap-1.5">
              {COWORKER_PROFILES.map((p) => {
                const active = p.id === seatId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSeatId(p.id)}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-cyan-300 bg-cyan-500/20 text-white'
                        : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-400/60 bg-rose-950/80 px-3 py-2 text-xs font-semibold text-rose-100">
              {errorMsg}
            </div>
          )}

          <div className="rounded-xl border border-white/10 bg-slate-900/70 p-3">
            <div className="text-xs font-bold text-cyan-200">নতুন রুম খুলুন</div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              ৪ সংখ্যার রুম কোড তৈরি করে বন্ধু বা সহকর্মীদের পাঠান (সর্বোচ্চ ৭ জন)।
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => onCreateRoom(cleanName, seatId)}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-extrabold text-[#1a1103] hover:bg-amber-300 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4" />
              {busy ? 'সংযোগ হচ্ছে...' : 'রুম তৈরি করুন'}
            </button>
          </div>

          <form
            onSubmit={handleJoinSubmit}
            className="rounded-xl border border-white/10 bg-slate-900/70 p-3"
          >
            <div className="text-xs font-bold text-emerald-200">কোড দিয়ে জয়েন করুন</div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="৪ সংখ্যার কোড"
                className="flex-1 rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-center font-display text-base font-bold tracking-widest text-white outline-none focus:border-emerald-400 tabular-nums"
              />
              <button
                type="submit"
                disabled={busy || code.replace(/\D/g, '').length !== 4}
                className="rounded-xl bg-cyan-400 px-5 py-2 text-sm font-extrabold text-[#041d22] hover:bg-cyan-300 disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
              >
                জয়েন
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

/* =========================== MULTIPLAYER LOBBY MODAL =========================== */

interface MultiplayerLobbyModalProps {
  snapshot: NetRoomSnapshot;
  myPlayerId: string;
  onPickSeat: (coworkerId: number) => void;
  onStartShift: () => void;
  onLeaveRoom: () => void;
}

export function MultiplayerLobbyModal({
  snapshot,
  myPlayerId,
  onPickSeat,
  onStartShift,
  onLeaveRoom,
}: MultiplayerLobbyModalProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const me = snapshot.players.find((p) => p.id === myPlayerId);
  const isHost = Boolean(me?.isHost);

  const copyCode = () => {
    navigator.clipboard?.writeText(snapshot.code).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1600);
  };

  const copyLink = () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${snapshot.code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#040712]/72 p-4">
      <div className="w-full max-w-xl rounded-2xl border border-cyan-400/40 bg-[#0a1228] p-5 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <div className="text-[11px] font-bold text-cyan-300">Metabriz IT · শিফট লবি</div>
            <div className="mt-0.5 flex items-center gap-2">
              <span className="font-display text-2xl font-extrabold tracking-widest text-white tabular-nums">
                {snapshot.code}
              </span>
              <span className="text-xs font-semibold text-slate-300 tabular-nums">
                ({toBnDigits(snapshot.players.length)}/৭ জন অনলাইন)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={copyCode}
              className="flex items-center gap-1 rounded-lg border border-white/15 bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedCode ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                  কপি হয়েছে
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-cyan-300" />
                  কোড কপি
                </>
              )}
            </button>
            <button
              type="button"
              onClick={copyLink}
              className="flex items-center gap-1 rounded-lg border border-white/15 bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                  লিংক কপি হয়েছে
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5 text-amber-300" />
                  ইনভাইট লিংক
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-2 text-xs font-bold text-slate-200">
            আপনার ডেস্ক বেছে নিন (খালি ডেস্কে স্মার্ট AI খেলবে)
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {COWORKER_PROFILES.map((p) => {
              const occupant = snapshot.players.find((pl) => pl.coworkerId === p.id);
              const isMine = occupant?.id === myPlayerId;
              const isTaken = Boolean(occupant && !isMine);
              const swatch = `#${p.shirtHex.toString(16).padStart(6, '0')}`;

              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={isTaken}
                  onClick={() => onPickSeat(p.id)}
                  className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition ${
                    isMine
                      ? 'border-cyan-300 bg-cyan-500/20 text-white cursor-default'
                      : isTaken
                        ? 'border-white/10 bg-slate-900/60 text-slate-400 cursor-not-allowed'
                        : 'border-white/15 bg-slate-900 text-slate-100 hover:border-cyan-400/70 hover:bg-slate-800 cursor-pointer'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="text-xs font-extrabold">{p.name}</span>
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-white/30"
                      style={{ backgroundColor: swatch }}
                    />
                  </div>
                  <div className="text-[10px] text-slate-400">{p.role}</div>
                  <div className="mt-0.5 flex items-center gap-1 text-[10px] font-bold">
                    {occupant ? (
                      <>
                        {occupant.isHost ? (
                          <Crown className="h-3 w-3 text-amber-300 shrink-0" />
                        ) : (
                          <UserCheck className="h-3 w-3 text-cyan-300 shrink-0" />
                        )}
                        <span className="truncate text-cyan-200">
                          {occupant.name}
                          {isMine ? ' (আপনি)' : occupant.isHost ? ' · হোস্ট' : ''}
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-500">খালি ডেস্ক</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-950/70 px-4 py-2.5 text-xs font-bold text-rose-100 hover:bg-rose-900 cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            বের হন
          </button>

          {isHost ? (
            <button
              type="button"
              onClick={onStartShift}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-extrabold text-[#1a1103] shadow-lg hover:bg-amber-300 cursor-pointer whitespace-nowrap sm:flex-none"
            >
              <Play className="h-4 w-4 fill-current" />
              নাইট শিফট শুরু করুন
            </button>
          ) : (
            <div className="rounded-xl border border-cyan-400/30 bg-cyan-950/50 px-4 py-2.5 text-xs font-bold text-cyan-200">
              হোস্ট শিফট শুরু করার অপেক্ষায়...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* =========================== PAUSE MODAL =========================== */

interface PauseModalProps {
  shiftTimeLabel: string;
  score: number;
  leads: number;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}

export function PauseModal({
  shiftTimeLabel,
  score,
  leads,
  onResume,
  onRestart,
  onQuit,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#040712]/76 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#0a1228] p-6 text-center shadow-2xl">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
          <Coffee className="h-6 w-6" />
        </div>
        <h2 className="mt-3 font-display text-2xl font-extrabold text-white">চা বিরতি</h2>
        <p className="mt-1 text-xs font-semibold text-slate-300 tabular-nums">
          সময়: {shiftTimeLabel} · স্কোর {formatBnNumber(score)} · লিড {formatBnNumber(leads)}
        </p>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-extrabold text-[#1a1103] hover:bg-amber-300 cursor-pointer whitespace-nowrap"
          >
            <Play className="h-4 w-4 fill-current" />
            খেলা চালিয়ে যান
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-700 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            আবার শুরু করুন
          </button>
          <button
            type="button"
            onClick={onQuit}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-slate-900 px-4 py-2.5 text-sm font-bold text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
          >
            মূল মেনুতে ফিরুন
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================== GAME OVER MODAL =========================== */

interface GameOverModalProps {
  mode: GameMode;
  laneHud: GameHUDState;
  teamHud: TeamHUDState;
  roomSnapshot: NetRoomSnapshot | null;
  myPlayerId: string | null;
  defaultName: string;
  scoreSaved: boolean;
  isOnline: boolean;
  onSaveScore: (name: string) => void;
  onRestart: () => void;
  onOpenLeaderboard: () => void;
  onQuit: () => void;
}

export function GameOverModal({
  mode,
  laneHud,
  teamHud,
  roomSnapshot,
  myPlayerId,
  defaultName,
  scoreSaved,
  isOnline,
  onSaveScore,
  onRestart,
  onOpenLeaderboard,
  onQuit,
}: GameOverModalProps) {
  const [name, setName] = useState(defaultName || 'ঢাকা হিরো');

  const isTeam = mode === 'team';
  const isMulti = roomSnapshot !== null;
  const shiftCompleted = isTeam ? teamHud.shiftCompleted : laneHud.shiftCompleted;
  const score = isTeam ? teamHud.score : laneHud.score;
  const leads = isTeam ? teamHud.leads : laneHud.leads;
  const shiftTime = isTeam ? teamHud.shiftTimeLabel : laneHud.shiftTimeLabel;

  let headline = 'শিফট শেষ!';
  if (shiftCompleted) {
    headline = 'দুর্দান্ত শিফট! ভোর ৫:০০!';
  } else if (isTeam) {
    headline = 'পুরো অফিস ঘুমিয়ে গেছে!';
  } else if (laneHud.endReason === 'asleep') {
    headline = 'ডেস্কে ঘুমিয়ে পড়েছেন';
  } else {
    headline = 'অ্যাকাউন্ট লক হয়ে গেছে';
  }

  const sortedPlayers = roomSnapshot
    ? [...roomSnapshot.players].sort((a, b) => b.score - a.score || b.leads - a.leads)
    : [];
  const me = roomSnapshot?.players.find((p) => p.id === myPlayerId);
  const canRestart = !isMulti || Boolean(me?.isHost);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (scoreSaved) return;
    onSaveScore(name.trim() || 'ঢাকা হিরো');
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#040712]/82 p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl border border-white/18 bg-[#0a1228] p-5 shadow-2xl sm:p-6">
        <div className="text-center">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-bold text-cyan-200">
            <Award className="h-3.5 w-3.5" />
            {shiftTime}
          </div>
          <h2 className="mt-2 font-display text-2xl font-extrabold text-white sm:text-3xl">
            {headline}
          </h2>
          {shiftCompleted && (
            <p className="mt-1 text-xs font-bold text-amber-300">
              “ভোর ৫:০০ বেজে গেছে, অফিস ছুটি!”
            </p>
          )}
        </div>

        {/* KPI Grid */}
        {isTeam ? (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-slate-900/90 p-2.5 text-center">
              <div className="text-[10px] font-semibold text-slate-400">মোট স্কোর</div>
              <div className="font-display text-lg font-extrabold text-white tabular-nums">
                {formatBnNumber(score)}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-900/90 p-2.5 text-center">
              <div className="text-[10px] font-semibold text-emerald-300">USA লিড</div>
              <div className="font-display text-lg font-extrabold text-emerald-300 tabular-nums">
                {formatBnNumber(leads)}
              </div>
            </div>
            <div className="rounded-xl border border-amber-400/25 bg-amber-950/30 p-2.5 text-center">
              <div className="text-[10px] font-semibold text-amber-300">শেষ ব্যালেন্স (৳)</div>
              <div className="font-display text-lg font-extrabold text-amber-300 tabular-nums">
                ৳{formatBnNumber(teamHud.salaryTk)}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-900/90 p-2.5 text-center">
              <div className="text-[10px] font-semibold text-rose-300">মোট ফাইন</div>
              <div className="mt-1 text-xs font-extrabold text-rose-300 tabular-nums">
                {toBnDigits(teamHud.finesCount)} বার · -৳{formatBnNumber(teamHud.finesTotalTk)}
              </div>
              {teamHud.bossCaughtCount > 0 && (
                <div className="mt-0.5 text-[9px] font-semibold text-red-200/90 tabular-nums">
                  বস ফাইন: {toBnDigits(teamHud.bossCaughtCount)} বার (-৳
                  {formatBnNumber(teamHud.bossFineTotalTk)})
                </div>
              )}
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-900/90 p-2.5 text-center">
              <div className="text-[10px] font-semibold text-cyan-300">টাস্ক সম্পন্ন</div>
              <div className="font-display text-base font-extrabold text-cyan-200 tabular-nums">
                {toBnDigits(teamHud.tasksCompleted)} /{' '}
                {toBnDigits(teamHud.tasksCompleted + teamHud.tasksFailed)}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-900/90 p-2.5 text-center">
              <div className="text-[10px] font-semibold text-slate-300">চা · নক</div>
              <div className="font-display text-base font-extrabold text-white tabular-nums">
                {toBnDigits(teamHud.teasBrewed)} · {toBnDigits(teamHud.deskKnocks)}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-white/10 bg-slate-900/90 p-3 text-center">
              <div className="text-[10px] font-semibold text-slate-400">মোট স্কোর</div>
              <div className="font-display text-xl font-extrabold text-white tabular-nums">
                {formatBnNumber(score)}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-900/90 p-3 text-center">
              <div className="text-[10px] font-semibold text-emerald-300">USA লিড</div>
              <div className="font-display text-xl font-extrabold text-emerald-300 tabular-nums">
                {formatBnNumber(leads)}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-900/90 p-3 text-center">
              <div className="text-[10px] font-semibold text-amber-300">সেরা স্ট্রিক</div>
              <div className="font-display text-xl font-extrabold text-amber-300 tabular-nums">
                {toBnDigits(laneHud.bestStreak)}
              </div>
            </div>
          </div>
        )}

        {/* Multiplayer Shared Scoreboard */}
        {isMulti && sortedPlayers.length > 0 && (
          <div className="mt-4 overflow-hidden rounded-xl border border-cyan-400/30 bg-slate-900/80">
            <div className="border-b border-white/10 bg-cyan-950/50 px-3 py-1.5 text-xs font-bold text-cyan-200">
              Metabriz IT অফিস স্কোরবোর্ড
            </div>
            <div className="max-h-40 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[10px] text-slate-400">
                  <tr>
                    <th className="px-2.5 py-1.5">#</th>
                    <th className="px-2 py-1.5">খেলোয়াড়</th>
                    <th className="px-2 py-1.5 text-right">লিড</th>
                    <th className="px-2 py-1.5 text-right">ব্যালেন্স ৳</th>
                    <th className="px-2.5 py-1.5 text-right">স্কোর</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 tabular-nums">
                  {sortedPlayers.map((p, idx) => (
                    <tr
                      key={p.id}
                      className={p.id === myPlayerId ? 'bg-cyan-500/15 font-bold text-white' : 'text-slate-200'}
                    >
                      <td className="px-2.5 py-1.5">{toBnDigits(idx + 1)}</td>
                      <td className="px-2 py-1.5">
                        {p.name}
                        {p.id === myPlayerId ? ' (আপনি)' : ''}
                      </td>
                      <td className="px-2 py-1.5 text-right text-emerald-300">
                        {formatBnNumber(p.leads)}
                      </td>
                      <td className="px-2 py-1.5 text-right text-amber-300">
                        ৳{formatBnNumber(p.salaryTk)}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-bold">
                        {formatBnNumber(p.score)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Save Score to Bengali Leaderboard */}
        <div className="mt-4">
          {scoreSaved ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/50 bg-emerald-950/60 px-3.5 py-2 text-xs font-bold text-emerald-200">
              <span className="flex items-center gap-1.5">
                <Check className="h-4 w-4 shrink-0 text-emerald-300" />
                {isOnline
                  ? 'স্কোর গ্লোবাল লিডারবোর্ডে সেভ হয়েছে!'
                  : 'লোকাল সেভ হয়েছে — ইন্টারনেট এলে গ্লোবাল লিডারবোর্ডে সিঙ্ক হবে!'}
              </span>
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="underline hover:text-white cursor-pointer whitespace-nowrap"
              >
                র‍্যাংকিং দেখুন
              </button>
            </div>
          ) : (
            <form onSubmit={handleSave} className="flex gap-2">
              <input
                type="text"
                maxLength={18}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="আপনার নাম লিখুন"
                className="flex-1 rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-amber-400 sm:text-sm"
              />
              <button
                type="submit"
                className="rounded-xl bg-emerald-400 px-4 py-2 text-xs font-extrabold text-[#042116] hover:bg-emerald-300 cursor-pointer whitespace-nowrap shrink-0 sm:text-sm"
              >
                স্কোর সেভ করুন
              </button>
            </form>
          )}
        </div>

        {/* Bottom Actions */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {canRestart ? (
            <button
              type="button"
              onClick={onRestart}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-extrabold text-[#1a1103] hover:bg-amber-300 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              আবার খেলুন
            </button>
          ) : (
            <div className="flex-1 rounded-xl border border-cyan-400/30 bg-cyan-950/40 px-3 py-2.5 text-center text-xs font-bold text-cyan-200">
              হোস্ট আবার শুরু করার অপেক্ষায়...
            </div>
          )}

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-amber-200 hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trophy className="h-4 w-4 text-amber-300" />
            গ্লোবাল লিডারবোর্ড
          </button>

          <button
            type="button"
            onClick={onQuit}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-slate-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            {isMulti ? 'রুম ছাড়ুন' : 'মূল মেনু'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================== LEADERBOARD MODAL =========================== */

interface LeaderboardModalProps {
  globalEntries: LeaderboardEntry[];
  localEntries: LeaderboardEntry[];
  isOnline: boolean;
  loadingGlobal: boolean;
  pendingSyncCount: number;
  onRefreshGlobal: () => void;
  onClose: () => void;
}

export function LeaderboardModal({
  globalEntries,
  localEntries,
  isOnline,
  loadingGlobal,
  pendingSyncCount,
  onRefreshGlobal,
  onClose,
}: LeaderboardModalProps) {
  const [tab, setTab] = useState<'global' | 'local'>('global');
  const rows = tab === 'global' ? globalEntries : localEntries;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040712]/82 p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-amber-400/35 bg-[#0a1228] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 shrink-0 text-amber-300" />
            <div>
              <h2 className="font-display text-lg font-bold text-white sm:text-xl">
                গ্লোবাল লিডারবোর্ড (Top Night Shift Heroes)
              </h2>
              <p className="text-[11px] font-semibold text-slate-400">
                {!isOnline
                  ? 'অফলাইন ক্যাশ দেখানো হচ্ছে · অনলাইন হলে অটো-সিঙ্ক হবে'
                  : pendingSyncCount > 0
                    ? `${toBnDigits(pendingSyncCount)}টি লোকাল স্কোর সিঙ্কের অপেক্ষায়...`
                    : 'সকল খেলোয়াড়ের USA লিড, শেষ বেতন (৳) ও সেরা স্কোর'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Switcher + Refresh */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-white/10 bg-[#050918] p-1">
            <button
              type="button"
              onClick={() => setTab('global')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                tab === 'global'
                  ? 'bg-amber-400 text-[#1a1103]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              গ্লোবাল টপ
            </button>
            <button
              type="button"
              onClick={() => setTab('local')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                tab === 'local'
                  ? 'bg-cyan-400 text-[#041d22]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              আমার লোকাল
            </button>
          </div>

          <button
            type="button"
            onClick={onRefreshGlobal}
            disabled={loadingGlobal || !isOnline}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700 disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-cyan-300 ${loadingGlobal ? 'animate-spin' : ''}`} />
            {loadingGlobal ? 'রিফ্রেশ হচ্ছে...' : 'রিফ্রেশ'}
          </button>
        </div>

        <div className="mt-3 max-h-[56vh] overflow-x-auto overflow-y-auto rounded-xl border border-white/10 bg-slate-900/70">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-white/10 bg-slate-950/80 text-[11px] font-bold text-slate-300">
              <tr>
                <th className="px-3 py-2">#</th>
                <th className="px-2 py-2">খেলোয়াড়</th>
                <th className="px-2 py-2 text-right">USA লিড</th>
                <th className="px-2 py-2 text-right">শেষ বেতন (৳)</th>
                <th className="px-2 py-2 text-right">স্কোর</th>
                <th className="hidden px-3 py-2 text-right sm:table-cell">শিফট</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8 tabular-nums">
              {rows.map((entry, idx) => (
                <tr
                  key={entry.id}
                  className={
                    entry.isPlayer
                      ? 'bg-cyan-500/15 font-bold text-white'
                      : idx === 0
                        ? 'bg-amber-500/10 text-amber-100'
                        : 'text-slate-200'
                  }
                >
                  <td className="px-3 py-2 font-bold">
                    {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : toBnDigits(idx + 1)}
                  </td>
                  <td className="px-2 py-2 font-bold">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate">{entry.name}</span>
                      {entry.shiftCompleted && (
                        <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200 whitespace-nowrap">
                          ভোর ৫টা
                        </span>
                      )}
                      {entry.pendingSync && (
                        <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[9px] font-bold text-amber-200 whitespace-nowrap">
                          সিঙ্ক বাকি
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-2 py-2 text-right font-bold text-emerald-300 whitespace-nowrap">
                    {formatBnNumber(entry.leads)}
                  </td>
                  <td className="px-2 py-2 text-right font-bold text-amber-300 whitespace-nowrap">
                    ৳{formatBnNumber(entry.salaryTk ?? 1000)}
                  </td>
                  <td className="px-2 py-2 text-right font-extrabold text-white whitespace-nowrap">
                    {formatBnNumber(entry.score)}
                  </td>
                  <td className="hidden px-3 py-2 text-right text-xs text-slate-300 sm:table-cell whitespace-nowrap">
                    {entry.shiftTime}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* =========================== GUIDE / ITEM GUIDE MODAL =========================== */

const GUIDE_GROUPS: readonly {
  title: string;
  toneClass: string;
  kinds: readonly ItemKind[];
}[] = [
  {
    title: 'ধরুন',
    toneClass: 'text-emerald-300 border-emerald-400/35 bg-emerald-950/35',
    kinds: ['lead', 'fb_id', 'proxy'],
  },
  {
    title: 'পান করুন',
    toneClass: 'text-amber-300 border-amber-400/35 bg-amber-950/35',
    kinds: ['cha', 'coffee'],
  },
  {
    title: 'এড়িয়ে চলুন',
    toneClass: 'text-rose-300 border-rose-400/35 bg-rose-950/35',
    kinds: ['padlock', 'warning', 'hammer', 'ghost'],
  },
];

interface ItemGuideModalProps {
  mode: GameMode;
  onClose: () => void;
}

export function ItemGuideModal({ mode, onClose }: ItemGuideModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040712]/82 p-4">
      <div className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl border border-cyan-400/35 bg-[#0a1228] p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-cyan-300" />
            <h2 className="font-display text-xl font-bold text-white">
              {mode === 'lane' ? 'লেন হাসল আইটেম গাইড' : 'Metabriz IT অফিস গাইড'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === 'team' ? (
          <div className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-200 sm:text-sm">
            <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-slate-900/80 p-3">
              <Monitor className="mt-0.5 h-5 w-5 shrink-0 text-cyan-300" />
              <div>
                <div className="font-bold text-white">১. ডেস্ক ভিউ ও চারপাশ দেখা</div>
                <p className="mt-0.5 text-slate-300">
                  শিফট সন্ধ্যা ৭:০০টা থেকে ভোর ৫:০০টা পর্যন্ত। ডেস্কে বসে নিজের ডুয়েল মনিটরে লিড,
                  ব্যালেন্স (৳), এনার্জি ও টাস্ক দেখুন। মাউস ড্র্যাগ/সোয়াইপ করে অফিসের চারপাশ দেখুন
                  অথবা <strong>V</strong> চেপে ক্যামেরা বদলান।
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-emerald-400/25 bg-emerald-950/25 p-3">
              <Zap className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
              <div>
                <div className="font-bold text-white">
                  ২. USA FB মার্কেটপ্লেস টাস্ক (+১০ লিড বনাম “আজিব বাত তো!”)
                </div>
                <p className="mt-0.5 text-slate-300">
                  ডান মনিটরে নিয়মিত লিস্টিং পোস্ট, রিপ্লাই ও প্রক্সি টাস্ক আসবে। সময়মতো{' '}
                  <strong>F</strong> চেপে বা ক্লিক করে কাজ সারলে <strong>+১০ লিড</strong> ও{' '}
                  <strong>+৳১০০</strong> পাবেন। সময় শেষ হলে আইডি ডিজেবল হবে — তখন নতুন ব্যাকআপ
                  আইডি ধরে রিকভার করুন।
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-purple-400/30 bg-purple-950/25 p-3">
              <Moon className="mt-0.5 h-5 w-5 shrink-0 text-purple-300" />
              <div>
                <div className="font-bold text-white">
                  ৩. ঘুমাবেন নাকি চা খাবেন? ও ২০০ টাকা ফাইন
                </div>
                <p className="mt-0.5 text-slate-300">
                  শুরুর ব্যালেন্স <strong>৳১,০০০</strong>। এনার্জি ৪০%-এর নিচে নামলে অপশন পাবেন —
                  লুকিয়ে ঘুমালে দ্রুত এনার্জি ফিরবে, কিন্তু টহলরত <strong>টিম লিড</strong> বা
                  সহকর্মী দেখে ফেললে সাথে সাথে <strong>২০০ টাকা ফাইন!</strong>
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-amber-400/25 bg-amber-950/25 p-3">
              <Coffee className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              <div>
                <div className="font-bold text-white">৪. চা কর্নার (৩ সেকেন্ডে ২x স্পিড)</div>
                <p className="mt-0.5 text-slate-300">
                  নিরাপদ থাকতে <strong>T</strong> চেপে বা চা কর্নারে গিয়ে ৩ সেকেন্ডে চা বানান — ১০০%
                  এনার্জি আর <strong>২x লিড স্পিড</strong> পাবেন! কোনো সহকর্মী চা বানাতে গেলে ক্লিক
                  করে উৎসাহ দিন।
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-rose-400/25 bg-rose-950/25 p-3">
              <Hand className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" />
              <div>
                <div className="font-bold text-white">
                  ৫. ঘুমন্ত সহকর্মীর ডেস্কে নক ও মাল্টিপ্লেয়ার
                </div>
                <p className="mt-0.5 text-slate-300">
                  <strong>WASD / তীর</strong> বা ফ্লোরে ক্লিক করে হেঁটে ঘুমন্ত সহকর্মীর ডেস্কের
                  পাশে গিয়ে <strong>E / Space</strong> চেপে নক করুন (“ঘুমাই নাই ভাই, চিন্তা
                  করতেছিলাম!”)। ৪ সংখ্যার রুম কোডে বন্ধুদের সাথেও খেলতে পারবেন!
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-red-400/35 bg-red-950/30 p-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-300" />
              <div>
                <div className="font-bold text-white">
                  ৬. সাবধান! বস আসছে! (-৳৫০০ ফাইন)
                </div>
                <p className="mt-0.5 text-slate-300">
                  রাত ১:৩০ – ৩:৩০টার মধ্যে হঠাৎ সাইরেন বাজিয়ে CEO/বস ১৫ সেকেন্ডের জন্য অফিসে
                  ঢুকবেন! ঘুমানো, সিট ছেড়ে ঘোরা বা চা কর্নারে দাঁড়ানো অবস্থায় ধরা পড়লেই{' '}
                  <strong>৳৫০০ ফাইন!</strong> অ্যালার্ট দেখলেই <strong>R</strong> চেপে নিজের সিটে
                  বসুন।
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-amber-300/35 bg-lime-950/30 p-3">
              <UtensilsCrossed className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              <div>
                <div className="font-bold text-white">
                  ৭. রাত ৩টার কাচ্চি বিরিয়ানি ও সিঙ্গারা ট্রিট
                </div>
                <p className="mt-0.5 text-slate-300">
                  রাত ৩টার দিকে ডেলিভারি ভাই গরম বিরিয়ানি ও সিঙ্গারা নিয়ে বাম দরজায় আসবেন। দরজায়
                  গিয়ে <strong>E / Space</strong> বা ক্লিক করে খাবার রিসিভ করলে{' '}
                  <strong>সব ৭ সহকর্মীর ১০০% এনার্জি</strong> ফুল হয়ে যাবে!
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-cyan-400/30 bg-cyan-950/25 p-3">
              <Mic className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
              <div>
                <div className="font-bold text-white">
                  ৮. লো-ফাই রেডিও (L), ভয়েস চ্যাট ও অফলাইন মোড
                </div>
                <p className="mt-0.5 text-slate-300">
                  বাম দেওয়ালের 3D রেডিওতে ক্লিক করে বা <strong>L</strong> চেপে রাতের লো-ফাই মিউজিক
                  চালান। মাল্টিপ্লেয়ার রুমে <strong>মাইক চালু</strong> করে বন্ধুদের সাথে কথা বলুন —
                  কথা বললে নামের পাশে সবুজ রিং জ্বলবে! একক খেলা ১০০% অফলাইনে চলে।
                </p>
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-slate-950/80 px-3 py-2 text-[11px] font-semibold text-slate-300">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-300" />
              টিপস: মাল্টিপ্লেয়ারে কেউ লুকিয়ে ঘুমালে তার ডেস্কে ক্লিক করে ধরিয়েও দিতে পারবেন!
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-center gap-3 rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2 text-xs font-semibold text-slate-200">
              <ArrowLeft className="h-4 w-4 text-cyan-300" />
              <span>বাম/ডান তীর, A/D অথবা ১-২-৩ চেপে লেন বদলান</span>
              <ArrowRight className="h-4 w-4 text-cyan-300" />
            </div>
            {GUIDE_GROUPS.map((group) => (
              <div
                key={group.title}
                className={`rounded-xl border p-3 ${group.toneClass}`}
              >
                <div className="mb-2 text-xs font-extrabold">{group.title}</div>
                <ul className="space-y-1.5">
                  {group.kinds.map((kind) => {
                    const meta = ITEM_CATALOG[kind];
                    return (
                      <li
                        key={kind}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#080f22]/90 px-2.5 py-1.5 text-xs"
                      >
                        <span className="flex items-center gap-2 font-bold text-white">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: meta.accentHex }}
                          />
                          {meta.label}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-300 whitespace-nowrap">
                          {meta.shortEffect}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
