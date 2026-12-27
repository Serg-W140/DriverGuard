class SoundEngine {
  constructor() {
    this.audioCtx = null;
    this.oscillator = null;
    this.sirenInterval = null;
  }

  async unlock() {
    if (!this.audioCtx) {
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.audioCtx.state === "suspended") {
      await this.audioCtx.resume();
    }
  }

  startSiren(onActivateCallback) {
    if (this.oscillator) return;
    if (onActivateCallback) onActivateCallback();

    if (navigator.vibrate) navigator.vibrate([500, 300, 500, 300]);
    this.unlock();

    this.oscillator = this.audioCtx.createOscillator();
    const gainNode = this.audioCtx.createGain();

    this.oscillator.type = "sawtooth";
    gainNode.gain.value = 1.0;

    this.oscillator.connect(gainNode);
    gainNode.connect(this.audioCtx.destination);
    this.oscillator.start();

    let high = false;
    this.sirenInterval = setInterval(() => {
      if (this.oscillator) {
        this.oscillator.frequency.setValueAtTime(high ? 1400 : 800, this.audioCtx.currentTime);
        high = !high;
      }
    }, 250);
  }

  stopSiren(onStopCallback) {
    if (!this.oscillator) return;
    if (onStopCallback) onStopCallback();

    if (navigator.vibrate) navigator.vibrate(0);

    clearInterval(this.sirenInterval);
    this.oscillator.stop();
    this.oscillator.disconnect();
    this.oscillator = null;
  }

  playYawnBeep(urgent = false) {
    this.unlock();
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(urgent ? 900 : 600, this.audioCtx.currentTime);
    gain.gain.value = 0.85;

    osc.connect(gain);
    gain.connect(this.audioCtx.destination);
    osc.start();
    osc.stop(this.audioCtx.currentTime + (urgent ? 0.6 : 0.25));
  }
}

export const soundEngine = new SoundEngine();
