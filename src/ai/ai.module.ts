import { Module } from '@nestjs/common';
import { ArticleModule } from '../article/article.module';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { GeminiService } from './gemini.service';
import { AiRateLimitGuard } from './ai-rate-limit.guard';
import { AiCacheService } from './ai-cache.service';
import { AiUsageService } from './ai-usage.service';
import { AiSessionService } from './ai-session.service';

@Module({
  imports: [ArticleModule],
  controllers: [AiController],
  providers: [
    AiService,
    GeminiService,
    AiRateLimitGuard,
    AiCacheService,
    AiUsageService,
    AiSessionService,
  ],
})
export class AiModule {}
