import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { LoggingInterceptor } from './logging.interceptor';

describe('LoggingInterceptor', () => {
  it('passes response through and logs request details', async () => {
    const interceptor = new LoggingInterceptor();
    const logSpy = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);

    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ method: 'GET', url: '/health' }),
        getResponse: () => ({ statusCode: 200 }),
      }),
    } as any;

    const next = {
      handle: () => of({ ok: true }),
    };

    const value = await new Promise((resolve, reject) => {
      interceptor.intercept(context, next as any).subscribe({
        next: resolve,
        error: reject,
      });
    });

    expect(value).toEqual({ ok: true });
    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(logSpy.mock.calls[0][0]).toContain('GET /health 200');
  });
});
