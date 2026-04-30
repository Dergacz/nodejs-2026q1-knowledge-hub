import { AnalyzeTask } from '../dto/analyze-article.dto';
import { SummaryLength } from '../dto/summarize-article.dto';

const SUMMARY_GUIDANCE: Record<SummaryLength, string> = {
  [SummaryLength.SHORT]: 'Keep the summary in 1-2 concise sentences.',
  [SummaryLength.MEDIUM]:
    'Keep the summary in 1 short paragraph (3-5 sentences).',
  [SummaryLength.DETAILED]: 'Provide a detailed summary in 2-3 paragraphs.',
};

export function buildSummarizePrompt(
  title: string,
  content: string,
  length: SummaryLength,
): string {
  return [
    'You are an assistant for a knowledge hub API.',
    'Summarize the article clearly and factually.',
    SUMMARY_GUIDANCE[length],
    'Do not include markdown headings.',
    `Title: ${title}`,
    'Content:',
    content,
  ].join('\n');
}

export function buildTranslatePrompt(
  title: string,
  content: string,
  targetLanguage: string,
  sourceLanguage?: string,
): string {
  return [
    'You are a translation assistant for a knowledge hub API.',
    'Translate the text accurately while preserving meaning.',
    'Return only valid JSON in the following format:',
    '{"translatedText":"...","detectedLanguage":"..."}',
    `Target language: ${targetLanguage}`,
    sourceLanguage ? `Source language (if known): ${sourceLanguage}` : '',
    `Title: ${title}`,
    'Text to translate:',
    content,
  ]
    .filter(Boolean)
    .join('\n');
}

const ANALYZE_TASK_GUIDANCE: Record<AnalyzeTask, string> = {
  [AnalyzeTask.REVIEW]:
    'Provide an overall review with quality and clarity insights.',
  [AnalyzeTask.BUGS]: 'Focus on factual mistakes, inconsistencies, or risks.',
  [AnalyzeTask.OPTIMIZE]:
    'Focus on improvements to structure, readability, and efficiency of wording.',
  [AnalyzeTask.EXPLAIN]:
    'Explain the core ideas and highlight what could confuse readers.',
};

export function buildAnalyzePrompt(
  title: string,
  content: string,
  task: AnalyzeTask,
): string {
  return [
    'You are analyzing article text for a knowledge hub API.',
    ANALYZE_TASK_GUIDANCE[task],
    'Return only valid JSON in this exact shape:',
    '{"analysis":"...","suggestions":["..."],"severity":"info|warning|error"}',
    'suggestions must be an array of short actionable strings.',
    `Title: ${title}`,
    'Content:',
    content,
  ].join('\n');
}
