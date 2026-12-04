import { ASSET_MANIFEST, type AssetEntry } from './AssetManifest';

export interface LoadedAssetRecord {
  entry: AssetEntry;
  image: HTMLImageElement;
  width: number;
  height: number;
  ok: boolean;
  error?: string;
}

export interface AssetLoadReport {
  total: number;
  loaded: number;
  failed: number;
  durationMs: number;
  records: LoadedAssetRecord[];
}

function loadImage(entry: AssetEntry): Promise<LoadedAssetRecord> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const ok = img.naturalWidth > 0 && img.naturalHeight > 0;
      resolve({
        entry,
        image: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        ok,
        error: ok ? undefined : 'Zero image dimensions',
      });
    };
    img.onerror = () => {
      resolve({
        entry,
        image: img,
        width: 0,
        height: 0,
        ok: false,
        error: `Failed to load ${entry.path}`,
      });
    };
    img.src = entry.path;
  });
}

export async function preloadAllAssets(
  onProgress?: (completed: number, total: number) => void
): Promise<AssetLoadReport> {
  const start = performance.now();
  let completed = 0;
  const total = ASSET_MANIFEST.length;

  const records = await Promise.all(
    ASSET_MANIFEST.map(async (entry) => {
      const rec = await loadImage(entry);
      completed += 1;
      onProgress?.(completed, total);
      return rec;
    })
  );

  const loaded = records.filter((r) => r.ok).length;
  return {
    total,
    loaded,
    failed: total - loaded,
    durationMs: Math.round(performance.now() - start),
    records,
  };
}
