import type { LeaderboardEntry } from './types';

const STORAGE_KEY = 'metabriz_night_shift_leaderboard_bn_v2';
const LAST_NAME_KEY = 'night_shift_hero_player_name_v1';

const SEEDED_ENTRIES: LeaderboardEntry[] = [
  {
    id: 'seed-1',
    name: 'তানভীর (বনানী)',
    score: 1840,
    leads: 140,
    bestStreak: 19,
    shiftTime: 'ভোর ৫:২০ (OT)',
    shiftCompleted: true,
    dateLabel: 'টপ হাসলার',
  },
  {
    id: 'seed-2',
    name: 'নুসরাত (গুলশান)',
    score: 1420,
    leads: 110,
    bestStreak: 15,
    shiftTime: 'ভোর ৫:০৫ (OT)',
    shiftCompleted: true,
    dateLabel: 'গুলশান ফ্লোর',
  },
  {
    id: 'seed-3',
    name: 'সজীব (মিরপুর)',
    score: 1090,
    leads: 85,
    bestStreak: 12,
    shiftTime: 'ভোর ৪:২৮',
    shiftCompleted: false,
    dateLabel: 'মিরপুর ডেস্ক',
  },
  {
    id: 'seed-4',
    name: 'মেহেদী (উত্তরা)',
    score: 820,
    leads: 62,
    bestStreak: 9,
    shiftTime: 'রাত ৩:১৫',
    shiftCompleted: false,
    dateLabel: 'উত্তরা টিম',
  },
  {
    id: 'seed-5',
    name: 'রফিক (ধানমন্ডি)',
    score: 540,
    leads: 41,
    bestStreak: 7,
    shiftTime: 'রাত ২:০২',
    shiftCompleted: false,
    dateLabel: 'ধানমন্ডি',
  },
];

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...SEEDED_ENTRIES];
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [...SEEDED_ENTRIES];
    return parsed
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  } catch {
    return [...SEEDED_ENTRIES];
  }
}

export function saveLeaderboardScore(entry: Omit<LeaderboardEntry, 'id' | 'dateLabel' | 'isPlayer'>): LeaderboardEntry[] {
  const cleanName = entry.name.trim().slice(0, 22) || 'ঢাকা হিরো';
  try {
    localStorage.setItem(LAST_NAME_KEY, cleanName);
  } catch {
    // ignore
  }
  const existing = loadLeaderboard();
  const now = new Date();
  const dateLabel = now.toLocaleDateString('bn-BD', { month: 'short', day: 'numeric' });
  const next: LeaderboardEntry[] = [
    ...existing,
    {
      ...entry,
      name: cleanName,
      id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dateLabel,
      isPlayer: true,
    },
  ]
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadSavedPlayerName(): string {
  try {
    return localStorage.getItem(LAST_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function getBestScore(entries: LeaderboardEntry[]): number {
  return entries.reduce((max, e) => (e.score > max ? e.score : max), 0);
}
