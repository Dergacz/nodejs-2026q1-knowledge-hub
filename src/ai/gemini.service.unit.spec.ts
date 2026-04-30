import {
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GeminiService } from './gemini.service';

describe('GeminiService', () => {
  let service: GeminiService;

  beforeEach(() => {
    process.env.GEMINI_API_KEY = 'test-key';
    process.env.GEMINI_MODEL = 'gemini-2.0-flash';
    process.env.GEMINI_API_BASE_URL =
      'https://generativelanguage.googleapis.com';
    service = new GeminiService();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('throws INTERNAL_SERVER_ERROR when API key is missing', async () => {
    delete process.env.GEMINI_API_KEY;

    await expect(service.generateText('hello')).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });

  it('maps provider auth error to INTERNAL_SERVER_ERROR', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: vi.fn(),
      }),
    );

    await expect(service.generateText('hello')).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });

  it('retries on retryable failures and succeeds later', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503, json: vi.fn() })
      .mockResolvedValueOnce({ ok: false, status: 503, json: vi.fn() })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({
          candidates: [{ content: { parts: [{ text: 'final result' }] } }],
          usageMetadata: { totalTokenCount: 10 },
        }),
      });

    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(service as any, 'sleep').mockResolvedValue(undefined);

    const result = await service.generateText('hello');

    expect(result.text).toBe('final result');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('maps network errors to SERVICE_UNAVAILABLE', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('network fail')),
    );
    vi.spyOn(service as any, 'sleep').mockResolvedValue(undefined);

    await expect(service.generateText('hello')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
