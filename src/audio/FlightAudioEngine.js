// Zero-Dependency Procedural Web Audio API Flight Soundscape
// Synthesizes twin Rolls-Royce Trent XWB turbofan rumble, N1 spool whine, high-altitude wind rush,
// interior cabin acoustic soundproofing low-pass filter, and authentic Airbus double cabin chime!

export class FlightAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.masterGain = null;
    this.muffleFilter = null;
    this.turbineOsc1 = null;
    this.turbineOsc2 = null;
    this.turbineGain = null;
    this.jetNoiseGain = null;
    this.windFilter = null;
    this.windGain = null;
    this._interior = false;
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.0;

    // Acoustic filter: muffled warm 720 Hz inside soundproofed A350 cabin/cockpit vs 5200 Hz exterior roar
    this.muffleFilter = this.ctx.createBiquadFilter();
    this.muffleFilter.type = 'lowpass';
    this.muffleFilter.frequency.value = 4800;

    this.muffleFilter.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Generate 3-second seamless brown/pink noise buffer for bypass jet thrust & aerodynamic wind
    const sampleRate = this.ctx.sampleRate;
    const bufLen = sampleRate * 3;
    const noiseBuf = this.ctx.createBuffer(1, bufLen, sampleRate);
    const data = noiseBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.035 * white) / 1.035;
      lastOut = data[i];
      data[i] *= 2.6;
    }

    // 1. Jet Bypass Rumble
    const jetNoise = this.ctx.createBufferSource();
    jetNoise.buffer = noiseBuf;
    jetNoise.loop = true;
    const jetBand = this.ctx.createBiquadFilter();
    jetBand.type = 'bandpass';
    jetBand.frequency.value = 135;
    jetBand.Q.value = 0.75;
    this.jetNoiseGain = this.ctx.createGain();
    this.jetNoiseGain.gain.value = 0.25;
    jetNoise.connect(jetBand);
    jetBand.connect(this.jetNoiseGain);
    this.jetNoiseGain.connect(this.muffleFilter);
    jetNoise.start();

    // 2. Aerodynamic Airframe Wind Rush
    const windNoise = this.ctx.createBufferSource();
    windNoise.buffer = noiseBuf;
    windNoise.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 520;
    this.windFilter.Q.value = 1.1;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.14;
    windNoise.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.muffleFilter);
    windNoise.start();

    // 3. Twin Rolls-Royce Trent XWB Harmonic Fan-Blade Hum (slightly detuned twin engines!)
    this.turbineOsc1 = this.ctx.createOscillator();
    this.turbineOsc2 = this.ctx.createOscillator();
    this.turbineOsc1.type = 'sine';
    this.turbineOsc2.type = 'triangle';
    this.turbineOsc1.frequency.value = 145;
    this.turbineOsc2.frequency.value = 146.8;

    this.turbineGain = this.ctx.createGain();
    this.turbineGain.gain.value = 0.04;
    this.turbineOsc1.connect(this.turbineGain);
    this.turbineOsc2.connect(this.turbineGain);
    this.turbineGain.connect(this.muffleFilter);
    this.turbineOsc1.start();
    this.turbineOsc2.start();
  }

  toggle() {
    if (!this.ctx) this.init();
    if (!this.ctx) return false;

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    this.enabled = !this.enabled;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.enabled ? 0.34 : 0.0, now, 0.15);
    if (this.enabled) this.playAirbusChime();
    return this.enabled;
  }

  setInteriorMode(isInterior) {
    this._interior = isInterior;
    if (!this.ctx || !this.muffleFilter) return;
    const now = this.ctx.currentTime;
    this.muffleFilter.frequency.setTargetAtTime(isInterior ? 680 : 4800, now, 0.18);
  }

  // Authentic Airbus Cabin High-Low "Ding-Dong" Chime (~587 Hz D5 -> ~493 Hz B4)
  playAirbusChime() {
    if (!this.ctx || !this.enabled) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const now = this.ctx.currentTime;
    const notes = [
      { freq: 587.33, start: 0.0, dur: 0.55 },
      { freq: 493.88, start: 0.34, dur: 0.75 },
    ];
    for (const n of notes) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.09, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.05);
    }
  }

  update(state) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;

    const baseFreq = 98 + state.throttle * 195;
    this.turbineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.1);
    this.turbineOsc2.frequency.setTargetAtTime(baseFreq * 1.012, now, 0.1);
    this.turbineGain.gain.setTargetAtTime(0.022 + state.throttle * 0.048, now, 0.1);

    this.jetNoiseGain.gain.setTargetAtTime(0.14 + state.throttle * 0.36, now, 0.12);

    const speedNorm = Math.min(1.5, state.speedKt / 350);
    this.windFilter.frequency.setTargetAtTime(340 + speedNorm * 480, now, 0.12);
    this.windGain.gain.setTargetAtTime(0.06 + speedNorm * 0.22, now, 0.12);
  }
}
