import type { FitAdvisorReport, FitPreference } from './fitAdvisorLogic';
import type { LanguageCode, TryOnGarmentType } from './tryonLogic';

export interface FitAdvisorRequestPayload {
  personImage: string;
  garmentImage: string;
  garmentLabel: string;
  garmentDescription: string;
  garmentType: TryOnGarmentType;
  fitPreference: FitPreference;
  heightCm?: number | null;
  weightKg?: number | null;
  language: LanguageCode;
}

export interface FitAdvisorResponsePayload {
  report: FitAdvisorReport;
  model: string;
}

export class FitAdvisorClientError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

export async function runFitAdvisorRequest(
  payload: FitAdvisorRequestPayload,
  signal?: AbortSignal,
): Promise<FitAdvisorResponsePayload> {
  const response = await fetch('/api/fit-advisor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify(payload),
  });

  const contentType = response.headers.get('content-type') || '';
  const rawText = await response.text();
  let parsed: {
    report?: FitAdvisorReport;
    model?: string;
    error?: string;
    code?: string;
  } | null = null;

  if (contentType.toLowerCase().includes('application/json') && rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  if (response.ok && parsed?.report) {
    return {
      report: parsed.report,
      model: parsed.model || 'Gemini Fit Advisor',
    };
  }

  throw new FitAdvisorClientError(
    parsed?.error || `Could not complete size analysis (${response.status}).`,
    parsed?.code || 'FIT_ADVISOR_ERROR',
  );
}
