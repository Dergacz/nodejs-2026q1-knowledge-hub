import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { sanitize } from './logger/sanitize';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const { method, url, query, body } = req;
    const now = Date.now();

    const queryStr =
      query && Object.keys(query).length
        ? ` query=${JSON.stringify(query)}`
        : '';
    const bodyStr =
      body && Object.keys(body).length
        ? ` body=${JSON.stringify(sanitize(body))}`
        : '';
    this.logger.log(`--> ${method} ${url}${queryStr}${bodyStr}`);

    return next.handle().pipe(
      tap(() => {
        const res = context.switchToHttp().getResponse();
        this.logger.log(
          `<-- ${method} ${url} ${res.statusCode} ${Date.now() - now}ms`,
        );
      }),
    );
  }
}
