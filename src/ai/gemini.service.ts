import {
  Injectable,
  InternalServerErrorException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { GeminiUsageMetadata } from './ai-usage.service';

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
  usageMetadata?: GeminiUsageMetadata;
}

@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);
  private readonly maxAttempts = 3;
  private readonly timeoutMs = 10_000;

  private get apiKey(): string {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new InternalServerErrorException(
        'Gemini API key is not configured',
      );
    }
    return key;
  }

  private get model(): string {
    return process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  }

  private get baseUrl(): string {
    return (
      process.env.GEMINI_API_BASE_URL ||
      'https://generativelanguage.googleapis.com'
    );
  }

  async generateText(
    prompt: string,
  ): Promise<{ text: string; usage?: GeminiUsageMetadata }> {
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      try {
        const response = await this.request(prompt);
        return response;
      } catch (error) {
        const isLast = attempt === this.maxAttempts;
        const retryable =
          error instanceof ServiceUnavailableException && !isLast;

        if (!retryable) {
          throw error;
        }

        const delayMs = 200 * 2 ** (attempt - 1);
        this.logger.warn(
          `Gemini request failed, retrying (attempt ${attempt + 1}/${this.maxAttempts})`,
        );
        await this.sleep(delayMs);
      }
    }

    throw new ServiceUnavailableException(
      'AI service is temporarily unavailable',
    );
  }

  private async request(
    prompt: string,
  ): Promise<{ text: string; usage?: GeminiUsageMetadata }> {
    const endpoint = `${this.baseUrl.replace(/\/$/, '')}/v1beta/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }],
            },
          ],
        }),
        signal: controller.signal,
      });

      if (response.status === 401 || response.status === 403) {
        throw new InternalServerErrorException(
          'AI provider authentication failed',
        );
      }

      if (response.status === 429 || response.status >= 500) {
        throw new ServiceUnavailableException(
          'AI provider temporarily unavailable',
        );
      }

      if (!response.ok) {
        throw new ServiceUnavailableException('AI provider request failed');
      }

      const payload = (await response.json()) as GeminiGenerateResponse;
      const text = payload.candidates
        ?.flatMap((candidate) => candidate.content?.parts || [])
        .map((part) => part.text || '')
        .join('\n')
        .trim();

      if (!text) {
        throw new ServiceUnavailableException(
          'AI provider returned an empty response',
        );
      }

      return {
        text,
        usage: payload.usageMetadata,
      };
    } catch (error) {
      if (error instanceof InternalServerErrorException) {
        throw error;
      }

      if (error instanceof ServiceUnavailableException) {
        throw error;
      }

      this.logger.warn('Gemini request failed due to network or timeout issue');
      throw new ServiceUnavailableException(
        'AI provider request timeout or network error',
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  private async sleep(ms: number): Promise<void> {
    await new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }
}
