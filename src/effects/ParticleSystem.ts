export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export class ParticleSystem {
  private particles: Particle[] = [];

  emitBurst(
    x: number,
    y: number,
    color: string,
    count = 18,
    speed = 160,
    size = 3.5
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = speed * (0.4 + Math.random() * 0.8);
      const maxLife = 0.35 + Math.random() * 0.4;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: maxLife,
        maxLife,
        size: size * (0.7 + Math.random() * 0.6),
        color,
      });
    }
  }

  emitAmbient(bounds: { x: number; y: number; width: number; height: number }): void {
    if (this.particles.length > 90) return;
    this.particles.push({
      x: bounds.x + Math.random() * bounds.width,
      y: bounds.y + bounds.height,
      vx: (Math.random() - 0.5) * 14,
      vy: -18 - Math.random() * 22,
      life: 2.4,
      maxLife: 2.4,
      size: 1.8,
      color: 'rgba(0, 229, 255, 0.45)',
    });
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  clear(): void {
    this.particles = [];
  }
}
