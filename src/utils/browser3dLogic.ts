export interface VolumetricMaskResult {
  mask: Uint8Array;
  edgeDist: Float32Array;
  maxDist: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function medianChannel(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)];
}

/**
 * Segments a portrait/try-on image against a studio or uniform background
 * using multi-zone border sampling (upper wall + lower floor + per-row borders)
 * with gradient-stopped BFS flood fill, keeps the primary connected subject,
 * and computes an interior distance transform for smooth volumetric 3D inflation.
 */
export function computeForegroundSilhouette(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  colorThreshold = 35,
): VolumetricMaskResult {
  const total = width * height;
  const mask = new Uint8Array(total);
  mask.fill(1);

  if (width < 4 || height < 4 || rgba.length < total * 4) {
    return {
      mask,
      edgeDist: new Float32Array(total),
      maxDist: 1,
      minX: 0,
      maxX: Math.max(0, width - 1),
      minY: 0,
      maxY: Math.max(0, height - 1),
    };
  }

  const wallR: number[] = [];
  const wallG: number[] = [];
  const wallB: number[] = [];
  const floorR: number[] = [];
  const floorG: number[] = [];
  const floorB: number[] = [];

  const pushSample = (x: number, y: number, rArr: number[], gArr: number[], bArr: number[]) => {
    const idx = (y * width + x) * 4;
    if (rgba[idx + 3] < 20) return;
    rArr.push(rgba[idx]);
    gArr.push(rgba[idx + 1]);
    bArr.push(rgba[idx + 2]);
  };

  for (let y = Math.floor(height * 0.16); y < Math.floor(height * 0.66); y++) {
    pushSample(0, y, wallR, wallG, wallB);
    pushSample(1, y, wallR, wallG, wallB);
    pushSample(width - 1, y, wallR, wallG, wallB);
    pushSample(width - 2, y, wallR, wallG, wallB);
  }

  for (let y = Math.floor(height * 0.78); y < Math.floor(height * 0.96); y++) {
    pushSample(0, y, floorR, floorG, floorB);
    pushSample(1, y, floorR, floorG, floorB);
    pushSample(width - 1, y, floorR, floorG, floorB);
    pushSample(width - 2, y, floorR, floorG, floorB);
  }

  const wBgR = medianChannel(wallR, 235);
  const wBgG = medianChannel(wallG, 235);
  const wBgB = medianChannel(wallB, 235);

  const fBgR = medianChannel(floorR, wBgR);
  const fBgG = medianChannel(floorG, wBgG);
  const fBgB = medianChannel(floorB, wBgB);

  // Per-row border color on row y so vertical studio gradients & sharp horizontal paper-roll creases match cleanly
  const rowBgR = new Float32Array(height);
  const rowBgG = new Float32Array(height);
  const rowBgB = new Float32Array(height);
  for (let y = 0; y < height; y++) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let cnt = 0;
    for (const x of [0, 1, width - 2, width - 1]) {
      const idx = (y * width + x) * 4;
      if (rgba[idx + 3] < 20) continue;
      sr += rgba[idx];
      sg += rgba[idx + 1];
      sb += rgba[idx + 2];
      cnt++;
    }
    rowBgR[y] = cnt > 0 ? sr / cnt : wBgR;
    rowBgG[y] = cnt > 0 ? sg / cnt : wBgG;
    rowBgB[y] = cnt > 0 ? sb / cnt : wBgB;
  }

  // Central-difference edge magnitude to stop flood-fill at sharp garment/body contours
  const edgeMag = new Float32Array(total);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const lx = x > 0 ? idx - 1 : idx;
      const rx = x < width - 1 ? idx + 1 : idx;
      const uy = y > 0 ? idx - width : idx;
      const dy = y < height - 1 ? idx + width : idx;
      const gx =
        Math.abs(rgba[rx * 4] - rgba[lx * 4]) +
        Math.abs(rgba[rx * 4 + 1] - rgba[lx * 4 + 1]) +
        Math.abs(rgba[rx * 4 + 2] - rgba[lx * 4 + 2]);
      const gy =
        Math.abs(rgba[dy * 4] - rgba[uy * 4]) +
        Math.abs(rgba[dy * 4 + 1] - rgba[uy * 4 + 1]) +
        Math.abs(rgba[dy * 4 + 2] - rgba[uy * 4 + 2]);
      edgeMag[idx] = (gx + gy) / 6;
    }
  }

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const threshSq = colorThreshold * colorThreshold * 3;
  const localThreshSq = 11 * 11 * 3;
  const edgeStopLimit = 10.5;

  const minBackdropDistSq = (i4: number, y: number): number => {
    const r = rgba[i4];
    const g = rgba[i4 + 1];
    const b = rgba[i4 + 2];

    const dwR = r - wBgR;
    const dwG = g - wBgG;
    const dwB = b - wBgB;
    const dWall = dwR * dwR + dwG * dwG + dwB * dwB;

    const dfR = r - fBgR;
    const dfG = g - fBgG;
    const dfB = b - fBgB;
    const dFloor = dfR * dfR + dfG * dfG + dfB * dfB;

    const drR = r - rowBgR[y];
    const drG = g - rowBgG[y];
    const drB = b - rowBgB[y];
    const dRow = drR * drR + drG * drG + drB * drB;

    return Math.min(dWall, dFloor, dRow);
  };

  const isBgPixel = (
    pixelIndex: number,
    nextY: number,
    refR: number,
    refG: number,
    refB: number,
  ): boolean => {
    const i4 = pixelIndex * 4;
    if (rgba[i4 + 3] < 32) return true;

    const distBgSq = minBackdropDistSq(i4, nextY);
    if (distBgSq > threshSq) return false;

    const lr = rgba[i4] - refR;
    const lg = rgba[i4 + 1] - refG;
    const lb = rgba[i4 + 2] - refB;
    const localDiffSq = lr * lr + lg * lg + lb * lb;

    return localDiffSq <= localThreshSq && edgeMag[pixelIndex] <= edgeStopLimit;
  };

  const enqueueSeed = (x: number, y: number) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    const i4 = idx * 4;
    if (rgba[i4 + 3] < 32 || minBackdropDistSq(i4, y) <= threshSq * 1.35) {
      visited[idx] = 1;
      mask[idx] = 0;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    enqueueSeed(x, 0);
    enqueueSeed(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    enqueueSeed(0, y);
    enqueueSeed(width - 1, y);
  }

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % width;
    const cy = (curr - cx) / width;
    const c4 = curr * 4;
    const cr = rgba[c4];
    const cg = rgba[c4 + 1];
    const cb = rgba[c4 + 2];

    const neighbors: Array<[number, number]> = [
      [cx > 0 ? curr - 1 : -1, cy],
      [cx < width - 1 ? curr + 1 : -1, cy],
      [cy > 0 ? curr - width : -1, cy - 1],
      [cy < height - 1 ? curr + width : -1, cy + 1],
    ];

    for (const [next, ny] of neighbors) {
      if (next < 0 || visited[next]) continue;
      if (isBgPixel(next, ny, cr, cg, cb)) {
        visited[next] = 1;
        mask[next] = 0;
        queue[tail++] = next;
      }
    }
  }

  // Strip thin horizontal studio floor/horizon crease artifacts in the lower floor band
  const creaseStartY = Math.floor(height * 0.58);
  for (let y = creaseStartY; y < height - 1; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (mask[idx] !== 1) continue;
      const i4 = idx * 4;
      const sat =
        Math.max(rgba[i4], rgba[i4 + 1], rgba[i4 + 2]) -
        Math.min(rgba[i4], rgba[i4 + 1], rgba[i4 + 2]);
      if (sat > 16) continue;

      const dr = rgba[i4] - rowBgR[y];
      const dg = rgba[i4 + 1] - rowBgG[y];
      const db = rgba[i4 + 2] - rowBgB[y];
      if (dr * dr + dg * dg + db * db > 38 * 38 * 3) continue;

      let bgAbove = false;
      let bgBelow = false;
      for (let d = 1; d <= 6; d++) {
        if (y - d >= 0 && mask[(y - d) * width + x] === 0) bgAbove = true;
        if (y + d < height && mask[(y + d) * width + x] === 0) bgBelow = true;
      }
      if (bgAbove && bgBelow) {
        mask[idx] = 0;
      }
    }
  }

  // Keep only the largest connected foreground component to strip stray studio light bars / floor edges
  const compVisited = new Uint8Array(total);
  let bestPixels: number[] = [];

  for (let i = 0; i < total; i++) {
    if (mask[i] !== 1 || compVisited[i]) continue;
    const compPixels: number[] = [];
    let qh = 0;
    let qt = 0;
    compVisited[i] = 1;
    queue[qt++] = i;

    while (qh < qt) {
      const curr = queue[qh++];
      compPixels.push(curr);
      const cx = curr % width;
      const cy = (curr - cx) / width;

      const n0 = cx > 0 ? curr - 1 : -1;
      const n1 = cx < width - 1 ? curr + 1 : -1;
      const n2 = cy > 0 ? curr - width : -1;
      const n3 = cy < height - 1 ? curr + width : -1;
      for (const next of [n0, n1, n2, n3]) {
        if (next >= 0 && mask[next] === 1 && !compVisited[next]) {
          compVisited[next] = 1;
          queue[qt++] = next;
        }
      }
    }

    if (compPixels.length > bestPixels.length) {
      bestPixels = compPixels;
    }
  }

  if (bestPixels.length >= total * 0.08) {
    mask.fill(0);
    for (const idx of bestPixels) {
      mask[idx] = 1;
    }
  } else {
    mask.fill(1);
  }

  // Compute tight bounding box of the primary subject
  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x] === 1) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Two-pass chamfer distance transform for smooth rounded volume
  const INF = width + height;
  const edgeDist = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    edgeDist[i] = mask[i] === 1 ? INF : 0;
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (edgeDist[idx] === 0) continue;
      let d = edgeDist[idx];
      if (x > 0) d = Math.min(d, edgeDist[idx - 1] + 1);
      if (y > 0) d = Math.min(d, edgeDist[idx - width] + 1);
      if (x > 0 && y > 0) d = Math.min(d, edgeDist[idx - width - 1] + 1.414);
      if (x < width - 1 && y > 0) d = Math.min(d, edgeDist[idx - width + 1] + 1.414);
      edgeDist[idx] = d;
    }
  }

  let maxDist = 1;
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const idx = y * width + x;
      if (edgeDist[idx] === 0) continue;
      let d = edgeDist[idx];
      if (x < width - 1) d = Math.min(d, edgeDist[idx + 1] + 1);
      if (y < height - 1) d = Math.min(d, edgeDist[idx + width] + 1);
      if (x < width - 1 && y < height - 1) d = Math.min(d, edgeDist[idx + width + 1] + 1.414);
      if (x > 0 && y < height - 1) d = Math.min(d, edgeDist[idx + width - 1] + 1.414);
      edgeDist[idx] = d;
      if (d > maxDist) maxDist = d;
    }
  }

  return { mask, edgeDist, maxDist, minX, maxX, minY, maxY };
}

/**
 * Computes anatomical + garment fold depth offset for a normalized silhouette point.
 */
export function computeSculptDepth(
  normalizedEdgeDist: number,
  normalizedY: number,
  luminance: number,
  maxHalfDepth = 0.16,
): number {
  const clampedEdge = Math.max(0, Math.min(1, normalizedEdgeDist));
  if (clampedEdge <= 0.001) return 0;

  const inv = 1 - clampedEdge;
  const roundProfile = Math.sqrt(Math.max(0, 1 - inv * inv));

  const chestCurve = 0.86 + 0.18 * Math.exp(-Math.pow((normalizedY - 0.36) / 0.26, 2));
  const foldRelief = (luminance - 0.5) * 0.022;

  return Math.max(0.004, roundProfile * chestCurve * maxHalfDepth + foldRelief * clampedEdge);
}
