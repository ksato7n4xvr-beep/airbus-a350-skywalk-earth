import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Photorealistic 3D Airbus A350-900 XWB Widebody Passenger Cabin
// Centered around local (0, 0, 0) = Window Passenger Eye Point!
// Local +X = Out the Panoramic Window (mirrored seamlessly via scale.x = -1 for Port Seat 6A with DoubleSide & unmirrored IFE screens)
// Local -Z = Forward toward Aircraft Nose
// Features:
// - Continuous ExtrudeGeometry sculpted sidewall with 8 smooth welded-normal rounded-stadium window cutouts (0.55m Airbus pitch)
// - Visible recessed EPDM dark rubber inner gaskets, shade lip, breather hole & illuminated electrochromic dimmer button
// - Forward & aft cabin bulkheads, gull-wing XWB overhead stowage bins, PSU reading lamps & sunset/cyan LED mood-lighting coves
// - Woven herringbone contoured seats with winged leather headrests, piano-black 13.3" HD live-satellite IFE touchscreens & tray tables

export class PhotorealCabin {
  constructor(avionics) {
    this.avionics = avionics;
    this.group = new THREE.Group();
    this.ifeScreens = [];

    this._initMaterials();
    this._buildSculptedWindowSidewall();
    this._buildCeilingBinsAndMoodLighting();
    this._buildFloorAndAisle();
    this._buildCabinSeatRows();
  }

  _createRoundedStadiumPath(cx, cy, width, height, radius, segments = 36) {
    // Creates a smooth rounded-rectangle / stadium path (CCW or CW) for Airbus A350 panoramic window cutouts & gaskets
    const r = Math.min(radius, width * 0.49, height * 0.49);
    const hw = width * 0.5 - r;
    const hh = height * 0.5 - r;

    const path = new THREE.Path();
    const cornerSegs = Math.max(6, Math.floor(segments / 4));
    const corners = [
      { x: cx + hw, y: cy + hh, start: 0 },
      { x: cx - hw, y: cy + hh, start: Math.PI * 0.5 },
      { x: cx - hw, y: cy - hh, start: Math.PI },
      { x: cx + hw, y: cy - hh, start: Math.PI * 1.5 },
    ];

    let first = true;
    for (const c of corners) {
      for (let i = 0; i <= cornerSegs; i++) {
        const ang = c.start + (i / cornerSegs) * (Math.PI * 0.5);
        const px = c.x + Math.cos(ang) * r;
        const py = c.y + Math.sin(ang) * r;
        if (first) {
          path.moveTo(px, py);
          first = false;
        } else {
          path.lineTo(px, py);
        }
      }
    }
    path.closePath();
    return path;
  }

  _createCabinWallTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Warm satin pearl Airbus XWB composite sidewall tone
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#eef1f6');
    grad.addColorStop(0.5, '#e7ecf3');
    grad.addColorStop(1, '#d8dfe9');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle acoustic micro-grain texture
    for (let i = 0; i < 8000; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(30,45,65,0.025)';
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }

    // Subtle vertical panel moulding hairlines every 256px
    ctx.strokeStyle = 'rgba(120, 136, 158, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(256, 0);
    ctx.lineTo(256, 512);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    return tex;
  }

  _createWovenFabricTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // Deep tailored Airbus executive navy-teal herringbone weave
    ctx.fillStyle = '#14243b';
    ctx.fillRect(0, 0, 256, 256);

    for (let y = 0; y < 256; y += 4) {
      for (let x = 0; x < 256; x += 4) {
        const diag = ((x + y) / 4) % 2 === 0;
        ctx.fillStyle = diag ? 'rgba(120, 175, 235, 0.08)' : 'rgba(5, 10, 20, 0.16)';
        ctx.fillRect(x, y, 3, 2);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    return tex;
  }

  _createPsuStripTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 192;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#dde3ec';
    ctx.fillRect(0, 0, 1024, 192);

    // Repeat 4 seat rows of Passenger Service Units (Reading lamps + Air nozzles + Glowing Seatbelt Sign)
    for (let r = 0; r < 4; r++) {
      const ox = 56 + r * 248;
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(ox, 20, 210, 152);

      // 3 warm LED reading light spots
      for (let l = 0; l < 3; l++) {
        const lx = ox + 38 + l * 46;
        ctx.fillStyle = '#2d3748';
        ctx.beginPath();
        ctx.arc(lx, 64, 15, 0, Math.PI * 2);
        ctx.fill();

        const g = ctx.createRadialGradient(lx, 64, 2, lx, 64, 13);
        g.addColorStop(0, '#fffbeb');
        g.addColorStop(0.7, '#fde68a');
        g.addColorStop(1, '#78350f');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(lx, 64, 11, 0, Math.PI * 2);
        ctx.fill();

        // Air vent nozzle ring below
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(lx, 122, 11, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Illuminated Fasten Seat Belt cyan/amber indicator badge
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(ox + 162, 48, 36, 94);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('💺', ox + 170, 86);
      ctx.fillStyle = '#2eff7b';
      ctx.fillRect(ox + 168, 114, 24, 6);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _initMaterials() {
    this.wallPearlMat = new THREE.MeshStandardMaterial({
      map: this._createCabinWallTexture(),
      roughness: 0.48,
      metalness: 0.04,
      emissive: new THREE.Color(0x201d1a),
      side: THREE.DoubleSide,
    });

    this.windowRevealMat = new THREE.MeshStandardMaterial({
      color: 0xf1f4f9,
      roughness: 0.36,
      metalness: 0.05,
      emissive: new THREE.Color(0x26211c),
      side: THREE.DoubleSide,
    });

    this.gasketRubberMat = new THREE.MeshStandardMaterial({
      color: 0x181e27,
      roughness: 0.82,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });

    this.seatFabricMat = new THREE.MeshStandardMaterial({
      map: this._createWovenFabricTexture(),
      roughness: 0.78,
      metalness: 0.04,
      emissive: new THREE.Color(0x09111f),
    });

    this.headrestLeatherMat = new THREE.MeshStandardMaterial({
      color: 0x1c2b42,
      roughness: 0.52,
      metalness: 0.08,
      emissive: new THREE.Color(0x070d17),
    });

    this.seatShellBackMat = new THREE.MeshStandardMaterial({
      color: 0xdbe2ec,
      roughness: 0.44,
      metalness: 0.08,
      emissive: new THREE.Color(0x16191f),
    });

    this.pianoBlackMat = new THREE.MeshStandardMaterial({
      color: 0x090d14,
      roughness: 0.16,
      metalness: 0.35,
    });

    this.brushedSilverMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.28,
      metalness: 0.84,
    });

    this.carpetMat = new THREE.MeshStandardMaterial({
      color: 0x141c29,
      roughness: 0.94,
      emissive: new THREE.Color(0x05080f),
    });
  }

  _buildSculptedWindowSidewall() {
    const g = this.group;

    // Continuous sculpted Airbus A350 sidewall (z = -2.48m .. +2.48m, y = -1.12m .. +0.86m)
    // Authentic Airbus 0.55m dual-window-per-row pitch (8 panoramic XWB windows!)
    const wallShape = new THREE.Shape();
    wallShape.moveTo(-2.48, -1.12);
    wallShape.lineTo(2.48, -1.12);
    wallShape.lineTo(2.48, 0.86);
    wallShape.lineTo(-2.48, 0.86);
    wallShape.closePath();

    const windowStationsZ = [-1.82, -1.27, -0.72, -0.17, 0.38, 0.93, 1.48, 2.03];
    const winW = 0.37;
    const winH = 0.52;
    const winR = 0.152;
    const winCenterY = -0.03;

    for (const wz of windowStationsZ) {
      const hole = this._createRoundedStadiumPath(-wz, winCenterY, winW, winH, winR, 44);
      wallShape.holes.push(hole);
    }

    const rawWallGeo = new THREE.ExtrudeGeometry(wallShape, {
      depth: 0.085,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.022,
      bevelSegments: 8,
      curveSegments: 24,
    });

    // Rotate so Shape XY lies in Cabin ZY plane and extrudes outward along +X (inner surface ~x = +0.21m, outer ~+0.35m)
    rawWallGeo.rotateY(Math.PI / 2);

    // Cylindrical Airbus XWB 2.82m widebody fuselage curvature
    const pos = rawWallGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const x = pos.getX(i);
      const curveInward = Math.pow(Math.max(0, Math.abs(y - winCenterY) - 0.18), 1.85) * 0.2;
      pos.setX(i, x + 0.24 - curveInward);
    }

    // Strip faceted ExtrudeGeometry normals/UVs before mergeVertices so 100% of bevel steps weld into silky-smooth curves!
    rawWallGeo.deleteAttribute('normal');
    rawWallGeo.deleteAttribute('uv');
    const smoothWallGeo = mergeVertices(rawWallGeo, 1e-4);
    const sPos = smoothWallGeo.attributes.position;
    const sUvs = new Float32Array(sPos.count * 2);
    for (let i = 0; i < sPos.count; i++) {
      sUvs[i * 2] = (sPos.getZ(i) + 2.5) * 0.22;
      sUvs[i * 2 + 1] = (sPos.getY(i) + 1.15) * 0.5;
    }
    smoothWallGeo.setAttribute('uv', new THREE.BufferAttribute(sUvs, 2));
    smoothWallGeo.computeVertexNormals();

    const sidewallMesh = new THREE.Mesh(smoothWallGeo, this.windowRevealMat);
    g.add(sidewallMesh);

    // Recessed Dark EPDM Rubber Inner Window Gasket, Shade Lip, Pressure Breather Hole & Glowing Dimmer Button on every window!
    for (const wz of windowStationsZ) {
      // Sized inside the bevel throat (winW - 2*bevelSize = 0.326m) so a crisp 9mm dark rubber gasket frames all 4 sides!
      const outerGasketShape = new THREE.Shape(
        this._createRoundedStadiumPath(0, 0, winW - 0.018, winH - 0.018, winR - 0.008, 36).getPoints()
      );
      const innerGasketHole = this._createRoundedStadiumPath(0, 0, winW - 0.062, winH - 0.062, winR - 0.028, 36);
      outerGasketShape.holes.push(innerGasketHole);

      const gasketGeo = new THREE.ExtrudeGeometry(outerGasketShape, {
        depth: 0.026,
        bevelEnabled: false,
        curveSegments: 20,
      });
      gasketGeo.rotateY(Math.PI / 2);
      const gasketMesh = new THREE.Mesh(gasketGeo, this.gasketRubberMat);
      gasketMesh.position.set(0.292, winCenterY, wz);
      g.add(gasketMesh);

      // Retracted Pleated Window Shade Handle neatly tucked at top of window reveal
      const shadeLip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.02, winW - 0.09), this.seatShellBackMat);
      shadeLip.position.set(0.275, winCenterY + winH * 0.5 - 0.04, wz);
      g.add(shadeLip);

      // Dual-Pane Pressurized Acrylic Cabin Window Glass (reflects real HDR sky/sunlight with clearcoat Fresnel sheen!)
      if (!this._cabinAcrylicGlassMat) {
        const gCanvas = document.createElement('canvas');
        gCanvas.width = 256;
        gCanvas.height = 256;
        const gCtx = gCanvas.getContext('2d');
        const gGrad = gCtx.createLinearGradient(0, 0, 256, 256);
        gGrad.addColorStop(0, 'rgba(186, 230, 253, 0.26)');
        gGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.03)');
        gGrad.addColorStop(0.75, 'rgba(224, 242, 254, 0.14)');
        gGrad.addColorStop(1, 'rgba(15, 23, 42, 0.22)');
        gCtx.fillStyle = gGrad;
        gCtx.fillRect(0, 0, 256, 256);
        const gTex = new THREE.CanvasTexture(gCanvas);
        gTex.colorSpace = THREE.SRGBColorSpace;

        this._cabinAcrylicGlassMat = new THREE.MeshPhysicalMaterial({
          map: gTex,
          transparent: true,
          opacity: 0.55,
          roughness: 0.03,
          metalness: 0.06,
          clearcoat: 1.0,
          clearcoatRoughness: 0.02,
          envMapIntensity: 1.75,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const paneShape = new THREE.Shape(
          this._createRoundedStadiumPath(0, 0, winW - 0.056, winH - 0.056, winR - 0.025, 32).getPoints()
        );
        this._cabinAcrylicGlassGeo = new THREE.ShapeGeometry(paneShape, 24);
        this._cabinAcrylicGlassGeo.rotateY(-Math.PI / 2);
      }
      const cabinGlassPane = new THREE.Mesh(this._cabinAcrylicGlassGeo, this._cabinAcrylicGlassMat);
      cabinGlassPane.position.set(0.308, winCenterY, wz);
      cabinGlassPane.renderOrder = 3;
      g.add(cabinGlassPane);

      // Authentic 3mm Airplane Pressure-Pane Breather Hole near bottom center of window
      const breatherRing = new THREE.Mesh(new THREE.RingGeometry(0.0022, 0.0045, 12), this.brushedSilverMat);
      breatherRing.rotation.y = -Math.PI / 2;
      breatherRing.position.set(0.315, winCenterY - winH * 0.5 + 0.055, wz);
      g.add(breatherRing);

      // Illuminated Airbus A350 Electrochromic Window Dimmer Touch Button proud on inner curved sidewall (x = 0.207m)!
      const dimmerBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.008, 16), this.brushedSilverMat);
      dimmerBezel.rotation.z = Math.PI / 2;
      dimmerBezel.position.set(0.208, winCenterY - 0.285, wz);
      const dimmerDot = new THREE.Mesh(
        new THREE.CircleGeometry(0.007, 14),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
      );
      dimmerDot.rotation.y = -Math.PI / 2;
      dimmerDot.position.set(0.202, winCenterY - 0.285, wz);
      g.add(dimmerBezel, dimmerDot);
    }
  }

  _buildCeilingBinsAndMoodLighting() {
    const g = this.group;

    // Sculpted Curved Gull-Wing Airbus A350 Overhead Stowage Bins (x = +0.20 .. -0.52)
    const binProfile = new THREE.Shape();
    binProfile.moveTo(0.22, 0.76);
    binProfile.quadraticCurveTo(-0.04, 0.7, -0.34, 0.75);
    binProfile.quadraticCurveTo(-0.48, 0.81, -0.52, 0.98);
    binProfile.lineTo(0.22, 1.06);
    binProfile.closePath();

    const binGeo = new THREE.ExtrudeGeometry(binProfile, {
      depth: 4.96,
      bevelEnabled: false,
      curveSegments: 16,
    });
    binGeo.translate(0, 0, -2.48);
    const overheadBin = new THREE.Mesh(binGeo, this.wallPearlMat);
    g.add(overheadBin);

    // Silver Overhead Bin Latches
    for (const bz of [-1.5, -0.5, 0.5, 1.5]) {
      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.028, 0.14), this.brushedSilverMat);
      latch.position.set(-0.4, 0.78, bz);
      latch.rotation.z = -0.3;
      g.add(latch);
    }

    // PSU (Passenger Service Unit) Reading Lamps & Air Nozzles Strip under Overhead Bin
    const psuPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 0.24),
      new THREE.MeshBasicMaterial({ map: this._createPsuStripTexture(), side: THREE.DoubleSide })
    );
    psuPlane.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    psuPlane.position.set(-0.04, 0.715, 0);
    g.add(psuPlane);

    // Signature Airbus A350 XWB Dual Dynamic LED Mood-Lighting Coves
    // 1. Warm Sunset Coral-Amber Sidewall Window Wash Cove
    this.sideCoveMat = new THREE.MeshBasicMaterial({ color: 0xffad66, side: THREE.DoubleSide });
    const sideCove = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.028, 4.92), this.sideCoveMat);
    sideCove.position.set(0.16, 0.745, 0);
    g.add(sideCove);

    // 2. Soft Sky-Blue Upper Cabin Ceiling Arch Valance Cove
    this.ceilingCoveMat = new THREE.MeshBasicMaterial({ color: 0x5cc8ff, side: THREE.DoubleSide });
    const ceilingCove = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, 4.92), this.ceilingCoveMat);
    ceilingCove.position.set(-0.54, 0.99, 0);
    g.add(ceilingCove);

    // Upper Widebody Cabin Ceiling Arch & Cove Bridge (100% sky-tight across entire cabin width!)
    const coveBridge = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.12, 4.96), this.wallPearlMat);
    coveBridge.position.set(-0.18, 1.06, 0);
    g.add(coveBridge);

    const ceilingArch = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 4.96), this.wallPearlMat);
    ceilingArch.position.set(-1.85, 1.12, 0);
    ceilingArch.rotation.z = -0.05;
    g.add(ceilingArch);
  }

  _buildFloorAndAisle() {
    const g = this.group;

    const floor = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.1, 4.96), this.carpetMat);
    floor.position.set(-1.55, -1.12, 0);
    g.add(floor);

    // Forward & Aft Cabin Class-Divider Bulkhead Walls (seals forward/aft ends so 360° camera panning never shows open sky!)
    const fwdBulkhead = new THREE.Mesh(new THREE.BoxGeometry(3.85, 2.32, 0.12), this.wallPearlMat);
    fwdBulkhead.position.set(-1.55, -0.01, -2.44);
    const aftBulkhead = new THREE.Mesh(new THREE.BoxGeometry(3.85, 2.32, 0.12), this.wallPearlMat);
    aftBulkhead.position.set(-1.55, -0.01, 2.44);
    g.add(fwdBulkhead, aftBulkhead);

    // Subtle Illuminated Airbus Emergency Floor Path Photoluminescent Strip along the aisle
    const aisleLightStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.008, 4.88),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    aisleLightStrip.position.set(-1.68, -1.065, 0);
    g.add(aisleLightStrip);
  }

  _ensureSharedSeatGeometries() {
    if (this._sharedPanGeo && this._sharedBackGeo) return;

    const panShape = new THREE.Shape();
    panShape.moveTo(-0.24, -0.66);
    panShape.lineTo(0.22, -0.64);
    panShape.quadraticCurveTo(0.26, -0.58, 0.21, -0.53);
    panShape.lineTo(-0.22, -0.55);
    panShape.quadraticCurveTo(-0.27, -0.6, -0.24, -0.66);

    this._sharedPanGeo = new THREE.ExtrudeGeometry(panShape, {
      depth: 0.46,
      bevelEnabled: true,
      bevelThickness: 0.024,
      bevelSize: 0.02,
      bevelSegments: 3,
      curveSegments: 10,
    });
    this._sharedPanGeo.rotateY(-Math.PI / 2);
    this._sharedPanGeo.translate(0.23, 0, -0.08);

    const backWidth = 0.47;
    const hw = backWidth * 0.5;
    const backShape = new THREE.Shape();
    backShape.moveTo(-hw, -0.56);
    backShape.lineTo(hw, -0.56);
    backShape.lineTo(hw - 0.02, 0.14);
    backShape.quadraticCurveTo(0, 0.19, -hw + 0.02, 0.14);
    backShape.closePath();

    this._sharedBackGeo = new THREE.ExtrudeGeometry(backShape, {
      depth: 0.085,
      bevelEnabled: true,
      bevelThickness: 0.024,
      bevelSize: 0.02,
      bevelSegments: 3,
      curveSegments: 10,
    });
  }

  _buildSingleContouredSeat(seatX, rowZ, includeIfeScreen, isOccupiedCameraSeat = false) {
    this._ensureSharedSeatGeometries();

    const seatGroup = new THREE.Group();
    seatGroup.position.set(seatX, 0, rowZ);

    // 1. Contoured Rounded Seat Pan Cushion
    const panMesh = new THREE.Mesh(this._sharedPanGeo, this.seatFabricMat);
    seatGroup.add(panMesh);

    // 2. Brushed Aluminum Armrests with Leather Top Pad & Under-Seat Legs
    for (const side of [-1, 1]) {
      const armSupport = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.16, 0.06), this.brushedSilverMat);
      armSupport.position.set(side * 0.255, -0.52, 0.06);
      const armPad = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.036, 0.42), this.headrestLeatherMat);
      armPad.position.set(side * 0.255, -0.43, -0.08);
      seatGroup.add(armSupport, armPad);
    }

    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.28), this.brushedSilverMat);
    leg.position.set(0, -0.88, -0.04);
    seatGroup.add(leg);

    // Omit upper backrest/headrest on the exact seat the camera head occupies so turning aft never clips near-plane!
    if (isOccupiedCameraSeat) {
      return seatGroup;
    }

    // 3. Sculpted Ergonomic Reclined Backrest + Moulded Composite Rear Shell
    const backrestPivot = new THREE.Group();
    backrestPivot.position.set(0, 0, 0.14);
    backrestPivot.rotation.x = 0.115;

    const backCushion = new THREE.Mesh(this._sharedBackGeo, this.seatFabricMat);
    backCushion.position.z = -0.05;
    backrestPivot.add(backCushion);

    const rearShell = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.72, 0.028), this.seatShellBackMat);
    rearShell.position.set(0, -0.2, 0.058);
    backrestPivot.add(rearShell);

    // 4. 4-Way Adjustable Winged Leather Headrest (with left & right side bolsters)
    const headCenter = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.2, 0.075), this.headrestLeatherMat);
    headCenter.position.set(0, 0.2, -0.015);
    backrestPivot.add(headCenter);

    for (const side of [-1, 1]) {
      const wingBolster = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.195, 0.095), this.headrestLeatherMat);
      wingBolster.position.set(side * 0.155, 0.2, -0.035);
      wingBolster.rotation.y = -side * 0.36;
      backrestPivot.add(wingBolster);
    }

    // 5. Edge-to-Edge 13.3" 4K Airbus Flightshow IFE Touchscreen + Stowed Tray Table on Rear Shell
    if (includeIfeScreen) {
      const ifeFrame = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.018), this.pianoBlackMat);
      ifeFrame.position.set(0, -0.012, 0.074);
      backrestPivot.add(ifeFrame);

      const ifeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.388, 0.248, 0.012), this.brushedSilverMat);
      ifeTrim.position.set(0, -0.012, 0.07);
      backrestPivot.add(ifeTrim);

      const ifeScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.352, 0.21),
        new THREE.MeshBasicMaterial({ map: this.avionics.ifeTexture, side: THREE.DoubleSide })
      );
      ifeScreen.position.set(0, -0.01, 0.085);
      backrestPivot.add(ifeScreen);
      this.ifeScreens.push(ifeScreen);

      const usbDot = new THREE.Mesh(
        new THREE.CircleGeometry(0.0045, 10),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
      );
      usbDot.position.set(0.14, -0.125, 0.085);
      backrestPivot.add(usbDot);

      const stowedTray = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.23, 0.018), this.wallPearlMat);
      stowedTray.position.set(0, -0.275, 0.074);
      const trayLatch = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, 0.024), this.brushedSilverMat);
      trayLatch.position.set(0, -0.148, 0.078);
      backrestPivot.add(stowedTray, trayLatch);
    }

    seatGroup.add(backrestPivot);
    return seatGroup;
  }

  _buildCabinSeatRows() {
    const g = this.group;

    // 4 Rows of 3-abreast Window/Middle/Aisle seats aligned with realistic 24cm window wall offset
    const rowZs = [-1.8, -0.86, 0.08, 1.02];
    for (const rz of rowZs) {
      const hasIfe = rz < 0.0;
      // Window (x = -0.06), Middle (x = -0.60), Aisle (x = -1.14)
      for (const sx of [-0.06, -0.6, -1.14]) {
        const isOccupied = Math.abs(rz - 0.08) < 0.01 && Math.abs(sx - -0.06) < 0.01;
        g.add(this._buildSingleContouredSeat(sx, rz, hasIfe, isOccupied));
      }
      // Across-aisle center block seats for authentic Airbus A350 3-3-3 widebody depth
      g.add(this._buildSingleContouredSeat(-2.12, rz, hasIfe, false));
    }
  }

  setMirroredForPortSide(isPortSide) {
    this.group.scale.set(isPortSide ? -1 : 1, 1, 1);
    // Keep text on every live IFE Flightshow screen un-mirrored and readable!
    for (const scr of this.ifeScreens) {
      scr.scale.x = isPortSide ? -1 : 1;
    }
  }
}
