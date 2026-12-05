import { rectsIntersect, type Rect } from '../physics/Collision.ts';

export type SurgeState = 'IDLE' | 'WARNING' | 'ACTIVE';

export interface SurgeZoneConfig {
  id: string;
  label: string;
  zone: Rect;
  idleDuration: number;
  warningDuration: number;
  activeDuration: number;
  initialOffset?: number;
}

export interface SurgeRuntime {
  config: SurgeZoneConfig;
  state: SurgeState;
  timer: number;
}

export interface SurgeTickEvents {
  enteredWarning: boolean;
  enteredActive: boolean;
}

export class VoltageSurgeSystem {
  readonly generators: SurgeRuntime[];

  constructor(configs: readonly SurgeZoneConfig[]) {
    this.generators = configs.map((config) => ({
      config,
      state: 'IDLE',
      timer: config.initialOffset ?? 0,
    }));
    // Normalize initial offsets
    for (const g of this.generators) {
      this.advanceGenerator(g, 0);
    }
  }

  reset(): void {
    for (const g of this.generators) {
      g.state = 'IDLE';
      g.timer = g.config.initialOffset ?? 0;
      this.advanceGenerator(g, 0);
    }
  }

  private advanceGenerator(g: SurgeRuntime, dt: number): SurgeTickEvents {
    let enteredWarning = false;
    let enteredActive = false;
    g.timer += dt;

    const { idleDuration, warningDuration, activeDuration } = g.config;
    const cycle = idleDuration + warningDuration + activeDuration;
    if (cycle <= 0) return { enteredWarning, enteredActive };

    const prevState = g.state;
    const pos = g.timer % cycle;

    if (pos < idleDuration) {
      g.state = 'IDLE';
    } else if (pos < idleDuration + warningDuration) {
      g.state = 'WARNING';
      if (prevState === 'IDLE') enteredWarning = true;
    } else {
      g.state = 'ACTIVE';
      if (prevState !== 'ACTIVE') enteredActive = true;
    }

    return { enteredWarning, enteredActive };
  }

  update(dt: number): SurgeTickEvents {
    let enteredWarning = false;
    let enteredActive = false;

    for (const g of this.generators) {
      const ev = this.advanceGenerator(g, dt);
      if (ev.enteredWarning) enteredWarning = true;
      if (ev.enteredActive) enteredActive = true;
    }

    return { enteredWarning, enteredActive };
  }

  checkCollision(caliperBox: Rect): SurgeRuntime | null {
    for (const g of this.generators) {
      if (g.state === 'ACTIVE' && rectsIntersect(caliperBox, g.config.zone)) {
        return g;
      }
    }
    return null;
  }

  render(ctx: CanvasRenderingContext2D, pylonImg?: HTMLImageElement): void {
    ctx.save();
    for (const g of this.generators) {
      const { zone, label } = g.config;
      const pulse = 0.5 + 0.5 * Math.sin(g.timer * 14);

      if (g.state === 'IDLE') {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.05)';
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.22)';
        ctx.lineWidth = 1;
        ctx.setLineDash([6, 6]);
        ctx.fillRect(zone.x, zone.y, zone.width, zone.height);
        ctx.strokeRect(zone.x, zone.y, zone.width, zone.height);
        ctx.setLineDash([]);
      } else if (g.state === 'WARNING') {
        ctx.fillStyle = `rgba(245, 158, 11, ${0.12 + pulse * 0.14})`;
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 4]);
        ctx.fillRect(zone.x, zone.y, zone.width, zone.height);
        ctx.strokeRect(zone.x, zone.y, zone.width, zone.height);
        ctx.setLineDash([]);

        ctx.fillStyle = '#FBBF24';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`⚠ ${label} CHARGING`, zone.x + zone.width / 2, zone.y + 18);
      } else {
        // ACTIVE high-voltage surge
        ctx.fillStyle = `rgba(239, 68, 68, ${0.22 + pulse * 0.16})`;
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 2.5;
        ctx.fillRect(zone.x, zone.y, zone.width, zone.height);
        ctx.strokeRect(zone.x, zone.y, zone.width, zone.height);

        // Jagged electrical arc across the zone
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const midY = zone.y + zone.height / 2;
        const segments = 10;
        for (let i = 0; i <= segments; i++) {
          const px = zone.x + (zone.width * i) / segments;
          const jitter =
            i === 0 || i === segments
              ? 0
              : Math.sin(g.timer * 45 + i * 2.7) * (zone.height * 0.3);
          if (i === 0) ctx.moveTo(px, midY);
          else ctx.lineTo(px, midY + jitter);
        }
        ctx.stroke();

        ctx.fillStyle = '#FCA5A5';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`⚡ ${label} SURGE ACTIVE`, zone.x + zone.width / 2, zone.y + 18);
      }

      // Emitter Pylons at left & right ends of surge zone
      if (pylonImg && pylonImg.naturalWidth > 0) {
        const s = 32;
        ctx.drawImage(pylonImg, zone.x - s / 2, zone.y + zone.height / 2 - s / 2, s, s);
        ctx.drawImage(
          pylonImg,
          zone.x + zone.width - s / 2,
          zone.y + zone.height / 2 - s / 2,
          s,
          s
        );
      }
    }
    ctx.restore();
  }
}
