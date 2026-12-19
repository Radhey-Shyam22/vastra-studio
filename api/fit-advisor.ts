import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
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
} from '../src/utils/fitAdvisorLogic';
import {
  isSupportedImageMime,
  MAX_IMAGE_BYTES,
  parseDataUrl,
  type LanguageCode,
  type TryOnGarmentType,
} from '../src/utils/tryonLogic';

interface VercelRequest extends IncomingMessage {
  body?: Record<string, unknown>;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => void;
}

interface ResolvedImage {
  base64: string;
  mimeType: string;
}

function normalizeGeminiMime(mime: string): string {
  const lower = mime.toLowerCase();
  return lower === 'image/jpg' ? 'image/jpeg' : lower;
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
    if (!isSupportedImageMime(parsed.mimeType)) {
      throw new Error(`Unsupported image format for ${label}. Use JPG, PNG, or WebP.`);
    }
    if (parsed.byteLength > MAX_IMAGE_BYTES) {
      throw new Error(`${label} exceeds the 10 MB limit.`);
    }
    return {
      base64: parsed.base64,
      mimeType: normalizeGeminiMime(parsed.mimeType),
    };
  }

  if (input.startsWith('/src/assets/')) {
    const relativeAsset = input.replace(/^\/+/, '');
    const cwd = process.cwd();
    const allowedRoots = [
      path.resolve(cwd, 'src', 'assets'),
      path.resolve(cwd, 'dist', 'src', 'assets'),
    ];
    for (const rootDir of allowedRoots) {
      const candidate = path.resolve(cwd, relativeAsset);
      const distCandidate = path.resolve(cwd, 'dist', relativeAsset);
      for (const fullPath of [candidate, distCandidate]) {
        if (!fullPath.startsWith(rootDir + path.sep)) continue;
        try {
          const buf = await fs.readFile(fullPath);
          const ext = path.extname(fullPath).toLowerCase();
          const mimeType =
            ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
          return {
            base64: buf.toString('base64'),
            mimeType,
          };
        } catch {
          // Try next path
        }
      }
    }

    if (originUrl) {
      const assetUrl = new URL(input, originUrl).toString();
      const resp = await fetch(assetUrl);
      if (resp.ok) {
        const mimeType = normalizeGeminiMime(resp.headers.get('content-type') || 'image/jpeg');
        const buf = Buffer.from(await resp.arrayBuffer());
        return {
          base64: buf.toString('base64'),
          mimeType,
        };
      }
    }

    throw new Error(`Sample asset not found for ${label}.`);
  }

  throw new Error(`Unsupported image source for ${label}. Please upload an image file.`);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return res.status(503).json({
      error: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
      code: 'MISSING_API_KEY',
    });
  }

  try {
    const body = await readJsonBody(req);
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
    } = body;

    const validation = validateFitAdvisorRequest({
      personImage: typeof personImage === 'string' ? personImage : '',
      garmentImage: typeof garmentImage === 'string' ? garmentImage : '',
      heightCm: heightCm as number | string | null | undefined,
      weightKg: weightKg as number | string | null | undefined,
      fitPreference: typeof fitPreference === 'string' ? fitPreference : 'regular',
    });

    const lang: LanguageCode = language === 'hi' ? 'hi' : 'en';
    if (!validation.valid) {
      return res.status(400).json({
        error: lang === 'hi' ? validation.errorHi || validation.errorEn : validation.errorEn,
        code: 'BAD_REQUEST',
      });
    }

    const host = req.headers.host || '';
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto = typeof protoHeader === 'string' ? protoHeader : 'https';
    const originUrl = host ? `${proto}://${host}` : '';

    const [resolvedPerson, resolvedGarment] = await Promise.all([
      resolveImageInput(String(personImage), 'person photo', originUrl),
      resolveImageInput(String(garmentImage), 'garment image', originUrl),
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

    return res.status(200).json({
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
}
