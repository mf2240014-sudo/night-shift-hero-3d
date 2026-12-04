export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type LaneIndex = 0 | 1 | 2; // 0 = Left (-2.2), 1 = Center (0), 2 = Right (+2.2)

export type LuckEventType = 'normal' | 'hot_rush' | 'shadowban';

export type ItemKind =
  | 'lead'
  | 'fb_id'
  | 'proxy'
  | 'cha'
  | 'coffee'
  | 'padlock'
  | 'warning'
  | 'hammer'
  | 'ghost';

export type ItemCategory = 'collectible' | 'powerup' | 'hazard';

export interface ItemMeta {
  kind: ItemKind;
  category: ItemCategory;
  label: string;
  shortEffect: string;
  accentHex: string;
}

export const LANE_POSITIONS: readonly [number, number, number] = [-2.35, 0, 2.35];

export const SHIFT_DURATION_SECONDS = 150; // সন্ধ্যা ৭:০০ -> ভোর ৫:০০ (১০ ঘণ্টা = ৬০০ ইন-গেম মিনিট)

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

export function toBnDigits(input: number | string): string {
  return String(input).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatBnNumber(n: number): string {
  return toBnDigits(Math.round(n).toLocaleString('en-US'));
}

export const ITEM_CATALOG: Record<ItemKind, ItemMeta> = {
  lead: {
    kind: 'lead',
    category: 'collectible',
    label: 'অ্যাপার্টমেন্ট লিড',
    shortEffect: '+১০ পয়েন্ট · +১ লিড',
    accentHex: '#10b981',
  },
  fb_id: {
    kind: 'fb_id',
    category: 'collectible',
    label: 'ভেরিফায়েড USA FB আইডি',
    shortEffect: '+৩৫ পয়েন্ট · +৮ হেলথ',
    accentHex: '#f59e0b',
  },
  proxy: {
    kind: 'proxy',
    category: 'collectible',
    label: 'ক্লিন USA প্রক্সি',
    shortEffect: '+২০ পয়েন্ট · শিল্ড',
    accentHex: '#38bdf8',
  },
  cha: {
    kind: 'cha',
    category: 'powerup',
    label: 'টং-এর চা',
    shortEffect: '+৩০ এনার্জি · স্লো-মো',
    accentHex: '#fbbf24',
  },
  coffee: {
    kind: 'coffee',
    category: 'powerup',
    label: 'ব্ল্যাক কফি',
    shortEffect: '+৩৮ এনার্জি · স্লো-মো',
    accentHex: '#fb923c',
  },
  padlock: {
    kind: 'padlock',
    category: 'hazard',
    label: 'অ্যাকাউন্ট লকড',
    shortEffect: '-২৪ হেলথ',
    accentHex: '#ef4444',
  },
  warning: {
    kind: 'warning',
    category: 'hazard',
    label: 'মার্কেটপ্লেস সাসপেন্ডেড',
    shortEffect: '-১৮ হেলথ · -৮ এনার্জি',
    accentHex: '#f97316',
  },
  hammer: {
    kind: 'hammer',
    category: 'hazard',
    label: 'আইডি ডিজেবল্ড (ব্যান)',
    shortEffect: '-২৮ হেলথ',
    accentHex: '#dc2626',
  },
  ghost: {
    kind: 'ghost',
    category: 'hazard',
    label: 'ঘুমের ভূত',
    shortEffect: '-২৪ এনার্জি',
    accentHex: '#a855f7',
  },
};

export interface SpeechBubbleEvent {
  id: number;
  text: string;
  tone: 'good' | 'power' | 'bad' | 'rush';
  xPct: number;
  yPct: number;
}

export interface ScorePopupEvent {
  id: number;
  text: string;
  color: string;
  xPct: number;
  yPct: number;
}

export interface GameHUDState {
  phase: GamePhase;
  score: number;
  leads: number;
  streak: number;
  bestStreak: number;
  multiplier: number;
  health: number; // 0..100 Account Health
  energy: number; // 0..100 Awake/Energy Bar
  lane: LaneIndex;
  elapsedSec: number;
  shiftTimeLabel: string; // e.g. "সন্ধ্যা ৭:০০" .. "ভোর ৫:০০"
  shiftProgress: number; // 0..1 (capped at 1 during overtime)
  isOvertime: boolean;
  shiftCompleted: boolean;
  luckEvent: LuckEventType;
  luckEventTimeLeft: number;
  slowMoTimeLeft: number;
  shieldTimeLeft: number;
  chaDrunk: number;
  hazardsDodged: number;
  endReason: 'locked' | 'asleep' | null;
  shiftCelebrationBanner: boolean;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  leads: number;
  salaryTk?: number;
  bestStreak: number;
  shiftTime: string;
  shiftCompleted: boolean;
  dateLabel: string;
  isPlayer?: boolean;
  pendingSync?: boolean;
}

export const BENGALI_LINES = {
  cha: [
    'মামা, একদম চাঙ্গা হয়ে গেলাম!',
    'টং-এর চা ছাড়া শিফট চলে না!',
    'এইবার জমলো খেলা!',
  ],
  coffee: [
    'মামা, একদম চাঙ্গা হয়ে গেলাম!',
    'ব্ল্যাক কফি মেরে ভোর ৫টা পর্যন্ত রেডি!',
    'ডাবল শট! চোখ এখন একদম ক্লিয়ার!',
  ],
  lock: [
    'আজিব বাত তো! আইডি লক খাইসে!',
    'আবার চেকপয়েন্ট দিলো মামা!',
  ],
  hammer: [
    'আজিব বাত তো! ব্যান হ্যামার!',
    'আইডি ডিজেবল করে দিলো রে ভাই!',
  ],
  warning: [
    'মার্কেটপ্লেস ওয়ার্নিং খাইসেরে!',
    'লিস্টিং রিভিউতে পড়ে গেছে মামা!',
  ],
  ghost: [
    'ঘুম ধরে গেছে রে মামা!',
    'চা লাগবে, চোখ বন্ধ হয়ে আসছে!',
  ],
  streak: [
    'আজকে লিডের বন্যা!',
    'US শিফটের রাজা আমরা!',
    'ক্লায়েন্ট ইনবক্স একদম ভরা!',
  ],
  hotRush: [
    'আজকে লিডের বন্যা! ২x রাশ!',
    'US শিফটের রাজা আমরা!',
  ],
  shadowban: [
    'সাবধান! শ্যাডোব্যান চলছে!',
    'লক রিস্ক বেশি, প্রক্সি বাঁচাও মামা!',
  ],
  proxy: [
    'ক্লিন USA প্রক্সি! একদম সেফ!',
    'শিল্ড অন, আইডি লক করতে পারবে না!',
  ],
  fbId: [
    'বাঁচলাম ভাই, নতুন আইডি ধরছি!',
    'গোল্ডেন আইডি! আজকে খেলা হবে!',
  ],
  shieldBlock: [
    'প্রক্সি বাঁচায় দিলো মামা!',
    'লক ব্লকড! স্মুথ হাসল!',
  ],
  shiftComplete: [
    'ভোর ৫:০০ বেজে গেছে, অফিস ছুটি!',
  ],
} as const;

export function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Formats shift elapsed seconds across সন্ধ্যা ৭:০০ (7:00 PM) → ভোর ৫:০০ (5:00 AM) (10 in-game hours = 600 mins).
 */
export function formatShiftTime(elapsedSec: number): {
  label: string;
  shortPeriod: 'সন্ধ্যা' | 'রাত' | 'ভোর' | 'সকাল';
  progress: number;
  isOvertime: boolean;
} {
  const ratio = elapsedSec / SHIFT_DURATION_SECONDS;
  const totalGameMinutes = Math.floor(ratio * 600); // 10 hours = 600 mins (19:00 -> 05:00)
  const startMinuteOfDay = 19 * 60; // 7:00 PM
  const absMins = (startMinuteOfDay + totalGameMinutes) % (24 * 60);
  const h24 = Math.floor(absMins / 60);
  const mins = absMins % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;

  let period: 'সন্ধ্যা' | 'রাত' | 'ভোর' | 'সকাল' = 'রাত';
  if (h24 >= 18 && h24 < 20) period = 'সন্ধ্যা';
  else if (h24 >= 20 || h24 < 4) period = 'রাত';
  else if (h24 >= 4 && h24 < 6) period = 'ভোর';
  else period = 'সকাল';

  const timeStr = `${period} ${toBnDigits(h12)}:${toBnDigits(mins.toString().padStart(2, '0'))}`;
  if (totalGameMinutes < 600) {
    return {
      label: timeStr,
      shortPeriod: period,
      progress: Math.min(1, ratio),
      isOvertime: false,
    };
  }
  return {
    label: `${timeStr} (OT)`,
    shortPeriod: period,
    progress: 1,
    isOvertime: true,
  };
}
