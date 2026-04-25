import { LoggerService, LogLevel } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

const LEVEL_PRIORITY: Record<string, number> = {
  fatal: 0,
  error: 1,
  warn: 2,
  log: 3,
  verbose: 4,
  debug: 5,
};

const VALID_LEVELS = new Set(['log', 'error', 'warn', 'debug', 'verbose']);

export class AppLoggerService implements LoggerService {
  private readonly logLevel: string;
  private readonly maxFileSizeBytes: number;
  readonly logFilePath: string;
  private readonly isProduction: boolean;

  constructor() {
    const envLevel = process.env.LOG_LEVEL ?? 'log';
    this.logLevel = VALID_LEVELS.has(envLevel) ? envLevel : 'log';

    const maxKb = parseInt(process.env.LOG_MAX_FILE_SIZE ?? '1024', 10);
    this.maxFileSizeBytes = (isNaN(maxKb) || maxKb <= 0 ? 1024 : maxKb) * 1024;

    this.isProduction = process.env.NODE_ENV === 'production';
    this.logFilePath = path.join(process.cwd(), 'logs', 'app.log');
    this.ensureLogDir();
  }

  private ensureLogDir(): void {
    try {
      const dir = path.dirname(this.logFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    } catch {}
  }

  isLevelEnabled(level: string): boolean {
    const current = LEVEL_PRIORITY[this.logLevel] ?? LEVEL_PRIORITY['log'];
    const target = LEVEL_PRIORITY[level] ?? LEVEL_PRIORITY['log'];
    return target <= current;
  }

  private format(level: string, message: string, context?: string): string {
    const ts = new Date().toISOString();
    if (this.isProduction) {
      return JSON.stringify({
        timestamp: ts,
        level,
        context: context ?? '',
        message,
      });
    }
    const ctx = context ? `[${context}] ` : '';
    return `${ts} [${level.toUpperCase()}] ${ctx}${message}`;
  }

  private write(level: string, message: string, context?: string): void {
    if (!this.isLevelEnabled(level)) return;
    const line = this.format(level, message, context);
    if (level === 'error') {
      process.stderr.write(line + '\n');
    } else {
      process.stdout.write(line + '\n');
    }
    this.writeToFile(line);
  }

  private writeToFile(line: string): void {
    try {
      this.maybeRotate();
      fs.appendFileSync(this.logFilePath, line + '\n');
    } catch {}
  }

  maybeRotate(): void {
    try {
      const stats = fs.statSync(this.logFilePath);
      if (stats.size >= this.maxFileSizeBytes) {
        const ts = new Date().toISOString().replace(/[:.]/g, '-');
        const rotated = this.logFilePath.replace(/\.log$/, `-${ts}.log`);
        fs.renameSync(this.logFilePath, rotated);
      }
    } catch {}
  }

  private stringify(message: unknown): string {
    if (typeof message === 'string') return message;
    if (message instanceof Error) return message.message;
    return JSON.stringify(message);
  }

  log(message: unknown, ...optionalParams: unknown[]): void {
    const context = this.extractContext(optionalParams);
    this.write('log', this.stringify(message), context);
  }

  error(message: unknown, ...optionalParams: unknown[]): void {
    const { stack, context } = this.extractErrorParams(optionalParams);
    const body = stack
      ? `${this.stringify(message)}\n${stack}`
      : this.stringify(message);
    this.write('error', body, context);
  }

  warn(message: unknown, ...optionalParams: unknown[]): void {
    const context = this.extractContext(optionalParams);
    this.write('warn', this.stringify(message), context);
  }

  debug(message: unknown, ...optionalParams: unknown[]): void {
    const context = this.extractContext(optionalParams);
    this.write('debug', this.stringify(message), context);
  }

  verbose(message: unknown, ...optionalParams: unknown[]): void {
    const context = this.extractContext(optionalParams);
    this.write('verbose', this.stringify(message), context);
  }

  setLogLevels(_levels: LogLevel[]): void {}

  private extractContext(params: unknown[]): string | undefined {
    const last = params[params.length - 1];
    return typeof last === 'string' ? last : undefined;
  }

  private extractErrorParams(params: unknown[]): {
    stack?: string;
    context?: string;
  } {
    if (params.length === 0) return {};

    if (params.length === 1) {
      const p = params[0];
      if (typeof p === 'string') {
        if (p.includes('\n') && p.includes(' at ')) {
          return { stack: p };
        }
        return { context: p };
      }
      return {};
    }

    return {
      stack: typeof params[0] === 'string' ? params[0] : undefined,
      context: typeof params[1] === 'string' ? params[1] : undefined,
    };
  }
}
