/* ==========================================================================
   Santidle — Cozy Festive Web Audio Synthesizer (Zero External Audio Files)
   ========================================================================== */

export class FestiveAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (this.enabled) {
      this._ensureContext();
      this.playBell(880, 0.08, 0.14);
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

  playBell(freq = 1046.5, volume = 0.06, duration = 0.24, delay = 0) {
    if (!this.enabled) return;
    this._ensureContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2.0, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.value = 0.28;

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
    osc.frequency.setValueAtTime(isCrit ? 340 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(isCrit ? 120 : 68, now + 0.085);

    gain.gain.setValueAtTime(isCrit ? 0.09 : 0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);

    if (isCrit) {
      this.playBell(1318.5, 0.045, 0.18, 0.01);
    }
  }

  playUpgrade() {
    this.playBell(659.25, 0.06, 0.16, 0);
    this.playBell(987.77, 0.065, 0.22, 0.07);
  }

  playSkill() {
    this.playBell(523.25, 0.06, 0.18, 0);
    this.playBell(783.99, 0.06, 0.2, 0.05);
    this.playBell(1046.5, 0.07, 0.28, 0.1);
  }

  playDeliveryFanfare() {
    // Festive 4-note sleigh bell arpeggio (C5 - E5 - G5 - C6)
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playBell(n, 0.07, 0.32, i * 0.085);
    });
  }
}
