/**
 * Schema-based validation for structured Gemini AI responses.
 * Provides type-safe parsing with safe fallbacks on validation failure.
 */

export interface TranslateSchema {
  translatedText: string;
  detectedLanguage: string;
}

export interface AnalyzeSchema {
  analysis: string;
  suggestions: string[];
  severity: 'info' | 'warning' | 'error';
}

const VALID_SEVERITIES = new Set(['info', 'warning', 'error']);

export function validateTranslateResponse(
  raw: unknown,
  fallbackText: string,
  fallbackLanguage: string,
): TranslateSchema {
  if (
    raw !== null &&
    typeof raw === 'object' &&
    'translatedText' in raw &&
    typeof (raw as Record<string, unknown>).translatedText === 'string' &&
    (raw as Record<string, unknown>).translatedText !== ''
  ) {
    const obj = raw as Record<string, unknown>;
    return {
      translatedText: obj.translatedText as string,
      detectedLanguage:
        typeof obj.detectedLanguage === 'string' && obj.detectedLanguage !== ''
          ? obj.detectedLanguage
          : fallbackLanguage,
    };
  }

  return { translatedText: fallbackText, detectedLanguage: fallbackLanguage };
}

export function validateAnalyzeResponse(
  raw: unknown,
  fallbackText: string,
): AnalyzeSchema {
  const obj =
    raw !== null && typeof raw === 'object'
      ? (raw as Record<string, unknown>)
      : {};

  const analysis =
    typeof obj.analysis === 'string' && obj.analysis !== ''
      ? obj.analysis
      : fallbackText;

  const suggestions = Array.isArray(obj.suggestions)
    ? (obj.suggestions as unknown[]).filter(
        (item): item is string => typeof item === 'string',
      )
    : [];

  const severity: 'info' | 'warning' | 'error' = VALID_SEVERITIES.has(
    String(obj.severity),
  )
    ? (obj.severity as 'info' | 'warning' | 'error')
    : 'info';

  return { analysis, suggestions, severity };
}
