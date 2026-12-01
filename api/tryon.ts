import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Client } from '@gradio/client';
import { GoogleGenAI } from '@google/genai';

interface VercelRequest extends IncomingMessage {
  body?: Record<string, unknown>;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => void;
}

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

interface ResolvedImage {
  blob: Blob;
  base64: string;
  mimeType: string;
}

async function readJsonBody(req: VercelRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function parseDataUrl(input: string): { mimeType: string; base64: string; byteLength: number } | null {
  const match = input.match(/^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mimeType = match[1].toLowerCase();
  const base64 = match[2];
  if (!base64) return null;
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return {
    mimeType,
    base64,
    byteLength: Math.floor((base64.length * 3) / 4) - padding,
  };
}

async function resolveImageInput(
  input: string,
  label: string,
  originUrl: string,
): Promise<ResolvedImage> {
  if (!input || typeof input !== 'string') {
    throw new Error(`Missing ${label}.`);
  }

  if (input.startsWith('data:')) {
    const parsed = parseDataUrl(input);
    if (!parsed) throw new Error(`Invalid data URL for ${label}.`);
    if (!ALLOWED_IMAGE_MIME_TYPES.has(parsed.mimeType)) {
      throw new Error(`Unsupported image format for ${label}. Use JPG, PNG, or WebP.`);
    }
    if (parsed.byteLength > MAX_IMAGE_BYTES) {
      throw new Error(`${label} exceeds the 10 MB limit.`);
    }
    const buf = Buffer.from(parsed.base64, 'base64');
    return {
      blob: new Blob([buf], { type: parsed.mimeType }),
      base64: parsed.base64,
      mimeType: parsed.mimeType,
    };
  }

  if (input.startsWith('/src/assets/')) {
    const relativeAsset = input.replace(/^\/+/, '');
    const cwd = process.cwd();
    const allowedRoots = [path.resolve(cwd, 'src', 'assets'), path.resolve(cwd, 'dist', 'src', 'assets')];
    for (const rootDir of allowedRoots) {
      const candidate = path.resolve(cwd, relativeAsset);
      const distCandidate = path.resolve(cwd, 'dist', relativeAsset);
      for (const fullPath of [candidate, distCandidate]) {
        if (!fullPath.startsWith(rootDir + path.sep)) continue;
        try {
          const buf = await fs.readFile(fullPath);
          const ext = path.extname(fullPath).toLowerCase();
          const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
          return {
            blob: new Blob([buf], { type: mimeType }),
            base64: buf.toString('base64'),
            mimeType,
          };
        } catch {
          // Try next location
        }
      }
    }

    if (originUrl) {
      const assetUrl = new URL(input, originUrl).toString();
      const resp = await fetch(assetUrl);
      if (resp.ok) {
        const mimeType = resp.headers.get('content-type') || 'image/jpeg';
        const arrayBuf = await resp.arrayBuffer();
        const buf = Buffer.from(arrayBuf);
        return {
          blob: new Blob([buf], { type: mimeType }),
          base64: buf.toString('base64'),
          mimeType,
        };
      }
    }

    throw new Error(`Sample asset not found for ${label}.`);
  }

  throw new Error(`Unsupported image source for ${label}. Please upload an image file.`);
}

async function describeGarmentWithGemini(garment: ResolvedImage): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return 'stylish casual outfit garment';
  }
  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          { inlineData: { mimeType: garment.mimeType, data: garment.base64 } },
          {
            text: 'Describe only the clothing item shown in this image in 6 to 10 plain English words for a virtual try-on model (color, fabric, garment type, sleeve length). No punctuation or extra commentary.',
          },
        ],
      },
    });
    const text = response.text?.trim();
    if (text && text.length >= 3 && text.length <= 120) {
      return text;
    }
  } catch {
    // Optional helper fallback
  }
  return 'stylish casual outfit garment';
}

function extractGradioImageUrl(item: unknown): string | null {
  if (!item || typeof item !== 'object') return null;
  const obj = item as Record<string, unknown>;
  if (typeof obj.url === 'string' && obj.url.startsWith('http')) {
    return obj.url;
  }
  return null;
}

async function fetchUrlAsDataUrl(url: string, hfToken?: string): Promise<string> {
  const headers: Record<string, string> = {};
  if (hfToken) headers.Authorization = `Bearer ${hfToken}`;
  const resp = await fetch(url, { headers });
  if (!resp.ok) throw new Error(`Failed to fetch generated image (${resp.status}).`);
  const contentType = resp.headers.get('content-type') || 'image/png';
  const arrayBuf = await resp.arrayBuffer();
  return `data:${contentType};base64,${Buffer.from(arrayBuf).toString('base64')}`;
}

function isQuotaOrBusyError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('quota') ||
    lower.includes('zerogpu') ||
    lower.includes('queue') ||
    lower.includes('rate limit') ||
    lower.includes('429') ||
    lower.includes('503')
  );
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
  }

  try {
    const body = await readJsonBody(req);
    const {
      personImage,
      garmentImage,
      garmentDescription = '',
      garmentType = 'upper_body',
      steps = 25,
      autoCrop = false,
      seed = 42,
    } = body;

    const host = req.headers.host || '';
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto = typeof protoHeader === 'string' ? protoHeader : 'https';
    const originUrl = host ? `${proto}://${host}` : '';

    const resolvedPerson = await resolveImageInput(String(personImage || ''), 'person photo', originUrl);
    const resolvedGarment = await resolveImageInput(String(garmentImage || ''), 'garment photo', originUrl);

    const validGarmentType: 'upper_body' | 'lower_body' | 'dresses' =
      garmentType === 'lower_body' || garmentType === 'dresses' ? garmentType : 'upper_body';

    const cleanDescription =
      typeof garmentDescription === 'string' && garmentDescription.trim().length > 0
        ? garmentDescription.trim().slice(0, 140)
        : await describeGarmentWithGemini(resolvedGarment);

    const hfToken = process.env.HF_TOKEN?.trim() || undefined;
    const connectOptions = hfToken ? { token: hfToken as `hf_${string}` } : undefined;
    const numericSteps = Number.isFinite(Number(steps)) ? Number(steps) : 25;
    const numericSeed = Number.isFinite(Number(seed)) ? Math.floor(Number(seed)) : 42;

    const runIdmVton = async () => {
      const client = await Client.connect('yisol/IDM-VTON', connectOptions);
      const result = await client.predict('/tryon', {
        dict: { background: resolvedPerson.blob, layers: [], composite: null },
        garm_img: resolvedGarment.blob,
        garment_des: cleanDescription,
        is_checked: true,
        is_checked_crop: Boolean(autoCrop),
        denoise_steps: Math.max(20, Math.min(40, numericSteps)),
        seed: numericSeed,
      });
      const dataArr = Array.isArray(result.data) ? result.data : [];
      const outputUrl = extractGradioImageUrl(dataArr[0]);
      if (!outputUrl) throw new Error('IDM-VTON returned an unexpected empty output.');
      return {
        imageUrl: await fetchUrlAsDataUrl(outputUrl, hfToken),
        engine: 'IDM-VTON (Free HF Space)',
      };
    };

    const runLeffa = async () => {
      const client = await Client.connect('franciszzj/Leffa', connectOptions);
      const modelType = validGarmentType === 'upper_body' ? 'viton_hd' : 'dress_code';
      const result = await client.predict('/leffa_predict_vt', {
        src_image_path: resolvedPerson.blob,
        ref_image_path: resolvedGarment.blob,
        ref_acceleration: false,
        step: Math.max(30, Math.min(50, numericSteps)),
        scale: 2.5,
        seed: numericSeed,
        vt_model_type: modelType,
        vt_garment_type: validGarmentType,
        vt_repaint: false,
      });
      const dataArr = Array.isArray(result.data) ? result.data : [];
      const outputUrl = extractGradioImageUrl(dataArr[0]);
      if (!outputUrl) throw new Error('Leffa returned an unexpected empty output.');
      return {
        imageUrl: await fetchUrlAsDataUrl(outputUrl, hfToken),
        engine: 'Leffa (Free HF Space)',
      };
    };

    let output: { imageUrl: string; engine: string } | null = null;
    const errors: string[] = [];
    const runners = validGarmentType === 'upper_body' ? [runIdmVton, runLeffa] : [runLeffa, runIdmVton];

    for (const run of runners) {
      try {
        output = await run();
        break;
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }

    if (!output) {
      const combined = errors.join(' | ');
      const quotaHit = isQuotaOrBusyError(combined);
      return res.status(quotaHit ? 429 : 502).json({
        error: quotaHit
          ? 'Free Hugging Face ZeroGPU servers are currently busy or out of anonymous quota.'
          : 'Virtual try-on service is temporarily unavailable. Please try again in a moment.',
        code: quotaHit ? 'HF_QUOTA_BUSY' : 'UPSTREAM_ERROR',
        details: errors[0] || 'Unknown error',
      });
    }

    return res.status(200).json({
      imageUrl: output.imageUrl,
      engine: output.engine,
      garmentDescription: cleanDescription,
    });
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Invalid try-on request.',
      code: 'BAD_REQUEST',
    });
  }
}
