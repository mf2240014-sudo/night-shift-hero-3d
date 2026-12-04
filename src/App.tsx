import { Analytics } from '@vercel/analytics/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import {
  GameOverModal,
  ItemGuideModal,
  LeaderboardModal,
  MultiplayerJoinModal,
  MultiplayerLobbyModal,
  PauseModal,
  TitleOverlay,
  type LaunchTab,
} from './components/Overlays';
import { OfflineIndicator } from './components/PWABanner';
import { TeamHUD } from './components/TeamHUD';
import { NightShiftEngine } from './game/engine';
import {
  fetchGlobalLeaderboard,
  getBestScore,
  loadCachedGlobalLeaderboard,
  loadLeaderboard,
  loadPendingSyncScores,
  loadSavedPlayerName,
  saveLeaderboardScore,
  syncPendingScoresToGlobal,
} from './game/leaderboard';
import { MultiplayerClient, type ConnectionStatus } from './game/multiplayerClient';
import type { NetRoomPhase, NetRoomSnapshot } from './game/multiplayerTypes';
import { TeamOfficeEngine, type TeamCameraPreset } from './game/teamEngine';
import {
  isAlertState,
  type GameMode,
  type TeamBubbleEvent,
  type TeamHUDState,
  type TeamPopupEvent,
} from './game/teamTypes';
import type {
  GameHUDState,
  LaneIndex,
  LeaderboardEntry,
  ScorePopupEvent,
  SpeechBubbleEvent,
} from './game/types';
import { MultiplayerVoiceChat, type VoiceStatus } from './game/voiceChat';
import { useOnlineStatus } from './hooks/usePWA';

const INITIAL_LANE_HUD: GameHUDState = {
  phase: 'title',
  score: 0,
  leads: 0,
  streak: 0,
  bestStreak: 0,
  multiplier: 1,
  health: 100,
  energy: 100,
  lane: 1,
  elapsedSec: 0,
  shiftTimeLabel: 'সন্ধ্যা ৭:০০',
  shiftProgress: 0,
  isOvertime: false,
  shiftCompleted: false,
  luckEvent: 'normal',
  luckEventTimeLeft: 0,
  slowMoTimeLeft: 0,
  shieldTimeLeft: 0,
  chaDrunk: 0,
  hazardsDodged: 0,
  endReason: null,
  shiftCelebrationBanner: false,
};

const INITIAL_TEAM_HUD: TeamHUDState = {
  phase: 'title',
  score: 0,
  leads: 0,
  myLeads: 0,
  salaryTk: 1000,
  finesCount: 0,
  finesTotalTk: 0,
  tasksCompleted: 0,
  tasksFailed: 0,
  streak: 0,
  bestStreak: 0,
  morale: 100,
  myEnergy: 100,
  myState: 'working',
  myTeaBoostLeft: 0,
  isSeatedAtOwnDesk: true,
  showSleepChoice: false,
  isNapping: false,
  napDangerLevel: 0,
  fineAlertBanner: null,
  activeTask: null,
  lastTaskFlash: null,
  elapsedSec: 0,
  shiftTimeLabel: 'সন্ধ্যা ৭:০০',
  skyPhaseLabel: 'সন্ধ্যার আকাশ',
  shiftProgress: 0,
  isOvertime: false,
  shiftCompleted: false,
  luckEvent: 'normal',
  luckEventTimeLeft: 0,
  teasBrewed: 0,
  deskKnocks: 0,
  alertsFixed: 0,
  cheersGiven: 0,
  activeTeaTrips: 0,
  sleepingCount: 0,
  alertCount: 0,
  boostedCount: 0,
  shiftCelebrationBanner: false,
  teaCornerHovered: false,
  teaCornerScreen: { xPct: 78, yPct: 30 },
  markers: [],
  isMultiplayer: false,
  myCoworkerId: null,
  nearbyPrompt: null,
  bossPhase: 'none',
  bossTimeLeft: 0,
  bossAlertBanner: null,
  bossCaughtCount: 0,
  bossFineTotalTk: 0,
  deliveryActive: false,
  deliveryTimeLeft: 0,
  deliveryCollected: false,
  deliveryBanner: null,
  deliveryScreen: { xPct: 12, yPct: 50, visible: false },
  lofiPlaying: false,
};

function readInitialRoomCode(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = (params.get('room') ?? '').trim();
    return /^\d{4}$/.test(code) ? code : '';
  } catch {
    return '';
  }
}

type ModalKind = 'none' | 'leaderboard' | 'guide' | 'mp_join';

export default function App() {
  const initialInviteCode = useRef<string>(readInitialRoomCode());

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const laneEngineRef = useRef<NightShiftEngine | null>(null);
  const teamEngineRef = useRef<TeamOfficeEngine | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const voiceRef = useRef<MultiplayerVoiceChat | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const pressedKeysRef = useRef<Set<string>>(new Set());
  const prevRoomPhaseRef = useRef<NetRoomPhase | null>(null);

  const activeModalRef = useRef<ModalKind>('none');
  const modeRef = useRef<GameMode>('team');
  const launchTabRef = useRef<LaunchTab>('solo');
  const phaseRef = useRef<GameHUDState['phase']>('title');
  const isInRoomRef = useRef<boolean>(false);
  // Default seat 5 = রফিক (bottom-center desk facing all 4 top-row faces, Metabriz IT sign & window)
  const selectedCoworkerIdRef = useRef<number>(5);
  const myStateRef = useRef<TeamHUDState['myState']>('working');

  const isOnline = useOnlineStatus();

  const [launchTab, setLaunchTab] = useState<LaunchTab>(() =>
    initialInviteCode.current ? 'multi' : 'solo',
  );
  const [selectedCoworkerId, setSelectedCoworkerId] = useState<number>(5);
  const [laneHud, setLaneHud] = useState<GameHUDState>(INITIAL_LANE_HUD);
  const [teamHud, setTeamHud] = useState<TeamHUDState>(INITIAL_TEAM_HUD);
  const [cameraPreset, setCameraPreset] = useState<TeamCameraPreset>('overview');
  const [muted, setMuted] = useState(false);
  const [lofiPlaying, setLofiPlaying] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeModal, setActiveModal] = useState<ModalKind>(() =>
    initialInviteCode.current ? 'mp_join' : 'none',
  );
  const [localBoard, setLocalBoard] = useState<LeaderboardEntry[]>(() => loadLeaderboard());
  const [globalBoard, setGlobalBoard] = useState<LeaderboardEntry[]>(() =>
    loadCachedGlobalLeaderboard(),
  );
  const [loadingGlobal, setLoadingGlobal] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(
    () => loadPendingSyncScores().length,
  );
  const [savedName, setSavedName] = useState<string>(() => loadSavedPlayerName());
  const [scoreSaved, setScoreSaved] = useState(false);

  // Real-time WebSocket multiplayer room state
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('disconnected');
  const [mpError, setMpError] = useState<string | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [roomSnapshot, setRoomSnapshot] = useState<NetRoomSnapshot | null>(null);

  // Real-time PeerJS WebRTC multiplayer voice chat state
  const [micEnabled, setMicEnabled] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>('off');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [remoteSpeakingIds, setRemoteSpeakingIds] = useState<Set<string>>(() => new Set());

  const [laneBubbles, setLaneBubbles] = useState<SpeechBubbleEvent[]>([]);
  const [lanePopups, setLanePopups] = useState<ScorePopupEvent[]>([]);
  const [teamBubbles, setTeamBubbles] = useState<TeamBubbleEvent[]>([]);
  const [teamPopups, setTeamPopups] = useState<TeamPopupEvent[]>([]);
  const [webglError, setWebglError] = useState(false);

  // Keep the 3D office engine mounted across Single Player & Multiplayer Room tabs
  const mode: GameMode = launchTab === 'lane' ? 'lane' : 'team';
  const currentPhase = mode === 'team' ? teamHud.phase : laneHud.phase;

  activeModalRef.current = activeModal;
  modeRef.current = mode;
  launchTabRef.current = launchTab;
  phaseRef.current = currentPhase;
  isInRoomRef.current = roomSnapshot !== null;
  selectedCoworkerIdRef.current = selectedCoworkerId;
  myStateRef.current = teamHud.myState;

  // Initialize persistent WebSocket client controller once
  useEffect(() => {
    const client = new MultiplayerClient({
      onStatus: (status) => {
        setConnStatus(status);
      },
      onJoined: (playerId, snapshot) => {
        setMpError(null);
        setMyPlayerId(playerId);
        setRoomSnapshot(snapshot);
        prevRoomPhaseRef.current = snapshot.phase;
        setActiveModal('none');
        setTeamBubbles([]);
        setTeamPopups([]);
        if (snapshot.phase === 'playing') {
          setCameraPreset('desk_pov');
        }

        const eng = teamEngineRef.current;
        if (eng) {
          eng.setNetworkMode(true, playerId, {
            onCoworkerClick: (coworkerId) => {
              client.send({ type: 'action:coworker', coworkerId });
            },
            onTeaCornerClick: () => {
              client.send({ type: 'action:tea_corner' });
            },
            onMyTea: () => {
              client.send({ type: 'action:my_tea' });
            },
            onReturnDesk: () => {
              client.send({ type: 'action:return_desk' });
            },
            onMoveSelf: (x, z, facingY, moving) => {
              client.send({ type: 'action:move', x, z, facingY, moving });
            },
            onNapStart: () => {
              client.send({ type: 'action:nap_start' });
            },
            onNapStop: () => {
              client.send({ type: 'action:nap_stop' });
            },
            onTaskComplete: () => {
              client.send({ type: 'action:task_complete' });
            },
            onTaskFail: () => {
              client.send({ type: 'action:task_fail' });
            },
            onCollectDelivery: () => {
              client.send({ type: 'action:collect_delivery' });
            },
          });
          eng.applyNetworkSnapshot(snapshot);
        }
      },
      onState: (snapshot) => {
        const prevPhase = prevRoomPhaseRef.current;
        prevRoomPhaseRef.current = snapshot.phase;
        if (prevPhase !== 'playing' && snapshot.phase === 'playing') {
          setScoreSaved(false);
          setCameraPreset('desk_pov');
        }
        setRoomSnapshot(snapshot);
        teamEngineRef.current?.applyNetworkSnapshot(snapshot);
      },
      onFx: (fx) => {
        teamEngineRef.current?.applyNetworkFx(fx);
      },
      onError: (message) => {
        setMpError(message);
      },
    });
    mpClientRef.current = client;

    return () => {
      client.leaveRoom();
      mpClientRef.current = null;
    };
  }, []);

  // Auto-dismiss transient in-game error banners after 4s
  useEffect(() => {
    if (!mpError || activeModal === 'mp_join') return;
    const t = window.setTimeout(() => setMpError(null), 4000);
    return () => window.clearTimeout(t);
  }, [mpError, activeModal]);

  // Auto-dismiss transient voice chat error toasts after 4.5s
  useEffect(() => {
    if (!voiceError) return;
    const t = window.setTimeout(() => setVoiceError(null), 4500);
    return () => window.clearTimeout(t);
  }, [voiceError]);

  // Initialize PeerJS WebRTC multiplayer voice chat controller once
  useEffect(() => {
    const voice = new MultiplayerVoiceChat({
      onStatus: (status, errMsg) => {
        setVoiceStatus(status);
        if (errMsg) setVoiceError(errMsg);
      },
      onPeerReady: (peerId) => {
        if (peerId) {
          mpClientRef.current?.send({ type: 'voice:register', peerId });
        }
      },
      onLocalSpeaking: (speaking) => {
        setLocalSpeaking(speaking);
        mpClientRef.current?.send({ type: 'voice:speaking', speaking });
      },
      onRemoteSpeaking: (playerId, speaking) => {
        setRemoteSpeakingIds((prev) => {
          const has = prev.has(playerId);
          if (has === speaking) return prev;
          const next = new Set(prev);
          if (speaking) next.add(playerId);
          else next.delete(playerId);
          return next;
        });
      },
    });
    voiceRef.current = voice;
    return () => {
      voice.dispose();
      voiceRef.current = null;
    };
  }, []);

  // Keep PeerJS calls synced with current multiplayer room members
  useEffect(() => {
    if (!roomSnapshot || !myPlayerId) return;
    voiceRef.current?.syncRoomPeers(roomSnapshot.players, myPlayerId);
  }, [roomSnapshot, myPlayerId]);

  // Refresh Global Leaderboard & auto-sync any offline-queued scores
  const refreshGlobalLeaderboard = useCallback(async () => {
    setLoadingGlobal(true);
    try {
      const syncRes = await syncPendingScoresToGlobal();
      setPendingSyncCount(syncRes.remainingCount);
      if (syncRes.syncedCount > 0) {
        setLocalBoard(loadLeaderboard());
      }
      if (syncRes.globalEntries) {
        setGlobalBoard(syncRes.globalEntries);
      } else {
        const res = await fetchGlobalLeaderboard();
        setGlobalBoard(res.entries);
      }
    } finally {
      setLoadingGlobal(false);
    }
  }, []);

  // Auto-sync on initial mount & whenever internet returns
  useEffect(() => {
    if (isOnline) {
      void refreshGlobalLeaderboard();
    }
  }, [isOnline, refreshGlobalLeaderboard]);

  useEffect(() => {
    if (activeModal === 'leaderboard') {
      void refreshGlobalLeaderboard();
    }
  }, [activeModal, refreshGlobalLeaderboard]);

  // Mount the active Three.js engine inside the isolated ref container
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const bubbleTimers = new Map<number, number>();
    const popupTimers = new Map<number, number>();

    setLaneBubbles([]);
    setLanePopups([]);
    setTeamBubbles([]);
    setTeamPopups([]);
    setScoreSaved(false);
    setCameraPreset('overview');
    setWebglError(false);

    if (mode === 'team') {
      let engine: TeamOfficeEngine | null = null;
      try {
        engine = new TeamOfficeEngine(mountEl, {
          onHUDUpdate: (next) => {
            setTeamHud(next);
            setLofiPlaying(next.lofiPlaying);
          },
          onSpeechBubble: (bubble) => {
            setTeamBubbles((prev) => [...prev.slice(-3), bubble]);
            const t = window.setTimeout(() => {
              setTeamBubbles((prev) => prev.filter((b) => b.id !== bubble.id));
              bubbleTimers.delete(bubble.id);
            }, 2600);
            bubbleTimers.set(bubble.id, t);
          },
          onScorePopup: (popup) => {
            setTeamPopups((prev) => [...prev.slice(-6), popup]);
            const t = window.setTimeout(() => {
              setTeamPopups((prev) => prev.filter((p) => p.id !== popup.id));
              popupTimers.delete(popup.id);
            }, 980);
            popupTimers.set(popup.id, t);
          },
          onContextLost: () => setWebglError(true),
          onContextRestored: () => setWebglError(false),
        });
        teamEngineRef.current = engine;
        engine.previewSelectedCoworker(selectedCoworkerIdRef.current);
        setMuted(engine.audio.isMuted());
      } catch {
        setWebglError(true);
      }

      return () => {
        bubbleTimers.forEach((t) => window.clearTimeout(t));
        popupTimers.forEach((t) => window.clearTimeout(t));
        engine?.dispose();
        teamEngineRef.current = null;
      };
    }

    let engine: NightShiftEngine | null = null;
    try {
      engine = new NightShiftEngine(mountEl, {
        onHUDUpdate: (next) => setLaneHud(next),
        onSpeechBubble: (bubble) => {
          setLaneBubbles((prev) => [...prev.slice(-1), bubble]);
          const t = window.setTimeout(() => {
            setLaneBubbles((prev) => prev.filter((b) => b.id !== bubble.id));
            bubbleTimers.delete(bubble.id);
          }, 2450);
          bubbleTimers.set(bubble.id, t);
        },
        onScorePopup: (popup) => {
          setLanePopups((prev) => [...prev.slice(-4), popup]);
          const t = window.setTimeout(() => {
            setLanePopups((prev) => prev.filter((p) => p.id !== popup.id));
            popupTimers.delete(popup.id);
          }, 980);
          popupTimers.set(popup.id, t);
        },
        onContextLost: () => setWebglError(true),
        onContextRestored: () => setWebglError(false),
      });
      laneEngineRef.current = engine;
      setMuted(engine.audio.isMuted());
    } catch {
      setWebglError(true);
    }

    return () => {
      bubbleTimers.forEach((t) => window.clearTimeout(t));
      popupTimers.forEach((t) => window.clearTimeout(t));
      engine?.dispose();
      laneEngineRef.current = null;
    };
  }, [mode]);

  // Unified keyboard shortcuts + smooth WASD / Arrow floor movement
  useEffect(() => {
    const syncMoveVector = () => {
      const keys = pressedKeysRef.current;
      let dx = 0;
      let dz = 0;
      if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
      if (keys.has('d') || keys.has('arrowright')) dx += 1;
      if (keys.has('w') || keys.has('arrowup')) dz -= 1;
      if (keys.has('s') || keys.has('arrowdown')) dz += 1;
      teamEngineRef.current?.setMoveInput(dx, dz);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.key === 'Escape' && activeModalRef.current !== 'none') {
        setActiveModal('none');
        return;
      }

      const key = e.key.toLowerCase();
      const activeMode = modeRef.current;

      if (key === 'h') {
        setDockCollapsed((prev) => !prev);
        return;
      }

      if (activeMode === 'team') {
        const eng = teamEngineRef.current;
        if (!eng) return;

        // Full direct character movement with WASD / Arrow keys in BOTH Solo & Multiplayer
        if (
          phaseRef.current === 'playing' &&
          activeModalRef.current === 'none' &&
          (key === 'w' ||
            key === 'a' ||
            key === 's' ||
            key === 'd' ||
            key === 'arrowup' ||
            key === 'arrowdown' ||
            key === 'arrowleft' ||
            key === 'arrowright')
        ) {
          e.preventDefault();
          pressedKeysRef.current.add(key);
          syncMoveVector();
          return;
        }

        if (key === 'm') {
          setMuted(eng.toggleMute());
        } else if (key === 'l' && activeModalRef.current === 'none') {
          setLofiPlaying(eng.toggleLofi());
        } else if (key === 'f' && phaseRef.current === 'playing' && activeModalRef.current === 'none') {
          if (isAlertState(myStateRef.current)) {
            eng.recoverOwnAccount();
          } else {
            eng.completeActiveTask();
          }
        } else if (key === 'c' && phaseRef.current === 'playing') {
          eng.interactTeaCorner();
        } else if (key === 't' && phaseRef.current === 'playing' && activeModalRef.current === 'none') {
          eng.sendSelfToTea();
        } else if (key === 'r' && phaseRef.current === 'playing' && activeModalRef.current === 'none') {
          eng.returnSelfToDesk();
        } else if (
          (key === 'e' || key === ' ') &&
          phaseRef.current === 'playing' &&
          activeModalRef.current === 'none'
        ) {
          if (key === ' ') e.preventDefault();
          if (myStateRef.current === 'napping') {
            eng.stopSecretNap();
          } else {
            eng.interactNearest();
          }
        } else if (key === 'v' && phaseRef.current === 'playing') {
          setCameraPreset((prev) => {
            const next: TeamCameraPreset =
              prev === 'desk_pov'
                ? 'overview'
                : prev === 'overview'
                  ? 'tea_corner'
                  : 'desk_pov';
            eng.setCameraPreset(next);
            return next;
          });
        } else if ((key === 'p' || key === 'escape') && !isInRoomRef.current) {
          eng.togglePause();
        } else if (
          key === ' ' &&
          activeModalRef.current === 'none' &&
          phaseRef.current === 'title' &&
          !isInRoomRef.current
        ) {
          e.preventDefault();
          if (launchTabRef.current === 'multi') {
            setMpError(null);
            setActiveModal('mp_join');
          } else {
            setScoreSaved(false);
            setTeamBubbles([]);
            setTeamPopups([]);
            setCameraPreset('desk_pov');
            eng.startGame(selectedCoworkerIdRef.current);
          }
        }
        return;
      }

      const eng = laneEngineRef.current;
      if (!eng) return;
      if (key === 'arrowleft' || key === 'a') {
        e.preventDefault();
        eng.moveLane(-1);
      } else if (key === 'arrowright' || key === 'd') {
        e.preventDefault();
        eng.moveLane(1);
      } else if (key === '1') {
        eng.setLane(0);
      } else if (key === '2') {
        eng.setLane(1);
      } else if (key === '3') {
        eng.setLane(2);
      } else if (key === 'p' || key === 'escape') {
        eng.togglePause();
      } else if (key === 'm') {
        setMuted(eng.toggleMute());
      } else if (key === ' ' && activeModalRef.current === 'none' && phaseRef.current === 'title') {
        e.preventDefault();
        setScoreSaved(false);
        setLaneBubbles([]);
        setLanePopups([]);
        eng.startGame();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (pressedKeysRef.current.delete(key)) {
        syncMoveVector();
      }
    };

    const onBlur = () => {
      if (pressedKeysRef.current.size > 0) {
        pressedKeysRef.current.clear();
        teamEngineRef.current?.setMoveInput(0, 0);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const handleLeaveRoom = useCallback(() => {
    pressedKeysRef.current.clear();
    voiceRef.current?.disconnect();
    setMicEnabled(false);
    setLocalSpeaking(false);
    setRemoteSpeakingIds(new Set());
    setVoiceError(null);
    mpClientRef.current?.leaveRoom();
    prevRoomPhaseRef.current = null;
    setRoomSnapshot(null);
    setMyPlayerId(null);
    setMpError(null);
    setTeamBubbles([]);
    setTeamPopups([]);
    setCameraPreset('overview');
    teamEngineRef.current?.setNetworkMode(false);
    if (window.location.search.includes('room=')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const handleTabChange = useCallback(
    (next: LaunchTab) => {
      setActiveModal('none');
      setMpError(null);
      if (roomSnapshot && next === 'lane') {
        handleLeaveRoom();
      }
      setLaunchTab(next);
    },
    [handleLeaveRoom, roomSnapshot],
  );

  const handleSelectCoworker = useCallback((id: number) => {
    setSelectedCoworkerId(id);
    teamEngineRef.current?.previewSelectedCoworker(id);
  }, []);

  const handleStartSolo = useCallback(() => {
    setActiveModal('none');
    setScoreSaved(false);
    if (mode === 'team') {
      setTeamBubbles([]);
      setTeamPopups([]);
      setCameraPreset('desk_pov');
      teamEngineRef.current?.startGame(selectedCoworkerIdRef.current);
    } else {
      setLaneBubbles([]);
      setLanePopups([]);
      setCameraPreset('overview');
      laneEngineRef.current?.startGame();
    }
  }, [mode]);

  const handleCreateRoom = useCallback((name: string, preferredCoworkerId: number) => {
    setSavedName(name);
    setMpError(null);
    teamEngineRef.current?.audio.unlock();
    mpClientRef.current?.createRoom(name, preferredCoworkerId);
  }, []);

  const handleJoinRoom = useCallback((code: string, name: string, preferredCoworkerId: number) => {
    setSavedName(name);
    setMpError(null);
    teamEngineRef.current?.audio.unlock();
    mpClientRef.current?.joinRoom(code, name, preferredCoworkerId);
  }, []);

  const handlePickSeat = useCallback((coworkerId: number) => {
    mpClientRef.current?.send({ type: 'room:pick_seat', coworkerId });
  }, []);

  const handleStartMultiplayerShift = useCallback(() => {
    teamEngineRef.current?.audio.unlock();
    mpClientRef.current?.send({ type: 'game:start' });
  }, []);

  const handleRestart = useCallback(() => {
    if (roomSnapshot) {
      setTeamBubbles([]);
      setTeamPopups([]);
      mpClientRef.current?.send({ type: 'game:restart' });
      return;
    }
    handleStartSolo();
  }, [handleStartSolo, roomSnapshot]);

  const handleReturnToTitle = useCallback(() => {
    if (roomSnapshot) {
      handleLeaveRoom();
      return;
    }
    setActiveModal('none');
    setTeamBubbles([]);
    setTeamPopups([]);
    setLaneBubbles([]);
    setLanePopups([]);
    setCameraPreset('overview');
    if (mode === 'team') {
      teamEngineRef.current?.returnToTitle();
    } else {
      laneEngineRef.current?.returnToTitle();
    }
  }, [handleLeaveRoom, mode, roomSnapshot]);

  const handleToggleMute = useCallback(() => {
    if (mode === 'team' && teamEngineRef.current) {
      setMuted(teamEngineRef.current.toggleMute());
    } else if (laneEngineRef.current) {
      setMuted(laneEngineRef.current.toggleMute());
    }
  }, [mode]);

  const handleToggleLofi = useCallback(() => {
    const eng = teamEngineRef.current;
    if (!eng) return;
    setLofiPlaying(eng.toggleLofi());
  }, []);

  const handleToggleMic = useCallback(() => {
    const voice = voiceRef.current;
    if (!voice || !roomSnapshot || !myPlayerId) return;
    setVoiceError(null);
    const nextEnabled = !micEnabled;
    void voice
      .setMicEnabled(nextEnabled, roomSnapshot.code, myPlayerId, roomSnapshot.players)
      .then((active) => {
        setMicEnabled(active);
      });
  }, [micEnabled, myPlayerId, roomSnapshot]);

  const handleCollectDelivery = useCallback(() => {
    teamEngineRef.current?.interactDelivery();
  }, []);

  const handleTogglePause = useCallback(() => {
    if (roomSnapshot) return;
    if (mode === 'team') teamEngineRef.current?.togglePause();
    else laneEngineRef.current?.togglePause();
  }, [mode, roomSnapshot]);

  const handleCameraPreset = useCallback((preset: TeamCameraPreset) => {
    setCameraPreset(preset);
    teamEngineRef.current?.setCameraPreset(preset);
  }, []);

  const handleInteractCoworker = useCallback((id: number) => {
    teamEngineRef.current?.interactCoworker(id);
  }, []);

  const handleInteractTeaCorner = useCallback(() => {
    teamEngineRef.current?.interactTeaCorner();
  }, []);

  const handleInteractNearest = useCallback(() => {
    teamEngineRef.current?.interactNearest();
  }, []);

  const handleJoystickMove = useCallback((dx: number, dz: number) => {
    teamEngineRef.current?.setMoveInput(dx, dz);
  }, []);

  const handleMyTeaBreak = useCallback(() => {
    teamEngineRef.current?.sendSelfToTea();
  }, []);

  const handleReturnToDesk = useCallback(() => {
    teamEngineRef.current?.returnSelfToDesk();
  }, []);

  const handleCompleteTask = useCallback(() => {
    teamEngineRef.current?.completeActiveTask();
  }, []);

  const handleRecoverOwnAccount = useCallback(() => {
    teamEngineRef.current?.recoverOwnAccount();
  }, []);

  const handleChooseNap = useCallback(() => {
    teamEngineRef.current?.chooseSecretNap();
  }, []);

  const handleChooseTea = useCallback(() => {
    teamEngineRef.current?.chooseMakeTea();
  }, []);

  const handleStopNap = useCallback(() => {
    teamEngineRef.current?.stopSecretNap();
  }, []);

  const handleDismissSleepChoice = useCallback(() => {
    teamEngineRef.current?.dismissSleepChoice();
  }, []);

  const handleStandUp = useCallback(() => {
    teamEngineRef.current?.standUpFromDesk();
  }, []);

  const handleSendEmote = useCallback((emoteId: string) => {
    teamEngineRef.current?.audio.unlock();
    mpClientRef.current?.send({ type: 'action:emote', emoteId });
  }, []);

  const handleMoveLane = useCallback((delta: -1 | 1) => {
    laneEngineRef.current?.moveLane(delta);
  }, []);

  const handleSelectLane = useCallback((lane: LaneIndex) => {
    laneEngineRef.current?.setLane(lane);
  }, []);

  const handleSaveScore = useCallback(
    (name: string) => {
      const isTeam = mode === 'team';
      const { entries } = saveLeaderboardScore({
        name,
        score: isTeam ? teamHud.score : laneHud.score,
        leads: isTeam ? teamHud.leads : laneHud.leads,
        salaryTk: isTeam ? teamHud.salaryTk : 1000,
        bestStreak: isTeam ? teamHud.bestStreak : laneHud.bestStreak,
        shiftTime: isTeam ? teamHud.shiftTimeLabel : laneHud.shiftTimeLabel,
        shiftCompleted: isTeam ? teamHud.shiftCompleted : laneHud.shiftCompleted,
      });
      setLocalBoard(entries);
      setGlobalBoard(loadCachedGlobalLeaderboard());
      setPendingSyncCount(loadPendingSyncScores().length);
      setSavedName(name.trim() || 'ঢাকা হিরো');
      setScoreSaved(true);

      // Immediately sync to Global Leaderboard when online
      void syncPendingScoresToGlobal().then((res) => {
        setPendingSyncCount(res.remainingCount);
        if (res.syncedCount > 0) {
          setLocalBoard(loadLeaderboard());
        }
        if (res.globalEntries) {
          setGlobalBoard(res.globalEntries);
        }
      });
    },
    [laneHud, mode, teamHud],
  );

  // Full-canvas swipe/tap controls strictly for Lane Hustle 3D mode
  const handleCanvasTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (mode !== 'lane' || e.touches.length !== 1) return;
      touchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    },
    [mode],
  );

  const handleCanvasTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (mode !== 'lane') return;
      const start = touchStartRef.current;
      touchStartRef.current = null;
      const eng = laneEngineRef.current;
      if (!start || !eng || e.changedTouches.length === 0) return;

      const endX = e.changedTouches[0].clientX;
      const dx = endX - start.x;
      if (Math.abs(dx) >= 28) {
        eng.moveLane(dx > 0 ? 1 : -1);
        return;
      }
      const width = window.innerWidth || 1;
      const ratio = endX / width;
      if (ratio < 0.35) eng.setLane(0);
      else if (ratio > 0.65) eng.setLane(2);
      else eng.setLane(1);
    },
    [mode],
  );

  const speakingPlayerIds = useMemo(() => {
    const next = new Set<string>(remoteSpeakingIds);
    if (localSpeaking && myPlayerId) {
      next.add(myPlayerId);
    }
    if (roomSnapshot) {
      for (const p of roomSnapshot.players) {
        if (p.isSpeaking) next.add(p.id);
      }
    }
    return next;
  }, [localSpeaking, myPlayerId, remoteSpeakingIds, roomSnapshot]);

  const bestScore = getBestScore(localBoard);
  const inMultiplayerLobby =
    roomSnapshot !== null && roomSnapshot.phase === 'lobby' && myPlayerId !== null;

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#080c1a]">
      {/* Dedicated isolated WebGL canvas container */}
      <div
        ref={canvasMountRef}
        onTouchStart={handleCanvasTouchStart}
        onTouchEnd={handleCanvasTouchEnd}
        className="h-full w-full"
      />

      {/* Graceful WebGL Fallback */}
      {webglError && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#090f24] px-6 text-center">
          <h1 className="font-display text-3xl font-bold text-white">
            Metabriz IT: নাইট শিফট হিরো 3D
          </h1>
          <p className="mt-2 max-w-md text-sm text-slate-300">
            WebGL 3D চালু নেই অথবা বিচ্ছিন্ন হয়েছে। ব্রাউজারে হার্ডওয়্যার অ্যাক্সিলারেশন চালু করে
            আবার রিলোড করুন।
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-[#161004] hover:bg-amber-300 cursor-pointer"
          >
            রিলোড করুন
          </button>
        </div>
      )}

      {/* Transient Multiplayer Reconnecting / Error Banner */}
      {activeModal !== 'mp_join' && (connStatus === 'reconnecting' || mpError) && (
        <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-amber-400/60 bg-[#1a1306]/95 px-4 py-2 text-xs font-semibold text-amber-200 shadow-lg">
          {connStatus === 'reconnecting'
            ? 'Metabriz IT রুমে পুনরায় সংযোগ হচ্ছে...'
            : mpError}
        </div>
      )}

      {/* Mode-Specific Semantic HUD */}
      {mode === 'team' ? (
        <TeamHUD
          hud={teamHud}
          muted={muted}
          cameraPreset={cameraPreset}
          dockCollapsed={dockCollapsed}
          bubbles={teamBubbles}
          popups={teamPopups}
          roomSnapshot={roomSnapshot}
          myPlayerId={myPlayerId}
          micEnabled={micEnabled}
          voiceStatus={voiceStatus}
          voiceError={voiceError}
          speakingPlayerIds={speakingPlayerIds}
          onToggleMute={handleToggleMute}
          onToggleLofi={handleToggleLofi}
          onToggleMic={handleToggleMic}
          onCollectDelivery={handleCollectDelivery}
          onTogglePause={handleTogglePause}
          onToggleDock={() => setDockCollapsed((prev) => !prev)}
          onCameraPreset={handleCameraPreset}
          onInteractCoworker={handleInteractCoworker}
          onInteractTeaCorner={handleInteractTeaCorner}
          onInteractNearest={handleInteractNearest}
          onJoystickMove={handleJoystickMove}
          onOpenLeaderboard={() => setActiveModal('leaderboard')}
          onMyTeaBreak={handleMyTeaBreak}
          onReturnToDesk={handleReturnToDesk}
          onSendEmote={handleSendEmote}
          onLeaveRoom={handleLeaveRoom}
          onCompleteTask={handleCompleteTask}
          onRecoverOwnAccount={handleRecoverOwnAccount}
          onChooseNap={handleChooseNap}
          onChooseTea={handleChooseTea}
          onStopNap={handleStopNap}
          onDismissSleepChoice={handleDismissSleepChoice}
          onStandUp={handleStandUp}
        />
      ) : (
        <GameHUD
          hud={laneHud}
          muted={muted}
          dockCollapsed={dockCollapsed}
          speechBubbles={laneBubbles}
          scorePopups={lanePopups}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onToggleDock={() => setDockCollapsed((prev) => !prev)}
          onMoveLane={handleMoveLane}
          onSelectLane={handleSelectLane}
        />
      )}

      {/* Title Overlay (hidden while inside a Multiplayer Room lobby or modal) */}
      {currentPhase === 'title' && !inMultiplayerLobby && activeModal === 'none' && !webglError && (
        <TitleOverlay
          launchTab={launchTab}
          selectedCoworkerId={selectedCoworkerId}
          bestScore={bestScore}
          muted={muted}
          lofiPlaying={lofiPlaying}
          isOnline={isOnline}
          onTabChange={handleTabChange}
          onSelectCoworker={handleSelectCoworker}
          onStartSolo={handleStartSolo}
          onOpenMultiplayer={() => {
            setMpError(null);
            setActiveModal('mp_join');
          }}
          onOpenLeaderboard={() => setActiveModal('leaderboard')}
          onOpenGuide={() => setActiveModal('guide')}
          onToggleMute={handleToggleMute}
          onToggleLofi={handleToggleLofi}
        />
      )}

      {/* Multiplayer Join / Create Modal */}
      {activeModal === 'mp_join' && !roomSnapshot && (
        <MultiplayerJoinModal
          defaultName={savedName}
          initialCode={initialInviteCode.current}
          initialSeatId={selectedCoworkerId}
          status={connStatus}
          errorMsg={mpError}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onClose={() => {
            setMpError(null);
            setActiveModal('none');
          }}
        />
      )}

      {/* Multiplayer Room Lobby Modal */}
      {inMultiplayerLobby && activeModal === 'none' && (
        <MultiplayerLobbyModal
          snapshot={roomSnapshot}
          myPlayerId={myPlayerId}
          onPickSeat={handlePickSeat}
          onStartShift={handleStartMultiplayerShift}
          onLeaveRoom={handleLeaveRoom}
        />
      )}

      {/* Pause Modal (Single Player only) */}
      {currentPhase === 'paused' && !roomSnapshot && activeModal === 'none' && (
        <PauseModal
          shiftTimeLabel={mode === 'team' ? teamHud.shiftTimeLabel : laneHud.shiftTimeLabel}
          score={mode === 'team' ? teamHud.score : laneHud.score}
          leads={mode === 'team' ? teamHud.leads : laneHud.leads}
          onResume={handleTogglePause}
          onRestart={handleStartSolo}
          onQuit={handleReturnToTitle}
        />
      )}

      {/* Game Over Modal (Solo & Shared Multiplayer Scoreboard) */}
      {currentPhase === 'gameover' && activeModal === 'none' && (
        <GameOverModal
          mode={mode}
          laneHud={laneHud}
          teamHud={teamHud}
          roomSnapshot={roomSnapshot}
          myPlayerId={myPlayerId}
          defaultName={savedName}
          scoreSaved={scoreSaved}
          isOnline={isOnline}
          onSaveScore={handleSaveScore}
          onRestart={handleRestart}
          onOpenLeaderboard={() => setActiveModal('leaderboard')}
          onQuit={handleReturnToTitle}
        />
      )}

      {/* Global & Local Leaderboard Modal */}
      {activeModal === 'leaderboard' && (
        <LeaderboardModal
          globalEntries={globalBoard}
          localEntries={localBoard}
          isOnline={isOnline}
          loadingGlobal={loadingGlobal}
          pendingSyncCount={pendingSyncCount}
          onRefreshGlobal={() => {
            void refreshGlobalLeaderboard();
          }}
          onClose={() => setActiveModal('none')}
        />
      )}

      {/* Guide Modal */}
      {activeModal === 'guide' && (
        <ItemGuideModal mode={mode} onClose={() => setActiveModal('none')} />
      )}

      <OfflineIndicator pendingSyncCount={pendingSyncCount} />
      <Analytics />
    </main>
  );
}
