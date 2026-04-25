import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  NotFoundError,
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  AppError,
} from './app.errors';
import { Logger, HttpException, HttpStatus } from '@nestjs/common';
import { AllExceptionsFilter } from '../filters/all-exceptions.filter';
import { ArgumentsHost } from '@nestjs/common';

describe('AppError subclasses', () => {
  it('NotFoundError has statusCode 404 and correct name', () => {
    const err = new NotFoundError('item missing');
    expect(err.statusCode).toBe(404);
    expect(err.message).toBe('item missing');
    expect(err.name).toBe('NotFoundError');
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(AppError);
    expect(err).toBeInstanceOf(NotFoundError);
  });

  it('ValidationError has statusCode 400', () => {
    const err = new ValidationError('bad input');
    expect(err.statusCode).toBe(400);
  });

  it('UnauthorizedError has statusCode 401', () => {
    const err = new UnauthorizedError();
    expect(err.statusCode).toBe(401);
    expect(err.message).toBe('Unauthorized');
  });

  it('ForbiddenError has statusCode 403', () => {
    const err = new ForbiddenError('no access');
    expect(err.statusCode).toBe(403);
  });

  it('error classes have correct default messages', () => {
    expect(new NotFoundError().message).toBe('Not Found');
    expect(new ValidationError().message).toBe('Bad Request');
    expect(new UnauthorizedError().message).toBe('Unauthorized');
    expect(new ForbiddenError().message).toBe('Forbidden');
  });
});

function makeHost(
  statusFn: ReturnType<typeof vi.fn>,
  jsonFn: ReturnType<typeof vi.fn>,
  method = 'GET',
  url = '/test',
): ArgumentsHost {
  return {
    switchToHttp: () => ({
      getResponse: () => ({ status: statusFn, json: jsonFn }),
      getRequest: () => ({ method, url }),
    }),
  } as unknown as ArgumentsHost;
}

describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;
  let statusMock: ReturnType<typeof vi.fn>;
  let jsonMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    filter = new AllExceptionsFilter();
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    statusMock = vi.fn().mockReturnValue({ json: vi.fn() });
    jsonMock = vi.fn();
    statusMock.mockImplementation(() => ({ json: jsonMock }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('passes through HttpException status and response body', () => {
    const exception = new HttpException(
      { statusCode: 404, message: 'User not found', error: 'Not Found' },
      HttpStatus.NOT_FOUND,
    );
    const host = makeHost(statusMock, jsonMock);

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(404);
    expect(jsonMock).toHaveBeenCalledWith(exception.getResponse());
  });

  it('maps AppError to the correct status code and body', () => {
    const exception = new NotFoundError('article not found');
    const host = makeHost(statusMock, jsonMock);

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(404);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 404,
        message: 'article not found',
      }),
    );
  });

  it('returns 500 with standard body for unknown errors', () => {
    const exception = new Error('totally unexpected');
    const host = makeHost(statusMock, jsonMock);

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(500);
    expect(jsonMock).toHaveBeenCalledWith({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'An unexpected error occurred',
    });
  });

  it('returns 500 for non-Error thrown values', () => {
    const host = makeHost(statusMock, jsonMock);

    filter.catch('string exception', host);

    expect(statusMock).toHaveBeenCalledWith(500);
  });

  it('logs the error at error level', () => {
    const logSpy = vi.spyOn(Logger.prototype, 'error');
    const exception = new Error('logged error');
    const host = makeHost(statusMock, jsonMock, 'POST', '/resource');

    filter.catch(exception, host);

    expect(logSpy).toHaveBeenCalledOnce();
    const logMessage = logSpy.mock.calls[0][0] as string;
    expect(logMessage).toContain('POST');
    expect(logMessage).toContain('/resource');
    expect(logMessage).toContain('logged error');
  });

  it('preserves 400 status for ValidationError (AppError subclass)', () => {
    const exception = new ValidationError('email is invalid');
    const host = makeHost(statusMock, jsonMock);

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(400);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 400, message: 'email is invalid' }),
    );
  });
});
