import { Injectable } from '@nestjs/common';

export interface GeminiUsageMetadata {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
}

@Injectable()
export class AiUsageService {
  private totalRequests = 0;
  private readonly requestsByEndpoint = new Map<string, number>();

  private totalPromptTokens = 0;
  private totalCandidateTokens = 0;
  private totalTokens = 0;

  private totalLatencyMs = 0;
  private latencyCount = 0;
  private minLatencyMs = Infinity;
  private maxLatencyMs = 0;

  trackRequest(endpoint: string): void {
    this.totalRequests += 1;
    this.requestsByEndpoint.set(
      endpoint,
      (this.requestsByEndpoint.get(endpoint) || 0) + 1,
    );
  }

  trackTokenUsage(usage?: GeminiUsageMetadata): void {
    if (!usage) {
      return;
    }

    this.totalPromptTokens += usage.promptTokenCount || 0;
    this.totalCandidateTokens += usage.candidatesTokenCount || 0;
    this.totalTokens += usage.totalTokenCount || 0;
  }

  trackLatency(latencyMs: number): void {
    this.totalLatencyMs += latencyMs;
    this.latencyCount += 1;
    if (latencyMs < this.minLatencyMs) this.minLatencyMs = latencyMs;
    if (latencyMs > this.maxLatencyMs) this.maxLatencyMs = latencyMs;
  }

  getSnapshot() {
    const avgLatencyMs =
      this.latencyCount > 0
        ? Math.round(this.totalLatencyMs / this.latencyCount)
        : 0;

    return {
      totalRequests: this.totalRequests,
      requestsByEndpoint: Object.fromEntries(this.requestsByEndpoint),
      tokenUsage: {
        promptTokens: this.totalPromptTokens,
        candidateTokens: this.totalCandidateTokens,
        totalTokens: this.totalTokens,
      },
      latency: {
        avgMs: avgLatencyMs,
        minMs: this.latencyCount > 0 ? this.minLatencyMs : 0,
        maxMs: this.maxLatencyMs,
        samples: this.latencyCount,
      },
    };
  }
}
