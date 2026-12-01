import { Client } from '@gradio/client';
import {
  extractGlbUrlFromGradioArray,
  isQuotaMessage,
  shouldFallbackToDirectBrowser,
  type TryOnGarmentType,
} from './tryonLogic';
import { buildBrowser3dGlb } from './browser3dBuilder';

export interface TryOnRequestPayload {
  personImage: string;
  garmentImage: string;
  garmentDescription: string;
  garmentType: TryOnGarmentType;
  steps: number;
  autoCrop: boolean;
  seed?: number;
}

export interface TryOnResponsePayload {
  imageUrl: string;
  engine: string;
}

export interface To3DRequestPayload {
  image: string;
  seed?: number;
}

export interface To3DResponsePayload {
  glbDataUrl: string;
  engine: string;
}

export class TryOnClientError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

async function urlOrDataUrlToBlob(input: string): Promise<Blob> {
  const resp = await fetch(input);
  if (!resp.ok) {
    throw new Error(`Could not load image (${resp.status}).`);
  }
  return await resp.blob();
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode result image.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read result image.'));
    reader.readAsDataURL(blob);
  });
}

function extractGradioOutputUrl(item: unknown): string | null {
  if (!item || typeof item !== 'object') return null;
  const obj = item as Record<string, unknown>;
  if (typeof obj.url === 'string' && obj.url.startsWith('http')) {
    return obj.url;
  }
  return null;
}

async function fetchOutputAsDataUrl(url: string): Promise<string> {
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Could not download generated image (${resp.status}).`);
  }
  const blob = await resp.blob();
  return await blobToDataUrl(blob);
}

async function runDirectBrowserTryOn(
  payload: TryOnRequestPayload,
  signal?: AbortSignal,
): Promise<TryOnResponsePayload> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const [personBlob, garmentBlob] = await Promise.all([
    urlOrDataUrlToBlob(payload.personImage),
    urlOrDataUrlToBlob(payload.garmentImage),
  ]);

  const description = payload.garmentDescription.trim() || 'stylish casual outfit garment';
  const seed = payload.seed ?? 42;
  const errors: string[] = [];

  const tryIdmVton = async (): Promise<TryOnResponsePayload> => {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const client = await Client.connect('yisol/IDM-VTON');
    const result = await client.predict('/tryon', {
      dict: { background: personBlob, layers: [], composite: null },
      garm_img: garmentBlob,
      garment_des: description,
      is_checked: true,
      is_checked_crop: payload.autoCrop,
      denoise_steps: Math.max(20, Math.min(40, payload.steps)),
      seed,
    });
    const dataArr = Array.isArray(result.data) ? result.data : [];
    const outputUrl = extractGradioOutputUrl(dataArr[0]);
    if (!outputUrl) throw new Error('IDM-VTON returned an empty result.');
    return {
      imageUrl: await fetchOutputAsDataUrl(outputUrl),
      engine: 'IDM-VTON (Direct Free HF Space)',
    };
  };

  const tryLeffa = async (): Promise<TryOnResponsePayload> => {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const client = await Client.connect('franciszzj/Leffa');
    const modelType = payload.garmentType === 'upper_body' ? 'viton_hd' : 'dress_code';
    const result = await client.predict('/leffa_predict_vt', {
      src_image_path: personBlob,
      ref_image_path: garmentBlob,
      ref_acceleration: false,
      step: Math.max(30, Math.min(50, payload.steps)),
      scale: 2.5,
      seed,
      vt_model_type: modelType,
      vt_garment_type: payload.garmentType,
      vt_repaint: false,
    });
    const dataArr = Array.isArray(result.data) ? result.data : [];
    const outputUrl = extractGradioOutputUrl(dataArr[0]);
    if (!outputUrl) throw new Error('Leffa returned an empty result.');
    return {
      imageUrl: await fetchOutputAsDataUrl(outputUrl),
      engine: 'Leffa (Direct Free HF Space)',
    };
  };

  const runners =
    payload.garmentType === 'upper_body' ? [tryIdmVton, tryLeffa] : [tryLeffa, tryIdmVton];

  for (const run of runners) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    try {
      return await run();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  const combined = errors.join(' | ');
  if (isQuotaMessage(combined)) {
    throw new TryOnClientError(combined, 'HF_QUOTA_BUSY');
  }
  throw new TryOnClientError(
    errors[0] || 'Virtual try-on service is temporarily unavailable.',
    'UPSTREAM_ERROR',
  );
}

export async function runTryOnRequest(
  payload: TryOnRequestPayload,
  signal?: AbortSignal,
): Promise<TryOnResponsePayload> {
  let shouldUseBrowserDirect = false;
  let serverErrorMessage = '';
  let serverErrorCode = '';

  try {
    const response = await fetch('/api/tryon', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify(payload),
    });

    const contentType = response.headers.get('content-type');
    const rawText = await response.text();
    let parsed: { imageUrl?: string; engine?: string; error?: string; code?: string } | null = null;

    if (contentType && contentType.toLowerCase().includes('application/json') && rawText) {
      try {
        parsed = JSON.parse(rawText) as {
          imageUrl?: string;
          engine?: string;
          error?: string;
          code?: string;
        };
      } catch {
        parsed = null;
      }
    }

    if (response.ok && parsed?.imageUrl) {
      return {
        imageUrl: parsed.imageUrl,
        engine: parsed.engine || 'Virtual Try-On',
      };
    }

    serverErrorMessage = parsed?.error || `Server error (${response.status})`;
    serverErrorCode = parsed?.code || 'UPSTREAM_ERROR';

    shouldUseBrowserDirect = shouldFallbackToDirectBrowser({
      status: response.status,
      contentType,
      errorCode: parsed?.code,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    shouldUseBrowserDirect = true;
  }

  if (shouldUseBrowserDirect) {
    return await runDirectBrowserTryOn(payload, signal);
  }

  throw new TryOnClientError(serverErrorMessage, serverErrorCode);
}

async function fetchGlbAsObjectUrl(url: string, signal?: AbortSignal): Promise<string> {
  const resp = await fetch(url, { signal });
  if (!resp.ok) {
    throw new Error(`Could not download generated 3D model (${resp.status}).`);
  }
  const blob = await resp.blob();
  return URL.createObjectURL(blob);
}

async function runDirectBrowserTo3D(
  payload: To3DRequestPayload,
  signal?: AbortSignal,
): Promise<To3DResponsePayload> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  const imageBlob = await urlOrDataUrlToBlob(payload.image);
  const seed = payload.seed ?? 42;
  const errors: string[] = [];

  const tryTripoSg = async (): Promise<To3DResponsePayload> => {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const client = await Client.connect('VAST-AI/TripoSG');
    await client.predict('/start_session', {}).catch(() => undefined);
    const seg = await client.predict('/run_segmentation', { image: imageBlob });
    const segArr = Array.isArray(seg.data) ? seg.data : [];
    const segmentedInput = segArr[0] || imageBlob;

    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const mesh = await client.predict('/image_to_3d', {
      image: segmentedInput,
      seed,
      num_inference_steps: 28,
      guidance_scale: 7,
      simplify: true,
      target_face_num: 35000,
    });
    const meshArr = Array.isArray(mesh.data) ? mesh.data : [];
    let glbUrl = extractGlbUrlFromGradioArray(meshArr);

    try {
      if (!signal?.aborted) {
        const tex = await client.predict('/run_texture', {
          image: segmentedInput,
          mesh_path: meshArr[0] || glbUrl,
          seed,
        });
        const texUrl = extractGlbUrlFromGradioArray(Array.isArray(tex.data) ? tex.data : []);
        if (texUrl) glbUrl = texUrl;
      }
    } catch {
      // Fall back to untextured mesh GLB if texture pass fails
    }

    if (!glbUrl) throw new Error('TripoSG returned an empty 3D model.');
    return {
      glbDataUrl: await fetchGlbAsObjectUrl(glbUrl, signal),
      engine: 'TripoSG 3D (Direct Free HF Space)',
    };
  };

  const tryTrellis = async (): Promise<To3DResponsePayload> => {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const client = await Client.connect('trellis-community/TRELLIS');
    await client.predict('/start_session', {});
    const prep = await client.predict('/preprocess_image', { image: imageBlob });
    const prepArr = Array.isArray(prep.data) ? prep.data : [];
    const prepared = prepArr[0] || imageBlob;

    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const result = await client.predict('/generate_and_extract_glb', {
      image: prepared,
      multiimages: [],
      seed,
      ss_guidance_strength: 7.5,
      ss_sampling_steps: 12,
      slat_guidance_strength: 3,
      slat_sampling_steps: 12,
      multiimage_algo: 'stochastic',
      mesh_simplify: 0.95,
      texture_size: 1024,
    });
    const glbUrl = extractGlbUrlFromGradioArray(Array.isArray(result.data) ? result.data : []);
    if (!glbUrl) throw new Error('TRELLIS returned an empty 3D model.');
    return {
      glbDataUrl: await fetchGlbAsObjectUrl(glbUrl, signal),
      engine: 'TRELLIS 3D (Direct Free HF Space)',
    };
  };

  const tryHunyuanShape = async (): Promise<To3DResponsePayload> => {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const client = await Client.connect('tencent/Hunyuan3D-2.1');
    const result = await client.predict('/shape_generation', {
      image: imageBlob,
      mv_image_front: null,
      mv_image_back: null,
      mv_image_left: null,
      mv_image_right: null,
      steps: 20,
      guidance_scale: 5,
      seed,
      octree_resolution: 256,
      check_box_rembg: true,
      num_chunks: 8000,
      randomize_seed: false,
    });
    const glbUrl = extractGlbUrlFromGradioArray(Array.isArray(result.data) ? result.data : []);
    if (!glbUrl) throw new Error('Hunyuan3D returned an empty 3D model.');
    return {
      glbDataUrl: await fetchGlbAsObjectUrl(glbUrl, signal),
      engine: 'Hunyuan3D-2.1 (Direct Free HF Space)',
    };
  };

  const tryInstantMesh = async (): Promise<To3DResponsePayload> => {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const client = await Client.connect('TencentARC/InstantMesh');
    const prep = await client.predict('/preprocess', {
      input_image: imageBlob,
      do_remove_background: true,
    });
    const prepArr = Array.isArray(prep.data) ? prep.data : [];
    const prepared = prepArr[0] || imageBlob;

    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    await client.predict('/generate_mvs', {
      input_image: prepared,
      sample_steps: 50,
      sample_seed: seed,
    });

    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const result = await client.predict('/make3d', {});
    const glbUrl = extractGlbUrlFromGradioArray(Array.isArray(result.data) ? result.data : []);
    if (!glbUrl) throw new Error('InstantMesh returned an empty 3D model.');
    return {
      glbDataUrl: await fetchGlbAsObjectUrl(glbUrl, signal),
      engine: 'InstantMesh 3D (Direct Free HF Space)',
    };
  };

  for (const run of [tryTrellis, tryInstantMesh, tryTripoSg, tryHunyuanShape]) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    try {
      return await run();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }

  const combined = errors.join(' | ');
  if (isQuotaMessage(combined)) {
    throw new TryOnClientError(combined, 'HF_QUOTA_BUSY');
  }
  throw new TryOnClientError(
    '3D model generator is temporarily busy. Please try again in a moment.',
    'UPSTREAM_ERROR',
  );
}

export async function runImageTo3dRequest(
  payload: To3DRequestPayload,
  signal?: AbortSignal,
): Promise<To3DResponsePayload> {
  let shouldUseBrowserDirect = false;
  let serverErrorMessage = '';
  let serverErrorCode = '';

  try {
    const response = await fetch('/api/to3d', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify(payload),
    });

    const contentType = response.headers.get('content-type');
    const rawText = await response.text();
    let parsed: {
      glbDataUrl?: string;
      glbUrl?: string;
      engine?: string;
      error?: string;
      code?: string;
    } | null = null;

    if (contentType && contentType.toLowerCase().includes('application/json') && rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }
    }

    if (response.ok && parsed?.glbDataUrl) {
      return {
        glbDataUrl: parsed.glbDataUrl,
        engine: parsed.engine || '3D View',
      };
    }

    if (response.ok && parsed?.glbUrl) {
      return {
        glbDataUrl: await fetchGlbAsObjectUrl(parsed.glbUrl, signal),
        engine: parsed.engine || '3D View',
      };
    }

    serverErrorMessage = parsed?.error || `Server error (${response.status})`;
    serverErrorCode = parsed?.code || 'UPSTREAM_ERROR';

    shouldUseBrowserDirect = shouldFallbackToDirectBrowser({
      status: response.status,
      contentType,
      errorCode: parsed?.code,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    shouldUseBrowserDirect = true;
  }

  if (shouldUseBrowserDirect) {
    try {
      return await runDirectBrowserTo3D(payload, signal);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      // Seamless zero-quota fallback: sculpt a closed volumetric 3D .glb directly in browser
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      return await buildBrowser3dGlb(payload.image);
    }
  }

  throw new TryOnClientError(serverErrorMessage, serverErrorCode);
}
