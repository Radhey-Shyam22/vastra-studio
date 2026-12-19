import {
  isSupportedImageMime,
  MAX_IMAGE_BYTES,
  parseDataUrl,
  type LanguageCode,
  type TryOnGarmentType,
} from './tryonLogic';

export type FitPreference = 'slim' | 'regular' | 'relaxed';
export type FitConfidence = 'high' | 'medium' | 'estimated';
export type FitZoneRating = 'ideal' | 'snug' | 'relaxed' | 'long' | 'short';

export interface FitZoneDetail {
  zone: string;
  rating: FitZoneRating;
  ratingLabel: string;
  note: string;
}

export interface FitAdvisorReport {
  recommendedSize: string;
  alternativeSize: string;
  confidence: FitConfidence;
  confidenceLabel: string;
  summaryVerdict: string;
  bodyProportions: {
    buildType: string;
    shoulderHipBalance: string;
    torsoLegRatio: string;
    proportionNotes: string;
  };
  garmentAnalysis: {
    cutProfile: string;
    stretchAllowance: string;
  };
  zoneBreakdown: FitZoneDetail[];
  estimatedMeasurements: {
    shoulderCm: string;
    chestCm: string;
    waistCm: string;
    lengthCm: string;
  };
  tailoringTips: string[];
}

export interface FitAdvisorValidationResult {
  valid: boolean;
  errorEn?: string;
  errorHi?: string;
}

export const FIT_ADVISOR_SYSTEM_INSTRUCTION =
  'You are a senior bespoke tailor and apparel sizing specialist. ' +
  'Inspect the first image (the person) and the second image (the garment) side by side. ' +
  'Evaluate visible body proportions: shoulder width relative to waist and hip, upper-torso vs leg length ratio, neck/arm frame, and posture. ' +
  'Evaluate the garment construction: cut silhouette (tailored, boxy, oversized, cropped, wrap), fabric drape/rigidity, collar/shoulder seam drop, and hemline. ' +
  'Combine visual proportions with any supplied height, weight, and fit preference to recommend the best standard size (XS, S, M, L, XL, XXL or numeric + letter where helpful) and realistic fit notes without flattery or fabricated precision. ' +
  'Always respond strictly as valid JSON matching the requested schema.';

export const FIT_ADVISOR_JSON_SCHEMA = {
  type: 'object',
  properties: {
    recommendedSize: {
      type: 'string',
      description: 'Primary recommended apparel size, e.g. M or L',
    },
    alternativeSize: {
      type: 'string',
      description: 'Brief alternative size note, e.g. L if layering over thick knitwear',
    },
    confidence: {
      type: 'string',
      enum: ['high', 'medium', 'estimated'],
      description: 'Confidence level based on pose clarity and provided measurements',
    },
    confidenceLabel: {
      type: 'string',
      description: 'Short human-readable confidence label in the requested language',
    },
    summaryVerdict: {
      type: 'string',
      description: '1 to 2 sentence overall fit verdict connecting body build with garment silhouette',
    },
    bodyProportions: {
      type: 'object',
      properties: {
        buildType: { type: 'string', description: 'Short 2-4 word frame summary' },
        shoulderHipBalance: { type: 'string', description: 'Short shoulder vs hip proportion label' },
        torsoLegRatio: { type: 'string', description: 'Short torso vs leg proportion label' },
        proportionNotes: {
          type: 'string',
          description: '1-2 sentence observation about posture, shoulder line, and frame',
        },
      },
      required: ['buildType', 'shoulderHipBalance', 'torsoLegRatio', 'proportionNotes'],
    },
    garmentAnalysis: {
      type: 'object',
      properties: {
        cutProfile: { type: 'string', description: 'Cut & silhouette description of the garment' },
        stretchAllowance: { type: 'string', description: 'Fabric structure & ease note' },
      },
      required: ['cutProfile', 'stretchAllowance'],
    },
    zoneBreakdown: {
      type: 'array',
      description: '4 garment fit zones: Shoulders, Chest/Bust, Waist & Midsection, Length & Sleeves',
      items: {
        type: 'object',
        properties: {
          zone: { type: 'string' },
          rating: {
            type: 'string',
            enum: ['ideal', 'snug', 'relaxed', 'long', 'short'],
          },
          ratingLabel: { type: 'string' },
          note: { type: 'string' },
        },
        required: ['zone', 'rating', 'ratingLabel', 'note'],
      },
    },
    estimatedMeasurements: {
      type: 'object',
      properties: {
        shoulderCm: { type: 'string', description: 'Estimated shoulder range in cm, e.g. 42–44 cm' },
        chestCm: { type: 'string', description: 'Estimated chest/bust range in cm, e.g. 92–96 cm' },
        waistCm: { type: 'string', description: 'Estimated waist range in cm, e.g. 74–78 cm' },
        lengthCm: { type: 'string', description: 'Recommended garment length in cm, e.g. 64–67 cm' },
      },
      required: ['shoulderCm', 'chestCm', 'waistCm', 'lengthCm'],
    },
    tailoringTips: {
      type: 'array',
      items: { type: 'string' },
      description: '2 to 3 practical styling or tailoring tips for this outfit',
    },
  },
  required: [
    'recommendedSize',
    'alternativeSize',
    'confidence',
    'confidenceLabel',
    'summaryVerdict',
    'bodyProportions',
    'garmentAnalysis',
    'zoneBreakdown',
    'estimatedMeasurements',
    'tailoringTips',
  ],
} as const;

export function buildFitAdvisorPrompt(params: {
  garmentLabel: string;
  garmentDescription: string;
  garmentType: TryOnGarmentType;
  fitPreference: FitPreference;
  heightCm?: number | null;
  weightKg?: number | null;
  language: LanguageCode;
}): string {
  const prefLabel =
    params.fitPreference === 'slim'
      ? 'Slim / closer tailored fit'
      : params.fitPreference === 'relaxed'
        ? 'Relaxed / roomy oversized fit'
        : 'Regular / balanced standard fit';

  const measurements = [
    params.heightCm ? `Height: ${params.heightCm} cm` : 'Height: not provided (estimate from visual proportions)',
    params.weightKg ? `Weight: ${params.weightKg} kg` : 'Weight: not provided (estimate from visual frame)',
  ].join(' | ');

  const langRule =
    params.language === 'hi'
      ? 'Write all descriptive prose, labels, and tips in clear natural Hindi (Devanagari), keeping standard international size codes (XS, S, M, L, XL, XXL) and "cm" units readable.'
      : 'Write all prose, labels, and tips in clear natural English.';

  return [
    `Analyze the person in Image 1 and the selected garment in Image 2.`,
    `Selected Outfit: ${params.garmentLabel || 'Outfit garment'}`,
    params.garmentDescription ? `Garment Notes: ${params.garmentDescription}` : null,
    `Garment Area: ${params.garmentType}`,
    `Desired Fit Preference: ${prefLabel}`,
    `User Inputs: ${measurements}`,
    `Provide realistic proportion observations, a single best recommendedSize, 4 zoneBreakdown entries covering Shoulders, Chest/Bust, Waist & Midsection, and Length & Sleeves, estimated measurements in cm, and 2-3 actionable styling/tailoring tips.`,
    langRule,
  ]
    .filter(Boolean)
    .join('\n');
}

export function validateFitAdvisorRequest(params: {
  personImage: string | null | undefined;
  garmentImage: string | null | undefined;
  heightCm?: number | string | null;
  weightKg?: number | string | null;
  fitPreference?: string | null;
}): FitAdvisorValidationResult {
  if (!params.personImage || params.personImage.trim().length === 0) {
    return {
      valid: false,
      errorEn: 'Please upload or select your photo before running size analysis.',
      errorHi: 'साइज़ सलाह के लिए कृपया पहले अपनी फ़ोटो अपलोड या चुनें।',
    };
  }
  if (!params.garmentImage || params.garmentImage.trim().length === 0) {
    return {
      valid: false,
      errorEn: 'Please select or upload an outfit to analyze its fit.',
      errorHi: 'फ़िटिंग जांचने के लिए कृपया पहले कोई कपड़ा चुनें या अपलोड करें।',
    };
  }

  for (const [labelEn, labelHi, val] of [
    ['person photo', 'व्यक्ति की फ़ोटो', params.personImage],
    ['garment photo', 'कपड़े की फ़ोटो', params.garmentImage],
  ] as const) {
    if (val.startsWith('data:')) {
      const parsed = parseDataUrl(val);
      if (!parsed || !isSupportedImageMime(parsed.mimeType)) {
        return {
          valid: false,
          errorEn: `Unsupported or unreadable ${labelEn}. Use JPG, PNG, or WebP.`,
          errorHi: `${labelHi} पढ़ी नहीं जा सकी। कृपया JPG, PNG या WebP उपयोग करें।`,
        };
      }
      if (parsed.byteLength > MAX_IMAGE_BYTES) {
        return {
          valid: false,
          errorEn: `The ${labelEn} exceeds 10 MB.`,
          errorHi: `${labelHi} 10 MB से बड़ी है।`,
        };
      }
    }
  }

  if (params.heightCm !== undefined && params.heightCm !== null && params.heightCm !== '') {
    const h = Number(params.heightCm);
    if (!Number.isFinite(h) || h < 110 || h > 240) {
      return {
        valid: false,
        errorEn: 'Height must be between 110 cm and 240 cm.',
        errorHi: 'ऊँचाई 110 cm से 240 cm के बीच होनी चाहिए।',
      };
    }
  }

  if (params.weightKg !== undefined && params.weightKg !== null && params.weightKg !== '') {
    const w = Number(params.weightKg);
    if (!Number.isFinite(w) || w < 25 || w > 250) {
      return {
        valid: false,
        errorEn: 'Weight must be between 25 kg and 250 kg.',
        errorHi: 'वज़न 25 kg से 250 kg के बीच होना चाहिए।',
      };
    }
  }

  return { valid: true };
}

function asCleanString(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

export function normalizeFitAdvisorReport(
  raw: unknown,
  language: LanguageCode,
): FitAdvisorReport {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const isHi = language === 'hi';

  const rawConf = typeof obj.confidence === 'string' ? obj.confidence.toLowerCase() : 'medium';
  const confidence: FitConfidence =
    rawConf === 'high' || rawConf === 'estimated' ? rawConf : 'medium';

  const defaultConfLabel =
    confidence === 'high'
      ? isHi
        ? 'उच्च सटीकता'
        : 'High Confidence'
      : confidence === 'estimated'
        ? isHi
          ? 'अनुमानित फ़िट'
          : 'Visual Estimate'
        : isHi
          ? 'संतुलित अनुमान'
          : 'Good Confidence';

  const rawProps =
    obj.bodyProportions && typeof obj.bodyProportions === 'object'
      ? (obj.bodyProportions as Record<string, unknown>)
      : {};
  const rawGarment =
    obj.garmentAnalysis && typeof obj.garmentAnalysis === 'object'
      ? (obj.garmentAnalysis as Record<string, unknown>)
      : {};
  const rawMeas =
    obj.estimatedMeasurements && typeof obj.estimatedMeasurements === 'object'
      ? (obj.estimatedMeasurements as Record<string, unknown>)
      : {};

  const validRatings = new Set<FitZoneRating>(['ideal', 'snug', 'relaxed', 'long', 'short']);
  const rawZones = Array.isArray(obj.zoneBreakdown) ? obj.zoneBreakdown : [];
  const zoneBreakdown: FitZoneDetail[] = rawZones
    .slice(0, 6)
    .map((entry) => {
      const zObj = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
      const ratingRaw = typeof zObj.rating === 'string' ? zObj.rating.toLowerCase() : 'ideal';
      const rating: FitZoneRating = validRatings.has(ratingRaw as FitZoneRating)
        ? (ratingRaw as FitZoneRating)
        : 'ideal';
      return {
        zone: asCleanString(zObj.zone, isHi ? 'फ़िटिंग क्षेत्र' : 'Fit Zone'),
        rating,
        ratingLabel: asCleanString(zObj.ratingLabel, rating),
        note: asCleanString(zObj.note, ''),
      };
    })
    .filter((item) => item.note.length > 0 || item.zone.length > 0);

  const rawTips = Array.isArray(obj.tailoringTips) ? obj.tailoringTips : [];
  const tailoringTips = rawTips
    .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    .map((t) => t.trim())
    .slice(0, 4);

  return {
    recommendedSize: asCleanString(obj.recommendedSize, 'M'),
    alternativeSize: asCleanString(
      obj.alternativeSize,
      isHi ? 'आरामदायक फ़िट के लिए एक साइज़ बड़ा चुन सकते हैं' : 'Size up only for heavy layering',
    ),
    confidence,
    confidenceLabel: asCleanString(obj.confidenceLabel, defaultConfLabel),
    summaryVerdict: asCleanString(
      obj.summaryVerdict,
      isHi
        ? 'आपके बॉडी फ्रेम और इस आउटफिट के कट के अनुसार यह साइज़ संतुलित फ़िट देगा।'
        : 'Balanced fit matched to your visible shoulder-to-waist proportions and garment drape.',
    ),
    bodyProportions: {
      buildType: asCleanString(rawProps.buildType, isHi ? 'संतुलित फ्रेम' : 'Balanced Frame'),
      shoulderHipBalance: asCleanString(
        rawProps.shoulderHipBalance,
        isHi ? 'संतुलित कंधे और कमर' : 'Proportionate Line',
      ),
      torsoLegRatio: asCleanString(
        rawProps.torsoLegRatio,
        isHi ? 'समानुपातिक अनुपात' : 'Balanced Ratio',
      ),
      proportionNotes: asCleanString(
        rawProps.proportionNotes,
        isHi
          ? 'सीधी मुद्रा के कारण कंधे और धड़ का अनुपात साफ़ दिखाई देता है।'
          : 'Clear front posture allows reliable shoulder-line and torso proportion assessment.',
      ),
    },
    garmentAnalysis: {
      cutProfile: asCleanString(rawGarment.cutProfile, isHi ? 'रेगुलर कट' : 'Tailored Regular Cut'),
      stretchAllowance: asCleanString(
        rawGarment.stretchAllowance,
        isHi ? 'मध्यम फ़ैब्रिक ड्रेप' : 'Moderate structured drape',
      ),
    },
    zoneBreakdown,
    estimatedMeasurements: {
      shoulderCm: asCleanString(rawMeas.shoulderCm, '—'),
      chestCm: asCleanString(rawMeas.chestCm, '—'),
      waistCm: asCleanString(rawMeas.waistCm, '—'),
      lengthCm: asCleanString(rawMeas.lengthCm, '—'),
    },
    tailoringTips,
  };
}

export function extractFitAdvisorJsonText(interaction: {
  output_text?: string;
  steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
}): string {
  const direct = typeof interaction.output_text === 'string' ? interaction.output_text.trim() : '';
  if (direct.length > 0) {
    return direct;
  }
  if (!Array.isArray(interaction.steps)) {
    return '';
  }
  let combined = '';
  for (const step of interaction.steps) {
    if (step?.type !== 'model_output' || !Array.isArray(step.content)) continue;
    for (const part of step.content) {
      if (part?.type === 'text' && typeof part.text === 'string') {
        combined += part.text;
      }
    }
  }
  return combined.trim();
}

export function parseFitAdvisorJsonOutput(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```json\s*([\s\S]*?)\s*```/i) || trimmed.match(/```\s*([\s\S]*?)\s*```/);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

export function classifyGeminiApiError(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  const errObj = err && typeof err === 'object' ? (err as Record<string, unknown>) : {};
  const causeObj =
    errObj.cause && typeof errObj.cause === 'object'
      ? (errObj.cause as Record<string, unknown>)
      : {};
  const statusCode = Number(errObj.statusCode ?? causeObj.statusCode ?? errObj.status ?? 0);

  const rawParts = [
    err instanceof Error ? err.message : String(err || ''),
    typeof errObj.body === 'string' ? errObj.body : '',
    typeof causeObj.message === 'string' ? causeObj.message : '',
    typeof causeObj.body === 'string' ? causeObj.body : '',
  ];
  const lower = rawParts.join(' ').toLowerCase();

  if (
    statusCode === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('api key not valid')
  ) {
    return {
      status: 403,
      code: 'GEMINI_KEY_INVALID',
      message: 'Gemini API key is missing or invalid. Please check your key in Settings > Secrets.',
    };
  }
  if (
    statusCode === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('too_many_requests') ||
    lower.includes('too many requests') ||
    lower.includes('rate limit') ||
    lower.includes('quota')
  ) {
    return {
      status: 429,
      code: 'GEMINI_QUOTA_EXCEEDED',
      message:
        'AI size analysis free-tier daily limit reached. Wait and retry later or configure a billed Gemini API key in Settings > Secrets.',
    };
  }
  if (statusCode === 404 || lower.includes('not_found')) {
    return {
      status: 502,
      code: 'GEMINI_MODEL_UNAVAILABLE',
      message: 'Configured Gemini model was unavailable. Please try again shortly.',
    };
  }

  return {
    status: 502,
    code: 'FIT_ADVISOR_ERROR',
    message: 'Could not complete AI fit analysis right now. Please try again.',
  };
}
