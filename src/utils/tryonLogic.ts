export type GarmentCategory =
  | 'all'
  | 'ethnic'
  | 'jackets'
  | 'shirts'
  | 'hoodies'
  | 'tops'
  | 'dresses'
  | 'bottoms';

export type TryOnGarmentType = 'upper_body' | 'lower_body' | 'dresses';

export type LanguageCode = 'en' | 'hi';

export interface GarmentItem {
  id: string;
  name: string;
  nameHi: string;
  category: Exclude<GarmentCategory, 'all'>;
  garmentType: TryOnGarmentType;
  fabric: string;
  color: string;
  imageUrl: string;
  description: string;
}

export interface SampleModel {
  id: string;
  label: string;
  labelHi: string;
  subtitle: string;
  imageUrl: string;
}

export interface ParsedDataUrl {
  mimeType: string;
  base64: string;
  byteLength: number;
}

export interface TryOnValidationResult {
  valid: boolean;
  errorEn?: string;
  errorHi?: string;
}

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export function parseDataUrl(input: string): ParsedDataUrl | null {
  if (!input || typeof input !== 'string') {
    return null;
  }
  const match = input.match(/^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return null;
  }
  const mimeType = match[1].toLowerCase();
  const base64 = match[2];
  if (!base64) {
    return null;
  }
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  const byteLength = Math.floor((base64.length * 3) / 4) - padding;
  return {
    mimeType,
    base64,
    byteLength,
  };
}

export function isSupportedImageMime(mimeType: string): boolean {
  return ALLOWED_IMAGE_MIME_TYPES.has(mimeType.toLowerCase());
}

export function validateTryOnInput(params: {
  personImage: string | null | undefined;
  garmentImage: string | null | undefined;
}): TryOnValidationResult {
  if (!params.personImage || params.personImage.trim().length === 0) {
    return {
      valid: false,
      errorEn: 'Please upload your photo or choose a sample model first.',
      errorHi: 'कृपया पहले अपनी फोटो अपलोड करें या कोई सैंपल मॉडल चुनें।',
    };
  }
  if (!params.garmentImage || params.garmentImage.trim().length === 0) {
    return {
      valid: false,
      errorEn: 'Please select an outfit from the wardrobe or upload a garment photo.',
      errorHi: 'कृपया वॉर्डरोब से कोई कपड़ा चुनें या अपने कपड़े की फोटो अपलोड करें।',
    };
  }

  for (const [labelEn, labelHi, value] of [
    ['person photo', 'व्यक्ति की फोटो', params.personImage],
    ['garment image', 'कपड़े की फोटो', params.garmentImage],
  ] as const) {
    if (value.startsWith('data:')) {
      const parsed = parseDataUrl(value);
      if (!parsed) {
        return {
          valid: false,
          errorEn: `The uploaded ${labelEn} could not be read. Please choose a valid JPG, PNG, or WebP file.`,
          errorHi: `अपलोड की गई ${labelHi} पढ़ी नहीं जा सकी। कृपया सही JPG, PNG या WebP फ़ाइल चुनें।`,
        };
      }
      if (!isSupportedImageMime(parsed.mimeType)) {
        return {
          valid: false,
          errorEn: `Unsupported format for ${labelEn}. Please use JPG, PNG, or WebP.`,
          errorHi: `${labelHi} का फ़ॉर्मेट सपोर्टेड नहीं है। कृपया JPG, PNG या WebP उपयोग करें।`,
        };
      }
      if (parsed.byteLength > MAX_IMAGE_BYTES) {
        return {
          valid: false,
          errorEn: `The ${labelEn} exceeds 10 MB. Please use a smaller image.`,
          errorHi: `${labelHi} 10 MB से बड़ी है। कृपया छोटी इमेज चुनें।`,
        };
      }
    }
  }

  return { valid: true };
}

export function filterGarments(
  items: GarmentItem[],
  category: GarmentCategory,
  query: string,
): GarmentItem[] {
  const normalizedQuery = query.trim().toLowerCase();
  return items.filter((item) => {
    const matchesCategory = category === 'all' || item.category === category;
    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;
    return (
      item.name.toLowerCase().includes(normalizedQuery) ||
      item.nameHi.toLowerCase().includes(normalizedQuery) ||
      item.fabric.toLowerCase().includes(normalizedQuery) ||
      item.color.toLowerCase().includes(normalizedQuery) ||
      item.category.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function clampSliderPercent(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(2, Math.min(98, Math.round(value * 10) / 10));
}

export function computeComparePercent(
  clientX: number,
  rectLeft: number,
  rectWidth: number,
): number {
  if (!Number.isFinite(rectWidth) || rectWidth <= 0) return 50;
  const raw = ((clientX - rectLeft) / rectWidth) * 100;
  return clampSliderPercent(raw);
}

export function buildTryOnDownloadFilename(
  garmentName: string,
  timestampMs: number,
  ext = 'png',
): string {
  const slug = garmentName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'outfit';
  const safeExt = ext.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'png';
  return `vastra-tryon-${slug}-${timestampMs}.${safeExt}`;
}

export function shouldFallbackToDirectBrowser(params: {
  status: number;
  contentType: string | null;
  errorCode?: string;
}): boolean {
  const { status, contentType, errorCode } = params;
  if (
    status === 404 ||
    status === 405 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  ) {
    return true;
  }
  if (!contentType || !contentType.toLowerCase().includes('application/json')) {
    return true;
  }
  if (errorCode === 'HF_QUOTA_BUSY' || errorCode === 'UPSTREAM_ERROR') {
    return true;
  }
  return false;
}

export function isQuotaMessage(message: string): boolean {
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

export function extractGlbUrlFromGradioArray(dataArr: unknown[]): string | null {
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
  // Prefer textured / final GLB output when multiple GLB files are returned (e.g. Hunyuan3D-2.1 [1] vs [0])
  return urls.length > 0 ? urls[urls.length - 1] : null;
}


