import * as THREE from 'three';
import type { ItemKind } from './types';
import { LANE_POSITIONS } from './types';
import type { TexturePack } from './textures';

export interface ProtagonistRig {
  root: THREE.Group;
  chairSwivel: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  shieldDome: THREE.Mesh;
  focusHalo: THREE.Mesh;
}

export interface DeskRefs {
  group: THREE.Group;
  leftScreenMat: THREE.MeshStandardMaterial;
  rightScreenMat: THREE.MeshStandardMaterial;
  catchPadMats: THREE.MeshStandardMaterial[];
  chaCupWorldOrigin: THREE.Vector3;
  routerLedMat: THREE.MeshStandardMaterial;
}

export interface OfficeRefs {
  group: THREE.Group;
  laneRailMats: THREE.MeshStandardMaterial[];
  ceilingBarMats: THREE.MeshStandardMaterial[];
  portalRingMat: THREE.MeshStandardMaterial;
  beaconMats: THREE.MeshBasicMaterial[];
  starsMesh: THREE.InstancedMesh;
}

/**
 * Stylized low-poly Bangladeshi night-shift Lead Generation Specialist
 * seated in a 5-star wheeled rotating ergonomic office chair.
 */
export function buildProtagonist(textures: TexturePack): ProtagonistRig {
  const root = new THREE.Group();

  // Contact shadow on floor (y = 0.02 to prevent Z-fighting)
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 2.1),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  // Materials with contrasting roughness / metalness
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.2 });
  const chairDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.1 });
  const chairAccentMat = new THREE.MeshStandardMaterial({ color: 0x14b8a6, roughness: 0.5, metalness: 0.08 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc68652, roughness: 0.65, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x18141c, roughness: 0.85, metalness: 0.05 });
  const hoodieMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.78, metalness: 0.02 });
  const hoodieTrimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7, metalness: 0.05 });
  const jeansMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.86, metalness: 0.02 });
  const sneakerMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55, metalness: 0.05 });
  const headsetMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.45 });
  const headsetGlowMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    emissive: 0x14b8a6,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const glassFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.25 });

  // 1. Wheeled 5-star chair base (non-swiveling ground assembly)
  const baseGroup = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.42, 8), chromeMat);
  hub.position.y = 0.27;
  baseGroup.add(hub);

  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.58), chairDarkMat);
    leg.position.set(Math.sin(angle) * 0.26, 0.1, Math.cos(angle) * 0.26);
    leg.rotation.y = angle;
    baseGroup.add(leg);

    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 8), chromeMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(Math.sin(angle) * 0.5, 0.055, Math.cos(angle) * 0.5);
    baseGroup.add(wheel);
  }
  root.add(baseGroup);

  // 2. Swiveling chair upper + character
  const chairSwivel = new THREE.Group();
  chairSwivel.position.y = 0.5;
  root.add(chairSwivel);

  // Seat cushion
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.84), chairDarkMat);
  seat.castShadow = true;
  chairSwivel.add(seat);

  const seatTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.8), chairAccentMat);
  seatTrimL.position.set(-0.44, 0.03, 0);
  chairSwivel.add(seatTrimL);
  const seatTrimR = seatTrimL.clone();
  seatTrimR.position.x = 0.44;
  chairSwivel.add(seatTrimR);

  // Curved sporty backrest (behind the character at +Z since camera is at +Z looking -Z)
  // Keep backrest sleek & lower-to-mid height so the hero silhouette pops cleanly from third-person view!
  const backSupport = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 0.1), chromeMat);
  backSupport.position.set(0, 0.34, 0.42);
  backSupport.rotation.x = 0.14;
  chairSwivel.add(backSupport);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.82, 0.12), chairDarkMat);
  backrest.position.set(0, 0.62, 0.42);
  backrest.rotation.x = 0.08;
  backrest.castShadow = true;
  chairSwivel.add(backrest);

  const backStripeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.78, 0.14), chairAccentMat);
  backStripeL.position.set(-0.36, 0.62, 0.42);
  backStripeL.rotation.x = 0.08;
  chairSwivel.add(backStripeL);
  const backStripeR = backStripeL.clone();
  backStripeR.position.x = 0.36;
  chairSwivel.add(backStripeR);

  // Glowing accent bar on the back of the gaming chair (cool visual read for the camera!)
  const chairBackGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.07, 0.03),
    headsetGlowMat,
  );
  chairBackGlow.position.set(0, 0.84, 0.5);
  chairSwivel.add(chairBackGlow);

  // Armrests
  [-0.5, 0.5].forEach((x) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.36, 0.09), chromeMat);
    post.position.set(x, 0.22, 0.08);
    chairSwivel.add(post);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.46), chairDarkMat);
    pad.position.set(x, 0.41, 0.02);
    chairSwivel.add(pad);
  });

  // Legs (seated jeans + sneakers reaching forward toward desk)
  [-0.19, 0.19].forEach((x) => {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.56), jeansMat);
    thigh.position.set(x, 0.14, -0.26);
    chairSwivel.add(thigh);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.46, 0.2), jeansMat);
    shin.position.set(x, -0.14, -0.46);
    chairSwivel.add(shin);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.34), sneakerMat);
    shoe.position.set(x, -0.36, -0.54);
    chairSwivel.add(shoe);
  });

  // 3. Torso (animated lean & bounce)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.22, 0.04);
  chairSwivel.add(torsoGroup);

  // Vibrant mustard-amber Dhaka night-shift hoodie
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.29, 0.78, 8), hoodieMat);
  chest.scale.set(1.18, 1, 0.78);
  chest.position.y = 0.42;
  chest.castShadow = true;
  torsoGroup.add(chest);

  // Dark sporty hood resting behind collar
  const hoodCollar = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.1, 6, 10), hoodieTrimMat);
  hoodCollar.rotation.x = Math.PI / 2 - 0.22;
  hoodCollar.position.set(0, 0.82, 0.08);
  torsoGroup.add(hoodCollar);

  // Back graphic emblem (Bangladesh green/red stripe badge on hoodie back!)
  const backBadgeBg = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.2, 0.03),
    new THREE.MeshStandardMaterial({ map: textures.bdFlag, roughness: 0.6 }),
  );
  backBadgeBg.position.set(0, 0.52, 0.27);
  torsoGroup.add(backBadgeBg);

  // Arms (left & right pivot at shoulders)
  const makeArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.44, 0.72, -0.02);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.38, 7), hoodieMat);
    upper.position.set(side * 0.04, -0.14, -0.14);
    upper.rotation.x = 0.8;
    upper.rotation.z = side * 0.18;
    upper.castShadow = true;
    arm.add(upper);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.07, 7), hoodieTrimMat);
    cuff.position.set(side * 0.07, -0.24, -0.27);
    cuff.rotation.x = 1.05;
    arm.add(cuff);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.3, 7), skinMat);
    forearm.position.set(side * 0.04, -0.25, -0.44);
    forearm.rotation.x = 1.48;
    arm.add(forearm);

    const hand = new THREE.Mesh(new THREE.DodecahedronGeometry(0.095, 0), skinMat);
    hand.position.set(side * 0.01, -0.24, -0.6);
    arm.add(hand);

    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  torsoGroup.add(leftArm, rightArm);

  // 4. Head + Hair + Glasses + RGB Over-Ear Headset
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.92, -0.02);
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.16, 8), skinMat);
  neck.position.y = 0.05;
  headGroup.add(neck);

  // Low-poly stylized cartoon head
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), skinMat);
  head.scale.set(0.96, 1.05, 0.98);
  head.position.y = 0.36;
  head.castShadow = true;
  headGroup.add(head);

  // Stylized dark tousled hair cap + spikes
  const hairMain = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.36, 1),
    hairMat,
  );
  hairMain.scale.set(1.02, 0.86, 1.04);
  hairMain.position.set(0, 0.48, 0.05);
  hairMain.castShadow = true;
  headGroup.add(hairMain);

  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.3, 0.24), hairMat);
  hairBack.position.set(0, 0.34, 0.24);
  headGroup.add(hairBack);

  // Playful front tuft
  const tuft1 = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.24, 5), hairMat);
  tuft1.position.set(-0.08, 0.72, -0.18);
  tuft1.rotation.set(-0.6, 0.2, 0.25);
  headGroup.add(tuft1);
  const tuft2 = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 5), hairMat);
  tuft2.position.set(0.11, 0.71, -0.15);
  tuft2.rotation.set(-0.5, -0.2, -0.3);
  headGroup.add(tuft2);

  // Round blue-light glasses (visible when character swivels / during idle camera sweep)
  [-0.12, 0.12].forEach((x) => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 6, 12), glassFrameMat);
    rim.position.set(x, 0.36, -0.32);
    headGroup.add(rim);
  });

  // Over-ear RGB Gaming Headset (distinctive silhouette from behind!)
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.38, 0.048, 6, 14, Math.PI),
    headsetMat,
  );
  band.position.set(0, 0.4, 0.02);
  headGroup.add(band);

  [-0.37, 0.37].forEach((x) => {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 10), headsetMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(x, 0.36, 0.02);
    headGroup.add(cup);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 6, 12), headsetGlowMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(x + (x > 0 ? 0.055 : -0.055), 0.36, 0.02);
    headGroup.add(ring);
  });

  // Boom microphone
  const micCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.37, 0.31, -0.04),
    new THREE.Vector3(-0.34, 0.24, -0.28),
    new THREE.Vector3(-0.14, 0.22, -0.4),
  ]);
  const micBoom = new THREE.Mesh(new THREE.TubeGeometry(micCurve, 8, 0.016, 6, false), headsetMat);
  headGroup.add(micBoom);

  // Proxy Shield bubble (toggled visible when Clean USA Proxy shield is active)
  const shieldDome = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.38, 1),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  shieldDome.position.set(0, 1.25, -0.1);
  shieldDome.visible = false;
  root.add(shieldDome);

  // Cha / Coffee Slow-Mo golden ground halo
  const focusHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.32, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  focusHalo.rotation.x = -Math.PI / 2;
  focusHalo.position.y = 0.04;
  focusHalo.visible = false;
  root.add(focusHalo);

  return {
    root,
    chairSwivel,
    torsoGroup,
    headGroup,
    leftArm,
    rightArm,
    shieldDome,
    focusHalo,
  };
}

/**
 * Wide executive 3D night-shift desk positioned right in front of the player,
 * framed by dual glowing USA apartment monitors, steaming tea cup, warm lamp,
 * keyboard, Bangladesh desk flag, router, and 3 interactive catch pads.
 */
export function buildOfficeDesk(textures: TexturePack): DeskRefs {
  const group = new THREE.Group();
  const deskY = 1.06;
  const deskZ = 1.65;

  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodDesk,
    roughness: 0.52,
    metalness: 0.06,
  });
  const metalLegMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.32,
    metalness: 0.78,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.3,
    metalness: 0.55,
  });
  const deskTrimMat = new THREE.MeshStandardMaterial({
    color: 0x14b8a6,
    emissive: 0x0d9488,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });

  // Main desktop slab (wide enough to cover all 3 lanes + side monitor wings)
  const topWidth = 11.4;
  const topDepth = 1.75;
  const desktop = new THREE.Mesh(new THREE.BoxGeometry(topWidth, 0.14, topDepth), woodMat);
  desktop.position.set(0, deskY, deskZ);
  desktop.castShadow = true;
  desktop.receiveShadow = true;
  group.add(desktop);

  // Subtle glowing LED edge strip along front edge facing camera
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(topWidth - 0.1, 0.04, 0.04), deskTrimMat);
  ledStrip.position.set(0, deskY - 0.05, deskZ + topDepth / 2 + 0.01);
  group.add(ledStrip);

  // Sturdy industrial steel frame legs
  [-5.25, 5.25].forEach((x) => {
    const legF = new THREE.Mesh(new THREE.BoxGeometry(0.18, deskY - 0.07, 0.18), metalLegMat);
    legF.position.set(x, (deskY - 0.07) / 2, deskZ + 0.62);
    group.add(legF);
    const legB = legF.clone();
    legB.position.z = deskZ - 0.62;
    group.add(legB);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 1.55), metalLegMat);
    foot.position.set(x, 0.04, deskZ);
    group.add(foot);
  });

  // Modesty panel under desk
  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(10.3, 0.42, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 }),
  );
  panel.position.set(0, deskY - 0.32, deskZ - 0.65);
  group.add(panel);

  // 3 Interactive Glowing Catch Pads integrated on top of the desk (y offset >= 0.02)
  const catchPadMats: THREE.MeshStandardMaterial[] = [];
  LANE_POSITIONS.forEach((lx) => {
    const padFrame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.03, 1.05), bezelMat);
    padFrame.position.set(lx, deskY + 0.085, deskZ - 0.06);
    group.add(padFrame);

    const padMat = new THREE.MeshStandardMaterial({
      color: 0x14b8a6,
      emissive: 0x0d9488,
      emissiveIntensity: 0.4,
      roughness: 0.25,
      metalness: 0.2,
    });
    catchPadMats.push(padMat);
    const padSurface = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.032, 0.88), padMat);
    padSurface.position.set(lx, deskY + 0.095, deskZ - 0.06);
    group.add(padSurface);

    // Subtle RGB keyboard strip near player side of center lane
    if (lx === 0) {
      const kb = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.045, 0.34), bezelMat);
      kb.position.set(0, deskY + 0.11, deskZ + 0.55);
      kb.rotation.x = 0.08;
      group.add(kb);
      const keys = new THREE.Mesh(
        new THREE.BoxGeometry(1.02, 0.02, 0.25),
        new THREE.MeshStandardMaterial({
          color: 0x334155,
          emissive: 0x14b8a6,
          emissiveIntensity: 0.45,
          roughness: 0.4,
        }),
      );
      keys.position.set(0, deskY + 0.135, deskZ + 0.55);
      keys.rotation.x = 0.08;
      group.add(keys);

      const mouse = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.08, 4, 8), bezelMat);
      mouse.rotation.x = Math.PI / 2;
      mouse.scale.set(1, 1, 0.58);
      mouse.position.set(0.82, deskY + 0.1, deskZ + 0.55);
      group.add(mouse);
    }
  });

  // Left & Right Dual Glowing Monitors (angled inward on desk wings — ZERO lane obstruction!)
  const leftScreenMat = new THREE.MeshStandardMaterial({
    map: textures.monitorLeft.normal,
    emissiveMap: textures.monitorLeft.normal,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.85,
    roughness: 0.18,
    metalness: 0.05,
  });
  const rightScreenMat = new THREE.MeshStandardMaterial({
    map: textures.monitorRight.normal,
    emissiveMap: textures.monitorRight.normal,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.85,
    roughness: 0.18,
    metalness: 0.05,
  });

  const buildMonitorUnit = (x: number, rotY: number, screenMat: THREE.MeshStandardMaterial) => {
    const mon = new THREE.Group();
    mon.position.set(x, deskY + 0.07, deskZ - 0.18);
    mon.rotation.y = rotY;

    const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.05, 8), metalLegMat);
    standBase.position.y = 0.025;
    mon.add(standBase);

    const standNeck = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.65, 0.09), metalLegMat);
    standNeck.position.set(0, 0.36, -0.06);
    standNeck.rotation.x = -0.08;
    mon.add(standNeck);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.18, 1.38, 0.1), bezelMat);
    frame.position.set(0, 1.05, 0);
    frame.castShadow = true;
    mon.add(frame);

    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.04, 1.24), screenMat);
    screen.position.set(0, 1.05, 0.055);
    mon.add(screen);

    // Subtle glowing chin LED
    const chin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 0.02), deskTrimMat);
    chin.position.set(0, 0.39, 0.055);
    mon.add(chin);

    group.add(mon);
  };

  buildMonitorUnit(-4.35, 0.44, leftScreenMat);
  buildMonitorUnit(4.35, -0.44, rightScreenMat);

  // Articulated Warm Desk Lamp (far left corner)
  const lamp = new THREE.Group();
  lamp.position.set(-5.22, deskY + 0.07, deskZ + 0.35);
  lamp.rotation.y = 0.55;
  const lampBrass = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.72, roughness: 0.25 });
  lamp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.06, 10), bezelMat));
  const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), lampBrass);
  arm1.position.set(-0.08, 0.36, 0);
  arm1.rotation.z = 0.22;
  lamp.add(arm1);
  const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.55, 6), lampBrass);
  arm2.position.set(0.08, 0.84, 0);
  arm2.rotation.z = -0.58;
  lamp.add(arm2);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.26, 10, 1, false), lampBrass);
  shade.position.set(0.29, 0.9, 0);
  shade.rotation.z = 0.45;
  lamp.add(shade);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4 }),
  );
  bulb.position.set(0.33, 0.81, 0);
  lamp.add(bulb);
  group.add(lamp);

  // Steaming 3D Tong-er Cha (Tea) Cup on Saucer (right front corner of desk)
  const chaX = 3.85;
  const chaZ = deskZ + 0.46;
  const chaGroup = new THREE.Group();
  chaGroup.position.set(chaX, deskY + 0.07, chaZ);
  const saucerMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22, metalness: 0.08 });
  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.18, 0.04, 12), saucerMat);
  saucer.position.y = 0.02;
  chaGroup.add(saucer);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.28, 12), saucerMat);
  cup.position.y = 0.17;
  cup.castShadow = true;
  chaGroup.add(cup);
  const cupStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.155, 0.145, 0.06, 12),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35 }),
  );
  cupStripe.position.y = 0.21;
  chaGroup.add(cupStripe);
  const teaLiquid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.138, 0.138, 0.02, 12),
    new THREE.MeshStandardMaterial({
      color: 0xb45309,
      emissive: 0x78350f,
      emissiveIntensity: 0.4,
      roughness: 0.15,
    }),
  );
  teaLiquid.position.y = 0.295;
  chaGroup.add(teaLiquid);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 6, 10, Math.PI), saucerMat);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.14, 0.17, 0);
  chaGroup.add(handle);
  group.add(chaGroup);

  // Miniature Bangladesh Desk Flag (left side near monitor)
  const flagStand = new THREE.Group();
  flagStand.position.set(-3.45, deskY + 0.07, deskZ + 0.45);
  flagStand.rotation.y = 0.3;
  flagStand.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.03, 8), lampBrass));
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 6), lampBrass);
  pole.position.y = 0.31;
  flagStand.add(pole);
  const cloth = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.22),
    new THREE.MeshStandardMaterial({
      map: textures.bdFlag,
      side: THREE.DoubleSide,
      roughness: 0.65,
    }),
  );
  cloth.position.set(0.18, 0.5, 0);
  flagStand.add(cloth);
  group.add(flagStand);

  // Wi-Fi Router with blinking LEDs (far right corner)
  const router = new THREE.Group();
  router.position.set(5.1, deskY + 0.07, deskZ + 0.38);
  router.rotation.y = -0.45;
  const rBody = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.32), bezelMat);
  rBody.position.y = 0.045;
  router.add(rBody);
  [-0.18, 0.18].forEach((ax) => {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.42, 6), bezelMat);
    ant.position.set(ax, 0.24, -0.1);
    ant.rotation.z = ax > 0 ? -0.18 : 0.18;
    router.add(ant);
  });
  const routerLedMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.6,
  });
  const rLeds = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 0.02), routerLedMat);
  rLeds.position.set(0, 0.05, 0.165);
  router.add(rLeds);
  group.add(router);

  return {
    group,
    leftScreenMat,
    rightScreenMat,
    catchPadMats,
    chaCupWorldOrigin: new THREE.Vector3(chaX, deskY + 0.42, chaZ),
    routerLedMat,
  };
}

/**
 * Full stylized Dhaka night-time IT office room + 3-lane neon digital highway
 * + panoramic floor-to-ceiling night window overlooking glowing 3D Dhaka skyline & stars.
 */
export function buildOfficeEnvironment(textures: TexturePack): OfficeRefs {
  const group = new THREE.Group();

  // Office floor
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x11172a,
    roughness: 0.68,
    metalness: 0.18,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 52), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -14);
  floor.receiveShadow = true;
  group.add(floor);

  // Subtle cozy runner carpet beneath the protagonist's rolling chair
  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 0.02, 3.6),
    new THREE.MeshStandardMaterial({ color: 0x1f2942, roughness: 0.92 }),
  );
  rug.position.set(0, 0.01, 3.2);
  rug.receiveShadow = true;
  group.add(rug);

  // 3-Lane Elevated Neon Digital Track (extends from Z = -35 right to desk edge Z = 0.8)
  const trackLen = 36.2;
  const trackCenterZ = -17.3;
  const trackY = 0.94;

  const trackBase = new THREE.Mesh(
    new THREE.BoxGeometry(7.7, 0.24, trackLen),
    new THREE.MeshStandardMaterial({ color: 0x0b1224, roughness: 0.45, metalness: 0.5 }),
  );
  trackBase.position.set(0, trackY - 0.14, trackCenterZ);
  trackBase.receiveShadow = true;
  group.add(trackBase);

  const trackSurface = new THREE.Mesh(
    new THREE.PlaneGeometry(7.35, trackLen),
    new THREE.MeshStandardMaterial({
      map: textures.laneTrack,
      emissiveMap: textures.laneTrack,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.55,
      roughness: 0.28,
      metalness: 0.3,
    }),
  );
  trackSurface.rotation.x = -Math.PI / 2;
  trackSurface.position.set(0, trackY, trackCenterZ);
  trackSurface.receiveShadow = true;
  group.add(trackSurface);

  // Glowing side rails along the 3-lane track (recolored dynamically by Luck Events!)
  const laneRailMats: THREE.MeshStandardMaterial[] = [];
  [-3.82, -1.175, 1.175, 3.82].forEach((rx, idx) => {
    const isOuter = idx === 0 || idx === 3;
    const mat = new THREE.MeshStandardMaterial({
      color: isOuter ? 0x2dd4bf : 0x38bdf8,
      emissive: isOuter ? 0x14b8a6 : 0x0284c7,
      emissiveIntensity: isOuter ? 1.5 : 0.7,
      roughness: 0.2,
    });
    laneRailMats.push(mat);
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(isOuter ? 0.14 : 0.045, isOuter ? 0.18 : 0.03, trackLen),
      mat,
    );
    rail.position.set(rx, trackY + (isOuter ? 0.08 : 0.018), trackCenterZ);
    group.add(rail);
  });

  // Glowing Digital Marketplace Arch Gate at Z = -34.5 where items stream in
  const portalGroup = new THREE.Group();
  portalGroup.position.set(0, trackY, -34.8);
  const archFrameMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.72,
    roughness: 0.28,
  });
  const portalRingMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    emissive: 0x14b8a6,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  [-4.2, 4.2].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 0.55), archFrameMat);
    pillar.position.set(px, 2.2, 0);
    portalGroup.add(pillar);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.2, 0.6), portalRingMat);
    strip.position.set(px + (px > 0 ? -0.22 : 0.22), 2.2, 0);
    portalGroup.add(strip);
  });
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.45, 0.6), archFrameMat);
  topBeam.position.set(0, 4.4, 0);
  portalGroup.add(topBeam);
  const topGlow = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.14, 0.64), portalRingMat);
  topGlow.position.set(0, 4.18, 0);
  portalGroup.add(topGlow);
  group.add(portalGroup);

  // Cozy Office Side Walls (Acoustic wood slats + matte midnight walls)
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x171f36, roughness: 0.88, metalness: 0.05 });
  const slatMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.68, metalness: 0.04 });

  [-8.6, 8.6].forEach((wx) => {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 10.5, 46), wallMat);
    sideWall.position.set(wx, 5.25, -14);
    group.add(sideWall);

    // Baseboard trim
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.35, 46),
      new THREE.MeshStandardMaterial({ color: 0x0b1020, roughness: 0.7 }),
    );
    base.position.set(wx, 0.175, -14);
    group.add(base);

    // Warm vertical wood accent slats along both office walls
    for (let z = -30; z <= 4; z += 2.2) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 8.8, 0.22), slatMat);
      slat.position.set(wx + (wx > 0 ? -0.24 : 0.24), 4.6, z);
      group.add(slat);
    }

    // Subtle floating office shelves with colorful books
    [-6, -15, -24].forEach((sz) => {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 3.2), slatMat);
      shelf.position.set(wx + (wx > 0 ? -0.55 : 0.55), 3.2, sz);
      group.add(shelf);
      const bookColors = [0xf59e0b, 0x14b8a6, 0x38bdf8, 0xf43f5e, 0xa855f7];
      for (let b = 0; b < 5; b++) {
        const bh = 0.42 + ((b * 17) % 3) * 0.14;
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.4, bh, 0.18),
          new THREE.MeshStandardMaterial({ color: bookColors[(b + Math.abs(sz)) % 5], roughness: 0.7 }),
        );
        book.position.set(wx + (wx > 0 ? -0.5 : 0.5), 3.25 + bh / 2, sz - 0.9 + b * 0.28);
        group.add(book);
      }
    });
  });

  // Glowing Dhaka Neon Signs on Left & Right office walls
  const makeWallSign = (tex: THREE.CanvasTexture, x: number, y: number, z: number, rotY: number) => {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 1.25, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x0b1120, roughness: 0.4, metalness: 0.6 }),
    );
    frame.position.set(x, y, z);
    frame.rotation.y = rotY;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(3.64, 1.12),
      new THREE.MeshBasicMaterial({ map: tex }),
    );
    face.position.z = 0.08;
    frame.add(face);
    group.add(frame);
  };
  makeWallSign(textures.neonSignLeft, -8.28, 5.1, -9.5, Math.PI / 2);
  makeWallSign(textures.neonSignRight, 8.28, 5.1, -9.5, -Math.PI / 2);

  // Split AC unit on the left office wall (classic Dhaka IT office touch!)
  const ac = new THREE.Group();
  ac.position.set(-8.15, 7.1, -17.5);
  ac.rotation.y = Math.PI / 2;
  const acBody = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.72, 0.56),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.1 }),
  );
  ac.add(acBody);
  const acVent = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.12, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }),
  );
  acVent.position.set(0, -0.22, 0.28);
  ac.add(acVent);
  const acTemp = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.1, 0.04),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  acTemp.position.set(1.05, 0.08, 0.285);
  ac.add(acTemp);
  group.add(ac);

  // Framed Bangladesh Flag art on right wall
  const flagArt = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 1.55, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
  );
  flagArt.position.set(8.28, 5.6, -19.5);
  flagArt.rotation.y = -Math.PI / 2;
  const flagFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.16, 1.34),
    new THREE.MeshStandardMaterial({ map: textures.bdFlag, roughness: 0.6 }),
  );
  flagFace.position.z = 0.06;
  flagArt.add(flagFace);
  group.add(flagArt);

  // Potted low-poly indoor plants flanking the office
  const potMat = new THREE.MeshStandardMaterial({ color: 0xc26d47, roughness: 0.75 });
  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.55 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.5 });
  const buildPlant = (x: number, z: number, scale = 1) => {
    const p = new THREE.Group();
    p.position.set(x, 0, z);
    p.scale.setScalar(scale);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.34, 0.72, 8), potMat);
    pot.position.y = 0.36;
    p.add(pot);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.48, 0.1, 8), potMat);
    rim.position.y = 0.72;
    p.add(rim);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 1.15, 5),
        i % 2 === 0 ? leafMat1 : leafMat2,
      );
      leaf.position.set(Math.sin(a) * 0.24, 1.18, Math.cos(a) * 0.24);
      leaf.rotation.set(Math.cos(a) * 0.48, a, -Math.sin(a) * 0.48);
      p.add(leaf);
    }
    group.add(p);
  };
  buildPlant(-6.6, -2.8, 1.15);
  buildPlant(6.6, -2.8, 1.1);
  buildPlant(-6.9, -18.5, 1.35);
  buildPlant(6.9, -18.5, 1.3);

  // Hanging Linear LED Ceiling Pendant Bars (recolored dynamically during Luck Events!)
  const ceilingBarMats: THREE.MeshStandardMaterial[] = [];
  for (let z = -28; z <= -2; z += 6.5) {
    const barMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.25,
      roughness: 0.2,
    });
    ceilingBarMats.push(barMat);
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 0.16, 0.24),
      archFrameMat,
    );
    housing.position.set(0, 8.7, z);
    group.add(housing);
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.08, 0.18), barMat);
    diffuser.position.set(0, 8.61, z);
    group.add(diffuser);
  }

  // Panoramic Floor-to-Ceiling Mullioned Night Window Frame at Z = -36.5
  const winZ = -36.8;
  const mullionMat = new THREE.MeshStandardMaterial({
    color: 0x0b1020,
    metalness: 0.65,
    roughness: 0.35,
  });
  const topFrame = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.8, 0.5), mullionMat);
  topFrame.position.set(0, 10.2, winZ);
  group.add(topFrame);
  const midTransom = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.22, 0.35), mullionMat);
  midTransom.position.set(0, 6.2, winZ);
  group.add(midTransom);
  [-8.6, -4.3, 0, 4.3, 8.6].forEach((mx) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 10.6, 0.38), mullionMat);
    post.position.set(mx, 5.2, winZ);
    group.add(post);
  });

  // Glowing 3D Dhaka Night City Skyline outside the window (Z = -42 to -68)
  const skylineGroup = new THREE.Group();
  const warmMat = new THREE.MeshStandardMaterial({
    map: textures.skylineWindowsWarm,
    emissiveMap: textures.skylineWindowsWarm,
    emissive: new THREE.Color(0xffd27d),
    emissiveIntensity: 0.95,
    roughness: 0.5,
  });
  const coolMat = new THREE.MeshStandardMaterial({
    map: textures.skylineWindowsCool,
    emissiveMap: textures.skylineWindowsCool,
    emissive: new THREE.Color(0x93c5fd),
    emissiveIntensity: 0.85,
    roughness: 0.5,
  });
  const darkRoofMat = new THREE.MeshStandardMaterial({ color: 0x0b1124, roughness: 0.8 });
  const beaconMats: THREE.MeshBasicMaterial[] = [];

  const towers = [
    { x: -16, z: -48, w: 3.6, h: 15, d: 3.4, warm: true, spire: true },
    { x: -11.5, z: -45, w: 3.2, h: 11.5, d: 3.0, warm: false, spire: false },
    { x: -7.6, z: -50, w: 3.9, h: 17.5, d: 3.6, warm: true, spire: true },
    { x: -3.2, z: -47, w: 3.1, h: 12.8, d: 3.0, warm: false, spire: false },
    { x: 0.8, z: -53, w: 4.4, h: 20.5, d: 3.8, warm: true, spire: true },
    { x: 5.5, z: -46, w: 3.2, h: 13.4, d: 3.2, warm: false, spire: false },
    { x: 9.6, z: -51, w: 3.8, h: 16.8, d: 3.4, warm: true, spire: true },
    { x: 14.2, z: -47, w: 3.5, h: 12.2, d: 3.2, warm: false, spire: false },
    { x: -14, z: -58, w: 4.8, h: 19, d: 4.0, warm: false, spire: false },
    { x: -5.5, z: -61, w: 5.2, h: 22, d: 4.2, warm: false, spire: true },
    { x: 4.2, z: -60, w: 4.9, h: 19.5, d: 4.0, warm: true, spire: false },
    { x: 12.8, z: -59, w: 4.6, h: 18.2, d: 4.0, warm: true, spire: false },
  ];

  towers.forEach((t) => {
    const sideMat = t.warm ? warmMat : coolMat;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(t.w, t.h, t.d),
      [sideMat, sideMat, darkRoofMat, darkRoofMat, sideMat, sideMat],
    );
    mesh.position.set(t.x, t.h / 2 - 4, t.z);
    skylineGroup.add(mesh);

    if (t.spire) {
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 2.8, 6), darkRoofMat);
      spire.position.set(t.x, t.h - 4 + 1.4, t.z);
      skylineGroup.add(spire);
      const bMat = new THREE.MeshBasicMaterial({ color: 0xff3b5c });
      beaconMats.push(bMat);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), bMat);
      beacon.position.set(t.x, t.h - 4 + 2.85, t.z);
      skylineGroup.add(beacon);
    }
  });

  // Glowing distant Hatirjheel-inspired curved arch bridge glow
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-14, 0.6, -42),
    new THREE.Vector3(-7, 2.9, -42),
    new THREE.Vector3(0, 1.4, -42),
    new THREE.Vector3(7, 2.9, -42),
    new THREE.Vector3(14, 0.6, -42),
  ]);
  const bridgeGlow = new THREE.Mesh(
    new THREE.TubeGeometry(bridgeCurve, 24, 0.14, 6, false),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
  );
  skylineGroup.add(bridgeGlow);

  // Warm Crescent Moon high in the right window pane
  const moonGroup = new THREE.Group();
  moonGroup.position.set(11.5, 16.5, -66);
  const moonDisk = new THREE.Mesh(
    new THREE.CircleGeometry(2.5, 24),
    new THREE.MeshBasicMaterial({ color: 0xfef3c7 }),
  );
  moonGroup.add(moonDisk);
  const moonCut = new THREE.Mesh(
    new THREE.CircleGeometry(2.15, 24),
    new THREE.MeshBasicMaterial({ color: 0x090f24 }),
  );
  moonCut.position.set(-0.95, 0.45, 0.05);
  moonGroup.add(moonCut);
  skylineGroup.add(moonGroup);

  group.add(skylineGroup);

  // Twinkling Instanced Stars across the night sky outside the window
  const starCount = 140;
  const starGeo = new THREE.OctahedronGeometry(0.14, 0);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const starsMesh = new THREE.InstancedMesh(starGeo, starMat, starCount);
  const dummy = new THREE.Object3D();
  const sColor = new THREE.Color();
  const starPalette = [0xffffff, 0xfef08a, 0xbae6fd, 0xfde68a];
  for (let i = 0; i < starCount; i++) {
    dummy.position.set(
      (Math.random() - 0.5) * 62,
      4 + Math.random() * 22,
      -68 - Math.random() * 14,
    );
    const sc = 0.45 + Math.random() * 1.15;
    dummy.scale.setScalar(sc);
    dummy.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    dummy.updateMatrix();
    starsMesh.setMatrixAt(i, dummy.matrix);
    sColor.setHex(starPalette[i % starPalette.length]);
    starsMesh.setColorAt(i, sColor);
  }
  starsMesh.instanceMatrix.needsUpdate = true;
  if (starsMesh.instanceColor) starsMesh.instanceColor.needsUpdate = true;
  starsMesh.frustumCulled = false;
  group.add(starsMesh);

  return {
    group,
    laneRailMats,
    ceilingBarMats,
    portalRingMat,
    beaconMats,
    starsMesh,
  };
}

/**
 * Shared ground ring helper attached below every flying item so players can
 * read exact lane alignment & depth instantaneously.
 */
function addLaneRing(parent: THREE.Group, colorHex: number, radius = 0.68): void {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.72, radius, 18),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  ring.name = 'laneRing';
  parent.add(ring);
}

/**
 * Builds composite 3-10 part stylized low-poly 3D meshes for every collectible,
 * power-up, and hazard. Bottom-center pivot sits right on trackY!
 */
export function buildSpawnItemMesh(kind: ItemKind, textures: TexturePack): THREE.Group {
  const wrapper = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'spinBody';
  body.position.y = 1.05;
  wrapper.add(body);

  switch (kind) {
    case 'lead': {
      // Green "Apartment Lead" 3D Message Bubble (extruded speech bubble + house/$ emblem + floating chat dots)
      addLaneRing(wrapper, 0x10b981, 0.7);
      const shape = new THREE.Shape();
      const w = 0.62;
      const h = 0.46;
      const r = 0.18;
      shape.moveTo(-w + r, -h);
      shape.lineTo(-0.18, -h);
      shape.lineTo(-0.38, -h - 0.25);
      shape.lineTo(0.06, -h);
      shape.lineTo(w - r, -h);
      shape.quadraticCurveTo(w, -h, w, -h + r);
      shape.lineTo(w, h - r);
      shape.quadraticCurveTo(w, h, w - r, h);
      shape.lineTo(-w + r, h);
      shape.quadraticCurveTo(-w, h, -w, h - r);
      shape.lineTo(-w, -h + r);
      shape.quadraticCurveTo(-w, -h, -w + r, -h);

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.05,
        bevelSegments: 2,
      });
      geo.center();
      const bubbleMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.1,
      });
      const bubble = new THREE.Mesh(geo, bubbleMat);
      bubble.castShadow = true;
      body.add(bubble);

      const emblemMat = new THREE.MeshBasicMaterial({ map: textures.leadBubbleIcon });
      const front = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.62), emblemMat);
      front.position.set(0, 0.09, 0.18);
      body.add(front);
      const back = front.clone();
      back.rotation.y = Math.PI;
      back.position.z = -0.18;
      body.add(back);

      // Orbiting white notification pips
      const pipMat = new THREE.MeshBasicMaterial({ color: 0xd1fae5 });
      [-0.22, 0, 0.22].forEach((px) => {
        const pip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), pipMat);
        pip.position.set(px, 0.64, 0);
        body.add(pip);
      });
      break;
    }

    case 'fb_id': {
      // Golden "Verified USA FB ID" Metallic Card
      addLaneRing(wrapper, 0xf59e0b, 0.78);
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xb45309,
        emissiveIntensity: 0.45,
        metalness: 0.85,
        roughness: 0.18,
      });
      const card = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.82, 0.12), goldMat);
      card.castShadow = true;
      body.add(card);

      const faceMat = new THREE.MeshStandardMaterial({
        map: textures.fbCardFace,
        emissiveMap: textures.fbCardFace,
        emissive: new THREE.Color(0xfef08a),
        emissiveIntensity: 0.35,
        metalness: 0.35,
        roughness: 0.25,
      });
      const f = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.72), faceMat);
      f.position.z = 0.066;
      body.add(f);
      const b = f.clone();
      b.rotation.y = Math.PI;
      b.position.z = -0.066;
      body.add(b);

      // Glowing golden halo ring around card
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.82, 0.035, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xfef08a }),
      );
      halo.rotation.x = 0.35;
      body.add(halo);
      break;
    }

    case 'proxy': {
      // Blue "Clean USA Proxy" 3D Heraldic Shield
      addLaneRing(wrapper, 0x38bdf8, 0.74);
      const s = new THREE.Shape();
      s.moveTo(0, 0.62);
      s.lineTo(0.54, 0.38);
      s.lineTo(0.46, -0.18);
      s.quadraticCurveTo(0.28, -0.5, 0, -0.66);
      s.quadraticCurveTo(-0.28, -0.5, -0.46, -0.18);
      s.lineTo(-0.54, 0.38);
      s.closePath();

      const shieldGeo = new THREE.ExtrudeGeometry(s, {
        depth: 0.18,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.04,
        bevelSegments: 2,
      });
      shieldGeo.center();
      const rimMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.85,
        roughness: 0.2,
      });
      const rim = new THREE.Mesh(shieldGeo, rimMat);
      rim.castShadow = true;
      body.add(rim);

      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.7,
        roughness: 0.2,
        metalness: 0.3,
      });
      const core = new THREE.Mesh(shieldGeo, coreMat);
      core.scale.set(0.84, 0.84, 1.15);
      body.add(core);

      const badge = new THREE.Mesh(
        new THREE.CircleGeometry(0.32, 16),
        new THREE.MeshBasicMaterial({ map: textures.proxyShieldFace }),
      );
      badge.position.set(0, 0.04, 0.165);
      body.add(badge);
      const badgeB = badge.clone();
      badgeB.rotation.y = Math.PI;
      badgeB.position.z = -0.165;
      body.add(badgeB);
      break;
    }

    case 'cha': {
      // Glowing "Tong-er Cha (Tea)" Glass Cup on Saucer + Golden Aura
      addLaneRing(wrapper, 0xfbbf24, 0.86);
      const cupMat = new THREE.MeshStandardMaterial({
        color: 0xfffbeb,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.35,
        roughness: 0.18,
        metalness: 0.1,
      });
      const malaiMat = new THREE.MeshStandardMaterial({
        color: 0xd97706,
        emissive: 0xb45309,
        emissiveIntensity: 0.75,
        roughness: 0.15,
      });
      const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.38, 0.08, 12), cupMat);
      saucer.position.y = -0.34;
      body.add(saucer);

      // Faceted Dhaka tong tea glass silhouette
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.26, 0.64, 10), cupMat);
      glass.castShadow = true;
      body.add(glass);

      const tea = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.46, 10), malaiMat);
      tea.position.y = 0.08;
      body.add(tea);

      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.045, 6, 10, Math.PI), cupMat);
      handle.rotation.z = -Math.PI / 2;
      handle.position.set(0.34, 0.02, 0);
      body.add(handle);

      // Tiny brass spoon leaning out
      const spoon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.52, 6),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.85, roughness: 0.2 }),
      );
      spoon.position.set(-0.18, 0.36, 0);
      spoon.rotation.z = 0.45;
      body.add(spoon);

      // Rising golden aura ring
      const aura = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.032, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xfde047 }),
      );
      aura.rotation.x = Math.PI / 2 + 0.25;
      body.add(aura);
      break;
    }

    case 'coffee': {
      // Glowing "Black Coffee" Mug with sleeve & energetic orange aura
      addLaneRing(wrapper, 0xfb923c, 0.86);
      const mugMat = new THREE.MeshStandardMaterial({
        color: 0x1c1917,
        roughness: 0.35,
        metalness: 0.25,
      });
      const sleeveMat = new THREE.MeshStandardMaterial({
        map: textures.coffeeSleeve,
        emissiveMap: textures.coffeeSleeve,
        emissive: new THREE.Color(0xf97316),
        emissiveIntensity: 0.45,
        roughness: 0.6,
      });
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 0.78, 12), mugMat);
      mug.castShadow = true;
      body.add(mug);

      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.36, 0.32, 12, 1, true), sleeveMat);
      sleeve.position.y = -0.02;
      body.add(sleeve);

      const crema = new THREE.Mesh(
        new THREE.CylinderGeometry(0.33, 0.33, 0.05, 12),
        new THREE.MeshStandardMaterial({
          color: 0x7c2d12,
          emissive: 0xc2410c,
          emissiveIntensity: 0.65,
          roughness: 0.15,
        }),
      );
      crema.position.y = 0.38;
      body.add(crema);

      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 6, 10, Math.PI), mugMat);
      handle.rotation.z = -Math.PI / 2;
      handle.position.set(0.37, 0.02, 0);
      body.add(handle);

      const aura = new THREE.Mesh(
        new THREE.TorusGeometry(0.7, 0.032, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xfb923c }),
      );
      aura.rotation.x = Math.PI / 2 - 0.28;
      body.add(aura);
      break;
    }

    case 'padlock': {
      // Red 3D Padlock ("Account Locked")
      addLaneRing(wrapper, 0xef4444, 0.78);
      const redMat = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0x991b1b,
        emissiveIntensity: 0.65,
        roughness: 0.32,
        metalness: 0.2,
      });
      const steelMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.9,
        roughness: 0.18,
      });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 });

      const lockBody = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.78, 0.36), redMat);
      lockBody.position.y = -0.14;
      lockBody.castShadow = true;
      body.add(lockBody);

      const band = new THREE.Mesh(new THREE.BoxGeometry(1.01, 0.14, 0.39), darkMat);
      band.position.y = -0.4;
      body.add(band);

      const shackle = new THREE.Mesh(
        new THREE.TorusGeometry(0.31, 0.088, 8, 16, Math.PI),
        steelMat,
      );
      shackle.position.y = 0.24;
      body.add(shackle);

      // Keyhole front & back
      [0.19, -0.19].forEach((kz) => {
        const holeTop = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 10), darkMat);
        holeTop.rotation.x = Math.PI / 2;
        holeTop.position.set(0, -0.04, kz);
        body.add(holeTop);
        const holeBot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.19, 0.03), darkMat);
        holeBot.position.set(0, -0.16, kz);
        body.add(holeBot);
      });
      break;
    }

    case 'warning': {
      // Warning Triangle ("Marketplace Suspended")
      addLaneRing(wrapper, 0xf97316, 0.78);
      const tri = new THREE.Shape();
      tri.moveTo(0, 0.68);
      tri.lineTo(0.68, -0.5);
      tri.lineTo(-0.68, -0.5);
      tri.closePath();

      const outerGeo = new THREE.ExtrudeGeometry(tri, {
        depth: 0.2,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.04,
        bevelSegments: 2,
      });
      outerGeo.center();
      const warnRedMat = new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xc2410c,
        emissiveIntensity: 0.7,
        roughness: 0.28,
      });
      const outer = new THREE.Mesh(outerGeo, warnRedMat);
      outer.castShadow = true;
      body.add(outer);

      const innerMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65 });
      const inner = new THREE.Mesh(outerGeo, innerMat);
      inner.scale.set(0.7, 0.7, 1.12);
      inner.position.y = -0.04;
      body.add(inner);

      // Crisp bright yellow "!" on front and back
      const exclMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      [0.165, -0.165].forEach((ez) => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.04), exclMat);
        bar.position.set(0, 0.06, ez);
        body.add(bar);
        const dot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.04), exclMat);
        dot.position.set(0, -0.24, ez);
        body.add(dot);
      });
      break;
    }

    case 'hammer': {
      // Broken Ban Hammer ("ID Disabled")
      addLaneRing(wrapper, 0xdc2626, 0.84);
      const ironMat = new THREE.MeshStandardMaterial({
        color: 0x991b1b,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.65,
        metalness: 0.7,
        roughness: 0.3,
      });
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78 });
      const steelMat = new THREE.MeshStandardMaterial({ color: 0xfca5a5, metalness: 0.8, roughness: 0.25 });

      const gavel = new THREE.Group();
      gavel.rotation.z = -0.45;

      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.96, 8), ironMat);
      head.rotation.z = Math.PI / 2;
      head.position.y = 0.26;
      head.castShadow = true;
      gavel.add(head);

      [-0.48, 0.48].forEach((hx) => {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 8), steelMat);
        cap.rotation.z = Math.PI / 2;
        cap.position.set(hx, 0.26, 0);
        gavel.add(cap);
      });

      // Jagged snapped upper + detached lower wooden handle
      const handleTop = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.56, 7), woodMat);
      handleTop.position.y = -0.14;
      gavel.add(handleTop);

      const handleBroken = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.32, 7), woodMat);
      handleBroken.position.set(0.14, -0.58, 0.04);
      handleBroken.rotation.z = 0.55;
      gavel.add(handleBroken);

      // Glowing crack band across hammer center
      const crack = new THREE.Mesh(
        new THREE.TorusGeometry(0.29, 0.03, 5, 10),
        new THREE.MeshBasicMaterial({ color: 0xfef08a }),
      );
      crack.rotation.y = Math.PI / 2;
      crack.position.set(0.08, 0.26, 0);
      gavel.add(crack);

      body.add(gavel);
      break;
    }

    case 'ghost': {
      // Floating Purple "Sleep Ghost" with scalloped skirt, droopy eyes, and rising "Z"
      addLaneRing(wrapper, 0xa855f7, 0.78);
      const ghostMat = new THREE.MeshStandardMaterial({
        color: 0x9333ea,
        emissive: 0x6b21a8,
        emissiveIntensity: 0.75,
        roughness: 0.38,
        transparent: true,
        opacity: 0.92,
      });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2), ghostMat);
      dome.position.y = 0.16;
      dome.castShadow = true;
      body.add(dome);

      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.52, 12), ghostMat);
      skirt.position.y = -0.1;
      body.add(skirt);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.26, 6), ghostMat);
        tail.rotation.x = Math.PI;
        tail.position.set(Math.sin(a) * 0.37, -0.44, Math.cos(a) * 0.37);
        body.add(tail);
      }

      // Cute sleepy glowing eyes (facing +Z toward player)
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      [-0.17, 0.17].forEach((ex) => {
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.04), eyeMat);
        eye.position.set(ex, 0.18, 0.45);
        eye.rotation.z = ex > 0 ? 0.2 : -0.2;
        body.add(eye);
      });
      const mouth = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0x2e1065 }),
      );
      mouth.position.set(0, 0.01, 0.46);
      body.add(mouth);

      // Tiny floating "Z" sprite
      const zSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: textures.sleepZ, transparent: true }),
      );
      zSprite.scale.set(0.42, 0.42, 1);
      zSprite.position.set(0.46, 0.62, 0.1);
      body.add(zSprite);
      break;
    }
  }

  return wrapper;
}
