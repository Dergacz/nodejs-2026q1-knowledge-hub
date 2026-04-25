import * as fs from 'fs';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AppLoggerService } from './app-logger.service';

vi.mock('fs');

describe('AppLoggerService', () => {
  let stdoutSpy: ReturnType<typeof vi.spyOn>;
  let stderrSpy: ReturnType<typeof vi.spyOn>;
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    savedEnv.LOG_LEVEL = process.env.LOG_LEVEL;
    savedEnv.LOG_MAX_FILE_SIZE = process.env.LOG_MAX_FILE_SIZE;
    savedEnv.NODE_ENV = process.env.NODE_ENV;

    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.mkdirSync).mockImplementation(() => undefined as any);
    vi.mocked(fs.appendFileSync).mockImplementation(() => undefined);
    vi.mocked(fs.statSync).mockReturnValue({ size: 0 } as any);
    vi.mocked(fs.renameSync).mockImplementation(() => undefined);

    stdoutSpy = vi
      .spyOn(process.stdout, 'write')
      .mockImplementation(() => true);
    stderrSpy = vi
      .spyOn(process.stderr, 'write')
      .mockImplementation(() => true);
  });

  afterEach(() => {
    process.env.LOG_LEVEL = savedEnv.LOG_LEVEL;
    process.env.LOG_MAX_FILE_SIZE = savedEnv.LOG_MAX_FILE_SIZE;
    process.env.NODE_ENV = savedEnv.NODE_ENV;
    vi.restoreAllMocks();
  });

  it('writes log message to stdout and to the log file', () => {
    process.env.LOG_LEVEL = 'log';
    process.env.NODE_ENV = 'development';

    const logger = new AppLoggerService();
    logger.log('hello world', 'TestCtx');

    expect(stdoutSpy).toHaveBeenCalledOnce();
    expect(fs.appendFileSync).toHaveBeenCalledOnce();
    const written = stdoutSpy.mock.calls[0][0] as string;
    expect(written).toContain('hello world');
    expect(written).toContain('TestCtx');
  });

  it('writes error message to stderr and file', () => {
    process.env.LOG_LEVEL = 'error';
    process.env.NODE_ENV = 'development';

    const logger = new AppLoggerService();
    logger.error('something failed', 'fake-stack\n    at Test:1', 'ErrCtx');

    expect(stderrSpy).toHaveBeenCalledOnce();
    expect(fs.appendFileSync).toHaveBeenCalledOnce();
    const written = stderrSpy.mock.calls[0][0] as string;
    expect(written).toContain('something failed');
    expect(written).toContain('fake-stack');
  });

  it('suppresses messages below the configured log level', () => {
    process.env.LOG_LEVEL = 'error';
    process.env.NODE_ENV = 'development';

    const logger = new AppLoggerService();
    logger.log('suppressed');
    logger.warn('also suppressed');

    expect(stdoutSpy).not.toHaveBeenCalled();
    expect(fs.appendFileSync).not.toHaveBeenCalled();
  });

  it('allows warn and error when LOG_LEVEL is warn', () => {
    process.env.LOG_LEVEL = 'warn';
    process.env.NODE_ENV = 'development';

    const logger = new AppLoggerService();
    logger.warn('warning message');
    logger.error('error message');
    logger.log('should be suppressed');

    expect(stdoutSpy).toHaveBeenCalledOnce(); // warn → stdout
    expect(stderrSpy).toHaveBeenCalledOnce(); // error → stderr
  });

  it('allows all levels when LOG_LEVEL is debug', () => {
    process.env.LOG_LEVEL = 'debug';
    process.env.NODE_ENV = 'development';

    const logger = new AppLoggerService();
    logger.log('l');
    logger.warn('w');
    logger.debug('d');
    logger.verbose('v');

    expect(stdoutSpy).toHaveBeenCalledTimes(4);
  });

  it('formats output as structured JSON in production mode', () => {
    process.env.LOG_LEVEL = 'log';
    process.env.NODE_ENV = 'production';

    const logger = new AppLoggerService();
    logger.log('prod message', 'ProdCtx');

    const written = (stdoutSpy.mock.calls[0][0] as string).trim();
    const parsed = JSON.parse(written);
    expect(parsed.message).toBe('prod message');
    expect(parsed.level).toBe('log');
    expect(parsed.context).toBe('ProdCtx');
    expect(parsed.timestamp).toBeDefined();
  });

  it('formats output as human-readable text in development mode', () => {
    process.env.LOG_LEVEL = 'log';
    process.env.NODE_ENV = 'development';

    const logger = new AppLoggerService();
    logger.log('dev message', 'DevCtx');

    const written = stdoutSpy.mock.calls[0][0] as string;
    expect(written).toContain('[LOG]');
    expect(written).toContain('dev message');
    expect(written).toContain('[DevCtx]');
    expect(() => JSON.parse(written.trim())).toThrow(); // not JSON
  });

  it('rotates the log file when its size exceeds the maximum', () => {
    process.env.LOG_LEVEL = 'log';
    process.env.LOG_MAX_FILE_SIZE = '1'; // 1 KB
    process.env.NODE_ENV = 'development';

    vi.mocked(fs.statSync).mockReturnValue({ size: 2 * 1024 } as any); // 2 KB

    const logger = new AppLoggerService();
    logger.log('trigger rotation');

    expect(fs.renameSync).toHaveBeenCalledOnce();
    const [from, to] = vi.mocked(fs.renameSync).mock.calls[0] as [
      string,
      string,
    ];
    expect(from).toContain('app.log');
    expect(to).toMatch(/app-.*\.log$/);
  });

  it('does not rotate when file size is below the maximum', () => {
    process.env.LOG_LEVEL = 'log';
    process.env.LOG_MAX_FILE_SIZE = '1024'; // 1 MB
    process.env.NODE_ENV = 'development';

    vi.mocked(fs.statSync).mockReturnValue({ size: 100 } as any); // well below limit

    const logger = new AppLoggerService();
    logger.log('no rotation expected');

    expect(fs.renameSync).not.toHaveBeenCalled();
  });

  it('falls back to default log level for an invalid LOG_LEVEL value', () => {
    process.env.LOG_LEVEL = 'invalid_level';
    process.env.NODE_ENV = 'development';

    const logger = new AppLoggerService();
    logger.log('should be visible'); // 'log' is the default level

    expect(stdoutSpy).toHaveBeenCalledOnce();
  });

  it('reports correct level enabled status', () => {
    process.env.LOG_LEVEL = 'warn';
    process.env.NODE_ENV = 'development';

    const logger = new AppLoggerService();
    expect(logger.isLevelEnabled('error')).toBe(true);
    expect(logger.isLevelEnabled('warn')).toBe(true);
    expect(logger.isLevelEnabled('log')).toBe(false);
    expect(logger.isLevelEnabled('debug')).toBe(false);
  });

  it('stringifies an Error object passed as the message', () => {
    process.env.LOG_LEVEL = 'log';
    process.env.NODE_ENV = 'development';

    const logger = new AppLoggerService();
    logger.log(new Error('err-as-message'));

    const written = stdoutSpy.mock.calls[0][0] as string;
    expect(written).toContain('err-as-message');
  });

  it('stringifies a plain object passed as the message', () => {
    process.env.LOG_LEVEL = 'log';
    process.env.NODE_ENV = 'development';

    const logger = new AppLoggerService();
    logger.log({ code: 42 });

    const written = stdoutSpy.mock.calls[0][0] as string;
    expect(written).toContain('42');
  });

  it('error with no params logs only the message', () => {
    process.env.LOG_LEVEL = 'error';
    process.env.NODE_ENV = 'development';

    const logger = new AppLoggerService();
    logger.error('bare error message');

    expect(stderrSpy).toHaveBeenCalledOnce();
    const written = stderrSpy.mock.calls[0][0] as string;
    expect(written).toContain('bare error message');
  });

  it('error with single string resembling a stack trace uses it as stack', () => {
    process.env.LOG_LEVEL = 'error';
    process.env.NODE_ENV = 'development';

    const logger = new AppLoggerService();
    const fakeStack = 'Error: boom\n    at Object.<anonymous>:1:1';
    logger.error('boom', fakeStack);

    const written = stderrSpy.mock.calls[0][0] as string;
    expect(written).toContain('boom');
    expect(written).toContain('at Object');
  });

  it('error with single short string uses it as context (not stack)', () => {
    process.env.LOG_LEVEL = 'error';
    process.env.NODE_ENV = 'development';

    const logger = new AppLoggerService();
    logger.error('ctx error', 'MyContext');

    const written = stderrSpy.mock.calls[0][0] as string;
    expect(written).toContain('ctx error');
    expect(written).toContain('[MyContext]');
  });

  it('error with non-string first param ignores it gracefully', () => {
    process.env.LOG_LEVEL = 'error';
    process.env.NODE_ENV = 'development';

    const logger = new AppLoggerService();
    logger.error('non-str param', 42 as any);

    expect(stderrSpy).toHaveBeenCalledOnce();
  });
});
