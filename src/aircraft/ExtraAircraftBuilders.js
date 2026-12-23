import * as THREE from 'three';

// Complete Multi-Aircraft Fleet Definitions & 1:1 Scale 3D Procedural Airframe Builders
// Aircraft coordinate convention: -Z = Nose Forward, +X = Starboard (Right Wing), +Y = Up

export const AIRCRAFT_TYPES = [
  {
    id: 'a350',
    name: 'Airbus A350-900 XWB',
    shortName: 'A350-900',
    category: '最新鋭フラッグシップ旅客機',
    badge: 'WIDEBODY • TWIN TRENT XWB',
    specs: '全長 66.8m • 翼幅 64.8m • 巡航 M0.85',
    tailCode: 'A350',
    tailSub: 'XWB',
    hasPassengerCabin: true,
    physics: {
      minKt: 108,
      cruiseMaxKt: 495,
      boostMaxKt: 960,
      rollAgility: 1.15,
      pitchAgility: 1.0,
      proMaxMps: 490,
      proThrust: 9.6,
    },
    cameras: {
      cockpitGroupPos: [0, 0, -29.2],
      cockpitEye: [-0.54, 1.05, -29.22],
      cabinWingPos: [2.34, 0.72, 16.5],
      cabinWingYaw: -0.75,
      cabinWingPitch: -0.025,
      cabinFrontPos: [-2.34, 0.42, -15.8],
      cabinFrontYaw: 2.38,
      cabinFrontPitch: -0.2,
      tailcamEye: [0, 14.48, 31.85],
      tailcamPitch: -0.17,
      skywalkEye: [0, -0.3, -35.4],
      chaseDist: 78,
      chaseHeight: 14.5,
    },
  },
  {
    id: 'a380',
    name: 'Airbus A380-800 Superjumbo',
    shortName: 'A380 総2階建',
    category: '世界最大・総2階建て4発ジャンボ',
    badge: 'DOUBLE-DECK • QUAD ENGINE',
    specs: '全長 72.7m • 翼幅 79.8m • 4発ロールスロイス',
    tailCode: 'A380',
    tailSub: 'SUPER',
    hasPassengerCabin: true,
    physics: {
      minKt: 118,
      cruiseMaxKt: 490,
      boostMaxKt: 940,
      rollAgility: 0.88,
      pitchAgility: 0.88,
      proMaxMps: 480,
      proThrust: 9.2,
    },
    cameras: {
      cockpitGroupPos: [0, -0.38, -31.8],
      cockpitEye: [-0.54, 0.67, -31.82],
      cabinWingPos: [2.85, 1.86, 20.4],
      cabinWingYaw: -0.76,
      cabinWingPitch: -0.05,
      cabinFrontPos: [-2.96, 0.48, -17.6],
      cabinFrontYaw: 2.34,
      cabinFrontPitch: -0.18,
      tailcamEye: [0, 19.2, 35.2],
      tailcamPitch: -0.2,
      skywalkEye: [0, -0.2, -38.4],
      chaseDist: 94,
      chaseHeight: 17.5,
    },
  },
  {
    id: 'a321neo',
    name: 'Airbus A321neo XLR',
    shortName: 'A321neo',
    category: '高機動ナローボディ旅客機',
    badge: 'SINGLE-AISLE • SHARKLET',
    specs: '全長 44.5m • 翼幅 35.8m • 軽快バンク機動',
    tailCode: 'A321',
    tailSub: 'XLR',
    hasPassengerCabin: true,
    physics: {
      minKt: 100,
      cruiseMaxKt: 475,
      boostMaxKt: 920,
      rollAgility: 1.46,
      pitchAgility: 1.24,
      proMaxMps: 470,
      proThrust: 10.2,
    },
    cameras: {
      cockpitGroupPos: [0, -0.32, -18.7],
      cockpitEye: [-0.54, 0.73, -18.72],
      cabinWingPos: [1.62, 0.48, 9.6],
      cabinWingYaw: -0.76,
      cabinWingPitch: -0.03,
      cabinFrontPos: [-1.62, 0.28, -9.8],
      cabinFrontYaw: 2.3,
      cabinFrontPitch: -0.19,
      tailcamEye: [0, 10.1, 21.1],
      tailcamPitch: -0.17,
      skywalkEye: [0, -0.25, -24.2],
      chaseDist: 56,
      chaseHeight: 10.5,
    },
  },
  {
    id: 'concorde',
    name: 'Concorde Supersonic',
    shortName: 'コンコルド M2.0',
    category: '超音速マッハ2.0 オジーブ・デルタ翼機',
    badge: 'MACH 2.04 • AFTERBURNER',
    specs: '全長 61.7m • 翼幅 25.6m • アフターバーナー4基',
    tailCode: 'SST',
    tailSub: 'MACH 2',
    hasPassengerCabin: true,
    physics: {
      minKt: 142,
      cruiseMaxKt: 1160,
      boostMaxKt: 1750,
      rollAgility: 1.68,
      pitchAgility: 1.38,
      proMaxMps: 680,
      proThrust: 16.5,
    },
    cameras: {
      cockpitGroupPos: [0, -0.42, -20.8],
      cockpitEye: [-0.54, 0.63, -20.82],
      cabinWingPos: [1.16, 0.52, 13.8],
      cabinWingYaw: -0.78,
      cabinWingPitch: -0.06,
      cabinFrontPos: [-1.16, 0.52, -3.2],
      cabinFrontYaw: 2.24,
      cabinFrontPitch: -0.16,
      tailcamEye: [0, 10.8, 28.5],
      tailcamPitch: -0.16,
      skywalkEye: [0, -0.45, -33.2],
      chaseDist: 70,
      chaseHeight: 12.2,
    },
  },
  {
    id: 'f35s',
    name: 'F-35S Skywalk Stealth Jet',
    shortName: 'F-35S 戦闘機',
    category: '超音速ステルス・アクロバットジェット',
    badge: 'SUPERSONIC • AEROBATIC',
    specs: '全長 15.7m • 翼幅 10.7m • 超高機動ロール&バーナー',
    tailCode: 'F-35S',
    tailSub: 'SKY',
    hasPassengerCabin: false,
    physics: {
      minKt: 105,
      cruiseMaxKt: 860,
      boostMaxKt: 1680,
      rollAgility: 2.45,
      pitchAgility: 1.88,
      proMaxMps: 660,
      proThrust: 19.5,
    },
    cameras: {
      cockpitGroupPos: [0.54, -0.18, -4.1],
      cockpitEye: [0.0, 0.87, -4.12],
      cabinWingPos: [1.55, 0.72, 3.2],
      cabinWingYaw: -0.45,
      cabinWingPitch: -0.08,
      cabinFrontPos: [-1.65, 0.42, -3.4],
      cabinFrontYaw: 2.52,
      cabinFrontPitch: -0.1,
      tailcamEye: [0, 3.95, 7.6],
      tailcamPitch: -0.16,
      skywalkEye: [0, -0.12, -9.4],
      chaseDist: 30,
      chaseHeight: 5.6,
    },
  },
];

function createAfterburnerPlume(radius = 0.55, length = 4.6, coreHex = 0x7dd3fc, outerHex = 0xff7b29) {
  const group = new THREE.Group();

  const outerGeo = new THREE.ConeGeometry(radius, length, 20, 1, true);
  outerGeo.rotateX(Math.PI / 2);
  outerGeo.translate(0, 0, length * 0.5);
  const outerMat = new THREE.MeshBasicMaterial({
    color: outerHex,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const outerCone = new THREE.Mesh(outerGeo, outerMat);
  group.add(outerCone);

  const coreGeo = new THREE.ConeGeometry(radius * 0.58, length * 0.72, 16, 1, true);
  coreGeo.rotateX(Math.PI / 2);
  coreGeo.translate(0, 0, length * 0.36);
  const coreMat = new THREE.MeshBasicMaterial({
    color: coreHex,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coreCone = new THREE.Mesh(coreGeo, coreMat);
  group.add(coreCone);

  // Supersonic Mach Shock Diamonds
  for (let d = 0; d < 4; d++) {
    const ring = new THREE.Mesh(
      new THREE.OctahedronGeometry(radius * (0.36 - d * 0.06), 1),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.85 - d * 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ring.scale.set(0.8, 0.8, 1.9);
    ring.position.z = 0.55 + d * (length * 0.19);
    group.add(ring);
  }

  return group;
}

// ============================================================================
// 2. AIRBUS A380-800 SUPERJUMBO (Full Double-Decker + 4 Rolls-Royce Trent 900s)
// ============================================================================
export function buildA380Superjumbo(host) {
  // 1. Lofted Full-Length Double-Deck Oval Fuselage (72.7m long, rx = 3.56m, ry = 4.22m!)
  const axialSegs = 76;
  const radialSegs = 48;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= axialSegs; i++) {
    const v = i / axialSegs;
    const z = -36.35 + v * 72.7;
    let rx = 3.56;
    let ry = 4.22;
    let yCenter = 0.35;

    if (v < 0.14) {
      // Famous high-forehead A380 nose profile with cockpit nestled between main and upper decks
      const t = v / 0.14;
      const profile = Math.pow(Math.sin(t * Math.PI * 0.5), 0.68);
      rx *= profile;
      ry *= profile * (0.94 + 0.06 * t);
      yCenter = 0.35 - 1.05 * Math.pow(1.0 - t, 1.75);
    } else if (v > 0.75) {
      const t = (v - 0.75) / 0.25;
      const taper = 1.0 - 0.92 * Math.pow(t, 1.42);
      rx *= taper;
      ry *= taper * (1.0 - 0.14 * t);
      yCenter = 0.35 + 1.45 * Math.pow(t, 1.6);
    }

    let bellyBulge = 0;
    if (v > 0.33 && v < 0.64) {
      bellyBulge = Math.sin(((v - 0.33) / 0.31) * Math.PI) * 0.42;
    }

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2.0;
      const x = Math.sin(theta) * (rx + (Math.cos(theta) < -0.15 ? bellyBulge * 0.5 : 0));
      let y = -Math.cos(theta) * ry + yCenter;
      if (Math.cos(theta) > 0.25) y -= bellyBulge * Math.pow(Math.cos(theta), 2);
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

  const fusGeo = new THREE.BufferGeometry();
  fusGeo.setIndex(indices);
  fusGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  fusGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  fusGeo.computeVertexNormals();
  const fusMesh = new THREE.Mesh(fusGeo, host.fuselageMat);
  fusMesh.castShadow = true;
  fusMesh.receiveShadow = true;
  host.exteriorFuselageGroup.add(fusMesh);

  const apu = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.85, 20), host.titaniumDarkMat);
  apu.rotation.x = Math.PI / 2;
  apu.position.set(0, 1.8, 36.5);
  host.exteriorFuselageGroup.add(apu);

  // 2. Massive 79.8m Gull-Dihedral Wings + 4 Rolls-Royce Trent 900 Turbofans + Wingtip Fences!
  for (const side of [1, -1]) {
    const wingRoot = new THREE.Group();
    wingRoot.position.set(side * 3.2, -1.05, -5.2);

    const seg1 = new THREE.Group();
    const g1 = host._createAirfoilExtrudeSection(14.6, 9.8, side * 12.2, 6.4, 1.15, 0.135);
    if (side < 0) host._flipWinding(g1);
    const m1 = new THREE.Mesh(g1, host.wingCompositeMat);
    m1.castShadow = true;
    m1.receiveShadow = true;
    seg1.add(m1);

    // Inboard Engine (#2 / #3)
    const engIn = host._buildTrentXwbEngine(side);
    engIn.scale.setScalar(1.06);
    engIn.position.set(side * 8.6, -0.82, 0.7);
    seg1.add(engIn);

    // Inboard Flap
    const flap1 = new THREE.Group();
    flap1.position.set(side * 6.0, 0.45, 9.4);
    flap1.rotation.y = -side * 0.44;
    const flap1M = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.22, 1.95), host.wingCompositeMat);
    flap1M.position.z = 0.95;
    flap1.add(flap1M);
    seg1.add(flap1);
    host.flaps.push(flap1);

    const seg2 = new THREE.Group();
    seg2.position.set(side * 12.2, 1.15, 6.4);
    const g2 = host._createAirfoilExtrudeSection(9.8, 5.8, side * 13.0, 7.8, 1.18, 0.115);
    if (side < 0) host._flipWinding(g2);
    const m2 = new THREE.Mesh(g2, host.wingCompositeMat);
    m2.castShadow = true;
    m2.receiveShadow = true;
    seg2.add(m2);

    // Outboard Engine (#1 / #4 — iconic 4-engine Superjumbo wing!)
    const engOut = host._buildTrentXwbEngine(side);
    engOut.scale.setScalar(1.02);
    engOut.position.set(side * 7.8, 0.08, 3.8);
    seg2.add(engOut);

    const flap2 = new THREE.Group();
    flap2.position.set(side * 6.4, 0.55, 6.8);
    flap2.rotation.y = -side * 0.52;
    const flap2M = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.18, 1.55), host.wingCompositeMat);
    flap2M.position.z = 0.78;
    flap2.add(flap2M);
    seg2.add(flap2);
    host.flaps.push(flap2);

    const seg3 = new THREE.Group();
    seg3.position.set(side * 13.0, 1.18, 7.8);
    const g3 = host._createAirfoilExtrudeSection(5.8, 2.7, side * 11.4, 7.4, 1.05, 0.095);
    if (side < 0) host._flipWinding(g3);
    const m3 = new THREE.Mesh(g3, host.wingCompositeMat);
    m3.castShadow = true;
    seg3.add(m3);

    const ail = new THREE.Group();
    ail.position.set(side * 5.8, 0.48, 5.2);
    ail.rotation.y = -side * 0.56;
    const ailM = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.14, 1.05), host.wingCompositeMat);
    ailM.position.z = 0.52;
    ail.add(ailM);
    seg3.add(ail);
    if (side > 0) host.ailerons.right = ail;
    else host.ailerons.left = ail;

    // Iconic Airbus A380 Upper & Lower Arrowhead Wingtip Fence!
    const fenceShape = new THREE.Shape();
    fenceShape.moveTo(0, -0.95);
    fenceShape.lineTo(2.45, -0.15);
    fenceShape.lineTo(2.85, 1.45);
    fenceShape.lineTo(1.25, 1.45);
    fenceShape.lineTo(-0.35, 0.15);
    fenceShape.closePath();
    const fenceGeo = new THREE.ExtrudeGeometry(fenceShape, { depth: 0.1, bevelEnabled: false });
    fenceGeo.rotateY(-Math.PI / 2);
    const fenceMesh = new THREE.Mesh(fenceGeo, host.tailMat);
    fenceMesh.position.set(side * 11.42, 1.05, 7.6);
    seg3.add(fenceMesh);

    const tipAnchor = new THREE.Object3D();
    tipAnchor.position.set(side * 11.5, 1.55, 8.5);
    seg3.add(tipAnchor);
    if (side > 0) {
      host.rightWingtipAnchor = tipAnchor;
      host.rightWingJoints = [seg1, seg2, seg3];
    } else {
      host.leftWingtipAnchor = tipAnchor;
      host.leftWingJoints = [seg1, seg2, seg3];
    }

    seg2.add(seg3);
    seg1.add(seg2);
    wingRoot.add(seg1);
    host.wingsAndTailGroup.add(wingRoot);
  }

  // 3. Towering 24.1m A380 Vertical Stabilizer & Swept Horizontal Tailplane
  host._buildStandardEmpennage({ finScale: 1.28, finZ: 19.6, finY: 2.85, hStabSpan: 13.8, hStabZ: 27.6, hStabY: 1.85 });
  host._buildStandardLandingGear({ noseZ: -28.4, mainX: 5.6, mainZ: 1.6, bogieRows: 3 });

  host.beaconTopPosition = new THREE.Vector3(0, 4.65, -4.0);
  host.beaconBottomPosition = new THREE.Vector3(0, -3.95, -2.0);
  host.strobeTailPosition = new THREE.Vector3(0, 1.82, 36.7);
}

// ============================================================================
// 3. AIRBUS A321neo XLR (Nimble Narrow-Body with Tall Sharklets & CFM LEAP-1A)
// ============================================================================
export function buildA321neoXlr(host) {
  const axialSegs = 68;
  const radialSegs = 40;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= axialSegs; i++) {
    const v = i / axialSegs;
    const z = -22.25 + v * 44.5;
    let rx = 1.98;
    let ry = 2.07;
    let yCenter = 0.0;

    if (v < 0.13) {
      const t = v / 0.13;
      const profile = Math.pow(Math.sin(t * Math.PI * 0.5), 0.72);
      rx *= profile;
      ry *= profile;
      yCenter = -0.46 * Math.pow(1.0 - t, 1.85);
    } else if (v > 0.74) {
      const t = (v - 0.74) / 0.26;
      const taper = 1.0 - 0.91 * Math.pow(t, 1.38);
      rx *= taper;
      ry *= taper;
      yCenter = 0.88 * Math.pow(t, 1.6);
    }

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2.0;
      positions.push(Math.sin(theta) * rx, -Math.cos(theta) * ry + yCenter, z);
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

  const fusGeo = new THREE.BufferGeometry();
  fusGeo.setIndex(indices);
  fusGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  fusGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  fusGeo.computeVertexNormals();
  const fusMesh = new THREE.Mesh(fusGeo, host.fuselageMat);
  fusMesh.castShadow = true;
  fusMesh.receiveShadow = true;
  host.exteriorFuselageGroup.add(fusMesh);

  // High-Aspect-Ratio 35.8m Wings + Oversized CFM LEAP-1A Engines + Angular A321neo Sharklets!
  for (const side of [1, -1]) {
    const wingRoot = new THREE.Group();
    wingRoot.position.set(side * 1.82, -0.62, -2.5);

    const seg1 = new THREE.Group();
    const g1 = host._createAirfoilExtrudeSection(6.2, 4.1, side * 6.4, 2.8, 0.52, 0.12);
    if (side < 0) host._flipWinding(g1);
    const m1 = new THREE.Mesh(g1, host.wingCompositeMat);
    m1.castShadow = true;
    seg1.add(m1);

    // Oversized High-Bypass CFM LEAP-1A Nacelle (0.76x Trent scale looks proportionally huge on narrowbody!)
    const eng = host._buildTrentXwbEngine(side);
    eng.scale.setScalar(0.76);
    eng.position.set(side * 4.05, -0.45, 0.15);
    seg1.add(eng);

    const flap = new THREE.Group();
    flap.position.set(side * 3.2, 0.22, 4.1);
    flap.rotation.y = -side * 0.4;
    const flapM = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 1.05), host.wingCompositeMat);
    flapM.position.z = 0.5;
    flap.add(flapM);
    seg1.add(flap);
    host.flaps.push(flap);

    const seg2 = new THREE.Group();
    seg2.position.set(side * 6.4, 0.52, 2.8);
    const g2 = host._createAirfoilExtrudeSection(4.1, 1.55, side * 9.3, 4.4, 0.78, 0.1);
    if (side < 0) host._flipWinding(g2);
    const m2 = new THREE.Mesh(g2, host.wingCompositeMat);
    m2.castShadow = true;
    seg2.add(m2);

    const ail = new THREE.Group();
    ail.position.set(side * 5.2, 0.44, 3.3);
    ail.rotation.y = -side * 0.44;
    const ailM = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.09, 0.65), host.wingCompositeMat);
    ailM.position.z = 0.32;
    ail.add(ailM);
    seg2.add(ail);
    if (side > 0) host.ailerons.right = ail;
    else host.ailerons.left = ail;

    // Tall Canted Angular A321neo 2.4m Sharklet
    const shark = new THREE.Group();
    shark.position.set(side * 9.3, 0.78, 4.4);
    const sg = host._createAirfoilExtrudeSection(1.55, 0.52, side * 0.58, 1.15, 2.35, 0.075);
    if (side < 0) host._flipWinding(sg);
    const sm = new THREE.Mesh(sg, host.tailMat);
    shark.add(sm);

    const tipAnchor = new THREE.Object3D();
    tipAnchor.position.set(side * 0.58, 2.35, 1.1);
    shark.add(tipAnchor);
    if (side > 0) {
      host.rightWingtipAnchor = tipAnchor;
      host.rightWingJoints = [seg1, seg2];
    } else {
      host.leftWingtipAnchor = tipAnchor;
      host.leftWingJoints = [seg1, seg2];
    }

    seg2.add(shark);
    seg1.add(seg2);
    wingRoot.add(seg1);
    host.wingsAndTailGroup.add(wingRoot);
  }

  host._buildStandardEmpennage({ finScale: 0.72, finZ: 13.5, finY: 1.4, hStabSpan: 6.2, hStabZ: 17.6, hStabY: 0.92 });
  host._buildStandardLandingGear({ noseZ: -17.2, mainX: 3.65, mainZ: 0.9, bogieRows: 1 });

  host.beaconTopPosition = new THREE.Vector3(0, 2.25, -2.0);
  host.beaconBottomPosition = new THREE.Vector3(0, -2.2, -1.5);
  host.strobeTailPosition = new THREE.Vector3(0, 0.92, 22.4);
}

// ============================================================================
// 4. CONCORDE SUPERSONIC (Mach 2.04 Ogee Double-Delta Wing & Quad Afterburners)
// ============================================================================
export function buildConcordeSupersonic(host) {
  // 1. Needle-Slender 61.7m Supersonic Fuselage with Drooping Visor Radome
  const axialSegs = 80;
  const radialSegs = 36;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= axialSegs; i++) {
    const v = i / axialSegs;
    const z = -31.8 + v * 62.6;
    let rx = 1.46;
    let ry = 1.58;
    let yCenter = 0.15;

    if (v < 0.22) {
      // Long 13.5m needle-sharp supersonic radome with subtle 5-deg droop
      const t = v / 0.22;
      const profile = Math.pow(t, 0.78);
      rx *= profile;
      ry *= profile;
      yCenter = 0.15 - 0.95 * Math.pow(1.0 - t, 1.9);
    } else if (v > 0.72) {
      // Long needle tailcone
      const t = (v - 0.72) / 0.28;
      const taper = Math.max(0.02, 1.0 - Math.pow(t, 1.25));
      rx *= taper;
      ry *= taper;
      yCenter = 0.15 + 0.55 * Math.pow(t, 1.4);
    }

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2.0;
      positions.push(Math.sin(theta) * rx, -Math.cos(theta) * ry + yCenter, z);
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

  const fusGeo = new THREE.BufferGeometry();
  fusGeo.setIndex(indices);
  fusGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  fusGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  fusGeo.computeVertexNormals();
  const fusMesh = new THREE.Mesh(fusGeo, host.fuselageMat);
  fusMesh.castShadow = true;
  fusMesh.receiveShadow = true;
  host.exteriorFuselageGroup.add(fusMesh);

  // 2. Sculpted S-Curved Ogival Double-Delta Wing (Continuous Multi-Station Loft from x=1.2m out to x=12.8m!)
  for (const side of [1, -1]) {
    const spanStations = [
      { x: 1.15, zLE: -15.6, zTE: 20.4, y: -0.58, thick: 0.92 },
      { x: 2.8, zLE: -8.2, zTE: 20.4, y: -0.56, thick: 0.78 },
      { x: 5.2, zLE: -0.5, zTE: 20.5, y: -0.52, thick: 0.62 },
      { x: 8.0, zLE: 6.8, zTE: 20.7, y: -0.52, thick: 0.44 },
      { x: 10.6, zLE: 12.6, zTE: 21.0, y: -0.68, thick: 0.28 },
      { x: 12.8, zLE: 17.8, zTE: 21.4, y: -0.96, thick: 0.12 }, // Iconic downward-drooping Concorde wingtip!
    ];

    const wGroup = new THREE.Group();
    for (let s = 0; s < spanStations.length - 1; s++) {
      const A = spanStations[s];
      const B = spanStations[s + 1];
      const chordA = A.zTE - A.zLE;
      const chordB = B.zTE - B.zLE;
      const zOriginA = A.zLE + 0.25 * chordA;
      const zOriginB = B.zLE + 0.25 * chordB;
      const secGeo = host._createAirfoilExtrudeSection(
        chordA,
        chordB,
        side * (B.x - A.x),
        zOriginB - zOriginA,
        B.y - A.y,
        0.042
      );
      if (side < 0) host._flipWinding(secGeo);
      const secMesh = new THREE.Mesh(secGeo, host.wingCompositeMat);
      secMesh.position.set(side * A.x, A.y, zOriginA);
      secMesh.castShadow = true;
      secMesh.receiveShadow = true;
      wGroup.add(secMesh);
    }

    // Trailing-Edge Articulated Elevons
    const elevon = new THREE.Group();
    elevon.position.set(side * 6.8, -0.58, 20.6);
    const elevonM = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.12, 1.35), host.wingCompositeMat);
    elevonM.position.z = 0.65;
    elevon.add(elevonM);
    wGroup.add(elevon);
    if (side > 0) host.ailerons.right = elevon;
    else host.ailerons.left = elevon;
    host.elevators.push(elevon);

    // Paired Under-Wing Rectangular Rolls-Royce/SNECMA Olympus 593 Supersonic Engine Box + Twin Afterburners!
    const nacBox = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.18, 11.8), host.titaniumDarkMat);
    nacBox.position.set(side * 5.65, -1.28, 15.2);
    nacBox.castShadow = true;
    wGroup.add(nacBox);

    // Angled Supersonic Intake Splitter Lip
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.12, 1.1), host.chromeMat);
    splitter.position.set(side * 5.65, -0.74, 9.0);
    wGroup.add(splitter);

    for (const exOffset of [-0.66, 0.66]) {
      const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.48, 1.3, 20), host.chromeMat);
      noz.rotation.x = Math.PI / 2;
      noz.position.set(side * 5.65 + exOffset, -1.28, 21.45);
      wGroup.add(noz);

      const plume = createAfterburnerPlume(0.48, 5.2, 0x93c5fd, 0xff6b1a);
      plume.position.set(side * 5.65 + exOffset, -1.28, 22.05);
      wGroup.add(plume);
      host.afterburnerPlumes.push(plume);
    }

    const tipAnchor = new THREE.Object3D();
    tipAnchor.position.set(side * 12.82, -0.95, 20.6);
    wGroup.add(tipAnchor);
    if (side > 0) host.rightWingtipAnchor = tipAnchor;
    else host.leftWingtipAnchor = tipAnchor;

    host.wingsAndTailGroup.add(wGroup);
  }

  // Swept Supersonic Concorde Vertical Tailfin (NO separate horizontal tailplane!)
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(13.8, 0);
  finShape.lineTo(16.2, 8.8);
  finShape.lineTo(12.6, 8.8);
  finShape.quadraticCurveTo(6.2, 4.4, 0, 0);
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.12,
    bevelSegments: 3,
  });
  finGeo.translate(0, 0, -0.17);
  host._remapPlanarUvs(finGeo);
  const finMesh = new THREE.Mesh(finGeo, host.tailMat);
  finMesh.rotation.y = -Math.PI / 2;
  finMesh.position.set(0, 1.35, 13.8);
  finMesh.castShadow = true;
  host.wingsAndTailGroup.add(finMesh);

  host._buildStandardLandingGear({ noseZ: -16.8, mainX: 4.15, mainZ: 12.2, bogieRows: 2 });

  host.beaconTopPosition = new THREE.Vector3(0, 1.85, -4.0);
  host.beaconBottomPosition = new THREE.Vector3(0, -1.65, 2.0);
  host.strobeTailPosition = new THREE.Vector3(0, 0.72, 30.8);
}

// ============================================================================
// 5. F-35S SKYWALK STEALTH JET (Golden Bubble Canopy, Canted V-Tails & Mach Burner)
// ============================================================================
export function buildF35StealthJet(host) {
  // 1. Chined Stealth Fighter Airframe (15.7m length, sharp diamond radar-deflecting fuselage!)
  const axialSegs = 48;
  const radialSegs = 28;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= axialSegs; i++) {
    const v = i / axialSegs;
    const z = -8.2 + v * 15.8;
    let rx = 1.18;
    let ry = 0.86;
    let yCenter = 0.0;

    if (v < 0.28) {
      const t = v / 0.28;
      rx *= Math.pow(t, 0.82);
      ry *= Math.pow(t, 0.75);
      yCenter = -0.22 * (1.0 - t);
    } else if (v > 0.78) {
      const t = (v - 0.78) / 0.22;
      rx *= 1.0 - 0.52 * t;
      ry *= 1.0 - 0.35 * t;
    }

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2.0;
      const sinT = Math.sin(theta);
      const cosT = -Math.cos(theta);
      // Pinch lateral chines sharply near y = 0 for authentic stealth fighter diamond cross-section!
      const chineBoost = 1.0 + 0.34 * Math.pow(Math.abs(sinT), 3.0);
      positions.push(sinT * rx * chineBoost, cosT * ry + yCenter, z);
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

  const stealthBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x364152,
    metalness: 0.48,
    roughness: 0.28,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
  });

  const fusGeo = new THREE.BufferGeometry();
  fusGeo.setIndex(indices);
  fusGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  fusGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  fusGeo.computeVertexNormals();
  const fusMesh = new THREE.Mesh(fusGeo, stealthBodyMat);
  fusMesh.castShadow = true;
  host.exteriorFuselageGroup.add(fusMesh);

  // Iridescent Gold-Tinted Fighter Bubble Canopy
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x2a1f0d,
    emissive: new THREE.Color(0x1e1608),
    metalness: 0.55,
    roughness: 0.05,
    clearcoat: 1.0,
    envMapIntensity: 2.2,
  });
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.68, 24, 16), canopyMat);
  canopy.scale.set(0.76, 0.72, 2.75);
  canopy.position.set(0, 0.66, -3.55);
  host.exteriorFuselageGroup.add(canopy);

  // Diverterless Supersonic Side Intakes (DSI)
  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 4.6), stealthBodyMat);
    intake.position.set(side * 1.16, -0.04, -0.35);
    intake.rotation.y = side * 0.06;
    host.wingsAndTailGroup.add(intake);
  }

  // Trapezoidal Stealth Supersonic Wings + Wingtip Strobe Rails
  for (const side of [1, -1]) {
    const wGeo = host._createAirfoilExtrudeSection(4.6, 1.45, side * 4.25, 1.55, -0.05, 0.055);
    if (side < 0) host._flipWinding(wGeo);
    const wMesh = new THREE.Mesh(wGeo, stealthBodyMat);
    wMesh.position.set(side * 1.15, 0.02, 0.35);
    wMesh.castShadow = true;
    host.wingsAndTailGroup.add(wMesh);

    // Wingtip Missile Launch Rail
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 2.1), host.titaniumDarkMat);
    rail.position.set(side * 5.42, -0.03, 1.85);
    host.wingsAndTailGroup.add(rail);

    // Flaperon
    const ail = new THREE.Group();
    ail.position.set(side * 3.1, 0.0, 2.95);
    const ailM = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.65), stealthBodyMat);
    ailM.position.z = 0.32;
    ail.add(ailM);
    host.wingsAndTailGroup.add(ail);
    if (side > 0) host.ailerons.right = ail;
    else host.ailerons.left = ail;

    // Canted Twin V-Tail Vertical Stabilizers (+-27 degrees outward cant!)
    const vTailShape = new THREE.Shape();
    vTailShape.moveTo(0, 0);
    vTailShape.lineTo(2.7, 0);
    vTailShape.lineTo(3.45, 2.35);
    vTailShape.lineTo(2.0, 2.35);
    vTailShape.closePath();
    const vTailGeo = new THREE.ExtrudeGeometry(vTailShape, { depth: 0.1, bevelEnabled: false });
    vTailGeo.translate(0, 0, -0.05);
    host._remapPlanarUvs(vTailGeo);
    const vTail = new THREE.Mesh(vTailGeo, host.tailMat);
    vTail.rotation.y = -Math.PI / 2;
    const vTailPivot = new THREE.Group();
    vTailPivot.position.set(side * 0.88, 0.38, 4.45);
    vTailPivot.rotation.z = -side * 0.46;
    vTailPivot.add(vTail);
    host.wingsAndTailGroup.add(vTailPivot);

    // All-Moving Stealth Horizontal Tailerons
    const hTailGeo = host._createAirfoilExtrudeSection(2.1, 0.85, side * 2.15, 0.95, -0.04, 0.05);
    if (side < 0) host._flipWinding(hTailGeo);
    const hTailPivot = new THREE.Group();
    hTailPivot.position.set(side * 1.05, -0.02, 5.55);
    hTailPivot.add(new THREE.Mesh(hTailGeo, stealthBodyMat));
    host.wingsAndTailGroup.add(hTailPivot);
    host.elevators.push(hTailPivot);

    const tipAnchor = new THREE.Object3D();
    tipAnchor.position.set(side * 5.45, -0.02, 2.1);
    host.wingsAndTailGroup.add(tipAnchor);
    if (side > 0) host.rightWingtipAnchor = tipAnchor;
    else host.leftWingtipAnchor = tipAnchor;
  }

  // Serrated Titanium Vectoring Exhaust Nozzle + Giant Blue-Violet Mach Diamond Afterburner!
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.56, 1.35, 18), host.titaniumDarkMat);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.set(0, 0.02, 7.65);
  host.wingsAndTailGroup.add(nozzle);

  const glowCore = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 18),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
  );
  glowCore.position.set(0, 0.02, 8.28);
  host.wingsAndTailGroup.add(glowCore);

  const fighterPlume = createAfterburnerPlume(0.56, 6.2, 0x60a5fa, 0xa855f7);
  fighterPlume.position.set(0, 0.02, 8.32);
  host.wingsAndTailGroup.add(fighterPlume);
  host.afterburnerPlumes.push(fighterPlume);

  host._buildStandardLandingGear({ noseZ: -5.2, mainX: 1.55, mainZ: 1.6, bogieRows: 1, gearScale: 0.45 });

  host.beaconTopPosition = new THREE.Vector3(0, 0.92, 0.8);
  host.beaconBottomPosition = new THREE.Vector3(0, -0.88, 0.5);
  host.strobeTailPosition = new THREE.Vector3(0, 0.45, 7.75);
}
