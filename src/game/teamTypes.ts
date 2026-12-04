import type { GamePhase, LuckEventType } from './types';

export type GameMode = 'team' | 'lane';

export type CoworkerState =
  | 'working'
  | 'drowsy'
  | 'asleep'
  | 'napping'
  | 'walking_to_tea'
  | 'brewing_tea'
  | 'walking_back'
  | 'alert_locked'
  | 'alert_suspended'
  | 'alert_disabled'
  | 'roaming';

export interface CoworkerProfile {
  id: number;
  name: string;
  enName: string;
  role: string;
  deskX: number;
  deskZ: number;
  deskRotY: number; // Math.PI = top row facing forward (+Z) toward camera; 0 = bottom row facing -Z
  row: 'back' | 'front';
  shirtHex: number;
  accentHex: number;
  skinHex: number;
  hairHex: number;
  hairStyle: 'tousled' | 'hijab' | 'spiky' | 'beanie' | 'bun' | 'neat' | 'bob';
  hasGlasses: boolean;
  headsetGlowHex: number;
}

export const COWORKER_PROFILES: readonly CoworkerProfile[] = [
  {
    id: 0,
    name: 'তানভীর',
    enName: 'Tanvir',
    role: 'ব্রুকলিন রেন্টালস',
    deskX: -6.1,
    deskZ: -4.2,
    deskRotY: Math.PI,
    row: 'back',
    shirtHex: 0xf59e0b,
    accentHex: 0x0f172a,
    skinHex: 0xc68652,
    hairHex: 0x18141c,
    hairStyle: 'tousled',
    hasGlasses: true,
    headsetGlowHex: 0x2dd4bf,
  },
  {
    id: 1,
    name: 'নুসরাত',
    enName: 'Nusrat',
    role: 'অস্টিন স্টুডিও',
    deskX: -2.6,
    deskZ: -4.2,
    deskRotY: Math.PI,
    row: 'back',
    shirtHex: 0x0d9488,
    accentHex: 0x99f6e4,
    skinHex: 0xd49b6a,
    hairHex: 0x134e4a,
    hairStyle: 'hijab',
    hasGlasses: true,
    headsetGlowHex: 0xfb7185,
  },
  {
    id: 2,
    name: 'সজীব',
    enName: 'Sajib',
    role: 'মায়ামি কন্ডো',
    deskX: 0.9,
    deskZ: -4.2,
    deskRotY: Math.PI,
    row: 'back',
    shirtHex: 0xf43f5e,
    accentHex: 0x1e293b,
    skinHex: 0xb97a49,
    hairHex: 0x17141a,
    hairStyle: 'spiky',
    hasGlasses: true,
    headsetGlowHex: 0xfbbf24,
  },
  {
    id: 3,
    name: 'মেহেদী',
    enName: 'Mehedi',
    role: 'ডালাস হাউস',
    deskX: 4.4,
    deskZ: -4.2,
    deskRotY: Math.PI,
    row: 'back',
    shirtHex: 0x2563eb,
    accentHex: 0xfbbf24,
    skinHex: 0xc98b59,
    hairHex: 0xf59e0b,
    hairStyle: 'beanie',
    hasGlasses: false,
    headsetGlowHex: 0x38bdf8,
  },
  {
    id: 4,
    name: 'ফারহানা',
    enName: 'Farhana',
    role: 'শিকাগো লফট',
    deskX: -4.9,
    deskZ: 2.3,
    deskRotY: 0,
    row: 'front',
    shirtHex: 0x8b5cf6,
    accentHex: 0xede9fe,
    skinHex: 0xd9a173,
    hairHex: 0x1d1620,
    hairStyle: 'bun',
    hasGlasses: false,
    headsetGlowHex: 0x34d399,
  },
  {
    id: 5,
    name: 'রফিক',
    enName: 'Rafiq',
    role: 'এলএ অ্যাপার্টমেন্ট',
    deskX: -1.1,
    deskZ: 2.3,
    deskRotY: 0,
    row: 'front',
    shirtHex: 0x10b981,
    accentHex: 0x064e3b,
    skinHex: 0xb57444,
    hairHex: 0x15151a,
    hairStyle: 'neat',
    hasGlasses: true,
    headsetGlowHex: 0xfde047,
  },
  {
    id: 6,
    name: 'তাসনিম',
    enName: 'Tasnim',
    role: 'সিয়াটল স্যুইট',
    deskX: 2.7,
    deskZ: 2.3,
    deskRotY: 0,
    row: 'front',
    shirtHex: 0xea580c,
    accentHex: 0xfef3c7,
    skinHex: 0xd29767,
    hairHex: 0x1f171c,
    hairStyle: 'bob',
    hasGlasses: false,
    headsetGlowHex: 0x2dd4bf,
  },
];

export interface MarketplaceTaskTemplate {
  kind: 'post' | 'reply' | 'proxy' | 'tour' | 'photos' | 'inbox';
  title: string;
  detail: string;
  buttonLabel: string;
  cityTag: string;
}

export const MARKETPLACE_TASK_TEMPLATES: readonly MarketplaceTaskTemplate[] = [
  {
    kind: 'post',
    title: 'অ্যাপার্টমেন্ট লিস্টিং পোস্ট করুন',
    detail: 'Brooklyn 2BR · $2,150/মাস · ফটো রেডি',
    buttonLabel: 'পোস্ট করুন (+১০ লিড)',
    cityTag: 'NY · Brooklyn',
  },
  {
    kind: 'reply',
    title: 'USA ক্লায়েন্টকে রিপ্লাই দিন',
    detail: '“Hi, is the Austin Studio still available?”',
    buttonLabel: 'রিপ্লাই দিন (+১০ লিড)',
    cityTag: 'TX · Austin',
  },
  {
    kind: 'proxy',
    title: 'প্রক্সি চেক করুন',
    detail: 'USA রেসিডেনশিয়াল IP · Dallas, TX',
    buttonLabel: 'প্রক্সি ভেরিফাই (+১০ লিড)',
    cityTag: 'IP · Clean',
  },
  {
    kind: 'tour',
    title: 'অ্যাপার্টমেন্ট ট্যুর কনফার্ম করুন',
    detail: 'Miami 1BR Condo · শনিবার বিকেল ৩টা',
    buttonLabel: 'কনফার্ম করুন (+১০ লিড)',
    cityTag: 'FL · Miami',
  },
  {
    kind: 'photos',
    title: 'রেন্টাল ছবি আপলোড করুন',
    detail: 'Chicago Loft · ৬টি HD ছবি সিলেক্টেড',
    buttonLabel: 'আপলোড করুন (+১০ লিড)',
    cityTag: 'IL · Chicago',
  },
  {
    kind: 'inbox',
    title: 'ম্যাসেঞ্জার ইনবক্সে উত্তর দিন',
    detail: '৪ জন নতুন USA রেন্টার অপেক্ষা করছে',
    buttonLabel: 'উত্তর পাঠান (+১০ লিড)',
    cityTag: 'Messenger',
  },
];

export interface ActiveMarketplaceTask {
  id: number;
  kind: MarketplaceTaskTemplate['kind'];
  title: string;
  detail: string;
  buttonLabel: string;
  cityTag: string;
  timeLeft: number;
  duration: number;
  rewardLeads: number;
  rewardTk: number;
}

export function getSeatWorldCoords(profile: CoworkerProfile): { x: number; z: number; yaw: number } {
  const seatOffset = 0.86;
  return {
    x: profile.deskX,
    z: profile.row === 'back' ? profile.deskZ - seatOffset : profile.deskZ + seatOffset,
    yaw: profile.deskRotY,
  };
}

export const DOOR_WORLD_POS = { x: -8.15, z: -0.8 } as const;

export function isAlertState(state: CoworkerState): boolean {
  return state === 'alert_locked' || state === 'alert_suspended' || state === 'alert_disabled';
}

export interface CoworkerOverlayMarker {
  id: number;
  name: string;
  state: CoworkerState;
  energy: number;
  brewProgress: number; // 0..1 when brewing_tea
  teaBoostLeft: number; // seconds left of 2x boost
  cheered: boolean;
  xPct: number;
  yPct: number;
  visible: boolean;
  ownerPlayerId: string | null;
  ownerName: string | null;
  isSelf: boolean;
  isRemotePlayer: boolean;
}

export interface TeamBubbleEvent {
  id: number;
  speaker: string;
  text: string;
  tone: 'good' | 'tea' | 'sleep' | 'alert' | 'cheer' | 'rush';
  xPct: number;
  yPct: number;
}

export interface TeamPopupEvent {
  id: number;
  text: string;
  color: string;
  xPct: number;
  yPct: number;
}

export interface TeamHUDState {
  phase: GamePhase;
  score: number;
  leads: number;
  myLeads: number;
  salaryTk: number; // Starts at 1,000 টাকা; +100 per task, -200 per caught secret nap fine
  finesCount: number;
  finesTotalTk: number;
  tasksCompleted: number;
  tasksFailed: number;
  streak: number;
  bestStreak: number;
  morale: number; // 0..100 অফিসের মনোবল
  myEnergy: number; // 0..100 player's own energy bar
  myState: CoworkerState;
  myTeaBoostLeft: number;
  isSeatedAtOwnDesk: boolean;
  showSleepChoice: boolean; // Pops up when myEnergy < 40%
  isNapping: boolean;
  napDangerLevel: number; // 0..1 how close patrolling Team Lead / looking coworker is
  fineAlertBanner: string | null; // "ধরা খাইছেন! ঘুমানোর জন্য ২০০ টাকা ফাইন!"
  activeTask: ActiveMarketplaceTask | null;
  lastTaskFlash: { text: string; tone: 'good' | 'bad' } | null;
  elapsedSec: number;
  shiftTimeLabel: string; // সন্ধ্যা ৭:০০ .. ভোর ৫:০০
  skyPhaseLabel: string; // 'সন্ধ্যার আকাশ' | 'গভীর রাত' | 'ভোরের আলো'
  shiftProgress: number;
  isOvertime: boolean;
  shiftCompleted: boolean;
  luckEvent: LuckEventType;
  luckEventTimeLeft: number;
  teasBrewed: number;
  deskKnocks: number;
  alertsFixed: number;
  cheersGiven: number;
  activeTeaTrips: number;
  sleepingCount: number;
  alertCount: number;
  boostedCount: number;
  shiftCelebrationBanner: boolean;
  teaCornerHovered: boolean;
  teaCornerScreen: { xPct: number; yPct: number };
  markers: CoworkerOverlayMarker[];
  isMultiplayer: boolean;
  myCoworkerId: number | null;
  nearbyPrompt: {
    label: string;
    tone: 'knock' | 'fix' | 'tea' | 'sit' | 'lead' | 'cheer' | 'delivery' | 'radio';
  } | null;
  // Surprise CEO / Boss Entry ("বস আসছে!")
  bossPhase: 'none' | 'warning' | 'patrolling' | 'leaving';
  bossTimeLeft: number;
  bossAlertBanner: string | null;
  bossCaughtCount: number;
  bossFineTotalTk: number;
  // 3:00 AM Kacchi Biryani & Singara Delivery Treat
  deliveryActive: boolean;
  deliveryTimeLeft: number;
  deliveryCollected: boolean;
  deliveryBanner: string | null;
  deliveryScreen: { xPct: number; yPct: number; visible: boolean };
  // Offline Procedural Lofi Night Music Radio
  lofiPlaying: boolean;
}

export const TEAM_DIALOGUES = {
  goMakeTea: [
    'ঘুম চলে আসছে ভাই, যাইয়া চা বানাইয়া নিয়া আসি!',
    'চোখ বুজে আসছে, এক কাপ কড়া চা বানাই!',
  ],
  teaReady: [
    'এইবার জমলো খেলা!',
    'এইবার জমলো খেলা! আজকে লিডের বন্যা হবে!',
  ],
  cheerPlayer: [
    'জলদি চা নিয়ে আয় মামা!',
    'জলদি চা নিয়ে আয় মামা, লিড জমে গেছে!',
  ],
  wakeUp: [
    'ঘুমাই নাই ভাই, চিন্তা করতেছিলাম!',
    'বস দেখে ফেলছে নাকি? ঘুমাই নাই ভাই!',
    'ঘুমাই নাই ভাই, চিন্তা করতেছিলাম!',
  ],
  accountLocked: [
    'আজিব বাত তো!',
    'আজিব বাত তো! আবার অ্যাকাউন্ট লক খাইসে!',
  ],
  suspended: [
    'আজিব বাত তো!',
    'আজিব বাত তো! মার্কেটপ্লেস সাসপেন্ডেড!',
  ],
  disabled: [
    'আজিব বাত তো!',
    'আজিব বাত তো! USA আইডি ডিজেবল করে দিলো!',
  ],
  fixedAlert: [
    'বাঁচলাম ভাই, নতুন আইডি ধরছি!',
    'বাঁচলাম ভাই, নতুন আইডি ধরছি! আবার শুরু!',
  ],
  caughtNapping: [
    'এই যে! ক্যামনে ঘুমাচ্ছে দেখেন, ২০০ টাকা ফাইন!',
  ],
  leadBurst: [
    'আজকে লিডের বন্যা!',
    'US শিফটের রাজা আমরা!',
    'ব্রুকলিন ২বিআর ট্যুর কনফার্ম!',
  ],
  hotRush: ['হট লিস্টিং রাশ! আজকে লিডের বন্যা!'],
  shadowban: ['সাবধান! শ্যাডোব্যান চলছে, আইডি লক রিস্ক বেশি!'],
  shiftDone: ['ভোর ৫:০০ বেজে গেছে, অফিস ছুটি!'],
  bossWarning: ['সাবধান! বস অফিসে ঢুকছেন! তাড়াতাড়ি নিজের সিটে বসুন!'],
  bossScold: ['কী হচ্ছে এখানে? কালকে সকালে দেখা করবেন!'],
  bossGood: ['বাহ! সবাই মন দিয়ে কাজ করছে, দারুণ!'],
  deliveryArrived: ['রাত ৩টার বিরিয়ানি ট্রিট চলে এসেছে! দরজায় গিয়ে খাবার রিসিভ করুন!'],
  deliveryThanks: ['বস, আজকে রাতটা জমে গেল!'],
} as const;
