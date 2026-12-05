import type { VernierCaliper } from '../entities/VernierCaliper.ts';
import { PX_PER_MM } from '../physics/Measurement.ts';

export interface InputActions {
  onMove: (dx: number, dy: number) => void;
  onAdjustAperture: (deltaMm: number) => void;
  onLockAndMeasure: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onSelectPolarity?: (polarity: 'POSITIVE' | 'NEGATIVE') => void;
}

export class InputController {
  private readonly keys = new Set<string>();
  private readonly canvas: HTMLCanvasElement;
  private readonly caliper: VernierCaliper;
  private readonly actions: InputActions;
  private readonly logicalWidth: number;
  private readonly logicalHeight: number;

  private dragMode: 'NONE' | 'BODY' | 'JAW' = 'NONE';
  private lastPointerX = 0;
  private lastPointerY = 0;
  private jawAccumulatorMm = 0;

  constructor(
    canvas: HTMLCanvasElement,
    caliper: VernierCaliper,
    actions: InputActions,
    logicalWidth = 1280,
    logicalHeight = 720
  ) {
    this.canvas = canvas;
    this.caliper = caliper;
    this.actions = actions;
    this.logicalWidth = logicalWidth;
    this.logicalHeight = logicalHeight;
    this.bindEvents();
  }

  private toLogicalCoords(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * this.logicalWidth,
      y: ((clientY - rect.top) / rect.height) * this.logicalHeight,
    };
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (e.repeat) {
      if (code === 'KeyQ' || code === 'BracketLeft') {
        this.actions.onAdjustAperture(e.shiftKey ? -this.caliper.leastCountMm : -0.25);
      } else if (code === 'KeyE' || code === 'BracketRight') {
        this.actions.onAdjustAperture(e.shiftKey ? this.caliper.leastCountMm : 0.25);
      }
      return;
    }

    this.keys.add(code);

    if (code === 'Space' || code === 'Enter') {
      this.actions.onLockAndMeasure();
    } else if (code === 'KeyP' || code === 'Escape') {
      this.actions.onTogglePause();
    } else if (code === 'KeyR') {
      this.actions.onRestart();
    } else if (code === 'KeyQ' || code === 'BracketLeft') {
      this.actions.onAdjustAperture(e.shiftKey ? -this.caliper.leastCountMm : -0.25);
    } else if (code === 'KeyE' || code === 'BracketRight') {
      this.actions.onAdjustAperture(e.shiftKey ? this.caliper.leastCountMm : 0.25);
    } else if (code === 'Digit1' || code === 'Numpad1') {
      this.actions.onSelectPolarity?.('POSITIVE');
    } else if (code === 'Digit2' || code === 'Numpad2') {
      this.actions.onSelectPolarity?.('NEGATIVE');
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    const pt = this.toLogicalCoords(e.clientX, e.clientY);
    this.lastPointerX = pt.x;
    this.lastPointerY = pt.y;
    this.jawAccumulatorMm = 0;

    const jawBox = this.caliper.getMovableJawHitBox();
    const bodyBox = this.caliper.getBoundingBox();

    if (
      pt.x >= jawBox.x &&
      pt.x <= jawBox.x + jawBox.width &&
      pt.y >= jawBox.y &&
      pt.y <= jawBox.y + jawBox.height
    ) {
      this.dragMode = 'JAW';
      this.canvas.setPointerCapture(e.pointerId);
    } else if (
      pt.x >= bodyBox.x &&
      pt.x <= bodyBox.x + bodyBox.width &&
      pt.y >= bodyBox.y &&
      pt.y <= bodyBox.y + bodyBox.height
    ) {
      this.dragMode = 'BODY';
      this.canvas.setPointerCapture(e.pointerId);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.dragMode === 'NONE') return;
    const pt = this.toLogicalCoords(e.clientX, e.clientY);
    const dx = pt.x - this.lastPointerX;
    const dy = pt.y - this.lastPointerY;
    this.lastPointerX = pt.x;
    this.lastPointerY = pt.y;

    if (this.dragMode === 'BODY') {
      this.actions.onMove(dx, dy);
    } else if (this.dragMode === 'JAW') {
      const fineFactor = e.shiftKey ? 0.25 : 1.0;
      this.jawAccumulatorMm += (dx / PX_PER_MM) * fineFactor;
      const lc = this.caliper.leastCountMm;
      const steps = Math.trunc(this.jawAccumulatorMm / lc);
      if (steps !== 0) {
        this.jawAccumulatorMm -= steps * lc;
        this.actions.onAdjustAperture(steps * lc);
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.dragMode !== 'NONE') {
      this.dragMode = 'NONE';
      if (this.canvas.hasPointerCapture(e.pointerId)) {
        this.canvas.releasePointerCapture(e.pointerId);
      }
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const dir = e.deltaY < 0 ? 1 : -1;
    const step = e.shiftKey ? this.caliper.leastCountMm : this.caliper.leastCountMm * 2;
    this.actions.onAdjustAperture(dir * step);
  };

  update(dt: number): void {
    const speedPx = 280;
    let dx = 0;
    let dy = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      this.actions.onMove((dx / len) * speedPx * dt, (dy / len) * speedPx * dt);
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerUp);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvas.removeEventListener('wheel', this.handleWheel);
  }
}
