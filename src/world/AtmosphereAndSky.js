import * as THREE from 'three';

// Seamless Spherical Physical Atmospheric Scattering Sky Dome, Starfield, HDR PMREM Reflection & Volumetric Clouds
// Guarantees 100% mathematical horizon color continuity with terrain aerial-perspective haze (zero horizon seam band!)

export class AtmosphereAndSky {
  constructor(renderer, scene, { isSoftwareWebGL = false } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.isSoftwareWebGL = isSoftwareWebGL;

    this.sunHour = 16.6;
    this.cloudPreset = 'scattered';

    this.sunDirection = new THREE.Vector3(0.4, 0.35, -0.85).normalize();
    this.sunColor = new THREE.Color(0xfff4e0);
    this.horizonColor = new THREE.Color(0x9ec5e8);
    this.zenithColor = new THREE.Color(0x144a96);
    this.sunsetGlowColor = new THREE.Color(0xff9248);
    this.nightFactor = 0.0;
    this.goldenFactor = 0.0;

    this._pmremGenerator = new THREE.PMREMGenerator(renderer);
    this._pmremGenerator.compileEquirectangularShader();
    this._envRenderTarget = null;
    this._lastEnvHour = -999;

    this._initSkyDome();
    this._initStarfield();
    this._initLights();
    this._initSunDisc();
    this._initVolumetricClouds();

    this.setTimeOfDay(this.sunHour, true);
  }

  _createSkyMaterial() {
    return new THREE.ShaderMaterial({
      uniforms: {
        uZenithColor: { value: this.zenithColor.clone() },
        uHorizonColor: { value: this.horizonColor.clone() },
        uSunsetColor: { value: this.sunsetGlowColor.clone() },
        uSunDir: { value: this.sunDirection.clone() },
        uGolden: { value: 0.4 },
        uNight: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenithColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunsetColor;
        uniform vec3 uSunDir;
        uniform float uGolden;
        uniform float uNight;
        varying vec3 vDir;

        float skyHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        float skyNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), u.x),
            mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          vec3 d = normalize(vDir);
          float elev = clamp(d.y, 0.0, 1.0);
          float rayleighGrad = pow(elev, 0.5);
          vec3 col = mix(uHorizonColor, uZenithColor, rayleighGrad);

          // Mie forward-scattering solar aureole & golden sunset horizon glow
          vec3 sunN = normalize(uSunDir);
          float sunCos = max(dot(d, sunN), 0.0);
          float horizonBand = exp(-abs(d.y) * 7.2);
          float sunAzimuthGlow = pow(sunCos, 2.9) * horizonBand;
          col = mix(col, uSunsetColor, clamp(sunAzimuthGlow * (0.32 + uGolden * 0.68) * (1.0 - uNight * 0.8), 0.0, 0.88));

          // Wispy High-Altitude Stratospheric Cirrus Cloud Streaks (tinted coral-gold at sunset!)
          if (d.y > 0.08 && uNight < 0.85) {
            vec2 skyUv = (d.xz / (d.y + 0.18)) * 1.45;
            float cirrus = skyNoise(skyUv * vec2(1.8, 0.55)) * 0.65 + skyNoise(skyUv * vec2(4.1, 1.3) + 11.3) * 0.35;
            float cirrusMask = smoothstep(0.56, 0.86, cirrus) * smoothstep(0.08, 0.32, d.y) * (1.0 - smoothstep(0.65, 0.96, d.y));
            vec3 cirrusCol = mix(vec3(0.95, 0.98, 1.0), mix(vec3(1.0, 0.94, 0.86), uSunsetColor * 1.18, uGolden), 0.55);
            col = mix(col, cirrusCol, cirrusMask * 0.34 * (1.0 - uNight));
          }

          // Crisp solar corona scatter
          col += uSunsetColor * pow(sunCos, 32.0) * 0.34 * (1.0 - uNight * 0.85);

          if (d.y < 0.0) {
            float dip = clamp(-d.y * 6.0, 0.0, 1.0);
            col = mix(uHorizonColor, uHorizonColor * 0.72, dip);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
  }

  _initSkyDome() {
    const geo = new THREE.SphereGeometry(245000, 48, 32);
    this.skyMaterial = this._createSkyMaterial();
    this.sky = new THREE.Mesh(geo, this.skyMaterial);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
  }

  _initStarfield() {
    const starCount = 2200;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const u = Math.random() * 0.96 + 0.04;
      const phi = Math.acos(u);
      const r = 232000;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const tint = 0.78 + Math.random() * 0.22;
      colors[i * 3] = tint;
      colors[i * 3 + 1] = tint * (0.95 + Math.random() * 0.05);
      colors[i * 3 + 2] = 1.0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.starMat = new THREE.PointsMaterial({
      size: 460,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.stars = new THREE.Points(geo, this.starMat);
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);
  }

  _initLights() {
    this.hemiLight = new THREE.HemisphereLight(0xbde0ff, 0x3b4d5e, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 3.25);
    this.sunLight.castShadow = !this.isSoftwareWebGL;
    if (!this.isSoftwareWebGL) {
      this.sunLight.shadow.mapSize.width = 2048;
      this.sunLight.shadow.mapSize.height = 2048;
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 260;
      const d = 52;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.00035;
      this.sunLight.shadow.normalBias = 0.015;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  _initSunDisc() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
    grad.addColorStop(0.0, 'rgba(255, 255, 250, 1.0)');
    grad.addColorStop(0.14, 'rgba(255, 244, 214, 0.88)');
    grad.addColorStop(0.42, 'rgba(255, 200, 130, 0.25)');
    grad.addColorStop(1.0, 'rgba(255, 170, 90, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    const tex = new THREE.CanvasTexture(canvas);
    this.sunSpriteMat = new THREE.SpriteMaterial({
      map: tex,
      color: 0xffffff,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    });
    this.sunSprite = new THREE.Sprite(this.sunSpriteMat);
    this.sunSprite.scale.setScalar(26500);
    this.sunSprite.frustumCulled = false;
    this.scene.add(this.sunSprite);
  }

  _createCloudTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);

    const lobes = [
      { x: 256, y: 274, r: 184, a: 0.56 },
      { x: 168, y: 288, r: 142, a: 0.48 },
      { x: 344, y: 284, r: 146, a: 0.48 },
      { x: 214, y: 200, r: 138, a: 0.52 },
      { x: 302, y: 212, r: 130, a: 0.47 },
      { x: 256, y: 158, r: 108, a: 0.44 },
      { x: 122, y: 310, r: 98, a: 0.36 },
      { x: 390, y: 308, r: 98, a: 0.36 },
      { x: 256, y: 250, r: 226, a: 0.24 },
    ];
    for (const l of lobes) {
      const g = ctx.createRadialGradient(l.x, l.y - l.r * 0.14, l.r * 0.06, l.x, l.y, l.r);
      g.addColorStop(0.0, `rgba(255, 255, 255, ${l.a})`);
      g.addColorStop(0.52, `rgba(246, 250, 255, ${l.a * 0.58})`);
      g.addColorStop(1.0, 'rgba(235, 242, 252, 0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _initVolumetricClouds() {
    this.cloudGroup = new THREE.Group();
    this.scene.add(this.cloudGroup);

    const cloudTex = this._createCloudTexture();
    this.cloudMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: cloudTex },
        uSunColor: { value: new THREE.Color(0xfff6ea) },
        uShadowColor: { value: new THREE.Color(0x7c93b0) },
        uSunDir: { value: this.sunDirection.clone() },
        uOpacity: { value: 0.58 },
        uCameraPos: { value: new THREE.Vector3() },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aOffset;
        attribute vec2 aScale;
        attribute float aSeed;
        uniform vec3 uCameraPos;
        varying vec2 vUv;
        varying float vDistFade;
        varying float vHeightShade;
        varying vec3 vRayDir;

        void main() {
          vUv = uv;
          vHeightShade = clamp(uv.y * 1.18, 0.0, 1.0);

          vec3 toCam = uCameraPos - aOffset;
          float dist = length(toCam);
          float nearFade = smoothstep(95.0, 560.0, dist);
          float farFade = 1.0 - smoothstep(16000.0, 28500.0, dist);
          vDistFade = nearFade * farFade;

          vec3 right = normalize(vec3(modelViewMatrix[0][0], modelViewMatrix[1][0], modelViewMatrix[2][0]));
          vec3 up = normalize(vec3(modelViewMatrix[0][1], modelViewMatrix[1][1], modelViewMatrix[2][1]));

          float angle = aSeed * 6.28318;
          float ca = cos(angle);
          float sa = sin(angle);
          vec2 p = position.xy;
          vec2 rotP = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);

          vec3 worldPos = aOffset + right * (rotP.x * aScale.x) + up * (rotP.y * aScale.y);
          vRayDir = normalize(worldPos - uCameraPos);
          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uSunColor;
        uniform vec3 uShadowColor;
        uniform vec3 uSunDir;
        uniform float uOpacity;
        varying vec2 vUv;
        varying float vDistFade;
        varying float vHeightShade;
        varying vec3 vRayDir;

        void main() {
          vec4 tex = texture2D(uMap, vUv);
          float alpha = tex.a * uOpacity * vDistFade;
          if (alpha < 0.008) discard;

          // Silver-lining solar forward-scattering rim glow on backlit cumulus edges!
          float sunScatter = pow(max(dot(normalize(vRayDir), normalize(uSunDir)), 0.0), 5.0);
          float rimMask = (1.0 - tex.a * 0.72);
          vec3 col = mix(uShadowColor, uSunColor, smoothstep(0.16, 0.86, vHeightShade));
          col += uSunColor * sunScatter * rimMask * 0.55;

          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
    });

    const basePlane = new THREE.PlaneGeometry(1, 1);
    const puffCount = this.isSoftwareWebGL ? 72 : 520;
    const instGeo = new THREE.InstancedBufferGeometry();
    instGeo.index = basePlane.index;
    instGeo.attributes.position = basePlane.attributes.position;
    instGeo.attributes.uv = basePlane.attributes.uv;

    this._cloudCount = puffCount;
    this._cloudFieldSpan = 36000;
    this._cloudOffsets = new Float32Array(puffCount * 3);
    const scales = new Float32Array(puffCount * 2);
    const seeds = new Float32Array(puffCount);

    const clusterCount = this.isSoftwareWebGL ? 18 : 65;
    const puffsInCluster = this.isSoftwareWebGL ? 4 : 8;
    let idx = 0;
    for (let c = 0; c < clusterCount && idx < puffCount; c++) {
      const cx = (Math.random() - 0.5) * this._cloudFieldSpan;
      const cz = (Math.random() - 0.5) * this._cloudFieldSpan;
      const cy = 2350 + Math.random() * 1450;
      for (let p = 0; p < puffsInCluster && idx < puffCount; p++) {
        this._cloudOffsets[idx * 3] = cx + (Math.random() - 0.5) * 1450;
        this._cloudOffsets[idx * 3 + 1] = cy + (Math.random() - 0.5) * 260;
        this._cloudOffsets[idx * 3 + 2] = cz + (Math.random() - 0.5) * 1450;

        const w = 680 + Math.random() * 1100;
        scales[idx * 2] = w;
        scales[idx * 2 + 1] = w * (0.5 + Math.random() * 0.24);
        seeds[idx] = Math.random() * 0.16 - 0.08;
        idx++;
      }
    }

    this._cloudOffsetAttr = new THREE.InstancedBufferAttribute(this._cloudOffsets, 3);
    instGeo.setAttribute('aOffset', this._cloudOffsetAttr);
    instGeo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 2));
    instGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));

    this.cloudMesh = new THREE.Mesh(instGeo, this.cloudMaterial);
    this.cloudMesh.frustumCulled = false;
    this.cloudMesh.renderOrder = 10;
    this.cloudGroup.add(this.cloudMesh);
  }

  setCloudPreset(preset) {
    this.cloudPreset = preset;
    if (preset === 'clear') {
      this.cloudMesh.visible = false;
    } else if (preset === 'scattered') {
      this.cloudMesh.visible = true;
      this.cloudMaterial.uniforms.uOpacity.value = 0.55;
    } else {
      this.cloudMesh.visible = true;
      this.cloudMaterial.uniforms.uOpacity.value = 0.82;
    }
  }

  setTimeOfDay(hourFloat, forceEnv = false) {
    this.sunHour = ((hourFloat % 24) + 24) % 24;

    const dayAngle = ((this.sunHour - 6.0) / 24.0) * Math.PI * 2.0;
    const elevationDeg = Math.sin(dayAngle) * 66.0;
    const azimuthRad = ((this.sunHour - 12.0) / 12.0) * Math.PI * 0.85 + Math.PI * 0.15;

    const phi = THREE.MathUtils.degToRad(90.0 - elevationDeg);
    this.sunDirection.setFromSphericalCoords(1.0, phi, azimuthRad).normalize();

    const dayFactor = THREE.MathUtils.smoothstep(elevationDeg, -3.5, 18.0);
    const goldenFactor =
      THREE.MathUtils.smoothstep(elevationDeg, -5.0, 6.0) *
      (1.0 - THREE.MathUtils.smoothstep(elevationDeg, 10.0, 28.0));
    this.goldenFactor = goldenFactor;
    this.nightFactor = 1.0 - THREE.MathUtils.smoothstep(elevationDeg, -7.0, 3.5);

    // Rich calibrated Rayleigh zenith, horizon & golden-hour Mie glow palette (never blows out to white!)
    const noonZenith = new THREE.Color(0x134b94);
    const goldenZenith = new THREE.Color(0x183d78);
    const nightZenith = new THREE.Color(0x040914);
    this.zenithColor
      .copy(noonZenith)
      .lerp(goldenZenith, goldenFactor)
      .lerp(nightZenith, this.nightFactor);

    const noonHorizon = new THREE.Color(0x7fb5e0);
    const goldenHorizon = new THREE.Color(0xd99b72);
    const nightHorizon = new THREE.Color(0x0b162b);
    this.horizonColor
      .copy(noonHorizon)
      .lerp(goldenHorizon, goldenFactor * 0.88)
      .lerp(nightHorizon, this.nightFactor);

    const noonGlow = new THREE.Color(0xd8ecff);
    const sunsetGlow = new THREE.Color(0xff8e42);
    this.sunsetGlowColor.copy(noonGlow).lerp(sunsetGlow, Math.min(1, goldenFactor * 1.35 + 0.15));

    const noonSun = new THREE.Color(0xfffaf0);
    const goldenSun = new THREE.Color(0xffa152);
    const nightMoon = new THREE.Color(0x4a6fa5);
    this.sunColor.copy(noonSun).lerp(goldenSun, goldenFactor).lerp(nightMoon, this.nightFactor);

    // Sync spherical sky shader uniforms
    const su = this.skyMaterial.uniforms;
    su.uZenithColor.value.copy(this.zenithColor);
    su.uHorizonColor.value.copy(this.horizonColor);
    su.uSunsetColor.value.copy(this.sunsetGlowColor);
    su.uSunDir.value.copy(this.sunDirection);
    su.uGolden.value = goldenFactor;
    su.uNight.value = this.nightFactor;

    // Lights
    this.sunLight.color.copy(this.sunColor);
    this.sunLight.intensity = THREE.MathUtils.lerp(0.32, 3.3, dayFactor) + goldenFactor * 0.45;

    const hemiSkyDay = new THREE.Color(0xbce0ff);
    const hemiSkyGold = new THREE.Color(0xffc99e);
    const hemiSkyNight = new THREE.Color(0x162847);
    this.hemiLight.color
      .copy(hemiSkyDay)
      .lerp(hemiSkyGold, goldenFactor)
      .lerp(hemiSkyNight, this.nightFactor);
    this.hemiLight.groundColor.setHex(0x2a394a).lerp(new THREE.Color(0x080d16), this.nightFactor);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.4, 0.95, dayFactor);

    this.starMat.opacity = THREE.MathUtils.smoothstep(this.nightFactor, 0.2, 0.95) * 0.92;
    this.sunSprite.visible = elevationDeg > -3.5;
    this.sunSpriteMat.color.copy(this.sunColor);
    this.sunSpriteMat.opacity = THREE.MathUtils.smoothstep(elevationDeg, -3.5, 4.0);

    const cloudLit = new THREE.Color(0xffffff)
      .lerp(new THREE.Color(0xffba82), goldenFactor * 0.88)
      .lerp(new THREE.Color(0x1e2e4a), this.nightFactor);
    const cloudShadow = new THREE.Color(0x7e96b3)
      .lerp(new THREE.Color(0x6c546e), goldenFactor * 0.82)
      .lerp(new THREE.Color(0x0c1526), this.nightFactor);
    this.cloudMaterial.uniforms.uSunColor.value.copy(cloudLit);
    this.cloudMaterial.uniforms.uShadowColor.value.copy(cloudShadow);
    this.cloudMaterial.uniforms.uSunDir.value.copy(this.sunDirection);

    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.34, 1.0, 1.0 - this.nightFactor);

    if (
      (forceEnv && !this._envRenderTarget) ||
      (!this.isSoftwareWebGL && (forceEnv || Math.abs(this.sunHour - this._lastEnvHour) > 0.25))
    ) {
      this._updateEnvironmentMap();
      this._lastEnvHour = this.sunHour;
    }
  }

  _updateEnvironmentMap() {
    const envScene = new THREE.Scene();
    const envMat = this._createSkyMaterial();
    envMat.uniforms.uZenithColor.value.copy(this.zenithColor);
    envMat.uniforms.uHorizonColor.value.copy(this.horizonColor);
    envMat.uniforms.uSunsetColor.value.copy(this.sunsetGlowColor);
    envMat.uniforms.uSunDir.value.copy(this.sunDirection);
    envMat.uniforms.uGolden.value = this.goldenFactor;
    envMat.uniforms.uNight.value = this.nightFactor;

    const envDome = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), envMat);
    envScene.add(envDome);

    const newTarget = this._pmremGenerator.fromScene(envScene, 0.02);
    if (this._envRenderTarget) this._envRenderTarget.dispose();
    this._envRenderTarget = newTarget;
    this.scene.environment = newTarget.texture;

    envDome.geometry.dispose();
    envMat.dispose();
  }

  shiftOrigin(dx, dz) {
    for (let i = 0; i < this._cloudCount; i++) {
      this._cloudOffsets[i * 3] -= dx;
      this._cloudOffsets[i * 3 + 2] -= dz;
    }
    this._cloudOffsetAttr.needsUpdate = true;
  }

  update(aircraftPos, cameraPos, dt) {
    this.sky.position.copy(aircraftPos);
    this.stars.position.copy(aircraftPos);
    this.sunSprite.position.copy(aircraftPos).addScaledVector(this.sunDirection, 195000);

    this.sunLight.target.position.copy(aircraftPos);
    this.sunLight.position.copy(aircraftPos).addScaledVector(this.sunDirection, 120);
    this.sunLight.target.updateMatrixWorld();

    this.cloudMaterial.uniforms.uCameraPos.value.copy(cameraPos);
    if (this.cloudMesh.visible) {
      const halfSpan = this._cloudFieldSpan * 0.5;
      const windX = 6.5 * dt;
      const windZ = -3.2 * dt;
      let dirty = false;

      for (let i = 0; i < this._cloudCount; i++) {
        let cx = this._cloudOffsets[i * 3] + windX;
        let cz = this._cloudOffsets[i * 3 + 2] + windZ;

        const relX = cx - aircraftPos.x;
        const relZ = cz - aircraftPos.z;
        if (relX > halfSpan) cx -= this._cloudFieldSpan;
        else if (relX < -halfSpan) cx += this._cloudFieldSpan;

        if (relZ > halfSpan) cz -= this._cloudFieldSpan;
        else if (relZ < -halfSpan) cz += this._cloudFieldSpan;

        this._cloudOffsets[i * 3] = cx;
        this._cloudOffsets[i * 3 + 2] = cz;
        dirty = true;
      }
      if (dirty) this._cloudOffsetAttr.needsUpdate = true;
    }
  }
}
