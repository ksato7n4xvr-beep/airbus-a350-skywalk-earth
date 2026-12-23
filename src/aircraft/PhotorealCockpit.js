import * as THREE from 'three';

// Museum-Grade Photorealistic 3D Airbus A350-900 XWB Flight Deck
// Anchored at z = -29.2m on the Airbus A350 airframe; Captain's eye point is local (-0.54, 1.05, 0.0).
// Features sculpted curved windshield arch, stitched leather glareshield brow, 3D knurled FCU knobs,
// 6-display symmetrical XWB glass cockpit with chamfered metallic bezels, backlit overhead & RMP/FMS pedestal,
// notched aluminum thrust quadrant, and Lathe/Tube-sculpted animated Airbus Captain Side-Stick.

export class PhotorealCockpit {
  constructor(avionics) {
    this.avionics = avionics;
    this.group = new THREE.Group();
    this.group.position.set(0, 0, -29.2);

    this.captainSidestick = null;
    this.thrustLeverPivot = null;
    this.flapLeverPivot = null;

    this._initMaterials();
    this._buildCockpitShellAndWindshield();
    this._buildMipAndGlareshield();
    this._buildPedestalAndControls();
    this._buildPilotSeatsAndFootwell();
  }

  _createLeatherTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#171e28';
    ctx.fillRect(0, 0, 512, 256);

    // Fine pebble leather grain
    for (let i = 0; i < 6500; i++) {
      const shade = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.08)';
      ctx.fillStyle = shade;
      ctx.fillRect(Math.random() * 512, Math.random() * 256, 2, 2);
    }

    // Subtle double top-stitching along front edge of glareshield brow
    ctx.strokeStyle = 'rgba(148, 175, 205, 0.42)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(0, 224);
    ctx.lineTo(512, 224);
    ctx.moveTo(0, 234);
    ctx.lineTo(512, 234);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(3, 1);
    return tex;
  }

  _createBrushedSlateTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Authentic Airbus RAL 5014 Blue-Grey Anodized Panel
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#273546');
    grad.addColorStop(1, '#1c2634');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Brushed horizontal micro-streaks
    for (let y = 0; y < 512; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.016)' : 'rgba(0,0,0,0.02)';
      ctx.fillRect(0, y, 512, 1);
    }

    // Panel seam lines & recessed Torx screw fasteners
    ctx.strokeStyle = 'rgba(12, 18, 26, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, 496, 496);

    ctx.fillStyle = '#0f1722';
    for (const [sx, sy] of [
      [22, 22],
      [490, 22],
      [22, 490],
      [490, 490],
      [256, 22],
      [256, 490],
    ]) {
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createHeatedWindshieldTexture(isFrontPane = true) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 1024, 1024);

    // 1. Subtle Airbus ITO Anti-Ice Dichroic Laminated Glass Sheen (crystal-clear center, cool cyan/gold edge tint)
    const edgeTint = ctx.createRadialGradient(512, 540, 210, 512, 512, 720);
    edgeTint.addColorStop(0.0, 'rgba(190, 235, 255, 0.035)');
    edgeTint.addColorStop(0.68, 'rgba(125, 211, 252, 0.075)');
    edgeTint.addColorStop(0.9, 'rgba(251, 191, 36, 0.14)'); // gold ITO anti-ice coating near perimeter
    edgeTint.addColorStop(1.0, 'rgba(15, 23, 42, 0.42)');
    ctx.fillStyle = edgeTint;
    ctx.fillRect(0, 0, 1024, 1024);

    // 2. Top Tinted Sun-Glare Gradient Band across upper 14% of cockpit windshield
    const topVisorGrad = ctx.createLinearGradient(0, 0, 0, 185);
    topVisorGrad.addColorStop(0, 'rgba(8, 28, 56, 0.42)');
    topVisorGrad.addColorStop(0.6, 'rgba(14, 65, 115, 0.16)');
    topVisorGrad.addColorStop(1, 'rgba(14, 65, 115, 0.0)');
    ctx.fillStyle = topVisorGrad;
    ctx.fillRect(0, 0, 1024, 185);

    // 3. Soft Diagonal Aviation Glass Specular Glint Bands (simulates thick 5-ply laminated glass internal reflection)
    ctx.save();
    ctx.translate(512, 512);
    ctx.rotate(-0.52);
    const glintA = ctx.createLinearGradient(0, -480, 0, 480);
    glintA.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    glintA.addColorStop(0.24, 'rgba(224,244,255,0.075)');
    glintA.addColorStop(0.3, 'rgba(255,255,255,0.015)');
    glintA.addColorStop(0.68, 'rgba(255,248,225,0.055)');
    glintA.addColorStop(0.76, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = glintA;
    ctx.fillRect(-750, -750, 1500, 1500);
    ctx.restore();

    // 4. Faint Wiper Sweep Arc Trace & Subtle High-Altitude Micro Condensation Beads near outer corners (front panes)
    if (isFrontPane) {
      ctx.strokeStyle = 'rgba(226, 242, 255, 0.13)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(512, 1040, 770, Math.PI * 1.16, Math.PI * 1.84);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(226, 242, 255, 0.06)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(512, 1040, 460, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
    }

    // 5. Copper-Gold ITO Electrical Window Heat Busbar Strip & Temperature Sensor Probe inside rubber gasket
    ctx.strokeStyle = 'rgba(217, 164, 65, 0.58)';
    ctx.lineWidth = 5;
    ctx.strokeRect(38, 38, 948, 948);

    ctx.strokeStyle = 'rgba(148, 210, 255, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(48, 48, 928, 928);

    // Heating sensor element in upper corner
    ctx.strokeStyle = 'rgba(226, 182, 84, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(40, 118);
    ctx.lineTo(106, 118);
    ctx.lineTo(122, 134);
    ctx.stroke();
    ctx.fillStyle = 'rgba(217, 164, 65, 0.75)';
    ctx.beginPath();
    ctx.arc(124, 136, 5, 0, Math.PI * 2);
    ctx.fill();

    // 6. Molded Black EPDM Rubber Pressure Gasket Perimeter + Bolted Retainer Clamp Screws!
    ctx.strokeStyle = 'rgba(15, 21, 30, 0.96)';
    ctx.lineWidth = 34;
    ctx.strokeRect(17, 17, 990, 990);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
    for (let s = 56; s <= 968; s += 76) {
      for (const [bx, by] of [
        [s, 16],
        [s, 1008],
        [16, s],
        [1008, s],
      ]) {
        ctx.beginPath();
        ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Authentic Aviation Heated Glass Technical Stencil in lower corner
    ctx.fillStyle = 'rgba(203, 225, 245, 0.48)';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('PPG AEROSPACE • HEATED 5-PLY LAMINATED • W/H ANTI-ICE ON', 64, 964);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  _createCurvedGlassGeometry(pBL, pBR, pTR, pTL, segsU = 8, segsV = 8, outwardBulge = 0.022) {
    const positions = [];
    const uvs = [];
    const indices = [];

    // Compute approximate outward normal from quad diagonals
    const diag1 = new THREE.Vector3().subVectors(pTR, pBL);
    const diag2 = new THREE.Vector3().subVectors(pTL, pBR);
    const normal = new THREE.Vector3().crossVectors(diag1, diag2).normalize();
    // Ensure normal points outward (away from cockpit center (0, 1.1, 0))
    const centerApprox = new THREE.Vector3().add(pBL).add(pBR).add(pTR).add(pTL).multiplyScalar(0.25);
    const fromCockpit = new THREE.Vector3(centerApprox.x, centerApprox.y - 1.0, centerApprox.z);
    if (normal.dot(fromCockpit) < 0) normal.negate();

    const rowBottom = new THREE.Vector3();
    const rowTop = new THREE.Vector3();
    const pt = new THREE.Vector3();

    for (let iv = 0; iv <= segsV; iv++) {
      const v = iv / segsV;
      for (let iu = 0; iu <= segsU; iu++) {
        const u = iu / segsU;
        rowBottom.lerpVectors(pBL, pBR, u);
        rowTop.lerpVectors(pTL, pTR, u);
        pt.lerpVectors(rowBottom, rowTop, v);

        // Smooth pillowed aerodynamic curvature across laminated pane so HDR sky reflections glide naturally
        const pillow = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * outwardBulge;
        pt.addScaledVector(normal, pillow);

        positions.push(pt.x, pt.y, pt.z);
        uvs.push(u, v);
      }
    }

    const stride = segsU + 1;
    for (let iv = 0; iv < segsV; iv++) {
      for (let iu = 0; iu < segsU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = (iv + 1) * stride + iu;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  }

  _initMaterials() {
    const slateTex = this._createBrushedSlateTexture();
    const leatherTex = this._createLeatherTexture();

    this.slatePanelMat = new THREE.MeshStandardMaterial({
      map: slateTex,
      roughness: 0.56,
      metalness: 0.24,
      emissive: new THREE.Color(0x0c1522),
    });

    this.leatherBrowMat = new THREE.MeshStandardMaterial({
      map: leatherTex,
      roughness: 0.68,
      metalness: 0.06,
      emissive: new THREE.Color(0x070b12),
    });

    this.darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x121923,
      roughness: 0.5,
      metalness: 0.28,
      emissive: new THREE.Color(0x060a10),
    });

    this.bezelMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1a2330,
      roughness: 0.34,
      metalness: 0.62,
      emissive: new THREE.Color(0x080d14),
    });

    this.brushedAlumMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.26,
      metalness: 0.86,
    });

    this.rubberMat = new THREE.MeshStandardMaterial({
      color: 0x151920,
      roughness: 0.88,
      metalness: 0.04,
    });

    this.frontWindshieldGlassMat = new THREE.MeshPhysicalMaterial({
      map: this._createHeatedWindshieldTexture(true),
      transparent: true,
      opacity: 0.96,
      roughness: 0.035,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.sideWindshieldGlassMat = new THREE.MeshPhysicalMaterial({
      map: this._createHeatedWindshieldTexture(false),
      transparent: true,
      opacity: 0.95,
      roughness: 0.04,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.8,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.sunVisorAcrylicMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b2540,
      transparent: true,
      opacity: 0.48,
      roughness: 0.08,
      clearcoat: 1.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  _buildCockpitShellAndWindshield() {
    const g = this.group;

    // Curved cockpit floor & rear bulkhead door wall
    const floor = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.14, 3.9), this.darkTrimMat);
    floor.position.set(0, -0.38, 0.2);
    g.add(floor);

    const rearBulkhead = new THREE.Mesh(new THREE.BoxGeometry(3.9, 2.55, 0.16), this.slatePanelMat);
    rearBulkhead.position.set(0, 0.88, 1.9);
    g.add(rearBulkhead);

    // Curved Upper Cockpit Crown Liner (extends forward past z = -1.88m with zero sky gaps above windshield!)
    const crownGeo = new THREE.CylinderGeometry(1.88, 2.12, 3.96, 32, 1, true, -Math.PI * 0.46, Math.PI * 0.92);
    crownGeo.rotateZ(Math.PI / 2);
    crownGeo.rotateY(Math.PI / 2);
    const crownMat = this.slatePanelMat.clone();
    crownMat.side = THREE.BackSide;
    const crown = new THREE.Mesh(crownGeo, crownMat);
    crown.position.set(0, 0.16, 0.08);
    g.add(crown);

    // Front Windshield Upper Sun-Visor Header Bulkhead & Side Window Upper Headers (completely seals upper glass perimeter)
    const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.46, 0.58), this.darkTrimMat);
    frontHeader.position.set(0, 1.82, -1.42);
    frontHeader.rotation.x = 0.34;
    g.add(frontHeader);

    for (const side of [-1, 1]) {
      const sideHeader = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 1.65), this.darkTrimMat);
      sideHeader.position.set(side * 1.56, 1.72, -0.84);
      sideHeader.rotation.z = side * 0.22;
      g.add(sideHeader);
    }

    // Angled Backlit Airbus Overhead Systems Panel (parented to housing & tilted -0.28 rad so bottom face aims directly at Captain!)
    const overheadHousing = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.12, 1.44), this.darkTrimMat);
    overheadHousing.position.set(0, 1.68, -0.34);
    overheadHousing.rotation.x = -0.28;

    const overheadGeo = new THREE.PlaneGeometry(1.36, 1.38);
    const uvAttr = overheadGeo.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setY(i, 0.5 + uvAttr.getY(i) * 0.5); // top half of 1024x1024 atlas
    }
    const overheadMat = new THREE.MeshBasicMaterial({
      map: this.avionics.panelsTexture,
      side: THREE.DoubleSide,
    });
    const overheadMesh = new THREE.Mesh(overheadGeo, overheadMat);
    overheadMesh.position.set(0, -0.063, 0);
    overheadMesh.rotation.x = Math.PI / 2;
    overheadHousing.add(overheadMesh);
    g.add(overheadHousing);

    // Curved Lower Sidewalls, Aft Upper Circuit-Breaker Sidewalls & Window Sills (Port & Starboard)
    for (const side of [-1, 1]) {
      const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.08, 3.5), this.slatePanelMat);
      lowerWall.position.set(side * 1.72, 0.16, 0.12);
      lowerWall.rotation.z = -side * 0.08;
      g.add(lowerWall);

      // Enclosed Aft Upper Sidewall behind side window aftPillar (z = -0.48 .. +1.90)
      const aftUpperWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.12, 2.38), this.slatePanelMat);
      aftUpperWall.position.set(side * 1.62, 1.22, 0.7);
      aftUpperWall.rotation.z = side * 0.18;
      g.add(aftUpperWall);

      // Padded leather window sill armrest
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 2.2), this.leatherBrowMat);
      sill.position.set(side * 1.62, 0.72, -0.25);
      g.add(sill);
    }

    // Wraparound 6-Panel Airbus A350 Windshield Mullions + Heated Laminated Glass Panes + Sun Visors!
    const centerPost = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.98, 0.085), this.darkTrimMat);
    centerPost.position.set(0, 1.25, -1.46);
    centerPost.rotation.x = 0.55;
    g.add(centerPost);

    // Standby Magnetic Compass Pod mounted on Center Post
    const compassPod = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.075, 18), this.bezelMetalMat);
    compassPod.position.set(0, 1.44, -1.31);
    const compassWindow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.068, 0.032),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    compassWindow.position.set(0, 1.44, -1.26);
    g.add(compassPod, compassWindow);

    // Curved Upper Windshield Arch Bar connecting pillars cleanly across top of glass
    const topArchLeft = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.09, 0.12), this.darkTrimMat);
    topArchLeft.position.set(-0.52, 1.62, -1.18);
    topArchLeft.rotation.y = 0.18;
    const topArchRight = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.09, 0.12), this.darkTrimMat);
    topArchRight.position.set(0.52, 1.62, -1.18);
    topArchRight.rotation.y = -0.18;
    g.add(topArchLeft, topArchRight);

    // Left & Right Main Front Pillars + Side Window Pillars + Heated Laminated Cockpit Glass Panes!
    for (const side of [-1, 1]) {
      const mainPillar = new THREE.Mesh(new THREE.BoxGeometry(0.082, 1.08, 0.1), this.darkTrimMat);
      mainPillar.position.set(side * 1.02, 1.24, -1.28);
      mainPillar.rotation.x = 0.5;
      mainPillar.rotation.y = -side * 0.26;
      g.add(mainPillar);

      // Ergonomic Crew Grab Handle on Front Pillar
      const grabHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.34, 12), this.rubberMat);
      grabHandle.position.set(side * 0.96, 1.22, -1.21);
      grabHandle.rotation.x = 0.5;
      grabHandle.rotation.y = -side * 0.26;
      g.add(grabHandle);

      // Side Cockpit Window Aft Pillar
      const aftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.08, 0.12), this.darkTrimMat);
      aftPillar.position.set(side * 1.64, 1.22, -0.52);
      aftPillar.rotation.z = side * 0.18;
      g.add(aftPillar);

      // 1. REAL CURVED 5-PLY LAMINATED HEATED FRONT WINDSHIELD GLASS PANE (Captain & First Officer)
      const fInBot = new THREE.Vector3(side * 0.028, 0.805, -1.705);
      const fOutBot = new THREE.Vector3(side * 1.055, 0.79, -1.52);
      const fOutTop = new THREE.Vector3(side * 0.975, 1.625, -1.055);
      const fInTop = new THREE.Vector3(side * 0.028, 1.635, -1.215);
      const frontGlassGeo =
        side < 0
          ? this._createCurvedGlassGeometry(fOutBot, fInBot, fInTop, fOutTop, 8, 8, 0.02)
          : this._createCurvedGlassGeometry(fInBot, fOutBot, fOutTop, fInTop, 8, 8, 0.02);
      const frontGlassPane = new THREE.Mesh(frontGlassGeo, this.frontWindshieldGlassMat);
      frontGlassPane.renderOrder = 3;
      g.add(frontGlassPane);

      // Stowed Translucent Smoked-Acrylic Pull-Down Sun-Visor Strip along upper windshield!
      const visorBotIn = fInTop.clone().lerp(fInBot, 0.13);
      const visorBotOut = fOutTop.clone().lerp(fOutBot, 0.13);
      const visorGeo =
        side < 0
          ? this._createCurvedGlassGeometry(visorBotOut, visorBotIn, fInTop, fOutTop, 4, 2, 0.004)
          : this._createCurvedGlassGeometry(visorBotIn, visorBotOut, fOutTop, fInTop, 4, 2, 0.004);
      const sunVisor = new THREE.Mesh(visorGeo, this.sunVisorAcrylicMat);
      sunVisor.position.z += 0.015;
      sunVisor.renderOrder = 4;
      g.add(sunVisor);

      // 2. REAL CURVED SLIDING SIDE COCKPIT WINDOW GLASS PANE + AIRBUS SLIDING WINDOW LOCK HANDLE
      const sFwdBot = new THREE.Vector3(side * 1.065, 0.755, -1.51);
      const sAftBot = new THREE.Vector3(side * 1.675, 0.74, -0.53);
      const sAftTop = new THREE.Vector3(side * 1.515, 1.655, -0.53);
      const sFwdTop = new THREE.Vector3(side * 0.985, 1.625, -1.055);
      const sideGlassGeo =
        side < 0
          ? this._createCurvedGlassGeometry(sAftBot, sFwdBot, sFwdTop, sAftTop, 6, 6, 0.016)
          : this._createCurvedGlassGeometry(sFwdBot, sAftBot, sAftTop, sFwdTop, 6, 6, 0.016);
      const sideGlassPane = new THREE.Mesh(sideGlassGeo, this.sideWindshieldGlassMat);
      sideGlassPane.renderOrder = 3;
      g.add(sideGlassPane);

      // Airbus Sliding Cockpit Window Mechanical Latch Lever & Red Release Trigger on Window Sill
      const latchBase = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.09, 0.055), this.bezelMetalMat);
      latchBase.position.set(side * 1.32, 0.81, -1.04);
      const latchLever = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.11, 12), this.brushedAlumMat);
      latchLever.position.set(side * 1.3, 0.87, -1.04);
      latchLever.rotation.z = side * 0.22;
      const latchRedBtn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.009, 0.009, 0.012, 10),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      latchRedBtn.position.set(side * 1.288, 0.925, -1.04);
      g.add(latchBase, latchLever, latchRedBtn);

      // Windshield Anti-Fog Defogger Air Nozzle Grille along base of front glass
      const defogVent = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.012, 0.045), this.bezelMetalMat);
      defogVent.position.set(side * 0.52, 0.808, -1.56);
      defogVent.rotation.y = -side * 0.18;
      g.add(defogVent);

      // Parked Exterior Twin-Arm Windshield Wiper Blade peeking cleanly above forward glareshield coaming
      const wiperBlade = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.02, 0.022), this.darkTrimMat);
      wiperBlade.position.set(side * 0.46, 0.905, -1.56);
      wiperBlade.rotation.z = -side * 0.065;
      const wiperArm = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.014, 0.018), this.bezelMetalMat);
      wiperArm.position.set(side * 0.24, 0.875, -1.55);
      wiperArm.rotation.z = side * 0.11;
      g.add(wiperBlade, wiperArm);
    }

    // Deep Forward Coaming Shelf between glareshield and base of windshield
    const coamingShelf = new THREE.Mesh(new THREE.BoxGeometry(3.18, 0.05, 0.58), this.leatherBrowMat);
    coamingShelf.position.set(0, 0.79, -1.42);
    coamingShelf.rotation.x = 0.05;
    g.add(coamingShelf);
  }

  _createDisplayModule(width, height, texture) {
    const mod = new THREE.Group();

    // Chamfered dark-anodized metallic display bezel
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.036, height + 0.036, 0.026), this.bezelMetalMat);
    bezel.position.z = -0.012;
    mod.add(bezel);

    // Bright anti-reflective active matrix LCD screen
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: texture })
    );
    screen.position.z = 0.002;
    mod.add(screen);

    return mod;
  }

  _buildMipAndGlareshield() {
    const g = this.group;

    // Main Instrument Panel (MIP) Brushed Blue-Slate Backdrop
    const mainMip = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.72, 0.36), this.slatePanelMat);
    mainMip.position.set(0, 0.38, -1.16);
    mainMip.rotation.x = -0.14;
    g.add(mainMip);

    // Sculpted Stitched-Leather Glareshield Brow Hood (sits cleanly atop FCU at z = -0.97 without clipping top digits!)
    const browShape = new THREE.Shape();
    browShape.moveTo(-1.58, 0);
    browShape.lineTo(1.58, 0);
    browShape.quadraticCurveTo(1.62, 0.05, 1.54, 0.076);
    browShape.lineTo(-1.54, 0.076);
    browShape.quadraticCurveTo(-1.62, 0.05, -1.58, 0);

    const browGeo = new THREE.ExtrudeGeometry(browShape, {
      depth: 0.3,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.016,
      bevelSegments: 5,
    });
    const glareshieldBrow = new THREE.Mesh(browGeo, this.leatherBrowMat);
    glareshieldBrow.position.set(0, 0.815, -1.29);
    g.add(glareshieldBrow);

    // Sloped Illuminated FCU (Flight Control Unit) Faceplate + Tactile 3D Knurled Rotary Knobs!
    const fcuGroup = new THREE.Group();
    fcuGroup.position.set(0, 0.742, -0.935);
    fcuGroup.rotation.x = -0.25;

    const fcuFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.42, 0.145),
      new THREE.MeshBasicMaterial({ map: this.avionics.fcuTexture })
    );
    fcuGroup.add(fcuFace);

    // Protruding Knurled Aluminum FCU Selector Knobs (BARO, SPD, HDG, ALT, V/S)
    for (const kx of [-0.58, -0.34, -0.11, 0.14, 0.39]) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.028, 18), this.brushedAlumMat);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(kx, -0.018, 0.015);
      fcuGroup.add(knob);
    }
    g.add(fcuGroup);

    // ================= 6-DISPLAY AIRBUS A350 SYMMETRICAL GLASS COCKPIT =================
    // 1. Captain Outer OIS / EFB Tablet Display (angled on left window console!)
    const captOis = this._createDisplayModule(0.34, 0.23, this.avionics.ifeTexture);
    captOis.position.set(-1.14, 0.56, -0.92);
    captOis.rotation.set(-0.16, 0.42, 0.04);
    g.add(captOis);

    // 2. Captain Wide Symmetrical PFD + ND Pair (centered directly ahead of Captain at x = -0.55)
    const captPfdNd = this._createDisplayModule(0.76, 0.38, this.avionics.pfdNdTexture);
    captPfdNd.position.set(-0.55, 0.45, -0.95);
    captPfdNd.rotation.x = -0.14;
    g.add(captPfdNd);

    // 3. Center ECAM / Engine & Systems Display
    const centerEcam = this._createDisplayModule(0.38, 0.38, this.avionics.ecamTexture);
    centerEcam.position.set(0.06, 0.45, -0.95);
    centerEcam.rotation.x = -0.14;
    g.add(centerEcam);

    // 4. Landing Gear Lever Module (between Center ECAM and FO ND)
    const gearHandleStem = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.08), this.brushedAlumMat);
    gearHandleStem.position.set(0.28, 0.35, -0.92);
    const gearWheelKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.018, 16), this.rubberMat);
    gearWheelKnob.rotation.z = Math.PI / 2;
    gearWheelKnob.position.set(0.28, 0.35, -0.88);
    g.add(gearHandleStem, gearWheelKnob);

    // 5. First Officer Wide Symmetrical ND + PFD Pair (Right side)
    const foPfdNd = this._createDisplayModule(0.76, 0.38, this.avionics.pfdNdTexture);
    foPfdNd.position.set(0.68, 0.45, -0.95);
    foPfdNd.rotation.x = -0.14;
    g.add(foPfdNd);

    // Pull-Out Airbus Captain Tray Table / Keyboard Desk below PFD (iconic Airbus flight deck hallmark!)
    const trayFrame = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.026, 0.28), this.slatePanelMat);
    trayFrame.position.set(-0.55, 0.17, -0.74);
    const trayPad = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.008, 0.22), this.leatherBrowMat);
    trayPad.position.set(-0.55, 0.186, -0.74);
    g.add(trayFrame, trayPad);
  }

  _buildPedestalAndControls() {
    const g = this.group;

    // Center Pedestal Console Housing
    const pedBase = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.58, 1.44), this.darkTrimMat);
    pedBase.position.set(0.04, -0.04, -0.22);
    g.add(pedBase);

    // Aft Backlit Avionics Pedestal Panel (RMP 1 & 2, ECAM Keys & ATC/TCAS — natural 1:1 proportions clear of thrust levers!)
    const pedTopGeo = new THREE.PlaneGeometry(0.56, 0.58);
    const pUv = pedTopGeo.attributes.uv;
    for (let i = 0; i < pUv.count; i++) {
      pUv.setY(i, pUv.getY(i) * 0.5); // bottom half of 1024x1024 atlas
    }
    const pedTop = new THREE.Mesh(pedTopGeo, new THREE.MeshBasicMaterial({ map: this.avionics.panelsTexture }));
    pedTop.rotation.x = -Math.PI / 2 + 0.04;
    pedTop.position.set(0.04, 0.262, 0.13);
    g.add(pedTop);

    // Dedicated Airbus A350 Touch FMS / Flight-Plan Lower MFD Display angled at forward pedestal
    const lowerMfd = this._createDisplayModule(0.32, 0.24, this.avionics.fmsTexture);
    lowerMfd.position.set(0.04, 0.29, -0.82);
    lowerMfd.rotation.x = -0.88;
    g.add(lowerMfd);

    // Sculpted Brushed-Aluminum Airbus Thrust Quadrant Gate + Animated Twin Thrust Levers (mounted on forward pedestal deck!)
    const gateBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.28), this.bezelMetalMat);
    gateBase.position.set(0.04, 0.275, -0.44);
    g.add(gateBase);

    this.thrustLeverPivot = new THREE.Group();
    this.thrustLeverPivot.position.set(0.04, 0.285, -0.44);
    for (const lx of [-0.052, 0.052]) {
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.19, 0.032), this.brushedAlumMat);
      stalk.position.set(lx, 0.095, 0);

      // Reverse thrust latch finger lever behind main stalk
      const revLatch = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.11, 0.014), this.darkTrimMat);
      revLatch.position.set(lx, 0.11, 0.024);

      // Ergonomic Airbus cylindrical throttle grip + autothrust instinctive disconnect pushbutton
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.088, 18), this.leatherBrowMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(lx, 0.19, 0);

      const athrDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.01, 0.012, 12),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      athrDisc.rotation.z = Math.PI / 2;
      athrDisc.position.set(lx + (lx < 0 ? -0.046 : 0.046), 0.19, 0);

      this.thrustLeverPivot.add(stalk, revLatch, grip, athrDisc);
    }
    g.add(this.thrustLeverPivot);

    // Articulated Flap Selector Lever beside thrust quadrant
    this.flapLeverPivot = new THREE.Group();
    this.flapLeverPivot.position.set(0.23, 0.268, -0.44);
    const flapStalk = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.11, 0.02), this.brushedAlumMat);
    flapStalk.position.y = 0.055;
    const flapKnob = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.026, 0.034), this.slatePanelMat);
    flapKnob.position.y = 0.11;
    this.flapLeverPivot.add(flapStalk, flapKnob);
    g.add(this.flapLeverPivot);

    // ================= CAPTAIN'S LEFT SIDE CONSOLE & SCULPTED AIRBUS SIDE-STICK =================
    const leftConsole = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.68, 1.58), this.slatePanelMat);
    leftConsole.position.set(-1.04, 0.16, -0.44);
    g.add(leftConsole);

    // Padded Leather Captain Wrist-Rest Cushion behind side-stick
    const wristRest = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.065, 0.36), this.leatherBrowMat);
    wristRest.position.set(-0.9, 0.52, -0.42);
    g.add(wristRest);

    // Sculpted Ergonomic Airbus Captain Side-Stick (positioned in lower-left view at x = -0.88, y = 0.52, z = -0.74)
    this.captainSidestick = new THREE.Group();
    this.captainSidestick.position.set(-0.88, 0.51, -0.74);

    // Ribbed Accordion Rubber Bellows Boot (LatheGeometry!)
    const bootPts = [
      new THREE.Vector2(0.072, 0.0),
      new THREE.Vector2(0.056, 0.018),
      new THREE.Vector2(0.065, 0.032),
      new THREE.Vector2(0.048, 0.048),
      new THREE.Vector2(0.056, 0.062),
      new THREE.Vector2(0.034, 0.078),
    ];
    const bootMesh = new THREE.Mesh(new THREE.LatheGeometry(bootPts, 20), this.rubberMat);
    this.captainSidestick.add(bootMesh);

    // Curved Sculpted Pistol Grip (TubeGeometry along smooth 3D Bezier curve!)
    const gripCurve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(0, 0.07, 0),
      new THREE.Vector3(0.008, 0.13, -0.015),
      new THREE.Vector3(0.014, 0.19, -0.038),
      new THREE.Vector3(0.01, 0.245, -0.025)
    );
    const gripMesh = new THREE.Mesh(new THREE.TubeGeometry(gripCurve, 16, 0.027, 16, false), this.leatherBrowMat);
    this.captainSidestick.add(gripMesh);

    // Sculpted Top Head Cap + Red Autopilot Instinctive Disconnect Thumb Button + Grey PTT Trigger
    const headCap = new THREE.Mesh(new THREE.SphereGeometry(0.031, 16, 12), this.darkTrimMat);
    headCap.scale.set(1.05, 0.72, 1.25);
    headCap.position.set(0.01, 0.248, -0.026);

    const redApButton = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.016, 14),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    redApButton.rotation.z = -Math.PI * 0.35;
    redApButton.position.set(0.034, 0.236, -0.024);

    const blackHatSwitch = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.016, 8), this.bezelMetalMat);
    blackHatSwitch.position.set(0.006, 0.268, -0.024);

    this.captainSidestick.add(headCap, redApButton, blackHatSwitch);
    g.add(this.captainSidestick);
  }

  _buildPilotSeatsAndFootwell() {
    const g = this.group;

    // Twin Airbus Metallic Rudder Pedals in Captain's Footwell
    for (const px of [-0.67, -0.43]) {
      const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.03), this.brushedAlumMat);
      pedal.position.set(px, -0.22, -1.02);
      pedal.rotation.x = -0.45;
      g.add(pedal);
    }

    // Contoured Airbus Pilot & First Officer Seats (with cozy warm sheepskin cushion inlay!)
    const sheepskinMat = new THREE.MeshStandardMaterial({
      color: 0xc2b59b,
      roughness: 0.95,
      emissive: new THREE.Color(0x14110c),
    });

    for (const sx of [-0.54, 0.58]) {
      const shell = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.92, 0.14), this.slatePanelMat);
      shell.position.set(sx, 0.48, 0.38);

      const fleeceInlay = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.78, 0.05), sheepskinMat);
      fleeceInlay.position.set(sx, 0.48, 0.3);

      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.12), this.leatherBrowMat);
      headrest.position.set(sx, 1.04, 0.36);

      g.add(shell, fleeceInlay, headrest);
    }
  }

  update(state) {
    if (this.captainSidestick) {
      this.captainSidestick.rotation.x = state.pitchInput * 0.28;
      this.captainSidestick.rotation.z = -state.rollInput * 0.28;
    }
    if (this.thrustLeverPivot) {
      this.thrustLeverPivot.rotation.x = -0.34 + state.throttle * 0.72;
    }
    if (this.flapLeverPivot) {
      this.flapLeverPivot.rotation.x = -0.22 + (state.flapsIndex || 0) * 0.14;
    }
  }
}
