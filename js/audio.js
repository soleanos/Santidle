/* ==========================================================================
   Santidle v3 — Cozy Festive Web Audio Synthesizer + RPG SFX & Music Box
   ========================================================================== */

const MUSIC_BOX_NOTES = [
  659.25, 659.25, 659.25, null,
  659.25, 659.25, 659.25, null,
  659.25, 783.99, 523.25, 587.33,
  659.25, null, null, null,
  698.46, 698.46, 698.46, 698.46,
  698.46, 659.25, 659.25, 659.25,
  659.25, 587.33, 587.33, 659.25,
  587.33, null, 783.99, null,
];

export class FestiveAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.musicEnabled = false;
    this._musicTimer = null;
    this._noteIndex = 0;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (this.enabled) {
      this._ensureContext();
      this.playBell(880, 0.075, 0.16);
      if (this.musicEnabled) this._startMusicLoop();
    } else {
      this._stopMusicLoop();
    }
  }

  setMusicEnabled(flag) {
    this.musicEnabled = Boolean(flag);
    if (this.musicEnabled && this.enabled) {
      this._ensureContext();
      this._startMusicLoop();
    } else {
      this._stopMusicLoop();
    }
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _startMusicLoop() {
    if (this._musicTimer) return;
    this._musicTimer = window.setInterval(() => {
      if (!this.enabled || !this.musicEnabled || document.hidden) return;
      const freq = MUSIC_BOX_NOTES[this._noteIndex % MUSIC_BOX_NOTES.length];
      this._noteIndex++;
      if (freq) {
        this.playBell(freq, 0.022, 0.42, 0);
      }
    }, 390);
  }

  _stopMusicLoop() {
    if (this._musicTimer) {
      clearInterval(this._musicTimer);
      this._musicTimer = null;
    }
  }

  playBell(freq = 1046.5, volume = 0.055, duration = 0.24, delay = 0) {
    if (!this.enabled) return;
    this._ensureContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const overtoneGain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2.0, now);
    overtoneGain.gain.value = 0.25;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + duration + 0.02);
    overtone.stop(now + duration + 0.02);
  }

  playHit(isCrit = false) {
    if (!this.enabled) return;
    this._ensureContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = isCrit ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isCrit ? 340 : 195, now);
    osc.frequency.exponentialRampToValueAtTime(isCrit ? 118 : 66, now + 0.085);

    gain.gain.setValueAtTime(isCrit ? 0.085 : 0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);

    if (isCrit) {
      this.playBell(1318.5, 0.045, 0.18, 0.01);
    }
  }

  playPolarSlam() {
    if (!this.enabled) return;
    this._ensureContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
    this.playBell(1046.5, 0.028, 0.15, 0.02);
  }

  playFrostShield() {
    [783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
      this.playBell(f, 0.052, 0.26, i * 0.045);
    });
  }

  playTabSwitch() {
    this.playBell(740, 0.024, 0.08, 0);
  }

  playQuestClaim() {
    this.playBell(880, 0.055, 0.18, 0);
    this.playBell(1174.66, 0.06, 0.22, 0.07);
    this.playBell(1567.98, 0.065, 0.3, 0.14);
  }

  playChestOpen(isHighRarity = false) {
    const notes = isHighRarity
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
      : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.playBell(n, 0.062, 0.28, i * 0.055));
  }

  playElfSparkle() {
    this.playBell(1174.66, 0.024, 0.14, 0);
  }

  playUpgrade() {
    this.playBell(659.25, 0.058, 0.16, 0);
    this.playBell(987.77, 0.062, 0.22, 0.07);
  }

  playSkill() {
    this.playBell(523.25, 0.058, 0.18, 0);
    this.playBell(783.99, 0.06, 0.2, 0.05);
    this.playBell(1046.5, 0.068, 0.28, 0.1);
  }

  playBossBreak() {
    this.playBell(587.33, 0.07, 0.18, 0);
    this.playBell(880, 0.075, 0.22, 0.05);
    this.playBell(1174.66, 0.08, 0.32, 0.1);
  }

  playGoldenSleigh() {
    const notes = [783.99, 987.77, 1174.66, 1567.98];
    notes.forEach((n, i) => this.playBell(n, 0.065, 0.28, i * 0.065));
  }

  playFeverStart() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => this.playBell(n, 0.065, 0.34, i * 0.06));
  }

  playDeliveryFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.playBell(n, 0.07, 0.32, i * 0.085));
  }

  playTreePull(rarityIdx = 0) {
    const base = [659.25, 783.99, 987.77, 1174.66, 1318.5, 1567.98, 2093.0];
    const count = Math.min(base.length, 3 + rarityIdx);
    for (let i = 0; i < count; i++) {
      this.playBell(base[i], 0.052 + rarityIdx * 0.004, 0.24, i * 0.045);
    }
  }

  playClassAwaken() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0];
    notes.forEach((n, i) => this.playBell(n, 0.07, 0.36, i * 0.06));
  }
}
