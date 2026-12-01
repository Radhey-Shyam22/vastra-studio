import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Client } from '@gradio/client';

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
const VERCEL_SAFE_BASE64_BYTES = 3_000_000;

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

async function resolveImageBlob(input: string, originUrl: string): Promise<Blob> {
  if (!input || typeof input !== 'string') {
    throw new Error('Missing try-on result image.');
  }

  if (input.startsWith('data:')) {
    const parsed = parseDataUrl(input);
    if (!parsed) throw new Error('Invalid data URL for result image.');
    if (!ALLOWED_IMAGE_MIME_TYPES.has(parsed.mimeType)) {
      throw new Error('Unsupported image format. Use JPG, PNG, or WebP.');
    }
    if (parsed.byteLength > MAX_IMAGE_BYTES) {
      throw new Error('Image exceeds the 10 MB limit.');
    }
    return new Blob([Buffer.from(parsed.base64, 'base64')], { type: parsed.mimeType });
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
          return new Blob([buf], { type: mimeType });
        } catch {
          // Try next path
        }
      }
    }

    if (originUrl) {
      const assetUrl = new URL(input, originUrl).toString();
      const resp = await fetch(assetUrl);
      if (resp.ok) {
        const mimeType = resp.headers.get('content-type') || 'image/jpeg';
        const arrayBuf = await resp.arrayBuffer();
        return new Blob([Buffer.from(arrayBuf)], { type: mimeType });
      }
    }
  }

  throw new Error('Unsupported image source for 3D conversion.');
}

function extractGlbUrlFromGradioArray(dataArr: unknown[]): string | null {
  if (!Array.isArray(dataArr)) return null;
  const urls: string[] = [];
  for (const item of dataArr) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const url = typeof obj.url === 'string' ? obj.url : '';
    const origName = typeof obj.orig_name === 'string' ? obj.orig_name : '';
    const filePath = typeof obj.path === 'string' ? obj.path : '';
    if (
      url.startsWith('http') &&
      (url.toLowerCase().includes('.glb') ||
        origName.toLowerCase().endsWith('.glb') ||
        filePath.toLowerCase().endsWith('.glb'))
    ) {
      urls.push(url);
    }
  }
  return urls.length > 0 ? urls[urls.length - 1] : null;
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
    const { image, seed = 42 } = body;

    const host = req.headers.host || '';
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto = typeof protoHeader === 'string' ? protoHeader : 'https';
    const originUrl = host ? `${proto}://${host}` : '';

    const imageBlob = await resolveImageBlob(String(image || ''), originUrl);
    const hfToken = process.env.HF_TOKEN?.trim() || undefined;
    const connectOptions = hfToken ? { token: hfToken as `hf_${string}` } : undefined;
    const numericSeed = Number.isFinite(Number(seed)) ? Math.floor(Number(seed)) : 42;

    const runTripoSg = async () => {
      const client = await Client.connect('VAST-AI/TripoSG', connectOptions);
      await client.predict('/start_session', {}).catch(() => undefined);
      const seg = await client.predict('/run_segmentation', { image: imageBlob });
      const segArr = Array.isArray(seg.data) ? seg.data : [];
      const segmentedInput = segArr[0] || imageBlob;

      const mesh = await client.predict('/image_to_3d', {
        image: segmentedInput,
        seed: numericSeed,
        num_inference_steps: 28,
        guidance_scale: 7,
        simplify: true,
        target_face_num: 35000,
      });
      const meshArr = Array.isArray(mesh.data) ? mesh.data : [];
      let glbUrl = extractGlbUrlFromGradioArray(meshArr);

      try {
        const tex = await client.predict('/run_texture', {
          image: segmentedInput,
          mesh_path: meshArr[0] || glbUrl,
          seed: numericSeed,
        });
        const texUrl = extractGlbUrlFromGradioArray(Array.isArray(tex.data) ? tex.data : []);
        if (texUrl) glbUrl = texUrl;
      } catch {
        // Keep geometry GLB if texture step fails
      }

      if (!glbUrl) throw new Error('TripoSG returned an empty 3D output.');
      return { glbUrl, engine: 'TripoSG 3D (Free HF Space)' };
    };

    const runTrellis = async () => {
      const client = await Client.connect('trellis-community/TRELLIS', connectOptions);
      await client.predict('/start_session', {});
      const prep = await client.predict('/preprocess_image', { image: imageBlob });
      const prepArr = Array.isArray(prep.data) ? prep.data : [];
      const prepared = prepArr[0] || imageBlob;
      const result = await client.predict('/generate_and_extract_glb', {
        image: prepared,
        multiimages: [],
        seed: numericSeed,
        ss_guidance_strength: 7.5,
        ss_sampling_steps: 12,
        slat_guidance_strength: 3,
        slat_sampling_steps: 12,
        multiimage_algo: 'stochastic',
        mesh_simplify: 0.95,
        texture_size: 1024,
      });
      const glbUrl = extractGlbUrlFromGradioArray(Array.isArray(result.data) ? result.data : []);
      if (!glbUrl) throw new Error('TRELLIS returned an empty 3D output.');
      return { glbUrl, engine: 'TRELLIS 3D (Free HF Space)' };
    };

    let output: { glbUrl: string; engine: string } | null = null;
    const errors: string[] = [];

    for (const run of [runTrellis, runTripoSg]) {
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
          ? 'Free Hugging Face 3D GPU servers are currently busy or out of anonymous quota.'
          : '3D model generator is temporarily unavailable. Please try again in a moment.',
        code: quotaHit ? 'HF_QUOTA_BUSY' : 'UPSTREAM_ERROR',
        details: errors[0] || 'Unknown error',
      });
    }

    const headers: Record<string, string> = {};
    if (hfToken) headers.Authorization = `Bearer ${hfToken}`;
    const glbResp = await fetch(output.glbUrl, { headers });
    if (glbResp.ok) {
      const arrayBuf = await glbResp.arrayBuffer();
      if (arrayBuf.byteLength <= VERCEL_SAFE_BASE64_BYTES) {
        const base64 = Buffer.from(arrayBuf).toString('base64');
        return res.status(200).json({
          glbDataUrl: `data:model/gltf-binary;base64,${base64}`,
          engine: output.engine,
        });
      }
    }

    return res.status(200).json({
      glbUrl: output.glbUrl,
      engine: output.engine,
    });
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Invalid 3D generation request.',
      code: 'BAD_REQUEST',
    });
  }
}
