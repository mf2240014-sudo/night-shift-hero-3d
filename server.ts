import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  ClientMessage,
  NetCoworkerSnapshot,
  NetCoworkerState,
  NetFxEvent,
  NetLuckEvent,
  NetPlayerInfo,
  NetRoomPhase,
  NetRoomSnapshot,
  ServerMessage,
} from './src/game/multiplayerTypes.ts';
import { QUICK_EMOTES } from './src/game/multiplayerTypes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Security & resource bounds
const MAX_ROOMS = 150;
const MAX_PLAYERS_PER_ROOM = 7;
const ROOM_IDLE_TTL_MS = 15 * 60 * 1000;
const MAX_MSGS_PER_SECOND = 28;
const SHIFT_DURATION_SEC = 150;
const BREW_DURATION_SEC = 3.0;
const TEA_BOOST_SEC = 18.0;
const TASK_COOLDOWN_MS = 3500;

interface DeskLayout {
  id: number;
  name: string;
  deskX: number;
  deskZ: number;
  row: 'back' | 'front';
  seatZ: number;
  seatFacingY: number;
}

const DESK_LAYOUTS: readonly DeskLayout[] = [
  { id: 0, name: 'তানভীর', deskX: -6.1, deskZ: -4.2, row: 'back', seatZ: -5.06, seatFacingY: Math.PI },
  { id: 1, name: 'নুসরাত', deskX: -2.6, deskZ: -4.2, row: 'back', seatZ: -5.06, seatFacingY: Math.PI },
  { id: 2, name: 'সজীব', deskX: 0.9, deskZ: -4.2, row: 'back', seatZ: -5.06, seatFacingY: Math.PI },
  { id: 3, name: 'মেহেদী', deskX: 4.4, deskZ: -4.2, row: 'back', seatZ: -5.06, seatFacingY: Math.PI },
  { id: 4, name: 'ফারহানা', deskX: -4.9, deskZ: 2.3, row: 'front', seatZ: 3.16, seatFacingY: 0 },
  { id: 5, name: 'রফিক', deskX: -1.1, deskZ: 2.3, row: 'front', seatZ: 3.16, seatFacingY: 0 },
  { id: 6, name: 'তাসনিম', deskX: 2.7, deskZ: 2.3, row: 'front', seatZ: 3.16, seatFacingY: 0 },
];

const TEA_STAND_X = 6.6;
const TEA_STAND_Z = -0.75;
const TEA_POUR_X = 8.4;
const TEA_POUR_Z = -1.14;
const INTERACT_RANGE_NET = 3.9;
const BOT_ALERT_SELF_FIX_SEC = 13.5;

const LINES = {
  goMakeTea: [
    'ঘুম চলে আসছে ভাই, যাইয়া চা বানাইয়া নিয়া আসি!',
    'চোখ বুজে আসছে, এক কাপ কড়া চা বানাই!',
  ],
  teaReady: [
    'এইবার জমলো খেলা!',
    'এইবার জমলো খেলা! আজকে লিডের বন্যা হবে!',
  ],
  cheer: [
    'জলদি চা নিয়ে আয় মামা!',
    'জলদি চা নিয়ে আয় মামা, লিড জমে গেছে!',
  ],
  wakeUp: [
    'ঘুমাই নাই ভাই, চিন্তা করতেছিলাম!',
    'বস দেখে ফেলছে নাকি? ঘুমাই নাই ভাই!',
    'ঘুমাই নাই ভাই, চিন্তা করতেছিলাম!',
  ],
  locked: ['আজিব বাত তো!', 'আজিব বাত তো! আবার অ্যাকাউন্ট লক খাইসে!'],
  suspended: ['আজিব বাত তো!', 'আজিব বাত তো! মার্কেটপ্লেস সাসপেন্ডেড!'],
  disabled: ['আজিব বাত তো!', 'আজিব বাত তো! USA আইডি ডিজেবল করে দিলো!'],
  fixed: [
    'বাঁচলাম ভাই, নতুন আইডি ধরছি!',
    'বাঁচলাম ভাই, নতুন আইডি ধরছি! আবার শুরু!',
  ],
  caughtNapping: ['এই যে! ক্যামনে ঘুমাচ্ছে দেখেন, ২০০ টাকা ফাইন!'],
  leadBurst: ['আজকে লিডের বন্যা!', 'US শিফটের রাজা আমরা!', 'ব্রুকলিন ২বিআর ট্যুর কনফার্ম!'],
} as const;

function isAlert(state: NetCoworkerState): boolean {
  return state === 'alert_locked' || state === 'alert_suspended' || state === 'alert_disabled';
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'ঢাকা হিরো';
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 20);
  return cleaned.length > 0 ? cleaned : 'ঢাকা হিরো';
}

function sanitizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return /^\d{4}$/.test(trimmed) ? trimmed : null;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

interface ServerPlayer {
  id: string;
  ws: WebSocket;
  name: string;
  coworkerId: number;
  score: number;
  leads: number;
  salaryTk: number;
  finesCount: number;
  knocks: number;
  teas: number;
  alertsFixed: number;
  cheers: number;
  msgCountWindow: number;
  windowStartMs: number;
  lastEmoteMs: number;
  lastTaskActionMs: number;
  peerId: string | null;
  isSpeaking: boolean;
}

interface Waypoint {
  x: number;
  z: number;
}

interface ServerCoworker {
  id: number;
  state: NetCoworkerState;
  energy: number;
  drowsyTimer: number;
  alertRecoverTimer: number;
  napCatchAccum: number;
  leadTimer: number;
  leadPingTimer: number;
  brewTimer: number;
  brewPourEmitted: boolean;
  teaBoostLeft: number;
  cheered: boolean;
  cheerCooldown: number;
  teaSlot: 0 | 1;
  posX: number;
  posZ: number;
  facingY: number;
  moving: boolean;
  waypoints: Waypoint[];
  waypointIdx: number;
  ownerPlayerId: string | null;
}

interface GameRoom {
  code: string;
  hostPlayerId: string;
  phase: NetRoomPhase;
  teamScore: number;
  teamLeads: number;
  streak: number;
  bestStreak: number;
  morale: number;
  elapsedSec: number;
  shiftCompleted: boolean;
  celebrationTimer: number;
  luckEvent: NetLuckEvent;
  luckEventTimeLeft: number;
  nextLuckEventIn: number;
  nextAlertIn: number;
  teasBrewed: number;
  deskKnocks: number;
  alertsFixed: number;
  cheersGiven: number;
  guaranteedFirstTeaDone: boolean;
  teamLeadX: number;
  teamLeadDir: number;
  teamLeadYaw: number;
  teamLeadPauseTimer: number;
  // Surprise CEO Boss entry ("বস আসছে!")
  bossPhase: 'none' | 'warning' | 'patrolling' | 'leaving';
  bossX: number;
  bossZ: number;
  bossYaw: number;
  bossTimer: number;
  bossNextTriggerSec: number;
  bossWaypointIdx: number;
  bossScoldedIds: Set<number>;
  // 3:00 AM Kacchi Biryani & Singara Delivery Treat
  deliveryActive: boolean;
  deliveryCollected: boolean;
  deliveryTimeLeft: number;
  deliveryNextTriggerSec: number;
  nextFxId: number;
  lastActivityMs: number;
  players: Map<string, ServerPlayer>;
  coworkers: ServerCoworker[];
}

const rooms = new Map<string, GameRoom>();

const DOOR_X = -8.15;
const DOOR_Z = -0.8;

// -------- Persistent Global High-Score Leaderboard (JSON file backed) --------
interface GlobalLeaderboardRow {
  id: string;
  name: string;
  score: number;
  leads: number;
  salaryTk: number;
  bestStreak: number;
  shiftTime: string;
  shiftCompleted: boolean;
  dateLabel: string;
}

const LEADERBOARD_FILE = path.resolve(process.cwd(), 'data', 'leaderboard.json');
const SEEDED_GLOBAL_BOARD: GlobalLeaderboardRow[] = [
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

let globalBoardCache: GlobalLeaderboardRow[] | null = null;
const lbPostRate = new Map<string, { count: number; startMs: number }>();

function loadGlobalBoard(): GlobalLeaderboardRow[] {
  if (globalBoardCache) return globalBoardCache;
  try {
    if (fs.existsSync(LEADERBOARD_FILE)) {
      const raw = fs.readFileSync(LEADERBOARD_FILE, 'utf8');
      const parsed = JSON.parse(raw) as GlobalLeaderboardRow[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        globalBoardCache = parsed.slice(0, 25);
        return globalBoardCache;
      }
    }
  } catch {
    // Fallback to seeded leaderboard if file unreadable
  }
  globalBoardCache = [...SEEDED_GLOBAL_BOARD];
  return globalBoardCache;
}

function persistGlobalBoard(rows: GlobalLeaderboardRow[]): void {
  globalBoardCache = rows;
  try {
    const dir = path.dirname(LEADERBOARD_FILE);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${LEADERBOARD_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(rows, null, 2), 'utf8');
    fs.renameSync(tmp, LEADERBOARD_FILE);
  } catch {
    // Non-fatal if filesystem is read-only
  }
}

function sanitizePeerId(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return /^[a-zA-Z0-9_-]{4,64}$/.test(trimmed) ? trimmed : null;
}

function buildPathToTea(layout: DeskLayout, slot: 0 | 1): Waypoint[] {
  const slotZ = TEA_STAND_Z + (slot === 0 ? -0.18 : 1.08);
  const slotX = TEA_STAND_X - (slot === 0 ? 0 : 0.15);
  if (layout.row === 'back') {
    return [
      { x: layout.deskX, z: layout.deskZ - 2.0 },
      { x: 6.05, z: -6.1 },
      { x: 6.15, z: -1.6 },
      { x: slotX, z: slotZ },
    ];
  }
  return [
    { x: layout.deskX, z: layout.deskZ + 2.15 },
    { x: 5.45, z: 4.45 },
    { x: 5.85, z: 0.2 },
    { x: slotX, z: slotZ },
  ];
}

function buildPathToDesk(layout: DeskLayout): Waypoint[] {
  if (layout.row === 'back') {
    return [
      { x: 6.15, z: -1.6 },
      { x: 6.05, z: -6.1 },
      { x: layout.deskX, z: layout.deskZ - 2.0 },
      { x: layout.deskX, z: layout.seatZ },
    ];
  }
  return [
    { x: 5.85, z: 0.2 },
    { x: 5.45, z: 4.45 },
    { x: layout.deskX, z: layout.deskZ + 2.15 },
    { x: layout.deskX, z: layout.seatZ },
  ];
}

function createInitialCoworkers(): ServerCoworker[] {
  const energies = [46, 78, 38, 86, 62, 62, 92];
  return DESK_LAYOUTS.map((d, i) => ({
    id: d.id,
    state: 'working',
    energy: energies[i] ?? 75,
    drowsyTimer: 0,
    alertRecoverTimer: 0,
    napCatchAccum: 0,
    leadTimer: 2.8 + i * 0.9,
    leadPingTimer: 0,
    brewTimer: 0,
    brewPourEmitted: false,
    teaBoostLeft: 0,
    cheered: false,
    cheerCooldown: 0,
    teaSlot: 0,
    posX: d.deskX,
    posZ: d.seatZ,
    facingY: d.seatFacingY,
    moving: false,
    waypoints: [],
    waypointIdx: 0,
    ownerPlayerId: null,
  }));
}

function generateUniqueRoomCode(): string | null {
  if (rooms.size >= MAX_ROOMS) return null;
  for (let attempt = 0; attempt < 60; attempt++) {
    const code = String(crypto.randomInt(1000, 10000));
    if (!rooms.has(code)) return code;
  }
  return null;
}

function sendMsg(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(room: GameRoom, msg: ServerMessage): void {
  const payload = JSON.stringify(msg);
  for (const player of room.players.values()) {
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(payload);
    }
  }
}

function emitFx(room: GameRoom, partial: Omit<NetFxEvent, 'eventId'>): void {
  broadcast(room, {
    type: 'room:fx',
    fx: { eventId: room.nextFxId++, ...partial },
  });
}

function buildSnapshot(room: GameRoom): NetRoomSnapshot {
  const players: NetPlayerInfo[] = Array.from(room.players.values())
    .map((p) => ({
      id: p.id,
      name: p.name,
      coworkerId: p.coworkerId,
      score: p.score,
      leads: p.leads,
      salaryTk: Math.round(p.salaryTk),
      finesCount: p.finesCount,
      knocks: p.knocks,
      teas: p.teas,
      alertsFixed: p.alertsFixed,
      cheers: p.cheers,
      isHost: p.id === room.hostPlayerId,
      peerId: p.peerId,
      isSpeaking: p.isSpeaking,
    }))
    .sort((a, b) => b.score - a.score || a.coworkerId - b.coworkerId);

  const coworkers: NetCoworkerSnapshot[] = room.coworkers.map((c) => {
    const owner = c.ownerPlayerId ? room.players.get(c.ownerPlayerId) : undefined;
    return {
      id: c.id,
      state: c.state,
      energy: Math.round(c.energy),
      brewProgress: c.state === 'brewing_tea' ? clamp(c.brewTimer / BREW_DURATION_SEC, 0, 1) : 0,
      teaBoostLeft: Number(c.teaBoostLeft.toFixed(1)),
      cheered: c.cheered,
      leadPingActive: c.leadPingTimer > 0,
      posX: Number(c.posX.toFixed(3)),
      posZ: Number(c.posZ.toFixed(3)),
      facingY: Number(c.facingY.toFixed(3)),
      moving: c.moving,
      ownerPlayerId: c.ownerPlayerId,
      ownerName: owner ? owner.name : null,
    };
  });

  return {
    code: room.code,
    phase: room.phase,
    teamScore: room.teamScore,
    teamLeads: room.teamLeads,
    streak: room.streak,
    bestStreak: room.bestStreak,
    morale: Math.round(room.morale),
    elapsedSec: Number(room.elapsedSec.toFixed(2)),
    shiftCompleted: room.shiftCompleted,
    celebrationActive: room.celebrationTimer > 0,
    luckEvent: room.luckEvent,
    luckEventTimeLeft: Number(room.luckEventTimeLeft.toFixed(1)),
    teasBrewed: room.teasBrewed,
    deskKnocks: room.deskKnocks,
    alertsFixed: room.alertsFixed,
    cheersGiven: room.cheersGiven,
    teamLeadX: Number(room.teamLeadX.toFixed(3)),
    teamLeadYaw: Number(room.teamLeadYaw.toFixed(3)),
    bossPhase: room.bossPhase,
    bossX: Number(room.bossX.toFixed(3)),
    bossZ: Number(room.bossZ.toFixed(3)),
    bossYaw: Number(room.bossYaw.toFixed(3)),
    bossTimeLeft: Number(Math.max(0, room.bossTimer).toFixed(1)),
    deliveryActive: room.deliveryActive && !room.deliveryCollected,
    deliveryTimeLeft: Number(Math.max(0, room.deliveryTimeLeft).toFixed(1)),
    deliveryCollected: room.deliveryCollected,
    players,
    coworkers,
  };
}

function getCoworkerDisplayName(room: GameRoom, cw: ServerCoworker): string {
  if (cw.ownerPlayerId) {
    const owner = room.players.get(cw.ownerPlayerId);
    if (owner) return owner.name;
  }
  return DESK_LAYOUTS[cw.id].name;
}

function activeTeaTrips(room: GameRoom): number {
  return room.coworkers.filter(
    (c) => c.state === 'walking_to_tea' || c.state === 'brewing_tea',
  ).length;
}

function pickFreeTeaSlot(room: GameRoom): 0 | 1 {
  const taken0 = room.coworkers.some(
    (c) => (c.state === 'walking_to_tea' || c.state === 'brewing_tea') && c.teaSlot === 0,
  );
  return taken0 ? 1 : 0;
}

function sendCoworkerToTea(room: GameRoom, cw: ServerCoworker, cheeredStart = false): void {
  const layout = DESK_LAYOUTS[cw.id];
  const slot = pickFreeTeaSlot(room);
  cw.teaSlot = slot;
  cw.state = 'walking_to_tea';
  cw.drowsyTimer = 0;
  cw.brewTimer = 0;
  cw.brewPourEmitted = false;
  cw.cheered = cheeredStart;
  cw.leadPingTimer = 0;
  cw.moving = true;

  // If currently roaming far from desk, walk via east corridor to Cha Station
  if (Math.hypot(cw.posX - layout.deskX, cw.posZ - layout.seatZ) > 1.4) {
    const slotZ = TEA_STAND_Z + (slot === 0 ? -0.18 : 1.08);
    const slotX = TEA_STAND_X - (slot === 0 ? 0 : 0.15);
    const safeAisleZ = cw.posZ < -3.0 ? -6.1 : cw.posZ > 1.2 ? 4.45 : clamp(cw.posZ, -1.8, 0.3);
    cw.waypoints = [
      { x: cw.posX, z: safeAisleZ },
      { x: 6.05, z: safeAisleZ },
      { x: slotX, z: slotZ },
    ];
  } else {
    cw.waypoints = buildPathToTea(layout, slot);
  }
  cw.waypointIdx = 0;

  emitFx(room, {
    kind: 'cheer',
    coworkerId: cw.id,
    x: cw.posX,
    y: 2.4,
    z: cw.posZ,
    bubbleSpeaker: getCoworkerDisplayName(room, cw),
    bubbleText: pick(LINES.goMakeTea),
    bubbleTone: 'tea',
  });
}

function resetRoomForShift(room: GameRoom): void {
  room.phase = 'playing';
  room.teamScore = 0;
  room.teamLeads = 0;
  room.streak = 0;
  room.bestStreak = 0;
  room.morale = 100;
  room.elapsedSec = 0;
  room.shiftCompleted = false;
  room.celebrationTimer = 0;
  room.luckEvent = 'normal';
  room.luckEventTimeLeft = 0;
  room.nextLuckEventIn = 23;
  room.nextAlertIn = 11.5;
  room.teasBrewed = 0;
  room.deskKnocks = 0;
  room.alertsFixed = 0;
  room.cheersGiven = 0;
  room.guaranteedFirstTeaDone = false;
  room.teamLeadX = -4.2;
  room.teamLeadDir = 1;
  room.teamLeadYaw = -Math.PI / 2;
  room.teamLeadPauseTimer = 0;
  room.bossPhase = 'none';
  room.bossX = -9.15;
  room.bossZ = -0.8;
  room.bossYaw = -Math.PI / 2;
  room.bossTimer = 0;
  room.bossNextTriggerSec = 97.5 + Math.random() * 11; // 1:30 AM – 2:15 AM
  room.bossWaypointIdx = 0;
  room.bossScoldedIds.clear();
  room.deliveryActive = false;
  room.deliveryCollected = false;
  room.deliveryTimeLeft = 0;
  room.deliveryNextTriggerSec = 119; // ~3:00 AM

  const fresh = createInitialCoworkers();
  for (const player of room.players.values()) {
    player.score = 0;
    player.leads = 0;
    player.salaryTk = 1000;
    player.finesCount = 0;
    player.knocks = 0;
    player.teas = 0;
    player.alertsFixed = 0;
    player.cheers = 0;
    player.lastTaskActionMs = 0;
    if (fresh[player.coworkerId]) {
      fresh[player.coworkerId].ownerPlayerId = player.id;
      fresh[player.coworkerId].energy = 62;
    }
  }
  room.coworkers = fresh;

  emitFx(room, {
    kind: 'lead_ping',
    x: 0.4,
    y: 3.1,
    z: -1.8,
    bubbleSpeaker: 'Metabriz IT অফিস',
    bubbleText: 'নাইট শিফট শুরু! সন্ধ্যা ৭:০০ থেকে ভোর ৫:০০!',
    bubbleTone: 'good',
  });
  broadcast(room, { type: 'room:state', snapshot: buildSnapshot(room) });
}

function advanceAlongWaypoints(cw: ServerCoworker, dt: number, speed: number): boolean {
  if (cw.waypointIdx >= cw.waypoints.length) {
    cw.moving = false;
    return true;
  }
  const wp = cw.waypoints[cw.waypointIdx];
  const dx = wp.x - cw.posX;
  const dz = wp.z - cw.posZ;
  const dist = Math.hypot(dx, dz);
  const step = speed * dt;
  if (dist <= step + 0.04) {
    cw.posX = wp.x;
    cw.posZ = wp.z;
    cw.waypointIdx += 1;
    if (cw.waypointIdx >= cw.waypoints.length) {
      cw.moving = false;
      return true;
    }
    return false;
  }
  cw.posX += (dx / dist) * step;
  cw.posZ += (dz / dist) * step;
  cw.facingY = Math.atan2(-dx, -dz);
  cw.moving = true;
  return false;
}

function awardPlayer(room: GameRoom, player: ServerPlayer | undefined, pts: number): void {
  room.teamScore += pts;
  if (player) {
    player.score += pts;
  }
}

function handleCoworkerInteraction(room: GameRoom, actorPlayer: ServerPlayer, targetId: number): void {
  if (room.phase !== 'playing') return;
  const cw = room.coworkers[targetId];
  if (!cw) return;
  const layout = DESK_LAYOUTS[cw.id];
  const actorCw = room.coworkers[actorPlayer.coworkerId];
  const targetName = getCoworkerDisplayName(room, cw);
  const ownedByOtherHuman = cw.ownerPlayerId !== null && cw.ownerPlayerId !== actorPlayer.id;

  // Authoritative proximity check: players must physically walk near a teammate's desk to knock/fix/cheer
  if (actorCw && cw.id !== actorCw.id) {
    const distToDesk = Math.hypot(actorCw.posX - layout.deskX, actorCw.posZ - layout.deskZ);
    const distToChar = Math.hypot(actorCw.posX - cw.posX, actorCw.posZ - cw.posZ);
    if (Math.min(distToDesk, distToChar) > INTERACT_RANGE_NET) {
      return;
    }
  }

  // 1. Asleep on keyboard -> Physical wooden "Knock-Knock!" desk wake-up!
  if (cw.state === 'asleep') {
    cw.state = 'working';
    cw.energy = 68;
    room.deskKnocks += 1;
    room.streak += 1;
    if (room.streak > room.bestStreak) room.bestStreak = room.streak;
    const pts = 20 + Math.min(20, room.streak * 2);
    awardPlayer(room, actorPlayer, pts);
    actorPlayer.salaryTk += 30;
    actorPlayer.knocks += 1;
    room.morale = Math.min(100, room.morale + 7);
    emitFx(room, {
      kind: 'knock',
      coworkerId: cw.id,
      actorCoworkerId: actorPlayer.coworkerId,
      x: layout.deskX,
      y: 1.5,
      z: layout.deskZ + (layout.row === 'back' ? -0.25 : 0.25),
      popupText: 'ঠক-ঠক!',
      popupColor: '#7dd3fc',
      bubbleSpeaker: targetName,
      bubbleText: pick(LINES.wakeUp),
      bubbleTone: 'sleep',
    });
    return;
  }

  // 2. Account Locked / Marketplace Suspended / Account Disabled -> Switch to backup ID!
  if (isAlert(cw.state)) {
    cw.state = 'working';
    cw.alertRecoverTimer = 0;
    room.alertsFixed += 1;
    room.streak += 1;
    if (room.streak > room.bestStreak) room.bestStreak = room.streak;
    const pts = 25 + Math.min(25, room.streak * 2);
    awardPlayer(room, actorPlayer, pts);
    if (cw.id !== actorPlayer.coworkerId) actorPlayer.salaryTk += 30;
    actorPlayer.alertsFixed += 1;
    room.morale = Math.min(100, room.morale + 8);
    emitFx(room, {
      kind: 'fix_alert',
      coworkerId: cw.id,
      actorCoworkerId: actorPlayer.coworkerId,
      x: layout.deskX,
      y: 1.9,
      z: layout.deskZ,
      popupText: 'নতুন আইডি!',
      popupColor: '#34d399',
      bubbleSpeaker: targetName,
      bubbleText: pick(LINES.fixed),
      bubbleTone: 'good',
    });
    return;
  }

  // 3. Walking to tea / brewing / walking back -> Cheer speed boost!
  if (cw.state === 'walking_to_tea' || cw.state === 'brewing_tea' || cw.state === 'walking_back') {
    if (cw.cheerCooldown <= 0) {
      cw.cheered = true;
      cw.cheerCooldown = 1.6;
      room.cheersGiven += 1;
      actorPlayer.cheers += 1;
      awardPlayer(room, actorPlayer, 15);
      actorPlayer.salaryTk += 20;
      room.morale = Math.min(100, room.morale + 3);
      if (cw.state === 'brewing_tea') {
        cw.brewTimer = Math.min(BREW_DURATION_SEC, cw.brewTimer + 1.15);
      } else {
        cw.energy = Math.min(100, cw.energy + 10);
      }
      emitFx(room, {
        kind: 'cheer',
        coworkerId: cw.id,
        actorCoworkerId: actorPlayer.coworkerId,
        x: cw.posX,
        y: 2.2,
        z: cw.posZ,
        popupText: cw.state === 'brewing_tea' ? 'দ্রুত চা!' : 'এনার্জি বুস্ট!',
        popupColor: '#fde047',
        bubbleSpeaker: actorPlayer.name,
        bubbleText: pick(LINES.cheer),
        bubbleTone: 'cheer',
      });
    }
    return;
  }

  // 4. Drowsy -> Cheer to go brew tea (only for self or AI bots, never hijack another human player!)
  if (cw.state === 'drowsy') {
    if (!ownedByOtherHuman && activeTeaTrips(room) < 2) {
      room.cheersGiven += 1;
      actorPlayer.cheers += 1;
      awardPlayer(room, actorPlayer, 15);
      actorPlayer.salaryTk += 20;
      room.morale = Math.min(100, room.morale + 5);
      sendCoworkerToTea(room, cw, true);
      emitFx(room, {
        kind: 'cheer',
        coworkerId: cw.id,
        actorCoworkerId: actorPlayer.coworkerId,
        x: cw.posX,
        y: 2.2,
        z: cw.posZ,
        popupText: 'চা খেতে যান!',
        popupColor: '#fde047',
      });
    } else {
      cw.state = 'working';
      cw.energy = 64;
      room.deskKnocks += 1;
      actorPlayer.knocks += 1;
      awardPlayer(room, actorPlayer, 15);
      emitFx(room, {
        kind: 'knock',
        coworkerId: cw.id,
        actorCoworkerId: actorPlayer.coworkerId,
        x: layout.deskX,
        y: 1.5,
        z: layout.deskZ + (layout.row === 'back' ? -0.25 : 0.25),
        popupText: 'ঠক-ঠক!',
        popupColor: '#7dd3fc',
        bubbleSpeaker: targetName,
        bubbleText: pick(LINES.wakeUp),
        bubbleTone: 'sleep',
      });
    }
    return;
  }

  // 5. Working with green Lead Ping -> Quick Reply bonus (NO floating lead number popup!)
  if (cw.state === 'working' && cw.leadPingTimer > 0) {
    cw.leadPingTimer = 0;
    const bonus = room.luckEvent === 'hot_rush' ? 20 : 10;
    awardPlayer(room, actorPlayer, bonus);
    room.teamLeads += 1;
    actorPlayer.leads += 1;
    actorPlayer.salaryTk += 20;
    emitFx(room, {
      kind: 'quick_reply',
      coworkerId: cw.id,
      actorCoworkerId: actorPlayer.coworkerId,
      x: layout.deskX,
      y: 2.0,
      z: layout.deskZ,
    });
    return;
  }

  // 6. Tired working AI bot or self (< 58% energy) -> send for tea!
  if (
    !ownedByOtherHuman &&
    cw.state === 'working' &&
    cw.energy < 58 &&
    cw.teaBoostLeft <= 0 &&
    activeTeaTrips(room) < 2
  ) {
    room.cheersGiven += 1;
    actorPlayer.cheers += 1;
    awardPlayer(room, actorPlayer, 10);
    sendCoworkerToTea(room, cw, true);
    return;
  }

  // Friendly physical knock nudge (if another human catches you secretly napping, call them out for 200 Tk fine!)
  if (cw.state === 'napping' && ownedByOtherHuman && cw.ownerPlayerId) {
    const sleeper = room.players.get(cw.ownerPlayerId);
    cw.state = 'working';
    cw.napCatchAccum = 0;
    cw.energy = Math.max(cw.energy, 45);
    if (sleeper) {
      sleeper.salaryTk = Math.max(0, sleeper.salaryTk - 200);
      sleeper.finesCount += 1;
    }
    actorPlayer.score += 30;
    room.teamScore += 30;
    emitFx(room, {
      kind: 'fine_caught',
      coworkerId: cw.id,
      actorCoworkerId: actorPlayer.coworkerId,
      x: layout.deskX,
      y: 1.85,
      z: layout.deskZ,
      bubbleSpeaker: actorPlayer.name,
      bubbleText: pick(LINES.caughtNapping),
      bubbleTone: 'alert',
    });
    return;
  }

  emitFx(room, {
    kind: 'knock',
    coworkerId: cw.id,
    actorCoworkerId: actorPlayer.coworkerId,
    x: layout.deskX,
    y: 1.4,
    z: layout.deskZ + (layout.row === 'back' ? -0.25 : 0.25),
    popupText: 'ঠক-ঠক!',
    popupColor: '#94a3b8',
  });
}

function handleTeaCornerInteraction(room: GameRoom, actorPlayer: ServerPlayer): void {
  if (room.phase !== 'playing') return;
  const teaGoers = room.coworkers.filter(
    (c) => c.state === 'brewing_tea' || c.state === 'walking_to_tea' || c.state === 'walking_back',
  );
  if (teaGoers.length > 0) {
    let boosted = false;
    for (const c of teaGoers) {
      if (c.cheerCooldown <= 0) {
        c.cheered = true;
        c.cheerCooldown = 1.6;
        room.cheersGiven += 1;
        actorPlayer.cheers += 1;
        awardPlayer(room, actorPlayer, 15);
        room.morale = Math.min(100, room.morale + 3);
        if (c.state === 'brewing_tea') {
          c.brewTimer = Math.min(BREW_DURATION_SEC, c.brewTimer + 1.15);
        }
        boosted = true;
      }
    }
    if (boosted) {
      emitFx(room, {
        kind: 'cheer',
        x: TEA_STAND_X,
        y: 2.6,
        z: TEA_STAND_Z,
        popupText: 'দ্রুত চা!',
        popupColor: '#fde047',
        bubbleSpeaker: actorPlayer.name,
        bubbleText: pick(LINES.cheer),
        bubbleTone: 'cheer',
      });
    }
    return;
  }

  // Otherwise prefer sending self if eligible, else the drowsiest unclaimed AI bot (never hijack another human!)
  const myCw = room.coworkers[actorPlayer.coworkerId];
  if (
    myCw &&
    (myCw.state === 'drowsy' || myCw.state === 'roaming' || (myCw.state === 'working' && myCw.energy < 85)) &&
    myCw.teaBoostLeft <= 0 &&
    activeTeaTrips(room) < 2
  ) {
    sendCoworkerToTea(room, myCw, false);
    return;
  }

  const candidates = room.coworkers
    .filter(
      (c) =>
        !c.ownerPlayerId &&
        (c.state === 'drowsy' || (c.state === 'working' && c.energy < 70)) &&
        c.teaBoostLeft <= 0,
    )
    .sort((a, b) => a.energy - b.energy);
  if (candidates.length > 0 && activeTeaTrips(room) < 2) {
    room.cheersGiven += 1;
    actorPlayer.cheers += 1;
    awardPlayer(room, actorPlayer, 15);
    room.morale = Math.min(100, room.morale + 3);
    sendCoworkerToTea(room, candidates[0], true);
    emitFx(room, {
      kind: 'cheer',
      x: TEA_POUR_X,
      y: 2.1,
      z: TEA_POUR_Z,
      popupText: 'চা বিরতি!',
      popupColor: '#fde68a',
    });
  }
}

function tickRoom(room: GameRoom, dt: number): void {
  if (room.phase !== 'playing') return;

  room.elapsedSec += dt;
  room.celebrationTimer = Math.max(0, room.celebrationTimer - dt);

  // Authoritative 3D Team Lead patrol along central walkway rug (Z = -0.95)
  if (room.teamLeadPauseTimer > 0) {
    room.teamLeadPauseTimer = Math.max(0, room.teamLeadPauseTimer - dt);
  } else {
    room.teamLeadX += room.teamLeadDir * 1.32 * dt;
    room.teamLeadYaw = room.teamLeadDir > 0 ? -Math.PI / 2 : Math.PI / 2;
    if (room.teamLeadX >= 4.9) {
      room.teamLeadX = 4.9;
      room.teamLeadDir = -1;
      room.teamLeadPauseTimer = 1.4;
    } else if (room.teamLeadX <= -6.4) {
      room.teamLeadX = -6.4;
      room.teamLeadDir = 1;
      room.teamLeadPauseTimer = 1.4;
    }
  }

  if (!room.shiftCompleted && room.elapsedSec >= SHIFT_DURATION_SEC) {
    room.shiftCompleted = true;
    room.celebrationTimer = 5.2;
    room.teamScore += 300;
    room.morale = Math.min(100, room.morale + 30);
    for (const p of room.players.values()) {
      p.score += 100;
      p.salaryTk += 500;
    }
    emitFx(room, {
      kind: 'shift_victory',
      x: 0.4,
      y: 3.3,
      z: -1.5,
      bubbleSpeaker: 'Metabriz IT টিম',
      bubbleText: 'ভোর ৫:০০ বেজে গেছে, অফিস ছুটি!',
      bubbleTone: 'rush',
    });
  }

  // Daily Luck Events
  if (room.luckEvent === 'normal') {
    room.nextLuckEventIn -= dt;
    if (room.nextLuckEventIn <= 0) {
      const nextEvt: NetLuckEvent = Math.random() < 0.56 ? 'hot_rush' : 'shadowban';
      room.luckEvent = nextEvt;
      room.luckEventTimeLeft = nextEvt === 'hot_rush' ? 12.5 : 11.0;
      emitFx(room, {
        kind: nextEvt === 'hot_rush' ? 'luck_rush' : 'luck_shadowban',
        x: 0.4,
        y: 3.3,
        z: -2.0,
        bubbleSpeaker: 'মার্কেট আপডেট',
        bubbleText:
          nextEvt === 'hot_rush'
            ? 'হট লিস্টিং রাশ! আজকে লিডের বন্যা!'
            : 'সাবধান! শ্যাডোব্যান চলছে, আইডি লক রিস্ক বেশি!',
        bubbleTone: nextEvt === 'hot_rush' ? 'rush' : 'alert',
      });
    }
  } else {
    room.luckEventTimeLeft -= dt;
    if (room.luckEventTimeLeft <= 0) {
      room.luckEvent = 'normal';
      room.nextLuckEventIn = 19 + Math.random() * 8;
    }
  }

  // Account Lock / Marketplace Suspended / Account Disabled Alerts
  const progress = room.elapsedSec / SHIFT_DURATION_SEC;
  room.nextAlertIn -= dt * (room.luckEvent === 'shadowban' ? 1.85 : 1);
  if (room.nextAlertIn <= 0) {
    const activeAlerts = room.coworkers.filter((c) => isAlert(c.state)).length;
    if (activeAlerts < 2) {
      const eligible = room.coworkers.filter((c) => c.state === 'working');
      if (eligible.length > 0) {
        const victim = pick(eligible);
        const layout = DESK_LAYOUTS[victim.id];
        const roll = Math.random();
        const nextAlert: NetCoworkerState =
          roll < 0.4 ? 'alert_locked' : roll < 0.72 ? 'alert_suspended' : 'alert_disabled';
        victim.state = nextAlert;
        victim.alertRecoverTimer = victim.ownerPlayerId
          ? 0
          : BOT_ALERT_SELF_FIX_SEC + Math.random() * 3.5;
        victim.leadPingTimer = 0;
        const lineBank =
          nextAlert === 'alert_locked'
            ? LINES.locked
            : nextAlert === 'alert_suspended'
              ? LINES.suspended
              : LINES.disabled;
        emitFx(room, {
          kind: 'alert_pop',
          coworkerId: victim.id,
          x: layout.deskX,
          y: 2.4,
          z: layout.deskZ,
          bubbleSpeaker: getCoworkerDisplayName(room, victim),
          bubbleText: pick(lineBank),
          bubbleTone: 'alert',
        });
      }
    }
    room.nextAlertIn = Math.max(7.2, 13.5 - Math.min(5.2, progress * 3.8)) + Math.random() * 3.5;
  }

  let sleeping = 0;
  let alerts = 0;
  const drainBase = 2.6 + Math.min(1.75, progress * 1.05);
  const marketMult =
    room.luckEvent === 'hot_rush' ? 1.65 : room.luckEvent === 'shadowban' ? 0.58 : 1.0;

  for (const cw of room.coworkers) {
    const layout = DESK_LAYOUTS[cw.id];
    cw.cheerCooldown = Math.max(0, cw.cheerCooldown - dt);
    if (cw.teaBoostLeft > 0) cw.teaBoostLeft = Math.max(0, cw.teaBoostLeft - dt);
    if (cw.leadPingTimer > 0) cw.leadPingTimer = Math.max(0, cw.leadPingTimer - dt);

    if (cw.state === 'working') {
      const speedMult = (cw.teaBoostLeft > 0 ? 2.0 : 1.0) * marketMult;
      cw.leadTimer -= dt * speedMult;
      if (cw.leadTimer <= 0) {
        cw.leadTimer = 6.2 + Math.random() * 3.4;
        const pts = room.luckEvent === 'hot_rush' ? 20 : 10;
        const owner = cw.ownerPlayerId ? room.players.get(cw.ownerPlayerId) : undefined;
        room.teamScore += pts;
        room.teamLeads += 1;
        if (owner) {
          owner.score += pts;
          owner.leads += 1;
        }
        room.morale = Math.min(100, room.morale + 0.6);
        cw.leadPingTimer = 3.2;
        emitFx(room, {
          kind: 'lead_ping',
          coworkerId: cw.id,
          x: layout.deskX,
          y: 2.1,
          z: layout.deskZ,
          ...(room.teamLeads % 16 === 0
            ? {
                bubbleSpeaker: getCoworkerDisplayName(room, cw),
                bubbleText: pick(LINES.leadBurst),
                bubbleTone: 'good' as const,
              }
            : {}),
        });
      }

      const drain = cw.teaBoostLeft > 0 ? drainBase * 0.25 : drainBase;
      cw.energy = Math.max(0, cw.energy - drain * dt);
      if (cw.energy <= 24) {
        if (!cw.ownerPlayerId && !room.guaranteedFirstTeaDone && activeTeaTrips(room) < 2) {
          room.guaranteedFirstTeaDone = true;
          sendCoworkerToTea(room, cw, false);
        } else {
          cw.state = 'drowsy';
          cw.drowsyTimer = cw.ownerPlayerId ? 6.5 : 3.4 + Math.random() * 1.4;
        }
      }
    } else if (cw.state === 'roaming') {
      // Slightly slower energy drain while walking manually around the office
      cw.energy = Math.max(12, cw.energy - drainBase * 0.35 * dt);
      // If a roaming player walks right up to the Cha Station with lowish energy, auto-brew tea!
      if (
        Math.hypot(cw.posX - TEA_STAND_X, cw.posZ - TEA_STAND_Z) < 1.15 &&
        cw.teaBoostLeft <= 0 &&
        activeTeaTrips(room) < 2 &&
        cw.energy < 85
      ) {
        cw.state = 'brewing_tea';
        cw.brewTimer = 0;
        cw.brewPourEmitted = false;
        cw.moving = false;
        cw.facingY = -Math.PI / 2;
      }
    } else if (cw.state === 'drowsy') {
      cw.energy = Math.max(0, cw.energy - drainBase * 0.5 * dt);
      cw.drowsyTimer -= dt;
      if (cw.drowsyTimer <= 0) {
        // Only unclaimed AI bots autonomously walk off to make tea; humans stay under 100% direct control
        const canAutoTea = !cw.ownerPlayerId && activeTeaTrips(room) < 2;
        if (canAutoTea && Math.random() < 0.62) {
          sendCoworkerToTea(room, cw, false);
        } else {
          cw.state = 'asleep';
          cw.leadPingTimer = 0;
          emitFx(room, {
            kind: 'sleep_fall',
            coworkerId: cw.id,
            x: layout.deskX,
            y: 1.8,
            z: layout.deskZ,
          });
        }
      }
    } else if (cw.state === 'napping') {
      // Secretly napping behind monitors: fast energy recharge, but patrolling Team Lead catches for 200 Tk fine!
      cw.energy = Math.min(100, cw.energy + 18 * dt);
      const distBoss = Math.abs(room.teamLeadX - layout.deskX);
      if (distBoss < 2.25) {
        cw.napCatchAccum += dt * 1.35;
      } else {
        cw.napCatchAccum = Math.max(0, cw.napCatchAccum - dt * 0.45);
      }
      if (cw.napCatchAccum >= 1.15) {
        cw.napCatchAccum = 0;
        cw.state = 'working';
        cw.energy = Math.max(cw.energy, 45);
        const owner = cw.ownerPlayerId ? room.players.get(cw.ownerPlayerId) : undefined;
        if (owner) {
          owner.salaryTk = Math.max(0, owner.salaryTk - 200);
          owner.finesCount += 1;
        }
        room.morale = Math.max(10, room.morale - 5);
        emitFx(room, {
          kind: 'fine_caught',
          coworkerId: cw.id,
          x: layout.deskX,
          y: 1.9,
          z: layout.deskZ,
          bubbleSpeaker: 'টিম লিড (বস)',
          bubbleText: pick(LINES.caughtNapping),
          bubbleTone: 'alert',
        });
      } else if (cw.energy >= 100) {
        cw.state = 'working';
        cw.napCatchAccum = 0;
      }
    } else if (cw.state === 'asleep') {
      sleeping += 1;
    } else if (isAlert(cw.state)) {
      alerts += 1;
      if (!cw.ownerPlayerId) {
        cw.alertRecoverTimer -= dt;
        if (cw.alertRecoverTimer <= 0) {
          cw.state = 'working';
          cw.alertRecoverTimer = 0;
          room.alertsFixed += 1;
          emitFx(room, {
            kind: 'fix_alert',
            coworkerId: cw.id,
            x: layout.deskX,
            y: 1.9,
            z: layout.deskZ,
            popupText: 'ব্যাকআপ আইডি',
            popupColor: '#34d399',
            bubbleSpeaker: getCoworkerDisplayName(room, cw),
            bubbleText: pick(LINES.fixed),
            bubbleTone: 'good',
          });
        }
      }
    } else if (cw.state === 'walking_to_tea') {
      const spd = cw.cheered ? 4.8 : 2.9;
      if (advanceAlongWaypoints(cw, dt, spd)) {
        cw.state = 'brewing_tea';
        cw.brewTimer = 0;
        cw.brewPourEmitted = false;
        cw.facingY = -Math.PI / 2;
      }
    } else if (cw.state === 'brewing_tea') {
      if (!cw.brewPourEmitted && cw.brewTimer >= 0.15) {
        cw.brewPourEmitted = true;
        emitFx(room, {
          kind: 'tea_pour',
          coworkerId: cw.id,
          x: TEA_POUR_X,
          y: 1.7,
          z: TEA_POUR_Z,
        });
      }
      cw.brewTimer += dt * (cw.cheered ? 1.85 : 1.0);
      if (cw.brewTimer >= BREW_DURATION_SEC) {
        cw.state = 'walking_back';
        cw.energy = 100;
        cw.waypoints = buildPathToDesk(layout);
        cw.waypointIdx = 0;
        room.teasBrewed += 1;
        room.teamScore += 20;
        const owner = cw.ownerPlayerId ? room.players.get(cw.ownerPlayerId) : undefined;
        if (owner) {
          owner.score += 20;
          owner.teas += 1;
        }
        room.morale = Math.min(100, room.morale + 5);
        emitFx(room, {
          kind: 'tea_ready',
          coworkerId: cw.id,
          x: cw.posX,
          y: 2.4,
          z: cw.posZ,
          popupText: 'চা রেডি!',
          popupColor: '#fde047',
          bubbleSpeaker: getCoworkerDisplayName(room, cw),
          bubbleText: pick(LINES.teaReady),
          bubbleTone: 'tea',
        });
      }
    } else if (cw.state === 'walking_back') {
      const spd = cw.cheered ? 5.1 : 3.6;
      if (advanceAlongWaypoints(cw, dt, spd)) {
        cw.state = 'working';
        cw.teaBoostLeft = TEA_BOOST_SEC;
        cw.cheered = false;
        cw.facingY = layout.seatFacingY;
        cw.moving = false;
        cw.leadTimer = Math.min(cw.leadTimer, 1.8);
        emitFx(room, {
          kind: 'tea_boost',
          coworkerId: cw.id,
          x: layout.deskX,
          y: 2.1,
          z: layout.deskZ,
          popupText: '২x চা বুস্ট!',
          popupColor: '#fde047',
        });
      }
    }
  }

  // ---- Surprise CEO / Boss Entry ("বস আসছে!") ----
  if (
    room.bossPhase === 'none' &&
    !room.deliveryActive &&
    room.elapsedSec >= room.bossNextTriggerSec
  ) {
    room.bossPhase = 'warning';
    room.bossTimer = 3.2;
    room.bossX = -9.15;
    room.bossZ = -0.8;
    room.bossYaw = -Math.PI / 2;
    room.bossWaypointIdx = 0;
    room.bossScoldedIds.clear();
    emitFx(room, {
      kind: 'boss_warning',
      x: -7.5,
      y: 2.9,
      z: -0.8,
      bubbleSpeaker: 'সতর্কতা!',
      bubbleText: 'বস আসছে! তাড়াতাড়ি ডেস্কে বসুন!',
      bubbleTone: 'alert',
    });
  } else if (room.bossPhase === 'warning') {
    room.bossTimer -= dt;
    if (room.bossTimer <= 0) {
      room.bossPhase = 'patrolling';
      room.bossTimer = 15.0;
    }
  } else if (room.bossPhase === 'patrolling') {
    room.bossTimer -= dt;
    const route: readonly [number, number][] = [
      [-5.4, -0.8],
      [0.8, -0.8],
      [5.4, -0.8],
      [5.1, -1.6],
      [-1.5, -0.6],
      [-6.5, -0.8],
    ];
    const target = route[room.bossWaypointIdx % route.length];
    const dx = target[0] - room.bossX;
    const dz = target[1] - room.bossZ;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.25) {
      room.bossWaypointIdx = (room.bossWaypointIdx + 1) % route.length;
    } else {
      const spd = 2.05;
      room.bossX += (dx / dist) * spd * dt;
      room.bossZ += (dz / dist) * spd * dt;
      room.bossYaw = Math.atan2(-dx, -dz);
    }

    for (const cw of room.coworkers) {
      if (room.bossScoldedIds.has(cw.id)) continue;
      const bad =
        cw.state === 'asleep' ||
        cw.state === 'napping' ||
        cw.state === 'roaming' ||
        cw.state === 'walking_to_tea' ||
        cw.state === 'brewing_tea' ||
        cw.state === 'walking_back';
      if (!bad) continue;
      const catchDist = cw.state === 'brewing_tea' ? 5.6 : 4.55;
      if (Math.hypot(cw.posX - room.bossX, cw.posZ - room.bossZ) <= catchDist) {
        room.bossScoldedIds.add(cw.id);
        const owner = cw.ownerPlayerId ? room.players.get(cw.ownerPlayerId) : undefined;
        if (owner) {
          owner.salaryTk = Math.max(0, owner.salaryTk - 500);
          owner.finesCount += 1;
        } else {
          room.morale = Math.max(0, room.morale - 7);
        }
        if (cw.state === 'asleep' || cw.state === 'napping') {
          cw.state = 'working';
          cw.energy = Math.max(cw.energy, 42);
        }
        emitFx(room, {
          kind: 'boss_scold',
          coworkerId: cw.id,
          x: cw.posX,
          y: 2.35,
          z: cw.posZ,
          popupText: owner ? '-৫০০ টাকা (বস!)' : 'বসের বকা!',
          popupColor: '#f87171',
          bubbleSpeaker: 'বস (CEO)',
          bubbleText: 'কী হচ্ছে এখানে? কালকে সকালে দেখা করবেন!',
          bubbleTone: 'alert',
        });
      }
    }

    if (room.bossTimer <= 0) {
      room.bossPhase = 'leaving';
      room.bossTimer = 3.2;
      if (room.bossScoldedIds.size === 0) {
        room.teamScore += 100;
        emitFx(room, {
          kind: 'cheer',
          x: room.bossX,
          y: 2.5,
          z: room.bossZ,
          popupText: 'সেফ! +১০০',
          popupColor: '#34d399',
          bubbleSpeaker: 'বস (CEO)',
          bubbleText: 'বাহ! সবাই মন দিয়ে কাজ করছে, দারুণ!',
          bubbleTone: 'good',
        });
      }
    }
  } else if (room.bossPhase === 'leaving') {
    room.bossTimer -= dt;
    const dx = -9.15 - room.bossX;
    const dz = -0.8 - room.bossZ;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.25 && room.bossTimer > 0) {
      const spd = 2.8;
      room.bossX += (dx / dist) * spd * dt;
      room.bossZ += (dz / dist) * spd * dt;
      room.bossYaw = Math.atan2(-dx, -dz);
    } else {
      room.bossPhase = 'none';
      room.bossNextTriggerSec = room.elapsedSec + 68 + Math.random() * 20;
      emitFx(room, { kind: 'boss_leave', x: -9.15, y: 2, z: -0.8 });
    }
  }

  // ---- 3:00 AM Kacchi Biryani & Singara Delivery Treat ----
  const avgEnergy =
    room.coworkers.reduce((sum, c) => sum + c.energy, 0) / Math.max(1, room.coworkers.length);
  const readyForBiryani =
    room.elapsedSec >= room.deliveryNextTriggerSec ||
    (room.deliveryNextTriggerSec === 119 && room.elapsedSec >= 110 && avgEnergy < 58);
  if (!room.deliveryActive && room.bossPhase === 'none' && readyForBiryani) {
    room.deliveryActive = true;
    room.deliveryCollected = false;
    room.deliveryTimeLeft = 28.0;
    room.deliveryNextTriggerSec = room.elapsedSec + 92;
    emitFx(room, {
      kind: 'delivery_arrive',
      x: DOOR_X,
      y: 2.4,
      z: DOOR_Z,
      bubbleSpeaker: 'ডেলিভারি ভাই',
      bubbleText: 'গরম কাচ্চি বিরিয়ানি ও সিঙ্গারা চলে এসেছে!',
      bubbleTone: 'tea',
    });
  } else if (room.deliveryActive) {
    room.deliveryTimeLeft -= dt;
    if (room.deliveryTimeLeft <= 0) {
      room.deliveryActive = false;
      room.deliveryTimeLeft = 0;
    }
  }

  const moraleDrain = sleeping * 1.55 + alerts * 1.75;
  if (moraleDrain > 0) {
    room.morale = Math.max(0, room.morale - moraleDrain * dt);
    if (room.morale <= 0) {
      room.phase = 'gameover';
      emitFx(room, { kind: 'gameover', x: 0, y: 2, z: 0 });
    }
  }
}

function assignSeat(room: GameRoom, preferredId?: number): number {
  const taken = new Set(Array.from(room.players.values()).map((p) => p.coworkerId));
  if (
    typeof preferredId === 'number' &&
    Number.isInteger(preferredId) &&
    preferredId >= 0 &&
    preferredId < MAX_PLAYERS_PER_ROOM &&
    !taken.has(preferredId)
  ) {
    return preferredId;
  }
  for (let i = 0; i < MAX_PLAYERS_PER_ROOM; i++) {
    if (!taken.has(i)) return i;
  }
  return -1;
}

function removePlayerFromRoom(playerId: string, roomCode: string): void {
  const room = rooms.get(roomCode);
  if (!room) return;
  const player = room.players.get(playerId);
  if (!player) return;

  const cw = room.coworkers[player.coworkerId];
  if (cw && cw.ownerPlayerId === playerId) {
    cw.ownerPlayerId = null;
    if (cw.state === 'roaming') {
      const layout = DESK_LAYOUTS[cw.id];
      cw.state = 'walking_back';
      cw.waypoints = buildPathToDesk(layout);
      cw.waypointIdx = 0;
    }
  }
  room.players.delete(playerId);
  room.lastActivityMs = Date.now();

  if (room.players.size === 0) {
    rooms.delete(roomCode);
    return;
  }

  if (room.hostPlayerId === playerId) {
    const nextHost = room.players.values().next().value;
    if (nextHost) room.hostPlayerId = nextHost.id;
  }
  broadcast(room, { type: 'room:state', snapshot: buildSnapshot(room) });
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  // Lightweight room existence check (strict 4-digit regex validation)
  app.get('/api/rooms/:code', (req, res) => {
    const code = sanitizeRoomCode(req.params.code);
    if (!code) {
      res.status(400).json({ exists: false, error: 'রুম কোড ৪ সংখ্যার হতে হবে।' });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false });
      return;
    }
    res.json({
      exists: true,
      phase: room.phase,
      playerCount: room.players.size,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
    });
  });

  // Global High-Score Leaderboard API (supports offline sync on reconnect)
  app.get('/api/leaderboard', (_req, res) => {
    const entries = loadGlobalBoard()
      .slice()
      .sort((a, b) => b.score - a.score || b.leads - a.leads || b.salaryTk - a.salaryTk)
      .slice(0, 25);
    res.json({ entries });
  });

  app.post('/api/leaderboard', (req, res) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'anon');
    const now = Date.now();
    const bucket = lbPostRate.get(ip);
    if (!bucket || now - bucket.startMs > 60_000) {
      lbPostRate.set(ip, { count: 1, startMs: now });
    } else if (bucket.count >= 12) {
      res.status(429).json({ error: 'অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।' });
      return;
    } else {
      bucket.count += 1;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const cleanName = sanitizeName(typeof body.name === 'string' ? body.name : 'ঢাকা হিরো').slice(0, 22);
    const rawScore = Number(body.score);
    const rawLeads = Number(body.leads);
    const rawSalary = Number(body.salaryTk ?? 1000);
    const rawStreak = Number(body.bestStreak ?? 0);

    if (
      !Number.isFinite(rawScore) ||
      !Number.isFinite(rawLeads) ||
      rawScore < 0 ||
      rawScore > 500_000 ||
      rawLeads < 0 ||
      rawLeads > 50_000
    ) {
      res.status(400).json({ error: 'অবৈধ স্কোর ডেটা।' });
      return;
    }

    const salaryTk = Number.isFinite(rawSalary) ? Math.round(clamp(rawSalary, 0, 200_000)) : 1000;
    const bestStreak = Number.isFinite(rawStreak) ? Math.round(clamp(rawStreak, 0, 500)) : 0;
    const shiftTime =
      typeof body.shiftTime === 'string'
        ? body.shiftTime.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24) || 'সন্ধ্যা ৭:০০'
        : 'সন্ধ্যা ৭:০০';
    const shiftCompleted = Boolean(body.shiftCompleted);
    const rawClientId = typeof body.id === 'string' ? body.id.trim() : '';
    const entryId =
      /^[a-zA-Z0-9_-]{6,48}$/.test(rawClientId)
        ? rawClientId
        : `g-${now}-${crypto.randomBytes(3).toString('hex')}`;
    const dateLabel =
      typeof body.dateLabel === 'string' && body.dateLabel.trim().length > 0
        ? body.dateLabel.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 18)
        : new Date(now).toLocaleDateString('bn-BD', { month: 'short', day: 'numeric' });

    const current = loadGlobalBoard();
    // Idempotent deduplication for offline retry sync
    const deduped = current.filter((r) => r.id !== entryId);
    const nextRow: GlobalLeaderboardRow = {
      id: entryId,
      name: cleanName,
      score: Math.round(rawScore),
      leads: Math.round(rawLeads),
      salaryTk,
      bestStreak,
      shiftTime,
      shiftCompleted,
      dateLabel,
    };
    const sorted = [...deduped, nextRow]
      .sort((a, b) => b.score - a.score || b.leads - a.leads || b.salaryTk - a.salaryTk)
      .slice(0, 25);
    persistGlobalBoard(sorted);
    res.status(201).json({ entry: nextRow, entries: sorted });
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 8192,
  });

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (url.pathname !== '/ws') {
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    let boundPlayerId: string | null = null;
    let boundRoomCode: string | null = null;

    ws.on('message', (rawBuf) => {
      let msg: ClientMessage;
      try {
        const text = typeof rawBuf === 'string' ? rawBuf : rawBuf.toString('utf8');
        msg = JSON.parse(text) as ClientMessage;
        if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        sendMsg(ws, { type: 'pong' });
        return;
      }

      // Per-player rate limiting once joined
      if (boundRoomCode && boundPlayerId) {
        const r = rooms.get(boundRoomCode);
        const p = r?.players.get(boundPlayerId);
        if (p) {
          const now = Date.now();
          if (now - p.windowStartMs > 1000) {
            p.windowStartMs = now;
            p.msgCountWindow = 0;
          }
          p.msgCountWindow += 1;
          if (p.msgCountWindow > MAX_MSGS_PER_SECOND) return;
          r!.lastActivityMs = now;
        }
      }

      if (msg.type === 'room:create') {
        if (boundPlayerId && boundRoomCode) {
          removePlayerFromRoom(boundPlayerId, boundRoomCode);
        }
        const code = generateUniqueRoomCode();
        if (!code) {
          sendMsg(ws, { type: 'room:error', message: 'সব সার্ভার রুম পূর্ণ। একটু পর আবার চেষ্টা করুন।' });
          return;
        }
        const playerId = crypto.randomUUID();
        const name = sanitizeName(msg.name);
        const coworkers = createInitialCoworkers();
        const seatId =
          typeof msg.preferredCoworkerId === 'number' &&
          Number.isInteger(msg.preferredCoworkerId) &&
          msg.preferredCoworkerId >= 0 &&
          msg.preferredCoworkerId < MAX_PLAYERS_PER_ROOM
            ? msg.preferredCoworkerId
            : 5;

        const player: ServerPlayer = {
          id: playerId,
          ws,
          name,
          coworkerId: seatId,
          score: 0,
          leads: 0,
          salaryTk: 1000,
          finesCount: 0,
          knocks: 0,
          teas: 0,
          alertsFixed: 0,
          cheers: 0,
          msgCountWindow: 0,
          windowStartMs: Date.now(),
          lastEmoteMs: 0,
          lastTaskActionMs: 0,
          peerId: null,
          isSpeaking: false,
        };
        coworkers[seatId].ownerPlayerId = playerId;

        const room: GameRoom = {
          code,
          hostPlayerId: playerId,
          phase: 'lobby',
          teamScore: 0,
          teamLeads: 0,
          streak: 0,
          bestStreak: 0,
          morale: 100,
          elapsedSec: 0,
          shiftCompleted: false,
          celebrationTimer: 0,
          luckEvent: 'normal',
          luckEventTimeLeft: 0,
          nextLuckEventIn: 23,
          nextAlertIn: 11.5,
          teasBrewed: 0,
          deskKnocks: 0,
          alertsFixed: 0,
          cheersGiven: 0,
          guaranteedFirstTeaDone: false,
          teamLeadX: -4.2,
          teamLeadDir: 1,
          teamLeadYaw: -Math.PI / 2,
          teamLeadPauseTimer: 0,
          bossPhase: 'none',
          bossX: -9.15,
          bossZ: -0.8,
          bossYaw: -Math.PI / 2,
          bossTimer: 0,
          bossNextTriggerSec: 100,
          bossWaypointIdx: 0,
          bossScoldedIds: new Set<number>(),
          deliveryActive: false,
          deliveryCollected: false,
          deliveryTimeLeft: 0,
          deliveryNextTriggerSec: 119,
          nextFxId: 1,
          lastActivityMs: Date.now(),
          players: new Map([[playerId, player]]),
          coworkers,
        };
        rooms.set(code, room);
        boundPlayerId = playerId;
        boundRoomCode = code;
        sendMsg(ws, { type: 'room:joined', playerId, snapshot: buildSnapshot(room) });
        return;
      }

      if (msg.type === 'room:join') {
        const code = sanitizeRoomCode(msg.code);
        if (!code) {
          sendMsg(ws, { type: 'room:error', message: 'সঠিক ৪ সংখ্যার রুম কোড দিন।' });
          return;
        }
        const room = rooms.get(code);
        if (!room) {
          sendMsg(ws, { type: 'room:error', message: `রুম ${code} পাওয়া যায়নি। কোড চেক করুন অথবা নতুন রুম খুলুন।` });
          return;
        }
        if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
          sendMsg(ws, { type: 'room:error', message: `রুম ${code} পূর্ণ (৭/৭ ডেস্ক)।` });
          return;
        }
        if (boundPlayerId && boundRoomCode) {
          removePlayerFromRoom(boundPlayerId, boundRoomCode);
        }
        const seatId = assignSeat(room, msg.preferredCoworkerId);
        if (seatId < 0) {
          sendMsg(ws, { type: 'room:error', message: 'এই রুমে কোনো খালি ডেস্ক নেই।' });
          return;
        }
        const playerId = crypto.randomUUID();
        const name = sanitizeName(msg.name);
        const player: ServerPlayer = {
          id: playerId,
          ws,
          name,
          coworkerId: seatId,
          score: 0,
          leads: 0,
          salaryTk: 1000,
          finesCount: 0,
          knocks: 0,
          teas: 0,
          alertsFixed: 0,
          cheers: 0,
          msgCountWindow: 0,
          windowStartMs: Date.now(),
          lastEmoteMs: 0,
          lastTaskActionMs: 0,
          peerId: null,
          isSpeaking: false,
        };
        room.players.set(playerId, player);
        room.coworkers[seatId].ownerPlayerId = playerId;
        room.lastActivityMs = Date.now();
        boundPlayerId = playerId;
        boundRoomCode = code;

        const snap = buildSnapshot(room);
        sendMsg(ws, { type: 'room:joined', playerId, snapshot: snap });
        broadcast(room, { type: 'room:state', snapshot: snap });
        emitFx(room, {
          kind: 'cheer',
          coworkerId: seatId,
          x: DESK_LAYOUTS[seatId].deskX,
          y: 2.3,
          z: DESK_LAYOUTS[seatId].deskZ,
          bubbleSpeaker: name,
          bubbleText: 'আসসালামু আলাইকুম! নাইট শিফটে জয়েন করলাম!',
          bubbleTone: 'good',
        });
        return;
      }

      if (msg.type === 'room:leave') {
        if (boundPlayerId && boundRoomCode) {
          removePlayerFromRoom(boundPlayerId, boundRoomCode);
          boundPlayerId = null;
          boundRoomCode = null;
        }
        return;
      }

      // All subsequent actions require an active room membership
      if (!boundRoomCode || !boundPlayerId) return;
      const room = rooms.get(boundRoomCode);
      const player = room?.players.get(boundPlayerId);
      if (!room || !player) return;

      if (msg.type === 'room:pick_seat' && room.phase === 'lobby') {
        const nextSeat = msg.coworkerId;
        if (
          typeof nextSeat !== 'number' ||
          !Number.isInteger(nextSeat) ||
          nextSeat < 0 ||
          nextSeat >= MAX_PLAYERS_PER_ROOM
        ) {
          return;
        }
        const occupant = room.coworkers[nextSeat].ownerPlayerId;
        if (occupant && occupant !== player.id) return;
        room.coworkers[player.coworkerId].ownerPlayerId = null;
        player.coworkerId = nextSeat;
        room.coworkers[nextSeat].ownerPlayerId = player.id;
        broadcast(room, { type: 'room:state', snapshot: buildSnapshot(room) });
        return;
      }

      if (msg.type === 'game:start' || msg.type === 'game:restart') {
        if (room.hostPlayerId !== player.id) {
          sendMsg(ws, { type: 'room:error', message: 'শুধুমাত্র রুম হোস্ট শিফট শুরু বা রিস্টার্ট করতে পারবেন।' });
          return;
        }
        resetRoomForShift(room);
        return;
      }

      if (msg.type === 'action:coworker') {
        if (
          typeof msg.coworkerId !== 'number' ||
          !Number.isInteger(msg.coworkerId) ||
          msg.coworkerId < 0 ||
          msg.coworkerId >= MAX_PLAYERS_PER_ROOM
        ) {
          return;
        }
        handleCoworkerInteraction(room, player, msg.coworkerId);
        broadcast(room, { type: 'room:state', snapshot: buildSnapshot(room) });
        return;
      }

      if (msg.type === 'action:tea_corner') {
        handleTeaCornerInteraction(room, player);
        broadcast(room, { type: 'room:state', snapshot: buildSnapshot(room) });
        return;
      }

      if (msg.type === 'action:my_tea' && room.phase === 'playing') {
        const myCw = room.coworkers[player.coworkerId];
        if (
          myCw &&
          (myCw.state === 'working' || myCw.state === 'drowsy' || myCw.state === 'roaming') &&
          activeTeaTrips(room) < 2
        ) {
          sendCoworkerToTea(room, myCw, false);
          broadcast(room, { type: 'room:state', snapshot: buildSnapshot(room) });
        }
        return;
      }

      if (msg.type === 'action:return_desk' && room.phase === 'playing') {
        const myCw = room.coworkers[player.coworkerId];
        if (myCw && myCw.state === 'roaming') {
          const layout = DESK_LAYOUTS[myCw.id];
          myCw.state = 'working';
          myCw.posX = layout.deskX;
          myCw.posZ = layout.seatZ;
          myCw.facingY = layout.seatFacingY;
          myCw.moving = false;
          broadcast(room, { type: 'room:state', snapshot: buildSnapshot(room) });
        }
        return;
      }

      if (msg.type === 'action:nap_start' && room.phase === 'playing') {
        const myCw = room.coworkers[player.coworkerId];
        if (myCw && (myCw.state === 'working' || myCw.state === 'drowsy')) {
          const layout = DESK_LAYOUTS[myCw.id];
          myCw.state = 'napping';
          myCw.napCatchAccum = 0;
          myCw.posX = layout.deskX;
          myCw.posZ = layout.seatZ;
          myCw.facingY = layout.seatFacingY;
          myCw.moving = false;
          broadcast(room, { type: 'room:state', snapshot: buildSnapshot(room) });
        }
        return;
      }

      if (msg.type === 'action:nap_stop' && room.phase === 'playing') {
        const myCw = room.coworkers[player.coworkerId];
        if (myCw && myCw.state === 'napping') {
          myCw.state = 'working';
          myCw.napCatchAccum = 0;
          broadcast(room, { type: 'room:state', snapshot: buildSnapshot(room) });
        }
        return;
      }

      if (msg.type === 'action:task_complete' && room.phase === 'playing') {
        const now = Date.now();
        if (now - player.lastTaskActionMs < TASK_COOLDOWN_MS) return;
        const myCw = room.coworkers[player.coworkerId];
        if (!myCw || (myCw.state !== 'working' && myCw.state !== 'drowsy')) return;
        player.lastTaskActionMs = now;
        const leadsGain = myCw.teaBoostLeft > 0 || room.luckEvent === 'hot_rush' ? 20 : 10;
        const tkGain = room.luckEvent === 'hot_rush' ? 150 : 100;
        const ptsGain = leadsGain * 10;
        room.teamLeads += leadsGain;
        player.leads += leadsGain;
        player.salaryTk += tkGain;
        awardPlayer(room, player, ptsGain);
        room.streak += 1;
        if (room.streak > room.bestStreak) room.bestStreak = room.streak;
        room.morale = Math.min(100, room.morale + 4);
        const layout = DESK_LAYOUTS[myCw.id];
        emitFx(room, {
          kind: 'task_complete',
          coworkerId: myCw.id,
          actorCoworkerId: myCw.id,
          x: layout.deskX,
          y: 1.9,
          z: layout.deskZ,
        });
        broadcast(room, { type: 'room:state', snapshot: buildSnapshot(room) });
        return;
      }

      if (msg.type === 'action:task_fail' && room.phase === 'playing') {
        const myCw = room.coworkers[player.coworkerId];
        if (!myCw || (myCw.state !== 'working' && myCw.state !== 'drowsy')) return;
        myCw.state = Math.random() < 0.62 ? 'alert_disabled' : 'alert_suspended';
        myCw.leadPingTimer = 0;
        room.streak = 0;
        const layout = DESK_LAYOUTS[myCw.id];
        emitFx(room, {
          kind: 'task_fail',
          coworkerId: myCw.id,
          x: layout.deskX,
          y: 2.4,
          z: layout.deskZ,
          bubbleSpeaker: player.name,
          bubbleText: 'আজিব বাত তো!',
          bubbleTone: 'alert',
        });
        broadcast(room, { type: 'room:state', snapshot: buildSnapshot(room) });
        return;
      }

      if (msg.type === 'action:move' && room.phase === 'playing') {
        const myCw = room.coworkers[player.coworkerId];
        if (!myCw) return;
        // Players can walk freely when seated working, drowsy, or already roaming
        if (
          myCw.state === 'walking_to_tea' ||
          myCw.state === 'brewing_tea' ||
          myCw.state === 'walking_back' ||
          myCw.state === 'asleep' ||
          myCw.state === 'napping' ||
          isAlert(myCw.state)
        ) {
          return;
        }
        if (
          typeof msg.x !== 'number' ||
          typeof msg.z !== 'number' ||
          typeof msg.facingY !== 'number' ||
          !Number.isFinite(msg.x) ||
          !Number.isFinite(msg.z) ||
          !Number.isFinite(msg.facingY)
        ) {
          return;
        }
        // Clamp strictly within safe office floor bounds (includes back-row rear window aisle)
        const nx = clamp(msg.x, -8.3, 6.85);
        const nz = clamp(msg.z, -7.1, 5.4);
        // Prevent absurd teleport jumps
        if (Math.hypot(nx - myCw.posX, nz - myCw.posZ) > 3.2) return;
        myCw.posX = nx;
        myCw.posZ = nz;
        myCw.facingY = msg.facingY;
        myCw.moving = Boolean(msg.moving);

        const layout = DESK_LAYOUTS[myCw.id];
        const nearDesk = Math.hypot(nx - layout.deskX, nz - layout.seatZ) < 0.72 && !myCw.moving;
        myCw.state = nearDesk ? 'working' : 'roaming';
        if (nearDesk) {
          myCw.posX = layout.deskX;
          myCw.posZ = layout.seatZ;
          myCw.facingY = layout.seatFacingY;
        }
        return;
      }

      if (msg.type === 'action:emote') {
        const now = Date.now();
        if (now - player.lastEmoteMs < 1400) return;
        const found = QUICK_EMOTES.find((e) => e.id === msg.emoteId);
        if (!found) return;
        player.lastEmoteMs = now;
        const myCw = room.coworkers[player.coworkerId];
        if (!myCw) return;
        emitFx(room, {
          kind: 'cheer',
          coworkerId: myCw.id,
          x: myCw.posX,
          y: 2.55,
          z: myCw.posZ,
          bubbleSpeaker: player.name,
          bubbleText: found.text,
          bubbleTone: found.tone,
        });
        return;
      }

      if (msg.type === 'action:collect_delivery' && room.phase === 'playing') {
        if (!room.deliveryActive || room.deliveryCollected) return;
        const myCw = room.coworkers[player.coworkerId];
        if (!myCw) return;
        // Require player to physically be near the office entrance door
        if (Math.hypot(myCw.posX - DOOR_X, myCw.posZ - DOOR_Z) > 3.85) return;
        room.deliveryCollected = true;
        room.deliveryActive = false;
        room.deliveryTimeLeft = 0;
        for (const cw of room.coworkers) {
          cw.energy = 100;
          cw.drowsyTimer = 0;
          if (cw.state === 'asleep' || cw.state === 'drowsy') {
            cw.state = 'working';
          }
        }
        room.morale = Math.min(100, room.morale + 18);
        awardPlayer(room, player, 120);
        emitFx(room, {
          kind: 'delivery_collect',
          coworkerId: myCw.id,
          x: DOOR_X,
          y: 2.4,
          z: DOOR_Z,
          popupText: '১০০% এনার্জি! +১২০',
          popupColor: '#34d399',
          bubbleSpeaker: player.name,
          bubbleText: 'বস, আজকে রাতটা জমে গেল!',
          bubbleTone: 'good',
        });
        broadcast(room, { type: 'room:state', snapshot: buildSnapshot(room) });
        return;
      }

      if (msg.type === 'voice:register') {
        const cleanPeer = sanitizePeerId(msg.peerId);
        if (player.peerId !== cleanPeer) {
          player.peerId = cleanPeer;
          if (!cleanPeer) player.isSpeaking = false;
          broadcast(room, { type: 'room:state', snapshot: buildSnapshot(room) });
        }
        return;
      }

      if (msg.type === 'voice:speaking') {
        const speaking = Boolean(msg.speaking);
        if (player.isSpeaking !== speaking) {
          player.isSpeaking = speaking;
          broadcast(room, { type: 'room:state', snapshot: buildSnapshot(room) });
        }
      }
    });

    ws.on('close', () => {
      if (boundPlayerId && boundRoomCode) {
        removePlayerFromRoom(boundPlayerId, boundRoomCode);
        boundPlayerId = null;
        boundRoomCode = null;
      }
    });
  });

  // Authoritative 10 Hz server simulation & snapshot broadcast loop
  const TICK_MS = 100;
  let lastTickMs = Date.now();
  setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.25, (now - lastTickMs) / 1000);
    lastTickMs = now;

    for (const [code, room] of rooms.entries()) {
      if (now - room.lastActivityMs > ROOM_IDLE_TTL_MS && room.players.size === 0) {
        rooms.delete(code);
        continue;
      }
      if (room.phase === 'playing') {
        tickRoom(room, dt);
        broadcast(room, { type: 'room:state', snapshot: buildSnapshot(room) });
      }
    }
  }, TICK_MS);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Metabriz IT: Night Shift Hero 3D server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
