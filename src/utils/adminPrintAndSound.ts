export const ORDER_SOUND_STORAGE_KEY = 'belika_admin_order_sound_v1';

export function readOrderSoundEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(ORDER_SOUND_STORAGE_KEY);
    if (raw === 'false' || raw === '0') return false;
    return true;
  } catch {
    return true;
  }
}

export function writeOrderSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(ORDER_SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export function playNewOrderChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number, peakGain: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    playTone(659.25, now, 0.16, 0.12);
    playTone(880.0, now + 0.14, 0.24, 0.14);

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // ignore autoplay or Web Audio restrictions
  }
}

export function triggerSheetPrint(): void {
  try {
    document.body.classList.add('belika-printing');
    const cleanup = () => {
      document.body.classList.remove('belika-printing');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(cleanup, 1200);
    }, 40);
  } catch {
    document.body.classList.remove('belika-printing');
  }
}
