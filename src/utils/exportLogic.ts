export type CropPresetId = 'original' | '4:5' | '3:4' | '1:1' | '9:16';

export interface CropPresetOption {
  id: CropPresetId;
  label: string;
  aspectRatio: number | null; // width / height, null = source ratio
}

export const CROP_PRESETS: CropPresetOption[] = [
  { id: 'original', label: 'Original', aspectRatio: null },
  { id: '4:5', label: '4:5', aspectRatio: 4 / 5 },
  { id: '3:4', label: '3:4', aspectRatio: 3 / 4 },
  { id: '1:1', label: '1:1', aspectRatio: 1 },
  { id: '9:16', label: '9:16', aspectRatio: 9 / 16 },
];

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface ExportDimensions {
  width: number;
  height: number;
  scaleApplied: number;
}

const MAX_EXPORT_EDGE = 3072;

export function getPresetAspectRatio(presetId: CropPresetId): number | null {
  return CROP_PRESETS.find((p) => p.id === presetId)?.aspectRatio ?? null;
}

/**
 * Computes a clamped source crop rectangle matching the requested aspect ratio,
 * zoom factor (1.0 - 2.5), and normalized pan offsets (-1 to 1).
 */
export function computeCropRect(
  srcWidth: number,
  srcHeight: number,
  targetAspect: number | null,
  zoom = 1,
  panX = 0,
  panY = 0,
): CropRect {
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const safeZoom = Math.max(1, Math.min(2.5, Number.isFinite(zoom) ? zoom : 1));
  const clampedPanX = Math.max(-1, Math.min(1, Number.isFinite(panX) ? panX : 0));
  const clampedPanY = Math.max(-1, Math.min(1, Number.isFinite(panY) ? panY : 0));

  const srcAspect = safeW / safeH;
  const effectiveAspect = targetAspect && targetAspect > 0 ? targetAspect : srcAspect;

  let baseW = safeW;
  let baseH = safeH;

  if (srcAspect > effectiveAspect) {
    baseW = safeH * effectiveAspect;
  } else {
    baseH = safeW / effectiveAspect;
  }

  const sw = Math.max(1, Math.min(safeW, baseW / safeZoom));
  const sh = Math.max(1, Math.min(safeH, baseH / safeZoom));

  const maxOffsetX = Math.max(0, (safeW - sw) / 2);
  const maxOffsetY = Math.max(0, (safeH - sh) / 2);

  const sx = Math.max(0, Math.min(safeW - sw, (safeW - sw) / 2 + clampedPanX * maxOffsetX));
  const sy = Math.max(0, Math.min(safeH - sh, (safeH - sh) / 2 + clampedPanY * maxOffsetY));

  return {
    sx: Math.round(sx),
    sy: Math.round(sy),
    sw: Math.max(1, Math.round(sw)),
    sh: Math.max(1, Math.round(sh)),
  };
}

/**
 * Computes final pixel export dimensions respecting the browser's safe canvas edge cap.
 */
export function computeExportDimensions(
  cropWidth: number,
  cropHeight: number,
  hdUpscale: boolean,
): ExportDimensions {
  const safeW = Math.max(1, Math.round(cropWidth));
  const safeH = Math.max(1, Math.round(cropHeight));
  const desiredScale = hdUpscale ? 2 : 1;
  const maxEdge = Math.max(safeW, safeH);
  const cappedScale =
    maxEdge * desiredScale > MAX_EXPORT_EDGE ? MAX_EXPORT_EDGE / maxEdge : desiredScale;

  return {
    width: Math.max(1, Math.round(safeW * cappedScale)),
    height: Math.max(1, Math.round(safeH * cappedScale)),
    scaleApplied: Math.round(cappedScale * 100) / 100,
  };
}

/**
 * Applies a subtle 3x3 unsharp sharpening pass to RGBA pixels in-place
 * to make upscaled garment textures and edges crisper without halos.
 */
export function applySubtleSharpen(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  strength = 0.28,
): Uint8ClampedArray {
  if (width < 3 || height < 3 || strength <= 0) {
    return data;
  }
  const copy = new Uint8ClampedArray(data);
  const s = Math.max(0, Math.min(0.6, strength));

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = (row + x) * 4;
      const top = idx - width * 4;
      const bot = idx + width * 4;
      const left = idx - 4;
      const right = idx + 4;

      for (let c = 0; c < 3; c++) {
        const center = copy[idx + c];
        const avgNeighbors =
          (copy[top + c] + copy[bot + c] + copy[left + c] + copy[right + c]) * 0.25;
        const sharpened = center + (center - avgNeighbors) * s * 2.2;
        data[idx + c] = sharpened < 0 ? 0 : sharpened > 255 ? 255 : Math.round(sharpened);
      }
    }
  }
  return data;
}
