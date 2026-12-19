import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySubtleSharpen,
  computeCropRect,
  computeExportDimensions,
  getPresetAspectRatio,
} from './exportLogic';

test('computeCropRect preserves bounds across aspect ratios, zoom, and pan extremes', () => {
  const square = computeCropRect(1000, 1200, 1, 1, 0, 0);
  assert.deepEqual(square, { sx: 0, sy: 100, sw: 1000, sh: 1000 });

  const zoomedPanned = computeCropRect(1000, 1000, 1, 2, 1, -1);
  assert.deepEqual(zoomedPanned, { sx: 500, sy: 0, sw: 500, sh: 500 });

  const story = computeCropRect(900, 1200, getPresetAspectRatio('9:16'), 1, 0, 0);
  assert.equal(story.sh, 1200);
  assert.ok(story.sw === 675);
});

test('computeExportDimensions doubles size for HD upscale and caps huge images safely', () => {
  const standard = computeExportDimensions(768, 1024, false);
  assert.deepEqual(standard, { width: 768, height: 1024, scaleApplied: 1 });

  const hd = computeExportDimensions(768, 1024, true);
  assert.deepEqual(hd, { width: 1536, height: 2048, scaleApplied: 2 });

  const capped = computeExportDimensions(2000, 2400, true);
  assert.ok(Math.max(capped.width, capped.height) <= 3072);
});

test('applySubtleSharpen increases edge contrast while preserving alpha channel', () => {
  const w = 5;
  const h = 5;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 100;
    rgba[i * 4 + 1] = 100;
    rgba[i * 4 + 2] = 100;
    rgba[i * 4 + 3] = 255;
  }
  const centerIdx = (2 * w + 2) * 4;
  rgba[centerIdx] = 160;
  rgba[centerIdx + 1] = 160;
  rgba[centerIdx + 2] = 160;

  applySubtleSharpen(rgba, w, h, 0.35);
  assert.ok(rgba[centerIdx] > 160);
  assert.equal(rgba[centerIdx + 3], 255);
});
