import { ExecutionContext, HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AiRateLimitGuard } from './ai-rate-limit.guard';

function createContext(req: any, res: any): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
      getNext: () => undefined,
    }),
  } as unknown as ExecutionContext;
}

describe('AiRateLimitGuard', () => {
  let guard: AiRateLimitGuard;

  beforeEach(() => {
    process.env.AI_RATE_LIMIT_RPM = '1';
    guard = new AiRateLimitGuard();
  });

  it('allows first request in window and blocks second with Retry-After', () => {
    const req = { ip: '127.0.0.1', headers: {} };
    const res = { setHeader: vi.fn() };
    const ctx = createContext(req, res);

    expect(guard.canActivate(ctx)).toBe(true);

    try {
      guard.canActivate(ctx);
      throw new Error('Expected rate-limit error');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(429);
      expect(res.setHeader).toHaveBeenCalledWith(
        'Retry-After',
        expect.any(String),
      );
    }
  });
});
