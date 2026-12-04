import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ArcadeAudio } from './audio';
import type { NetFxEvent, NetRoomSnapshot } from './multiplayerTypes';
import {
  buildCeoBossCharacter,
  buildCoworkerCharacter,
  buildCoworkerDeskStation,
  buildDeliveryGuyCharacter,
  buildTeaCorner,
  buildTeamLeadCharacter,
  buildTeamOfficeRoom,
  createPlayerMonitorPack,
  type CeoBossRig,
  type CoworkerRig,
  type DeliveryGuyRig,
  type DeskStationRig,
  type PlayerMonitorPack,
  type TeaCornerRig,
  type TeamLeadRig,
  type TeamOfficeRoomRefs,
} from './teamModels';
import {
  COWORKER_PROFILES,
  DOOR_WORLD_POS,
  getSeatWorldCoords,
  isAlertState,
  MARKETPLACE_TASK_TEMPLATES,
  TEAM_DIALOGUES,
  type ActiveMarketplaceTask,
  type CoworkerOverlayMarker,
  type CoworkerProfile,
  type CoworkerState,
  type TeamBubbleEvent,
  type TeamHUDState,
  type TeamPopupEvent,
} from './teamTypes';
import { createTexturePack, type TexturePack } from './textures';
import {
  formatShiftTime,
  pickRandom,
  SHIFT_DURATION_SECONDS,
  toBnDigits,
  type GamePhase,
  type LuckEventType,
} from './types';

export type TeamCameraPreset = 'desk_pov' | 'overview' | 'tea_corner';

type PendingAction =
  | { kind: 'coworker'; coworkerId: number }
  | { kind: 'tea_corner' }
  | { kind: 'my_tea' }
  | { kind: 'sit_own_desk' }
  | { kind: 'collect_delivery' };

interface CoworkerActor {
  profile: CoworkerProfile;
  desk: DeskStationRig;
  rig: CoworkerRig;
  state: CoworkerState;
  energy: number; // 0..100
  drowsyTimer: number;
  alertRecoverTimer: number; // Smart AI bot slowly switches to backup FB ID if player is busy
  leadTimer: number;
  leadPingShowTimer: number;
  brewTimer: number; // counts up to BREW_DURATION (3.0s)
  brewPourSoundPlayed: boolean;
  teaBoostLeft: number; // seconds left of 2x lead gen
  cheered: boolean;
  cheerCooldown: number;
  jumpBounce: number;
  wakeAnimTimer: number; // 1.3s 2-phase startled jump + overhead stretch
  knockAnimTimer: number; // 0.55s physical double-tap table knock animation!
  knockShake: number;
  seatBlend: number; // 1 = seated at desk, 0 = standing/walking
  walkCycle: number;
  blinkTimer: number;
  blinkLeft: number;
  scanPhase: number;
  waypoints: THREE.Vector2[];
  waypointIndex: number;
  teaSlot: 0 | 1;
  facingY: number;
  posX: number;
  posZ: number;
  netTargetX: number;
  netTargetZ: number;
  netTargetYaw: number;
  netMoving: boolean;
  ownerPlayerId: string | null;
  ownerName: string | null;
  lastMonitorMode: 'normal' | 'rush' | 'shadowban' | 'sleep' | 'self_live';
}

interface BurstParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  scale: number;
  life: number;
  maxLife: number;
}

interface SteamPuff {
  sprite: THREE.Sprite;
  originIdx: number;
  age: number;
  life: number;
  driftX: number;
  driftZ: number;
  isBrewBoost: boolean;
}

export interface MultiplayerBridgeCallbacks {
  onCoworkerClick: (coworkerId: number) => void;
  onTeaCornerClick: () => void;
  onMyTea: () => void;
  onReturnDesk: () => void;
  onMoveSelf: (x: number, z: number, facingY: number, moving: boolean) => void;
  onNapStart: () => void;
  onNapStop: () => void;
  onTaskComplete: () => void;
  onTaskFail: () => void;
  onCollectDelivery: () => void;
}

export interface TeamEngineCallbacks {
  onHUDUpdate: (state: TeamHUDState) => void;
  onSpeechBubble: (bubble: TeamBubbleEvent) => void;
  onScorePopup: (popup: TeamPopupEvent) => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}

const BREW_DURATION = 3.0; // 3-second realistic tea-making animation
const TEA_BOOST_DURATION = 18.0; // 2x faster USA apartment lead gen
const BOT_ALERT_SELF_FIX_SEC = 13.5; // Smart bot slowly switches to backup FB ID if player doesn't help
const INTERACT_RANGE = 3.15; // Physical reach to knock on a desk or help fix an alert
const TEA_RANGE = 2.65;
const PARTICLE_POOL = 110;

// Module-level reusable math helpers (zero GC inside render loop)
const _vec3 = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _targetFog = new THREE.Color();
const _targetStrip = new THREE.Color();
const _targetKey = new THREE.Color();
const _targetHemi = new THREE.Color();
const _skyTmp = new THREE.Color();
const _horTmp = new THREE.Color();
const _camPosTarget = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _camLookCurrent = new THREE.Vector3(0.45, 1.75, -1.0);

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const m = child as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    if (m.material) {
      if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
      else m.material.dispose();
    }
  });
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

function nearestGapX(x: number, gaps: readonly number[]): number {
  let best = gaps[0];
  let bestD = Math.abs(x - best);
  for (let i = 1; i < gaps.length; i++) {
    const d = Math.abs(x - gaps[i]);
    if (d < bestD) {
      bestD = d;
      best = gaps[i];
    }
  }
  return best;
}

const BACK_ROW_GAPS = [-8.0, -4.35, -0.85, 2.65, 6.1] as const;
const FRONT_ROW_GAPS = [-7.1, -3.0, 0.8, 4.95] as const;

export class TeamOfficeEngine {
  private container: HTMLElement;
  private callbacks: TeamEngineCallbacks;
  public readonly audio: ArcadeAudio;
  private isSoftwareGl: boolean;
  private prefersReducedMotion: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;
  private textures: TexturePack;

  private room: TeamOfficeRoomRefs;
  private teaCorner: TeaCornerRig;
  private teamLead: TeamLeadRig;
  private ceoBoss: CeoBossRig;
  private deliveryGuy: DeliveryGuyRig;
  private playerMonitors: PlayerMonitorPack;
  private actors: CoworkerActor[] = [];
  private hitboxes: THREE.Object3D[] = [];
  private raycaster = new THREE.Raycaster();

  // Click-to-walk subtle floor target ring
  private walkMarker: THREE.Mesh;
  private walkMarkerLife = 0;

  // Dynamic Lights
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private teaLight: THREE.PointLight;
  private fog: THREE.FogExp2;

  // Particle & Steam Pools
  private particleMesh: THREE.InstancedMesh;
  private particles: BurstParticle[] = [];
  private steamPuffs: SteamPuff[] = [];

  // Game State
  private phase: GamePhase = 'title';
  private cameraPreset: TeamCameraPreset = 'overview';
  private score = 0;
  private leads = 0;
  private myLeads = 0;
  private salaryTk = 1000;
  private finesCount = 0;
  private finesTotalTk = 0;
  private tasksCompleted = 0;
  private tasksFailed = 0;
  private streak = 0;
  private bestStreak = 0;
  private morale = 100;
  private elapsedSec = 0;
  private shiftCompleted = false;
  private celebrationTimer = 0;
  private teasBrewed = 0;
  private deskKnocks = 0;
  private alertsFixed = 0;
  private cheersGiven = 0;
  private guaranteedFirstTeaDone = false;
  private keyClickTimer = 0.25;
  private skyPhaseLabel = 'সন্ধ্যার আকাশ';

  // Surprise CEO / Boss Entry ("বস আসছে!") state
  private bossPhase: 'none' | 'warning' | 'patrolling' | 'leaving' = 'none';
  private bossX = -9.15;
  private bossZ = -0.8;
  private bossYaw = -Math.PI / 2;
  private bossNetX = -9.15;
  private bossNetZ = -0.8;
  private bossNetYaw = -Math.PI / 2;
  private bossWalkCycle = 0;
  private bossTimer = 0;
  private bossNextTriggerSec = 100; // Random 1:30 AM – 3:30 AM (97.5s – 127.5s)
  private bossWaypointIdx = 0;
  private bossScoldedIds = new Set<number>();
  private bossScoldAnimTimer = 0;
  private bossAlertBanner: string | null = null;
  private bossBannerTimer = 0;
  private bossCaughtCount = 0;
  private bossFineTotalTk = 0;

  // 3:00 AM Kacchi Biryani & Singara Delivery Treat state
  private deliveryActive = false;
  private deliveryCollected = false;
  private deliveryTimeLeft = 0;
  private deliveryNextTriggerSec = 119; // ~3:00 AM (120s)
  private deliveryBanner: string | null = null;
  private deliveryBannerTimer = 0;
  private doorOpenAngle = 0;

  // Interactive USA FB Marketplace Tasks on Player's Own 3D Monitor
  private activeTask: ActiveMarketplaceTask | null = null;
  private nextTaskIn = 4.0;
  private nextTaskId = 1;
  private lastTaskFlash: { text: string; tone: 'good' | 'bad'; timer: number } | null = null;
  private monitorRedrawTimer = 0;

  // Sleep Choice & Secret Nap (200 Tk Fine) + Patrolling Team Lead
  private sleepChoiceOpen = false;
  private sleepChoiceCooldown = 0;
  private napDangerLevel = 0;
  private napCatchAccum = 0;
  private fineAlertBanner: string | null = null;
  private fineBannerTimer = 0;
  private teamLeadX = -4.2;
  private teamLeadDir = 1;
  private teamLeadYaw = -Math.PI / 2;
  private teamLeadNetX = -4.2;
  private teamLeadNetYaw = -Math.PI / 2;
  private teamLeadWalkCycle = 0;
  private teamLeadPauseTimer = 0;

  // Daily Market / Luck Events & Timers
  private luckEvent: LuckEventType = 'normal';
  private luckEventTimeLeft = 0;
  private nextLuckEventIn = 21;
  private nextAlertIn = 12.5;
  private animTime = 0;
  private lastFrameTs = 0;
  private hudSyncTimer = 0;
  private titleDemoTimer = 1.6;
  private shakeTrauma = 0;
  private kettleTilt = 0;

  // Hover & IDs
  private hoveredDeskId: number | null = null;
  private teaCornerHovered = false;
  private lastHoverRaycastTs = 0;
  private nextBubbleId = 1;
  private nextPopupId = 1;

  // Direct Player Character Control (default to রফিক at bottom-center desk looking at all 4 top-row faces + Metabriz IT neon sign!)
  private selectedCoworkerId = 5;
  private myCoworkerId: number | null = 5;
  private moveInputX = 0;
  private moveInputZ = 0;
  private clickWalkPath: THREE.Vector2[] = [];
  private pendingAction: PendingAction | null = null;
  private wasLocalMoving = false;
  private moveEmitTimer = 0;
  private localSelfOverrideTimer = 0;

  // Drag/Swipe Camera Look-Around (distinguished cleanly from Click-to-Walk)
  private lookYawOffset = 0;
  private lookPitchOffset = 0;
  private activeDragPointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragLastX = 0;
  private dragLastY = 0;
  private dragMoved = false;

  // Real-Time Multiplayer Sync State
  private networkMode = false;
  private networkBridge: MultiplayerBridgeCallbacks | null = null;
  private myPlayerId: string | null = null;

  // Lifecycle
  private frameId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;

  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(container: HTMLElement, callbacks: TeamEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.audio = new ArcadeAudio();
    this.isSoftwareGl = detectSoftwareWebGL();
    this.prefersReducedMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & Horizon-matched Midnight Indigo Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090f24);
    this.fog = new THREE.FogExp2(0x090f24, 0.0135);
    this.scene.fog = this.fog;

    // Studio environment reflection map via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.54;
    pmrem.dispose();

    // Elevated diorama camera cleanly framing the Metabriz IT neon sign AND all 7 face-to-face coworkers
    const aspect = width / height;
    const initFov = aspect < 0.85 ? 58 : aspect < 1.2 ? 48 : 42;
    this.camera = new THREE.PerspectiveCamera(initFov, aspect, 0.2, 120);
    this.camera.position.set(0.75, 11.9, 17.8);
    _camLookCurrent.set(0.45, 1.75, -1.0);
    this.camera.lookAt(_camLookCurrent);

    // Balanced Warm/Cool 3-Point Office Lighting Rig (lights front of top-row faces cleanly!)
    this.hemiLight = new THREE.HemisphereLight(0x7aa2ff, 0x2a1d14, 1.02);
    this.hemiLight.position.set(0, 22, 0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffe4c2, 1.72);
    this.keyLight.position.set(-5.5, 15.5, 13.5);
    this.keyLight.target.position.set(0, 0, -1);
    this.scene.add(this.keyLight.target);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      const d = 14.5;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.camera.near = 2;
      this.keyLight.shadow.camera.far = 42;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.keyLight);

    // Cozy golden pendant light over the 3D Tea Corner (Cha Station)
    this.teaLight = new THREE.PointLight(0xffb84d, 16, 14, 1.35);
    this.teaLight.position.set(7.4, 4.4, -0.5);
    this.scene.add(this.teaLight);

    // Subtle cool window backlight from Dhaka skyline
    const winRim = new THREE.DirectionalLight(0x60a5fa, 0.48);
    winRim.position.set(2, 6, -16);
    this.scene.add(winRim);

    // Procedural Textures & Live Player Dual-Monitor CanvasTextures
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createTexturePack(maxAniso);
    this.playerMonitors = createPlayerMonitorPack(maxAniso);

    // Build Night Office Room & Dynamic Dusk-to-Dawn Dhaka Skyline
    this.room = buildTeamOfficeRoom(this.textures, maxAniso);
    this.scene.add(this.room.group);

    // Build Cozy 3D Tea Corner (Cha Station)
    this.teaCorner = buildTeaCorner(this.textures, maxAniso, this.room.extraTextures);
    this.scene.add(this.teaCorner.group);
    this.hitboxes.push(this.teaCorner.hitbox);

    // Build Patrolling 3D Team Lead ("টিম লিড / বস") walking the center walkway rug
    this.teamLead = buildTeamLeadCharacter();
    this.teamLead.root.position.set(this.teamLeadX, 0, -0.95);
    this.teamLead.root.rotation.y = this.teamLeadYaw;
    this.scene.add(this.teamLead.root);

    // Build Surprise 3D CEO / Boss Character ("বস আসছে!")
    this.ceoBoss = buildCeoBossCharacter();
    this.ceoBoss.root.position.set(-9.15, 0, -0.8);
    this.scene.add(this.ceoBoss.root);

    // Build 3:00 AM Kacchi Biryani & Singara Delivery Guy waiting at the entrance door
    this.deliveryGuy = buildDeliveryGuyCharacter();
    this.deliveryGuy.root.position.set(DOOR_WORLD_POS.x - 0.35, 0, DOOR_WORLD_POS.z);
    this.deliveryGuy.root.rotation.y = -Math.PI / 2; // Facing +X into the office
    this.scene.add(this.deliveryGuy.root);

    // Register clickable door, delivery guy & shelf Lofi radio hitboxes
    this.hitboxes.push(
      this.room.lofiRadio.hitMesh,
      this.deliveryGuy.hitMesh,
      this.room.doorHitMesh,
    );

    // Click-to-Walk Target Ring on office floor
    this.walkMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.44, 24),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    this.walkMarker.rotation.x = -Math.PI / 2;
    this.walkMarker.position.y = 0.052;
    this.walkMarker.visible = false;
    this.scene.add(this.walkMarker);

    // Build 7 Distinct Face-to-Face 3D Cartoon Coworkers & Desks
    COWORKER_PROFILES.forEach((profile, i) => {
      const desk = buildCoworkerDeskStation(profile, this.textures);
      this.scene.add(desk.group);
      this.hitboxes.push(desk.deskHitbox);

      const rig = buildCoworkerCharacter(profile, this.textures);
      const seat = getSeatWorldCoords(profile);
      rig.root.position.set(seat.x, 0, seat.z);
      rig.root.rotation.y = seat.yaw;
      this.scene.add(rig.root);
      this.hitboxes.push(rig.charHitbox);

      this.actors.push({
        profile,
        desk,
        rig,
        state: 'working',
        energy: 68 + ((i * 11) % 28),
        drowsyTimer: 0,
        alertRecoverTimer: 0,
        leadTimer: 3.5 + i * 0.9,
        leadPingShowTimer: 0,
        brewTimer: 0,
        brewPourSoundPlayed: false,
        teaBoostLeft: 0,
        cheered: false,
        cheerCooldown: 0,
        jumpBounce: 0,
        wakeAnimTimer: 0,
        knockAnimTimer: 0,
        knockShake: 0,
        seatBlend: 1,
        walkCycle: i * 1.1,
        blinkTimer: 1.5 + i * 0.7,
        blinkLeft: 0,
        scanPhase: i * 1.37,
        waypoints: [],
        waypointIndex: 0,
        teaSlot: 0,
        facingY: seat.yaw,
        posX: seat.x,
        posZ: seat.z,
        netTargetX: seat.x,
        netTargetZ: seat.z,
        netTargetYaw: seat.yaw,
        netMoving: false,
        ownerPlayerId: null,
        ownerName: null,
        lastMonitorMode: 'normal',
      });
    });

    this.refreshPlayerRings();

    // Pooled InstancedMesh Particle Burst System
    const pGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_POOL);
    this.particleMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(PARTICLE_POOL * 3),
      3,
    );
    this.particleMesh.frustumCulled = false;
    _dummy.scale.setScalar(0);
    _dummy.updateMatrix();
    for (let i = 0; i < PARTICLE_POOL; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        scale: 0,
        life: 0,
        maxLife: 0.6,
      });
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Rising Steam Puffs at the Tea Corner
    for (let i = 0; i < 14; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.textures.steamPuff,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );
      this.scene.add(sp);
      const isBrewBoost = i >= 8;
      this.steamPuffs.push({
        sprite: sp,
        originIdx: isBrewBoost ? 1 : i % this.teaCorner.steamOrigins.length,
        age: (i / 14) * 1.9,
        life: isBrewBoost ? 1.15 + Math.random() * 0.4 : 1.7 + Math.random() * 0.5,
        driftX: (Math.random() - 0.5) * 0.28,
        driftZ: (Math.random() - 0.5) * 0.24,
        isBrewBoost,
      });
    }

    // Unified Pointer Input (Mouse & Touch: Drag to look around, tap/click to interact or walk)
    this.boundPointerDown = (e: PointerEvent) => this.handlePointerDown(e);
    this.boundPointerMove = (e: PointerEvent) => this.handlePointerMove(e);
    this.boundPointerUp = (e: PointerEvent) => this.handlePointerUp(e);
    this.renderer.domElement.addEventListener('pointerdown', this.boundPointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    window.addEventListener('pointercancel', this.boundPointerUp);

    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      this.callbacks.onContextLost();
    };
    this.boundContextRestored = () => {
      this.callbacks.onContextRestored();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost, false);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.boundContextRestored,
      false,
    );

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastFrameTs = performance.now();
    this.emitHUD(true);
    this.tick();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.85 ? 58 : aspect < 1.2 ? 48 : 42;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  }

  private refreshPlayerRings(): void {
    for (const a of this.actors) {
      const isSelf = this.myCoworkerId === a.profile.id;
      const isRemote = this.networkMode && Boolean(a.ownerPlayerId) && !isSelf;
      a.rig.playerRing.visible = isSelf || isRemote;
      if (isSelf || isRemote) {
        const mat = a.rig.playerRing.material as THREE.MeshBasicMaterial;
        mat.color.setHex(isSelf ? 0x38bdf8 : 0x34d399);
      }
    }
  }

  // ---- Public Controls ----

  public previewSelectedCoworker(id: number): void {
    if (id < 0 || id >= this.actors.length) return;
    this.selectedCoworkerId = id;
    if (!this.networkMode) {
      this.myCoworkerId = id;
      this.refreshPlayerRings();
      const target = this.actors[id];
      if (target && this.phase === 'title') {
        target.jumpBounce = 0.28;
      }
    }
  }

  public startGame(selectedId?: number): void {
    this.audio.unlock();
    if (typeof selectedId === 'number' && selectedId >= 0 && selectedId < this.actors.length) {
      this.selectedCoworkerId = selectedId;
    }
    this.networkMode = false;
    this.myCoworkerId = this.selectedCoworkerId;
    this.phase = 'playing';
    this.cameraPreset = 'desk_pov';
    this.lookYawOffset = 0;
    this.lookPitchOffset = 0;
    this.activeDragPointerId = null;
    this.dragMoved = false;
    this.score = 0;
    this.leads = 0;
    this.myLeads = 0;
    this.salaryTk = 1000;
    this.finesCount = 0;
    this.finesTotalTk = 0;
    this.tasksCompleted = 0;
    this.tasksFailed = 0;
    this.activeTask = null;
    this.nextTaskIn = 3.6;
    this.lastTaskFlash = null;
    this.sleepChoiceOpen = false;
    this.sleepChoiceCooldown = 0;
    this.napDangerLevel = 0;
    this.napCatchAccum = 0;
    this.fineAlertBanner = null;
    this.fineBannerTimer = 0;
    this.teamLeadX = -4.2;
    this.teamLeadDir = 1;
    this.teamLeadYaw = -Math.PI / 2;
    this.teamLeadPauseTimer = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.morale = 100;
    this.elapsedSec = 0;
    this.shiftCompleted = false;
    this.celebrationTimer = 0;
    this.teasBrewed = 0;
    this.deskKnocks = 0;
    this.alertsFixed = 0;
    this.cheersGiven = 0;
    this.guaranteedFirstTeaDone = false;
    this.luckEvent = 'normal';
    this.luckEventTimeLeft = 0;
    this.nextLuckEventIn = 21;
    this.nextAlertIn = 12.5;
    this.shakeTrauma = 0;
    this.clickWalkPath = [];
    this.pendingAction = null;
    this.walkMarker.visible = false;
    this.walkMarkerLife = 0;
    this.moveInputX = 0;
    this.moveInputZ = 0;
    this.wasLocalMoving = false;
    this.skyPhaseLabel = 'সন্ধ্যার আকাশ';

    // Reset CEO Boss & 3:00 AM Biryani Delivery schedules
    // 1:30 AM = 97.5s, 3:00 AM = 120s, 3:30 AM = 127.5s
    this.bossPhase = 'none';
    this.bossX = -9.15;
    this.bossZ = -0.8;
    this.bossYaw = -Math.PI / 2;
    this.bossTimer = 0;
    this.bossNextTriggerSec = 97.5 + Math.random() * 11; // ~1:30 AM – 2:15 AM (cleanly before 3 AM Biryani!)
    this.bossWaypointIdx = 0;
    this.bossScoldedIds.clear();
    this.bossScoldAnimTimer = 0;
    this.bossAlertBanner = null;
    this.bossBannerTimer = 0;
    this.bossCaughtCount = 0;
    this.bossFineTotalTk = 0;
    this.ceoBoss.root.visible = false;

    this.deliveryActive = false;
    this.deliveryCollected = false;
    this.deliveryTimeLeft = 0;
    this.deliveryNextTriggerSec = 119; // ~3:00 AM
    this.deliveryBanner = null;
    this.deliveryBannerTimer = 0;
    this.deliveryGuy.root.visible = false;
    this.deliveryGuy.foodTray.visible = true;
    this.doorOpenAngle = 0;

    const initialEnergies = [44, 78, 36, 86, 62, 54, 92];
    this.actors.forEach((a, i) => {
      const seat = getSeatWorldCoords(a.profile);
      const isPlayer = a.profile.id === this.myCoworkerId;
      a.state = 'working';
      // Start player at 62% energy so players experience the fun sleep-vs-tea decision smoothly during the shift!
      a.energy = isPlayer ? 62 : (initialEnergies[i] ?? 74);
      a.drowsyTimer = 0;
      a.alertRecoverTimer = 0;
      a.leadTimer = isPlayer ? 4.4 : 3.8 + i * 0.95;
      a.leadPingShowTimer = 0;
      a.brewTimer = 0;
      a.brewPourSoundPlayed = false;
      a.teaBoostLeft = 0;
      a.cheered = false;
      a.cheerCooldown = 0;
      a.jumpBounce = isPlayer ? 0.22 : 0.16;
      a.wakeAnimTimer = 0;
      a.knockAnimTimer = 0;
      a.knockShake = 0;
      a.seatBlend = 1;
      a.waypoints = [];
      a.waypointIndex = 0;
      a.facingY = seat.yaw;
      a.posX = seat.x;
      a.posZ = seat.z;
      a.netMoving = false;
      a.ownerPlayerId = null;
      a.ownerName = null;
      a.rig.root.position.set(seat.x, 0, seat.z);
      a.rig.root.rotation.y = seat.yaw;
      a.rig.headGroup.visible = true;
      a.rig.heldMug.visible = false;
      a.rig.boostHalo.visible = false;
      a.desk.deskMug.visible = false;
      a.desk.boostRing.visible = false;
      a.desk.lockAlert.visible = false;
      a.desk.warnAlert.visible = false;
      a.desk.hammerAlert.visible = false;
      a.desk.leadPing.visible = false;
      a.desk.chairGroup.position.z = a.desk.chairRestZ;
      a.desk.chairGroup.rotation.y = 0;
      a.desk.sleepSprites.forEach((s) => {
        s.visible = false;
      });
      a.lastMonitorMode = isPlayer ? 'normal' : 'self_live';
      this.applyDeskMonitor(a, 'normal');
    });

    this.redrawPlayerMonitors(true);
    this.refreshPlayerRings();
    this.audio.playLeadPing(2);
    const me = this.actors[this.myCoworkerId];
    this.pushBubble(
      me.profile.name,
      'নাইট শিফট শুরু! সন্ধ্যা ৭:০০ থেকে ভোর ৫:০০!',
      'good',
      0,
      3.1,
      -2.0,
    );
    this.emitHUD(true);
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.cameraPreset = 'overview';
    this.luckEvent = 'normal';
    this.elapsedSec = 0;
    this.activeTask = null;
    this.lastTaskFlash = null;
    this.sleepChoiceOpen = false;
    this.fineAlertBanner = null;
    this.fineBannerTimer = 0;
    this.napDangerLevel = 0;
    this.lookYawOffset = 0;
    this.lookPitchOffset = 0;
    this.activeDragPointerId = null;
    this.titleDemoTimer = 1.4;
    this.clickWalkPath = [];
    this.pendingAction = null;
    this.walkMarker.visible = false;
    this.myCoworkerId = this.selectedCoworkerId;
    this.bossPhase = 'none';
    this.bossAlertBanner = null;
    this.bossBannerTimer = 0;
    this.ceoBoss.root.visible = false;
    this.deliveryActive = false;
    this.deliveryBanner = null;
    this.deliveryBannerTimer = 0;
    this.deliveryGuy.root.visible = false;
    this.doorOpenAngle = 0;

    this.actors.forEach((a) => {
      const seat = getSeatWorldCoords(a.profile);
      a.state = 'working';
      a.energy = 80;
      a.teaBoostLeft = 0;
      a.wakeAnimTimer = 0;
      a.knockAnimTimer = 0;
      a.seatBlend = 1;
      a.posX = seat.x;
      a.posZ = seat.z;
      a.facingY = seat.yaw;
      a.netMoving = false;
      a.waypoints = [];
      a.rig.root.position.set(seat.x, 0, seat.z);
      a.rig.root.rotation.y = seat.yaw;
      a.rig.headGroup.visible = true;
      a.rig.heldMug.visible = false;
      a.rig.boostHalo.visible = false;
      a.desk.deskMug.visible = false;
      a.desk.boostRing.visible = false;
      a.desk.lockAlert.visible = false;
      a.desk.warnAlert.visible = false;
      a.desk.hammerAlert.visible = false;
      a.desk.leadPing.visible = false;
      a.desk.sleepSprites.forEach((s) => {
        s.visible = false;
      });
      a.lastMonitorMode = 'self_live';
      this.applyDeskMonitor(a, 'normal');
    });
    this.refreshPlayerRings();
    this.emitHUD(true);
  }

  public togglePause(): void {
    if (this.networkMode) return;
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.emitHUD(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastFrameTs = performance.now();
      this.emitHUD(true);
    }
  }

  public setCameraPreset(preset: TeamCameraPreset): void {
    this.cameraPreset = preset;
    if (preset === 'desk_pov') {
      this.lookYawOffset = 0;
      this.lookPitchOffset = 0;
    }
  }

  /** Complete the active USA Facebook Marketplace task shown on the player's 3D monitor (+10 / +20 leads) */
  public completeActiveTask(): void {
    if (this.phase !== 'playing' || !this.activeTask) return;
    const self = this.getSelfActor();
    if (!self || isAlertState(self.state) || self.state === 'napping' || self.state === 'asleep') {
      return;
    }
    this.audio.unlock();
    const task = this.activeTask;
    this.activeTask = null;
    this.nextTaskIn = 6.2 + Math.random() * 3.4;
    this.tasksCompleted += 1;

    this.lastTaskFlash = {
      text: `+${toBnDigits(task.rewardLeads)} লিড! +৳${toBnDigits(task.rewardTk)}`,
      tone: 'good',
      timer: 2.3,
    };
    this.audio.playLeadPing(5);
    this.spawnBurst(self.profile.deskX, 1.65, self.profile.deskZ, 0x10b981, 16);

    if (this.networkMode) {
      this.networkBridge?.onTaskComplete();
    } else {
      this.leads += task.rewardLeads;
      this.myLeads += task.rewardLeads;
      this.salaryTk += task.rewardTk;
      this.score += task.rewardLeads * 10;
      this.streak += 1;
      if (this.streak > this.bestStreak) this.bestStreak = this.streak;
      this.morale = Math.min(100, this.morale + 5);
      self.jumpBounce = 0.24;
      if (this.tasksCompleted % 3 === 0) {
        this.pushBubble(
          self.profile.name,
          pickRandom(TEAM_DIALOGUES.leadBurst),
          'good',
          self.profile.deskX,
          2.6,
          self.profile.deskZ,
        );
      }
    }
    this.redrawPlayerMonitors(true);
    this.emitHUD(true);
  }

  /** Recover player's own disabled / locked / suspended USA FB account with a backup ID */
  public recoverOwnAccount(): void {
    if (this.phase !== 'playing') return;
    const self = this.getSelfActor();
    if (!self || !isAlertState(self.state)) return;
    this.audio.unlock();
    if (this.networkMode) {
      this.networkBridge?.onCoworkerClick(self.profile.id);
      return;
    }
    this.handleActorClickSolo(self);
    this.redrawPlayerMonitors(true);
  }

  /** Player chooses "😴 লুকিয়ে ঘুমাবো" from the sleep choice card (Risk: 200 Tk fine!) */
  public chooseSecretNap(): void {
    if (this.phase !== 'playing') return;
    const self = this.getSelfActor();
    if (!self) return;
    this.audio.unlock();
    this.sleepChoiceOpen = false;
    this.activeTask = null;
    this.nextTaskIn = Math.max(this.nextTaskIn, 5.5);
    this.napCatchAccum = 0;
    this.napDangerLevel = 0;

    if (this.networkMode) {
      this.networkBridge?.onNapStart();
    } else {
      const seat = getSeatWorldCoords(self.profile);
      self.posX = seat.x;
      self.posZ = seat.z;
      self.facingY = seat.yaw;
      self.state = 'napping';
    }
    this.redrawPlayerMonitors(true);
    this.emitHUD(true);
  }

  /** Player chooses "☕ চা বানিয়ে খাবো" from the sleep choice card (Safe, 2x Tea Boost!) */
  public chooseMakeTea(): void {
    this.sleepChoiceOpen = false;
    this.sleepChoiceCooldown = 14;
    this.sendSelfToTea();
  }

  /** Safely stop secret napping before Team Lead / coworkers catch you! */
  public stopSecretNap(): void {
    if (this.phase !== 'playing') return;
    const self = this.getSelfActor();
    if (!self || self.state !== 'napping') return;
    this.audio.unlock();
    this.napCatchAccum = 0;
    this.napDangerLevel = 0;
    this.sleepChoiceCooldown = 10;
    if (this.networkMode) {
      this.networkBridge?.onNapStop();
    } else {
      self.state = 'working';
      self.jumpBounce = 0.25;
      self.desk.sleepSprites.forEach((s) => {
        s.visible = false;
      });
    }
    this.redrawPlayerMonitors(true);
    this.emitHUD(true);
  }

  public dismissSleepChoice(): void {
    this.sleepChoiceOpen = false;
    this.sleepChoiceCooldown = 14;
    this.emitHUD(true);
  }

  /** Stand up smoothly from your own desk into roaming walk mode (super handy from Seated Desk POV & mobile) */
  public standUpFromDesk(): void {
    if (this.phase !== 'playing') return;
    const self = this.getSelfActor();
    if (!self) return;
    if (self.state === 'napping') {
      this.stopSecretNap();
    }
    if (self.state !== 'working' && self.state !== 'drowsy') return;
    this.audio.unlock();
    const stepZ = self.profile.row === 'back' ? self.profile.deskZ - 1.75 : self.profile.deskZ + 1.75;
    self.state = 'roaming';
    this.startClickWalk(self.profile.deskX, stepZ, null, false);
    this.emitHUD(true);
  }

  public toggleMute(): boolean {
    const next = this.audio.toggleMute();
    this.emitHUD(true);
    return next;
  }

  public toggleLofi(): boolean {
    const playing = this.audio.toggleLofi();
    this.pushPopup(
      playing ? '🎵 লো-ফাই চালু' : 'লো-ফাই বন্ধ',
      playing ? '#22d3ee' : '#94a3b8',
      -8.5,
      3.1,
      -5.05,
    );
    this.emitHUD(true);
    return playing;
  }

  public interactDelivery(): void {
    if (this.phase !== 'playing' || !this.deliveryActive || this.deliveryCollected) return;
    this.audio.unlock();
    const self = this.getSelfActor();
    if (!self) return;
    if (self.state === 'napping') this.stopSecretNap();
    const dist = Math.hypot(self.posX - DOOR_WORLD_POS.x, self.posZ - DOOR_WORLD_POS.z);
    if (dist <= 3.15) {
      this.executeCollectDelivery();
    } else {
      this.startClickWalk(
        DOOR_WORLD_POS.x + 0.55,
        DOOR_WORLD_POS.z,
        { kind: 'collect_delivery' },
        true,
      );
      this.pushPopup('দরজায় যাচ্ছেন...', '#fbbf24', self.posX, 2.35, self.posZ);
    }
  }

  private executeCollectDelivery(): void {
    if (!this.deliveryActive || this.deliveryCollected) return;
    if (this.networkMode) {
      this.networkBridge?.onCollectDelivery();
      return;
    }
    this.deliveryCollected = true;
    this.deliveryActive = false;
    this.deliveryTimeLeft = 0;
    this.deliveryGuy.foodTray.visible = false;
    this.deliveryGuy.root.visible = false;
    this.deliveryBanner = 'বিরিয়ানি রিসিভড! সবার এনার্জি ১০০% পূর্ণ!';
    this.deliveryBannerTimer = 4.2;

    // Refill 100% energy for ALL 7 coworkers in the office!
    this.actors.forEach((a) => {
      a.energy = 100;
      a.drowsyTimer = 0;
      if (a.state === 'asleep' || a.state === 'drowsy') {
        a.state = 'working';
        a.wakeAnimTimer = 0.8;
        a.desk.sleepSprites.forEach((s) => {
          s.visible = false;
        });
        this.applyDeskMonitor(a, 'normal');
      }
      a.jumpBounce = 0.45;
    });
    this.sleepChoiceOpen = false;
    this.morale = Math.min(100, this.morale + 18);
    this.score += 120;
    this.audio.playBiryaniFeast();
    this.spawnBurst(DOOR_WORLD_POS.x, 1.7, DOOR_WORLD_POS.z, 0xfbbf24, 24);
    this.spawnBurst(DOOR_WORLD_POS.x, 1.9, DOOR_WORLD_POS.z, 0x34d399, 18);

    const self = this.getSelfActor();
    this.pushPopup('১০০% এনার্জি! +১২০', '#34d399', DOOR_WORLD_POS.x + 0.4, 2.5, DOOR_WORLD_POS.z);
    this.pushBubble(
      self?.profile.name ?? 'টিম',
      TEAM_DIALOGUES.deliveryThanks[0],
      'good',
      self ? self.posX : DOOR_WORLD_POS.x + 0.8,
      2.65,
      self ? self.posZ : DOOR_WORLD_POS.z,
    );
    this.redrawPlayerMonitors(true);
    this.emitHUD(true);
  }

  public setNetworkMode(
    enabled: boolean,
    myPlayerId: string | null = null,
    bridge: MultiplayerBridgeCallbacks | null = null,
  ): void {
    this.networkMode = enabled;
    this.myPlayerId = myPlayerId;
    this.networkBridge = bridge;
    this.moveInputX = 0;
    this.moveInputZ = 0;
    this.clickWalkPath = [];
    this.pendingAction = null;
    this.walkMarker.visible = false;
    this.wasLocalMoving = false;
    this.localSelfOverrideTimer = 0;

    if (!enabled) {
      this.myCoworkerId = this.selectedCoworkerId;
      for (const a of this.actors) {
        a.ownerPlayerId = null;
        a.ownerName = null;
        a.netMoving = false;
      }
      this.returnToTitle();
    } else {
      this.emitHUD(true);
    }
  }

  /** Set continuous WASD / Arrow / Mobile Touch Joystick movement vector for YOUR character */
  public setMoveInput(dx: number, dz: number): void {
    this.moveInputX = dx;
    this.moveInputZ = dz;
    if (Math.hypot(dx, dz) > 0.12) {
      // Manual input overrides any click-to-walk target immediately
      this.clickWalkPath = [];
      this.pendingAction = null;
      this.walkMarker.visible = false;

      // Pressing movement snaps your own character awake / stops secret nap immediately!
      if (this.phase === 'playing' && this.myCoworkerId !== null) {
        const self = this.actors[this.myCoworkerId];
        if (self && self.state === 'napping') {
          this.stopSecretNap();
        } else if (!this.networkMode && self && self.state === 'asleep') {
          self.state = 'working';
          self.energy = Math.max(self.energy, 30);
          self.wakeAnimTimer = 0.7;
          self.desk.sleepSprites.forEach((s) => {
            s.visible = false;
          });
          this.applyDeskMonitor(self, this.currentLuckMonitorMode());
        }
      }
    }
  }

  public applyNetworkSnapshot(snap: NetRoomSnapshot): void {
    if (!this.networkMode) return;

    const prevPhase = this.phase;
    this.phase =
      snap.phase === 'lobby' ? 'title' : snap.phase === 'gameover' ? 'gameover' : 'playing';
    this.score = snap.teamScore;
    this.leads = snap.teamLeads;
    this.streak = snap.streak;
    this.bestStreak = snap.bestStreak;
    this.morale = snap.morale;
    this.elapsedSec = snap.elapsedSec;
    this.shiftCompleted = snap.shiftCompleted;
    this.celebrationTimer = snap.celebrationActive ? 1.2 : 0;
    this.luckEvent = snap.luckEvent;
    this.luckEventTimeLeft = snap.luckEventTimeLeft;
    this.teasBrewed = snap.teasBrewed;
    this.deskKnocks = snap.deskKnocks;
    this.alertsFixed = snap.alertsFixed;
    this.cheersGiven = snap.cheersGiven;

    this.teamLeadNetX = snap.teamLeadX;
    this.teamLeadNetYaw = snap.teamLeadYaw;

    // Sync authoritative Boss patrol & 3:00 AM Biryani Delivery state
    this.bossPhase = snap.bossPhase ?? 'none';
    this.bossNetX = snap.bossX ?? -9.15;
    this.bossNetZ = snap.bossZ ?? -0.8;
    this.bossNetYaw = snap.bossYaw ?? -Math.PI / 2;
    this.bossTimer = snap.bossTimeLeft ?? 0;
    if (this.bossPhase === 'none') {
      this.ceoBoss.root.visible = false;
      if (this.bossBannerTimer <= 0) this.bossAlertBanner = null;
    } else if (this.bossPhase === 'warning' || this.bossPhase === 'patrolling') {
      if (this.bossBannerTimer <= 0) {
        this.bossAlertBanner = TEAM_DIALOGUES.bossWarning[0];
      }
    }

    this.deliveryActive = Boolean(snap.deliveryActive);
    this.deliveryTimeLeft = snap.deliveryTimeLeft ?? 0;
    this.deliveryCollected = Boolean(snap.deliveryCollected);
    this.deliveryGuy.root.visible = this.deliveryActive && !this.deliveryCollected;
    this.deliveryGuy.foodTray.visible = this.deliveryActive && !this.deliveryCollected;
    if (this.deliveryActive && !this.deliveryCollected && this.deliveryBannerTimer <= 0) {
      this.deliveryBanner = TEAM_DIALOGUES.deliveryArrived[0];
    } else if (!this.deliveryActive && this.deliveryBannerTimer <= 0) {
      this.deliveryBanner = null;
    }

    const me = snap.players.find((p) => p.id === this.myPlayerId);
    this.myCoworkerId = me ? me.coworkerId : null;
    if (me) {
      this.myLeads = me.leads;
      this.salaryTk = me.salaryTk;
      this.finesCount = me.finesCount;
      this.finesTotalTk = Math.max(this.finesTotalTk, me.finesCount * 200);
    }

    const justStarted = prevPhase !== 'playing' && this.phase === 'playing';
    if (justStarted) {
      this.cameraPreset = 'desk_pov';
      this.lookYawOffset = 0;
      this.lookPitchOffset = 0;
      this.activeTask = null;
      this.nextTaskIn = 4.2;
      this.lastTaskFlash = null;
      this.sleepChoiceOpen = false;
      this.sleepChoiceCooldown = 0;
      this.fineAlertBanner = null;
      this.fineBannerTimer = 0;
      this.tasksCompleted = 0;
      this.tasksFailed = 0;
    }
    const monLuck: 'normal' | 'rush' | 'shadowban' =
      snap.luckEvent === 'hot_rush'
        ? 'rush'
        : snap.luckEvent === 'shadowban'
          ? 'shadowban'
          : 'normal';

    for (const cw of snap.coworkers) {
      const a = this.actors[cw.id];
      if (!a) continue;

      const isSelf = this.myCoworkerId === cw.id;
      const hasLocalWalk =
        this.moveInputX !== 0 || this.moveInputZ !== 0 || this.clickWalkPath.length > 0;
      const canSelfOverride =
        isSelf &&
        this.phase === 'playing' &&
        (this.localSelfOverrideTimer > 0 || hasLocalWalk) &&
        (cw.state === 'working' || cw.state === 'drowsy' || cw.state === 'roaming');

      if (!canSelfOverride) {
        a.state = cw.state;
        a.netTargetX = cw.posX;
        a.netTargetZ = cw.posZ;
        a.netTargetYaw = cw.facingY;
        a.netMoving = cw.moving;
        if (justStarted || snap.phase === 'lobby') {
          a.posX = cw.posX;
          a.posZ = cw.posZ;
          a.facingY = cw.facingY;
          if (isSelf) {
            this.clickWalkPath = [];
            this.pendingAction = null;
          }
        }
      } else if (Math.hypot(cw.posX - a.posX, cw.posZ - a.posZ) > 3.8) {
        a.posX = cw.posX;
        a.posZ = cw.posZ;
      }

      a.energy = cw.energy;
      a.brewTimer = cw.brewProgress * BREW_DURATION;
      a.teaBoostLeft = cw.teaBoostLeft;
      a.cheered = cw.cheered;
      a.ownerPlayerId = cw.ownerPlayerId;
      a.ownerName = cw.ownerName;

      a.desk.lockAlert.visible = cw.state === 'alert_locked';
      a.desk.warnAlert.visible = cw.state === 'alert_suspended';
      a.desk.hammerAlert.visible = cw.state === 'alert_disabled';
      a.desk.leadPing.visible = cw.leadPingActive && cw.state === 'working';
      a.leadPingShowTimer = cw.leadPingActive ? 2 : 0;

      if (cw.state !== 'asleep') {
        a.desk.sleepSprites.forEach((s) => {
          s.visible = false;
        });
      }

      if (cw.state === 'asleep') {
        this.applyDeskMonitor(a, 'sleep');
      } else if (isAlertState(cw.state)) {
        this.applyDeskMonitor(a, 'shadowban');
      } else {
        this.applyDeskMonitor(a, monLuck);
      }
    }

    this.refreshPlayerRings();

    if (justStarted) {
      this.audio.unlock();
      this.audio.playLeadPing(2);
    }

    this.emitHUD(true);
  }

  public applyNetworkFx(fx: NetFxEvent): void {
    const actor = typeof fx.coworkerId === 'number' ? this.actors[fx.coworkerId] : undefined;
    const knocker =
      typeof fx.actorCoworkerId === 'number' ? this.actors[fx.actorCoworkerId] : undefined;

    switch (fx.kind) {
      case 'knock':
        this.audio.playDeskKnock();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.32);
        this.spawnBurst(fx.x, 1.35, fx.z, 0x38bdf8, 18);
        if (actor) {
          actor.knockShake = 0.5;
          actor.wakeAnimTimer = 1.3;
          actor.jumpBounce = 0.55;
        }
        if (knocker && actor && knocker.profile.id !== actor.profile.id) {
          knocker.knockAnimTimer = 0.55;
          knocker.facingY = Math.atan2(
            -(actor.profile.deskX - knocker.posX),
            -(actor.profile.deskZ - knocker.posZ),
          );
        }
        break;
      case 'fix_alert':
        this.audio.playAlertFixed();
        this.spawnBurst(fx.x, 1.9, fx.z, 0x34d399, 20);
        if (actor) actor.jumpBounce = 0.45;
        if (knocker) knocker.knockAnimTimer = 0.35;
        break;
      case 'cheer':
        this.audio.playCheer();
        this.spawnBurst(fx.x, 1.85, fx.z, 0xfbbf24, 14);
        if (actor) actor.jumpBounce = 0.34;
        break;
      case 'tea_pour':
        this.audio.playTeaPour();
        break;
      case 'tea_ready':
        this.audio.playTeaReady();
        this.spawnBurst(
          this.teaCorner.pourOrigin.x,
          1.85,
          this.teaCorner.pourOrigin.z,
          0xfbbf24,
          18,
        );
        if (actor) actor.jumpBounce = 0.42;
        break;
      case 'tea_boost':
        this.spawnBurst(fx.x, 1.45, fx.z, 0xfbbf24, 14);
        if (actor) actor.jumpBounce = 0.32;
        break;
      case 'lead_ping':
        this.audio.playLeadPing(actor && actor.teaBoostLeft > 0 ? 6 : 1);
        if (actor) actor.jumpBounce = 0.16;
        break;
      case 'quick_reply':
        this.audio.playLeadPing(this.streak + 2);
        this.spawnBurst(fx.x, 1.9, fx.z, 0x10b981, 14);
        if (actor) actor.jumpBounce = 0.3;
        break;
      case 'sleep_fall':
        this.audio.playGhostHit();
        break;
      case 'alert_pop':
        this.audio.playAlertPop();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.16);
        break;
      case 'luck_rush':
        this.audio.playLuckEvent('hot_rush');
        break;
      case 'luck_shadowban':
        this.audio.playLuckEvent('shadowban');
        break;
      case 'shift_victory':
        this.audio.playShiftVictory();
        this.spawnBurst(0, 3.0, -1.0, 0xfbbf24, 28);
        this.spawnBurst(4.5, 2.8, -1.0, 0x34d399, 20);
        break;
      case 'fine_caught':
        this.audio.playFineAlarm();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.62);
        this.spawnBurst(fx.x, 1.85, fx.z, 0xf43f5e, 24);
        if (actor) {
          actor.wakeAnimTimer = 1.3;
          actor.jumpBounce = 0.6;
        }
        if (fx.coworkerId === this.myCoworkerId) {
          this.fineAlertBanner = 'ধরা খাইছেন! ঘুমানোর জন্য ২০০ টাকা ফাইন!';
          this.fineBannerTimer = 4.8;
          this.napCatchAccum = 0;
          this.napDangerLevel = 0;
          this.sleepChoiceCooldown = 12;
        }
        break;
      case 'task_complete':
        this.audio.playLeadPing(5);
        this.spawnBurst(fx.x, 1.85, fx.z, 0x10b981, 16);
        if (actor) actor.jumpBounce = 0.25;
        break;
      case 'task_fail':
        this.audio.playAlertPop();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.22);
        break;
      case 'boss_warning':
        this.audio.playBossAlert();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.35);
        this.bossAlertBanner = TEAM_DIALOGUES.bossWarning[0];
        this.bossBannerTimer = 4.5;
        this.bossX = -9.15;
        this.bossZ = -0.8;
        break;
      case 'boss_scold':
        this.audio.playBossScold();
        this.bossScoldAnimTimer = 1.4;
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.72);
        this.spawnBurst(fx.x, 1.95, fx.z, 0xef4444, 26);
        if (actor) {
          actor.wakeAnimTimer = 1.3;
          actor.jumpBounce = 0.62;
        }
        if (fx.coworkerId === this.myCoworkerId) {
          this.bossCaughtCount += 1;
          this.bossFineTotalTk += 500;
          this.finesTotalTk += 500;
          this.bossAlertBanner = 'বস ধরে ফেলেছেন! শিফট বোনাস থেকে ৫০০ টাকা কাটা গেছে!';
          this.bossBannerTimer = 5.0;
        }
        break;
      case 'boss_leave':
        this.bossAlertBanner = null;
        this.bossBannerTimer = 0;
        break;
      case 'delivery_arrive':
        this.audio.playDeliveryBell();
        this.deliveryBanner = TEAM_DIALOGUES.deliveryArrived[0];
        this.deliveryBannerTimer = 0;
        this.spawnBurst(DOOR_WORLD_POS.x, 1.8, DOOR_WORLD_POS.z, 0xfbbf24, 16);
        break;
      case 'delivery_collect':
        this.audio.playBiryaniFeast();
        this.spawnBurst(DOOR_WORLD_POS.x, 1.8, DOOR_WORLD_POS.z, 0xfbbf24, 24);
        this.spawnBurst(DOOR_WORLD_POS.x, 1.9, DOOR_WORLD_POS.z, 0x34d399, 18);
        this.deliveryBanner = 'বিরিয়ানি রিসিভড! সবার এনার্জি ১০০% পূর্ণ!';
        this.deliveryBannerTimer = 4.2;
        this.sleepChoiceOpen = false;
        this.actors.forEach((a) => {
          a.jumpBounce = 0.45;
        });
        break;
      case 'gameover':
        this.audio.playGameOver();
        break;
    }

    if (fx.popupText && fx.kind !== 'lead_ping') {
      this.pushPopup(fx.popupText, fx.popupColor ?? '#fde047', fx.x, fx.y, fx.z);
    }
    if (fx.bubbleText) {
      this.pushBubble(
        fx.bubbleSpeaker ?? 'Metabriz IT',
        fx.bubbleText,
        fx.bubbleTone ?? 'good',
        fx.x,
        fx.y + 0.35,
        fx.z,
      );
    }
  }

  // ---- Direct Player Interaction & Auto-Walk-to-Target ----

  private getSelfActor(): CoworkerActor | null {
    return this.myCoworkerId !== null ? (this.actors[this.myCoworkerId] ?? null) : null;
  }

  private isNearCoworker(self: CoworkerActor, target: CoworkerActor): boolean {
    if (self.profile.id === target.profile.id) {
      const seat = getSeatWorldCoords(self.profile);
      return Math.hypot(self.posX - seat.x, self.posZ - seat.z) <= 2.35;
    }
    const dDesk = Math.hypot(self.posX - target.profile.deskX, self.posZ - target.profile.deskZ);
    const dBody = Math.hypot(self.posX - target.posX, self.posZ - target.posZ);
    return Math.min(dDesk, dBody) <= INTERACT_RANGE;
  }

  private isNearTeaCorner(self: CoworkerActor): boolean {
    return (
      Math.hypot(
        self.posX - this.teaCorner.standAnchor.x,
        self.posZ - this.teaCorner.standAnchor.z,
      ) <= TEA_RANGE
    );
  }

  private getDeskApproachPoint(target: CoworkerActor): { x: number; z: number } {
    const self = this.getSelfActor();
    // Own desk -> walk straight to your own chair to sit down!
    if (self && self.profile.id === target.profile.id) {
      const seat = getSeatWorldCoords(target.profile);
      return { x: seat.x, z: seat.z };
    }
    // If target is out walking/brewing, walk next to them!
    if (
      target.state === 'walking_to_tea' ||
      target.state === 'brewing_tea' ||
      target.state === 'walking_back'
    ) {
      return {
        x: THREE.MathUtils.clamp(target.posX - 0.9, -7.8, 6.2),
        z: THREE.MathUtils.clamp(target.posZ, -6.0, 5.0),
      };
    }
    // Otherwise stand right across from their face-to-face table in the wide central walkway!
    return {
      x: target.profile.deskX,
      z: target.profile.row === 'back' ? target.profile.deskZ + 1.48 : target.profile.deskZ - 1.48,
    };
  }

  /** Compute a clean collision-free path weaving smoothly through aisles around the 2 desk rows */
  private computeSmartWalkPath(
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number,
  ): THREE.Vector2[] {
    const clampedTo = this.resolveDeskCollision(toX, toZ);
    const tx = clampedTo.x;
    const tz = clampedTo.z;

    // 3 horizontal zones: 0 = rear window aisle (z < -4.2), 1 = central aisle (-4.2..2.3), 2 = front aisle (z > 2.3)
    const zone = (z: number) => (z < -4.2 ? 0 : z > 2.3 ? 2 : 1);
    const zStart = zone(fromZ);
    const zEnd = zone(tz);

    const pts: THREE.Vector2[] = [];
    if (zStart === zEnd) {
      pts.push(new THREE.Vector2(tx, tz));
      return pts;
    }

    let curX = fromX;
    let curZ = fromZ;

    // Step from rear window aisle -> central aisle
    if (zStart === 0) {
      const gx = nearestGapX((curX + tx) * 0.5, BACK_ROW_GAPS);
      pts.push(new THREE.Vector2(curX, -6.15));
      pts.push(new THREE.Vector2(gx, -6.15));
      pts.push(new THREE.Vector2(gx, -2.15));
      curX = gx;
      curZ = -2.15;
    }
    // Step from front aisle -> central aisle
    if (zStart === 2) {
      const gx = nearestGapX((curX + tx) * 0.5, FRONT_ROW_GAPS);
      pts.push(new THREE.Vector2(curX, 4.45));
      pts.push(new THREE.Vector2(gx, 4.45));
      pts.push(new THREE.Vector2(gx, 0.35));
      curX = gx;
      curZ = 0.35;
    }

    // Enter target zone if not central aisle
    if (zEnd === 0 && curZ > -4.2) {
      const gx = nearestGapX(tx, BACK_ROW_GAPS);
      pts.push(new THREE.Vector2(gx, -2.15));
      pts.push(new THREE.Vector2(gx, -6.15));
      pts.push(new THREE.Vector2(tx, -6.15));
    } else if (zEnd === 2 && curZ < 2.3) {
      const gx = nearestGapX(tx, FRONT_ROW_GAPS);
      pts.push(new THREE.Vector2(gx, 0.35));
      pts.push(new THREE.Vector2(gx, 4.45));
      pts.push(new THREE.Vector2(tx, 4.45));
    }

    pts.push(new THREE.Vector2(tx, tz));
    return pts;
  }

  private startClickWalk(
    tx: number,
    tz: number,
    action: PendingAction | null = null,
    showMarker = true,
  ): void {
    const self = this.getSelfActor();
    if (!self) return;
    if (
      self.state === 'brewing_tea' ||
      self.state === 'walking_to_tea' ||
      self.state === 'walking_back'
    ) {
      return;
    }
    // Allow player to wake themselves up by clicking to walk in Single Player
    if (!this.networkMode && self.state === 'asleep') {
      self.state = 'working';
      self.energy = Math.max(self.energy, 30);
      self.desk.sleepSprites.forEach((s) => {
        s.visible = false;
      });
      this.applyDeskMonitor(self, this.currentLuckMonitorMode());
    }
    if (self.state === 'napping') {
      this.stopSecretNap();
    }
    if (isAlertState(self.state) && action?.kind !== 'coworker') {
      if (action === null) {
        this.pushPopup('নিজের আইডি ঠিক করুন (E)!', '#f87171', self.posX, 2.35, self.posZ);
        return;
      }
    }

    this.clickWalkPath = this.computeSmartWalkPath(self.posX, self.posZ, tx, tz);
    this.pendingAction = action;
    if (showMarker && this.clickWalkPath.length > 0) {
      const end = this.clickWalkPath[this.clickWalkPath.length - 1];
      this.walkMarker.position.set(end.x, 0.052, end.y);
      this.walkMarker.visible = true;
      this.walkMarkerLife = 1.0;
    }
  }

  /** Walk to or physically interact with a specific coworker desk */
  public interactCoworker(id: number): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    const self = this.getSelfActor();
    const target = this.actors[id];
    if (!self || !target) return;

    // If clicking own desk while roaming -> walk to chair & sit!
    if (self.profile.id === id && self.state === 'roaming') {
      if (this.isNearCoworker(self, self)) {
        this.executeSitOwnDesk();
      } else {
        const seat = getSeatWorldCoords(self.profile);
        this.startClickWalk(seat.x, seat.z, { kind: 'sit_own_desk' }, true);
      }
      return;
    }

    // Physical proximity check: if already nearby, perform action immediately; otherwise walk there first!
    if (this.isNearCoworker(self, target)) {
      this.executeCoworkerAction(target);
    } else {
      const pt = this.getDeskApproachPoint(target);
      this.startClickWalk(pt.x, pt.z, { kind: 'coworker', coworkerId: id }, true);
    }
  }

  /** Walk to or interact with the 3D Tea Corner (Cha Station) */
  public interactTeaCorner(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    const self = this.getSelfActor();
    if (!self) return;

    if (this.isNearTeaCorner(self)) {
      this.executeTeaCornerAction();
    } else {
      this.startClickWalk(
        this.teaCorner.standAnchor.x - 0.15,
        this.teaCorner.standAnchor.z,
        { kind: 'tea_corner' },
        true,
      );
    }
  }

  /** Send YOUR selected character to walk over to the Cha Station & brew tea (T) */
  public sendSelfToTea(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    const self = this.getSelfActor();
    if (!self) return;
    if (
      self.state === 'walking_to_tea' ||
      self.state === 'brewing_tea' ||
      self.state === 'walking_back'
    ) {
      return;
    }
    if (this.networkMode) {
      this.clickWalkPath = [];
      this.pendingAction = null;
      this.networkBridge?.onMyTea();
      return;
    }
    if (this.activeTeaTripCount() >= 2) {
      this.pushPopup('চা স্টেশন এখন ব্যস্ত!', '#fde68a', self.posX, 2.3, self.posZ);
      return;
    }
    this.sleepChoiceOpen = false;
    this.clickWalkPath = [];
    this.pendingAction = null;
    this.sendToMakeTea(self, false, false);
    this.emitHUD(true);
  }

  /** Walk YOUR selected character back to their own desk to sit & type (R) */
  public returnSelfToDesk(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    const self = this.getSelfActor();
    if (!self || self.state !== 'roaming') return;
    const seat = getSeatWorldCoords(self.profile);
    if (Math.hypot(self.posX - seat.x, self.posZ - seat.z) <= 1.2) {
      this.executeSitOwnDesk();
    } else {
      this.startClickWalk(seat.x, seat.z, { kind: 'sit_own_desk' }, true);
    }
  }

  /** Press E / Space (or tap Mobile Action button) to physically interact with the closest target */
  public interactNearest(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    const self = this.getSelfActor();
    if (!self) return;

    if (self.state === 'napping') {
      this.stopSecretNap();
      return;
    }

    // 1. If your own character is asleep or has an alert right at your desk, fix yourself immediately!
    if (self.state === 'asleep' || isAlertState(self.state)) {
      this.executeCoworkerAction(self);
      return;
    }

    // 2. If seated with an active FB Marketplace task, E/Space completes it!
    if ((self.state === 'working' || self.state === 'drowsy') && this.activeTask) {
      this.completeActiveTask();
      return;
    }

    // 3. Check closest urgent coworker, Biryani delivery door, Tea Corner, or own desk
    const best = this.findBestNearbyTarget(self);
    if (best?.kind === 'delivery') {
      this.executeCollectDelivery();
      return;
    }
    if (best?.kind === 'coworker') {
      const target = this.actors[best.coworkerId];
      if (target) this.executeCoworkerAction(target);
      return;
    }
    if (best?.kind === 'tea_corner') {
      this.executeTeaCornerAction();
      return;
    }
    if (best?.kind === 'sit_own_desk') {
      this.executeSitOwnDesk();
      return;
    }

    // 4. If standing idle far from anything, give a friendly Bengali hint
    if (self.state === 'roaming') {
      this.pushPopup('ডেস্কের কাছে যান', '#94a3b8', self.posX, 2.25, self.posZ);
    }
  }

  private findBestNearbyTarget(
    self: CoworkerActor,
  ): {
    kind: 'coworker' | 'tea_corner' | 'sit_own_desk' | 'delivery';
    coworkerId: number;
    label: string;
    tone: 'knock' | 'fix' | 'tea' | 'sit' | 'lead' | 'cheer' | 'delivery' | 'radio';
  } | null {
    if (self.state === 'napping') {
      return { kind: 'coworker', coworkerId: self.profile.id, label: 'দ্রুত উঠে পড়ুন', tone: 'knock' };
    }
    if (
      self.state === 'walking_to_tea' ||
      self.state === 'brewing_tea' ||
      self.state === 'walking_back'
    ) {
      if (self.state === 'brewing_tea' && !self.cheered) {
        return { kind: 'tea_corner', coworkerId: self.profile.id, label: 'দ্রুত চা নাড়ুন', tone: 'tea' };
      }
      return null;
    }

    if (self.state === 'asleep') {
      return { kind: 'coworker', coworkerId: self.profile.id, label: 'জেগে উঠুন!', tone: 'knock' };
    }
    if (isAlertState(self.state)) {
      return {
        kind: 'coworker',
        coworkerId: self.profile.id,
        label: 'ব্যাকআপ আইডি ধরুন',
        tone: 'fix',
      };
    }

    let chosen: {
      coworkerId: number;
      priority: number;
      dist: number;
      label: string;
      tone: 'knock' | 'fix' | 'tea' | 'sit' | 'lead' | 'cheer';
    } | null = null;

    for (const a of this.actors) {
      if (a.profile.id === self.profile.id) {
        if ((a.state === 'working' || a.state === 'drowsy') && this.activeTask) {
          chosen = {
            coworkerId: a.profile.id,
            priority: 2,
            dist: 0,
            label: `টাস্ক সম্পন্ন (+${toBnDigits(this.activeTask.rewardLeads)} লিড)`,
            tone: 'lead',
          };
        } else if (a.state === 'working' && a.leadPingShowTimer > 0) {
          chosen = {
            coworkerId: a.profile.id,
            priority: 4,
            dist: 0,
            label: 'ক্লায়েন্টকে রিপ্লাই দিন',
            tone: 'lead',
          };
        }
        continue;
      }
      if (!this.isNearCoworker(self, a)) continue;
      const dist = Math.hypot(self.posX - a.profile.deskX, self.posZ - a.profile.deskZ);
      const who = a.ownerName ?? a.profile.name;

      let priority = 99;
      let label = '';
      let tone: 'knock' | 'fix' | 'tea' | 'sit' | 'lead' | 'cheer' = 'knock';

      if (a.state === 'asleep') {
        priority = 1;
        label = `${who}-এর ডেস্কে নক করুন`;
        tone = 'knock';
      } else if (isAlertState(a.state)) {
        priority = 2;
        label = `${who}-এর FB আইডি ঠিক করুন`;
        tone = 'fix';
      } else if (a.state === 'drowsy') {
        priority = 3;
        label = `${who}-কে চা খেতে পাঠান`;
        tone = 'cheer';
      } else if (
        (a.state === 'brewing_tea' || a.state === 'walking_to_tea') &&
        a.cheerCooldown <= 0
      ) {
        priority = 3;
        label = `${who}-কে উৎসাহ দিন`;
        tone = 'cheer';
      } else if (a.state === 'working' && a.leadPingShowTimer > 0) {
        priority = 5;
        label = `${who}-এর লিডে সাহায্য করুন`;
        tone = 'lead';
      }

      if (
        priority < 99 &&
        (!chosen || priority < chosen.priority || (priority === chosen.priority && dist < chosen.dist))
      ) {
        chosen = { coworkerId: a.profile.id, priority, dist, label, tone };
      }
    }

    if (chosen && chosen.priority <= 3) {
      return {
        kind: 'coworker',
        coworkerId: chosen.coworkerId,
        label: chosen.label,
        tone: chosen.tone,
      };
    }

    if (
      this.deliveryActive &&
      !this.deliveryCollected &&
      Math.hypot(self.posX - DOOR_WORLD_POS.x, self.posZ - DOOR_WORLD_POS.z) <= 3.15
    ) {
      return {
        kind: 'delivery',
        coworkerId: self.profile.id,
        label: 'বিরিয়ানি ও সিঙ্গারা রিসিভ করুন!',
        tone: 'delivery',
      };
    }

    if (this.isNearTeaCorner(self)) {
      const hasBrewing = this.actors.some(
        (a) => a.state === 'brewing_tea' || a.state === 'walking_to_tea',
      );
      return {
        kind: 'tea_corner',
        coworkerId: self.profile.id,
        label:
          hasBrewing && self.teaBoostLeft > 0
            ? 'চা কর্নারে উৎসাহ দিন'
            : self.teaBoostLeft > 0 && self.energy > 80
              ? 'কেতলি গরম · উৎসাহ দিন'
              : 'কড়া চা বানান (৩ সে.)',
        tone: 'tea',
      };
    }

    if (chosen) {
      return {
        kind: 'coworker',
        coworkerId: chosen.coworkerId,
        label: chosen.label,
        tone: chosen.tone,
      };
    }

    if (self.state === 'roaming') {
      const seat = getSeatWorldCoords(self.profile);
      if (Math.hypot(self.posX - seat.x, self.posZ - seat.z) <= 2.35) {
        return {
          kind: 'sit_own_desk',
          coworkerId: self.profile.id,
          label: 'নিজের ডেস্কে বসুন',
          tone: 'sit',
        };
      }
    }

    return null;
  }

  private executeSitOwnDesk(): void {
    const self = this.getSelfActor();
    if (!self) return;
    const seat = getSeatWorldCoords(self.profile);
    self.posX = seat.x;
    self.posZ = seat.z;
    self.facingY = seat.yaw;
    self.netMoving = false;
    self.state = 'working';
    this.clickWalkPath = [];
    this.pendingAction = null;
    this.walkMarker.visible = false;
    if (this.networkMode) {
      this.networkBridge?.onReturnDesk();
    }
    this.emitHUD(true);
  }

  private executeCoworkerAction(target: CoworkerActor): void {
    const self = this.getSelfActor();
    if (!self) return;

    // Face the desk & swing hand when physically knocking/fixing!
    if (self.profile.id !== target.profile.id) {
      self.facingY = Math.atan2(
        -(target.profile.deskX - self.posX),
        -(target.profile.deskZ - self.posZ),
      );
      self.knockAnimTimer = 0.55;
    }

    if (this.networkMode) {
      this.networkBridge?.onCoworkerClick(target.profile.id);
      return;
    }

    this.handleActorClickSolo(target);
  }

  private executeTeaCornerAction(): void {
    const self = this.getSelfActor();
    if (!self) return;

    if (this.networkMode) {
      const hasOtherBrewing = this.actors.some(
        (a) =>
          a.profile.id !== self.profile.id &&
          (a.state === 'brewing_tea' || a.state === 'walking_to_tea'),
      );
      if (!hasOtherBrewing && self.teaBoostLeft <= 0 && self.energy < 92) {
        this.networkBridge?.onMyTea();
      } else {
        this.networkBridge?.onTeaCornerClick();
      }
      return;
    }

    // In Single Player, walking to the Cha Station lets YOUR character brew tea right there!
    const otherBrewing = this.actors.filter(
      (a) =>
        a.profile.id !== self.profile.id &&
        (a.state === 'brewing_tea' || a.state === 'walking_to_tea' || a.state === 'walking_back'),
    );
    if (
      self.state === 'roaming' &&
      self.teaBoostLeft <= 0 &&
      self.energy < 92 &&
      this.activeTeaTripCount() < 2
    ) {
      const slot = this.pickFreeTeaSlot();
      self.teaSlot = slot;
      self.state = 'brewing_tea';
      self.brewTimer = 0;
      self.brewPourSoundPlayed = false;
      self.cheered = false;
      self.netMoving = false;
      self.posX = this.teaCorner.standAnchor.x - (slot === 0 ? 0 : 0.15);
      self.posZ = this.teaCorner.standAnchor.z + (slot === 0 ? -0.18 : 1.08);
      self.facingY = -Math.PI / 2;
      this.pushBubble(
        self.profile.name,
        pickRandom(TEAM_DIALOGUES.goMakeTea),
        'tea',
        self.posX,
        2.55,
        self.posZ,
      );
      this.emitHUD(true);
      return;
    }

    if (self.state === 'brewing_tea' && self.cheerCooldown <= 0) {
      this.applyCheerBoost(self);
      this.emitHUD(true);
      return;
    }

    if (otherBrewing.length > 0) {
      this.handleTeaCornerCheerSolo(otherBrewing);
    } else if (this.activeTeaTripCount() < 2) {
      // Brew a fresh cup even if fairly energized for that sweet 2x Tea Boost!
      const slot = this.pickFreeTeaSlot();
      self.teaSlot = slot;
      self.state = 'brewing_tea';
      self.brewTimer = 0;
      self.brewPourSoundPlayed = false;
      self.cheered = false;
      self.netMoving = false;
      self.posX = this.teaCorner.standAnchor.x - (slot === 0 ? 0 : 0.15);
      self.posZ = this.teaCorner.standAnchor.z + (slot === 0 ? -0.18 : 1.08);
      self.facingY = -Math.PI / 2;
      this.pushBubble(
        self.profile.name,
        'চোখ বুজে আসছে, এক কাপ কড়া চা বানাই!',
        'tea',
        self.posX,
        2.55,
        self.posZ,
      );
      this.emitHUD(true);
    } else {
      this.audio.playLaneMove(2);
      this.pushPopup(
        'কেতলি ব্যস্ত!',
        '#fde68a',
        this.teaCorner.pourOrigin.x,
        2.3,
        this.teaCorner.pourOrigin.z,
      );
    }
  }

  // ---- Waypoints for Face-to-Face Seating (collision-free rear & front aisle routes to Cha Station) ----

  private buildPathToTea(actor: CoworkerActor, slot: 0 | 1): THREE.Vector2[] {
    const { deskX, deskZ, row } = actor.profile;
    const slotZ = this.teaCorner.standAnchor.z + (slot === 0 ? -0.18 : 1.08);
    const slotX = this.teaCorner.standAnchor.x - (slot === 0 ? 0 : 0.15);

    // If already away from seat, compute smart obstacle-avoiding path straight to Cha Station
    const seat = getSeatWorldCoords(actor.profile);
    if (Math.hypot(actor.posX - seat.x, actor.posZ - seat.z) > 1.35) {
      return this.computeSmartWalkPath(actor.posX, actor.posZ, slotX, slotZ);
    }

    if (row === 'back') {
      // Top-row sits behind desk (Z = -5.06) facing +Z -> step back to window walkway (-6.2), head east to +6.05, turn south to Cha Station!
      return [
        new THREE.Vector2(deskX, deskZ - 2.0),
        new THREE.Vector2(6.05, -6.1),
        new THREE.Vector2(6.15, -1.6),
        new THREE.Vector2(slotX, slotZ),
      ];
    }
    // Bottom-row sits behind desk (Z = +3.16) facing -Z -> step back to +4.45, head east, turn north!
    return [
      new THREE.Vector2(deskX, deskZ + 2.15),
      new THREE.Vector2(5.45, 4.45),
      new THREE.Vector2(5.85, 0.2),
      new THREE.Vector2(slotX, slotZ),
    ];
  }

  private buildPathToDesk(actor: CoworkerActor): THREE.Vector2[] {
    const { deskX, deskZ, row } = actor.profile;
    const seat = getSeatWorldCoords(actor.profile);

    if (row === 'back') {
      return [
        new THREE.Vector2(6.15, -1.6),
        new THREE.Vector2(6.05, -6.1),
        new THREE.Vector2(deskX, deskZ - 2.0),
        new THREE.Vector2(seat.x, seat.z),
      ];
    }
    return [
      new THREE.Vector2(5.85, 0.2),
      new THREE.Vector2(5.45, 4.45),
      new THREE.Vector2(deskX, deskZ + 2.15),
      new THREE.Vector2(seat.x, seat.z),
    ];
  }

  private activeTeaTripCount(): number {
    return this.actors.filter(
      (a) => a.state === 'walking_to_tea' || a.state === 'brewing_tea',
    ).length;
  }

  private pickFreeTeaSlot(): 0 | 1 {
    const slot0Taken = this.actors.some(
      (a) => (a.state === 'walking_to_tea' || a.state === 'brewing_tea') && a.teaSlot === 0,
    );
    return slot0Taken ? 1 : 0;
  }

  private sendToMakeTea(actor: CoworkerActor, quiet = false, cheeredStart = false): void {
    const slot = this.pickFreeTeaSlot();
    actor.teaSlot = slot;
    actor.state = 'walking_to_tea';
    actor.drowsyTimer = 0;
    actor.alertRecoverTimer = 0;
    actor.brewTimer = 0;
    actor.brewPourSoundPlayed = false;
    actor.cheered = cheeredStart;
    actor.waypoints = this.buildPathToTea(actor, slot);
    actor.waypointIndex = 0;
    actor.jumpBounce = 0.28;
    actor.desk.sleepSprites.forEach((s) => {
      s.visible = false;
    });
    actor.desk.deskMug.visible = false;
    actor.desk.boostRing.visible = false;
    actor.desk.lockAlert.visible = false;
    actor.desk.warnAlert.visible = false;
    actor.desk.hammerAlert.visible = false;

    if (!quiet) {
      const line = pickRandom(TEAM_DIALOGUES.goMakeTea);
      this.pushBubble(actor.profile.name, line, 'tea', actor.posX, 2.45, actor.posZ);
    }
  }

  // ---- Raycasting & Click-to-Walk / Click-to-Interact ----

  private updateNdcFromEvent(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    _ndc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.phase !== 'playing') {
      if (this.hoveredDeskId !== null || this.teaCornerHovered) {
        this.hoveredDeskId = null;
        this.teaCornerHovered = false;
        this.renderer.domElement.style.cursor = 'default';
      }
      return;
    }

    // Smooth drag/swipe look-around when holding mouse or touch on the canvas
    if (this.activeDragPointerId === e.pointerId) {
      const totalDist = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
      if (totalDist > 8) {
        this.dragMoved = true;
      }
      if (this.dragMoved && this.cameraPreset === 'desk_pov') {
        const dx = e.clientX - this.dragLastX;
        const dy = e.clientY - this.dragLastY;
        this.lookYawOffset = THREE.MathUtils.clamp(
          this.lookYawOffset - dx * 0.0046,
          -1.08,
          1.08,
        );
        this.lookPitchOffset = THREE.MathUtils.clamp(
          this.lookPitchOffset - dy * 0.0032,
          -0.28,
          0.36,
        );
        this.renderer.domElement.style.cursor = 'grabbing';
      }
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      if (this.dragMoved) return;
    }

    const now = performance.now();
    if (now - this.lastHoverRaycastTs < 48) return;
    this.lastHoverRaycastTs = now;

    this.updateNdcFromEvent(e);
    this.raycaster.setFromCamera(_ndc, this.camera);
    const hits = this.raycaster
      .intersectObjects(this.hitboxes, false)
      .filter(
        (h) =>
          (h.object.userData.interactKind !== 'door' &&
            h.object.userData.interactKind !== 'delivery') ||
          (this.deliveryActive && !this.deliveryCollected),
      );
    if (hits.length > 0) {
      const ud = hits[0].object.userData;
      if (ud.interactKind === 'radio') {
        this.hoveredDeskId = null;
        this.teaCornerHovered = false;
        this.renderer.domElement.style.cursor = 'pointer';
        return;
      }
      if ((ud.interactKind === 'delivery' || ud.interactKind === 'door') && this.deliveryActive && !this.deliveryCollected) {
        this.hoveredDeskId = null;
        this.teaCornerHovered = false;
        this.renderer.domElement.style.cursor = 'pointer';
        return;
      }
      if (ud.hitType === 'tea_corner') {
        this.teaCornerHovered = true;
        this.hoveredDeskId = null;
        this.renderer.domElement.style.cursor = 'pointer';
        return;
      }
      if (typeof ud.coworkerId === 'number') {
        this.hoveredDeskId = ud.coworkerId;
        this.teaCornerHovered = false;
        this.renderer.domElement.style.cursor = 'pointer';
        return;
      }
    }
    this.hoveredDeskId = null;
    this.teaCornerHovered = false;
    this.renderer.domElement.style.cursor = this.cameraPreset === 'desk_pov' ? 'grab' : 'default';
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.phase !== 'playing') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.audio.unlock();
    this.activeDragPointerId = e.pointerId;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;
    this.dragMoved = false;
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.activeDragPointerId !== e.pointerId) return;
    const wasDrag = this.dragMoved;
    this.activeDragPointerId = null;
    this.dragMoved = false;
    if (this.phase !== 'playing' || wasDrag) {
      this.renderer.domElement.style.cursor = this.cameraPreset === 'desk_pov' ? 'grab' : 'default';
      return;
    }

    this.updateNdcFromEvent(e);
    this.raycaster.setFromCamera(_ndc, this.camera);

    // 1. Check interactive desks, moving coworkers & Cha Station first
    const hits = this.raycaster
      .intersectObjects(this.hitboxes, false)
      .filter(
        (h) =>
          (h.object.userData.interactKind !== 'door' &&
            h.object.userData.interactKind !== 'delivery') ||
          (this.deliveryActive && !this.deliveryCollected),
      );
    if (hits.length > 0) {
      const charHit = hits.find((h) => h.object.userData.hitType === 'coworker');
      const chosen = charHit ?? hits[0];
      const ud = chosen.object.userData;
      if (ud.interactKind === 'radio') {
        this.toggleLofi();
        return;
      }
      if ((ud.interactKind === 'delivery' || ud.interactKind === 'door') && this.deliveryActive && !this.deliveryCollected) {
        this.interactDelivery();
        return;
      }
      if (ud.hitType === 'tea_corner') {
        this.interactTeaCorner();
        return;
      }
      if (typeof ud.coworkerId === 'number') {
        // Clicking own 3D desk/monitor directly completes active task or recovers own backup ID!
        const self = this.getSelfActor();
        if (self && ud.coworkerId === self.profile.id) {
          if (self.state === 'napping') {
            this.stopSecretNap();
            return;
          }
          if (isAlertState(self.state)) {
            this.recoverOwnAccount();
            return;
          }
          if ((self.state === 'working' || self.state === 'drowsy') && this.activeTask) {
            this.completeActiveTask();
            return;
          }
        }
        this.interactCoworker(ud.coworkerId);
        return;
      }
    }

    // 2. Otherwise raycast onto the office floor for smooth Click-to-Walk!
    const floorHits = this.raycaster.intersectObject(this.room.floorMesh, false);
    if (floorHits.length > 0) {
      const pt = floorHits[0].point;
      this.startClickWalk(pt.x, pt.z, null, true);
    }
  }

  private handleTeaCornerCheerSolo(teaGoers: CoworkerActor[]): void {
    let boostedAny = false;
    for (const a of teaGoers) {
      if (a.cheerCooldown <= 0) {
        this.applyCheerBoost(a);
        boostedAny = true;
      }
    }
    if (boostedAny) {
      const self = this.getSelfActor();
      this.pushBubble(
        self?.profile.name ?? 'আপনি',
        pickRandom(TEAM_DIALOGUES.cheerPlayer),
        'cheer',
        this.teaCorner.standAnchor.x,
        2.9,
        this.teaCorner.standAnchor.z,
      );
    } else {
      this.audio.playCheer();
      this.spawnBurst(this.teaCorner.pourOrigin.x, 1.9, this.teaCorner.pourOrigin.z, 0xfde68a, 8);
    }
    this.emitHUD(true);
  }

  private applyCheerBoost(actor: CoworkerActor): void {
    actor.cheered = true;
    actor.cheerCooldown = 1.6;
    actor.jumpBounce = 0.36;
    this.cheersGiven += 1;
    this.score += 15;
    this.salaryTk += 20;
    this.morale = Math.min(100, this.morale + 3);
    this.audio.playCheer();

    if (actor.state === 'brewing_tea') {
      actor.brewTimer = Math.min(BREW_DURATION, actor.brewTimer + 1.15);
      this.pushPopup('দ্রুত চা!', '#fde047', actor.posX, 2.25, actor.posZ);
    } else {
      actor.energy = Math.min(100, actor.energy + 10);
      this.pushPopup('এনার্জি বুস্ট!', '#fde047', actor.posX, 2.25, actor.posZ);
    }
    this.spawnBurst(actor.posX, 1.8, actor.posZ, 0xfbbf24, 14);
  }

  private currentLuckMonitorMode(): 'normal' | 'rush' | 'shadowban' {
    return this.luckEvent === 'hot_rush'
      ? 'rush'
      : this.luckEvent === 'shadowban'
        ? 'shadowban'
        : 'normal';
  }

  private handleActorClickSolo(actor: CoworkerActor): void {
    const isSelf = actor.profile.id === this.myCoworkerId;

    // 1. Sleeping directly on keyboard -> Physical wooden "Knock-Knock!" table knock!
    if (actor.state === 'asleep') {
      actor.state = 'working';
      actor.energy = isSelf ? 48 : 68;
      actor.jumpBounce = 0.6;
      actor.wakeAnimTimer = 1.3; // Startled jump + big overhead stretch
      actor.knockShake = 0.52;
      actor.desk.sleepSprites.forEach((s) => {
        s.visible = false;
      });
      this.applyDeskMonitor(actor, this.currentLuckMonitorMode());
      this.deskKnocks += 1;
      this.streak += 1;
      if (this.streak > this.bestStreak) this.bestStreak = this.streak;
      const pts = 20 + Math.min(20, this.streak * 2);
      this.score += pts;
      this.salaryTk += 30;
      this.morale = Math.min(100, this.morale + 8);
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.36);

      this.audio.playDeskKnock();
      this.spawnBurst(actor.profile.deskX, 1.35, actor.profile.deskZ, 0x38bdf8, 18);
      this.pushPopup('ঠক-ঠক!', '#7dd3fc', actor.profile.deskX, 2.25, actor.profile.deskZ);
      this.pushBubble(
        actor.profile.name,
        pickRandom(TEAM_DIALOGUES.wakeUp),
        'sleep',
        actor.profile.deskX,
        2.65,
        actor.profile.deskZ,
      );
      this.emitHUD(true);
      return;
    }

    // 2. FB Account Locked / Marketplace Suspended / Account Disabled -> Switch to fresh backup ID!
    if (isAlertState(actor.state)) {
      actor.state = 'working';
      actor.alertRecoverTimer = 0;
      actor.jumpBounce = 0.45;
      actor.desk.lockAlert.visible = false;
      actor.desk.warnAlert.visible = false;
      actor.desk.hammerAlert.visible = false;
      this.applyDeskMonitor(actor, this.currentLuckMonitorMode());
      this.alertsFixed += 1;
      this.streak += 1;
      if (this.streak > this.bestStreak) this.bestStreak = this.streak;
      const pts = 25 + Math.min(25, this.streak * 2);
      this.score += pts;
      if (!isSelf) this.salaryTk += 30;
      this.morale = Math.min(100, this.morale + 8);

      if (isSelf) {
        this.lastTaskFlash = { text: 'নতুন ব্যাকআপ আইডি চালু!', tone: 'good', timer: 2.2 };
        this.nextTaskIn = 4.2;
      }

      this.audio.playAlertFixed();
      this.spawnBurst(actor.profile.deskX, 1.9, actor.profile.deskZ, 0x34d399, 20);
      this.pushPopup('নতুন আইডি!', '#34d399', actor.profile.deskX, 2.35, actor.profile.deskZ);
      this.pushBubble(
        actor.profile.name,
        pickRandom(TEAM_DIALOGUES.fixedAlert),
        'good',
        actor.profile.deskX,
        2.65,
        actor.profile.deskZ,
      );
      this.emitHUD(true);
      return;
    }

    // 3. Walking to Tea / Brewing Tea / Walking Back -> Cheer them on!
    if (
      actor.state === 'walking_to_tea' ||
      actor.state === 'brewing_tea' ||
      actor.state === 'walking_back'
    ) {
      if (actor.cheerCooldown <= 0) {
        const self = this.getSelfActor();
        this.applyCheerBoost(actor);
        this.pushBubble(
          self?.profile.name ?? 'আপনি',
          pickRandom(TEAM_DIALOGUES.cheerPlayer),
          'cheer',
          actor.posX,
          2.6,
          actor.posZ,
        );
        this.emitHUD(true);
      }
      return;
    }

    // 4. Drowsy AI bot -> Cheer straight to Cha Station (never override own player autonomy unless they pressed My Tea)
    if (actor.state === 'drowsy') {
      if (isSelf) {
        this.sendSelfToTea();
        return;
      }
      if (this.activeTeaTripCount() < 2) {
        this.cheersGiven += 1;
        this.score += 15;
        this.salaryTk += 20;
        this.morale = Math.min(100, this.morale + 5);
        this.audio.playCheer();
        this.sendToMakeTea(actor, false, true);
        this.pushPopup('চা খেতে যান!', '#fde047', actor.posX, 2.3, actor.posZ);
        this.spawnBurst(actor.posX, 1.7, actor.posZ, 0xfbbf24, 14);
      } else {
        actor.state = 'working';
        actor.energy = 64;
        actor.jumpBounce = 0.45;
        actor.wakeAnimTimer = 1.05;
        actor.knockShake = 0.36;
        this.deskKnocks += 1;
        this.score += 15;
        this.audio.playDeskKnock();
        this.pushPopup('ঠক-ঠক!', '#7dd3fc', actor.posX, 2.2, actor.posZ);
        this.pushBubble(
          actor.profile.name,
          'ঘুমাই নাই ভাই, চিন্তা করতেছিলাম!',
          'sleep',
          actor.posX,
          2.55,
          actor.posZ,
        );
      }
      this.emitHUD(true);
      return;
    }

    // 5. Working coworker with active green Lead Ping -> Quick Reply bonus (NO floating lead numbers above heads!)
    if (actor.state === 'working' && actor.leadPingShowTimer > 0) {
      actor.leadPingShowTimer = 0;
      actor.desk.leadPing.visible = false;
      const bonus = this.luckEvent === 'hot_rush' ? 20 : 10;
      this.score += bonus;
      this.leads += 1;
      if (isSelf) this.myLeads += 1;
      this.salaryTk += 20;
      actor.jumpBounce = 0.3;
      this.audio.playLeadPing(this.streak + 2);
      this.spawnBurst(actor.profile.deskX, 1.9, actor.profile.deskZ, 0x10b981, 14);
      this.redrawPlayerMonitors(true);
      this.emitHUD(true);
      return;
    }

    // 6. Tired AI teammate (< 58% energy) -> nudge for tea break
    if (
      !isSelf &&
      actor.state === 'working' &&
      actor.energy < 58 &&
      actor.teaBoostLeft <= 0 &&
      this.activeTeaTripCount() < 2
    ) {
      this.cheersGiven += 1;
      this.score += 10;
      this.audio.playCheer();
      this.sendToMakeTea(actor, false, true);
      this.pushPopup('চা বিরতি!', '#fde68a', actor.posX, 2.25, actor.posZ);
      this.emitHUD(true);
      return;
    }

    // 7. Friendly physical knock on desk
    actor.jumpBounce = 0.22;
    actor.knockShake = 0.25;
    this.audio.playDeskKnock();
    this.pushPopup(
      isSelf ? 'টাইপিং!' : 'ঠক-ঠক!',
      '#94a3b8',
      actor.profile.deskX,
      2.1,
      actor.profile.deskZ,
    );
  }

  // ---- FX Helpers ----

  private applyDeskMonitor(
    actor: CoworkerActor,
    mode: 'normal' | 'rush' | 'shadowban' | 'sleep',
  ): void {
    // Player's own desk uses the live redrawable Bengali dual CanvasTextures during active play!
    if (this.phase === 'playing' && actor.profile.id === this.myCoworkerId) {
      if (actor.lastMonitorMode !== 'self_live') {
        actor.lastMonitorMode = 'self_live';
        actor.desk.screenMatL.map = this.playerMonitors.leftTex;
        actor.desk.screenMatL.emissiveMap = this.playerMonitors.leftTex;
        actor.desk.screenMatL.needsUpdate = true;

        actor.desk.screenMatR.map = this.playerMonitors.rightTex;
        actor.desk.screenMatR.emissiveMap = this.playerMonitors.rightTex;
        actor.desk.screenMatR.needsUpdate = true;
      }
      const isAlert = isAlertState(actor.state);
      actor.desk.screenMatL.emissiveIntensity =
        actor.state === 'napping' || mode === 'sleep' ? 0.35 : 0.96;
      actor.desk.screenMatR.emissiveIntensity = isAlert ? 1.35 : 0.98;
      return;
    }

    if (actor.lastMonitorMode === mode) return;
    actor.lastMonitorMode = mode;
    const evtKey: LuckEventType =
      mode === 'rush' ? 'hot_rush' : mode === 'shadowban' ? 'shadowban' : 'normal';
    const lTex = this.textures.monitorLeft[evtKey];
    const rTex = this.textures.monitorRight[evtKey];
    actor.desk.screenMatL.map = lTex;
    actor.desk.screenMatL.emissiveMap = lTex;
    actor.desk.screenMatL.emissiveIntensity =
      mode === 'sleep' ? 0.16 : mode === 'shadowban' ? 1.15 : 0.88;
    actor.desk.screenMatL.needsUpdate = true;

    actor.desk.screenMatR.map = rTex;
    actor.desk.screenMatR.emissiveMap = rTex;
    actor.desk.screenMatR.emissiveIntensity =
      mode === 'sleep' ? 0.16 : mode === 'shadowban' ? 1.15 : 0.88;
    actor.desk.screenMatR.needsUpdate = true;
  }

  private redrawPlayerMonitors(force = false): void {
    const self = this.getSelfActor();
    if (!self || this.phase !== 'playing') return;
    if (!force && this.monitorRedrawTimer < 0.12) return;
    this.monitorRedrawTimer = 0;

    const clock = formatShiftTime(this.elapsedSec);
    this.playerMonitors.drawLeft({
      leads: this.leads,
      myLeads: this.myLeads,
      salaryTk: this.salaryTk,
      energy: self.energy,
      boostLeft: self.teaBoostLeft,
      shiftTime: clock.label,
      luck: this.luckEvent,
      isNapping: self.state === 'napping',
    });

    const alertMode: 'none' | 'locked' | 'suspended' | 'disabled' =
      self.state === 'alert_disabled'
        ? 'disabled'
        : self.state === 'alert_suspended'
          ? 'suspended'
          : self.state === 'alert_locked'
            ? 'locked'
            : 'none';

    this.playerMonitors.drawRight({
      alertMode,
      taskTitle: this.activeTask ? this.activeTask.title : null,
      taskDetail: this.activeTask ? this.activeTask.detail : null,
      taskCity: this.activeTask ? this.activeTask.cityTag : null,
      taskProgress: this.activeTask
        ? Math.max(0, this.activeTask.timeLeft / this.activeTask.duration)
        : 0,
      taskSecLeft: this.activeTask ? this.activeTask.timeLeft : 0,
      rewardLeads: this.activeTask ? this.activeTask.rewardLeads : 10,
      flashText: this.lastTaskFlash ? this.lastTaskFlash.text : null,
      flashTone: this.lastTaskFlash ? this.lastTaskFlash.tone : 'good',
      pulsePhase: this.animTime,
    });
    this.applyDeskMonitor(self, this.currentLuckMonitorMode());
  }

  /** Smooth Evening Dusk (৭:০০ PM) -> Dark Starry Night (৯:০০ PM - ৩:৩০ AM) -> Soft Early Dawn (৫:০০ AM) */
  private updateSkyAndLighting(dt: number): void {
    const p =
      this.phase === 'title'
        ? 0.28 + Math.sin(this.animTime * 0.08) * 0.22
        : THREE.MathUtils.clamp(this.elapsedSec / SHIFT_DURATION_SECONDS, 0, 1);

    let winWarm = 0.9;
    let winCool = 0.82;
    let sunOpacity = 0;
    let sunX = -11;
    let sunY = 4.6;
    let moonOpacity = 0.95;
    let starOpacity = 0.92;
    let horOpacity = 0.14;

    if (p < 0.2) {
      // Evening Dusk: সন্ধ্যা ৭:০০ -> রাত ৯:০০
      const t = p / 0.2;
      _skyTmp.setHex(0x2b1d45).lerp(_color.setHex(0x070e22), t);
      _horTmp.setHex(0xf97316).lerp(_color.setHex(0x1e293b), t);
      horOpacity = THREE.MathUtils.lerp(0.84, 0.14, t);
      sunOpacity = THREE.MathUtils.lerp(0.88, 0, t);
      sunX = THREE.MathUtils.lerp(-10.5, -13.0, t);
      sunY = THREE.MathUtils.lerp(5.2, 2.8, t);
      moonOpacity = THREE.MathUtils.lerp(0.18, 0.94, t);
      starOpacity = THREE.MathUtils.lerp(0.2, 0.9, t);
      winWarm = THREE.MathUtils.lerp(0.5, 0.96, t);
      winCool = THREE.MathUtils.lerp(0.45, 0.85, t);
      this.skyPhaseLabel = 'সন্ধ্যার আকাশ';
    } else if (p < 0.85) {
      // Deep Starry Dhaka Night: রাত ৯:০০ -> রাত ৩:৩০
      const t = (p - 0.2) / 0.65;
      _skyTmp.setHex(0x070d1f);
      _horTmp.setHex(0x172554);
      horOpacity = 0.14;
      sunOpacity = 0;
      moonOpacity = 0.96;
      starOpacity = 0.86 + Math.sin(this.animTime * 2.1) * 0.12;
      winWarm = 0.96;
      winCool = 0.86;
      this.room.moonGroup.position.set(
        THREE.MathUtils.lerp(-5.5, 6.2, t),
        7.4 + Math.sin(t * Math.PI) * 1.15,
        -19.2,
      );
      this.skyPhaseLabel = 'গভীর রাত';
    } else {
      // Soft Early Dawn: রাত ৩:৩০ -> ভোর ৫:০০
      const t = (p - 0.85) / 0.15;
      _skyTmp.setHex(0x070d1f).lerp(_color.setHex(0x2d457c), t);
      _horTmp.setHex(0x172554).lerp(_color.setHex(0xfda47c), t);
      horOpacity = THREE.MathUtils.lerp(0.14, 0.88, t);
      sunOpacity = THREE.MathUtils.lerp(0, 0.9, t);
      sunX = THREE.MathUtils.lerp(12.2, 9.2, t);
      sunY = THREE.MathUtils.lerp(2.7, 5.4, t);
      moonOpacity = THREE.MathUtils.lerp(0.95, 0.1, t);
      starOpacity = THREE.MathUtils.lerp(0.88, 0.08, t);
      winWarm = THREE.MathUtils.lerp(0.95, 0.36, t);
      winCool = THREE.MathUtils.lerp(0.85, 0.38, t);
      this.skyPhaseLabel = 'ভোরের আলো';
    }

    this.room.skyMat.color.copy(_skyTmp);
    this.room.moonCutMat.color.copy(_skyTmp);
    this.room.skyHorizonMat.color.copy(_horTmp);
    this.room.skyHorizonMat.opacity = horOpacity;
    this.room.skySunMat.opacity = sunOpacity;
    this.room.skySunMesh.visible = sunOpacity > 0.01;
    this.room.skySunMesh.position.set(sunX, sunY, -19.5);
    this.room.skySunMat.color.setHex(p < 0.5 ? 0xfb923c : 0xfde68a);
    this.room.moonMat.opacity = moonOpacity;
    this.room.starMat.opacity = starOpacity;
    this.room.warmWinMat.emissiveIntensity = winWarm;
    this.room.coolWinMat.emissiveIntensity = winCool;

    // Room lighting tints (blending market luck event with dusk/dawn warmth)
    if (this.luckEvent === 'hot_rush') {
      _targetFog.setHex(0x071e19);
      _targetStrip.setHex(0x34d399);
      _targetKey.setHex(0xffe7a8);
      _targetHemi.setHex(0x34d399);
    } else if (this.luckEvent === 'shadowban') {
      _targetFog.setHex(0x1f0a15);
      _targetStrip.setHex(0xef4444);
      _targetKey.setHex(0xffb4b4);
      _targetHemi.setHex(0x9333ea);
    } else if (p < 0.2) {
      const t = p / 0.2;
      _targetFog.setHex(0x1b142d).lerp(_color.setHex(0x090f24), t);
      _targetStrip.setHex(0x14b8a6);
      _targetKey.setHex(0xffcca3).lerp(_color.setHex(0xffe4c2), t);
      _targetHemi.setHex(0xf59e0b).lerp(_color.setHex(0x7aa2ff), t);
    } else if (p >= 0.85) {
      const t = (p - 0.85) / 0.15;
      _targetFog.setHex(0x090f24).lerp(_color.setHex(0x1e2c4f), t);
      _targetStrip.setHex(0x14b8a6);
      _targetKey.setHex(0xffe4c2).lerp(_color.setHex(0xffddb8), t);
      _targetHemi.setHex(0x7aa2ff).lerp(_color.setHex(0xfecdd3), t);
    } else {
      _targetFog.setHex(0x090f24);
      _targetStrip.setHex(0x14b8a6);
      _targetKey.setHex(0xffe4c2);
      _targetHemi.setHex(0x7aa2ff);
    }
    const cAlpha = 1 - Math.exp(-3.0 * dt);
    this.fog.color.lerp(_targetFog, cAlpha);
    (this.scene.background as THREE.Color).lerp(_targetFog, cAlpha);
    this.keyLight.color.lerp(_targetKey, cAlpha);
    this.hemiLight.color.lerp(_targetHemi, cAlpha);
    for (const sm of this.room.ceilingBarMats) {
      sm.emissive.lerp(_targetStrip, cAlpha);
    }
  }

  /** Patrol the 3D Team Lead down the central aisle checking both desk rows for secret nappers! */
  private updateTeamLeadPatrol(dt: number): void {
    let isMoving = false;
    if (this.networkMode) {
      const prevX = this.teamLeadX;
      this.teamLeadX = THREE.MathUtils.damp(this.teamLeadX, this.teamLeadNetX, 9, dt);
      this.teamLeadYaw = dampAngle(this.teamLeadYaw, this.teamLeadNetYaw, 9, dt);
      isMoving = Math.abs(this.teamLeadX - prevX) > 0.002;
      if (isMoving) this.teamLeadWalkCycle += dt * 4.5;
    } else {
      if (this.teamLeadPauseTimer > 0) {
        this.teamLeadPauseTimer -= dt;
      } else {
        const spd = this.phase === 'playing' ? 1.32 : 0.9;
        this.teamLeadX += this.teamLeadDir * spd * dt;
        this.teamLeadYaw = dampAngle(
          this.teamLeadYaw,
          this.teamLeadDir > 0 ? -Math.PI / 2 : Math.PI / 2,
          8,
          dt,
        );
        isMoving = true;
        this.teamLeadWalkCycle += dt * spd * 3.4;
        if (this.teamLeadX >= 4.9) {
          this.teamLeadX = 4.9;
          this.teamLeadDir = -1;
          this.teamLeadPauseTimer = 1.4;
        } else if (this.teamLeadX <= -6.4) {
          this.teamLeadX = -6.4;
          this.teamLeadDir = 1;
          this.teamLeadPauseTimer = 1.4;
        }
      }
    }

    const tl = this.teamLead;
    const bob = isMoving ? Math.abs(Math.sin(this.teamLeadWalkCycle)) * 0.06 : 0;
    tl.root.position.set(this.teamLeadX, bob, -0.95);
    tl.root.rotation.y = this.teamLeadYaw;
    const swing = isMoving ? Math.sin(this.teamLeadWalkCycle) * 0.58 : 0;
    tl.leftLeg.rotation.x = THREE.MathUtils.damp(tl.leftLeg.rotation.x, swing, 12, dt);
    tl.rightLeg.rotation.x = THREE.MathUtils.damp(tl.rightLeg.rotation.x, -swing, 12, dt);
    tl.leftArm.rotation.x = THREE.MathUtils.damp(tl.leftArm.rotation.x, -swing * 0.55, 12, dt);
    // Right arm holds the inspection clipboard up
    tl.rightArm.rotation.x = 0.42 + Math.sin(this.animTime * 2.2) * 0.04;
    // Head sweeps side-to-side checking top & bottom desk rows!
    tl.headGroup.rotation.y = Math.sin(this.animTime * 1.45) * 0.68;

    const self = this.getSelfActor();
    const napping = self?.state === 'napping';
    if (napping && this.napDangerLevel > 0.25) {
      tl.visionConeMat.color.setHex(0xf43f5e);
      tl.visionConeMat.opacity = 0.42 + this.napDangerLevel * 0.45;
    } else {
      tl.visionConeMat.color.setHex(0xf59e0b);
      tl.visionConeMat.opacity = 0.2;
    }
  }

  /** Animates the 3D CEO Boss patrol, 3:00 AM Biryani Delivery Guy, entrance door, and Lofi radio */
  private updateSpecialEventsAndProps(dt: number): void {
    // 1. Decay transient event banners
    if (this.bossBannerTimer > 0) {
      this.bossBannerTimer -= dt;
      if (this.bossBannerTimer <= 0 && (this.bossPhase === 'none' || this.bossPhase === 'leaving')) {
        this.bossAlertBanner = null;
      }
    }
    if (this.deliveryBannerTimer > 0) {
      this.deliveryBannerTimer -= dt;
      if (this.deliveryBannerTimer <= 0 && !this.deliveryActive) {
        this.deliveryBanner = null;
      }
    }
    if (this.bossScoldAnimTimer > 0) {
      this.bossScoldAnimTimer = Math.max(0, this.bossScoldAnimTimer - dt);
    }

    // 2. Single-player scheduling & simulation for Surprise CEO Boss Entry & 3:00 AM Biryani Treat
    if (!this.networkMode && this.phase === 'playing') {
      // Trigger Surprise CEO/Boss Entry around 1:30 AM – 3:30 AM (97.5s – 127.5s)
      if (
        this.bossPhase === 'none' &&
        !this.deliveryActive &&
        this.elapsedSec >= this.bossNextTriggerSec
      ) {
        this.bossPhase = 'warning';
        this.bossTimer = 3.2; // 3.2s head-start to scramble back to seat!
        this.bossX = -9.15;
        this.bossZ = -0.8;
        this.bossYaw = -Math.PI / 2;
        this.bossWaypointIdx = 0;
        this.bossScoldedIds.clear();
        this.bossAlertBanner = TEAM_DIALOGUES.bossWarning[0];
        this.bossBannerTimer = 0;
        this.audio.playBossAlert();
        this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.35);
        this.pushBubble(
          'সতর্কতা!',
          'বস আসছে! তাড়াতাড়ি ডেস্কে বসুন!',
          'alert',
          -7.5,
          3.1,
          -0.8,
        );
      }

      if (this.bossPhase === 'warning') {
        this.bossTimer -= dt;
        if (this.bossTimer <= 0) {
          this.bossPhase = 'patrolling';
          this.bossTimer = 15.0; // Patrols for 15 seconds!
          this.bossAlertBanner = 'বস অফিসে ঘুরছেন! নিজের ডেস্কে বসে কাজ করুন!';
          this.ceoBoss.root.visible = true;
        }
      } else if (this.bossPhase === 'patrolling') {
        this.bossTimer -= dt;
        const route: readonly [number, number][] = [
          [-5.4, -0.8],
          [0.8, -0.8],
          [5.4, -0.8],
          [5.1, -1.6],
          [-1.5, -0.6],
          [-6.5, -0.8],
        ];
        const target = route[this.bossWaypointIdx % route.length];
        const dx = target[0] - this.bossX;
        const dz = target[1] - this.bossZ;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.25) {
          this.bossWaypointIdx = (this.bossWaypointIdx + 1) % route.length;
        } else if (this.bossScoldAnimTimer <= 0.3) {
          const spd = 2.05;
          this.bossX += (dx / dist) * spd * dt;
          this.bossZ += (dz / dist) * spd * dt;
          this.bossYaw = dampAngle(this.bossYaw, Math.atan2(-dx, -dz), 8, dt);
          this.bossWalkCycle += dt * spd * 3.1;
        }

        // Inspect coworkers: sleeping, napping, away from desk (roaming), or at/walking to Cha Station!
        for (const a of this.actors) {
          if (this.bossScoldedIds.has(a.profile.id)) continue;
          const badState =
            a.state === 'asleep' ||
            a.state === 'napping' ||
            a.state === 'roaming' ||
            a.state === 'walking_to_tea' ||
            a.state === 'brewing_tea' ||
            a.state === 'walking_back';
          if (!badState) continue;
          const d = Math.hypot(a.posX - this.bossX, a.posZ - this.bossZ);
          const isSelf = a.profile.id === this.myCoworkerId;
          // Boss spots offenders within 4.7m (or 5.8m at the Cha Station once Boss passes center)
          const catchDist = a.state === 'brewing_tea' ? 5.6 : 4.55;
          if (d <= catchDist) {
            this.bossScoldedIds.add(a.profile.id);
            this.bossScoldAnimTimer = 1.45;
            this.bossYaw = Math.atan2(-(a.posX - this.bossX), -(a.posZ - this.bossZ));
            this.audio.playBossScold();
            this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.65);
            this.spawnBurst(a.posX, 1.95, a.posZ, 0xef4444, 24);
            a.wakeAnimTimer = 1.3;
            a.jumpBounce = 0.6;

            this.pushBubble(
              'বস (CEO)',
              TEAM_DIALOGUES.bossScold[0],
              'alert',
              this.bossX,
              2.85,
              this.bossZ,
            );

            if (isSelf) {
              this.salaryTk = Math.max(0, this.salaryTk - 500);
              this.bossCaughtCount += 1;
              this.bossFineTotalTk += 500;
              this.finesCount += 1;
              this.finesTotalTk += 500;
              this.sleepChoiceOpen = false;
              if (a.state === 'napping' || a.state === 'asleep') {
                a.state = 'working';
                a.energy = Math.max(a.energy, 36);
              }
              this.bossAlertBanner = 'বস ধরে ফেলেছেন! শিফট বোনাস থেকে ৫০০ টাকা কাটা গেছে!';
              this.bossBannerTimer = 5.0;
              this.pushPopup('-৫০০ টাকা (বস!)', '#f87171', a.posX, 2.55, a.posZ);
              this.redrawPlayerMonitors(true);
            } else {
              this.morale = Math.max(0, this.morale - 8);
              if (a.state === 'asleep') {
                a.state = 'working';
                a.energy = Math.max(a.energy, 50);
                a.desk.sleepSprites.forEach((s) => {
                  s.visible = false;
                });
                this.applyDeskMonitor(a, 'normal');
              }
              this.pushPopup('বসের বকা! -৮ মনোবল', '#fb7185', a.posX, 2.45, a.posZ);
            }
          }
        }

        if (this.bossTimer <= 0) {
          this.bossPhase = 'leaving';
          this.bossTimer = 3.2;
          if (!this.bossScoldedIds.has(this.myCoworkerId ?? -1)) {
            this.score += 100;
            this.pushBubble('বস (CEO)', TEAM_DIALOGUES.bossGood[0], 'good', this.bossX, 2.8, this.bossZ);
            this.pushPopup('সেফ! +১০০ বোনাস', '#34d399', this.bossX, 2.4, this.bossZ);
          }
        }
      } else if (this.bossPhase === 'leaving') {
        this.bossTimer -= dt;
        const dx = -9.15 - this.bossX;
        const dz = -0.8 - this.bossZ;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.25 && this.bossTimer > 0) {
          const spd = 2.8;
          this.bossX += (dx / dist) * spd * dt;
          this.bossZ += (dz / dist) * spd * dt;
          this.bossYaw = dampAngle(this.bossYaw, Math.atan2(-dx, -dz), 10, dt);
          this.bossWalkCycle += dt * spd * 3.1;
        } else {
          this.bossPhase = 'none';
          this.ceoBoss.root.visible = false;
          if (this.bossBannerTimer <= 0) this.bossAlertBanner = null;
          // Schedule next surprise visit in overtime
          this.bossNextTriggerSec = this.elapsedSec + 68 + Math.random() * 20;
        }
      }

      // Trigger 3:00 AM Kacchi Biryani & Singara Delivery Treat (~119s, or slightly earlier if team energy is low)
      const avgEnergy =
        this.actors.reduce((sum, a) => sum + a.energy, 0) / Math.max(1, this.actors.length);
      const readyForBiryani =
        this.elapsedSec >= this.deliveryNextTriggerSec ||
        (this.deliveryNextTriggerSec === 119 && this.elapsedSec >= 110 && avgEnergy < 58);
      if (!this.deliveryActive && this.bossPhase === 'none' && readyForBiryani) {
        this.deliveryActive = true;
        this.deliveryCollected = false;
        this.deliveryTimeLeft = 28.0;
        this.deliveryNextTriggerSec = this.elapsedSec + 92; // Can return in overtime
        this.deliveryBanner = TEAM_DIALOGUES.deliveryArrived[0];
        this.deliveryBannerTimer = 0;
        this.deliveryGuy.root.visible = true;
        this.deliveryGuy.foodTray.visible = true;
        this.audio.playDeliveryBell();
        this.spawnBurst(DOOR_WORLD_POS.x, 1.8, DOOR_WORLD_POS.z, 0xfbbf24, 16);
        this.pushBubble(
          'ডেলিভারি ভাই',
          'গরম কাচ্চি বিরিয়ানি ও সিঙ্গারা চলে এসেছে!',
          'tea',
          DOOR_WORLD_POS.x + 0.3,
          2.6,
          DOOR_WORLD_POS.z,
        );
      }

      if (this.deliveryActive) {
        this.deliveryTimeLeft -= dt;
        if (this.deliveryTimeLeft <= 0) {
          this.deliveryActive = false;
          this.deliveryGuy.root.visible = false;
          this.deliveryBanner = null;
        }
      }
    } else if (this.networkMode) {
      // Smoothly interpolate authoritative CEO Boss in multiplayer
      const prevX = this.bossX;
      const prevZ = this.bossZ;
      this.bossX = THREE.MathUtils.damp(this.bossX, this.bossNetX, 10, dt);
      this.bossZ = THREE.MathUtils.damp(this.bossZ, this.bossNetZ, 10, dt);
      this.bossYaw = dampAngle(this.bossYaw, this.bossNetYaw, 10, dt);
      const moved = Math.hypot(this.bossX - prevX, this.bossZ - prevZ);
      if (moved > 0.002) this.bossWalkCycle += Math.max(moved * 3.1, dt * 4.2);
      this.ceoBoss.root.visible =
        this.bossPhase === 'patrolling' || this.bossPhase === 'leaving';
    }

    // 3. Animate 3D CEO Boss rig
    if (this.ceoBoss.root.visible) {
      const b = this.ceoBoss;
      const scolding = this.bossScoldAnimTimer > 0;
      const bob = scolding ? 0 : Math.abs(Math.sin(this.bossWalkCycle)) * 0.07;
      b.root.position.set(this.bossX, bob, this.bossZ);
      b.root.rotation.y = this.bossYaw;
      const sw = scolding ? 0 : Math.sin(this.bossWalkCycle) * 0.62;
      b.leftLeg.rotation.x = THREE.MathUtils.damp(b.leftLeg.rotation.x, sw, 12, dt);
      b.rightLeg.rotation.x = THREE.MathUtils.damp(b.rightLeg.rotation.x, -sw, 12, dt);
      b.leftArm.rotation.x = THREE.MathUtils.damp(b.leftArm.rotation.x, -sw * 0.32, 12, dt);
      b.rightArm.rotation.x = scolding
        ? 1.55 + Math.sin(this.animTime * 18) * 0.28
        : THREE.MathUtils.damp(b.rightArm.rotation.x, sw * 0.55, 12, dt);
      b.headGroup.rotation.y = scolding
        ? Math.sin(this.animTime * 12) * 0.16
        : Math.sin(this.animTime * 2.1) * 0.72;
      b.alertRingMat.opacity = 0.36 + Math.abs(Math.sin(this.animTime * 5.2)) * 0.34;
    }

    // 4. Animate 3D Biryani Delivery Guy & rising hot Kacchi steam puffs
    if (this.deliveryGuy.root.visible) {
      const dg = this.deliveryGuy;
      dg.root.position.y = Math.sin(this.animTime * 3.2) * 0.03;
      dg.headGroup.rotation.y = Math.sin(this.animTime * 1.9) * 0.32;
      dg.foodTray.position.y = 1.08 + Math.sin(this.animTime * 3.2) * 0.02;
      dg.pickupRingMat.opacity = 0.38 + Math.abs(Math.sin(this.animTime * 4.0)) * 0.34;
      dg.steamMeshes.forEach((puff, i) => {
        const phase = (this.animTime * 0.9 + i * 0.25) % 1;
        puff.position.y = 0.48 + phase * 0.65;
        puff.position.x = (i - 1.5) * 0.1 + Math.sin(this.animTime * 2.4 + i) * 0.05;
        const sc = 0.65 + phase * 0.85;
        puff.scale.setScalar(sc);
        const mat = puff.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - phase) * 0.55;
      });
    }

    // 5. Smooth hinged Entrance Door swing & glowing status transom color
    const wantDoorOpen =
      this.bossPhase === 'warning' ||
      this.bossPhase === 'leaving' ||
      (this.deliveryActive && !this.deliveryCollected) ||
      (this.bossPhase === 'patrolling' && this.bossX < -7.0);
    const targetDoorAngle = wantDoorOpen ? -1.18 : 0;
    this.doorOpenAngle = THREE.MathUtils.damp(this.doorOpenAngle, targetDoorAngle, 6, dt);
    this.room.doorPivot.rotation.y = this.doorOpenAngle;

    if (this.bossPhase === 'warning' || this.bossPhase === 'patrolling') {
      const flash = Math.sin(this.animTime * 12) > 0;
      this.room.doorStripMat.color.setHex(flash ? 0xef4444 : 0xfca5a5);
    } else if (this.deliveryActive && !this.deliveryCollected) {
      const pulse = Math.sin(this.animTime * 5) > 0;
      this.room.doorStripMat.color.setHex(pulse ? 0x34d399 : 0xfbbf24);
    } else {
      this.room.doorStripMat.color.setHex(0x22d3ee);
    }

    // 6. Animate 3D Shelf Lofi Night Music Radio equalizer bars & woofers (74 BPM)
    const lofiOn = this.audio.isLofiEnabled() && !this.audio.isMuted();
    const radio = this.room.lofiRadio;
    if (lofiOn) {
      radio.dialMat.color.setHex(0xfbbf24);
      radio.ledMat.color.setHex(0x34d399);
      const beat = (this.animTime * (74 / 60)) % 1;
      const thump = beat < 0.18 ? 1 + (1 - beat / 0.18) * 0.16 : 1;
      radio.woofers.forEach((w) => {
        w.scale.set(thump, 1, thump);
      });
      radio.eqBars.forEach((bar, i) => {
        const h =
          0.25 +
          Math.abs(Math.sin(this.animTime * (4.2 + i * 1.15) + i * 1.3)) * 0.78 * thump;
        bar.scale.y = Math.min(1.15, h);
        bar.position.y = -0.17 + (0.18 * bar.scale.y) / 2;
      });
    } else {
      radio.dialMat.color.setHex(0x334155);
      radio.ledMat.color.setHex(0x475569);
      radio.woofers.forEach((w) => w.scale.set(1, 1, 1));
      radio.eqBars.forEach((bar) => {
        bar.scale.y = 0.14;
        bar.position.y = -0.155;
      });
    }
  }

  /** Periodic interactive USA FB Marketplace tasks on player's own monitor (works in Solo & Multiplayer!) */
  private updateMarketplaceTasks(dt: number): void {
    if (this.lastTaskFlash) {
      this.lastTaskFlash.timer -= dt;
      if (this.lastTaskFlash.timer <= 0) this.lastTaskFlash = null;
    }
    if (this.fineBannerTimer > 0) {
      this.fineBannerTimer -= dt;
      if (this.fineBannerTimer <= 0) this.fineAlertBanner = null;
    }

    const self = this.getSelfActor();
    if (!self || this.phase !== 'playing') return;

    const canRunTask =
      (self.state === 'working' || self.state === 'drowsy') && !isAlertState(self.state);
    if (!canRunTask) {
      if (self.state === 'napping' || self.state === 'asleep' || isAlertState(self.state)) {
        this.activeTask = null;
      }
      return;
    }

    if (!this.activeTask) {
      this.nextTaskIn -= dt;
      if (this.nextTaskIn <= 0) {
        const tpl = pickRandom(MARKETPLACE_TASK_TEMPLATES);
        const duration = this.luckEvent === 'shadowban' ? 8.2 : 11.2;
        const rewardLeads = self.teaBoostLeft > 0 || this.luckEvent === 'hot_rush' ? 20 : 10;
        const rewardTk = this.luckEvent === 'hot_rush' ? 150 : 100;
        this.activeTask = {
          id: this.nextTaskId++,
          kind: tpl.kind,
          title: tpl.title,
          detail: tpl.detail,
          buttonLabel: tpl.buttonLabel.replace('+১০', `+${toBnDigits(rewardLeads)}`),
          cityTag: tpl.cityTag,
          timeLeft: duration,
          duration,
          rewardLeads,
          rewardTk,
        };
        this.audio.playTaskPop();
        this.redrawPlayerMonitors(true);
        this.emitHUD(true);
      }
      return;
    }

    this.activeTask.timeLeft -= dt;
    if (this.activeTask.timeLeft <= 0) {
      this.activeTask = null;
      this.nextTaskIn = 6.5;
      this.tasksFailed += 1;
      this.lastTaskFlash = { text: 'আইডি ডিজেবল্ড!', tone: 'bad', timer: 3.0 };
      this.audio.playAlertPop();
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.34);

      if (this.networkMode) {
        this.networkBridge?.onTaskFail();
      } else {
        const kind: CoworkerState = Math.random() < 0.62 ? 'alert_disabled' : 'alert_suspended';
        self.state = kind;
        self.desk.lockAlert.visible = false;
        self.desk.warnAlert.visible = kind === 'alert_suspended';
        self.desk.hammerAlert.visible = kind === 'alert_disabled';
        self.desk.leadPing.visible = false;
        self.leadPingShowTimer = 0;
        this.streak = 0;
        this.pushBubble(
          self.profile.name,
          'আজিব বাত তো!',
          'alert',
          self.profile.deskX,
          2.65,
          self.profile.deskZ,
        );
      }
      this.redrawPlayerMonitors(true);
      this.emitHUD(true);
    }
  }

  /** Trigger Sleep Choice ("ঘুমাবেন নাকি চা খাবেন?") when energy < 40%, and track Secret Nap danger! */
  private updateSleepAndNapLogic(dt: number): void {
    if (this.sleepChoiceCooldown > 0) {
      this.sleepChoiceCooldown = Math.max(0, this.sleepChoiceCooldown - dt);
    }
    const self = this.getSelfActor();
    if (!self || this.phase !== 'playing') {
      this.sleepChoiceOpen = false;
      this.napDangerLevel = 0;
      return;
    }

    const canOfferChoice =
      self.energy < 40 &&
      (self.state === 'working' || self.state === 'drowsy') &&
      !this.sleepChoiceOpen &&
      this.sleepChoiceCooldown <= 0;
    if (canOfferChoice) {
      this.sleepChoiceOpen = true;
      this.emitHUD(true);
    }
    if (
      this.sleepChoiceOpen &&
      (self.energy >= 48 ||
        (self.state !== 'working' && self.state !== 'drowsy'))
    ) {
      this.sleepChoiceOpen = false;
    }

    if (self.state === 'napping') {
      const distBoss = Math.abs(this.teamLeadX - self.profile.deskX);
      const bossDanger = THREE.MathUtils.clamp(1 - distBoss / 4.2, 0, 1);
      // Nearby awake coworkers also occasionally glance over
      const glanceWave = Math.max(0, Math.sin(this.animTime * 0.95 + self.profile.id) - 0.55) * 1.1;
      const nearbyAwake = this.actors.some(
        (a) =>
          a.profile.id !== self.profile.id &&
          a.state === 'working' &&
          Math.abs(a.profile.deskX - self.profile.deskX) < 4.0,
      );
      this.napDangerLevel = THREE.MathUtils.clamp(
        Math.max(bossDanger, nearbyAwake ? glanceWave : 0),
        0,
        1,
      );

      if (!this.networkMode) {
        self.energy = Math.min(100, self.energy + 18 * dt);
        if (distBoss < 2.25) {
          this.napCatchAccum += dt * 1.35;
        } else if (nearbyAwake && glanceWave > 0.42) {
          this.napCatchAccum += dt * 0.48;
        } else {
          this.napCatchAccum = Math.max(0, this.napCatchAccum - dt * 0.5);
        }

        if (this.napCatchAccum >= 1.15) {
          // CAUGHT SECRETLY NAPPING -> 200 Tk FINE!
          this.napCatchAccum = 0;
          this.napDangerLevel = 0;
          this.sleepChoiceCooldown = 14;
          self.state = 'working';
          self.energy = Math.max(self.energy, 45);
          self.wakeAnimTimer = 1.3;
          self.jumpBounce = 0.6;
          self.desk.sleepSprites.forEach((s) => {
            s.visible = false;
          });
          this.salaryTk = Math.max(0, this.salaryTk - 200);
          this.finesCount += 1;
          this.finesTotalTk += 200;
          this.streak = 0;
          this.morale = Math.max(10, this.morale - 6);
          this.fineAlertBanner = 'ধরা খাইছেন! ঘুমানোর জন্য ২০০ টাকা ফাইন!';
          this.fineBannerTimer = 4.8;
          this.audio.playFineAlarm();
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.65);
          this.spawnBurst(self.profile.deskX, 1.8, self.profile.deskZ, 0xf43f5e, 24);

          const caughtByBoss = distBoss < 2.8;
          const catcher = caughtByBoss
            ? null
            : this.actors.find(
                (a) => a.profile.id !== self.profile.id && a.state === 'working',
              );
          this.pushBubble(
            caughtByBoss ? 'টিম লিড (বস)' : (catcher?.profile.name ?? 'টিম লিড'),
            'এই যে! ক্যামনে ঘুমাচ্ছে দেখেন, ২০০ টাকা ফাইন!',
            'alert',
            caughtByBoss ? this.teamLeadX : (catcher?.profile.deskX ?? self.profile.deskX),
            2.65,
            caughtByBoss ? -0.95 : (catcher?.profile.deskZ ?? self.profile.deskZ),
          );
          this.redrawPlayerMonitors(true);
          this.emitHUD(true);
        } else if (self.energy >= 100) {
          self.state = 'working';
          this.sleepChoiceCooldown = 14;
          this.napDangerLevel = 0;
          this.napCatchAccum = 0;
          self.desk.sleepSprites.forEach((s) => {
            s.visible = false;
          });
          this.pushBubble(
            self.profile.name,
            'একটু লুকিয়ে ঘুমিয়ে একদম ফ্রেশ!',
            'good',
            self.profile.deskX,
            2.6,
            self.profile.deskZ,
          );
          this.redrawPlayerMonitors(true);
          this.emitHUD(true);
        }
      }
    } else {
      this.napDangerLevel = 0;
      this.napCatchAccum = 0;
    }
  }

  private spawnBurst(x: number, y: number, z: number, hex: number, count = 14): void {
    let spawned = 0;
    _color.setHex(hex);
    for (let i = 0; i < PARTICLE_POOL && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 0.35;
        p.y = y + (Math.random() - 0.5) * 0.25;
        p.z = z + (Math.random() - 0.5) * 0.35;
        const a = Math.random() * Math.PI * 2;
        const spd = 1.6 + Math.random() * 3.4;
        p.vx = Math.cos(a) * spd;
        p.vy = 2.4 + Math.random() * 4.0;
        p.vz = Math.sin(a) * spd;
        p.rx = Math.random() * 3;
        p.ry = Math.random() * 3;
        p.scale = 0.65 + Math.random() * 0.8;
        p.life = 0;
        p.maxLife = 0.45 + Math.random() * 0.32;
        this.particleMesh.setColorAt(i, _color);
        spawned++;
      }
    }
    if (spawned > 0 && this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private projectToPct(
    wx: number,
    wy: number,
    wz: number,
  ): { xPct: number; yPct: number; visible: boolean } {
    _vec3.set(wx, wy, wz);
    _vec3.project(this.camera);
    const visible = _vec3.z >= -1 && _vec3.z <= 1;
    return {
      xPct: THREE.MathUtils.clamp((_vec3.x * 0.5 + 0.5) * 100, 9, 91),
      yPct: THREE.MathUtils.clamp((-_vec3.y * 0.5 + 0.5) * 100, 12, 82),
      visible,
    };
  }

  private pushBubble(
    speaker: string,
    text: string,
    tone: TeamBubbleEvent['tone'],
    wx: number,
    wy: number,
    wz: number,
  ): void {
    const p = this.projectToPct(wx, wy, wz);
    this.callbacks.onSpeechBubble({
      id: this.nextBubbleId++,
      speaker,
      text,
      tone,
      xPct: p.xPct,
      yPct: p.yPct,
    });
  }

  private pushPopup(text: string, color: string, wx: number, wy: number, wz: number): void {
    const p = this.projectToPct(wx, wy, wz);
    this.callbacks.onScorePopup({
      id: this.nextPopupId++,
      text,
      color,
      xPct: p.xPct,
      yPct: p.yPct,
    });
  }

  // ---- Movement & Collision ----

  private resolveDeskCollision(x: number, z: number): { x: number; z: number } {
    let rx = THREE.MathUtils.clamp(x, -8.3, 6.85);
    let rz = THREE.MathUtils.clamp(z, -7.1, 5.4);
    const halfW = 1.48;
    const halfD = 0.78;
    for (const p of COWORKER_PROFILES) {
      const dx = rx - p.deskX;
      const dz = rz - p.deskZ;
      if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
        const pushX = halfW - Math.abs(dx);
        const pushZ = halfD - Math.abs(dz);
        if (pushX < pushZ) {
          rx += dx >= 0 ? pushX : -pushX;
        } else {
          rz += dz >= 0 ? pushZ : -pushZ;
        }
      }
    }
    return { x: rx, z: rz };
  }

  private updateCoworkerMovement(actor: CoworkerActor, dt: number, speed: number): boolean {
    if (actor.waypointIndex >= actor.waypoints.length) return true;
    const wp = actor.waypoints[actor.waypointIndex];
    const dx = wp.x - actor.posX;
    const dz = wp.y - actor.posZ;
    const dist = Math.hypot(dx, dz);
    const step = speed * dt;

    if (dist <= step + 0.04) {
      actor.posX = wp.x;
      actor.posZ = wp.y;
      actor.waypointIndex += 1;
      return actor.waypointIndex >= actor.waypoints.length;
    }

    actor.posX += (dx / dist) * step;
    actor.posZ += (dz / dist) * step;
    const targetYaw = Math.atan2(-dx, -dz);
    actor.facingY = dampAngle(actor.facingY, targetYaw, 11, dt);
    actor.walkCycle += dt * speed * 3.1;
    return false;
  }

  /** Drive direct player movement (WASD / Arrow / Joystick OR Click-to-Walk) in both Solo & Multiplayer */
  private updateLocalPlayerControl(self: CoworkerActor, dt: number): void {
    const canMove =
      self.state === 'working' || self.state === 'drowsy' || self.state === 'roaming';
    if (!canMove) {
      this.clickWalkPath = [];
      this.pendingAction = null;
      return;
    }

    const speed = self.teaBoostLeft > 0 ? 5.8 : 4.5;
    const manualMag = Math.hypot(this.moveInputX, this.moveInputZ);
    let moved = false;

    if (manualMag > 0.08) {
      const clampedMag = Math.min(1, manualMag);
      const vx = (this.moveInputX / manualMag) * speed * clampedMag;
      const vz = (this.moveInputZ / manualMag) * speed * clampedMag;
      const next = this.resolveDeskCollision(self.posX + vx * dt, self.posZ + vz * dt);
      const stepDist = Math.hypot(next.x - self.posX, next.z - self.posZ);
      self.posX = next.x;
      self.posZ = next.z;
      self.state = 'roaming';
      self.netMoving = stepDist > 0.002;
      if (self.netMoving) {
        self.facingY = dampAngle(self.facingY, Math.atan2(-vx, -vz), 14, dt);
        self.walkCycle += stepDist * 3.1;
      }
      moved = true;
    } else if (this.clickWalkPath.length > 0) {
      const wp = this.clickWalkPath[0];
      const dx = wp.x - self.posX;
      const dz = wp.y - self.posZ;
      const dist = Math.hypot(dx, dz);
      const step = speed * dt;

      if (dist <= step + 0.06) {
        self.posX = wp.x;
        self.posZ = wp.y;
        this.clickWalkPath.shift();
        if (this.clickWalkPath.length === 0) {
          self.netMoving = false;
          const act = this.pendingAction;
          this.pendingAction = null;
          this.walkMarker.visible = false;
          if (act) {
            if (act.kind === 'coworker') {
              const target = this.actors[act.coworkerId];
              if (target) this.executeCoworkerAction(target);
            } else if (act.kind === 'tea_corner') {
              this.executeTeaCornerAction();
            } else if (act.kind === 'my_tea') {
              this.sendSelfToTea();
            } else if (act.kind === 'sit_own_desk') {
              this.executeSitOwnDesk();
            } else if (act.kind === 'collect_delivery') {
              this.executeCollectDelivery();
            }
          }
        }
      } else {
        const next = this.resolveDeskCollision(
          self.posX + (dx / dist) * step,
          self.posZ + (dz / dist) * step,
        );
        const stepDist = Math.hypot(next.x - self.posX, next.z - self.posZ);
        self.posX = next.x;
        self.posZ = next.z;
        self.state = 'roaming';
        self.netMoving = stepDist > 0.002;
        if (self.netMoving) {
          self.facingY = dampAngle(self.facingY, Math.atan2(-dx, -dz), 14, dt);
          self.walkCycle += stepDist * 3.1;
        }
      }
      moved = true;
    }

    if (moved) {
      this.wasLocalMoving = true;
      if (this.networkMode) {
        this.localSelfOverrideTimer = 0.28;
        this.moveEmitTimer += dt;
        if (this.moveEmitTimer >= 0.08) {
          this.moveEmitTimer = 0;
          this.networkBridge?.onMoveSelf(self.posX, self.posZ, self.facingY, self.netMoving);
        }
      }
    } else if (this.wasLocalMoving) {
      this.wasLocalMoving = false;
      self.netMoving = false;
      // Snap neatly into own chair when stopping right next to it!
      const seat = getSeatWorldCoords(self.profile);
      if (self.state === 'roaming' && Math.hypot(self.posX - seat.x, self.posZ - seat.z) < 0.85) {
        self.posX = seat.x;
        self.posZ = seat.z;
        self.facingY = seat.yaw;
        self.state = 'working';
      }
      if (this.networkMode) {
        this.networkBridge?.onMoveSelf(self.posX, self.posZ, self.facingY, false);
        this.localSelfOverrideTimer = 0.18;
      }
    }

    // Subtle procedural keyboard typing clicks while YOUR character is seated and actively typing!
    if (self.state === 'working' && self.wakeAnimTimer <= 0) {
      this.keyClickTimer -= dt * (self.teaBoostLeft > 0 ? 1.85 : 1.0);
      if (this.keyClickTimer <= 0) {
        this.audio.playKeyClick(self.teaBoostLeft > 0);
        // Natural bursty typing rhythm
        this.keyClickTimer =
          Math.random() < 0.2 ? 0.36 + Math.random() * 0.25 : 0.11 + Math.random() * 0.12;
      }
    }
  }

  // ---- Expressive Lively Character Rig Animations ----

  private setEyelidClosure(rig: CoworkerRig, amount: number): void {
    const c = THREE.MathUtils.clamp(amount, 0, 1);
    const sy = Math.max(0.06, c * 1.15);
    const py = 0.33 - c * 0.03;
    rig.leftLid.scale.y = sy;
    rig.rightLid.scale.y = sy;
    rig.leftLid.position.y = py;
    rig.rightLid.position.y = py;
  }

  private animateCoworkerRig(actor: CoworkerActor, dt: number): void {
    const { rig, desk, state } = actor;
    const seat = getSeatWorldCoords(actor.profile);

    actor.jumpBounce = Math.max(0, actor.jumpBounce - dt * 1.9);
    actor.wakeAnimTimer = Math.max(0, actor.wakeAnimTimer - dt);
    actor.knockAnimTimer = Math.max(0, actor.knockAnimTimer - dt);
    actor.knockShake = Math.max(0, actor.knockShake - dt * 2.4);
    actor.cheerCooldown = Math.max(0, actor.cheerCooldown - dt);

    // Natural randomized eye blink cycle
    actor.blinkTimer -= dt;
    if (actor.blinkTimer <= 0) {
      actor.blinkLeft = 0.14;
      actor.blinkTimer = 2.2 + ((actor.profile.id * 0.9 + Math.random() * 2.5) % 3.1);
    }
    if (actor.blinkLeft > 0) actor.blinkLeft = Math.max(0, actor.blinkLeft - dt);
    const isBlinking = actor.blinkLeft > 0;

    const isStanding =
      state === 'walking_to_tea' ||
      state === 'brewing_tea' ||
      state === 'walking_back' ||
      state === 'roaming';
    const isWalking =
      state === 'walking_to_tea' ||
      state === 'walking_back' ||
      (state === 'roaming' && actor.netMoving);

    actor.seatBlend = THREE.MathUtils.damp(actor.seatBlend, isStanding ? 0 : 1, 9.5, dt);

    // Rolling chair kicks back slightly on startled wake-up & slides back when standing up
    const wakeRecoil =
      actor.wakeAnimTimer > 0.85
        ? Math.sin(((1.3 - actor.wakeAnimTimer) / 0.45) * Math.PI) * 0.28
        : 0;
    const desiredChairZ = isStanding ? desk.chairRestZ + 0.44 : desk.chairRestZ + wakeRecoil;
    const desiredChairRot = isStanding
      ? actor.profile.id % 2 === 0
        ? 0.36
        : -0.36
      : wakeRecoil * (actor.profile.id % 2 === 0 ? 0.65 : -0.65);
    desk.chairGroup.position.z = THREE.MathUtils.damp(
      desk.chairGroup.position.z,
      desiredChairZ,
      6.5,
      dt,
    );
    desk.chairGroup.rotation.y = THREE.MathUtils.damp(
      desk.chairGroup.rotation.y,
      desiredChairRot,
      6.5,
      dt,
    );

    // Desk vibration on physical "Knock-Knock!"
    desk.group.position.x =
      actor.profile.deskX +
      (actor.knockShake > 0 ? Math.sin(this.animTime * 60) * actor.knockShake * 0.11 : 0);

    // Vertical step bounce + startled jump hop
    const walkBob = isWalking ? Math.abs(Math.sin(actor.walkCycle)) * 0.1 : 0;
    let wakeHop = 0;
    if (actor.wakeAnimTimer > 0.88) {
      const p = (1.3 - actor.wakeAnimTimer) / 0.42;
      wakeHop = Math.sin(p * Math.PI) * 0.44;
    }
    const hop =
      wakeHop > 0
        ? wakeHop
        : Math.sin(actor.jumpBounce * Math.PI * 2.5) * actor.jumpBounce * 0.36;
    rig.root.position.set(actor.posX, hop + walkBob, actor.posZ);
    rig.root.rotation.y = actor.facingY;

    rig.bodyPivot.position.y = THREE.MathUtils.lerp(0.68, 0.5, actor.seatBlend);

    let lArmZ = 0;
    let rArmZ = 0;
    let lForeX = 0.22;
    let rForeX = 0.22;
    let torsoY = 0;
    let torsoZ = 0;
    let headY = 0;
    let lidAmt = isBlinking ? 1 : 0;

    if (isStanding) {
      rig.headGroup.visible = true;
    }

    if (isWalking) {
      const swing = Math.sin(actor.walkCycle) * 0.72;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.74;
      lForeX = 0.35 + Math.max(0, -swing) * 0.45;
      torsoY = swing * 0.14;
      torsoZ = Math.cos(actor.walkCycle) * 0.04;

      if (state === 'walking_back') {
        rig.rightArm.rotation.x = 0.72 + Math.sin(actor.walkCycle * 2) * 0.05;
        rForeX = 0.65;
        rig.heldMug.visible = true;
        rig.boostHalo.visible = true;
        rig.boostHalo.scale.setScalar(1 + Math.sin(this.animTime * 8) * 0.08);
      } else {
        rig.rightArm.rotation.x = swing * 0.74;
        rForeX = 0.35 + Math.max(0, swing) * 0.45;
        rig.heldMug.visible = false;
        rig.boostHalo.visible = false;
      }

      rig.torsoGroup.rotation.x = THREE.MathUtils.damp(
        rig.torsoGroup.rotation.x,
        state === 'walking_to_tea' ? -0.15 : 0.04,
        8,
        dt,
      );
      rig.headGroup.rotation.x = THREE.MathUtils.damp(
        rig.headGroup.rotation.x,
        state === 'walking_to_tea' ? -0.22 : 0.05,
        8,
        dt,
      );
      rig.headGroup.rotation.z = Math.sin(actor.walkCycle) * 0.06;
      if (state === 'walking_to_tea') lidAmt = Math.max(lidAmt, 0.55);
    } else if (state === 'roaming') {
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
      rig.leftArm.rotation.x = THREE.MathUtils.damp(
        rig.leftArm.rotation.x,
        0.08 + Math.sin(this.animTime * 2.2 + actor.profile.id) * 0.05,
        8,
        dt,
      );
      rig.rightArm.rotation.x = THREE.MathUtils.damp(
        rig.rightArm.rotation.x,
        0.08 - Math.sin(this.animTime * 2.2 + actor.profile.id) * 0.05,
        8,
        dt,
      );
      lArmZ = 0.08;
      rArmZ = -0.08;
      lForeX = 0.25;
      rForeX = 0.25;
      rig.torsoGroup.rotation.x = THREE.MathUtils.damp(rig.torsoGroup.rotation.x, -0.02, 8, dt);
      torsoZ = Math.sin(this.animTime * 1.9 + actor.profile.id) * 0.035;
      headY = Math.sin(this.animTime * 1.1 + actor.scanPhase) * 0.25;
      rig.headGroup.rotation.x = Math.sin(this.animTime * 2.0) * 0.04;
      rig.headGroup.rotation.z = Math.sin(this.animTime * 1.4) * 0.04;
      rig.heldMug.visible = false;
      rig.boostHalo.visible = actor.teaBoostLeft > 0;
    } else if (state === 'brewing_tea') {
      actor.facingY = dampAngle(actor.facingY, -Math.PI / 2, 10, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, dt);
      rig.leftArm.rotation.x = 0.62 + Math.sin(this.animTime * 6) * 0.08;
      rig.rightArm.rotation.x = 0.92 + Math.sin(this.animTime * 9.5) * 0.14;
      lForeX = 0.55;
      rForeX = 0.65 + Math.cos(this.animTime * 12) * 0.22;
      rig.torsoGroup.rotation.x = THREE.MathUtils.damp(rig.torsoGroup.rotation.x, -0.14, 8, dt);
      torsoZ = Math.sin(this.animTime * 3.8) * 0.05;
      rig.headGroup.rotation.x = -0.18 + Math.sin(this.animTime * 4) * 0.06;
      rig.headGroup.rotation.z = Math.sin(this.animTime * 3.5) * 0.08;
      rig.heldMug.visible = false;
      rig.boostHalo.visible = actor.cheered;
    } else {
      // Seated at workstation aligned with face-to-face row yaw! (PI for top row facing camera, 0 for bottom row)
      actor.facingY = dampAngle(actor.facingY, seat.yaw, 10, dt);
      rig.leftLeg.rotation.x = THREE.MathUtils.lerp(0, 1.38, actor.seatBlend);
      rig.rightLeg.rotation.x = THREE.MathUtils.lerp(0, 1.38, actor.seatBlend);
      rig.heldMug.visible = false;
      rig.boostHalo.visible = false;

      // Hide player's own head in seated first-person Desk POV so camera never clips inside!
      const hideHead =
        this.phase === 'playing' &&
        this.cameraPreset === 'desk_pov' &&
        actor.profile.id === this.myCoworkerId;
      rig.headGroup.visible = !hideHead;

      if (state === 'napping') {
        // Secretly ducked low behind the dual monitors!
        rig.bodyPivot.position.y = 0.26;
        lidAmt = 1;
        rig.torsoGroup.rotation.x = THREE.MathUtils.damp(
          rig.torsoGroup.rotation.x,
          -0.94 + Math.sin(this.animTime * 1.9) * 0.03,
          9,
          dt,
        );
        rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, -0.58, 9, dt);
        rig.headGroup.rotation.z = 0.18;
        rig.leftArm.rotation.x = 1.15;
        rig.rightArm.rotation.x = 1.15;
        lForeX = 0.65;
        rForeX = 0.65;

        desk.sleepSprites.forEach((sp, i) => {
          sp.visible = !hideHead;
          const t = (this.animTime * 0.52 + i * 0.33) % 1;
          sp.position.set(0.15 + Math.sin(t * 4 + i) * 0.14, 1.2 + t * 0.72, 0.42);
          const sc = 0.16 + t * 0.18;
          sp.scale.set(sc, sc, 1);
          (sp.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.72;
        });
      } else if (state === 'asleep') {
        lidAmt = 1;
        rig.torsoGroup.rotation.x = THREE.MathUtils.damp(
          rig.torsoGroup.rotation.x,
          -0.78 + Math.sin(this.animTime * 2.0 + actor.profile.id) * 0.035,
          7,
          dt,
        );
        rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, -0.46, 7, dt);
        rig.headGroup.rotation.z = 0.25 + Math.sin(this.animTime * 2.2) * 0.05;
        rig.leftArm.rotation.x = 1.02;
        rig.rightArm.rotation.x = 1.02;
        lForeX = 0.55;
        rForeX = 0.55;

        desk.sleepSprites.forEach((sp, i) => {
          sp.visible = true;
          const t = (this.animTime * 0.55 + i * 0.33) % 1;
          sp.position.set(0.2 + Math.sin(t * 5 + i) * 0.18, 1.55 + t * 1.15, 0.35);
          const sc = 0.24 + t * 0.26;
          sp.scale.set(sc, sc, 1);
          (sp.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.92;
        });
      } else if (actor.wakeAnimTimer > 0 && state === 'working') {
        lidAmt = 0;
        if (actor.wakeAnimTimer > 0.88) {
          // Phase 1: Startled jump flail
          rig.torsoGroup.rotation.x = THREE.MathUtils.damp(rig.torsoGroup.rotation.x, 0.14, 18, dt);
          rig.headGroup.rotation.x = 0.22;
          rig.headGroup.rotation.z = Math.sin(this.animTime * 34) * 0.16;
          rig.leftArm.rotation.x = 2.08;
          rig.rightArm.rotation.x = 2.08;
          lArmZ = 0.85;
          rArmZ = -0.85;
          lForeX = 0.18;
          rForeX = 0.18;
        } else {
          // Phase 2: Big relieved overhead stretch!
          const s = Math.sin((actor.wakeAnimTimer / 0.88) * Math.PI);
          rig.torsoGroup.rotation.x = THREE.MathUtils.damp(
            rig.torsoGroup.rotation.x,
            0.22 * s,
            10,
            dt,
          );
          torsoZ = Math.sin(this.animTime * 4.5) * 0.12 * s;
          rig.headGroup.rotation.x = 0.24 * s;
          rig.headGroup.rotation.z = Math.sin(this.animTime * 3.8) * 0.14 * s;
          rig.leftArm.rotation.x = THREE.MathUtils.lerp(0.65, 2.88, s);
          rig.rightArm.rotation.x = THREE.MathUtils.lerp(0.65, 2.88, s);
          lArmZ = 0.34 * s;
          rArmZ = -0.34 * s;
          lForeX = THREE.MathUtils.lerp(0.68, 0.08, s);
          rForeX = THREE.MathUtils.lerp(0.68, 0.08, s);
        }
      } else if (state === 'drowsy') {
        // Heavy slow head droop + sudden startled micro-jerk awake + closing eyelids
        const droopCycle = (this.animTime * 0.52 + actor.profile.id * 0.29) % 1;
        const droop =
          droopCycle < 0.82
            ? Math.pow(droopCycle / 0.82, 1.8)
            : Math.max(0, 1 - (droopCycle - 0.82) / 0.18);
        lidAmt = Math.max(lidAmt, 0.48 + droop * 0.5);

        rig.torsoGroup.rotation.x = THREE.MathUtils.damp(
          rig.torsoGroup.rotation.x,
          -0.16 - droop * 0.28,
          9,
          dt,
        );
        torsoZ = Math.sin(this.animTime * 1.65 + actor.profile.id) * 0.14;
        rig.headGroup.rotation.x = -0.06 - droop * 0.52;
        rig.headGroup.rotation.z = Math.sin(this.animTime * 1.7 + actor.profile.id) * 0.24;
        rig.leftArm.rotation.x = 0.65 + Math.sin(this.animTime * 3.2) * 0.04;
        rig.rightArm.rotation.x = 0.65 - Math.sin(this.animTime * 3.2) * 0.04;
        lForeX = 0.55 + Math.sin(this.animTime * 3.8) * 0.06;
        rForeX = 0.55 - Math.sin(this.animTime * 3.8) * 0.06;
      } else if (isAlertState(state)) {
        // Frustrated head-shake side-to-side ("Ajib bat to, abar account chole gelo!") + exasperated hands!
        lidAmt = 0.18;
        rig.torsoGroup.rotation.x = THREE.MathUtils.damp(rig.torsoGroup.rotation.x, 0.09, 8, dt);
        torsoZ = Math.sin(this.animTime * 7.5 + actor.profile.id) * 0.09;
        headY = Math.sin(this.animTime * 13.5 + actor.profile.id) * 0.52;
        rig.headGroup.rotation.x = 0.12;
        rig.headGroup.rotation.z = Math.sin(this.animTime * 9) * 0.12;
        rig.leftArm.rotation.x = 2.25 + Math.sin(this.animTime * 10) * 0.22;
        rig.rightArm.rotation.x = 2.25 - Math.sin(this.animTime * 10) * 0.22;
        lArmZ = 0.48;
        rArmZ = -0.48;
        lForeX = 0.4 + Math.sin(this.animTime * 14) * 0.24;
        rForeX = 0.4 - Math.sin(this.animTime * 14) * 0.24;
      } else {
        // Energetic keyboard typing with rhythmic sway, dual-monitor head scan & fluttering forearms
        const boost = actor.teaBoostLeft > 0;
        const spd = boost ? 1.85 : 1.0;
        const t = this.animTime * spd + actor.profile.id * 1.13;

        rig.torsoGroup.rotation.x = THREE.MathUtils.damp(
          rig.torsoGroup.rotation.x,
          -0.09 + Math.sin(t * 3.6) * (boost ? 0.06 : 0.032),
          10,
          dt,
        );
        torsoZ = Math.sin(t * 2.1) * (boost ? 0.075 : 0.042);
        torsoY = Math.sin(t * 1.05) * 0.05;

        headY = Math.sin(this.animTime * 0.85 + actor.scanPhase) * 0.28;
        rig.headGroup.rotation.x = -0.05 + Math.sin(t * 4.4) * (boost ? 0.085 : 0.052);
        rig.headGroup.rotation.z = Math.sin(t * 2.2) * (boost ? 0.07 : 0.045);

        rig.leftArm.rotation.x = 0.56 + Math.sin(t * 9.5) * 0.09;
        rig.rightArm.rotation.x = 0.56 - Math.sin(t * 9.5 + 0.9) * 0.09;
        lArmZ = 0.1;
        rArmZ = -0.1;
        lForeX = 0.72 + Math.sin(t * 19.5) * (boost ? 0.26 : 0.18);
        rForeX = 0.72 + Math.cos(t * 21.0) * (boost ? 0.26 : 0.18);
      }
    }

    // Physical double-tap table knock overlay on the player's right arm!
    if (actor.knockAnimTimer > 0) {
      const kPhase = ((0.55 - actor.knockAnimTimer) / 0.55) * Math.PI * 4;
      const tap = Math.abs(Math.sin(kPhase));
      rig.rightArm.rotation.x = 1.05 + tap * 0.65;
      rForeX = 0.45 + (1 - tap) * 0.55;
      rig.torsoGroup.rotation.x = -0.22;
    }

    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, lArmZ, 12, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, rArmZ, 12, dt);
    rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, lForeX, 18, dt);
    rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, rForeX, 18, dt);
    rig.torsoGroup.rotation.y = THREE.MathUtils.damp(rig.torsoGroup.rotation.y, torsoY, 10, dt);
    rig.torsoGroup.rotation.z = THREE.MathUtils.damp(rig.torsoGroup.rotation.z, torsoZ, 10, dt);
    rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, headY, 9, dt);
    this.setEyelidClosure(rig, lidAmt);

    // Floating spinning alert meshes & Tea Boost desk ring
    if (desk.lockAlert.visible) {
      desk.lockAlert.rotation.y += dt * 2.2;
      desk.lockAlert.position.y = 2.1 + Math.sin(this.animTime * 5) * 0.12;
    }
    if (desk.warnAlert.visible) {
      desk.warnAlert.rotation.y += dt * 2.2;
      desk.warnAlert.position.y = 2.1 + Math.sin(this.animTime * 5) * 0.12;
    }
    if (desk.hammerAlert.visible) {
      desk.hammerAlert.rotation.y += dt * 2.4;
      desk.hammerAlert.position.y = 2.12 + Math.sin(this.animTime * 5.4) * 0.12;
    }
    if (desk.leadPing.visible) {
      desk.leadPing.rotation.y += dt * 2.8;
      desk.leadPing.position.y = 1.95 + Math.sin(this.animTime * 6.5) * 0.1;
    }
    const showBoost = actor.teaBoostLeft > 0 && !isStanding;
    desk.deskMug.visible = showBoost;
    desk.boostRing.visible = showBoost;
    if (showBoost) {
      desk.boostRing.scale.setScalar(1 + Math.sin(this.animTime * 5 + actor.profile.id) * 0.05);
    }

    // Hover highlight ring on desk
    const isHovered = this.hoveredDeskId === actor.profile.id && this.phase === 'playing';
    desk.hoverRingMat.opacity = THREE.MathUtils.damp(
      desk.hoverRingMat.opacity,
      isHovered ? 0.78 : 0,
      14,
      dt,
    );
    if (state === 'asleep') desk.hoverRingMat.color.setHex(0xc084fc);
    else if (isAlertState(state)) desk.hoverRingMat.color.setHex(0xf87171);
    else if (state === 'drowsy') desk.hoverRingMat.color.setHex(0xfbbf24);
    else desk.hoverRingMat.color.setHex(0x38bdf8);
  }

  // ---- Per-Frame Simulation ----

  private updateSimulation(rawDt: number): void {
    const dt = Math.min(rawDt, 0.08);
    this.animTime += dt;

    // Click-to-walk target ring fade
    if (this.walkMarker.visible) {
      if (this.clickWalkPath.length === 0) {
        this.walkMarkerLife = Math.max(0, this.walkMarkerLife - dt * 3.5);
        if (this.walkMarkerLife <= 0) this.walkMarker.visible = false;
      } else {
        this.walkMarkerLife = 0.85 + Math.sin(this.animTime * 8) * 0.15;
      }
      const wm = this.walkMarker.material as THREE.MeshBasicMaterial;
      wm.opacity = this.walkMarkerLife * 0.8;
      this.walkMarker.scale.setScalar(0.92 + Math.sin(this.animTime * 8) * 0.1);
    }

    // Dhaka skyline rooftop red beacons
    const blink = Math.sin(this.animTime * 2.7) > 0.15 ? 1 : 0.25;
    for (const bm of this.room.beaconMats) {
      bm.color.setRGB(blink, 0.2 * blink, 0.35 * blink);
    }

    // 3D Tea Corner Kettle Tilt & Pouring Stream
    const brewer = this.actors.find((a) => a.state === 'brewing_tea');
    const isBrewing = Boolean(brewer);
    const brewRatio = brewer ? THREE.MathUtils.clamp(brewer.brewTimer / BREW_DURATION, 0, 1) : 0;
    const pouringPhase = isBrewing && brewRatio > 0.12 && brewRatio < 0.88;
    this.kettleTilt = THREE.MathUtils.damp(this.kettleTilt, pouringPhase ? -0.68 : 0, 8, dt);
    this.teaCorner.kettlePivot.rotation.x = this.kettleTilt;
    this.teaCorner.kettlePivot.position.y = 1.18 + Math.abs(this.kettleTilt) * 0.36;
    this.teaCorner.kettleGlowMat.emissiveIntensity = isBrewing
      ? 1.9 + Math.sin(this.animTime * 16) * 0.4
      : 0.55;
    this.teaCorner.pourStream.visible = pouringPhase;
    if (pouringPhase) {
      const wobble = 0.85 + Math.sin(this.animTime * 28) * 0.2;
      this.teaCorner.pourStream.scale.set(wobble, 1, wobble);
    }
    this.teaCorner.brewCupLiquid.position.y = 1.19 + brewRatio * 0.17;
    this.teaCorner.floorRingMat.opacity = THREE.MathUtils.damp(
      this.teaCorner.floorRingMat.opacity,
      this.teaCornerHovered ? 0.95 : isBrewing ? 0.82 : 0.42,
      10,
      dt,
    );
    this.teaLight.intensity = THREE.MathUtils.damp(
      this.teaLight.intensity,
      isBrewing ? 24 : this.teaCornerHovered ? 21 : 15.5,
      6,
      dt,
    );

    // Rising steam puffs at Tea Corner
    for (const sp of this.steamPuffs) {
      if (sp.isBrewBoost && !isBrewing) {
        (sp.sprite.material as THREE.SpriteMaterial).opacity = THREE.MathUtils.damp(
          (sp.sprite.material as THREE.SpriteMaterial).opacity,
          0,
          8,
          dt,
        );
        continue;
      }
      sp.age += dt * (isBrewing ? 1.45 : 1);
      if (sp.age >= sp.life) {
        sp.age = 0;
        sp.driftX = (Math.random() - 0.5) * 0.34;
        sp.driftZ = (Math.random() - 0.5) * 0.28;
      }
      const t = sp.age / sp.life;
      const orig = this.teaCorner.steamOrigins[sp.originIdx];
      sp.sprite.position.set(
        orig.x + sp.driftX * t + Math.sin(this.animTime * 2.5 + t * 5) * 0.06,
        orig.y + t * (sp.isBrewBoost ? 1.5 : 1.05),
        orig.z + sp.driftZ * t,
      );
      const sc = (sp.isBrewBoost ? 0.34 : 0.22) + t * (sp.isBrewBoost ? 0.65 : 0.45);
      sp.sprite.scale.set(sc, sc, 1);
      (sp.sprite.material as THREE.SpriteMaterial).opacity =
        Math.sin(t * Math.PI) * (sp.isBrewBoost ? 0.65 : 0.42);
    }

    // Update burst particles
    let pDirty = false;
    for (let i = 0; i < PARTICLE_POOL; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      pDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= 12.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += dt * 7;
      p.ry += dt * 8;
      const fade = 1 - p.life / p.maxLife;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.rx, p.ry, 0);
      _dummy.scale.setScalar(p.scale * fade);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (pDirty) this.particleMesh.instanceMatrix.needsUpdate = true;

    // Smooth Evening Dusk -> Starry Night -> Soft Early Dawn Sky & Lighting
    this.updateSkyAndLighting(dt);

    // Patrolling 3D Team Lead along center aisle + CEO Boss / Biryani Delivery / Lofi Radio
    this.updateTeamLeadPatrol(dt);
    this.updateSpecialEventsAndProps(dt);

    // ---- MULTIPLAYER MIRROR & DIRECT LOCAL CONTROL ----
    if (this.networkMode) {
      this.localSelfOverrideTimer = Math.max(0, this.localSelfOverrideTimer - dt);
      const self = this.getSelfActor();
      if (self && this.phase === 'playing') {
        this.updateLocalPlayerControl(self, dt);
        this.updateMarketplaceTasks(dt);
        this.updateSleepAndNapLogic(dt);
        this.monitorRedrawTimer += dt;
        this.redrawPlayerMonitors(false);
      }

      for (const a of this.actors) {
        const isSelf = this.myCoworkerId === a.profile.id;
        const drivingLocally =
          isSelf &&
          this.phase === 'playing' &&
          (this.localSelfOverrideTimer > 0 ||
            this.moveInputX !== 0 ||
            this.moveInputZ !== 0 ||
            this.clickWalkPath.length > 0);

        if (!drivingLocally) {
          const prevX = a.posX;
          const prevZ = a.posZ;
          a.posX = THREE.MathUtils.damp(a.posX, a.netTargetX, 11, dt);
          a.posZ = THREE.MathUtils.damp(a.posZ, a.netTargetZ, 11, dt);
          a.facingY = dampAngle(a.facingY, a.netTargetYaw, 11, dt);
          const moved = Math.hypot(a.posX - prevX, a.posZ - prevZ);
          if (
            a.state === 'walking_to_tea' ||
            a.state === 'walking_back' ||
            (a.state === 'roaming' && (a.netMoving || moved > 0.006))
          ) {
            a.walkCycle += Math.max(moved, dt * 1.4) * 3.1;
          }
        }

        if (a.state === 'brewing_tea') {
          a.brewTimer = Math.min(BREW_DURATION, a.brewTimer + dt * (a.cheered ? 1.85 : 1));
        }

        this.animateCoworkerRig(a, dt);
      }

      this.updateCamera(dt, this.phase === 'title');
      this.hudSyncTimer += dt;
      if (this.hudSyncTimer >= 0.068) {
        this.hudSyncTimer = 0;
        this.emitHUD(false);
      }
      return;
    }

    // ---- TITLE SCREEN LIVE AMBIENT DEMO ----
    if (this.phase === 'title') {
      this.titleDemoTimer -= dt;
      if (this.titleDemoTimer <= 0 && this.activeTeaTripCount() === 0) {
        const demoIdx = this.selectedCoworkerId === 2 ? 3 : 2;
        const demoActor = this.actors[demoIdx];
        if (demoActor && demoActor.state === 'working') {
          this.sendToMakeTea(demoActor, true, false);
        }
        this.titleDemoTimer = 14;
      }
      for (const a of this.actors) {
        if (a.state === 'walking_to_tea') {
          if (this.updateCoworkerMovement(a, dt, 2.9)) {
            a.state = 'brewing_tea';
            a.brewTimer = 0;
          }
        } else if (a.state === 'brewing_tea') {
          a.brewTimer += dt;
          if (a.brewTimer >= BREW_DURATION) {
            a.state = 'walking_back';
            a.waypoints = this.buildPathToDesk(a);
            a.waypointIndex = 0;
          }
        } else if (a.state === 'walking_back') {
          if (this.updateCoworkerMovement(a, dt, 3.3)) {
            a.state = 'working';
            a.teaBoostLeft = 8;
          }
        } else if (a.teaBoostLeft > 0) {
          a.teaBoostLeft = Math.max(0, a.teaBoostLeft - dt);
        }
        this.animateCoworkerRig(a, dt);
      }
      this.updateCamera(dt, true);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 3);
      return;
    }

    // ---- SINGLE PLAYER ACTIVE GAMEPLAY (1 Direct Player + 6 Smart AI Bots) ----
    this.elapsedSec += dt;
    this.celebrationTimer = Math.max(0, this.celebrationTimer - dt);

    if (!this.shiftCompleted && this.elapsedSec >= SHIFT_DURATION_SECONDS) {
      this.shiftCompleted = true;
      this.celebrationTimer = 5.2;
      this.score += 300;
      this.salaryTk += 500;
      this.morale = Math.min(100, this.morale + 30);
      this.audio.playShiftVictory();
      this.spawnBurst(0, 3.0, -1.0, 0xfbbf24, 28);
      this.spawnBurst(4.5, 2.8, -1.0, 0x34d399, 20);
      this.pushBubble('পুরো টিম', 'ভোর ৫:০০ বেজে গেছে, অফিস ছুটি!', 'rush', 0.4, 3.4, -1.5);
      this.emitHUD(true);
    }

    // Fluctuating Daily Market Condition (Normal <-> HOT RUSH High Leads <-> DRY MARKET Low Leads + High Bans)
    if (this.luckEvent === 'normal') {
      this.nextLuckEventIn -= dt;
      if (this.nextLuckEventIn <= 0) {
        const nextEvt: LuckEventType = Math.random() < 0.54 ? 'hot_rush' : 'shadowban';
        this.luckEvent = nextEvt;
        this.luckEventTimeLeft = nextEvt === 'hot_rush' ? 13.0 : 11.5;
        this.audio.playLuckEvent(nextEvt);
        this.actors.forEach((a) => {
          if (a.state === 'working' || a.state === 'drowsy') {
            this.applyDeskMonitor(a, nextEvt === 'hot_rush' ? 'rush' : 'shadowban');
          }
        });
        this.pushBubble(
          'মার্কেট আপডেট',
          nextEvt === 'hot_rush'
            ? pickRandom(TEAM_DIALOGUES.hotRush)
            : pickRandom(TEAM_DIALOGUES.shadowban),
          nextEvt === 'hot_rush' ? 'rush' : 'alert',
          0.4,
          3.4,
          -2.0,
        );
        this.emitHUD(true);
      }
    } else {
      this.luckEventTimeLeft -= dt;
      if (this.luckEventTimeLeft <= 0) {
        this.luckEvent = 'normal';
        this.nextLuckEventIn = 18 + Math.random() * 8;
        this.actors.forEach((a) => {
          if (a.state === 'working' || a.state === 'drowsy') {
            this.applyDeskMonitor(a, 'normal');
          }
        });
        this.emitHUD(true);
      }
    }

    // USA FB Account Bans / Locks / Suspensions Spawner
    const progress = this.elapsedSec / SHIFT_DURATION_SECONDS;
    this.nextAlertIn -= dt * (this.luckEvent === 'shadowban' ? 1.85 : 1);
    if (this.nextAlertIn <= 0) {
      const currentAlerts = this.actors.filter((a) => isAlertState(a.state)).length;
      if (currentAlerts < 2) {
        const eligible = this.actors.filter((a) => a.state === 'working');
        if (eligible.length > 0) {
          const victim = eligible[Math.floor(Math.random() * eligible.length)];
          const roll = Math.random();
          const kind: CoworkerState =
            roll < 0.4 ? 'alert_locked' : roll < 0.72 ? 'alert_suspended' : 'alert_disabled';
          victim.state = kind;
          victim.alertRecoverTimer =
            victim.profile.id === this.myCoworkerId ? 0 : BOT_ALERT_SELF_FIX_SEC + Math.random() * 3.5;
          victim.desk.lockAlert.visible = kind === 'alert_locked';
          victim.desk.warnAlert.visible = kind === 'alert_suspended';
          victim.desk.hammerAlert.visible = kind === 'alert_disabled';
          victim.desk.leadPing.visible = false;
          victim.leadPingShowTimer = 0;
          this.applyDeskMonitor(victim, 'shadowban');
          this.audio.playAlertPop();
          this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.16);
          const pool =
            kind === 'alert_locked'
              ? TEAM_DIALOGUES.accountLocked
              : kind === 'alert_suspended'
                ? TEAM_DIALOGUES.suspended
                : TEAM_DIALOGUES.disabled;
          this.pushBubble(
            victim.profile.name,
            pickRandom(pool),
            'alert',
            victim.profile.deskX,
            2.65,
            victim.profile.deskZ,
          );
        }
      }
      this.nextAlertIn = Math.max(7.2, 13.0 - Math.min(5.0, progress * 3.6)) + Math.random() * 3.5;
    }

    // Drive direct player movement, interactive FB Marketplace monitor tasks, and sleep choice / secret nap!
    const self = this.getSelfActor();
    if (self) {
      this.updateLocalPlayerControl(self, dt);
      this.updateMarketplaceTasks(dt);
      this.updateSleepAndNapLogic(dt);
    }

    let sleepingCount = 0;
    let alertCount = 0;
    const drainBase = 2.45 + Math.min(1.65, progress * 1.0);
    const marketLeadMult =
      this.luckEvent === 'hot_rush' ? 1.65 : this.luckEvent === 'shadowban' ? 0.58 : 1.0;

    for (const a of this.actors) {
      const isPlayer = a.profile.id === this.myCoworkerId;

      if (a.teaBoostLeft > 0) {
        a.teaBoostLeft = Math.max(0, a.teaBoostLeft - dt);
      }

      if (a.leadPingShowTimer > 0) {
        a.leadPingShowTimer = Math.max(0, a.leadPingShowTimer - dt);
        if (a.leadPingShowTimer <= 0) a.desk.leadPing.visible = false;
      }

      if (a.state === 'working') {
        const selfBonus = isPlayer ? 1.25 : 1.0;
        const speedMult = (a.teaBoostLeft > 0 ? 2.0 : 1.0) * marketLeadMult * selfBonus;
        a.leadTimer -= dt * speedMult;
        if (a.leadTimer <= 0) {
          a.leadTimer = 6.2 + Math.random() * 3.2;
          const pts = this.luckEvent === 'hot_rush' ? 20 : 10;
          this.score += pts;
          this.leads += 1;
          if (isPlayer) this.myLeads += 1;
          this.morale = Math.min(100, this.morale + 0.65);
          a.desk.leadPing.visible = true;
          a.leadPingShowTimer = 3.4;
          a.jumpBounce = 0.16;
          this.audio.playLeadPing(a.teaBoostLeft > 0 ? 6 : 1);
          // NO floating lead numbers above coworker heads — leads display on the 3D dual monitors & HUD!
          if (this.leads > 0 && this.leads % 16 === 0) {
            this.pushBubble(
              a.profile.name,
              pickRandom(TEAM_DIALOGUES.leadBurst),
              'good',
              a.profile.deskX,
              2.6,
              a.profile.deskZ,
            );
          }
        }

        // Player drains at a pleasant pace so the sleep-vs-tea decision happens naturally during a shift
        const drain = a.teaBoostLeft > 0 ? drainBase * 0.22 : isPlayer ? drainBase * 0.85 : drainBase;
        a.energy = Math.max(0, a.energy - drain * dt);

        if (a.energy <= 24) {
          if (!isPlayer && !this.guaranteedFirstTeaDone && this.activeTeaTripCount() < 2) {
            this.guaranteedFirstTeaDone = true;
            this.sendToMakeTea(a, false, false);
          } else {
            a.state = 'drowsy';
            a.drowsyTimer = isPlayer ? 6.5 : 3.2 + Math.random() * 1.5;
          }
        }
      } else if (a.state === 'roaming') {
        a.energy = Math.max(10, a.energy - drainBase * 0.28 * dt);
      } else if (a.state === 'drowsy') {
        a.energy = Math.max(0, a.energy - drainBase * 0.45 * dt);
        a.drowsyTimer -= dt;
        if (a.drowsyTimer <= 0) {
          if (!isPlayer) {
            // Smart AI Bot decides whether to walk to Cha Station for tea or nod off at desk!
            const canGoTea = this.activeTeaTripCount() < 2;
            if (canGoTea && Math.random() < 0.6) {
              this.sendToMakeTea(a, false, false);
            } else {
              a.state = 'asleep';
              a.desk.leadPing.visible = false;
              a.leadPingShowTimer = 0;
              this.applyDeskMonitor(a, 'sleep');
              this.audio.playGhostHit();
            }
          } else if (a.energy <= 2) {
            // Player sat idle completely drained -> nods off until pressing WASD / E / Space!
            a.state = 'asleep';
            a.desk.leadPing.visible = false;
            a.leadPingShowTimer = 0;
            this.applyDeskMonitor(a, 'sleep');
            this.audio.playGhostHit();
          }
        }
      } else if (a.state === 'asleep') {
        sleepingCount += 1;
      } else if (isAlertState(a.state)) {
        alertCount += 1;
        // Smart AI Bots slowly switch to a backup FB ID themselves if player is busy elsewhere!
        if (!isPlayer && a.alertRecoverTimer > 0) {
          a.alertRecoverTimer -= dt;
          if (a.alertRecoverTimer <= 0) {
            a.state = 'working';
            a.desk.lockAlert.visible = false;
            a.desk.warnAlert.visible = false;
            a.desk.hammerAlert.visible = false;
            this.applyDeskMonitor(a, this.currentLuckMonitorMode());
            this.audio.playAlertFixed();
            this.spawnBurst(a.profile.deskX, 1.85, a.profile.deskZ, 0x34d399, 10);
            this.pushPopup('ব্যাকআপ আইডি', '#6ee7b7', a.profile.deskX, 2.25, a.profile.deskZ);
            this.pushBubble(
              a.profile.name,
              'বাঁচলাম ভাই, নতুন আইডি ধরছি!',
              'good',
              a.profile.deskX,
              2.6,
              a.profile.deskZ,
            );
          }
        }
      } else if (a.state === 'walking_to_tea') {
        const walkSpd = a.cheered ? 4.8 : isPlayer ? 4.3 : 2.9;
        if (this.updateCoworkerMovement(a, dt, walkSpd)) {
          a.state = 'brewing_tea';
          a.brewTimer = 0;
          a.brewPourSoundPlayed = false;
        }
      } else if (a.state === 'brewing_tea') {
        if (!a.brewPourSoundPlayed && a.brewTimer > 0.18) {
          a.brewPourSoundPlayed = true;
          this.audio.playTeaPour();
        }
        const brewSpd = a.cheered ? 1.85 : 1.0;
        a.brewTimer += dt * brewSpd;
        if (a.brewTimer >= BREW_DURATION) {
          a.state = 'walking_back';
          a.energy = 100;
          a.jumpBounce = 0.42;
          a.waypoints = this.buildPathToDesk(a);
          a.waypointIndex = 0;
          this.teasBrewed += 1;
          this.score += 20;
          this.morale = Math.min(100, this.morale + 5);
          this.audio.playTeaReady();
          this.spawnBurst(
            this.teaCorner.pourOrigin.x,
            1.85,
            this.teaCorner.pourOrigin.z,
            0xfbbf24,
            18,
          );
          this.pushPopup('চা রেডি!', '#fde047', a.posX, 2.35, a.posZ);
          this.pushBubble(
            a.profile.name,
            pickRandom(TEAM_DIALOGUES.teaReady),
            'tea',
            a.posX,
            2.65,
            a.posZ,
          );
        }
      } else if (a.state === 'walking_back') {
        const backSpd = a.cheered ? 5.1 : isPlayer ? 4.6 : 3.55;
        if (this.updateCoworkerMovement(a, dt, backSpd)) {
          const seat = getSeatWorldCoords(a.profile);
          a.state = 'working';
          a.posX = seat.x;
          a.posZ = seat.z;
          a.facingY = seat.yaw;
          a.teaBoostLeft = TEA_BOOST_DURATION;
          a.cheered = false;
          a.leadTimer = Math.min(a.leadTimer, 1.8);
          a.jumpBounce = 0.3;
          this.applyDeskMonitor(a, this.currentLuckMonitorMode());
          this.spawnBurst(a.profile.deskX, 1.45, a.profile.deskZ, 0xfbbf24, 14);
          this.pushPopup('২x চা বুস্ট!', '#fde047', a.profile.deskX, 2.25, a.profile.deskZ);
        }
      }

      this.animateCoworkerRig(a, dt);
    }

    // Keep player's 3D dual monitors freshly rendered with live leads, balance, energy & task timer
    this.monitorRedrawTimer += dt;
    this.redrawPlayerMonitors(false);

    // Drain Team Morale gently when coworkers stay asleep or locked out (balanced for physical walking!)
    const moraleDrain = sleepingCount * 1.4 + alertCount * 1.55;
    if (moraleDrain > 0) {
      this.morale = Math.max(0, this.morale - moraleDrain * dt);
      if (this.morale <= 0) {
        this.phase = 'gameover';
        this.audio.playGameOver();
        this.emitHUD(true);
        return;
      }
    }

    this.updateCamera(dt, false);

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.068) {
      this.hudSyncTimer = 0;
      this.emitHUD(false);
    }
  }

  private updateCamera(dt: number, isTitleSway: boolean): void {
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.6);
    const sAmt = this.prefersReducedMotion ? 0 : this.shakeTrauma * this.shakeTrauma * 0.26;
    const sx = (Math.random() - 0.5) * 2 * sAmt;
    const sy = (Math.random() - 0.5) * 2 * sAmt;

    if (isTitleSway) {
      const sway = this.prefersReducedMotion ? 0 : Math.sin(this.animTime * 0.25) * 1.25;
      _camPosTarget.set(0.75 + sway, 11.4, 17.7);
      _camLookTarget.set(0.45, 1.9, -1.2);
    } else if (this.cameraPreset === 'tea_corner') {
      _camPosTarget.set(1.6 + sx, 6.4 + sy, 6.2);
      _camLookTarget.set(7.4, 1.85, -0.8);
    } else if (this.cameraPreset === 'desk_pov') {
      const self = this.getSelfActor();
      const isSeated =
        self &&
        (self.state === 'working' ||
          self.state === 'drowsy' ||
          self.state === 'asleep' ||
          self.state === 'napping' ||
          isAlertState(self.state));
      if (self && isSeated) {
        // Seated eye-level first-person Desk POV slightly angled over dual monitors looking across the office!
        const fwdZ = self.profile.row === 'back' ? 1 : -1;
        const isNap = self.state === 'napping';
        const eyeX = self.posX;
        const eyeY = isNap ? 1.18 : 1.86;
        const eyeZ = self.posZ - fwdZ * 0.52;
        const baseYaw = self.profile.row === 'back' ? 0 : Math.PI;
        const yaw = baseYaw + this.lookYawOffset;
        const dist = 7.6;
        const lookX = eyeX + Math.sin(yaw) * dist;
        const lookZ = eyeZ + Math.cos(yaw) * dist;
        const lookY = (isNap ? 1.02 : 1.18) + this.lookPitchOffset * dist;
        _camPosTarget.set(eyeX + sx * 0.45, eyeY + sy * 0.45, eyeZ);
        _camLookTarget.set(lookX, lookY, lookZ);
      } else if (self) {
        // Smooth angled 3D follow-overview while standing up / walking / brewing tea!
        _camPosTarget.set(self.posX * 0.35 + 0.55 + sx, 9.6 + sy, 14.8);
        _camLookTarget.set(self.posX * 0.48, 1.55, self.posZ * 0.32 - 0.8);
      } else {
        _camPosTarget.set(0.75 + sx, 11.9 + sy, 17.8);
        _camLookTarget.set(0.45, 1.75, -1.0);
      }
    } else {
      _camPosTarget.set(0.75 + sx, 11.9 + sy, 17.8);
      _camLookTarget.set(0.45, 1.75, -1.0);
    }
    const camLambda = isTitleSway ? 3.0 : this.cameraPreset === 'desk_pov' ? 7.2 : 4.8;
    const camAlpha = 1 - Math.exp(-camLambda * dt);
    this.camera.position.lerp(_camPosTarget, camAlpha);
    _camLookCurrent.lerp(_camLookTarget, camAlpha);
    this.camera.lookAt(_camLookCurrent);
  }

  private emitHUD(force: boolean): void {
    if (!force && this.disposed) return;
    const clock = formatShiftTime(this.elapsedSec);
    const teaScr = this.projectToPct(
      this.teaCorner.signPos.x,
      this.teaCorner.signPos.y,
      this.teaCorner.signPos.z,
    );

    const markers: CoworkerOverlayMarker[] = this.actors.map((a) => {
      const p = this.projectToPct(a.posX, 2.25, a.posZ);
      const isSelf = this.myCoworkerId === a.profile.id;
      const isRemotePlayer = this.networkMode && Boolean(a.ownerPlayerId) && !isSelf;
      return {
        id: a.profile.id,
        name: a.profile.name,
        state: a.state,
        energy: Math.round(a.energy),
        brewProgress: a.state === 'brewing_tea' ? Math.min(1, a.brewTimer / BREW_DURATION) : 0,
        teaBoostLeft: a.teaBoostLeft,
        cheered: a.cheered,
        xPct: p.xPct,
        yPct: p.yPct,
        visible: p.visible,
        ownerPlayerId: this.networkMode ? a.ownerPlayerId : null,
        ownerName: this.networkMode ? a.ownerName : null,
        isSelf,
        isRemotePlayer,
      };
    });

    const self = this.getSelfActor();
    const near = self && this.phase === 'playing' ? this.findBestNearbyTarget(self) : null;
    const isSeatedAtOwnDesk = Boolean(
      self &&
        (self.state === 'working' ||
          self.state === 'drowsy' ||
          self.state === 'asleep' ||
          self.state === 'napping' ||
          isAlertState(self.state)),
    );

    this.callbacks.onHUDUpdate({
      phase: this.phase,
      score: this.score,
      leads: this.leads,
      myLeads: this.myLeads,
      salaryTk: Math.round(this.salaryTk),
      finesCount: this.finesCount,
      finesTotalTk: this.finesTotalTk,
      tasksCompleted: this.tasksCompleted,
      tasksFailed: this.tasksFailed,
      streak: this.streak,
      bestStreak: this.bestStreak,
      morale: Math.round(this.morale),
      myEnergy: self ? Math.round(self.energy) : 100,
      myState: self ? self.state : 'working',
      myTeaBoostLeft: self ? self.teaBoostLeft : 0,
      isSeatedAtOwnDesk,
      showSleepChoice: this.sleepChoiceOpen,
      isNapping: self?.state === 'napping',
      napDangerLevel: this.napDangerLevel,
      fineAlertBanner: this.fineAlertBanner,
      activeTask: this.activeTask ? { ...this.activeTask } : null,
      lastTaskFlash: this.lastTaskFlash
        ? { text: this.lastTaskFlash.text, tone: this.lastTaskFlash.tone }
        : null,
      elapsedSec: this.elapsedSec,
      shiftTimeLabel: clock.label,
      skyPhaseLabel: this.skyPhaseLabel,
      shiftProgress: clock.progress,
      isOvertime: clock.isOvertime,
      shiftCompleted: this.shiftCompleted,
      luckEvent: this.luckEvent,
      luckEventTimeLeft: this.luckEventTimeLeft,
      teasBrewed: this.teasBrewed,
      deskKnocks: this.deskKnocks,
      alertsFixed: this.alertsFixed,
      cheersGiven: this.cheersGiven,
      activeTeaTrips: this.actors.filter(
        (a) =>
          a.state === 'walking_to_tea' ||
          a.state === 'brewing_tea' ||
          a.state === 'walking_back',
      ).length,
      sleepingCount: this.actors.filter((a) => a.state === 'asleep').length,
      alertCount: this.actors.filter((a) => isAlertState(a.state)).length,
      boostedCount: this.actors.filter((a) => a.teaBoostLeft > 0).length,
      shiftCelebrationBanner: this.celebrationTimer > 0,
      teaCornerHovered: this.teaCornerHovered,
      teaCornerScreen: { xPct: teaScr.xPct, yPct: teaScr.yPct },
      markers,
      isMultiplayer: this.networkMode,
      myCoworkerId: this.myCoworkerId,
      nearbyPrompt: near ? { label: near.label, tone: near.tone } : null,
      bossPhase: this.bossPhase,
      bossTimeLeft: Math.max(0, this.bossTimer),
      bossAlertBanner: this.bossAlertBanner,
      bossCaughtCount: this.bossCaughtCount,
      bossFineTotalTk: this.bossFineTotalTk,
      deliveryActive: this.deliveryActive && !this.deliveryCollected,
      deliveryTimeLeft: Math.max(0, this.deliveryTimeLeft),
      deliveryCollected: this.deliveryCollected,
      deliveryBanner: this.deliveryBanner,
      deliveryScreen: this.projectToPct(DOOR_WORLD_POS.x - 0.1, 2.35, DOOR_WORLD_POS.z),
      lofiPlaying: this.audio.isLofiEnabled() && !this.audio.isMuted(),
    });
  }

  /** Software WebGL safe pacing via WebGL2 fenceSync + 80ms breath */
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (st === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = (now - this.lastFrameTs) / 1000;
    this.lastFrameTs = now;

    this.updateSimulation(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.boundPointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    window.removeEventListener('pointercancel', this.boundPointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.boundContextRestored,
    );

    disposeObject3D(this.scene);
    this.room.extraTextures.forEach((t) => t.dispose());
    this.playerMonitors.dispose();
    this.textures.dispose();
    this.envRT.dispose();
    this.audio.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
