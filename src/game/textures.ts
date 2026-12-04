import * as THREE from 'three';
import type { LuckEventType } from './types';

export interface TexturePack {
  woodDesk: THREE.CanvasTexture;
  laneTrack: THREE.CanvasTexture;
  monitorLeft: Record<LuckEventType, THREE.CanvasTexture>;
  monitorRight: Record<LuckEventType, THREE.CanvasTexture>;
  fbCardFace: THREE.CanvasTexture;
  leadBubbleIcon: THREE.CanvasTexture;
  proxyShieldFace: THREE.CanvasTexture;
  neonSignLeft: THREE.CanvasTexture;
  neonSignRight: THREE.CanvasTexture;
  bdFlag: THREE.CanvasTexture;
  skylineWindowsWarm: THREE.CanvasTexture;
  skylineWindowsCool: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  steamPuff: THREE.CanvasTexture;
  sleepZ: THREE.CanvasTexture;
  coffeeSleeve: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function createTexturePack(maxAnisotropy: number): TexturePack {
  const created: THREE.CanvasTexture[] = [];

  const finalize = (
    canvas: HTMLCanvasElement,
    repeatX = 1,
    repeatY = 1,
    srgb = true,
  ): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(maxAnisotropy, 8);
    if (repeatX !== 1 || repeatY !== 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    tex.needsUpdate = true;
    created.push(tex);
    return tex;
  };

  // 1. Warm walnut desk wood grain
  const [woodC, wCtx] = makeCanvas(512, 256);
  const wGrad = wCtx.createLinearGradient(0, 0, 512, 256);
  wGrad.addColorStop(0, '#5a3a26');
  wGrad.addColorStop(0.5, '#6a452e');
  wGrad.addColorStop(1, '#4f3220');
  wCtx.fillStyle = wGrad;
  wCtx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 95; i++) {
    const y = (i / 95) * 256;
    wCtx.strokeStyle = i % 3 === 0 ? 'rgba(32, 16, 8, 0.24)' : 'rgba(135, 90, 54, 0.14)';
    wCtx.lineWidth = 1 + (i % 4);
    wCtx.beginPath();
    wCtx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) {
      wCtx.lineTo(x, y + Math.sin(x * 0.018 + i * 0.45) * 3.2);
    }
    wCtx.stroke();
  }
  const woodDesk = finalize(woodC, 2, 1);

  // 2. Digital 3-lane track grid with chevrons (scrolls smoothly along +Z)
  const [laneC, lCtx] = makeCanvas(512, 512);
  lCtx.fillStyle = '#0c152b';
  lCtx.fillRect(0, 0, 512, 512);
  // Subtle lane tint bands
  lCtx.fillStyle = 'rgba(20, 184, 166, 0.06)';
  lCtx.fillRect(14, 0, 148, 512);
  lCtx.fillRect(182, 0, 148, 512);
  lCtx.fillRect(350, 0, 148, 512);
  // Horizontal scanlines
  lCtx.strokeStyle = 'rgba(94, 234, 212, 0.16)';
  lCtx.lineWidth = 3;
  for (let y = 0; y < 512; y += 64) {
    lCtx.beginPath();
    lCtx.moveTo(0, y);
    lCtx.lineTo(512, y);
    lCtx.stroke();
  }
  // Lane divider glowing dashed lines
  lCtx.fillStyle = 'rgba(148, 240, 230, 0.65)';
  [171, 341].forEach((x) => {
    for (let y = 16; y < 512; y += 64) {
      lCtx.fillRect(x - 3, y, 6, 36);
    }
  });
  // Forward-pointing chevrons in each lane pointing toward the player (+Y in canvas)
  lCtx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  lCtx.lineWidth = 6;
  lCtx.lineCap = 'round';
  lCtx.lineJoin = 'round';
  [88, 256, 424].forEach((cx) => {
    for (let y = 88; y < 512; y += 128) {
      lCtx.beginPath();
      lCtx.moveTo(cx - 28, y - 16);
      lCtx.lineTo(cx, y + 10);
      lCtx.lineTo(cx + 28, y - 16);
      lCtx.stroke();
    }
  });
  const laneTrack = finalize(laneC, 1, 5);

  // 3. Dual monitor USA apartment rental listing screens
  const buildMonitor = (side: 'left' | 'right', event: LuckEventType): THREE.CanvasTexture => {
    const [c, ctx] = makeCanvas(512, 320);
    ctx.fillStyle = event === 'shadowban' ? '#1c0d14' : event === 'hot_rush' ? '#091f1a' : '#0f172a';
    ctx.fillRect(0, 0, 512, 320);

    // Top browser bar
    ctx.fillStyle = event === 'shadowban' ? '#450a0a' : event === 'hot_rush' ? '#064e3b' : '#1e293b';
    ctx.fillRect(0, 0, 512, 42);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(
      side === 'left' ? 'USA Marketplace · Rentals' : 'Messenger · Live Leads',
      18,
      27,
    );

    const statusColor =
      event === 'shadowban' ? '#f87171' : event === 'hot_rush' ? '#34d399' : '#38bdf8';
    const statusText =
      event === 'shadowban' ? 'LOCK RISK' : event === 'hot_rush' ? '2X HOT RUSH' : 'US SHIFT';
    ctx.fillStyle = statusColor;
    roundRect(ctx, 376, 10, 122, 23, 6);
    ctx.fill();
    ctx.fillStyle = '#090d16';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(statusText, 392, 26);

    if (side === 'left') {
      const listings = [
        { title: 'Brooklyn 2BR Loft', price: '$2,450/mo', color1: '#2563eb', color2: '#f59e0b', city: 'NYC · Pet Friendly' },
        { title: 'Austin Sky Studio', price: '$1,690/mo', color1: '#059669', color2: '#38bdf8', city: 'TX · Available Now' },
        { title: 'Miami Bay Condo', price: '$2,150/mo', color1: '#0891b2', color2: '#fb7185', city: 'FL · Pool + Gym' },
        { title: 'Dallas Townhouse', price: '$1,890/mo', color1: '#7c3aed', color2: '#fbbf24', city: 'TX · 2 Car Garage' },
      ];
      listings.forEach((item, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const x = 18 + col * 242;
        const y = 58 + row * 124;
        ctx.fillStyle = '#1e293b';
        roundRect(ctx, x, y, 228, 112, 10);
        ctx.fill();

        // Stylized apartment card illustration
        const g = ctx.createLinearGradient(x, y, x + 228, y + 60);
        g.addColorStop(0, item.color1);
        g.addColorStop(1, item.color2);
        ctx.fillStyle = g;
        roundRect(ctx, x + 8, y + 8, 212, 54, 6);
        ctx.fill();

        // Tiny apartment building silhouette
        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.fillRect(x + 26, y + 24, 34, 38);
        ctx.fillRect(x + 68, y + 16, 42, 46);
        ctx.fillRect(x + 118, y + 30, 30, 32);
        ctx.fillStyle = '#fef08a';
        for (let wy = 0; wy < 3; wy++) {
          ctx.fillRect(x + 74, y + 22 + wy * 11, 8, 6);
          ctx.fillRect(x + 88, y + 22 + wy * 11, 8, 6);
        }

        // Price tag
        ctx.fillStyle = event === 'shadowban' ? '#ef4444' : '#10b981';
        roundRect(ctx, x + 132, y + 14, 82, 20, 4);
        ctx.fill();
        ctx.fillStyle = '#04120c';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(item.price, x + 139, y + 28);

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(item.title, x + 10, y + 81);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '11px sans-serif';
        ctx.fillText(item.city, x + 10, y + 99);
      });
    } else {
      // Right monitor: Messenger live lead inbox
      const chats = [
        { name: 'Sarah M. (Brooklyn)', msg: 'Hi, is this apartment still available?', badge: 'NEW', col: '#10b981' },
        { name: 'Carlos R. (Austin)', msg: 'Can I tour tomorrow at 4 PM EST?', badge: 'HOT', col: '#f59e0b' },
        { name: 'Emily K. (Miami)', msg: 'Credit 720+, ready to move next week!', badge: 'LEAD', col: '#34d399' },
        { name: 'Jason T. (Dallas)', msg: 'Sent my phone number for application.', badge: 'NEW', col: '#38bdf8' },
      ];
      chats.forEach((chat, i) => {
        const y = 60 + i * 60;
        ctx.fillStyle = i === 0 && event === 'hot_rush' ? '#064e3b' : '#1e293b';
        roundRect(ctx, 18, y, 476, 50, 10);
        ctx.fill();

        // Avatar circle
        ctx.fillStyle = chat.col;
        ctx.beginPath();
        ctx.arc(46, y + 25, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#08101c';
        ctx.font = 'bold 15px sans-serif';
        ctx.fillText(chat.name[0], 41, y + 30);

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(chat.name, 74, y + 21);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '12px sans-serif';
        ctx.fillText(chat.msg, 74, y + 39);

        ctx.fillStyle = event === 'shadowban' ? '#ef4444' : chat.col;
        roundRect(ctx, 430, y + 14, 52, 22, 5);
        ctx.fill();
        ctx.fillStyle = '#061018';
        ctx.font = 'bold 11px monospace';
        ctx.fillText(event === 'shadowban' ? 'HOLD' : chat.badge, 441, y + 29);
      });
    }

    if (event === 'shadowban') {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 504, 312);
    } else if (event === 'hot_rush') {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 504, 312);
    }

    return finalize(c);
  };

  const monitorLeft: Record<LuckEventType, THREE.CanvasTexture> = {
    normal: buildMonitor('left', 'normal'),
    hot_rush: buildMonitor('left', 'hot_rush'),
    shadowban: buildMonitor('left', 'shadowban'),
  };
  const monitorRight: Record<LuckEventType, THREE.CanvasTexture> = {
    normal: buildMonitor('right', 'normal'),
    hot_rush: buildMonitor('right', 'hot_rush'),
    shadowban: buildMonitor('right', 'shadowban'),
  };

  // 4. Verified USA FB ID golden card face
  const [fbC, fCtx] = makeCanvas(256, 160);
  const fGrad = fCtx.createLinearGradient(0, 0, 256, 160);
  fGrad.addColorStop(0, '#fef08a');
  fGrad.addColorStop(0.5, '#f59e0b');
  fGrad.addColorStop(1, '#b45309');
  fCtx.fillStyle = fGrad;
  fCtx.fillRect(0, 0, 256, 160);
  fCtx.strokeStyle = '#fffbeb';
  fCtx.lineWidth = 6;
  fCtx.strokeRect(8, 8, 240, 144);
  // Blue verified top stripe
  fCtx.fillStyle = '#1d4ed8';
  fCtx.fillRect(14, 14, 228, 34);
  fCtx.fillStyle = '#ffffff';
  fCtx.font = 'bold 16px sans-serif';
  fCtx.fillText('VERIFIED USA ID', 24, 37);
  // Small checkmark badge
  fCtx.fillStyle = '#38bdf8';
  fCtx.beginPath();
  fCtx.arc(218, 31, 12, 0, Math.PI * 2);
  fCtx.fill();
  fCtx.strokeStyle = '#ffffff';
  fCtx.lineWidth = 3;
  fCtx.beginPath();
  fCtx.moveTo(212, 31);
  fCtx.lineTo(216, 36);
  fCtx.lineTo(225, 26);
  fCtx.stroke();
  // Avatar silhouette box
  fCtx.fillStyle = '#1e293b';
  roundRect(fCtx, 22, 62, 58, 72, 8);
  fCtx.fill();
  fCtx.fillStyle = '#fde68a';
  fCtx.beginPath();
  fCtx.arc(51, 86, 13, 0, Math.PI * 2);
  fCtx.fill();
  fCtx.beginPath();
  fCtx.arc(51, 124, 20, Math.PI, 0);
  fCtx.fill();
  // Text lines + USA stripes accent
  fCtx.fillStyle = '#451a03';
  fCtx.font = 'bold 18px sans-serif';
  fCtx.fillText('FB MARKET', 94, 86);
  fCtx.font = 'bold 13px monospace';
  fCtx.fillText('TRUST: 100%', 94, 108);
  for (let s = 0; s < 4; s++) {
    fCtx.fillStyle = s % 2 === 0 ? '#dc2626' : '#ffffff';
    fCtx.fillRect(94, 120 + s * 4, 136, 4);
  }
  const fbCardFace = finalize(fbC);

  // 5. Green Apartment Lead icon
  const [leadC, leadCtx] = makeCanvas(256, 256);
  leadCtx.fillStyle = '#059669';
  leadCtx.fillRect(0, 0, 256, 256);
  leadCtx.fillStyle = '#ecfdf5';
  // House roof
  leadCtx.beginPath();
  leadCtx.moveTo(128, 44);
  leadCtx.lineTo(208, 114);
  leadCtx.lineTo(48, 114);
  leadCtx.closePath();
  leadCtx.fill();
  // House body
  roundRect(leadCtx, 68, 110, 120, 90, 10);
  leadCtx.fill();
  // Dollar sign inside
  leadCtx.fillStyle = '#047857';
  leadCtx.font = 'bold 68px sans-serif';
  leadCtx.textAlign = 'center';
  leadCtx.fillText('$', 128, 180);
  const leadBubbleIcon = finalize(leadC);

  // 6. Blue Proxy Shield face
  const [prC, prCtx] = makeCanvas(256, 256);
  const pGrad = prCtx.createRadialGradient(128, 110, 12, 128, 128, 130);
  pGrad.addColorStop(0, '#7dd3fc');
  pGrad.addColorStop(0.6, '#0284c7');
  pGrad.addColorStop(1, '#0c4a6e');
  prCtx.fillStyle = pGrad;
  prCtx.fillRect(0, 0, 256, 256);
  prCtx.strokeStyle = 'rgba(255,255,255,0.88)';
  prCtx.lineWidth = 8;
  prCtx.beginPath();
  prCtx.arc(128, 118, 56, 0, Math.PI * 2);
  prCtx.stroke();
  prCtx.beginPath();
  prCtx.moveTo(72, 118);
  prCtx.lineTo(184, 118);
  prCtx.moveTo(128, 62);
  prCtx.lineTo(128, 174);
  prCtx.stroke();
  prCtx.fillStyle = '#ffffff';
  prCtx.font = 'bold 34px monospace';
  prCtx.textAlign = 'center';
  prCtx.fillText('USA IP', 128, 214);
  const proxyShieldFace = finalize(prC);

  // 7. Neon wall signs
  const makeNeonSign = (topText: string, bottomText: string, color: string): THREE.CanvasTexture => {
    const [nc, nCtx] = makeCanvas(512, 160);
    nCtx.fillStyle = '#090f20';
    roundRect(nCtx, 4, 4, 504, 152, 18);
    nCtx.fill();
    nCtx.strokeStyle = color;
    nCtx.lineWidth = 6;
    roundRect(nCtx, 12, 12, 488, 136, 14);
    nCtx.stroke();
    nCtx.shadowColor = color;
    nCtx.shadowBlur = 18;
    nCtx.fillStyle = '#ffffff';
    nCtx.textAlign = 'center';
    nCtx.font = 'bold 46px sans-serif';
    nCtx.fillText(topText, 256, 78);
    nCtx.fillStyle = color;
    nCtx.font = 'bold 26px monospace';
    nCtx.fillText(bottomText, 256, 120);
    return finalize(nc);
  };
  const neonSignLeft = makeNeonSign('DHAKA HQ', '12 AM - 6 AM EST', '#2dd4bf');
  const neonSignRight = makeNeonSign('CHA & LEADS', 'USA MARKETPLACE', '#fbbf24');

  // 8. Bangladesh flag texture (desk flag + wall art)
  const [bdC, bCtx] = makeCanvas(256, 160);
  bCtx.fillStyle = '#006a4e';
  bCtx.fillRect(0, 0, 256, 160);
  bCtx.fillStyle = '#f42a41';
  bCtx.beginPath();
  bCtx.arc(116, 80, 48, 0, Math.PI * 2);
  bCtx.fill();
  const bdFlag = finalize(bdC);

  // 9. City skyline glowing window grids
  const makeBuildingWindows = (warm: boolean): THREE.CanvasTexture => {
    const [bc, bctx] = makeCanvas(128, 256);
    bctx.fillStyle = warm ? '#131a32' : '#10182f';
    bctx.fillRect(0, 0, 128, 256);
    const cols = 4;
    const rows = 12;
    let seed = warm ? 42 : 97;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lit = rand();
        if (lit > 0.42) {
          if (warm) {
            bctx.fillStyle = lit > 0.82 ? '#fde68a' : lit > 0.62 ? '#fbbf24' : '#f59e0b';
          } else {
            bctx.fillStyle = lit > 0.84 ? '#a5f3fc' : lit > 0.64 ? '#38bdf8' : '#fde68a';
          }
        } else {
          bctx.fillStyle = '#1b2646';
        }
        bctx.fillRect(10 + c * 28, 10 + r * 20, 18, 11);
      }
    }
    return finalize(bc);
  };
  const skylineWindowsWarm = makeBuildingWindows(true);
  const skylineWindowsCool = makeBuildingWindows(false);

  // 10. Soft radial contact shadow
  const [shC, sCtx] = makeCanvas(128, 128);
  const sGrad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  sGrad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  sGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  sGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = finalize(shC, 1, 1, false);

  // 11. Soft steam puff sprite
  const [stC, stCtx] = makeCanvas(64, 64);
  const stGrad = stCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  stGrad.addColorStop(0, 'rgba(255, 250, 240, 0.72)');
  stGrad.addColorStop(0.5, 'rgba(255, 245, 225, 0.25)');
  stGrad.addColorStop(1, 'rgba(255, 245, 225, 0)');
  stCtx.fillStyle = stGrad;
  stCtx.fillRect(0, 0, 64, 64);
  const steamPuff = finalize(stC);

  // 12. Floating "Z" badge for Sleep Ghost
  const [zC, zCtx] = makeCanvas(64, 64);
  zCtx.fillStyle = '#e9d5ff';
  zCtx.font = 'bold 48px sans-serif';
  zCtx.textAlign = 'center';
  zCtx.textBaseline = 'middle';
  zCtx.shadowColor = '#a855f7';
  zCtx.shadowBlur = 10;
  zCtx.fillText('Z', 32, 34);
  const sleepZ = finalize(zC);

  // 13. Black Coffee sleeve texture
  const [cfC, cfCtx] = makeCanvas(256, 64);
  cfCtx.fillStyle = '#d97706';
  cfCtx.fillRect(0, 0, 256, 64);
  cfCtx.fillStyle = '#1c1917';
  cfCtx.font = 'bold 26px monospace';
  cfCtx.textAlign = 'center';
  cfCtx.fillText('US SHIFT · CAFE', 128, 41);
  const coffeeSleeve = finalize(cfC);

  return {
    woodDesk,
    laneTrack,
    monitorLeft,
    monitorRight,
    fbCardFace,
    leadBubbleIcon,
    proxyShieldFace,
    neonSignLeft,
    neonSignRight,
    bdFlag,
    skylineWindowsWarm,
    skylineWindowsCool,
    contactShadow,
    steamPuff,
    sleepZ,
    coffeeSleeve,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}
