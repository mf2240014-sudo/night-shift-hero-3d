export type NetCoworkerState =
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

export type NetRoomPhase = 'lobby' | 'playing' | 'gameover';
export type NetLuckEvent = 'normal' | 'hot_rush' | 'shadowban';

export interface NetPlayerInfo {
  id: string;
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
  isHost: boolean;
  peerId: string | null;
  isSpeaking: boolean;
}

export interface NetCoworkerSnapshot {
  id: number;
  state: NetCoworkerState;
  energy: number;
  brewProgress: number;
  teaBoostLeft: number;
  cheered: boolean;
  leadPingActive: boolean;
  posX: number;
  posZ: number;
  facingY: number;
  moving: boolean;
  ownerPlayerId: string | null;
  ownerName: string | null;
}

export interface NetRoomSnapshot {
  code: string;
  phase: NetRoomPhase;
  teamScore: number;
  teamLeads: number;
  streak: number;
  bestStreak: number;
  morale: number;
  elapsedSec: number;
  shiftCompleted: boolean;
  celebrationActive: boolean;
  luckEvent: NetLuckEvent;
  luckEventTimeLeft: number;
  teasBrewed: number;
  deskKnocks: number;
  alertsFixed: number;
  cheersGiven: number;
  teamLeadX: number;
  teamLeadYaw: number;
  bossPhase: 'none' | 'warning' | 'patrolling' | 'leaving';
  bossX: number;
  bossZ: number;
  bossYaw: number;
  bossTimeLeft: number;
  deliveryActive: boolean;
  deliveryTimeLeft: number;
  deliveryCollected: boolean;
  players: NetPlayerInfo[];
  coworkers: NetCoworkerSnapshot[];
}

export type NetFxKind =
  | 'knock'
  | 'fix_alert'
  | 'cheer'
  | 'tea_pour'
  | 'tea_ready'
  | 'tea_boost'
  | 'lead_ping'
  | 'quick_reply'
  | 'sleep_fall'
  | 'alert_pop'
  | 'fine_caught'
  | 'task_complete'
  | 'task_fail'
  | 'luck_rush'
  | 'luck_shadowban'
  | 'boss_warning'
  | 'boss_scold'
  | 'boss_leave'
  | 'delivery_arrive'
  | 'delivery_collect'
  | 'shift_victory'
  | 'gameover';

export interface NetFxEvent {
  eventId: number;
  kind: NetFxKind;
  coworkerId?: number;
  actorCoworkerId?: number;
  x: number;
  y: number;
  z: number;
  popupText?: string;
  popupColor?: string;
  bubbleSpeaker?: string;
  bubbleText?: string;
  bubbleTone?: 'good' | 'tea' | 'sleep' | 'alert' | 'cheer' | 'rush';
}

export const QUICK_EMOTES: readonly {
  id: string;
  label: string;
  text: string;
  tone: 'good' | 'tea' | 'sleep' | 'alert' | 'cheer';
}[] = [
  { id: 'cha', label: 'চা খাবি?', text: 'মামা, এক কাপ কড়া চা খাবি নাকি?', tone: 'tea' },
  { id: 'awake', label: 'ঘুমাই নাই!', text: 'ঘুমাই নাই ভাই, চিন্তা করতেছিলাম!', tone: 'sleep' },
  { id: 'ban', label: 'আজিব বাত তো!', text: 'আজিব বাত তো! আইডি চলে গেলো!', tone: 'alert' },
  { id: 'newid', label: 'নতুন আইডি!', text: 'বাঁচলাম ভাই, নতুন আইডি ধরছি!', tone: 'good' },
  { id: 'joldi', label: 'জলদি চা!', text: 'জলদি চা নিয়ে আয় মামা!', tone: 'cheer' },
];

export type ClientMessage =
  | { type: 'room:create'; name: string; preferredCoworkerId?: number }
  | { type: 'room:join'; code: string; name: string; preferredCoworkerId?: number }
  | { type: 'room:leave' }
  | { type: 'room:pick_seat'; coworkerId: number }
  | { type: 'game:start' }
  | { type: 'game:restart' }
  | { type: 'action:coworker'; coworkerId: number }
  | { type: 'action:tea_corner' }
  | { type: 'action:my_tea' }
  | { type: 'action:return_desk' }
  | { type: 'action:nap_start' }
  | { type: 'action:nap_stop' }
  | { type: 'action:task_complete' }
  | { type: 'action:task_fail' }
  | { type: 'action:collect_delivery' }
  | { type: 'action:move'; x: number; z: number; facingY: number; moving: boolean }
  | { type: 'action:emote'; emoteId: string }
  | { type: 'voice:register'; peerId: string | null }
  | { type: 'voice:speaking'; speaking: boolean }
  | { type: 'ping' };

export type ServerMessage =
  | { type: 'room:joined'; playerId: string; snapshot: NetRoomSnapshot }
  | { type: 'room:state'; snapshot: NetRoomSnapshot }
  | { type: 'room:fx'; fx: NetFxEvent }
  | { type: 'room:error'; message: string }
  | { type: 'pong' };
