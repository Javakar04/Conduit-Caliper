export type LoopCallback = (dt: number) => void;

export class GameLoop {
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private running = false;
  private readonly onTick: LoopCallback;
  private readonly maxDt: number;

  constructor(onTick: LoopCallback, maxDt = 0.05) {
    this.onTick = onTick;
    this.maxDt = maxDt;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimestamp = performance.now();
    const frame = (now: number) => {
      if (!this.running) return;
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0), this.maxDt);
      this.onTick(dt);
      this.rafId = requestAnimationFrame(frame);
    };
    this.rafId = requestAnimationFrame(frame);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}
