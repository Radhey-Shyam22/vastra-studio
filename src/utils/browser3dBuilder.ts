import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { computeForegroundSilhouette, computeSculptDepth } from './browser3dLogic';

const ANALYSIS_W = 192;
const ANALYSIS_H = 256;
const GRID_COLS = 104;
const GRID_ROWS = 138;

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image for 3D preview.'));
    img.src = src;
  });
}

/**
 * Builds a closed, watertight, double-sided volumetric 3D .glb mesh directly in the browser
 * from the try-on result image whenever cloud GPU queues are busy or at quota.
 */
export async function buildBrowser3dGlb(imageUrl: string): Promise<{
  glbDataUrl: string;
  engine: string;
}> {
  const img = await loadHtmlImage(imageUrl);
  const srcW = Math.max(1, img.naturalWidth || img.width || 768);
  const srcH = Math.max(1, img.naturalHeight || img.height || 1024);

  // 1. Analyze foreground silhouette on a compact grid
  const analysisCanvas = document.createElement('canvas');
  analysisCanvas.width = ANALYSIS_W;
  analysisCanvas.height = ANALYSIS_H;
  const aCtx = analysisCanvas.getContext('2d');
  if (!aCtx) {
    throw new Error('2D canvas unavailable for 3D generation.');
  }
  aCtx.drawImage(img, 0, 0, ANALYSIS_W, ANALYSIS_H);
  const imgData = aCtx.getImageData(0, 0, ANALYSIS_W, ANALYSIS_H);
  const silhouette = computeForegroundSilhouette(imgData.data, ANALYSIS_W, ANALYSIS_H);

  // 2. Build texture atlas: left half = front try-on, right half = softly shaded back
  const texCanvas = document.createElement('canvas');
  texCanvas.width = 1024;
  texCanvas.height = 1024;
  const tCtx = texCanvas.getContext('2d');
  if (!tCtx) {
    throw new Error('Could not initialize 3D texture canvas.');
  }
  tCtx.fillStyle = '#e5e7eb';
  tCtx.fillRect(0, 0, 1024, 1024);
  tCtx.drawImage(img, 0, 0, srcW, srcH, 0, 0, 512, 1024);

  tCtx.save();
  tCtx.translate(1024, 0);
  tCtx.scale(-1, 1);
  tCtx.drawImage(img, 0, 0, srcW, srcH, 0, 0, 512, 1024);
  tCtx.restore();
  tCtx.fillStyle = 'rgba(17, 19, 21, 0.16)';
  tCtx.fillRect(512, 0, 512, 1024);

  const texture = new THREE.CanvasTexture(texCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;

  // 3. Determine kept quads first so perimeter edges clamp cleanly to z = 0 (watertight seam)
  const spanX = Math.max(8, silhouette.maxX - silhouette.minX + 1);
  const spanY = Math.max(8, silhouette.maxY - silhouette.minY + 1);
  const aspectRatio = (spanX / ANALYSIS_W) / (spanY / ANALYSIS_H) * (srcW / srcH);
  const modelHeight = 1.8;
  const modelWidth = Math.min(1.45, Math.max(0.55, modelHeight * aspectRatio));
  const maxHalfDepth = Math.min(0.18, modelWidth * 0.22);

  const cols = GRID_COLS;
  const rows = GRID_ROWS;
  const vertsPerSide = (cols + 1) * (rows + 1);

  const inside = new Uint8Array(vertsPerSide);
  const normEdgeArr = new Float32Array(vertsPerSide);
  const lumArr = new Float32Array(vertsPerSide);
  const uImgArr = new Float32Array(vertsPerSide);
  const vImgArr = new Float32Array(vertsPerSide);
  const normDenominator = Math.max(6, silhouette.maxDist * 0.72);

  for (let r = 0; r <= rows; r++) {
    const vLocal = r / rows;
    const ay = Math.min(
      ANALYSIS_H - 1,
      Math.max(0, Math.round(silhouette.minY + vLocal * (spanY - 1))),
    );
    const vImg = (ay + 0.5) / ANALYSIS_H;

    for (let c = 0; c <= cols; c++) {
      const uLocal = c / cols;
      const ax = Math.min(
        ANALYSIS_W - 1,
        Math.max(0, Math.round(silhouette.minX + uLocal * (spanX - 1))),
      );
      const uImg = (ax + 0.5) / ANALYSIS_W;

      const aIdx = ay * ANALYSIS_W + ax;
      const isFg = silhouette.mask[aIdx] === 1;
      const vIdx = r * (cols + 1) + c;

      inside[vIdx] = isFg ? 1 : 0;
      uImgArr[vIdx] = uImg;
      vImgArr[vIdx] = vImg;

      const p4 = aIdx * 4;
      lumArr[vIdx] =
        (0.299 * imgData.data[p4] + 0.587 * imgData.data[p4 + 1] + 0.114 * imgData.data[p4 + 2]) /
        255;
      normEdgeArr[vIdx] = isFg ? Math.min(1, silhouette.edgeDist[aIdx] / normDenominator) : 0;
    }
  }

  // Decide active quads & mark vertices adjacent to any inactive quad or outer border as seam vertices (z = 0)
  const activeQuads = new Uint8Array(rows * cols);
  const vertexQuadCount = new Uint8Array(vertsPerSide);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = (r + 1) * (cols + 1) + c;
      const e = d + 1;

      if (inside[a] + inside[b] + inside[d] + inside[e] >= 3) {
        activeQuads[r * cols + c] = 1;
        vertexQuadCount[a]++;
        vertexQuadCount[b]++;
        vertexQuadCount[d]++;
        vertexQuadCount[e]++;
      }
    }
  }

  const positions = new Float32Array(vertsPerSide * 2 * 3);
  const uvs = new Float32Array(vertsPerSide * 2 * 2);

  for (let r = 0; r <= rows; r++) {
    const vLocal = r / rows;
    const yWorld = (1 - vLocal) * modelHeight;

    for (let c = 0; c <= cols; c++) {
      const uLocal = c / cols;
      const xWorld = (uLocal - 0.5) * modelWidth;
      const vIdx = r * (cols + 1) + c;

      const isOuterGridBorder = r === 0 || r === rows || c === 0 || c === cols;
      const isSeamVertex = isOuterGridBorder || vertexQuadCount[vIdx] < 4 || inside[vIdx] === 0;
      const depth = isSeamVertex
        ? 0
        : computeSculptDepth(normEdgeArr[vIdx], vLocal, lumArr[vIdx], maxHalfDepth);

      const uImg = uImgArr[vIdx];
      const vImg = vImgArr[vIdx];

      const f3 = vIdx * 3;
      positions[f3] = xWorld;
      positions[f3 + 1] = yWorld;
      positions[f3 + 2] = depth;

      const f2 = vIdx * 2;
      uvs[f2] = uImg * 0.5;
      uvs[f2 + 1] = vImg;

      const b3 = (vertsPerSide + vIdx) * 3;
      positions[b3] = xWorld;
      positions[b3 + 1] = yWorld;
      positions[b3 + 2] = -depth * 0.78;

      const b2 = (vertsPerSide + vIdx) * 2;
      uvs[b2] = 0.5 + (1 - uImg) * 0.5;
      uvs[b2 + 1] = vImg;
    }
  }

  const indices: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (activeQuads[r * cols + c] !== 1) continue;
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = (r + 1) * (cols + 1) + c;
      const e = d + 1;

      indices.push(a, d, b);
      indices.push(b, d, e);

      const ba = vertsPerSide + a;
      const bb = vertsPerSide + b;
      const bd = vertsPerSide + d;
      const be = vertsPerSide + e;
      indices.push(ba, bb, bd);
      indices.push(bb, be, bd);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  // Ensure every normal vector is unit length to satisfy strict glTF 2.0 validation
  const normAttr = geometry.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < normAttr.count; i++) {
    const nx = normAttr.getX(i);
    const ny = normAttr.getY(i);
    const nz = normAttr.getZ(i);
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-6) {
      normAttr.setXYZ(i, nx / len, ny / len, nz / len);
    } else {
      normAttr.setXYZ(i, 0, 0, i >= vertsPerSide ? -1 : 1);
    }
  }

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.76,
    metalness: 0.04,
    side: THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'VastraOutfit3D';

  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      mesh,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          reject(new Error('Unexpected GLTF output format.'));
        }
      },
      (err) => reject(err instanceof Error ? err : new Error('GLB export failed.')),
      { binary: true },
    );
  });

  geometry.dispose();
  material.dispose();
  texture.dispose();

  const blob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
  return {
    glbDataUrl: URL.createObjectURL(blob),
    engine: 'Instant 3D Sculpt (On-Device)',
  };
}
