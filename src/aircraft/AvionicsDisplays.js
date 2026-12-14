import * as THREE from 'three';

// High-DPI Airbus A350-900 XWB Thales-Style Glass Cockpit & Cabin IFE Suite
// Renders:
// 1. PFD (with 3D Synthetic Vision Terrain Grid, FPV Bird, Speed/Alt Tapes) + ND (with EGPWS Terrain Heatmap & A350 Vertical Display VD)
// 2. ECAM / System Display (Twin Rolls-Royce Trent XWB-84 Gauges, Wing Flap/Slat Schematic, Landing Gear & Pressurization)
// 3. FCU + EFIS Illuminated Glareshield LCD & Pushbutton Panel
// 4. Static High-Res Backlit Airbus Overhead Systems & Center Pedestal RMP/FMS Panel Atlas
// 5. Passenger 13.3" HD Seatback IFE Flightshow Moving Map (with live satellite tile underlay!)

export class AvionicsDisplays {
  constructor() {
    // 1. Wide Symmetrical PFD + ND Pair (1280 x 640)
    this.pfdNdCanvas = document.createElement('canvas');
    this.pfdNdCanvas.width = 1280;
    this.pfdNdCanvas.height = 640;
    this.pfdNdCtx = this.pfdNdCanvas.getContext('2d');
    this.pfdNdTexture = new THREE.CanvasTexture(this.pfdNdCanvas);
    this.pfdNdTexture.colorSpace = THREE.SRGBColorSpace;
    this.pfdNdTexture.anisotropy = 4;

    // 2. Center ECAM / Engine & Systems Display (640 x 640)
    this.ecamCanvas = document.createElement('canvas');
    this.ecamCanvas.width = 640;
    this.ecamCanvas.height = 640;
    this.ecamCtx = this.ecamCanvas.getContext('2d');
    this.ecamTexture = new THREE.CanvasTexture(this.ecamCanvas);
    this.ecamTexture.colorSpace = THREE.SRGBColorSpace;
    this.ecamTexture.anisotropy = 4;

    // 3. Glareshield FCU (Flight Control Unit) Digital Readout Strip (1024 x 192)
    this.fcuCanvas = document.createElement('canvas');
    this.fcuCanvas.width = 1024;
    this.fcuCanvas.height = 192;
    this.fcuCtx = this.fcuCanvas.getContext('2d');
    this.fcuTexture = new THREE.CanvasTexture(this.fcuCanvas);
    this.fcuTexture.colorSpace = THREE.SRGBColorSpace;

    // 4. Passenger 13.3" HD Seatback IFE Touchscreen (640 x 400)
    this.ifeCanvas = document.createElement('canvas');
    this.ifeCanvas.width = 640;
    this.ifeCanvas.height = 400;
    this.ifeCtx = this.ifeCanvas.getContext('2d');
    this.ifeTexture = new THREE.CanvasTexture(this.ifeCanvas);
    this.ifeTexture.colorSpace = THREE.SRGBColorSpace;

    // 5. Lower Center Pedestal MFD / FMS Flight Management Display (512 x 384)
    this.fmsCanvas = document.createElement('canvas');
    this.fmsCanvas.width = 512;
    this.fmsCanvas.height = 384;
    this.fmsCtx = this.fmsCanvas.getContext('2d');
    this.fmsTexture = new THREE.CanvasTexture(this.fmsCanvas);
    this.fmsTexture.colorSpace = THREE.SRGBColorSpace;

    // 6. Static High-Res Backlit Overhead & Pedestal Avionics Atlas (1024 x 1024, baked once!)
    this.panelsTexture = this._bakeOverheadAndPedestalAtlas();

    this.liveSatelliteImage = null;
    this.activeSeatLabel = 'SEAT 28K';
    this._accum = 0;
  }

  _bakeOverheadAndPedestalAtlas() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    // Airbus RAL 5014 dark blue-slate base
    ctx.fillStyle = '#1b2634';
    ctx.fillRect(0, 0, 1024, 1024);

    // Subtle anodized panel grain
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.025)';
      ctx.fillRect(Math.random() * 1024, Math.random() * 1024, 3, 2);
    }

    // ========== TOP HALF (y = 0..512): OVERHEAD SYSTEMS PANEL ==========
    const sections = [
      { x: 16, y: 14, w: 318, h: 150, title: 'ADIRS / FLT CTL', cols: 4, rows: 2 },
      { x: 352, y: 14, w: 320, h: 150, title: 'HYD & FUEL PUMPS', cols: 5, rows: 2 },
      { x: 690, y: 14, w: 318, h: 150, title: 'ELEC AC / DC BUS', cols: 4, rows: 2 },
      { x: 16, y: 178, w: 318, h: 156, title: 'AIR COND / PACKS', cols: 4, rows: 2 },
      { x: 352, y: 178, w: 320, h: 156, title: 'ANTI ICE / PROBE', cols: 4, rows: 2 },
      { x: 690, y: 178, w: 318, h: 156, title: 'CABIN PRESS / APU', cols: 4, rows: 2 },
      { x: 16, y: 348, w: 992, h: 148, title: 'EXT LIGHTS  •  STROBE  •  BEACON  •  WING  •  NAV & LOGO  •  LDG  •  SIGNS', cols: 11, rows: 1 },
    ];

    for (const sec of sections) {
      ctx.strokeStyle = 'rgba(203, 225, 248, 0.48)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sec.x, sec.y, sec.w, sec.h, 8);
      ctx.stroke();

      ctx.fillStyle = '#1b2634';
      const tw = Math.min(sec.w - 24, sec.title.length * 9 + 16);
      ctx.fillRect(sec.x + 14, sec.y - 8, tw, 16);
      ctx.fillStyle = '#d8e8f8';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(sec.title, sec.x + 20, sec.y + 4);

      // Korry illuminated square pushbuttons & toggle switches
      const cellW = (sec.w - 28) / sec.cols;
      const cellH = (sec.h - 32) / sec.rows;
      for (let r = 0; r < sec.rows; r++) {
        for (let c = 0; c < sec.cols; c++) {
          const bx = sec.x + 18 + c * cellW;
          const by = sec.y + 24 + r * cellH;
          const bw = Math.min(44, cellW - 12);
          const bh = Math.min(38, cellH - 10);

          ctx.fillStyle = '#0c121a';
          ctx.strokeStyle = '#4b5e75';
          ctx.lineWidth = 1.6;
          ctx.fillRect(bx, by, bw, bh);
          ctx.strokeRect(bx, by, bw, bh);

          // Illuminated Korry status bar (AUTO white / ON cyan / NORM green)
          const seed = (r * 7 + c * 13 + sec.x) % 7;
          if (seed === 0) {
            ctx.fillStyle = '#38bdf8';
            ctx.font = 'bold 9px monospace';
            ctx.fillText('ON', bx + 12, by + 15);
          } else if (seed <= 4) {
            ctx.fillStyle = '#e2f1ff';
            ctx.font = 'bold 8.5px monospace';
            ctx.fillText('AUTO', bx + 8, by + 15);
          } else {
            ctx.fillStyle = '#2eff7b';
            ctx.font = 'bold 8.5px monospace';
            ctx.fillText('NORM', bx + 7, by + 15);
          }

          // Subtle lower amber/green indicator line
          ctx.fillStyle = seed === 2 ? '#38bdf8' : 'rgba(255,255,255,0.12)';
          ctx.fillRect(bx + 6, by + bh - 9, bw - 12, 3);
        }
      }
    }

    // ========== BOTTOM HALF (y = 512..1024): CENTER PEDESTAL RMP / FMS / ECAM ==========
    ctx.fillStyle = '#151e29';
    ctx.fillRect(0, 512, 1024, 512);

    // Left & Right Radio Management Panels (RMP 1 & RMP 2)
    for (const rx of [24, 524]) {
      ctx.strokeStyle = 'rgba(190, 214, 238, 0.42)';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx, 532, 476, 178);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(rx < 500 ? 'RMP 1  VHF / HF / NAV' : 'RMP 2  VHF / SATCOM', rx + 14, 554);

      // Active & Standby glowing amber LED frequency windows
      ctx.fillStyle = '#070b10';
      ctx.fillRect(rx + 16, 568, 186, 52);
      ctx.fillRect(rx + 258, 568, 186, 52);
      ctx.strokeStyle = '#334155';
      ctx.strokeRect(rx + 16, 568, 186, 52);
      ctx.strokeRect(rx + 258, 568, 186, 52);

      ctx.fillStyle = '#2eff7b';
      ctx.font = 'bold 26px monospace';
      ctx.fillText(rx < 500 ? '118.500' : '121.500', rx + 36, 604);
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(rx < 500 ? '124.150' : '123.450', rx + 278, 604);

      // Transfer <-> button & VHF1/VHF2 buttons
      ctx.fillStyle = '#243244';
      ctx.fillRect(rx + 212, 578, 36, 32);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 16px monospace';
      ctx.fillText('⇄', rx + 222, 600);

      const vhfKeys = ['VHF1', 'VHF2', 'VHF3', 'HF1', 'INT', 'CAB', 'NAV'];
      vhfKeys.forEach((lbl, idx) => {
        const kx = rx + 16 + idx * 63;
        ctx.fillStyle = idx === 0 ? '#163854' : '#0f1722';
        ctx.fillRect(kx, 642, 54, 42);
        ctx.strokeStyle = idx === 0 ? '#38bdf8' : '#475569';
        ctx.strokeRect(kx, 642, 54, 42);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 11px monospace';
        ctx.fillText(lbl, kx + 10, 668);
      });
    }

    // Lower Pedestal: ECAM Control Panel, ENG Master 1 & 2, Transponder 7000
    ctx.strokeStyle = 'rgba(190, 214, 238, 0.42)';
    ctx.strokeRect(24, 730, 476, 268);
    ctx.fillStyle = '#d8e8f8';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('ECAM CONTROL  /  SYSTEM PAGES', 38, 754);

    const ecamPages = ['ENG', 'BLEED', 'PRESS', 'ELEC', 'HYD', 'FUEL', 'APU', 'COND', 'DOOR', 'WHEEL', 'F/CTL', 'STS'];
    ecamPages.forEach((pg, idx) => {
      const col = idx % 6;
      const row = Math.floor(idx / 6);
      const kx = 42 + col * 74;
      const ky = 776 + row * 62;
      ctx.fillStyle = idx === 0 ? '#153929' : '#0d141f';
      ctx.fillRect(kx, ky, 64, 46);
      ctx.strokeStyle = idx === 0 ? '#2eff7b' : '#475569';
      ctx.strokeRect(kx, ky, 64, 46);
      ctx.fillStyle = '#f1f5f9';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(pg, kx + 10, ky + 28);
    });

    // ATC / TCAS Transponder box
    ctx.strokeStyle = 'rgba(190, 214, 238, 0.42)';
    ctx.strokeRect(524, 730, 476, 268);
    ctx.fillStyle = '#d8e8f8';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('ATC / TCAS   •   WEATHER RADAR   •   ENG MASTER', 540, 754);

    ctx.fillStyle = '#070b10';
    ctx.fillRect(544, 774, 170, 56);
    ctx.strokeStyle = '#334155';
    ctx.strokeRect(544, 774, 170, 56);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 30px monospace';
    ctx.fillText('SQWK 7000', 556, 812);

    ctx.fillStyle = '#2eff7b';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('TCAS: TA/RA   WX+T: ON   PWS: AUTO', 546, 864);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('ENG 1 MASTER [ON]     ENG 2 MASTER [ON]', 546, 902);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('IGN / START: NORM     PARK BRK: OFF', 546, 940);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  update(state, landmarks, dt, force = false) {
    this._accum += dt;
    if (!force && this._accum < 0.05) return;
    this._accum = 0;

    this._drawPfdAndNd(state, landmarks);
    this._drawEcam(state);
    this._drawFcuStrip(state);
    this._drawPassengerIfe(state, landmarks);
    this._drawFmsMfd(state, landmarks);

    this.pfdNdTexture.needsUpdate = true;
    this.ecamTexture.needsUpdate = true;
    this.fcuTexture.needsUpdate = true;
    this.ifeTexture.needsUpdate = true;
    this.fmsTexture.needsUpdate = true;
  }

  _drawFcuStrip(s) {
    const ctx = this.fcuCtx;
    ctx.fillStyle = '#18222e';
    ctx.fillRect(0, 0, 1024, 192);

    // Brushed metallic top/bottom trim lines
    ctx.fillStyle = '#2b394a';
    ctx.fillRect(0, 0, 1024, 6);
    ctx.fillRect(0, 186, 1024, 6);

    // Left EFIS BARO QNH window
    ctx.fillStyle = '#060a0f';
    ctx.fillRect(24, 28, 128, 62);
    ctx.strokeStyle = '#3e5268';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 28, 128, 62);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('QNH', 34, 46);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('1013', 54, 78);

    // FD & LS illuminated green bars
    for (const [bx, lbl, on] of [
      [30, 'FD', true],
      [96, 'LS', false],
    ]) {
      ctx.fillStyle = '#0d141d';
      ctx.fillRect(bx, 114, 52, 42);
      ctx.strokeStyle = '#475569';
      ctx.strokeRect(bx, 114, 52, 42);
      if (on) {
        ctx.fillStyle = '#2eff7b';
        ctx.fillRect(bx + 8, 120, 36, 5);
      }
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(lbl, bx + 17, 146);
    }

    // Center FCU Main LCD Display Window (SPD / HDG / ALT / V/S)
    ctx.fillStyle = '#05090e';
    ctx.fillRect(190, 22, 650, 74);
    ctx.strokeStyle = '#465b73';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(190, 22, 650, 74);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('SPD/MACH', 214, 42);
    ctx.fillText('HDG/TRK   LAT', 370, 42);
    ctx.fillText('ALT         LVL/CH', 540, 42);
    ctx.fillText('V/S / FPA', 724, 42);

    const spd = String(Math.round(s.speedKt)).padStart(3, '0');
    const hdg = String(((Math.round(s.headingDeg) % 360) + 360) % 360).padStart(3, '0');
    const altFt = String(Math.round((s.altitudeM * 3.28084) / 100) * 100).padStart(5, '0');
    const vsFpm = Math.round((s.verticalSpeedMps || 0) * 196.85);
    const vsStr = `${vsFpm >= 0 ? '+' : '-'}${String(Math.min(9900, Math.abs(Math.round(vsFpm / 50) * 50))).padStart(4, '0')}`;

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 31px monospace';
    ctx.fillText(spd, 218, 80);
    ctx.fillText(hdg, 376, 80);
    ctx.fillText(altFt, 540, 80);
    ctx.fillText(s.autopilot ? '----' : vsStr, 720, 80);

    // Managed Airbus orange dots when autopilot/skywalk active
    if (s.autopilot || s.skywalkMode) {
      ctx.fillStyle = '#fbbf24';
      for (const dx of [294, 456, 654]) {
        ctx.beginPath();
        ctx.arc(dx, 70, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // FCU Autopilot Pushbuttons Row (LOC, AP1, AP2, A/THR, EXPED, APPR)
    const fcuBtns = [
      { x: 245, lbl: 'LOC', on: false },
      { x: 375, lbl: 'AP 1', on: s.autopilot },
      { x: 455, lbl: 'AP 2', on: false },
      { x: 545, lbl: 'A/THR', on: true },
      { x: 665, lbl: 'EXPED', on: s.boostActive },
      { x: 755, lbl: 'APPR', on: false },
    ];
    for (const b of fcuBtns) {
      ctx.fillStyle = '#0d141e';
      ctx.fillRect(b.x, 118, 66, 46);
      ctx.strokeStyle = b.on ? '#2eff7b' : '#4b5e75';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, 118, 66, 46);
      if (b.on) {
        ctx.fillStyle = '#2eff7b';
        ctx.fillRect(b.x + 10, 124, 46, 6);
      }
      ctx.fillStyle = '#f1f5f9';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(b.lbl, b.x + 13, 152);
    }

    // Right MASTER WARN / MASTER CAUT korry indicators
    ctx.fillStyle = '#291014';
    ctx.fillRect(884, 30, 112, 54);
    ctx.strokeStyle = '#7f1d1d';
    ctx.strokeRect(884, 30, 112, 54);
    ctx.fillStyle = '#fca5a5';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('MASTER WARN', 893, 62);

    ctx.fillStyle = '#2b200d';
    ctx.fillRect(884, 106, 112, 54);
    ctx.strokeStyle = '#92400e';
    ctx.strokeRect(884, 106, 112, 54);
    ctx.fillStyle = '#fcd34d';
    ctx.fillText('MASTER CAUT', 895, 138);
  }

  _drawPfdAndNd(s, landmarks) {
    const ctx = this.pfdNdCtx;
    ctx.fillStyle = '#060a10';
    ctx.fillRect(0, 0, 1280, 640);

    // Outer LCD Glass Bezel Separators (Left 636x632 = PFD, Right 636x632 = ND + VD)
    ctx.strokeStyle = '#1d2938';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 630, 632);
    ctx.strokeRect(646, 4, 630, 632);

    // ================= LEFT: AIRBUS A350 SVS PRIMARY FLIGHT DISPLAY =================
    // Top 5-column Airbus FMA
    ctx.fillStyle = '#0c131f';
    ctx.fillRect(14, 14, 610, 56);
    ctx.strokeStyle = '#334861';
    ctx.lineWidth = 1.5;
    for (const dx of [138, 268, 398, 512]) {
      ctx.beginPath();
      ctx.moveTo(dx, 16);
      ctx.lineTo(dx, 68);
      ctx.stroke();
    }

    ctx.font = 'bold 17px monospace';
    ctx.fillStyle = s.autopilot ? '#2eff7b' : '#38bdf8';
    ctx.fillText(s.autopilot ? 'THR CRZ' : 'MAN THR', 26, 46);
    ctx.fillStyle = '#2eff7b';
    ctx.fillText(s.skywalkMode ? 'ALT CRZ' : 'PITCH', 156, 46);
    ctx.fillText(s.autopilot ? 'NAV' : 'HDG', 308, 46);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('CAT3', 426, 38);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('DUAL', 426, 58);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(s.autopilot ? 'AP1' : 'FD1+2', 534, 38);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('A/THR', 530, 58);

    // Artificial Horizon with 3D Synthetic Vision Terrain Grid!
    const cx = 312;
    const cy = 338;
    const ahW = 328;
    const ahH = 356;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx - ahW / 2, cy - ahH / 2, ahW, ahH, 32);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(s.rollRad);
    const pitchPx = THREE.MathUtils.radToDeg(s.pitchRad) * 5.6;

    // Sky atmospheric gradient
    const skyGrad = ctx.createLinearGradient(0, -420 + pitchPx, 0, pitchPx);
    skyGrad.addColorStop(0, '#0a3d82');
    skyGrad.addColorStop(0.7, '#1974c9');
    skyGrad.addColorStop(1, '#55a6e8');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-400, -480 + pitchPx, 800, 480);

    // Synthetic Vision Earth Terrain Gradient + Perspective Grid Lines
    const gndGrad = ctx.createLinearGradient(0, pitchPx, 0, pitchPx + 420);
    gndGrad.addColorStop(0, '#5a4326');
    gndGrad.addColorStop(0.35, '#4c3419');
    gndGrad.addColorStop(1, '#2a1b0c');
    ctx.fillStyle = gndGrad;
    ctx.fillRect(-400, pitchPx, 800, 480);

    // Synthetic Vision Mountain Silhouette along horizon
    ctx.fillStyle = 'rgba(74, 98, 68, 0.55)';
    ctx.beginPath();
    ctx.moveTo(-320, pitchPx);
    for (let sx = -320; sx <= 320; sx += 32) {
      const mHeight =
        Math.max(0, Math.sin((sx + s.headingDeg * 4) * 0.025) * 22 + Math.cos((sx - s.headingDeg * 2) * 0.06) * 11) *
        THREE.MathUtils.clamp(1.4 - s.altitudeAGL / 5000, 0.25, 1.2);
      ctx.lineTo(sx, pitchPx - mHeight);
    }
    ctx.lineTo(320, pitchPx);
    ctx.closePath();
    ctx.fill();

    // SVS Perspective Ground Grid
    ctx.strokeStyle = 'rgba(190, 165, 120, 0.24)';
    ctx.lineWidth = 1;
    for (let gx = -8; gx <= 8; gx++) {
      ctx.beginPath();
      ctx.moveTo(gx * 24, pitchPx);
      ctx.lineTo(gx * 95, pitchPx + 320);
      ctx.stroke();
    }
    for (let gy = 1; gy <= 6; gy++) {
      const yy = pitchPx + gy * gy * 9.5;
      ctx.beginPath();
      ctx.moveTo(-360, yy);
      ctx.lineTo(360, yy);
      ctx.stroke();
    }

    // Crisp White Horizon Line
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-350, pitchPx);
    ctx.lineTo(350, pitchPx);
    ctx.stroke();

    // Pitch Ladder
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px monospace';
    ctx.lineWidth = 2.0;
    for (let deg = -30; deg <= 30; deg += 2.5) {
      if (deg === 0) continue;
      const y = pitchPx - deg * 5.6;
      if (Math.abs(y) > 155) continue;
      const half = deg % 10 === 0 ? 48 : deg % 5 === 0 ? 26 : 13;
      ctx.beginPath();
      ctx.moveTo(-half, y);
      ctx.lineTo(half, y);
      ctx.stroke();
      if (deg % 10 === 0) {
        const lbl = String(Math.abs(deg));
        ctx.fillText(lbl, half + 8, y + 5);
        ctx.fillText(lbl, -half - 26, y + 5);
      }
    }
    ctx.restore();

    // Bank Angle Scale Arc at top of PFD horizon
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 156, -Math.PI * 0.78, -Math.PI * 0.22);
    ctx.stroke();

    // Flight Director (FD) Green Crossbars
    ctx.strokeStyle = '#2eff7b';
    ctx.lineWidth = 2.4;
    const fdX = cx - s.rollInput * 28;
    const fdY = cy - s.pitchInput * 24;
    ctx.beginPath();
    ctx.moveTo(fdX, cy - 68);
    ctx.lineTo(fdX, cy + 68);
    ctx.moveTo(cx - 68, fdY);
    ctx.lineTo(cx + 68, fdY);
    ctx.stroke();

    // Airbus Yellow-Outlined Black Fixed Aircraft Reference Bars
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#facc15';
    ctx.fillStyle = '#070b12';
    ctx.fillRect(cx - 94, cy - 5, 58, 10);
    ctx.strokeRect(cx - 94, cy - 5, 58, 10);
    ctx.fillRect(cx + 36, cy - 5, 58, 10);
    ctx.strokeRect(cx + 36, cy - 5, 58, 10);
    ctx.fillRect(cx - 6, cy - 6, 12, 12);
    ctx.strokeRect(cx - 6, cy - 6, 12, 12);

    // Speed Tape (Left: x = 20..112)
    ctx.fillStyle = 'rgba(13, 21, 34, 0.94)';
    ctx.fillRect(20, 146, 92, 384);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(20, 146, 92, 384);

    const spdKt = Math.round(s.speedKt);
    ctx.save();
    ctx.beginPath();
    ctx.rect(20, 146, 92, 384);
    ctx.clip();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 16px monospace';
    const baseSpd = Math.floor(spdKt / 10) * 10;
    for (let v = baseSpd - 70; v <= baseSpd + 70; v += 10) {
      if (v < 0) continue;
      const y = cy + (s.speedKt - v) * 3.1;
      ctx.strokeStyle = v >= 350 ? '#ef4444' : '#cbd5e1';
      ctx.lineWidth = v >= 350 ? 4 : 1.8;
      ctx.beginPath();
      ctx.moveTo(96, y);
      ctx.lineTo(112, y);
      ctx.stroke();
      if (v % 20 === 0) {
        ctx.fillText(String(v).padStart(3, ' '), 34, y + 6);
      }
    }
    ctx.restore();

    ctx.fillStyle = '#05080f';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.8;
    ctx.fillRect(14, cy - 20, 96, 40);
    ctx.strokeRect(14, cy - 20, 96, 40);
    ctx.fillStyle = '#2eff7b';
    ctx.font = 'bold 24px monospace';
    ctx.fillText(String(spdKt).padStart(3, ' '), 34, cy + 8);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 17px monospace';
    ctx.fillText(`M .${String(Math.min(99, Math.round((s.speedKt / 661) * 100))).padStart(2, '0')}`, 26, 562);

    // Altitude Tape (Right: x = 496..604) + V/S Bar (x = 606..626)
    ctx.fillStyle = 'rgba(13, 21, 34, 0.94)';
    ctx.fillRect(496, 146, 106, 384);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(496, 146, 106, 384);

    // Metric altitude cyan readout above altitude tape (authentic A350 feature!)
    ctx.fillStyle = '#0b1320';
    ctx.fillRect(496, 110, 106, 28);
    ctx.strokeStyle = '#38bdf8';
    ctx.strokeRect(496, 110, 106, 28);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(`${Math.round(s.altitudeM)} M`, 510, 129);

    const altFt = Math.round(s.altitudeM * 3.28084);
    ctx.save();
    ctx.beginPath();
    ctx.rect(496, 146, 106, 384);
    ctx.clip();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 15px monospace';
    const baseAlt = Math.floor(altFt / 200) * 200;
    for (let a = baseAlt - 1400; a <= baseAlt + 1400; a += 200) {
      if (a < 0) continue;
      const y = cy + (altFt - a) * 0.16;
      ctx.beginPath();
      ctx.moveTo(496, y);
      ctx.lineTo(510, y);
      ctx.strokeStyle = '#cbd5e1';
      ctx.stroke();
      ctx.fillText(String(a).padStart(5, ' '), 516, y + 5);
    }
    ctx.restore();

    ctx.fillStyle = '#05080f';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.8;
    ctx.fillRect(492, cy - 20, 114, 40);
    ctx.strokeRect(492, cy - 20, 114, 40);
    ctx.fillStyle = '#2eff7b';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(String(altFt).padStart(5, ' '), 508, cy + 8);

    // Radio Altimeter & STD QNH
    const aglFt = Math.max(0, Math.round(s.altitudeAGL * 3.28084));
    if (aglFt < 2500) {
      ctx.fillStyle = aglFt < 400 ? '#fbbf24' : '#2eff7b';
      ctx.font = 'bold 19px monospace';
      ctx.fillText(`RA ${aglFt} FT`, 256, 482);
    }
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('QNH 1013', 504, 562);

    // Heading Tape (Bottom: y = 574..620)
    ctx.fillStyle = '#101926';
    ctx.fillRect(156, 574, 312, 46);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(156, 574, 312, 46);
    const hdg = ((Math.round(s.headingDeg) % 360) + 360) % 360;
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(`HDG  ${String(hdg).padStart(3, '0')}°`, 252, 604);

    // ================= RIGHT: AIRBUS A350 ND + VERTICAL DISPLAY (VD) =================
    const ndX = 962;
    const ndY = 276;
    const ndR = 194;

    // Top ND Telemetry
    ctx.fillStyle = '#2eff7b';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`GS ${Math.round(s.speedKt * 1.02)}  TAS ${Math.round(s.speedKt)}`, 666, 36);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('245° / 18 KT', 666, 58);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText((s.locationLabel || 'SKYWALK').slice(0, 15), 1040, 36);
    ctx.fillStyle = '#2eff7b';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('TERR ON ND', 1146, 58);

    // EGPWS Terrain Radar Sweep Fan inside ND Compass Circle!
    ctx.save();
    ctx.beginPath();
    ctx.arc(ndX, ndY, ndR - 4, 0, Math.PI * 2);
    ctx.clip();

    // Subtle live satellite or EGPWS speckled radar terrain heatmap
    if (this.liveSatelliteImage && this.liveSatelliteImage.complete && this.liveSatelliteImage.naturalWidth > 0) {
      ctx.save();
      ctx.translate(ndX, ndY);
      ctx.rotate(-THREE.MathUtils.degToRad(s.headingDeg));
      ctx.globalAlpha = 0.34;
      ctx.drawImage(this.liveSatelliteImage, -ndR, -ndR, ndR * 2, ndR * 2);
      ctx.restore();
      ctx.globalAlpha = 1.0;
    }

    // EGPWS green/amber terrain radar rings relative to ground elevation
    const relTerrain = s.groundElevationM / Math.max(400, s.altitudeM);
    const terrGrad = ctx.createRadialGradient(ndX, ndY, 24, ndX, ndY, ndR);
    terrGrad.addColorStop(0, 'rgba(16, 185, 129, 0.14)');
    terrGrad.addColorStop(0.65, relTerrain > 0.65 ? 'rgba(245, 158, 11, 0.22)' : 'rgba(16, 185, 129, 0.18)');
    terrGrad.addColorStop(1, 'rgba(6, 78, 59, 0.06)');
    ctx.fillStyle = terrGrad;
    ctx.fillRect(ndX - ndR, ndY - ndR, ndR * 2, ndR * 2);
    ctx.restore();

    // ND Range Rings
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1.5;
    for (const rFrac of [0.33, 0.66, 1.0]) {
      ctx.beginPath();
      ctx.arc(ndX, ndY, ndR * rFrac, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rotating Compass Rose & Waypoint Diamonds
    ctx.save();
    ctx.translate(ndX, ndY);
    const hdgRad = THREE.MathUtils.degToRad(s.headingDeg);

    for (let deg = 0; deg < 360; deg += 10) {
      const a = THREE.MathUtils.degToRad(deg) - hdgRad - Math.PI / 2;
      const inner = deg % 30 === 0 ? ndR - 13 : ndR - 7;
      ctx.strokeStyle = deg % 30 === 0 ? '#f1f5f9' : '#64748b';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * ndR, Math.sin(a) * ndR);
      ctx.stroke();

      if (deg % 30 === 0) {
        const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10);
        const lx = Math.cos(a) * (ndR - 27);
        const ly = Math.sin(a) * (ndR - 27);
        ctx.fillStyle = deg === 0 ? '#f87171' : '#f8fafc';
        ctx.font = 'bold 14px monospace';
        ctx.fillText(label, lx - 6, ly + 5);
      }
    }

    if (Array.isArray(landmarks)) {
      for (const lm of landmarks) {
        const dNorthM = (lm.lat - s.lat) * 111320;
        const dEastM = (lm.lon - s.lon) * 111320 * Math.cos(THREE.MathUtils.degToRad(s.lat));
        const distKm = Math.hypot(dNorthM, dEastM) / 1000;
        if (distKm > 28) continue;

        const bearing = Math.atan2(dEastM, dNorthM) - hdgRad;
        const rPx = Math.min(ndR - 32, (distKm / 18.0) * ndR);
        const px = Math.sin(bearing) * rPx;
        const py = -Math.cos(bearing) * rPx;

        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(px, py - 7);
        ctx.lineTo(px + 7, py);
        ctx.lineTo(px, py + 7);
        ctx.lineTo(px - 7, py);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = '#e0f2fe';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(lm.name.slice(0, 10), px + 10, py + 4);
      }
    }
    ctx.restore();

    // Green Track Line & Yellow Airbus Icon
    ctx.strokeStyle = '#2eff7b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(ndX, ndY);
    ctx.lineTo(ndX, ndY - ndR);
    ctx.stroke();

    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ndX, ndY - 18);
    ctx.lineTo(ndX, ndY + 20);
    ctx.moveTo(ndX - 20, ndY - 2);
    ctx.lineTo(ndX + 20, ndY - 2);
    ctx.moveTo(ndX - 9, ndY + 15);
    ctx.lineTo(ndX + 9, ndY + 15);
    ctx.stroke();

    // ======= SIGNATURE AIRBUS A350 BOTTOM VERTICAL DISPLAY (VD) TERRAIN PROFILE =======
    const vdX = 666;
    const vdY = 492;
    const vdW = 590;
    const vdH = 128;

    ctx.fillStyle = '#09101a';
    ctx.fillRect(vdX, vdY, vdW, vdH);
    ctx.strokeStyle = '#334861';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(vdX, vdY, vdW, vdH);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('VD  VERTICAL PROFILE (0 — 20 NM)', vdX + 10, vdY + 18);

    // Draw forward terrain profile curve & safe flight trajectory line
    ctx.fillStyle = 'rgba(34, 197, 94, 0.32)';
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(vdX + 44, vdY + vdH - 8);
    const maxScaleM = Math.max(4000, s.altitudeM * 1.45);
    for (let step = 0; step <= 24; step++) {
      const px = vdX + 44 + (step / 24) * (vdW - 60);
      const ridgeWave =
        s.groundElevationM * (0.75 + 0.35 * Math.sin(step * 0.48 + s.lat * 30)) +
        Math.max(0, Math.cos(step * 0.35 + s.lon * 25)) * 420;
      const py = vdY + vdH - 10 - THREE.MathUtils.clamp(ridgeWave / maxScaleM, 0.03, 0.85) * (vdH - 28);
      ctx.lineTo(px, py);
    }
    ctx.lineTo(vdX + vdW - 16, vdY + vdH - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Aircraft vertical flight path line on VD
    const acPy = vdY + vdH - 12 - THREE.MathUtils.clamp(s.altitudeM / maxScaleM, 0.08, 0.88) * (vdH - 28);
    ctx.strokeStyle = '#2eff7b';
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(vdX + 48, acPy);
    ctx.lineTo(vdX + vdW - 20, THREE.MathUtils.clamp(acPy - s.pitchRad * 140, vdY + 24, vdY + vdH - 16));
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#facc15';
    ctx.fillRect(vdX + 38, acPy - 3, 14, 6);
  }

  _drawEcam(s) {
    const ctx = this.ecamCtx;
    ctx.fillStyle = '#060a10';
    ctx.fillRect(0, 0, 640, 640);
    ctx.strokeStyle = '#1d2938';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 632, 632);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 19px monospace';
    ctx.fillText('ROLLS-ROYCE TRENT XWB-84   •   E/WD & SD', 86, 38);

    const n1 = 22.0 + s.throttle * 76.5;
    const n2 = 58.0 + s.throttle * 40.2;
    const egt = Math.round(410 + s.throttle * 395);
    const ff = Math.round(550 + s.throttle * 2650);

    for (let i = 0; i < 2; i++) {
      const gx = i === 0 ? 178 : 462;
      const gy = 166;
      const r = 84;

      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(gx, gy, r, Math.PI * 0.78, Math.PI * 2.12);
      ctx.stroke();

      // Red max arc tick
      ctx.strokeStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(gx, gy, r, Math.PI * 2.04, Math.PI * 2.14);
      ctx.stroke();

      const endAng = Math.PI * 0.78 + (n1 / 104) * (Math.PI * 1.32);
      ctx.strokeStyle = s.throttle > 0.92 ? '#fbbf24' : '#2eff7b';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(gx, gy, r, Math.PI * 0.78, endAng);
      ctx.stroke();

      // Needle line
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + Math.cos(endAng) * (r - 6), gy + Math.sin(endAng) * (r - 6));
      ctx.stroke();

      ctx.fillStyle = '#0b121c';
      ctx.fillRect(gx - 52, gy + 14, 104, 38);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(gx - 52, gy + 14, 104, 38);

      ctx.fillStyle = '#2eff7b';
      ctx.font = 'bold 26px monospace';
      ctx.fillText(`${n1.toFixed(1)}%`, gx - 42, gy + 42);

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(`ENG ${i + 1} THR`, gx - 38, gy - 22);

      ctx.fillStyle = '#2eff7b';
      ctx.font = 'bold 20px monospace';
      ctx.fillText(`${egt}°C`, gx - 34, 288);
      ctx.fillText(`${n2.toFixed(1)}%`, gx - 34, 322);
      ctx.fillText(`${ff}`, gx - 28, 356);
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('EGT', 302, 288);
    ctx.fillText('N2', 308, 322);
    ctx.fillText('FF KG/H', 284, 356);

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, 382);
    ctx.lineTo(616, 382);
    ctx.stroke();

    // Graphical Wing Slat/Flap & 3-Green Landing Gear Schematic!
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 15px monospace';
    ctx.fillText('SLATS / FLAPS', 58, 412);
    ctx.fillText('LDG GEAR', 446, 412);

    // Wing schematic bar + extended flap tabs
    const fIdx = s.flapsIndex || 0;
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.strokeRect(104, 434, 76, 16);
    ctx.strokeStyle = fIdx > 0 ? '#2eff7b' : '#64748b';
    ctx.beginPath();
    ctx.moveTo(104, 442);
    ctx.lineTo(64 - fIdx * 6, 446 + fIdx * 5);
    ctx.moveTo(180, 442);
    ctx.lineTo(226 + fIdx * 8, 446 + fIdx * 6);
    ctx.stroke();

    const flapLabels = ['0 (CLEAN)', '1 (SLATS)', '1+F (APRCH)', '3 (LDG)', 'FULL'];
    ctx.fillStyle = '#2eff7b';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(flapLabels[fIdx] || '0', 84, 492);

    // 3 Landing Gear Triangles (Nose, Left, Right)
    for (const [tx, ty] of [
      [488, 430],
      [454, 464],
      [522, 464],
    ]) {
      ctx.strokeStyle = s.gearDown ? '#2eff7b' : '#475569';
      ctx.fillStyle = s.gearDown ? 'rgba(46, 255, 123, 0.28)' : 'transparent';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(tx, ty + 20);
      ctx.lineTo(tx - 13, ty);
      ctx.lineTo(tx + 13, ty);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.strokeStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(24, 514);
    ctx.lineTo(616, 514);
    ctx.stroke();

    // FOB, Cabin Pressurization & Airbus Memos
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('FOB: 48,200 KG     CAB ALT: 4,850 FT     CAB: 22.5°C', 36, 548);

    ctx.fillStyle = '#2eff7b';
    ctx.fillText('• A350-900 NORMAL LAW FBW PROTECTED', 36, 584);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(s.autopilot ? '• SKYWALK SCENIC AUTOPILOT ACTIVE' : '• MANUAL SIDESTICK ACTIVE', 36, 612);
  }

  _drawPassengerIfe(s, landmarks) {
    const ctx = this.ifeCtx;
    const W = 640;
    const H = 400;

    // Rich ocean/satellite map backdrop
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#0a1e38');
    grad.addColorStop(0.6, '#10345c');
    grad.addColorStop(1, '#09203a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Draw actual live satellite tile on Passenger Seatback IFE Moving Map!
    if (this.liveSatelliteImage && this.liveSatelliteImage.complete && this.liveSatelliteImage.naturalWidth > 0) {
      ctx.save();
      ctx.globalAlpha = 0.78;
      ctx.drawImage(this.liveSatelliteImage, 0, 44, W, H - 110);
      ctx.restore();
      // Subtle dark vignette for crisp UI text legibility over satellite terrain
      ctx.fillStyle = 'rgba(7, 16, 30, 0.28)';
      ctx.fillRect(0, 44, W, H - 110);
    }

    // Subtle lat/lon navigation grid
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.18)';
    ctx.lineWidth = 1;
    for (let x = 64; x < W; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 48);
      ctx.lineTo(x, H - 72);
      ctx.stroke();
    }
    for (let y = 96; y < H - 72; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Top Airbus XWB Flightshow Glass Header
    ctx.fillStyle = 'rgba(5, 11, 22, 0.86)';
    ctx.fillRect(0, 0, W, 48);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('AIRBUS A350 XWB  •  3D FLIGHTSHOW', 20, 30);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(`${this.activeSeatLabel}   Wi-Fi ▰▱`, 442, 30);

    // Nearby landmark pins on IFE map
    if (Array.isArray(landmarks)) {
      for (const lm of landmarks.slice(0, 4)) {
        const dx = (lm.lon - s.lon) * 2200;
        const dy = -(lm.lat - s.lat) * 2200;
        const px = THREE.MathUtils.clamp(W / 2 + dx, 56, W - 140);
        const py = THREE.MathUtils.clamp(186 + dy, 74, H - 96);

        ctx.fillStyle = 'rgba(8, 16, 30, 0.78)';
        ctx.beginPath();
        ctx.roundRect(px + 8, py - 13, Math.min(165, lm.name.length * 13 + 16), 24, 12);
        ctx.fill();

        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(lm.name.slice(0, 12), px + 16, py + 4);
      }
    }

    // Route trajectory trail & crisp Airbus A350 top-down silhouette at center
    ctx.save();
    ctx.translate(W / 2, 188);
    ctx.rotate(THREE.MathUtils.degToRad(s.headingDeg));

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(0, 95);
    ctx.lineTo(0, -110);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(19, 6);
    ctx.lineTo(4, 6);
    ctx.lineTo(7, 18);
    ctx.lineTo(-7, 18);
    ctx.lineTo(-4, 6);
    ctx.lineTo(-19, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Bottom 4-Column Passenger Telemetry Card Bar
    ctx.fillStyle = 'rgba(5, 11, 22, 0.92)';
    ctx.fillRect(0, H - 74, W, 74);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, H - 74);
    ctx.lineTo(W, H - 74);
    ctx.stroke();

    const outsideTempC = Math.round(15 - (s.altitudeM / 1000) * 6.5);
    const cols = [
      { x: 22, lbl: '高度 ALTITUDE', val: `${Math.round(s.altitudeM).toLocaleString()} m`, accent: '#f8fafc' },
      { x: 176, lbl: '対地速度 SPEED', val: `${Math.round(s.speedKt * 1.852)} km/h`, accent: '#f8fafc' },
      { x: 336, lbl: '外気温 TEMP', val: `${outsideTempC}°C`, accent: '#7dd3fc' },
      { x: 458, lbl: '現在エリア AREA', val: (s.locationLabel || 'World Skywalk').slice(0, 10), accent: '#38bdf8' },
    ];
    for (const c of cols) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 11.5px sans-serif';
      ctx.fillText(c.lbl, c.x, H - 48);
      ctx.fillStyle = c.accent;
      ctx.font = 'bold 21px monospace';
      ctx.fillText(c.val, c.x, H - 18);
    }
  }

  _drawFmsMfd(s, landmarks) {
    const ctx = this.fmsCtx;
    ctx.fillStyle = '#070d17';
    ctx.fillRect(0, 0, 512, 384);
    ctx.strokeStyle = '#253549';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 380);

    // Airbus A350 Touch MFD Tabs (ACTIVE / F-PLN / PERF / FUEL&LOAD)
    const tabs = ['ACTIVE F-PLN', 'PERF CRZ', 'FUEL & LOAD', 'ATC COMM'];
    tabs.forEach((t, i) => {
      ctx.fillStyle = i === 0 ? '#163554' : '#0f1826';
      ctx.fillRect(10 + i * 124, 10, 118, 32);
      ctx.strokeStyle = i === 0 ? '#38bdf8' : '#334861';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(10 + i * 124, 10, 118, 32);
      ctx.fillStyle = i === 0 ? '#f8fafc' : '#94a3b8';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(t, 18 + i * 124, 31);
    });

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 13px monospace';
    ctx.fillText('WAYPOINT          BRG    DIST     ALT       SPD', 20, 68);

    ctx.strokeStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(16, 78);
    ctx.lineTo(496, 78);
    ctx.stroke();

    const rows = (landmarks && landmarks.length ? landmarks : [{ name: 'SKYWALK01', lat: s.lat + 0.05, lon: s.lon, alt: s.altitudeM }]).slice(0, 4);
    rows.forEach((lm, idx) => {
      const y = 108 + idx * 48;
      const dN = (lm.lat - s.lat) * 111.32;
      const dE = (lm.lon - s.lon) * 111.32 * Math.cos(THREE.MathUtils.degToRad(s.lat));
      const distNm = (Math.hypot(dN, dE) * 0.539957).toFixed(1);
      const brg = (((Math.round((Math.atan2(dE, dN) * 180) / Math.PI) % 360) + 360) % 360)
        .toString()
        .padStart(3, '0');

      ctx.fillStyle = idx === 0 ? '#2eff7b' : '#e2e8f0';
      ctx.font = 'bold 15px monospace';
      ctx.fillText(lm.name.slice(0, 12).padEnd(14, ' '), 20, y);
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(`${brg}°   ${distNm.padStart(4, ' ')}NM   FL${Math.round((s.altitudeM * 3.28084) / 100)}   ${Math.round(s.speedKt)}KT`, 182, y);
    });

    // Bottom Fuel & Gross Weight summary
    ctx.fillStyle = '#0c1524';
    ctx.fillRect(14, 312, 484, 56);
    ctx.strokeStyle = '#334861';
    ctx.strokeRect(14, 312, 484, 56);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('GW: 214.6 T    CG: 28.4%    EFOB: 39.8 T    CRZ: OPT FL370', 26, 346);
  }
}
