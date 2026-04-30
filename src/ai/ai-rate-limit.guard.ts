import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

interface RateLimitEntry {
  startedAt: number;
  count: number;
}

@Injectable()
export class AiRateLimitGuard implements CanActivate {
  private readonly windowMs = 60_000;
  private readonly defaultLimit = 20;
  private readonly requests = new Map<string, RateLimitEntry>();

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();

    const limit = this.getLimit();
    const key = String(req.ip || req.headers['x-forwarded-for'] || 'global');

    const now = Date.now();
    const current = this.requests.get(key);

    if (!current || now - current.startedAt >= this.windowMs) {
      this.requests.set(key, { startedAt: now, count: 1 });
      this.cleanup(now);
      return true;
    }

    if (current.count >= limit) {
      const retryAfter = Math.max(
        1,
        Math.ceil((current.startedAt + this.windowMs - now) / 1000),
      );

      res.setHeader('Retry-After', String(retryAfter));

      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          error: 'Too Many Requests',
          message: 'AI rate limit exceeded. Please retry later.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    current.count += 1;
    this.requests.set(key, current);
    this.cleanup(now);
    return true;
  }

  private getLimit(): number {
    const rawLimit = parseInt(process.env.AI_RATE_LIMIT_RPM || '', 10);
    return Number.isFinite(rawLimit) && rawLimit > 0
      ? rawLimit
      : this.defaultLimit;
  }

  private cleanup(now: number): void {
    if (this.requests.size < 1000) {
      return;
    }

    for (const [key, value] of this.requests.entries()) {
      if (now - value.startedAt >= this.windowMs) {
        this.requests.delete(key);
      }
    }
  }
}
