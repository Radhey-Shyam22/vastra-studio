import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTryOnDownloadFilename,
  clampSliderPercent,
  computeComparePercent,
  extractGlbUrlFromGradioArray,
  filterGarments,
  isQuotaMessage,
  parseDataUrl,
  shouldFallbackToDirectBrowser,
  validateTryOnInput,
  type GarmentItem,
} from './tryonLogic';
import {
  computeForegroundSilhouette,
  computeSculptDepth,
} from './browser3dLogic';

const SAMPLE_GARMENTS: GarmentItem[] = [
  {
    id: 'denim',
    name: 'Selvedge Denim Jacket',
    nameHi: 'डेनिम जैकेट',
    category: 'jackets',
    garmentType: 'upper_body',
    fabric: '100% Cotton',
    color: 'Indigo',
    imageUrl: '/src/assets/images/garment_denim.jpg',
    description: 'Indigo denim trucker jacket',
  },
  {
    id: 'linen',
    name: 'Mandarin Linen Shirt',
    nameHi: 'लिनन शर्ट',
    category: 'shirts',
    garmentType: 'upper_body',
    fabric: 'Pure Linen',
    color: 'Sand',
    imageUrl: '/src/assets/images/garment_linen.jpg',
    description: 'Sand beige linen shirt',
  },
];

test('parseDataUrl extracts mimeType, base64, and byteLength', () => {
  const sample = 'data:image/png;base64,SGVsbG8=';
  const parsed = parseDataUrl(sample);
  assert.deepEqual(parsed, {
    mimeType: 'image/png',
    base64: 'SGVsbG8=',
    byteLength: 5,
  });
  assert.equal(parseDataUrl('not-a-data-url'), null);
});

test('validateTryOnInput rejects missing person or garment image', () => {
  const missingPerson = validateTryOnInput({
    personImage: '',
    garmentImage: '/src/assets/images/garment.jpg',
  });
  assert.equal(missingPerson.valid, false);
  assert.ok(missingPerson.errorEn);

  const missingGarment = validateTryOnInput({
    personImage: '/src/assets/images/person.jpg',
    garmentImage: null,
  });
  assert.equal(missingGarment.valid, false);
  assert.ok(missingGarment.errorHi);
});

test('validateTryOnInput rejects unsupported MIME types and accepts valid data URLs', () => {
  const badMime = validateTryOnInput({
    personImage: 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=',
    garmentImage: '/src/assets/images/garment.jpg',
  });
  assert.equal(badMime.valid, false);

  const valid = validateTryOnInput({
    personImage: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    garmentImage: '/src/assets/images/garment.jpg',
  });
  assert.equal(valid.valid, true);
});

test('filterGarments filters by category and search query', () => {
  assert.equal(filterGarments(SAMPLE_GARMENTS, 'all', '').length, 2);
  assert.equal(filterGarments(SAMPLE_GARMENTS, 'jackets', '').length, 1);
  assert.equal(filterGarments(SAMPLE_GARMENTS, 'all', 'linen').length, 1);
  assert.equal(filterGarments(SAMPLE_GARMENTS, 'jackets', 'linen').length, 0);
});

test('clampSliderPercent and computeComparePercent stay within bounds', () => {
  assert.equal(clampSliderPercent(-10), 2);
  assert.equal(clampSliderPercent(120), 98);
  assert.equal(computeComparePercent(150, 100, 200), 25);
  assert.equal(computeComparePercent(150, 100, 0), 50);
});

test('buildTryOnDownloadFilename produces clean slugified filenames', () => {
  assert.equal(
    buildTryOnDownloadFilename('Selvedge Denim Jacket!', 1700000000000, 'png'),
    'vastra-tryon-selvedge-denim-jacket-1700000000000.png',
  );
});

test('shouldFallbackToDirectBrowser triggers on Vercel 404, 504, or non-JSON responses', () => {
  assert.equal(
    shouldFallbackToDirectBrowser({ status: 404, contentType: 'text/plain' }),
    true,
  );
  assert.equal(
    shouldFallbackToDirectBrowser({ status: 504, contentType: 'text/html' }),
    true,
  );
  assert.equal(
    shouldFallbackToDirectBrowser({ status: 200, contentType: 'text/html' }),
    true,
  );
  assert.equal(
    shouldFallbackToDirectBrowser({
      status: 400,
      contentType: 'application/json',
      errorCode: 'BAD_REQUEST',
    }),
    false,
  );
});

test('isQuotaMessage detects ZeroGPU and rate limit responses', () => {
  assert.equal(isQuotaMessage('You have exceeded your ZeroGPU quota'), true);
  assert.equal(isQuotaMessage('Invalid image dimensions'), false);
});

test('extractGlbUrlFromGradioArray prefers textured final GLB output', () => {
  const arr = [
    { url: 'https://example.hf.space/file=/tmp/mesh_white.glb', orig_name: 'mesh_white.glb' },
    { url: 'https://example.hf.space/file=/tmp/mesh_textured.glb', orig_name: 'mesh_textured.glb' },
    { url: 'https://example.hf.space/file=/tmp/preview.mp4', orig_name: 'preview.mp4' },
  ];
  assert.equal(
    extractGlbUrlFromGradioArray(arr),
    'https://example.hf.space/file=/tmp/mesh_textured.glb',
  );
  assert.equal(extractGlbUrlFromGradioArray([]), null);
});

test('computeForegroundSilhouette isolates centered subject against two-tone studio wall, floor, and spotlight', () => {
  const w = 36;
  const h = 48;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const inUpper = y >= 6 && y <= 20 && x >= 11 && x <= 24;
      const inLower = y > 20 && y <= 42 && x >= 12 && x <= 23;
      if (inUpper) {
        // White t-shirt
        rgba[idx] = 247;
        rgba[idx + 1] = 248;
        rgba[idx + 2] = 250;
      } else if (inLower) {
        // Dark indigo jeans
        rgba[idx] = 28;
        rgba[idx + 1] = 56;
        rgba[idx + 2] = 105;
      } else if (y === 34) {
        // Thin dark horizontal paper-roll shadow crease across studio backdrop
        rgba[idx] = 122;
        rgba[idx + 1] = 124;
        rgba[idx + 2] = 127;
      } else if (y > 34) {
        // Darker gray studio floor
        rgba[idx] = 178;
        rgba[idx + 1] = 180;
        rgba[idx + 2] = 183;
      } else {
        // Studio wall with subtle radial spotlight brightening around center
        const distCenter = Math.hypot(x - 18, y - 15);
        const shade = Math.round(202 + Math.max(0, 28 - distCenter * 2));
        rgba[idx] = shade;
        rgba[idx + 1] = shade + 1;
        rgba[idx + 2] = shade + 3;
      }
      rgba[idx + 3] = 255;
    }
  }
  const res = computeForegroundSilhouette(rgba, w, h);
  assert.equal(res.mask[0], 0);
  assert.equal(res.mask[34 * w + 4], 0); // horizon crease stripped
  assert.equal(res.mask[40 * w + 4], 0); // floor stripped
  assert.equal(res.mask[14 * w + 7], 0); // radial halo outside shirt stripped
  assert.equal(res.mask[14 * w + 18], 1); // white t-shirt preserved
  assert.equal(res.mask[30 * w + 18], 1); // jeans preserved
  assert.ok(res.minX >= 10 && res.maxX <= 25);
  assert.ok(res.maxDist > 2);
});

test('computeSculptDepth tapers to zero at edges and peaks smoothly in center', () => {
  assert.equal(computeSculptDepth(0, 0.4, 0.5), 0);
  const edgeDepth = computeSculptDepth(0.15, 0.4, 0.5);
  const centerDepth = computeSculptDepth(1.0, 0.4, 0.5);
  assert.ok(centerDepth > edgeDepth && edgeDepth > 0);
});


