import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ArcadeAudio } from './audio';
import {
  buildOfficeDesk,
  buildOfficeEnvironment,
  buildProtagonist,
  buildSpawnItemMesh,
  type DeskRefs,
  type OfficeRefs,
  type ProtagonistRig,
} from './models';
import { createTexturePack, type TexturePack } from './textures';
import {
  BENGALI_LINES,
  formatShiftTime,
  ITEM_CATALOG,
  LANE_POSITIONS,
  pickRandom,
  SHIFT_DURATION_SECONDS,
  type GameHUDState,
  type GamePhase,
  type ItemKind,
  type LaneIndex,
  type LuckEventType,
  type ScorePopupEvent,
  type SpeechBubbleEvent,
} from './types';

interface ActiveItem {
  id: number;
  kind: ItemKind;
  lane: LaneIndex;
  mesh: THREE.Group;
  spinBody: THREE.Object3D | null;
  z: number;
  phaseOffset: number;
  resolved: boolean;
  isAmbient: boolean;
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

interface SteamParticle {
  sprite: THREE.Sprite;
  age: number;
  life: number;
  driftX: number;
  driftZ: number;
}

export interface EngineCallbacks {
  onHUDUpdate: (state: GameHUDState) => void;
  onSpeechBubble: (bubble: SpeechBubbleEvent) => void;
  onScorePopup: (popup: ScorePopupEvent) => void;
  onContextLost: () => void;
  onContextRestored: () => void;
}

// Pre-allocated math helpers to keep render loop GC-free
const _vec3 = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _targetFog = new THREE.Color();
const _targetRail = new THREE.Color();
const _targetBar = new THREE.Color();
const _targetPortal = new THREE.Color();
const _targetKey = new THREE.Color();
const _targetHemiSky = new THREE.Color();
const _targetPadIdle = new THREE.Color(0x0d9488);
const _targetPadActive = new THREE.Color(0x2dd4bf);
const _targetPadFlashGood = new THREE.Color(0x34d399);
const _targetPadFlashBad = new THREE.Color(0xf87171);
const _targetPadFlashGold = new THREE.Color(0xfbbf24);

const TRACK_Y = 0.94;
const SPAWN_Z = -34.2;
const CATCH_Z = 1.45;
const CATCH_WINDOW = 0.92;
const DESPAWN_Z = 3.1;
const PARTICLE_POOL_SIZE = 120;

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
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
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

export class NightShiftEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  public readonly audio: ArcadeAudio;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;
  private textures: TexturePack;

  private hero: ProtagonistRig;
  private desk: DeskRefs;
  private office: OfficeRefs;

  // Dynamic lights
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private portalLight: THREE.PointLight;
  private lampLight: THREE.PointLight;
  private fog: THREE.FogExp2;

  // Particle systems
  private particleMesh: THREE.InstancedMesh;
  private particles: BurstParticle[] = [];
  private steamParticles: SteamParticle[] = [];

  // Active lane objects
  private items: ActiveItem[] = [];
  private nextItemId = 1;
  private nextBubbleId = 1;
  private nextPopupId = 1;

  // Game state
  private phase: GamePhase = 'title';
  private lane: LaneIndex = 1;
  private playerX = 0;
  private playerVelX = 0;
  private score = 0;
  private leads = 0;
  private streak = 0;
  private bestStreak = 0;
  private health = 100;
  private energy = 100;
  private elapsedSec = 0;
  private shiftCompleted = false;
  private celebrationTimer = 0;
  private chaDrunk = 0;
  private hazardsDodged = 0;
  private endReason: 'locked' | 'asleep' | null = null;

  // Luck Events & Buffs
  private luckEvent: LuckEventType = 'normal';
  private luckEventTimeLeft = 0;
  private nextLuckEventIn = 18;
  private lastAppliedMonitorEvent: LuckEventType = 'normal';
  private slowMoTimeLeft = 0;
  private shieldTimeLeft = 0;

  // Spawn & animation timers
  private spawnTimer = 0.7;
  private ambientSpawnTimer = 0.6;
  private animTime = 0;
  private lastFrameTs = 0;
  private hudSyncTimer = 0;
  private bubbleCooldown = 0;

  // Juice / feedback states
  private shakeTrauma = 0;
  private heroBounce = 0;
  private heroHitRecoil = 0;
  private heroArmsUp = 0;
  private padFlashTimers: [number, number, number] = [0, 0, 0];
  private padFlashKind: ['good' | 'bad' | 'gold', 'good' | 'bad' | 'gold', 'good' | 'bad' | 'gold'] = [
    'good',
    'good',
    'good',
  ];

  // Loop & lifecycle
  private frameId = 0;
  private disposed = false;
  private prefersReducedMotion = false;
  private resizeObserver: ResizeObserver;

  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.audio = new ArcadeAudio();
    this.isSoftwareGl = detectSoftwareWebGL();
    this.prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    container.appendChild(this.renderer.domElement);

    // WebGL context listeners
    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      this.callbacks.onContextLost();
    };
    this.boundContextRestored = () => {
      this.callbacks.onContextRestored();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.boundContextRestored, false);

    // Scene & Fog matched to midnight indigo Dhaka sky
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090f24);
    this.fog = new THREE.FogExp2(0x090f24, 0.0115);
    this.scene.fog = this.fog;

    // Mandatory studio reflection environment via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    // Camera: Over-the-desk dynamic 3rd-person arcade view
    const initAspect = width / height;
    const initFov = initAspect < 0.85 ? 64 : initAspect < 1.15 ? 55 : 49;
    this.camera = new THREE.PerspectiveCamera(initFov, initAspect, 0.2, 160);
    this.camera.position.set(0, 4.95, 8.7);
    this.camera.lookAt(0, 1.35, -10.5);

    // 3-Point Warm/Cool Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0x5b86ff, 0x2a1c14, 0.92);
    this.hemiLight.position.set(0, 22, 0);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffd7a8, 1.85);
    this.keyLight.position.set(5.5, 11.5, 8.5);
    this.keyLight.target.position.set(0, 1, -4);
    this.scene.add(this.keyLight.target);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      const d = 14;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.camera.near = 1;
      this.keyLight.shadow.camera.far = 38;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.keyLight);

    // Accent Rim PointLight near the digital portal gateway
    this.portalLight = new THREE.PointLight(0x14b8a6, 18, 36, 1.4);
    this.portalLight.position.set(0, 4.8, -26);
    this.scene.add(this.portalLight);

    // Cozy warm Desk Lamp PointLight on the left wing
    this.lampLight = new THREE.PointLight(0xffb85c, 9, 14, 1.5);
    this.lampLight.position.set(-4.6, 2.5, 2.2);
    this.scene.add(this.lampLight);

    // Procedural Textures & Composite Models
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createTexturePack(maxAniso);

    this.office = buildOfficeEnvironment(this.textures);
    this.scene.add(this.office.group);

    this.desk = buildOfficeDesk(this.textures);
    this.scene.add(this.desk.group);

    this.hero = buildProtagonist(this.textures);
    this.hero.root.position.set(0, 0, 3.25);
    this.scene.add(this.hero.root);

    // Pooled InstancedMesh particle explosion system
    const pGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_POOL_SIZE);
    this.particleMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(PARTICLE_POOL_SIZE * 3),
      3,
    );
    this.particleMesh.frustumCulled = false;
    _dummy.scale.setScalar(0);
    _dummy.updateMatrix();
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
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

    // Rising steam puffs above the desk Tong-er Cha cup
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.steamPuff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      this.scene.add(sprite);
      this.steamParticles.push({
        sprite,
        age: (i / 6) * 2.2,
        life: 2.0 + Math.random() * 0.6,
        driftX: (Math.random() - 0.5) * 0.18,
        driftZ: (Math.random() - 0.5) * 0.14,
      });
    }

    // Seed a couple of appealing ambient 3D items for the live title screen immediately!
    this.spawnItem('lead', 1, -10.5, true);
    this.spawnItem('fb_id', 0, -18.5, true);
    this.spawnItem('cha', 2, -25.5, true);
    this.spawnItem('padlock', 1, -29.5, true);

    // Pre-warm shaders on GPU (skip on software WebGL)
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Responsive sizing
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Start render loop
    this.lastFrameTs = performance.now();
    this.emitHUD(true);
    this.tick();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    // Slightly widen FOV on narrow portrait mobile screens so all 3 lanes & dual monitors remain visible
    const baseFov = width / height < 0.85 ? 64 : width / height < 1.15 ? 55 : 49;
    this.camera.fov = baseFov;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  }

  // ---- Public Gameplay Controls ----

  public startGame(): void {
    this.audio.unlock();
    this.clearItems();

    this.phase = 'playing';
    this.lane = 1;
    this.playerX = LANE_POSITIONS[1];
    this.playerVelX = 0;
    this.score = 0;
    this.leads = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.health = 100;
    this.energy = 100;
    this.elapsedSec = 0;
    this.shiftCompleted = false;
    this.celebrationTimer = 0;
    this.chaDrunk = 0;
    this.hazardsDodged = 0;
    this.endReason = null;

    this.luckEvent = 'normal';
    this.luckEventTimeLeft = 0;
    this.nextLuckEventIn = 17;
    this.applyMonitorTextures('normal');
    this.slowMoTimeLeft = 0;
    this.shieldTimeLeft = 0;
    this.spawnTimer = 0.35;
    this.shakeTrauma = 0;
    this.heroBounce = 0.25;
    this.heroHitRecoil = 0;
    this.heroArmsUp = 0;
    this.bubbleCooldown = 0;

    // Immediate welcoming first lead right down the center lane!
    this.spawnItem('lead', 1, -20, false);
    this.spawnItem('lead', 0, -29, false);

    this.pushSpeechBubble('US shift-er raja amra!', 'good', true);
    this.audio.playLeadPing(2);
    this.emitHUD(true);
  }

  public returnToTitle(): void {
    this.clearItems();
    this.phase = 'title';
    this.lane = 1;
    this.luckEvent = 'normal';
    this.slowMoTimeLeft = 0;
    this.shieldTimeLeft = 0;
    this.applyMonitorTextures('normal');
    this.spawnItem('lead', 1, -12, true);
    this.spawnItem('fb_id', 0, -20, true);
    this.spawnItem('cha', 2, -28, true);
    this.emitHUD(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.emitHUD(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastFrameTs = performance.now();
      this.emitHUD(true);
    }
  }

  public moveLane(delta: -1 | 1): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    const next = THREE.MathUtils.clamp(this.lane + delta, 0, 2) as LaneIndex;
    if (next !== this.lane) {
      this.lane = next;
      this.audio.playLaneMove(next);
      this.emitHUD(true);
    }
  }

  public setLane(target: LaneIndex): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    if (target !== this.lane) {
      this.lane = target;
      this.audio.playLaneMove(target);
      this.emitHUD(true);
    }
  }

  public toggleMute(): boolean {
    return this.audio.toggleMute();
  }

  // ---- Internal Spawning & FX ----

  private clearItems(): void {
    for (const item of this.items) {
      this.scene.remove(item.mesh);
      disposeObject3D(item.mesh);
    }
    this.items = [];
  }

  private spawnItem(kind: ItemKind, lane: LaneIndex, z = SPAWN_Z, isAmbient = false): void {
    const mesh = buildSpawnItemMesh(kind, this.textures);
    mesh.position.set(LANE_POSITIONS[lane], TRACK_Y, z);
    const spinBody = mesh.getObjectByName('spinBody') ?? null;
    this.scene.add(mesh);
    this.items.push({
      id: this.nextItemId++,
      kind,
      lane,
      mesh,
      spinBody,
      z,
      phaseOffset: Math.random() * Math.PI * 2,
      resolved: false,
      isAmbient,
    });
  }

  private pickHazardKind(): ItemKind {
    const r = Math.random();
    if (this.luckEvent === 'shadowban') {
      if (r < 0.38) return 'padlock';
      if (r < 0.64) return 'hammer';
      if (r < 0.84) return 'warning';
      return 'ghost';
    }
    if (r < 0.34) return 'padlock';
    if (r < 0.58) return 'warning';
    if (r < 0.78) return 'hammer';
    return 'ghost';
  }

  private pickGoodKind(): ItemKind {
    const r = Math.random();
    // Assist player with Tong-er Cha / Coffee when getting sleepy!
    const lowEnergyBonus = this.energy < 42 ? 0.19 : this.energy < 65 ? 0.08 : 0;
    const lowHealthBonus = this.health < 48 ? 0.1 : 0;

    if (r < 0.08 + lowEnergyBonus) {
      return Math.random() < 0.6 ? 'cha' : 'coffee';
    }
    if (r < 0.2 + lowEnergyBonus + lowHealthBonus) {
      return 'proxy';
    }
    if (r < 0.34 + lowEnergyBonus + lowHealthBonus) {
      return 'fb_id';
    }
    return 'lead';
  }

  private spawnWave(): void {
    const progress = Math.min(1.6, this.elapsedSec / SHIFT_DURATION_SECONDS);
    const lanes: LaneIndex[] = [0, 1, 2];
    // Shuffle lanes
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }

    if (this.luckEvent === 'hot_rush') {
      // Shower of green leads & golden FB IDs with occasional dodgeable lock!
      const primary = Math.random() < 0.22 ? 'fb_id' : 'lead';
      this.spawnItem(primary, lanes[0]);
      if (Math.random() < 0.55) {
        this.spawnItem(Math.random() < 0.28 ? this.pickHazardKind() : 'lead', lanes[1]);
      }
      return;
    }

    if (this.luckEvent === 'shadowban') {
      // High lock risk! Always leave at least 1 safe lane open!
      this.spawnItem(this.pickHazardKind(), lanes[0]);
      if (Math.random() < 0.58) {
        this.spawnItem(this.pickHazardKind(), lanes[1]);
        // Reward bold players with a proxy or lead in the safe lane occasionally
        if (Math.random() < 0.52) {
          this.spawnItem(Math.random() < 0.36 ? 'proxy' : this.pickGoodKind(), lanes[2]);
        }
      } else {
        this.spawnItem(this.pickGoodKind(), lanes[1]);
      }
      return;
    }

    // Normal Dhaka night-shift wave
    const hazardChance = THREE.MathUtils.lerp(0.32, 0.52, Math.min(1, progress));
    const doubleChance = THREE.MathUtils.lerp(0.28, 0.62, Math.min(1, progress));

    if (Math.random() < hazardChance) {
      this.spawnItem(this.pickHazardKind(), lanes[0]);
      if (Math.random() < doubleChance) {
        // Either a collectible beside the hazard, or a second hazard (never 3 hazards!)
        if (Math.random() < 0.65) {
          this.spawnItem(this.pickGoodKind(), lanes[1]);
        } else {
          this.spawnItem(this.pickHazardKind(), lanes[1]);
          if (Math.random() < 0.45) {
            this.spawnItem(this.pickGoodKind(), lanes[2]);
          }
        }
      }
    } else {
      this.spawnItem(this.pickGoodKind(), lanes[0]);
      if (Math.random() < doubleChance * 0.7) {
        this.spawnItem(Math.random() < 0.6 ? this.pickHazardKind() : 'lead', lanes[1]);
      }
    }
  }

  private spawnParticleBurst(x: number, y: number, z: number, colorHex: number, count = 16): void {
    let spawned = 0;
    _color.setHex(colorHex);
    for (let i = 0; i < PARTICLE_POOL_SIZE && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 0.4;
        p.y = y + (Math.random() - 0.5) * 0.35;
        p.z = z + (Math.random() - 0.5) * 0.3;
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.4 + Math.random() * 4.8;
        p.vx = Math.cos(angle) * speed;
        p.vy = 2.8 + Math.random() * 5.2;
        p.vz = Math.sin(angle) * speed * 0.65 + 0.8;
        p.rx = Math.random() * Math.PI;
        p.ry = Math.random() * Math.PI;
        p.scale = 0.7 + Math.random() * 0.9;
        p.life = 0;
        p.maxLife = 0.48 + Math.random() * 0.34;
        this.particleMesh.setColorAt(i, _color);
        spawned++;
      }
    }
    if (spawned > 0 && this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private projectToPct(wx: number, wy: number, wz: number): { xPct: number; yPct: number } {
    _vec3.set(wx, wy, wz);
    _vec3.project(this.camera);
    const xPct = THREE.MathUtils.clamp((_vec3.x * 0.5 + 0.5) * 100, 14, 86);
    const yPct = THREE.MathUtils.clamp((-_vec3.y * 0.5 + 0.5) * 100, 14, 78);
    return { xPct, yPct };
  }

  private pushSpeechBubble(
    text: string,
    tone: SpeechBubbleEvent['tone'],
    force = false,
  ): void {
    if (!force && this.bubbleCooldown > 0) return;
    this.bubbleCooldown = force ? 1.5 : 2.3;
    const { xPct, yPct } = this.projectToPct(this.playerX, 2.95, 3.2);
    this.callbacks.onSpeechBubble({
      id: this.nextBubbleId++,
      text,
      tone,
      xPct,
      yPct,
    });
  }

  private pushScorePopup(text: string, color: string, lane: LaneIndex): void {
    const { xPct, yPct } = this.projectToPct(LANE_POSITIONS[lane], 2.05, 1.55);
    this.callbacks.onScorePopup({
      id: this.nextPopupId++,
      text,
      color,
      xPct,
      yPct,
    });
  }

  private getMultiplier(): number {
    const streakMult = 1 + Math.min(3, Math.floor(this.streak / 5)) * 0.5;
    const rushMult = this.luckEvent === 'hot_rush' ? 2 : 1;
    return streakMult * rushMult;
  }

  private applyMonitorTextures(event: LuckEventType): void {
    if (this.lastAppliedMonitorEvent === event) return;
    this.lastAppliedMonitorEvent = event;
    const lTex = this.textures.monitorLeft[event];
    const rTex = this.textures.monitorRight[event];
    this.desk.leftScreenMat.map = lTex;
    this.desk.leftScreenMat.emissiveMap = lTex;
    this.desk.leftScreenMat.needsUpdate = true;
    this.desk.rightScreenMat.map = rTex;
    this.desk.rightScreenMat.emissiveMap = rTex;
    this.desk.rightScreenMat.needsUpdate = true;
  }

  private handleCatch(item: ActiveItem): void {
    const lx = LANE_POSITIONS[item.lane];
    const mult = this.getMultiplier();
    const meta = ITEM_CATALOG[item.kind];

    if (meta.category === 'collectible' || meta.category === 'powerup') {
      this.streak += 1;
      if (this.streak > this.bestStreak) this.bestStreak = this.streak;
      this.heroBounce = 0.34;
      this.padFlashTimers[item.lane] = 0.32;

      if (item.kind === 'lead') {
        const pts = Math.round(10 * mult);
        this.score += pts;
        this.leads += 1;
        this.energy = Math.min(100, this.energy + 1.5);
        this.padFlashKind[item.lane] = 'good';
        this.spawnParticleBurst(lx, 1.9, CATCH_Z, 0x10b981, 14);
        this.pushScorePopup(`+${pts} LEAD`, '#34d399', item.lane);
        this.audio.playLeadPing(this.streak);
        if (this.streak > 0 && this.streak % 7 === 0) {
          this.pushSpeechBubble(pickRandom(BENGALI_LINES.streak), 'good');
        }
      } else if (item.kind === 'fb_id') {
        const pts = Math.round(35 * mult);
        this.score += pts;
        this.leads += 2;
        this.health = Math.min(100, this.health + 8);
        this.heroArmsUp = 0.55;
        this.padFlashKind[item.lane] = 'gold';
        this.spawnParticleBurst(lx, 1.9, CATCH_Z, 0xfbbf24, 22);
        this.pushScorePopup(`+${pts} USA ID`, '#fde047', item.lane);
        this.audio.playGoldenChime();
        this.pushSpeechBubble(pickRandom(BENGALI_LINES.fbId), 'good');
      } else if (item.kind === 'proxy') {
        const pts = Math.round(20 * mult);
        this.score += pts;
        this.health = Math.min(100, this.health + 14);
        this.shieldTimeLeft = Math.max(this.shieldTimeLeft, 6.0);
        this.padFlashKind[item.lane] = 'good';
        this.spawnParticleBurst(lx, 1.9, CATCH_Z, 0x38bdf8, 20);
        this.pushScorePopup(`+${pts} SHIELD`, '#7dd3fc', item.lane);
        this.audio.playProxyShield();
        this.pushSpeechBubble(pickRandom(BENGALI_LINES.proxy), 'good');
      } else if (item.kind === 'cha') {
        const pts = Math.round(25 * mult);
        this.score += pts;
        this.energy = Math.min(100, this.energy + 30);
        this.slowMoTimeLeft = Math.max(this.slowMoTimeLeft, 5.0);
        this.chaDrunk += 1;
        this.heroArmsUp = 0.7;
        this.padFlashKind[item.lane] = 'gold';
        this.spawnParticleBurst(lx, 1.95, CATCH_Z, 0xfbbf24, 24);
        this.pushScorePopup(`CHA! SLOW-MO`, '#fde68a', item.lane);
        this.audio.playTeaSip();
        this.pushSpeechBubble(pickRandom(BENGALI_LINES.cha), 'power', true);
      } else if (item.kind === 'coffee') {
        const pts = Math.round(30 * mult);
        this.score += pts;
        this.energy = Math.min(100, this.energy + 38);
        this.slowMoTimeLeft = Math.max(this.slowMoTimeLeft, 5.5);
        this.chaDrunk += 1;
        this.heroArmsUp = 0.7;
        this.padFlashKind[item.lane] = 'gold';
        this.spawnParticleBurst(lx, 1.95, CATCH_Z, 0xfb923c, 24);
        this.pushScorePopup(`COFFEE! +38`, '#fdba74', item.lane);
        this.audio.playTeaSip();
        this.pushSpeechBubble(pickRandom(BENGALI_LINES.coffee), 'power', true);
      }
      return;
    }

    // Hazard collision! Check Proxy Shield first
    if (this.shieldTimeLeft > 0) {
      this.shieldTimeLeft = 0;
      this.hazardsDodged += 1;
      this.padFlashTimers[item.lane] = 0.35;
      this.padFlashKind[item.lane] = 'good';
      this.spawnParticleBurst(lx, 1.9, CATCH_Z, 0x38bdf8, 22);
      this.pushScorePopup('SHIELDED!', '#7dd3fc', item.lane);
      this.audio.playShieldBlock();
      this.pushSpeechBubble(pickRandom(BENGALI_LINES.shieldBlock), 'good', true);
      return;
    }

    // Take hazard hit
    this.streak = 0;
    this.heroHitRecoil = 0.55;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + (item.kind === 'hammer' ? 0.92 : 0.68));
    this.padFlashTimers[item.lane] = 0.42;
    this.padFlashKind[item.lane] = 'bad';

    if (item.kind === 'ghost') {
      this.energy = Math.max(0, this.energy - 24);
      this.spawnParticleBurst(lx, 1.9, CATCH_Z, 0xa855f7, 20);
      this.pushScorePopup('-24 AWAKE', '#d8b4fe', item.lane);
      this.audio.playGhostHit();
      this.pushSpeechBubble(pickRandom(BENGALI_LINES.ghost), 'bad', true);
    } else if (item.kind === 'warning') {
      this.health = Math.max(0, this.health - 18);
      this.energy = Math.max(0, this.energy - 8);
      this.spawnParticleBurst(lx, 1.9, CATCH_Z, 0xf97316, 20);
      this.pushScorePopup('-18 WARN', '#fdba74', item.lane);
      this.audio.playLockAlarm();
      this.pushSpeechBubble(pickRandom(BENGALI_LINES.warning), 'bad', true);
    } else if (item.kind === 'hammer') {
      this.health = Math.max(0, this.health - 28);
      this.spawnParticleBurst(lx, 1.9, CATCH_Z, 0xdc2626, 26);
      this.pushScorePopup('-28 BANNED', '#fca5a5', item.lane);
      this.audio.playLockAlarm();
      this.pushSpeechBubble(pickRandom(BENGALI_LINES.hammer), 'bad', true);
    } else {
      // padlock
      this.health = Math.max(0, this.health - 24);
      this.spawnParticleBurst(lx, 1.9, CATCH_Z, 0xef4444, 22);
      this.pushScorePopup('-24 LOCKED', '#fca5a5', item.lane);
      this.audio.playLockAlarm();
      this.pushSpeechBubble(pickRandom(BENGALI_LINES.lock), 'bad', true);
    }

    if (this.health <= 0) {
      this.triggerGameOver('locked');
    } else if (this.energy <= 0) {
      this.triggerGameOver('asleep');
    }
  }

  private triggerGameOver(reason: 'locked' | 'asleep'): void {
    this.phase = 'gameover';
    this.endReason = reason;
    this.slowMoTimeLeft = 0;
    this.audio.playGameOver();
    this.emitHUD(true);
  }

  private updateSimulation(rawDt: number): void {
    const dt = Math.min(rawDt, 0.08);
    this.animTime += dt;

    // Gentle blinking of Dhaka skyline rooftop red beacons & Wi-Fi router LED
    const beaconBlink = Math.sin(this.animTime * 2.8) > 0.15 ? 1 : 0.25;
    for (const mat of this.office.beaconMats) {
      mat.color.setRGB(1.0 * beaconBlink, 0.2 * beaconBlink, 0.35 * beaconBlink);
    }
    this.desk.routerLedMat.emissiveIntensity =
      Math.sin(this.animTime * 9.5) > 0 ? 1.8 : 0.35;

    // Rising steam puffs above desk Tong-er Cha cup
    for (const sp of this.steamParticles) {
      sp.age += dt;
      if (sp.age >= sp.life) {
        sp.age = 0;
        sp.driftX = (Math.random() - 0.5) * 0.24;
        sp.driftZ = (Math.random() - 0.5) * 0.18;
      }
      const t = sp.age / sp.life;
      sp.sprite.position.set(
        this.desk.chaCupWorldOrigin.x + sp.driftX * t + Math.sin(this.animTime * 2.1 + t * 5) * 0.04,
        this.desk.chaCupWorldOrigin.y + t * 0.95,
        this.desk.chaCupWorldOrigin.z + sp.driftZ * t,
      );
      const s = 0.22 + t * 0.48;
      sp.sprite.scale.set(s, s, 1);
      (sp.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.45;
    }

    // Update burst particles (runs even on gameover for smooth finish)
    let anyParticleUpdated = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyParticleUpdated = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= 14.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += dt * 7;
      p.ry += dt * 9;
      const fade = 1 - p.life / p.maxLife;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.rx, p.ry, 0);
      _dummy.scale.setScalar(p.scale * fade);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (anyParticleUpdated) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }

    // Dynamic Room Lighting Damping based on Daily Luck Events & Slow-Mo Focus
    if (this.luckEvent === 'hot_rush') {
      _targetFog.setHex(0x081e1a);
      _targetRail.setHex(0xfbbf24);
      _targetBar.setHex(0x34d399);
      _targetPortal.setHex(0xf59e0b);
      _targetKey.setHex(0xffe7a8);
      _targetHemiSky.setHex(0x34d399);
    } else if (this.luckEvent === 'shadowban') {
      _targetFog.setHex(0x1f0a16);
      _targetRail.setHex(0xef4444);
      _targetBar.setHex(0xf43f5e);
      _targetPortal.setHex(0xef4444);
      _targetKey.setHex(0xffb4b4);
      _targetHemiSky.setHex(0x9333ea);
    } else if (this.slowMoTimeLeft > 0) {
      _targetFog.setHex(0x161224);
      _targetRail.setHex(0xfbbf24);
      _targetBar.setHex(0xfde68a);
      _targetPortal.setHex(0xfbbf24);
      _targetKey.setHex(0xffe2a6);
      _targetHemiSky.setHex(0xf59e0b);
    } else {
      _targetFog.setHex(0x090f24);
      _targetRail.setHex(0x14b8a6);
      _targetBar.setHex(0x38bdf8);
      _targetPortal.setHex(0x14b8a6);
      _targetKey.setHex(0xffd7a8);
      _targetHemiSky.setHex(0x5b86ff);
    }

    const colorAlpha = 1 - Math.exp(-3.2 * dt);
    this.fog.color.lerp(_targetFog, colorAlpha);
    (this.scene.background as THREE.Color).lerp(_targetFog, colorAlpha);
    this.keyLight.color.lerp(_targetKey, colorAlpha);
    this.hemiLight.color.lerp(_targetHemiSky, colorAlpha);
    this.portalLight.color.lerp(_targetPortal, colorAlpha);
    this.office.portalRingMat.emissive.lerp(_targetPortal, colorAlpha);
    this.office.portalRingMat.color.lerp(_targetPortal, colorAlpha);
    for (const rm of this.office.laneRailMats) {
      rm.emissive.lerp(_targetRail, colorAlpha);
      rm.color.lerp(_targetRail, colorAlpha);
    }
    for (const bm of this.office.ceilingBarMats) {
      bm.emissive.lerp(_targetBar, colorAlpha);
    }

    // Active play vs ambient title animation
    if (this.phase === 'title') {
      // Scroll lane lazily
      this.textures.laneTrack.offset.y += dt * 0.42;
      this.ambientSpawnTimer -= dt;
      if (this.ambientSpawnTimer <= 0) {
        this.ambientSpawnTimer = 1.65;
        const previewKinds: ItemKind[] = ['lead', 'fb_id', 'proxy', 'cha', 'coffee', 'padlock', 'ghost'];
        const kind = previewKinds[Math.floor(Math.random() * previewKinds.length)];
        const lane = Math.floor(Math.random() * 3) as LaneIndex;
        this.spawnItem(kind, lane, SPAWN_Z, true);
      }
      this.advanceItems(dt, 7.2);

      // Gentle idle hero typing & chair sway
      this.playerX = THREE.MathUtils.damp(this.playerX, Math.sin(this.animTime * 0.55) * 0.45, 4, dt);
      this.hero.root.position.x = this.playerX;
      this.hero.chairSwivel.rotation.y = Math.sin(this.animTime * 0.8) * 0.14;
      this.hero.torsoGroup.position.y = 0.22 + Math.sin(this.animTime * 4.5) * 0.025;
      this.hero.headGroup.rotation.y = Math.sin(this.animTime * 0.9) * 0.18;
      this.hero.headGroup.rotation.x = Math.sin(this.animTime * 2.2) * 0.05;
      this.hero.leftArm.rotation.x = Math.sin(this.animTime * 10) * 0.08;
      this.hero.rightArm.rotation.x = -Math.sin(this.animTime * 10) * 0.08;
      this.hero.shieldDome.visible = false;
      this.hero.focusHalo.visible = false;

      // Subtle living title camera breathing
      const sway = this.prefersReducedMotion ? 0 : Math.sin(this.animTime * 0.35) * 0.85;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, sway, 3, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 4.95 + Math.cos(this.animTime * 0.4) * 0.14, 3, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 8.75, 3, dt);
      this.camera.lookAt(sway * 0.2, 1.45, -10.5);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      // Keep camera calmly damped
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.8);
      if (this.phase === 'gameover') {
        this.hero.headGroup.rotation.x = THREE.MathUtils.damp(this.hero.headGroup.rotation.x, 0.42, 4, dt);
        this.hero.torsoGroup.rotation.z = THREE.MathUtils.damp(this.hero.torsoGroup.rotation.z, 0.18, 4, dt);
      }
      return;
    }

    // ---- PLAYING STATE ----
    this.elapsedSec += dt;
    this.bubbleCooldown = Math.max(0, this.bubbleCooldown - dt);
    this.slowMoTimeLeft = Math.max(0, this.slowMoTimeLeft - dt);
    this.shieldTimeLeft = Math.max(0, this.shieldTimeLeft - dt);
    this.celebrationTimer = Math.max(0, this.celebrationTimer - dt);

    // Check 6:00 AM Shift Completion milestone!
    if (!this.shiftCompleted && this.elapsedSec >= SHIFT_DURATION_SECONDS) {
      this.shiftCompleted = true;
      this.celebrationTimer = 4.5;
      this.score += 300;
      this.health = Math.min(100, this.health + 25);
      this.energy = Math.min(100, this.energy + 30);
      this.heroArmsUp = 1.2;
      this.spawnParticleBurst(0, 2.5, 1.5, 0xfbbf24, 28);
      this.spawnParticleBurst(-2.3, 2.4, 1.5, 0x10b981, 18);
      this.spawnParticleBurst(2.3, 2.4, 1.5, 0x38bdf8, 18);
      this.audio.playShiftVictory();
      this.pushSpeechBubble(pickRandom(BENGALI_LINES.shiftComplete), 'rush', true);
      this.emitHUD(true);
    }

    // Gentle Awake/Energy drain throughout the night shift
    const progress = this.elapsedSec / SHIFT_DURATION_SECONDS;
    const drainRate = 2.6 + Math.min(1.6, progress * 0.9);
    const effectiveDrain = this.slowMoTimeLeft > 0 ? drainRate * 0.25 : drainRate;
    this.energy = Math.max(0, this.energy - effectiveDrain * dt);
    if (this.energy <= 0) {
      this.triggerGameOver('asleep');
      return;
    }

    // Dynamic Daily Luck Events scheduler
    if (this.luckEvent === 'normal') {
      this.nextLuckEventIn -= dt;
      if (this.nextLuckEventIn <= 0) {
        const nextEvt: LuckEventType = Math.random() < 0.54 ? 'hot_rush' : 'shadowban';
        this.luckEvent = nextEvt;
        this.luckEventTimeLeft = nextEvt === 'hot_rush' ? 11.5 : 10.5;
        this.applyMonitorTextures(nextEvt);
        this.audio.playLuckEvent(nextEvt);
        if (nextEvt === 'hot_rush') {
          this.pushSpeechBubble(pickRandom(BENGALI_LINES.hotRush), 'rush', true);
        } else {
          this.pushSpeechBubble(pickRandom(BENGALI_LINES.shadowban), 'bad', true);
        }
        this.emitHUD(true);
      }
    } else {
      this.luckEventTimeLeft -= dt;
      if (this.luckEventTimeLeft <= 0) {
        this.luckEvent = 'normal';
        this.luckEventTimeLeft = 0;
        this.nextLuckEventIn = 17 + Math.random() * 7;
        this.applyMonitorTextures('normal');
        this.emitHUD(true);
      }
    }

    // World speed with progressive escalation + slow-mo time dilation
    const baseSpeed = 12.2 + Math.min(11.5, progress * 6.8);
    const eventSpeedMult = this.luckEvent === 'hot_rush' ? 1.14 : this.luckEvent === 'shadowban' ? 1.07 : 1.0;
    const slowMult = this.slowMoTimeLeft > 0 ? 0.52 : 1.0;
    const worldSpeed = baseSpeed * eventSpeedMult * slowMult;

    // Scroll digital track chevrons smoothly toward player
    this.textures.laneTrack.offset.y += (worldSpeed * dt) / 7.24;

    // Spawn waves
    this.spawnTimer -= dt * slowMult;
    if (this.spawnTimer <= 0) {
      this.spawnWave();
      const baseInterval = Math.max(0.56, 1.12 - Math.min(0.46, progress * 0.34));
      this.spawnTimer = this.luckEvent === 'hot_rush' ? baseInterval * 0.78 : baseInterval;
    }

    // Advance & check collisions for all lane items
    this.advanceItems(dt, worldSpeed);

    // Smooth protagonist gliding across lanes with realistic chair swivel & lean
    const targetX = LANE_POSITIONS[this.lane];
    const prevX = this.playerX;
    this.playerX = THREE.MathUtils.damp(this.playerX, targetX, 15.5, dt);
    this.playerVelX = (this.playerX - prevX) / Math.max(0.0001, dt);
    this.hero.root.position.x = this.playerX;

    this.heroBounce = Math.max(0, this.heroBounce - dt * 1.6);
    this.heroHitRecoil = Math.max(0, this.heroHitRecoil - dt * 2.2);
    this.heroArmsUp = Math.max(0, this.heroArmsUp - dt * 1.4);

    // Rotating chair swivels dynamically into lane velocity!
    const desiredSwivel = THREE.MathUtils.clamp(-this.playerVelX * 0.048, -0.52, 0.52);
    const recoilSpin = this.heroHitRecoil > 0 ? Math.sin(this.animTime * 38) * this.heroHitRecoil * 0.65 : 0;
    this.hero.chairSwivel.rotation.y = THREE.MathUtils.damp(
      this.hero.chairSwivel.rotation.y,
      desiredSwivel + recoilSpin,
      14,
      dt,
    );
    const leanZ = THREE.MathUtils.clamp(-this.playerVelX * 0.024, -0.24, 0.24);
    this.hero.torsoGroup.rotation.z = THREE.MathUtils.damp(this.hero.torsoGroup.rotation.z, leanZ, 12, dt);
    this.hero.torsoGroup.rotation.x = THREE.MathUtils.damp(
      this.hero.torsoGroup.rotation.x,
      this.heroHitRecoil * 0.35 - 0.06,
      12,
      dt,
    );
    this.hero.torsoGroup.position.y =
      0.22 + Math.sin(this.animTime * 8) * 0.02 + Math.sin(this.heroBounce * Math.PI * 3) * this.heroBounce * 0.28;

    // Sleepy head bob when energy < 28%
    const sleepySway = this.energy < 28 ? Math.sin(this.animTime * 2.6) * 0.24 : 0;
    const sleepyDroop = this.energy < 28 ? 0.2 : 0;
    this.hero.headGroup.rotation.z = THREE.MathUtils.damp(this.hero.headGroup.rotation.z, sleepySway, 6, dt);
    this.hero.headGroup.rotation.x = THREE.MathUtils.damp(this.hero.headGroup.rotation.x, sleepyDroop, 6, dt);

    // Expressive arm typing / celebratory raise
    if (this.heroArmsUp > 0) {
      const lift = -Math.min(1, this.heroArmsUp * 2.2) * 1.55;
      this.hero.leftArm.rotation.x = THREE.MathUtils.damp(this.hero.leftArm.rotation.x, lift, 16, dt);
      this.hero.rightArm.rotation.x = THREE.MathUtils.damp(this.hero.rightArm.rotation.x, lift, 16, dt);
    } else {
      this.hero.leftArm.rotation.x = Math.sin(this.animTime * 16) * 0.14;
      this.hero.rightArm.rotation.x = -Math.sin(this.animTime * 16) * 0.14;
    }

    // Shield dome & Cha Focus golden halo
    this.hero.shieldDome.visible = this.shieldTimeLeft > 0;
    if (this.hero.shieldDome.visible) {
      this.hero.shieldDome.rotation.y += dt * 1.4;
      this.hero.shieldDome.rotation.x += dt * 0.7;
    }
    this.hero.focusHalo.visible = this.slowMoTimeLeft > 0;
    if (this.hero.focusHalo.visible) {
      const pulse = 1 + Math.sin(this.animTime * 7) * 0.07;
      this.hero.focusHalo.scale.setScalar(pulse);
    }

    // Interactive Desk Catch Pad illumination
    for (let i = 0; i < 3; i++) {
      const mat = this.desk.catchPadMats[i];
      if (this.padFlashTimers[i] > 0) {
        this.padFlashTimers[i] = Math.max(0, this.padFlashTimers[i] - dt);
        const flashCol =
          this.padFlashKind[i] === 'bad'
            ? _targetPadFlashBad
            : this.padFlashKind[i] === 'gold'
              ? _targetPadFlashGold
              : _targetPadFlashGood;
        mat.color.copy(flashCol);
        mat.emissive.copy(flashCol);
        mat.emissiveIntensity = 2.0;
      } else {
        const isCurrent = this.lane === i;
        mat.color.lerp(isCurrent ? _targetPadActive : _targetPadIdle, 1 - Math.exp(-12 * dt));
        mat.emissive.lerp(isCurrent ? _targetPadActive : _targetPadIdle, 1 - Math.exp(-12 * dt));
        mat.emissiveIntensity = THREE.MathUtils.damp(mat.emissiveIntensity, isCurrent ? 1.15 : 0.28, 12, dt);
      }
    }

    // Dynamic 3D Camera tracking + tilt + FOV punch + damped trauma shake
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.1);
    const shakeAmt = this.prefersReducedMotion ? 0 : this.shakeTrauma * this.shakeTrauma * 0.42;
    const shakeX = (Math.random() - 0.5) * 2 * shakeAmt;
    const shakeY = (Math.random() - 0.5) * 2 * shakeAmt;

    const camTargetX = this.playerX * 0.28 + shakeX;
    const camTargetY = 4.88 + shakeY;
    const camTargetZ = this.slowMoTimeLeft > 0 ? 8.15 : this.luckEvent === 'hot_rush' ? 8.95 : 8.6;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, camTargetX, 7.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, camTargetY, 10, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, camTargetZ, 5, dt);
    this.camera.lookAt(this.playerX * 0.14, 1.32, -10.5);
    if (!this.prefersReducedMotion) {
      this.camera.rotation.z += THREE.MathUtils.clamp(-this.playerVelX * 0.0024, -0.028, 0.028);
    }

    // Throttled HUD state sync (~16 Hz during continuous timers)
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.065) {
      this.hudSyncTimer = 0;
      this.emitHUD(false);
    }
  }

  private advanceItems(dt: number, speed: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.z += speed * dt;
      item.mesh.position.z = item.z;

      if (item.spinBody) {
        // Bob & spin nicely for rich 3D low-poly silhouette read
        item.spinBody.position.y = 1.05 + Math.sin(this.animTime * 4.2 + item.phaseOffset) * 0.14;
        if (item.kind === 'ghost') {
          item.spinBody.rotation.y = Math.sin(this.animTime * 2.5 + item.phaseOffset) * 0.35;
        } else if (item.kind === 'hammer') {
          item.spinBody.rotation.y += dt * 2.4;
          item.spinBody.rotation.x = Math.sin(this.animTime * 5 + item.phaseOffset) * 0.25;
        } else {
          item.spinBody.rotation.y += dt * 1.65;
        }
      }

      // Scale-in smoothly when emerging from the glowing marketplace gateway
      if (item.z < -30) {
        const sc = THREE.MathUtils.clamp((item.z - SPAWN_Z) / 4.2, 0.05, 1);
        item.mesh.scale.setScalar(sc);
      } else {
        item.mesh.scale.setScalar(1);
      }

      // Collision check at the player's desk catch pad
      if (!item.isAmbient && !item.resolved && Math.abs(item.z - CATCH_Z) <= CATCH_WINDOW) {
        const playerDistX = Math.abs(this.playerX - LANE_POSITIONS[item.lane]);
        if (item.lane === this.lane || playerDistX < 0.85) {
          item.resolved = true;
          this.handleCatch(item);
          this.scene.remove(item.mesh);
          disposeObject3D(item.mesh);
          this.items.splice(i, 1);
          this.emitHUD(true);
          continue;
        }
      }

      // Despawn past desk
      if (item.z > DESPAWN_Z) {
        if (!item.isAmbient && !item.resolved) {
          const meta = ITEM_CATALOG[item.kind];
          if (meta.category === 'hazard') {
            this.hazardsDodged += 1;
            if (this.luckEvent === 'shadowban') {
              this.score += 5;
            }
          }
        }
        this.scene.remove(item.mesh);
        disposeObject3D(item.mesh);
        this.items.splice(i, 1);
      }
    }
  }

  private emitHUD(force: boolean): void {
    if (!force && this.disposed) return;
    const clock = formatShiftTime(this.elapsedSec);
    this.callbacks.onHUDUpdate({
      phase: this.phase,
      score: this.score,
      leads: this.leads,
      streak: this.streak,
      bestStreak: this.bestStreak,
      multiplier: this.getMultiplier(),
      health: Math.round(this.health),
      energy: Math.round(this.energy),
      lane: this.lane,
      elapsedSec: this.elapsedSec,
      shiftTimeLabel: clock.label,
      shiftProgress: clock.progress,
      isOvertime: clock.isOvertime,
      shiftCompleted: this.shiftCompleted,
      luckEvent: this.luckEvent,
      luckEventTimeLeft: this.luckEventTimeLeft,
      slowMoTimeLeft: this.slowMoTimeLeft,
      shieldTimeLeft: this.shieldTimeLeft,
      chaDrunk: this.chaDrunk,
      hazardsDodged: this.hazardsDodged,
      endReason: this.endReason,
      shiftCelebrationBanner: this.celebrationTimer > 0,
    });
  }

  /**
   * Software-WebGL-safe frame pacing using WebGL2 fenceSync + 80ms breath.
   * Ensures headless / software-GL environments never starve the main thread.
   */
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
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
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
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.boundContextRestored);

    this.clearItems();
    disposeObject3D(this.scene);
    this.textures.dispose();
    this.envRT.dispose();
    this.audio.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
