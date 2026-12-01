import { Client } from '@gradio/client';
import {
  isQuotaMessage,
  shouldFallbackToDirectBrowser,
  type TryOnGarmentType,
} from './tryonLogic';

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
