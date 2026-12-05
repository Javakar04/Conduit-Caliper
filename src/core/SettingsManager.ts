import type { StorageLike } from './SaveManager.ts';

export type VisualQuality = 'HIGH' | 'STANDARD';

export interface GameSettings {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
  screenShake: boolean;
  particlesEnabled: boolean;
  visualQuality: VisualQuality;
}

export const SETTINGS_STORAGE_KEY = 'conduit_caliper_settings_v1';

export function createDefaultSettings(): GameSettings {
  return {
    masterVolume: 0.8,
    sfxVolume: 0.85,
    musicVolume: 0.4,
    muted: false,
    screenShake: true,
    particlesEnabled: true,
    visualQuality: 'HIGH',
  };
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function clampUnit(val: unknown, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

export class SettingsManager {
  private readonly storage: StorageLike | null;
  private readonly key: string;

  constructor(storage?: StorageLike | null, key = SETTINGS_STORAGE_KEY) {
    this.storage = storage === undefined ? getDefaultStorage() : storage;
    this.key = key;
  }

  load(): GameSettings {
    const defaults = createDefaultSettings();
    if (!this.storage) return defaults;
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object') return defaults;
      const o = parsed as Record<string, unknown>;
      return {
        masterVolume: clampUnit(o.masterVolume, defaults.masterVolume),
        sfxVolume: clampUnit(o.sfxVolume, defaults.sfxVolume),
        musicVolume: clampUnit(o.musicVolume, defaults.musicVolume),
        muted: typeof o.muted === 'boolean' ? o.muted : defaults.muted,
        screenShake:
          typeof o.screenShake === 'boolean' ? o.screenShake : defaults.screenShake,
        particlesEnabled:
          typeof o.particlesEnabled === 'boolean'
            ? o.particlesEnabled
            : defaults.particlesEnabled,
        visualQuality: o.visualQuality === 'STANDARD' ? 'STANDARD' : 'HIGH',
      };
    } catch {
      return defaults;
    }
  }

  save(settings: GameSettings): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(this.key, JSON.stringify(settings));
    } catch {
      // Ignore quota/storage errors safely
    }
  }
}
