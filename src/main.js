import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { StereoEffect } from 'three/examples/jsm/effects/StereoEffect.js';

import { DESTINATIONS } from './data/destinations.js';
import { GeoProjection } from './world/GeoProjection.js';
import { AtmosphereAndSky } from './world/AtmosphereAndSky.js';
import { SatelliteTerrainEngine, fetchBundledTileDataUri } from './world/SatelliteTerrainEngine.js';
import { AvionicsDisplays } from './aircraft/AvionicsDisplays.js';
import { AirbusA350, LIVERIES, AIRCRAFT_TYPES } from './aircraft/AirbusA350.js';
import { FlightDynamics } from './flight/FlightDynamics.js';
import { CameraController, CAMERA_MODES } from './flight/CameraController.js';
import { FlightAudioEngine } from './audio/FlightAudioEngine.js';
import { InputManager } from './input/InputManager.js';

function detectSoftwareWebGL() {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|Software|Basic Render Driver/i.test(rendererName);
  } catch {
    return false;
  }
}

class SkywalkSimulatorApp {
  constructor() {
    this.canvas = document.getElementById('sim-canvas');
    this.isSoftwareWebGL = detectSoftwareWebGL();

    // 1. WebGL2 Renderer with ACES Filmic HDR Tone Mapping & Adaptive Soft Shadows
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isSoftwareWebGL,
      powerPreference: 'high-performance',
    });
    const maxDpr = this.isSoftwareWebGL ? 1.0 : 2.0;
    this.renderer.setPixelRatio(Math.min(maxDpr, window.devicePixelRatio || 1));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = !this.isSoftwareWebGL;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.xr.enabled = true;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.5, 290000);

    // 2. HDR Post-Processing Pipeline (Half-Res Physical UnrealBloom on Hardware GPUs; Direct ACES HDR on CPU SwiftShader)
    this.useBloomComposer = !this.isSoftwareWebGL;
    this.composer = null;
    this.bloomPass = null;
    if (this.useBloomComposer) {
      this.composer = new EffectComposer(this.renderer);
      this.renderPass = new RenderPass(this.scene, this.camera);
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(window.innerWidth / 2)), Math.max(1, Math.floor(window.innerHeight / 2))),
        0.24,
        0.55,
        0.86
      );
      this.outputPass = new OutputPass();
      this.composer.addPass(this.renderPass);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(this.outputPass);
    }

    // Stereoscopic Split-Screen VR Effect for Smartphone VR Goggles
    this.stereoEffect = new StereoEffect(this.renderer);
    this.stereoEffect.setEyeSeparation(0.064);
    this.stereoVrActive = false;
    this.xrSession = null;

    // 3. World, Sky, Terrain, Airbus A350, Flight Physics, Camera & Audio
    const startDest = DESTINATIONS[0]; // Mt. Fuji & Five Lakes Golden Hour!
    this.currentDestination = startDest;
    this.activeLandmarks = [...(startDest.landmarks || [])];
    this.arPinsEnabled = true;

    this.projection = new GeoProjection(startDest.lat, startDest.lon);
    this.atmosphere = new AtmosphereAndSky(this.renderer, this.scene, {
      isSoftwareWebGL: this.isSoftwareWebGL,
    });
    this.terrain = new SatelliteTerrainEngine(this.renderer, this.scene, this.projection, {
      isSoftwareWebGL: this.isSoftwareWebGL,
    });

    this.avionics = new AvionicsDisplays();
    this.airbus = new AirbusA350(this.avionics);
    this.scene.add(this.airbus.root);
    this.airbus.attachTrailsToScene(this.scene);

    this.flight = new FlightDynamics(this.projection, this.terrain);
    this.cameraController = new CameraController(this.camera, this.scene, this.airbus);
    this.audio = new FlightAudioEngine();

    this.input = new InputManager(this.canvas, this.cameraController, {
      onSelectCamera: (idx) => this.selectCamera(idx),
      onCycleCamera: () => this.selectCamera(this.cameraController.modeIndex + 1),
      onToggleAutopilot: () => this.toggleAutopilot(),
      onToggleGear: () => this.toggleGear(),
      onCycleFlaps: () => this.cycleFlaps(),
      onToggleWorldModal: () => this.toggleModal('world-modal'),
      onToggleVr: () => this.toggleVrMode(),
      onToggleZenHud: () => this.toggleZenHud(),
    });

    // Minimap satellite radar tile cache
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');
    this._minimapTileCache = new Map();
    this._minimapTimer = 0;

    // Reusable AR pin DOM elements
    this.landmarkLayer = document.getElementById('landmark-layer');
    this._arPinEls = [];

    this._frameId = 0;
    this._lastTimestamp = performance.now();
    this._toastTimer = null;

    this._initUiBindings();
    this.flyToDestination(startDest, false);

    window.addEventListener('resize', () => this._onResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this._onResize(), 80));

    // Expose clean debug/test hook for verification
    window.__skywalkSim = this;

    // Start animation loop: native 60-120Hz/WebXR loop on Hardware GPUs; cooperative paced loop on CPU SwiftShader
    if (this.isSoftwareWebGL) {
      const softwareStep = () => {
        this._tick(performance.now());
        setTimeout(() => requestAnimationFrame(softwareStep), 55);
      };
      requestAnimationFrame(softwareStep);
    } else {
      this.renderer.setAnimationLoop((time) => this._tick(time));
    }
  }

  _initUiBindings() {
    // Bind virtual touch stick & vertical throttle slider
    this.input.bindVirtualControls(
      document.getElementById('virtual-stick-zone'),
      document.getElementById('virtual-stick-knob'),
      document.getElementById('throttle-slider')
    );

    // Build 8 Camera Switcher Pills
    const camStrip = document.getElementById('camera-strip');
    CAMERA_MODES.forEach((m, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `btn-cam-${m.id}`;
      btn.className = `cam-pill${idx === 0 ? ' active' : ''}`;
      btn.innerHTML = `<span>${m.icon}</span><span>${m.shortName}</span>`;
      btn.addEventListener('click', () => this.selectCamera(idx));
      camStrip.appendChild(btn);
    });

    // Build World Destination Cards & Aircraft Fleet Cards
    this._renderDestinationCards();
    this._renderAircraftSelectors();

    // Build Livery Selector Buttons
    const livRow = document.getElementById('livery-buttons-row');
    LIVERIES.forEach((liv, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `btn-livery-${liv.id}`;
      btn.className = `seg-btn${idx === 0 ? ' active' : ''}`;
      btn.textContent = liv.name;
      btn.addEventListener('click', () => {
        this.airbus.setLivery(idx);
        livRow.querySelectorAll('.seg-btn').forEach((b, bi) => b.classList.toggle('active', bi === idx));
        this.showToast(`塗装変更: ${liv.name}`);
      });
      livRow.appendChild(btn);
    });

    // Top bar & modal triggers
    document.getElementById('btn-location-header').addEventListener('click', () => this.toggleModal('world-modal', true));
    document.getElementById('btn-open-world').addEventListener('click', () => this.toggleModal('world-modal', true));
    document.getElementById('minimap-card').addEventListener('click', () => this.toggleModal('world-modal', true));
    document.getElementById('btn-close-world').addEventListener('click', () => this.toggleModal('world-modal', false));

    document.getElementById('btn-open-aircraft').addEventListener('click', () => this.toggleModal('aircraft-modal', true));
    document.getElementById('btn-close-aircraft').addEventListener('click', () => this.toggleModal('aircraft-modal', false));

    document.getElementById('btn-open-settings').addEventListener('click', () => this.toggleModal('settings-modal', true));
    document.getElementById('btn-close-settings').addEventListener('click', () => this.toggleModal('settings-modal', false));

    // Close modals when clicking dark backdrop
    for (const modalId of ['world-modal', 'aircraft-modal', 'settings-modal']) {
      const el = document.getElementById(modalId);
      el.addEventListener('click', (e) => {
        if (e.target === el) this.toggleModal(modalId, false);
      });
    }

    // Worldwide Place Search
    document.getElementById('place-search-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      await this._handlePlaceSearch();
    });

    // VR, Audio, Zen HUD, Autopilot, AR Pins, Touch UI
    document.getElementById('btn-toggle-vr').addEventListener('click', () => this.toggleVrMode());
    document.getElementById('btn-vr-exit').addEventListener('click', () => this.exitStereoVr());
    document.getElementById('btn-vr-cycle-cam').addEventListener('click', () =>
      this.selectCamera(this.cameraController.modeIndex + 1)
    );
    document.getElementById('btn-vr-recenter').addEventListener('click', () => {
      this.input.recenterGyro();
      this.cameraController.lookYaw = 0;
      this.cameraController.lookPitch = 0;
    });

    document.getElementById('btn-toggle-audio').addEventListener('click', () => {
      const on = this.audio.toggle();
      const btn = document.getElementById('btn-toggle-audio');
      btn.classList.toggle('active-emerald', on);
      btn.innerHTML = `${on ? '🔊' : '🔇'} <span class="btn-label-desktop">${on ? '音響ON' : '音響'}</span>`;
      this.showToast(on ? 'Rolls-Royce Trent XWB エンジン音響 ON' : 'エンジン音響 ミュート');
    });

    document.getElementById('btn-zen-mode').addEventListener('click', () => this.toggleZenHud(true));
    document.getElementById('btn-exit-zen').addEventListener('click', () => this.toggleZenHud(false));

    const fsBtn = document.getElementById('btn-fullscreen');
    if (fsBtn) {
      fsBtn.addEventListener('click', async () => {
        try {
          if (!document.fullscreenElement) {
            await document.documentElement.requestFullscreen();
            this.showToast('全画面モード ON');
          } else {
            await document.exitFullscreen();
          }
        } catch {
          this.toggleZenHud();
        }
      });
    }

    document.getElementById('btn-autopilot').addEventListener('click', () => this.toggleAutopilot());
    document.getElementById('btn-touch-autopilot').addEventListener('click', () => this.toggleAutopilot());

    // Touch Boost hold button
    const boostBtn = document.getElementById('btn-touch-boost');
    const setBoost = (active) => {
      this.input.touchBoost = active;
      boostBtn.classList.toggle('active-amber', active);
    };
    boostBtn.addEventListener('pointerdown', () => setBoost(true));
    boostBtn.addEventListener('pointerup', () => setBoost(false));
    boostBtn.addEventListener('pointercancel', () => setBoost(false));
    boostBtn.addEventListener('pointerleave', () => setBoost(false));

    // Smartphone Gyro Tilt Steering Toggle
    const gyroBtn = document.getElementById('btn-touch-gyro');
    gyroBtn.addEventListener('click', async () => {
      if (!this.input.gyroSteerEnabled) {
        const granted = await this.input.requestGyroPermission();
        if (!granted) {
          this.showToast('ジャイロセンサーの権限が許可されませんでした');
          return;
        }
        this.input.recenterGyro();
        this.input.gyroSteerEnabled = true;
        gyroBtn.classList.add('active-emerald');
        this.showToast('スマホ傾きジャイロ操縦 ON');
      } else {
        this.input.gyroSteerEnabled = false;
        gyroBtn.classList.remove('active-emerald');
        this.showToast('スマホ傾きジャイロ操縦 OFF');
      }
    });

    // AR Landmark Pins Toggle
    const arBtn = document.getElementById('btn-ar-pins');
    arBtn.addEventListener('click', () => {
      this.arPinsEnabled = !this.arPinsEnabled;
      arBtn.classList.toggle('active-sky', this.arPinsEnabled);
      this.landmarkLayer.style.display = this.arPinsEnabled ? 'block' : 'none';
      this.showToast(this.arPinsEnabled ? '3D名所ARガイド ON' : '3D名所ARガイド OFF');
    });

    // Toggle On-Screen Touch Controls on Desktop
    const touchUiBtn = document.getElementById('btn-toggle-touch-ui');
    touchUiBtn.addEventListener('click', () => {
      const active = document.body.classList.toggle('show-touch-controls');
      touchUiBtn.classList.toggle('active-sky', active);
    });

    // Time of Day Slider & Presets
    const timeSlider = document.getElementById('slider-time-of-day');
    timeSlider.addEventListener('input', (e) => {
      this.setSolarTime(Number(e.target.value));
      document.querySelectorAll('.time-preset-btn').forEach((b) => b.classList.remove('active'));
    });

    document.querySelectorAll('.time-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const h = Number(btn.dataset.hour);
        timeSlider.value = String(h);
        this.setSolarTime(h);
        document.querySelectorAll('.time-preset-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    // Map Layer Mode (Pure Satellite vs Hybrid Roads/Labels vs Google 3D Tiles API Key)
    const satBtn = document.getElementById('btn-map-sat');
    const hybBtn = document.getElementById('btn-map-hybrid');
    satBtn.addEventListener('click', () => {
      this.terrain.setMapMode('satellite');
      satBtn.classList.add('active');
      hybBtn.classList.remove('active');
      this.showToast('実写衛星写真 + 3D標高モード');
    });
    hybBtn.addEventListener('click', () => {
      this.terrain.setMapMode('hybrid');
      hybBtn.classList.add('active');
      satBtn.classList.remove('active');
      this.showToast('Googleマップ風ハイブリッド道路・地名表示モード');
    });

    document.getElementById('btn-apply-google-key').addEventListener('click', () => {
      const key = document.getElementById('input-google-3dtiles-key').value.trim();
      if (!key) {
        this.showToast('Google Maps Platform APIキーを入力してください');
        return;
      }
      satBtn.classList.remove('active');
      hybBtn.classList.remove('active');
      this.terrain.setMapMode('google3dtiles', key);
      this.showToast('Google Photorealistic 3D Tiles ストリーミング開始');
    });

    // Cloud Presets
    document.querySelectorAll('.cloud-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.atmosphere.setCloudPreset(btn.dataset.cloud);
        document.querySelectorAll('.cloud-preset-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    // Flight Physics Mode (Skywalk FBW vs Pro Sim), Flaps, Gear, Pitch Invert
    const skyBtn = document.getElementById('btn-mode-skywalk');
    const proBtn = document.getElementById('btn-mode-pro');
    skyBtn.addEventListener('click', () => {
      this.flight.state.skywalkMode = true;
      skyBtn.classList.add('active');
      proBtn.classList.remove('active');
      this.showToast('空中散歩モード (Airbus FBW 安定アシスト)');
    });
    proBtn.addEventListener('click', () => {
      this.flight.state.skywalkMode = false;
      proBtn.classList.add('active');
      skyBtn.classList.remove('active');
      this.showToast('リアル物理操縦モード (Pro Aerodynamics)');
    });

    document.getElementById('btn-cycle-flaps').addEventListener('click', () => this.cycleFlaps());
    document.getElementById('btn-toggle-gear').addEventListener('click', () => this.toggleGear());

    const invBtn = document.getElementById('btn-invert-pitch');
    invBtn.addEventListener('click', () => {
      this.input.invertPitch = !this.input.invertPitch;
      invBtn.textContent = `ピッチ操作: ${this.input.invertPitch ? '反転' : '標準'}`;
      invBtn.classList.toggle('active', this.input.invertPitch);
    });
  }

  _renderDestinationCards() {
    const grid = document.getElementById('destinations-grid');
    grid.innerHTML = '';
    for (const dest of DESTINATIONS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.id = `dest-card-${dest.id}`;
      card.className = `dest-card${this.currentDestination?.id === dest.id ? ' current' : ''}`;
      card.innerHTML = `
        <div>
          <div class="dest-card-head">
            <div>
              <div class="dest-name">${dest.name}</div>
              <div class="dest-region">${dest.region}</div>
            </div>
            <span class="dest-badge">${dest.badge}</span>
          </div>
          <p class="dest-desc" style="margin-top: 7px">${dest.description}</p>
        </div>
        <div class="dest-meta">ALT ${dest.alt.toLocaleString()}m • ${dest.lat.toFixed(2)}°, ${dest.lon.toFixed(2)}°</div>
      `;
      card.addEventListener('click', () => {
        this.flyToDestination(dest, true);
        this.toggleModal('world-modal', false);
      });
      grid.appendChild(card);
    }
  }

  _renderAircraftSelectors() {
    const grid = document.getElementById('aircraft-cards-grid');
    const row = document.getElementById('aircraft-buttons-row');
    if (grid) grid.innerHTML = '';
    if (row) row.innerHTML = '';

    AIRCRAFT_TYPES.forEach((ac, idx) => {
      const isCurrent = this.airbus.aircraftTypeIndex === idx;

      if (grid) {
        const card = document.createElement('button');
        card.type = 'button';
        card.id = `aircraft-card-${ac.id}`;
        card.className = `dest-card${isCurrent ? ' current' : ''}`;
        card.innerHTML = `
          <div>
            <div class="dest-card-head">
              <div>
                <div class="dest-name">✈️ ${ac.name}</div>
                <div class="dest-region">${ac.category}</div>
              </div>
              <span class="dest-badge">${ac.badge}</span>
            </div>
            <p class="dest-desc" style="margin-top: 7px">${ac.specs}</p>
          </div>
          <div class="dest-meta">巡航最高 ${ac.physics.cruiseMaxKt} KT • ブースト ${ac.physics.boostMaxKt} KT</div>
        `;
        card.addEventListener('click', () => {
          this.selectAircraft(idx);
          this.toggleModal('aircraft-modal', false);
        });
        grid.appendChild(card);
      }

      if (row) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = `btn-aircraft-${ac.id}`;
        btn.className = `seg-btn${isCurrent ? ' active' : ''}`;
        btn.textContent = ac.shortName;
        btn.addEventListener('click', () => this.selectAircraft(idx));
        row.appendChild(btn);
      }
    });
  }

  selectAircraft(idxOrId) {
    const ac = this.airbus.setAircraftType(idxOrId);
    this.flight.setAircraftPhysicsProfile(ac.physics);
    this.cameraController.setMode(this.cameraController.modeIndex);
    this.avionics.update(this.flight.state, this.activeLandmarks, 0.1, true);

    const tagEl = document.getElementById('hud-aircraft-tag');
    if (tagEl) tagEl.textContent = `${ac.name.toUpperCase()} • 3D EARTH`;
    const btnLbl = document.getElementById('lbl-active-aircraft');
    if (btnLbl) btnLbl.textContent = ac.shortName;

    this._renderAircraftSelectors();
    this.audio.playAirbusChime();
    this.showToast(`✈️ 機体変更: ${ac.name} (${ac.category})`);
  }

  async _handlePlaceSearch() {
    const input = document.getElementById('place-search-input');
    const listEl = document.getElementById('search-results-list');
    const q = input.value.trim();
    if (!q) return;

    // Support direct "lat, lon" coordinate paste as well!
    const coordMatch = q.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      const lat = Number(coordMatch[1]);
      const lon = Number(coordMatch[2]);
      this.flyToCustomCoords(lat, lon, `${lat.toFixed(3)}, ${lon.toFixed(3)}`);
      this.toggleModal('world-modal', false);
      return;
    }

    listEl.innerHTML = '<span style="font-size: 12.5px; color: var(--accent-sky)">衛星座標を検索中...</span>';
    try {
      let places = null;
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          places = await res.json();
        }
      } catch {
        // Fallback to direct Nominatim HTTPS CORS query on static hosting
      }
      if (!places) {
        const directRes = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q)}`
        );
        const raw = await directRes.json();
        places = (raw || []).map((item) => ({
          name: item.display_name,
          shortName: (item.display_name || q).split(',')[0].trim(),
          lat: Number(item.lat),
          lon: Number(item.lon),
        }));
      }
      listEl.innerHTML = '';

      if (!places || places.length === 0) {
        listEl.innerHTML = '<span style="font-size: 12.5px; color: var(--text-secondary)">見つかりませんでした。別の都市名や名所で試してください。</span>';
        return;
      }

      // Immediately offer clickable hits AND auto-fly if single exact hit
      for (const p of places) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'search-hit-btn';
        btn.textContent = `✈️ ${p.shortName} (${p.lat.toFixed(2)}°, ${p.lon.toFixed(2)}°)`;
        btn.title = p.name;
        btn.addEventListener('click', () => {
          this.flyToCustomCoords(p.lat, p.lon, p.shortName);
          this.toggleModal('world-modal', false);
        });
        listEl.appendChild(btn);
      }
    } catch {
      listEl.innerHTML = '<span style="font-size: 12.5px; color: var(--text-secondary)">検索エラーが発生しました。</span>';
    }
  }

  flyToCustomCoords(lat, lon, shortName) {
    this.currentDestination = null;
    this.activeLandmarks = [{ name: shortName, lat, lon, alt: 120 }];
    this.terrain.clearAllTiles();
    this.airbus.clearTrails();

    // Start 4 km south heading North toward the searched target at scenic 1,250m altitude
    const startLat = lat - 0.032;
    this.flight.teleportTo({
      lat: startLat,
      lon,
      alt: 1350,
      heading: 0,
      speedKt: 215,
      label: shortName,
    });
    document.getElementById('hud-place-name').textContent = shortName;
    this._renderDestinationCards();
    this.audio.playAirbusChime();
    this.showToast(`${shortName} 上空へフライト開始`);
  }

  flyToDestination(dest, announce = true) {
    this.currentDestination = dest;
    this.activeLandmarks = [...(dest.landmarks || [])];
    this.terrain.clearAllTiles();
    this.airbus.clearTrails();

    this.flight.teleportTo({
      lat: dest.lat,
      lon: dest.lon,
      alt: dest.alt,
      heading: dest.heading,
      speedKt: dest.speedKt,
      label: dest.name,
    });

    if (typeof dest.sunHour === 'number') {
      this.setSolarTime(dest.sunHour);
      document.getElementById('slider-time-of-day').value = String(dest.sunHour);
    }

    document.getElementById('hud-place-name').textContent = dest.name;
    document.getElementById('throttle-slider').value = String(Math.round(this.flight.state.throttle * 100));
    this._renderDestinationCards();

    if (announce) {
      this.audio.playAirbusChime();
      this.showToast(`✈️ ${dest.name} (${dest.region}) へワープしました`);
    }
  }

  setSolarTime(hourFloat) {
    this.atmosphere.setTimeOfDay(hourFloat);
    // Slightly boost HDR exposure at night so stars, moonlit wings & glowing city lights shine cleanly
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.04, 1.32, this.atmosphere.nightFactor);

    const hrs = Math.floor(this.atmosphere.sunHour);
    const mins = Math.floor((this.atmosphere.sunHour - hrs) * 60);
    const formatted = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
    document.getElementById('hud-time').textContent = formatted;
    document.getElementById('lbl-setting-time').textContent = formatted;
  }

  selectCamera(idx) {
    const mode = this.cameraController.setMode(idx);
    this.audio.setInteriorMode(mode.interior);

    document.querySelectorAll('.cam-pill').forEach((el, i) => {
      el.classList.toggle('active', i === this.cameraController.modeIndex);
    });
    const activePill = document.getElementById(`btn-cam-${mode.id}`);
    activePill?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });

    this.showToast(`${mode.icon} 視点: ${mode.name}`);
  }

  toggleAutopilot() {
    this.flight.state.autopilot = !this.flight.state.autopilot;
    const on = this.flight.state.autopilot;
    document.getElementById('btn-autopilot').classList.toggle('active-emerald', on);
    document.getElementById('btn-touch-autopilot').classList.toggle('active-emerald', on);
    this.audio.playAirbusChime();
    this.showToast(on ? '🧭 自動遊覧クルーズ (AP1) ON — 客席やVRで景色を満喫できます' : '手動サイドスティック操縦');
  }

  toggleGear() {
    this.flight.state.gearDown = !this.flight.state.gearDown;
    const down = this.flight.state.gearDown;
    const btn = document.getElementById('btn-toggle-gear');
    btn.textContent = `ランディングギア: ${down ? 'DOWN (3 GREEN)' : 'UP'}`;
    btn.classList.toggle('active', down);
    this.showToast(down ? 'ランディングギア展開 (GEAR DOWN)' : 'ランディングギア格納 (GEAR UP)');
  }

  cycleFlaps() {
    this.flight.state.flapsIndex = (this.flight.state.flapsIndex + 1) % 5;
    const labels = ['0 (CLEAN)', '1 (SLATS)', '2 (APRCH)', '3 (LDG)', 'FULL'];
    const txt = labels[this.flight.state.flapsIndex];
    const btn = document.getElementById('btn-cycle-flaps');
    btn.textContent = `フラップ: ${txt}`;
    btn.classList.toggle('active', this.flight.state.flapsIndex > 0);
    this.showToast(`フラップ設定: ${txt}`);
  }

  toggleZenHud(forceState) {
    const next = typeof forceState === 'boolean' ? forceState : !document.body.classList.contains('zen-hud-hidden');
    document.body.classList.toggle('zen-hud-hidden', next);
    if (next) this.showToast('シネマ全画面モード (右上ボタンまたは H キーで復帰)');
  }

  toggleModal(id, forceOpen) {
    const el = document.getElementById(id);
    const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : !el.classList.contains('open');
    document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.remove('open'));
    if (shouldOpen) el.classList.add('open');
  }

  async toggleVrMode() {
    if (this.xrSession) {
      await this.xrSession.end();
      return;
    }
    if (this.stereoVrActive) {
      this.exitStereoVr();
      return;
    }

    // 1. Try Native WebXR Immersive VR first (Meta Quest 3 / Apple Vision Pro / PCVR Headsets)
    if (navigator.xr && typeof navigator.xr.isSessionSupported === 'function') {
      try {
        const supported = await navigator.xr.isSessionSupported('immersive-vr');
        if (supported) {
          const session = await navigator.xr.requestSession('immersive-vr', {
            optionalFeatures: ['local-floor', 'bounded-floor'],
          });
          this.xrSession = session;
          await this.renderer.xr.setSession(session);
          // Switch to immersive cockpit or passenger seat if currently on distant top-down
          if (this.cameraController.mode.id === 'topdown') {
            this.selectCamera(1); // Pilot 3D Cockpit
          }
          session.addEventListener('end', () => {
            this.xrSession = null;
            this._onResize();
          });
          return;
        }
      } catch {
        // Fallback seamlessly to Smartphone Stereo Split-Screen VR!
      }
    }

    // 2. Universal Smartphone / Browser Split-Screen Stereoscopic 3D VR Goggle Mode + Gyro Head-Tracking!
    await this.input.requestGyroPermission();
    this.input.recenterGyro();
    this.input.gyroVrHeadLookEnabled = true;
    this.stereoVrActive = true;
    document.body.classList.add('vr-stereo-active');

    // Engage Scenic Autopilot automatically if not flying manually so mobile VR users enjoy hands-free flight!
    if (!this.flight.state.autopilot) {
      this.flight.state.autopilot = true;
      document.getElementById('btn-autopilot').classList.add('active-emerald');
      document.getElementById('btn-touch-autopilot').classList.add('active-emerald');
    }
    // Default into 3D Cockpit or Passenger Window if currently in top-down satellite view
    if (this.cameraController.mode.id === 'topdown' || this.cameraController.mode.id === 'chase') {
      this.selectCamera(1); // Pilot 3D Cockpit in Stereo 3D!
    }

    this._onResize();
    this.showToast('🥽 二眼ステレオ3D VRモード ON (自動遊覧AP作動中)');
  }

  exitStereoVr() {
    this.stereoVrActive = false;
    this.input.gyroVrHeadLookEnabled = false;
    this.cameraController.gyroLookYaw = 0;
    this.cameraController.gyroLookPitch = 0;
    document.body.classList.remove('vr-stereo-active');
    this.renderer.setScissorTest(false);
    this._onResize();
    this.showToast('通常画面モードに戻りました');
  }

  showToast(message) {
    const banner = document.getElementById('toast-banner');
    banner.textContent = message;
    banner.classList.add('visible');
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => banner.classList.remove('visible'), 2900);
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const maxDpr = this.isSoftwareWebGL ? 1.0 : 2.0;
    this.renderer.setPixelRatio(Math.min(maxDpr, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h);
    this.renderer.setViewport(0, 0, w, h);
    if (this.composer && this.bloomPass) {
      this.composer.setSize(w, h);
      this.bloomPass.setSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
    }
    if (this.stereoVrActive) {
      this.stereoEffect.setSize(w, h);
    }
    this.cameraController.updateAspectAndFov(w, h);
  }

  _updateHudDom() {
    const s = this.flight.state;
    document.getElementById('hud-speed-kt').textContent = String(Math.round(s.speedKt));
    document.getElementById('hud-alt-m').textContent = Math.round(s.altitudeM).toLocaleString();
    document.getElementById('hud-hdg').textContent = `${String(Math.round(s.headingDeg) % 360).padStart(3, '0')}°`;

    const thrPct = Math.round(s.throttle * 100);
    document.getElementById('lbl-throttle-pct').textContent = `${thrPct}%`;
    const slider = document.getElementById('throttle-slider');
    if (document.activeElement !== slider) {
      slider.value = String(thrPct);
    }
  }

  _updateArLandmarks() {
    if (!this.arPinsEnabled || this.stereoVrActive || this.renderer.xr.isPresenting) {
      this.landmarkLayer.style.display = 'none';
      return;
    }
    this.landmarkLayer.style.display = 'block';

    while (this._arPinEls.length < this.activeLandmarks.length) {
      const el = document.createElement('div');
      el.className = 'ar-pin';
      el.innerHTML = `
        <div class="ar-pin-card">
          <span class="ar-pin-title"></span>
          <span class="ar-pin-dist"></span>
        </div>
        <div class="ar-pin-stem"></div>
        <div class="ar-pin-dot"></div>
      `;
      this.landmarkLayer.appendChild(el);
      this._arPinEls.push(el);
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    const projVec = new THREE.Vector3();

    for (let i = 0; i < this._arPinEls.length; i++) {
      const el = this._arPinEls[i];
      const lm = this.activeLandmarks[i];
      if (!lm) {
        el.style.display = 'none';
        continue;
      }

      const world = this.projection.latLonToWorld(lm.lat, lm.lon, (lm.alt || 50) + 45);
      projVec.set(world.x, world.y, world.z);
      const distKm = projVec.distanceTo(this.camera.position) / 1000;

      if (distKm > 34 || distKm < 0.12) {
        el.style.display = 'none';
        continue;
      }

      projVec.project(this.camera);
      if (projVec.z > 1.0 || projVec.x < -0.95 || projVec.x > 0.95 || projVec.y < -0.92 || projVec.y > 0.92) {
        el.style.display = 'none';
        continue;
      }

      const sx = (projVec.x * 0.5 + 0.5) * w;
      const sy = (-projVec.y * 0.5 + 0.5) * h;

      el.style.display = 'flex';
      el.style.left = `${sx}px`;
      el.style.top = `${sy}px`;
      el.style.opacity = String(THREE.MathUtils.clamp(1.25 - distKm / 30, 0.28, 0.96));
      el.querySelector('.ar-pin-title').textContent = lm.name;
      el.querySelector('.ar-pin-dist').textContent = `${distKm.toFixed(1)}km`;
    }
  }

  _updateMinimap(dt) {
    this._minimapTimer += dt;
    if (this._minimapTimer < 0.22) return;
    this._minimapTimer = 0;

    const ctx = this.minimapCtx;
    const s = this.flight.state;
    const z = 10;
    const tf = GeoProjection.latLonToTileFloat(s.lat, s.lon, z);
    const centerTx = Math.floor(tf.x);
    const centerTy = Math.floor(tf.y);
    const fracX = tf.x - centerTx;
    const fracY = tf.y - centerTy;

    ctx.fillStyle = '#0a1b2e';
    ctx.fillRect(0, 0, 240, 240);

    const tilePx = 220;
    const maxCoord = 1 << z;

    for (let dy = -1; dy <= 1; dy++) {
      const ty = centerTy + dy;
      if (ty < 0 || ty >= maxCoord) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const tx = (((centerTx + dx) % maxCoord) + maxCoord) % maxCoord;
        const key = `${z}/${tx}/${ty}`;
        let entry = this._minimapTileCache.get(key);
        if (!entry) {
          entry = { img: null, loading: true };
          if (this._minimapTileCache.size > 54) {
            const firstKey = this._minimapTileCache.keys().next().value;
            this._minimapTileCache.delete(firstKey);
          }
          this._minimapTileCache.set(key, entry);
          fetchBundledTileDataUri('sat', z, tx, ty).then((uri) => {
            if (!uri) return;
            const img = new Image();
            img.src = uri;
            entry.img = img;
          });
        }
        if (entry.img && entry.img.complete && entry.img.naturalWidth > 0) {
          if (dx === 0 && dy === 0) {
            this.avionics.liveSatelliteImage = entry.img;
          }
          const drawX = 120 + (dx - fracX) * tilePx;
          const drawY = 120 + (dy - fracY) * tilePx;
          ctx.drawImage(entry.img, drawX, drawY, tilePx + 0.5, tilePx + 0.5);
        }
      }
    }

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(120, 120, 56, 0, Math.PI * 2);
    ctx.stroke();

    for (const lm of this.activeLandmarks) {
      const ltf = GeoProjection.latLonToTileFloat(lm.lat, lm.lon, z);
      const lx = 120 + (ltf.x - tf.x) * tilePx;
      const ly = 120 + (ltf.y - tf.y) * tilePx;
      if (Math.hypot(lx - 120, ly - 120) < 110) {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.save();
    ctx.translate(120, 120);
    ctx.rotate(THREE.MathUtils.degToRad(s.headingDeg));

    ctx.strokeStyle = 'rgba(46, 255, 123, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -88);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(13, 4);
    ctx.lineTo(3, 4);
    ctx.lineTo(5, 12);
    ctx.lineTo(-5, 12);
    ctx.lineTo(-3, 4);
    ctx.lineTo(-13, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  _tick(nowMs) {
    try {
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - this._lastTimestamp) * 0.001));
      this._lastTimestamp = nowMs;
      this._frameId++;

      const controls = this.input.pollControls(this.xrSession);

      const originShift = this.flight.update(controls, dt);
      if (originShift.recentered) {
        this.atmosphere.shiftOrigin(originShift.dx, originShift.dz);
        this.airbus.shiftTrailsOrigin(originShift.dx, originShift.dz);
        this.cameraController.shiftOrigin(originShift.dx, originShift.dz);
        this.terrain.rebuildForNewOrigin();
      }

      this.airbus.root.position.copy(this.flight.position);
      this.airbus.root.quaternion.copy(this.flight.quaternion);
      this.airbus.update(this.flight.state, this.atmosphere.nightFactor, dt);

      const isXr = this.renderer.xr.isPresenting;
      this.cameraController.update(this.flight.position, this.flight.quaternion, isXr, dt);

      const camWorldPos = new THREE.Vector3();
      this.camera.getWorldPosition(camWorldPos);
      this.atmosphere.update(this.flight.position, camWorldPos, dt);
      this.terrain.update(this.flight.position, camWorldPos, this.atmosphere, dt, this._frameId);

      this.avionics.update(this.flight.state, this.activeLandmarks, dt);
      this.audio.update(this.flight.state);
      this._updateHudDom();
      this._updateArLandmarks();
      this._updateMinimap(dt);

      if (isXr) {
        this.renderer.render(this.scene, this.camera);
      } else if (this.stereoVrActive) {
        this.stereoEffect.render(this.scene, this.camera);
      } else if (this.useBloomComposer && this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    } catch (err) {
      console.error('[SkywalkSim] Frame recovery:', err);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new SkywalkSimulatorApp();
});
