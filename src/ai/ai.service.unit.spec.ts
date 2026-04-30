import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ArticleService } from '../article/article.service';
import { AnalyzeTask } from './dto/analyze-article.dto';
import { SummaryLength } from './dto/summarize-article.dto';
import { AiCacheService } from './ai-cache.service';
import { AiService } from './ai.service';
import { AiUsageService } from './ai-usage.service';
import { AiSessionService } from './ai-session.service';
import { GeminiService } from './gemini.service';

describe('AiService', () => {
  let service: AiService;

  const articleService = {
    findOne: vi.fn(),
  };

  const geminiService = {
    generateText: vi.fn(),
  };

  const cacheService = {
    get: vi.fn(),
    set: vi.fn(),
  };

  const usageService = {
    trackRequest: vi.fn(),
    trackTokenUsage: vi.fn(),
    trackLatency: vi.fn(),
  };

  const sessionService = {
    getHistory: vi.fn().mockReturnValue([]),
    appendMessage: vi.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: ArticleService,
          useValue: articleService,
        },
        {
          provide: GeminiService,
          useValue: geminiService,
        },
        {
          provide: AiCacheService,
          useValue: cacheService,
        },
        {
          provide: AiUsageService,
          useValue: usageService,
        },
        {
          provide: AiSessionService,
          useValue: sessionService,
        },
        {
          provide: AiService,
          useFactory: (
            article: ArticleService,
            gemini: GeminiService,
            cache: AiCacheService,
            usage: AiUsageService,
            session: AiSessionService,
          ) => new AiService(article, gemini, cache, usage, session),
          inject: [
            ArticleService,
            GeminiService,
            AiCacheService,
            AiUsageService,
            AiSessionService,
          ],
        },
      ],
    }).compile();

    service = module.get(AiService);
  });

  it('returns cached summarize response when present', async () => {
    articleService.findOne.mockResolvedValue({
      id: 'article-1',
      title: 'Title',
      content: 'Content body',
      updatedAt: 1000,
    });

    cacheService.get.mockReturnValue({
      articleId: 'article-1',
      summary: 'cached',
      originalLength: 12,
      summaryLength: 6,
    });

    const result = await service.summarizeArticle('article-1', {
      maxLength: SummaryLength.SHORT,
    });

    expect(geminiService.generateText).not.toHaveBeenCalled();
    expect(result.summary).toBe('cached');
  });

  it('generates and caches summarize response on cache miss', async () => {
    articleService.findOne.mockResolvedValue({
      id: 'article-2',
      title: 'Title',
      content: 'Some content here',
      updatedAt: 2000,
    });

    cacheService.get.mockReturnValue(undefined);
    geminiService.generateText.mockResolvedValue({ text: 'summary text' });

    const result = await service.summarizeArticle('article-2', {
      maxLength: SummaryLength.MEDIUM,
    });

    expect(result).toEqual({
      articleId: 'article-2',
      summary: 'summary text',
      originalLength: 'Some content here'.length,
      summaryLength: 'summary text'.length,
    });

    expect(cacheService.set).toHaveBeenCalledTimes(1);
  });

  it('parses translate JSON response', async () => {
    articleService.findOne.mockResolvedValue({
      id: 'article-3',
      title: 'Title',
      content: 'Hello world',
      updatedAt: 3000,
    });

    cacheService.get.mockReturnValue(undefined);
    geminiService.generateText.mockResolvedValue({
      text: JSON.stringify({
        translatedText: 'Hola mundo',
        detectedLanguage: 'en',
      }),
    });

    const result = await service.translateArticle('article-3', {
      targetLanguage: 'Spanish',
    });

    expect(result.translatedText).toBe('Hola mundo');
    expect(result.detectedLanguage).toBe('en');
  });

  it('uses defaults for analyze response when non-JSON output is returned', async () => {
    articleService.findOne.mockResolvedValue({
      id: 'article-4',
      title: 'Title',
      content: 'Long form content',
      updatedAt: 4000,
    });

    geminiService.generateText.mockResolvedValue({
      text: 'This content is generally good but can be clearer.',
    });

    const result = await service.analyzeArticle('article-4', {
      task: AnalyzeTask.REVIEW,
    });

    expect(result.articleId).toBe('article-4');
    expect(result.analysis).toContain('generally good');
    expect(result.suggestions).toEqual([]);
    expect(result.severity).toBe('info');
  });
});
