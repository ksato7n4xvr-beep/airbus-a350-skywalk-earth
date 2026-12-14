import * as THREE from 'three';

// 8-Mode Multi-Perspective Camera & VR Head-Rig Controller
// Adapts FOV intelligently for PC Widescreen, Smartphone Landscape, Smartphone Portrait (9:16),
// WebXR Immersive VR Headsets, and Smartphone Split-Screen Stereo Cardboard VR!

export const CAMERA_MODES = [
  {
    id: 'chase',
    name: '機体上部チェイス',
    shortName: '機体上・後方',
    icon: '✈️',
    interior: false,
    near: 1.2,
    baseFov: 52,
  },
  {
    id: 'cockpit',
    name: 'パイロット視点',
    shortName: 'パイロット',
    icon: '👨‍✈️',
    interior: true,
    near: 0.08,
    baseFov: 64,
  },
  {
    id: 'cabin_wing',
    name: '客席・主翼窓 28K',
    shortName: '客席(主翼)',
    icon: '🪟',
    interior: true,
    near: 0.06,
    baseFov: 73,
  },
  {
    id: 'cabin_front',
    name: '客席・エンジン前 6A',
    shortName: '客席(エンジン)',
    icon: '💺',
    interior: true,
    near: 0.06,
    baseFov: 68,
  },
  {
    id: 'tailcam',
    name: '垂直尾翼カメラ (A350実機風)',
    shortName: '尾翼カメラ',
    icon: '📹',
    interior: false,
    near: 0.65,
    baseFov: 58,
  },
  {
    id: 'topdown',
    name: '真上・衛星マップ視点',
    shortName: '真上・衛星',
    icon: '🛰️',
    interior: false,
    near: 2.5,
    baseFov: 54,
  },
  {
    id: 'skywalk',
    name: '空中散歩・先端パノラマ',
    shortName: '空中散歩',
    icon: '🌤️',
    interior: false,
    near: 0.8,
    baseFov: 64,
  },
  {
    id: 'orbit',
    name: '自由360°シネマ視点',
    shortName: '自由360°',
    icon: '🎥',
    interior: false,
    near: 1.0,
    baseFov: 50,
  },
];

export class CameraController {
  constructor(camera, scene, airbus) {
    this.camera = camera;
    this.scene = scene;
    this.airbus = airbus;

    // VR Rig parents the camera so WebXR 6-DOF head tracking & Mobile Stereo VR ride smoothly with the Airbus
    this.vrRig = new THREE.Group();
    this.scene.add(this.vrRig);
    this.vrRig.add(this.camera);

    this.modeIndex = 0;
    this.mode = CAMERA_MODES[0];

    // User free-look / orbit offsets (radians) & zoom multiplier
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.orbitDistance = 82;

    // Optional smartphone gyroscope head-look offset (radians)
    this.gyroLookYaw = 0;
    this.gyroLookPitch = 0;
    this.gyroLookRoll = 0;

    this._smoothedPos = new THREE.Vector3();
    this._smoothedQuat = new THREE.Quaternion();
    this._initialized = false;

    this.setMode('chase');
  }

  setMode(modeIdOrIndex) {
    let idx =
      typeof modeIdOrIndex === 'number'
        ? ((modeIdOrIndex % CAMERA_MODES.length) + CAMERA_MODES.length) % CAMERA_MODES.length
        : CAMERA_MODES.findIndex((m) => m.id === modeIdOrIndex);
    if (idx < 0) idx = 0;

    this.modeIndex = idx;
    this.mode = CAMERA_MODES[idx];

    // Reset free-look angles to cinematic defaults framing interior + exterior together!
    if (this.mode.id === 'cockpit') {
      this.lookYaw = -0.02;
      this.lookPitch = -0.105; // frames EFB, SVS PFD, ND+VD, ECAM, unobstructed FCU, sculpted left side-stick & panoramic windshield!
    } else if (this.mode.id === 'cabin_wing') {
      // Seat 28K: Simultaneously frames 13.3" live-satellite IFE on left + overhead bins/LED coves + smooth window + full swept wing & Sharklet!
      this.lookYaw = -0.75;
      this.lookPitch = -0.025;
    } else if (this.mode.id === 'cabin_front') {
      // Seat 6A: Looks aft-left through the curved panoramic window straight into the spinning 22-blade Rolls-Royce Trent XWB turbofan & chrome lip!
      this.lookYaw = 2.38;
      this.lookPitch = -0.2;
    } else if (this.mode.id === 'orbit') {
      this.lookYaw = 0.65;
      this.lookPitch = 0.18;
      this.orbitDistance = 76;
    } else if (this.mode.id === 'chase') {
      this.lookYaw = 0;
      this.lookPitch = 0.08;
      this.orbitDistance = 78;
    } else {
      this.lookYaw = 0;
      this.lookPitch = 0;
    }

    this.airbus.configureForCameraMode(this.mode.id);
    this.updateAspectAndFov(window.innerWidth, window.innerHeight);
    this._initialized = false;
    return this.mode;
  }

  nextMode(step = 1) {
    return this.setMode(this.modeIndex + step);
  }

  addLookDelta(dYawRad, dPitchRad) {
    this.lookYaw += dYawRad;
    this.lookPitch = THREE.MathUtils.clamp(this.lookPitch + dPitchRad, -1.35, 1.35);
  }

  addZoomDelta(factor) {
    this.orbitDistance = THREE.MathUtils.clamp(this.orbitDistance * factor, 28, 320);
  }

  updateAspectAndFov(width, height) {
    const aspect = Math.max(0.35, width / Math.max(1, height));
    this.camera.aspect = aspect;
    this.camera.near = this.mode.near;
    this.camera.far = 290000;

    let targetFov = this.mode.baseFov;
    if (aspect < 1.0) {
      const portraitBoost = THREE.MathUtils.clamp((1.0 / aspect - 1.0) * 24.0, 0, 26.0);
      targetFov = Math.min(88, this.mode.baseFov + portraitBoost);
    }
    this.camera.fov = targetFov;
    this.camera.updateProjectionMatrix();
  }

  shiftOrigin(dx, dz) {
    this._smoothedPos.x -= dx;
    this._smoothedPos.z -= dz;
    this.vrRig.position.x -= dx;
    this.vrRig.position.z -= dz;
  }

  update(aircraftPos, aircraftQuat, isWebXrPresenting, dt) {
    const modeId = this.mode.id;
    const totalYaw = this.lookYaw + this.gyroLookYaw;
    const totalPitch = THREE.MathUtils.clamp(this.lookPitch + this.gyroLookPitch, -1.42, 1.42);

    if (isWebXrPresenting) {
      const localAnchor = new THREE.Vector3();
      if (modeId === 'cockpit') localAnchor.set(-0.54, 1.05, -29.22);
      else if (modeId === 'cabin_wing') localAnchor.set(2.34, 0.72, 16.5);
      else if (modeId === 'cabin_front') localAnchor.set(-2.34, 0.42, -15.8);
      else if (modeId === 'tailcam') localAnchor.set(0, 14.5, 31.8);
      else if (modeId === 'skywalk') localAnchor.set(0, -0.35, -35.2);
      else localAnchor.set(0, 6.2, 12.0);

      const worldAnchor = localAnchor.applyQuaternion(aircraftQuat).add(aircraftPos);
      this.vrRig.position.copy(worldAnchor);
      this.vrRig.quaternion.copy(aircraftQuat);
      return;
    }

    this.vrRig.position.set(0, 0, 0);
    this.vrRig.quaternion.identity();

    if (modeId === 'cockpit' || modeId === 'cabin_wing' || modeId === 'cabin_front' || modeId === 'tailcam' || modeId === 'skywalk') {
      const localEye = new THREE.Vector3();
      let basePitch = 0;

      if (modeId === 'cockpit') {
        localEye.set(-0.54, 1.05, -29.22);
      } else if (modeId === 'cabin_wing') {
        localEye.set(2.34, 0.72, 16.5);
      } else if (modeId === 'cabin_front') {
        localEye.set(-2.34, 0.42, -15.8);
      } else if (modeId === 'tailcam') {
        // Real Airbus A350 ETACS vertical stabilizer tip camera looking forward along fuselage & wings
        localEye.set(0, 14.48, 31.85);
        basePitch = -0.17;
      } else if (modeId === 'skywalk') {
        localEye.set(0, -0.3, -35.4);
        basePitch = -0.05;
      }

      const worldEye = localEye.applyQuaternion(aircraftQuat).add(aircraftPos);
      const headEuler = new THREE.Euler(basePitch + totalPitch, totalYaw, this.gyroLookRoll, 'YXZ');
      const headQuat = new THREE.Quaternion().setFromEuler(headEuler);

      this.camera.position.copy(worldEye);
      this.camera.quaternion.copy(aircraftQuat).multiply(headQuat);
      this._smoothedPos.copy(worldEye);
      this._smoothedQuat.copy(this.camera.quaternion);
      this._initialized = true;
      return;
    }

    if (modeId === 'topdown') {
      // High Satellite Overhead Drone View: tracks aircraft heading gently from 220m above
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(aircraftQuat);
      const headingYaw = Math.atan2(-fwd.x, -fwd.z); // 0 when facing -Z
      const height = this.orbitDistance * 2.65;
      const backOffset = height * 0.28;

      const targetPos = new THREE.Vector3(
        aircraftPos.x + Math.sin(headingYaw + totalYaw) * backOffset,
        aircraftPos.y + height,
        aircraftPos.z + Math.cos(headingYaw + totalYaw) * backOffset
      );

      this.camera.position.copy(targetPos);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(aircraftPos.x, aircraftPos.y, aircraftPos.z);
      return;
    }

    // 'chase' or 'orbit' third-person exterior camera
    if (modeId === 'chase') {
      const dist = this.orbitDistance;
      // Orbit around aircraft in horizon-stabilized aircraft heading frame
      const orbitEuler = new THREE.Euler(-totalPitch, totalYaw, 0, 'YXZ');
      const localOffset = new THREE.Vector3(0, 14.5, dist).applyEuler(orbitEuler);

      // Blend 70% aircraft quaternion with 30% horizon-level yaw so rolling feels dynamic without disorienting!
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(aircraftQuat);
      const flatHeadingQuat = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0, Math.atan2(-fwd.x, -fwd.z), 0, 'YXZ')
      );
      const chaseFrameQuat = flatHeadingQuat.clone().slerp(aircraftQuat, 0.42);

      const desiredPos = localOffset.applyQuaternion(chaseFrameQuat).add(aircraftPos);
      if (!this._initialized) {
        this._smoothedPos.copy(desiredPos);
        this._initialized = true;
      } else {
        this._smoothedPos.lerp(desiredPos, Math.min(1, dt * 8.5));
      }

      this.camera.position.copy(this._smoothedPos);
      const upVec = new THREE.Vector3(0, 1, 0).applyQuaternion(chaseFrameQuat.slerp(flatHeadingQuat, 0.55));
      this.camera.up.copy(upVec);
      const lookTarget = new THREE.Vector3(0, 2.2, -8.0).applyQuaternion(aircraftQuat).add(aircraftPos);
      this.camera.lookAt(lookTarget);
      this.camera.up.set(0, 1, 0);
      return;
    }

    // Free 360 Cinema Orbit mode (world-horizon stabilized)
    const r = this.orbitDistance;
    const cosP = Math.cos(totalPitch);
    const offset = new THREE.Vector3(
      Math.sin(totalYaw) * cosP * r,
      Math.sin(totalPitch) * r + 8.0,
      Math.cos(totalYaw) * cosP * r
    );
    this.camera.position.copy(aircraftPos).add(offset);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(aircraftPos.x, aircraftPos.y + 1.5, aircraftPos.z);
  }
}
