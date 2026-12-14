import * as THREE from 'three';

// Airbus A350-900 XWB Fly-By-Wire (FBW) & Aerodynamic Flight Model
// Supports:
// 1. Skywalk Mode (空中散歩 FBW): Smooth Airbus Normal Law envelope protection, auto-coordinated turns,
//    effortless altitude stability, and optional hands-free Scenic Orbit Autopilot.
// 2. Pro Sim Mode (リアル操縦): True lift/drag/thrust/gravity vector physics, bank lift-loss, flaps & gear drag, and terrain touchdown.

const KT_TO_MPS = 0.514444;
const MPS_TO_KT = 1.943844;

export class FlightDynamics {
  constructor(projection, terrain) {
    this.projection = projection;
    this.terrain = terrain;

    this.position = new THREE.Vector3(0, 4350, 0);
    this.quaternion = new THREE.Quaternion();
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');

    this.state = {
      lat: 35.432,
      lon: 138.765,
      altitudeM: 4350,
      groundElevationM: 900,
      altitudeAGL: 3450,
      speedKt: 230,
      verticalSpeedMps: 0,
      headingDeg: 198,
      pitchRad: 0.02,
      rollRad: 0.0,
      throttle: 0.54,
      pitchInput: 0,
      rollInput: 0,
      yawInput: 0,
      flapsIndex: 0, // 0..4
      gearDown: false,
      skywalkMode: true,
      autopilot: false,
      boostActive: false,
      paused: false,
      locationLabel: '富士山 & 富士五湖',
    };

    this._autopilotPhase = 0;
    this._smoothedPitchIn = 0;
    this._smoothedRollIn = 0;
    this._smoothedYawIn = 0;
  }

  teleportTo({ lat, lon, alt, heading, speedKt = 220, label = '' }) {
    this.projection.setOrigin(lat, lon);
    this.position.set(0, alt, 0);

    const yawRad = -THREE.MathUtils.degToRad(heading); // 0 deg = North (-Z), 90 deg = East (+X) -> Y rotation = -90 deg
    this.state.lat = lat;
    this.state.lon = lon;
    this.state.altitudeM = alt;
    this.state.headingDeg = ((heading % 360) + 360) % 360;
    this.state.pitchRad = 0.015;
    this.state.rollRad = 0.0;
    this.state.speedKt = speedKt;
    this.state.throttle = THREE.MathUtils.clamp((speedKt - 110) / 360, 0.25, 0.85);
    this.state.gearDown = false;
    this.state.flapsIndex = 0;
    if (label) this.state.locationLabel = label;

    this._euler.set(this.state.pitchRad, yawRad, this.state.rollRad, 'YXZ');
    this.quaternion.setFromEuler(this._euler);
  }

  update(controls, dt) {
    if (this.state.paused) return { recentered: false, dx: 0, dz: 0 };

    const clampedDt = Math.min(0.05, dt);

    // Smooth pilot inputs (keyboard + touch stick + gyro + gamepad + VR thumbstick)
    let targetPitchIn = THREE.MathUtils.clamp(controls.pitch, -1, 1);
    let targetRollIn = THREE.MathUtils.clamp(controls.roll, -1, 1);
    let targetYawIn = THREE.MathUtils.clamp(controls.yaw, -1, 1);

    // Disengage autopilot automatically if user strongly moves stick
    if (this.state.autopilot && (Math.abs(targetPitchIn) > 0.45 || Math.abs(targetRollIn) > 0.45)) {
      this.state.autopilot = false;
    }

    // Scenic Skywalk Autopilot: smooth panoramic figure/orbit cruise
    if (this.state.autopilot) {
      this._autopilotPhase += clampedDt * 0.16;
      const desiredRoll = Math.sin(this._autopilotPhase) * 0.24; // gentle +-14 deg scenic bank
      const desiredAltOffset = Math.cos(this._autopilotPhase * 0.7) * 0.015;
      targetRollIn = THREE.MathUtils.clamp((desiredRoll - this.state.rollRad) * 1.8, -0.5, 0.5);
      targetPitchIn = THREE.MathUtils.clamp((desiredAltOffset - this.state.pitchRad) * 2.2, -0.35, 0.35);
    }

    this._smoothedPitchIn = THREE.MathUtils.lerp(this._smoothedPitchIn, targetPitchIn, Math.min(1, clampedDt * 6.5));
    this._smoothedRollIn = THREE.MathUtils.lerp(this._smoothedRollIn, targetRollIn, Math.min(1, clampedDt * 6.5));
    this._smoothedYawIn = THREE.MathUtils.lerp(this._smoothedYawIn, targetYawIn, Math.min(1, clampedDt * 5.0));

    this.state.pitchInput = this._smoothedPitchIn;
    this.state.rollInput = this._smoothedRollIn;
    this.state.yawInput = this._smoothedYawIn;
    this.state.boostActive = Boolean(controls.boost);

    // Throttle update
    if (typeof controls.throttleDelta === 'number' && controls.throttleDelta !== 0) {
      this.state.throttle = THREE.MathUtils.clamp(this.state.throttle + controls.throttleDelta * clampedDt, 0.05, 1.0);
    }
    if (typeof controls.throttleDirect === 'number') {
      this.state.throttle = THREE.MathUtils.clamp(controls.throttleDirect, 0.05, 1.0);
    }

    const groundH = this.terrain.getGroundElevationAt(this.state.lat, this.state.lon);
    this.state.groundElevationM = groundH;
    this.state.altitudeAGL = this.position.y - groundH;

    let yawRad = -THREE.MathUtils.degToRad(this.state.headingDeg);

    if (this.state.skywalkMode) {
      // ================= SKYWALK AIRBUS NORMAL-LAW FBW MODE =================
      // Target airspeed from throttle (115 kt leisurely aerial stroll -> 485 kt jet cruise, or 920 kt with Explorer Boost!)
      const maxCruiseKt = this.state.boostActive ? 920 : 485;
      const flapSpeedReduction = this.state.flapsIndex * 14;
      const targetSpeedKt = Math.max(95, 115 + this.state.throttle * (maxCruiseKt - 115) - flapSpeedReduction);
      this.state.speedKt = THREE.MathUtils.lerp(this.state.speedKt, targetSpeedKt, Math.min(1, clampedDt * 1.4));

      // Airbus FBW Roll: proportional bank angle up to +-56 deg with smooth auto-leveling when stick centered
      const maxBankRad = THREE.MathUtils.degToRad(56);
      if (Math.abs(this._smoothedRollIn) > 0.03) {
        this.state.rollRad += this._smoothedRollIn * 1.15 * clampedDt;
        this.state.rollRad = THREE.MathUtils.clamp(this.state.rollRad, -maxBankRad, maxBankRad);
      } else {
        // Gentle wing-leveling assist for effortless aerial sightseeing
        this.state.rollRad = THREE.MathUtils.lerp(this.state.rollRad, 0, Math.min(1, clampedDt * 1.35));
      }

      // Airbus FBW Pitch: smooth climb/descent angle (-22 deg to +26 deg) with neutral altitude hold
      const maxPitchUp = THREE.MathUtils.degToRad(26);
      const maxPitchDown = THREE.MathUtils.degToRad(-22);
      if (Math.abs(this._smoothedPitchIn) > 0.03) {
        const targetPitch =
          this._smoothedPitchIn >= 0 ? this._smoothedPitchIn * maxPitchUp : -this._smoothedPitchIn * maxPitchDown;
        this.state.pitchRad = THREE.MathUtils.lerp(this.state.pitchRad, targetPitch, Math.min(1, clampedDt * 2.4));
      } else {
        // Return gently to level cruise attitude (+1.2 deg subtle nose-up trim)
        this.state.pitchRad = THREE.MathUtils.lerp(this.state.pitchRad, 0.018, Math.min(1, clampedDt * 1.8));
      }

      // Soft terrain floor protection in Skywalk mode so users never crash while admiring scenery
      const safeClearance = groundH + 55.0;
      if (this.position.y < safeClearance + 80.0 && this.state.pitchRad < 0.06) {
        const pullUp = THREE.MathUtils.smoothstep(safeClearance + 80.0 - this.position.y, 0, 80.0);
        this.state.pitchRad = Math.max(this.state.pitchRad, pullUp * 0.18);
      }

      // Coordinated Turn Rate: omega = (g * tan(bank)) / V + rudder yaw
      const speedMps = Math.max(45, this.state.speedKt * KT_TO_MPS);
      const turnRateRad = (9.81 * Math.tan(this.state.rollRad)) / Math.max(65, speedMps * 0.82);
      yawRad -= (turnRateRad + this._smoothedYawIn * 0.35) * clampedDt;
    } else {
      // ================= PRO FLIGHT SIMULATOR AERODYNAMICS MODE =================
      const flapLiftBonus = this.state.flapsIndex * 0.14;
      const flapDragPenalty = this.state.flapsIndex * 0.022;
      const gearDragPenalty = this.state.gearDown ? 0.038 : 0.0;

      // Pitch & Roll angular rates
      const controlAuthority = THREE.MathUtils.clamp(this.state.speedKt / 180, 0.35, 1.35);
      this.state.rollRad += this._smoothedRollIn * 1.45 * controlAuthority * clampedDt;
      this.state.rollRad = THREE.MathUtils.clamp(this.state.rollRad, -Math.PI * 0.75, Math.PI * 0.75);

      this.state.pitchRad += this._smoothedPitchIn * 0.82 * controlAuthority * clampedDt;
      // Bank lift loss drops nose slightly unless pilot applies back-stick
      const bankLiftLoss = (1.0 - Math.cos(this.state.rollRad)) * 0.22;
      const stallThresholdKt = 128 - this.state.flapsIndex * 9;
      const stallDrop = this.state.speedKt < stallThresholdKt ? (stallThresholdKt - this.state.speedKt) * 0.008 : 0;
      this.state.pitchRad -= (bankLiftLoss + stallDrop) * clampedDt;
      this.state.pitchRad = THREE.MathUtils.clamp(this.state.pitchRad, -0.75, 0.75);

      // Speed physics: Thrust - Drag - Gravity * sin(pitch)
      const maxThrustAccel = this.state.boostActive ? 22.0 : 9.4; // m/s^2
      const speedMps = this.state.speedKt * KT_TO_MPS;
      const dragDecel = (0.00011 + flapDragPenalty * 0.0012 + gearDragPenalty * 0.0015) * speedMps * speedMps;
      const gravityPull = 9.81 * Math.sin(this.state.pitchRad) * (1.0 - flapLiftBonus * 0.15);
      const accelMps2 = this.state.throttle * maxThrustAccel - dragDecel - gravityPull;

      const nextSpeedMps = THREE.MathUtils.clamp(speedMps + accelMps2 * clampedDt, 42, 480);
      this.state.speedKt = nextSpeedMps * MPS_TO_KT;

      const turnRateRad = (9.81 * Math.tan(THREE.MathUtils.clamp(this.state.rollRad, -1.25, 1.25))) / Math.max(55, nextSpeedMps);
      yawRad -= (turnRateRad + this._smoothedYawIn * 0.42) * clampedDt;
    }

    // Update Aircraft Orientation Quaternion (Three.js 'YXZ': yaw around Y, pitch around X, roll around -Z)
    // Note: Aircraft forward is -Z, right wing is +X.
    // Positive pitchRad raises nose (-Z moves Toward +Y -> positive X rotation!).
    // Positive rollRad banks right wing down (+X moves Toward -Y -> negative Z rotation!).
    this._euler.set(this.state.pitchRad, yawRad, -this.state.rollRad, 'YXZ');
    this.quaternion.setFromEuler(this._euler);

    this.state.headingDeg = ((-THREE.MathUtils.radToDeg(yawRad) % 360) + 360) % 360;

    // Advance 3D Position along forward velocity vector
    const speedMps = this.state.speedKt * KT_TO_MPS;
    const forwardVec = new THREE.Vector3(0, 0, -1).applyQuaternion(this.quaternion);
    const prevY = this.position.y;
    this.position.addScaledVector(forwardVec, speedMps * clampedDt);

    // Minimum ground contact clamping (landing gear height = 4.95m)
    const minAlt = groundH + (this.state.gearDown ? 5.0 : this.state.skywalkMode ? 48.0 : 3.8);
    if (this.position.y < minAlt) {
      this.position.y = minAlt;
      if (this.state.pitchRad < 0) this.state.pitchRad *= 0.5;
      this.state.rollRad *= 0.85;
    }
    // Ceiling at 16,500m (~54,000 ft)
    if (this.position.y > 16500) {
      this.position.y = 16500;
      if (this.state.pitchRad > 0) this.state.pitchRad *= 0.7;
    }

    this.state.verticalSpeedMps = (this.position.y - prevY) / Math.max(0.001, clampedDt);
    this.state.altitudeM = this.position.y;
    this.state.altitudeAGL = Math.max(0, this.position.y - groundH);

    // Update WGS84 geographic coordinates
    const geo = this.projection.worldToLatLon(this.position.x, this.position.y, this.position.z);
    this.state.lat = geo.lat;
    this.state.lon = geo.lon;

    // Floating-Origin Recenter whenever aircraft travels > 10 km from local origin
    const horizDistSq = this.position.x * this.position.x + this.position.z * this.position.z;
    if (horizDistSq > 10000 * 10000) {
      const dx = this.position.x;
      const dz = this.position.z;
      this.projection.setOrigin(this.state.lat, this.state.lon);
      this.position.x = 0;
      this.position.z = 0;
      return { recentered: true, dx, dz };
    }

    return { recentered: false, dx: 0, dz: 0 };
  }
}
