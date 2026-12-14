// Unified Cross-Platform Input Manager
// Supports:
// - PC Keyboard (WASD / Arrow keys, Q/E rudder, Shift/Ctrl throttle, Space boost, 1-8/C cameras, P autopilot, G gear, F flaps, M map, V VR, H Zen HUD)
// - Mouse & Multi-Touch 360° Free-Look / Camera Orbit + Wheel & Pinch Zoom
// - Responsive Virtual Multi-Touch Airbus Side-Stick & Vertical Throttle Slider (Landscape & Portrait)
// - Smartphone Gyroscope Tilt Steering & VR 3-DOF Gyro Head-Tracking (with iOS DeviceOrientation permission flow)
// - PS5 DualSense / Xbox Gamepad API + WebXR VR Controller Thumbsticks!

export class InputManager {
  constructor(canvas, cameraController, callbacks = {}) {
    this.canvas = canvas;
    this.cameraController = cameraController;
    this.callbacks = callbacks;

    this.keys = new Set();
    this.invertPitch = false;

    // Virtual Touch Side-Stick state (-1..+1)
    this.stickRoll = 0;
    this.stickPitch = 0;
    this._stickPointerId = null;
    this._stickOrigin = { x: 0, y: 0 };

    // Virtual Throttle Slider override
    this._pendingThrottleDirect = null;
    this.touchBoost = false;

    // Smartphone Gyroscope state
    this.gyroSteerEnabled = false;
    this.gyroVrHeadLookEnabled = false;
    this._gyroZero = null;
    this._gyroSteerRoll = 0;
    this._gyroSteerPitch = 0;

    // Pointer look / pinch zoom tracking on main 3D canvas
    this._lookPointers = new Map();
    this._lastPinchDist = null;

    this._prevGamepadButtons = [];

    this._bindKeyboard();
    this._bindCanvasLookAndZoom();
    this._bindDeviceOrientation();
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      // Ignore hotkeys when typing in place search box or API key input
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;

      const code = e.code;
      this.keys.add(code);

      if (code >= 'Digit1' && code <= 'Digit8') {
        const idx = Number(code.replace('Digit', '')) - 1;
        this.callbacks.onSelectCamera?.(idx);
      } else if (code === 'KeyC') {
        this.callbacks.onCycleCamera?.();
      } else if (code === 'KeyP') {
        this.callbacks.onToggleAutopilot?.();
      } else if (code === 'KeyG') {
        this.callbacks.onToggleGear?.();
      } else if (code === 'KeyF') {
        this.callbacks.onCycleFlaps?.();
      } else if (code === 'KeyM') {
        this.callbacks.onToggleWorldModal?.();
      } else if (code === 'KeyV') {
        this.callbacks.onToggleVr?.();
      } else if (code === 'KeyH') {
        this.callbacks.onToggleZenHud?.();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this._lookPointers.clear();
      this._lastPinchDist = null;
      this.stickRoll = 0;
      this.stickPitch = 0;
      this._stickPointerId = null;
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.keys.clear();
        this._lookPointers.clear();
        this._lastPinchDist = null;
      }
    });
  }

  _bindCanvasLookAndZoom() {
    this.canvas.addEventListener('pointerdown', (e) => {
      try {
        this.canvas.setPointerCapture?.(e.pointerId);
      } catch {}
      this._lookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._lookPointers.size === 2) {
        const pts = Array.from(this._lookPointers.values());
        this._lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this._lookPointers.has(e.pointerId)) return;
      const prev = this._lookPointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      prev.x = e.clientX;
      prev.y = e.clientY;

      if (this._lookPointers.size === 1) {
        const sens = 0.0042;
        this.cameraController.addLookDelta(-dx * sens, -dy * sens);
      } else if (this._lookPointers.size === 2) {
        const pts = Array.from(this._lookPointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this._lastPinchDist && dist > 10) {
          const ratio = this._lastPinchDist / dist;
          this.cameraController.addZoomDelta(ratio);
        }
        this._lastPinchDist = dist;
      }
    });

    const endLook = (e) => {
      this._lookPointers.delete(e.pointerId);
      if (this._lookPointers.size < 2) this._lastPinchDist = null;
    };
    this.canvas.addEventListener('pointerup', endLook);
    this.canvas.addEventListener('pointercancel', endLook);
    this.canvas.addEventListener('lostpointercapture', endLook);

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.09 : 0.91;
        this.cameraController.addZoomDelta(factor);
      },
      { passive: false }
    );
  }

  bindVirtualControls(stickZoneEl, stickKnobEl, throttleInputEl) {
    if (stickZoneEl && stickKnobEl) {
      const maxRadius = 46;

      const updateStick = (clientX, clientY) => {
        const dx = clientX - this._stickOrigin.x;
        const dy = clientY - this._stickOrigin.y;
        const dist = Math.hypot(dx, dy);
        const clampedDist = Math.min(maxRadius, dist);
        const angle = Math.atan2(dy, dx);
        const kx = Math.cos(angle) * clampedDist;
        const ky = Math.sin(angle) * clampedDist;

        stickKnobEl.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;

        this.stickRoll = kx / maxRadius;
        // Dragging down (+ky) pulls stick back -> pitch up (+1), unless inverted
        const rawPitch = ky / maxRadius;
        this.stickPitch = this.invertPitch ? -rawPitch : rawPitch;
      };

      stickZoneEl.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        stickZoneEl.setPointerCapture?.(e.pointerId);
        this._stickPointerId = e.pointerId;
        const rect = stickZoneEl.getBoundingClientRect();
        this._stickOrigin = {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        };
        updateStick(e.clientX, e.clientY);
      });

      stickZoneEl.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this._stickPointerId) return;
        e.stopPropagation();
        updateStick(e.clientX, e.clientY);
      });

      const resetStick = (e) => {
        if (e.pointerId !== this._stickPointerId) return;
        this._stickPointerId = null;
        this.stickRoll = 0;
        this.stickPitch = 0;
        stickKnobEl.style.transform = 'translate(-50%, -50%)';
      };

      stickZoneEl.addEventListener('pointerup', resetStick);
      stickZoneEl.addEventListener('pointercancel', resetStick);
    }

    if (throttleInputEl) {
      throttleInputEl.addEventListener('input', (e) => {
        this._pendingThrottleDirect = Number(e.target.value) / 100;
      });
    }
  }

  async requestGyroPermission() {
    if (
      typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function'
    ) {
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        return res === 'granted';
      } catch {
        return false;
      }
    }
    return true;
  }

  recenterGyro() {
    this._gyroZero = null;
  }

  _bindDeviceOrientation() {
    window.addEventListener('deviceorientation', (e) => {
      if (e.alpha == null || e.beta == null || e.gamma == null) return;
      if (!this.gyroSteerEnabled && !this.gyroVrHeadLookEnabled) return;

      const isLandscape = window.innerWidth > window.innerHeight;
      if (!this._gyroZero) {
        this._gyroZero = { alpha: e.alpha, beta: e.beta, gamma: e.gamma };
      }

      const dAlpha = (((e.alpha - this._gyroZero.alpha + 540) % 360) - 180) * (Math.PI / 180);
      const dBeta = (e.beta - this._gyroZero.beta) * (Math.PI / 180);
      const dGamma = (e.gamma - this._gyroZero.gamma) * (Math.PI / 180);

      if (this.gyroVrHeadLookEnabled) {
        // 3-DOF VR Head-Tracking for Smartphone Stereo VR Goggles
        this.cameraController.gyroLookYaw = dAlpha;
        this.cameraController.gyroLookPitch = isLandscape ? dGamma * 0.85 : dBeta * 0.85;
      } else {
        this.cameraController.gyroLookYaw = 0;
        this.cameraController.gyroLookPitch = 0;
      }

      if (this.gyroSteerEnabled) {
        const tiltRoll = isLandscape ? dBeta : dGamma;
        const tiltPitch = isLandscape ? -dGamma : dBeta;
        this._gyroSteerRoll = Math.max(-1, Math.min(1, tiltRoll * 1.9));
        this._gyroSteerPitch = Math.max(-1, Math.min(1, tiltPitch * 1.9));
      } else {
        this._gyroSteerRoll = 0;
        this._gyroSteerPitch = 0;
      }
    });
  }

  pollControls(xrSession = null) {
    let pitch = 0;
    let roll = 0;
    let yaw = 0;
    let throttleDelta = 0;
    let boost = this.touchBoost;

    // 1. Keyboard
    const pitchSign = this.invertPitch ? -1 : 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) pitch += 1.0 * pitchSign;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) pitch -= 1.0 * pitchSign;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) roll += 1.0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) roll -= 1.0;
    if (this.keys.has('KeyE')) yaw += 1.0;
    if (this.keys.has('KeyQ')) yaw -= 1.0;

    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('Equal')) {
      throttleDelta += 0.38;
    }
    if (this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('Minus')) {
      throttleDelta -= 0.38;
    }
    if (this.keys.has('Space')) {
      boost = true;
    }

    // 2. Virtual Touch Side-Stick & Gyro Tilt Steering
    roll += this.stickRoll + this._gyroSteerRoll;
    pitch += this.stickPitch + this._gyroSteerPitch;

    // 3. PS5 DualSense / Xbox HTML5 Gamepad Support!
    const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of gamepads) {
      if (!gp || !gp.connected) continue;
      const deadzone = (v) => (Math.abs(v) < 0.12 ? 0 : v);
      roll += deadzone(gp.axes[0] || 0);
      pitch += deadzone(gp.axes[1] || 0) * pitchSign;

      // Right stick controls free head-look / camera orbit!
      const rx = deadzone(gp.axes[2] || 0);
      const ry = deadzone(gp.axes[3] || 0);
      if (rx !== 0 || ry !== 0) {
        this.cameraController.addLookDelta(-rx * 0.035, -ry * 0.035);
      }

      // R2 (btn 7) / L2 (btn 6) triggers for smooth throttle, L1 (4) / R1 (5) for rudder yaw
      if (gp.buttons[7]?.value > 0.08) throttleDelta += gp.buttons[7].value * 0.55;
      if (gp.buttons[6]?.value > 0.08) throttleDelta -= gp.buttons[6].value * 0.55;
      if (gp.buttons[4]?.pressed) yaw -= 0.85;
      if (gp.buttons[5]?.pressed) yaw += 0.85;
      if (gp.buttons[0]?.pressed) boost = true; // Cross / A button boost

      // Edge-triggered button actions: Triangle/Y (3) = Cycle Camera, Square/X (2) = Autopilot
      if (gp.buttons[3]?.pressed && !this._prevGamepadButtons[3]) {
        this.callbacks.onCycleCamera?.();
      }
      if (gp.buttons[2]?.pressed && !this._prevGamepadButtons[2]) {
        this.callbacks.onToggleAutopilot?.();
      }
      this._prevGamepadButtons = gp.buttons.map((b) => Boolean(b?.pressed));
      break;
    }

    // 4. WebXR VR Headset Controller Thumbsticks (Meta Quest / Vision Pro / PCVR)
    if (xrSession && xrSession.inputSources) {
      for (const src of xrSession.inputSources) {
        if (!src.gamepad) continue;
        const axes = src.gamepad.axes;
        const axX = axes[2] ?? axes[0] ?? 0;
        const axY = axes[3] ?? axes[1] ?? 0;
        if (src.handedness === 'right' || xrSession.inputSources.length === 1) {
          if (Math.abs(axX) > 0.15) roll += axX;
          if (Math.abs(axY) > 0.15) pitch += axY * pitchSign;
        } else if (src.handedness === 'left') {
          if (Math.abs(axY) > 0.18) throttleDelta -= axY * 0.45;
          if (Math.abs(axX) > 0.18) yaw += axX;
        }
      }
    }

    const throttleDirect = this._pendingThrottleDirect;
    this._pendingThrottleDirect = null;

    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      roll: Math.max(-1, Math.min(1, roll)),
      yaw: Math.max(-1, Math.min(1, yaw)),
      throttleDelta,
      throttleDirect,
      boost,
    };
  }
}
