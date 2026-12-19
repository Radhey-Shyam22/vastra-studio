import 'dotenv/config';
import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@gradio/client';
import { GoogleGenAI } from '@google/genai';
import {
  extractGlbUrlFromGradioArray,
  parseDataUrl,
  isSupportedImageMime,
  MAX_IMAGE_BYTES,
  type LanguageCode,
  type TryOnGarmentType,
} from './src/utils/tryonLogic.ts';
import {
  buildFitAdvisorPrompt,
  classifyGeminiApiError,
  extractFitAdvisorJsonText,
  FIT_ADVISOR_JSON_SCHEMA,
  FIT_ADVISOR_SYSTEM_INSTRUCTION,
  normalizeFitAdvisorReport,
  parseFitAdvisorJsonOutput,
  validateFitAdvisorRequest,
  type FitPreference,
} from './src/utils/fitAdvisorLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;

const ALLOWED_LOCAL_ASSET_DIRS = [
  path.resolve(__dirname, 'src', 'assets'),
  path.resolve(__dirname, 'dist', 'src', 'assets'),
];

interface ResolvedImage {
  blob: Blob;
  base64: string;
  mimeType: string;
}

async function resolveImageInput(input: string, label: string): Promise<ResolvedImage> {
  if (!input || typeof input !== 'string') {
    throw new Error(`Missing ${label}.`);
  }

  if (input.startsWith('data:')) {
    const parsed = parseDataUrl(input);
    if (!parsed) {
      throw new Error(`Invalid data URL for ${label}.`);
    }
    if (!isSupportedImageMime(parsed.mimeType)) {
      throw new Error(`Unsupported image format for ${label}. Use JPG, PNG, or WebP.`);
    }
    if (parsed.byteLength > MAX_IMAGE_BYTES) {
      throw new Error(`${label} exceeds the 10 MB limit.`);
    }
    const buf = Buffer.from(parsed.base64, 'base64');
    const normalizedMime =
      parsed.mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : parsed.mimeType.toLowerCase();
    return {
      blob: new Blob([buf], { type: normalizedMime }),
      base64: parsed.base64,
      mimeType: normalizedMime,
    };
  }

  if (input.startsWith('/src/assets/')) {
    const relativeAsset = input.replace(/^\/+/, '');
    for (const rootDir of ALLOWED_LOCAL_ASSET_DIRS) {
      const candidate = path.resolve(__dirname, relativeAsset);
      const distCandidate = path.resolve(__dirname, 'dist', relativeAsset);
      for (const fullPath of [candidate, distCandidate]) {
        if (!fullPath.startsWith(rootDir + path.sep)) {
          continue;
        }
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
          // Try next directory
        }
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
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: garment.mimeType,
                data: garment.base64,
              },
            },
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
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Gracefully fall back if free Gemini key is unavailable or rate-limited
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
  if (hfToken) {
    headers.Authorization = `Bearer ${hfToken}`;
  }
  const resp = await fetch(url, { headers });
  if (!resp.ok) {
    throw new Error(`Failed to fetch generated image (${resp.status}).`);
  }
  const contentType = resp.headers.get('content-type') || 'image/png';
  const arrayBuf = await resp.arrayBuffer();
  const base64 = Buffer.from(arrayBuf).toString('base64');
  return `data:${contentType};base64,${base64}`;
}

async function runIdmVton(params: {
  personBlob: Blob;
  garmentBlob: Blob;
  garmentDescription: string;
  steps: number;
  autoCrop: boolean;
  seed: number;
  hfToken?: string;
}): Promise<{ imageUrl: string; engine: string }> {
  const connectOptions = params.hfToken ? { token: params.hfToken as `hf_${string}` } : undefined;
  const client = await Client.connect('yisol/IDM-VTON', connectOptions);
  const result = await client.predict('/tryon', {
    dict: { background: params.personBlob, layers: [], composite: null },
    garm_img: params.garmentBlob,
    garment_des: params.garmentDescription,
    is_checked: true,
    is_checked_crop: params.autoCrop,
    denoise_steps: Math.max(20, Math.min(40, params.steps)),
    seed: params.seed,
  });

  const dataArr = Array.isArray(result.data) ? result.data : [];
  const outputUrl = extractGradioImageUrl(dataArr[0]);
  if (!outputUrl) {
    throw new Error('IDM-VTON returned an unexpected empty output.');
  }
  const imageUrl = await fetchUrlAsDataUrl(outputUrl, params.hfToken);
  return { imageUrl, engine: 'IDM-VTON (Free HF Space)' };
}

async function runLeffa(params: {
  personBlob: Blob;
  garmentBlob: Blob;
  garmentType: 'upper_body' | 'lower_body' | 'dresses';
  steps: number;
  seed: number;
  hfToken?: string;
}): Promise<{ imageUrl: string; engine: string }> {
  const connectOptions = params.hfToken ? { token: params.hfToken as `hf_${string}` } : undefined;
  const client = await Client.connect('franciszzj/Leffa', connectOptions);
  const modelType = params.garmentType === 'upper_body' ? 'viton_hd' : 'dress_code';
  const result = await client.predict('/leffa_predict_vt', {
    src_image_path: params.personBlob,
    ref_image_path: params.garmentBlob,
    ref_acceleration: false,
    step: Math.max(30, Math.min(50, params.steps)),
    scale: 2.5,
    seed: params.seed,
    vt_model_type: modelType,
    vt_garment_type: params.garmentType,
    vt_repaint: false,
  });

  const dataArr = Array.isArray(result.data) ? result.data : [];
  const outputUrl = extractGradioImageUrl(dataArr[0]);
  if (!outputUrl) {
    throw new Error('Leffa returned an unexpected empty output.');
  }
  const imageUrl = await fetchUrlAsDataUrl(outputUrl, params.hfToken);
  return { imageUrl, engine: 'Leffa (Free HF Space)' };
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

async function fetchBinaryAsDataUrl(
  url: string,
  fallbackMime: string,
  hfToken?: string,
): Promise<string> {
  const headers: Record<string, string> = {};
  if (hfToken) {
    headers.Authorization = `Bearer ${hfToken}`;
  }
  const resp = await fetch(url, { headers });
  if (!resp.ok) {
    throw new Error(`Failed to fetch generated 3D model (${resp.status}).`);
  }
  const arrayBuf = await resp.arrayBuffer();
  const base64 = Buffer.from(arrayBuf).toString('base64');
  return `data:${fallbackMime};base64,${base64}`;
}

async function runTripoSg3D(params: {
  imageBlob: Blob;
  seed: number;
  hfToken?: string;
}): Promise<{ glbDataUrl: string; engine: string }> {
  const connectOptions = params.hfToken ? { token: params.hfToken as `hf_${string}` } : undefined;
  const client = await Client.connect('VAST-AI/TripoSG', connectOptions);
  await client.predict('/start_session', {}).catch(() => undefined);
  const seg = await client.predict('/run_segmentation', { image: params.imageBlob });
  const segArr = Array.isArray(seg.data) ? seg.data : [];
  const segmentedInput = segArr[0] || params.imageBlob;

  const mesh = await client.predict('/image_to_3d', {
    image: segmentedInput,
    seed: params.seed,
    num_inference_steps: 28,
    guidance_scale: 7,
    simplify: true,
    target_face_num: 35000,
  });
  const meshArr = Array.isArray(mesh.data) ? mesh.data : [];
  const rawMeshUrl = extractGlbUrlFromGradioArray(meshArr);

  let finalUrl = rawMeshUrl;
  try {
    const textured = await client.predict('/run_texture', {
      image: segmentedInput,
      mesh_path: meshArr[0] || rawMeshUrl,
      seed: params.seed,
    });
    const texArr = Array.isArray(textured.data) ? textured.data : [];
    const texturedUrl = extractGlbUrlFromGradioArray(texArr);
    if (texturedUrl) {
      finalUrl = texturedUrl;
    }
  } catch {
    // Keep geometry GLB if texture pass fails
  }

  if (!finalUrl) {
    throw new Error('TripoSG returned an unexpected empty 3D output.');
  }

  const glbDataUrl = await fetchBinaryAsDataUrl(finalUrl, 'model/gltf-binary', params.hfToken);
  return { glbDataUrl, engine: 'TripoSG 3D (Free HF Space)' };
}

async function runTrellis3D(params: {
  imageBlob: Blob;
  seed: number;
  hfToken?: string;
}): Promise<{ glbDataUrl: string; engine: string }> {
  const connectOptions = params.hfToken ? { token: params.hfToken as `hf_${string}` } : undefined;
  const client = await Client.connect('trellis-community/TRELLIS', connectOptions);
  await client.predict('/start_session', {});
  const prep = await client.predict('/preprocess_image', { image: params.imageBlob });
  const prepArr = Array.isArray(prep.data) ? prep.data : [];
  const preparedInput = prepArr[0] || params.imageBlob;

  const result = await client.predict('/generate_and_extract_glb', {
    image: preparedInput,
    multiimages: [],
    seed: params.seed,
    ss_guidance_strength: 7.5,
    ss_sampling_steps: 12,
    slat_guidance_strength: 3,
    slat_sampling_steps: 12,
    multiimage_algo: 'stochastic',
    mesh_simplify: 0.95,
    texture_size: 1024,
  });

  const dataArr = Array.isArray(result.data) ? result.data : [];
  const outputUrl = extractGlbUrlFromGradioArray(dataArr);
  if (!outputUrl) {
    throw new Error('TRELLIS returned an unexpected empty 3D output.');
  }
  const glbDataUrl = await fetchBinaryAsDataUrl(outputUrl, 'model/gltf-binary', params.hfToken);
  return { glbDataUrl, engine: 'TRELLIS 3D (Free HF Space)' };
}

async function runHunyuanShape3D(params: {
  imageBlob: Blob;
  seed: number;
  hfToken?: string;
}): Promise<{ glbDataUrl: string; engine: string }> {
  const connectOptions = params.hfToken ? { token: params.hfToken as `hf_${string}` } : undefined;
  const client = await Client.connect('tencent/Hunyuan3D-2.1', connectOptions);
  const result = await client.predict('/shape_generation', {
    image: params.imageBlob,
    mv_image_front: null,
    mv_image_back: null,
    mv_image_left: null,
    mv_image_right: null,
    steps: 20,
    guidance_scale: 5,
    seed: params.seed,
    octree_resolution: 256,
    check_box_rembg: true,
    num_chunks: 8000,
    randomize_seed: false,
  });

  const dataArr = Array.isArray(result.data) ? result.data : [];
  const outputUrl = extractGlbUrlFromGradioArray(dataArr);
  if (!outputUrl) {
    throw new Error('Hunyuan3D returned an unexpected empty 3D output.');
  }
  const glbDataUrl = await fetchBinaryAsDataUrl(outputUrl, 'model/gltf-binary', params.hfToken);
  return { glbDataUrl, engine: 'Hunyuan3D-2.1 (Free HF Space)' };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasHfToken: Boolean(process.env.HF_TOKEN && process.env.HF_TOKEN.trim().length > 0),
      hasGeminiKey: Boolean(
        process.env.GEMINI_API_KEY &&
          process.env.GEMINI_API_KEY.trim().length > 0 &&
          process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
      ),
      engines: ['yisol/IDM-VTON', 'franciszzj/Leffa', 'VAST-AI/TripoSG', 'trellis-community/TRELLIS'],
    });
  });

  app.post('/api/tryon', async (req, res) => {
    try {
      const {
        personImage,
        garmentImage,
        garmentDescription = '',
        garmentType = 'upper_body',
        steps = 30,
        autoCrop = false,
        seed = 42,
      } = req.body ?? {};

      const resolvedPerson = await resolveImageInput(personImage, 'person photo');
      const resolvedGarment = await resolveImageInput(garmentImage, 'garment photo');

      const validGarmentType: 'upper_body' | 'lower_body' | 'dresses' =
        garmentType === 'lower_body' || garmentType === 'dresses' ? garmentType : 'upper_body';

      const cleanDescription =
        typeof garmentDescription === 'string' && garmentDescription.trim().length > 0
          ? garmentDescription.trim().slice(0, 140)
          : await describeGarmentWithGemini(resolvedGarment);

      const hfToken = process.env.HF_TOKEN?.trim() || undefined;
      const numericSteps = Number.isFinite(Number(steps)) ? Number(steps) : 30;
      const numericSeed = Number.isFinite(Number(seed)) ? Math.floor(Number(seed)) : 42;

      let output: { imageUrl: string; engine: string } | null = null;
      const errors: string[] = [];

      if (validGarmentType === 'upper_body') {
        try {
          output = await runIdmVton({
            personBlob: resolvedPerson.blob,
            garmentBlob: resolvedGarment.blob,
            garmentDescription: cleanDescription,
            steps: numericSteps,
            autoCrop: Boolean(autoCrop),
            seed: numericSeed,
            hfToken,
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(msg);
          try {
            output = await runLeffa({
              personBlob: resolvedPerson.blob,
              garmentBlob: resolvedGarment.blob,
              garmentType: 'upper_body',
              steps: Math.max(30, numericSteps),
              seed: numericSeed,
              hfToken,
            });
          } catch (err2) {
            const msg2 = err2 instanceof Error ? err2.message : String(err2);
            errors.push(msg2);
          }
        }
      } else {
        try {
          output = await runLeffa({
            personBlob: resolvedPerson.blob,
            garmentBlob: resolvedGarment.blob,
            garmentType: validGarmentType,
            steps: Math.max(30, numericSteps),
            seed: numericSeed,
            hfToken,
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          errors.push(msg);
          try {
            output = await runIdmVton({
              personBlob: resolvedPerson.blob,
              garmentBlob: resolvedGarment.blob,
              garmentDescription: cleanDescription,
              steps: numericSteps,
              autoCrop: Boolean(autoCrop),
              seed: numericSeed,
              hfToken,
            });
          } catch (err2) {
            const msg2 = err2 instanceof Error ? err2.message : String(err2);
            errors.push(msg2);
          }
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

      return res.json({
        imageUrl: output.imageUrl,
        engine: output.engine,
        garmentDescription: cleanDescription,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid try-on request.';
      return res.status(400).json({
        error: message,
        code: 'BAD_REQUEST',
      });
    }
  });

  app.post('/api/fit-advisor', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
        code: 'MISSING_API_KEY',
      });
    }

    try {
      const {
        personImage,
        garmentImage,
        garmentLabel = 'Outfit',
        garmentDescription = '',
        garmentType = 'upper_body',
        fitPreference = 'regular',
        heightCm,
        weightKg,
        language = 'en',
      } = req.body ?? {};

      const lang: LanguageCode = language === 'hi' ? 'hi' : 'en';
      const validation = validateFitAdvisorRequest({
        personImage: typeof personImage === 'string' ? personImage : '',
        garmentImage: typeof garmentImage === 'string' ? garmentImage : '',
        heightCm,
        weightKg,
        fitPreference: typeof fitPreference === 'string' ? fitPreference : 'regular',
      });
      if (!validation.valid) {
        return res.status(400).json({
          error: lang === 'hi' ? validation.errorHi || validation.errorEn : validation.errorEn,
          code: 'BAD_REQUEST',
        });
      }

      const [resolvedPerson, resolvedGarment] = await Promise.all([
        resolveImageInput(String(personImage), 'person photo'),
        resolveImageInput(String(garmentImage), 'garment image'),
      ]);

      const validGarmentType: TryOnGarmentType =
        garmentType === 'lower_body' || garmentType === 'dresses' ? garmentType : 'upper_body';
      const validPref: FitPreference =
        fitPreference === 'slim' || fitPreference === 'relaxed' ? fitPreference : 'regular';

      const promptText = buildFitAdvisorPrompt({
        garmentLabel: typeof garmentLabel === 'string' ? garmentLabel.slice(0, 120) : 'Outfit',
        garmentDescription:
          typeof garmentDescription === 'string' ? garmentDescription.slice(0, 200) : '',
        garmentType: validGarmentType,
        fitPreference: validPref,
        heightCm:
          heightCm !== undefined && heightCm !== null && heightCm !== '' ? Number(heightCm) : null,
        weightKg:
          weightKg !== undefined && weightKg !== null && weightKg !== '' ? Number(weightKg) : null,
        language: lang,
      });

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await ai.interactions.create(
        {
          model: 'gemini-4-hydrogen',
          store: false,
          system_instruction: FIT_ADVISOR_SYSTEM_INSTRUCTION,
          input: [
            {
              type: 'image',
              mime_type: resolvedPerson.mimeType,
              data: resolvedPerson.base64,
            },
            {
              type: 'image',
              mime_type: resolvedGarment.mimeType,
              data: resolvedGarment.base64,
            },
            {
              type: 'text',
              text: promptText,
            },
          ],
          generation_config: {
            thinking_level: 'low',
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: FIT_ADVISOR_JSON_SCHEMA,
          },
        },
        { maxRetries: 0, timeout: 45000 },
      );

      const rawOutput = extractFitAdvisorJsonText(interaction);
      if (!rawOutput) {
        return res.status(502).json({
          error: 'Fit advisor returned an empty analysis. Please try again.',
          code: 'EMPTY_RESPONSE',
        });
      }

      const parsedJson = parseFitAdvisorJsonOutput(rawOutput);
      const report = normalizeFitAdvisorReport(parsedJson, lang);

      return res.json({
        report,
        model: 'Gemini 4 Flash',
      });
    } catch (err) {
      const classified = classifyGeminiApiError(err);
      return res.status(classified.status).json({
        error: classified.message,
        code: classified.code,
      });
    }
  });

  app.post('/api/to3d', async (req, res) => {
    try {
      const { image, seed = 42 } = req.body ?? {};
      const resolved = await resolveImageInput(image, 'try-on result image');
      const hfToken = process.env.HF_TOKEN?.trim() || undefined;
      const numericSeed = Number.isFinite(Number(seed)) ? Math.floor(Number(seed)) : 42;

      const runners = [runTrellis3D, runTripoSg3D, runHunyuanShape3D];
      const errors: string[] = [];
      let output: { glbDataUrl: string; engine: string } | null = null;

      for (const run of runners) {
        try {
          output = await run({
            imageBlob: resolved.blob,
            seed: numericSeed,
            hfToken,
          });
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

      return res.json({
        glbDataUrl: output.glbDataUrl,
        engine: output.engine,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid 3D generation request.';
      return res.status(400).json({
        error: message,
        code: 'BAD_REQUEST',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vastra Studio server running at http://localhost:${PORT}`);
  });
}

startServer();
