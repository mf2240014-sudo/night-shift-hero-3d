import type { LeaderboardEntry } from './types';

const STORAGE_KEY = 'metabriz_night_shift_leaderboard_bn_v2';
const PENDING_SYNC_KEY = 'metabriz_night_shift_pending_sync_v1';
const GLOBAL_CACHE_KEY = 'metabriz_night_shift_global_cache_v1';
const LAST_NAME_KEY = 'night_shift_hero_player_name_v1';

const SEEDED_ENTRIES: LeaderboardEntry[] = [
  {
    id: 'seed-1',
    name: 'তানভীর (বনানী)',
    score: 1840,
    leads: 140,
    salaryTk: 2450,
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
    salaryTk: 2100,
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
    salaryTk: 1750,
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
    salaryTk: 1400,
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
    salaryTk: 1200,
    bestStreak: 7,
    shiftTime: 'রাত ২:০২',
    shiftCompleted: false,
    dateLabel: 'ধানমন্ডি',
  },
];

function sortBoard(list: LeaderboardEntry[], limit = 20): LeaderboardEntry[] {
  const byId = new Map<string, LeaderboardEntry>();
  for (const item of list) {
    const prev = byId.get(item.id);
    if (!prev || item.isPlayer) {
      byId.set(item.id, { ...prev, ...item });
    }
  }
  return Array.from(byId.values())
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.leads - a.leads ||
        (b.salaryTk ?? 1000) - (a.salaryTk ?? 1000),
    )
    .slice(0, limit);
}

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...SEEDED_ENTRIES];
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [...SEEDED_ENTRIES];
    return sortBoard(parsed, 15);
  } catch {
    return [...SEEDED_ENTRIES];
  }
}

export function loadCachedGlobalLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(GLOBAL_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LeaderboardEntry[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return sortBoard([...parsed, ...loadPendingSyncScores()], 25);
      }
    }
  } catch {
    // ignore
  }
  return sortBoard([...loadLeaderboard(), ...SEEDED_ENTRIES], 25);
}

export function loadPendingSyncScores(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(PENDING_SYNC_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePendingSyncScores(list: LeaderboardEntry[]): void {
  try {
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(list.slice(-20)));
  } catch {
    // ignore
  }
}

/**
 * Always saves immediately to localStorage (works 100% offline),
 * queues the record for background sync, and attempts online upload if connected.
 */
export function saveLeaderboardScore(
  entry: Omit<LeaderboardEntry, 'id' | 'dateLabel' | 'isPlayer' | 'pendingSync'>,
): { entries: LeaderboardEntry[]; newEntry: LeaderboardEntry } {
  const cleanName = entry.name.trim().slice(0, 22) || 'ঢাকা হিরো';
  try {
    localStorage.setItem(LAST_NAME_KEY, cleanName);
  } catch {
    // ignore
  }
  const existing = loadLeaderboard();
  const now = new Date();
  const dateLabel = now.toLocaleDateString('bn-BD', { month: 'short', day: 'numeric' });
  const newEntry: LeaderboardEntry = {
    ...entry,
    salaryTk: typeof entry.salaryTk === 'number' ? Math.round(entry.salaryTk) : 1000,
    name: cleanName,
    id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    dateLabel,
    isPlayer: true,
    pendingSync: true,
  };
  const next = sortBoard([...existing, newEntry], 15);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }

  // Queue for online global leaderboard sync
  const pending = loadPendingSyncScores();
  writePendingSyncScores([...pending, newEntry]);
  return { entries: next, newEntry };
}

export async function fetchGlobalLeaderboard(): Promise<{
  entries: LeaderboardEntry[];
  fromServer: boolean;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { entries: loadCachedGlobalLeaderboard(), fromServer: false };
  }
  try {
    const res = await fetch('/api/leaderboard', { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = (await res.json()) as { entries?: LeaderboardEntry[] };
    const remote = Array.isArray(data.entries) ? data.entries : [];
    const localIds = new Set(loadLeaderboard().filter((e) => e.isPlayer).map((e) => e.id));
    const tagged = remote.map((r) => ({
      ...r,
      isPlayer: localIds.has(r.id),
      pendingSync: false,
    }));
    try {
      localStorage.setItem(GLOBAL_CACHE_KEY, JSON.stringify(tagged));
    } catch {
      // ignore
    }
    const merged = sortBoard([...tagged, ...loadPendingSyncScores()], 25);
    return { entries: merged, fromServer: true };
  } catch {
    return { entries: loadCachedGlobalLeaderboard(), fromServer: false };
  }
}

export async function syncPendingScoresToGlobal(): Promise<{
  syncedCount: number;
  remainingCount: number;
  globalEntries: LeaderboardEntry[] | null;
}> {
  const pending = loadPendingSyncScores();
  if (pending.length === 0) {
    return { syncedCount: 0, remainingCount: 0, globalEntries: null };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { syncedCount: 0, remainingCount: pending.length, globalEntries: null };
  }

  const stillPending: LeaderboardEntry[] = [];
  let syncedCount = 0;
  let latestRemote: LeaderboardEntry[] | null = null;

  for (const item of pending) {
    try {
      const res = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          name: item.name,
          score: item.score,
          leads: item.leads,
          salaryTk: item.salaryTk ?? 1000,
          bestStreak: item.bestStreak,
          shiftTime: item.shiftTime,
          shiftCompleted: item.shiftCompleted,
          dateLabel: item.dateLabel,
        }),
      });
      if (!res.ok) {
        stillPending.push(item);
        continue;
      }
      const data = (await res.json()) as { entries?: LeaderboardEntry[] };
      if (Array.isArray(data.entries)) {
        latestRemote = data.entries;
      }
      syncedCount += 1;
    } catch {
      stillPending.push(item);
    }
  }

  writePendingSyncScores(stillPending);

  // Clear pendingSync flag on synced local rows
  if (syncedCount > 0) {
    const pendingIds = new Set(stillPending.map((p) => p.id));
    const localUpdated = loadLeaderboard().map((row) => ({
      ...row,
      pendingSync: pendingIds.has(row.id),
    }));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(localUpdated));
    } catch {
      // ignore
    }
    if (latestRemote) {
      const localPlayerIds = new Set(localUpdated.filter((e) => e.isPlayer).map((e) => e.id));
      const tagged = latestRemote.map((r) => ({
        ...r,
        isPlayer: localPlayerIds.has(r.id),
        pendingSync: false,
      }));
      try {
        localStorage.setItem(GLOBAL_CACHE_KEY, JSON.stringify(tagged));
      } catch {
        // ignore
      }
      latestRemote = sortBoard([...tagged, ...stillPending], 25);
    }
  }

  return {
    syncedCount,
    remainingCount: stillPending.length,
    globalEntries: latestRemote,
  };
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
