import * as THREE from 'three';
import { buildSpawnItemMesh } from './models';
import type { TexturePack } from './textures';
import type { CoworkerProfile } from './teamTypes';

export interface TeaCornerRig {
  group: THREE.Group;
  kettlePivot: THREE.Group;
  kettleGlowMat: THREE.MeshStandardMaterial;
  pourStream: THREE.Mesh;
  brewCupLiquid: THREE.Mesh;
  floorRingMat: THREE.MeshBasicMaterial;
  hitbox: THREE.Mesh;
  steamOrigins: THREE.Vector3[];
  standAnchor: THREE.Vector3;
  pourOrigin: THREE.Vector3;
  signPos: THREE.Vector3;
}

export interface LofiRadioRig {
  root: THREE.Group;
  hitMesh: THREE.Mesh;
  eqBars: THREE.Mesh[];
  woofers: THREE.Mesh[];
  dialMat: THREE.MeshBasicMaterial;
  ledMat: THREE.MeshBasicMaterial;
}

export interface CeoBossRig {
  root: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  alertRingMat: THREE.MeshBasicMaterial;
}

export interface DeliveryGuyRig {
  root: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  foodTray: THREE.Group;
  steamMeshes: THREE.Mesh[];
  pickupRingMat: THREE.MeshBasicMaterial;
  hitMesh: THREE.Mesh;
}

export interface TeamOfficeRoomRefs {
  group: THREE.Group;
  floorMesh: THREE.Mesh;
  ceilingBarMats: THREE.MeshStandardMaterial[];
  beaconMats: THREE.MeshBasicMaterial[];
  skyMat: THREE.MeshBasicMaterial;
  skyHorizonMat: THREE.MeshBasicMaterial;
  skySunMat: THREE.MeshBasicMaterial;
  skySunMesh: THREE.Mesh;
  moonMat: THREE.MeshBasicMaterial;
  moonCutMat: THREE.MeshBasicMaterial;
  moonGroup: THREE.Group;
  starMat: THREE.MeshBasicMaterial;
  warmWinMat: THREE.MeshStandardMaterial;
  coolWinMat: THREE.MeshStandardMaterial;
  doorPivot: THREE.Group;
  doorStripMat: THREE.MeshBasicMaterial;
  doorHitMesh: THREE.Mesh;
  lofiRadio: LofiRadioRig;
  extraTextures: THREE.CanvasTexture[];
}

export interface TeamLeadRig {
  root: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  visionConeMat: THREE.MeshBasicMaterial;
}

export interface PlayerMonitorPack {
  leftTex: THREE.CanvasTexture;
  rightTex: THREE.CanvasTexture;
  drawLeft: (opts: {
    leads: number;
    myLeads: number;
    salaryTk: number;
    energy: number;
    boostLeft: number;
    shiftTime: string;
    luck: 'normal' | 'hot_rush' | 'shadowban';
    isNapping: boolean;
  }) => void;
  drawRight: (opts: {
    alertMode: 'none' | 'locked' | 'suspended' | 'disabled';
    taskTitle: string | null;
    taskDetail: string | null;
    taskCity: string | null;
    taskProgress: number; // 0..1 remaining
    taskSecLeft: number;
    rewardLeads: number;
    flashText: string | null;
    flashTone: 'good' | 'bad';
    pulsePhase: number;
  }) => void;
  dispose: () => void;
}

export interface DeskStationRig {
  group: THREE.Group;
  chairGroup: THREE.Group;
  screenMatL: THREE.MeshStandardMaterial;
  screenMatR: THREE.MeshStandardMaterial;
  deskMug: THREE.Group;
  boostRing: THREE.Mesh;
  hoverRingMat: THREE.MeshBasicMaterial;
  lockAlert: THREE.Group;
  warnAlert: THREE.Group;
  hammerAlert: THREE.Group;
  leadPing: THREE.Group;
  sleepSprites: THREE.Sprite[];
  deskHitbox: THREE.Mesh;
  chairRestZ: number;
}

export interface CoworkerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftLid: THREE.Mesh;
  rightLid: THREE.Mesh;
  heldMug: THREE.Group;
  boostHalo: THREE.Mesh;
  playerRing: THREE.Mesh;
  charHitbox: THREE.Mesh;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function makeMetabrizNeonTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 256);

  // Deep brushed architectural slate backdrop with subtle radial cyan/amber glow
  const bg = ctx.createLinearGradient(0, 0, 1024, 256);
  bg.addColorStop(0, '#071022');
  bg.addColorStop(0.5, '#0b1832');
  bg.addColorStop(1, '#091124');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);

  // Soft ambient halo behind emblem & text
  const cyanHalo = ctx.createRadialGradient(178, 126, 12, 178, 126, 150);
  cyanHalo.addColorStop(0, 'rgba(34, 211, 238, 0.34)');
  cyanHalo.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = cyanHalo;
  ctx.fillRect(0, 0, 420, 256);

  const amberHalo = ctx.createRadialGradient(845, 118, 10, 845, 118, 140);
  amberHalo.addColorStop(0, 'rgba(251, 191, 36, 0.28)');
  amberHalo.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = amberHalo;
  ctx.fillRect(620, 0, 404, 256);

  // Subtle horizontal tech circuit lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, 34);
  ctx.lineTo(996, 34);
  ctx.moveTo(28, 222);
  ctx.lineTo(996, 222);
  ctx.stroke();

  // Outer sleek glowing frame
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 6;
  ctx.shadowColor = '#06b6d4';
  ctx.shadowBlur = 18;
  ctx.strokeRect(14, 14, 996, 228);

  // Hexagonal Tech Emblem on left (cx = 164, cy = 128, r = 68)
  const cx = 164;
  const cy = 128;
  const r = 68;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 6;
    const hx = cx + Math.cos(a) * r;
    const hy = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(hx, hy);
    else ctx.lineTo(hx, hy);
  }
  ctx.closePath();
  ctx.fillStyle = '#062033';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#2dd4bf';
  ctx.shadowColor = '#14b8a6';
  ctx.shadowBlur = 24;
  ctx.stroke();

  // Inner stylized geometric "M" circuit emblem
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy + 28);
  ctx.lineTo(cx - 34, cy - 26);
  ctx.lineTo(cx, cy + 8);
  ctx.lineTo(cx + 34, cy - 26);
  ctx.lineTo(cx + 34, cy + 28);
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fef3c7';
  ctx.shadowColor = '#fbbf24';
  ctx.shadowBlur = 20;
  ctx.stroke();

  // Glowing accent circuit nodes
  const nodes: [number, number, string][] = [
    [cx - 34, cy - 26, '#38bdf8'],
    [cx, cy + 8, '#fbbf24'],
    [cx + 34, cy - 26, '#38bdf8'],
  ];
  nodes.forEach(([nx, ny, col]) => {
    ctx.beginPath();
    ctx.arc(nx, ny, 7, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 14;
    ctx.fill();
  });
  ctx.restore();

  // Bold glowing "Metabriz" logotype
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = '900 108px "Bricolage Grotesque", "Plus Jakarta Sans", sans-serif';
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = 28;
  ctx.fillStyle = '#f0fdfa';
  ctx.fillText('Metabriz', 266, 114);

  // Crisp glowing amber "IT" tag right after Metabriz
  const metaWidth = ctx.measureText('Metabriz').width;
  const itX = 266 + metaWidth + 24;
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = 28;
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('IT', itX, 114);

  // Subtle horizontal accent rule & Dhaka HQ subtitle
  ctx.shadowBlur = 10;
  ctx.shadowColor = '#14b8a6';
  ctx.fillStyle = '#5eead4';
  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.fillText('DHAKA HQ  ·  USA MARKETPLACE NIGHT SHIFT', 270, 186);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAniso, 8);
  return tex;
}

function makeMetabrizSideSignTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = '#071124';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 7;
  ctx.shadowColor = '#14b8a6';
  ctx.shadowBlur = 16;
  ctx.strokeRect(10, 10, 492, 140);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f0fdfa';
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = 20;
  ctx.font = '900 54px sans-serif';
  ctx.fillText('Metabriz IT', 256, 80);

  ctx.fillStyle = '#fbbf24';
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = 12;
  ctx.font = '700 21px monospace';
  ctx.fillText('DHAKA · 7 PM – 5 AM', 256, 124);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAniso, 8);
  return tex;
}

function makeTeaCornerSignTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 144);
  ctx.fillStyle = '#1b1109';
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 124);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#5eead4';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('METABRIZ IT LOUNGE', 256, 36);
  ctx.shadowColor = '#f59e0b';
  ctx.shadowBlur = 20;
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText('CHA STATION', 256, 84);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('TONG TEA · BLACK COFFEE', 256, 118);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAniso, 8);
  return tex;
}

function makeFloorTileTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#12192e';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#151e36';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 0, 128, 128);
  ctx.strokeRect(0, 128, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 7);
  tex.anisotropy = Math.min(maxAniso, 8);
  return tex;
}

function makeBacksplashTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#291d16';
  ctx.fillRect(0, 0, 256, 128);
  for (let row = 0; row < 4; row++) {
    const offset = row % 2 === 0 ? 0 : 24;
    for (let col = -1; col < 6; col++) {
      ctx.fillStyle = (row + col) % 3 === 0 ? '#4a3525' : '#3d2b1e';
      ctx.fillRect(col * 48 + offset + 2, row * 32 + 2, 44, 28);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = Math.min(maxAniso, 8);
  return tex;
}

function makeMiniMugMesh(isGlowing = false): THREE.Group {
  const g = new THREE.Group();
  const ceramicMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: isGlowing ? 0xf59e0b : 0x000000,
    emissiveIntensity: isGlowing ? 0.45 : 0,
    roughness: 0.22,
  });
  const teaMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    emissive: 0xd97706,
    emissiveIntensity: isGlowing ? 0.9 : 0.35,
    roughness: 0.15,
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.088, 0.2, 10), ceramicMat);
  body.position.y = 0.1;
  g.add(body);
  const stripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.106, 0.1, 0.045, 10),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35 }),
  );
  stripe.position.y = 0.11;
  g.add(stripe);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.015, 10), teaMat);
  top.position.y = 0.195;
  g.add(top);
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.058, 0.016, 6, 8, Math.PI),
    ceramicMat,
  );
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.095, 0.1, 0);
  g.add(handle);
  return g;
}

/**
 * Full cozy 3D Dhaka night IT office floor with panoramic window skyline,
 * stars, crescent moon, wood slats, AC unit, BD flag, potted plants & overhead LED bars.
 */
export function buildTeamOfficeRoom(
  textures: TexturePack,
  maxAniso: number,
): TeamOfficeRoomRefs {
  const group = new THREE.Group();
  const extraTextures: THREE.CanvasTexture[] = [];

  const floorTex = makeFloorTileTexture(maxAniso);
  extraTextures.push(floorTex);

  // Polished night-office tiled floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 19),
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.58,
      metalness: 0.16,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0.4, 0, -0.5);
  floor.receiveShadow = true;
  floor.userData = { hitType: 'floor' };
  group.add(floor);

  // Cozy central walkway runner rug between the two face-to-face rows leading straight to the Cha Station!
  const rugMat = new THREE.MeshStandardMaterial({ color: 0x1d2b4a, roughness: 0.92 });
  const rugBorderMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.85 });
  const mainRunner = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.02, 2.2), rugMat);
  mainRunner.position.set(-0.3, 0.01, -0.95);
  mainRunner.receiveShadow = true;
  group.add(mainRunner);

  const runnerTrimF = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.024, 0.12), rugBorderMat);
  runnerTrimF.position.set(-0.3, 0.012, 0.12);
  group.add(runnerTrimF);
  const runnerTrimB = runnerTrimF.clone();
  runnerTrimB.position.z = -2.02;
  group.add(runnerTrimB);

  // Warm amber mat right in front of the Tea Corner
  const teaMat = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.024, 4.6),
    new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.92 }),
  );
  teaMat.position.set(6.55, 0.012, -1.1);
  teaMat.receiveShadow = true;
  group.add(teaMat);

  // Side walls (Left X = -9.6, Right X = +9.6) — open front for crisp isometric-style view!
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x161f36, roughness: 0.86 });
  const slatMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.65 });
  const baseboardMat = new THREE.MeshStandardMaterial({ color: 0x0a0f1f, roughness: 0.65 });

  // Left wall
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.6, 17.5), wallMat);
  leftWall.position.set(-9.6, 3.8, -0.8);
  group.add(leftWall);
  const leftBase = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.3, 17.5), baseboardMat);
  leftBase.position.set(-9.6, 0.15, -0.8);
  group.add(leftBase);
  for (let z = -7.6; z <= 5.8; z += 1.45) {
    // Leave clean opening around the office entrance door (z ≈ -0.8)
    if (z > -2.0 && z < 0.45) continue;
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.1, 6.2, 0.18), slatMat);
    slat.position.set(-9.34, 3.4, z);
    group.add(slat);
  }

  // Office Entrance Door on Left Wall (z = -0.8) — used by CEO/Boss & 3:00 AM Biryani Delivery Guy!
  const doorFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.4 });
  const doorWoodMat = new THREE.MeshStandardMaterial({ color: 0x4e3120, roughness: 0.48 });
  const doorGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.16,
    roughness: 0.18,
    metalness: 0.25,
    transparent: true,
    opacity: 0.72,
  });
  const doorFrame = new THREE.Group();
  doorFrame.position.set(-9.34, 0, -0.8);
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.25, 0.16), doorFrameMat);
  jambL.position.set(0, 1.625, -0.92);
  const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.25, 0.16), doorFrameMat);
  jambR.position.set(0, 1.625, 0.92);
  const jambTop = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 2.02), doorFrameMat);
  jambTop.position.set(0, 3.22, 0);
  // Dark hallway recess backing behind door
  const hallBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 3.1, 1.68),
    new THREE.MeshBasicMaterial({ color: 0x050914 }),
  );
  hallBack.position.set(-0.08, 1.55, 0);
  doorFrame.add(jambL, jambR, jambTop, hallBack);

  // Glowing status transom strip above door (turns RED on Boss entry, AMBER/GREEN on Biryani delivery!)
  const doorStripMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const doorStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.72), doorStripMat);
  doorStrip.position.set(0.08, 3.44, 0);
  doorFrame.add(doorStrip);

  // Hinged door leaf swinging inward (+X)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(0.02, 0, -0.82);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.11, 3.08, 1.64), doorWoodMat);
  leaf.position.set(0, 1.54, 0.82);
  const leafWindow = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.35, 0.96), doorGlassMat);
  leafWindow.position.set(0, 2.08, 0.82);
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8, roughness: 0.22 });
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.06), brassMat);
  handle.position.set(0.09, 1.32, 1.42);
  doorPivot.add(leaf, leafWindow, handle);
  doorFrame.add(doorPivot);

  // Welcome doormat inside door
  const matMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.025, 1.75),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.95 }),
  );
  matMesh.position.set(0.7, 0.015, 0);
  doorFrame.add(matMesh);

  // Invisible generous click hitbox for door / receiving delivery
  const doorHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 3.3, 2.2),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  doorHitMesh.position.set(0.55, 1.65, 0);
  doorHitMesh.userData = { interactKind: 'door' };
  doorFrame.add(doorHitMesh);
  group.add(doorFrame);

  // Cozy Wooden Wall Shelf + 3D Retro Lofi Night Music Radio/Speaker on Left Wall (visible from Desk POV!)
  const radioShelfGroup = new THREE.Group();
  radioShelfGroup.position.set(-9.02, 2.55, -5.05);
  const radioShelf = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 2.25), slatMat);
  radioShelfGroup.add(radioShelf);
  [-0.85, 0.85].forEach((bz) => {
    const brk = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.22, 0.07), doorFrameMat);
    brk.position.set(-0.08, -0.15, bz);
    radioShelfGroup.add(brk);
  });
  // Mini potted succulent beside radio
  const tinyPot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.1, 0.18, 10),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.7 }),
  );
  tinyPot.position.set(0.02, 0.14, -0.75);
  const tinyPlant = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.15, 0),
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.7 }),
  );
  tinyPlant.position.set(0.02, 0.3, -0.75);
  radioShelfGroup.add(tinyPot, tinyPlant);
  // Small stack of books on opposite side
  const bookColors = [0x38bdf8, 0xf43f5e, 0xfbbf24];
  bookColors.forEach((hex, idx) => {
    const bk = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.075, 0.44),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.65 }),
    );
    bk.position.set(0.02, 0.09 + idx * 0.078, 0.72);
    bk.rotation.y = (idx - 1) * 0.12;
    radioShelfGroup.add(bk);
  });

  // 3D Retro Lofi Speaker / Radio Unit (clickable to toggle offline Web Audio Lofi radio!)
  const radioRoot = new THREE.Group();
  radioRoot.position.set(0.05, 0.32, 0.0);
  radioRoot.rotation.y = Math.PI * 0.42; // Angled nicely toward center office & desk POV
  const radioCab = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.52, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.52 }),
  );
  const radioFace = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.44, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.2 }),
  );
  radioFace.position.z = 0.2;
  radioRoot.add(radioCab, radioFace);

  // Dual speaker woofer cones
  const woofers: THREE.Mesh[] = [];
  const wooferMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.35, metalness: 0.3 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.7 });
  [-0.25, 0.25].forEach((wx) => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 8, 18), rimMat);
    rim.position.set(wx, -0.02, 0.225);
    radioRoot.add(rim);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.05, 0.04, 14), wooferMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.set(wx, -0.02, 0.22);
    radioRoot.add(cone);
    woofers.push(cone);
  });

  // Glowing dial bar + status LED
  const dialMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
  const dial = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.02), dialMat);
  dial.position.set(0, 0.145, 0.222);
  radioRoot.add(dial);

  const ledMat = new THREE.MeshBasicMaterial({ color: 0x475569 });
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), ledMat);
  led.position.set(0.36, 0.145, 0.23);
  radioRoot.add(led);

  // 5 animated equalizer bars between the woofers
  const eqBars: THREE.Mesh[] = [];
  const eqColors = [0x22d3ee, 0x2dd4bf, 0x34d399, 0xfbbf24, 0xfb7185];
  for (let i = 0; i < 5; i++) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.18, 0.025),
      new THREE.MeshBasicMaterial({ color: eqColors[i] }),
    );
    bar.position.set(-0.072 + i * 0.036, -0.09, 0.228);
    bar.scale.y = 0.2;
    radioRoot.add(bar);
    eqBars.push(bar);
  }

  // Carry handle & tilted telescopic antenna
  const radioAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.72, 6), rimMat);
  radioAnt.position.set(0.32, 0.54, -0.06);
  radioAnt.rotation.z = -0.34;
  radioRoot.add(radioAnt);

  const radioHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.95, 0.9),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  radioHitMesh.userData = { interactKind: 'radio' };
  radioRoot.add(radioHitMesh);
  radioShelfGroup.add(radioRoot);
  group.add(radioShelfGroup);

  const lofiRadio: LofiRadioRig = {
    root: radioRoot,
    hitMesh: radioHitMesh,
    eqBars,
    woofers,
    dialMat,
    ledMat,
  };

  // Right wall (backs the Tea Corner / Cha Station!)
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.6, 17.5), wallMat);
  rightWall.position.set(9.6, 3.8, -0.8);
  group.add(rightWall);
  const rightBase = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.3, 17.5), baseboardMat);
  rightBase.position.set(9.6, 0.15, -0.8);
  group.add(rightBase);

  // Back wall low knee-wall + panoramic mullioned night window (Z = -8.8)
  const kneeWall = new THREE.Mesh(new THREE.BoxGeometry(19.6, 1.35, 0.48), wallMat);
  kneeWall.position.set(0, 0.675, -8.8);
  group.add(kneeWall);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.14, 0.68), slatMat);
  sill.position.set(0, 1.38, -8.75);
  group.add(sill);

  const mullionMat = new THREE.MeshStandardMaterial({
    color: 0x0b1020,
    metalness: 0.65,
    roughness: 0.35,
  });
  const topWinBeam = new THREE.Mesh(new THREE.BoxGeometry(19.8, 0.85, 0.56), mullionMat);
  topWinBeam.position.set(0, 7.2, -8.8);
  group.add(topWinBeam);
  [-9.5, -4.8, 0, 4.8, 9.5].forEach((mx) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.9, 0.38), mullionMat);
    post.position.set(mx, 4.25, -8.8);
    group.add(post);
  });

  // ---- Hero 3D Glowing "Metabriz IT" Main Back-Wall Neon Sign + Tech Emblem ----
  const metabrizTex = makeMetabrizNeonTexture(maxAniso);
  const sideSignTex = makeMetabrizSideSignTexture(maxAniso);
  extraTextures.push(metabrizTex, sideSignTex);

  const heroSignGroup = new THREE.Group();
  heroSignGroup.position.set(0.25, 6.25, -8.42);
  // Dark chamfered mounting fascia backing
  const fasciaBack = new THREE.Mesh(
    new THREE.BoxGeometry(8.9, 2.15, 0.28),
    new THREE.MeshStandardMaterial({
      color: 0x071022,
      metalness: 0.68,
      roughness: 0.3,
    }),
  );
  heroSignGroup.add(fasciaBack);
  // Subtle metallic suspension struts anchoring to header beam
  [-3.2, 3.2].forEach((sx) => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 0.14), mullionMat);
    strut.position.set(sx, 1.15, -0.05);
    heroSignGroup.add(strut);
  });
  // Glowing 3D cyan top bar & warm amber bottom accent tube
  const topNeonTube = new THREE.Mesh(
    new THREE.BoxGeometry(9.05, 0.09, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
  );
  topNeonTube.position.set(0, 1.1, 0.14);
  heroSignGroup.add(topNeonTube);
  const botNeonTube = new THREE.Mesh(
    new THREE.BoxGeometry(9.05, 0.08, 0.12),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
  );
  botNeonTube.position.set(0, -1.1, 0.14);
  heroSignGroup.add(botNeonTube);
  // Glowing 3D hexagonal frame accent flanking the emblem side
  const sideBarL = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 2.24, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x2dd4bf }),
  );
  sideBarL.position.set(-4.5, 0, 0.14);
  heroSignGroup.add(sideBarL);
  const sideBarR = sideBarL.clone();
  sideBarR.position.x = 4.5;
  heroSignGroup.add(sideBarR);
  // High-contrast crisp neon graphic face
  const heroSignFace = new THREE.Mesh(
    new THREE.PlaneGeometry(8.56, 1.94),
    new THREE.MeshBasicMaterial({ map: metabrizTex }),
  );
  heroSignFace.position.z = 0.15;
  heroSignGroup.add(heroSignFace);
  group.add(heroSignGroup);

  // Left wall neon sign ("Metabriz IT · Dhaka")
  const signFrame = new THREE.Mesh(
    new THREE.BoxGeometry(4.0, 1.28, 0.14),
    mullionMat,
  );
  signFrame.position.set(-9.28, 4.6, -1.6);
  signFrame.rotation.y = Math.PI / 2;
  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 1.12),
    new THREE.MeshBasicMaterial({ map: sideSignTex }),
  );
  signFace.position.z = 0.08;
  signFrame.add(signFace);
  group.add(signFrame);

  // Split AC Unit on left wall
  const ac = new THREE.Group();
  ac.position.set(-9.12, 6.2, -5.2);
  ac.rotation.y = Math.PI / 2;
  ac.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(2.7, 0.62, 0.48),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 }),
    ),
  );
  const acLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.1, 0.04),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  acLed.position.set(0.92, 0.06, 0.25);
  ac.add(acLed);
  group.add(ac);

  // Framed Bangladesh flag on left wall
  const bdFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 0.1), mullionMat);
  bdFrame.position.set(-9.28, 4.35, 3.2);
  bdFrame.rotation.y = Math.PI / 2;
  const bdFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.98, 1.2),
    new THREE.MeshStandardMaterial({ map: textures.bdFlag, roughness: 0.65 }),
  );
  bdFace.position.z = 0.06;
  bdFrame.add(bdFace);
  group.add(bdFrame);

  // Potted low-poly indoor plants in corners
  const potMat = new THREE.MeshStandardMaterial({ color: 0xc26d47, roughness: 0.78 });
  const leaf1 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.52 });
  const leaf2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.48 });
  const addPlant = (x: number, z: number, scale = 1) => {
    const p = new THREE.Group();
    p.position.set(x, 0, z);
    p.scale.setScalar(scale);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.68, 8), potMat);
    pot.position.y = 0.34;
    pot.castShadow = true;
    p.add(pot);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.2, 1.05, 5),
        i % 2 === 0 ? leaf1 : leaf2,
      );
      leaf.position.set(Math.sin(a) * 0.22, 1.1, Math.cos(a) * 0.22);
      leaf.rotation.set(Math.cos(a) * 0.46, a, -Math.sin(a) * 0.46);
      p.add(leaf);
    }
    group.add(p);
  };
  addPlant(-8.5, -7.5, 1.15);
  addPlant(8.4, -7.4, 1.1);
  addPlant(-8.5, 5.2, 1.05);
  addPlant(8.3, 4.4, 1.05);

  // Subtle top neon trim beams (recolored dynamically during Luck Events)
  const ceilingBarMats: THREE.MeshStandardMaterial[] = [];
  [-8.6, 0].forEach((z, idx) => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x14b8a6,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    });
    ceilingBarMats.push(mat);
    if (idx === 0) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.1, 0.14), mat);
      strip.position.set(0, 7.05, z + 0.15);
      group.add(strip);
    } else {
      [-9.32, 9.32].forEach((wx) => {
        const sideStrip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 15.8), mat);
        sideStrip.position.set(wx, 7.1, -0.8);
        group.add(sideStrip);
      });
    }
  });

  // Glowing 3D Dhaka Night Skyline outside the panoramic window (Z = -14 to -34)
  const warmMat = new THREE.MeshStandardMaterial({
    map: textures.skylineWindowsWarm,
    emissiveMap: textures.skylineWindowsWarm,
    emissive: new THREE.Color(0xffd27d),
    emissiveIntensity: 0.92,
    roughness: 0.5,
  });
  const coolMat = new THREE.MeshStandardMaterial({
    map: textures.skylineWindowsCool,
    emissiveMap: textures.skylineWindowsCool,
    emissive: new THREE.Color(0x93c5fd),
    emissiveIntensity: 0.84,
    roughness: 0.5,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x0b1124, roughness: 0.8 });
  const beaconMats: THREE.MeshBasicMaterial[] = [];

  const towers = [
    { x: -16, z: -18, w: 3.4, h: 12, d: 3.0, warm: true, spire: true },
    { x: -11.4, z: -16.5, w: 3.0, h: 9.8, d: 2.8, warm: false, spire: false },
    { x: -7.2, z: -20, w: 3.6, h: 14.5, d: 3.2, warm: true, spire: true },
    { x: -2.9, z: -17.5, w: 3.0, h: 10.6, d: 2.8, warm: false, spire: false },
    { x: 1.4, z: -22, w: 4.1, h: 16.5, d: 3.4, warm: true, spire: true },
    { x: 5.9, z: -17, w: 3.0, h: 11.2, d: 2.8, warm: false, spire: false },
    { x: 10.2, z: -20.5, w: 3.5, h: 13.8, d: 3.0, warm: true, spire: true },
    { x: 15.0, z: -18, w: 3.6, h: 10.5, d: 3.0, warm: false, spire: false },
  ];
  towers.forEach((t) => {
    const sm = t.warm ? warmMat : coolMat;
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(t.w, t.h, t.d),
      [sm, sm, roofMat, roofMat, sm, sm],
    );
    b.position.set(t.x, t.h / 2 - 4.2, t.z);
    group.add(b);
    if (t.spire) {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 2.0, 6), roofMat);
      sp.position.set(t.x, t.h - 4.2 + 1.0, t.z);
      group.add(sp);
      const bm = new THREE.MeshBasicMaterial({ color: 0xff3b5c });
      beaconMats.push(bm);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), bm);
      dot.position.set(t.x, t.h - 4.2 + 2.05, t.z);
      group.add(dot);
    }
  });

  // Distant curved amber bridge silhouette (Hatirjheel vibe)
  const bCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-12, 1.5, -13.5),
    new THREE.Vector3(-6, 3.2, -13.5),
    new THREE.Vector3(0, 2.1, -13.5),
    new THREE.Vector3(6, 3.2, -13.5),
    new THREE.Vector3(12, 1.5, -13.5),
  ]);
  const bridge = new THREE.Mesh(
    new THREE.TubeGeometry(bCurve, 22, 0.09, 6, false),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
  );
  group.add(bridge);

  // Dynamic sky backdrop behind Dhaka towers (transitions Dusk 7 PM -> Starry Night -> Dawn 5 AM)
  const skyMat = new THREE.MeshBasicMaterial({ color: 0x090f24 });
  const skyPlane = new THREE.Mesh(new THREE.PlaneGeometry(76, 36), skyMat);
  skyPlane.position.set(0, 10, -44);
  group.add(skyPlane);

  const [hzCanvas, hzCtx] = makeCanvas(64, 256);
  const hzGrad = hzCtx.createLinearGradient(0, 0, 0, 256);
  hzGrad.addColorStop(0, 'rgba(255,255,255,0)');
  hzGrad.addColorStop(0.55, 'rgba(255,255,255,0.42)');
  hzGrad.addColorStop(1, 'rgba(255,255,255,0.95)');
  hzCtx.fillStyle = hzGrad;
  hzCtx.fillRect(0, 0, 64, 256);
  const hzTex = new THREE.CanvasTexture(hzCanvas);
  hzTex.colorSpace = THREE.SRGBColorSpace;
  extraTextures.push(hzTex);

  const skyHorizonMat = new THREE.MeshBasicMaterial({
    map: hzTex,
    color: 0xe06d44,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const horizonPlane = new THREE.Mesh(new THREE.PlaneGeometry(72, 18), skyHorizonMat);
  horizonPlane.position.set(0, 2.5, -42.5);
  group.add(horizonPlane);

  // Soft dusk/dawn glowing sun orb near horizon
  const [sunC, sunCtx] = makeCanvas(128, 128);
  const sunG = sunCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  sunG.addColorStop(0, 'rgba(255, 245, 210, 1)');
  sunG.addColorStop(0.35, 'rgba(251, 146, 60, 0.72)');
  sunG.addColorStop(1, 'rgba(251, 146, 60, 0)');
  sunCtx.fillStyle = sunG;
  sunCtx.fillRect(0, 0, 128, 128);
  const sunTex = new THREE.CanvasTexture(sunC);
  sunTex.colorSpace = THREE.SRGBColorSpace;
  extraTextures.push(sunTex);
  const skySunMat = new THREE.MeshBasicMaterial({
    map: sunTex,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const skySunMesh = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), skySunMat);
  skySunMesh.position.set(-10.5, 4.2, -41.5);
  group.add(skySunMesh);

  // Crescent Moon (rises across the night window and fades at dawn)
  const moonG = new THREE.Group();
  moonG.position.set(9.8, 9.6, -30);
  const moonMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.95 });
  moonG.add(new THREE.Mesh(new THREE.CircleGeometry(1.55, 20), moonMat));
  const moonCutMat = new THREE.MeshBasicMaterial({ color: 0x090f24, transparent: true, opacity: 0.98 });
  const cut = new THREE.Mesh(new THREE.CircleGeometry(1.34, 20), moonCutMat);
  cut.position.set(-0.6, 0.28, 0.04);
  moonG.add(cut);
  group.add(moonG);

  // Twinkling instanced stars outside the night window
  const starCount = 120;
  const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  const starMesh = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.11, 0),
    starMat,
    starCount,
  );
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const palette = [0xffffff, 0xfef08a, 0xbae6fd, 0xfde68a];
  for (let i = 0; i < starCount; i++) {
    dummy.position.set(
      (Math.random() - 0.5) * 44,
      3.5 + Math.random() * 14,
      -31 - Math.random() * 10,
    );
    dummy.scale.setScalar(0.5 + Math.random() * 1.1);
    dummy.updateMatrix();
    starMesh.setMatrixAt(i, dummy.matrix);
    starMesh.setColorAt(i, col.setHex(palette[i % palette.length]));
  }
  starMesh.instanceMatrix.needsUpdate = true;
  if (starMesh.instanceColor) starMesh.instanceColor.needsUpdate = true;
  starMesh.frustumCulled = false;
  group.add(starMesh);

  return {
    group,
    floorMesh: floor,
    ceilingBarMats,
    beaconMats,
    skyMat,
    skyHorizonMat,
    skySunMat,
    skySunMesh,
    moonMat,
    moonCutMat,
    moonGroup: moonG,
    starMat,
    warmWinMat: warmMat,
    coolWinMat: coolMat,
    doorPivot,
    doorStripMat,
    doorHitMesh,
    lofiRadio,
    extraTextures,
  };
}

/**
 * Cozy 3D Office Tea Corner (Cha Station) against the right wall (X = +8.35, Z = -0.8)
 * Includes walnut counter, cabinets, backsplash, shelf with jars, glowing CHA STATION neon sign,
 * animated tilting electric kettle with pouring stream, water dispenser with blue jug, and steaming cups!
 */
export function buildTeaCorner(
  textures: TexturePack,
  maxAniso: number,
  extraTextures: THREE.CanvasTexture[],
): TeaCornerRig {
  const group = new THREE.Group();
  const cx = 8.45;
  const cz = -0.8;
  group.position.set(cx, 0, cz);

  const signTex = makeTeaCornerSignTexture(maxAniso);
  const tileTex = makeBacksplashTexture(maxAniso);
  extraTextures.push(signTex, tileTex);

  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodDesk,
    roughness: 0.45,
    metalness: 0.06,
  });
  const cabMat = new THREE.MeshStandardMaterial({
    color: 0x1c253b,
    roughness: 0.65,
    metalness: 0.15,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    metalness: 0.85,
    roughness: 0.22,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.88,
    roughness: 0.18,
  });

  // Lower cabinet bank (countertop at Y = 1.08)
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.0, 3.9), cabMat);
  cabBody.position.set(0, 0.5, 0.4);
  cabBody.castShadow = true;
  cabBody.receiveShadow = true;
  group.add(cabBody);

  // Cabinet doors & brass pulls facing -X
  [-0.95, 0.4, 1.75].forEach((dz) => {
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.82, 1.18),
      new THREE.MeshStandardMaterial({ color: 0x24304d, roughness: 0.55 }),
    );
    door.position.set(-0.69, 0.5, dz);
    group.add(door);
    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.05), brassMat);
    pull.position.set(-0.75, 0.64, dz - 0.38);
    group.add(pull);
  });

  // Warm walnut countertop
  const counter = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.12, 4.12), woodMat);
  counter.position.set(-0.06, 1.06, 0.4);
  counter.castShadow = true;
  counter.receiveShadow = true;
  group.add(counter);

  // Subtle warm under-counter LED glow
  const underLed = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.04, 3.85),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
  );
  underLed.position.set(-0.74, 0.98, 0.4);
  group.add(underLed);

  // Warm tiled backsplash panel
  const backsplash = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 1.75, 4.15),
    new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.6 }),
  );
  backsplash.position.set(0.74, 1.95, 0.4);
  group.add(backsplash);

  // Floating upper shelf with tea/coffee/sugar canisters & biscuit tin
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 3.6), woodMat);
  shelf.position.set(0.44, 2.75, 0.4);
  group.add(shelf);

  const jarColors = [0xd97706, 0x10b981, 0xf43f5e, 0x38bdf8];
  jarColors.forEach((hex, idx) => {
    const jz = -0.85 + idx * 0.62;
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.36, 10),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.35, metalness: 0.1 }),
    );
    jar.position.set(0.42, 2.98, jz);
    group.add(jar);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 10), brassMat);
    lid.position.set(0.42, 3.18, jz);
    group.add(lid);
  });
  // Stacked mugs on shelf
  const sMug1 = makeMiniMugMesh(false);
  sMug1.position.set(0.42, 2.8, 1.65);
  group.add(sMug1);
  const sMug2 = makeMiniMugMesh(false);
  sMug2.position.set(0.42, 3.01, 1.65);
  sMug2.rotation.y = 1.4;
  group.add(sMug2);

  // Glowing "CHA STATION" Neon Sign above the shelf
  const signFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 1.15, 3.85),
    new THREE.MeshStandardMaterial({ color: 0x140d07, roughness: 0.4, metalness: 0.5 }),
  );
  signFrame.position.set(0.76, 4.35, 0.25);
  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(3.68, 1.0),
    new THREE.MeshBasicMaterial({ map: signTex }),
  );
  signFace.rotation.y = -Math.PI / 2;
  signFace.position.x = -0.08;
  signFrame.add(signFace);
  group.add(signFrame);

  // Cozy Brass Hanging Lamp over the Tea Counter
  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 1.9, 6),
    new THREE.MeshStandardMaterial({ color: 0x111827 }),
  );
  cord.position.set(-0.2, 6.2, 0.3);
  group.add(cord);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.38, 12), brassMat);
  shade.position.set(-0.2, 5.15, 0.3);
  group.add(shade);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4 }),
  );
  bulb.position.set(-0.2, 4.96, 0.3);
  group.add(bulb);

  // ---- Electric Kettle (animated tilting pour!) ----
  const kettleBaseX = -0.05;
  const kettleBaseZ = 0.25;
  const basePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.31, 0.06, 12),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
  );
  basePlate.position.set(kettleBaseX, 1.15, kettleBaseZ);
  group.add(basePlate);

  const kettleGlowMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.7,
    roughness: 0.2,
  });
  const boilRing = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.024, 6, 16), kettleGlowMat);
  boilRing.rotation.x = Math.PI / 2;
  boilRing.position.set(kettleBaseX, 1.18, kettleBaseZ);
  group.add(boilRing);

  const kettlePivot = new THREE.Group();
  kettlePivot.position.set(kettleBaseX, 1.18, kettleBaseZ);
  const kBody = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.56, 12), steelMat);
  kBody.position.y = 0.28;
  kBody.castShadow = true;
  kettlePivot.add(kBody);
  const kBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.225, 0.235, 0.1, 12),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35 }),
  );
  kBand.position.y = 0.24;
  kettlePivot.add(kBand);
  const kLid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.2, 0.06, 12),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
  );
  kLid.position.y = 0.58;
  kettlePivot.add(kLid);
  // Spout pointing toward -Z (into the brew mug at z = -0.35)
  const spout = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 6), steelMat);
  spout.rotation.x = -Math.PI / 2.2;
  spout.position.set(0, 0.45, -0.24);
  kettlePivot.add(spout);
  // Handle at +Z
  const kHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.17, 0.035, 6, 10, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 }),
  );
  kHandle.rotation.y = Math.PI / 2;
  kHandle.rotation.z = -Math.PI / 2;
  kHandle.position.set(0, 0.3, 0.22);
  kettlePivot.add(kHandle);
  group.add(kettlePivot);

  // Brewing mug placed right next to the kettle spout
  const brewCupX = -0.05;
  const brewCupZ = -0.34;
  const brewSaucer = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.14, 0.03, 12),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 }),
  );
  brewSaucer.position.set(brewCupX, 1.135, brewCupZ);
  group.add(brewSaucer);
  const brewCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.1, 0.24, 12),
    new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.2 }),
  );
  brewCup.position.set(brewCupX, 1.26, brewCupZ);
  group.add(brewCup);
  const brewCupLiquid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.112, 0.112, 0.03, 10),
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0xb45309,
      emissiveIntensity: 0.8,
      roughness: 0.12,
    }),
  );
  brewCupLiquid.position.set(brewCupX, 1.2, brewCupZ);
  group.add(brewCupLiquid);

  // Animated amber tea pouring stream (shown when a coworker brews!)
  const pourStream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.03, 0.56, 8),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.9,
    }),
  );
  pourStream.position.set(brewCupX, 1.54, brewCupZ + 0.02);
  pourStream.visible = false;
  group.add(pourStream);

  // Serving Tray with 3 Steaming Tong-er Cha Cups (+Z side of counter)
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.04, 1.08),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 }),
  );
  tray.position.set(-0.08, 1.14, 1.48);
  group.add(tray);

  const trayOffsets = [
    [-0.14, 1.22],
    [0.1, 1.48],
    [-0.16, 1.76],
  ];
  trayOffsets.forEach(([ox, oz]) => {
    const m = makeMiniMugMesh(true);
    m.position.set(ox, 1.16, oz);
    m.rotation.y = ox * 6;
    group.add(m);
  });

  // ---- Office Water Dispenser (right beside the counter at Z = -2.42) ----
  const disp = new THREE.Group();
  disp.position.set(0.02, 0, -2.42);
  const whitePlastic = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.32, metalness: 0.08 });
  const darkRecess = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const dBody = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.72, 0.92), whitePlastic);
  dBody.position.y = 0.86;
  dBody.castShadow = true;
  disp.add(dBody);
  const recess = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.5, 0.58), darkRecess);
  recess.position.set(-0.37, 1.18, 0);
  disp.add(recess);
  const hotTap = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.08, 0.09),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 }),
  );
  hotTap.position.set(-0.46, 1.36, -0.14);
  disp.add(hotTap);
  const coldTap = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.08, 0.09),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 }),
  );
  coldTap.position.set(-0.46, 1.36, 0.14);
  disp.add(coldTap);
  const dripTray = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.56), darkRecess);
  dripTray.position.set(-0.45, 0.94, 0);
  disp.add(dripTray);
  // Translucent blue 5-gallon water jug on top
  const jugMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.78,
  });
  const jugNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.16, 12), jugMat);
  jugNeck.position.y = 1.78;
  disp.add(jugNeck);
  const jugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.84, 14), jugMat);
  jugBody.position.y = 2.26;
  disp.add(jugBody);
  const jugCap = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), jugMat);
  jugCap.position.y = 2.68;
  disp.add(jugCap);
  group.add(disp);

  // Interactive Glowing Floor Ring where coworkers stand to brew tea
  const floorRingMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const floorRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.02, 24), floorRingMat);
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.set(-1.85, 0.038, 0.05);
  group.add(floorRing);

  // Generous invisible raycast proxy hitbox for clicking/cheering the Tea Corner
  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 4.6, 5.9),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.set(-0.35, 2.3, -0.2);
  hitbox.userData = { hitType: 'tea_corner' };
  group.add(hitbox);

  return {
    group,
    kettlePivot,
    kettleGlowMat,
    pourStream,
    brewCupLiquid,
    floorRingMat,
    hitbox,
    steamOrigins: [
      new THREE.Vector3(cx - 0.08, 1.48, cz + 1.48),
      new THREE.Vector3(cx - 0.05, 1.44, cz - 0.34),
      new THREE.Vector3(cx - 0.05, 1.82, cz + 0.25),
    ],
    standAnchor: new THREE.Vector3(cx - 1.85, 0, cz + 0.05),
    pourOrigin: new THREE.Vector3(cx - 0.05, 1.48, cz - 0.34),
    signPos: new THREE.Vector3(cx - 0.2, 5.15, cz + 0.1),
  };
}

/**
 * Individual 3D Workstation Desk + Rolling Office Chair + Floating Status Alerts
 */
export function buildCoworkerDeskStation(
  profile: CoworkerProfile,
  textures: TexturePack,
): DeskStationRig {
  const group = new THREE.Group();
  group.position.set(profile.deskX, 0, profile.deskZ);
  group.rotation.y = profile.deskRotY;

  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodDesk,
    roughness: 0.52,
    metalness: 0.06,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.78,
    roughness: 0.32,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.55,
    roughness: 0.3,
  });

  // Desk slab (local -Z is monitor side; top row rotates 180 deg so coworkers face forward toward camera!)
  const deskY = 0.88;
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.1, 1.12), woodMat);
  top.position.y = deskY;
  top.castShadow = true;
  top.receiveShadow = true;
  group.add(top);

  // Subtle colored LED accent bars on both front & rear edges for clean face-to-face visuals
  const accentMat = new THREE.MeshBasicMaterial({ color: profile.headsetGlowHex });
  const accentStrip = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.03, 0.03), accentMat);
  accentStrip.position.set(0, deskY - 0.04, 0.56);
  group.add(accentStrip);
  const frontAccentStrip = accentStrip.clone();
  frontAccentStrip.position.z = -0.56;
  group.add(frontAccentStrip);

  // Legs
  [-1.08, 1.08].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, deskY - 0.05, 0.92), metalMat);
    leg.position.set(lx, (deskY - 0.05) / 2, 0);
    group.add(leg);
  });

  // Dual glowing USA Apartment Listing Monitors
  const screenMatL = new THREE.MeshStandardMaterial({
    map: textures.monitorLeft.normal,
    emissiveMap: textures.monitorLeft.normal,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  const screenMatR = new THREE.MeshStandardMaterial({
    map: textures.monitorRight.normal,
    emissiveMap: textures.monitorRight.normal,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  // Top-row desks use slightly lower, wider-split monitors so coworkers' faces, eyes & expressions shine clearly!
  const isFacingCamera = profile.row === 'back';
  const monStandH = isFacingCamera ? 0.18 : 0.3;
  const monCenterY = isFacingCamera ? 0.39 : 0.5;
  const monW = isFacingCamera ? 0.82 : 0.94;
  const monH = isFacingCamera ? 0.46 : 0.56;
  const monSpread = isFacingCamera ? 0.62 : 0.5;
  const monAngle = isFacingCamera ? 0.28 : 0.18;

  const addMon = (mx: number, ry: number, sMat: THREE.MeshStandardMaterial) => {
    const mg = new THREE.Group();
    mg.position.set(mx, deskY + 0.05, -0.26);
    mg.rotation.y = ry;
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.08, monStandH, 0.07), metalMat);
    stand.position.y = monStandH / 2;
    mg.add(stand);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(monW, monH, 0.055), bezelMat);
    frame.position.y = monCenterY;
    frame.castShadow = true;
    mg.add(frame);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(monW - 0.07, monH - 0.07), sMat);
    face.position.set(0, monCenterY, 0.032);
    mg.add(face);
    // Sleek glowing brand accent bar on rear shell of monitors (looks great on face-to-face row!)
    const rearGlow = new THREE.Mesh(
      new THREE.BoxGeometry(monW * 0.46, 0.032, 0.015),
      accentMat,
    );
    rearGlow.position.set(0, monCenterY + 0.04, -0.03);
    mg.add(rearGlow);
    group.add(mg);
  };
  addMon(-monSpread, monAngle, screenMatL);
  addMon(monSpread, -monAngle, screenMatR);

  // Mechanical Keyboard & Mouse
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.035, 0.22), bezelMat);
  kb.position.set(-0.08, deskY + 0.068, 0.22);
  group.add(kb);
  const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.13), bezelMat);
  mouse.position.set(0.45, deskY + 0.065, 0.22);
  group.add(mouse);

  // Steaming Tong-er Cha Mug on desk (appears when coworker returns with Tea Boost!)
  const deskMug = makeMiniMugMesh(true);
  deskMug.position.set(0.86, deskY + 0.05, 0.26);
  deskMug.visible = false;
  group.add(deskMug);

  // Tiny desk succulent or coaster for personality
  if (profile.id % 2 === 0) {
    const miniPot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.06, 0.11, 7),
      new THREE.MeshStandardMaterial({ color: 0xc26d47, roughness: 0.7 }),
    );
    miniPot.position.set(-0.92, deskY + 0.1, 0.25);
    group.add(miniPot);
    const miniLeaf = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.09, 0),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.5 }),
    );
    miniLeaf.position.set(-0.92, deskY + 0.19, 0.25);
    group.add(miniLeaf);
  }

  // Rolling Office Chair (stays behind desk; slides slightly back when coworker stands up!)
  const chairRestZ = 0.94;
  const chairGroup = new THREE.Group();
  chairGroup.position.set(0, 0, chairRestZ);
  const cDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const cAcc = new THREE.MeshStandardMaterial({ color: profile.headsetGlowHex, roughness: 0.45 });
  const cPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.4, 8), metalMat);
  cPole.position.y = 0.2;
  chairGroup.add(cPole);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.42), cDark);
    leg.position.set(Math.sin(a) * 0.18, 0.06, Math.cos(a) * 0.18);
    leg.rotation.y = a;
    chairGroup.add(leg);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 0.6), cDark);
  seat.position.y = 0.44;
  chairGroup.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.62, 0.09), cDark);
  back.position.set(0, 0.78, 0.29);
  chairGroup.add(back);
  const backGlow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.03), cAcc);
  backGlow.position.set(0, 0.96, 0.34);
  chairGroup.add(backGlow);
  group.add(chairGroup);

  // Golden Tea Boost ground ring around workstation
  const boostRing = new THREE.Mesh(
    new THREE.RingGeometry(1.18, 1.42, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  boostRing.rotation.x = -Math.PI / 2;
  boostRing.position.set(0, 0.032, 0.45);
  boostRing.visible = false;
  group.add(boostRing);

  // Hover highlight ring
  const hoverRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const hoverRing = new THREE.Mesh(new THREE.RingGeometry(1.26, 1.46, 24), hoverRingMat);
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.position.set(0, 0.036, 0.45);
  group.add(hoverRing);

  // Floating 3D Alert Icons reusing our rich composite item builders!
  const stripRing = (g: THREE.Group) => {
    const r = g.getObjectByName('laneRing');
    if (r) r.visible = false;
    return g;
  };
  const lockAlert = stripRing(buildSpawnItemMesh('padlock', textures));
  lockAlert.scale.setScalar(0.62);
  lockAlert.position.set(0, 2.05, -0.1);
  lockAlert.visible = false;
  group.add(lockAlert);

  const warnAlert = stripRing(buildSpawnItemMesh('warning', textures));
  warnAlert.scale.setScalar(0.62);
  warnAlert.position.set(0, 2.05, -0.1);
  warnAlert.visible = false;
  group.add(warnAlert);

  const hammerAlert = stripRing(buildSpawnItemMesh('hammer', textures));
  hammerAlert.scale.setScalar(0.62);
  hammerAlert.position.set(0, 2.08, -0.1);
  hammerAlert.visible = false;
  group.add(hammerAlert);

  const leadPing = stripRing(buildSpawnItemMesh('lead', textures));
  leadPing.scale.setScalar(0.5);
  leadPing.position.set(0, 1.8, -0.2);
  leadPing.visible = false;
  group.add(leadPing);

  // Rising purple "Z" sleep sprites when asleep on keyboard
  const sleepSprites: THREE.Sprite[] = [];
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.sleepZ,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    sp.visible = false;
    group.add(sp);
    sleepSprites.push(sp);
  }

  // Invisible raycast hitbox covering desk & seated zone
  const deskHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(2.75, 2.9, 2.45),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  deskHitbox.position.set(0, 1.45, 0.35);
  deskHitbox.userData = { hitType: 'desk', coworkerId: profile.id };
  group.add(deskHitbox);

  return {
    group,
    chairGroup,
    screenMatL,
    screenMatR,
    deskMug,
    boostRing,
    hoverRingMat,
    lockAlert,
    warnAlert,
    hammerAlert,
    leadPing,
    sleepSprites,
    deskHitbox,
    chairRestZ,
  };
}

/**
 * Articulated low-poly 3D Bangladeshi IT specialist who can sit, slump onto keyboard,
 * stand up, walk smoothly across the office floor, pour hot tea, and carry a steaming mug back!
 */
export function buildCoworkerCharacter(
  profile: CoworkerProfile,
  textures: TexturePack,
): CoworkerRig {
  const root = new THREE.Group();

  // Soft contact shadow directly under character (follows while walking!)
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  // Subtle golden halo under feet when walking back with Tea Boost!
  const boostHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.64, 18),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
  );
  boostHalo.rotation.x = -Math.PI / 2;
  boostHalo.position.y = 0.04;
  boostHalo.visible = false;
  root.add(boostHalo);

  // Crisp multiplayer ownership ring under feet (cyan for YOU, emerald for live friends)
  const playerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.78, 24),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    }),
  );
  playerRing.rotation.x = -Math.PI / 2;
  playerRing.position.y = 0.046;
  playerRing.visible = false;
  root.add(playerRing);

  const skinMat = new THREE.MeshStandardMaterial({ color: profile.skinHex, roughness: 0.65 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: profile.shirtHex, roughness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({ color: profile.accentHex, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: profile.hairHex, roughness: 0.8 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.86 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const headsetMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.45 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: profile.headsetGlowHex,
    emissive: profile.headsetGlowHex,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  // Hip-level pivot so sitting lowers body onto chair cleanly
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.72;
  root.add(bodyPivot);

  // Articulated legs (pivot at hip; local forward is -Z)
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.14, 0, 0);
    const limb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.18), pantsMat);
    limb.position.y = -0.3;
    limb.castShadow = true;
    leg.add(limb);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.11, 0.28), shoeMat);
    shoe.position.set(0, -0.62, -0.05);
    leg.add(shoe);
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // Torso
  const torsoGroup = new THREE.Group();
  bodyPivot.add(torsoGroup);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.6, 8), shirtMat);
  chest.scale.set(1.18, 1, 0.78);
  chest.position.y = 0.32;
  chest.castShadow = true;
  torsoGroup.add(chest);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.06, 6, 10), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.61;
  torsoGroup.add(collar);

  // Articulated Arms with independent elbow/forearm pivots for expressive typing & stretches!
  const makeArm = (side: -1 | 1): { arm: THREE.Group; forearm: THREE.Group } => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.34, 0.54, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.076, 0.28, 7), shirtMat);
    sleeve.position.y = -0.14;
    sleeve.castShadow = true;
    arm.add(sleeve);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.27, 0);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.23, 7), skinMat);
    lower.position.y = -0.115;
    forearm.add(lower);
    const hand = new THREE.Mesh(new THREE.DodecahedronGeometry(0.074, 0), skinMat);
    hand.position.y = -0.25;
    forearm.add(hand);
    arm.add(forearm);
    return { arm, forearm };
  };
  const leftArmRig = makeArm(-1);
  const rightArmRig = makeArm(1);
  const leftArm = leftArmRig.arm;
  const rightArm = rightArmRig.arm;
  const leftForearm = leftArmRig.forearm;
  const rightForearm = rightArmRig.forearm;
  torsoGroup.add(leftArm, rightArm);

  // Steaming 3D Tong-er Cha Mug attached to right hand (visible when walking back from Tea Corner!)
  const heldMug = makeMiniMugMesh(true);
  heldMug.position.set(0, -0.29, -0.09);
  heldMug.rotation.x = -0.95;
  heldMug.visible = false;
  rightForearm.add(heldMug);

  // Head + Unique Hairstyle + Eyes/Eyelids/Glasses + Headset
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.66;
  torsoGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), skinMat);
  head.position.y = 0.28;
  head.castShadow = true;
  headGroup.add(head);

  // Expressive cartoon eyes + animated drooping eyelids for blinking, drowsy nodding & sleep!
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const lidMat = new THREE.MeshStandardMaterial({ color: profile.skinHex, roughness: 0.6 });
  const makeEye = (ex: number): THREE.Mesh => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeMat);
    eye.position.set(ex, 0.3, -0.244);
    headGroup.add(eye);
    // Tiny specular highlight dot so awake characters look vivid & lively
    const glint = new THREE.Mesh(
      new THREE.SphereGeometry(0.008, 4, 4),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );
    glint.position.set(ex - 0.009, 0.311, -0.269);
    headGroup.add(glint);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.06, 0.022), lidMat);
    lid.position.set(ex, 0.328, -0.258);
    // Scale from open (0.06) to fully closed (1.15)
    lid.scale.y = 0.06;
    headGroup.add(lid);
    return lid;
  };
  const leftLid = makeEye(-0.085);
  const rightLid = makeEye(0.085);

  if (profile.hasGlasses) {
    const gMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.25 });
    [-0.09, 0.09].forEach((gx) => {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.013, 6, 12), gMat);
      rim.position.set(gx, 0.3, -0.255);
      headGroup.add(rim);
    });
  }

  // Distinct hairstyles for instant visual personality across all 7 coworkers
  if (profile.hairStyle === 'hijab') {
    const wrap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.295, 1), accentMat);
    wrap.position.set(0, 0.31, 0.05);
    headGroup.add(wrap);
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.31, 0.32, 10), accentMat);
    drape.position.set(0, 0.06, 0.05);
    headGroup.add(drape);
  } else if (profile.hairStyle === 'beanie') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), hairMat);
    cap.position.set(0, 0.34, 0.01);
    headGroup.add(cap);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.045, 6, 12), accentMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.39;
    headGroup.add(cuff);
  } else {
    const hairCap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.278, 1), hairMat);
    hairCap.scale.set(1.02, 0.85, 1.04);
    hairCap.position.set(0, 0.38, 0.04);
    headGroup.add(hairCap);

    if (profile.hairStyle === 'spiky') {
      [-0.09, 0, 0.09].forEach((sx) => {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.19, 5), hairMat);
        sp.position.set(sx, 0.59, -0.05);
        sp.rotation.x = -0.35;
        headGroup.add(sp);
      });
    } else if (profile.hairStyle === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), hairMat);
      bun.position.set(0, 0.52, 0.24);
      headGroup.add(bun);
    } else if (profile.hairStyle === 'bob') {
      const sideHair = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.28, 0.34), hairMat);
      sideHair.position.set(0, 0.24, 0.11);
      headGroup.add(sideHair);
    } else if (profile.hairStyle === 'tousled') {
      const t1 = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.17, 5), hairMat);
      t1.position.set(-0.07, 0.56, -0.14);
      t1.rotation.set(-0.6, 0, 0.25);
      headGroup.add(t1);
    }
  }

  // Over-ear RGB headset
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.032, 6, 12, Math.PI), headsetMat);
  band.position.y = 0.33;
  headGroup.add(band);
  [-0.29, 0.29].forEach((hx) => {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.07, 8), headsetMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(hx, 0.28, 0);
    headGroup.add(cup);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.016, 6, 10), glowMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(hx + (hx > 0 ? 0.04 : -0.04), 0.28, 0);
    headGroup.add(ring);
  });

  // Moving character hitbox so players can easily click/tap walking coworkers to cheer them on!
  const charHitbox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.68, 2.2, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  charHitbox.position.y = 1.1;
  charHitbox.userData = { hitType: 'coworker', coworkerId: profile.id };
  root.add(charHitbox);

  return {
    root,
    bodyPivot,
    torsoGroup,
    headGroup,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    leftLeg,
    rightLeg,
    leftLid,
    rightLid,
    heldMug,
    boostHalo,
    playerRing,
    charHitbox,
  };
}

/**
 * Patrolling 3D Team Lead ("বস / টিম লিড") who walks slowly down the center walkway rug
 * wearing a navy blazer, red tie, glasses, and holding a clipboard — catching anyone secretly napping!
 */
export function buildTeamLeadCharacter(): TeamLeadRig {
  const root = new THREE.Group();
  const blazerMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 });
  const tieMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.42 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.35 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc28150, roughness: 0.55 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.6 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    metalness: 0.6,
    roughness: 0.25,
  });

  // Subtle translucent floor alert ring (glows crimson when player is secretly napping nearby)
  const visionConeMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.48, 0.72, 24), visionConeMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  root.add(ring);

  // Legs
  const makeLeg = (x: number) => {
    const lg = new THREE.Group();
    lg.position.set(x, 0.72, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.64, 0.22), pantsMat);
    thigh.position.y = -0.32;
    thigh.castShadow = true;
    lg.add(thigh);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.34), shoeMat);
    shoe.position.set(0, -0.66, -0.05);
    lg.add(shoe);
    return lg;
  };
  const leftLeg = makeLeg(-0.14);
  const rightLeg = makeLeg(0.14);
  root.add(leftLeg, rightLeg);

  // Torso (slightly taller & broader than analysts)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.32), blazerMat);
  torso.position.y = 1.06;
  torso.castShadow = true;
  root.add(torso);
  const shirtV = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.04), shirtMat);
  shirtV.position.set(0, 1.15, -0.155);
  root.add(shirtV);
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.36, 0.05), tieMat);
  tie.position.set(0, 1.12, -0.165);
  root.add(tie);
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.04), goldMat);
  badge.position.set(0.16, 1.24, -0.16);
  root.add(badge);

  // Arms (+ clipboard in right hand)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.35, 1.34, 0);
  const lSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.52, 0.16), blazerMat);
  lSleeve.position.y = -0.24;
  leftArm.add(lSleeve);
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), skinMat);
  lHand.position.y = -0.52;
  leftArm.add(lHand);
  root.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.35, 1.34, 0);
  const rSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.52, 0.16), blazerMat);
  rSleeve.position.y = -0.24;
  rightArm.add(rSleeve);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), skinMat);
  rHand.position.y = -0.52;
  rightArm.add(rHand);
  // Clipboard
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.36, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.65 }),
  );
  board.position.set(-0.04, -0.44, -0.18);
  board.rotation.x = -0.9;
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.036), shirtMat);
  board.add(paper);
  rightArm.add(board);
  root.add(rightArm);

  // Head + serious glasses + gold star crown pin
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.44, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.4), skinMat);
  head.position.y = 0.22;
  head.castShadow = true;
  headGroup.add(head);
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.42), hairMat);
  hair.position.set(0, 0.44, 0.01);
  headGroup.add(hair);
  const stache = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.04), hairMat);
  stache.position.set(0, 0.14, -0.2);
  headGroup.add(stache);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.7, roughness: 0.2 });
  [-0.09, 0.09].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.02), eyeMat);
    eye.position.set(ex, 0.24, -0.205);
    headGroup.add(eye);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.02), frameMat);
    rim.position.set(ex, 0.24, -0.202);
    headGroup.add(rim);
  });
  root.add(headGroup);

  return { root, headGroup, leftArm, rightArm, leftLeg, rightLeg, visionConeMat };
}

/**
 * Surprise 3D CEO / Boss character ("বস আসছে!") wearing an executive black suit,
 * crimson silk tie, dark glasses, gold watch, briefcase, and pulsing crimson alert floor ring!
 */
export function buildCeoBossCharacter(): CeoBossRig {
  const root = new THREE.Group();
  root.scale.setScalar(1.13);

  const suitMat = new THREE.MeshStandardMaterial({ color: 0x0b0f19, roughness: 0.34, metalness: 0.18 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 });
  const tieMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.28,
    roughness: 0.32,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc88959, roughness: 0.52 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.48 }); // silver-streaked
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.5,
    metalness: 0.85,
    roughness: 0.2,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.2, metalness: 0.35 });

  const alertRingMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.98, 28), alertRingMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.035;
  root.add(ring);

  const makeLeg = (x: number) => {
    const lg = new THREE.Group();
    lg.position.set(x, 0.74, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.66, 0.24), suitMat);
    leg.position.y = -0.33;
    leg.castShadow = true;
    lg.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.38), shoeMat);
    shoe.position.set(0, -0.68, -0.06);
    lg.add(shoe);
    return lg;
  };
  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  root.add(leftLeg, rightLeg);

  // Broad executive torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.72, 0.35), suitMat);
  torso.position.y = 1.1;
  torso.castShadow = true;
  root.add(torso);
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.5, 0.04), vestMat);
  vest.position.set(0, 1.12, -0.17);
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.05), shirtMat);
  shirt.position.set(0, 1.24, -0.175);
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.4, 0.06), tieMat);
  tie.position.set(0, 1.16, -0.185);
  const pin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.04), goldMat);
  pin.position.set(0.19, 1.28, -0.18);
  root.add(vest, shirt, tie, pin);

  // Left arm carrying leather executive briefcase
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.4, 1.38, 0);
  const lSl = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.54, 0.18), suitMat);
  lSl.position.y = -0.25;
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), skinMat);
  lHand.position.y = -0.54;
  const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.045, 10), goldMat);
  watch.position.y = -0.47;
  const briefcase = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.34, 0.46),
    new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.38, metalness: 0.15 }),
  );
  briefcase.position.set(-0.04, -0.74, -0.02);
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.1), goldMat);
  clasp.position.set(-0.04, -0.6, -0.02);
  leftArm.add(lSl, lHand, watch, briefcase, clasp);
  root.add(leftArm);

  // Right arm (raises to scold!)
  const rightArm = new THREE.Group();
  rightArm.position.set(0.4, 1.38, 0);
  const rSl = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.54, 0.18), suitMat);
  rSl.position.y = -0.25;
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), skinMat);
  rHand.position.y = -0.54;
  rightArm.add(rSl, rHand);
  root.add(rightArm);

  // Head + slicked hair + stern brows + executive sunglasses + gold crown pin
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.48, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.42), skinMat);
  head.position.y = 0.22;
  head.castShadow = true;
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.15, 0.45), hairMat);
  hair.position.set(0, 0.45, 0.02);
  const shadesMat = new THREE.MeshStandardMaterial({ color: 0x020617, metalness: 0.9, roughness: 0.1 });
  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.04), shadesMat);
  shades.position.set(0, 0.25, -0.215);
  const browMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.03), browMat);
  browL.position.set(-0.1, 0.325, -0.215);
  browL.rotation.z = -0.22;
  const browR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.03), browMat);
  browR.position.set(0.1, 0.325, -0.215);
  browR.rotation.z = 0.22;
  const stache = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.04), hairMat);
  stache.position.set(0, 0.13, -0.215);
  // Floating tiny golden CEO badge chevron overhead
  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldMat);
  crown.position.set(0, 0.72, 0);
  headGroup.add(head, hair, shades, browL, browR, stache, crown);
  root.add(headGroup);

  root.visible = false;
  return { root, headGroup, leftArm, rightArm, leftLeg, rightLeg, alertRingMat };
}

/**
 * 3:00 AM Kacchi Biryani & Singara Delivery Guy waiting happily at the office door
 * carrying stacked steaming Biryani boxes + crispy Singara packet!
 */
export function buildDeliveryGuyCharacter(): DeliveryGuyRig {
  const root = new THREE.Group();

  const poloMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.5 }); // Vibrant Dhaka food-rider pink-red
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.45 });
  const jeansMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.72 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc28150, roughness: 0.55 });
  const boxMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5 });
  const bagMat = new THREE.MeshStandardMaterial({ color: 0x9f1239, roughness: 0.45 });

  // Glowing emerald/amber floor pickup ring
  const pickupRingMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.96, 28), pickupRingMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.035;
  root.add(ring);

  // Legs
  [-0.13, 0.13].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.62, 0.21), jeansMat);
    leg.position.set(lx, 0.36, 0);
    leg.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.1, 0.32), shoeMat);
    shoe.position.set(lx, 0.05, -0.05);
    root.add(leg, shoe);
  });

  // Torso + insulated delivery backpack
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.64, 0.3), poloMat);
  torso.position.y = 1.0;
  torso.castShadow = true;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.1, 0.32), accentMat);
  stripe.position.y = 1.02;
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.54, 0.34), bagMat);
  pack.position.set(0, 1.06, 0.32);
  pack.castShadow = true;
  const packStrip = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.04), accentMat);
  packStrip.position.set(0, 1.12, 0.49);
  root.add(torso, stripe, pack, packStrip);

  // Arms held forward holding the steaming Biryani & Singara boxes
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.33, 1.24, 0);
  const lSl = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.46, 0.15), poloMat);
  lSl.position.set(0.03, -0.14, -0.2);
  lSl.rotation.x = 1.15;
  leftArm.add(lSl);
  root.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.33, 1.24, 0);
  const rSl = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.46, 0.15), poloMat);
  rSl.position.set(-0.03, -0.14, -0.2);
  rSl.rotation.x = 1.15;
  rightArm.add(rSl);
  root.add(rightArm);

  // Stacked hot Kacchi Biryani boxes + Singara paper bag!
  const foodTray = new THREE.Group();
  foodTray.position.set(0, 1.08, -0.5);
  for (let i = 0; i < 2; i++) {
    const bBox = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.44), boxMat);
    bBox.position.y = i * 0.18;
    bBox.castShadow = true;
    const bLid = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.045, 0.47), lidMat);
    bLid.position.y = i * 0.18 + 0.09;
    const bTape = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.19, 0.48), poloMat);
    bTape.position.y = i * 0.18 + 0.01;
    foodTray.add(bBox, bLid, bTape);
  }
  // Golden Singara packet sitting on top!
  const singaraBag = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.18, 0.22),
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.85 }),
  );
  singaraBag.position.set(0.12, 0.39, 0);
  singaraBag.rotation.y = 0.25;
  const raitaCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.06, 0.13, 10),
    new THREE.MeshStandardMaterial({ color: 0xecfdf5, roughness: 0.35 }),
  );
  raitaCup.position.set(-0.16, 0.36, 0.04);
  foodTray.add(singaraBag, raitaCup);

  // Aroma steam puffs rising off the hot Kacchi Biryani
  const steamMeshes: THREE.Mesh[] = [];
  const steamMat = new THREE.MeshBasicMaterial({
    color: 0xfef3c7,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), steamMat.clone());
    puff.position.set((i - 1.5) * 0.11, 0.52 + i * 0.1, 0);
    foodTray.add(puff);
    steamMeshes.push(puff);
  }
  root.add(foodTray);

  // Smiling Head + Delivery Cap
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.35, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.38), skinMat);
  head.position.y = 0.2;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.15, 0.41), poloMat);
  cap.position.set(0, 0.41, 0);
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.22), accentMat);
  brim.position.set(0, 0.36, -0.26);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  [-0.09, 0.09].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.02), eyeMat);
    eye.position.set(ex, 0.23, -0.195);
    headGroup.add(eye);
  });
  const smile = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.04, 0.02),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  smile.position.set(0, 0.12, -0.195);
  headGroup.add(head, cap, brim, smile);
  root.add(headGroup);

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 2.3, 1.6),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.position.y = 1.1;
  hitMesh.userData = { interactKind: 'delivery' };
  root.add(hitMesh);

  root.visible = false;
  return { root, headGroup, leftArm, rightArm, foodTray, steamMeshes, pickupRingMat, hitMesh };
}

const BN_NUMS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;
function bnStr(v: number | string): string {
  return String(v).replace(/\d/g, (d) => BN_NUMS[Number(d)] ?? d);
}

/**
 * Creates two live redrawable CanvasTextures displayed directly on the player's own 3D dual monitors
 * so leads, salary balance, energy, and interactive USA FB Marketplace tasks appear right on screen!
 */
export function createPlayerMonitorPack(maxAniso: number): PlayerMonitorPack {
  const [lc, lctx] = makeCanvas(512, 320);
  const [rc, rctx] = makeCanvas(512, 320);

  const leftTex = new THREE.CanvasTexture(lc);
  leftTex.colorSpace = THREE.SRGBColorSpace;
  leftTex.anisotropy = Math.min(maxAniso, 8);

  const rightTex = new THREE.CanvasTexture(rc);
  rightTex.colorSpace = THREE.SRGBColorSpace;
  rightTex.anisotropy = Math.min(maxAniso, 8);

  const drawLeft: PlayerMonitorPack['drawLeft'] = (opts) => {
    lctx.fillStyle = opts.isNapping ? '#0b1024' : '#081226';
    lctx.fillRect(0, 0, 512, 320);

    // Top Facebook Marketplace style teal header
    lctx.fillStyle =
      opts.luck === 'hot_rush'
        ? '#065f46'
        : opts.luck === 'shadowban'
          ? '#7f1d1d'
          : '#0f2744';
    lctx.fillRect(0, 0, 512, 54);
    lctx.fillStyle = '#5eead4';
    lctx.font = 'bold 20px "Hind Siliguri", sans-serif';
    lctx.textAlign = 'left';
    lctx.fillText('USA Marketplace · Metabriz IT', 18, 34);
    lctx.fillStyle = '#fde68a';
    lctx.font = 'bold 18px "Hind Siliguri", sans-serif';
    lctx.textAlign = 'right';
    lctx.fillText(opts.shiftTime, 494, 34);

    if (opts.isNapping) {
      lctx.fillStyle = '#c4b5fd';
      lctx.textAlign = 'center';
      lctx.font = 'bold 40px "Hind Siliguri", sans-serif';
      lctx.fillText('Zzz... লুকিয়ে ঘুম', 256, 154);
      lctx.fillStyle = '#fbbf24';
      lctx.font = 'bold 22px "Hind Siliguri", sans-serif';
      lctx.fillText(`এনার্জি চার্জ হচ্ছে: ${bnStr(Math.round(opts.energy))}%`, 256, 206);
      lctx.fillStyle = '#f87171';
      lctx.font = 'bold 18px "Hind Siliguri", sans-serif';
      lctx.fillText('সাবধান! ধরা পড়লে ২০০ টাকা ফাইন', 256, 250);
      leftTex.needsUpdate = true;
      return;
    }

    // Two crisp KPI panels on the 3D screen
    lctx.fillStyle = '#0d2238';
    lctx.fillRect(18, 74, 228, 108);
    lctx.strokeStyle = '#10b981';
    lctx.lineWidth = 3;
    lctx.strokeRect(18, 74, 228, 108);
    lctx.textAlign = 'left';
    lctx.fillStyle = '#94a3b8';
    lctx.font = 'bold 17px "Hind Siliguri", sans-serif';
    lctx.fillText('মোট USA লিড', 32, 104);
    lctx.fillStyle = '#34d399';
    lctx.font = 'bold 48px "Hind Siliguri", sans-serif';
    lctx.fillText(bnStr(opts.leads), 32, 158);
    lctx.fillStyle = '#a7f3d0';
    lctx.font = 'bold 15px "Hind Siliguri", sans-serif';
    lctx.fillText(`আমার: ${bnStr(opts.myLeads)}`, 146, 158);

    lctx.fillStyle = '#1d1a10';
    lctx.fillRect(266, 74, 228, 108);
    lctx.strokeStyle = '#f59e0b';
    lctx.lineWidth = 3;
    lctx.strokeRect(266, 74, 228, 108);
    lctx.fillStyle = '#cbd5e1';
    lctx.font = 'bold 17px "Hind Siliguri", sans-serif';
    lctx.fillText('শিফট ব্যালেন্স', 280, 104);
    lctx.fillStyle = '#fbbf24';
    lctx.font = 'bold 40px "Hind Siliguri", sans-serif';
    lctx.fillText(`৳${bnStr(Math.round(opts.salaryTk).toLocaleString('en-US'))}`, 280, 156);

    // Energy & Tea boost bar
    lctx.fillStyle = '#cbd5e1';
    lctx.font = 'bold 17px "Hind Siliguri", sans-serif';
    lctx.fillText(`এনার্জি: ${bnStr(Math.round(opts.energy))}%`, 20, 218);
    if (opts.boostLeft > 0) {
      lctx.textAlign = 'right';
      lctx.fillStyle = '#fde047';
      lctx.fillText(`চা বুস্ট ২x · ${bnStr(Math.ceil(opts.boostLeft))}সে.`, 492, 218);
      lctx.textAlign = 'left';
    }
    lctx.fillStyle = '#1e293b';
    lctx.fillRect(18, 228, 476, 22);
    lctx.fillStyle = opts.energy < 40 ? '#f43f5e' : opts.boostLeft > 0 ? '#fbbf24' : '#10b981';
    lctx.fillRect(18, 228, Math.max(8, 476 * Math.min(1, opts.energy / 100)), 22);

    // Bottom listing ticker
    lctx.fillStyle = '#0e1b33';
    lctx.fillRect(18, 266, 476, 36);
    lctx.fillStyle = '#7dd3fc';
    lctx.font = 'bold 16px "Hind Siliguri", sans-serif';
    lctx.fillText(
      opts.luck === 'hot_rush'
        ? 'হট লিস্টিং রাশ চলছে! ২x লিড বোনাস!'
        : opts.luck === 'shadowban'
          ? 'সতর্কতা: শ্যাডোব্যান ওয়েভ · দ্রুত টাস্ক সম্পন্ন করুন'
          : 'Brooklyn 2BR $2,150 · Austin Studio $1,420 · Miami 1BR $1,890',
      28,
      290,
    );
    leftTex.needsUpdate = true;
  };

  const drawRight: PlayerMonitorPack['drawRight'] = (opts) => {
    if (opts.alertMode !== 'none') {
      const bright = Math.sin(opts.pulsePhase * 8) > 0;
      rctx.fillStyle = bright ? '#7f1d1d' : '#450a0a';
      rctx.fillRect(0, 0, 512, 320);
      rctx.strokeStyle = bright ? '#fecaca' : '#ef4444';
      rctx.lineWidth = 10;
      rctx.strokeRect(10, 10, 492, 300);

      rctx.textAlign = 'center';
      rctx.fillStyle = '#fef2f2';
      rctx.font = 'bold 34px "Hind Siliguri", sans-serif';
      const title =
        opts.alertMode === 'disabled'
          ? 'USA FB আইডি ডিজেবল্ড!'
          : opts.alertMode === 'suspended'
            ? 'মার্কেটপ্লেস সাসপেন্ডেড!'
            : 'অ্যাকাউন্ট লকড!';
      rctx.fillText(title, 256, 104);

      rctx.fillStyle = '#fde047';
      rctx.font = 'bold 26px "Hind Siliguri", sans-serif';
      rctx.fillText('“আজিব বাত তো!”', 256, 158);

      rctx.fillStyle = '#10b981';
      rctx.fillRect(86, 198, 340, 64);
      rctx.fillStyle = '#031c13';
      rctx.font = 'bold 24px "Hind Siliguri", sans-serif';
      rctx.fillText('নতুন ব্যাকআপ আইডি ধরুন', 256, 238);
      rightTex.needsUpdate = true;
      return;
    }

    rctx.fillStyle = '#081427';
    rctx.fillRect(0, 0, 512, 320);

    // Header
    rctx.fillStyle = '#102a48';
    rctx.fillRect(0, 0, 512, 54);
    rctx.textAlign = 'left';
    rctx.fillStyle = '#38bdf8';
    rctx.font = 'bold 20px "Hind Siliguri", sans-serif';
    rctx.fillText('মার্কেটপ্লেস টাস্ক ইনবক্স', 18, 34);
    if (opts.taskCity) {
      rctx.textAlign = 'right';
      rctx.fillStyle = '#a7f3d0';
      rctx.font = 'bold 17px monospace';
      rctx.fillText(opts.taskCity, 494, 34);
    }

    if (opts.taskTitle) {
      // Active interactive task!
      const urgent = opts.taskProgress < 0.35;
      rctx.fillStyle = urgent ? '#2a1219' : '#0d2538';
      rctx.fillRect(18, 72, 476, 224);
      rctx.strokeStyle = urgent ? '#f43f5e' : '#2dd4bf';
      rctx.lineWidth = 4;
      rctx.strokeRect(18, 72, 476, 224);

      rctx.textAlign = 'left';
      rctx.fillStyle = urgent ? '#fda4af' : '#5eead4';
      rctx.font = 'bold 18px "Hind Siliguri", sans-serif';
      rctx.fillText(`নতুন টাস্ক · বাকি ${bnStr(Math.ceil(opts.taskSecLeft))} সেকেন্ড`, 36, 108);

      rctx.fillStyle = '#ffffff';
      rctx.font = 'bold 28px "Hind Siliguri", sans-serif';
      rctx.fillText(opts.taskTitle, 36, 152);

      if (opts.taskDetail) {
        rctx.fillStyle = '#cbd5e1';
        rctx.font = '18px "Hind Siliguri", sans-serif';
        rctx.fillText(opts.taskDetail, 36, 188);
      }

      // Timer progress bar
      rctx.fillStyle = '#1e293b';
      rctx.fillRect(36, 208, 440, 18);
      rctx.fillStyle = urgent ? '#ef4444' : '#10b981';
      rctx.fillRect(36, 208, Math.max(4, 440 * Math.max(0, Math.min(1, opts.taskProgress))), 18);

      // Action button graphic
      rctx.fillStyle = '#10b981';
      rctx.fillRect(36, 238, 440, 44);
      rctx.textAlign = 'center';
      rctx.fillStyle = '#041f15';
      rctx.font = 'bold 22px "Hind Siliguri", sans-serif';
      rctx.fillText(`সম্পন্ন করুন · +${bnStr(opts.rewardLeads)} লিড!`, 256, 267);
    } else if (opts.flashText) {
      rctx.textAlign = 'center';
      rctx.fillStyle = opts.flashTone === 'good' ? '#052e22' : '#3b0c12';
      rctx.fillRect(28, 96, 456, 150);
      rctx.strokeStyle = opts.flashTone === 'good' ? '#10b981' : '#ef4444';
      rctx.lineWidth = 4;
      rctx.strokeRect(28, 96, 456, 150);
      rctx.fillStyle = opts.flashTone === 'good' ? '#34d399' : '#fca5a5';
      rctx.font = 'bold 34px "Hind Siliguri", sans-serif';
      rctx.fillText(opts.flashText, 256, 182);
    } else {
      rctx.textAlign = 'center';
      rctx.fillStyle = '#94a3b8';
      rctx.font = 'bold 24px "Hind Siliguri", sans-serif';
      rctx.fillText('ক্লায়েন্ট মেসেজের অপেক্ষায়...', 256, 152);
      rctx.fillStyle = '#38bdf8';
      rctx.font = '18px "Hind Siliguri", sans-serif';
      rctx.fillText('নতুন USA লিস্টিং টাস্ক আসছে', 256, 194);
    }
    rightTex.needsUpdate = true;
  };

  return {
    leftTex,
    rightTex,
    drawLeft,
    drawRight,
    dispose: () => {
      leftTex.dispose();
      rightTex.dispose();
    },
  };
}
