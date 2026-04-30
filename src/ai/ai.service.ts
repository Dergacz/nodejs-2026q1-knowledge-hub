import { Injectable } from '@nestjs/common';
import { ArticleService } from '../article/article.service';
import { AnalyzeArticleDto, AnalyzeTask } from './dto/analyze-article.dto';
import {
  SummarizeArticleDto,
  SummaryLength,
} from './dto/summarize-article.dto';
import { TranslateArticleDto } from './dto/translate-article.dto';
import { GenerateDto } from './dto/generate.dto';
import {
  buildAnalyzePrompt,
  buildSummarizePrompt,
  buildTranslatePrompt,
} from './prompts/article-prompts';
import { GeminiService } from './gemini.service';
import { AiCacheService } from './ai-cache.service';
import { AiUsageService, GeminiUsageMetadata } from './ai-usage.service';
import { AiSessionService } from './ai-session.service';
import {
  validateAnalyzeResponse,
  validateTranslateResponse,
} from './ai-output-validator';

export interface SummarizeArticleResponse {
  articleId: string;
  summary: string;
  originalLength: number;
  summaryLength: number;
}

export interface TranslateArticleResponse {
  articleId: string;
  translatedText: string;
  detectedLanguage: string;
}

export interface AnalyzeArticleResponse {
  articleId: string;
  analysis: string;
  suggestions: string[];
  severity: 'info' | 'warning' | 'error';
}

export interface GenerateResponse {
  text: string;
  sessionId?: string;
}

@Injectable()
export class AiService {
  constructor(
    private readonly articleService: ArticleService,
    private readonly geminiService: GeminiService,
    private readonly cacheService: AiCacheService,
    private readonly usageService: AiUsageService,
    private readonly sessionService: AiSessionService,
  ) {}

  async summarizeArticle(
    articleId: string,
    dto: SummarizeArticleDto,
  ): Promise<SummarizeArticleResponse> {
    this.usageService.trackRequest('POST /ai/articles/:articleId/summarize');

    const article = await this.articleService.findOne(articleId);
    const maxLength = dto.maxLength || SummaryLength.MEDIUM;

    const cacheKey = this.buildCacheKey('summarize', article.id, {
      maxLength,
      updatedAt: article.updatedAt,
    });

    const cached = this.cacheService.get<SummarizeArticleResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const prompt = buildSummarizePrompt(
      article.title,
      article.content,
      maxLength,
    );
    const t0 = Date.now();
    const aiResult = await this.geminiService.generateText(prompt);
    this.usageService.trackLatency(Date.now() - t0);

    const response: SummarizeArticleResponse = {
      articleId: article.id,
      summary: aiResult.text,
      originalLength: article.content.length,
      summaryLength: aiResult.text.length,
    };

    this.cacheService.set(cacheKey, response, this.getCacheTtlSec());
    this.usageService.trackTokenUsage(aiResult.usage as GeminiUsageMetadata);

    return response;
  }

  async translateArticle(
    articleId: string,
    dto: TranslateArticleDto,
  ): Promise<TranslateArticleResponse> {
    this.usageService.trackRequest('POST /ai/articles/:articleId/translate');

    const article = await this.articleService.findOne(articleId);

    const cacheKey = this.buildCacheKey('translate', article.id, {
      targetLanguage: dto.targetLanguage,
      sourceLanguage: dto.sourceLanguage || '',
      updatedAt: article.updatedAt,
    });

    const cached = this.cacheService.get<TranslateArticleResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const prompt = buildTranslatePrompt(
      article.title,
      article.content,
      dto.targetLanguage,
      dto.sourceLanguage,
    );

    const t0 = Date.now();
    const aiResult = await this.geminiService.generateText(prompt);
    this.usageService.trackLatency(Date.now() - t0);
    const parsed = this.tryParseJson(aiResult.text);
    const validated = validateTranslateResponse(
      parsed,
      aiResult.text,
      dto.sourceLanguage || 'unknown',
    );

    const response: TranslateArticleResponse = {
      articleId: article.id,
      ...validated,
    };

    this.cacheService.set(cacheKey, response, this.getCacheTtlSec());
    this.usageService.trackTokenUsage(aiResult.usage as GeminiUsageMetadata);

    return response;
  }

  async analyzeArticle(
    articleId: string,
    dto: AnalyzeArticleDto,
  ): Promise<AnalyzeArticleResponse> {
    this.usageService.trackRequest('POST /ai/articles/:articleId/analyze');

    const article = await this.articleService.findOne(articleId);
    const task = dto.task || AnalyzeTask.REVIEW;

    const prompt = buildAnalyzePrompt(article.title, article.content, task);
    const t0 = Date.now();
    const aiResult = await this.geminiService.generateText(prompt);
    this.usageService.trackLatency(Date.now() - t0);

    const parsed = this.tryParseJson(aiResult.text);
    const validated = validateAnalyzeResponse(parsed, aiResult.text);

    this.usageService.trackTokenUsage(aiResult.usage as GeminiUsageMetadata);

    return {
      articleId: article.id,
      ...validated,
    };
  }

  private buildCacheKey(
    prefix: string,
    articleId: string,
    params: Record<string, string | number>,
  ): string {
    const serializedParams = Object.keys(params)
      .sort()
      .map((key) => `${key}:${params[key]}`)
      .join('|');

    return `${prefix}|${articleId}|${serializedParams}`;
  }

  private getCacheTtlSec(): number {
    const raw = parseInt(process.env.AI_CACHE_TTL_SEC || '', 10);
    return Number.isFinite(raw) && raw > 0 ? raw : 300;
  }

  private tryParseJson(text: string): unknown | undefined {
    try {
      return JSON.parse(text);
    } catch {
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) {
        return undefined;
      }

      try {
        return JSON.parse(match[0]);
      } catch {
        return undefined;
      }
    }
  }

  async generate(dto: GenerateDto): Promise<GenerateResponse> {
    this.usageService.trackRequest('POST /ai/generate');

    const { prompt, sessionId } = dto;

    const history = sessionId ? this.sessionService.getHistory(sessionId) : [];

    const contextPrefix =
      history.length > 0
        ? history
            .map(
              (m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`,
            )
            .join('\n') + '\n'
        : '';

    const fullPrompt = contextPrefix + `User: ${prompt}`;

    const t0 = Date.now();
    const aiResult = await this.geminiService.generateText(fullPrompt);
    this.usageService.trackLatency(Date.now() - t0);
    this.usageService.trackTokenUsage(aiResult.usage as GeminiUsageMetadata);

    if (sessionId) {
      this.sessionService.appendMessage(sessionId, {
        role: 'user',
        text: prompt,
      });
      this.sessionService.appendMessage(sessionId, {
        role: 'model',
        text: aiResult.text,
      });
    }

    return {
      text: aiResult.text,
      ...(sessionId ? { sessionId } : {}),
    };
  }
}
