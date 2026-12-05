export interface LevelRecord {
  completed: boolean;
  bestScore: number;
  bestAccuracyPct: number;
  stars: 0 | 1 | 2 | 3;
  successfulCount: number;
  failedCount: number;
  hazardPenalties: number;
  bestTimeSec: number;
}

export interface SaveData {
  version: 1;
  unlockedLevel: number;
  campaignCompleted: boolean;
  levels: Record<number, LevelRecord>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export const SAVE_STORAGE_KEY = 'conduit_caliper_save_v1';

export function createDefaultSaveData(): SaveData {
  return {
    version: 1,
    unlockedLevel: 1,
    campaignCompleted: false,
    levels: {},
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

function sanitizeLevelRecord(raw: unknown): LevelRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const starsVal = Number(r.stars);
  const stars: 0 | 1 | 2 | 3 =
    starsVal === 1 || starsVal === 2 || starsVal === 3 ? starsVal : 0;

  return {
    completed: Boolean(r.completed),
    bestScore: Number.isFinite(Number(r.bestScore)) ? Math.max(0, Number(r.bestScore)) : 0,
    bestAccuracyPct: Number.isFinite(Number(r.bestAccuracyPct))
      ? Math.max(0, Math.min(100, Number(r.bestAccuracyPct)))
      : 0,
    stars,
    successfulCount: Number.isFinite(Number(r.successfulCount))
      ? Math.max(0, Number(r.successfulCount))
      : 0,
    failedCount: Number.isFinite(Number(r.failedCount))
      ? Math.max(0, Number(r.failedCount))
      : 0,
    hazardPenalties: Number.isFinite(Number(r.hazardPenalties))
      ? Math.max(0, Number(r.hazardPenalties))
      : 0,
    bestTimeSec: Number.isFinite(Number(r.bestTimeSec))
      ? Math.max(0, Number(r.bestTimeSec))
      : 0,
  };
}

export class SaveManager {
  private readonly storage: StorageLike | null;
  private readonly key: string;

  constructor(storage?: StorageLike | null, key = SAVE_STORAGE_KEY) {
    this.storage = storage === undefined ? getDefaultStorage() : storage;
    this.key = key;
  }

  load(): SaveData {
    if (!this.storage) return createDefaultSaveData();
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) return createDefaultSaveData();
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object') return createDefaultSaveData();

      const obj = parsed as Record<string, unknown>;
      if (obj.version !== 1) return createDefaultSaveData();

      const unlockedRaw = Number(obj.unlockedLevel);
      const unlockedLevel =
        Number.isFinite(unlockedRaw) && unlockedRaw >= 1 && unlockedRaw <= 5
          ? Math.floor(unlockedRaw)
          : 1;

      const levels: Record<number, LevelRecord> = {};
      if (obj.levels && typeof obj.levels === 'object') {
        for (const [k, v] of Object.entries(obj.levels as Record<string, unknown>)) {
          const id = Number(k);
          if (Number.isInteger(id) && id >= 1 && id <= 5) {
            const rec = sanitizeLevelRecord(v);
            if (rec) levels[id] = rec;
          }
        }
      }

      return {
        version: 1,
        unlockedLevel,
        campaignCompleted: Boolean(obj.campaignCompleted),
        levels,
      };
    } catch {
      return createDefaultSaveData();
    }
  }

  save(data: SaveData): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(this.key, JSON.stringify(data));
    } catch {
      // Ignore quota/storage errors safely
    }
  }

  recordLevelCompletion(
    levelId: number,
    metrics: {
      score: number;
      averageAccuracyPct: number;
      stars: 0 | 1 | 2 | 3;
      successfulCount: number;
      failedCount: number;
      hazardPenalties: number;
      elapsedTimeSec: number;
    }
  ): SaveData {
    const data = this.load();
    const prev = data.levels[levelId];

    data.levels[levelId] = {
      completed: true,
      bestScore: Math.max(prev?.bestScore ?? 0, metrics.score),
      bestAccuracyPct: Math.max(prev?.bestAccuracyPct ?? 0, metrics.averageAccuracyPct),
      stars: Math.max(prev?.stars ?? 0, metrics.stars) as 0 | 1 | 2 | 3,
      successfulCount: metrics.successfulCount,
      failedCount: metrics.failedCount,
      hazardPenalties: metrics.hazardPenalties,
      bestTimeSec:
        prev && prev.bestTimeSec > 0
          ? Math.min(prev.bestTimeSec, metrics.elapsedTimeSec)
          : metrics.elapsedTimeSec,
    };

    if (levelId >= data.unlockedLevel && levelId < 5) {
      data.unlockedLevel = levelId + 1;
    }
    if (levelId === 5) {
      data.campaignCompleted = true;
      data.unlockedLevel = 5;
    }

    this.save(data);
    return data;
  }

  reset(): SaveData {
    const fresh = createDefaultSaveData();
    this.save(fresh);
    return fresh;
  }
}
