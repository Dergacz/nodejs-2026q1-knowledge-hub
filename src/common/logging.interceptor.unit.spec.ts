import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { LoggingInterceptor } from './logging.interceptor';

function makeContext(
  method: string,
  url: string,
  query: Record<string, unknown> = {},
  body: Record<string, unknown> = {},
  statusCode = 200,
) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ method, url, query, body }),
      getResponse: () => ({ statusCode }),
    }),
  } as any;
}

describe('LoggingInterceptor', () => {
  it('logs an incoming request and an outgoing response', async () => {
    const interceptor = new LoggingInterceptor();
    const logSpy = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);

    const value = await new Promise((resolve, reject) => {
      interceptor
        .intercept(makeContext('GET', '/health'), {
          handle: () => of({ ok: true }),
        } as any)
        .subscribe({ next: resolve, error: reject });
    });

    expect(value).toEqual({ ok: true });
    expect(logSpy).toHaveBeenCalledTimes(2);
    expect(logSpy.mock.calls[0][0]).toContain('GET /health');
    expect(logSpy.mock.calls[1][0]).toContain('GET /health 200');
    expect(logSpy.mock.calls[1][0]).toMatch(/\d+ms/);
  });

  it('redacts sensitive fields in the request body', async () => {
    const interceptor = new LoggingInterceptor();
    const logSpy = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);

    await new Promise((resolve, reject) => {
      interceptor
        .intercept(
          makeContext(
            'POST',
            '/auth/login',
            {},
            { login: 'alice', password: 'secret123' },
          ),
          { handle: () => of({}) } as any,
        )
        .subscribe({ next: resolve, error: reject });
    });

    const incomingLog = logSpy.mock.calls[0][0] as string;
    expect(incomingLog).toContain('alice');
    expect(incomingLog).toContain('[REDACTED]');
    expect(incomingLog).not.toContain('secret123');
  });

  it('redacts token fields in the request body', async () => {
    const interceptor = new LoggingInterceptor();
    const logSpy = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);

    await new Promise((resolve, reject) => {
      interceptor
        .intercept(
          makeContext('POST', '/auth/refresh', {}, { refreshToken: 'tok_abc' }),
          { handle: () => of({}) } as any,
        )
        .subscribe({ next: resolve, error: reject });
    });

    const incomingLog = logSpy.mock.calls[0][0] as string;
    expect(incomingLog).toContain('[REDACTED]');
    expect(incomingLog).not.toContain('tok_abc');
  });

  it('includes query parameters in the incoming log', async () => {
    const interceptor = new LoggingInterceptor();
    const logSpy = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);

    await new Promise((resolve, reject) => {
      interceptor
        .intercept(makeContext('GET', '/users', { page: '1', limit: '10' }), {
          handle: () => of([]),
        } as any)
        .subscribe({ next: resolve, error: reject });
    });

    const incomingLog = logSpy.mock.calls[0][0] as string;
    expect(incomingLog).toContain('page');
    expect(incomingLog).toContain('limit');
  });

  it('does not include body or query segments when both are empty', async () => {
    const interceptor = new LoggingInterceptor();
    const logSpy = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);

    await new Promise((resolve, reject) => {
      interceptor
        .intercept(makeContext('GET', '/health'), {
          handle: () => of(null),
        } as any)
        .subscribe({ next: resolve, error: reject });
    });

    const incomingLog = logSpy.mock.calls[0][0] as string;
    expect(incomingLog).not.toContain('body=');
    expect(incomingLog).not.toContain('query=');
  });
});
