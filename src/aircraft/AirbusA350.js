import * as THREE from 'three';
import { PhotorealCockpit } from './PhotorealCockpit.js';
import { PhotorealCabin } from './PhotorealCabin.js';
import {
  AIRCRAFT_TYPES,
  buildA380Superjumbo,
  buildA321neoXlr,
  buildConcordeSupersonic,
  buildF35StealthJet,
} from './ExtraAircraftBuilders.js';

export { AIRCRAFT_TYPES };

// Museum-Grade 1:1 Scale Airbus A350-900 XWB (Length 66.8m, Wingspan 64.75m, Height 17.05m)
// Includes:
// - Parametric lofted XWB fuselage with drooping A350 radome, "Zorro mask" cockpit glass & 4 selectable liveries
// - Multi-segment aero-elastic flexing supercritical wings with aviation panel seams, NO STEP markings, curved sabre Sharklets, animated flaps & ailerons
// - Twin Rolls-Royce Trent XWB-84 engines with polished chrome lips, 22-blade wide-chord rotors & spiral spinners
// - Retractable nose & 4-wheel bogie main landing gear
// - Synchronized Airbus double-flash white LED strobes, red/green nav lights, pulsing red beacons & wingtip contrails
// - PhotorealCockpit 3D Flight Deck & PhotorealCabin 3D Widebody Passenger Cabin

export const LIVERIES = [
  {
    id: 'airbus-carbon',
    name: 'Airbus XWB シグネチャー',
    primary: '#f6f8fb',
    accent1: '#0a2654',
    accent2: '#00b4e6',
    tailBg: '#081e45',
    tailStripe: '#00c8ff',
    engineColor: '#f1f5f9',
    reg: 'F-WWCF',
    brand: 'AIRBUS  A350-900',
  },
  {
    id: 'japan-gold',
    name: 'ジャパン・スカイゴールド',
    primary: '#fbfbfc',
    accent1: '#9e1b24',
    accent2: '#c99b3b',
    tailBg: '#ffffff',
    tailStripe: '#b81d28',
    engineColor: '#f8fafc',
    reg: 'JA01XJ',
    brand: 'JAPAN SKYWALK  A350',
  },
  {
    id: 'ocean-blue',
    name: 'オーシャン・トリトンブルー',
    primary: '#f8fafc',
    accent1: '#0b3d91',
    accent2: '#1ca3ec',
    tailBg: '#0b3d91',
    tailStripe: '#22b8ff',
    engineColor: '#0e47a1',
    reg: 'JA350A',
    brand: 'ALL SKY AIRWAYS',
  },
  {
    id: 'starlight-vip',
    name: 'スターライト・メタリック',
    primary: '#e5eaf0',
    accent1: '#182232',
    accent2: '#d4af37',
    tailBg: '#121a26',
    tailStripe: '#e0b84c',
    engineColor: '#1e293b',
    reg: 'F-WXWB',
    brand: 'EXECUTIVE SKYWALK',
  },
];

export class AirbusA350 {
  constructor(avionics) {
    this.avionics = avionics;
    this.root = new THREE.Group();

    this.liveryIndex = 0;
    this.aircraftTypeIndex = 0;
    this.aircraftType = AIRCRAFT_TYPES[0];
    this._activeCameraMode = 'chase';

    this.exteriorFuselageGroup = new THREE.Group();
    this.wingsAndTailGroup = new THREE.Group();

    this.photorealCockpit = new PhotorealCockpit(avionics);
    this.photorealCabin = new PhotorealCabin(avionics);
    this.cockpitInteriorGroup = this.photorealCockpit.group;
    this.cabinInteriorGroup = this.photorealCabin.group;

    this.root.add(this.exteriorFuselageGroup);
    this.root.add(this.wingsAndTailGroup);
    this.root.add(this.cockpitInteriorGroup);
    this.root.add(this.cabinInteriorGroup);

    this.cockpitInteriorGroup.visible = false;
    this.cabinInteriorGroup.visible = false;

    this.fanRotors = [];
    this.afterburnerPlumes = [];
    this.leftWingJoints = [];
    this.rightWingJoints = [];
    this.ailerons = { left: null, right: null };
    this.flaps = [];
    this.rudder = null;
    this.elevators = [];
    this.gearGroups = [];
    this.gearProgress = 0.0;

    this._strobeClock = 0;
    this._nightMode = 0;

    this._initSharedMaterials();
    this._initReusableLightsAndTrails();
    this.setAircraftType(0);
  }

  _createAviationPanelBumpTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 512, 512);

    // Fine aerospace aluminum/carbon panel seam grooves & flush rivet rows
    ctx.strokeStyle = '#5e5e5e';
    ctx.lineWidth = 1.5;
    for (let x = 64; x < 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (let y = 64; y < 512; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    ctx.fillStyle = '#969696';
    for (let y = 8; y < 512; y += 16) {
      for (let x = 66; x < 512; x += 64) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    return tex;
  }

  _createWingAviationTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#e9eef4';
    ctx.fillRect(0, 0, 1024, 1024);

    // Polished metallic heated anti-ice leading-edge slat band (v = 0..0.14 -> y = 880..1024 in UV)
    const slatGrad = ctx.createLinearGradient(0, 880, 0, 1024);
    slatGrad.addColorStop(0, '#bfc9d6');
    slatGrad.addColorStop(0.5, '#eaf1f8');
    slatGrad.addColorStop(1, '#94a3b8');
    ctx.fillStyle = slatGrad;
    ctx.fillRect(0, 885, 1024, 139);

    ctx.strokeStyle = 'rgba(100, 116, 136, 0.36)';
    ctx.lineWidth = 2;
    for (let x = 128; x < 1024; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 1024);
      ctx.stroke();
    }
    for (const y of [220, 420, 680, 885]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y);
      ctx.stroke();
    }

    for (let sp = 0; sp < 5; sp++) {
      const sx = 96 + sp * 176;
      ctx.fillStyle = '#dfe5ee';
      ctx.fillRect(sx, 235, 152, 170);
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.58)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(sx, 235, 152, 170);

      ctx.strokeStyle = 'rgba(200, 38, 38, 0.65)';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx + 10, 245, 132, 150);

      ctx.fillStyle = 'rgba(51, 65, 85, 0.72)';
      ctx.font = 'bold 18px monospace';
      ctx.fillText('NO STEP', sx + 36, 326);
    }

    ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 430, 928, 435);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  _initSharedMaterials() {
    const bumpTex = this._createAviationPanelBumpTexture();

    this.fuselageMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      bumpMap: bumpTex,
      bumpScale: 0.012,
      metalness: 0.16,
      roughness: 0.17,
      clearcoat: 0.94,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.48,
    });

    this.wingCompositeMat = new THREE.MeshPhysicalMaterial({
      map: this._createWingAviationTexture(),
      bumpMap: bumpTex,
      bumpScale: 0.016,
      color: 0xffffff,
      metalness: 0.22,
      roughness: 0.22,
      clearcoat: 0.82,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.45,
    });

    this.tailMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      bumpMap: bumpTex,
      bumpScale: 0.012,
      metalness: 0.18,
      roughness: 0.18,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.45,
    });

    this.engineCowlingMat = new THREE.MeshPhysicalMaterial({
      color: 0xf1f5f9,
      bumpMap: bumpTex,
      bumpScale: 0.014,
      metalness: 0.24,
      roughness: 0.18,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.55,
    });

    this.chromeMat = new THREE.MeshPhysicalMaterial({
      color: 0xf1f5f9,
      metalness: 0.98,
      roughness: 0.06,
      clearcoat: 1.0,
      envMapIntensity: 2.1,
    });

    this.titaniumDarkMat = new THREE.MeshStandardMaterial({
      color: 0x28313d,
      metalness: 0.82,
      roughness: 0.28,
      envMapIntensity: 1.4,
    });

    this.tireRubberMat = new THREE.MeshStandardMaterial({
      color: 0x171a1f,
      metalness: 0.05,
      roughness: 0.88,
    });

    this.glassExteriorMat = new THREE.MeshPhysicalMaterial({
      color: 0x09111d,
      metalness: 0.25,
      roughness: 0.04,
      clearcoat: 1.0,
      envMapIntensity: 2.0,
    });
  }

  _generateFuselageTexture(livery, nightGlow = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    const typeId = this.aircraftType?.id || 'a350';

    ctx.fillStyle = livery.primary;
    ctx.fillRect(0, 0, 2048, 1024);

    // Subtle grey belly aerodynamic fairing shading
    ctx.fillStyle = '#dde3ec';
    ctx.fillRect(0, 390, 260, 300);
    ctx.fillRect(2048 - 260, 390, 260, 300);

    // Nose radome dielectric cap seam line
    const radomeY = typeId === 'concorde' ? 145 : 44;
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, radomeY);
    ctx.lineTo(2048, radomeY);
    ctx.stroke();

    // Sweeping Airbus Cheatline / Belly Ribbon
    ctx.fillStyle = livery.accent1;
    ctx.fillRect(0, 0, 210, 1024);
    ctx.fillRect(2048 - 210, 0, 210, 1024);

    ctx.fillStyle = livery.accent2;
    ctx.fillRect(210, 140, 22, 780);
    ctx.fillRect(2048 - 232, 140, 22, 780);

    // COCKPIT WINDSHIELD MASK (Zorro mask on A350/A321neo, lower-forehead deck on A380, supersonic visor on Concorde)
    ctx.save();
    const maskY = typeId === 'concorde' ? 186 : typeId === 'a380' ? 92 : 74;
    const maskRx = typeId === 'concorde' ? 235 : 345;
    if (typeId === 'a350' || typeId === 'a321neo') {
      ctx.fillStyle = '#0b1018';
      ctx.beginPath();
      ctx.ellipse(1024, maskY, maskRx, 25, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const winGrad = ctx.createLinearGradient(760, maskY - 18, 1288, maskY + 18);
    winGrad.addColorStop(0, '#0f1c2e');
    winGrad.addColorStop(0.5, '#2b5485');
    winGrad.addColorStop(1, '#0f1c2e');
    ctx.fillStyle = winGrad;
    const panelWidths = [72, 82, 78, 78, 82, 72];
    let px = 1024 - 246;
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(px, maskY - 13, panelWidths[i], 25);
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 4.5;
      ctx.strokeRect(px, maskY - 13, panelWidths[i], 25);
      px += panelWidths[i] + 6;
    }
    ctx.restore();

    const brandTitle = livery.brand.replace('A350-900', this.aircraftType.shortName).replace('A350', this.aircraftType.tailCode);

    const drawSideDetails = (centerX, flipText) => {
      const isDoubleDeck = typeId === 'a380';
      const winCount = typeId === 'a321neo' ? 34 : typeId === 'concorde' ? 28 : 44;
      const startY = typeId === 'concorde' ? 245 : 165;
      const stepY = typeId === 'concorde' ? 17.5 : typeId === 'a321neo' ? 18.5 : 15.2;

      const drawWindowRow = (xOffset, count) => {
        for (let w = 0; w < count; w++) {
          if (w === 0 || w === 13 || w === 28 || w === count - 1) continue;
          const vy = startY + w * stepY;
          ctx.fillStyle = nightGlow ? '#ffe4a0' : '#182638';
          ctx.beginPath();
          ctx.roundRect(centerX + xOffset - 7, vy, 14, 9, 4);
          ctx.fill();
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      };

      if (isDoubleDeck) {
        // Full-Length Double-Deck Airbus A380 Main Deck + Upper Deck Window Rows!
        const upDir = centerX < 1024 ? 1 : -1;
        drawWindowRow(-upDir * 36, 44); // Main Deck
        drawWindowRow(upDir * 56, 39); // Upper Deck
      } else {
        drawWindowRow(0, winCount);
      }

      for (const doorY of [152, 366, 594, 826]) {
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(centerX - 18, doorY, 36, 18);
        if (isDoubleDeck) {
          const upDir = centerX < 1024 ? 1 : -1;
          ctx.strokeRect(centerX + upDir * 56 - 16, doorY + 28, 32, 16);
        }
      }

      ctx.save();
      const crownOffset = centerX < 1024 ? centerX + (isDoubleDeck ? 116 : 74) : centerX - (isDoubleDeck ? 116 : 74);
      ctx.translate(crownOffset, 320);
      ctx.rotate(flipText ? -Math.PI / 2 : Math.PI / 2);
      ctx.fillStyle = livery.accent1;
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(brandTitle, -140, 0);

      ctx.fillStyle = livery.accent2;
      ctx.font = 'bold 24px monospace';
      ctx.fillText(livery.reg, 290, 4);
      ctx.restore();
    };

    drawSideDetails(512, false);
    drawSideDetails(1536, true);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  _generateTailTexture(livery) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = livery.tailBg;
    ctx.fillRect(0, 0, 512, 512);

    ctx.fillStyle = livery.tailStripe;
    ctx.beginPath();
    ctx.moveTo(0, 420);
    ctx.quadraticCurveTo(220, 250, 512, 70);
    ctx.lineTo(512, 185);
    ctx.quadraticCurveTo(250, 330, 0, 512);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = livery.accent2;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(0, 290);
    ctx.quadraticCurveTo(190, 170, 512, 0);
    ctx.lineTo(512, 54);
    ctx.quadraticCurveTo(210, 215, 0, 355);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1.0;

    ctx.fillStyle = livery.tailBg === '#ffffff' ? livery.accent1 : '#ffffff';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText(this.aircraftType?.tailCode || 'A350', 140, 240);
    ctx.font = 'bold 25px monospace';
    ctx.fillText(this.aircraftType?.tailSub || 'XWB', 200, 278);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _disposeGroupGeometries(grp) {
    grp.traverse((child) => {
      if (child.isMesh && child.geometry) {
        child.geometry.dispose();
      }
    });
    while (grp.children.length > 0) {
      grp.remove(grp.children[0]);
    }
  }

  setAircraftType(typeIdOrIndex) {
    let idx =
      typeof typeIdOrIndex === 'number'
        ? ((typeIdOrIndex % AIRCRAFT_TYPES.length) + AIRCRAFT_TYPES.length) % AIRCRAFT_TYPES.length
        : AIRCRAFT_TYPES.findIndex((a) => a.id === typeIdOrIndex);
    if (idx < 0) idx = 0;

    this.aircraftTypeIndex = idx;
    this.aircraftType = AIRCRAFT_TYPES[idx];

    // Detach reusable exterior light sprites before clearing airframe groups
    for (const sp of [this.portNavLight, this.stbdNavLight, this.strobeLeft, this.strobeRight, this.strobeTail, this.beaconTop, this.beaconBottom]) {
      if (sp?.parent) sp.parent.remove(sp);
    }

    this._disposeGroupGeometries(this.exteriorFuselageGroup);
    this._disposeGroupGeometries(this.wingsAndTailGroup);

    this.fanRotors = [];
    this.afterburnerPlumes = [];
    this.leftWingJoints = [];
    this.rightWingJoints = [];
    this.ailerons = { left: null, right: null };
    this.flaps = [];
    this.rudder = null;
    this.elevators = [];
    this.gearGroups = [];

    this.beaconTopPosition = new THREE.Vector3(0, 3.25, -3.5);
    this.beaconBottomPosition = new THREE.Vector3(0, -3.32, -2.0);
    this.strobeTailPosition = new THREE.Vector3(0, 1.32, 33.8);

    const id = this.aircraftType.id;
    if (id === 'a380') {
      buildA380Superjumbo(this);
    } else if (id === 'a321neo') {
      buildA321neoXlr(this);
    } else if (id === 'concorde') {
      buildConcordeSupersonic(this);
    } else if (id === 'f35s') {
      buildF35StealthJet(this);
    } else {
      this._buildExteriorFuselage();
      this._buildSweptWingsAndEngines();
      this._buildEmpennage();
      this._buildLandingGear();
    }

    // Re-attach exterior navigation, strobe & beacon lights to new wingtips & fuselage
    if (this.leftWingtipAnchor && this.rightWingtipAnchor) {
      this.leftWingtipAnchor.add(this.portNavLight, this.strobeLeft);
      this.rightWingtipAnchor.add(this.stbdNavLight, this.strobeRight);
    }
    this.strobeTail.position.copy(this.strobeTailPosition);
    this.beaconTop.position.copy(this.beaconTopPosition);
    this.beaconBottom.position.copy(this.beaconBottomPosition);
    this.wingsAndTailGroup.add(this.strobeTail, this.beaconTop, this.beaconBottom);

    // Position 3D Flight Deck at the active aircraft's exact cockpit station
    const cgPos = this.aircraftType.cameras.cockpitGroupPos;
    this.cockpitInteriorGroup.position.set(cgPos[0], cgPos[1], cgPos[2]);

    this._applyGearPose(this.gearProgress);
    this.setLivery(this.liveryIndex);
    this.configureForCameraMode(this._activeCameraMode);
    this.clearTrails();
    return this.aircraftType;
  }

  setLivery(index) {
    this.liveryIndex = ((index % LIVERIES.length) + LIVERIES.length) % LIVERIES.length;
    const liv = LIVERIES[this.liveryIndex];

    if (this.fuselageMat.map) this.fuselageMat.map.dispose();
    this.fuselageMat.map = this._generateFuselageTexture(liv, this._nightMode > 0.45);
    this.fuselageMat.needsUpdate = true;

    if (this.tailMat.map) this.tailMat.map.dispose();
    this.tailMat.map = this._generateTailTexture(liv);
    this.tailMat.needsUpdate = true;

    this.engineCowlingMat.color.set(liv.engineColor);
  }

  _buildExteriorFuselage() {
    // Parametric lofted A350-900 fuselage: 66.8m total length (-33.4m nose to +33.4m APU tailcone)
    // Width = 5.96m (rx = 2.98m), Height = 6.09m (ry = 3.045m)
    const axialSegs = 76;
    const radialSegs = 48;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= axialSegs; i++) {
      const v = i / axialSegs; // 0 = nose tip, 1 = tail APU tip
      const z = -33.4 + v * 66.8;

      let rx = 2.98;
      let ry = 3.045;
      let yCenter = 0.0;

      if (v < 0.135) {
        // Sleek drooping Airbus A350 aerodynamic nose cone
        const t = v / 0.135; // 0..1
        const profile = Math.pow(Math.sin(t * Math.PI * 0.5), 0.72);
        rx *= profile;
        ry *= profile * (0.92 + 0.08 * t);
        // Droop nose tip downward (-0.68m) smoothly into level cabin
        yCenter = -0.68 * Math.pow(1.0 - t, 1.85);
      } else if (v > 0.74) {
        // Upswept Airbus tailcone tapering cleanly to APU exhaust ring (radius 0.28m)
        const t = (v - 0.74) / 0.26; // 0..1
        const taper = 1.0 - 0.91 * Math.pow(t, 1.38);
        rx *= taper;
        ry *= taper * (1.0 - 0.12 * t);
        // Upsweep bottom of tailcone toward top centerline (+1.28m)
        yCenter = 1.28 * Math.pow(t, 1.65);
      }

      // Subtle wing-box belly fairing bulge between v = 0.38 and 0.60
      let bellyBulge = 0;
      if (v > 0.36 && v < 0.62) {
        const bt = (v - 0.36) / 0.26;
        bellyBulge = Math.sin(bt * Math.PI) * 0.28;
      }

      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        // u=0 bottom (-Y), u=0.25 right (+X), u=0.5 top (+Y), u=0.75 left (-X)
        const theta = u * Math.PI * 2.0;
        const x = Math.sin(theta) * (rx + (Math.cos(theta) < -0.2 ? bellyBulge * 0.55 : 0));
        let y = -Math.cos(theta) * ry + yCenter;
        if (Math.cos(theta) > 0.3) {
          y -= bellyBulge * Math.pow(Math.cos(theta), 2);
        }

        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }

    const stride = radialSegs + 1;
    for (let i = 0; i < axialSegs; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = (i + 1) * stride + j;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();

    const fuselageMesh = new THREE.Mesh(geo, this.fuselageMat);
    fuselageMesh.castShadow = true;
    fuselageMesh.receiveShadow = true;
    this.exteriorFuselageGroup.add(fuselageMesh);

    // Metallic APU tailcone exhaust nozzle
    const apuNozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.27, 0.7, 20),
      this.titaniumDarkMat
    );
    apuNozzle.rotation.x = Math.PI / 2;
    apuNozzle.position.set(0, 1.28, 33.55);
    this.exteriorFuselageGroup.add(apuNozzle);

    // Top SATCOM aerodynamic Wi-Fi dome
    const satcom = new THREE.Mesh(new THREE.SphereGeometry(0.65, 20, 12), this.wingCompositeMat);
    satcom.scale.set(0.75, 0.28, 2.4);
    satcom.position.set(0, 3.05, -8.5);
    this.exteriorFuselageGroup.add(satcom);
  }

  _createAirfoilExtrudeSection(chordStart, chordEnd, spanLen, sweepZ, dihedralY, thicknessRatio = 0.115) {
    // Custom lofted supercritical airfoil segment from root station (0,0,0) to tip station (spanLen, dihedralY, sweepZ)
    const profilePts = 22;
    const positions = [];
    const uvs = [];
    const indices = [];

    const sampleAirfoil = (tNorm) => {
      // Closed airfoil loop: upper surface leading->trailing, then lower surface trailing->leading
      const isUpper = tNorm <= 0.5;
      const xc = isUpper ? tNorm * 2.0 : (1.0 - tNorm) * 2.0; // 0 = leading edge, 1 = trailing edge
      const yt =
        5.0 *
        thicknessRatio *
        (0.2969 * Math.sqrt(Math.max(0, xc)) -
          0.126 * xc -
          0.3516 * xc * xc +
          0.2843 * xc * xc * xc -
          0.1036 * xc * xc * xc * xc);
      // Supercritical camber
      const camber = 0.018 * Math.sin(xc * Math.PI);
      const y = isUpper ? yt + camber : -yt * 0.78 + camber;
      return { zFrac: xc - 0.25, yFrac: y, xc };
    };

    for (let s = 0; s <= 1; s++) {
      const chord = s === 0 ? chordStart : chordEnd;
      const ox = s === 0 ? 0 : spanLen;
      const oy = s === 0 ? 0 : dihedralY;
      const oz = s === 0 ? 0 : sweepZ;

      for (let p = 0; p <= profilePts; p++) {
        const { zFrac, yFrac, xc } = sampleAirfoil(p / profilePts);
        positions.push(ox, oy + yFrac * chord, oz + zFrac * chord);
        uvs.push(s, 1.0 - xc);
      }
    }

    const stride = profilePts + 1;
    for (let p = 0; p < profilePts; p++) {
      const a = p;
      const b = p + 1;
      const c = stride + p;
      const d = stride + p + 1;
      indices.push(a, c, b, b, c, d);
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  }

  _buildSingleWing(sideSign) {
    // sideSign: +1 = Starboard (Right, +X), -1 = Port (Left, -X)
    // Wing root starts at x = 2.65m, y = -0.85m, z = -3.8m and spans out to x = 32.38m!
    const wingRoot = new THREE.Group();
    wingRoot.position.set(sideSign * 2.65, -0.85, -3.8);

    // 3 aero-elastic flexion segments + 4th sabre-curved Airbus A350 Sharklet!
    // Segment 1: Inner wing (carries Rolls-Royce Trent XWB engine & inner flaps)
    const seg1Group = new THREE.Group();
    const seg1Geo = this._createAirfoilExtrudeSection(11.4, 7.6, sideSign * 9.5, 5.2, 0.85, 0.125);
    if (sideSign < 0) this._flipWinding(seg1Geo);
    const seg1Mesh = new THREE.Mesh(seg1Geo, this.wingCompositeMat);
    seg1Mesh.castShadow = true;
    seg1Mesh.receiveShadow = true;
    seg1Group.add(seg1Mesh);

    // Flap track canoe fairings under inner/mid wing
    for (const [fx, fz, flen] of [
      [3.2, 4.8, 3.6],
      [7.8, 6.9, 3.3],
    ]) {
      const fairing = new THREE.Mesh(new THREE.ConeGeometry(0.24, flen, 12), this.wingCompositeMat);
      fairing.rotation.x = Math.PI / 2;
      fairing.position.set(sideSign * fx, -0.35 + (fx / 9.5) * 0.7, fz);
      seg1Group.add(fairing);
    }

    // Articulated Inner Slotted Flap
    const innerFlapPivot = new THREE.Group();
    innerFlapPivot.position.set(sideSign * 4.6, 0.35, 7.2);
    innerFlapPivot.rotation.y = -sideSign * 0.44;
    const innerFlapMesh = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.18, 1.65), this.wingCompositeMat);
    innerFlapMesh.position.z = 0.82;
    innerFlapMesh.castShadow = true;
    innerFlapPivot.add(innerFlapMesh);
    seg1Group.add(innerFlapPivot);
    this.flaps.push(innerFlapPivot);

    // Mount Rolls-Royce Trent XWB-84 Turbofan Engine on swept pylon at x = 6.95m from root (9.6m from centerline!)
    const engineAssembly = this._buildTrentXwbEngine(sideSign);
    engineAssembly.position.set(sideSign * 6.95, -0.88, 0.55);
    seg1Group.add(engineAssembly);

    // Segment 2: Mid Wing (flexes cleanly under aerodynamic load)
    const seg2Group = new THREE.Group();
    seg2Group.position.set(sideSign * 9.5, 0.85, 5.2);
    const seg2Geo = this._createAirfoilExtrudeSection(7.6, 4.4, sideSign * 10.2, 6.4, 0.96, 0.105);
    if (sideSign < 0) this._flipWinding(seg2Geo);
    const seg2Mesh = new THREE.Mesh(seg2Geo, this.wingCompositeMat);
    seg2Mesh.castShadow = true;
    seg2Mesh.receiveShadow = true;
    seg2Group.add(seg2Mesh);

    // Outer Flap
    const outerFlapPivot = new THREE.Group();
    outerFlapPivot.position.set(sideSign * 4.8, 0.42, 5.2);
    outerFlapPivot.rotation.y = -sideSign * 0.52;
    const outerFlapMesh = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.14, 1.3), this.wingCompositeMat);
    outerFlapMesh.position.z = 0.65;
    outerFlapPivot.add(outerFlapMesh);
    seg2Group.add(outerFlapPivot);
    this.flaps.push(outerFlapPivot);

    for (const [fx, fz] of [
      [2.6, 3.8],
      [6.8, 6.2],
    ]) {
      const fairing = new THREE.Mesh(new THREE.ConeGeometry(0.19, 2.7, 10), this.wingCompositeMat);
      fairing.rotation.x = Math.PI / 2;
      fairing.position.set(sideSign * fx, -0.18 + (fx / 10.2) * 0.8, fz);
      seg2Group.add(fairing);
    }

    seg1Group.add(seg2Group);

    // Segment 3: Outer Wing + Aileron
    const seg3Group = new THREE.Group();
    seg3Group.position.set(sideSign * 10.2, 0.96, 6.4);
    const seg3Geo = this._createAirfoilExtrudeSection(4.4, 2.2, sideSign * 7.8, 5.3, 0.82, 0.09);
    if (sideSign < 0) this._flipWinding(seg3Geo);
    const seg3Mesh = new THREE.Mesh(seg3Geo, this.wingCompositeMat);
    seg3Mesh.castShadow = true;
    seg3Mesh.receiveShadow = true;
    seg3Group.add(seg3Mesh);

    // Articulated Aileron
    const aileronPivot = new THREE.Group();
    aileronPivot.position.set(sideSign * 3.9, 0.38, 3.6);
    aileronPivot.rotation.y = -sideSign * 0.58;
    const aileronMesh = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.11, 0.85), this.wingCompositeMat);
    aileronMesh.position.z = 0.42;
    aileronPivot.add(aileronMesh);
    seg3Group.add(aileronPivot);
    if (sideSign > 0) this.ailerons.right = aileronPivot;
    else this.ailerons.left = aileronPivot;

    // Segment 4: Iconic Sabre-Curved Airbus A350 Blended Sharklet (sweeps smoothly upward 2.45m!)
    const sharkletGroup = new THREE.Group();
    sharkletGroup.position.set(sideSign * 7.8, 0.82, 5.3);

    const sharkSegA = this._createAirfoilExtrudeSection(2.2, 1.45, sideSign * 1.35, 1.35, 0.95, 0.08);
    if (sideSign < 0) this._flipWinding(sharkSegA);
    const sharkMeshA = new THREE.Mesh(sharkSegA, this.tailMat);
    sharkMeshA.castShadow = true;
    sharkletGroup.add(sharkMeshA);

    const sharkTipGroup = new THREE.Group();
    sharkTipGroup.position.set(sideSign * 1.35, 0.95, 1.35);
    const sharkSegB = this._createAirfoilExtrudeSection(1.45, 0.58, sideSign * 0.88, 1.55, 1.55, 0.07);
    if (sideSign < 0) this._flipWinding(sharkSegB);
    const sharkMeshB = new THREE.Mesh(sharkSegB, this.tailMat);
    sharkMeshB.castShadow = true;
    sharkTipGroup.add(sharkMeshB);
    sharkletGroup.add(sharkTipGroup);

    // Save exact Sharklet wingtip anchor for LED navigation & Airbus double-strobe lights
    const tipAnchor = new THREE.Object3D();
    tipAnchor.position.set(sideSign * 0.88, 1.55, 1.45);
    sharkTipGroup.add(tipAnchor);
    if (sideSign > 0) this.rightWingtipAnchor = tipAnchor;
    else this.leftWingtipAnchor = tipAnchor;

    seg3Group.add(sharkletGroup);
    seg2Group.add(seg3Group);
    wingRoot.add(seg1Group);

    if (sideSign > 0) this.rightWingJoints = [seg1Group, seg2Group, seg3Group];
    else this.leftWingJoints = [seg1Group, seg2Group, seg3Group];

    return wingRoot;
  }

  _flipWinding(geometry) {
    const index = geometry.getIndex();
    const arr = index.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    index.needsUpdate = true;
    geometry.computeVertexNormals();
  }

  _buildTrentXwbEngine(sideSign) {
    const group = new THREE.Group();

    // Forward-swept aerodynamic wing pylon
    const pylonGeo = new THREE.BoxGeometry(0.54, 1.35, 5.2);
    const pylon = new THREE.Mesh(pylonGeo, this.wingCompositeMat);
    pylon.position.set(0, 0.55, -0.35);
    pylon.rotation.x = 0.08;
    pylon.castShadow = true;
    group.add(pylon);

    // Sculpted Rolls-Royce Trent XWB-84 Outer Nacelle Barrel (lathe profile around Z)
    const lathePts = [
      new THREE.Vector2(1.48, -2.55), // Chrome intake highlight lip
      new THREE.Vector2(1.66, -2.25),
      new THREE.Vector2(1.78, -1.1),
      new THREE.Vector2(1.76, 0.45),
      new THREE.Vector2(1.52, 1.95), // Bypass nozzle trailing edge
      new THREE.Vector2(1.36, 1.95),
      new THREE.Vector2(1.42, -1.8),
      new THREE.Vector2(1.44, -2.5),
    ];
    const nacelleGeo = new THREE.LatheGeometry(lathePts, 36);
    nacelleGeo.rotateX(Math.PI / 2);
    const nacelle = new THREE.Mesh(nacelleGeo, this.engineCowlingMat);
    nacelle.position.set(0, -0.62, -1.15);
    nacelle.castShadow = true;
    nacelle.receiveShadow = true;
    group.add(nacelle);

    // Polished Heated Chrome Anti-Ice Intake Lip Ring
    const lipGeo = new THREE.TorusGeometry(1.51, 0.125, 16, 40);
    const lip = new THREE.Mesh(lipGeo, this.chromeMat);
    lip.position.set(0, -0.62, -3.66);
    group.add(lip);

    // Acoustic dark intake barrel interior
    const duct = new THREE.Mesh(
      new THREE.CylinderGeometry(1.43, 1.43, 3.8, 32, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x0d121a, roughness: 0.9, side: THREE.BackSide })
    );
    duct.rotation.x = Math.PI / 2;
    duct.position.set(0, -0.62, -1.75);
    group.add(duct);

    // Primary metallic core exhaust nozzle & tailplug cone
    const coreNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.68, 1.65, 28), this.titaniumDarkMat);
    coreNozzle.rotation.x = Math.PI / 2;
    coreNozzle.position.set(0, -0.62, 1.28);
    group.add(coreNozzle);

    const plugCone = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.45, 24), this.chromeMat);
    plugCone.rotation.x = Math.PI / 2;
    plugCone.position.set(0, -0.62, 2.38);
    group.add(plugCone);

    // Spinning 22-Blade Swept Wide-Chord Titanium Turbofan Rotor + Rolls-Royce White Spiral Spinner
    const rotorGroup = new THREE.Group();
    rotorGroup.position.set(0, -0.62, -2.75);

    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.96, 24), this.titaniumDarkMat);
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.z = -0.36;
    rotorGroup.add(spinner);

    // Iconic white safety spiral stripe on spinner cone
    const spiralDot = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.34, 0.42),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    spiralDot.position.set(0.12, 0.08, -0.32);
    spiralDot.rotation.z = 0.6;
    rotorGroup.add(spiralDot);

    const bladeGeo = new THREE.BoxGeometry(0.28, 1.08, 0.045);
    bladeGeo.translate(0, 0.82, 0);
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0x8d99a8,
      metalness: 0.88,
      roughness: 0.24,
    });

    for (let b = 0; b < 22; b++) {
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      const ang = (b / 22) * Math.PI * 2;
      blade.rotation.z = ang;
      blade.rotation.y = sideSign * 0.48; // realistic fan blade pitch angle
      rotorGroup.add(blade);
    }

    group.add(rotorGroup);
    this.fanRotors.push(rotorGroup);

    return group;
  }

  _buildSweptWingsAndEngines() {
    this.rightWing = this._buildSingleWing(1);
    this.leftWing = this._buildSingleWing(-1);
    this.wingsAndTailGroup.add(this.rightWing);
    this.wingsAndTailGroup.add(this.leftWing);
  }

  _remapPlanarUvs(geo) {
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const dx = Math.max(0.001, bb.max.x - bb.min.x);
    const dy = Math.max(0.001, bb.max.y - bb.min.y);
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) - bb.min.x) / dx, (pos.getY(i) - bb.min.y) / dy);
    }
  }

  _buildStandardEmpennage({
    finScale = 1.0,
    finZ = 18.8,
    finY = 2.05,
    hStabSpan = 9.2,
    hStabZ = 25.4,
    hStabY = 1.25,
  } = {}) {
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(10.8 * finScale, 0);
    finShape.lineTo(14.2 * finScale, 11.4 * finScale);
    finShape.quadraticCurveTo(14.0 * finScale, 11.95 * finScale, 13.1 * finScale, 12.0 * finScale);
    finShape.lineTo(9.4 * finScale, 12.0 * finScale);
    finShape.quadraticCurveTo(4.8 * finScale, 6.2 * finScale, 0, 0);

    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      steps: 1,
      depth: 0.44 * finScale,
      bevelEnabled: true,
      bevelThickness: 0.14 * finScale,
      bevelSize: 0.16 * finScale,
      bevelSegments: 4,
    });
    finGeo.translate(0, 0, -0.22 * finScale);
    this._remapPlanarUvs(finGeo);

    const finMesh = new THREE.Mesh(finGeo, this.tailMat);
    finMesh.rotation.y = -Math.PI / 2;
    finMesh.position.set(0, finY, finZ);
    finMesh.castShadow = true;
    finMesh.receiveShadow = true;
    this.wingsAndTailGroup.add(finMesh);

    this.rudder = new THREE.Group();
    this.rudder.position.set(0, finY + 0.55 * finScale, finZ + 10.8 * finScale);
    const rudderMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.3 * finScale, 9.6 * finScale, 2.4 * finScale),
      this.tailMat
    );
    rudderMesh.position.set(0, 4.7 * finScale, 1.2 * finScale);
    rudderMesh.rotation.x = 0.25;
    this.rudder.add(rudderMesh);
    this.wingsAndTailGroup.add(this.rudder);

    for (const side of [-1, 1]) {
      const sScale = hStabSpan / 9.2;
      const hStabGeo = this._createAirfoilExtrudeSection(
        4.6 * sScale,
        1.75 * sScale,
        side * hStabSpan,
        4.6 * sScale,
        0.72 * sScale,
        0.095
      );
      if (side < 0) this._flipWinding(hStabGeo);
      const hStab = new THREE.Mesh(hStabGeo, this.wingCompositeMat);
      hStab.position.set(side * 1.15 * Math.min(1.2, sScale), hStabY, hStabZ);
      hStab.castShadow = true;
      this.wingsAndTailGroup.add(hStab);

      const elevPivot = new THREE.Group();
      elevPivot.position.set(side * 5.2 * sScale, hStabY + 0.36 * sScale, hStabZ + 3.5 * sScale);
      elevPivot.rotation.y = -side * 0.44;
      const elevMesh = new THREE.Mesh(new THREE.BoxGeometry(7.2 * sScale, 0.12, 0.92 * sScale), this.wingCompositeMat);
      elevMesh.position.z = 0.46 * sScale;
      elevPivot.add(elevMesh);
      this.wingsAndTailGroup.add(elevPivot);
      this.elevators.push(elevPivot);
    }
  }

  _buildEmpennage() {
    this._buildStandardEmpennage();
  }

  _buildStandardLandingGear({ noseZ = -25.6, mainX = 4.85, mainZ = 1.15, bogieRows = 2, gearScale = 1.0 } = {}) {
    const noseGear = new THREE.Group();
    noseGear.position.set(0, -2.55 * gearScale, noseZ);

    const nStrut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16 * gearScale, 0.14 * gearScale, 2.45 * gearScale, 14),
      this.chromeMat
    );
    nStrut.position.y = -1.15 * gearScale;
    noseGear.add(nStrut);

    for (const wx of [-0.32 * gearScale, 0.32 * gearScale]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.52 * gearScale, 0.52 * gearScale, 0.28 * gearScale, 20),
        this.tireRubberMat
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, -2.35 * gearScale, 0);
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24 * gearScale, 0.24 * gearScale, 0.3 * gearScale, 14),
        this.chromeMat
      );
      hub.rotation.z = Math.PI / 2;
      hub.position.copy(wheel.position);
      noseGear.add(wheel, hub);
    }

    this.noseLandingLamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.44 * gearScale, 0.22 * gearScale, 0.18 * gearScale),
      new THREE.MeshBasicMaterial({ color: 0xfff8e7 })
    );
    this.noseLandingLamp.position.set(0, -0.85 * gearScale, -0.2 * gearScale);
    noseGear.add(this.noseLandingLamp);

    this.wingsAndTailGroup.add(noseGear);
    this.gearGroups.push({ group: noseGear, foldAxis: 'x', dir: -1 });

    const zRows = bogieRows === 3 ? [-1.35, 0, 1.35] : bogieRows === 1 ? [0] : [-0.78, 0.78];
    for (const side of [-1, 1]) {
      const mainGear = new THREE.Group();
      mainGear.position.set(side * mainX, -1.62 * gearScale, mainZ);

      const mStrut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.23 * gearScale, 0.2 * gearScale, 3.35 * gearScale, 16),
        this.chromeMat
      );
      mStrut.position.y = -1.65 * gearScale;
      mainGear.add(mStrut);

      if (bogieRows > 1) {
        const bogieBeam = new THREE.Mesh(
          new THREE.BoxGeometry(0.32 * gearScale, 0.28 * gearScale, (bogieRows === 3 ? 3.2 : 2.1) * gearScale),
          this.titaniumDarkMat
        );
        bogieBeam.position.y = -3.25 * gearScale;
        mainGear.add(bogieBeam);
      }

      for (const wz of zRows) {
        for (const wx of [-0.44 * gearScale, 0.44 * gearScale]) {
          const tire = new THREE.Mesh(
            new THREE.CylinderGeometry(0.68 * gearScale, 0.68 * gearScale, 0.38 * gearScale, 20),
            this.tireRubberMat
          );
          tire.rotation.z = Math.PI / 2;
          tire.position.set(wx, -3.28 * gearScale, wz * gearScale);
          const hub = new THREE.Mesh(
            new THREE.CylinderGeometry(0.32 * gearScale, 0.32 * gearScale, 0.4 * gearScale, 14),
            this.chromeMat
          );
          hub.rotation.z = Math.PI / 2;
          hub.position.copy(tire.position);
          mainGear.add(tire, hub);
        }
      }

      this.wingsAndTailGroup.add(mainGear);
      this.gearGroups.push({ group: mainGear, foldAxis: 'z', dir: -side });
    }
  }

  _buildLandingGear() {
    this._buildStandardLandingGear();
  }

  _applyGearPose(progress) {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    for (const g of this.gearGroups) {
      g.group.visible = p > 0.02;
      const angle = (1.0 - p) * (Math.PI * 0.48) * g.dir;
      if (g.foldAxis === 'x') g.group.rotation.x = angle;
      else g.group.rotation.z = angle;
    }
  }

  _createGlowSprite(hexColor, size = 2.2) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const c = new THREE.Color(hexColor);
    const rgb = `${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}`;
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, `rgba(${rgb}, 0.92)`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);

    const mat = new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.setScalar(size);
    return sprite;
  }

  _initReusableLightsAndTrails() {
    this.portNavLight = this._createGlowSprite(0xff2626, 2.4);
    this.stbdNavLight = this._createGlowSprite(0x1eff6e, 2.4);
    this.strobeLeft = this._createGlowSprite(0xe8f4ff, 4.8);
    this.strobeRight = this._createGlowSprite(0xe8f4ff, 4.8);
    this.strobeTail = this._createGlowSprite(0xe8f4ff, 3.8);
    this.beaconTop = this._createGlowSprite(0xff1e1e, 3.4);
    this.beaconBottom = this._createGlowSprite(0xff1e1e, 3.4);

    this.contrailPointsCount = 90;
    this.contrailHistoryL = [];
    this.contrailHistoryR = [];
    const createTrailLine = () => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.contrailPointsCount * 3), 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0xf1f7ff,
        transparent: true,
        opacity: 0.36,
      });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      return line;
    };
    this.trailLineL = createTrailLine();
    this.trailLineR = createTrailLine();
  }

  attachTrailsToScene(scene) {
    scene.add(this.trailLineL);
    scene.add(this.trailLineR);
  }

  shiftTrailsOrigin(dx, dz) {
    for (const p of this.contrailHistoryL) {
      p.x -= dx;
      p.z -= dz;
    }
    for (const p of this.contrailHistoryR) {
      p.x -= dx;
      p.z -= dz;
    }
  }

  configureForCameraMode(mode) {
    this._activeCameraMode = mode;
    const camCfg = this.aircraftType.cameras;
    const hasCabin = this.aircraftType.hasPassengerCabin;

    if (mode === 'cockpit') {
      this.exteriorFuselageGroup.visible = false;
      this.cockpitInteriorGroup.visible = true;
      this.cabinInteriorGroup.visible = false;
      if (this.avionics) this.avionics.activeSeatLabel = 'CAPT OIS';
    } else if (mode === 'cabin_front') {
      if (!hasCabin) {
        // Single-seat stealth jet: Top-Gun Left Intake Action Camera!
        this.exteriorFuselageGroup.visible = true;
        this.cockpitInteriorGroup.visible = false;
        this.cabinInteriorGroup.visible = false;
      } else {
        this.exteriorFuselageGroup.visible = false;
        this.cockpitInteriorGroup.visible = false;
        this.cabinInteriorGroup.visible = true;
        const p = camCfg.cabinFrontPos;
        this.cabinInteriorGroup.position.set(p[0], p[1], p[2]);
        this.photorealCabin.setMirroredForPortSide(true);
        if (this.avionics) this.avionics.activeSeatLabel = 'SEAT 6A';
      }
    } else if (mode === 'cabin_wing') {
      if (!hasCabin) {
        // Single-seat stealth jet: Top-Gun Over-Wing Action Camera!
        this.exteriorFuselageGroup.visible = true;
        this.cockpitInteriorGroup.visible = false;
        this.cabinInteriorGroup.visible = false;
      } else {
        this.exteriorFuselageGroup.visible = false;
        this.cockpitInteriorGroup.visible = false;
        this.cabinInteriorGroup.visible = true;
        const p = camCfg.cabinWingPos;
        this.cabinInteriorGroup.position.set(p[0], p[1], p[2]);
        this.photorealCabin.setMirroredForPortSide(false);
        if (this.avionics) this.avionics.activeSeatLabel = this.aircraftType.id === 'a380' ? 'UPPER 76K' : 'SEAT 28K';
      }
    } else {
      this.exteriorFuselageGroup.visible = true;
      this.cockpitInteriorGroup.visible = false;
      this.cabinInteriorGroup.visible = false;
    }
  }

  update(state, nightFactor, dt) {
    const prevNightGlow = this._nightMode > 0.45;
    this._nightMode = nightFactor;
    if ((nightFactor > 0.45) !== prevNightGlow) {
      this.setLivery(this.liveryIndex);
    }

    // 1. Spin turbofan rotors proportional to N1%
    const rpmRadPerSec = 14.0 + state.throttle * 46.0;
    for (let i = 0; i < this.fanRotors.length; i++) {
      this.fanRotors[i].rotation.z += rpmRadPerSec * dt * (i % 2 === 0 ? 1 : -1);
    }

    // 1b. Pulse supersonic Mach shock-diamond afterburner plumes (Concorde & F-35S!)
    if (this.afterburnerPlumes.length > 0) {
      const burnerPower = state.boostActive ? 1.35 : Math.max(0.0, (state.throttle - 0.35) / 0.65);
      const flicker = 0.92 + Math.sin(performance.now() * 0.045) * 0.08;
      for (const plume of this.afterburnerPlumes) {
        plume.visible = burnerPower > 0.03;
        plume.scale.set(
          0.75 + burnerPower * 0.3,
          0.75 + burnerPower * 0.3,
          (0.35 + burnerPower * 0.95) * flicker
        );
      }
    }

    // 2. Dynamic Aero-Elastic Carbon Wing Flex!
    const liftFactor = THREE.MathUtils.clamp((state.speedKt - 75) / 230, 0, 1.35);
    const gLoad = 1.0 / Math.max(0.45, Math.cos(state.rollRad * 0.75)) + state.pitchInput * 0.35;
    const flutter = Math.sin(performance.now() * 0.0045) * 0.0025 * liftFactor;
    const flexAngle = THREE.MathUtils.clamp(liftFactor * gLoad * 0.032 + flutter, -0.01, 0.075);

    for (let j = 0; j < this.rightWingJoints.length; j++) {
      const mult = j === 0 ? 0.5 : j === 1 ? 1.0 : 1.15;
      this.rightWingJoints[j].rotation.z = flexAngle * mult;
      this.leftWingJoints[j].rotation.z = -flexAngle * mult;
    }

    // 3. Control Surfaces: Ailerons, Elevators, Rudder, Slotted Flaps
    if (this.ailerons.right && this.ailerons.left) {
      this.ailerons.right.rotation.x = state.rollInput * 0.36;
      this.ailerons.left.rotation.x = -state.rollInput * 0.36;
    }
    for (const elev of this.elevators) {
      elev.rotation.x = -state.pitchInput * 0.34;
    }
    if (this.rudder) {
      this.rudder.rotation.y = -state.yawInput * 0.35;
    }
    const targetFlapAngle = (state.flapsIndex || 0) * 0.16;
    for (const flap of this.flaps) {
      flap.rotation.x = THREE.MathUtils.lerp(flap.rotation.x, targetFlapAngle, Math.min(1, dt * 4.5));
    }

    // 4. Retractable Landing Gear smooth animation
    const targetGear = state.gearDown ? 1.0 : 0.0;
    if (Math.abs(this.gearProgress - targetGear) > 0.001) {
      this.gearProgress = THREE.MathUtils.lerp(this.gearProgress, targetGear, Math.min(1, dt * 3.2));
      this._applyGearPose(this.gearProgress);
    }

    // 5. Photorealistic 3D Cockpit Animated Side-Stick, Thrust Levers & Flap Lever
    this.photorealCockpit.update(state);

    // 6. Authentic Airbus Double-Flash White LED Strobes & Pulsing Red Anti-Collision Beacons
    this._strobeClock = (this._strobeClock + dt) % 1.35;
    const isDoubleFlash =
      (this._strobeClock >= 0.0 && this._strobeClock <= 0.055) ||
      (this._strobeClock >= 0.14 && this._strobeClock <= 0.195);
    this.strobeLeft.visible = isDoubleFlash;
    this.strobeRight.visible = isDoubleFlash;
    this.strobeTail.visible = isDoubleFlash;

    const beaconFlash = this._strobeClock >= 0.58 && this._strobeClock <= 0.68;
    this.beaconTop.visible = beaconFlash;
    this.beaconBottom.visible = beaconFlash;

    // 7. Wingtip Condensation / High-Altitude Contrails
    const showTrails = state.speedKt > 175 && (state.altitudeM > 2800 || Math.abs(state.rollRad) > 0.42);
    if (showTrails && this.leftWingtipAnchor && this.rightWingtipAnchor) {
      const posL = new THREE.Vector3();
      const posR = new THREE.Vector3();
      this.leftWingtipAnchor.getWorldPosition(posL);
      this.rightWingtipAnchor.getWorldPosition(posR);

      this.contrailHistoryL.unshift(posL);
      this.contrailHistoryR.unshift(posR);
      if (this.contrailHistoryL.length > this.contrailPointsCount) this.contrailHistoryL.pop();
      if (this.contrailHistoryR.length > this.contrailPointsCount) this.contrailHistoryR.pop();

      this._updateTrailGeometry(this.trailLineL, this.contrailHistoryL);
      this._updateTrailGeometry(this.trailLineR, this.contrailHistoryR);
      this.trailLineL.visible = this.contrailHistoryL.length > 2;
      this.trailLineR.visible = this.contrailHistoryR.length > 2;
    } else {
      if (this.contrailHistoryL.length > 0) {
        this.contrailHistoryL.pop();
        this.contrailHistoryR.pop();
      }
      this.trailLineL.visible = false;
      this.trailLineR.visible = false;
    }
  }

  _updateTrailGeometry(line, pts) {
    if (pts.length < 2) return;
    const arr = line.geometry.attributes.position.array;
    const last = pts[pts.length - 1];
    for (let i = 0; i < this.contrailPointsCount; i++) {
      const p = pts[i] || last;
      arr[i * 3] = p.x;
      arr[i * 3 + 1] = p.y;
      arr[i * 3 + 2] = p.z;
    }
    line.geometry.attributes.position.needsUpdate = true;
  }

  clearTrails() {
    this.contrailHistoryL.length = 0;
    this.contrailHistoryR.length = 0;
    if (this.trailLineL) this.trailLineL.visible = false;
    if (this.trailLineR) this.trailLineR.visible = false;
  }
}
